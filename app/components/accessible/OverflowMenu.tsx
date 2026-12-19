import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { MIN_TOUCH_TARGET } from '../../theme/tokens';
import { useA11y, useTheme, themed } from '../../accessibility/A11yContext';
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
  const theme = useTheme();
  const styles = useStyles();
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
        <MaterialIcons name="more-horiz" size={22} color={hc ? theme.text : theme.muted} />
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
                <MaterialIcons name={item.icon} size={20} color={item.destructive ? theme.danger : hc ? '#79c0ff' : theme.accent} />
              </View>
              <Text style={[styles.itemText, hc && hcStyles.text, item.destructive && styles.itemTextDestructive]}>
                {item.label}
              </Text>
              <MaterialIcons name="chevron-right" size={20} color={hc ? '#d0d7de' : theme.muted} />
            </Pressable>
          ))}
        </View>
        <GlassButton label="Cancel" variant="glass" onPress={() => setOpen(false)} style={styles.cancel} />
      </GlassSheet>
    </>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  trigger: {
    width: MIN_TOUCH_TARGET - 8,
    height: MIN_TOUCH_TARGET - 8,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.raised,
  },
  list: { gap: 8 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemPressed: { backgroundColor: theme.tint },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  iconWrapDanger: { backgroundColor: theme.dangerFill },
  itemText: { flex: 1, color: theme.text, fontSize: 16, fontFamily: 'Montserrat_700Bold' },
  itemTextDestructive: { color: theme.danger },
  cancel: { marginTop: 12 },
  pressed: { opacity: 0.75 },
}));

// High contrast overrides (highContrastPalette in tokens.ts).
const hcStyles = StyleSheet.create({
  item: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  iconWrap: { backgroundColor: '#000000', borderWidth: 1, borderColor: '#79c0ff' },
  text: { color: '#ffffff' },
});
