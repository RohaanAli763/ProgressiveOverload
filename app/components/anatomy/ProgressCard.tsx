import { MaterialIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewProps } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { useA11y, themed } from '../../accessibility/A11yContext';
import { useSwipe } from '../../input/useSwipe';
import { fonts, radii, typography } from '../../theme/glass';
import { statusColor, statusLabels, type MuscleProgress, type ProgressChart } from './statusData';

function Chart({ chart }: { chart: ProgressChart }) {
  const styles = useStyles();
  const { colors: palette } = useA11y();
  const [width, setWidth] = useState(290);
  const left = 34;
  const right = width - 15;
  const top = 12;
  const bottom = 110;
  const { goal } = chart;
  const values = chart.points.map(({ value }) => value);
  if (goal !== undefined) values.push(goal);
  const range = Math.max(1, Math.max(...values) - Math.min(...values));
  const step = Math.max(1, Math.ceil(range / 3));
  const min = Math.floor(Math.min(...values) / step) * step;
  const max = Math.ceil(Math.max(...values) / step) * step + step;
  const y = (value: number) => bottom - (value - min) / (max - min) * (bottom - top);
  const x = (index: number) => chart.points.length === 1 ? (left + right) / 2 :
    left + 6 + (right - left - 12) * index / (chart.points.length - 1);
  const last = chart.points.at(-1);
  const colorFor = (value: number) => goal === undefined ? palette.accent : value >= goal ? palette.actionBright : palette.danger;
  const labelIndexes = new Set([0, Math.floor((chart.points.length - 1) / 2), chart.points.length - 1]);
  return (
    <View style={styles.chart} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessible accessibilityLabel={`${chart.exercise}. ${goal === undefined ? 'Goal pending.' : `Goal ${goal} ${chart.unit}.`} ${chart.points.map((p) => `${p.label}, ${p.value} ${chart.unit}`).join('. ')}`}>
      <Svg width="100%" height={137} viewBox={`0 0 ${width} 137`}>
        {[min, min + (max - min) / 2, max].map((tick) => (
          <React.Fragment key={tick}>
            <Line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke={palette.border} />
            <SvgText x={left - 6} y={y(tick) + 4} fontSize={12} textAnchor="end" fill={palette.muted}>{tick}</SvgText>
          </React.Fragment>
        ))}
        {goal !== undefined && <Line x1={left} x2={right} y1={y(goal)} y2={y(goal)} stroke={palette.muted} strokeDasharray="4 4" />}
        {chart.points.map((point, index) => {
          const previous = chart.points[index - 1];
          return previous && <Line key={index} x1={x(index - 1)} y1={y(previous.value)}
            x2={x(index)} y2={y(point.value)} stroke={colorFor(point.value)} strokeWidth={2.5} />;
        })}
        {chart.points.map((point, index) => (
          <React.Fragment key={index}>
            <Circle cx={x(index)} cy={y(point.value)} r={3.5} fill={colorFor(point.value)} />
            {labelIndexes.has(index) && <SvgText x={x(index)} y={131} fontSize={12} fill={palette.muted}
              textAnchor={chart.points.length === 1 ? 'middle' : index === 0 ? 'start' : index === chart.points.length - 1 ? 'end' : 'middle'}>{point.label}</SvgText>}
          </React.Fragment>
        ))}
      </Svg>
      <View style={styles.legend}>
        {last && <Text style={[styles.small, { color: palette.text }]}>Latest {last.value} {chart.unit}</Text>}
        <Text style={[styles.small, { color: palette.muted }]}>{goal === undefined ? 'Goal pending' : `Dashed goal ${goal} ${chart.unit}`}</Text>
      </View>
    </View>
  );
}

export function ProgressCard({ title, progress, sample, cached, onClose, dragHandlers, maxHeight }: {
  title: string;
  progress: MuscleProgress;
  sample?: boolean;
  cached?: boolean;
  onClose: () => void;
  maxHeight: number;
  dragHandlers?: Pick<ViewProps, 'onStartShouldSetResponder' | 'onResponderGrant' | 'onResponderMove' | 'onResponderRelease' | 'onResponderTerminate' | 'onResponderTerminationRequest'>;
}) {
  const styles = useStyles();
  const [index, setIndex] = useState(0);
  const { prefs, colors: palette } = useA11y();
  const page = Math.max(0, Math.min(index, progress.charts.length - 1));
  const chart = progress.charts[page];
  const previous = page > 0 ? () => setIndex(page - 1) : undefined;
  const next = page + 1 < progress.charts.length ? () => setIndex(page + 1) : undefined;
  const swipe = useSwipe({ onSwipeLeft: next, onSwipeRight: previous,
    enabled: progress.charts.length > 1, reduceMotion: true });
  const control = (icon: 'chevron-left' | 'chevron-right' | 'close', label: string, onPress?: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.pressed]}>
      <MaterialIcons name={icon} size={23} color={onPress ? palette.text : palette.muted} />
    </Pressable>
  );
  return (
    <View style={[styles.card, { backgroundColor: palette.surface, maxHeight }, prefs.highContrast && { borderWidth: 1, borderColor: palette.border }]}>
      <View style={styles.header}>
        <View style={styles.dragHeader} {...dragHandlers} testID={dragHandlers ? 'progress-drag-handle' : undefined}>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">{title}</Text>
            <Text style={[styles.small, { color: palette.light ? palette.text : statusColor(palette, progress.status) }]}>
              {statusLabels[progress.status]}{sample ? ' · Sample data' : cached ? ' · Saved history' : ''}
            </Text>
          </View>
          {dragHandlers && <MaterialIcons name="drag-indicator" size={20} color={palette.muted} />}
        </View>
        {control('close', 'Close progress', onClose)}
      </View>
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}
        style={styles.bodyScroll} contentContainerStyle={styles.body}>
        <Text style={[styles.detail, { color: palette.text }]}>{progress.summary}</Text>
        <View style={styles.suggestion}>
          <MaterialIcons name="tips-and-updates" size={17} color={palette.accent} />
          <View style={styles.suggestionText}>
            <Text style={[styles.small, { color: palette.muted }]}>Sample suggestion</Text>
            <Text style={[styles.detail, { color: palette.text }]}>{progress.suggestion}</Text>
          </View>
        </View>
        {chart && <View {...swipe.panHandlers}>
          <Text style={[styles.exercise, { color: palette.text }]} accessibilityRole="header">{chart.exercise}</Text>
          {chart.routine && <Text style={[styles.small, { color: palette.muted }]}>{chart.routine} · {chart.metric}</Text>}
          <Chart chart={chart} />
          {progress.charts.length > 1 && <View style={styles.carousel}>
            {control('chevron-left', 'Previous exercise chart', previous)}
            <View style={styles.dots} accessible accessibilityLabel={`Chart ${page + 1} of ${progress.charts.length}`}>
              {progress.charts.length <= 10
                ? progress.charts.map((entry, position) => <View key={entry.id} style={[styles.dot, position === page && styles.currentDot]} />)
                : <Text style={[styles.small, { color: palette.text }]}>{page + 1} / {progress.charts.length}</Text>}
            </View>
            {control('chevron-right', 'Next exercise chart', next)}
          </View>}
        </View>}
      </ScrollView>
    </View>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  card: { padding: 14, borderRadius: radii.lg, gap: 7 },
  bodyScroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 7 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dragHeader: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerText: { flex: 1, gap: 4 },
  title: { fontFamily: fonts.extraBold, fontSize: 19, lineHeight: 25 },
  detail: typography.detail,
  small: typography.caption,
  suggestion: { backgroundColor: theme.raised, borderRadius: radii.sm, flexDirection: 'row', gap: 8, padding: 9 },
  suggestionText: { flex: 1, gap: 2 },
  exercise: { ...typography.title, marginTop: 4, marginBottom: 4 },
  chart: { gap: 2 },
  legend: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 },
  carousel: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.muted },
  currentDot: { backgroundColor: theme.text },
  control: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
}));
