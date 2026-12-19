// Two lights, on opposite sides, that run once round the edge of its parent to draw the eye, then fades away. Put it inside a
// rounded panel and give it the same radius. Not shown when reduce motion is on.
import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useA11y } from '../../accessibility/A11yContext';
import { radii } from '../../theme/glass';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

const LIGHTS = [0, 0.5]; // where each starts, as a share of the way round
const WIDTH = 2.5;
// Stacked from the faint tail to the bright head; length is a share of the way round.
const trail = (accent: string, head: string) => [
  { length: 0.3, color: accent, opacity: 0.25 },
  { length: 0.18, color: accent, opacity: 0.7 },
  { length: 0.05, color: head, opacity: 1 },
];

export default function LightRing({ radius = radii.lg }: { radius?: number }) {
  const { prefs, colors: palette } = useA11y();
  const TRAIL = trail(palette.accent, palette.text);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [progress] = useState(() => new Animated.Value(0));
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!size) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 1500,
      delay: 150, // let the popup start to land
      easing: Easing.out(Easing.cubic), // quick off the start, then slows
      useNativeDriver: false, // SVG props can't use the native driver
    });
    animation.start(({ finished }) => finished && setDone(true));
    return () => animation.stop();
  }, [progress, size]);

  if (prefs.reduceMotion || done) return null;

  const w = size ? size.width - WIDTH : 0;
  const h = size ? size.height - WIDTH : 0;
  const r = Math.max(radius - WIDTH / 2, 0);
  const around = 2 * (w + h) - 8 * r + 2 * Math.PI * r;

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.ring]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
      }}
    >
      {size && (
        <Animated.View style={{ opacity: progress.interpolate({ inputRange: [0, 0.05, 0.6, 1], outputRange: [0, 1, 1, 0] }) }}>
          <Svg width={size.width} height={size.height}>
            {LIGHTS.flatMap((start) =>
              TRAIL.map((part) => {
                const length = part.length * around;
                // Every part ends at the same point, so they read as one streak. The dashes repeat
                // every lap, so a whole lap is added to keep the offset positive.
                const end = length - TRAIL[0].length * around + (1 - start) * around;
                return (
                  <AnimatedRect
                    key={`${start}-${part.length}`}
                    x={WIDTH / 2}
                    y={WIDTH / 2}
                    width={w}
                    height={h}
                    rx={r}
                    fill="none"
                    stroke={part.color}
                    strokeOpacity={part.opacity}
                    strokeWidth={WIDTH}
                    strokeLinecap="round"
                    strokeDasharray={[length, around - length]}
                    strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [end + around, end] })}
                  />
                );
              })
            )}
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { pointerEvents: 'none' },
});
