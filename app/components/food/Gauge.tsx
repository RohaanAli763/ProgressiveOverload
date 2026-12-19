// A ring with a gap at the bottom that fills clockwise as the value approaches the goal.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../accessibility/A11yContext';

const SHOWN = 0.75; // share of the circle drawn; the rest is the gap

export default function Gauge({
  size,
  stroke,
  value,
  max,
  color,
  label,
  children,
}: {
  size: number;
  stroke: number;
  value: number;
  max: number;
  color: string;
  label: string; // read out by screen readers
  children: React.ReactNode; // shown in the middle
}) {
  const theme = useTheme();
  const center = size / 2;
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const share = max > 0 ? Math.min(1, value / max) : 0;
  const ring = (length: number, strokeColor: string) => (
    <Circle
      cx={center}
      cy={center}
      r={r}
      fill="none"
      stroke={strokeColor}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeDasharray={[length, around]}
      transform={`rotate(135 ${center} ${center})`}
    />
  );

  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <Svg width={size} height={size}>
        {ring(around * SHOWN, theme.raised)}
        {share > 0 && ring(around * SHOWN * share, color)}
      </Svg>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
