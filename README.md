# Blindfold Chess Trainer

A phone-first installable web app (PWA) for chess visualization and blindfold training.
Built with Vite, React, TypeScript and chess.js. Data syncs through Firebase (Auth and Firestore), and the app is hosted on Firebase Hosting.

- **Board vision**: find a named square, and bishop / knight routes solved without a board. Timed sprints or untimed practice.
- **Retention**: a real position flashes up, then you rebuild it on an empty board, scored square by square, at the piece count you choose.
- **Puzzles**: Lichess puzzles solved blind in three levels (look then hide, timed flash, piece list only). Each level has its own rating.
- **Games**: a log of blindfold games against bots (bot rating, moves between reveals, result).
- **Progress**: every drill shows its own history chart; the Progress tab collects them all.

Retention positions come from a bank of real game positions on Hosting (`public/positions/`), split by exact piece count into small packs. The app downloads one pack per piece count and the next only when most of what it has is used. Results are stored one Firestore document per month, so opening the app reads a handful of documents.

## One-time Firebase setup (project `blindfold-chess-app-9fab1`)

1. Firebase console → **Project settings → Your apps → Add app → Web**. Name it, skip Hosting there, and copy the config values.
2. `copy .env.example .env`, then fill in the values.
3. **Build → Authentication → Get started → Sign-in method → Google → Enable**.
4. **Build → Firestore Database → Create database** (production mode, any region near you).
5. Deploy (this also publishes `firestore.rules`, which let each user read and write only their own data):
   ```
   npx firebase-tools login
   npm run deploy
   ```
6. On the phone, open `https://blindfold-chess-app-9fab1.web.app` in Chrome, then use **⋮ → Install app** (on iPhone: Safari → Share → Add to Home Screen). Sign in under Settings on each device.

## Running your own copy

You're welcome to fork this repo and use or change it. Your copy runs on your own Firebase project:
1. Create a Firebase project, then follow the setup steps above with your own config in `.env`.
2. Put your project ID in `.firebaserc`.
3. Put your own user ID in `firestore.rules`: sign in once, then copy it from Authentication → Users → User UID. The rules only let that one account store data.

Anyone else who signs in to the deployed app has their results kept on their own device. Nothing of theirs is stored in Firebase.

## Updating

Run `npm run deploy`. The installed app checks for a new version each time it comes to the foreground and shows **"A new version is ready → Update"**. Nothing needs reinstalling.

## Development

```
npm install
npm run dev        # http://localhost:5173, also on your LAN for phone testing
npm run puzzles    # re-sample public/puzzles.json from the Lichess puzzle DB (streams ~25 MB)
npm run positions  # rebuild the Retention position bank (streams the whole Lichess puzzle DB;
                   # bump the version in the script and in src/lib/positions.ts when you do)
```

Without a `.env`, the app runs local-only and stores data in the browser. Anything you record before signing in is uploaded on your first sign-in.

Credits: puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0). Pieces are the cburnett set (via lichess chessground, GPL-3.0+).
