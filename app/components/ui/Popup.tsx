// Centred dialog that springs open over a dimmed screen, optionally with a light burst of confetti.
// Mount it to open it: the animation plays each time. Reduce motion turns both effects off.
import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useA11y } from '../../accessibility/A11yContext';
import { glass, radii } from '../../theme/glass';
import type { Palette } from '../../theme/tokens';

const GOLD = '#ffd60a';
const confettiColors = (p: Palette) => [p.accent, p.actionBright, p.warn, GOLD, p.danger, p.text];

// Each piece follows a simple throw through air: it shoots out, drag slows it, then it drifts down at
// a steady speed, swaying and tumbling. The path is sampled so the native driver can play it.
const SECONDS = 3.4;
const DRAG = 3;
const STEPS = 45;
const TIMES = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);

// Distances are fractions of the screen, speeds are fractions per second.
const makePieces = (colors: string[]) =>
  Array.from({ length: 16 }, (_, i) => {
    const speedX = (Math.random() - 0.5) * DRAG * 0.95;
    const speedUp = 0.5 + Math.random() * 0.75;
    const fall = 0.22 + Math.random() * 0.14;
    const sway = 0.015 + Math.random() * 0.025;
    const swaySpeed = 3 + Math.random() * 3;
    const flipSpeed = 4 + Math.random() * 6;
    const phase = Math.random() * Math.PI * 2;
    const delay = Math.random() * 0.15;
    const path = TIMES.map((time) => {
      const t = Math.max(0, time * SECONDS - delay);
      const eased = (1 - Math.exp(-DRAG * t)) / DRAG; // how far the starting speed still carries it
      const settled = eased * DRAG; // 0 at the throw, 1 once it is drifting
      return {
        x: speedX * eased + sway * settled * Math.sin(swaySpeed * t + phase),
        y: fall * t - (speedUp + fall) * eased,
        flip: Math.cos(flipSpeed * t + phase),
      };
    });
    return {
      color: colors[i % colors.length],
      size: 3.5 + Math.random() * 2.5,
      tilt: (Math.random() - 0.5) * 360,
      path,
    };
  });

function Confetti() {
  const { width, height } = useWindowDimensions();
  const { colors: palette } = useA11y();
  const [pieces] = useState(() => makePieces(confettiColors(palette)));
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: SECONDS * 1000,
      easing: Easing.linear, // the path already carries the motion
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const along = (values: number[]) => progress.interpolate({ inputRange: TIMES, outputRange: values });

  return (
    <View style={[StyleSheet.absoluteFill, styles.confetti]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: width / 2,
            top: height * 0.4,
            width: p.size,
            height: p.size * 1.6,
            borderRadius: 2,
            backgroundColor: p.color,
            opacity: progress.interpolate({ inputRange: [0, 0.05, 0.45, 0.75, 1], outputRange: [0, 0.6, 0.6, 0, 0] }),
            transform: [
              { translateX: along(p.path.map((at) => at.x * width)) },
              { translateY: along(p.path.map((at) => at.y * height)) },
              { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.tilt}deg`] }) },
              { scaleY: along(p.path.map((at) => at.flip)) },
            ],
          }}
        />
      ))}
    </View>
  );
}

export default function Popup({
  onClose,
  confetti,
  children,
}: {
  onClose: () => void;
  confetti?: boolean;
  children: React.ReactNode;
}) {
  const { prefs, colors: palette } = useA11y();
  const hc = prefs.highContrast;
  const still = prefs.reduceMotion;
  const [open] = useState(() => new Animated.Value(still ? 1 : 0));

  useEffect(() => {
    if (still) return;
    Animated.spring(open, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }).start();
  }, [open, still]);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: open }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: hc ? 'rgba(0,0,0,0.85)' : glass.scrim }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.card,
            { backgroundColor: palette.surface },
            hc && styles.cardHc,
            { opacity: open, transform: [{ scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
          ]}
          accessibilityViewIsModal
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
          >
            {children}
          </ScrollView>
        </Animated.View>
        {confetti && !still && <Confetti />}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', paddingHorizontal: 18 },
  card: { maxHeight: '86%', borderRadius: radii.xl, overflow: 'hidden' },
  cardHc: { backgroundColor: '#000000', borderWidth: 1, borderColor: '#d0d7de' },
  content: { padding: 18, gap: 14 },
  confetti: { pointerEvents: 'none' },
});
