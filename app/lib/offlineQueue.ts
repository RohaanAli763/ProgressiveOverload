import type { ExerciseSet, WorkoutDay } from '../screens/Home';
import type { FoodEntry, NutritionProfile } from './nutrition';

// Offline-first sync. Gyms often have bad signal (a situational constraint), so every change
// (set saves/deletes and routine create/edit/delete) is applied on the phone first and queued;
// the queue is sent in order whenever there is a connection.
// This file is the pure part (no storage, no network) so it can be unit-tested;
// app/services/offlineSync.ts runs it.

export type QueuedLog = { weight: number; reps: number; loggedAt: string };

type Base = { id: string; createdAt: string; attempts?: number };

export type QueuedUpsert = Base & {
  kind: 'upsertSet';
  exerciseId: string; // may be a local 'ex-' id until its routine syncs (resolved when sent)
  set: ExerciseSet; // set.id may be a temp 'new-' id until the insert goes through
  log: QueuedLog | null; // set_logs entry to write after the set (null for auto-saves)
};

export type QueuedDelete = Base & { kind: 'deleteSet'; setId: string };

// A routine's structure (day, muscle groups, exercises; no sets), as the user last saved it.
export type QueuedSaveDay = Base & { kind: 'saveDay'; day: WorkoutDay };

export type QueuedDeleteDay = Base & { kind: 'deleteDay'; dayId: string; name: string };

// Calorie tracking. Food ids are UUIDs made on the phone, so there is nothing to remap.
export type QueuedSaveFood = Base & { kind: 'saveFood'; food: FoodEntry };
export type QueuedDeleteFood = Base & { kind: 'deleteFood'; foodId: string; name: string };
export type QueuedSaveGoal = Base & { kind: 'saveGoal'; profile: NutritionProfile };

export type QueuedWrite =
  | QueuedUpsert
  | QueuedDelete
  | QueuedSaveDay
  | QueuedDeleteDay
  | QueuedSaveFood
  | QueuedDeleteFood
  | QueuedSaveGoal;

export const MAX_ATTEMPTS = 3;

const isTemp = (id: string) => id.startsWith('new-');

// Ids made on the phone: 'wd-' days, 'mg-' muscle groups, 'ex-' exercises, 'new-' sets.
export const isLocalId = (id: string) => /^(wd|mg|ex|new)-/.test(id);

export const resolveId = (ids: Record<string, string>, id: string) => ids[id] ?? id;

// Adds a set save. A later save of the same set replaces the earlier one (only the latest values
// matter), unless that entry is being sent right now (`lockedId`): then it is appended after it.
export function enqueueUpsert(
  queue: QueuedWrite[],
  entry: Omit<QueuedUpsert, 'kind'>,
  lockedId?: string
): QueuedWrite[] {
  const i = queue.findIndex((w) => w.kind === 'upsertSet' && w.set.id === entry.set.id && w.id !== lockedId);
  const next: QueuedUpsert = { ...entry, kind: 'upsertSet' };
  if (i === -1) return [...queue, next];
  const prev = queue[i] as QueuedUpsert;
  const merged: QueuedUpsert = { ...next, id: prev.id, log: entry.log ?? prev.log, createdAt: prev.createdAt };
  return queue.map((w, j) => (j === i ? merged : w));
}

// Adds a set delete. Pending saves of that set are dropped. A set that never reached the server
// (temp id, no save in flight) needs no server delete at all.
export function enqueueDelete(
  queue: QueuedWrite[],
  entry: { id: string; setId: string; createdAt: string },
  lockedId?: string
): QueuedWrite[] {
  const inFlight = queue.some((w) => w.id === lockedId && w.kind === 'upsertSet' && w.set.id === entry.setId);
  const kept = queue.filter((w) => w.id === lockedId || !(w.kind === 'upsertSet' && w.set.id === entry.setId));
  if (isTemp(entry.setId) && !inFlight) return kept;
  return [...kept, { ...entry, kind: 'deleteSet' }];
}

export function exerciseIdsOf(day: WorkoutDay | null | undefined): Set<string> {
  return new Set((day?.muscleGroups ?? []).flatMap((mg) => mg.exercises.map((ex) => ex.id)));
}

// The routine without its sets (sets travel as their own queue entries).
export function structureOf(day: WorkoutDay): WorkoutDay {
  return {
    ...day,
    muscleGroups: day.muscleGroups.map((mg) => ({
      ...mg,
      exercises: mg.exercises.map(({ sets: _sets, ...ex }) => ex),
    })),
  };
}

// Adds a routine create/edit. Edits of a routine that hasn't synced yet replace the queued
// snapshot in place (it keeps its spot, so sets queued after it still go after it).
// Queued set saves for exercises this edit removed are dropped: the server would reject them.
export function enqueueSaveDay(
  queue: QueuedWrite[],
  entry: { id: string; day: WorkoutDay; createdAt: string },
  lockedId?: string,
  previous?: WorkoutDay | null
): QueuedWrite[] {
  const day = structureOf(entry.day);
  const keep = exerciseIdsOf(day);
  const removed = new Set([...exerciseIdsOf(previous)].filter((id) => !keep.has(id)));
  const kept = queue.filter(
    (w) => w.id === lockedId || !(w.kind === 'upsertSet' && removed.has(w.exerciseId))
  );
  const i = kept.findIndex((w) => w.kind === 'saveDay' && w.day.id === day.id && w.id !== lockedId);
  if (i === -1) return [...kept, { id: entry.id, kind: 'saveDay', day, createdAt: entry.createdAt }];
  return kept.map((w, j) => (j === i ? { ...(w as QueuedSaveDay), day, attempts: 0 } : w));
}

// Adds a routine delete. Its queued edits and set saves are dropped. A routine that never
// reached the server (its create is still waiting, not in flight) needs no server delete.
export function enqueueDeleteDay(
  queue: QueuedWrite[],
  entry: { id: string; day: WorkoutDay; createdAt: string },
  lockedId?: string
): QueuedWrite[] {
  const { day } = entry;
  const exIds = exerciseIdsOf(day);
  const unsentCreate = queue.some((w) => w.kind === 'saveDay' && w.day.id === day.id && w.id !== lockedId);
  const inFlight = queue.some((w) => w.id === lockedId && w.kind === 'saveDay' && w.day.id === day.id);
  const kept = queue.filter(
    (w) =>
      w.id === lockedId ||
      !((w.kind === 'saveDay' && w.day.id === day.id) || (w.kind === 'upsertSet' && exIds.has(w.exerciseId)))
  );
  if (isLocalId(day.id) && unsentCreate && !inFlight) return kept;
  return [...kept, { id: entry.id, kind: 'deleteDay', dayId: day.id, name: day.name, createdAt: entry.createdAt }];
}

// Adds a food save; a later edit of the same food replaces the waiting one.
export function enqueueSaveFood(
  queue: QueuedWrite[],
  entry: { id: string; food: FoodEntry; createdAt: string },
  lockedId?: string
): QueuedWrite[] {
  const i = queue.findIndex((w) => w.kind === 'saveFood' && w.food.id === entry.food.id && w.id !== lockedId);
  const deletedSince = i !== -1 && queue.slice(i).some((w) => w.kind === 'deleteFood' && w.foodId === entry.food.id);
  if (i === -1 || deletedSince) return [...queue, { ...entry, kind: 'saveFood' }];
  return queue.map((w, j) => (j === i ? { ...(w as QueuedSaveFood), food: entry.food, attempts: 0 } : w));
}

// Adds a food delete and drops its waiting saves. The delete is always sent (it is harmless if
// the food never reached the server).
export function enqueueDeleteFood(
  queue: QueuedWrite[],
  entry: { id: string; foodId: string; name: string; createdAt: string },
  lockedId?: string
): QueuedWrite[] {
  const kept = queue.filter((w) => w.id === lockedId || !(w.kind === 'saveFood' && w.food.id === entry.foodId));
  return [...kept, { ...entry, kind: 'deleteFood' }];
}

// Only the latest goal matters.
export function enqueueSaveGoal(
  queue: QueuedWrite[],
  entry: { id: string; profile: NutritionProfile; createdAt: string },
  lockedId?: string
): QueuedWrite[] {
  const kept = queue.filter((w) => w.id === lockedId || w.kind !== 'saveGoal');
  return [...kept, { ...entry, kind: 'saveGoal' }];
}

// Food changes still waiting, layered on top of the server (or cached) list.
export function applyPendingFood(entries: FoodEntry[], queue: QueuedWrite[]): FoodEntry[] {
  let out = entries;
  for (const w of queue) {
    if (w.kind === 'deleteFood') out = out.filter((e) => e.id !== w.foodId);
    else if (w.kind === 'saveFood') out = [w.food, ...out.filter((e) => e.id !== w.food.id)];
  }
  return out;
}

export function pendingProfile(queue: QueuedWrite[]): NutritionProfile | null {
  const waiting = queue.filter((w): w is QueuedSaveGoal => w.kind === 'saveGoal');
  return waiting.length > 0 ? waiting[waiting.length - 1].profile : null;
}

// Gives every phone-made id in a routine a real database UUID, once. Queued writes send those
// UUIDs, so a retry after a lost reply hits the same row instead of making a duplicate.
export function assignIds(
  day: WorkoutDay,
  ids: Record<string, string>,
  makeId: () => string
): Record<string, string> {
  const local = [day.id, ...day.muscleGroups.flatMap((mg) => [mg.id, ...mg.exercises.map((ex) => ex.id)])].filter(
    (id) => isLocalId(id) && !isTemp(id) && !ids[id]
  );
  if (local.length === 0) return ids;
  const next = { ...ids };
  for (const id of local) next[id] = makeId();
  return next;
}

// After a temp set is inserted, point later entries at its real id.
export function remapIds(queue: QueuedWrite[], idMap: Record<string, string>): QueuedWrite[] {
  return queue.map((w) => {
    if (w.kind === 'upsertSet' && idMap[w.set.id]) return { ...w, set: { ...w.set, id: idMap[w.set.id] } };
    if (w.kind === 'deleteSet' && idMap[w.setId]) return { ...w, setId: idMap[w.setId] };
    return w;
  });
}

export function pendingSetIds(queue: QueuedWrite[]): Set<string> {
  const ids = new Set<string>();
  for (const w of queue) {
    if (w.kind === 'upsertSet') ids.add(w.set.id);
    else if (w.kind === 'deleteSet') ids.add(w.setId);
  }
  return ids;
}

// Routines with a create/edit still waiting (Home shows a "not synced yet" mark on them).
export function pendingDayIds(queue: QueuedWrite[]): Set<string> {
  return new Set(queue.filter((w): w is QueuedSaveDay => w.kind === 'saveDay').map((w) => w.day.id));
}

export function pendingCount(queue: QueuedWrite[]): number {
  return queue.length;
}

// A real (non-network) failure of the entry at the head: count it, and after MAX_ATTEMPTS move it
// out of the queue so it can't block everything behind it. The user can retry or discard it.
export function recordFailure(
  queue: QueuedWrite[],
  max = MAX_ATTEMPTS
): { queue: QueuedWrite[]; failed: QueuedWrite | null } {
  if (queue.length === 0) return { queue, failed: null };
  const head = { ...queue[0], attempts: (queue[0].attempts ?? 0) + 1 };
  if (head.attempts >= max) return { queue: queue.slice(1), failed: head };
  return { queue: [head, ...queue.slice(1)], failed: null };
}

// Queue entries that can't succeed if `failedEntry` never reaches the server: set saves for the
// exercises of a routine whose create/edit failed.
export function dependentsOf(failedEntry: QueuedWrite, queue: QueuedWrite[]): QueuedWrite[] {
  if (failedEntry.kind !== 'saveDay') return [];
  const exIds = exerciseIdsOf(failedEntry.day);
  return queue.filter((w) => w.kind === 'upsertSet' && exIds.has(w.exerciseId));
}

// Shows queued changes on top of what the server returned, so a re-opened workout
// doesn't look like it lost the sets that are still waiting to sync.
export function applyPending(day: WorkoutDay, queue: QueuedWrite[], ids: Record<string, string> = {}): WorkoutDay {
  if (queue.length === 0) return day;
  const deleted = new Set(queue.filter((w): w is QueuedDelete => w.kind === 'deleteSet').map((w) => w.setId));
  const upserts = queue.filter((w): w is QueuedUpsert => w.kind === 'upsertSet');
  if (deleted.size === 0 && upserts.length === 0) return day;
  return {
    ...day,
    muscleGroups: day.muscleGroups.map((mg) => ({
      ...mg,
      exercises: mg.exercises.map((ex) => {
        let sets = (ex.sets ?? []).filter((s) => !deleted.has(s.id));
        for (const u of upserts.filter((w) => resolveId(ids, w.exerciseId) === resolveId(ids, ex.id))) {
          const i = sets.findIndex((s) => s.id === u.set.id || s.setNumber === u.set.setNumber);
          sets = i === -1 ? [...sets, u.set] : sets.map((s, j) => (j === i ? { ...u.set, id: s.id === u.set.id ? s.id : u.set.id } : s));
        }
        return { ...ex, sets: [...sets].sort((a, b) => a.setNumber - b.setNumber) };
      }),
    })),
  };
}

// The local workout list with queued work layered on: routine saves replace (or add) their day,
// routine deletes remove it, and set changes are overlaid. Used when a fresh server list
// arrives while changes are still waiting, so the screen never jumps back to old data.
export function applyPendingToDays(
  days: WorkoutDay[],
  queue: QueuedWrite[],
  ids: Record<string, string> = {}
): WorkoutDay[] {
  const same = (a: string, b: string) => resolveId(ids, a) === resolveId(ids, b);
  if (queue.length === 0) return days;
  let out = [...days];
  for (const w of queue) {
    if (w.kind === 'deleteDay') {
      out = out.filter((d) => !same(d.id, w.dayId));
    } else if (w.kind === 'saveDay') {
      const i = out.findIndex((d) => same(d.id, w.day.id));
      const old = i === -1 ? null : out[i];
      const setsByEx = new Map(
        (old?.muscleGroups ?? []).flatMap((mg) => mg.exercises.map((ex) => [resolveId(ids, ex.id), ex.sets] as const))
      );
      const merged: WorkoutDay = {
        ...w.day,
        muscleGroups: w.day.muscleGroups.map((mg) => ({
          ...mg,
          exercises: mg.exercises.map((ex) => ({ ...ex, sets: setsByEx.get(resolveId(ids, ex.id)) ?? ex.sets ?? [] })),
        })),
      };
      out = i === -1 ? [...out, merged] : out.map((d, j) => (j === i ? merged : d));
    }
  }
  return out.map((d) => applyPending(d, queue, ids));
}

// Set logs still waiting to sync, for progress charts and PRs while offline.
export type PendingLog = {
  exerciseId: string;
  setId: string;
  setNumber: number;
  weight: number;
  reps: number;
  loggedAt: string;
  isUpdate: boolean; // the set already existed (the server's commit trigger only counts updates)
  changed: boolean; // weight or reps differ from before (the trigger ignores saves of the same values)
};

export function pendingLogs(queue: QueuedWrite[]): PendingLog[] {
  return queue
    .filter((w): w is QueuedUpsert => w.kind === 'upsertSet' && w.log !== null)
    .map((w) => ({
      exerciseId: w.exerciseId,
      setId: w.set.id,
      setNumber: w.set.setNumber,
      weight: w.log!.weight,
      reps: w.log!.reps,
      loggedAt: w.log!.loggedAt,
      isUpdate: !isTemp(w.set.id),
      changed: w.set.previous !== `${w.set.weight} x ${w.set.reps}`,
    }));
}

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

type LogLike = {
  id: string;
  exerciseId: string;
  exerciseName: string | null;
  setId: string | null;
  setNumber: number;
  weight: number | null;
  reps: number | null;
  loggedAt: string;
};

// Server set logs plus the ones still waiting to sync, oldest first. A waiting log replaces the
// server's log for the same set on the same day (the server keeps one per set per day too).
export function mergePendingLogs<T extends LogLike>(
  server: T[],
  pending: PendingLog[],
  ids: Record<string, string>,
  nameOf: (exerciseId: string) => string | null
): LogLike[] {
  if (pending.length === 0) return server;
  const key = (setId: string, iso: string) => `${resolveId(ids, setId)}|${localDay(iso)}`;
  const replaced = new Set(pending.map((p) => key(p.setId, p.loggedAt)));
  const kept: LogLike[] = server.filter((l) => !(l.setId && replaced.has(key(l.setId, l.loggedAt))));
  const extra: LogLike[] = pending.map((p, i) => ({
    id: `pending-${i}`,
    exerciseId: resolveId(ids, p.exerciseId),
    exerciseName: nameOf(p.exerciseId),
    setId: p.setId,
    setNumber: p.setNumber,
    weight: p.weight,
    reps: p.reps,
    loggedAt: p.loggedAt,
  }));
  return [...kept, ...extra].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
}

export type PredictedCommit = {
  id: string;
  exercise_id: string;
  set_id: string;
  weight: number;
  reps: number;
  logged_at: string;
  exercises: { name: string } | null;
  pending: true;
};

// Commits (one per exercise per day when an existing set's weight or reps changed) are made by a
// database trigger, so an offline workout has none until it syncs. This predicts them with the
// same rule, so History doesn't look empty after training offline.
export function predictedCommits(
  pending: PendingLog[],
  server: { exercise_id?: string | null; logged_at: string }[],
  ids: Record<string, string>,
  nameOf: (exerciseId: string) => string | null
): PredictedCommit[] {
  const seen = new Set(
    server.filter((c) => c.exercise_id).map((c) => `${c.exercise_id}|${localDay(c.logged_at)}`)
  );
  const out: PredictedCommit[] = [];
  for (const p of pending) {
    if (!p.isUpdate || !p.changed) continue;
    const k = `${resolveId(ids, p.exerciseId)}|${localDay(p.loggedAt)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const name = nameOf(p.exerciseId);
    out.push({
      id: `predicted-${out.length}`,
      exercise_id: resolveId(ids, p.exerciseId),
      set_id: resolveId(ids, p.setId),
      weight: p.weight,
      reps: p.reps,
      logged_at: p.loggedAt,
      exercises: name ? { name } : null,
      pending: true,
    });
  }
  return out;
}

// Plain-language list of what is waiting, for the sync sheet ("Bench Press · 3 sets").
export function describeQueue(queue: QueuedWrite[], days: WorkoutDay[]): string[] {
  const exName = new Map<string, string>();
  for (const d of days) for (const mg of d.muscleGroups) for (const ex of mg.exercises) exName.set(ex.id, ex.name);
  for (const w of queue) {
    if (w.kind === 'saveDay') for (const mg of w.day.muscleGroups) for (const ex of mg.exercises) exName.set(ex.id, ex.name);
  }
  const lines: string[] = [];
  const setCounts = new Map<string, number>();
  let deletes = 0;
  for (const w of queue) {
    if (w.kind === 'saveDay') {
      lines.push(`${isLocalId(w.day.id) ? 'New routine' : 'Edited routine'}: ${w.day.name}`);
    } else if (w.kind === 'deleteDay') {
      lines.push(`Deleted routine: ${w.name}`);
    } else if (w.kind === 'saveFood') {
      lines.push(`Food: ${w.food.name}`);
    } else if (w.kind === 'deleteFood') {
      lines.push(`Deleted food: ${w.name}`);
    } else if (w.kind === 'saveGoal') {
      lines.push('Nutrition goal');
    } else if (w.kind === 'upsertSet') {
      const name = exName.get(w.exerciseId) ?? 'Exercise';
      setCounts.set(name, (setCounts.get(name) ?? 0) + 1);
    } else {
      deletes += 1;
    }
  }
  for (const [name, n] of setCounts) lines.push(`${name} · ${n} ${n === 1 ? 'set' : 'sets'}`);
  if (deletes > 0) lines.push(`${deletes} deleted ${deletes === 1 ? 'set' : 'sets'}`);
  return lines;
}

function isValidEntry(w: any): w is QueuedWrite {
  if (!w || typeof w.id !== 'string') return false;
  switch (w.kind) {
    case 'upsertSet':
      return typeof w.exerciseId === 'string' && !!w.set && typeof w.set.id === 'string';
    case 'deleteSet':
      return typeof w.setId === 'string';
    case 'saveDay':
      return !!w.day && typeof w.day.id === 'string' && Array.isArray(w.day.muscleGroups);
    case 'deleteDay':
      return typeof w.dayId === 'string';
    case 'saveFood':
      return !!w.food && typeof w.food.id === 'string';
    case 'deleteFood':
      return typeof w.foodId === 'string';
    case 'saveGoal':
      return !!w.profile;
    default:
      return false;
  }
}

// Reads the stored queue, dropping anything malformed instead of crashing on start.
export function parseQueue(raw: string | null): QueuedWrite[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(isValidEntry);
  } catch {
    return [];
  }
}

// RFC 4122 v4 UUID from Math.random (fine for row ids; Hermes has no crypto.randomUUID).
export function makeUuid(rand: () => number = Math.random): string {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += '-';
    else if (i === 14) out += '4';
    else if (i === 19) out += hex[(Math.floor(rand() * 16) & 0x3) | 0x8];
    else out += hex[Math.floor(rand() * 16)];
  }
  return out;
}
