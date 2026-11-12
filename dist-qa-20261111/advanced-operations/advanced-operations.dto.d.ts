export declare const ADVANCED_KINDS: readonly ["sop", "shift", "training", "inspection", "okr", "automation", "survey"];
export type AdvancedKind = (typeof ADVANCED_KINDS)[number];
export declare class SaveAdvancedRecordDto {
    kind: AdvancedKind;
    departmentId: number;
    ownerId?: number;
    title: string;
    titleEn?: string;
    description?: string;
    descriptionEn?: string;
    payload: Record<string, unknown>;
    status?: string;
}
export declare class SubmitSurveyResponseDto {
    answers: Record<string, unknown>;
}
