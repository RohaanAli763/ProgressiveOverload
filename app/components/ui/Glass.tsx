import React, { createContext, type RefObject } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type View as RNView,
  type ViewStyle,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useA11y } from '../../accessibility/A11yContext';
import { colors, fonts, glass, radii } from '../../theme/glass';
import { MIN_TOUCH_TARGET } from '../../theme/tokens';

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

// ── Blur target ────────────────────────────────────────────────────────────────
// On Android a BlurView can only blur what is inside a BlurTargetView, so screens wrap their
// scrolling content in one and floating chrome (tab bar, sheets) blurs it through this context.

export const BlurTargetContext = createContext<RefObject<RNView | null> | null>(null);

// ── Background ─────────────────────────────────────────────────────────────────
// Plain solid background (palette bg, or black in high contrast).

export function AppBackground(_props: { variant?: 'default' | 'calm' }) {
  const { prefs } = useA11y();
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: prefs.highContrast ? '#000000' : colors.bg }]}
    />
  );
}

// ── Glass panel ───────────────────────────────────────────────────────────────

type Tone = 'default' | 'strong' | 'accent' | 'action' | 'danger' | 'warn';

const toneFill: Record<Tone, { backgroundColor: string; borderColor: string }> = {
  default: { backgroundColor: glass.fill, borderColor: glass.border },
  strong: { backgroundColor: glass.fillStrong, borderColor: glass.border },
  accent: { backgroundColor: glass.accentFill, borderColor: glass.accentBorder },
  action: { backgroundColor: glass.actionFill, borderColor: glass.actionBorder },
  danger: { backgroundColor: glass.dangerFill, borderColor: glass.dangerBorder },
  warn: { backgroundColor: glass.warnFill, borderColor: glass.warnBorder },
};

// Kept so existing callers compile; surfaces are flat now, so it draws nothing.
export function Sheen(_props: { radius?: number }) {
  return null;
}

export function GlassCard({
  children,
  style,
  tone = 'default',
  radius = radii.lg,
  blur: _blur,
  ...rest
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  radius?: number;
  blur?: boolean; // ignored: surfaces are solid now (kept so callers compile)
} & Omit<React.ComponentProps<typeof View>, 'style'>) {
  const { prefs } = useA11y();
  if (prefs.highContrast) {
    return (
      <View style={[styles.panel, { borderRadius: radius }, hc.panel, style]} {...rest}>
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.panel, { borderRadius: radius }, toneFill[tone], style]} {...rest}>
      {children}
    </View>
  );
}

// A pressable glass panel (cards you tap). Shrinks slightly when pressed.
export function GlassPressable({
  children,
  style,
  tone = 'default',
  radius = radii.lg,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  radius?: number;
}) {
  const { prefs } = useA11y();
  return (
    <Pressable
      {...rest}
      style={({ pressed }) => [
        styles.panel,
        { borderRadius: radius },
        prefs.highContrast ? hc.panel : toneFill[tone],
        style,
        pressed && styles.pressedPanel,
        pressed && !prefs.highContrast && { backgroundColor: glass.fillPressed },
      ]}
    >
      {children}
    </Pressable>
  );
}

// ── Buttons ───────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'accent' | 'glass' | 'danger';

export function GlassButton({
  label,
  icon,
  onPress,
  variant = 'glass',
  size = 'md',
  loading = false,
  disabled = false,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityHint,
  iconRight = false,
}: {
  label?: string;
  icon?: IconName;
  onPress?: () => void;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  iconRight?: boolean;
}) {
  const { prefs } = useA11y();
  const isHc = prefs.highContrast;
  const h = size === 'sm' ? 40 : size === 'lg' ? 56 : MIN_TOUCH_TARGET;
  const fg =
    variant === 'primary'
      ? '#ffffff'
      : variant === 'accent'
        ? isHc ? '#79c0ff' : colors.accent
        : variant === 'danger'
          ? '#ffffff'
          : isHc ? '#ffffff' : colors.text;
  const fontSize = size === 'sm' ? 12 : size === 'lg' ? 15 : 13;
  const iconSize = size === 'sm' ? 16 : 20;

  const variantStyle: ViewStyle =
    variant === 'primary'
      ? isHc ? { backgroundColor: '#116329', borderColor: '#ffffff' } : styles.btnPrimary
      : variant === 'accent'
        ? isHc ? { backgroundColor: '#000000', borderColor: '#79c0ff' } : { backgroundColor: glass.accentFill, borderColor: glass.accentBorder }
        : variant === 'danger'
          ? isHc ? { backgroundColor: '#8e1519', borderColor: '#ffffff' } : { backgroundColor: '#d70015', borderColor: 'transparent' }
          : isHc ? { backgroundColor: '#000000', borderColor: '#d0d7de' } : { backgroundColor: glass.fillSubtle, borderColor: glass.border };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      hitSlop={h < MIN_TOUCH_TARGET ? (MIN_TOUCH_TARGET - h) / 2 : undefined}
      style={({ pressed }) => [
        styles.btn,
        { minHeight: h, paddingHorizontal: label ? (size === 'sm' ? 14 : 20) : 0, minWidth: label ? undefined : h },
        variantStyle,
        (disabled || loading) && styles.btnDisabled,
        style,
        pressed && styles.pressedBtn,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={[styles.btnInner, iconRight && { flexDirection: 'row-reverse' }]}>
          {icon && <MaterialIcons name={icon} size={iconSize} color={fg} />}
          {label ? (
            <Text maxFontSizeMultiplier={1.4} style={[styles.btnText, { color: fg, fontSize }, textStyle]}>
              {label}
            </Text>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

// Round glass icon button (header actions, close, etc). Always at least 48dp to touch.
export function GlassIconButton({
  icon,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  size = 44,
  color,
  tone = 'glass',
  style,
  disabled,
}: {
  icon: IconName;
  onPress?: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  size?: number;
  color?: string;
  tone?: 'glass' | 'accent' | 'clear';
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const { prefs } = useA11y();
  const isHc = prefs.highContrast;
  const bg =
    tone === 'clear'
      ? 'transparent'
      : isHc
        ? '#000000'
        : tone === 'accent'
          ? glass.accentFill
          : glass.fillSubtle;
  const border =
    tone === 'clear' ? 'transparent' : isHc ? '#d0d7de' : tone === 'accent' ? glass.accentBorder : glass.border;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={size < MIN_TOUCH_TARGET ? (MIN_TOUCH_TARGET - size) / 2 : undefined}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderColor: border },
        disabled && styles.btnDisabled,
        style,
        pressed && styles.pressedBtn,
      ]}
    >
      <MaterialIcons
        name={icon}
        size={Math.round(size * 0.5)}
        color={color ?? (isHc ? '#ffffff' : tone === 'accent' ? colors.accent : colors.text)}
      />
    </Pressable>
  );
}

// Small rounded label (muscle group tags, statuses).
export function GlassChip({
  label,
  icon,
  tone = 'default',
  style,
}: {
  label: string;
  icon?: IconName;
  tone?: 'default' | 'accent' | 'action' | 'warn';
  style?: StyleProp<ViewStyle>;
}) {
  const { prefs } = useA11y();
  const isHc = prefs.highContrast;
  const t = {
    default: { bg: glass.fillSubtle, border: glass.border, fg: colors.muted },
    accent: { bg: glass.accentFill, border: glass.accentBorder, fg: colors.accent },
    action: { bg: glass.actionFill, border: glass.actionBorder, fg: colors.actionBright },
    warn: { bg: glass.warnFill, border: glass.warnBorder, fg: colors.warn },
  }[tone];
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: isHc ? '#000000' : t.bg, borderColor: isHc ? '#d0d7de' : t.border },
        style,
      ]}
    >
      {icon && <MaterialIcons name={icon} size={12} color={isHc ? '#ffffff' : t.fg} />}
      <Text maxFontSizeMultiplier={1.3} style={[styles.chipText, { color: isHc ? '#ffffff' : t.fg }]}>
        {label}
      </Text>
    </View>
  );
}

// Uppercase section label with letter spacing (the app's heading style).
export function SectionLabel({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const { prefs } = useA11y();
  return (
    <Text accessibilityRole="header" style={[styles.section, prefs.highContrast && { color: '#d0d7de' }, style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  pressedPanel: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  btn: {
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnPrimary: {
    backgroundColor: colors.action,
    borderColor: 'transparent',
  },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnText: { fontFamily: fonts.bold, letterSpacing: 0.4 },
  btnDisabled: { opacity: 0.5 },
  pressedBtn: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  iconBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  chipText: { fontSize: 11, fontFamily: fonts.bold, letterSpacing: 0.4 },
  section: {
    color: colors.muted,
    fontSize: 11,
    fontFamily: fonts.extraBold,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
});

// High contrast: solid black panels with a light border (no transparency).
const hc = StyleSheet.create({
  panel: { backgroundColor: '#121214', borderColor: '#d0d7de', borderTopColor: '#d0d7de' },
});
