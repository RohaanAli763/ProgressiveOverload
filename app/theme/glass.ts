export const radii = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const glass = {
  accentBorder: 'transparent',
  actionBorder: 'transparent',
  dangerBorder: 'transparent',
  warnBorder: 'transparent',
  scrim: 'rgba(0, 0, 0, 0.62)',
} as const;

export const colors = { muted: '#98989f' } as const;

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

// The dock has its own layout space below each scroll view.
export const TAB_BAR_HEIGHT = 64;
export const TAB_BAR_GAP = 12;
export const TAB_SCREEN_BOTTOM_PADDING = 8;
