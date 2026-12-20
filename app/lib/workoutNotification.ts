// Pure helpers for the ongoing workout notification (Android): what it shows, built from the
// running workout. The native side only displays this state and ticks the clocks by itself.
import type { WorkoutDay } from '../screens/Home';
import { doneKey, type DoneSet, type Rest } from './session';

export type NotificationExercise = { name: string; done: number; total: number };

export type WorkoutNotificationState = {
  title: string; // routine name
  startedAt: number; // ms
  exercises: NotificationExercise[]; // routine order, exercises with no sets left out
  current: string | null; // first exercise not fully done, null when everything is done
  doneSets: number;
  totalSets: number;
  rest: Rest | null;
  restDuration: number; // seconds, the native +/- clamps against it
};

type SetLike = { setNumber: number };

export function buildNotificationState(
  day: WorkoutDay,
  setsMap: Record<string, SetLike[]>,
  doneSets: Record<string, DoneSet>,
  session: { startedAt: number } | null,
  rest: Rest | null,
  restDuration: number
): WorkoutNotificationState | null {
  if (!session) return null;
  const exercises: NotificationExercise[] = [];
  for (const group of day.muscleGroups) {
    for (const ex of group.exercises) {
      const sets = setsMap[ex.id] ?? [];
      if (sets.length === 0) continue;
      exercises.push({
        name: ex.name,
        done: sets.filter((set) => doneSets[doneKey(ex.id, set.setNumber)]).length,
        total: sets.length,
      });
    }
  }
  return {
    title: day.name,
    startedAt: session.startedAt,
    exercises,
    current: exercises.find((ex) => ex.done < ex.total)?.name ?? null,
    doneSets: exercises.reduce((n, ex) => n + ex.done, 0),
    totalSets: exercises.reduce((n, ex) => n + ex.total, 0),
    rest,
    restDuration,
  };
}

// The list shown in the expanded notification: done, current (first unfinished) and to do.
export function exerciseLines(
  exercises: NotificationExercise[],
  current: string | null,
  max = 6
): string[] {
  const line = (ex: NotificationExercise) => {
    const mark = ex.done >= ex.total ? '✓' : ex.name === current ? '▸' : '•';
    return `${mark} ${ex.name}  ${ex.done}/${ex.total}`;
  };
  if (exercises.length <= max) return exercises.map(line);
  const shown = exercises.slice(0, max - 1).map(line);
  return [...shown, `+${exercises.length - (max - 1)} more`];
}
