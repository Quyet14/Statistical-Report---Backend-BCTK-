import { periodBounds, previousPeriod } from './report-period';
describe('Report calendar', () => {
  it('uses complete calendar quarters, including leap years', () => {
    expect(periodBounds('quarter', '2024-02-29')).toEqual({
      start: '2024-01-01',
      end: '2024-03-31',
    });
    expect(periodBounds('quarter', '2026-12-31')).toEqual({
      start: '2026-10-01',
      end: '2026-12-31',
    });
    expect(previousPeriod('quarter', '2026-01-01')).toEqual({
      start: '2025-10-01',
      end: '2025-12-31',
    });
  });
  it('uses whole calendar years across the boundary', () => {
    expect(periodBounds('year', '2024-02-29')).toEqual({
      start: '2024-01-01',
      end: '2024-12-31',
    });
    expect(previousPeriod('year', '2026-12-31')).toEqual({
      start: '2025-01-01',
      end: '2025-12-31',
    });
  });
  it('uses Monday through Sunday, including on a Sunday', () => {
    expect(periodBounds('week', '2026-11-01')).toEqual({
      start: '2026-10-26',
      end: '2026-11-01',
    });
  });
  it('compares whole calendar months rather than a fixed 30 days', () => {
    expect(previousPeriod('month', '2024-03-31')).toEqual({
      start: '2024-02-01',
      end: '2024-02-29',
    });
  });
  it('rejects malformed periods and dates', () => {
    expect(() => periodBounds('century', '2026-10-30')).toThrow();
    expect(() => periodBounds('day', '2026-13-01')).toThrow();
  });
});
