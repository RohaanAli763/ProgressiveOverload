import type { WorkoutDay } from '../screens/Home';
import { muscleIds, muscleNames } from '../components/anatomy/statusData';
import { muscleForGroupName } from './statusProgress';
import { resolveId } from './offlineQueue';
import { toLocalDateStr } from './commits';
import { exerciseOverviews, sortOverviews, type ExerciseOverview, type SetLog } from './progress';

export type ImprovementLog = {
  id: string;
  exercise_id?: string | null;
  weight: number | null;
  reps: number | null;
  logged_at: string;
  exercises: { name: string } | null;
  pending?: boolean;
};

type Entry = { name: string; routine: string; routineId: string; group: string };
type ActivitySet = Pick<SetLog, 'id' | 'weight' | 'reps'> & { setNumber: number | null };
type ActivityExercise = { name: string; sets: ActivitySet[]; pending: boolean };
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
  function add(id: string, name: string | null, date: Date, set: ActivitySet, pending: boolean) {
    const key = toLocalDateStr(date);
    const entry = entries.get(id);
    const routineId = entry?.routineId ?? 'unassigned';
    const day = days.get(key) ?? { date, routines: new Map<string, Routine>() };
    const routine = day.routines.get(routineId) ?? {
      name: entry?.routine ?? 'Routine unavailable', exercises: new Map<string, ActivityExercise>(),
    };
    const exercise = routine.exercises.get(id) ?? {
      name: entry?.name ?? name ?? 'Deleted exercise', sets: [], pending: false,
    };
    // A commit is a single change, not an additional set. Keep it only for
    // older days with no matching set history.
    if (set.setNumber === null && exercise.sets.length) return;
    exercise.sets.push(set);
    exercise.pending ||= pending;
    routine.exercises.set(id, exercise);
    day.routines.set(routineId, routine);
    days.set(key, day);
  }
  for (const set of sets) {
    add(set.exerciseId, set.exerciseName, new Date(set.loggedAt), set, set.id.startsWith('pending-'));
  }
  for (const commit of commits) {
    // Predicted offline commits already have a pending set in the merged logs.
    if (commit.pending) continue;
    const id = commit.exercise_id ? resolveId(ids, commit.exercise_id) : 'commit-' + commit.id;
    add(id, commit.exercises?.name ?? null, new Date(commit.logged_at), {
      id: commit.id, weight: commit.weight, reps: commit.reps, setNumber: null,
    }, false);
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
