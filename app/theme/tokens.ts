export const MIN_TOUCH_TARGET = 48; // dp, Android guideline (Fitts's law: bigger + closer = faster)


export const themes = {
  volt: {
    muscles: { good: '#BEED70', declining: '#FF868D', idle: '#7EBED7', neutral: '#989EA8' },
    bg: '#090C11', surface: '#151A21', raised: '#212833', tabBar: '#161D25', border: '#303946',
    text: '#F5F8FC', muted: '#ABB7C7', placeholder: '#A1AFC1',
    accent: '#C1FC57', tint: '#29381E', onAccent: '#121C05', secondary: '#74DDFF',
    action: '#19754F', actionBright: '#63E9AB', actionFill: '#13352B',
    danger: '#FF9094', dangerFill: '#40232C', warn: '#FFC568', warnFill: '#3D311E',
    activity: ['#364B27', '#526F29', '#8CBF38', '#C1FC57'], hero: '#203342', light: false,
  },
  apex: {
    muscles: { good: '#309777', declining: '#DF405A', idle: '#798EBC', neutral: '#98999F' },
    bg: '#F3F4F7', surface: '#FFFFFF', raised: '#EBEDF2', tabBar: '#FFFFFF', border: '#D6DAE2',
    text: '#171922', muted: '#525969', placeholder: '#616777',
    accent: '#C21433', tint: '#FFE3E9', onAccent: '#FFFFFF', secondary: '#3F5687',
    action: '#11724F', actionBright: '#076747', actionFill: '#D5F4E6',
    danger: '#B41226', dangerFill: '#FFE0E4', warn: '#874000', warnFill: '#FFEBD0',
    activity: ['#FFD7DC', '#FFA4AE', '#D72747', '#A00D2C'], hero: '#F8CDD4', light: true,
  },
  dusk: {
    muscles: { good: '#FFB388', declining: '#F76B9A', idle: '#B298EF', neutral: '#9C98AC' },
    bg: '#120E21', surface: '#211C35', raised: '#332B4B', tabBar: '#27203F', border: '#443960',
    text: '#F8F5FF', muted: '#C5BBD9', placeholder: '#B9AFD1',
    accent: '#FFAB8F', tint: '#492E3B', onAccent: '#2B1122', secondary: '#C3A3FF',
    action: '#19754F', actionBright: '#7BE7B9', actionFill: '#20383D',
    danger: '#FF92A9', dangerFill: '#50243C', warn: '#FFCF82', warnFill: '#453039',
    activity: ['#51316A', '#824B91', '#DF98C0', '#FFBEA0'], hero: '#50377D', light: false,
  },
} as const;

export type ThemeName = keyof typeof themes;
export type Palette = {
  [K in keyof typeof themes.volt]: K extends 'light' ? boolean :
    K extends 'activity' ? readonly string[] :
    K extends 'muscles' ? Record<keyof typeof themes.volt.muscles, string> : string;
};
export const palette = themes.volt;
export const highContrastPalette: Palette = {
  ...palette, activity: ['#1D3A59', '#1A5587', '#88CDFD', '#D6F1FF'], bg: '#000000', tabBar: '#000000', surface: '#121214', raised: '#202024',
  muscles: { good: '#B6FF58', declining: '#FF6868', idle: '#63BCFF', neutral: '#929292' },
  border: '#d0d7de', text: '#ffffff', muted: '#d0d7de', placeholder: '#d0d7de',
  accent: '#79c0ff', tint: '#122338', onAccent: '#000000', action: '#116329',
};
