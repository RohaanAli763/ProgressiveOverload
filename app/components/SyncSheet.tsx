import React, { useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { WorkoutDay } from '../screens/Home';
import { describeQueue } from '../lib/offlineQueue';
import { formatAgo } from '../lib/time';
import { useA11y, useTheme, themed } from '../accessibility/A11yContext';
import {
  discardFailed,
  getFailed,
  getQueue,
  retryFailed,
  useSyncStatus,
  type SyncOutcome,
} from '../services/offlineSync';
import GlassSheet from './ui/GlassSheet';
import { GlassButton, GlassCard, SectionLabel } from './ui/Glass';
import { fonts, radii } from '../theme/glass';

// What is waiting to sync, in plain words, plus what couldn't sync (retry or discard).
export default function SyncSheet({
  visible,
  onClose,
  onSync,
  workoutDays,
}: {
  visible: boolean;
  onClose: () => void;
  onSync: () => Promise<SyncOutcome>;
  workoutDays: WorkoutDay[];
}) {
  const theme = useTheme();
  const styles = useStyles();
  const status = useSyncStatus(); // re-renders as the queue changes
  const { prefs } = useA11y();
  const hc = prefs.highContrast;
  const [busy, setBusy] = useState(false);

  const waiting = describeQueue(getQueue(), workoutDays);
  const failedLines = describeQueue(getFailed(), workoutDays);

  const statusLine = !status.online
    ? 'Offline. Everything you do is saved on this phone and syncs when you are back online.'
    : status.syncing
      ? 'Syncing now…'
      : status.pending > 0
        ? 'Online. Sending your changes…'
        : 'Online. Everything is synced.';

  const run = async (fn: () => Promise<SyncOutcome>) => {
    setBusy(true);
    try {
      const outcome = await fn();
      AccessibilityInfo.announceForAccessibility(
        outcome === 'synced' ? 'All synced' : outcome === 'offline' ? 'Offline, changes kept on this phone' : 'Some changes are still waiting'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassSheet visible={visible} onClose={onClose} title="Sync" subtitle={`Last synced ${formatAgo(status.lastSyncedAt)}`}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <GlassCard tone={status.online ? 'accent' : 'warn'} radius={radii.md} style={styles.statusCard}>
          <MaterialIcons
            name={status.online ? 'cloud-done' : 'cloud-off'}
            size={22}
            color={status.online ? theme.accent : theme.warn}
          />
          <Text style={[styles.statusText, hc && { color: theme.text }]}>{statusLine}</Text>
        </GlassCard>

        <SectionLabel style={styles.section}>Waiting to sync · {waiting.length === 0 ? 'nothing' : status.pending}</SectionLabel>
        {waiting.length === 0 ? (
          <Text style={[styles.empty, hc && { color: '#d0d7de' }]}>No changes waiting.</Text>
        ) : (
          waiting.map((line, i) => (
            <View key={`w${i}`} style={styles.row}>
              <MaterialIcons name="schedule" size={18} color={theme.accent} />
              <Text style={[styles.rowText, hc && { color: theme.text }]}>{line}</Text>
            </View>
          ))
        )}

        {failedLines.length > 0 && (
          <>
            <SectionLabel style={[styles.section, { color: theme.danger }]}>Couldn&apos;t sync</SectionLabel>
            <Text style={[styles.help, hc && { color: '#d0d7de' }]}>
              The server refused these after a few tries (for example, a routine name that already exists). Try again, or
              discard them to keep the rest syncing.
            </Text>
            {failedLines.map((line, i) => (
              <View key={`f${i}`} style={styles.row}>
                <MaterialIcons name="error-outline" size={18} color={theme.danger} />
                <Text style={[styles.rowText, hc && { color: theme.text }]}>{line}</Text>
              </View>
            ))}
            <View style={styles.actions}>
              <GlassButton label="Try again" icon="refresh" variant="accent" onPress={() => run(retryFailed)} style={styles.flex} />
              <GlassButton label="Discard" icon="delete-outline" variant="danger" onPress={discardFailed} style={styles.flex} />
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <GlassButton label="Close" variant="glass" onPress={onClose} style={styles.flex} />
        <GlassButton
          label={status.online ? 'Sync now' : 'Check again'}
          icon="sync"
          variant="primary"
          loading={busy}
          onPress={() => run(onSync)}
          style={styles.flex}
        />
      </View>
    </GlassSheet>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  scroll: { flexGrow: 0 },
  content: { gap: 8, paddingBottom: 8 },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  statusText: { flex: 1, color: theme.text, fontSize: 14, lineHeight: 20, fontFamily: fonts.bold },
  section: { marginTop: 12, marginBottom: 2 },
  empty: { color: theme.muted, fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular' },
  help: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  rowText: { flex: 1, color: theme.text, fontSize: 14, fontFamily: fonts.bold },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 14 },
  flex: { flex: 1 },
}));
