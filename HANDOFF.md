# Handoff (2026-12-22, session 4)

Read `Agents.md` first (it is the CLAUDE.md for this repo: rules, conventions, architecture), then `plan.md` (roadmap, phases 0-8). This file says where the project is now and what is unverified. The previous handoff (2026-11-28, offline queue and UI restyle) is in git history: `git log --oneline -- HANDOFF.md`, then `git show <commit>:HANDOFF.md`.

## State
- Branch `me` = `origin/me` at `37e4543` ("added shake to undo features"); everything below is committed and pushed. `main` on GitHub has the friend's work merged in; local `main` may be behind, run `git pull`.
- Checks: `npx tsc --noEmit` clean, `npm test` 166 passing, `npm run lint` 0 errors and 2 old warnings (unused `EditRoutineModal` and `setWorkoutDay` in `WorkoutDetail.tsx`).
- **Not verified on a device:** the Android notification fix (see below), the permission explainer popup, shake to undo, and the iOS Live Activity. An earlier unsigned iOS Debug build passed on GitHub Actions.

## What happened since the last handoff
1. **Friend's work merged** (branch `status-anatomy`, author Helebele): a Status tab with a 3D muscle model (`expo-gl`, `three`, `screens/Status.tsx`, `components/anatomy/`, `docs/STATUS_ANATOMY.md`) and a new theme system (`volt` / `apex` light / `dusk`, `app/theme/tokens.ts`). Merging it over the user's Food work left 28 type errors; fixed by restoring the Status tab in `Main.tsx` / `TabBar.tsx` and moving every Food screen and component onto the theme system. Details in `Agents.md` (Style).
2. **Food tab** (calories and protein): `screens/Food.tsx`, `components/food/`, `services/nutritionService.ts`, `lib/nutrition.ts`, `lib/intake.ts`, tables in `supabase/migrations/002_food.sql`.
3. **`.easignore`** so EAS uploads about 6 MB instead of 106 MB (excludes `.git`, `design/`, `scripts/`, `docs/`).
4. **Ongoing workout notification** on Android and a **Live Activity** on iOS (`modules/workout-notification/`, `targets/workout-activity/`): elapsed time, current/next exercise, rest countdown, -15s / +15s / Skip, "Rest over" alert. Design and file map in `Agents.md` (Workout notification).
   - The user saw the permission prompt but no notification. Cause found: the first notification was posted before the permission was granted and Android drops it. Fixed by awaiting the permission in `handleStartWorkout` (JS only). **Not yet confirmed working by the user.** If it still doesn't show, get `adb logcat | grep -i "WorkoutNotification\|WorkoutService"` with the phone on USB, and check the app's notification settings (the channel is low importance, so it may sit in the "Silent" section) and battery restrictions (some OEMs kill the service).
   - A first-time explanation popup now precedes the system permission prompt.
5. **Shake to undo** (`app/input/useShakeUndo.ts`, `lib/shake.ts`, `lib/undoStack.ts`, `components/accessible/Toast.tsx`, setting "Shake to undo"): undoes a ticked set (and its rest timer), a weight/reps edit, a deleted set, a deleted routine, a deleted food entry, and removed muscle groups/exercises in the routine editor. Limits: deletes can be undone only while the 5 s snackbar shows; the `set_logs` history row from a mistaken tick or edit stays. See `Agents.md` (Shake to undo).

## User still has to do

- The prior iOS Debug IPA workflow passed on `main` at `0c51141`. The follow-up timer changes need new dev builds on both platforms. Check Apex, a dark theme and high contrast before and during rest, including the iOS Dynamic Island and Android's collapsed notification. Try large system text, −15s, +15s and Skip.
- Food add/edit now uses workout-style wheels, long-press exact entry, haptic confirmation and optional nutrition voice entry. Verify a blank protein value stays blank, explicit zero stays zero, and edit/recent/voice saves keep the selected day and meal.
- Nutrition setup uses compact age, weight and height wheels with metric/imperial entry, exact typing and optional voice input. Weight update reuses the weight wheel. New food entries start at 600 kcal in 50 kcal steps. These are JS changes and can load through Metro on a speech-enabled dev build.

1. **Rebuild the Android dev build** (`eas build --profile development --platform android`): new native code since the last build is `expo-sensors` (shake); `expo-gl` and the notification module may already be in the installed build (the permission prompt appearing proves the module is). Reload from Metro (`npx expo start`) is enough for JS-only changes like the permission-timing fix.
2. **Build iOS**: run the "iOS unsigned ipa" workflow (Actions tab) or push an `ios-*` tag. It now also builds the `workout-activity` extension. If it fails, the annotated errors in the run are the lead; fix Swift without a Mac by reading them. Then sideload with Sideloadly: the extension is a second app ID, and a free Apple ID limits how many can be registered, so signing the extension is the biggest risk. `ios.appleTeamId` is not set (the plugin warns; harmless for the unsigned CI build).
3. **Apply `supabase/migrations/001_set_logs.sql` and `002_food.sql`** in the Supabase SQL editor if not done (Claude never applies SQL).
4. **Test on devices** (checklists):
   - Android: start a workout (explainer popup, then system prompt); notification appears with elapsed time; tick a set, the rest countdown and buttons work from the shade and lock screen; background the app until rest ends (alert); finishing or cancelling removes it. Shake: tick a set then shake (set unticks, rest stops); edit weight and shake; delete a set and shake within 5 s; delete a routine on Home and a food entry and shake; remove a muscle group in the editor and shake; try the "Shake to undo" switch; check normal walking or putting the phone down doesn't trigger it.
   - iOS (iOS 17+ best): Live Activity on lock screen and Dynamic Island, ticking timers, buttons in the background, rest-over local notification when locked, stale activity removed after killing the app; on 16.x there are no buttons.

## Decisions made
- iOS deployment target for the widget and the module code is 16.2 (`ActivityContent` needs it); 16.1 devices get nothing.
- The iOS "rest over" alert is a local notification (iOS suspends the app so nothing can run at the end of rest); while the app is open the in-app `RestTimer` alerts instead (the `> 2000 ms` late check in `handleRestFinished` prevents a double alert).
- Shake needs three jolts in under a second (`SHAKE_DEFAULTS` in `lib/shake.ts`); tune there if it feels off.

## Known gaps / ideas
- No "next set suggestion" (weight/reps proposed from past sessions and e1RM): the app tracks progressive overload but never recommends. Obvious next feature.
- `EditRoutineModal` in `WorkoutDetail.tsx` is dead code (never rendered); group removal happens in `AddWorkout`.
- `saveWorkoutDay` / `updateWorkoutDay` / `saveExerciseSets` in `workoutService.ts` are unused.
- Editing the same routine on two phones while offline: last write wins.
- `architecture.md` and `prd.md` are outdated; trust the schema and the code.
- The Live Activity cannot change when rest ends without the app running: it shows 0:00 until the user opens the app or the local notification fires.

## Gotchas learned
- Several older files are CRLF (`workoutService.ts`, `Main.tsx`, `AddWorkout.tsx`, `Home.tsx`, `Auth.tsx`, `App.tsx`, `AccessibilitySettings.tsx`, `NumberWheel.tsx`, `ExerciseProgress.tsx`, `plan.md`). The Edit tool keeps CRLF; full rewrites need converting back.
- `git push` hangs without credentials (no helper, `gh` not logged in); do not chain it with other commands you depend on. If a chained command is killed, check `git status` and the branch afterwards.
- EAS shallow-clones the repo and removes `.easignore` matches; `.git` stays unless `.easignore` lists it.
- "Cannot read property 'reload' of undefined" and "ExpoAsset.downloadAsync rejected ... MaterialIcons" red screens are Metro connection drops (phone lost the laptop's Wi-Fi) in dev builds, not app bugs. Reload.
- React Compiler lint: no `ref.current` access during render (use `useState(() => ...)` for stable objects, update refs in effects); keep impure calls like `Date.now()` out of render paths. Hooks can't sit after an early `return` (use `<ShakeUndo />` or move the hook above it).
- Web preview recipe for visual checks: `npm install --no-save react-dom@19.2.3 react-native-web@~0.21.0 --legacy-peer-deps`, a temporary root behind an env flag in `index.ts`, `npx expo start --web --port 8090`, headless Edge screenshots with a 400px-wide root.
