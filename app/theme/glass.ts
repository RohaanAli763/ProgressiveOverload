// Shared look on top of the dark palette (tokens.ts): solid colors only (no transparency, glows
// or gradients; the user asked for solids), rounded corners and pill buttons. The names still say
// "glass" from an earlier translucent version. High contrast swaps surfaces for black/white ones.

export const radii = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const glass = {
  // panels
  fill: '#1c1c1e', // cards (palette.surface)
  fillStrong: '#1c1c1e', // sheets, menus
  fillPressed: '#2c2c2e',
  fillSubtle: '#2c2c2e', // chips, inputs on top of a panel
  border: 'transparent', // borderless: cards stand out by fill (high contrast adds borders back)
  borderTop: 'transparent', // borderless: cards stand out by fill (high contrast adds borders back)
  sheen: ['rgba(255, 255, 255, 0.10)', 'rgba(255, 255, 255, 0.025)', 'rgba(255, 255, 255, 0)'] as const,
  // tinted glass
  accentFill: '#192d42',
  accentBorder: 'transparent', // borderless: cards stand out by fill (high contrast adds borders back)
  actionFill: '#203d28',
  actionBorder: 'transparent', // borderless: cards stand out by fill (high contrast adds borders back)
  dangerFill: '#372121',
  dangerBorder: 'transparent', // borderless: cards stand out by fill (high contrast adds borders back)
  warnFill: '#3c2e1b',
  warnBorder: 'transparent', // borderless: cards stand out by fill (high contrast adds borders back)
  // the green action button
  actionGradient: ['#228639', '#228639'] as const,
  accentGradient: ['#409cff', '#409cff'] as const,
  scrim: 'rgba(0, 0, 0, 0.62)',
} as const;

export const colors = {
  bg: '#000000',
  text: '#e5e5ea',
  textStrong: '#ffffff',
  muted: '#98989f',
  accent: '#409cff',
  action: '#228639',
  actionBright: '#30d158',
  danger: '#ff453a',
  warn: '#ff9f0a',
  gold: '#ffd60a',
} as const;

// Montserrat (display) for headings, titles, labels and buttons; Inter (made for small screen
// text) for descriptions and body copy, where Montserrat Regular looked thin and cramped.
export const fonts = {
  regular: 'Montserrat_400Regular',
  bold: 'Montserrat_700Bold',
  extraBold: 'Montserrat_800ExtraBold',
  black: 'Montserrat_900Black',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
} as const;

// Text presets with explicit line heights (RN's default is the font's tight minimum, which made
// titles and the line under them look stuck together). Nothing below 12px.
export const typography = {
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  detail: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  caption: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 17 },
} as const;

// Space for the floating tab bar (and the sync button above it) at the bottom of tab screens.
export const TAB_BAR_HEIGHT = 64;
export const TAB_BAR_GAP = 12;
export const TAB_SCREEN_BOTTOM_PADDING = TAB_BAR_HEIGHT + TAB_BAR_GAP + 84;
