import { buildNotificationPalette, buildNotificationState, exerciseLines } from './workoutNotification';
import { doneKey, type DoneSet } from './session';
import type { WorkoutDay } from '../screens/Home';
import { highContrastPalette, themes } from '../theme/tokens';

describe('buildNotificationPalette', () => {
  it('uses Apex on the lock screen and a lighter Apex accent on the Dynamic Island', () => {
    expect(buildNotificationPalette(themes.apex)).toEqual({
      surface: 0xffffff,
      text: 0x171922,
      muted: 0x525969,
      accent: 0xc21433,
      islandAccent: 0xffa4ae,
    });
  });

  it.each([
    ['Volt', themes.volt, 0xc1fc57],
    ['Dusk', themes.dusk, 0xffab8f],
    ['high contrast', highContrastPalette, 0x79c0ff],
  ] as const)('preserves the %s accent on both surfaces', (_, theme, accent) => {
    expect(buildNotificationPalette(theme)).toMatchObject({ accent, islandAccent: accent });
  });
});

const ex = (id: string, name: string) => ({ id, name, prescription: '' });
const day: WorkoutDay = {
  id: 'd1',
  name: 'Push day',
  note: '',
  icon: 'fitness-center',
  muscleGroups: [
    { id: 'g1', name: 'Chest', exercises: [ex('e1', 'Bench press'), ex('e2', 'Incline press')] },
    { id: 'g2', name: 'Arms', exercises: [ex('e3', 'Dips'), ex('e4', 'Empty one')] },
  ],
};
const setsMap = {
  e1: [{ setNumber: 1 }, { setNumber: 2 }],
  e2: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }],
  e3: [{ setNumber: 1 }],
  e4: [],
};
const done = (exerciseId: string, setNumber: number): [string, DoneSet] => [
  doneKey(exerciseId, setNumber),
  { exerciseId, weight: 50, reps: 8, beforeWeight: null, beforeReps: null },
];

describe('buildNotificationState', () => {
  it('is null without a session', () => {
    expect(buildNotificationState(day, setsMap, {}, null, null, 90)).toBeNull();
  });

  it('counts done sets per exercise and skips exercises with no sets', () => {
    const doneSets = Object.fromEntries([done('e1', 1), done('e1', 2), done('e2', 1)]);
    const state = buildNotificationState(day, setsMap, doneSets, { startedAt: 1000 }, null, 90)!;
    expect(state.exercises).toEqual([
      { name: 'Bench press', done: 2, total: 2 },
      { name: 'Incline press', done: 1, total: 3 },
      { name: 'Dips', done: 0, total: 1 },
    ]);
    expect(state.doneSets).toBe(3);
    expect(state.totalSets).toBe(6);
    expect(state.title).toBe('Push day');
    expect(state.startedAt).toBe(1000);
  });

  it('points at the first unfinished exercise', () => {
    const doneSets = Object.fromEntries([done('e1', 1), done('e1', 2)]);
    expect(buildNotificationState(day, setsMap, doneSets, { startedAt: 0 }, null, 90)!.current).toBe('Incline press');
  });

  it('has no current exercise when everything is done', () => {
    const doneSets = Object.fromEntries([done('e1', 1), done('e1', 2), done('e2', 1), done('e2', 2), done('e2', 3), done('e3', 1)]);
    expect(buildNotificationState(day, setsMap, doneSets, { startedAt: 0 }, null, 90)!.current).toBeNull();
  });

  it('passes the rest state through', () => {
    const rest = { endAt: 5000, total: 90 };
    const state = buildNotificationState(day, setsMap, {}, { startedAt: 0 }, rest, 105)!;
    expect(state.rest).toEqual(rest);
    expect(state.restDuration).toBe(105);
  });
});

describe('exerciseLines', () => {
  const list = [
    { name: 'A', done: 2, total: 2 },
    { name: 'B', done: 1, total: 3 },
    { name: 'C', done: 0, total: 3 },
  ];

  it('marks done, current and to do', () => {
    expect(exerciseLines(list, 'B')).toEqual(['✓ A  2/2', '▸ B  1/3', '• C  0/3']);
  });

  it('adds a "+N more" line past the limit', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ name: `E${i}`, done: 0, total: 3 }));
    const lines = exerciseLines(many, 'E0', 6);
    expect(lines).toHaveLength(6);
    expect(lines[5]).toBe('+4 more');
  });
});
