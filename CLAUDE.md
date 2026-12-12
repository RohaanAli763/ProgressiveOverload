# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

GymYaki: a progressive-overload workout tracker. Expo ~57 managed + expo-dev-client, React Native 0.86, React 19, strict TypeScript, npm, Supabase (auth, Postgres, RLS). The user tests on Android with a dev build, so Expo Go may not work for native features.

## Working rules

- Read the relevant code before changing it. Never assume file structure, dependencies or existing implementations.
- Follow existing conventions and reuse existing components/helpers. Keep diffs small and focused: no refactors, renames or restyling beyond what was asked.
- Ask when requirements are ambiguous. For changes touching many files, propose a plan first.
- Never modify environment variables (`.env`), database schemas or API contracts without explicit approval.
- Do not commit unless asked. Commit messages are short, lowercase, informal, no prefix and no trailing period.
- Keep end-of-turn summaries to a few lines.

## Verification

There is no format script. After changes run `npx tsc --noEmit` (not scripted in package.json), `npm run lint` (ESLint via `expo lint`) and `npm test` (Jest with `jest-expo`; tests sit next to the code as `*.test.ts`), and fix errors you introduced. Pure logic goes in `app/lib/` (e.g. `commits.ts`) so it can be unit-tested; add tests when you change it. `npm install` needs `--legacy-peer-deps` because `jest-expo` wants `@react-native/jest-preset` ^0.86.3 while `react-native` 0.86.2 pins 0.86.2. Some lint problems already exist (e.g. a `set-state-in-effect` error in `WorkoutDetail.tsx`); leave them unless asked. UI is verified by the user on Android.

## Database

- `supabase/schema.sql` is the source of truth for the current schema. It is applied by hand in the Supabase SQL editor.
- New DB changes go in numbered files under `supabase/migrations/` for the user to apply. Do not edit `schema.sql` directly, and never apply SQL yourself.
- `architecture.md` and `prd.md` are outdated (they mention `workout_sessions`/`workout_sets`, which don't exist). Ignore them and trust the schema and the code.
- Env vars: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_APP_NAME` in a gitignored `.env`.

## Architecture gotchas

- There is no navigation library. `app/Main.tsx` holds all top-level state and conditionally renders full-screen overlays (`WorkoutDetail`, `AddWorkout`) with `useState`. There is no back stack and no Android back-button handling. State is plain `useState` and prop drilling.
- Shared types (`WorkoutDay`, `MuscleGroup`, `Exercise`, `ExerciseSet`) are exported from `app/screens/Home.tsx` and imported elsewhere.
- All Supabase access goes through `app/services/workoutService.ts`, but screens never call its write functions directly: every write goes through `app/services/offlineSync.ts` (`saveSet`/`deleteSet`, `saveDay`/`deleteDay`), which queues on the phone and syncs in order (offline-first). The caller updates its own state first. Offline-capable reads: `refreshWorkoutDays`, `getSetLogs`, `getImprovements`.
- Locally created items have prefixed ids (`wd-` days, `mg-` muscle groups, `ex-` exercises, `new-` sets). Keep them: the offline queue maps phone ids to UUIDs it picks (`ids` / `resolveId`), and routines sync via `syncWorkoutDay` (upsert by id). The pure queue logic is `app/lib/offlineQueue.ts`.
- The "previous" weight x reps is stored as a text string in `exercise_sets.notes`; the client copies old values into it on save.
- `saveWorkoutDay`/`updateWorkoutDay` (now unused, replaced by `syncWorkoutDay`) log errors and continue instead of rolling back. Unique names are checked on the phone in `AddWorkout` because saving no longer waits for the server. Unique constraints: `workout_days (user_id, name)`, `muscle_groups (workout_day_id, name)`, `exercises (muscle_group_id, name)`, `exercise_sets (exercise_id, set_number)`.

## "Commits" (progressive overload) logic

- Lives in the DB, not the client: trigger `trigger_log_exercise_set_improvement` calls `public.log_set_improvement()` AFTER UPDATE on `exercise_sets`.
- It inserts a `workout_improvements` row when a set's weight or reps change, unless that user already has one for that exercise today. So at most one commit per exercise per day, however many sets are edited. Set INSERTs never create commits. The trigger does not check for an increase, so a decrease also counts.
- The trigger's day boundary is UTC, but `History.tsx` buckets by local date (`toLocalDateStr`), so a timezone mismatch is possible.

## Style

- Function components with hooks. Default export per screen, named exports for services. Screens are PascalCase files, services are camelCase.
- Styling is `StyleSheet.create` at the bottom of each file. The UI is dark only, with **solid colors only** (the user rejected translucency, glows and gradients) and **no outlines**: panels stand out by fill (`#1c1c1e` on black, `#2c2c2e` inside panels), rounded corners, pill buttons. Borders are kept only where they mean something (the set tick circle, today's calendar cell, the wheel's selection band) and in high contrast mode. Palette (iOS system dark colors): bg `#000000`, cards `#1c1c1e`, inner fills `#2c2c2e`, borders `#38383a`, text `#e5e5ea`/`#ffffff`, muted `#98989f`, accent `#409cff`, green `#30d158` (filled buttons `#228639`), orange `#ff9f0a`, red `#ff453a` (filled `#d70015`). Build with the shared components in `app/components/ui/` (`GlassCard`, `GlassPressable`, `GlassButton`, `GlassIconButton`, `GlassChip`, `GlassSheet`, `AppBackground`) and the tokens in `app/theme/glass.ts` rather than inventing new values. They handle high contrast themselves. The "glass" names are left over from a translucent version; no blur. Tab screens pad their bottom with `TAB_SCREEN_BOTTOM_PADDING`.
- Animated values: `useState(() => new Animated.Value(x))`, not `useRef(...).current` (lint rule `react-hooks/refs`).
- Fonts: Montserrat (`_700Bold`, `_800ExtraBold`, `_900Black`) for headings, titles, labels and buttons; Inter (`Inter_400Regular`, `_500Medium`, `_600SemiBold`) for descriptions and body text, not Montserrat Regular. Give text an explicit `lineHeight` (~1.45× size; `typography` presets in `theme/glass.ts`), keep descriptions at 13px+ and nothing under 12px, and leave 4px+ between a title and the line under it. No lineHeight on single-line TextInputs. Headings are uppercase with letterSpacing. Icons come from MaterialIcons.
- Pressables use `style={({pressed}) => [..., pressed && styles.pressed]}` (opacity 0.75, optionally a slight scale).
- Services catch errors, `console.error` with a `[Supabase]` prefix and return fallbacks (`[]`, `false`). Screens show user-facing errors with `Alert.alert`.
