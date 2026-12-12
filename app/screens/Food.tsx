import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useA11y } from '../accessibility/A11yContext';
import UndoSnackbar, { type UndoNotice } from '../components/accessible/UndoSnackbar';
import { Choices, Field, toNumber } from '../components/food/Fields';
import { GlassButton, GlassCard, GlassIconButton, GlassPressable, SectionLabel } from '../components/ui/Glass';
import GoalSetup from './GoalSetup';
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
import {
  cacheNutrition,
  deleteFood,
  loadCachedNutrition,
  refreshNutrition,
  saveFood,
  saveNutritionProfile,
  type NutritionData,
} from '../services/offlineSync';
import { colors, fonts, glass, radii, TAB_BAR_GAP, TAB_BAR_HEIGHT, TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

// With nothing on the phone yet, how long to wait for the server before showing the start screen.
const FIRST_LOAD_WAIT_MS = 6000;
const EMPTY: NutritionData = { entries: [], profile: null };

type FoodView =
  | { name: 'day' }
  | { name: 'food'; entry: FoodEntry | null; meal: Meal }
  | { name: 'goal' }
  | { name: 'weight' };

export default function Food({ onFormOpenChange }: { onFormOpenChange: (open: boolean) => void }) {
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

  if (!data) return <ActivityIndicator style={styles.loading} color={colors.accent} accessibilityLabel="Loading" />;
  const { entries, profile } = data;

  const change = (next: NutritionData) => {
    setData(next);
    cacheNutrition(next);
  };
  const close = () => setView({ name: 'day' });

  const storeFood = (food: FoodEntry) => {
    change({ profile, entries: [food, ...entries.filter((e) => e.id !== food.id)] });
    saveFood(food);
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
        <View style={styles.dateRow}>
          <GlassIconButton
            icon="chevron-left"
            accessibilityLabel="Previous day"
            disabled={date <= oldest}
            onPress={() => setPicked(addDays(date, -1))}
          />
          <DateLabel text={dayLabel(date, today)} />
          <GlassIconButton
            icon="chevron-right"
            accessibilityLabel="Next day"
            disabled={date >= today}
            onPress={() => {
              const next = addDays(date, 1);
              setPicked(next >= today ? null : next);
            }}
          />
        </View>

        <Summary entries={dayEntries} profile={profile} />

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

function DateLabel({ text }: { text: string }) {
  const { colors: palette } = useA11y();
  return (
    <Text style={[styles.date, { color: palette.text }]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

function Summary({ entries, profile }: { entries: FoodEntry[]; profile: NutritionProfile }) {
  const { colors: palette } = useA11y();
  const eaten = totals(entries);
  const left = profile.calorieGoal - eaten.calories;
  return (
    <GlassCard style={styles.card}>
      <View accessible style={styles.summaryBlock}>
        <Text style={[styles.big, { color: palette.text }]}>{eaten.calories}</Text>
        <Text style={[styles.detail, { color: palette.muted }]}>
          of {profile.calorieGoal} kcal · {left >= 0 ? `${left} left` : `${-left} over`}
        </Text>
      </View>
      <Bar value={eaten.calories} max={profile.calorieGoal} color={left >= 0 ? colors.actionBright : colors.warn} />
      <Text style={[styles.detail, { color: palette.muted }]}>
        Protein {eaten.protein} of {profile.proteinGoal} g
      </Text>
      <Bar value={eaten.protein} max={profile.proteinGoal} color={colors.accent} />
    </GlassCard>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <View style={styles.track} importantForAccessibility="no-hide-descendants">
      <View style={[styles.fill, { width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, backgroundColor: color }]} />
    </View>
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
        <View key={e.id} style={styles.foodRow}>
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
                    backgroundColor: d.calories > goal ? colors.warn : colors.actionBright,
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
  const [text, setText] = useState(String(profile.weightKg));
  const weightKg = toNumber(text);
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
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Field label="Weight (kg)" value={text} onChangeText={setText} keyboardType="decimal-pad" maxLength={5} autoFocus selectTextOnFocus />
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
  const { colors: palette } = useA11y();
  const [name, setName] = useState(entry?.name ?? '');
  const [calories, setCalories] = useState(entry ? String(entry.calories) : '');
  const [protein, setProtein] = useState(entry?.protein != null ? String(entry.protein) : '');
  const [meal, setMeal] = useState<Meal>(initialMeal);

  const build = (from: { name: string; calories: number; protein: number | null }) =>
    onSave({
      id: entry?.id ?? makeUuid(),
      createdAt: entry?.createdAt ?? new Date().toISOString(),
      eatenOn: date,
      meal,
      name: from.name,
      calories: from.calories,
      protein: from.protein,
    });

  const save = () => {
    const kcal = Math.round(toNumber(calories));
    const grams = protein.trim() === '' ? null : Math.round(toNumber(protein) * 10) / 10;
    if (!name.trim() || !inRange(kcal, [0, 10000]) || (grams !== null && !inRange(grams, [0, 500]))) {
      Alert.alert('Check the food', 'Enter a name and calories (0 to 10000). Protein is optional (0 to 500 g).');
      return;
    }
    build({ name: name.trim(), calories: kcal, protein: grams });
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.mealTitle, { color: palette.text }]} accessibilityRole="header">
        {entry ? 'Edit food' : 'Add food'} · {dayLabel(date)}
      </Text>
      <Choices label="Meal" options={MEALS} value={meal} onChange={setMeal} />
      <Field label="Food" value={name} onChangeText={setName} placeholder="e.g. Oats with milk" maxLength={80} />
      <Field label="Calories (kcal)" value={calories} onChangeText={setCalories} keyboardType="number-pad" maxLength={5} />
      <Field label="Protein (g), optional" value={protein} onChangeText={setProtein} keyboardType="decimal-pad" maxLength={5} />
      <View style={styles.actions}>
        <GlassButton label="Cancel" onPress={onCancel} style={styles.flex} />
        <GlassButton label="Save" icon="check" variant="primary" onPress={save} style={styles.flex} />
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
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  date: { flex: 1, textAlign: 'center', fontSize: 16, lineHeight: 22, fontFamily: fonts.extraBold },
  card: { padding: 16, gap: 10 },
  summaryBlock: { gap: 4 },
  big: { fontSize: 40, lineHeight: 48, fontFamily: fonts.black },
  detail: { fontSize: 13, lineHeight: 19, fontFamily: fonts.body },
  track: { height: 10, borderRadius: radii.pill, backgroundColor: glass.fillSubtle, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.pill },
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
    backgroundColor: glass.fillSubtle,
  },
  foodCopy: { paddingVertical: 10, gap: 4 },
  foodName: { fontSize: 15, lineHeight: 22, fontFamily: fonts.bodySemiBold },
  chart: { flexDirection: 'row', gap: 8 },
  column: { flex: 1, alignItems: 'center', gap: 6 },
  barArea: { height: 100, alignSelf: 'stretch', justifyContent: 'flex-end' },
  dayBar: { borderRadius: 6 },
  barValue: { fontSize: 12, lineHeight: 17, fontFamily: fonts.bodyMedium },
  actions: { flexDirection: 'row', gap: 10 },
  pressed: { opacity: 0.75 },
});
