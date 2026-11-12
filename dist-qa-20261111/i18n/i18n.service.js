"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var I18nService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.I18nService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const sdk_1 = __importDefault(require("@anthropic-ai/sdk"));
const node_crypto_1 = require("node:crypto");
const typeorm_2 = require("typeorm");
const i18n_catalog_1 = require("./i18n.catalog");
const ui_literal_catalog_1 = require("./ui-literal.catalog");
const ui_string_entity_1 = require("./ui-string.entity");
const placeholders = (value) => (value.match(/\{[A-Za-z0-9_]+\}|:[a-z_]+|\d[\d.,:/-]*/g) ?? [])
    .sort()
    .join('|');
let I18nService = I18nService_1 = class I18nService {
    strings;
    config;
    logger = new common_1.Logger(I18nService_1.name);
    running = new Map();
    constructor(strings, config) {
        this.strings = strings;
        this.config = config;
    }
    get catalogSize() {
        return Object.keys({ ...i18n_catalog_1.UI_STRINGS, ...ui_literal_catalog_1.UI_LITERAL_STRINGS }).length;
    }
    async dictionary(locale, offset = 0, limit = Number.MAX_SAFE_INTEGER) {
        if (locale === 'vi')
            return { ...i18n_catalog_1.UI_STRINGS };
        if (locale !== 'en') {
            throw new common_1.BadRequestException('Ngôn ngữ này chưa được hỗ trợ');
        }
        if (this.config.get('UI_TRANSLATION_ENABLED') !== 'true') {
            throw new common_1.ServiceUnavailableException('Tính năng dịch giao diện chưa được bật trên máy chủ');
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
    async buildEnglish(offset, limit) {
        const source = {
            ...i18n_catalog_1.UI_STRINGS,
            ...ui_literal_catalog_1.UI_LITERAL_STRINGS,
        };
        const hashes = new Map(Object.entries(source).map(([key, text]) => [
            key,
            (0, node_crypto_1.createHash)('sha1').update(text).digest('hex'),
        ]));
        const page = Object.entries(source).slice(offset, offset + limit);
        if (!page.length)
            return {};
        const cached = await this.strings.find({ where: { locale: 'en' } });
        const result = {};
        const pageKeys = new Set(page.map(([key]) => key));
        for (const row of cached) {
            if (pageKeys.has(row.stringKey) &&
                hashes.get(row.stringKey) === row.sourceHash) {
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
                sourceHash: hashes.get(stringKey),
                reviewed: false,
            }));
            if (rows.length) {
                await this.strings.upsert(rows, ['stringKey', 'locale']);
                Object.assign(result, translated);
            }
        }
        return result;
    }
    async translate(items) {
        const apiKey = this.config.get('ANTHROPIC_API_KEY');
        const model = this.config.get('ANTHROPIC_MODEL');
        if (!apiKey || !model) {
            throw new common_1.ServiceUnavailableException('Chưa cấu hình nhà cung cấp dịch giao diện');
        }
        const client = new sdk_1.default({
            apiKey,
            timeout: 20_000,
            maxRetries: 1,
        });
        let raw;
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
        }
        catch (error) {
            this.logger.error(`Translation provider request failed (${error instanceof Error ? error.name : 'unknown error'})`);
            throw new common_1.ServiceUnavailableException('Nhà cung cấp dịch giao diện hiện không khả dụng');
        }
        let output;
        try {
            output = JSON.parse(raw);
        }
        catch (error) {
            this.logger.warn(`Translation provider returned invalid JSON: ${error instanceof Error ? error.message : 'unknown error'}`);
            throw new common_1.ServiceUnavailableException('Nhà cung cấp dịch giao diện trả về kết quả không hợp lệ');
        }
        if (!output || typeof output !== 'object' || Array.isArray(output)) {
            throw new common_1.ServiceUnavailableException('Nhà cung cấp dịch giao diện trả về kết quả không hợp lệ');
        }
        const valid = {};
        for (const [key, source] of Object.entries(items)) {
            const translated = output[key];
            if (typeof translated !== 'string' || !translated.trim())
                continue;
            if (placeholders(source) !== placeholders(translated))
                continue;
            const ratio = translated.length / Math.max(source.length, 1);
            if (ratio < 0.3 || ratio > 4)
                continue;
            valid[key] = translated.trim();
        }
        return valid;
    }
};
exports.I18nService = I18nService;
exports.I18nService = I18nService = I18nService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(ui_string_entity_1.UiStringEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        config_1.ConfigService])
], I18nService);
//# sourceMappingURL=i18n.service.js.map