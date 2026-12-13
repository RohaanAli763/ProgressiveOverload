import type { Palette } from '../../theme/tokens';

export const muscleNames = {
  chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps',
  forearms: 'Forearms', abs: 'Abs', 'upper-back': 'Upper back & traps',
  lats: 'Lats', 'lower-back': 'Lower back', glutes: 'Glutes', quads: 'Quads',
  hamstrings: 'Hamstrings', calves: 'Calves', obliques: 'Obliques',
} as const;

export type Muscle = keyof typeof muscleNames;
export type ProgressStatus = 'on-track' | 'below-goal' | 'untargeted' | 'logged' | 'unlogged' | 'loading' | 'unavailable';
export const statusLabels = {
  'on-track': 'On track', 'below-goal': 'Declining', untargeted: 'Not targeted',
  logged: 'Needs another session', unlogged: 'No logs yet', loading: 'Loading history', unavailable: 'History unavailable',
} satisfies Record<ProgressStatus, string>;
export function statusColor({ muscles }: Palette, status: ProgressStatus) {
  if (status === 'on-track') return muscles.good;
  if (status === 'below-goal') return muscles.declining;
  if (status === 'untargeted') return muscles.idle;
  return muscles.neutral;
}

export type ProgressChart = {
  id: string;
  exercise: string;
  unit: string;
  goal?: number;
  routine?: string;
  metric?: string;
  points: { label: string; value: number }[];
};

export type MuscleProgress = {
  status: ProgressStatus;
  summary: string;
  suggestion: string;
  charts: ProgressChart[];
};

const sampleExercises: Record<Muscle, [string, string]> = {
  chest: ['Bench press', 'Incline dumbbell press'],
  shoulders: ['Overhead press', 'Lateral raise'],
  biceps: ['Barbell curl', 'Incline curl'],
  triceps: ['Cable pushdown', 'Overhead extension'],
  forearms: ['Wrist curl', 'Reverse curl'],
  abs: ['Cable crunch', 'Weighted crunch'],
  obliques: ['Dumbbell side bend', 'Cable woodchop'],
  'upper-back': ['Cable row', 'Dumbbell shrug'],
  lats: ['Lat pulldown', 'Single arm pulldown'],
  'lower-back': ['Back extension', 'Good morning'],
  glutes: ['Hip thrust', 'Cable kickback'],
  quads: ['Back squat', 'Leg press'],
  hamstrings: ['Romanian deadlift', 'Leg curl'],
  calves: ['Standing calf raise', 'Seated calf raise'],
};

export const placeholderSuggestion = 'For example: maintain your current weight next session.';

export const muscleIds = Object.keys(muscleNames) as Muscle[];
export function isMuscle(name: string): name is Muscle {
  return Object.prototype.hasOwnProperty.call(muscleNames, name);
}

export function sampleProgress(muscle: Muscle): MuscleProgress {
  if (muscle === 'forearms' || muscle === 'lower-back' || muscle === 'calves') return {
    status: 'untargeted', summary: 'No exercises in your routine target this region yet.',
    suggestion: 'Add an exercise to start tracking progress.', charts: [],
  };
  const onTrack = muscleIds.indexOf(muscle) % 3 !== 1;
  const starts: Partial<Record<Muscle, number>> = { chest: 50, quads: 60, glutes: 55, hamstrings: 45, lats: 40 };
  return {
    status: onTrack ? 'on-track' : 'below-goal',
    summary: onTrack ? 'Your latest sessions are meeting the goal.' : 'Your latest sessions are below the goal.',
    suggestion: onTrack ? 'Maintain your current weight for the next session.' : 'Try a lighter weight for the next session.',
    charts: sampleExercises[muscle].map((exercise, index) => {
      const start = (starts[muscle] ?? 25) - index * 10;
      return {
        id: exercise, exercise, unit: 'kg', goal: start + 7.5,
        points: (onTrack ? [0, 2.5, 7.5, 10] : [7.5, 5, 5, 2.5]).map((delta, week) =>
          ({ label: ['Nov 17', 'Nov 24', 'Dec 1', 'Dec 8'][week], value: start + delta })),
      };
    }),
  };
}
