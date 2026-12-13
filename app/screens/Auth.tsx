import { useTheme, themed } from '../accessibility/A11yContext';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { AppBackground, GlassCard, Sheen } from '../components/ui/Glass';

interface AuthProps {
  onSuccess?: () => void;
}

export default function Auth({ onSuccess }: AuthProps) {
  const theme = useTheme();
  const styles = useStyles();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Helper to extract session tokens from deep link URL
  const handleDeepLinkUrl = useCallback(async (url: string) => {
    if (!url) return;

    try {
      let accessToken = '';
      let refreshToken = '';
      let code = '';

      if (url.includes('#')) {
        const hashString = url.split('#')[1];
        const params = new URLSearchParams(hashString);
        accessToken = params.get('access_token') || '';
        refreshToken = params.get('refresh_token') || '';
      } else if (url.includes('?')) {
        const queryString = url.split('?')[1];
        const params = new URLSearchParams(queryString);
        accessToken = params.get('access_token') || '';
        refreshToken = params.get('refresh_token') || '';
        code = params.get('code') || '';
      }

      if (accessToken && refreshToken) {
        setLoading(true);
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) {
          setErrorMessage(error.message);
        } else if (onSuccess) {
          onSuccess();
        }
      } else if (code) {
        setLoading(true);
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          setErrorMessage(error.message);
        } else if (onSuccess) {
          onSuccess();
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to process authentication redirect.');
    } finally {
      setLoading(false);
    }
  }, [onSuccess]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      let active = true;
      void supabase.auth.initialize().then(({ error }) => {
        if (active && error) setErrorMessage(error.message);
      }).catch(() => {
        if (active) setErrorMessage('Could not finish Google sign-in. Please try again.');
      });
      return () => { active = false; };
    }

    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLinkUrl(url);
    });

    const subscription = Linking.addEventListener('url', (event) => {
      if (event.url) handleDeepLinkUrl(event.url);
    });

    return () => {
      subscription.remove();
    };
  }, [handleDeepLinkUrl]);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setLoading(true);

    try {
      const isWeb = Platform.OS === 'web';
      const redirectUrl = isWeb ? `${window.location.origin}${window.location.pathname}` : 'gymyaki://';

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: !isWeb,
        },
      });

      if (error) {
        setErrorMessage(error.message);
        setLoading(false);
        return;
      }

      if (!isWeb && data?.url) {
        await Linking.openURL(data.url);
      }
    } catch (err: any) {
      setErrorMessage(
        err.message || 'An error occurred launching the Google sign-in page.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppBackground />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.iconBadge}>
            <Sheen radius={32} />
            <Image source={require('../../assets/splash-logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
          </View>
          <Text style={styles.appName} accessibilityRole="header">GymYaki</Text>
          <Text style={styles.tagline}>Track sets. Overload lifts. Progress daily.</Text>
        </View>

        <GlassCard radius={28} style={styles.card}>
          <Text style={styles.welcomeTitle}>Welcome to GymYaki</Text>
          <Text style={styles.welcomeSubtitle}>
            Sign in with your Google account to access your workouts and history.
          </Text>

          {errorMessage ? (
            <View style={styles.errorBox} accessibilityLiveRegion="assertive" accessibilityRole="alert">
              <MaterialIcons name="error-outline" size={18} color={theme.danger} />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.googleButton,
              loading && styles.buttonDisabled,
              pressed && styles.pressed,
            ]}
            onPress={handleGoogleSignIn}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            accessibilityState={{ disabled: loading, busy: loading }}
          >
            {loading ? (
              <ActivityIndicator color={theme.surface} size="small" />
            ) : (
              <View style={styles.googleBtnContent}>
                <View style={styles.googleIconCircle}>
                  <Text style={styles.googleIconText}>G</Text>
                </View>
                <Text style={styles.googleButtonText}>Continue with Google</Text>
              </View>
            )}
          </Pressable>
          <View style={styles.offlineNote}>
            <MaterialIcons name="cloud-off" size={16} color={theme.muted} />
            <Text style={styles.offlineNoteText}>After you sign in once, everything works offline too.</Text>
          </View>
        </GlassCard>

        <View style={styles.footerInfo}>
          <MaterialIcons name="lock-outline" size={14} color={theme.muted} />
          <Text style={styles.footerNote}>
            Secured by Supabase Google OAuth Authentication
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  logo: { width: 60, height: 60, tintColor: theme.accent },
  offlineNote: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  offlineNoteText: { flexShrink: 1, color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  iconBadge: {
    width: 96,
    height: 96,
    borderRadius: 32,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    overflow: 'hidden',
  },
  appName: {
    color: theme.text,
    fontSize: 36,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  tagline: {
    color: theme.muted,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
  card: {
    padding: 24,
    gap: 16,
    alignItems: 'center',
  },
  welcomeTitle: {
    color: theme.text,
    fontSize: 20,
    fontFamily: 'Montserrat_800ExtraBold',
    textAlign: 'center',
  },
  welcomeSubtitle: {
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    marginBottom: 8,
  },
  errorBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.dangerFill,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  errorText: {
    color: theme.danger,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
    flex: 1,
  },
  googleButton: {
    width: '100%',
    backgroundColor: theme.text,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: theme.text,
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
  },
  googleBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  googleIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#4285f4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconText: {
    color: theme.text,
    fontSize: 14,
    fontFamily: 'Montserrat_900Black',
  },
  googleButtonText: {
    color: theme.surface,
    fontSize: 15,
    fontFamily: 'Montserrat_700Bold',
    letterSpacing: 0.2,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.85,
  },
  footerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 28,
  },
  footerNote: {
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
  },
}));
