import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useA11y } from '../accessibility/A11yContext';
import { Choices, Field, toNumber } from '../components/food/Fields';
import { GlassButton, GlassCard } from '../components/ui/Glass';
import {
  ACTIVITIES,
  ADULT_AGE,
  ageFrom,
  calculateGoals,
  GOALS,
  inRange,
  LIMITS,
  type Activity,
  type BodyStats,
  type GoalKind,
  type NutritionProfile,
  type Sex,
} from '../lib/nutrition';
import { fonts, TAB_SCREEN_BOTTOM_PADDING } from '../theme/glass';

const SEXES = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
] as const;

// The goal calculator. The result is an estimate, so both numbers can be typed over.
export default function GoalSetup({
  profile,
  onSave,
  onCancel,
}: {
  profile: NutritionProfile | null;
  onSave: (profile: NutritionProfile) => void;
  onCancel: () => void;
}) {
  const { colors: palette } = useA11y();
  const [sex, setSex] = useState<Sex>(profile?.sex ?? 'male');
  const [age, setAge] = useState(profile ? String(ageFrom(profile.birthYear)) : '');
  const [height, setHeight] = useState(profile ? String(profile.heightCm) : '');
  const [weight, setWeight] = useState(profile ? String(profile.weightKg) : '');
  const [activity, setActivity] = useState<Activity>(profile?.activity ?? 'moderate');
  const [goal, setGoal] = useState<GoalKind>(profile?.goal ?? 'maintain');
  // null = follow the calculator; text = the user's own number.
  const [ownCalories, setOwnCalories] = useState<string | null>(() =>
    profile && profile.calorieGoal !== calculateGoals(profile).calories ? String(profile.calorieGoal) : null
  );
  const [ownProtein, setOwnProtein] = useState<string | null>(() =>
    profile && profile.proteinGoal !== calculateGoals(profile).protein ? String(profile.proteinGoal) : null
  );

  const years = Math.round(toNumber(age));
  const minor = inRange(years, LIMITS.age) && years < ADULT_AGE;
  const valid =
    inRange(years, LIMITS.age) && inRange(toNumber(height), LIMITS.heightCm) && inRange(toNumber(weight), LIMITS.weightKg);
  const stats: BodyStats | null = valid
    ? {
        sex,
        birthYear: new Date().getFullYear() - years,
        heightCm: toNumber(height),
        weightKg: toNumber(weight),
        activity,
        goal: minor && goal === 'lose' ? 'maintain' : goal,
      }
    : null;
  const calculated = stats ? calculateGoals(stats) : null;
  const calorieText = ownCalories ?? (calculated ? String(calculated.calories) : '');
  const proteinText = ownProtein ?? (calculated ? String(calculated.protein) : '');

  const save = () => {
    if (!stats) {
      Alert.alert(
        'Check your details',
        `Age ${LIMITS.age[0]} to ${LIMITS.age[1]}, height ${LIMITS.heightCm[0]} to ${LIMITS.heightCm[1]} cm, weight ${LIMITS.weightKg[0]} to ${LIMITS.weightKg[1]} kg.`
      );
      return;
    }
    const calorieGoal = Math.round(toNumber(calorieText));
    const proteinGoal = Math.round(toNumber(proteinText));
    if (!inRange(calorieGoal, [800, 10000]) || !inRange(proteinGoal, [0, 500])) {
      Alert.alert('Check your goal', 'Calories 800 to 10000, protein 0 to 500 g.');
      return;
    }
    onSave({ ...stats, calorieGoal, proteinGoal });
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <Choices label="Sex" options={SEXES} value={sex} onChange={setSex} />
      <Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} />
      <Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" maxLength={5} />
      <Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" maxLength={5} />
      <Choices label="Activity, including your workouts" options={ACTIVITIES} value={activity} onChange={setActivity} column />
      <Choices
        label="Goal"
        options={minor ? GOALS.filter((g) => g.key !== 'lose') : GOALS}
        value={stats?.goal ?? goal}
        onChange={setGoal}
      />

      <GlassCard style={styles.result}>
        <Text style={[styles.resultTitle, { color: palette.text }]}>Your daily goal</Text>
        <Text style={[styles.help, { color: palette.muted }]}>
          {calculated
            ? 'An estimate from your details. Type over a number to use your own.'
            : 'Fill in age, height and weight to calculate it.'}
        </Text>
        <Field label="Calories (kcal)" value={calorieText} onChangeText={setOwnCalories} keyboardType="number-pad" maxLength={5} />
        <Field label="Protein (g)" value={proteinText} onChangeText={setOwnProtein} keyboardType="number-pad" maxLength={3} />
        {(ownCalories !== null || ownProtein !== null) && calculated && (
          <GlassButton
            label="Use calculated"
            icon="calculate"
            onPress={() => {
              setOwnCalories(null);
              setOwnProtein(null);
            }}
          />
        )}
      </GlassCard>

      <View style={styles.actions}>
        <GlassButton label="Cancel" onPress={onCancel} style={styles.flex} />
        <GlassButton label="Save goal" icon="check" variant="primary" onPress={save} style={styles.flex} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 18, paddingBottom: TAB_SCREEN_BOTTOM_PADDING },
  result: { padding: 16, gap: 12 },
  resultTitle: { fontSize: 16, lineHeight: 22, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
  help: { fontSize: 13, lineHeight: 19, fontFamily: fonts.body },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
