import {
  applyPendingToDays,
  assignIds,
  dependentsOf,
  describeQueue,
  enqueueDeleteDay,
  enqueueSaveDay,
  makeUuid,
  mergePendingLogs,
  parseQueue,
  pendingLogs,
  predictedCommits,
  recordFailure,
  type QueuedSaveDay,
  type QueuedWrite,
} from './offlineQueue';
import type { ExerciseSet, WorkoutDay } from '../screens/Home';

// Routines (create/edit/delete) in the offline queue. Set-level tests are in offlineQueue.test.ts.

const T = '2026-11-28T18:00:00.000Z';
const set = (id: string, setNumber: number, weight: number, reps: number): ExerciseSet => ({
  id,
  exerciseId: 'ex1',
  setNumber,
  weight,
  reps,
  previous: null,
});
const routine = (id: string, exIds: string[], name = 'Push'): WorkoutDay => ({
  id,
  name,
  note: '',
  icon: 'fitness-center',
  muscleGroups: [
    {
      id: id === 'wd-1' ? 'mg-1' : 'mg-real',
      name: 'Chest',
      exercises: exIds.map((ex) => ({ id: ex, name: `Ex ${ex}`, prescription: '', sets: [set('s-' + ex, 1, 50, 5)] })),
    },
  ],
});
const upOn = (qid: string, exerciseId: string, s: ExerciseSet): QueuedWrite => ({
  kind: 'upsertSet',
  id: qid,
  exerciseId,
  set: s,
  log: null,
  createdAt: T,
});

describe('enqueueSaveDay', () => {
  it('queues a new routine without its sets', () => {
    const q = enqueueSaveDay([], { id: 'q1', day: routine('wd-1', ['ex-a']), createdAt: T });
    expect(q).toHaveLength(1);
    const saved = q[0] as QueuedSaveDay;
    expect(saved.kind).toBe('saveDay');
    expect(saved.day.muscleGroups[0].exercises[0].sets).toBeUndefined();
  });

  it('folds an edit into the waiting create, keeping its place', () => {
    let q = enqueueSaveDay([], { id: 'q1', day: routine('wd-1', ['ex-a']), createdAt: T });
    q = [...q, upOn('q2', 'ex-a', set('new-x', 1, 60, 5))];
    q = enqueueSaveDay(q, { id: 'q3', day: routine('wd-1', ['ex-a', 'ex-b'], 'Push A'), createdAt: T });
    expect(q.map((w) => w.id)).toEqual(['q1', 'q2']);
    expect((q[0] as QueuedSaveDay).day.name).toBe('Push A');
  });

  it('appends after an in-flight save of the same routine', () => {
    const q0 = enqueueSaveDay([], { id: 'q1', day: routine('wd-1', ['ex-a']), createdAt: T });
    const q = enqueueSaveDay(q0, { id: 'q2', day: routine('wd-1', ['ex-a'], 'B'), createdAt: T }, 'q1');
    expect(q.map((w) => w.id)).toEqual(['q1', 'q2']);
  });

  it('drops queued set saves for exercises the edit removed', () => {
    const before = routine('d-real', ['e1', 'e2']);
    const q0: QueuedWrite[] = [upOn('q1', 'e1', set('s1', 1, 60, 5)), upOn('q2', 'e2', set('s2', 1, 60, 5))];
    const q = enqueueSaveDay(q0, { id: 'q3', day: routine('d-real', ['e1']), createdAt: T }, undefined, before);
    expect(q.map((w) => w.id)).toEqual(['q1', 'q3']);
  });
});

describe('enqueueDeleteDay', () => {
  it('drops everything for a routine that never reached the server', () => {
    const day = routine('wd-1', ['ex-a']);
    let q = enqueueSaveDay([], { id: 'q1', day, createdAt: T });
    q = [...q, upOn('q2', 'ex-a', set('new-x', 1, 60, 5))];
    expect(enqueueDeleteDay(q, { id: 'q3', day, createdAt: T })).toEqual([]);
  });

  it('queues a server delete for a synced routine and drops its set saves', () => {
    const day = routine('d-real', ['e1']);
    const q = enqueueDeleteDay([upOn('q1', 'e1', set('s1', 1, 60, 5))], { id: 'q2', day, createdAt: T });
    expect(q).toEqual([{ id: 'q2', kind: 'deleteDay', dayId: 'd-real', name: 'Push', createdAt: T }]);
  });

  it('still deletes on the server when the create is in flight', () => {
    const day = routine('wd-1', ['ex-a']);
    const q0 = enqueueSaveDay([], { id: 'q1', day, createdAt: T });
    const q = enqueueDeleteDay(q0, { id: 'q2', day, createdAt: T }, 'q1');
    expect(q.map((w) => w.kind)).toEqual(['saveDay', 'deleteDay']);
  });
});

describe('assignIds', () => {
  it('gives each phone-made id one uuid and keeps existing ones', () => {
    let n = 0;
    const make = () => `u${++n}`;
    const day = routine('wd-1', ['ex-a', 'real-ex']);
    const ids = assignIds(day, {}, make);
    expect(ids).toEqual({ 'wd-1': 'u1', 'mg-1': 'u2', 'ex-a': 'u3' });
    expect(assignIds(day, ids, make)).toBe(ids);
  });
});

describe('recordFailure', () => {
  it('counts failures and moves the entry out after the limit', () => {
    let q: QueuedWrite[] = [upOn('q1', 'e1', set('s1', 1, 60, 5)), upOn('q2', 'e1', set('s2', 2, 60, 5))];
    let r = recordFailure(q, 2);
    expect(r.failed).toBeNull();
    q = r.queue;
    r = recordFailure(q, 2);
    expect(r.failed?.id).toBe('q1');
    expect(r.queue.map((w) => w.id)).toEqual(['q2']);
  });
});

describe('applyPendingToDays', () => {
  it('adds queued routines, applies edits with their sets, and removes deleted ones', () => {
    const a = routine('d-a', ['e1']);
    const b = { ...routine('d-b', ['e2']), name: 'Pull' };
    let q = enqueueSaveDay([], { id: 'q1', day: { ...a, name: 'Push v2' }, createdAt: T });
    q = enqueueSaveDay(q, { id: 'q2', day: routine('wd-1', ['ex-n'], 'Legs'), createdAt: T });
    q = enqueueDeleteDay(q, { id: 'q3', day: b, createdAt: T });
    const out = applyPendingToDays([a, b], q);
    expect(out.map((d) => d.name)).toEqual(['Push v2', 'Legs']);
    expect(out[0].muscleGroups[0].exercises[0].sets).toHaveLength(1);
  });

  it('matches phone ids to server ids through the id map', () => {
    const server = routine('uuid-day', ['uuid-ex']);
    const q = enqueueSaveDay([], { id: 'q1', day: { ...routine('wd-1', ['ex-a']), name: 'Renamed' }, createdAt: T });
    const out = applyPendingToDays([server], q, { 'wd-1': 'uuid-day', 'ex-a': 'uuid-ex' });
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe('Renamed');
  });
});

describe('pendingLogs / describeQueue', () => {
  it('lists logs and describes the queue in plain words', () => {
    const log = { weight: 60, reps: 5, loggedAt: T };
    const q: QueuedWrite[] = [
      { ...(upOn('q1', 'e1', set('s1', 1, 60, 5)) as any), log },
      { ...(upOn('q2', 'e1', set('new-2', 2, 60, 5)) as any), log },
      { id: 'q3', kind: 'deleteDay', dayId: 'd', name: 'Pull', createdAt: T },
    ];
    expect(pendingLogs(q).map((l) => l.isUpdate)).toEqual([true, false]);
    expect(describeQueue(q, [routine('d-a', ['e1'])])).toEqual(['Deleted routine: Pull', 'Ex e1 · 2 sets']);
  });
});

describe('mergePendingLogs / predictedCommits', () => {
  const pend = (setId: string, exerciseId: string, loggedAt: string, extra: Partial<ReturnType<typeof pendingLogs>[0]> = {}) => ({
    exerciseId,
    setId,
    setNumber: 1,
    weight: 80,
    reps: 8,
    loggedAt,
    isUpdate: true,
    changed: true,
    ...extra,
  });
  const name = () => 'Bench';

  it('replaces the server log for the same set and day, keeps others, sorted by time', () => {
    const server = [
      { id: 'a', exerciseId: 'e1', exerciseName: 'Bench', setId: 's1', setNumber: 1, weight: 75, reps: 8, loggedAt: '2026-11-28T10:00:00' },
      { id: 'b', exerciseId: 'e1', exerciseName: 'Bench', setId: 's1', setNumber: 1, weight: 70, reps: 8, loggedAt: '2026-11-20T10:00:00' },
    ];
    const out = mergePendingLogs(server, [pend('s1', 'e1', '2026-11-28T11:00:00')], {}, name);
    expect(out.map((l) => l.weight)).toEqual([70, 80]);
  });

  it('predicts one commit per exercise per day, only for changed updates not already committed', () => {
    const pending = [
      pend('s1', 'e1', '2026-11-28T11:00:00'),
      pend('s2', 'e1', '2026-11-28T11:05:00'),
      pend('s3', 'e2', '2026-11-28T11:00:00', { changed: false }),
      pend('new-4', 'e3', '2026-11-28T11:00:00', { isUpdate: false }),
      pend('s5', 'e4', '2026-11-28T11:00:00'),
    ];
    const server = [{ exercise_id: 'e4', logged_at: '2026-11-28T09:00:00' }];
    const out = predictedCommits(pending, server, {}, name);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ pending: true, exercise_id: 'e1', set_id: 's1', exercises: { name: 'Bench' } });
  });
});

describe('dependentsOf', () => {
  it('finds set saves for the exercises of a failed routine save', () => {
    const day = routine('wd-1', ['ex-a']);
    const save = enqueueSaveDay([], { id: 'q1', day, createdAt: T })[0];
    const rest: QueuedWrite[] = [upOn('q2', 'ex-a', set('new-1', 1, 60, 5)), upOn('q3', 'other', set('s9', 1, 60, 5))];
    expect(dependentsOf(save, rest).map((w) => w.id)).toEqual(['q2']);
    expect(dependentsOf(rest[1], rest)).toEqual([]);
  });
});

describe('makeUuid', () => {
  it('makes v4-shaped uuids', () => {
    expect(makeUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('parseQueue (routines)', () => {
  it('keeps valid routine entries', () => {
    const raw = JSON.stringify([
      { id: 'a', kind: 'saveDay', day: routine('wd-1', []), createdAt: T },
      { id: 'b', kind: 'deleteDay', dayId: 'x', name: 'X', createdAt: T },
      { id: 'c', kind: 'saveDay', createdAt: T },
    ]);
    expect(parseQueue(raw).map((w) => w.id)).toEqual(['a', 'b']);
  });
});
