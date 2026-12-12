import { shouldClaimSwipe, swipeDirection, tabAfterSwipe } from './swipe';

describe('swipe rules', () => {
  it('claims only clearly sideways moves', () => {
    expect(shouldClaimSwipe(30, 5)).toBe(true);
    expect(shouldClaimSwipe(-30, 5)).toBe(true);
    expect(shouldClaimSwipe(30, 20)).toBe(false); // diagonal: let the list scroll
    expect(shouldClaimSwipe(10, 0)).toBe(false); // too small (a tap wobble)
  });
  it('needs distance or a flick', () => {
    expect(swipeDirection(-100, 0)).toBe('left');
    expect(swipeDirection(100, 0)).toBe('right');
    expect(swipeDirection(40, 0.1)).toBeNull();
    expect(swipeDirection(40, 0.9)).toBe('right');
    expect(swipeDirection(5, 2)).toBeNull();
  });
  it('moves between tabs and stops at the ends', () => {
    const tabs = ['home', 'history', 'account'] as const;
    expect(tabAfterSwipe(tabs, 'home', 'left')).toBe('history');
    expect(tabAfterSwipe(tabs, 'history', 'left')).toBe('account');
    expect(tabAfterSwipe(tabs, 'account', 'left')).toBe('account');
    expect(tabAfterSwipe(tabs, 'history', 'right')).toBe('home');
    expect(tabAfterSwipe(tabs, 'home', 'right')).toBe('home');
  });
});
