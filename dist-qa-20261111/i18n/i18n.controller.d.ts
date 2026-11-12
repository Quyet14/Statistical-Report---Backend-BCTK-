import { I18nService } from './i18n.service';
export declare class I18nController {
    private readonly i18n;
    constructor(i18n: I18nService);
    dictionary(locale: string, offset?: string, limit?: string): Promise<{
        [x: string]: string;
    } | {
        translations: {
            [x: string]: string;
        };
        offset: number;
        total: number;
    }>;
}
