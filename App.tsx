import React, { useEffect, useState } from 'react';
import { Platform, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Session } from '@supabase/supabase-js';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Montserrat_400Regular,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
  Montserrat_900Black,
} from '@expo-google-fonts/montserrat';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import Main from './app/Main';
import Auth from './app/screens/Auth';
import Status from './app/screens/Status';
import SplashIntro from './app/components/SplashIntro';
import { A11yProvider, useA11y, themed } from './app/accessibility/A11yContext';
import { supabase } from './app/lib/supabase';

// Keep the native splash (logo on the app's dark background) up until fonts and the stored
// session are ready, so the app never flashes a blank or unstyled screen.
SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const styles = useStyles();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showIntro, setShowIntro] = useState(true);
  const [fontsLoaded, fontError] = useFonts({
    Montserrat_400Regular,
    Montserrat_700Bold,
    Montserrat_800ExtraBold,
    Montserrat_900Black,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  const { prefs, colors: theme } = useA11y();
  const preview = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('status-preview');

  useEffect(() => {
    if (preview) return;
    // 1. Fetch initial session (read from the phone, so this works offline)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    // 2. Listen to auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setLoading(false);
    });

    // Never get stuck behind the splash if something above hangs.
    const fallback = setTimeout(() => setLoading(false), 5000);

    return () => {
      subscription.unsubscribe();
      clearTimeout(fallback);
    };
  }, [preview]);

  const ready = (preview || !loading) && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle={theme.light ? "dark-content" : "light-content"} backgroundColor={theme.bg} translucent={false} />
      {ready ? preview ? <View style={styles.preview}><Status sample /></View>
        : session ? <Main session={session} /> : <Auth /> : <View style={styles.safeArea} />}
      {showIntro && ready && !preview && <SplashIntro reduceMotion={prefs.reduceMotion} onDone={() => setShowIntro(false)} />}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <A11yProvider>
        <Root />
      </A11yProvider>
    </SafeAreaProvider>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  preview: { flex: 1, padding: 16 },
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
}));
