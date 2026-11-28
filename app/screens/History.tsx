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
import { getImprovements, getSetLogs } from '../services/offlineSync';
import ProgressOverview from '../components/ProgressOverview';
import { weekStats, type SetLog } from '../lib/progress';
import { buildCommitMap, getContributionColor, toLocalDateStr } from '../lib/commits';
import { formatAgo } from '../lib/time';
import { GlassCard, GlassChip } from '../components/ui/Glass';
import { colors, fonts, glass, radii, TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

// Empty days are see-through glass instead of a solid square.
const cellColor = (count: number) => (count === 0 ? '#2c2c2e' : getContributionColor(count));

// ─── Types ────────────────────────────────────────────────────────────────────

interface ImprovementLog {
  id: string;
  weight: number | null;
  reps: number | null;
  logged_at: string;
  exercises: { name: string } | null;
  pending?: boolean; // predicted from a workout that hasn't synced yet
}

interface GridDay {
  date: Date;
  count: number;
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

function YearGrid({
  commitMap,
  scrollViewRef,
}: {
  commitMap: Record<string, number>;
  scrollViewRef: React.RefObject<ScrollView | null>;
}) {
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
        week.push({ date: new Date(cur), count: commitMap[dateStr] || 0, dateStr });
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
                  <View
                    key={dIdx}
                    style={[yg.dayCell, { backgroundColor: cellColor(day.count) }]}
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

const yg = StyleSheet.create({
  gridContainer: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  weekdayLabels: { justifyContent: 'space-between', paddingVertical: 22, width: 26 },
  weekdayText: {
    color: '#98989f', fontSize: 9, fontFamily: 'Montserrat_700Bold',
    lineHeight: 9, textAlign: 'right',
  },
  gridScroll: { paddingRight: 10 },
  monthsRow: { height: 18, position: 'relative', marginBottom: 4 },
  monthLabel: { position: 'absolute', color: '#98989f', fontSize: 9, fontFamily: 'Montserrat_700Bold' },
  columnsMatrix: { flexDirection: 'row', gap: 4 },
  gridColumn: { gap: 4 },
  dayCell: { width: 9, height: 9, borderRadius: 3 },
});

// ─── Month Grid ───────────────────────────────────────────────────────────────

function MonthGrid({
  commitMap,
  viewYear,
  viewMonth,
  onPrev,
  onNext,
}: {
  commitMap: Record<string, number>;
  viewYear: number;
  viewMonth: number;
  onPrev: () => void;
  onNext: () => void;
}) {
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
      cells.push({ date, count: commitMap[dateStr] || 0, dateStr });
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
          <MaterialIcons name="chevron-left" size={20} color="#409cff" />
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
          <MaterialIcons name="chevron-right" size={20} color={isCurrentMonth ? '#48484a' : '#409cff'} />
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
            return (
              <View
                key={cIdx}
                style={[
                  mg.dayCell,
                  { backgroundColor: cellColor(cell.count) },
                  isToday && mg.todayCell,
                ]}
              >
                <Text style={[mg.dayNum, cell.count > 0 && mg.dayNumActive]}>
                  {cell.date.getDate()}
                </Text>
                {cell.count > 0 && (
                  <Text style={mg.commitCount}>{cell.count}</Text>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const mg = StyleSheet.create({
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1a2635',
  },
  navBtnPressed: { backgroundColor: '#1a2939' },
  navBtnDisabled: { opacity: 0.35 },
  monthNameWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  monthName: { color: '#ffffff', fontSize: 16, fontFamily: 'Montserrat_800ExtraBold' },
  currentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#30d158' },
  statsStrip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 0, backgroundColor: '#252527', borderRadius: 16, borderWidth: 1,
    borderColor: 'transparent', paddingVertical: 10, marginBottom: 14,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 1 },
  statVal: { color: '#dae3ee', fontSize: 14, fontFamily: 'Montserrat_900Black' },
  statLbl: { color: '#98989f', fontSize: 8, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.5 },
  statDivider: { width: 1, height: 22, backgroundColor: '#333335' },
  dayHeaders: { flexDirection: 'row', marginBottom: 4 },
  dayHeaderText: {
    flex: 1, textAlign: 'center', color: '#98989f',
    fontSize: 10, fontFamily: 'Montserrat_700Bold',
  },
  calRow: { flexDirection: 'row', marginBottom: 4 },
  emptyCell: { flex: 1, height: 42, margin: 2, borderRadius: 12, backgroundColor: 'transparent' },
  dayCell: {
    flex: 1, height: 42, margin: 2, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', gap: 1,
    borderWidth: 1, borderColor: 'transparent',
  },
  todayCell: { borderColor: '#409cff', borderWidth: 1.5 },
  dayNum: { color: '#98989f', fontSize: 12, fontFamily: 'Montserrat_700Bold' },
  dayNumActive: { color: '#ffffff' },
  commitCount: { color: '#ffffff', fontSize: 8, fontFamily: 'Montserrat_700Bold' },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function History() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ImprovementLog[]>([]);
  const [history, setHistory] = useState<SetLog[]>([]);
  const [commitMap, setCommitMap] = useState<Record<string, number>>({});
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
        setCommitMap(buildCommitMap(commits.data));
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

  // Grouped activity feed
  const groupedLogs = React.useMemo(() => {
    const groups: Record<string, ImprovementLog[]> = {};
    logs.forEach((log) => {
      const dateHeader = new Date(log.logged_at).toLocaleDateString(undefined, {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      });
      if (!groups[dateHeader]) groups[dateHeader] = [];
      groups[dateHeader].push(log);
    });
    return groups;
  }, [logs]);

  // Overall stats
  const totalImprovements = logs.length;
  const activeDays = Object.keys(commitMap).length;
  const week = weekStats(history.map((l) => toLocalDateStr(new Date(l.loggedAt))), today);
  const stats = [
    { key: 'commits', icon: 'commit', color: '#30d158', value: totalImprovements, label: 'TOTAL COMMITS', a11y: `${totalImprovements} total commits` },
    { key: 'days', icon: 'event-available', color: '#409cff', value: activeDays, label: 'ACTIVE DAYS', a11y: `${activeDays} active days` },
    { key: 'week', icon: 'date-range', color: '#409cff', value: week.daysThisWeek, label: 'THIS WEEK', a11y: `${week.daysThisWeek} workout days this week` },
    { key: 'streak', icon: 'local-fire-department', color: '#ff9f0a', value: week.streakWeeks, label: 'WEEK STREAK', a11y: `${week.streakWeeks} week streak` },
  ] as const;

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#409cff" />
        <Text style={s.loadingText}>Loading history logs…</Text>
      </View>
    );
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">

      {/* Offline: say what is shown (the phone's copy, and how old it is) */}
      {cachedAt !== null && (
        <GlassCard tone="warn" radius={18} style={s.offlineCard}>
          <MaterialIcons name="cloud-off" size={20} color="#ff9f0a" />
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
              <MaterialIcons name={key === 'activity' ? 'commit' : 'show-chart'} size={18} color={on ? colors.accent : colors.muted} />
              <Text style={[s.segmentText, on && s.segmentTextOn]}>{key === 'activity' ? 'Activity' : 'Progress'}</Text>
            </Pressable>
          );
        })}
      </View>

      {section === 'progress' ? (
        <ProgressOverview logs={history} />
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
            <Text style={s.cardTitle}>Commit History</Text>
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
                color="#409cff"
              />
            </Pressable>
          </View>
          <Text style={s.cardSubtitle}>
            {viewMode === 'year'
              ? 'Your exercise improvements over the past 12 months'
              : 'Daily activity for the selected month'}
          </Text>

          {viewMode === 'year' ? (
            <YearGrid commitMap={commitMap} scrollViewRef={scrollViewRef} />
          ) : (
            <MonthGrid
              commitMap={commitMap}
              viewYear={viewYear}
              viewMonth={viewMonth}
              onPrev={goToPrevMonth}
              onNext={goToNextMonth}
            />
          )}

          {/* Legend */}
          <View style={s.legendRow}>
            <Text style={s.legendText}>Less</Text>
            {[0, 1, 2, 3, 4].map((n) => (
              <View key={n} style={[s.legendCell, { backgroundColor: cellColor(n) }]} />
            ))}
            <Text style={s.legendText}>More</Text>
          </View>
        </GlassCard>

        {/* ── Activity Feed ── */}
        <GlassCard style={s.feedCard}>
          <Text style={s.feedTitle}>Recent Activity</Text>
          <Text style={s.feedSub}>Last 7 active days</Text>

          {totalImprovements === 0 ? (
            <View style={s.emptyFeed}>
              <MaterialIcons name="history" size={24} color="#98989f" />
              <Text style={s.emptyText}>No commits recorded yet.</Text>
              <Text style={s.emptySubtext}>Your set activity logs will show up here.</Text>
            </View>
          ) : (
            Object.keys(groupedLogs).slice(0, 7).map((dateHeader) => (
              <View key={dateHeader} style={s.dateGroup}>
                <Text style={s.groupHeader}>{dateHeader}</Text>
                <View style={s.groupBody}>
                  {groupedLogs[dateHeader].map((log) => {
                    const logTime = new Date(log.logged_at).toLocaleTimeString(undefined, {
                      hour: '2-digit', minute: '2-digit',
                    });
                    return (
                      <View key={log.id} style={s.feedItem}>
                        <View style={s.timelineCol}>
                          <View style={[s.timelineDot, log.pending && s.timelineDotPending]} />
                          <View style={s.timelineLine} />
                        </View>
                        <View style={s.feedInfo}>
                          <Text style={s.exerciseName} numberOfLines={1}>
                            {log.exercises?.name ?? 'Deleted Exercise'}
                          </Text>
                          {log.pending && <GlassChip label="Waiting to sync" icon="cloud-off" tone="warn" style={s.pendingChip} />}
                          <Text style={s.setDetails}>
                            {log.weight !== null ? `${log.weight} kg` : ''}
                            {log.weight !== null && log.reps !== null ? ' × ' : ''}
                            {log.reps !== null ? `${log.reps} reps` : ''}
                            {log.weight === null && log.reps === null ? 'empty set' : ''}
                          </Text>
                        </View>
                        <Text style={s.timeText}>{logTime}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))
          )}
        </GlassCard>
        </>
      )}
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: { paddingBottom: TAB_SCREEN_BOTTOM_PADDING, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  offlineCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  offlineText: { flex: 1, color: '#ffc85c', fontSize: 13, lineHeight: 18, fontFamily: 'Montserrat_700Bold' },
  loadingText: { color: '#98989f', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },

  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radii.pill,
    backgroundColor: '#1c1c1e',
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
  segmentBtnOn: { backgroundColor: glass.accentFill, borderColor: 'transparent'},
  segmentText: { color: colors.muted, fontSize: 14, fontFamily: fonts.bold },
  segmentTextOn: { color: colors.accent, fontFamily: fonts.extraBold },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statsCard: {
    flexBasis: '47%', flexGrow: 1, paddingVertical: 14, paddingHorizontal: 10, alignItems: 'center', gap: 2,
  },
  statsVal: { color: '#ffffff', fontSize: 24, fontFamily: 'Montserrat_900Black' },
  statsLabel: { color: '#98989f', fontSize: 9, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 1.2 },

  // Switch link
  cardHeadingRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 0,
  },
  switchLink: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 36, paddingHorizontal: 12, borderRadius: 999,
    backgroundColor: '#1a2939', borderWidth: 1, borderColor: 'transparent',
  },
  switchLinkPressed: { opacity: 0.6 },
  switchLinkText: {
    color: '#409cff',
    fontSize: 12,
    fontFamily: 'Montserrat_700Bold',
  },

  // Grid card
  card: {
    padding: 16,
  },
  cardTitle: { color: '#ffffff', fontSize: 18, fontFamily: 'Montserrat_800ExtraBold' },
  cardSubtitle: {
    color: '#98989f', fontSize: 12,
    lineHeight: 17, fontFamily: 'Inter_400Regular',
    marginTop: 4, marginBottom: 14,
  },

  // Legend
  legendRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 12 },
  legendText: { color: '#98989f', fontSize: 9, fontFamily: 'Montserrat_700Bold', marginHorizontal: 2 },
  legendCell: { width: 10, height: 10, borderRadius: 3 },

  // Feed card
  feedCard: {
    padding: 16, minHeight: 200,
  },
  feedTitle: { color: '#ffffff', fontSize: 18, fontFamily: 'Montserrat_800ExtraBold' },
  feedSub: { color: '#98989f', fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular', marginBottom: 14, marginTop: 4 },
  emptyFeed: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 8 },
  emptyText: { color: '#dae3ee', fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  emptySubtext: { color: '#98989f', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },

  dateGroup: { marginBottom: 16 },
  groupHeader: {
    color: '#409cff', fontSize: 11, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.6,
    marginBottom: 10, backgroundColor: '#1a2635',
    paddingVertical: 5, paddingHorizontal: 12, borderRadius: 999, alignSelf: 'flex-start', overflow: 'hidden',
  },
  groupBody: { paddingLeft: 4 },
  feedItem: { flexDirection: 'row', alignItems: 'stretch', minHeight: 46 },
  timelineCol: { width: 16, alignItems: 'center' },
  timelineDot: {
    width: 8, height: 8, borderRadius: 4, backgroundColor: '#30d158', marginTop: 5, zIndex: 1,
  },
  timelineDotPending: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#ff9f0a' },
  pendingChip: { alignSelf: 'flex-start', marginTop: 4 },
  timelineLine: { position: 'absolute', top: 14, bottom: -12, width: 1, backgroundColor: '#333335' },
  feedInfo: { flex: 1, paddingLeft: 10, paddingBottom: 10, gap: 4 },
  exerciseName: { color: '#ffffff', fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  setDetails: { color: '#98989f', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  timeText: {
    color: '#98989f', fontSize: 12,
    lineHeight: 17, fontFamily: 'Inter_400Regular', textAlign: 'right', paddingLeft: 8,
  },
});
