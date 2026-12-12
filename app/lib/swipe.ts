// Pure rules for horizontal swipes (tab switching, swipe back). Kept here so they can be tested.

export const SWIPE_CLAIM_DX = 16; // px of sideways movement before a swipe takes over the touch
export const SWIPE_DISTANCE = 80; // px released past this counts as a swipe
export const SWIPE_VELOCITY = 0.5; // px/ms flick counts even if short

// Claim the touch only for a clearly sideways move, so vertical scrolling keeps working.
export function shouldClaimSwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) > SWIPE_CLAIM_DX && Math.abs(dx) > Math.abs(dy) * 2;
}

// 'left' = finger moved right-to-left (go forward), 'right' = left-to-right (go back).
export function swipeDirection(dx: number, vx: number): 'left' | 'right' | null {
  const far = Math.abs(dx) > SWIPE_DISTANCE;
  const flick = Math.abs(vx) > SWIPE_VELOCITY && Math.abs(dx) > SWIPE_CLAIM_DX;
  if (!far && !flick) return null;
  return dx < 0 ? 'left' : 'right';
}

// Next tab for a swipe; stays put at either end.
export function tabAfterSwipe<T>(tabs: readonly T[], current: T, direction: 'left' | 'right'): T {
  const i = tabs.indexOf(current);
  if (i < 0) return current;
  const next = direction === 'left' ? i + 1 : i - 1;
  return tabs[Math.min(tabs.length - 1, Math.max(0, next))];
}
