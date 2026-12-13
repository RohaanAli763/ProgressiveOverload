import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import ExerciseProgress from './ExerciseProgress';
import { shortDate } from '../lib/progress';
import { historyRows, progressGroups, type HistoryIndex, type HistorySort } from '../lib/history';
import HistoryGroup from './HistoryGroup';
import { GlassCard } from './ui/Glass';
import { colors, fonts, glass, radii } from '../theme/glass';

const SORTS: { key: HistorySort; label: string }[] = [
  { key: 'best', label: 'Heaviest' },
  { key: 'improved', label: 'Most improved' },
];

// Search only earns its space once the list is long.
const SEARCH_FROM = 6;

export default function ProgressOverview({ index }: { index: HistoryIndex }) {
  const logs = index.sets;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<HistorySort>('best');

  const rows = useMemo(() => historyRows(index), [index]);
  const groups = useMemo(() => progressGroups(index, rows, query, sort), [index, rows, query, sort]);
  const selectedLogs = useMemo(
    () => (selectedId ? logs.filter((l) => l.exerciseId === selectedId) : []),
    [logs, selectedId]
  );
  const selectedName = rows.find((r) => r.exerciseId === selectedId)?.name ?? null;

  return (
    <View style={styles.page}>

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

      {groups.length === 0 && <Text style={styles.noMatch}>No exercise matches “{query.trim()}”.</Text>}
      {groups.map(([group, exercises]) => (
        <GlassCard key={group} style={styles.card}>
          <HistoryGroup title={group} count={exercises.length} searching={!!query.trim()}>
            {!exercises.length && <Text style={styles.rowTrend}>No exercises</Text>}
            {exercises.map(r => {
              const routine = index.entries.get(r.exerciseId)?.routine;
              return (
                <Pressable
                  key={r.exerciseId}
                  onPress={() => setSelectedId(r.exerciseId)}
                  accessibilityRole="button"
                  accessibilityHint="Opens the progress chart"
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <View style={styles.rowMain}>
                    <Text style={styles.rowName}>{r.name}</Text>
                    <Text style={styles.rowTrend}>{routine}</Text>
                    <Text style={styles.rowTrend}>
                      <Text style={r.improvement > 0 ? styles.up : r.improvement < 0 ? styles.down : undefined}>{r.trend}</Text>
                      {r.sessions > 0 && ` · ${r.sessions} ${r.sessions === 1 ? 'session' : 'sessions'}`}
                    </Text>
                    {r.sessions > 0 && <Text style={styles.rowTrend}>Last logged {shortDate(r.lastDate)}</Text>}
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
                </Pressable>
              );
            })}
          </HistoryGroup>
        </GlassCard>
      ))}

      <ExerciseProgress name={selectedName} logs={selectedLogs} onClose={() => setSelectedId(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12 },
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
  up: { color: colors.actionBright },
  down: { color: colors.danger },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    paddingVertical: 6,
    backgroundColor: glass.fillPressed,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
  },
  rowMain: { flex: 1, gap: 4 },
  rowName: { lineHeight: 22, color: '#ffffff', fontSize: 15, fontFamily: 'Montserrat_700Bold' },
  rowTrend: { color: '#98989f', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  pressed: { opacity: 0.75 },
});
