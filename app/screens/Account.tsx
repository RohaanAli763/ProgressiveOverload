import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import AccessibilitySettings from './AccessibilitySettings';
import { useSyncStatus } from '../services/offlineSync';
import { formatAgo } from '../lib/time';
import { GlassButton, GlassCard, GlassPressable } from '../components/ui/Glass';
import { TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

interface AccountProps {
  session?: Session | null;
}

export default function Account({ session }: AccountProps) {
  const [signingOut, setSigningOut] = useState(false);
  const [showA11y, setShowA11y] = useState(false);
  const email = session?.user?.email || 'Logged in user';
  const initial = email.charAt(0).toUpperCase();

  const { pending, failed, online, lastSyncedAt } = useSyncStatus();

  const signOut = async () => {
    setSigningOut(true);
    try {
      // A normal sign out tells the server; offline that fails, so fall back to this phone only.
      const { error } = await supabase.auth.signOut();
      if (error) await supabase.auth.signOut({ scope: 'local' });
    } catch (err) {
      console.error('Error signing out:', err);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    } finally {
      setSigningOut(false);
    }
  };

  // Waiting changes are kept per account on this phone, so they are not lost: say so first.
  const handleSignOut = () => {
    const waiting = pending + failed;
    if (waiting === 0) {
      void signOut();
      return;
    }
    Alert.alert(
      'Changes not synced yet',
      `${waiting} ${waiting === 1 ? 'change is' : 'changes are'} still on this phone only. They will sync the next time you sign in here. Sign out anyway?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
      ]
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <GlassCard style={styles.card}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.profileDetails}>
            <Text style={styles.emailText} numberOfLines={1}>
              {email}
            </Text>
            <View style={styles.statusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>Signed in</Text>
            </View>
          </View>
        </View>
      </GlassCard>

      <GlassPressable
        onPress={() => setShowA11y(true)}
        accessibilityRole="button"
        accessibilityLabel="Accessibility settings"
        accessibilityHint="High contrast, voice input, left-handed layout, vibration, spoken alerts, weight step"
        style={styles.settingsRow}
      >
        <View style={styles.settingsIcon}>
          <MaterialIcons name="accessibility-new" size={22} color="#58a6ff" />
        </View>
        <View style={styles.settingsText}>
          <Text style={styles.settingsTitle}>Accessibility</Text>
          <Text style={styles.settingsDetail}>Contrast, voice, left-handed, vibration, weight step</Text>
        </View>
        <MaterialIcons name="chevron-right" size={22} color="#8b949e" />
      </GlassPressable>

      <GlassCard style={styles.settingsRow} accessible accessibilityLabel={`Sync. ${online ? 'Online' : 'Offline'}. Last synced ${formatAgo(lastSyncedAt)}. ${pending} changes waiting.`}>
        <View style={[styles.settingsIcon, !online && styles.settingsIconWarn]}>
          <MaterialIcons name={online ? 'cloud-done' : 'cloud-off'} size={22} color={online ? '#58a6ff' : '#d29922'} />
        </View>
        <View style={styles.settingsText}>
          <Text style={styles.settingsTitle}>Sync</Text>
          <Text style={styles.settingsDetail}>
            {online ? 'Online' : 'Offline'} · last synced {formatAgo(lastSyncedAt)}
            {pending > 0 ? ` · ${pending} waiting` : ''}
          </Text>
        </View>
      </GlassCard>

      <GlassButton
        label="Sign out"
        icon="logout"
        variant="danger"
        onPress={handleSignOut}
        loading={signingOut}
        style={styles.signOutButton}
      />

      <AccessibilitySettings visible={showA11y} onClose={() => setShowA11y(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
    paddingBottom: TAB_SCREEN_BOTTOM_PADDING,
  },
  card: {
    padding: 20,
    gap: 16,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(88, 166, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(88, 166, 255, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#58a6ff',
    fontSize: 22,
    fontFamily: 'Montserrat_900Black',
  },
  profileDetails: {
    flex: 1,
    gap: 4,
  },
  emailText: {
    color: '#f0f6fc',
    fontSize: 16,
    fontFamily: 'Montserrat_700Bold',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#3fb950',
  },
  statusText: {
    color: '#3fb950',
    fontSize: 12,
    fontFamily: 'Montserrat_400Regular',
  },
  divider: {
    height: 1,
    backgroundColor: '#30363d',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    color: '#8b949e',
    fontSize: 11,
    fontFamily: 'Montserrat_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoValue: {
    color: '#c9d1d9',
    fontSize: 13,
    fontFamily: 'Montserrat_400Regular',
    marginTop: 2,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 14,
  },
  settingsIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(88, 166, 255, 0.14)',
  },
  settingsIconWarn: { backgroundColor: 'rgba(210, 153, 34, 0.16)' },
  settingsText: { flex: 1, gap: 2 },
  settingsTitle: { color: '#f0f6fc', fontSize: 15, fontFamily: 'Montserrat_700Bold' },
  settingsDetail: { color: '#8b949e', fontSize: 12, fontFamily: 'Montserrat_400Regular' },
  signOutButton: {
    marginTop: 6,
  },
});
