import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useA11y } from '../accessibility/A11yContext';
import { accelerationMagnitude, createShakeDetector } from '../lib/shake';
import { triggerHaptic } from './haptics';

// Shake to undo. One accelerometer subscription is shared by every screen that asks for it.
// A shake goes to the screen that registered last (the one on top: a workout opened over the
// Home list, say); if that screen has nothing to undo it falls through to the one beneath.

type Handler = () => boolean;
const handlers: { id: number; ref: { current: Handler } }[] = [];
let nextId = 1;
let subscription: { remove(): void } | null = null;

function onShake() {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i].ref.current()) {
      triggerHaptic('setSaved');
      return;
    }
  }
}

function startSensor() {
  if (subscription) return;
  try {
    // Loaded lazily: a dev build made before expo-sensors was added has no native module, and
    // a missing sensor must only switch shake off, not break the screen.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Accelerometer } = require('expo-sensors') as typeof import('expo-sensors');
    const detector = createShakeDetector();
    Accelerometer.setUpdateInterval(60);
    subscription = Accelerometer.addListener(({ x, y, z }) => {
      if (detector.push(accelerationMagnitude(x, y, z), Date.now())) onShake();
    });
  } catch (err) {
    console.warn('[Shake] Accelerometer not available:', err);
  }
}

function stopSensor() {
  subscription?.remove();
  subscription = null;
}

// `onShake` should undo the latest thing and return true, or return false when there is nothing
// to undo. Does nothing when "Shake to undo" is off in the accessibility settings.
export function useShakeUndo(onShake: Handler) {
  const { prefs } = useA11y();
  const ref = useRef(onShake);
  useEffect(() => {
    ref.current = onShake;
  });

  useEffect(() => {
    if (!prefs.shakeUndo) return;
    const entry = { id: nextId++, ref };
    handlers.push(entry);
    startSensor();
    return () => {
      const i = handlers.indexOf(entry);
      if (i !== -1) handlers.splice(i, 1);
      if (handlers.length === 0) stopSensor();
    };
  }, [prefs.shakeUndo]);
}

// For screens whose undo handler only exists after an early return, where a hook can't be called:
// render this where the handler exists instead.
export function ShakeUndo({ onShake }: { onShake: Handler }): null {
  useShakeUndo(onShake);
  return null;
}

export function announceUndo(message: string) {
  AccessibilityInfo.announceForAccessibility(message);
}
