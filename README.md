# Gambit & Quill — Literary Chess & Wisdom Hub

An offline-first single-page React + TypeScript application combining a Chess arena, Tactics Trainer, Post-Game Review, Book Reader & Custom Book Importer, Quote Vault, and Peer-to-Peer Online Multiplayer.

Live deployment: https://atifkhan77.github.io/Gambit-Quill-literary-chess-and-wisdom-hub/

## Core Features

- **Sanctuary Dashboard:** Ink ledger balance, Quote of the Day, quick-resume reading, quick-start chess, and unlockable board themes.
- **Chess Arena & Accessibility:**
  - **Vs. Literary AI:** Play *Marcus Aurelius*, *Sherlock Holmes*, *Robert Greene*, or *Professor Moriarty* with curated opening lines, Alpha-Beta search, contextual dialogue, Hints (`15 Ink`), Undo (`10 Ink`), and Post-Game Review (Evaluation Bar, Accuracy %, and move classification).
  - **Play a Friend (WebRTC P2P):** `peerjs` rooms with 6-character room codes, invite links (`?join=CODE`), live clocks, chat + unlocked quote sharing, draw/takeback offers, single-seat locking with `sessionStorage` reconnect tokens, and Zod-validated + rate-limited wire messages.
  - **Pass & Play & Tactics Trainer:** Local 2-player play and rated tactical puzzles.
  - **Keyboard & Screen Reader Support:** Arrow-key board traversal, roving `tabIndex`, descriptive square labels, `aria-live` move announcements, SAN/coordinate text move input, Escape-to-close focus-trapped modals, and `prefers-reduced-motion` support.
- **Library, Reader & Lazy-Loaded Custom Importer:**
  - 3 built-in books plus client-side `.pdf`, `.epub`, `.docx`, `.txt`, and `.md` parsing (up to 50 MB) stored per-user in IndexedDB (`pdfjs-dist`, `mammoth`, and `jszip` are loaded dynamically on import).
  - Conceptual multi-format quizzes (`scenario`, `conceptual_mcq`, `sequence_order`, `concept_match`) powered by an automatic ladder: BYOK Gemini Structured Outputs -> Chrome Built-in Prompt API (`window.LanguageModel`) -> in-browser WebGPU `@mlc-ai/web-llm` -> zero-download TF-IDF semantic analyzer, gated by grounded passage verification (`sourceExcerpt`).
- **Offline PWA:** Core app shell precached via `vite-plugin-pwa` (Workbox) with lazy tab chunks and on-demand `CacheFirst` runtime caching for heavy parser/AI worker assets.

## Architecture & Security Boundaries

### Local / Guest Mode vs. Cloud Accounts
- **Profiles on this device (no Supabase env configured):** Email/password accounts stored on this browser use PBKDF2-SHA256 (`310,000` iterations + random salt) via Web Crypto and per-user `localStorage` / IndexedDB namespacing (`gambit_and_quill_player_<userId>`). Because local client storage can be inspected or modified in DevTools on the user's own machine, local accounts earn `0` Ink in online multiplayer matches.
- **Supabase Cloud Mode (`VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`):**
  - Economy state is server-authoritative via an append-only `ink_ledger`, `reward_rules`, `shop_items`, and mutual two-player `match_reports` (`supabase/schema.sql`, `supabase/migrations/0002_ink_ledger.sql`, and `supabase/migrations/0003_ledger_fixes.sql`).
  - Client `UPDATE` privileges on balance and unlock columns are revoked (`grant update (...)` restricts direct client updates to profile display fields and reading progress only).
  - Rewards and purchases execute via `award_ink`, `spend_ink`, and `report_match` RPCs (`min_plies = 20`, 3 rewarded matches per opponent pair per 24h, `400` Ink daily cap across `client_claimable` events), queued offline in an IndexedDB outbox when disconnected.
- **Backup JSON Imports:** Validated strictly via Zod; `geminiApiKey` is stripped on export and ignored on import. Economy fields (`ink`, themes, personas, ratings) cannot be minted into existing local profiles or cloud accounts.
- **BYOK Gemini Keys:** Kept in `sessionStorage` by default (optional persistent storage on explicit opt-in) and sent exclusively in the `x-goog-api-key` request header.

### Current Caveats
- **WebGPU Local AI (`@mlc-ai/web-llm`):** Requires a WebGPU-capable browser/GPU and an initial ~880 MB–1.1 GB download into browser Cache Storage. Devices without WebGPU transparently use Chrome Prompt API, BYOK Gemini, or the TF-IDF engine.
- **WebRTC NAT Traversal:** Symmetric NATs / mobile carrier firewalls may block direct P2P data channels unless a TURN credential service is configured via `VITE_TURN_CREDENTIALS_URL` (you can force TURN relay mode via `?relay=1`).

## Environment Variables

Copy `.env.example` to `.env.local` if connecting cloud services:

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | No | Supabase project URL for cloud auth, books, and server-verified Ink ledger |
| `VITE_SUPABASE_ANON_KEY` | No | Supabase anonymous public key (RLS + RPC enforced) |
| `VITE_TURN_CREDENTIALS_URL` | No | HTTPS endpoint returning `{ "iceServers": [...] }` for strict-NAT WebRTC relay |
| `VITE_GEMINI_MODEL` | No | Override Gemini model ID for BYOK quiz generation (defaults to `gemini-2.5-flash`) |

> **Database migration note:** Apply `supabase/migrations/0001_baseline.sql`, `0002_ink_ledger.sql`, and `0003_ledger_fixes.sql` in order in a staging/production SQL environment (`0002` + `0003` **after** shipping the RPC-calling client bundle). Matching down-scripts exist at `supabase/migrations/0002_ink_ledger.rollback.sql` and `supabase/migrations/0003_ledger_fixes.rollback.sql`.

## Verification

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```
