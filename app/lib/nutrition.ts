// Calorie and protein tracking: the goal calculator and the day/week maths. Pure, so it can be
// unit-tested. Separate from the workout data.

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export type Sex = 'male' | 'female';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'very' | 'extra';
export type GoalKind = 'lose' | 'maintain' | 'build';

export type FoodEntry = {
  id: string; // UUID made on the phone, so a retried save hits the same row
  eatenOn: string; // local date, YYYY-MM-DD
  meal: Meal;
  name: string;
  calories: number;
  protein: number | null;
  createdAt: string;
};

export type BodyStats = {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: GoalKind;
};

export type NutritionProfile = BodyStats & { calorieGoal: number; proteinGoal: number };

export const MEALS: { key: Meal; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
];

export const ACTIVITIES: { key: Activity; label: string; hint: string; factor: number }[] = [
  { key: 'sedentary', label: 'Sedentary', hint: 'Little or no exercise', factor: 1.2 },
  { key: 'light', label: 'Light', hint: '1 to 3 days a week', factor: 1.375 },
  { key: 'moderate', label: 'Moderate', hint: '3 to 5 days a week', factor: 1.55 },
  { key: 'very', label: 'Very active', hint: '6 to 7 days a week', factor: 1.725 },
  { key: 'extra', label: 'Extra active', hint: 'Hard training plus a physical job', factor: 1.9 },
];

export const GOALS: { key: GoalKind; label: string; factor: number }[] = [
  { key: 'lose', label: 'Lose fat', factor: 0.85 },
  { key: 'maintain', label: 'Maintain', factor: 1 },
  { key: 'build', label: 'Build muscle', factor: 1.1 },
];

export const LIMITS = {
  age: [13, 100],
  heightCm: [100, 250],
  weightKg: [30, 300],
  foodCalories: [0, 10000],
  foodProtein: [0, 500],
} as const;

export const ADULT_AGE = 18;
const MIN_CALORIES: Record<Sex, number> = { male: 1500, female: 1200 };

export const inRange = (value: number, [min, max]: readonly [number, number]) =>
  Number.isFinite(value) && value >= min && value <= max;

export const ageFrom = (birthYear: number, now: Date = new Date()) => now.getFullYear() - birthYear;

// Mifflin-St Jeor resting calories x activity: what keeps the weight where it is.
function burned(stats: BodyStats, now: Date): number {
  const age = ageFrom(stats.birthYear, now);
  const resting = 10 * stats.weightKg + 6.25 * stats.heightCm - 5 * age + (stats.sex === 'male' ? 5 : -161);
  return resting * ACTIVITIES.find((a) => a.key === stats.activity)!.factor;
}

export const maintenanceCalories = (stats: BodyStats, now: Date = new Date()) => Math.round(burned(stats, now) / 10) * 10;

// Maintenance adjusted for the goal. Under 18 there is no fat
// loss option (the formula is for adults), so it falls back to maintaining.
export function calculateGoals(stats: BodyStats, now: Date = new Date()): { calories: number; protein: number } {
  const age = ageFrom(stats.birthYear, now);
  const goal = stats.goal === 'lose' && age < ADULT_AGE ? 'maintain' : stats.goal;
  const change = GOALS.find((g) => g.key === goal)!.factor;
  const calories = Math.round((burned(stats, now) * change) / 10) * 10;
  return {
    calories: Math.max(calories, MIN_CALORIES[stats.sex]),
    protein: Math.round(stats.weightKg * (goal === 'lose' ? 2 : 1.8)),
  };
}

// Weight and height are stored in kg and cm; these are for showing and entering the other units.
const LB_PER_KG = 2.20462;
const CM_PER_INCH = 2.54;
const round1 = (n: number) => Math.round(n * 10) / 10;

export const lbFromKg = (kg: number) => Math.round(kg * LB_PER_KG);
export const kgFromLb = (lb: number) => round1(lb / LB_PER_KG);
export const cmFromFeet = (feet: number, inches: number) => round1((feet * 12 + inches) * CM_PER_INCH);
export function feetFromCm(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

const pad = (n: number) => String(n).padStart(2, '0');

export const dateKey = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon, so daylight saving changes can't shift the date
};

export function addDays(key: string, days: number): string {
  const d = fromKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

// How far back food can be browsed (and how much is kept on the phone).
export const HISTORY_DAYS = 60;
export const historyStart = () => addDays(dateKey(), 1 - HISTORY_DAYS);

export function dayLabel(key: string, today: string = dateKey()): string {
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  return fromKey(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export const weekdayLetter = (key: string) => fromKey(key).toLocaleDateString(undefined, { weekday: 'narrow' });

export function mealForHour(hour: number): Meal {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 22) return 'dinner';
  return 'snacks';
}

export function totals(entries: FoodEntry[]): { calories: number; protein: number } {
  const sum = entries.reduce(
    (t, e) => ({ calories: t.calories + e.calories, protein: t.protein + (e.protein ?? 0) }),
    { calories: 0, protein: 0 }
  );
  return { calories: sum.calories, protein: Math.round(sum.protein) };
}

// Foods eaten before, newest first, one per name, for one-tap re-adding.
export function recentFoods(entries: FoodEntry[], limit = 8): FoodEntry[] {
  const seen = new Set<string>();
  const out: FoodEntry[] = [];
  for (const e of [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = e.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
    if (out.length === limit) break;
  }
  return out;
}

// Calories per day for the 7 days ending on `end`, oldest first.
export function lastSevenDays(entries: FoodEntry[], end: string): { date: string; calories: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(end, i - 6);
    return { date, calories: totals(entries.filter((e) => e.eatenOn === date)).calories };
  });
}
