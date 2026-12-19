import { useTheme, themed } from '../accessibility/A11yContext';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getIdMap, getImprovements, getSetLogs } from '../services/offlineSync';
import type { WorkoutDay } from './Home';
import { activityByDate, indexHistory, recentActivity, type ActivityDay, type CommitChange, type ImprovementLog } from '../lib/history';
import { formatValue } from '../lib/wheel';
import HistoryGroup from '../components/HistoryGroup';
import ProgressOverview from '../components/ProgressOverview';
import { weekStats, type SetLog } from '../lib/progress';
import type { Palette } from '../theme/tokens';
import { buildCommitMap, toLocalDateStr } from '../lib/commits';
import { formatAgo } from '../lib/time';
import GlassSheet from '../components/ui/GlassSheet';
import { GlassCard, GlassChip, GlassIconButton } from '../components/ui/Glass';
import { fonts, radii, TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

const cellColor = (count: number | undefined, theme: Palette) =>
  count === undefined ? theme.raised : count === 0 ? theme.tint : theme.activity[Math.min(4, count) - 1];

// ─── Types ────────────────────────────────────────────────────────────────────

interface GridDay {
  date: Date;
  count: number | undefined;
  dateStr: string;
}

type ViewMode = 'year' | 'month';

// ─── Constants ────────────────────────────────────────────────────────────────

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL  = ['January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_SHORT   = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ─── Year Grid ───────────────────────────────────────────────────────────────

function dateTitle(date: Date) {
  return date.toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  });
}

function calendarLabel(day: GridDay) {
  const activity = day.count === undefined ? 'No workout' : 'Workout, ' + day.count + (day.count === 1 ? ' commit' : ' commits');
  return dateTitle(day.date) + ', ' + activity;
}

function SetChanges({ change }: { change: CommitChange }) {
  const theme = useTheme();
  const s = useS();
  const changes = [
    { delta: change.weight, unit: 'kg' },
    { delta: change.reps, unit: Math.abs(change.reps) === 1 ? 'rep' : 'reps' },
  ].filter(item => item.delta !== 0);
  const description = changes.map(({ delta, unit }) =>
    (delta > 0 ? 'up ' : 'down ') + formatValue(Math.abs(delta)) + ' ' + unit);
  return (
    <View style={s.mark} accessible accessibilityLabel={description.join(', ')}>
      {changes.map(({ delta, unit }) => {
        const color = delta > 0 ? theme.actionBright : theme.danger;
        return (
          <View key={unit} style={s.mark}>
            <MaterialIcons name={delta > 0 ? 'arrow-upward' : 'arrow-downward'} size={16} color={color} />
            <Text style={[s.markText, { color }]}>{formatValue(Math.abs(delta))} {unit}</Text>
          </View>
        );
      })}
    </View>
  );
}

function RoutineList({ day, showCommits = false }: { day: ActivityDay; showCommits?: boolean }) {
  const s = useS();
  return (
    <>
      {[...day.routines].map(([routineId, routine]) => (
        <HistoryGroup key={routineId} title={routine.name} count={routine.exercises.size}>
          <View style={s.activityDivider} />
          {[...routine.exercises].map(([exerciseId, exercise]) => (
            <View key={exerciseId} style={s.feedInfo}>
              <View style={s.exerciseHeading}>
                {!showCommits && <View style={s.exerciseDot} />}
                <Text style={s.exerciseName}>{exercise.name}</Text>
                {showCommits && exercise.committed && <GlassChip icon="commit" label="1 commit" tone="accent" />}
              </View>
              {exercise.pending && <GlassChip label="Waiting to sync" icon="cloud-off" tone="warn" style={s.pendingChip} />}
              {exercise.sets.map(set => (
                <View key={set.id} style={s.setLine}>
                  <Text style={s.setDetails}>
                    {set.setNumber === null ? 'Commit' : `Set ${set.setNumber}`}
                    {' · '}
                    {set.weight !== null ? `${formatValue(set.weight)} kg` : ''}
                    {set.weight !== null && set.reps !== null ? ' × ' : ''}
                    {set.reps !== null ? `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}` : ''}
                    {set.weight === null && set.reps === null ? 'No set details' : ''}
                  </Text>
                  {set.change && <SetChanges change={set.change} />}
                </View>
              ))}
            </View>
          ))}
        </HistoryGroup>
      ))}
    </>
  );
}

function YearGrid({
  onSelectDate,
  commitMap,
  scrollViewRef,
}: {
  onSelectDate: (day: GridDay) => void;
  commitMap: Record<string, number>;
  scrollViewRef: React.RefObject<ScrollView | null>;
}) {
  const theme = useTheme();
  const yg = useYg();
  const gridWeeks = React.useMemo(() => {
    const today = new Date();
    const endDate = new Date(today);
    endDate.setDate(today.getDate() + (6 - today.getDay()));
    endDate.setHours(23, 59, 59, 999);

    const startDate = new Date(endDate);
    startDate.setDate(endDate.getDate() - 370);
    startDate.setHours(0, 0, 0, 0);

    const weeks: GridDay[][] = [];
    const cur = new Date(startDate);
    for (let w = 0; w < 53; w++) {
      const week: GridDay[] = [];
      for (let d = 0; d < 7; d++) {
        const dateStr = toLocalDateStr(cur);
        week.push({ date: new Date(cur), count: commitMap[dateStr], dateStr });
        cur.setDate(cur.getDate() + 1);
      }
      weeks.push(week);
    }
    return weeks;
  }, [commitMap]);

  const monthHeaders = React.useMemo(() => {
    const headers: { month: string; colIdx: number }[] = [];
    let lastMonth = -1;
    gridWeeks.forEach((week, colIdx) => {
      const m = week[0].date.getMonth();
      if (m !== lastMonth) { headers.push({ month: MONTHS_SHORT[m], colIdx }); lastMonth = m; }
    });
    return headers;
  }, [gridWeeks]);

  return (
    <View style={yg.gridContainer}>
      {/* Weekday labels */}
      <View style={yg.weekdayLabels}>
        {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((label, i) => (
          <Text key={i} style={yg.weekdayText}>{label}</Text>
        ))}
      </View>

      {/* Scrollable grid */}
      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={yg.gridScroll}
      >
        <View>
          {/* Month header row */}
          <View style={yg.monthsRow}>
            {monthHeaders.map((hdr, idx) => (
              <Text key={idx} style={[yg.monthLabel, { left: hdr.colIdx * 13 }]}>
                {hdr.month}
              </Text>
            ))}
          </View>

          {/* Day cells */}
          <View style={yg.columnsMatrix}>
            {gridWeeks.map((week, wIdx) => (
              <View key={wIdx} style={yg.gridColumn}>
                {week.map((day, dIdx) => (
                  <Pressable
                    key={dIdx}
                    accessibilityRole="button"
                    accessibilityLabel={calendarLabel(day)}
                    onPress={() => onSelectDate(day)}
                    style={({ pressed }) => [yg.dayCell, { backgroundColor: cellColor(day.count, theme) }, pressed && { opacity: 0.7 }]}
                  />
                ))}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const useYg = themed(theme => StyleSheet.create({
  gridContainer: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  weekdayLabels: { justifyContent: 'space-between', paddingVertical: 22, width: 26 },
  weekdayText: {
    color: theme.muted, fontSize: 12, fontFamily: 'Montserrat_700Bold',
    lineHeight: 9, textAlign: 'right',
  },
  gridScroll: { paddingRight: 10 },
  monthsRow: { height: 18, position: 'relative', marginBottom: 4 },
  monthLabel: { position: 'absolute', color: theme.muted, fontSize: 9, fontFamily: 'Montserrat_700Bold' },
  columnsMatrix: { flexDirection: 'row', gap: 4 },
  gridColumn: { gap: 4 },
  dayCell: { width: 9, height: 9, borderRadius: 3 },
}));

// ─── Month Grid ───────────────────────────────────────────────────────────────

function MonthGrid({
  onSelectDate,
  commitMap,
  viewYear,
  viewMonth,
  onPrev,
  onNext,
}: {
  onSelectDate: (day: GridDay) => void;
  commitMap: Record<string, number>;
  viewYear: number;
  viewMonth: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const theme = useTheme();
  const mg = useMg();
  const today = new Date();
  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  // Build calendar cells: blanks for days before the 1st, then day cells
  const calRows = React.useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    // Total cells = leading blanks + days, padded to full weeks
    const total = firstDay + daysInMonth;
    const totalCells = Math.ceil(total / 7) * 7;

    const cells: (GridDay | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(viewYear, viewMonth, d);
      const dateStr = toLocalDateStr(date);
      cells.push({ date, count: commitMap[dateStr], dateStr });
    }
    while (cells.length < totalCells) cells.push(null);

    // Split into rows of 7
    const rows: (GridDay | null)[][] = [];
    for (let r = 0; r < cells.length / 7; r++) {
      rows.push(cells.slice(r * 7, r * 7 + 7));
    }
    return rows;
  }, [commitMap, viewYear, viewMonth]);

  // Stats for this month only
  const monthCommits = React.useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return Object.entries(commitMap)
      .filter(([k]) => k.startsWith(prefix))
      .reduce((sum, [, v]) => sum + v, 0);
  }, [commitMap, viewYear, viewMonth]);

  const monthActiveDays = React.useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return Object.keys(commitMap).filter((k) => k.startsWith(prefix)).length;
  }, [commitMap, viewYear, viewMonth]);

  return (
    <View>
      {/* Month navigator */}
      <View style={mg.navRow}>
        <Pressable
          onPress={onPrev}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          hitSlop={8}
          style={({ pressed }) => [mg.navBtn, pressed && mg.navBtnPressed]}
        >
          <MaterialIcons name="chevron-left" size={20} color={theme.accent} />
        </Pressable>

        <View style={mg.monthNameWrap}>
          <Text style={mg.monthName} accessibilityRole="header">{MONTHS_FULL[viewMonth]} {viewYear}</Text>
          {isCurrentMonth && <View style={mg.currentDot} />}
        </View>

        <Pressable
          onPress={onNext}
          disabled={isCurrentMonth}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: isCurrentMonth }}
          hitSlop={8}
          style={({ pressed }) => [mg.navBtn, pressed && mg.navBtnPressed, isCurrentMonth && mg.navBtnDisabled]}
        >
          <MaterialIcons name="chevron-right" size={20} color={isCurrentMonth ? theme.border : theme.accent} />
        </Pressable>
      </View>

      {/* Month stats strip */}
      <View style={mg.statsStrip}>
        <View style={mg.statItem}>
          <Text style={mg.statVal}>{monthCommits}</Text>
          <Text style={mg.statLbl}>commits</Text>
        </View>
        <View style={mg.statDivider} />
        <View style={mg.statItem}>
          <Text style={mg.statVal}>{monthActiveDays}</Text>
          <Text style={mg.statLbl}>active days</Text>
        </View>
      </View>

      {/* Day-of-week column headers */}
      <View style={mg.dayHeaders}>
        {DAYS_SHORT.map((d) => (
          <Text key={d} style={mg.dayHeaderText}>{d}</Text>
        ))}
      </View>

      {/* Calendar rows */}
      {calRows.map((row, rIdx) => (
        <View key={rIdx} style={mg.calRow}>
          {row.map((cell, cIdx) => {
            if (!cell) {
              return <View key={cIdx} style={mg.emptyCell} />;
            }
            const isToday = toLocalDateStr(today) === cell.dateStr;
            const ink = (cell.count ?? 0) >= 3 ? theme.onAccent : theme.text;
            return (
              <Pressable
                key={cIdx}
                accessibilityRole="button"
                accessibilityLabel={calendarLabel(cell)}
                accessibilityHint="Shows routines and sets logged on this date"
                onPress={() => onSelectDate(cell)}
                style={({ pressed }) => [
                  mg.dayCell,
                  { backgroundColor: cellColor(cell.count, theme) },
                  isToday && mg.todayCell,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={[mg.dayNum, cell.count !== undefined && { color: ink }]}>
                  {cell.date.getDate()}
                </Text>
                {cell.count !== undefined && cell.count > 0 && (
                  <Text style={[mg.commitCount, { color: ink }]}>{cell.count}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const useMg = themed(theme => StyleSheet.create({
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  navBtnPressed: { backgroundColor: theme.tint },
  navBtnDisabled: { opacity: 0.35 },
  monthNameWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  monthName: { color: theme.text, fontSize: 16, fontFamily: 'Montserrat_800ExtraBold' },
  currentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.actionBright },
  statsStrip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 0, backgroundColor: theme.raised, borderRadius: 16, borderWidth: 1,
    borderColor: 'transparent', paddingVertical: 10, marginBottom: 14,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 1 },
  statVal: { color: theme.text, fontSize: 14, fontFamily: 'Montserrat_900Black' },
  statLbl: { color: theme.muted, fontSize: 12, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.5 },
  statDivider: { width: 1, height: 22, backgroundColor: theme.border },
  dayHeaders: { flexDirection: 'row', marginBottom: 4 },
  dayHeaderText: {
    flex: 1, textAlign: 'center', color: theme.muted,
    fontSize: 10, fontFamily: 'Montserrat_700Bold',
  },
  calRow: { flexDirection: 'row', marginBottom: 4 },
  emptyCell: { flex: 1, height: 42, margin: 2, borderRadius: 12, backgroundColor: 'transparent' },
  dayCell: {
    flex: 1, height: 42, margin: 2, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', gap: 1,
    borderWidth: 1, borderColor: 'transparent',
  },
  todayCell: { borderColor: theme.accent, borderWidth: 1.5 },
  dayNum: { color: theme.muted, fontSize: 14, lineHeight: 18, fontFamily: 'Montserrat_700Bold' },
  commitCount: { fontSize: 10, lineHeight: 13, fontFamily: fonts.bodySemiBold },
}));

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function History({ workoutDays }: { workoutDays: WorkoutDay[] }) {
  const theme = useTheme();
  const s = useS();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ImprovementLog[]>([]);
  const [history, setHistory] = useState<SetLog[]>([]);
  const [selectedDate, setSelectedDate] = useState<GridDay | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  // Activity (commits, calendar, feed) is what History opens on; Progress is the per-exercise list.
  const [section, setSection] = useState<'activity' | 'progress'>('activity');

  // Month view navigation state
  const today = new Date();
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [viewYear, setViewYear] = useState(today.getFullYear());

  const scrollViewRef = useRef<ScrollView>(null);
  // Set when History is showing the phone's saved copy (offline): when that copy was made.
  const [cachedAt, setCachedAt] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    // Offline: the copy saved on the phone, plus workouts still waiting to sync.
    Promise.all([getImprovements(), getSetLogs()]).then(([commits, setLogData]) => {
      if (isMounted) {
        setLogs(commits.data);
        setHistory(setLogData.data);
        setCachedAt(commits.fromCache || setLogData.fromCache ? commits.savedAt ?? setLogData.savedAt ?? 0 : null);
        setLoading(false);
      }
    });
    return () => { isMounted = false; };
  }, []);

  // Auto-scroll year grid to the right
  useEffect(() => {
    if (!loading && viewMode === 'year') {
      const timer = setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: false });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [loading, viewMode]);

  // Month navigation
  const goToPrevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); }
    else setViewMonth((m) => m - 1);
  };
  const goToNextMonth = () => {
    const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();
    if (isCurrentMonth) return;
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); }
    else setViewMonth((m) => m + 1);
  };

  const index = React.useMemo(() => indexHistory(workoutDays, history, getIdMap()), [workoutDays, history]);
  const byDate = React.useMemo(() => activityByDate(index, logs), [index, logs]);
  const commitMap = React.useMemo(() => buildCommitMap(logs, byDate.keys()), [logs, byDate]);
  const activity = React.useMemo(() => recentActivity(byDate), [byDate]);
  const selectedDay = selectedDate && byDate.get(selectedDate.dateStr);

  // Overall stats
  const totalImprovements = logs.length;
  const activeDays = Object.keys(commitMap).length;
  const week = weekStats(history.map((l) => toLocalDateStr(new Date(l.loggedAt))), today);
  const stats = [
    { key: 'commits', icon: 'commit', color: theme.actionBright, value: totalImprovements, label: 'TOTAL COMMITS', a11y: `${totalImprovements} total commits` },
    { key: 'days', icon: 'event-available', color: theme.accent, value: activeDays, label: 'ACTIVE DAYS', a11y: `${activeDays} active days` },
    { key: 'week', icon: 'date-range', color: theme.accent, value: week.daysThisWeek, label: 'THIS WEEK', a11y: `${week.daysThisWeek} workout days this week` },
    { key: 'streak', icon: 'local-fire-department', color: theme.warn, value: week.streakWeeks, label: 'WEEK STREAK', a11y: `${week.streakWeeks} week streak` },
  ] as const;

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={s.loadingText}>Loading history logs…</Text>
      </View>
    );
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">

      {/* Offline: say what is shown (the phone's copy, and how old it is) */}
      {cachedAt !== null && (
        <GlassCard tone="warn" radius={18} style={s.offlineCard}>
          <MaterialIcons name="cloud-off" size={20} color={theme.warn} />
          <Text style={s.offlineText}>
            Couldn&apos;t reach the server. Showing history saved on this phone ({formatAgo(cachedAt)}) plus workouts waiting to sync.
          </Text>
        </GlassCard>
      )}

      {/* ── Activity | Progress switch ── */}
      <View style={s.segment} accessibilityRole="tablist">
        {(['activity', 'progress'] as const).map((key) => {
          const on = section === key;
          return (
            <Pressable
              key={key}
              onPress={() => setSection(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [s.segmentBtn, on && s.segmentBtnOn, pressed && s.switchLinkPressed]}
            >
              <MaterialIcons name={key === 'activity' ? 'commit' : 'show-chart'} size={18} color={on ? theme.accent : theme.muted} />
              <Text style={[s.segmentText, on && s.segmentTextOn]}>{key === 'activity' ? 'Activity' : 'Progress'}</Text>
            </Pressable>
          );
        })}
      </View>

      {section === 'progress' ? (
        <ProgressOverview index={index} />
      ) : (
        <>
        {/* ── Overall Stats ── */}
        <View style={s.statsGrid}>
          {stats.map((st) => (
            <GlassCard key={st.key} radius={20} style={s.statsCard} accessible accessibilityLabel={st.a11y}>
              <MaterialIcons name={st.icon} size={18} color={st.color} />
              <Text style={s.statsVal}>{st.value}</Text>
              <Text style={s.statsLabel}>{st.label}</Text>
            </GlassCard>
          ))}
        </View>

        {/* ── Contribution Card ── */}
        <GlassCard style={s.card}>
          {/* Card heading + switch link */}
          <View style={s.cardHeadingRow}>
            <Text style={s.cardTitle}>Training calendar</Text>
            <Pressable
              onPress={() => setViewMode(viewMode === 'year' ? 'month' : 'year')}
              accessibilityRole="button"
              hitSlop={6}
              accessibilityLabel={viewMode === 'year' ? 'Switch to monthly view' : 'Switch to yearly view'}
              style={({ pressed }) => [s.switchLink, pressed && s.switchLinkPressed]}
            >
              <Text style={s.switchLinkText}>
                {viewMode === 'year' ? 'Month' : 'Year'}
              </Text>
              <MaterialIcons
                name={viewMode === 'year' ? 'calendar-today' : 'date-range'}
                size={14}
                color={theme.accent}
              />
            </Pressable>
          </View>
          <Text style={s.cardSubtitle}>
            Tap a date to view its workouts.
          </Text>

          {viewMode === 'year' ? (
            <YearGrid onSelectDate={setSelectedDate} commitMap={commitMap} scrollViewRef={scrollViewRef} />
          ) : (
            <MonthGrid
              onSelectDate={setSelectedDate}
              commitMap={commitMap}
              viewYear={viewYear}
              viewMonth={viewMonth}
              onPrev={goToPrevMonth}
              onNext={goToNextMonth}
            />
          )}

          {/* Legend */}
          <View style={s.legendRow}>
            <Text style={s.legendText}>Workout commits</Text>
            <Text style={s.legendText}>0</Text>
            {[0, 1, 2, 3, 4].map((n) => (
              <View key={n} style={[s.legendCell, { backgroundColor: cellColor(n, theme) }]} />
            ))}
            <Text style={s.legendText}>4+</Text>
          </View>
        </GlassCard>

        {/* ── Activity Feed ── */}
        <GlassCard style={s.feedCard}>
          <Text style={s.feedTitle}>Recent Activity</Text>
          <Text style={s.feedSub}>Last 7 active days</Text>

          {activity.length === 0 ? (
            <View style={s.emptyFeed}>
              <MaterialIcons name="history" size={24} color={theme.muted} />
              <Text style={s.emptyText}>No activity recorded yet.</Text>
              <Text style={s.emptySubtext}>Your set activity logs will show up here.</Text>
            </View>
          ) : (
            activity.map(([key, day]) => (
              <View key={key} style={s.dateGroup}>
                <Text style={s.groupHeader}>{dateTitle(day.date)}</Text>
                <RoutineList day={day} />
              </View>
            ))
          )}
        </GlassCard>

        {selectedDate && (
          <GlassSheet visible onClose={() => setSelectedDate(null)} closeLabel="Close day details">
            <View style={s.dayHeading}>
              <Text accessibilityRole="header" style={s.dayTitle}>{dateTitle(selectedDate.date)}</Text>
              <GlassIconButton icon="close" accessibilityLabel="Close workout details" onPress={() => setSelectedDate(null)} />
            </View>
            <ScrollView style={s.dayScroll} contentContainerStyle={s.dayContent} nestedScrollEnabled>
              {selectedDay ? (
                <>
                  <Text style={s.changeHint}>Arrows show changes since each set was last logged.</Text>
                  <RoutineList day={selectedDay} showCommits />
                </>
              ) : (
                <Text style={s.emptySubtext}>No workouts logged for this date.</Text>
              )}
            </ScrollView>
          </GlassSheet>
        )}
        </>
      )}
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const useS = themed(theme => StyleSheet.create({
  container: { paddingBottom: TAB_SCREEN_BOTTOM_PADDING, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  offlineCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  offlineText: { flex: 1, color: theme.warn, fontSize: 13, lineHeight: 18, fontFamily: 'Montserrat_700Bold' },
  loadingText: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },

  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radii.pill,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentBtnOn: { backgroundColor: theme.tint, borderColor: 'transparent'},
  segmentText: { color: theme.muted, fontSize: 14, fontFamily: fonts.bold },
  segmentTextOn: { color: theme.accent, fontFamily: fonts.extraBold },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statsCard: {
    flexBasis: '47%', flexGrow: 1, paddingVertical: 14, paddingHorizontal: 10, alignItems: 'center', gap: 2,
  },
  statsVal: { color: theme.text, fontSize: 24, fontFamily: 'Montserrat_900Black' },
  statsLabel: { color: theme.muted, fontSize: 12, lineHeight: 17, fontFamily: fonts.extraBold, letterSpacing: 0.5 },

  // Switch link
  cardHeadingRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 0,
  },
  switchLink: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 36, paddingHorizontal: 12, borderRadius: 999,
    backgroundColor: theme.tint, borderWidth: 1, borderColor: 'transparent',
  },
  switchLinkPressed: { opacity: 0.6 },
  switchLinkText: {
    color: theme.accent,
    fontSize: 12,
    fontFamily: 'Montserrat_700Bold',
  },

  // Grid card
  card: {
    padding: 16,
  },
  cardTitle: { flexShrink: 1, color: theme.text, fontSize: 17, fontFamily: 'Montserrat_800ExtraBold' },
  cardSubtitle: {
    color: theme.muted, fontSize: 12,
    lineHeight: 17, fontFamily: 'Inter_400Regular',
    marginTop: 4, marginBottom: 14,
  },

  // Legend
  legendRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 12 },
  legendText: { color: theme.muted, fontSize: 12, fontFamily: 'Montserrat_700Bold', marginHorizontal: 2 },
  legendCell: { width: 10, height: 10, borderRadius: 3 },

  // Feed card
  feedCard: {
    padding: 16, minHeight: 200,
  },
  feedTitle: { color: theme.text, fontSize: 18, fontFamily: 'Montserrat_800ExtraBold' },
  feedSub: { color: theme.muted, fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular', marginBottom: 14, marginTop: 4 },
  emptyFeed: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 8 },
  emptyText: { color: theme.text, fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  emptySubtext: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },

  dayHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  dayTitle: { flex: 1, color: theme.text, fontFamily: fonts.extraBold, fontSize: 18, lineHeight: 25 },
  dayScroll: { flexShrink: 1, flexGrow: 0, backgroundColor: theme.surface, borderRadius: radii.md },
  dayContent: { paddingHorizontal: 14, paddingVertical: 10 },
  dateGroup: { marginBottom: 12, paddingHorizontal: 12, paddingTop: 12, backgroundColor: theme.raised, borderRadius: radii.sm },
  groupHeader: {
    color: theme.accent, fontSize: 12, lineHeight: 17, fontFamily: fonts.bold, letterSpacing: 0.4,
  },
  pendingChip: { alignSelf: 'flex-start', marginTop: 4 },
  feedInfo: { gap: 4, paddingVertical: 4 },
  activityDivider: { height: 1, backgroundColor: theme.text },
  exerciseHeading: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  changeHint: { color: theme.muted, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, marginBottom: 6 },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  markText: { color: theme.muted, fontFamily: fonts.bodySemiBold, fontSize: 12, lineHeight: 18 },
  setLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 6 },
  exerciseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.actionBright },
  exerciseName: { flex: 1, color: theme.text, fontSize: 14, lineHeight: 20, fontFamily: fonts.bold },
  setDetails: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },

}));
