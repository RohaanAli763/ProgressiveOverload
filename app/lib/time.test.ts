import { formatAgo } from './time';

describe('formatAgo', () => {
  const now = 1_000_000_000_000;
  it('handles never / invalid', () => {
    expect(formatAgo(null, now)).toBe('never');
    expect(formatAgo(0, now)).toBe('never');
  });
  it('formats seconds, minutes, hours and days', () => {
    expect(formatAgo(now - 10_000, now)).toBe('just now');
    expect(formatAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(formatAgo(now - 2 * 3_600_000, now)).toBe('2 h ago');
    expect(formatAgo(now - 24 * 3_600_000, now)).toBe('1 day ago');
    expect(formatAgo(now - 3 * 24 * 3_600_000, now)).toBe('3 days ago');
  });
  it('never goes negative for clocks slightly ahead', () => {
    expect(formatAgo(now + 5_000, now)).toBe('just now');
  });
});
