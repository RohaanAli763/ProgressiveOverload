import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { WorkoutDay, MuscleGroup, Exercise, ExerciseSet } from './Home';
import { deleteSet, getIdMap, getQueue, getSetLogs, saveSet, subscribeIdChanges } from '../services/offlineSync';
import { applyPending } from '../lib/offlineQueue';
import {
  addRestListener,
  ensureNotificationPermission,
  getNotificationRest,
  setAppForeground,
  stopWorkoutNotification,
  updateWorkoutNotification,
  workoutNotificationAvailable,
} from '../../modules/workout-notification';
import { buildNotificationPalette, buildNotificationState } from '../lib/workoutNotification';
import SyncPill from '../components/accessible/SyncPill';
import PrBanner, { type PrNotice } from '../components/PrBanner';
import OverflowMenu from '../components/accessible/OverflowMenu';
import UndoSnackbar, { type UndoNotice } from '../components/accessible/UndoSnackbar';
import Toast from '../components/accessible/Toast';
import { createUndoStack } from '../lib/undoStack';
import { announceUndo, useShakeUndo } from '../input/useShakeUndo';
import ExerciseProgress from '../components/ExerciseProgress';
import { setLabel } from '../lib/a11yLabels';
import { applyToBest, bestsByExercise, detectPR, type Best, type SetLog } from '../lib/progress';
import NumberWheel from '../components/accessible/NumberWheel';
import VoiceButton from '../components/accessible/VoiceButton';
import { parseVoiceCommand, VOICE_HELP, type VoiceCommand } from '../lib/voiceCommand';
import RestTimer from '../components/accessible/RestTimer';
import ElapsedClock from '../components/accessible/ElapsedClock';
import WorkoutSummary from '../components/WorkoutSummary';
import { triggerHaptic } from '../input/haptics';
import { speak } from '../input/speech';
import { useA11y, useTheme, themed } from '../accessibility/A11yContext';
import { useSwipe } from '../input/useSwipe';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassButton, GlassCard, GlassIconButton, Sheen } from '../components/ui/Glass';
import { Reveal } from '../components/ui/Reveal';
import {
  adjustRest,
  DEFAULT_REST_SEC,
  doneKey,
  summarizeSession,
  type DoneSet,
  type SessionSummary,
} from '../lib/session';
import {
  buildValues,
  DEFAULT_REPS,
  DEFAULT_WEIGHT,
  formatValue,
  REPS_MAX,
  REPS_MIN,
  REPS_TYPED_MAX,
  WEIGHT_MAX,
  WEIGHT_MIN,
  WEIGHT_TYPED_MAX,
} from '../lib/wheel';

const REPS_VALUES = buildValues(REPS_MIN, REPS_MAX, 1);
const KEEP_AWAKE_TAG = 'gym-mode';

// ─── Local Types ──────────────────────────────────────────────────────────────

/** In-memory representation of a set (numbers, not strings) */
type LocalSet = {
  id: string;           // 'new-<ts>' for rows not yet in DB
  setNumber: number;    // original / DB set_number (used for uniqueness)
  weight: number | null;
  reps: number | null;
  previous: string | null; // stored in `notes` column
};

type EditingRef = {
  exId: string;
  exName: string;
  setIdx: number;   // index in setsMap[exId]
  isNew: boolean;
};

// ─── Props ────────────────────────────────────────────────────────────────────

interface WorkoutDetailProps {
  day: WorkoutDay;
  onBack: () => void;
  onEdit: (day: WorkoutDay) => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toLocalSets(sets: ExerciseSet[]): LocalSet[] {
  return sets.map((s) => ({
    id: s.id,
    setNumber: s.setNumber,
    weight: s.weight,
    reps: s.reps,
    previous: s.previous,
  }));
}

function fmt(val: number | null): string {
  return val !== null ? String(val) : '—';
}

// ─── SetRow ───────────────────────────────────────────────────────────────────

function SetRow({
  displayNum,
  set,
  active,
  done,
  onPress,
  onDelete,
  onToggleDone,
}: {
  displayNum: number;
  set: LocalSet;
  active: boolean; // a workout is running: show the done checkbox instead of delete
  done: boolean;
  onPress: () => void;
  onDelete: () => void;
  onToggleDone: () => void;
}) {
  const theme = useTheme();
  const rowS = useRowS();
  const hc = useA11y().prefs.highContrast;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={setLabel(displayNum, set, done)}
      accessibilityHint="Opens weight and reps"
      style={({ pressed }) => [rowS.row, done && rowS.rowDone, pressed && rowS.rowPressed]}
    >
      {/* Set number badge */}
      <View style={[rowS.badge, hc && rowHC.badge]}>
        <Text style={[rowS.badgeText, hc && rowHC.text]} maxFontSizeMultiplier={1.3}>{displayNum}</Text>
      </View>

      {/* Previous */}
      <Text style={[rowS.prevText, hc && rowHC.muted]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {set.previous ?? '—'}
      </Text>

      {/* KG */}
      <View style={[rowS.valueBox, hc && rowHC.valueBox]}>
        <Text
          style={[rowS.valueText, hc && rowHC.text, set.weight === null && rowS.emptyValue]}
          maxFontSizeMultiplier={1.3}
        >
          {fmt(set.weight)}
        </Text>
      </View>

      {/* Reps */}
      <View style={[rowS.valueBox, hc && rowHC.valueBox]}>
        <Text
          style={[rowS.valueText, hc && rowHC.text, set.reps === null && rowS.emptyValue]}
          maxFontSizeMultiplier={1.3}
        >
          {fmt(set.reps)}
        </Text>
      </View>

      {active ? (
        // Done: saves the set and starts the rest timer. Big target, delete is hidden mid-workout.
        <Pressable
          onPress={(e) => { e.stopPropagation(); onToggleDone(); }}
          hitSlop={4}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={`Set ${displayNum} done`}
          style={({ pressed }) => [rowS.checkBtn, hc && rowHC.checkBtn, done && rowS.checkBtnDone, pressed && rowS.checkPressed]}
        >
          {done && !hc && (
            <LinearGradient
              pointerEvents="none"
              colors={[theme.action, theme.action]}
              style={[StyleSheet.absoluteFill, { borderRadius: 22 }]}
            />
          )}
          <MaterialIcons name={done ? 'check' : 'radio-button-unchecked'} size={22} color={done || hc ? '#fff' : theme.muted} />
        </Pressable>
      ) : (
        <Pressable
          onPress={(e) => { e.stopPropagation(); onDelete(); }}
          hitSlop={11}
          accessibilityRole="button"
          accessibilityLabel={`Delete set ${displayNum}`}
          style={({ pressed }) => [rowS.delBtn, pressed && rowS.delBtnPressed]}
        >
          <MaterialIcons name="close" size={16} color={hc ? theme.text : theme.muted} />
        </Pressable>
      )}
    </Pressable>
  );
}

const useRowS = themed(theme => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
  },
  rowPressed: { backgroundColor: theme.tint },
  rowDone: { backgroundColor: theme.actionFill },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  badgeText: { color: theme.text, fontSize: 12, fontFamily: 'Montserrat_800ExtraBold' },
  prevText: {
    flex: 1,
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
  },
  valueBox: {
    width: 54,
    height: 40,
    backgroundColor: theme.raised,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 3,
  },
  valueText: {
    color: theme.text,
    fontSize: 15,
    fontFamily: 'Montserrat_800ExtraBold',
  },
  emptyValue: { color: theme.placeholder },
  delBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  delBtnPressed: { backgroundColor: theme.dangerFill },
  checkBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.raised,
    backgroundColor: theme.raised,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
    overflow: 'hidden',
  },
  checkBtnDone: { backgroundColor: theme.action, borderColor: 'transparent'},
  checkPressed: { opacity: 0.75, transform: [{ scale: 0.94 }] },
}));

// High contrast overrides for set rows (highContrastPalette in tokens.ts).
const rowHC = StyleSheet.create({
  badge: { backgroundColor: '#000000', borderWidth: 1, borderColor: '#d0d7de' },
  valueBox: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  checkBtn: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  text: { color: '#ffffff' },
  muted: { color: '#d0d7de' },
});

// ─── SetTableHeader ───────────────────────────────────────────────────────────

// Visual only: each row's accessibilityLabel already says what the columns mean.
function SetTableHeader({ active }: { active: boolean }) {
  const thS = useThS();
  const hc = useA11y().prefs.highContrast;
  const cell = [thS.cell, hc && thHC.cell];
  return (
    <View style={thS.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text style={[cell, thS.setCol]} maxFontSizeMultiplier={1.3}>SET</Text>
      <Text style={[cell, thS.prevCol]} maxFontSizeMultiplier={1.3}>PREV</Text>
      <Text style={[cell, thS.valCol]} maxFontSizeMultiplier={1.3}>KG</Text>
      <Text style={[cell, thS.valCol]} maxFontSizeMultiplier={1.3}>REPS</Text>
      {active ? <Text style={[cell, thS.doneCol]} maxFontSizeMultiplier={1.3}>DONE</Text> : <View style={thS.delCol} />}
    </View>
  );
}

const useThS = themed(theme => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 6,
    marginBottom: 2,
  },
  cell: { color: theme.muted, fontSize: 12, lineHeight: 17, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.2 },
  setCol: { width: 38 },
  prevCol: { flex: 1 },
  valCol: { width: 60, textAlign: 'center' },
  delCol: { width: 34 },
  doneCol: { width: 50, textAlign: 'center' },
}));

const thHC = StyleSheet.create({ cell: { color: '#d0d7de' } });

// ─── ExerciseCard ─────────────────────────────────────────────────────────────

function ExerciseCard({
  exercise,
  sets,
  active,
  doneSets,
  onTapSet,
  onDeleteSet,
  onAddSet,
  onToggleDone,
  onViewProgress,
  onEditRoutine,
}: {
  exercise: Exercise;
  sets: LocalSet[];
  active: boolean;
  doneSets: Record<string, DoneSet>;
  onTapSet: (idx: number) => void;
  onDeleteSet: (idx: number) => void;
  onAddSet: () => void;
  onToggleDone: (idx: number) => void;
  onViewProgress: () => void;
  onEditRoutine: () => void;
}) {
  const theme = useTheme();
  const exS = useExS();
  const hc = useA11y().prefs.highContrast;
  // Rare actions live behind ⋮ (Hick's law). Editing the routine leaves the screen, so not mid-workout.
  const menuItems = [
    { key: 'progress', label: 'View progress', icon: 'show-chart' as const, onPress: onViewProgress },
    ...(active ? [] : [{ key: 'edit', label: 'Edit routine', icon: 'edit' as const, onPress: onEditRoutine }]),
  ];
  return (
    <View style={[exS.card, hc && exHC.card]}>
      {/* Name */}
      <View style={exS.nameRow}>
        <View style={exS.dot} />
        <Text style={[exS.name, hc && exHC.text]} accessibilityRole="header">{exercise.name}</Text>
        <OverflowMenu
          title={exercise.name}
          items={menuItems}
          accessibilityLabel={`More options for ${exercise.name}`}
        />
      </View>
      {!!exercise.prescription && (
        <Text style={[exS.prescription, hc && exHC.muted]}>{exercise.prescription}</Text>
      )}

      {/* Table */}
      {sets.length > 0 && <SetTableHeader active={active} />}
      {sets.map((set, idx) => (
        <SetRow
          key={set.id}
          displayNum={idx + 1}
          set={set}
          active={active}
          done={!!doneSets[doneKey(exercise.id, set.setNumber)]}
          onPress={() => onTapSet(idx)}
          onDelete={() => onDeleteSet(idx)}
          onToggleDone={() => onToggleDone(idx)}
        />
      ))}

      {/* Add set */}
      <Pressable
        onPress={onAddSet}
        accessibilityRole="button"
        accessibilityLabel={`Add set to ${exercise.name}`}
        style={({ pressed }) => [exS.addBtn, hc && exHC.addBtn, pressed && exS.addBtnPressed]}
      >
        <MaterialIcons name="add" size={18} color={hc ? '#79c0ff' : theme.accent} />
        <Text style={[exS.addText, hc && exHC.accent]}>Add set</Text>
      </Pressable>
    </View>
  );
}

const useExS = themed(theme => StyleSheet.create({
  card: {
    borderTopWidth: 1,
    borderColor: theme.border,
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingLeft: 12,
    paddingRight: 4,
  },
  dot: { width: 4, height: 18, borderRadius: 2, backgroundColor: theme.accent },
  name: {
    color: theme.text,
    fontSize: 16,
    fontFamily: 'Montserrat_800ExtraBold',
    flex: 1,
  },
  prescription: {
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
    paddingHorizontal: 29,
    paddingBottom: 10,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: 8,
    marginTop: 6,
    marginBottom: 6,
    paddingHorizontal: 16,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  addBtnPressed: { opacity: 0.6 },
  addText: { color: theme.accent, fontSize: 13, fontFamily: 'Montserrat_700Bold' },
}));

const exHC = StyleSheet.create({
  card: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  addBtn: { backgroundColor: '#000000', borderColor: '#79c0ff' },
  text: { color: '#ffffff' },
  muted: { color: '#d0d7de' },
  accent: { color: '#79c0ff' },
});

// ─── MuscleGroupAccordion ─────────────────────────────────────────────────────

function MuscleGroupAccordion({
  initiallyOpen,
  mg,
  setsMap,
  active,
  doneSets,
  onTapSet,
  onDeleteSet,
  onAddSet,
  onToggleDone,
  onViewProgress,
  onEditRoutine,
}: {
  initiallyOpen: boolean;
  mg: MuscleGroup;
  setsMap: Record<string, LocalSet[]>;
  active: boolean;
  doneSets: Record<string, DoneSet>;
  onTapSet: (exId: string, exName: string, idx: number) => void;
  onDeleteSet: (exId: string, idx: number) => void;
  onAddSet: (exId: string, exName: string) => void;
  onToggleDone: (exId: string, exName: string, idx: number) => void;
  onViewProgress: (exId: string, exName: string) => void;
  onEditRoutine: () => void;
}) {
  const theme = useTheme();
  const mgS = useMgS();
  const [expanded, setExpanded] = useState(initiallyOpen);
  const totalSets = mg.exercises.reduce((n, ex) => n + (setsMap[ex.id]?.length ?? 0), 0);
  const completed = mg.exercises.reduce((n, ex) =>
    n + (setsMap[ex.id] ?? []).filter(set => doneSets[doneKey(ex.id, set.setNumber)]).length, 0);
  const complete = active && totalSets > 0 && completed === totalSets;
  const hc = useA11y().prefs.highContrast;

  return (
    <GlassCard style={mgS.container}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`${mg.name}, ${totalSets} sets${active ? ', ' + completed + ' complete' : ''}`}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [mgS.header, pressed && mgS.headerPressed]}
      >
        <View style={[mgS.chevron, hc && mgHC.badge]}>
          <MaterialIcons
            name={expanded ? 'expand-less' : 'expand-more'}
            size={20}
            color={hc ? '#79c0ff' : theme.accent}
          />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[mgS.title, hc && mgHC.text]}>{mg.name}</Text>
          {!expanded && <Text style={mgS.preview} numberOfLines={1}>{mg.exercises.map(ex => ex.name).join(' · ')}</Text>}
        </View>
        <View style={[mgS.badge, hc && mgHC.badge]}>
          {complete && <MaterialIcons name="check-circle" color={theme.actionBright} size={16} />}
          <Text style={[mgS.badgeText, hc && mgHC.muted]} maxFontSizeMultiplier={1.3}>
            {active && totalSets ? `${completed}/` : ''}{totalSets} {totalSets === 1 ? 'set' : 'sets'}
          </Text>
        </View>
      </Pressable>

      {expanded && (
        <Reveal>
          <View style={mgS.body}>
            {mg.exercises.map((ex) => (
              <ExerciseCard
                key={ex.id}
                exercise={ex}
                sets={setsMap[ex.id] ?? []}
                active={active}
                doneSets={doneSets}
                onTapSet={(idx) => onTapSet(ex.id, ex.name, idx)}
                onDeleteSet={(idx) => onDeleteSet(ex.id, idx)}
                onAddSet={() => onAddSet(ex.id, ex.name)}
                onToggleDone={(idx) => onToggleDone(ex.id, ex.name, idx)}
                onViewProgress={() => onViewProgress(ex.id, ex.name)}
                onEditRoutine={onEditRoutine}
              />
            ))}
          </View>
        </Reveal>
      )}
    </GlassCard>
  );
}

const useMgS = themed(theme => StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 56,
  },
  headerPressed: { backgroundColor: theme.raised },
  chevron: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  title: { color: theme.text, fontSize: 18, lineHeight: 23, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: -0.4 },
  preview: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: theme.raised,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: theme.border,
  },
  badgeText: { color: theme.muted, fontSize: 12, lineHeight: 17, fontFamily: 'Montserrat_700Bold' },
  // (mgHC below holds the high contrast overrides)
  body: { paddingHorizontal: 10, paddingBottom: 10 },
}));

const mgHC = StyleSheet.create({
  container: { backgroundColor: '#121214', borderColor: '#d0d7de' },
  badge: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  text: { color: '#ffffff' },
  muted: { color: '#d0d7de' },
});

// ─── EditSetModal ─────────────────────────────────────────────────────────────

// Bottom sheet with two scroll wheels so a set can be logged with one thumb, no keyboard.
// Remounted (via `key`) for every set it opens, so its state always starts from that set.
function EditSetModal({
  visible,
  exName,
  displayNum,
  initialWeight,
  initialReps,
  previous,
  isNew,
  isSaving,
  onSave,
  onCancel,
}: {
  visible: boolean;
  exName: string;
  displayNum: number;
  initialWeight: number | null;
  initialReps: number | null;
  previous: string | null;
  isNew: boolean;
  isSaving: boolean;
  onSave: (weight: number, reps: number) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const modalS = useModalS();
  const [weight, setWeight] = useState(initialWeight ?? DEFAULT_WEIGHT);
  const [reps, setReps] = useState(initialReps ?? DEFAULT_REPS);
  const { prefs } = useA11y();
  const hc = prefs.highContrast;
  const weightValues = useMemo(() => buildValues(WEIGHT_MIN, WEIGHT_MAX, prefs.weightStep), [prefs.weightStep]);

  // Voice: fill the wheels, optionally save. Returns the sentence spoken back to the user.
  const handleVoice = (cmd: VoiceCommand): string => {
    const said = (w: number, r: number) => `${formatValue(w)} kilos, ${r} reps`;
    switch (cmd.kind) {
      case 'logSet': {
        const w = cmd.weight ?? weight;
        const r = cmd.reps ?? reps;
        setWeight(w);
        setReps(r);
        if (cmd.save && !isSaving) {
          onSave(w, r);
          return `${said(w, r)}, saving`;
        }
        return said(w, r);
      }
      case 'repeatLast': {
        if (initialWeight === null || initialReps === null) return 'No previous set to repeat';
        setWeight(initialWeight);
        setReps(initialReps);
        if (cmd.save && !isSaving) {
          onSave(initialWeight, initialReps);
          return `Same as last, ${said(initialWeight, initialReps)}, saving`;
        }
        return `Same as last, ${said(initialWeight, initialReps)}`;
      }
      case 'save':
        if (!isSaving) onSave(weight, reps);
        return `Saving ${said(weight, reps)}`;
      case 'cancel':
        onCancel();
        return 'Cancelled';
      default:
        return VOICE_HELP;
    }
  };

  const hasLast = !isNew && initialWeight !== null && initialReps !== null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={prefs.reduceMotion ? 'none' : 'slide'}
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={modalS.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Close without saving"
        />

        <View style={[modalS.card, hc && modalHC.card]}>
          {!hc && <Sheen radius={28} />}
          <View style={modalS.grabber} />

          {/* Title */}
          <View style={modalS.titleRow}>
            <View style={modalS.titleIcon}>
              <MaterialIcons name="edit" size={16} color={theme.accent} />
            </View>
            <Text style={[modalS.title, hc && modalHC.text]} numberOfLines={1} accessibilityRole="header">
              {exName}
            </Text>
            <View style={modalS.setChip}>
              <Text style={modalS.setChipText}>Set {displayNum}</Text>
            </View>
          </View>

          {(hasLast || previous) && (
            <Text style={[modalS.lastText, hc && modalHC.text]}>
              {hasLast ? `Last time: ${initialWeight} x ${initialReps}` : ''}
              {hasLast && previous ? '   ·   ' : ''}
              {previous ? `Before that: ${previous}` : ''}
            </Text>
          )}

          {/* Wheels */}
          <View style={modalS.wheelsRow}>
            <NumberWheel
              base={weightValues}
              value={weight}
              onChange={setWeight}
              label="Weight"
              unit="kg"
              spokenUnit="kilograms"
              typedMax={WEIGHT_TYPED_MAX}
            />
            <NumberWheel
              base={REPS_VALUES}
              value={reps}
              onChange={setReps}
              label="Reps"
              unit="reps"
              spokenUnit="reps"
              integer
              typedMax={REPS_TYPED_MAX}
            />
          </View>

          <Text style={[modalS.hint, hc && modalHC.muted]}>Scroll, tap a number or use − / +. Long-press to type.</Text>

          {prefs.voiceInput && (
            <VoiceButton parse={parseVoiceCommand} help={VOICE_HELP} onCommand={handleVoice} highContrast={hc} />
          )}

          {/* Actions: in the thumb zone, Save is the biggest target */}
          <View style={[modalS.actions, prefs.leftHanded && modalS.actionsReversed]}>
            <GlassButton
              label="Cancel"
              variant="glass"
              size="lg"
              onPress={onCancel}
              disabled={isSaving}
              style={modalS.cancelBtn}
            />
            <GlassButton
              label="Save"
              icon="check"
              variant="primary"
              size="lg"
              onPress={() => onSave(weight, reps)}
              loading={isSaving}
              accessibilityLabel={`Save set ${displayNum}, ${formatValue(weight)} kilograms, ${reps} reps`}
              style={modalS.saveBtn}
              textStyle={modalS.saveText}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useModalS = themed(theme => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    justifyContent: 'flex-end',
  },
  card: {
    marginHorizontal: 8,
    marginBottom: 8,
    backgroundColor: theme.bg,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 12,
    overflow: 'hidden',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.border,
    marginBottom: 4,
  },
  titleIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    color: theme.text,
    fontSize: 18,
    fontFamily: 'Montserrat_800ExtraBold',
  },
  setChip: {
    backgroundColor: theme.tint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  setChipText: {
    color: theme.accent,
    fontSize: 10,
    fontFamily: 'Montserrat_700Bold',
    letterSpacing: 0.5,
  },
  lastText: {
    color: theme.text,
    fontSize: 13,
    fontFamily: 'Montserrat_700Bold',
  },
  wheelsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  hint: {
    color: theme.muted,
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    lineHeight: 17,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  // Left-handed layout: Save (the big button) under the left thumb.
  actionsReversed: { flexDirection: 'row-reverse' },
  cancelBtn: { flex: 1 },
  saveBtn: { flex: 2 },
  saveText: { fontSize: 16, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 0.5 },
}));

const modalHC = StyleSheet.create({
  card: { backgroundColor: '#000000', borderColor: '#d0d7de' },
  text: { color: '#ffffff' },
  muted: { color: '#d0d7de' },
});

// ─── EditRoutineModal ─────────────────────────────────────────────────────────

function EditRoutineModal({
  visible,
  workoutDay,
  onClose,
  onAddMuscleGroup,
  onDeleteMuscleGroup,
  onAddExercise,
  onDeleteExercise,
}: {
  visible: boolean;
  workoutDay: WorkoutDay;
  onClose: () => void;
  onAddMuscleGroup: (name: string) => Promise<void>;
  onDeleteMuscleGroup: (mgId: string, name: string) => Promise<void>;
  onAddExercise: (mgId: string, name: string, prescription?: string) => Promise<void>;
  onDeleteExercise: (exId: string, name: string) => Promise<void>;
}) {
  const theme = useTheme();
  const ermS = useErmS();
  const [addingMg, setAddingMg] = useState(false);
  const [newMgName, setNewMgName] = useState('');

  const [addingExMgId, setAddingExMgId] = useState<string | null>(null);
  const [newExName, setNewExName] = useState('');
  const [newExPrescription, setNewExPrescription] = useState('');

  const [loading, setLoading] = useState(false);

  const handleConfirmAddMg = async () => {
    if (!newMgName.trim()) return;
    setLoading(true);
    await onAddMuscleGroup(newMgName.trim());
    setNewMgName('');
    setAddingMg(false);
    setLoading(false);
  };

  const handleConfirmAddEx = async (mgId: string) => {
    if (!newExName.trim()) return;
    setLoading(true);
    await onAddExercise(mgId, newExName.trim(), newExPrescription.trim());
    setNewExName('');
    setNewExPrescription('');
    setAddingExMgId(null);
    setLoading(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={ermS.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={ermS.card}>
          {/* Header */}
          <View style={ermS.header}>
            <View style={ermS.titleRow}>
              <MaterialIcons name="edit-note" size={22} color={theme.accent} />
              <Text style={ermS.title}>Edit Routine Structure</Text>
            </View>
            <Pressable onPress={onClose} style={({ pressed }) => [ermS.closeBtn, pressed && ermS.pressed]}>
              <MaterialIcons name="close" size={20} color={theme.muted} />
            </Pressable>
          </View>

          <Text style={ermS.subtitle}>Add or remove muscle groups and exercises for {workoutDay.name}.</Text>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ermS.scrollContent}>
            {workoutDay.muscleGroups.map((mg) => (
              <View key={mg.id} style={ermS.mgCard}>
                {/* Muscle Group Header */}
                <View style={ermS.mgHeader}>
                  <Text style={ermS.mgTitle}>{mg.name}</Text>
                  <Pressable
                    onPress={() => onDeleteMuscleGroup(mg.id, mg.name)}
                    hitSlop={8}
                    style={({ pressed }) => [ermS.delBtn, pressed && ermS.pressed]}
                  >
                    <MaterialIcons name="delete-outline" size={18} color={theme.danger} />
                  </Pressable>
                </View>

                {/* Exercises list */}
                <View style={ermS.exList}>
                  {mg.exercises.map((ex) => (
                    <View key={ex.id} style={ermS.exRow}>
                      <View style={ermS.exInfo}>
                        <Text style={ermS.exName}>{ex.name}</Text>
                        {!!ex.prescription && (
                          <Text style={ermS.exPrescription}>{ex.prescription}</Text>
                        )}
                      </View>
                      <Pressable
                        onPress={() => onDeleteExercise(ex.id, ex.name)}
                        hitSlop={8}
                        style={({ pressed }) => [ermS.delBtn, pressed && ermS.pressed]}
                      >
                        <MaterialIcons name="close" size={16} color={theme.placeholder} />
                      </Pressable>
                    </View>
                  ))}
                </View>

                {/* Add Exercise section for this MG */}
                {addingExMgId === mg.id ? (
                  <View style={ermS.addForm}>
                    <TextInput
                      style={ermS.input}
                      placeholder="Exercise Name (e.g. Incline Bench Press)"
                      placeholderTextColor={theme.placeholder}
                      value={newExName}
                      onChangeText={setNewExName}
                      autoFocus
                    />
                    <TextInput
                      style={ermS.inputSmall}
                      placeholder="Prescription / Notes (e.g. 3x8-10 reps)"
                      placeholderTextColor={theme.placeholder}
                      value={newExPrescription}
                      onChangeText={setNewExPrescription}
                    />
                    <View style={ermS.addFormActions}>
                      <Pressable
                        onPress={() => setAddingExMgId(null)}
                        style={({ pressed }) => [ermS.formCancelBtn, pressed && ermS.pressed]}
                      >
                        <Text style={ermS.formCancelText}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleConfirmAddEx(mg.id)}
                        disabled={loading}
                        style={({ pressed }) => [ermS.formAddBtn, pressed && ermS.pressed]}
                      >
                        {loading ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <Text style={ermS.formAddText}>Save Exercise</Text>
                        )}
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => { setAddingExMgId(mg.id); setNewExName(''); setNewExPrescription(''); }}
                    style={({ pressed }) => [ermS.addExBtn, pressed && ermS.pressed]}
                  >
                    <MaterialIcons name="add" size={14} color={theme.accent} />
                    <Text style={ermS.addExText}>Add Exercise to {mg.name}</Text>
                  </Pressable>
                )}
              </View>
            ))}

            {/* Add Muscle Group section */}
            {addingMg ? (
              <View style={ermS.addForm}>
                <Text style={ermS.formLabel}>NEW MUSCLE GROUP</Text>
                <TextInput
                  style={ermS.input}
                  placeholder="Group Name (e.g. Biceps & Forearms)"
                  placeholderTextColor={theme.placeholder}
                  value={newMgName}
                  onChangeText={setNewMgName}
                  autoFocus
                />
                <View style={ermS.addFormActions}>
                  <Pressable
                    onPress={() => setAddingMg(false)}
                    style={({ pressed }) => [ermS.formCancelBtn, pressed && ermS.pressed]}
                  >
                    <Text style={ermS.formCancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleConfirmAddMg}
                    disabled={loading}
                    style={({ pressed }) => [ermS.formAddBtn, pressed && ermS.pressed]}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={ermS.formAddText}>Add Muscle Group</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => { setAddingMg(true); setNewMgName(''); }}
                style={({ pressed }) => [ermS.addMgBtn, pressed && ermS.pressed]}
              >
                <MaterialIcons name="add-circle-outline" size={16} color={theme.action} />
                <Text style={ermS.addMgText}>Add Muscle Group</Text>
              </Pressable>
            )}
          </ScrollView>

          {/* Footer */}
          <Pressable onPress={onClose} style={({ pressed }) => [ermS.doneBtn, pressed && ermS.pressed]}>
            <Text style={ermS.doneText}>Done Editing</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useErmS = themed(theme => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  card: {
    maxHeight: '85%',
    backgroundColor: theme.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: 18,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: theme.text, fontSize: 17, fontFamily: 'Montserrat_700Bold' },
  closeBtn: { padding: 4 },
  subtitle: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  scrollContent: { paddingVertical: 8, gap: 14 },
  mgCard: {
    backgroundColor: theme.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: 12,
    gap: 8,
  },
  mgHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mgTitle: { color: theme.accent, fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  delBtn: { padding: 4, borderRadius: 6 },
  exList: { gap: 6 },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.surface,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  exInfo: { flex: 1, gap: 4 },
  exName: { color: theme.text, fontSize: 13, fontFamily: 'Montserrat_700Bold' },
  exPrescription: { color: theme.muted, fontSize: 12, lineHeight: 17, fontFamily: 'Inter_400Regular' },
  addExBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  addExText: { color: theme.accent, fontSize: 12, fontFamily: 'Montserrat_700Bold' },
  addMgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.actionFill,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 4,
  },
  addMgText: { color: theme.actionBright, fontSize: 13, fontFamily: 'Montserrat_700Bold' },
  addForm: {
    backgroundColor: theme.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: 12,
    gap: 8,
  },
  formLabel: { color: theme.muted, fontSize: 10, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.5 },
  input: {
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 7,
    color: theme.text,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  inputSmall: {
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 7,
    color: theme.text,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addFormActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  formCancelBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  formCancelText: { color: theme.muted, fontSize: 12, fontFamily: 'Montserrat_700Bold' },
  formAddBtn: {
    backgroundColor: theme.action,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
  },
  formAddText: { color: '#fff', fontSize: 12, fontFamily: 'Montserrat_700Bold' },
  doneBtn: {
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  doneText: { color: theme.text, fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  pressed: { opacity: 0.7 },
}));

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function WorkoutDetail({ day, onBack, onEdit }: WorkoutDetailProps) {
  const theme = useTheme();
  const s = useS();
  const [workoutDay, setWorkoutDay] = useState<WorkoutDay>(day);

  // Build initial local set state from workout day data
  const [setsMap, setSetsMap] = useState<Record<string, LocalSet[]>>(() => {
    const map: Record<string, LocalSet[]> = {};
    // Overlay sets still waiting in the offline queue, so they don't look lost after re-opening.
    for (const mg of applyPending(day, getQueue(), getIdMap()).muscleGroups) {
      for (const ex of mg.exercises) {
        map[ex.id] = toLocalSets(ex.sets ?? []);
      }
    }
    return map;
  });

  // Which set is being edited
  const [editing, setEditing] = useState<EditingRef | null>(null);
  const [isSavingSet, setIsSavingSet] = useState(false);
  const [isSavingWorkout, setIsSavingWorkout] = useState(false);

  // Gym mode: a running workout, the sets ticked off in it, and the rest timer.
  const { prefs } = useA11y();
  const [session, setSession] = useState<{ startedAt: number } | null>(null);
  const [doneSets, setDoneSets] = useState<Record<string, DoneSet>>({});
  const [rest, setRest] = useState<{ endAt: number; total: number } | null>(null);
  const [restDuration, setRestDuration] = useState(DEFAULT_REST_SEC); // remembers +/- adjustments
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [prCount, setPrCount] = useState(0);

  // Personal records: each exercise's best weight / e1RM from set_logs, raised as new PRs land.
  const [bests, setBests] = useState<Record<string, Best>>({});
  const [pr, setPr] = useState<PrNotice | null>(null);

  useEffect(() => {
    let alive = true;
    const exIds = day.muscleGroups.flatMap((mg) => mg.exercises.map((ex) => ex.id));
    getSetLogs(exIds).then(({ data: logs }) => {
      // Logs carry server ids; a routine made offline still uses its phone ids on screen.
      const onScreen = new Set(exIds);
      const toLocal: Record<string, string> = {};
      for (const [local, real] of Object.entries(getIdMap())) if (onScreen.has(local)) toLocal[real] = local;
      const mapped = logs.map((l) => (toLocal[l.exerciseId] ? { ...l, exerciseId: toLocal[l.exerciseId] } : l));
      if (alive) setBests(bestsByExercise(mapped));
    });
    return () => {
      alive = false;
    };
  }, [day]);

  const { prefs: a11yPrefs } = useA11y();
  const hc = a11yPrefs.highContrast;

  // Delete with undo: the row disappears at once, the DB delete runs when the snackbar expires.
  const [pendingSetDelete, setPendingSetDelete] = useState<{ exId: string; set: LocalSet; idx: number } | null>(null);
  const [undo, setUndo] = useState<UndoNotice | null>(null);
  const pendingSetDeleteRef = useRef<{ exId: string; set: LocalSet; idx: number } | null>(null);

  // Shake to undo: what can be put back, newest last. Ticks, weight/reps edits and set deletes land
  // here; a shake undoes the newest one that still applies and says what it did.
  const [undoStack] = useState(() => createUndoStack());
  const [toast, setToast] = useState<UndoNotice | null>(null);
  // The undo functions run long after the render that created them, so they read the live state here.
  const live = useRef({ setsMap, doneSets, rest });
  useEffect(() => {
    live.current = { setsMap, doneSets, rest };
  });
  useShakeUndo(() => {
    const label = undoStack.undoLatest();
    if (!label) return false;
    setToast({ key: Date.now(), message: label });
    announceUndo(label);
    return true;
  });

  // ⋮ > View progress: chart for one exercise, fetched fresh so it includes today's sets.
  const [progressFor, setProgressFor] = useState<{ name: string; logs: SetLog[] } | null>(null);

  const exerciseName = (exId: string) =>
    workoutDay.muscleGroups.flatMap((mg) => mg.exercises).find((ex) => ex.id === exId)?.name ?? 'Exercise';

  // When a queued new set syncs, replace its temp id so later edits update instead of insert.
  useEffect(
    () =>
      subscribeIdChanges((map) => {
        setSetsMap((prev) => {
          let changed = false;
          const next: Record<string, LocalSet[]> = {};
          for (const [exId, list] of Object.entries(prev)) {
            next[exId] = list.map((st) => {
              if (!map[st.id]) return st;
              changed = true;
              return { ...st, id: map[st.id] };
            });
          }
          return changed ? next : prev;
        });
      }),
    []
  );

  // Keep the screen on during a workout so the phone doesn't lock between sets.
  useEffect(() => {
    if (!session) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [session]);

  // The notification shows the workout and the rest timer outside the app. The clocks
  // tick natively; this only sends what changed. It goes away when the summary shows or the screen closes.
  const notificationState = useMemo(
    () => buildNotificationState(day, setsMap, doneSets, summary ? null : session, rest, restDuration),
    [day, setsMap, doneSets, summary, session, rest, restDuration]
  );
  useEffect(() => {
    if (notificationState) updateWorkoutNotification({
      ...notificationState,
      palette: buildNotificationPalette(theme),
    });
    else stopWorkoutNotification();
  }, [notificationState, theme]);
  useEffect(() => () => stopWorkoutNotification(), []);

  // The notification needs to know if the app is in view (a rest-over alert is only for when it is
  // not). Coming back, take the rest as the notification has it, in case a button was pressed.
  useEffect(() => {
    if (!session) return;
    setAppForeground(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (next) => {
      setAppForeground(next === 'active');
      if (next !== 'active') return;
      const fromNotification = getNotificationRest();
      if (!fromNotification) return;
      setRest(fromNotification.endAt === null ? null : { endAt: fromNotification.endAt, total: fromNotification.total });
      setRestDuration(fromNotification.restDuration);
    });
    return () => sub.remove();
  }, [session]);

  // -15 / +15 / Skip pressed in the notification.
  useEffect(
    () =>
      addRestListener((change) => {
        setRest(change.endAt === null ? null : { endAt: change.endAt, total: change.total });
        setRestDuration(change.restDuration);
      }),
    []
  );

  // Derive modal display values from the current editing target
  const editingSet = editing ? setsMap[editing.exId]?.[editing.setIdx] : null;

  // ── Open popup for existing or new local set ─────────────────────────────

  const handleTapSet = useCallback((exId: string, exName: string, setIdx: number) => {
    const set = setsMap[exId]?.[setIdx];
    const isNew = set ? set.id.startsWith('new-') : false;
    setEditing({ exId, exName, setIdx, isNew });
  }, [setsMap]);

  // ── Add new set (does not automatically open popup) ─────────────────────────

  const handleAddSet = useCallback((exId: string, exName: string) => {
    setSetsMap((prev) => {
      const current = prev[exId] ?? [];
      const last = current[current.length - 1];
      // Use max existing setNumber + 1 to avoid DB uniqueness conflicts
      const maxNum = current.reduce((m, s) => Math.max(m, s.setNumber), 0);
      const newSet: LocalSet = {
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        setNumber: maxNum + 1,
        weight: last?.weight ?? null,
        reps: last?.reps ?? null,
        previous: null,
      };
      return { ...prev, [exId]: [...current, newSet] };
    });
  }, []);

  // ── Delete a set ─────────────────────────────────────────────────────────

  // Runs the real delete for a set removed from the list (local-only sets need no DB call).
  const commitSetDelete = async (pending: { set: LocalSet } | null) => {
    if (pending) await deleteSet(pending.set.id);
  };

  // Reads the ref, not state: the shake entry calls this from the render it was created in.
  const handleUndoDelete = () => {
    const pending = pendingSetDeleteRef.current;
    if (pending) {
      const { exId, set, idx } = pending;
      setSetsMap((prev) => {
        const list = [...(prev[exId] ?? [])];
        list.splice(Math.min(idx, list.length), 0, set);
        return { ...prev, [exId]: list };
      });
    }
    pendingSetDeleteRef.current = null;
    setPendingSetDelete(null);
    setUndo(null);
  };

  const handleDeleteSet = (exId: string, idx: number) => {
    const set = setsMap[exId]?.[idx];
    if (!set) return;
    // A second delete commits the first one right away.
    if (pendingSetDelete) commitSetDelete(pendingSetDelete);
    const pending = { exId, set, idx };
    setPendingSetDelete(pending);
    pendingSetDeleteRef.current = pending;
    setSetsMap((prev) => ({ ...prev, [exId]: prev[exId].filter((_, i) => i !== idx) }));
    setUndo({ key: Date.now(), message: `Deleted set ${idx + 1} of ${exerciseName(exId)}` });
    // Shake restores it while the UNDO snackbar is still up; after that the delete has gone through.
    undoStack.push({
      label: `Restored set ${idx + 1} of ${exerciseName(exId)}`,
      undo: () => {
        if (pendingSetDeleteRef.current !== pending) return false;
        handleUndoDelete();
        return true;
      },
    });
  };

  const handleUndoExpire = () => {
    commitSetDelete(pendingSetDelete);
    pendingSetDeleteRef.current = null;
    setPendingSetDelete(null);
    setUndo(null);
  };

  const handleViewProgress = async (exId: string, exName: string) => {
    const { data: logs } = await getSetLogs([exId]);
    setProgressFor({ name: exName, logs });
  };

  // ── Save a set ────────────────────────────────────────────────────────────

  // Saves one set to Supabase and local state. Returns true on success.
  const persistSet = async (exId: string, setIdx: number, newWeight: number, newReps: number): Promise<boolean> => {
    const set = setsMap[exId]?.[setIdx];
    if (!set) return false;
    const isNew = set.id.startsWith('new-');

    // Carry current values → previous (only if they were real numbers, not for brand-new sets)
    let newPrevious = set.previous;
    if (!isNew && set.weight !== null && set.reps !== null) {
      newPrevious = `${set.weight} x ${set.reps}`;
    }

    const updatedSet: ExerciseSet = {
      id: set.id,
      exerciseId: exId,
      setNumber: set.setNumber,
      weight: newWeight,
      reps: newReps,
      previous: newPrevious,
    };

    setIsSavingSet(true);
    try {
      // Offline-first: writes through when it can, otherwise queues on the phone (also the
      // set_logs entry). It never fails, so a set is never lost to bad gym signal.
      const { status, savedId } = await saveSet(exId, updatedSet, {
        weight: newWeight,
        reps: newReps,
        loggedAt: new Date().toISOString(),
      });
      triggerHaptic('setSaved');
      const queuedNote = status === 'queued' ? ' Offline, it will sync later.' : '';

      // PR check works offline too: bests are kept on the phone.
      const prKind = detectPR(bests[exId], newWeight, newReps);
      setBests((prev) => ({ ...prev, [exId]: applyToBest(prev[exId], newWeight, newReps) }));
      if (prKind) {
        const exName = exerciseName(exId);
        setPr({ key: Date.now(), exName, weight: newWeight, reps: newReps, kind: prKind });
        if (session) setPrCount((c) => c + 1);
        AccessibilityInfo.announceForAccessibility(
          `New personal record! ${exName}, ${formatValue(newWeight)} kilograms for ${newReps} reps.${queuedNote}`
        );
      } else {
        AccessibilityInfo.announceForAccessibility(
          `Set saved, ${formatValue(newWeight)} kilograms, ${newReps} reps.${queuedNote}`
        );
      }

      // Update local state immediately — no re-fetch needed
      setSetsMap((prev) => {
        const updated = [...prev[exId]];
        updated[setIdx] = {
          ...updated[setIdx],
          id: savedId,           // replace temp id with real DB id on insert
          weight: newWeight,
          reps: newReps,
          previous: newPrevious,
        };
        return { ...prev, [exId]: updated };
      });
      return true;
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'An error occurred.');
      return false;
    } finally {
      setIsSavingSet(false);
    }
  };

  // ── Gym mode ──────────────────────────────────────────────────────────────

  const startRest = () => {
    setRest({ endAt: Date.now() + restDuration * 1000, total: restDuration });
  };

  // `set` holds the values from before this save. If the set was already ticked this workout,
  // keep its original "before" values so a re-edit doesn't count as beating itself.
  const markDone = (exId: string, set: LocalSet, weight: number, reps: number) => {
    const key = doneKey(exId, set.setNumber);
    const isNew = set.id.startsWith('new-');
    setDoneSets((prev) => ({
      ...prev,
      [key]: {
        exerciseId: exId,
        weight,
        reps,
        beforeWeight: prev[key] ? prev[key].beforeWeight : isNew ? null : set.weight,
        beforeReps: prev[key] ? prev[key].beforeReps : isNew ? null : set.reps,
      },
    }));
    startRest();
  };

  // How a set looked before a tick or an edit, so a shake can put it back.
  const captureSetUndo = (exId: string, set: LocalSet) => {
    const key = doneKey(exId, set.setNumber);
    return { exId, key, before: set, doneBefore: doneSets[key], bestBefore: bests[exId] };
  };

  // Call after the tick/edit went through. `newWeight`/`newReps` are what was saved, `ticked` is
  // whether it also ticked the set and started the rest timer.
  const pushSetUndo = (
    snap: ReturnType<typeof captureSetUndo>,
    setIdx: number,
    newWeight: number,
    newReps: number,
    ticked: boolean
  ) => {
    const { exId, key, before, doneBefore, bestBefore } = snap;
    const wasPr = detectPR(bestBefore, newWeight, newReps) !== null;
    const inSession = !!session;
    undoStack.push({
      label: `Undid set ${setIdx + 1} of ${exerciseName(exId)}`,
      undo: () => {
        const now = live.current;
        const current = (now.setsMap[exId] ?? []).find((s) => s.setNumber === before.setNumber);
        if (!current) return false; // the set was deleted since
        const valuesChanged = current.weight !== before.weight || current.reps !== before.reps;
        const tickChanged = !!now.doneSets[key] !== !!doneBefore;
        const restRunning = ticked && now.rest !== null;
        if (!valuesChanged && !tickChanged && !restRunning && !wasPr) return false;

        if (valuesChanged) {
          // Back to the old numbers. Saved like any edit, but with no history entry.
          void saveSet(
            exId,
            {
              id: current.id,
              exerciseId: exId,
              setNumber: current.setNumber,
              weight: before.weight,
              reps: before.reps,
              previous: before.previous,
            },
            null
          );
          setSetsMap((prev) => ({
            ...prev,
            [exId]: (prev[exId] ?? []).map((s) =>
              s.setNumber === before.setNumber
                ? { ...s, weight: before.weight, reps: before.reps, previous: before.previous }
                : s
            ),
          }));
        }
        if (valuesChanged || wasPr) {
          setBests((prev) => {
            const next = { ...prev };
            if (bestBefore) next[exId] = bestBefore;
            else delete next[exId];
            return next;
          });
        }
        if (wasPr) {
          setPr(null);
          if (inSession) setPrCount((c) => Math.max(0, c - 1));
        }
        if (tickChanged) {
          setDoneSets((prev) => {
            const next = { ...prev };
            if (doneBefore) next[key] = doneBefore;
            else delete next[key];
            return next;
          });
        }
        if (ticked) setRest(null); // the tick started this rest
        return true;
      },
    });
  };

  const handleToggleDone = async (exId: string, exName: string, setIdx: number) => {
    if (isSavingSet) return;
    const set = setsMap[exId]?.[setIdx];
    if (!set) return;
    const key = doneKey(exId, set.setNumber);

    if (doneSets[key]) {
      // Un-tick only changes the workout tally; the saved values stay.
      setDoneSets((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    // Nothing to log yet: open the wheels instead. Saving there ticks the set.
    if (set.weight === null || set.reps === null) {
      handleTapSet(exId, exName, setIdx);
      return;
    }
    const snap = captureSetUndo(exId, set);
    if (await persistSet(exId, setIdx, set.weight, set.reps)) {
      markDone(exId, set, set.weight, set.reps);
      pushSetUndo(snap, setIdx, set.weight, set.reps, true);
    }
  };

  const handleStartWorkout = async () => {
    // Android 13+ asks first (once). Waiting for the answer matters: a notification posted before
    // the permission is granted is dropped and not shown again. The workout starts either way.
    await ensureNotificationPermission();
    setSession({ startedAt: Date.now() });
    setDoneSets({});
    undoStack.clear();
    setPrCount(0);
    setSummary(null);
    triggerHaptic('tick');
    AccessibilityInfo.announceForAccessibility('Workout started. Tick each set when it is done.');
  };

  const handleFinishWorkout = () => {
    if (!session) return;
    setRest(null);
    const result = summarizeSession(Object.values(doneSets), session.startedAt, Date.now());
    setSummary(result);
    triggerHaptic('setSaved');
  };

  const confirmFinish = () => {
    Alert.alert('Finish workout?', 'Your sets are already saved.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Finish', onPress: handleFinishWorkout },
    ]);
  };

  // Opting out mid-workout: ends the session with no summary. Ticked sets were saved as they were
  // ticked (that is what keeps them safe offline), so they stay; the alert says so.
  // `leave` (swipe back) also closes the screen afterwards; the Cancel button stays on it.
  const confirmCancelWorkout = (leave = false) => {
    Alert.alert(
      leave ? 'Quit workout?' : 'Cancel workout?',
      'The workout ends without a summary. Sets you already ticked stay saved.',
      [
        { text: 'Keep going', style: 'cancel' },
        {
          text: leave ? 'Quit' : 'Cancel workout',
          style: 'destructive',
          onPress: () => {
            setRest(null);
            setSession(null);
            setDoneSets({});
            undoStack.clear();
            setPrCount(0);
            AccessibilityInfo.announceForAccessibility('Workout cancelled.');
            if (leave) handleDone();
          },
        },
      ],
    );
  };

  const handleRestAdjust = (deltaSec: number) => {
    if (!rest) return;
    const next = adjustRest(rest, restDuration, deltaSec, Date.now());
    setRest(next.rest);
    setRestDuration(next.restDuration);
  };

  const handleRestFinished = () => {
    // The rest ended while the app was away: the notification already buzzed, don't do it twice on return.
    if (workoutNotificationAvailable && rest && Date.now() - rest.endAt > 2000) return;
    triggerHaptic('restDone');
    AccessibilityInfo.announceForAccessibility('Rest over. Next set.');
    if (prefs.audioCues) speak('Rest over. Next set.');
  };

  // ── Save popup ────────────────────────────────────────────────────────────

  const handleModalSave = async (newWeight: number, newReps: number) => {
    if (!editing) return;
    const { exId, setIdx } = editing;
    const set = setsMap[exId]?.[setIdx];
    if (!set) return;
    const snap = captureSetUndo(exId, set);
    if (!(await persistSet(exId, setIdx, newWeight, newReps))) return;
    setEditing(null);
    if (session) markDone(exId, set, newWeight, newReps);
    pushSetUndo(snap, setIdx, newWeight, newReps, !!session);
  };

  // ── Cancel popup ──────────────────────────────────────────────────────────

  const handleModalCancel = useCallback(() => {
    setEditing(null);
  }, []);

  // ── Auto-save unsaved sets on exit ─────────────────────────────────────────

  const handleDone = async () => {
    if (isSavingWorkout) return;
    if (pendingSetDelete) {
      pendingSetDeleteRef.current = null;
      setPendingSetDelete(null);
      setUndo(null);
      await commitSetDelete(pendingSetDelete);
    }

    // Scan for any local-only sets starting with 'new-'
    const unsavedSets: { exId: string; set: LocalSet }[] = [];
    for (const exId of Object.keys(setsMap)) {
      const sets = setsMap[exId] ?? [];
      for (const s of sets) {
        if (s.id.startsWith('new-')) {
          unsavedSets.push({ exId, set: s });
        }
      }
    }

    if (unsavedSets.length === 0) {
      onBack();
      return;
    }

    setIsSavingWorkout(true);
    try {
      const tasks = unsavedSets.map(({ exId, set }) => {
        const updatedSet: ExerciseSet = {
          id: set.id,
          exerciseId: exId,
          setNumber: set.setNumber,
          weight: set.weight,
          reps: set.reps,
          previous: set.previous,
        };
        // No set_logs entry: these sets were never confirmed, only filled in.
        return saveSet(exId, updatedSet, null);
      });

      // saveSet never fails: anything it can't send now is queued on the phone.
      await Promise.all(tasks);
    } catch (err) {
      console.error('Failed to auto-save sets on exit:', err);
    } finally {
      setIsSavingWorkout(false);
      onBack();
    }
  };

  // Leaving mid-workout asks first, so a workout isn't ended by accident.
  const requestExit = () => {
    if (session) confirmFinish();
    else handleDone();
  };

  const handleCloseSummary = () => {
    setSummary(null);
    setSession(null);
    setDoneSets({});
    undoStack.clear();
    handleDone();
  };

  // Android back behaves like the back arrow, so unsaved sets are never lost.
  // Re-subscribes every render so the handler always sees the current state.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      requestExit();
      return true;
    });
    return () => sub.remove();
  });

  // Swipe left-to-right to go back. Before a workout starts it just leaves (saving like the back
  // arrow); during one it asks first, like the Cancel button.
  const backSwipe = useSwipe({
    onSwipeRight: () => {
      if (isSavingWorkout || isSavingSet) return;
      if (session) confirmCancelWorkout(true);
      else handleDone();
    },
    enabled: !summary,
    reduceMotion: prefs.reduceMotion,
    slideIn: false,
  });

  const doneCount = Object.keys(doneSets).length;
  const setCount = Object.values(setsMap).reduce((sum, sets) => sum + sets.length, 0);
  const exerciseTotal = workoutDay.muscleGroups.reduce((n, mg) => n + mg.exercises.length, 0);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <Animated.View
      style={[s.root, hc && sHC.root, { transform: [{ translateX: backSwipe.offset }] }]}
      {...backSwipe.panHandlers}
    >
      {/* Header */}
      <View style={[s.header, hc && sHC.header]}>
        <GlassIconButton
          icon="arrow-back"
          onPress={requestExit}
          disabled={isSavingWorkout || isSavingSet}
          accessibilityLabel="Back"
          tone="accent"
        />

        <View style={s.headerRightActions}>
          {/* During a workout the clock replaces EDIT (editing the routine would leave the screen) */}
          {session ? (
            <ElapsedClock startedAt={session.startedAt} />
          ) : (
            <GlassButton
              label="Edit"
              icon="edit"
              variant="accent"
              size="sm"
              onPress={() => onEdit(workoutDay)}
              disabled={isSavingWorkout || isSavingSet}
              accessibilityLabel="Edit routine"
            />
          )}

          {/* Cancel: only during a workout, ends it without the summary */}
          {session && (
            <GlassButton
              label="Cancel"
              icon="close"
              variant="danger"
              size="sm"
              onPress={() => confirmCancelWorkout()}
              disabled={isSavingWorkout || isSavingSet}
              accessibilityLabel="Cancel workout"
            />
          )}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <SyncPill />

        {/* Left-aligned Workout Day Title & Note */}
        <View style={s.dayTitleContainer}>
          <Text style={[s.eyebrow, hc && sHC.muted]}>{session ? 'In session' : 'Routine'}</Text>
          <Text style={[s.dayTitleText, hc && sHC.text]} accessibilityRole="header">{workoutDay.name}</Text>
          {!!workoutDay.note && (
            <Text style={[s.noteTextPlain, hc && sHC.muted]}>{workoutDay.note}</Text>
          )}
        </View>

        <View style={s.sessionInfo}>
          <MaterialIcons name="fitness-center" size={18} color={theme.accent} />
          <Text style={s.hintText}>{exerciseTotal} {exerciseTotal === 1 ? 'exercise' : 'exercises'}</Text>
          <Text style={s.counter} accessibilityLiveRegion="polite">
            {session ? `${doneCount} / ${setCount} sets done` : `${setCount} ${setCount === 1 ? 'set' : 'sets'}`}
          </Text>
        </View>
        {session && setCount > 0 && (
          <View style={s.track} accessibilityRole="progressbar" accessibilityLabel="Sets completed"
            accessibilityValue={{ min: 0, max: setCount, now: doneCount }}>
            <View style={[s.progress, {width: `${Math.min(100, doneCount / setCount * 100)}%`}]} />
          </View>
        )}

        {/* Muscle group accordions */}
        {workoutDay.muscleGroups.map((mg, index) => (
          <MuscleGroupAccordion
            key={mg.id}
            initiallyOpen={index === 0}
            mg={mg}
            setsMap={setsMap}
            active={!!session}
            doneSets={doneSets}
            onTapSet={handleTapSet}
            onDeleteSet={handleDeleteSet}
            onAddSet={handleAddSet}
            onToggleDone={handleToggleDone}
            onViewProgress={handleViewProgress}
            onEditRoutine={() => onEdit(workoutDay)}
          />
        ))}
      </ScrollView>

      {/* Rest timer + start/finish: floating at the bottom of the screen, in the thumb zone */}
      <View style={[s.bottomBar, hc && sHC.bottomBar]} pointerEvents="box-none">
        {!hc && (
          <LinearGradient
            pointerEvents="none"
            colors={[theme.bg, theme.bg]}
            locations={[0, 0.45]}
            style={StyleSheet.absoluteFill}
          />
        )}
        {rest && (
          <RestTimer
            endAt={rest.endAt}
            total={rest.total}
            onAdjust={handleRestAdjust}
            onSkip={() => setRest(null)}
            onFinished={handleRestFinished}
          />
        )}
        {session ? (
          <GlassButton
            label="Finish workout"
            icon="flag"
            variant="primary"
            size="lg"
            onPress={confirmFinish}
            accessibilityLabel={`Finish workout, ${doneCount} ${doneCount === 1 ? 'set' : 'sets'} done`}
            textStyle={s.bigBtnText}
          />
        ) : (
          <GlassButton
            label="Start workout"
            icon="play-arrow"
            variant="primary"
            size="lg"
            onPress={handleStartWorkout}
            textStyle={s.bigBtnText}
          />
        )}
      </View>

      <PrBanner pr={pr} onHide={() => setPr(null)} />
      <UndoSnackbar undo={undo} onUndo={handleUndoDelete} onExpire={handleUndoExpire} bottom={96} />
      <Toast notice={toast} onExpire={() => setToast(null)} bottom={96} />
      <ExerciseProgress
        name={progressFor?.name ?? null}
        logs={progressFor?.logs ?? []}
        onClose={() => setProgressFor(null)}
      />

      <WorkoutSummary summary={summary} dayName={workoutDay.name} prCount={prCount} onClose={handleCloseSummary} />

      {/* Edit set modal */}
      <EditSetModal
        key={editing ? `${editing.exId}-${editing.setIdx}` : 'closed'}
        visible={!!editing}
        exName={editing?.exName ?? ''}
        displayNum={(editing ? setsMap[editing.exId]?.findIndex((_, i) => i === editing.setIdx) ?? 0 : 0) + 1}
        initialWeight={editingSet?.weight ?? null}
        initialReps={editingSet?.reps ?? null}
        previous={editingSet?.previous ?? null}
        isNew={editing?.isNew ?? false}
        isSaving={isSavingSet}
        onSave={handleModalSave}
        onCancel={handleModalCancel}
      />

      {/* Saving overlay */}
      {isSavingWorkout && (
        <View style={s.savingOverlay}>
          <GlassCard tone="strong" style={s.savingCard}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={s.savingText}>Saving workout…</Text>
          </GlassCard>
        </View>
      )}
    </Animated.View>
  );
}

// ─── Screen Styles ────────────────────────────────────────────────────────────

const useS = themed(theme => StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 60,
    paddingVertical: 4,
  },
  backText: { color: theme.accent, fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  headerTitle: {
    flex: 1,
    color: theme.text,
    fontSize: 16,
    fontFamily: 'Montserrat_700Bold',
    textAlign: 'center',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 7,
  },
  editBtnText: { color: theme.accent, fontSize: 11, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.8 },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.action,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
    minWidth: 72,
    justifyContent: 'center',
    shadowColor: theme.action,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  doneBtnText: { color: '#fff', fontSize: 11, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.8 },
  pressed: { opacity: 0.7 },

  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 200,
  },

  dayTitleContainer: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    marginBottom: 6,
    marginTop: 8,
    paddingHorizontal: 4,
    gap: 4,
  },
  eyebrow: {
    color: theme.accent,
    fontSize: 11,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  dayTitleText: {
    color: theme.text,
    fontSize: 32,
    lineHeight: 38,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -0.8,
    textAlign: 'left',
  },
  noteTextPlain: {
    color: theme.muted,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    lineHeight: 20,
  },

  noteCard: {
    backgroundColor: theme.warnFill,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
    gap: 6,
  },
  noteIconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noteLabel: { color: theme.warn, fontSize: 9, fontFamily: 'Montserrat_700Bold', letterSpacing: 1 },
  noteText: { color: theme.warn, fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19 },

  sessionInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 5, marginBottom: 14 },
  counter: { marginLeft: 'auto', color: theme.text, fontFamily: 'Montserrat_700Bold', fontSize: 13, lineHeight: 19 },
  track: { height: 7, borderRadius: 4, backgroundColor: theme.raised, marginBottom: 16, marginHorizontal: 4 },
  progress: { height: 7, borderRadius: 4, backgroundColor: theme.accent },
  hintText: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular', flexShrink: 1 },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  bigBtnText: { fontSize: 16, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 0.6 },

  savingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  savingCard: {
    padding: 28,
    alignItems: 'center',
    gap: 14,
    minWidth: 180,
  },
  savingText: {
    color: theme.text,
    fontSize: 14,
    fontFamily: 'Montserrat_700Bold',
  },
}));

// High contrast overrides for the screen shell (highContrastPalette in tokens.ts).
const sHC = StyleSheet.create({
  root: { backgroundColor: '#000000' },
  header: { borderBottomColor: '#d0d7de' },
  text: { color: '#ffffff' },
  muted: { color: '#d0d7de' },
  bottomBar: { backgroundColor: '#000000', borderTopWidth: 1, borderTopColor: '#d0d7de', paddingTop: 12 },
});
