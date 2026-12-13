import { themes, highContrastPalette } from './tokens';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

for (const [name, t] of Object.entries({ ...themes, highContrastPalette })) {
  test(`${name} keeps navigation, body copy and calendar numbers legible`, () => {
    for (const surface of [t.bg, t.surface, t.raised, t.tabBar]) {
      for (const ink of [t.text, t.muted, t.accent]) {
        expect(contrast(ink, surface)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(t.accent, t.onAccent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.accent, t.tint)).toBeGreaterThanOrEqual(4.5);
    t.activity.forEach((color, index) => {
      expect(contrast(color, index < 2 ? t.text : t.onAccent)).toBeGreaterThanOrEqual(4.5);
    });
  });
}
