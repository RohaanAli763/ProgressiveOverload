import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSyncStatus } from '../../services/offlineSync';
import { useA11y, useTheme, themed } from '../../accessibility/A11yContext';
import { fonts, radii } from '../../theme/glass';

// Visibility of system status (Norman): shows when the phone is offline or changes are still
// waiting to sync, so the user trusts that nothing was lost. Hidden when all is synced.
// Tapping it opens the sync details sheet (when the screen provides `onPress`).
export default function SyncPill({ onPress }: { onPress?: () => void }) {
  const theme = useTheme();
  const styles = useStyles();
  const { online, pending, failed } = useSyncStatus();
  const { prefs } = useA11y();
  const hc = prefs.highContrast;
  if (online && pending === 0 && failed === 0) return null;

  const waiting = `${pending} ${pending === 1 ? 'change' : 'changes'} waiting`;
  const text =
    failed > 0
      ? `${failed} couldn't sync · tap for details`
      : online
        ? `Syncing · ${waiting}`
        : pending > 0
          ? `Offline · ${waiting}`
          : 'Offline · saving on this phone';
  const tone = failed > 0 ? 'danger' : online ? 'syncing' : 'offline';
  const color = { danger: theme.danger, syncing: theme.accent, offline: theme.warn }[tone];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.pill, hc ? styles.hc : styles[tone], { borderColor: color }, pressed && styles.pressed]}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={text}
      accessibilityHint={onPress ? 'Shows what is waiting to sync' : undefined}
      accessibilityLiveRegion="polite"
    >
      <MaterialIcons name={failed > 0 ? 'error-outline' : online ? 'cloud-upload' : 'cloud-off'} size={15} color={color} />
      <Text style={[styles.text, { color }]} maxFontSizeMultiplier={1.3}>
        {text}
      </Text>
    </Pressable>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  offline: { backgroundColor: theme.warnFill },
  syncing: { backgroundColor: theme.tint },
  danger: { backgroundColor: theme.dangerFill },
  hc: { backgroundColor: theme.bg },
  text: { fontSize: 12, fontFamily: fonts.bold },
  pressed: { opacity: 0.75 },
}));
