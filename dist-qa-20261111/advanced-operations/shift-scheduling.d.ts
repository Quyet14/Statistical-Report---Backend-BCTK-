export type ShiftOccurrence = {
    startsAt: Date;
    endsAt: Date;
    dueDate: string;
};
export declare function shiftScheduleFingerprint(title: string, ownerId: number | null, payload: Record<string, unknown>): string;
export declare function upcomingShiftOccurrences(payload: Record<string, unknown>, now?: number, horizonDays?: number): ShiftOccurrence[];
export declare function mysqlDateTime(value: Date): string;
