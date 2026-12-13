import type { WorkoutDay } from '../screens/Home';
import type { SetLog } from './progress';
import { buildStatusProgress } from './statusProgress';

function routine(name: string, group: string, id: string, exerciseName = 'My press'): WorkoutDay {
  return {
    id: name, name, note: '', icon: 'fitness-center',
    muscleGroups: [{ id: group, name: group, exercises: [{ id, name: exerciseName, prescription: '' }] }],
  };
}

function log(exerciseId: string, day: number, weight: number | null, reps: number): SetLog {
  return {
    id: `${exerciseId}-${day}-${weight}-${reps}`, exerciseId, exerciseName: null,
    setId: null, setNumber: 1, weight, reps, loggedAt: new Date(2026, 11, day, 12).toISOString(),
  };
}

test('charts use actual daily top weights and keep identical custom names in separate routines', () => {
  const { progress } = buildStatusProgress([
    routine('Push A', ' Pecs ', 'ex-local'),
    routine('Push B', 'Chest', 'press-b'),
  ], [
    log('press-a', 7, 45, 10), log('press-a', 7, 50, 5), log('press-a', 9, 55, 6),
    log('press-b', 8, 30, 8),
  ], { 'ex-local': 'press-a' }, 'ready');

  expect(progress.chest.status).toBe('on-track');
  expect(progress.chest.charts).toMatchObject([
    { id: 'ex-local', exercise: 'My press', routine: 'Push A', unit: 'kg', points: [
      { label: 'Dec 7', value: 50 }, { label: 'Dec 9', value: 55 },
    ] },
    { id: 'press-b', exercise: 'My press', routine: 'Push B', points: [{ label: 'Dec 8', value: 30 }] },
  ]);
  expect(progress.chest.charts[0].goal).toBeUndefined();
});

test('bodyweight history charts the highest reps and does not assign a legacy Core group to either muscle', () => {
  const { progress, unmappedGroups } = buildStatusProgress([
    routine('Abs routine', 'Abs', 'situps', 'Unweighted sit-ups'),
    routine('Old routine', 'Core', 'other'),
    routine('New routine', 'Obliques', 'side-bends'),
  ], [log('situps', 8, null, 12), log('situps', 8, 0, 15), log('situps', 9, 0, 20), log('other', 8, 40, 8)], {}, 'ready');

  expect(progress.abs.status).toBe('on-track');
  expect(progress.abs.charts[0]).toMatchObject({
    exercise: 'Unweighted sit-ups', unit: 'reps',
    points: [{ label: 'Dec 8', value: 15 }, { label: 'Dec 9', value: 20 }],
  });
  expect(progress.obliques.status).toBe('unlogged');
  expect(progress.chest.status).toBe('untargeted');
  expect(unmappedGroups).toEqual(['Core']);
});

test('only comparable sessions count, with red reserved for a majority of declines', () => {
  const days = ['a', 'b', 'c'].map(id => routine(id, 'Chest', id));
  const logs = [log('a', 1, 50, 5), log('a', 1, 40, 6)];
  const status = () => buildStatusProgress(days, logs, {}, 'ready').progress.chest.status;
  expect(status()).toBe('logged');
  logs.push(log('a', 2, 45, 5));
  expect(status()).toBe('below-goal');
  logs.push(log('b', 1, 20, 5), log('b', 2, 20, 5));
  expect(status()).toBe('on-track');
  logs.push(log('c', 1, null, 12), log('c', 2, null, 10));
  expect(status()).toBe('below-goal');
});

test('missing history is distinguished from an empty, successful read', () => {
  const days = [routine('Push', 'Chest', 'press')];
  expect(buildStatusProgress(days, [], {}, 'loading').progress.chest.status).toBe('loading');
  expect(buildStatusProgress(days, [], {}, 'unavailable').progress.chest.status).toBe('unavailable');
  expect(buildStatusProgress(days, [], {}, 'ready').progress.chest.status).toBe('unlogged');
});
