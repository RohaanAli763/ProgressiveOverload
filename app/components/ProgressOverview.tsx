import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import ExerciseProgress from './ExerciseProgress';
import { exerciseOverviews, shortDate, sortOverviews, type OverviewSort, type SetLog } from '../lib/progress';
import { formatValue } from '../lib/wheel';
import { GlassCard } from './ui/Glass';
import { colors, fonts, glass, radii } from '../theme/glass';

const SORTS: { key: OverviewSort; label: string }[] = [
  { key: 'recent', label: 'Recent' },
  { key: 'best', label: 'Heaviest' },
  { key: 'improved', label: 'Most improved' },
];

// Search only earns its space once the list is long.
const SEARCH_FROM = 6;

// History's "Progress" view: one row per exercise ever logged, with search and sorting; a row
// opens its chart. Weekly stats live in the Activity view's stats grid.
export default function ProgressOverview({ logs }: { logs: SetLog[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<OverviewSort>('recent');

  const rows = useMemo(() => exerciseOverviews(logs), [logs]);
  const shown = useMemo(() => sortOverviews(rows, query, sort), [rows, query, sort]);
  const selectedLogs = useMemo(
    () => (selectedId ? logs.filter((l) => l.exerciseId === selectedId) : []),
    [logs, selectedId]
  );
  const selectedName = rows.find((r) => r.exerciseId === selectedId)?.name ?? null;

  if (rows.length === 0) {
    return (
      <GlassCard style={styles.emptyCard}>
        <MaterialIcons name="show-chart" size={28} color={colors.muted} />
        <Text style={styles.emptyText}>No sets logged yet.</Text>
        <Text style={styles.emptySub}>Save a set in a workout and its progress shows up here.</Text>
      </GlassCard>
    );
  }

  return (
    <View style={styles.page}>
      <Text style={styles.count}>
        {rows.length} {rows.length === 1 ? 'exercise' : 'exercises'} tracked
      </Text>

      {rows.length >= SEARCH_FROM && (
        <View style={styles.search}>
          <MaterialIcons name="search" size={20} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search exercises"
            placeholderTextColor="#8e8e93"
            style={styles.searchInput}
            accessibilityLabel="Search exercises"
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
              <MaterialIcons name="close" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.sortRow} accessibilityRole="radiogroup" accessibilityLabel="Sort exercises">
        {SORTS.map((o) => {
          const on = sort === o.key;
          return (
            <Pressable
              key={o.key}
              onPress={() => setSort(o.key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.sortChip, on && styles.sortChipOn, pressed && styles.pressed]}
            >
              <Text style={[styles.sortText, on && styles.sortTextOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <GlassCard style={styles.card}>
        {shown.length === 0 ? (
          <Text style={styles.noMatch}>No exercise matches “{query.trim()}”.</Text>
        ) : (
          shown.map((r, i) => (
            <Pressable
              key={r.exerciseId}
              onPress={() => setSelectedId(r.exerciseId)}
              accessibilityRole="button"
              accessibilityLabel={`${r.name}. Best ${formatValue(r.bestWeight)} kilograms. ${r.trend}. ${r.sessions} sessions.`}
              accessibilityHint="Opens the progress chart"
              style={({ pressed }) => [styles.row, i === 0 && styles.rowFirst, pressed && styles.pressed]}
            >
              <View style={styles.rowMain}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {r.name}
                </Text>
                <Text style={styles.rowTrend} numberOfLines={1}>
                  <Text style={r.improvement > 0 ? styles.up : r.improvement < 0 ? styles.down : undefined}>{r.trend}</Text>
                  {` · ${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'} · last ${shortDate(r.lastDate)}`}
                </Text>
              </View>
              <View style={styles.bestPill}>
                <Text style={styles.rowBest}>{formatValue(r.bestWeight)} kg</Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
            </Pressable>
          ))
        )}
      </GlassCard>

      <ExerciseProgress name={selectedName} logs={selectedLogs} onClose={() => setSelectedId(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12 },
  count: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold, letterSpacing: 0.4, marginLeft: 4 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: '#1c1c1e',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  searchInput: { flex: 1, color: colors.textStrong, fontSize: 15, fontFamily: 'Inter_400Regular', paddingVertical: 10 },
  sortRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sortChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: '#1c1c1e',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  sortChipOn: { backgroundColor: glass.accentFill, borderColor: 'transparent'},
  sortText: { color: colors.text, fontSize: 13, fontFamily: fonts.bold },
  sortTextOn: { color: colors.accent, fontFamily: fonts.extraBold },
  card: { paddingHorizontal: 16, paddingVertical: 4 },
  noMatch: { color: colors.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular', paddingVertical: 16, textAlign: 'center' },
  rowFirst: { borderTopWidth: 0 },
  up: { color: colors.actionBright },
  down: { color: colors.danger },
  emptyCard: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#2c2c2d',
  },
  rowMain: { flex: 1, gap: 4 },
  rowName: { color: '#ffffff', fontSize: 15, fontFamily: 'Montserrat_700Bold' },
  rowTrend: { color: '#98989f', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  bestPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#1a2939',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowBest: { color: '#409cff', fontSize: 13, fontFamily: 'Montserrat_800ExtraBold' },
  emptyText: { color: '#e5e5ea', fontSize: 13, fontFamily: 'Montserrat_700Bold' },
  emptySub: { color: '#98989f', fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
