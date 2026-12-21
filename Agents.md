# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

GymYaki: a progressive-overload workout tracker. Expo ~57 managed + expo-dev-client, React Native 0.86, React 19, strict TypeScript, npm, Supabase (auth, Postgres, RLS). The user tests on Android with a dev build, so Expo Go may not work for native features. iOS is built by a GitHub workflow (see "Builds").

## Working rules

- Read the relevant code before changing it. Never assume file structure, dependencies or existing implementations.
- Follow existing conventions and reuse existing components/helpers. Keep diffs small and focused: no refactors, renames or restyling beyond what was asked.
- Ask when requirements are ambiguous. For changes touching many files, propose a plan first.
- Never modify environment variables (`.env`), database schemas or API contracts without explicit approval.
- Do not commit unless asked. Commit messages are short, lowercase, informal, no prefix and no trailing period.
- Keep end-of-turn summaries to a few lines.
- **Keep the docs current in the same change.** When you add or change a feature, a native module, a convention or a thing the user must do (rebuild, migration), update this file and `HANDOFF.md` before finishing, not later. A friend and other models work from these files.

## Verification

There is no format script. After changes run `npx tsc --noEmit` (not scripted in package.json), `npm run lint` (ESLint via `expo lint`) and `npm test` (Jest with `jest-expo`; tests sit next to the code as `*.test.ts`), and fix errors you introduced. Pure logic goes in `app/lib/` (e.g. `commits.ts`) so it can be unit-tested; add tests when you change it. `npm install` needs `--legacy-peer-deps` because `jest-expo` wants `@react-native/jest-preset` ^0.86.3 while `react-native` 0.86.2 pins 0.86.2. Lint currently has 0 errors and 2 warnings (unused `EditRoutineModal` and `setWorkoutDay` in `WorkoutDetail.tsx`); leave existing ones unless asked, but new code must not add any. The React Compiler lint rules (`react-hooks/refs`, `purity`, `immutability`) are strict: don't read or write `ref.current` during render, and keep impure calls out of render paths. UI is verified by the user on devices; Claude cannot run Android or iOS here.

## Database

- `supabase/schema.sql` is the source of truth for the current schema. It is applied by hand in the Supabase SQL editor.
- New DB changes go in numbered files under `supabase/migrations/` for the user to apply. Do not edit `schema.sql` directly, and never apply SQL yourself.
- `architecture.md` and `prd.md` are outdated (they mention `workout_sessions`/`workout_sets`, which don't exist). Ignore them and trust the schema and the code.
- Env vars: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_APP_NAME` in a gitignored `.env`.

## Architecture gotchas

- There is no navigation library. `app/Main.tsx` holds all top-level state and conditionally renders full-screen overlays (`WorkoutDetail`, `AddWorkout`) with `useState`. There is no back stack; `Main` handles the Android back button itself (overlay, then Home tab, then exit) and `WorkoutDetail` registers its own handler. State is plain `useState` and prop drilling.
- Tabs (`components/TabBar.tsx`, `TAB_ORDER`): Home (workout list), Status (3D muscle map, `screens/Status.tsx`, `components/anatomy/`, see `docs/STATUS_ANATOMY.md`), Food (calories and protein, `screens/Food.tsx`, `services/nutritionService.ts`, `lib/nutrition.ts`, `lib/intake.ts`), History. Account is opened from the header. Swiping between tabs is off on Status (it rotates the model) and while a food form is open.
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
- Styling is `StyleSheet.create` at the bottom of each file, **colors come from the theme system, never hard-coded hex**. `app/theme/tokens.ts` defines three themes (`volt` dark/lime, `apex` light/red, `dusk` dark/purple), the `Palette` type and `highContrastPalette`. In a component use `useTheme()` (current palette) or `useA11y().colors`; for module-level styles use `themed((p) => StyleSheet.create({...}))` from `app/accessibility/A11yContext.tsx`, which returns a hook (`const styles = useStyles()`). The user picks the theme in Account and turns on high contrast in Accessibility settings (high contrast overrides the theme). Solid colors only (no translucency, glows or gradients) and no outlines: panels stand out by fill (`surface`, `raised`), rounded corners, pill buttons; borders only where they mean something (set tick circle, today cell, wheel band) and in high contrast. Build with the shared components in `app/components/ui/` (`GlassCard`, `GlassPressable`, `GlassButton`, `GlassIconButton`, `GlassChip`, `GlassSheet`, `AppBackground`). `app/theme/glass.ts` now holds only `glass` (border and scrim values), `colors.muted`, `radii`, `fonts`, `typography` and the tab-bar constants. The "glass" names are left over from a translucent version; no blur. Tab screens pad their bottom with `TAB_SCREEN_BOTTOM_PADDING`. Any new color goes into all three themes in `tokens.ts` (there is a test, `tokens.test.ts`, for contrast).
- Animated values: `useState(() => new Animated.Value(x))`, not `useRef(...).current` (lint rule `react-hooks/refs`).
- Fonts: Montserrat (`_700Bold`, `_800ExtraBold`, `_900Black`) for headings, titles, labels and buttons; Inter (`Inter_400Regular`, `_500Medium`, `_600SemiBold`) for descriptions and body text, not Montserrat Regular. Give text an explicit `lineHeight` (~1.45× size; `typography` presets in `theme/glass.ts`), keep descriptions at 13px+ and nothing under 12px, and leave 4px+ between a title and the line under it. No lineHeight on single-line TextInputs. Headings are uppercase with letterSpacing. Icons come from MaterialIcons.
- Pressables use `style={({pressed}) => [..., pressed && styles.pressed]}` (opacity 0.75, optionally a slight scale).
- Services catch errors, `console.error` with a `[Supabase]` prefix and return fallbacks (`[]`, `false`). Screens show user-facing errors with `Alert.alert`.

## Native module and builds

- Anything that adds a native library (`expo-gl`, `expo-sensors`, the local module, the iOS widget target) needs a **new dev build**; JS-only changes only need a Metro reload. Tell the user which one it is. `npm install` / `npx expo install` need `--legacy-peer-deps`, and `expo install` may pick SDK 58 versions: pin `~57.x` by hand. `npx expo prebuild` rewrites the `android`/`ios` scripts in `package.json` (to `expo run:*`): revert with `git checkout package.json` and delete the generated `android/` and `ios/` folders (both gitignored).
- Android dev build: `eas build --profile development --platform android` (`eas.json`, APK, `developmentClient`). EAS uploads a shallow git clone minus what `.easignore` lists (`.git`, `design/`, `scripts/`, `docs/` and a copy of `.gitignore`; EAS uses it instead of `.gitignore`). Keep the copy in sync when `.gitignore` changes. `design/` (Blender files) is not used at runtime; only `scripts/prepare-status-model.cjs` reads `design/anatomy/v4/atlas.glb`.
- iOS: `.github/workflows/ios-unsigned.yml` builds an unsigned ipa on macOS (`expo prebuild`, `pod install`, `xcodebuild`), run from the Actions tab or by an `ios-*` tag (annotated tag with message `dev` = Debug dev build). The user sideloads it (Sideloadly, free Apple ID). Claude cannot compile Swift here, so iOS native code is unverified until that workflow passes.
- `git push` needs the user's credentials; Claude cannot push (no credential helper, `gh` not logged in). Commit, then ask the user to push.

## Workout notification (`modules/workout-notification/`)

A local Expo module (autolinked from `modules/`), same JS API on both platforms (`index.ts`): `updateWorkoutNotification`, `stopWorkoutNotification`, `setAppForeground`, `getNotificationRest`, `addRestListener`, `ensureNotificationPermission`, `workoutNotificationAvailable`. It uses `requireOptionalNativeModule`, so an older dev build without it just does nothing.

- **JS side:** `app/lib/workoutNotification.ts` (pure, tested) builds the state from the running workout; `WorkoutDetail.tsx` sends it on every change and stops it on finish/cancel/unmount. The native side only displays it and ticks the clocks from timestamps. `adjustRest` and `MAX_REST_SEC` live in `app/lib/session.ts`; the Android service and iOS controller mirror those rules, so change all three together.
- **Android:** a foreground service (`WorkoutService.kt`, type `specialUse`) with a custom RemoteViews notification (chronometer for elapsed time and rest countdown, exercise list, `-15s` / `+15s` / `Skip` buttons while resting). Channels `workout` (low importance) and `rest_over` (high; posts the "Rest over" alert only while the app is in the background, plus a wake lock until it fires). Android 13+ needs the POST_NOTIFICATIONS permission: `handleStartWorkout` awaits `ensureNotificationPermission()` first because a notification posted before the grant is dropped.
- **iOS:** a Live Activity. The module is `ios/WorkoutNotificationModule.swift` + `WorkoutController.swift` (ActivityKit, a local "rest over" notification, stale-activity cleanup); `RestIntents.swift` has the real `LiveActivityIntent`s (they run in the app process). The widget extension is `targets/workout-activity/` (built by `@bacons/apple-targets`, `expo-target.config.js`): `WorkoutAttributes.swift` and `RestIntents.swift` there are **copies that must stay identical in shape and names** to the ones in the module (ActivityKit matches by name). Buttons need iOS 17; the Live Activity needs 16.2. `app.json` has `NSSupportsLiveActivities`. See `HANDOFF.md` for native build and device verification status.
- The first time, `ensureNotificationPermission()` shows our own explanation popup and then the system prompt (flag `workoutNotification.permissionExplained` in AsyncStorage; "Not now" asks again next time).

### Timer appearance and food entry

- The workout notification payload carries the active palette, including the high-contrast override. iOS applies it to the Live Activity and uses an accent suitable for the Dynamic Island's black background. Rest uses one countdown/progress row. Android themes the custom content and keeps the collapsed view at two rows while resting. Both changes need new native dev builds.
- Food entry reuses the workout number wheels, exact entry, haptics and optional microphone. Food commands use calories and protein, accept “save” or “cancel,” and leave omitted amounts alone. A food name and calories are still required. Saved protein can be zero or omitted. Changes to the food form alone can reload from Metro on a build with speech recognition.
- The nutrition setup and weight update use compact wheels for body measurements. The metric/imperial selector changes entry units while profile storage stays in kg and cm. Setup can fill age, weight and height by voice. New food entries start at an editable 600 kcal, with 50 kcal wheel steps and exact typing.

## Shake to undo

- `app/input/useShakeUndo.ts`: `useShakeUndo(handler)` registers a screen; one shared accelerometer (`expo-sensors`, loaded lazily so a build without it just disables shake) feeds `lib/shake.ts` (3 hard jolts in under a second, tested). A shake goes to the most recently mounted screen; if its handler returns `false` (nothing to undo) the next one down gets it. `<ShakeUndo onShake=... />` does the same for code that sits after an early return. Setting: `shakeUndo` in `lib/a11yPrefs.ts` (on by default, switch in Accessibility settings). Shake is always an extra way to undo, never the only one.
- `lib/undoStack.ts` (tested): newest-first stack of `{label, undo(): boolean}`; entries that no longer apply return `false` and are skipped.
- Wired in: `WorkoutDetail` (tick -> untick + cancel rest; weight/reps edit -> old numbers, PR and bests restored; delete set -> restore while the snackbar shows), `Main` (deleted routine, within the snackbar window), `Food` (deleted entry, same window), `AddWorkout` (removed muscle group or exercise, until you leave the screen). `components/accessible/Toast.tsx` says what was undone. An undone tick or edit leaves its `set_logs` history row (progress charts still count it).
- New undoable actions should push onto the screen's stack (or return from its shake handler) and be listed here.
