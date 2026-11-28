import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useA11y } from '../accessibility/A11yContext';
import { triggerHaptic } from '../input/haptics';
import { useSyncStatus, type SyncOutcome } from '../services/offlineSync';
import { GlassCard } from './ui/Glass';
import { colors, fonts, glass, radii } from '../theme/glass';

const SIZE = 56;

const MESSAGES: Record<SyncOutcome, { text: string; icon: React.ComponentProps<typeof MaterialIcons>['name']; color: string }> = {
  synced: { text: 'All synced', icon: 'cloud-done', color: colors.actionBright },
  offline: { text: "You're offline. Changes are safe on this phone.", icon: 'cloud-off', color: colors.warn },
  waiting: { text: 'Some changes are still waiting. Retrying soon.', icon: 'schedule', color: colors.accent },
  failed: { text: "Some changes couldn't sync. Hold the button for details.", icon: 'error-outline', color: colors.danger },
};

// Manual sync, bottom right above the tab bar (user control and freedom: syncing also happens on
// its own, but the user can force it and see the result). Tap = sync now; hold = details sheet.
// The badge shows how many changes are waiting (visibility of system status).
export default function SyncButton({
  onSync,
  onOpenDetails,
  bottom,
}: {
  onSync: () => Promise<SyncOutcome>;
  onOpenDetails: () => void;
  bottom: number;
}) {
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
  const iconColor = !online ? colors.warn : failed > 0 ? colors.danger : hc ? '#79c0ff' : colors.accent;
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
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      {msg && (
        <GlassCard blur tone="strong" radius={radii.md} style={[styles.toast, hc && styles.fabHC]} accessibilityLiveRegion="polite">
          <MaterialIcons name={msg.icon} size={18} color={msg.color} />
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
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <GlassCard blur radius={SIZE / 2} tone={failed > 0 ? 'danger' : !online ? 'warn' : 'accent'} style={[styles.fab, hc && styles.fabHC]}>
          <Animated.View style={spinning && !prefs.reduceMotion ? { transform: [{ rotate }] } : undefined}>
            <MaterialIcons name={icon} size={26} color={iconColor} />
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

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 16,
    left: 16,
    alignItems: 'flex-end',
    gap: 10,
    zIndex: 40,
  },
  fab: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(24, 44, 70, 0.78)',
  },
  fabHC: { backgroundColor: '#000000' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  badgeFailed: { backgroundColor: colors.danger },
  badgeText: { color: '#0b141c', fontSize: 11, fontFamily: fonts.black },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    maxWidth: 320,
    backgroundColor: glass.fillStrong,
  },
  toastText: { flexShrink: 1, color: colors.text, fontSize: 13, fontFamily: fonts.bold, lineHeight: 18 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.95 }] },
});
