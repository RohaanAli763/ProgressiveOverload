import type { WorkoutDay } from '../screens/Home';
import type { SetLog } from './progress';
import { activityByDate, historyRows, indexHistory, progressGroups, recentActivity } from './history';

const days: WorkoutDay[] = ['Push A', 'Push B'].map((name, i) => ({
  id: name, name, note: '', icon: 'fitness-center',
  muscleGroups: [{ id: 'g' + i, name: i ? 'Chest' : 'Pecs', exercises: [
    { id: 'ex-' + i, name: 'Press', prescription: '' },
    { id: 'new-' + i, name: 'Fly', prescription: '' },
  ] }],
}));

function log(exerciseId: string, day: number, weight: number, setNumber = 1): SetLog {
  return {
    id: [exerciseId, day, setNumber].join('-'), exerciseId, exerciseName: 'Press',
    weight, setNumber, setId: null, reps: 8, loggedAt: new Date(2026, 11, day, 12).toISOString(),
  };
}

test('activity separates routines and dates, orders sets and never counts a commit as an extra set', () => {
  const set = log('server', 2, 70);
  const index = indexHistory(days, [
    { ...log('ex-0', 2, 60, 2), id: 'pending-0' }, set, log('ex-1', 2, 65), log('server', 1, 50),
  ], { 'ex-0': 'server' });
  const feed = recentActivity(activityByDate(index, [{
    id: 'c1', exercise_id: 'server', weight: 70, reps: 8, exercises: null, logged_at: set.loggedAt,
  }]));
  expect(feed.map(([day]) => day)).toEqual(['2026-12-02', '2026-12-01']);
  const today = feed[0][1].routines;
  expect([...today.keys()]).toEqual(['Push A', 'Push B']);
  expect(today.get('Push A')?.exercises.get('server')).toMatchObject({
    name: 'Press', pending: true, sets: [{ setNumber: 1, weight: 70 }, { setNumber: 2, weight: 60 }],
  });
});

test('older commits remain visible and the feed stops at seven local days', () => {
  const index = indexHistory(days, Array.from({ length: 8 }, (_, i) => log('ex-1', i + 1, 40)), {});
  const feed = recentActivity(activityByDate(index, [{
    id: 'old', exercise_id: 'ex-0', weight: 60, reps: 9, exercises: null, logged_at: log('ex-0', 9, 60).loggedAt,
  }]));
  expect(feed).toHaveLength(7);
  expect(feed[0][1].routines.get('Push A')?.exercises.get('ex-0')?.sets).toEqual([
    { id: 'old', setNumber: null, weight: 60, reps: 9 },
  ]);
});

test('progress keeps empty groups, ranks across routines and searches unlogged exercises', () => {
  const index = indexHistory(days, [
    log('ex-0', 1, 70), log('ex-0', 2, 71), log('ex-1', 1, 40), log('ex-1', 2, 55),
  ], {});
  const rows = historyRows(index);
  const heavy = new Map(progressGroups(index, rows, '', 'best'));
  expect(heavy.size).toBe(14);
  expect(heavy.get('Abs')).toEqual([]);
  expect(heavy.get('Chest')?.map(r => r.exerciseId)).toEqual(['ex-0', 'ex-1', 'new-0', 'new-1']);
  const improved = progressGroups(index, rows, 'press', 'improved');
  expect(improved).toHaveLength(1);
  expect(improved[0][1].map(r => r.exerciseId)).toEqual(['ex-1', 'ex-0']);
  expect(progressGroups(index, rows, 'FLY', 'best')[0][1]).toHaveLength(2);
});

test('keeps unlinked logs accessible without matching them by name', () => {
  const index = indexHistory(days, [log('deleted', 1, 20)], {});
  const groups = new Map(progressGroups(index, historyRows(index), '', 'best'));
  expect(groups.get('Other exercises')?.[0].exerciseId).toBe('deleted');
  expect(recentActivity(activityByDate(index, []))[0][1].routines.get('unassigned')?.name).toBe('Routine unavailable');
});

test('a single session has no improvement to rank, even against a decrease', () => {
  const index = indexHistory(days, [log('ex-1', 2, 60), log('ex-0', 1, 55), log('ex-0', 2, 50)], {});
  const groups = new Map(progressGroups(index, historyRows(index), '', 'improved'));
  expect(groups.get('Chest')?.map(row => row.sessions)).toEqual([2, 1, 0, 0]);
});

test('one exercise commit shows every changed set and skips unchanged and new sets', () => {
  const sets = [22, 18, 20, 24, 16, 20].flatMap((weight, i) => {
    const setId = 'set-' + i;
    return [
      { ...log('ex-0', 2, weight, i + 1), setId, reps: [8, 8, 10, 6, 7, 8][i] },
      { ...log('ex-0', 1, 20, i + 1), setId },
    ];
  });
  sets.push({ ...log('ex-0', 2, 15, 7), setId: 'added' });
  const map = activityByDate(indexHistory(days, sets, {}), [{
    id: 'one', exercise_id: 'ex-0', set_id: 'set-0', weight: 22, reps: 8,
    logged_at: sets[0].loggedAt, exercises: null,
  }]);
  const exercise = map.get('2026-12-02')!.routines.get('Push A')!.exercises.get('ex-0')!;
  expect(exercise.committed).toBe(true);
  expect(exercise.sets.map(set => set.change)).toEqual([
    { weight: 2, reps: 0 }, { weight: -2, reps: 0 }, { weight: 0, reps: 2 },
    { weight: 4, reps: -2 }, { weight: -4, reps: -1 }, undefined, undefined,
  ]);
});

test('uses corrected daily values and the last logged day for each resolved set ID', () => {
  const current = { ...log('ex-0', 3, 70, 2), setId: 'local' };
  const index = indexHistory(days, [
    current, { ...log('ex-0', 1, 60, 2), setId: 'second' },
    { ...log('ex-0', 2, 90), setId: 'first' },
    { ...log('ex-0', 3, 70), setId: 'first' },
  ], { local: 'second' });
  const map = activityByDate(index, [{
    id: 'change', exercise_id: 'ex-0', set_id: 'second', weight: 65, reps: 6,
    logged_at: current.loggedAt, exercises: null,
  }]);
  const exercise = map.get('2026-12-03')!.routines.get('Push A')!.exercises.get('ex-0')!;
  expect(exercise.committed).toBe(true);
  expect(exercise.sets).toHaveLength(2);
  expect(exercise.sets[0].change).toEqual({ weight: -20, reps: 0 });
  expect(exercise.sets[1].change).toEqual({ weight: 10, reps: 0 });
  expect(exercise.sets[1].weight).toBe(70);
  expect(index.sets[0]).not.toHaveProperty('change');
});

test('offline commits can mark a set without guessing direction or duplicating it', () => {
  const current = { ...log('ex-1', 2, 40), id: 'pending-1', setId: 's' };
  const index = indexHistory(days, [current], {});
  const commit = {
    id: 'c', exercise_id: 'ex-1', weight: 40, reps: 8, exercises: null, logged_at: current.loggedAt,
  };
  const exercise = activityByDate(index, [{ ...commit, pending: true, set_id: 's' }])
    .get('2026-12-02')!.routines.get('Push B')!.exercises.get('ex-1')!;
  expect(exercise.sets).toHaveLength(1);
  expect(exercise.committed).toBe(true);
  expect(exercise.sets[0].change).toBeUndefined();
  const legacy = activityByDate(index, [commit]).get('2026-12-02')!.routines.get('Push B')!.exercises.get('ex-1')!;
  expect(legacy.committed).toBe(true);
  expect(legacy.sets[0].change).toBeUndefined();
});

test('calendar includes older set-only days beyond the feed and keeps their sets in order', () => {
  const byDate = activityByDate(indexHistory(days, [
    ...Array.from({ length: 8 }, (_, i) => log('ex-1', i + 2, 45)),
    log('ex-0', 1, 65, 2), log('ex-0', 1, 70, 1), log('ex-1', 1, 40),
  ], {}), []);
  expect(recentActivity(byDate).some(([key]) => key === '2026-12-01')).toBe(false);
  const routines = byDate.get('2026-12-01')?.routines;
  expect(routines?.size).toBe(2);
  expect(routines?.get('Push A')?.exercises.get('ex-0')?.sets).toMatchObject([
    { setNumber: 1, weight: 70, reps: 8 }, { setNumber: 2, weight: 65, reps: 8 },
  ]);
  expect(byDate.has('2026-12-10')).toBe(false);
});
