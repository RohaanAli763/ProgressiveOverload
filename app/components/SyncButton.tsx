import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useA11y, useTheme, themed } from '../accessibility/A11yContext';
import { triggerHaptic } from '../input/haptics';
import { useSyncStatus, type SyncOutcome } from '../services/offlineSync';
import { GlassCard } from './ui/Glass';
import { fonts, radii } from '../theme/glass';

const SIZE = 44;

const MESSAGES: Record<SyncOutcome, { text: string; icon: React.ComponentProps<typeof MaterialIcons>['name']; color: 'actionBright' | 'danger' | 'warn' | 'accent' }> = {
  synced: { text: 'All synced', icon: 'cloud-done', color: 'actionBright' },
  offline: { text: "You're offline. Changes are safe on this phone.", icon: 'cloud-off', color: 'warn' },
  waiting: { text: 'Some changes are still waiting. Retrying soon.', icon: 'schedule', color: 'accent' },
  failed: { text: "Some changes couldn't sync. Hold the button for details.", icon: 'error-outline', color: 'danger' },
};

// Manual sync, in the header (user control and freedom: syncing also happens on
// its own, but the user can force it and see the result). Tap = sync now; hold = details sheet.
// The badge shows how many changes are waiting (visibility of system status).
export default function SyncButton({
  onSync,
  onOpenDetails,
}: {
  onSync: () => Promise<SyncOutcome>;
  onOpenDetails: () => void;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const { online, pending, failed, syncing } = useSyncStatus();
  const { prefs } = useA11y();
  const hc = prefs.highContrast;
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ key: number; outcome: SyncOutcome } | null>(null);
  const [spin] = useState(() => new Animated.Value(0));
  const spinning = busy || syncing;

  useEffect(() => {
    if (!spinning || prefs.reduceMotion) return;
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [spinning, prefs.reduceMotion, spin]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  const handlePress = async () => {
    if (busy) return;
    triggerHaptic('tick');
    setBusy(true);
    try {
      const outcome = await onSync();
      setToast({ key: Date.now(), outcome });
      AccessibilityInfo.announceForAccessibility(MESSAGES[outcome].text);
      if (outcome === 'failed') triggerHaptic('error');
    } finally {
      setBusy(false);
    }
  };

  const icon = !online ? 'cloud-off' : failed > 0 ? 'sync-problem' : 'sync';
  const iconColor = !online ? theme.warn : failed > 0 ? theme.danger : hc ? '#79c0ff' : theme.accent;
  const count = pending + failed;
  const label = [
    'Sync now',
    !online ? 'offline' : null,
    pending > 0 ? `${pending} ${pending === 1 ? 'change' : 'changes'} waiting` : 'everything synced',
    failed > 0 ? `${failed} couldn't sync` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const msg = toast ? MESSAGES[toast.outcome] : null;

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      {msg && (
        <GlassCard blur tone="strong" radius={radii.md} style={[styles.toast, hc && styles.fabHC]} accessibilityLiveRegion="polite">
          <MaterialIcons name={msg.icon} size={18} color={theme[msg.color]} />
          <Text style={styles.toastText}>{msg.text}</Text>
        </GlassCard>
      )}
      <Pressable
        onPress={handlePress}
        onLongPress={onOpenDetails}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Double tap to sync. Double tap and hold for sync details."
        accessibilityState={{ busy: spinning }}
        accessibilityActions={[{ name: 'activate' }, { name: 'longpress', label: 'Show sync details' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') onOpenDetails();
          else void handlePress();
        }}
        hitSlop={2}
        style={({ pressed }) => [pressed && (prefs.reduceMotion ? {opacity: 0.75} : styles.pressed)]}
      >
        <GlassCard blur radius={SIZE / 2} tone={failed > 0 ? 'danger' : !online ? 'warn' : 'accent'} style={[styles.fab, hc && styles.fabHC]}>
          <Animated.View style={spinning && !prefs.reduceMotion ? { transform: [{ rotate }] } : undefined}>
            <MaterialIcons name={icon} size={22} color={iconColor} />
          </Animated.View>
        </GlassCard>
        {count > 0 && (
          <View style={[styles.badge, failed > 0 && styles.badgeFailed]} importantForAccessibility="no-hide-descendants">
            <Text style={styles.badgeText} maxFontSizeMultiplier={1.2}>
              {count > 99 ? '99+' : count}
            </Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  wrap: { zIndex: 40 },
  fab: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.surface,
  },
  fabHC: { backgroundColor: theme.bg },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: theme.bg,
  },
  badgeFailed: { backgroundColor: theme.danger },
  badgeText: { color: theme.bg, fontSize: 11, fontFamily: fonts.black },
  toast: {
    position: 'absolute', top: 52, right: -50, width: 260,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    maxWidth: 320,
    backgroundColor: theme.surface,
  },
  toastText: { flexShrink: 1, color: theme.text, fontSize: 13, fontFamily: fonts.bold, lineHeight: 18 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.95 }] },
}));
