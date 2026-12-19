import React, { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useA11y, themed } from '../accessibility/A11yContext';
import { GlassButton, GlassCard, GlassChip, GlassIconButton } from '../components/ui/Glass';
import { getQueue, useSyncStatus } from '../services/offlineSync';
import { pendingDayIds } from '../lib/offlineQueue';
import { TAB_SCREEN_BOTTOM_PADDING, fonts, typography } from '../theme/glass';

import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { muscleIds } from '../components/anatomy/statusData';
import { muscleForGroupName } from '../lib/statusProgress';
import { Reveal } from '../components/ui/Reveal';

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
  onStatus,
}: {
  workoutDays: WorkoutDay[];
  onRemoveDay: (id: string) => void;
  onOpenAdd: () => void;
  onStatus: () => void;
  onSelectDay: (day: WorkoutDay) => void;
}) {
  const { colors: theme, prefs } = useA11y();
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [orbit] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (prefs.reduceMotion) return;
    const sweep = Animated.timing(orbit, {
      toValue: 1, duration: 1250, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    sweep.start();
    return () => sweep.stop();
  }, [orbit, prefs.reduceMotion]);
  useSyncStatus();
  const unsynced = pendingDayIds(getQueue());
  const targeted = new Set(workoutDays.flatMap(day => day.muscleGroups
    .filter(group => group.exercises.length)
    .map(group => muscleForGroupName(group.name)).filter(Boolean)));
  const managing = editing && workoutDays.length > 0;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${targeted.size} of ${muscleIds.length} muscle groups targeted. Open muscle map`}
        onPress={onStatus} style={({ pressed }) => [styles.hero, pressed && styles.pressed]}>
        {!prefs.highContrast && <LinearGradient colors={[theme.surface, theme.hero]} start={{ x: 0.22, y: 0 }} end={{ x: 1, y: 0.9 }}
          style={StyleSheet.absoluteFill} />}
        <View style={styles.art} pointerEvents="none" accessibilityElementsHidden>
          <Animated.View style={[StyleSheet.absoluteFill, !prefs.reduceMotion && {
            transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ['-110deg', '0deg'] }) }],
          }]}>
            <Svg width="100%" height="100%" viewBox="0 0 200 180">
              {[52, 72, 91].map(r => <Circle key={r} cx={104} cy={95} r={r} stroke={theme.secondary}
                strokeOpacity={0.38} fill="none" strokeDasharray={r === 72 ? '2 5' : undefined} />)}
              <Circle cx={104} cy={95} r={86} stroke={theme.accent} strokeWidth={3} fill="none"
                strokeDasharray="51 92 28 369" rotation={-74} origin="104,95" />
            </Svg>
          </Animated.View>
          <Image source={require('../../assets/anatomy/torso.png')} resizeMode="contain" style={styles.torso} />
        </View>
        <Text style={styles.kicker}>MUSCLE COVERAGE</Text>
        <Text style={styles.score}>{targeted.size}<Text style={styles.total}> / {muscleIds.length}</Text></Text>
        <View style={styles.meter}>
          {muscleIds.map((_, i) => <View key={i} style={[styles.tick, i < targeted.size && styles.filled]} />)}
        </View>
        <View style={styles.link}>
          <Text style={styles.linkText}>Muscle map</Text>
          <MaterialIcons name="north-east" color={theme.accent} size={17} />
        </View>
      </Pressable>
      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Routines</Text>
        {workoutDays.length > 0 && <Pressable accessibilityRole="button" accessibilityState={{selected: managing}}
          onPress={() => setEditing(!editing)} style={({pressed}) => [styles.manage, pressed && styles.pressed]}>
          <Text style={styles.manageText}>{managing ? 'Done' : 'Manage'}</Text>
        </Pressable>}
        {workoutDays.length > 0 && <GlassButton label="New" icon="add" variant="primary" size="sm" onPress={onOpenAdd} accessibilityLabel="Create workout day" />}
      </View>
      {!workoutDays.length && (
        <GlassCard style={styles.empty}>
          <MaterialIcons name="fitness-center" size={38} color={theme.accent} />
          <Text style={styles.sectionTitle}>No routines yet</Text>
          <Text style={styles.meta}>Choose your muscles and add exercises to start tracking.</Text>
          <GlassButton label="Create a routine" icon="add" variant="primary" onPress={onOpenAdd} />
        </GlassCard>
      )}
      {workoutDays.map((day, index) => {
        const count = day.muscleGroups.reduce((n, group) => n + group.exercises.length, 0);
        const pending = unsynced.has(day.id);
        const groups = day.muscleGroups.map(group => group.name).join(' · ');
        const accent = [theme.accent, theme.secondary, theme.actionBright, theme.warn][index % 4];
        return (
          <Reveal key={day.id} delay={Math.min(5, index) * 50}>
            <View style={styles.row}>
              <Pressable onPress={() => onSelectDay(day)} accessibilityRole="button"
                accessibilityLabel={`${day.name}. ${count} exercises. ${groups}. ${day.note}${pending ? '. Waiting to sync' : ''}`}
                accessibilityHint="Opens the workout" style={({pressed}) => [styles.routine, pressed && styles.pressed]}>
                <View style={[styles.emblem, {backgroundColor: accent + '1A'}, prefs.highContrast && styles.contrast]}>
                  <MaterialIcons name={day.icon || 'fitness-center'} size={23} color={accent} />
                </View>
                <View style={styles.copy}>
                  <Text numberOfLines={2} style={styles.name}>{day.name}</Text>
                  <Text numberOfLines={2} style={styles.meta}>{count} {count === 1 ? 'exercise' : 'exercises'}{groups ? '  ·  ' + groups : ''}</Text>
                  {!!day.note && <Text numberOfLines={1} style={styles.meta}>{day.note}</Text>}
                  {pending && <GlassChip label="Waiting to sync" icon="cloud-off" tone="warn" style={{alignSelf:'flex-start'}} />}
                </View>
                {!managing && <MaterialIcons name="arrow-forward" size={22} color={theme.muted} />}
              </Pressable>
              {managing && <GlassIconButton icon="delete-outline" color={theme.danger} accessibilityLabel={`Delete ${day.name}`}
                onPress={() => { if (workoutDays.length === 1) setEditing(false); onRemoveDay(day.id); }} />}
            </View>
          </Reveal>
        );
      })}
    </ScrollView>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  content: { paddingBottom: TAB_SCREEN_BOTTOM_PADDING, gap: 10 },
  hero: { backgroundColor: theme.surface, borderRadius: 24, overflow: 'hidden', padding: 20, alignItems: 'flex-start', borderColor: theme.border, borderWidth: 1 },
  art: { position: 'absolute', width: '56%', height: '100%', right: -4, bottom: 0 },
  torso: { position: 'absolute', width: '100%', height: '98%', bottom: 0, tintColor: theme.light ? theme.accent : theme.secondary },
  kicker: { color: theme.text, fontFamily: fonts.extraBold, fontSize: 12, lineHeight: 18, letterSpacing: 1.1 },
  score: { fontSize: 46, lineHeight: 56, fontFamily: fonts.black, color: theme.text, letterSpacing: -2 },
  total: { fontSize: 22, fontFamily: fonts.bold, color: theme.muted, letterSpacing: -0.7 },
  meter: { flexDirection: 'row', gap: 3, marginTop: 4 },
  tick: { width: 6, height: 12, transform: [{skewX: '-14deg'}], borderRadius: 1, backgroundColor: theme.light ? '#C8C9D2' : theme.border },
  filled: { backgroundColor: theme.accent },
  link: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 17 },
  linkText: { color: theme.accent, fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' },
  sectionTitle: { marginRight: 'auto', color: theme.text, fontFamily: fonts.extraBold, fontSize: 21, lineHeight: 29, letterSpacing: -0.6 },
  manage: { minHeight: 46, paddingHorizontal: 5, justifyContent: 'center' },
  manageText: { ...typography.detail, fontFamily: fonts.bodySemiBold, color: theme.muted },
  empty: { gap: 12, padding: 22 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderRadius: 20, paddingRight: 10, borderColor: theme.border, borderWidth: 1 },
  routine: { flex: 1, flexDirection: 'row', gap: 13, paddingLeft: 14, paddingRight: 4, paddingVertical: 16, alignItems: 'center', minHeight: 86 },
  emblem: { width: 46, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  contrast: { backgroundColor: theme.bg },
  copy: { flex: 1, gap: 4 },
  name: { color: theme.text, fontFamily: fonts.extraBold, fontSize: 18, lineHeight: 23, letterSpacing: -0.4 },
  meta: { ...typography.detail, color: theme.muted },
  pressed: { opacity: 0.75 },
}));
