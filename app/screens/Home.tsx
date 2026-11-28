import React from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useA11y } from '../accessibility/A11yContext';
import { GlassButton, GlassCard, GlassChip, GlassIconButton, GlassPressable } from '../components/ui/Glass';
import { getQueue, useSyncStatus } from '../services/offlineSync';
import { pendingDayIds } from '../lib/offlineQueue';
import { TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

export type WorkoutDay = {
  id: string;
  name: string;
  note: string;
  muscleGroups: MuscleGroup[];
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
};

export type ExerciseSet = {
  id: string;
  exerciseId: string;
  setNumber: number;
  weight: number | null;
  reps: number | null;
  previous: string | null; // stored in notes column in Supabase
};

export type Exercise = {
  id: string;
  name: string;
  prescription: string;
  sets?: ExerciseSet[];
};

export type MuscleGroup = {
  id: string;
  name: string;
  exercises: Exercise[];
};

export default function Home({
  workoutDays,
  onRemoveDay,
  onOpenAdd,
  onSelectDay,
}: {
  workoutDays: WorkoutDay[];
  onRemoveDay: (id: string) => void;
  onOpenAdd: () => void;
  onSelectDay: (day: WorkoutDay) => void;
}) {
  const { prefs } = useA11y();
  const hc = prefs.highContrast;
  useSyncStatus(); // re-render when the queue changes, for the "not synced yet" marks
  const unsynced = pendingDayIds(getQueue());

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.cardStack}>
        {workoutDays.length === 0 && (
          <GlassCard style={styles.emptyCard}>
            <View style={[styles.emptyIcon, hc && hcStyles.iconBubble]}>
              <MaterialIcons name="fitness-center" size={30} color={hc ? '#79c0ff' : '#58a6ff'} />
            </View>
            <Text style={[styles.emptyTitle, hc && hcStyles.text]}>No routines yet</Text>
            <Text style={[styles.emptyText, hc && hcStyles.muted]}>
              Build your first workout day: pick muscle groups, add exercises, then log sets with the wheels.
            </Text>
            <GlassButton label="Create a routine" icon="add" variant="primary" onPress={onOpenAdd} style={styles.emptyBtn} />
          </GlassCard>
        )}

        {workoutDays.map((item) => {
          const exerciseCount = item.muscleGroups.reduce((n, g) => n + g.exercises.length, 0);
          const pending = unsynced.has(item.id);
          return (
            <GlassPressable
              key={item.id}
              onPress={() => onSelectDay(item)}
              accessibilityRole="button"
              accessibilityLabel={[
                item.name,
                item.note,
                item.muscleGroups.length ? item.muscleGroups.map((g) => g.name).join(', ') : '',
                `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}`,
                pending ? 'Not synced yet, saved on this phone' : '',
              ]
                .filter(Boolean)
                .join('. ')}
              accessibilityHint="Opens the workout"
              style={styles.card}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.iconBubble, hc && hcStyles.iconBubble]} importantForAccessibility="no-hide-descendants">
                  <MaterialIcons name={item.icon} size={22} color={hc ? '#79c0ff' : '#58a6ff'} />
                </View>
                <View style={styles.cardCopy}>
                  <Text style={[styles.cardTitle, hc && hcStyles.text]} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={[styles.cardMeta, hc && hcStyles.muted]} numberOfLines={1}>
                    {exerciseCount} {exerciseCount === 1 ? 'exercise' : 'exercises'}
                    {item.note ? ` · ${item.note}` : ''}
                  </Text>
                </View>
                <GlassIconButton
                  icon="delete-outline"
                  size={40}
                  tone="clear"
                  color={hc ? '#ffffff' : '#8b949e'}
                  accessibilityLabel={`Delete ${item.name}`}
                  onPress={() => onRemoveDay(item.id)}
                />
              </View>

              <View style={styles.tagRow}>
                {pending && <GlassChip label="Not synced yet" icon="cloud-off" tone="warn" />}
                {item.muscleGroups.map((group) => (
                  <GlassChip key={group.id} label={group.name} />
                ))}
              </View>

              <View style={styles.cardFooter} importantForAccessibility="no-hide-descendants">
                <Text style={[styles.startText, hc && { color: '#79c0ff' }]}>Open workout</Text>
                <View style={[styles.startArrow, hc && hcStyles.iconBubble]}>
                  <MaterialIcons name="arrow-forward" size={16} color={hc ? '#79c0ff' : '#58a6ff'} />
                </View>
              </View>
            </GlassPressable>
          );
        })}

        {workoutDays.length > 0 && (
          <GlassPressable
            onPress={onOpenAdd}
            accessibilityRole="button"
            accessibilityLabel="Create workout day"
            style={styles.createCard}
          >
            <View style={[styles.createInner, hc && hcStyles.iconBubble]}>
              <MaterialIcons name="add" size={24} color={hc ? '#ffffff' : '#3fb950'} />
            </View>
            <View style={styles.cardCopy}>
              <Text style={[styles.createTitle, hc && hcStyles.text]}>Create workout day</Text>
              <Text style={[styles.createSubtitle, hc && hcStyles.muted]}>Build a routine from scratch</Text>
            </View>
          </GlassPressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: TAB_SCREEN_BOTTOM_PADDING,
  },
  cardStack: {
    gap: 14,
  },
  card: {
    padding: 16,
    gap: 14,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardCopy: { flex: 1, gap: 3 },
  cardTitle: {
    color: '#f0f6fc',
    fontSize: 20,
    lineHeight: 25,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: -0.2,
  },
  cardMeta: { color: '#8b949e', fontSize: 13, lineHeight: 18, fontFamily: 'Montserrat_400Regular' },
  iconBubble: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(88, 166, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(88, 166, 255, 0.30)',
    borderTopColor: 'rgba(160, 205, 255, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(240, 246, 252, 0.07)',
  },
  startText: { color: '#58a6ff', fontSize: 13, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.3 },
  startArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(88, 166, 255, 0.14)',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 22,
    gap: 10,
  },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(88, 166, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(88, 166, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { color: '#f0f6fc', fontSize: 20, fontFamily: 'Montserrat_800ExtraBold' },
  emptyText: {
    color: '#8b949e',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'Montserrat_400Regular',
  },
  emptyBtn: { marginTop: 8, alignSelf: 'stretch' },
  createCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderStyle: 'dashed',
    backgroundColor: 'rgba(22, 27, 34, 0.35)',
  },
  createInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(46, 160, 67, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(63, 185, 80, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createTitle: {
    color: '#c9d1d9',
    fontSize: 16,
    fontFamily: 'Montserrat_700Bold',
  },
  createSubtitle: {
    color: '#8b949e',
    fontSize: 13,
    fontFamily: 'Montserrat_400Regular',
  },
});

// High contrast overrides (highContrastPalette in tokens.ts).
const hcStyles = StyleSheet.create({
  iconBubble: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  text: { color: '#ffffff' },
  muted: { color: '#d0d7de' },
});
