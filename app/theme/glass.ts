// "Liquid glass" layer on top of the existing dark palette (tokens.ts): same colors, but surfaces
// are translucent panels with a light top edge over a softly glowing background, corners are
// rounder and buttons are pills. High contrast mode swaps every glass surface for a solid one
// (transparency lowers contrast, so it is turned off for low vision / bright gyms).

export const radii = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const glass = {
  // panels
  fill: 'rgba(22, 27, 34, 0.62)',
  fillStrong: 'rgba(17, 24, 32, 0.86)', // sheets, menus: text-heavy, needs more opacity
  fillPressed: 'rgba(33, 41, 52, 0.72)',
  fillSubtle: 'rgba(240, 246, 252, 0.05)', // chips, inputs on top of a panel
  border: 'rgba(240, 246, 252, 0.10)',
  borderTop: 'rgba(240, 246, 252, 0.20)', // light from above
  sheen: ['rgba(255, 255, 255, 0.10)', 'rgba(255, 255, 255, 0.025)', 'rgba(255, 255, 255, 0)'] as const,
  // tinted glass
  accentFill: 'rgba(88, 166, 255, 0.16)',
  accentBorder: 'rgba(88, 166, 255, 0.42)',
  actionFill: 'rgba(46, 160, 67, 0.18)',
  actionBorder: 'rgba(63, 185, 80, 0.45)',
  dangerFill: 'rgba(248, 81, 73, 0.12)',
  dangerBorder: 'rgba(248, 81, 73, 0.40)',
  warnFill: 'rgba(210, 153, 34, 0.14)',
  warnBorder: 'rgba(210, 153, 34, 0.50)',
  // the green action button
  actionGradient: ['#2ea043', '#238636'] as const,
  accentGradient: ['#79b8ff', '#58a6ff'] as const,
  scrim: 'rgba(1, 4, 9, 0.62)',
} as const;

export const colors = {
  bg: '#0b141c',
  text: '#c9d1d9',
  textStrong: '#f0f6fc',
  muted: '#8b949e',
  accent: '#58a6ff',
  action: '#238636',
  actionBright: '#3fb950',
  danger: '#f85149',
  warn: '#d29922',
  gold: '#e3b341',
} as const;

export const fonts = {
  regular: 'Montserrat_400Regular',
  bold: 'Montserrat_700Bold',
  extraBold: 'Montserrat_800ExtraBold',
  black: 'Montserrat_900Black',
} as const;

// Space for the floating tab bar (and the sync button above it) at the bottom of tab screens.
export const TAB_BAR_HEIGHT = 64;
export const TAB_BAR_GAP = 12;
export const TAB_SCREEN_BOTTOM_PADDING = TAB_BAR_HEIGHT + TAB_BAR_GAP + 84;
