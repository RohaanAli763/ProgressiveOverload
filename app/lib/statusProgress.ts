import type { WorkoutDay } from '../screens/Home';
import { muscleIds, muscleNames, placeholderSuggestion, type Muscle, type MuscleProgress, type ProgressChart } from '../components/anatomy/statusData';
import { toLocalDateStr } from './commits';
import { resolveId } from './offlineQueue';
import { dailySeries, shortDate, type SetLog } from './progress';

const normalize = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const aliases: Record<Muscle, string[]> = {
  chest: ['pecs', 'pectorals'], shoulders: ['delts', 'deltoids'],
  biceps: ['bicep'], triceps: ['tricep'], forearms: ['forearm'],
  abs: ['abdominals', 'rectus abdominis'], obliques: ['oblique'],
  'upper-back': ['upper back', 'upper back and traps', 'traps', 'trapezius'],
  lats: ['latissimus dorsi'], 'lower-back': ['low back', 'lumbar'],
  glutes: ['gluteals', 'glute'], quads: ['quadriceps', 'quad'],
  hamstrings: ['hamstring', 'hams'], calves: ['calf'],
};
const groupRegions = new Map(muscleIds.flatMap((id) =>
  [muscleNames[id], ...aliases[id]].map((name) => [normalize(name), id] as const)));

export const muscleForGroupName = (name: string) => groupRegions.get(normalize(name));

type HistoryState = 'loading' | 'ready' | 'unavailable';
type ExerciseCharts = { chart: ProgressChart; latestDate: string };

function chartFor(logs: SetLog[], exercise: { id: string; name: string }, routine: string): ExerciseCharts | null {
  const validLogs = logs.filter((log) => Number.isFinite(new Date(log.loggedAt).getTime()));
  const weights = dailySeries(validLogs.filter((log) => log.weight !== null && Number.isFinite(log.weight) && log.weight > 0));
  const reps = new Map<string, number>();
  if (!weights.length) {
    for (const log of validLogs) {
      if (log.reps === null || !Number.isFinite(log.reps) || log.reps <= 0) continue;
      const date = toLocalDateStr(new Date(log.loggedAt));
      reps.set(date, Math.max(reps.get(date) ?? 0, log.reps));
    }
  }
  const series = weights.length ? weights.map(({ date, bestWeight }) => [date, bestWeight] as const) :
    [...reps.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (!series.length) return null;
  return {
    latestDate: series[series.length - 1][0],
    chart: {
      id: exercise.id,
      exercise: exercise.name,
      routine,
      metric: weights.length ? 'Top weight per day' : 'Most reps in a set per day',
      unit: weights.length ? 'kg' : 'reps',
      points: series.map(([date, value]) => ({ label: shortDate(date), value })),
    },
  };
}

export function buildStatusProgress(days: WorkoutDay[], logs: SetLog[], ids: Record<string, string>, history: HistoryState) {
  const byExercise = new Map<string, SetLog[]>();
  for (const log of logs) {
    const id = resolveId(ids, log.exerciseId);
    const list = byExercise.get(id) ?? [];
    list.push(log);
    byExercise.set(id, list);
  }

  const targeted = new Set<Muscle>();
  const unmappedGroups = new Set<string>();
  const byMuscle = new Map<Muscle, ExerciseCharts[]>();
  for (const day of days) {
    for (const group of day.muscleGroups) {
      if (!group.exercises.length) continue;
      const muscle = muscleForGroupName(group.name);
      if (!muscle) {
        unmappedGroups.add(group.name);
        continue;
      }
      targeted.add(muscle);
      for (const exercise of group.exercises) {
        const logsForExercise = byExercise.get(resolveId(ids, exercise.id));
        if (!logsForExercise) continue;
        const result = chartFor(logsForExercise, exercise, day.name);
        if (!result) continue;
        const charts = byMuscle.get(muscle) ?? [];
        charts.push(result);
        byMuscle.set(muscle, charts);
      }
    }
  }

  const progress = {} as Record<Muscle, MuscleProgress>;
  for (const muscle of muscleIds) {
    const charts = (byMuscle.get(muscle) ?? []).sort((a, b) => b.latestDate.localeCompare(a.latestDate))
      .map(({ chart }) => chart);
    const hasTarget = targeted.has(muscle);
    let status: MuscleProgress['status'];
    let summary: string;
    if (charts.length) {
      // Temporary trend until goals are defined. Compare each exercise in its own units.
      const comparable = charts.filter(({ points }) => points.length >= 2);
      const down = comparable.filter(({ points }) =>
        points[points.length - 1].value < points[points.length - 2].value).length;
      const count = comparable.length;
      status = !count ? 'logged' : down > count / 2 ? 'below-goal' : 'on-track';
      summary = count
        ? `${count - down} of ${count} ${count === 1 ? 'exercise' : 'exercises'} held steady or improved over the last two sessions.`
        : 'Log the same exercise on another day to see a trend.';
    } else if (history === 'loading') {
      status = 'loading';
      summary = 'Checking your workout history.';
    } else if (history === 'unavailable') {
      status = 'unavailable';
      summary = 'Your workout history couldn’t be loaded. Reopen Status to try again.';
    } else if (hasTarget) {
      status = 'unlogged';
      summary = 'Your routine targets this muscle. Log a set to see progress here.';
    } else {
      status = 'untargeted';
      summary = 'No exercises are assigned to this muscle in your routines.';
    }
    progress[muscle] = { status, summary, charts, suggestion: placeholderSuggestion };
  }
  return { progress, unmappedGroups: [...unmappedGroups] };
}
