import {
  shiftScheduleFingerprint,
  upcomingShiftOccurrences,
} from './shift-scheduling';

describe('shift scheduling', () => {
  it('expands daily and weekly recurrences only through the 30-day horizon', () => {
    const daily = upcomingShiftOccurrences(
      {
        startsAt: '2026-03-01T00:00:00.000Z',
        endsAt: '2026-03-01T01:00:00.000Z',
        repeat: 'daily',
        repeatUntil: '2026-04-15',
      },
      Date.parse('2026-03-01T00:00:00.000Z'),
    );
    expect(daily).toHaveLength(31);
    expect(daily[daily.length - 1].startsAt.toISOString()).toBe(
      '2026-03-31T00:00:00.000Z',
    );
    const longRunningDaily = upcomingShiftOccurrences(
      {
        startsAt: '2000-01-01T00:00:00.000Z',
        endsAt: '2000-01-01T01:00:00.000Z',
        repeat: 'daily',
        repeatUntil: '2026-03-31',
      },
      Date.parse('2026-03-01T00:00:00.000Z'),
    );
    expect(longRunningDaily).toHaveLength(31);

    const weekly = upcomingShiftOccurrences(
      {
        startsAt: '2026-03-01T00:00:00.000Z',
        endsAt: '2026-03-01T01:00:00.000Z',
        repeat: 'weekly',
        repeatUntil: '2026-04-15',
      },
      Date.parse('2026-03-01T00:00:00.000Z'),
    );
    expect(weekly.map(({ dueDate }) => dueDate)).toEqual([
      '2026-03-01',
      '2026-03-08',
      '2026-03-15',
      '2026-03-22',
      '2026-03-29',
    ]);
  });

  it('keeps the original monthly day across shorter months and uses Vietnam dates', () => {
    const occurrences = upcomingShiftOccurrences(
      {
        startsAt: '2026-01-31T02:00:00.000Z',
        endsAt: '2026-01-31T03:00:00.000Z',
        repeat: 'monthly',
        repeatUntil: '2026-05-31',
      },
      Date.parse('2026-01-31T02:00:00.000Z'),
      120,
    );
    expect(occurrences.map(({ dueDate }) => dueDate)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);
    const longRunningMonthly = upcomingShiftOccurrences(
      {
        startsAt: '2000-01-31T02:00:00.000Z',
        endsAt: '2000-01-31T03:00:00.000Z',
        repeat: 'monthly',
        repeatUntil: '2026-05-31',
      },
      Date.parse('2026-03-15T00:00:00.000Z'),
      90,
    );
    expect(longRunningMonthly.map(({ dueDate }) => dueDate)).toEqual([
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);

    expect(
      upcomingShiftOccurrences(
        {
          startsAt: '2026-03-01T17:30:00.000Z',
          endsAt: '2026-03-01T18:30:00.000Z',
          repeat: 'none',
        },
        Date.parse('2026-03-01T00:00:00.000Z'),
      )[0].dueDate,
    ).toBe('2026-03-02');
  });

  it('creates stable fingerprints that change when the schedule or assignee changes', () => {
    const payload = {
      startsAt: '2026-03-01T00:00:00.000Z',
      endsAt: '2026-03-01T01:00:00.000Z',
      repeat: 'weekly',
      repeatUntil: '2026-04-15',
    };
    const fingerprint = shiftScheduleFingerprint('Ca trực', 8, payload);
    expect(shiftScheduleFingerprint('Ca trực', 8, payload)).toBe(fingerprint);
    expect(shiftScheduleFingerprint('Ca trực', 9, payload)).not.toBe(
      fingerprint,
    );
    expect(
      shiftScheduleFingerprint('Ca trực', 8, {
        ...payload,
        startsAt: '2026-03-01T01:00:00.000Z',
      }),
    ).not.toBe(fingerprint);
  });
});
