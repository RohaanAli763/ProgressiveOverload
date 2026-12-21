import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurTargetView } from 'expo-blur';
import UndoSnackbar, { type UndoNotice } from './components/accessible/UndoSnackbar';
import { announceUndo, useShakeUndo } from './input/useShakeUndo';
import { useA11y, themed } from './accessibility/A11yContext';
import SyncPill from './components/accessible/SyncPill';
import {
  cacheWorkoutDays,
  deleteDay,
  initOfflineSync,
  loadCachedWorkoutDays,
  refreshNutrition,
  refreshWorkoutDays,
  saveDay,
  subscribeSynced,
  syncNow,
} from './services/offlineSync';
import {
  useFonts,
  Montserrat_400Regular,
  Montserrat_700Bold,
  Montserrat_800ExtraBold,
  Montserrat_900Black,
} from '@expo-google-fonts/montserrat';
import { Session } from '@supabase/supabase-js';
import Home from './screens/Home';
import AddWorkout from './screens/AddWorkout';
import WorkoutDetail from './screens/WorkoutDetail';
import History from './screens/History';
import Status from './screens/Status';
import Food from './screens/Food';
import Account from './screens/Account';
import { Reveal } from './components/ui/Reveal';
import TabBar, { TAB_ORDER } from './components/TabBar';
import { historyStart } from './lib/nutrition';
import SyncButton from './components/SyncButton';
import SyncSheet from './components/SyncSheet';
import { AppBackground, BlurTargetContext, GlassIconButton } from './components/ui/Glass';
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from './theme/glass';
import type { WorkoutDay } from './screens/Home';
import { useSwipe } from './input/useSwipe';
import { tabAfterSwipe } from './lib/swipe';

type TabKey = (typeof TAB_ORDER)[number] | 'account';
type ScreenKey = 'workouts' | 'addWorkout';

interface MainProps {
  session?: Session | null;
}

export default function Main({ session }: MainProps) {
  const styles = useStyles();
  const [fontsLoaded] = useFonts({
    Montserrat_400Regular,
    Montserrat_700Bold,
    Montserrat_800ExtraBold,
    Montserrat_900Black,
  });

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [screenKey, setScreenKey] = useState<ScreenKey>('workouts');
  const [workoutDays, setWorkoutDays] = useState<WorkoutDay[]>([]);
  const [selectedWorkoutDay, setSelectedWorkoutDay] = useState<WorkoutDay | null>(null);
  const [editingWorkoutDay, setEditingWorkoutDay] = useState<WorkoutDay | null>(null);
  const { prefs, colors: theme } = useA11y();
  const hc = prefs.highContrast;

  // Deleting a day hides it at once; the DB delete runs when the undo snackbar expires.
  const [pendingDelete, setPendingDelete] = useState<{ day: WorkoutDay; index: number } | null>(null);
  const [undo, setUndo] = useState<UndoNotice | null>(null);

  // Local-first: the list on the phone is what the screens show and change. It is saved on the
  // phone after every change; the server copy only replaces it via refreshWorkoutDays, which
  // layers any changes still waiting to sync on top.
  const userId = session?.user?.id ?? 'anon';
  const [daysLoaded, setDaysLoaded] = useState(false);
  const pendingDeleteRef = useRef<{ day: WorkoutDay; index: number } | null>(null);
  useEffect(() => {
    pendingDeleteRef.current = pendingDelete;
  }, [pendingDelete]);
  const [showSyncSheet, setShowSyncSheet] = useState(false);
  const [foodFormOpen, setFoodFormOpen] = useState(false);
  const blurTarget = useRef<View | null>(null);

  const applyServerDays = useCallback((days: WorkoutDay[] | null) => {
    if (!days) return; // offline: keep what's on screen
    const hidden = pendingDeleteRef.current?.day.id;
    setWorkoutDays(hidden ? days.filter((d) => d.id !== hidden) : days);
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      await initOfflineSync(userId);
      void refreshNutrition(historyStart()); // so the Food tab opens with its data already here
      const cached = await loadCachedWorkoutDays();
      if (!isMounted) return;
      setWorkoutDays((current) => (current.length === 0 ? cached : current));
      setDaysLoaded(true);
      const fresh = await refreshWorkoutDays();
      if (isMounted) applyServerDays(fresh);
    })();
    // When everything waiting has been sent, pull the server's copy (real ids, other devices).
    const unsubscribe = subscribeSynced(() => {
      refreshWorkoutDays().then((days) => {
        if (isMounted) applyServerDays(days);
      });
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [userId, applyServerDays]);

  // Keep the phone copy current, so the app opens with the latest list even offline.
  useEffect(() => {
    if (daysLoaded) cacheWorkoutDays(workoutDays);
  }, [workoutDays, daysLoaded]);

  // The undo window for a day delete is in memory: commit it if the app is sent to the
  // background, so killing the app doesn't silently bring the day back.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && pendingDeleteRef.current) {
        deleteDay(pendingDeleteRef.current.day);
        setPendingDelete(null);
        setUndo(null);
      }
    });
    return () => sub.remove();
  }, []);

  // Android back: close the add/edit screen, then go back to the Home tab, then leave the app.
  // WorkoutDetail registers its own handler (it auto-saves unsaved sets on exit), so we pass
  // the event on to it by returning false while it is open. Modals handle back themselves.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectedWorkoutDay) return false;
      if (screenKey === 'addWorkout') {
        setEditingWorkoutDay(null);
        setScreenKey('workouts');
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [selectedWorkoutDay, screenKey, activeTab]);

  const tabTitle = useMemo(() => {
    if (activeTab === 'home') return 'Workouts';
    if (activeTab === 'food') return 'Food';
    if (activeTab === 'history') return 'History';
    if (activeTab === 'status') return 'Status';
    return 'Account';
  }, [activeTab]);

  // Swipe sideways on the tab content to move between the tabs (off while a food form is open,
  // so a swipe can't throw away what was typed).
  const tabSwipe = useSwipe({
    enabled: activeTab !== 'status' && activeTab !== 'account' && !foodFormOpen,
    onSwipeLeft: () => setActiveTab((t) => tabAfterSwipe(TAB_ORDER, t, 'left')),
    onSwipeRight: () => setActiveTab((t) => tabAfterSwipe(TAB_ORDER, t, 'right')),
    reduceMotion: prefs.reduceMotion,
  });

  const handleUndoDelete = () => {
    if (pendingDelete) {
      const { day, index } = pendingDelete;
      setWorkoutDays((currentDays) => {
        const next = [...currentDays];
        next.splice(Math.min(index, next.length), 0, day);
        return next;
      });
    }
    setPendingDelete(null);
    setUndo(null);
  };

  // Shake brings back the day deleted a moment ago (the same as UNDO on the snackbar).
  useShakeUndo(() => {
    if (!pendingDelete) return false;
    handleUndoDelete();
    announceUndo(`Restored ${pendingDelete.day.name}`);
    return true;
  });

  if (!fontsLoaded) {
    return null;
  }

  const handleRemoveDay = (dayId: string) => {
    const index = workoutDays.findIndex((d) => d.id === dayId);
    if (index === -1) return;
    // A second delete commits the first one right away.
    if (pendingDelete) deleteDay(pendingDelete.day);
    setPendingDelete({ day: workoutDays[index], index });
    setWorkoutDays((currentDays) => currentDays.filter((day) => day.id !== dayId));
    setUndo({ key: Date.now(), message: `Deleted ${workoutDays[index].name}` });
  };

  // Queued, so it works offline too; it reaches the server whenever there is a connection.
  const commitDelete = () => {
    const pending = pendingDelete;
    setPendingDelete(null);
    setUndo(null);
    if (pending) deleteDay(pending.day);
  };

  const openAddScreen = () => {
    if (pendingDelete) commitDelete();
    setEditingWorkoutDay(null);
    setScreenKey('addWorkout');
  };

  const closeAddScreen = () => {
    setEditingWorkoutDay(null);
    setScreenKey('workouts');
  };

  const handleSelectDay = (day: WorkoutDay) => {
    if (pendingDelete) commitDelete();
    setSelectedWorkoutDay(day);
  };

  const handleStartEditFromDetail = (day: WorkoutDay) => {
    setSelectedWorkoutDay(null);
    setEditingWorkoutDay(day);
    setScreenKey('addWorkout');
  };

  const handleCloseDetail = async () => {
    // Refresh workout days so set data is fresh next time the day is opened
    setSelectedWorkoutDay(null);
    applyServerDays(await refreshWorkoutDays()); // null = offline: keep the list on screen
  };

  // Saved on the phone at once (works offline), then queued for the server.
  const handleSaveRoutine = async (day: WorkoutDay): Promise<boolean> => {
    if (editingWorkoutDay) {
      const previous = workoutDays.find((d) => d.id === day.id) ?? editingWorkoutDay;
      setWorkoutDays((currentDays) => currentDays.map((d) => (d.id === day.id ? day : d)));
      saveDay(day, previous);
      setEditingWorkoutDay(null);
    } else {
      setWorkoutDays((currentDays) => [...currentDays, day]);
      saveDay(day);
    }
    setScreenKey('workouts');
    setActiveTab('home');
    return true;
  };

  // Manual sync (the button on the tab screens): send everything, then pull the server copy.
  const handleManualSync = async () => {
    const outcome = await syncNow();
    if (outcome !== 'offline') applyServerDays(await refreshWorkoutDays());
    return outcome;
  };

  // Workout Detail screen – full-screen overlay
  if (selectedWorkoutDay) {
    return (
      <View style={[styles.safeArea, hc && hcStyles.bg]}>
        <StatusBar barStyle={theme.light ? 'dark-content' : 'light-content'} backgroundColor={theme.bg} translucent={false} />
        <AppBackground variant="calm" />
        <WorkoutDetail
          day={selectedWorkoutDay}
          onBack={handleCloseDetail}
          onEdit={handleStartEditFromDetail}
        />
      </View>
    );
  }

  if (screenKey === 'addWorkout') {
    return (
      <View style={[styles.safeArea, hc && hcStyles.bg]}>
        <StatusBar barStyle={theme.light ? 'dark-content' : 'light-content'} backgroundColor={theme.bg} translucent={false} />
        <AppBackground variant="calm" />
        <KeyboardAvoidingView
          style={styles.keyboardAvoidingView}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <AddWorkout
            initialWorkoutDay={editingWorkoutDay}
            onBack={closeAddScreen}
            onSave={handleSaveRoutine}
            existingNames={workoutDays.filter((d) => d.id !== editingWorkoutDay?.id).map((d) => d.name)}
          />
        </KeyboardAvoidingView>
      </View>
    );
  }

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  const eyebrow = { home: today, status: 'Muscle map', food: 'Calories & protein', history: 'Your progress', account: 'Profile & settings' }[activeTab];

  return (
    <View style={[styles.safeArea, hc && hcStyles.bg]}>
      <StatusBar barStyle={theme.light ? 'dark-content' : 'light-content'} backgroundColor={theme.bg} translucent={false} />
      <KeyboardAvoidingView
        style={styles.keyboardAvoidingView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <BlurTargetView ref={blurTarget} style={styles.target}>
          <AppBackground />
          <View style={styles.screen}>
            <View style={styles.headerRow}>
              <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="GymYaki">
                <View style={[styles.brandMark, hc && hcStyles.brandMark]}>
                  <Image source={require('../assets/splash-logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
                </View>
                <Text style={[styles.appLabel, hc && hcStyles.appLabel]}>GymYaki</Text>
              </View>

              <View style={styles.headerActions}>
                <SyncButton onSync={handleManualSync} onOpenDetails={() => setShowSyncSheet(true)} />
                <GlassIconButton
                  icon="person"
                  onPress={() => setActiveTab('account')}
                  accessibilityLabel="Account"
                  tone={activeTab === 'account' ? 'accent' : 'glass'}
                  size={40}
                />
              </View>
            </View>

            <View style={styles.hero}>
              {/* The food page has no heading: its ring is the first thing on it. */}
              {activeTab !== 'food' && (
                <>
                  <Text style={[styles.eyebrow, hc && hcStyles.eyebrow]}>{eyebrow}</Text>
                  <Text style={[styles.title, hc && hcStyles.title]} accessibilityRole="header">
                    {tabTitle}
                  </Text>
                </>
              )}
              <SyncPill onPress={() => setShowSyncSheet(true)} />
            </View>

            <Animated.View
              style={[styles.content, { transform: [{ translateX: tabSwipe.offset }] }]}
              {...tabSwipe.panHandlers}
            >
              <Reveal key={activeTab} fill>
                {activeTab === 'home' ? (
                  <Home
                    workoutDays={workoutDays}
                    onRemoveDay={handleRemoveDay}
                    onOpenAdd={openAddScreen}
                    onSelectDay={handleSelectDay}
                    onStatus={() => setActiveTab('status')}
                  />
                ) : activeTab === 'status' ? (
                  <Status workoutDays={workoutDays} routinesReady={daysLoaded} />
                ) : activeTab === 'food' ? (
                  <Food onFormOpenChange={setFoodFormOpen} />
                ) : activeTab === 'history' ? (
                  <History workoutDays={workoutDays} />
                ) : (
                  <Account session={session} />
                )}
              </Reveal>
            </Animated.View>
          </View>
        </BlurTargetView>

        <BlurTargetContext.Provider value={blurTarget}>
          <View style={styles.tabBarWrap} pointerEvents="box-none">
            <TabBar activeTab={activeTab} setActiveTab={setActiveTab} />
          </View>
        </BlurTargetContext.Provider>

        <UndoSnackbar undo={undo} onUndo={handleUndoDelete} onExpire={commitDelete} bottom={TAB_BAR_HEIGHT + TAB_BAR_GAP * 2} />
        <SyncSheet
          visible={showSyncSheet}
          onClose={() => setShowSyncSheet(false)}
          onSync={handleManualSync}
          workoutDays={workoutDays}
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  keyboardAvoidingView: { flex: 1 },
  target: { flex: 1 },
  screen: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  headerRow: {
    zIndex: 5,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent,
    borderWidth: 1,
    borderColor: 'transparent',
  },

  logo: { width: 28, height: 28, tintColor: theme.onAccent },
  appLabel: {
    color: theme.text,
    fontSize: 18,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: -0.2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hero: { paddingTop: 14, paddingBottom: 12, gap: 3 },
  eyebrow: {
    color: theme.accent,
    fontSize: 11,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  title: {
    color: theme.text,
    fontSize: 34,
    lineHeight: 40,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -1.4,
    marginBottom: 4,
  },
  content: { flex: 1, minHeight: 0 },
  tabBarWrap: { marginHorizontal: 16, marginBottom: TAB_BAR_GAP, marginTop: 8 },
}));

// High contrast overrides (highContrastPalette in tokens.ts).
const hcStyles = StyleSheet.create({
  bg: { backgroundColor: '#000000' },
  title: { color: '#ffffff' },
  eyebrow: { color: '#d0d7de' },
  appLabel: { color: '#ffffff' },
  brandMark: { backgroundColor: '#79c0ff', borderColor: '#79c0ff' },
});
