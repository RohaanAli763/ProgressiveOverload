import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { LineChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useA11y, useTheme, themed } from '../accessibility/A11yContext';
import { dailySeries, e1rm, shortDate, trendSummary, type SetLog } from '../lib/progress';
import { formatValue } from '../lib/wheel';
import { AppBackground, GlassCard, GlassIconButton } from './ui/Glass';

type Metric = 'weight' | 'e1rm';

// Full-screen progress for one exercise: trend sentence, line chart, bests, and every session as text.
// The session list carries the same data as the chart, so TalkBack users get all of it.
export default function ExerciseProgress({
  name,
  logs,
  onClose,
}: {
  name: string | null; // null = closed
  logs: SetLog[]; // this exercise only
  onClose: () => void;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  const insets = useSafeAreaInsets();
  const [metric, setMetric] = useState<Metric>('weight');
  const [allHistory, setAllHistory] = useState(false);
  const close = () => {
    setAllHistory(false);
    onClose();
  };
  const [chartWidth, setChartWidth] = useState(0);

  const series = useMemo(() => dailySeries(logs), [logs]);
  const trend = trendSummary(series);
  const bestWeight = series.reduce((m, p) => Math.max(m, p.bestWeight), 0);
  const bestE1rm = series.reduce((m, p) => Math.max(m, p.bestE1rm), 0);

  const values = series.map((p) => (metric === 'weight' ? p.bestWeight : p.bestE1rm));
  const minValue = values.length ? Math.min(...values) : 0;
  // Start the axis a bit below the lowest point so small gains are visible.
  const yAxisOffset = Math.max(0, Math.floor((minValue * 0.85) / 5) * 5);
  const Y_LABEL_W = 36;
  const plotWidth = Math.max(0, chartWidth - Y_LABEL_W - 16);
  const span = Math.max(1, plotWidth - 52);
  const recentIntervals = Math.max(1, Math.floor(span / 56));
  const intervals = Math.max(1, series.length - 1);
  const scrollable = !allHistory && intervals > recentIntervals;
  const spacing = span / (scrollable ? recentIntervals : intervals);
  const labelIntervals = Math.max(1, Math.floor(intervals / Math.ceil(52 / spacing)));
  const labels = new Set(Array.from({ length: labelIntervals + 1 }, (_, i) =>
    Math.round(i * intervals / labelIntervals)));
  const chartData = series.map((p, i) => ({
    value: metric === 'weight' ? p.bestWeight : p.bestE1rm,
    labelComponent: labels.has(i)
      ? () => <Text style={[styles.axisText, styles.dateLabel]}>{shortDate(p.date)}</Text>
      : undefined,
  }));

  return (
    <Modal visible={name !== null} animationType={prefs.reduceMotion ? "none" : "slide"} onRequestClose={close} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <AppBackground variant="calm" />
        <View style={styles.header}>
          <GlassIconButton icon="arrow-back" tone="accent" onPress={close} accessibilityLabel="Back to history" />
          <View style={styles.headerBadge}>
            <MaterialIcons name="show-chart" size={16} color={theme.accent} />
            <Text style={styles.headerBadgeText}>Progress</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.title} accessibilityRole="header">
            {name}
          </Text>
          <Text style={styles.trend}>{trend}</Text>

          <View style={styles.statsRow}>
            <Stat label="BEST WEIGHT" value={`${formatValue(bestWeight)} kg`} spoken={`Best weight ${formatValue(bestWeight)} kilograms`} />
            <Stat label="EST. 1RM" value={`${formatValue(bestE1rm)} kg`} spoken={`Estimated one rep max ${formatValue(bestE1rm)} kilograms`} />
            <Stat label="SESSIONS" value={String(series.length)} spoken={`${series.length} sessions`} />
          </View>

          <GlassCard style={styles.card}>
            <View style={styles.metricRow}>
              {(['weight', 'e1rm'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMetric(m)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: metric === m }}
                  style={({ pressed }) => [styles.chip, metric === m && styles.chipActive, pressed && styles.pressed]}
                >
                  <Text style={[styles.chipText, metric === m && styles.chipTextActive]}>
                    {m === 'weight' ? 'Top weight' : 'Est. 1RM'}
                  </Text>
                </Pressable>
              ))}
              {series.length > 1 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={allHistory ? 'Show recent sessions' : 'Show all history'}
                  onPress={() => setAllHistory(!allHistory)}
                  style={({ pressed }) => [styles.chip, styles.range, pressed && styles.pressed]}
                >
                  <Text style={[styles.chipText, styles.chipTextActive]}>{allHistory ? 'Recent' : 'All history'}</Text>
                </Pressable>
              )}
            </View>

            <View
              onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}
              accessible
              accessibilityLabel={`Chart of ${metric === 'weight' ? 'top weight' : 'estimated one rep max'} per session. ${trend}.`}
            >
              {series.length < 2 ? (
                <Text style={styles.emptyChart}>Log this exercise on another day to see a chart.</Text>
              ) : (
                plotWidth > 0 && (
                  <LineChart
                    key={`${name}-${allHistory}-${plotWidth}`}
                    data={chartData}
                    width={plotWidth}
                    height={180}
                    spacing={spacing}
                    disableScroll={!scrollable}
                    scrollToEnd={scrollable}
                    scrollAnimation={false}
                    initialSpacing={26}
                    endSpacing={13}
                    yAxisOffset={yAxisOffset}
                    noOfSections={4}
                    yAxisLabelWidth={Y_LABEL_W}
                    color={theme.accent}
                    thickness={3}
                    dataPointsColor={theme.accent}
                    dataPointsRadius={Math.min(4, spacing / 3)}
                    areaChart
                    startFillColor={theme.accent}
                    endFillColor={theme.accent}
                    startOpacity={0.25}
                    endOpacity={0.02}
                    rulesColor={theme.border}
                    yAxisColor="rgba(255, 255, 255, 0)"
                    xAxisColor={theme.border}
                    yAxisTextStyle={styles.axisText}
                    xAxisLabelTextStyle={styles.axisText}
                    isAnimated={!prefs.reduceMotion}
                  />
                )
              )}
            </View>
          </GlassCard>

          <Text style={styles.sectionTitle}>SESSIONS</Text>
          <GlassCard style={styles.card}>
            {[...series].reverse().map((p) => (
              <View
                key={p.date}
                style={styles.sessionRow}
                accessible
                accessibilityLabel={`${shortDate(p.date)}, top set ${formatValue(p.topWeight)} kilograms for ${p.topReps} reps`}
              >
                <Text style={styles.sessionDate}>{shortDate(p.date)}</Text>
                <Text style={styles.sessionSet}>
                  {formatValue(p.topWeight)} kg x {p.topReps}
                </Text>
                <Text style={styles.sessionE1rm}>{formatValue(e1rm(p.topWeight, p.topReps))} e1RM</Text>
              </View>
            ))}
          </GlassCard>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Stat({ label, value, spoken }: { label: string; value: string; spoken: string }) {
  const styles = useStyles();
  return (
    <GlassCard radius={20} style={styles.stat} accessible accessibilityLabel={spoken}>
      <Text style={styles.statValue} maxFontSizeMultiplier={1.4}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </GlassCard>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  headerBadgeText: { color: theme.accent, fontSize: 12, fontFamily: 'Montserrat_700Bold' },
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  title: { color: theme.text, fontSize: 32, lineHeight: 38, fontFamily: 'Montserrat_900Black', letterSpacing: -0.8 },
  trend: { color: theme.accent, fontSize: 15, fontFamily: 'Montserrat_700Bold', lineHeight: 21 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 3,
  },
  statValue: { color: theme.text, fontSize: 17, fontFamily: 'Montserrat_900Black' },
  statLabel: { color: theme.muted, fontSize: 11, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 1 },
  card: {
    padding: 14,
    gap: 10,
  },
  metricRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  range: { marginLeft: 'auto' },
  chip: {
    minHeight: 40,
    paddingHorizontal: 9,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: theme.raised,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: theme.tint, borderColor: 'transparent'},
  chipText: { color: theme.muted, fontSize: 12, fontFamily: 'Montserrat_700Bold' },
  chipTextActive: { color: theme.accent },
  axisText: { color: theme.muted, fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  dateLabel: { width: 52, alignSelf: 'center', textAlign: 'center' },
  emptyChart: {
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    paddingVertical: 32,
  },
  sectionTitle: { color: theme.muted, fontSize: 11, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 1.6, marginTop: 6, marginLeft: 4 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 36, gap: 8 },
  sessionDate: { width: 64, color: theme.muted, fontSize: 13, fontFamily: 'Montserrat_700Bold' },
  sessionSet: { flex: 1, color: theme.text, fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  sessionE1rm: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  pressed: { opacity: 0.75 },
}));
