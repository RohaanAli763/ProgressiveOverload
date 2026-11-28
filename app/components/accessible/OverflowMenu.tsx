import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { MIN_TOUCH_TARGET } from '../../theme/tokens';
import { useA11y } from '../../accessibility/A11yContext';
import GlassSheet from '../ui/GlassSheet';
import { GlassButton } from '../ui/Glass';

// Hick's law: keep 1-2 primary actions visible, move rarer ones behind a ⋮ button.
// Opens as a bottom sheet with full-width rows: easier to hit one-handed than a small dropdown.
export type MenuItem = {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  destructive?: boolean;
  onPress: () => void;
};

export default function OverflowMenu({
  items,
  title,
  accessibilityLabel,
}: {
  items: MenuItem[];
  title: string;
  accessibilityLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const { prefs } = useA11y();
  const hc = prefs.highContrast;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={4}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <MaterialIcons name="more-horiz" size={22} color={hc ? '#ffffff' : '#8b949e'} />
      </Pressable>

      <GlassSheet visible={open} onClose={() => setOpen(false)} title={title} closeLabel="Close menu">
        <View style={styles.list}>
          {items.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => {
                setOpen(false);
                item.onPress();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.item, hc && hcStyles.item, pressed && styles.itemPressed]}
            >
              <View style={[styles.iconWrap, item.destructive && styles.iconWrapDanger, hc && hcStyles.iconWrap]}>
                <MaterialIcons name={item.icon} size={20} color={item.destructive ? '#f85149' : hc ? '#79c0ff' : '#58a6ff'} />
              </View>
              <Text style={[styles.itemText, hc && hcStyles.text, item.destructive && styles.itemTextDestructive]}>
                {item.label}
              </Text>
              <MaterialIcons name="chevron-right" size={20} color={hc ? '#d0d7de' : '#8b949e'} />
            </Pressable>
          ))}
        </View>
        <GlassButton label="Cancel" variant="glass" onPress={() => setOpen(false)} style={styles.cancel} />
      </GlassSheet>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: MIN_TOUCH_TARGET - 8,
    height: MIN_TOUCH_TARGET - 8,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(240, 246, 252, 0.05)',
  },
  list: { gap: 8 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(240, 246, 252, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(240, 246, 252, 0.08)',
  },
  itemPressed: { backgroundColor: 'rgba(88, 166, 255, 0.12)' },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(88, 166, 255, 0.14)',
  },
  iconWrapDanger: { backgroundColor: 'rgba(248, 81, 73, 0.14)' },
  itemText: { flex: 1, color: '#f0f6fc', fontSize: 16, fontFamily: 'Montserrat_700Bold' },
  itemTextDestructive: { color: '#f85149' },
  cancel: { marginTop: 12 },
  pressed: { opacity: 0.75 },
});

// High contrast overrides (highContrastPalette in tokens.ts).
const hcStyles = StyleSheet.create({
  item: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  iconWrap: { backgroundColor: '#000000', borderWidth: 1, borderColor: '#79c0ff' },
  text: { color: '#ffffff' },
});
