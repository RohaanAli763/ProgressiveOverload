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
import { useA11y, useTheme, themed } from '../../accessibility/A11yContext';
import { fonts, glass, radii } from '../../theme/glass';
import { MIN_TOUCH_TARGET, type Palette } from '../../theme/tokens';

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

// ── Blur target ────────────────────────────────────────────────────────────────
// On Android a BlurView can only blur what is inside a BlurTargetView, so screens wrap their
// scrolling content in one and floating chrome (tab bar, sheets) blurs it through this context.

export const BlurTargetContext = createContext<RefObject<RNView | null> | null>(null);

// ── Background ─────────────────────────────────────────────────────────────────
// Plain solid background (palette bg, or black in high contrast).

export function AppBackground(_props: { variant?: 'default' | 'calm' }) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }]}
    />
  );
}

// ── Glass panel ───────────────────────────────────────────────────────────────

type Tone = 'default' | 'strong' | 'accent' | 'action' | 'danger' | 'warn';

const getToneFill = (theme: Palette): Record<Tone, { backgroundColor: string; borderColor: string }> => ({
  default: { backgroundColor: theme.surface, borderColor: theme.border },
  strong: { backgroundColor: theme.surface, borderColor: theme.border },
  accent: { backgroundColor: theme.tint, borderColor: glass.accentBorder },
  action: { backgroundColor: theme.actionFill, borderColor: glass.actionBorder },
  danger: { backgroundColor: theme.dangerFill, borderColor: glass.dangerBorder },
  warn: { backgroundColor: theme.warnFill, borderColor: glass.warnBorder },
});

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
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  if (prefs.highContrast) {
    return (
      <View style={[styles.panel, { borderRadius: radius }, hc.panel, style]} {...rest}>
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.panel, { borderRadius: radius }, getToneFill(theme)[tone], style]} {...rest}>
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
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  return (
    <Pressable
      {...rest}
      style={({ pressed }) => [
        styles.panel,
        { borderRadius: radius },
        prefs.highContrast ? hc.panel : getToneFill(theme)[tone],
        style,
        pressed && (prefs.reduceMotion ? styles.dim : styles.pressedPanel),
        pressed && !prefs.highContrast && { backgroundColor: theme.raised },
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
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  const isHc = prefs.highContrast;
  const h = size === 'sm' ? 40 : size === 'lg' ? 56 : MIN_TOUCH_TARGET;
  const fg =
    variant === 'primary'
      ? isHc ? '#fff' : theme.onAccent
      : variant === 'accent'
        ? isHc ? '#79c0ff' : theme.accent
        : variant === 'danger'
          ? '#fff'
          : theme.text;
  const fontSize = size === 'sm' ? 12 : size === 'lg' ? 15 : 13;
  const iconSize = size === 'sm' ? 16 : 20;

  const variantStyle: ViewStyle =
    variant === 'primary'
      ? isHc ? { backgroundColor: '#116329', borderColor: theme.text } : styles.btnPrimary
      : variant === 'accent'
        ? isHc ? { backgroundColor: theme.bg, borderColor: '#79c0ff' } : { backgroundColor: theme.tint, borderColor: glass.accentBorder }
        : variant === 'danger'
          ? isHc ? { backgroundColor: '#8e1519', borderColor: theme.text } : { backgroundColor: '#d70015', borderColor: 'transparent' }
          : isHc ? { backgroundColor: theme.bg, borderColor: '#d0d7de' } : { backgroundColor: theme.raised, borderColor: theme.border };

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
        pressed && (prefs.reduceMotion ? styles.dim : styles.pressedBtn),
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
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  const isHc = prefs.highContrast;
  const bg =
    tone === 'clear'
      ? 'transparent'
      : isHc
        ? theme.bg
        : tone === 'accent'
          ? theme.tint
          : theme.raised;
  const border =
    tone === 'clear' ? 'transparent' : isHc ? '#d0d7de' : tone === 'accent' ? glass.accentBorder : theme.border;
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
        pressed && (prefs.reduceMotion ? styles.dim : styles.pressedBtn),
      ]}
    >
      <MaterialIcons
        name={icon}
        size={Math.round(size * 0.5)}
        color={color ?? (isHc ? theme.text : tone === 'accent' ? theme.accent : theme.text)}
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
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  const isHc = prefs.highContrast;
  const t = {
    default: { bg: theme.raised, border: theme.border, fg: theme.muted },
    accent: { bg: theme.tint, border: glass.accentBorder, fg: theme.accent },
    action: { bg: theme.actionFill, border: glass.actionBorder, fg: theme.actionBright },
    warn: { bg: theme.warnFill, border: glass.warnBorder, fg: theme.warn },
  }[tone];
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: isHc ? theme.bg : t.bg, borderColor: isHc ? '#d0d7de' : t.border },
        style,
      ]}
    >
      {icon && <MaterialIcons name={icon} size={12} color={isHc ? theme.text : t.fg} />}
      <Text maxFontSizeMultiplier={1.3} style={[styles.chipText, { color: isHc ? theme.text : t.fg }]}>
        {label}
      </Text>
    </View>
  );
}

// Uppercase section label with letter spacing (the app's heading style).
export function SectionLabel({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const styles = useStyles();
  const { prefs } = useA11y();
  return (
    <Text accessibilityRole="header" style={[styles.section, prefs.highContrast && { color: '#d0d7de' }, style]}>
      {children}
    </Text>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  panel: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  dim: { opacity: 0.75 },
  pressedPanel: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  btn: {
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnPrimary: {
    backgroundColor: theme.accent,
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
    color: theme.muted,
    fontSize: 11,
    fontFamily: fonts.extraBold,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
}));

// High contrast: solid black panels with a light border (no transparency).
const hc = StyleSheet.create({
  panel: { backgroundColor: '#121214', borderColor: '#d0d7de', borderTopColor: '#d0d7de' },
});
