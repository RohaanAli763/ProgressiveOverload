import { themes, type ThemeName } from '../theme/tokens';
import { useA11y, themed } from '../accessibility/A11yContext';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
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
import { TAB_SCREEN_BOTTOM_PADDING, typography } from '../theme/glass';

interface AccountProps {
  session?: Session | null;
}

export default function Account({ session }: AccountProps) {
  const { colors: theme, prefs, setPref } = useA11y();
  const styles = useStyles();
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

      <GlassCard style={styles.card}>
        <Text style={styles.settingsTitle} accessibilityRole="header">Appearance</Text>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {(Object.keys(themes) as ThemeName[]).map(key => {
            const swatch = themes[key];
            const selected = prefs.theme === key;
            const name = key[0].toUpperCase() + key.slice(1);
            return (
              <Pressable key={key} accessibilityRole="radio" accessibilityState={{checked: selected}}
                accessibilityLabel={name} onPress={() => setPref('theme', key)}
                style={({ pressed }) => [styles.option, selected && styles.selected, pressed && {opacity: 0.75}]}>
                <View style={[styles.preview, {backgroundColor: swatch.bg}]}>
                  <View style={[styles.stripe, {backgroundColor: swatch.secondary}]} />
                  <View style={[styles.stripe, {backgroundColor: swatch.accent}]} />
                  {selected && <MaterialIcons name="check-circle" size={21} color={swatch.accent} />}
                </View>
                <Text style={styles.choiceName}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        {prefs.highContrast && <Text style={styles.settingsDetail}>High contrast is on. Turn it off in Accessibility to see this theme.</Text>}
      </GlassCard>

      <GlassPressable
        onPress={() => setShowA11y(true)}
        accessibilityRole="button"
        accessibilityLabel="Accessibility settings"
        accessibilityHint="High contrast, voice input, left-handed layout, vibration, spoken alerts, weight step"
        style={styles.settingsRow}
      >
        <View style={styles.settingsIcon}>
          <MaterialIcons name="accessibility-new" size={22} color={theme.accent} />
        </View>
        <View style={styles.settingsText}>
          <Text style={styles.settingsTitle}>Accessibility</Text>
          <Text style={styles.settingsDetail}>Contrast, voice, left-handed, vibration, weight step</Text>
        </View>
        <MaterialIcons name="chevron-right" size={22} color={theme.muted} />
      </GlassPressable>

      <GlassCard style={styles.settingsRow} accessible accessibilityLabel={`Sync. ${online ? 'Online' : 'Offline'}. Last synced ${formatAgo(lastSyncedAt)}. ${pending} changes waiting.`}>
        <View style={[styles.settingsIcon, !online && styles.settingsIconWarn]}>
          <MaterialIcons name={online ? 'cloud-done' : 'cloud-off'} size={22} color={online ? theme.accent : theme.warn} />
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
        variant="glass"
        textStyle={{color: theme.danger}}
        onPress={handleSignOut}
        loading={signingOut}
        style={styles.signOutButton}
      />

      <AccessibilitySettings visible={showA11y} onClose={() => setShowA11y(false)} />
    </ScrollView>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  choices: { flexDirection: 'row', gap: 8 },
  option: { flex: 1, borderRadius: 16, borderWidth: 2, borderColor: theme.border, padding: 4, gap: 5 },
  selected: { borderColor: theme.accent, backgroundColor: theme.tint },
  preview: { height: 54, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, overflow: 'hidden' },
  stripe: { width: 10, height: 78, transform: [{skewX: '-24deg'}] },
  choiceName: { ...typography.detail, color: theme.text, fontFamily: 'Montserrat_700Bold', textAlign: 'center', marginBottom: 3 },
  container: {
    gap: 16,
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
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: theme.accent,
    fontSize: 22,
    fontFamily: 'Montserrat_900Black',
  },
  profileDetails: {
    flex: 1,
    gap: 6,
  },
  emailText: {
    color: theme.text,
    ...typography.title,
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
    backgroundColor: theme.actionBright,
  },
  statusText: {
    color: theme.actionBright,
    ...typography.caption,
    fontSize: 13,
  },
  divider: {
    height: 1,
    backgroundColor: theme.border,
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
    color: theme.muted,
    fontSize: 11,
    fontFamily: 'Montserrat_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoValue: {
    color: theme.text,
    ...typography.detail,
    marginTop: 4,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 80,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  settingsIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  settingsIconWarn: { backgroundColor: theme.warnFill },
  settingsText: { flex: 1, gap: 4 },
  settingsTitle: { color: theme.text, ...typography.title },
  settingsDetail: { color: theme.muted, ...typography.detail },
  signOutButton: {
    backgroundColor: theme.dangerFill,
    borderColor: theme.dangerFill,
  },
}));
