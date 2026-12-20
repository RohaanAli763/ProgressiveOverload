// Ongoing workout notification (Android): the running workout, its time and the rest timer in the
// notification shade and on the lock screen. Everything here does nothing where the native module
// is missing (iOS, web, a dev build made before this module existed), so callers need no checks.
import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { exerciseLines, type WorkoutNotificationState } from '../../app/lib/workoutNotification';

export type RestChange = { endAt: number | null; total: number; restDuration: number };

type NativeWorkoutNotification = {
  update(state: string): void;
  stop(): void;
  setAppForeground(foreground: boolean): void;
  getRestState(): { endAt: number | null; total: number | null; restDuration: number | null } | null;
  addListener(event: 'onRestChanged', listener: (change: RestChange) => void): { remove(): void };
};

const native: NativeWorkoutNotification | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<NativeWorkoutNotification>('WorkoutNotification') : null;

// False where there is no notification (iOS, web, an older dev build).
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

// Android 13+ asks before showing notifications. If it is refused the workout still works, the
// notification just isn't shown.
export async function ensureNotificationPermission(): Promise<void> {
  if (!native || Platform.OS !== 'android' || Platform.Version < 33) return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch (err) {
    console.error('[WorkoutNotification] Permission request failed:', err);
  }
}
