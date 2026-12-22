# Blindfold Chess Trainer

Phone-first PWA for chess visualization and blindfold play, built for its owner's own use (a 2000+ rapid player).
Vite, React, TypeScript, chess.js, Firebase (Auth, Firestore, Hosting). `README.md` covers setup, commands and forking.

- Live: https://blindfold-chess-app-9fab1.web.app (Firebase project ID `blindfold-chess-app-9fab1`, with the suffix)
- Repo: https://github.com/GuyMeir8/blindfold_chess_app (**public**: no emails, keys or personal data in tracked files)

## First session in a new location

This project was moved. If `.handoff/` exists (git-ignored, private):
1. Read `.handoff/README.md`, then copy the files in `.handoff/memory/` into this session's own memory directory, unless they are already there.
2. `.handoff/transcript.jsonl` is the full earlier conversation. Search it when a past decision is unclear; don't read it whole.
3. Check that `.env` exists. Without it the app builds but runs local-only, with no sign-in, so **never deploy without it**.

## Working rules from the owner

- Ask before each commit, push and deploy. Approval for one doesn't carry over to the next.
- No streaks, suggestions, daily goals, calibration text or "what to do next". Show the data and let the user decide.
- Keep it lean: a few good drills rather than many. Square colour, same diagonal, bishop lines and knight jumps were built and then cut.
- No voice input, no link to the chess training planner, no opening repertoire, no "moves played before the puzzle" mode.
- Nobody else may store data in this Firebase project. `firestore.rules` allows one UID; other accounts stay on-device.
- Stay within the free Firebase limits: keep Firestore reads low and put bulk data on Hosting.
- Updates must reach the phone without reinstalling.
- Charts: days on the x axis. A second measure may be drawn without its own axis (`relative` series: dashed, value at the line end and in the tooltip).

## Code map

- `src/App.tsx`: bottom tabs (Vision, Retention, Puzzles, Games, Progress, Settings) and the update toast. Opens on Vision.
- `src/screens/`: one file per tab. Each drill's setup screen contains its own history chart.
- `src/lib/data.tsx`: all persistence. Signed out or denied uses localStorage; the owner uses Firestore. Local results upload once sync is confirmed.
- `src/lib/types.ts`: attempt types, settings and defaults.
- `src/lib/vision.ts`: Find the square, Bishop route, Knight route. Timed sessions are saved (`seconds` set); practice isn't.
- `src/lib/positions.ts`: Retention position bank, loaded in packs.
- `src/lib/puzzles.ts`, `src/lib/rating.ts`: puzzle picking, and Elo ratings recomputed from history (start 1500; K 60, 36, 22).
- `src/components/Board.tsx`, `LineChart.tsx`, `MoveInput.tsx`, `Common.tsx`: shared UI.

## Data

- Results: `users/{uid}/months/{yyyy-mm}`, field `a` maps attempt id to attempt, written with `merge: true`. One document per month keeps reads low.
- `migrateOldAttempts` runs on every start and moves anything in the old `users/{uid}/attempts` collection, deleting it only after confirming it arrived.
- Games: `users/{uid}/games/{id}`. Settings: `users/{uid}/meta/settings`.
- Retention positions: `public/positions/v1/<pieces>-<pack>.json`, 2,000 per count from 4 to 32, in packs of 250. The next pack loads when under 20% are unused. Packs are cached as immutable, so a rebuild needs a new version in **both** `scripts/build-positions.mjs` (`VERSION`) and `src/lib/positions.ts` (`BASE`, `LOADED_KEY`).

## Checks and gotchas

- There is no test suite. Check with `npx tsc --noEmit -p .`, `npm run build`, and by using the app at phone width (`.claude/launch.json` has `dev` on 5173 and `preview` on 4173).
- `npm run deploy` must run from the project folder. It publishes both Hosting and the Firestore rules.
- Claude's built-in browser can't register the live site's service worker; use the `preview` config to test it. Screenshots there may be cropped, so measure elements instead.
- chess.js rejects positions without kings, so boards render through `fenToPlacement`.
- Clear any fake test data from localStorage (`bct.*`) after browser testing.

## Not verified yet (as of 2026-12-22)

- The move to month documents went live on 2026-12-20 but couldn't be tested with the owner's account. The owner was asked to check that Progress still shows the full history, on the computer first and then the phone; no answer yet.
