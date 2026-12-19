import type { WorkoutDay } from '../screens/Home';
import { muscleIds, muscleNames } from '../components/anatomy/statusData';
import { muscleForGroupName } from './statusProgress';
import { resolveId } from './offlineQueue';
import { toLocalDateStr } from './commits';
import { exerciseOverviews, sortOverviews, type ExerciseOverview, type SetLog } from './progress';

export type ImprovementLog = {
  id: string;
  exercise_id?: string | null;
  set_id?: string | null;
  weight: number | null;
  reps: number | null;
  logged_at: string;
  exercises: { name: string } | null;
  pending?: boolean;
};

type Entry = { name: string; routine: string; routineId: string; group: string };
export type CommitChange = { weight: number; reps: number };
type ActivitySet = Pick<SetLog, 'id' | 'weight' | 'reps'> & {
  setNumber: number | null;
  change?: CommitChange;
};
type ActivityExercise = { name: string; sets: ActivitySet[]; pending: boolean; committed?: boolean };
type Routine = { name: string; exercises: Map<string, ActivityExercise> };
export type ActivityDay = { date: Date; routines: Map<string, Routine> };
export type HistorySort = 'best' | 'improved';

export function indexHistory(days: WorkoutDay[], logs: SetLog[], ids: Record<string, string>) {
  const entries = new Map<string, Entry>();
  for (const day of days) {
    for (const group of day.muscleGroups) {
      const muscle = muscleForGroupName(group.name);
      const title = muscle ? muscleNames[muscle] : group.name.trim() || 'Other exercises';
      for (const exercise of group.exercises) {
        entries.set(resolveId(ids, exercise.id), {
          name: exercise.name, routine: day.name, routineId: day.id, group: title,
        });
      }
    }
  }
  const sets = logs.map(log => {
    const exerciseId = resolveId(ids, log.exerciseId);
    if (!entries.has(exerciseId)) {
      entries.set(exerciseId, {
        name: log.exerciseName ?? 'Deleted exercise', routine: 'Routine unavailable',
        routineId: 'unassigned', group: 'Other exercises',
      });
    }
    return { ...log, exerciseId };
  });
  return { entries, sets, ids };
}

export type HistoryIndex = ReturnType<typeof indexHistory>;

export function activityByDate({ entries, sets, ids }: HistoryIndex, commits: ImprovementLog[]) {
  const days = new Map<string, ActivityDay>();
  // Commits identify exercises. Compare the final daily logs for every set
  // independently, even when only one of them triggered the commit.
  const previous = new Map<string, { date: string; latest: SetLog; prior?: SetLog }>();
  const delta = (value: number | null, prior: number | null) =>
    value == null || prior == null ? 0 : value - prior;
  function add(id: string, name: string | null, date: Date, set: ActivitySet, pending: boolean) {
    const key = toLocalDateStr(date);
    const entry = entries.get(id);
    const routineId = entry?.routineId ?? 'unassigned';
    const day = days.get(key) ?? { date, routines: new Map<string, Routine>() };
    const routine = day.routines.get(routineId) ?? {
      name: entry?.routine ?? 'Routine unavailable', exercises: new Map<string, ActivityExercise>(),
    };
    const exercise: ActivityExercise = routine.exercises.get(id) ?? {
      name: entry?.name ?? name ?? 'Deleted exercise', sets: [], pending: false,
    };
    // A commit is a single change, not an additional set. Keep it only for
    // older days with no matching set history.
    if (set.setNumber !== null || !exercise.sets.length) exercise.sets.push(set);
    exercise.pending ||= pending;
    routine.exercises.set(id, exercise);
    day.routines.set(routineId, routine);
    days.set(key, day);
    return exercise;
  }
  for (const log of [...sets].sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt))) {
    const date = new Date(log.loggedAt);
    const set: ActivitySet = { ...log };
    add(log.exerciseId, log.exerciseName, date, set, log.id.startsWith('pending-'));
    if (!log.setId) continue;
    const key = log.exerciseId + '|' + resolveId(ids, log.setId);
    const day = toLocalDateStr(date);
    const last = previous.get(key);
    const prior = last?.date === day ? last.prior : last?.latest;
    if (prior) {
      const weight = delta(log.weight, prior.weight);
      const reps = delta(log.reps, prior.reps);
      if (weight || reps) set.change = { weight, reps };
    }
    previous.set(key, { date: day, latest: log, prior });
  }
  for (const commit of commits) {
    const id = commit.exercise_id ? resolveId(ids, commit.exercise_id) : 'commit-' + commit.id;
    const date = new Date(commit.logged_at);
    const exercise = add(id, commit.exercises?.name ?? null, date, {
      id: commit.id, weight: commit.weight, reps: commit.reps, setNumber: null,
    }, !!commit.pending);
    exercise.committed = true;
  }
  for (const day of days.values()) {
    for (const routine of day.routines.values()) {
      for (const exercise of routine.exercises.values()) {
        exercise.sets.sort((a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0));
      }
    }
  }
  return days;
}

export function recentActivity(days: Map<string, ActivityDay>) {
  return [...days.entries()].sort(([a], [b]) => b.localeCompare(a)).slice(0, 7);
}

export function historyRows({ entries, sets }: HistoryIndex) {
  const rows = exerciseOverviews(sets);
  const tracked = new Set(rows.map(row => row.exerciseId));
  for (const row of rows) row.name = entries.get(row.exerciseId)?.name ?? row.name;
  for (const [exerciseId, entry] of entries) {
    if (!tracked.has(exerciseId)) rows.push({
      exerciseId, name: entry.name, sessions: 0, lastDate: '', bestWeight: 0,
      improvement: 0, trend: 'No sessions yet',
    });
  }
  return rows;
}

export function progressGroups(index: HistoryIndex, rows: ExerciseOverview[], query: string, sort: HistorySort) {
  const groups = new Map<string, ExerciseOverview[]>(muscleIds.map(id => [muscleNames[id], []]));
  for (const { group } of index.entries.values()) {
    if (!groups.has(group)) groups.set(group, []);
  }
  const sorted = sortOverviews(rows, query, sort);
  // A change needs at least two sessions. Keep missing measurements below
  // comparable results, even when a measured change is negative.
  const rank = (row: ExerciseOverview) => !row.sessions ? 2 : sort === 'improved' && row.sessions < 2 ? 1 : 0;
  sorted.sort((a, b) => rank(a) - rank(b));
  for (const row of sorted) {
    const entry = index.entries.get(row.exerciseId);
    if (entry) groups.get(entry.group)?.push(row);
  }
  return [...groups.entries()].filter(([, exercises]) => !query.trim() || exercises.length);
}
