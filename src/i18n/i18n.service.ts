import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { UI_STRINGS } from './i18n.catalog';
import { UI_LITERAL_STRINGS } from './ui-literal.catalog';
import { UiStringEntity } from './ui-string.entity';

type UiDictionary = Record<string, string>;

const placeholders = (value: string) =>
  (value.match(/\{[A-Za-z0-9_]+\}|:[a-z_]+|\d[\d.,:/-]*/g) ?? [])
    .sort()
    .join('|');

@Injectable()
export class I18nService {
  private readonly logger = new Logger(I18nService.name);
  private readonly running = new Map<string, Promise<UiDictionary>>();

  constructor(
    @InjectRepository(UiStringEntity)
    private readonly strings: Repository<UiStringEntity>,
    private readonly config: ConfigService,
  ) {}

  get catalogSize() {
    return Object.keys({ ...UI_STRINGS, ...UI_LITERAL_STRINGS }).length;
  }

  async dictionary(
    locale: string,
    offset = 0,
    limit = Number.MAX_SAFE_INTEGER,
  ): Promise<UiDictionary> {
    if (locale === 'vi') return { ...UI_STRINGS };
    if (locale !== 'en') {
      throw new BadRequestException('Ngôn ngữ này chưa được hỗ trợ');
    }
    if (this.config.get<string>('UI_TRANSLATION_ENABLED') !== 'true') {
      throw new ServiceUnavailableException(
        'Tính năng dịch giao diện chưa được bật trên máy chủ',
      );
    }
    const key = `${offset}:${limit}`;
    let active = this.running.get(key);
    if (!active) {
      active = this.buildEnglish(offset, limit).finally(() => {
        this.running.delete(key);
      });
      this.running.set(key, active);
    }
    return active;
  }

  private async buildEnglish(
    offset: number,
    limit: number,
  ): Promise<UiDictionary> {
    const source = {
      ...UI_STRINGS,
      ...UI_LITERAL_STRINGS,
    } as UiDictionary;
    const hashes = new Map(
      Object.entries(source).map(([key, text]) => [
        key,
        createHash('sha1').update(text).digest('hex'),
      ]),
    );
    const page = Object.entries(source).slice(offset, offset + limit);
    if (!page.length) return {};
    const cached = await this.strings.find({ where: { locale: 'en' } });
    const result: UiDictionary = {};
    const pageKeys = new Set(page.map(([key]) => key));
    for (const row of cached) {
      if (
        pageKeys.has(row.stringKey) &&
        hashes.get(row.stringKey) === row.sourceHash
      ) {
        result[row.stringKey] = row.text;
      }
    }

    const missing = page.filter(([key]) => !(key in result));
    for (let index = 0; index < missing.length; index += 40) {
      const batch = Object.fromEntries(missing.slice(index, index + 40));
      const translated = await this.translate(batch);
      const rows = Object.entries(translated).map(([stringKey, text]) => ({
        stringKey,
        locale: 'en',
        text,
        sourceHash: hashes.get(stringKey)!,
        reviewed: false,
      }));
      if (rows.length) {
        await this.strings.upsert(rows, ['stringKey', 'locale']);
        Object.assign(result, translated);
      }
    }
    return result;
  }

  private async translate(items: UiDictionary): Promise<UiDictionary> {
    const apiKey = this.config.get<string>('ANTHROPIC_API_KEY');
    const model = this.config.get<string>('ANTHROPIC_MODEL');
    if (!apiKey || !model) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình nhà cung cấp dịch giao diện',
      );
    }
    const client = new Anthropic({
      apiKey,
      timeout: 20_000,
      maxRetries: 1,
    });
    let raw: string;
    try {
      const response = await client.messages.create({
        model,
        max_tokens: 3000,
        temperature: 0,
        system: [
          'Translate the supplied fixed Vietnamese website interface labels into clear English.',
          'Only translate the provided JSON values. Do not add, omit, explain, or translate any other content.',
          'Preserve every placeholder, number, punctuation-sensitive token, and line break.',
          'Return only a JSON object with exactly the same keys and string values.',
          'These are fixed interface labels, not patient records or user-entered content.',
        ].join('\n'),
        messages: [{ role: 'user', content: JSON.stringify(items) }],
      });
      raw = response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('')
        .trim();
    } catch (error) {
      this.logger.error(
        `Translation provider request failed (${error instanceof Error ? error.name : 'unknown error'})`,
      );
      throw new ServiceUnavailableException(
        'Nhà cung cấp dịch giao diện hiện không khả dụng',
      );
    }
    let output: unknown;
    try {
      output = JSON.parse(raw);
    } catch (error) {
      this.logger.warn(
        `Translation provider returned invalid JSON: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      throw new ServiceUnavailableException(
        'Nhà cung cấp dịch giao diện trả về kết quả không hợp lệ',
      );
    }
    if (!output || typeof output !== 'object' || Array.isArray(output)) {
      throw new ServiceUnavailableException(
        'Nhà cung cấp dịch giao diện trả về kết quả không hợp lệ',
      );
    }

    const valid: UiDictionary = {};
    for (const [key, source] of Object.entries(items)) {
      const translated = (output as Record<string, unknown>)[key];
      if (typeof translated !== 'string' || !translated.trim()) continue;
      if (placeholders(source) !== placeholders(translated)) continue;
      const ratio = translated.length / Math.max(source.length, 1);
      if (ratio < 0.3 || ratio > 4) continue;
      valid[key] = translated.trim();
    }
    return valid;
  }
}
