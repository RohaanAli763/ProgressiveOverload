import React, { useEffect, useState } from 'react';
import { Alert, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useA11y } from '../accessibility/A11yContext';
import { HeightFields, WeightFields } from '../components/food/BodyFields';
import { Choices, Field, toNumber } from '../components/food/Fields';
import { GlassButton, GlassCard } from '../components/ui/Glass';
import LightRing from '../components/ui/LightRing';
import Popup from '../components/ui/Popup';
import {
  ACTIVITIES,
  ADULT_AGE,
  ageFrom,
  calculateGoals,
  GOALS,
  inRange,
  LIMITS,
  maintenanceCalories,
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

// The goal calculator: Calculate opens a popup with the daily goal.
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
  const [showGoal, setShowGoal] = useState(false);
  const [calculating, setCalculating] = useState(false);

  // The sum is instant; the short spinner makes it clear the button did something.
  useEffect(() => {
    if (!calculating) return;
    const timer = setTimeout(() => {
      setCalculating(false);
      setShowGoal(true);
    }, 700);
    return () => clearTimeout(timer);
  }, [calculating]);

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
  const maintenance = stats ? maintenanceCalories(stats) : 0;
  const extra = calculated ? calculated.calories - maintenance : 0;
  const message =
    extra === 0
      ? 'You need to eat around your maintenance calories to stay at your weight.'
      : `You need to eat around ${Math.abs(extra)} calories ${extra > 0 ? 'more' : 'less'} than your maintenance.`;

  const calculate = () => {
    if (!stats) {
      Alert.alert(
        'Check your details',
        `Age ${LIMITS.age[0]} to ${LIMITS.age[1]}, height ${LIMITS.heightCm[0]} to ${LIMITS.heightCm[1]} cm, weight ${LIMITS.weightKg[0]} to ${LIMITS.weightKg[1]} kg.`
      );
      return;
    }
    Keyboard.dismiss();
    setCalculating(true);
  };

  const save = () => {
    if (!stats || !calculated) return;
    onSave({ ...stats, calorieGoal: calculated.calories, proteinGoal: calculated.protein });
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <View style={styles.actions}>
        <View style={styles.flex}>
          <Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} />
        </View>
        <View style={styles.sex}>
          <Choices label="Sex" options={SEXES} value={sex} onChange={setSex} split />
        </View>
      </View>
      <WeightFields kg={weight} onChange={setWeight} />
      <HeightFields cm={height} onChange={setHeight} />
      <Choices label="Activity, including your workouts" options={ACTIVITIES} value={activity} onChange={setActivity} column />
      <Choices
        label="Goal"
        options={minor ? GOALS.filter((g) => g.key !== 'lose') : GOALS}
        value={stats?.goal ?? goal}
        onChange={setGoal}
      />

      <View style={styles.actions}>
        <GlassButton label="Cancel" onPress={onCancel} style={styles.flex} />
        <GlassButton label="Calculate" icon="calculate" variant="primary" onPress={calculate} loading={calculating} style={styles.flex} />
      </View>

      {showGoal && calculated && (
        <Popup confetti onClose={() => setShowGoal(false)}>
          <View style={styles.heading}>
            <Text style={[styles.title, { color: palette.text }]} accessibilityRole="header">
              Your daily goal
            </Text>
            <Text style={[styles.help, { color: palette.muted }]}>
              An estimate from your details.
            </Text>
          </View>
          <GlassCard style={styles.goal}>
            <Text style={[styles.label, { color: palette.muted }]}>Goal calories</Text>
            <Text style={[styles.value, { color: palette.accent }]}>{calculated.calories} kcal</Text>
            <Text style={[styles.protein, { color: palette.text }]}>{calculated.protein} g protein</Text>
            <Text style={[styles.help, { color: palette.muted }]}>Maintenance: {maintenance} kcal</Text>
            <LightRing />
          </GlassCard>
          <Text style={[styles.message, { color: palette.text }]}>{message}</Text>
          <View style={styles.actions}>
            <GlassButton label="Back" onPress={() => setShowGoal(false)} style={styles.flex} />
            <GlassButton label="Save goal" icon="check" variant="primary" onPress={save} style={styles.flex} />
          </View>
        </Popup>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 18, paddingBottom: TAB_SCREEN_BOTTOM_PADDING },
  heading: { gap: 6 },
  title: { fontSize: 20, lineHeight: 29, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.8 },
  goal: { padding: 18, gap: 6, alignItems: 'center' },
  label: { fontSize: 12, lineHeight: 17, fontFamily: fonts.extraBold, letterSpacing: 1.2, textTransform: 'uppercase' },
  value: { fontSize: 38, lineHeight: 48, fontFamily: fonts.black },
  protein: { fontSize: 24, lineHeight: 34, fontFamily: fonts.extraBold },
  message: { fontSize: 15, lineHeight: 22, fontFamily: fonts.bodyMedium, textAlign: 'center' },
  help: { fontSize: 13, lineHeight: 19, fontFamily: fonts.body },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  sex: { flex: 1.6 },
});
