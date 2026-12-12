import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import type { ExerciseSet, WorkoutDay } from '../screens/Home';
import type { SetLog } from '../lib/progress';
import type { FoodEntry, NutritionProfile } from '../lib/nutrition';
import {
  deleteFoodEntry,
  fetchFoodEntriesOrNull,
  fetchNutritionProfileOrNull,
  upsertFoodEntry,
  upsertNutritionProfile,
} from './nutritionService';
import {
  deleteSingleSet,
  deleteWorkoutDay,
  fetchImprovementsOrNull,
  fetchSetLogsOrNull,
  fetchWorkoutDaysOrNull,
  logSet,
  syncWorkoutDay,
  upsertSetByNumber,
  upsertSingleSet,
} from './workoutService';
import {
  applyPendingFood,
  applyPendingToDays,
  assignIds,
  dependentsOf,
  enqueueDelete,
  enqueueDeleteDay,
  enqueueDeleteFood,
  enqueueSaveFood,
  enqueueSaveGoal,
  enqueueSaveDay,
  enqueueUpsert,
  makeUuid,
  mergePendingLogs,
  parseQueue,
  pendingLogs,
  pendingProfile,
  predictedCommits,
  recordFailure,
  remapIds,
  resolveId,
  type QueuedLog,
  type QueuedWrite,
} from '../lib/offlineQueue';

// Offline-first sync. Every change is applied on the phone and queued; the queue is sent in
// order whenever there is a connection (reconnect, app back in front, next change, or the
// manual sync button). Screens never wait on the network to save something.
//
// Storage is per signed-in user, so another account on the same phone never sends or sees
// someone else's waiting changes; signing back in picks them up again.

const LEGACY_QUEUE_KEY = 'gymyaki.offlineQueue';
const LEGACY_DAYS_KEY = 'gymyaki.workoutDaysCache';
const keys = (user: string) => ({
  queue: `gymyaki.${user}.queue`,
  failed: `gymyaki.${user}.failed`,
  ids: `gymyaki.${user}.ids`,
  days: `gymyaki.${user}.days`,
  logs: `gymyaki.${user}.setLogs`,
  commits: `gymyaki.${user}.commits`,
  syncedAt: `gymyaki.${user}.syncedAt`,
  nutrition: `gymyaki.${user}.nutrition`,
});

let user = 'anon';
let started: string | null = null;
let readyPromise: Promise<void> | null = null;
let queue: QueuedWrite[] = [];
let failed: QueuedWrite[] = []; // gave up after MAX_ATTEMPTS real errors; user retries or discards
let ids: Record<string, string> = {}; // phone-made id -> database UUID (routines)
let online = true;
let flushing = false;
let inFlightId: string | undefined;
let lastSyncedAt: number | null = null;
// temp 'new-' set id -> real DB id, for sets inserted by a flush (screens may still hold the temp id)
const resolved: Record<string, string> = {};

export type SyncStatus = {
  online: boolean;
  pending: number;
  failed: number;
  syncing: boolean;
  lastSyncedAt: number | null;
};
let status: SyncStatus = { online: true, pending: 0, failed: 0, syncing: false, lastSyncedAt: null };
const statusListeners = new Set<() => void>();
const idListeners = new Set<(map: Record<string, string>) => void>();
const syncedListeners = new Set<() => void>();

const uid = () => `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const nowIso = () => new Date().toISOString();

function notify() {
  const next: SyncStatus = {
    online,
    pending: queue.length,
    failed: failed.length,
    syncing: flushing,
    lastSyncedAt,
  };
  if (
    next.online !== status.online ||
    next.pending !== status.pending ||
    next.failed !== status.failed ||
    next.syncing !== status.syncing ||
    next.lastSyncedAt !== status.lastSyncedAt
  ) {
    status = next;
    statusListeners.forEach((l) => l());
  }
}

function store(key: string, value: unknown) {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch((err) =>
    console.error('[Offline] Failed to store', key, err)
  );
}

function persist() {
  const k = keys(user);
  store(k.queue, queue);
  store(k.failed, failed);
  store(k.ids, ids);
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function isOnline(state: NetInfoState): boolean {
  // isInternetReachable is null while unknown: don't treat that as offline.
  return state.isConnected !== false && state.isInternetReachable !== false;
}

async function refreshOnline() {
  try {
    online = isOnline(await NetInfo.fetch());
  } catch {
    // keep the last known value
  }
  notify();
}

// Gym Wi-Fi often "connects" without real internet (captive portals), so NetInfo can say online
// while nothing gets through. Before treating a failed write as a real server error, check that
// the server answers at all: any HTTP response counts as reachable.
async function serverReachable(): Promise<boolean> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url) return true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    await fetch(`${url.replace(/\/$/, '')}/auth/v1/health`, { headers: { apikey: key }, signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

let watching = false;
function watchConnection() {
  if (watching) return;
  watching = true;
  NetInfo.addEventListener((state) => {
    const was = online;
    online = isOnline(state);
    notify();
    if (online && !was) void flush();
  });
  AppState.addEventListener('change', (s) => {
    if (s === 'active') void flush();
  });
}

// Call at app start (Main) with the signed-in user's id. Loads that user's queue and caches
// and starts watching the connection. Safe to call again; switching users reloads.
export function initOfflineSync(userId: string): Promise<void> {
  if (started === userId && readyPromise) return readyPromise;
  started = userId;
  user = userId;
  readyPromise = (async () => {
    const k = keys(user);
    try {
      queue = parseQueue(await AsyncStorage.getItem(k.queue));
      failed = parseQueue(await AsyncStorage.getItem(k.failed));
      ids = await readJson<Record<string, string>>(k.ids, {});
      lastSyncedAt = await readJson<number | null>(k.syncedAt, null);
      // One-time move of the old single-user keys (before storage was per user).
      const legacy = parseQueue(await AsyncStorage.getItem(LEGACY_QUEUE_KEY));
      if (legacy.length > 0) {
        queue = [...legacy, ...queue];
        persist();
      }
      const legacyDays = await AsyncStorage.getItem(LEGACY_DAYS_KEY);
      if (legacyDays && !(await AsyncStorage.getItem(k.days))) await AsyncStorage.setItem(k.days, legacyDays);
      await AsyncStorage.multiRemove([LEGACY_QUEUE_KEY, LEGACY_DAYS_KEY]);
    } catch (err) {
      console.error('[Offline] Failed to load queue:', err);
    }
    notify();
    watchConnection();
    await refreshOnline();
    void flush();
  })();
  return readyPromise;
}

export function getQueue(): QueuedWrite[] {
  return queue;
}

export function getFailed(): QueuedWrite[] {
  return failed;
}

export function getIdMap(): Record<string, string> {
  return ids;
}

// Called with {tempId: realId} each time a queued new set gets its database id.
export function subscribeIdChanges(fn: (map: Record<string, string>) => void): () => void {
  idListeners.add(fn);
  return () => {
    idListeners.delete(fn);
  };
}

// Called after a flush that leaves nothing waiting (a good moment to refresh from the server).
export function subscribeSynced(fn: () => void): () => void {
  syncedListeners.add(fn);
  return () => {
    syncedListeners.delete(fn);
  };
}

function subscribeStatus(fn: () => void) {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
}

// { online, pending, failed, syncing, lastSyncedAt } for the sync pill and button.
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeStatus, () => status);
}

function push(next: QueuedWrite[]) {
  queue = next;
  persist();
  notify();
  if (online) void flush();
}

// ── Sets ──────────────────────────────────────────────────────────────────────

export type SaveResult = { status: 'saved' | 'queued'; savedId: string };

// Weak signal can make a request hang for a long time. Direct writes give up after this and the
// change goes to the queue instead, so Save never spins. Safe if the slow request still lands:
// queued set inserts upsert on (exercise_id, set_number) and deletes are idempotent.
const DIRECT_TIMEOUT_MS = 4000;
const FLUSH_TIMEOUT_MS = 15000; // queued sends: every one is safe to repeat (upserts / deletes)
function withTimeout<T>(p: Promise<T>, fallback: T, ms = DIRECT_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      }
    );
  });
}

// Save one set (plus its set_logs entry when `log` is given). Never fails: if the write can't go
// through right now, for any reason, it is queued on the phone and retried.
export async function saveSet(exerciseId: string, input: ExerciseSet, log: QueuedLog | null): Promise<SaveResult> {
  const set = { ...input, id: resolved[input.id] ?? input.id };

  // Straight through only when nothing older is waiting (keeps the order, and makes sure the
  // set's routine already exists on the server).
  if (online && queue.length === 0) {
    const realExId = resolveId(ids, exerciseId);
    const r = await withTimeout(upsertSingleSet(realExId, set), { success: false, savedId: set.id });
    if (r.success) {
      if (log) void logSet({ exerciseId: realExId, setId: r.savedId, setNumber: set.setNumber, ...log });
      return { status: 'saved', savedId: r.savedId };
    }
    await refreshOnline();
  }

  push(enqueueUpsert(queue, { id: uid(), exerciseId, set, log, createdAt: nowIso() }, inFlightId));
  return { status: 'queued', savedId: set.id };
}

// Delete one set. Never fails (queued when it can't go through right now).
export async function deleteSet(inputId: string): Promise<boolean> {
  const setId = resolved[inputId] ?? inputId;
  const hasPending = queue.some((w) => w.kind === 'upsertSet' && w.set.id === setId);
  if (!hasPending && setId.startsWith('new-')) return true; // never reached the server

  if (online && queue.length === 0) {
    if (await withTimeout(deleteSingleSet(setId), false)) return true;
    await refreshOnline();
  }

  push(enqueueDelete(queue, { id: uid(), setId, createdAt: nowIso() }, inFlightId));
  return true;
}

// ── Routines ──────────────────────────────────────────────────────────────────

// Create or edit a routine. Applied on the phone by the caller; this queues the server write.
// `previous` is the routine before the edit (used to drop set saves for removed exercises).
export function saveDay(day: WorkoutDay, previous?: WorkoutDay | null) {
  ids = assignIds(day, ids, makeUuid);
  push(enqueueSaveDay(queue, { id: uid(), day, createdAt: nowIso() }, inFlightId, previous));
}

export function deleteDay(day: WorkoutDay) {
  push(enqueueDeleteDay(queue, { id: uid(), day, createdAt: nowIso() }, inFlightId));
}

// ── Food (calorie tracking) ────────────────────────────────────────────────────

let foodChanges = 0; // local edits, so a slow refresh doesn't overwrite a newer one

export function saveFood(food: FoodEntry) {
  foodChanges += 1;
  push(enqueueSaveFood(queue, { id: uid(), food, createdAt: nowIso() }, inFlightId));
}

export function deleteFood(food: FoodEntry) {
  foodChanges += 1;
  push(enqueueDeleteFood(queue, { id: uid(), foodId: food.id, name: food.name, createdAt: nowIso() }, inFlightId));
}

export function saveNutritionProfile(profile: NutritionProfile) {
  foodChanges += 1;
  push(enqueueSaveGoal(queue, { id: uid(), profile, createdAt: nowIso() }, inFlightId));
}

// ── Flush ─────────────────────────────────────────────────────────────────────

async function send(w: QueuedWrite): Promise<boolean> {
  switch (w.kind) {
    case 'upsertSet': {
      const exId = resolveId(ids, w.exerciseId);
      const isTemp = w.set.id.startsWith('new-');
      const r = isTemp ? await upsertSetByNumber(exId, w.set) : await upsertSingleSet(exId, w.set);
      if (!r.success) return false;
      if (isTemp) {
        resolved[w.set.id] = r.savedId;
        queue = [queue[0], ...remapIds(queue.slice(1), { [w.set.id]: r.savedId })];
        idListeners.forEach((l) => l({ [w.set.id]: r.savedId }));
      }
      if (w.log) void logSet({ exerciseId: exId, setId: r.savedId, setNumber: w.set.setNumber, ...w.log });
      return true;
    }
    case 'deleteSet':
      return deleteSingleSet(w.setId);
    case 'saveDay':
      return syncWorkoutDay(w.day, ids);
    case 'deleteDay':
      return deleteWorkoutDay(resolveId(ids, w.dayId));
    case 'saveFood':
      return upsertFoodEntry(w.food);
    case 'deleteFood':
      return deleteFoodEntry(w.foodId);
    case 'saveGoal':
      return upsertNutritionProfile(w.profile);
  }
}

// Sends queued writes oldest first. A network problem stops the flush (retried on the next
// trigger, so the order is kept). A real error is counted; after MAX_ATTEMPTS that entry moves
// to the "couldn't sync" list so it can't block everything behind it.
export async function flush(): Promise<void> {
  if (flushing || !online || queue.length === 0) return;
  flushing = true;
  notify();
  try {
    while (queue.length > 0 && online) {
      const w = queue[0];
      inFlightId = w.id;
      const ok = await withTimeout(send(w), false, FLUSH_TIMEOUT_MS);
      inFlightId = undefined;
      if (ok) {
        queue = queue.filter((q) => q.id !== w.id);
        persist();
        notify();
        continue;
      }
      await refreshOnline();
      if (!online) break;
      if (!(await serverReachable())) break; // no real connection: not this entry's fault, retry later
      const r = recordFailure(queue);
      queue = r.queue;
      if (r.failed) {
        // Set saves for a routine that can't be created would only fail too: move them with it
        // (in order), so "Try again" later replays them together.
        const moved = dependentsOf(r.failed, queue);
        queue = queue.filter((q) => !moved.includes(q));
        failed = [...failed, r.failed, ...moved];
        console.error('[Offline] Gave up on a queued change after repeated errors:', r.failed.kind);
        persist();
        notify();
        continue; // the rest can go now
      }
      persist();
      break; // retry this one on the next trigger
    }
    if (queue.length === 0) {
      lastSyncedAt = Date.now();
      store(keys(user).syncedAt, lastSyncedAt);
      syncedListeners.forEach((l) => l());
    }
  } finally {
    inFlightId = undefined;
    flushing = false;
    notify();
  }
}

export type SyncOutcome = 'synced' | 'offline' | 'waiting' | 'failed';

// The manual sync button: check the connection, send everything, and say how it went.
export async function syncNow(): Promise<SyncOutcome> {
  await refreshOnline();
  if (!online) return 'offline';
  if (flushing) {
    // a flush is already running: wait for it instead of starting a second one
    await new Promise<void>((resolve) => {
      const check = () => {
        if (!flushing) {
          statusListeners.delete(check);
          resolve();
        }
      };
      statusListeners.add(check);
    });
  }
  await flush();
  if (queue.length === 0 && failed.length === 0) {
    lastSyncedAt = Date.now();
    store(keys(user).syncedAt, lastSyncedAt);
    notify();
    syncedListeners.forEach((l) => l());
    return 'synced';
  }
  if (queue.length === 0) return 'failed';
  return online ? 'waiting' : 'offline';
}

// Put the given "couldn't sync" entries (all, by default) back at the front and try again.
export async function retryFailed(): Promise<SyncOutcome> {
  if (failed.length === 0) return syncNow();
  queue = [...failed.map((w) => ({ ...w, attempts: 0 })), ...queue];
  failed = [];
  persist();
  notify();
  return syncNow();
}

export function discardFailed() {
  failed = [];
  persist();
  notify();
}

// ── Caches (so every screen opens offline) ─────────────────────────────────────

export async function loadCachedWorkoutDays(): Promise<WorkoutDay[]> {
  const data = await readJson<WorkoutDay[]>(keys(user).days, []);
  return Array.isArray(data) ? data : [];
}

export function cacheWorkoutDays(days: WorkoutDay[]) {
  store(keys(user).days, days);
}

// Send what's waiting, then get the fresh list from the server with anything still waiting
// layered on top. Returns null when the server can't be reached (keep what's on screen).
export async function refreshWorkoutDays(): Promise<WorkoutDay[] | null> {
  await flush();
  const fresh = await fetchWorkoutDaysOrNull();
  if (!fresh) {
    await refreshOnline();
    return null;
  }
  const merged = applyPendingToDays(fresh, queue, ids);
  cacheWorkoutDays(merged);
  return merged;
}

export type NutritionData = { entries: FoodEntry[]; profile: NutritionProfile | null };

// Null when nothing has ever been loaded or saved on this phone (so "no goal" isn't known yet).
export async function loadCachedNutrition(): Promise<NutritionData | null> {
  const data = await readJson<NutritionData | null>(keys(user).nutrition, null);
  if (!data && !queue.some((w) => w.kind === 'saveFood' || w.kind === 'saveGoal')) return null;
  return {
    entries: applyPendingFood(data?.entries ?? [], queue),
    profile: pendingProfile(queue) ?? data?.profile ?? null,
  };
}

export function cacheNutrition(data: NutritionData) {
  store(keys(user).nutrition, data);
}

// Food since a date plus the goal, with waiting changes on top, saved on the phone. Null when the
// server can't be reached or something was changed meanwhile (keep what's on screen).
export async function refreshNutrition(since: string): Promise<NutritionData | null> {
  const changesBefore = foodChanges;
  await flush();
  const [entries, goal] = await Promise.all([fetchFoodEntriesOrNull(since), fetchNutritionProfileOrNull()]);
  if (!entries || !goal) {
    await refreshOnline();
    return null;
  }
  if (foodChanges !== changesBefore) return null;
  const data = { entries: applyPendingFood(entries, queue), profile: pendingProfile(queue) ?? goal.profile };
  cacheNutrition(data);
  return data;
}

function exerciseNames(days: WorkoutDay[]): (id: string) => string | null {
  const names = new Map<string, string>();
  for (const d of days) for (const mg of d.muscleGroups) for (const ex of mg.exercises) names.set(ex.id, ex.name);
  for (const w of queue) {
    if (w.kind === 'saveDay') for (const mg of w.day.muscleGroups) for (const ex of mg.exercises) names.set(ex.id, ex.name);
  }
  return (id) => names.get(id) ?? names.get(resolveId(ids, id)) ?? null;
}

export type Cached<T> = { data: T; fromCache: boolean; savedAt: number | null };

// Set history for progress/PRs: server (or the cached copy when offline) plus sets still waiting.
export async function getSetLogs(exerciseIds?: string[]): Promise<Cached<SetLog[]>> {
  const k = keys(user).logs;
  let data = await fetchSetLogsOrNull(exerciseIds?.map((id) => resolveId(ids, id)));
  let fromCache = false;
  let savedAt: number | null = Date.now();
  if (data && !exerciseIds) store(k, { savedAt, data });
  if (!data) {
    const cached = await readJson<{ savedAt: number; data: SetLog[] } | null>(k, null);
    fromCache = true;
    savedAt = cached?.savedAt ?? null;
    data = cached?.data ?? [];
    if (exerciseIds) {
      const wanted = new Set(exerciseIds.map((id) => resolveId(ids, id)));
      data = data.filter((l) => wanted.has(l.exerciseId));
    }
  }
  let pending = pendingLogs(queue);
  if (exerciseIds) {
    const wanted = new Set(exerciseIds.map((id) => resolveId(ids, id)));
    pending = pending.filter((p) => wanted.has(resolveId(ids, p.exerciseId)));
  }
  const names = exerciseNames(await loadCachedWorkoutDays());
  return { data: mergePendingLogs(data, pending, ids, names) as SetLog[], fromCache, savedAt };
}

// Commits for History: server (or cached copy) plus predicted ones for workouts still waiting.
export async function getImprovements(): Promise<Cached<any[]>> {
  const k = keys(user).commits;
  let data = await fetchImprovementsOrNull();
  let fromCache = false;
  let savedAt: number | null = Date.now();
  if (data) store(k, { savedAt, data });
  else {
    const cached = await readJson<{ savedAt: number; data: any[] } | null>(k, null);
    fromCache = true;
    savedAt = cached?.savedAt ?? null;
    data = cached?.data ?? [];
  }
  const names = exerciseNames(await loadCachedWorkoutDays());
  const predicted = predictedCommits(pendingLogs(queue), data, ids, names);
  const all = [...predicted, ...data].sort((a, b) => String(b.logged_at).localeCompare(String(a.logged_at)));
  return { data: all, fromCache, savedAt };
}
