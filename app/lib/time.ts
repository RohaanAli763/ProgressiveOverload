// "just now", "5 min ago", "2 h ago", "3 days ago": for "last synced" and offline data notes.
export function formatAgo(then: number | null, now: number = Date.now()): string {
  if (then === null || !Number.isFinite(then) || then <= 0) return 'never';
  const s = Math.max(0, Math.round((now - then) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? 'day' : 'days'} ago`;
}
