import { buildCommitMap, getContributionColor, toLocalDateStr } from './commits';

describe('toLocalDateStr', () => {
  it('formats a local date as YYYY-MM-DD with zero padding', () => {
    expect(toLocalDateStr(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toLocalDateStr(new Date(2026, 11, 31))).toBe('2026-12-31');
  });
});

describe('getContributionColor', () => {
  it('maps counts to the 5 contribution levels', () => {
    expect(getContributionColor(0)).toBe('#1c1c1e');
    expect(getContributionColor(1)).toBe('#0f3d1c');
    expect(getContributionColor(2)).toBe('#1b6b30');
    expect(getContributionColor(3)).toBe('#228639');
    expect(getContributionColor(4)).toBe('#30d158');
    expect(getContributionColor(10)).toBe('#30d158');
  });
});

describe('buildCommitMap', () => {
  it('keeps zero-commit workouts distinct from rest days', () => {
    const date = new Date(2026, 4, 11, 10).toISOString();
    const counts = buildCommitMap([{ logged_at: date }], ['2026-05-10', '2026-05-11']);
    expect(counts).toEqual({ '2026-05-10': 0, '2026-05-11': 1 });
    expect(counts['2026-05-12']).toBeUndefined();
  });
  it('returns an empty map for no logs', () => {
    expect(buildCommitMap([])).toEqual({});
  });

  it('counts logs per local day', () => {
    const a = new Date(2026, 4, 10, 9, 0).toISOString();
    const b = new Date(2026, 4, 10, 18, 30).toISOString();
    const c = new Date(2026, 4, 11, 8, 0).toISOString();
    expect(buildCommitMap([{ logged_at: a }, { logged_at: b }, { logged_at: c }])).toEqual({
      '2026-05-10': 2,
      '2026-05-11': 1,
    });
  });
});
