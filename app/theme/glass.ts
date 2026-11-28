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
  fill: '#161b22', // cards (palette.surface)
  fillStrong: '#161b22', // sheets, menus
  fillPressed: '#21262d',
  fillSubtle: '#21262d', // chips, inputs on top of a panel
  border: '#30363d', // palette.border
  borderTop: '#30363d',
  sheen: ['rgba(255, 255, 255, 0.10)', 'rgba(255, 255, 255, 0.025)', 'rgba(255, 255, 255, 0)'] as const,
  // tinted glass
  accentFill: '#213145',
  accentBorder: '#32557f',
  actionFill: '#1a3328',
  actionBorder: '#286237',
  dangerFill: '#312127',
  dangerBorder: '#703132',
  warnFill: '#302d22',
  warnBorder: '#745a22',
  // the green action button
  actionGradient: ['#238636', '#238636'] as const,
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
