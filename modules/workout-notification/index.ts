// Ongoing workout notification (Android): the running workout, its time and the rest timer in the
// notification shade and on the lock screen. Everything here does nothing where the native module
// is missing (iOS, web, a dev build made before this module existed), so callers need no checks.
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { exerciseLines, type WorkoutNotificationState } from '../../app/lib/workoutNotification';

export type RestChange = { endAt: number | null; total: number; restDuration: number };

type NativeWorkoutNotification = {
  update(state: string): void;
  stop(): void;
  setAppForeground(foreground: boolean): void;
  requestPermission?(): Promise<void>;
  getRestState(): { endAt: number | null; total: number | null; restDuration: number | null } | null;
  addListener(event: 'onRestChanged', listener: (change: RestChange) => void): { remove(): void };
};

const native: NativeWorkoutNotification | null =
  Platform.OS === 'android' || Platform.OS === 'ios'
    ? requireOptionalNativeModule<NativeWorkoutNotification>('WorkoutNotification')
    : null;

// False where there is no notification (web, an older dev build).
export const workoutNotificationAvailable = native !== null;

export function updateWorkoutNotification(state: WorkoutNotificationState) {
  if (!native) return;
  // The exercise list is formatted here so the native side only has to show it.
  const lines = exerciseLines(state.exercises, state.current);
  native.update(JSON.stringify({ ...state, lines }));
}

export function stopWorkoutNotification() {
  native?.stop();
}

export function setAppForeground(foreground: boolean) {
  native?.setAppForeground(foreground);
}

// The rest as the notification has it now (null when no notification is running). Read when the
// app comes back, in case a button was pressed while JS was paused.
export function getNotificationRest(): RestChange | null {
  const rest = native?.getRestState();
  if (!rest || rest.restDuration == null) return null;
  return { endAt: rest.endAt, total: rest.total ?? 0, restDuration: rest.restDuration };
}

// -15 / +15 / Skip pressed in the notification.
export function addRestListener(listener: (change: RestChange) => void): () => void {
  if (!native) return () => {};
  const subscription = native.addListener('onRestChanged', listener);
  return () => subscription.remove();
}

const EXPLAINED_KEY = 'workoutNotification.permissionExplained';

// The first time, our own popup says why we ask; the system popup comes after "Continue".
// "Not now" skips the system popup and we explain again at the next workout.
function explainPermission(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Show your workout in notifications?',
      Platform.OS === 'ios'
        ? 'GymYaki alerts you when your rest time is over, even with your phone locked. Your workout also shows on the lock screen.'
        : 'GymYaki shows your running workout, timer and rest countdown in your notifications and on the lock screen, and alerts you when rest is over.',
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ],
      { cancelable: false }
    );
  });
}

// Android 13+ and iOS ask before showing notifications (iOS: the "rest over" alert; the Live
// Activity needs no permission). If it is refused the workout still works, the alert just isn't shown.
export async function ensureNotificationPermission(): Promise<void> {
  if (!native) return;
  try {
    const needsPrompt = Platform.OS === 'ios' || (Platform.OS === 'android' && Platform.Version >= 33);
    if (!needsPrompt) return;
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (granted) return;
    }
    if (!(await AsyncStorage.getItem(EXPLAINED_KEY))) {
      if (!(await explainPermission())) return;
      await AsyncStorage.setItem(EXPLAINED_KEY, '1');
    }
    if (Platform.OS === 'ios') await native.requestPermission?.();
    else await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch (err) {
    console.error('[WorkoutNotification] Permission request failed:', err);
  }
}
