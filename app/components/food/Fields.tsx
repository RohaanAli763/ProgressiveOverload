// Form pieces shared by the food and goal screens.
import React from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useA11y } from '../../accessibility/A11yContext';
import { colors, fonts, glass, radii } from '../../theme/glass';
import { MIN_TOUCH_TARGET } from '../../theme/tokens';

export const toNumber = (text: string) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  const { prefs, colors: palette } = useA11y();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.placeholder}
        style={[styles.input, { color: palette.text }, prefs.highContrast && styles.hc]}
        {...input}
      />
    </View>
  );
}

// One box holding the same value in several units, split by lines.
export function SplitField({ label, parts }: { label: string; parts: ({ unit: string } & TextInputProps)[] }) {
  const { prefs, colors: palette } = useA11y();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <View style={[styles.box, prefs.highContrast && styles.hc]}>
        {parts.map(({ unit, ...input }, i) => (
          <View key={unit} style={[styles.part, i > 0 && styles.divider]}>
            <TextInput
              accessibilityLabel={`${label} in ${unit}`}
              placeholderTextColor={palette.placeholder}
              style={[styles.partInput, { color: palette.text }]}
              {...input}
            />
            <Text style={[styles.unit, { color: palette.muted }]}>{unit}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// Pick one. The selected chip has a tick as well as the color.
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  column,
  split,
}: {
  label: string;
  options: readonly { key: T; label: string; hint?: string }[];
  value: T;
  onChange: (key: T) => void;
  column?: boolean;
  split?: boolean; // one box, options divided by lines
}) {
  const { prefs, colors: palette } = useA11y();
  const hc = prefs.highContrast;
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <View
        style={split ? [styles.box, hc && styles.hc] : column ? styles.column : styles.row}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        {options.map((o, i) => {
          const on = o.key === value;
          return (
            <Pressable
              key={o.key}
              onPress={() => onChange(o.key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [
                styles.chip,
                column && styles.chipWide,
                on && styles.chipOn,
                hc && styles.chipHc,
                hc && on && { borderColor: palette.accent },
                split && styles.segment,
                split && i > 0 && styles.divider,
                pressed && styles.pressed,
              ]}
            >
              {on && <MaterialIcons name="check" size={16} color={palette.accent} />}
              <View style={column ? styles.chipCopy : undefined}>
                <Text style={[styles.chipText, { color: on ? palette.accent : palette.text }]}>{o.label}</Text>
                {o.hint ? <Text style={[styles.chipHint, { color: palette.muted }]}>{o.hint}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  label: { fontSize: 12, lineHeight: 17, fontFamily: fonts.extraBold, letterSpacing: 1.2, textTransform: 'uppercase' },
  input: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    backgroundColor: glass.fillSubtle, // visible on black and inside cards
    fontSize: 16,
    fontFamily: fonts.bodyMedium,
    textAlign: 'center',
  },
  box: {
    flexDirection: 'row',
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: glass.fillSubtle,
  },
  part: { flex: 1, justifyContent: 'center' },
  // Padded the same on both sides so the number stays centred beside its unit.
  partInput: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 28,
    textAlign: 'center',
    fontSize: 16,
    fontFamily: fonts.bodyMedium,
  },
  unit: {
    position: 'absolute',
    right: 10,
    pointerEvents: 'none',
    fontSize: 12,
    lineHeight: 17,
    fontFamily: fonts.bodyMedium,
  },
  divider: { borderLeftWidth: 1, borderLeftColor: colors.muted },
  segment: { flex: 1, paddingHorizontal: 4, borderRadius: 0, borderWidth: 0 },
  hc: { backgroundColor: '#000000', borderWidth: 1, borderColor: '#d0d7de' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  column: { gap: 8 },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    backgroundColor: glass.fill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipWide: { justifyContent: 'flex-start', borderRadius: radii.md, paddingVertical: 8 },
  chipOn: { backgroundColor: glass.accentFill },
  chipHc: { backgroundColor: '#000000', borderColor: colors.text },
  chipCopy: { flex: 1, gap: 2 },
  chipText: { fontSize: 13, lineHeight: 19, fontFamily: fonts.bold },
  chipHint: { fontSize: 12, lineHeight: 17, fontFamily: fonts.body },
  pressed: { opacity: 0.75 },
});
