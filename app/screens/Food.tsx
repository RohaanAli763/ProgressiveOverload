import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useA11y } from '../accessibility/A11yContext';
import type { Palette } from '../theme/tokens';
import NumberWheel from '../components/accessible/NumberWheel';
import UndoSnackbar, { type UndoNotice } from '../components/accessible/UndoSnackbar';
import VoiceButton from '../components/accessible/VoiceButton';
import { triggerHaptic } from '../input/haptics';
import { announceUndo, ShakeUndo } from '../input/useShakeUndo';
import { BODY_UNITS, WeightFields, type BodyUnits } from '../components/food/BodyFields';
import { Choices, Field } from '../components/food/Fields';
import Gauge from '../components/food/Gauge';
import { GlassButton, GlassCard, GlassIconButton, GlassPressable, SectionLabel } from '../components/ui/Glass';
import GoalSetup from './GoalSetup';
import { FOOD_VOICE_HELP, FOOD_VOICE_WORDS, parseFoodVoice, type FoodVoiceCommand } from '../lib/foodVoice';
import { calorieStatus, proteinStatus, type Tone } from '../lib/intake';
import {
  addDays,
  calculateGoals,
  dateKey,
  dayLabel,
  HISTORY_DAYS,
  historyStart,
  inRange,
  lastSevenDays,
  LIMITS,
  maintenanceCalories,
  mealForHour,
  MEALS,
  recentFoods,
  totals,
  weekdayLetter,
  type FoodEntry,
  type Meal,
  type NutritionProfile,
} from '../lib/nutrition';
import { makeUuid } from '../lib/offlineQueue';
import { buildValues } from '../lib/wheel';
import {
  cacheNutrition,
  deleteFood,
  loadCachedNutrition,
  refreshNutrition,
  saveFood,
  saveNutritionProfile,
  type NutritionData,
} from '../services/offlineSync';
import { fonts, radii, TAB_BAR_GAP, TAB_BAR_HEIGHT, TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

// With nothing on the phone yet, how long to wait for the server before showing the start screen.
const FIRST_LOAD_WAIT_MS = 6000;
const EMPTY: NutritionData = { entries: [], profile: null };
const PAST_DAYS_SHOWN = 14;
const DEFAULT_FOOD_CALORIES = 600;
const CALORIE_VALUES = buildValues(LIMITS.foodCalories[0], 2000, 50);
const PROTEIN_VALUES = buildValues(LIMITS.foodProtein[0], 100, 1);
const toneColors = (p: Palette): Record<Tone, string> => ({
  under: p.accent,
  good: p.actionBright,
  warn: p.warn,
  over: p.danger,
});

type FoodView =
  | { name: 'day' }
  | { name: 'food'; entry: FoodEntry | null; meal: Meal }
  | { name: 'goal' }
  | { name: 'weight' };

export default function Food({ onFormOpenChange }: { onFormOpenChange: (open: boolean) => void }) {
  const { colors: palette } = useA11y();
  const [data, setData] = useState<NutritionData | null>(null);
  const [view, setView] = useState<FoodView>({ name: 'day' });
  const [picked, setPicked] = useState<string | null>(null); // null = today, also after midnight
  const [removed, setRemoved] = useState<FoodEntry | null>(null);
  const [undo, setUndo] = useState<UndoNotice | null>(null);

  const today = dateKey();
  const date = picked ?? today;
  const oldest = addDays(today, 1 - HISTORY_DAYS);

  useEffect(() => {
    let isMounted = true;
    const giveUp = setTimeout(() => setData((current) => current ?? EMPTY), FIRST_LOAD_WAIT_MS);
    (async () => {
      const cached = await loadCachedNutrition();
      if (!isMounted) return;
      if (cached) setData(cached);
      const fresh = await refreshNutrition(historyStart());
      if (isMounted) setData((current) => fresh ?? current ?? EMPTY); // null = offline
    })();
    return () => {
      isMounted = false;
      clearTimeout(giveUp);
    };
  }, []);

  // A form is open: Back closes it, and Main stops swiping between tabs.
  const formOpen = view.name !== 'day';
  useEffect(() => {
    onFormOpenChange(formOpen);
    if (!formOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setView({ name: 'day' });
      return true;
    });
    return () => {
      sub.remove();
      onFormOpenChange(false);
    };
  }, [formOpen, onFormOpenChange]);

  if (!data) return <ActivityIndicator style={styles.loading} color={palette.accent} accessibilityLabel="Loading" />;
  const { entries, profile } = data;

  const change = (next: NutritionData) => {
    setData(next);
    cacheNutrition(next);
  };
  const close = () => setView({ name: 'day' });

  const storeFood = (food: FoodEntry) => {
    change({ profile, entries: [food, ...entries.filter((e) => e.id !== food.id)] });
    saveFood(food);
    triggerHaptic('setSaved');
    close();
  };

  const removeFood = (food: FoodEntry) => {
    change({ profile, entries: entries.filter((e) => e.id !== food.id) });
    deleteFood(food);
    setRemoved(food);
    setUndo({ key: Date.now(), message: `Deleted ${food.name}` });
  };

  const undoRemove = () => {
    if (removed) {
      change({ profile, entries: [removed, ...entries] });
      saveFood(removed);
    }
    setRemoved(null);
    setUndo(null);
  };

  const storeProfile = (next: NutritionProfile) => {
    change({ entries, profile: next });
    saveNutritionProfile(next);
    triggerHaptic('setSaved');
    close();
  };

  if (view.name === 'goal') {
    return <GoalSetup profile={profile} onSave={storeProfile} onCancel={close} />;
  }
  if (view.name === 'weight' && profile) {
    return <WeightForm profile={profile} onSave={storeProfile} onCancel={close} />;
  }
  if (view.name === 'food') {
    return (
      <FoodForm
        entry={view.entry}
        meal={view.meal}
        date={view.entry?.eatenOn ?? date}
        recent={recentFoods(entries)}
        onSave={storeFood}
        onCancel={close}
      />
    );
  }

  if (!profile) {
    return <StartCard onStart={() => setView({ name: 'goal' })} />;
  }

  const dayEntries = entries.filter((e) => e.eatenOn === date);

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Intake entries={entries} profile={profile} date={date} today={today} oldest={oldest} onPick={setPicked} />

        <GlassButton
          label="Add food"
          icon="add"
          variant="primary"
          size="lg"
          onPress={() => setView({ name: 'food', entry: null, meal: mealForHour(new Date().getHours()) })}
        />

        {MEALS.map((meal) => (
          <MealCard
            key={meal.key}
            label={meal.label}
            entries={dayEntries.filter((e) => e.meal === meal.key)}
            onAdd={() => setView({ name: 'food', entry: null, meal: meal.key })}
            onEdit={(entry) => setView({ name: 'food', entry, meal: entry.meal })}
            onRemove={removeFood}
          />
        ))}

        <SectionLabel style={styles.section}>Last 7 days</SectionLabel>
        <WeekChart days={lastSevenDays(entries, today)} goal={profile.calorieGoal} />

        <SectionLabel style={styles.section}>Your goal</SectionLabel>
        <GoalCard profile={profile} onEdit={() => setView({ name: 'goal' })} onWeight={() => setView({ name: 'weight' })} />
      </ScrollView>

      {/* Sits above the sync button. */}
      <ShakeUndo
        onShake={() => {
          // Shake brings back the entry deleted a moment ago (the same as UNDO on the snackbar).
          if (!undo || !removed) return false;
          undoRemove();
          announceUndo(`Restored ${removed.name}`);
          return true;
        }}
      />
      <UndoSnackbar
        undo={undo}
        onUndo={undoRemove}
        onExpire={() => setUndo(null)}
        bottom={TAB_BAR_HEIGHT + TAB_BAR_GAP * 2 + 64}
      />
    </View>
  );
}

// Shown until a goal is set up.
function StartCard({ onStart }: { onStart: () => void }) {
  const { colors: palette } = useA11y();
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <GlassCard style={styles.startCard}>
        <MaterialIcons name="restaurant" size={32} color={palette.accent} />
        <Text style={[styles.startTitle, { color: palette.text }]} accessibilityRole="header">
          Start tracking
        </Text>
        <Text style={[styles.startText, { color: palette.muted }]}>
          Track your weight, calories and protein intake, with a daily goal calculated for you.
        </Text>
        <GlassButton label="Start tracking" icon="add" variant="primary" size="lg" onPress={onStart} style={styles.startBtn} />
      </GlassCard>
    </ScrollView>
  );
}

// Calories and protein for the picked day, with the days before it listed beside the ring.
function Intake({
  entries,
  profile,
  date,
  today,
  oldest,
  onPick,
}: {
  entries: FoodEntry[];
  profile: NutritionProfile;
  date: string;
  today: string;
  oldest: string;
  onPick: (date: string | null) => void;
}) {
  const { colors: palette } = useA11y();
  const tone = toneColors(palette);
  const isToday = date === today;
  const eaten = totals(entries.filter((e) => e.eatenOn === date));
  const calories = calorieStatus(profile.goal, eaten.calories, profile.calorieGoal, maintenanceCalories(profile), isToday);
  const protein = proteinStatus(profile.goal, eaten.protein, profile.proteinGoal, isToday);
  const days = Array.from({ length: PAST_DAYS_SHOWN + 1 }, (_, i) => addDays(today, -i)).filter(
    (d) => d >= oldest && (d !== today || !isToday)
  );

  return (
    <>
      <GlassCard style={styles.card}>
        <View style={styles.intakeRow}>
          <Gauge
            size={184}
            stroke={16}
            value={eaten.calories}
            max={profile.calorieGoal}
            color={tone[calories.tone]}
            label={`${dayLabel(date, today)}: ${eaten.calories} of ${profile.calorieGoal} calories`}
          >
            <Text style={[styles.detail, { color: palette.muted }]} maxFontSizeMultiplier={1.2}>
              {dayLabel(date, today)}
            </Text>
            <Text style={[styles.big, { color: palette.text }]} maxFontSizeMultiplier={1.2}>
              {eaten.calories}
            </Text>
            <Text style={[styles.detail, { color: palette.muted }]} maxFontSizeMultiplier={1.2}>
              of {profile.calorieGoal} kcal
            </Text>
          </Gauge>

          <ScrollView nestedScrollEnabled style={styles.days} contentContainerStyle={styles.daysContent}>
            {days.map((d) => {
              const total = totals(entries.filter((e) => e.eatenOn === d));
              return (
                <Pressable
                  key={d}
                  onPress={() => onPick(d === today ? null : d)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: d === date }}
                  style={({ pressed }) => [styles.day, { backgroundColor: d === date ? palette.tint : palette.raised }, pressed && styles.pressed]}
                >
                  <Text style={[styles.dayName, { color: d === date ? palette.accent : palette.muted }]}>
                    {dayLabel(d, today)}
                  </Text>
                  <Text style={[styles.dayTotal, { color: palette.text }]}>{total.calories} kcal</Text>
                  <Text style={[styles.dayName, { color: palette.muted }]}>{total.protein} g protein</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        <Text style={[styles.message, { color: tone[calories.tone] }]} accessibilityLiveRegion="polite">
          {calories.message}
        </Text>
      </GlassCard>

      <GlassCard style={styles.card}>
        <View style={styles.intakeRow}>
          <Gauge
            size={128}
            stroke={12}
            value={eaten.protein}
            max={profile.proteinGoal}
            color={tone[protein.tone]}
            label={`${eaten.protein} of ${profile.proteinGoal} grams of protein`}
          >
            <Text style={[styles.mid, { color: palette.text }]} maxFontSizeMultiplier={1.2}>
              {eaten.protein} g
            </Text>
            <Text style={[styles.detail, { color: palette.muted }]} maxFontSizeMultiplier={1.2}>
              of {profile.proteinGoal} g
            </Text>
          </Gauge>
          <View style={styles.proteinCopy}>
            <Text style={[styles.mealTitle, { color: palette.text }]} accessibilityRole="header">
              Protein
            </Text>
            <Text style={[styles.message, styles.left, { color: tone[protein.tone] }]}>{protein.message}</Text>
          </View>
        </View>
      </GlassCard>
    </>
  );
}

function MealCard({
  label,
  entries,
  onAdd,
  onEdit,
  onRemove,
}: {
  label: string;
  entries: FoodEntry[];
  onAdd: () => void;
  onEdit: (entry: FoodEntry) => void;
  onRemove: (entry: FoodEntry) => void;
}) {
  const { colors: palette } = useA11y();
  return (
    <GlassCard style={styles.card}>
      <View style={styles.mealHeader}>
        <View style={styles.flex}>
          <Text style={[styles.mealTitle, { color: palette.text }]} accessibilityRole="header">
            {label}
          </Text>
          <Text style={[styles.detail, { color: palette.muted }]}>
            {entries.length === 0 ? 'Nothing yet' : `${totals(entries).calories} kcal`}
          </Text>
        </View>
        <GlassIconButton icon="add" tone="accent" size={40} accessibilityLabel={`Add food to ${label}`} onPress={onAdd} />
      </View>
      {entries.map((e) => (
        <View key={e.id} style={[styles.foodRow, { backgroundColor: palette.raised }]}>
          <Pressable
            onPress={() => onEdit(e)}
            accessibilityRole="button"
            accessibilityHint="Edits this food"
            style={({ pressed }) => [styles.flex, styles.foodCopy, pressed && styles.pressed]}
          >
            <Text style={[styles.foodName, { color: palette.text }]}>{e.name}</Text>
            <Text style={[styles.detail, { color: palette.muted }]}>
              {e.calories} kcal{e.protein !== null ? ` · ${e.protein} g protein` : ''}
            </Text>
          </Pressable>
          <GlassIconButton
            icon="delete-outline"
            tone="clear"
            size={40}
            color={palette.muted}
            accessibilityLabel={`Delete ${e.name}`}
            onPress={() => onRemove(e)}
          />
        </View>
      ))}
    </GlassCard>
  );
}

function WeekChart({ days, goal }: { days: { date: string; calories: number }[]; goal: number }) {
  const { colors: palette } = useA11y();
  const max = Math.max(goal, ...days.map((d) => d.calories), 1);
  return (
    <GlassCard style={styles.card}>
      <View style={styles.chart}>
        {days.map((d) => (
          <View
            key={d.date}
            style={styles.column}
            accessible
            accessibilityLabel={`${dayLabel(d.date)}: ${d.calories} kilocalories${d.calories > goal ? ', over goal' : ''}`}
          >
            <Text style={[styles.barValue, { color: palette.muted }]} maxFontSizeMultiplier={1.2}>
              {d.calories > 0 ? `${(d.calories / 1000).toFixed(1)}k` : ''}
            </Text>
            <View style={styles.barArea}>
              <View
                style={[
                  styles.dayBar,
                  {
                    height: `${(d.calories / max) * 100}%`,
                    backgroundColor: d.calories > goal ? palette.warn : palette.actionBright,
                  },
                ]}
              />
            </View>
            <Text style={[styles.barValue, { color: palette.muted }]}>{weekdayLetter(d.date)}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.detail, { color: palette.muted }]}>Goal {goal} kcal. Orange days are over it.</Text>
    </GlassCard>
  );
}

function GoalCard({
  profile,
  onEdit,
  onWeight,
}: {
  profile: NutritionProfile;
  onEdit: () => void;
  onWeight: () => void;
}) {
  const { colors: palette } = useA11y();
  return (
    <GlassCard style={styles.card}>
      <Text style={[styles.mealTitle, { color: palette.text }]}>
        {profile.calorieGoal} kcal · {profile.proteinGoal} g protein
      </Text>
      <Text style={[styles.detail, { color: palette.muted }]}>Weight {profile.weightKg} kg</Text>
      <View style={styles.actions}>
        <GlassButton label="Update weight" icon="monitor-weight" variant="accent" onPress={onWeight} style={styles.flex} />
        <GlassButton label="Edit goal" icon="tune" onPress={onEdit} style={styles.flex} />
      </View>
    </GlassCard>
  );
}

function WeightForm({
  profile,
  onSave,
  onCancel,
}: {
  profile: NutritionProfile;
  onSave: (profile: NutritionProfile) => void;
  onCancel: () => void;
}) {
  const { colors: palette } = useA11y();
  const [weightKg, setWeightKg] = useState(profile.weightKg);
  const [units, setUnits] = useState<BodyUnits>('metric');
  const valid = inRange(weightKg, LIMITS.weightKg);
  const next = valid ? calculateGoals({ ...profile, weightKg }) : null;
  const old = calculateGoals(profile);
  const custom = old.calories !== profile.calorieGoal || old.protein !== profile.proteinGoal;

  const save = (keepOwn: boolean) => {
    if (!next) {
      Alert.alert('Check your weight', `Enter ${LIMITS.weightKg[0]} to ${LIMITS.weightKg[1]} kg.`);
      return;
    }
    onSave({
      ...profile,
      weightKg,
      calorieGoal: keepOwn ? profile.calorieGoal : next.calories,
      proteinGoal: keepOwn ? profile.proteinGoal : next.protein,
    });
  };

  return (
    <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Choices label="Units" options={BODY_UNITS} value={units} onChange={setUnits} split />
      <View style={styles.actions}>
        <WeightFields kg={weightKg} onChange={setWeightKg} units={units} />
      </View>
      <GlassCard style={styles.card}>
        <Text style={[styles.mealTitle, { color: palette.text }]}>
          {next ? `New goal: ${next.calories} kcal · ${next.protein} g protein` : 'Enter your weight'}
        </Text>
        <Text style={[styles.detail, { color: palette.muted }]}>
          Current: {profile.calorieGoal} kcal · {profile.proteinGoal} g
          {custom ? ' (your own numbers)' : ''}
        </Text>
      </GlassCard>
      <GlassButton label="Save new goal" icon="check" variant="primary" onPress={() => save(false)} />
      {custom && <GlassButton label="Save weight, keep my numbers" variant="accent" onPress={() => save(true)} />}
      <GlassButton label="Cancel" onPress={onCancel} />
    </ScrollView>
  );
}

function FoodForm({
  entry,
  meal: initialMeal,
  date,
  recent,
  onSave,
  onCancel,
}: {
  entry: FoodEntry | null;
  meal: Meal;
  date: string;
  recent: FoodEntry[];
  onSave: (food: FoodEntry) => void;
  onCancel: () => void;
}) {
  const { colors: palette, prefs } = useA11y();
  const [name, setName] = useState(entry?.name ?? '');
  const [calories, setCalories] = useState(entry?.calories ?? DEFAULT_FOOD_CALORIES);
  const [protein, setProtein] = useState<number | null>(entry?.protein ?? null);
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const submitted = useRef(false);

  const build = (from: { name: string; calories: number; protein: number | null }) => {
    if (submitted.current) return;
    submitted.current = true;
    onSave({
      id: entry?.id ?? makeUuid(),
      createdAt: entry?.createdAt ?? new Date().toISOString(),
      eatenOn: date,
      meal,
      name: from.name,
      calories: from.calories,
      protein: from.protein,
    });
  };

  const save = (kcal: number, grams: number | null) => {
    if (!name.trim() || !inRange(kcal, LIMITS.foodCalories) ||
      (grams !== null && !inRange(grams, LIMITS.foodProtein))) {
      Alert.alert('Check the food', 'Enter a name and calories (0 to 10000). Protein is optional (0 to 500 g).');
      return false;
    }
    build({ name: name.trim(), calories: kcal, protein: grams });
    return true;
  };

  const handleVoice = (command: FoodVoiceCommand): string => {
    if (command.kind === 'cancel') {
      onCancel();
      return 'Cancelled';
    }
    if (command.kind === 'unknown') return FOOD_VOICE_HELP;
    const kcal = command.kind === 'fill' ? command.calories ?? calories : calories;
    const grams = command.kind === 'fill' ? command.protein ?? protein : protein;
    if (command.kind === 'fill') {
      setCalories(kcal);
      setProtein(grams);
    }
    if (command.kind === 'save' || command.save) {
      return save(kcal, grams) ? 'Food saved' : 'Enter a food name and valid nutrition amounts before saving';
    }
    return [
      command.calories === undefined ? null : `${command.calories} calories`,
      command.protein === undefined ? null : `${command.protein} grams of protein`,
    ].filter(Boolean).join(', ');
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.mealTitle, { color: palette.text }]} accessibilityRole="header">
        {entry ? 'Edit food' : 'Add food'} · {dayLabel(date)}
      </Text>
      <Choices label="Meal" options={MEALS} value={meal} onChange={setMeal} />
      <Field label="Food" value={name} onChangeText={setName} placeholder="e.g. Oats with milk" maxLength={80} />
      <View style={styles.actions}>
        <NumberWheel
          base={CALORIE_VALUES}
          value={calories}
          onChange={setCalories}
          label="Calories"
          unit="kcal"
          spokenUnit="kilocalories"
          integer
          typedMax={LIMITS.foodCalories[1]}
        />
        <NumberWheel
          base={PROTEIN_VALUES}
          value={protein ?? 0}
          isUnset={protein === null}
          onChange={(value) => setProtein(Math.round(value * 10) / 10)}
          label="Protein"
          unit="g"
          spokenUnit="grams"
          typedMax={LIMITS.foodProtein[1]}
        />
      </View>
      <Text style={[styles.detail, { color: palette.muted }]}>
        Scroll, tap a number or use − / +. Long-press to type. Protein is optional.
      </Text>
      {protein !== null && <GlassButton label="Clear protein" onPress={() => setProtein(null)} style={styles.clearProtein} />}
      {prefs.voiceInput && (
        <VoiceButton
          parse={parseFoodVoice}
          help={FOOD_VOICE_HELP}
          contextualStrings={FOOD_VOICE_WORDS}
          onCommand={handleVoice}
          highContrast={prefs.highContrast}
        />
      )}
      <View style={[styles.actions, prefs.leftHanded && styles.actionsReversed]}>
        <GlassButton label="Cancel" size="lg" onPress={onCancel} style={styles.flex} />
        <GlassButton label="Save" icon="check" variant="primary" size="lg" onPress={() => save(calories, protein)} style={styles.flex} />
      </View>

      {!entry && recent.length > 0 && (
        <>
          <SectionLabel style={styles.section}>Recent, tap to add</SectionLabel>
          {recent.map((r) => (
            <GlassPressable key={r.id} onPress={() => build(r)} accessibilityRole="button" style={styles.card}>
              <Text style={[styles.foodName, { color: palette.text }]}>{r.name}</Text>
              <Text style={[styles.detail, { color: palette.muted }]}>
                {r.calories} kcal{r.protein !== null ? ` · ${r.protein} g protein` : ''}
              </Text>
            </GlassPressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { marginTop: 48 },
  startCard: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 22, gap: 10 },
  startTitle: { fontSize: 20, lineHeight: 28, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
  startText: { fontSize: 14, lineHeight: 21, textAlign: 'center', fontFamily: fonts.body },
  startBtn: { marginTop: 8, alignSelf: 'stretch' },
  content: { gap: 14, paddingBottom: TAB_SCREEN_BOTTOM_PADDING },
  flex: { flex: 1 },
  card: { padding: 16, gap: 10 },
  intakeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  days: { flex: 1, maxHeight: 184 },
  daysContent: { gap: 6 },
  day: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: radii.sm },
  dayName: { fontSize: 12, lineHeight: 17, fontFamily: fonts.bodyMedium },
  dayTotal: { fontSize: 14, lineHeight: 20, fontFamily: fonts.bold },
  message: { fontSize: 14, lineHeight: 21, fontFamily: fonts.bodySemiBold, textAlign: 'center' },
  left: { textAlign: 'left' },
  proteinCopy: { flex: 1, gap: 6 },
  big: { fontSize: 34, lineHeight: 42, fontFamily: fonts.black },
  mid: { fontSize: 22, lineHeight: 30, fontFamily: fonts.black },
  detail: { fontSize: 13, lineHeight: 19, fontFamily: fonts.body },
  section: { marginTop: 8 },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mealTitle: { fontSize: 16, lineHeight: 22, fontFamily: fonts.extraBold },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: radii.md,
  },
  foodCopy: { paddingVertical: 10, gap: 4 },
  foodName: { fontSize: 15, lineHeight: 22, fontFamily: fonts.bodySemiBold },
  chart: { flexDirection: 'row', gap: 8 },
  column: { flex: 1, alignItems: 'center', gap: 6 },
  barArea: { height: 100, alignSelf: 'stretch', justifyContent: 'flex-end' },
  dayBar: { borderRadius: 6 },
  barValue: { fontSize: 12, lineHeight: 17, fontFamily: fonts.bodyMedium },
  actions: { flexDirection: 'row', gap: 10 },
  actionsReversed: { flexDirection: 'row-reverse' },
  clearProtein: { alignSelf: 'flex-end' },
  pressed: { opacity: 0.75 },
});
