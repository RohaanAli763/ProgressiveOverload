import { triggerHaptic } from '../input/haptics';
import React from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useA11y, themed } from '../accessibility/A11yContext';
import { GlassCard } from './ui/Glass';
import { fonts, radii, TAB_BAR_HEIGHT } from '../theme/glass';

const tabs = [
  { key: 'home', label: 'Workouts', icon: 'fitness-center' },
  { key: 'status', label: 'Status', icon: 'accessibility-new' },
  { key: 'food', label: 'Food', icon: 'restaurant' },
  { key: 'history', label: 'History', icon: 'insights' },
] as const;

export const TAB_ORDER = tabs.map(tab => tab.key);

// Floating glass tab bar. The active tab sits in a lit "lens" capsule (clear selected state,
// not color alone: the capsule, the filled background and the bold label all change).
export default function TabBar({ activeTab, setActiveTab }: { activeTab: string; setActiveTab: (k: (typeof TAB_ORDER)[number]) => void }) {
  const styles = useStyles();
  const { prefs, colors: palette } = useA11y();
  const hc = prefs.highContrast;

  return (
    <GlassCard blur radius={radii.pill} style={[styles.bar, hc && hcStyles.bar]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => { if (!isActive) triggerHaptic('tick'); setActiveTab(tab.key); }}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              styles.tab,
              isActive && (hc ? hcStyles.tabActive : styles.tabActive),
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons name={tab.icon} size={22} color={isActive ? (hc ? palette.accent : palette.onAccent) : palette.muted} />
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.label,
                hc && hcStyles.label,
                isActive && styles.labelActive,
                isActive && hc && hcStyles.labelActive,
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </GlassCard>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  bar: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 4,
    backgroundColor: theme.tabBar,
  },
  tab: {
    flex: 1,
    height: TAB_BAR_HEIGHT - 12,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabActive: {
    backgroundColor: theme.accent,
    borderColor: 'transparent',
  },
  label: {
    color: theme.muted,
    fontSize: 12, lineHeight: 17,
    fontFamily: fonts.bold,
    letterSpacing: 0.3,
  },
  labelActive: { color: theme.onAccent, fontFamily: fonts.extraBold },
  pressed: { opacity: 0.75 },
}));

// High contrast overrides (highContrastPalette in tokens.ts).
const hcStyles = StyleSheet.create({
  bar: { backgroundColor: '#000000' },
  tabActive: { backgroundColor: '#000000', borderColor: '#79c0ff' },
  label: { color: '#d0d7de', fontSize: 12 },
  labelActive: { color: '#79c0ff' },
});
