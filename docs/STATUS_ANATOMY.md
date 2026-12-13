# Status anatomy prototype

Branch: `status-anatomy`. Read this before resuming, then open only the files for the next milestone.

## Plan

1. Prepare Atlas V4 as a static textured model. Assign surface triangles to named regions so highlighting and picking use the same boundaries. Check front, back and side views.
2. Add the Status tab and a laptop preview. Support rotation, zoom, front/back shortcuts, and an optional set of tappable labels on the model. A model drag should never open a card.
3. Build the final progress card with sample data behind a typed interface. Include the region name, status, one exercise chart per page, summary, suggestion and chart navigation. Use the same card for real data later.
4. Verify the browser preview, typecheck, lint and test. Check the gestures on a native dev build when available. Keep real workout data and recommendation rules for a later milestone.

## Region scope

Chest, shoulders, biceps, triceps, forearms, abs, obliques, upper back and traps, lats, lower back, glutes, quads, hamstrings, and calves. The central abs and outer obliques have independent progress cards. Either side of the obliques selects the same obliques summary. Leave the head, hands, feet and groin neutral.

## Progress and handoff

- **Atlas V4 integrated.** The runtime uses `assets/anatomy/atlas.glb` and `atlas.jpg`. The JPEG loads separately through Three's texture loader for Expo GL. The generator refines triangle edges at curved folds and interpolates normals and UVs through the cuts. The muted seams belong to the adjacent clickable regions. The 14 training regions follow the stylized V4 surface. See `design/anatomy/v4/app-preview.png` for the web sample view. Live colors distinguish logged history from absent logs until goals are available.
- **Viewer and card implemented.** `app/screens/Status.tsx` owns interaction and popup placement. `StatusModel.tsx` renders and picks the model. `ProgressCard.tsx` renders the reusable card and chart. `statusData.ts` defines the region IDs, labels, typed `MuscleProgress` input and sample fixtures.
- **Labels and draggable cards.** The Labels button toggles underlined names for the current side. `StatusModel.tsx` projects the model anchors, `StatusLabels.tsx` renders the overlays, and `app/lib/statusLayout.ts` handles their spacing and bounds. Cards open at the center of the enclosure with one height limit for all muscles, and their headers drag inside it. The white connector follows the selection when the card and anchor are apart.
- **Verified on laptop.** Edge rendered the front and back views and opened both front and back regions from the mesh. Drag rotated without opening a card. Chart arrows, chart swipe, and close worked. TypeScript and all 100 Jest tests passed. Lint reported zero errors and three existing warnings. Android production JS and asset export passed.
- **Live history.** The signed-in Status tab reads the existing set history through offline sync. `app/lib/statusProgress.ts` matches routine groups to model regions and joins history by exercise ID. It shows daily top weight, or daily best reps for exercises with no positive weight, and keeps identical names in different routines separate. Unmapped group names are shown above the model. The development preview uses sample data. Live charts show “Goal pending,” and suggestions are labeled sample copy until the rules are decided.
- **Routine muscle picker.** `AddWorkout.tsx` uses the model's group labels for new selections and manual renames. Existing names are preserved until edited. Known aliases are checked for duplicate selections in the same routine. Exercise names are still free text.
- **Native review.** A fresh phone development build will be needed for Expo GL. Verify touch rotation, pinch and popup swipe on hardware before a class demo that uses the phone.

## Run and regenerate

- Laptop: `npm run web`, then add `?status-preview` to the local URL Metro prints. This preview is available in development.
- Full app sign-in on web: allow the exact local URL (including port and trailing slash, for example `http://localhost:8081/`) in Supabase **Authentication → URL Configuration → Redirect URLs**. Keep `gymyaki://` for the installed app. The browser uses PKCE and returns to its own address.
- iPhone: the repo's **iOS unsigned ipa** workflow can make a new **Debug** IPA from the branch containing these changes. Install the signed build with the usual sideloading tool, then scan the QR from `npx expo start --dev-client`. The binary needs Expo GL for the 3D viewer.
- If the Status import fails in `three.cjs` on iOS, restart Metro with `npx expo start --dev-client --clear`. The Metro resolver selects Three's module entry because the CommonJS entry calls Node's `process.emitWarning`.
- Three.js is pinned to `0.186.0` because the WebGL renderer in `0.187.0` requires `FinalizationRegistry` and `WeakRef`. Check an actual Expo GL dev build before raising this pin.
- Run `node scripts/prepare-status-model.cjs --atlas` from the repository root to generate both runtime assets from `design/anatomy/v4/atlas.glb`. Adjust `scripts/atlas-regions.cjs` alongside the V4 contours in `scripts/atlas_back.py` if the sculpt changes. Recheck all front/back label anchors and test rotation, texture orientation and picking on device. The Lucius generator and asset remain available for comparison.
