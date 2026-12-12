# Handoff (2026-11-28, session 3)

Read CLAUDE.md first, then `plan.md` (the roadmap; each phase has a **Status** paragraph). This file records what changed or was learned this session. The previous session's handoff (phases 0–6) is in git history (`git show 74bf57b:HANDOFF.md`).

## State
- Branch `gymyaki-hci-upgrade`. **Nothing from this session is committed yet** (the user was away and didn't ask for a commit).
- Checks: `npx tsc --noEmit` clean. `npm test` has 94 passing (10 suites). Lint: 0 errors, the same 3 old warnings (unused `EditRoutineModal` and `setWorkoutDay` in WorkoutDetail.tsx, exhaustive-deps in Auth.tsx). `expo-doctor` 21/21.
- **Nothing has been tested on a device yet**, including last session's phases 0–6. The UI was checked in a temporary web preview with headless Edge screenshots (harness removed); offline logic is unit-tested.

## User still has to do
1. Run `supabase/migrations/001_set_logs.sql` in the Supabase SQL editor (from last session, if not done yet).
2. **Rebuild the Android dev build.** New native package this session: `expo-splash-screen` ~57.0.12 (plus last session's batch if that rebuild hasn't happened). `app.json` gained the splash plugin. iOS: push a new `ios-*` tag for an ipa. A plain tag builds Release; an annotated tag with message `dev` (`git tag -a ios-5 -m dev`) builds a Debug development build that loads JS from Metro (`npx expo start`, same Wi-Fi). `ios-5` is a development build.
3. Test on Android, especially: airplane mode (create a routine, log sets into it, edit it, delete one, kill the app, reconnect, check Supabase), gym Wi-Fi without internet, the sync button (tap/hold), the splash, and how the glass looks (blur on the tab bar needs Android 12+; older versions get the translucent fallback).

## Done this session
- **Phase 7, offline everywhere** (see plan.md): routine create/edit/delete, set saves/deletes and History all work offline. One ordered queue (`lib/offlineQueue.ts`, pure + tested) run by `services/offlineSync.ts`. Routines sync with the new `syncWorkoutDay` (upsert by UUIDs chosen on the phone, so retries never duplicate). Home is local-first: the list is saved on the phone after every change and the server copy only replaces it with queued changes layered on top. History and PR bests use cached copies plus queued logs, and History predicts commits from unsynced workouts ("Waiting to sync"). Failures: a reachability probe separates "no real internet" from a real server error. After 3 real errors an entry moves to a "couldn't sync" list (retry/discard in the sync sheet) so it can't block the rest.
- **Fixed a pre-existing bug:** a routine created offline used to look saved, vanish on refresh, and jam the set queue forever (sets queued with an `ex-` id the server rejects).
- **Sync button** (`components/SyncButton.tsx`) bottom right above the tab bar: tap syncs now and shows a toast. Hold (or the TalkBack action) opens `SyncSheet` (what's waiting, in plain words, last synced, retry/discard). The `SyncPill` also opens it. Account shows sync status.
- **Splash screen:** native splash (`assets/splash-logo.png`, generated from `iconapp.png`) held until fonts and session are ready, then the animated `SplashIntro`. Fonts now load in `App.tsx` (Auth gets them too).
- **New "liquid glass" UI** on every screen (Phase 8 in plan.md). Same palette; tokens in `app/theme/glass.ts`, components in `app/components/ui/`.

## Follow-up (same day, after the user tried the iOS dev build)
- User disliked the colors: everything is now **solid** (no glows, translucency, blur, sheens or gradients). Every `rgba` fill/border was replaced by the solid color it looked like; panels use the original palette (`#161b22` cards, `#30363d` borders). Dimming scrims behind sheets and the number-wheel fade masks are still translucent.
- Removed the "+ New" header button (the Home list still has the "create" card and the empty-state button).
- In a workout, the header "Done" button is gone; a red **Cancel** shows only while a workout is running and ends it without a summary (ticked sets stay saved). The back arrow / Android back still exits.
- **Swipes** (`input/useSwipe.ts`, PanResponder so no rebuild; rules in `lib/swipe.ts`, tested): swipe sideways on tab content to move Workouts ↔ History ↔ Account. In a workout screen, swipe left-to-right goes back; during a running workout it asks "Quit workout?" first (ends it like Cancel, then leaves). Not verified on a device: check it doesn't fight the History heatmap scroll or vertical scrolling.
- **Borderless:** non-high-contrast styles have `borderColor: 'transparent'` (the `glass.*Border` tokens too), so cards separate by fill alone; borderWidth stays so high contrast overrides still draw borders. Kept: set tick circle, today cell, pending timeline dot, wheel band, sync badge ring. Inputs inside panels use `#2c2c2e` so they stay visible.
- **iOS-style colors** (shapes, fonts and layout unchanged): every color was remapped to the iOS system dark palette (black background, `#1c1c1e` cards, iOS blue/green/orange/red). Tints were re-mixed at the same strength with the new colors. Blue is the higher-contrast `#409cff` and filled green is `#228639` so text keeps WCAG AA. High contrast colors are unchanged. `app.json` splash background is now black (needs a rebuild to show).
- **Typography:** Inter (already in package.json, now loaded in App.tsx) replaces Montserrat Regular for all descriptive text; Montserrat stays for headings/titles/buttons. Regular text got explicit line heights and a 12px minimum (descriptions 13px), title/detail gaps went from 2px to 4px, and Account rows got more padding. `typography` presets in `theme/glass.ts`.
- History now has an **Activity | Progress** switch (opens on Activity). Activity: 4 stat tiles (total commits, active days, this week, week streak), Commit History, Recent Activity. Progress (`ProgressOverview`): every exercise with search (from 6 exercises), sort Recent / Heaviest / Most improved (`sortOverviews` in `lib/progress.ts`, tested), rows open the chart.

## Decisions made without the user (they asked not to be asked)
- Sign out with unsynced changes **warns** rather than blocks. Nothing is lost: storage is per user and resumes on the next sign-in.
- Predicted commits are shown with a "Waiting to sync" chip (amber hollow dot), not a lighter green.
- Routine names are checked on the phone (case-insensitive, stricter than the DB's case-sensitive unique) since saving no longer waits for the server. Duplicate muscle group / exercise names within a routine are also blocked.
- Real blur only on floating chrome, not on every card (Android performance). High contrast makes all glass solid and now reaches History/Account/Auth/AddWorkout too.
- The tab bar's History icon changed from `history` to `insights`; the exercise ⋮ became `more-horiz`.

## Conventions added (follow them)
- **All writes go through `services/offlineSync.ts`**: `saveSet`/`deleteSet` for sets, `saveDay(day, previous)`/`deleteDay(day)` for routines. They apply nothing themselves: the caller updates its own state first (local-first), then calls them. Don't call `upsertSingleSet`, `syncWorkoutDay`, `deleteWorkoutDay` etc. directly from screens.
- Reads that should work offline use `refreshWorkoutDays`, `getSetLogs`, `getImprovements` (they return cached data plus queued changes). The `...OrNull` service functions return `null` on failure so caches are not wiped by an error.
- Phone-made ids keep their prefixes (`wd-`, `mg-`, `ex-`, `new-`); `ids` in offlineSync maps them to real UUIDs (`resolveId`). Screens may hold phone ids for a while after syncing.
- UI: build with `GlassCard` / `GlassPressable` / `GlassButton` / `GlassIconButton` / `GlassChip` / `GlassSheet` and the values in `theme/glass.ts` (radii, `glass.*` fills/borders). They handle high contrast themselves. Screens inside Main get `AppBackground` from Main; full-screen modals add their own `<AppBackground variant="calm" />`.
- Animated values: create them with `useState(() => new Animated.Value(x))`, not `useRef(...).current` (the React Compiler lint rule `react-hooks/refs` errors on the latter).
- Tab screens need `paddingBottom: TAB_SCREEN_BOTTOM_PADDING` so content clears the floating tab bar and sync button.

## Known gaps / ideas
- Editing a routine from inside a workout uses the set values from when the workout was opened until the next server refresh. Queued sets are still overlaid, so nothing is lost visually offline.
- Editing the same routine on two phones while both are offline: last write wins.
- No notification when rest ends in the background (needs expo-notifications).
- `saveWorkoutDay`/`updateWorkoutDay`/`saveExerciseSets` in workoutService are now unused (left in place; could be removed).
- The splash intro wasn't screenshotted mid-animation; check it on the phone.

## Gotchas learned
- Several files are CRLF (`workoutService.ts`, `Main.tsx`, `AddWorkout.tsx`, `Home.tsx`, `Auth.tsx`, `App.tsx`, `AccessibilitySettings.tsx`, `NumberWheel.tsx`, `ExerciseProgress.tsx`, `plan.md`). The Edit tool keeps CRLF; full rewrites need converting back.
- In this Git Bash, heredocs containing `'''` or certain quotes break (`unexpected EOF`); write scripts to the scratchpad and run them instead.
- Web preview recipe (for future visual checks): `npm install --no-save react-dom@19.2.3 react-native-web@~0.21.0 --legacy-peer-deps`, a temporary root component behind an env flag in `index.ts`, `npx expo start --web --port 8090` (not `CI=1`, which disables reloads), then `msedge --headless=new --window-size=400,860 --virtual-time-budget=25000 --screenshot=...`. Pin the root view to 400px wide (headless windows are wider). Web Modals render full-window, so sheets look clipped in screenshots only.
- `expo install` would pick SDK 58 packages; pin `~57.x` versions by hand (did so for expo-splash-screen).
