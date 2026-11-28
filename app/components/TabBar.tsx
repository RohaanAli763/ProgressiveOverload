import React from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useA11y } from '../accessibility/A11yContext';
import { GlassCard } from './ui/Glass';
import { colors, fonts, glass, radii, TAB_BAR_HEIGHT } from '../theme/glass';

const tabs = [
  { key: 'home', label: 'Workouts', icon: 'fitness-center' },
  { key: 'history', label: 'History', icon: 'insights' },
  { key: 'account', label: 'Account', icon: 'person' },
];

// Floating glass tab bar. The active tab sits in a lit "lens" capsule (clear selected state,
// not color alone: the capsule, the filled background and the bold label all change).
export default function TabBar({ activeTab, setActiveTab }: { activeTab: string; setActiveTab: (k: any) => void }) {
  const { prefs, colors: palette } = useA11y();
  const hc = prefs.highContrast;

  return (
    <GlassCard blur radius={radii.pill} style={[styles.bar, hc && hcStyles.bar]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => setActiveTab(tab.key)}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              styles.tab,
              isActive && (hc ? hcStyles.tabActive : styles.tabActive),
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons name={tab.icon as any} size={22} color={isActive ? palette.accent : palette.muted} />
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
      <View pointerEvents="none" style={styles.edge} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 4,
    backgroundColor: 'rgba(15, 23, 32, 0.72)',
  },
  tab: {
    flex: 1,
    height: TAB_BAR_HEIGHT - 12,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabActive: {
    backgroundColor: glass.accentFill,
    borderColor: 'rgba(88, 166, 255, 0.30)',
    borderTopColor: 'rgba(160, 205, 255, 0.45)',
  },
  label: {
    color: colors.muted,
    fontSize: 10,
    fontFamily: fonts.bold,
    letterSpacing: 0.3,
  },
  labelActive: { color: colors.accent, fontFamily: fonts.extraBold },
  edge: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  pressed: { opacity: 0.75 },
});

// High contrast overrides (highContrastPalette in tokens.ts).
const hcStyles = StyleSheet.create({
  bar: { backgroundColor: '#000000' },
  tabActive: { backgroundColor: '#000000', borderColor: '#79c0ff' },
  label: { color: '#d0d7de', fontSize: 11 },
  labelActive: { color: '#79c0ff' },
});
