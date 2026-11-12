import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { UI_STRINGS } from './i18n.catalog';
import { I18nService } from './i18n.service';
import { UI_LITERAL_STRINGS } from './ui-literal.catalog';
import { UiStringEntity } from './ui-string.entity';

describe('I18nService', () => {
  const repository = {
    find: jest.fn(),
    upsert: jest.fn(),
  };
  const config = {
    get: jest.fn(),
    getOrThrow: jest.fn(),
  };
  let service: I18nService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new I18nService(
      repository as unknown as Repository<UiStringEntity>,
      config as unknown as ConfigService,
    );
  });

  it('returns Vietnamese source strings without database or provider access', async () => {
    await expect(service.dictionary('vi')).resolves.toEqual(UI_STRINGS);
    expect(repository.find).not.toHaveBeenCalled();
    expect(config.get).not.toHaveBeenCalled();
  });

  it('keeps English translations disabled unless explicitly enabled', async () => {
    config.get.mockReturnValue('false');
    await expect(service.dictionary('en')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('serves current cached English entries without calling the provider', async () => {
    const { createHash } = await import('node:crypto');
    config.get.mockImplementation((key: string) =>
      key === 'UI_TRANSLATION_ENABLED' ? 'true' : 'configured',
    );
    repository.find.mockResolvedValue(
      Object.entries({ ...UI_STRINGS, ...UI_LITERAL_STRINGS }).map(
        ([stringKey, sourceText]) => ({
        stringKey,
        locale: 'en',
        text: `English ${stringKey}`,
        sourceHash: createHash('sha1').update(sourceText).digest('hex'),
        }),
      ),
    );

    const dictionary = await service.dictionary('en');

    expect(Object.keys(dictionary)).toHaveLength(
      Object.keys({ ...UI_STRINGS, ...UI_LITERAL_STRINGS }).length,
    );
    expect(dictionary['nav.today']).toBe('English nav.today');
    expect(repository.upsert).not.toHaveBeenCalled();
  });

  it('returns a requested page of cached translations without a provider call', async () => {
    const { createHash } = await import('node:crypto');
    const source = { ...UI_STRINGS, ...UI_LITERAL_STRINGS };
    config.get.mockReturnValue('true');
    repository.find.mockResolvedValue(
      Object.entries(source)
        .slice(40, 80)
        .map(([stringKey, sourceText]) => ({
          stringKey,
          locale: 'en',
          text: `English ${stringKey}`,
          sourceHash: createHash('sha1').update(sourceText).digest('hex'),
        })),
    );
    const dictionary = await service.dictionary('en', 40, 40);
    expect(Object.keys(dictionary)).toHaveLength(40);
    expect(dictionary[Object.keys(dictionary)[0]]).toMatch(/^English /);
    expect(repository.upsert).not.toHaveBeenCalled();
  });
});
