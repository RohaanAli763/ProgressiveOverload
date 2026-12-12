import {
  addDays,
  calculateGoals,
  dateKey,
  lastSevenDays,
  mealForHour,
  recentFoods,
  totals,
  type BodyStats,
  type FoodEntry,
} from './nutrition';

const NOW = new Date(2026, 11, 12);
const man: BodyStats = { sex: 'male', birthYear: 2005, heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'maintain' };

const food = (name: string, eatenOn: string, calories: number, protein: number | null = null): FoodEntry => ({
  id: `${name}-${eatenOn}`,
  eatenOn,
  meal: 'lunch',
  name,
  calories,
  protein,
  createdAt: `${eatenOn}T12:00:00.000Z`,
});

describe('calculateGoals', () => {
  it('uses Mifflin-St Jeor with the activity factor', () => {
    expect(calculateGoals(man, NOW)).toEqual({ calories: 2700, protein: 135 });
  });

  it('adds 10% to build and takes 15% off to lose, with more protein', () => {
    expect(calculateGoals({ ...man, goal: 'build' }, NOW).calories).toBe(2970);
    expect(calculateGoals({ ...man, goal: 'lose' }, NOW)).toEqual({ calories: 2300, protein: 150 });
  });

  it('uses the female constant', () => {
    expect(calculateGoals({ ...man, sex: 'female' }, NOW).calories).toBe(2450);
  });

  it('never goes under the minimum', () => {
    const small: BodyStats = { sex: 'female', birthYear: 1950, heightCm: 145, weightKg: 40, activity: 'sedentary', goal: 'lose' };
    expect(calculateGoals(small, NOW).calories).toBe(1200);
    expect(calculateGoals({ ...small, sex: 'male' }, NOW).calories).toBe(1500);
  });

  it('gives no fat loss under 18', () => {
    const teen = { ...man, birthYear: 2011 };
    expect(calculateGoals({ ...teen, goal: 'lose' }, NOW)).toEqual(calculateGoals(teen, NOW));
  });
});

describe('days and totals', () => {
  it('formats and shifts local dates', () => {
    expect(dateKey(NOW)).toBe('2026-12-12');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('sums calories and protein, counting missing protein as none', () => {
    expect(totals([food('a', '2026-12-12', 300, 20.4), food('b', '2026-12-12', 200)])).toEqual({
      calories: 500,
      protein: 20,
    });
  });

  it('gives seven days ending on the chosen one', () => {
    const week = lastSevenDays([food('a', '2026-12-12', 300), food('b', '2026-12-06', 100), food('c', '2026-12-05', 900)], '2026-12-12');
    expect(week.map((d) => d.calories)).toEqual([100, 0, 0, 0, 0, 0, 300]);
  });

  it('lists recent foods once each, newest first', () => {
    const list = recentFoods([food('Eggs', '2026-12-10', 140), food('Oats', '2026-12-11', 300), food('eggs ', '2026-12-12', 210)]);
    expect(list.map((e) => e.calories)).toEqual([210, 300]);
  });

  it('picks a meal from the time of day', () => {
    expect([8, 13, 19, 23].map(mealForHour)).toEqual(['breakfast', 'lunch', 'dinner', 'snacks']);
  });
});
