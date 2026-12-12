# Status anatomy prototype

Branch: `status-anatomy`. Read this before resuming, then open only the files for the next milestone.

## Plan

1. Prepare the Lucius GLB as a static, matte model. Keep its shape, remove unused rig and textures where practical, and preserve a neutral trunks area. Assign surface triangles to named regions so highlighting and picking use the same boundaries. Check front, back and side views.
2. Add the Status tab and a laptop preview. Support rotation, zoom, front/back shortcuts, and an optional set of tappable labels on the model. A model drag should never open a card.
3. Build the final progress card with sample data behind a typed interface. Include the region name, status, one exercise chart per page, summary, suggestion and chart navigation. Use the same card for real data later.
4. Verify the browser preview, typecheck, lint and test. Check the gestures on a native dev build when available. Keep real workout data and recommendation rules for a later milestone.

## Region scope

Chest, shoulders, biceps, triceps, forearms, abs, obliques, upper back and traps, lats, lower back, glutes, quads, hamstrings, and calves. The central abs and outer obliques have independent progress cards. Either side of the obliques selects the same obliques summary. Leave the head, hands, feet and groin neutral.

## Progress and handoff

- **Model prepared.** `assets/anatomy/lucius.glb` is 1,041,196 bytes. It has a fixed pose, smooth normals, flat materials and named regions. The generator cuts triangles where region scores cross and inserts a narrow seam where muscle groups meet. The viewer colors the seams a muted off-white. Seams follow the surface, and tapping one selects the region on that side. The mesh uses broad training regions and approximate boundaries.
- **Viewer and card implemented.** `app/screens/Status.tsx` owns interaction and popup placement. `StatusModel.tsx` renders and picks the model. `ProgressCard.tsx` renders the reusable card and chart. `statusData.ts` defines the region IDs, labels, typed `MuscleProgress` input and sample fixtures.
- **Labels and draggable cards.** The Labels button toggles underlined names for the current side. `StatusModel.tsx` projects the model anchors, `StatusLabels.tsx` renders the overlays, and `app/lib/statusLayout.ts` handles their spacing and bounds. Card headers drag inside the model enclosure. The card body scrolls when space is tight and a white connector follows the selected muscle. Verified front and back labels, label selection, lower-muscle connector, drag limits, and chart navigation in the laptop preview.
- **Verified on laptop.** Edge rendered the front and back views and opened both front and back regions from the mesh. Drag rotated without opening a card. Chart arrows, chart swipe, and close worked. TypeScript and all 100 Jest tests passed. Lint reported zero errors and three existing warnings. Android production JS and asset export passed.
- **Data handoff.** Replace the sample lookup in `Status.tsx` with an adapter returning `MuscleProgress` by region. The model colors and card status must come from the same result. Provide exercise name, unit, chronological labeled points and a goal in the same unit. The current chart uses sample session weights and the suggestion is sample copy. Decide how goals and recommendations are calculated before wiring live data.
- **Native review.** A fresh phone development build will be needed for Expo GL. Verify touch rotation, pinch and popup swipe on hardware before a class demo that uses the phone.

## Run and regenerate

- Laptop: `npm run web`, then add `?status-preview` to the local URL Metro prints. This preview is available in development.
- Full app sign-in on web: allow the exact local URL (including port and trailing slash, for example `http://localhost:8081/`) in Supabase **Authentication → URL Configuration → Redirect URLs**. Keep `gymyaki://` for the installed app. The browser uses PKCE and returns to its own address.
- iPhone: the repo's **iOS unsigned ipa** workflow can make a new **Debug** IPA from the branch containing these changes. Install the signed build with the usual sideloading tool, then scan the QR from `npx expo start --dev-client`. The binary needs Expo GL for the 3D viewer.
- Rebuild the mesh with `node scripts/prepare-status-model.cjs <path-to-man-trunks.glb>`. The original Lucius asset is 1,108,824 bytes and comes from `https://plan.tattoo/rig/man-trunks.glb`. The generator uses Draco during preparation. The runtime export has no compressed geometry extension, textures or rig.
