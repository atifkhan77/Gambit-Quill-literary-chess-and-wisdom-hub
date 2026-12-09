# Gambit & Quill — Literary Chess & Wisdom Hub

An offline-first single-page React + TypeScript application combining a Chess engine, Tactics Trainer, Post-Game Review, Book Reader & Custom Book Importer, Quote Vault, and Peer-to-Peer Online Multiplayer.

## Core Features
- **Sanctuary Dashboard:** Ink balance, Quote of the Day, Quick-Resume Reading, Quick-Start Chess, and unlockable board themes.
- **Chess Arena:**
  - **Vs. Literary AI:** Play against *Marcus Aurelius*, *Sherlock Holmes*, *Robert Greene*, and *Professor Moriarty* with curated opening repertoires, iterative-deepening Alpha-Beta search, live commentary, Tactical Hints (`15 Ink`), Undo Move (`10 Ink`), and Post-Game Review (Evaluation Bar, Accuracy %, and move classification).
  - **Play a Friend (P2P Multiplayer):** WebRTC rooms via `peerjs` with 6-character room codes, invite links (`?join=CODE`), live chess clocks, friend chat + quote sharing, draw/takeback offers, rematch color swap, and idempotent Ink settlement.
  - **Pass & Play:** Local 2-player board.
- **Tactics Trainer:** Curated tactical puzzles awarding `+5 Ink` and rating gains.
- **Library, Book Reader & Custom Importer:** 3 built-in books + client-side `.pdf`, `.epub`, `.docx`, `.txt`, and `.md` importer (up to 50 MB) stored per-user in IndexedDB, with offline or optional BYOK Gemini/OpenAI quiz & quote generation.
- **User Auth & Private Libraries:** Email/Password + Guest accounts with per-user `localStorage` & IndexedDB isolation and optional Supabase Auth + RLS cloud sync (`supabase/schema.sql`).
- **Offline PWA:** Pre-cached via `vite-plugin-pwa` (Workbox).

## Getting Started

```bash
npm install
npm run dev
```

### Optional Supabase Cloud Sync
Copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and apply `supabase/schema.sql` in your Supabase SQL editor.

## Verification

```bash
npx vitest run
npm run lint
npm run build
npx playwright test --retries=0
```
