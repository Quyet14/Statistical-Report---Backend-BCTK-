"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shiftScheduleFingerprint = shiftScheduleFingerprint;
exports.upcomingShiftOccurrences = upcomingShiftOccurrences;
exports.mysqlDateTime = mysqlDateTime;
const node_crypto_1 = require("node:crypto");
const DAY_MS = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
function shiftScheduleFingerprint(title, ownerId, payload) {
    return (0, node_crypto_1.createHash)('sha256')
        .update(JSON.stringify([
        title,
        ownerId,
        payload.startsAt,
        payload.endsAt,
        payload.repeat ?? 'none',
        payload.repeatUntil ?? null,
    ]))
        .digest('hex');
}
function upcomingShiftOccurrences(payload, now = Date.now(), horizonDays = 30) {
    const startsAt = typeof payload.startsAt === 'string'
        ? Date.parse(payload.startsAt)
        : Number.NaN;
    const endsAt = typeof payload.endsAt === 'string'
        ? Date.parse(payload.endsAt)
        : Number.NaN;
    const repeat = payload.repeat == null
        ? 'none'
        : typeof payload.repeat === 'string'
            ? payload.repeat
            : '';
    if (!Number.isFinite(startsAt) ||
        !Number.isFinite(endsAt) ||
        endsAt <= startsAt ||
        !['none', 'daily', 'weekly', 'monthly'].includes(repeat))
        return [];
    const repeatUntil = repeat === 'none'
        ? startsAt
        : typeof payload.repeatUntil === 'string'
            ? Date.parse(`${payload.repeatUntil}T23:59:59+07:00`)
            : Number.NaN;
    if (!Number.isFinite(repeatUntil))
        return [];
    const duration = endsAt - startsAt;
    const startLocal = new Date(startsAt + VIETNAM_OFFSET_MS);
    const anchorDay = startLocal.getUTCDate();
    const horizon = now + horizonDays * DAY_MS;
    const occurrences = [];
    let cursor = startsAt;
    if (repeat === 'daily' || repeat === 'weekly') {
        const interval = repeat === 'daily' ? DAY_MS : 7 * DAY_MS;
        const elapsed = Math.max(0, Math.floor((now - startsAt) / interval));
        cursor = startsAt + elapsed * interval;
        if (cursor + duration < now)
            cursor += interval;
    }
    else if (repeat === 'monthly') {
        const nowLocal = new Date(now + VIETNAM_OFFSET_MS);
        const monthOffset = Math.max(0, (nowLocal.getUTCFullYear() - startLocal.getUTCFullYear()) * 12 +
            nowLocal.getUTCMonth() -
            startLocal.getUTCMonth());
        const monthlyStart = (offset) => {
            const monthIndex = startLocal.getUTCFullYear() * 12 + startLocal.getUTCMonth() + offset;
            const year = Math.floor(monthIndex / 12);
            const month = monthIndex % 12;
            const day = Math.min(anchorDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
            return (Date.UTC(year, month, day, startLocal.getUTCHours(), startLocal.getUTCMinutes(), startLocal.getUTCSeconds(), startLocal.getUTCMilliseconds()) - VIETNAM_OFFSET_MS);
        };
        cursor = monthlyStart(monthOffset);
        if (cursor + duration < now)
            cursor = monthlyStart(monthOffset + 1);
    }
    for (let count = 0; count < 3660 && cursor <= repeatUntil; count += 1) {
        const occurrenceEnd = cursor + duration;
        if (occurrenceEnd >= now && cursor <= horizon) {
            const startDate = new Date(cursor);
            occurrences.push({
                startsAt: startDate,
                endsAt: new Date(occurrenceEnd),
                dueDate: new Date(cursor + VIETNAM_OFFSET_MS)
                    .toISOString()
                    .slice(0, 10),
            });
        }
        if (repeat === 'none')
            break;
        if (repeat === 'daily')
            cursor += DAY_MS;
        else if (repeat === 'weekly')
            cursor += 7 * DAY_MS;
        else {
            const local = new Date(cursor + VIETNAM_OFFSET_MS);
            const year = local.getUTCFullYear();
            const month = local.getUTCMonth() + 1;
            const day = Math.min(anchorDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
            cursor =
                Date.UTC(year, month, day, local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds()) - VIETNAM_OFFSET_MS;
        }
        if (cursor > horizon)
            break;
    }
    return occurrences;
}
function mysqlDateTime(value) {
    return value.toISOString().slice(0, 19).replace('T', ' ');
}
//# sourceMappingURL=shift-scheduling.js.map