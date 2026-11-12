import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { UiStringEntity } from './ui-string.entity';
type UiDictionary = Record<string, string>;
export declare class I18nService {
    private readonly strings;
    private readonly config;
    private readonly logger;
    private readonly running;
    constructor(strings: Repository<UiStringEntity>, config: ConfigService);
    get catalogSize(): number;
    dictionary(locale: string, offset?: number, limit?: number): Promise<UiDictionary>;
    private buildEnglish;
    private translate;
}
export {};
