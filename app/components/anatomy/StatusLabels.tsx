import { useTheme } from '../../accessibility/A11yContext';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { placeMuscleLabels, type LabelAnchor, type Point } from '../../lib/statusLayout';
import { fonts } from '../../theme/glass';
import { muscleNames, type Muscle } from './statusData';

export type ModelPoint = readonly [number, number, number];
export type MuscleAnchor = LabelAnchor & { id: Muscle; point: ModelPoint };

const labelOffsets: Partial<Record<Muscle, Point>> = {
  abs: { x: 0, y: 19 },
  'lower-back': { x: 0, y: 20 },
  glutes: { x: 18, y: 19 },
};

export function StatusLabels({ anchors, width, height, onSelect }: {
  anchors: MuscleAnchor[];
  width: number;
  height: number;
  onSelect: (id: Muscle, anchor: Point, point: ModelPoint) => void;
}) {
  const theme = useTheme();
  const labels = placeMuscleLabels(anchors, width, height,
    (id) => Math.ceil(muscleNames[id].length * 6.6 + 12), (id) => labelOffsets[id]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={width} height={height}>
          {labels.map(({ anchor, x, width: labelWidth, underlineY, attachX }) => (
            <React.Fragment key={anchor.id}>
              <Line x1={anchor.x} y1={anchor.y} x2={attachX} y2={underlineY} stroke={theme.text} strokeWidth={0.85} />
              <Line x1={x} y1={underlineY} x2={x + labelWidth} y2={underlineY} stroke={theme.text} strokeWidth={0.85} />
            </React.Fragment>
          ))}
        </Svg>
      </View>
      {labels.map(({ anchor, x, y, width: labelWidth }) => (
        <Pressable key={anchor.id} accessibilityRole="button" accessibilityLabel={`View ${muscleNames[anchor.id]} progress`}
          hitSlop={{ top: 5, bottom: 2, left: 3, right: 3 }}
          onPress={() => onSelect(anchor.id, anchor, anchor.point)}
          style={({ pressed }) => [styles.label, { left: x, top: y, width: labelWidth }, pressed && styles.pressed]}>
          <Text numberOfLines={1} style={[styles.name, { color: theme.text, textShadowColor: theme.bg }]}>{muscleNames[anchor.id]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', height: 22, alignItems: 'center', justifyContent: 'center' },
  name: {
    fontFamily: fonts.bodySemiBold, fontSize: 12, lineHeight: 17,
    textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3,
  },
  pressed: { opacity: 0.75 },
});
