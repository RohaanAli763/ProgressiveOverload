// Design tokens. Colors are still hardcoded per file; in high contrast mode the gym screens
// (workout, wheels, rest timer, Home, tab bar) layer `highContrastPalette` overrides on top.

export const MIN_TOUCH_TARGET = 48; // dp, Android guideline (Fitts's law: bigger + closer = faster)

// Contrast ratios against bg are noted for the report (WCAG AA text = 4.5:1, AAA = 7:1).
export const palette = {
  bg: '#000000',
  tabBar: '#0a0a0a',
  surface: '#1c1c1e', // cards
  border: '#38383a',
  text: '#e5e5ea', // 16.7:1
  muted: '#98989f', // 7.3:1 (5.9:1 on cards)
  placeholder: '#8e8e93', // 6.4:1
  accent: '#409cff', // 7.4:1 (iOS blue, the higher-contrast variant)
  action: '#228639', // white text on it: 4.6:1
} as const;

export type Palette = { [K in keyof typeof palette]: string };

// WCAG AAA (7:1) variant for low vision / glare in bright gyms.
export const highContrastPalette: Palette = {
  bg: '#000000',
  tabBar: '#000000',
  surface: '#121214',
  border: '#d0d7de',
  text: '#ffffff', // 21:1
  muted: '#d0d7de', // 14.5:1
  placeholder: '#d0d7de',
  accent: '#79c0ff', // 10.8:1
  action: '#116329', // white text on it: 7.4:1
};
