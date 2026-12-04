# BOMB TYPE · Sparktopia EDM Party 2026 (`ttb spark`)

A fast-paced Thai & English office typing and bomb-defusal game themed for **ttb spark · Sparktopia EDM Party 2026**, built on a unified **Cloudflare Workers (Static Assets)** stack with **Hono**, **Cloudflare D1**, **Vite 8**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

## Features

- **ttb spark × Sparktopia EDM Party 2026 Theme:** Deep ttb Navy frosted-glass UI with ttb Blue (`#0050F0` / `#4D84F5`), ttb Spark Orange (`#F68B1F` / `#F9AE62`), pill buttons, and ambient floating gradient blobs.
- **Quick Player Login:** Sign in with Name, **ALL UPPERCASE Squad** (auto-normalized across UI, API, and SQL), and Language (`🇹🇭 TH` / `🇺🇸 EN`) persisted in `localStorage`, with instant **Logout / Switch Player** for booth play.
- **Thai & English Typing Engine:** Always-focused hidden `<input>` with IME composition support and `Intl.Segmenter` grapheme-cluster rendering so Thai vowels and tone marks compose cleanly without broken glyphs.
- **Bomb Defusal Game Loop (`IDLE` -> `COUNTDOWN` -> `PLAYING` -> `RESULT`):**
  - `requestAnimationFrame`-powered countdown timer (default Office Booth balance: **`25.00s`** start).
  - Progressive difficulty (configurable live from `/admin` in D1):
    - Bombs 1–3: **EASY** (`+5.0s`)
    - Bombs 4–7: **MEDIUM** (`+9.0s`)
    - Bombs 8+: **BOSS** (`+13.0s`)
  - **Perfect Streak Multiplier:** Defusing 3+ bombs in a row with `≥ 98%` accuracy awards **`+1.5s`** extra bonus and a sparkling chime.
  - Under `5.00s`: pulsing danger vignette and faster tick-tock cadence.
  - Green `DEFUSED! +X.0s` stamp animation on completion; screen shake + flash on explosion.
  - **End-of-Game Ranking & Confetti:** Shows live language rank & overall rank, Top 5 standings, and launches full-screen canvas confetti + fanfare on a new `#1` high score or personal best.
- **Tier 1 Anti-Cheat:** `POST /api/game/start` issues a one-time UUID session stored in D1 (`game_sessions`); `POST /api/leaderboard` consumes the session atomically, validates elapsed time & character telemetry against game physics, and recalculates WPM & accuracy on the server.
- **Live Tablet / TV Leaderboard (`/leaderboard`):**
  - Auto-refreshes every **3 seconds** with offline cache fallback.
  - **Split View on `All (TH + EN)`:** Side-by-side **🇹🇭 Top 10 Thai** and **🇺🇸 Top 10 English** boards plus combined **Top Squads**.
  - **Best / Player** deduplication toggle (`?best=true`) so each player's personal best per language is shown without crowding the Top 10.
  - **Live "New #1!" Celebration Banner:** Animated confetti + crown banner when a new leader takes `#1` in TH or EN, with optional Web Audio **Fanfare** toggle.
- **Staff Admin Panel (`/admin`):**
  - Protected by **Staff Password + Signed `HttpOnly` Cookie** (`HMAC-SHA256` via Web Crypto).
  - **Live Timer & Difficulty Controls (D1):** Adjust start time, danger threshold, tier bonuses, and streak settings mid-event (with presets: Office Booth 25s, Fast Queue 20s, Sudden Death Finals 15s).
  - **Custom Phrase Manager, Leaderboard Moderation, Offline Score Sync, and Excel UTF-8 BOM CSV Export.**
- **100% Offline Web Audio Engine:** Synthesized tick-tock (normal & urgent), mechanical key click, error buzz, defused unlock chime, perfect streak chime, countdown beeps, new-leader fanfare, and explosion boom — zero external audio files.

## Tech Stack

- **Runtime & Hosting:** Cloudflare Workers (Static Assets + Worker API via `@cloudflare/vite-plugin`)
- **API:** [Hono](https://hono.dev/) mounted under `/api/*`
- **Database:** Cloudflare D1 (SQLite at the edge)
- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS v4, Lucide React
- **Routing, Data & State:** TanStack Router, TanStack Query, Zustand, Zod
- **Formatting:** Prettier

## Project Structure

```text
├── migrations/
│   ├── 0001_init.sql               # D1 schema (leaderboard & phrases tables)
│   ├── 0002_settings.sql           # D1 live game settings table
│   └── 0003_game_sessions.sql      # D1 one-time anti-cheat game sessions table
├── src/
│   ├── components/
│   │   ├── BombVisual.tsx          # Digital bomb timer, streak badge, danger vignette & defuse stamp
│   │   ├── ConfettiBurst.tsx       # 60fps HTML5 canvas confetti burst for new high scores
│   │   ├── QuickLoginCard.tsx      # Instant Name / UPPERCASE Squad / TH-EN sign-in card
│   │   ├── RootLayout.tsx          # ttb spark navigation shell & ambient EDM gradient blobs
│   │   └── TypingDisplay.tsx       # Thai/English typing engine with real-time WPM & accuracy
│   ├── config/
│   │   └── gameSettings.ts         # Centralized default timer, difficulty, and polling settings
│   ├── data/
│   │   └── defaultPhrases.ts       # Built-in TH & EN phrase bank (270 phrases across EASY/MEDIUM/BOSS)
│   ├── engine/
│   │   └── SoundManager.ts         # Offline Web Audio API sound synthesizer
│   ├── hooks/
│   │   └── useBombTimer.ts         # requestAnimationFrame precision countdown hook
│   ├── lib/
│   │   ├── api.ts                  # Typed fetch client for /api/*
│   │   └── offlineCache.ts         # Offline score queue & leaderboard localStorage cache
│   ├── pages/
│   │   ├── GamePage.tsx            # / — Game loop state machine & end-of-game ranking
│   │   ├── LeaderboardPage.tsx     # /leaderboard — Live Tablet/TV Display
│   │   └── AdminPage.tsx           # /admin — Password-protected Staff Panel
│   ├── shared/
│   │   └── schemas.ts              # Shared Zod schemas, defaults & TypeScript types
│   ├── store/
│   │   └── usePlayerStore.ts       # Persisted Zustand active player store
│   ├── index.css                   # Tailwind CSS v4 theme tokens & keyframe animations
│   ├── main.tsx                    # React + Query + Router bootstrap
│   └── router.tsx                  # TanStack Router route definitions
├── worker/
│   ├── auth.ts                     # HMAC-SHA256 admin session & constant-time password verification
│   └── index.ts                    # Hono API Worker entrypoint & Tier 1 anti-cheat validation
├── .dev.vars.example               # Local admin password / session secret template
├── .prettierrc
├── .prettierignore
├── index.html
├── package.json
├── seed_phrases.sql                # Bulk SQL seed generated from defaultPhrases.ts (270 phrases)
├── vite.config.ts
└── wrangler.jsonc                  # Unified Workers + Static Assets + D1 config
```

## Prerequisites

- **Node.js** `>= 22.12.0` (required by Vite 8 and Wrangler 4)
- **npm** `>= 10`
- A **Cloudflare account** (for remote D1 provisioning and deployment)

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure local Admin password**

   ```bash
   cp .dev.vars.example .dev.vars
   ```

   Edit `.dev.vars` to set `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` (ignored by git).

3. **Apply D1 migrations locally**

   ```bash
   npm run db:migrate:local
   ```

4. **Start the local development server**

   ```bash
   npm run dev
   ```

   Vite runs both the React SPA and the Cloudflare Worker API (backed by local D1) on a single origin.

## Configuring Game & Timer Settings

- **Live (no redeploy):** Log in at `/admin` and edit **Live Timer & Difficulty Controls (D1)** — changes apply immediately to all players via `GET /api/settings`.
- **Code defaults:** Edit `DEFAULT_LIVE_GAME_SETTINGS` in `src/shared/schemas.ts` and `GAME_SETTINGS` in `src/config/gameSettings.ts`.

## Bulk Uploading Phrases to D1

`seed_phrases.sql` contains all 270 built-in TH & EN phrases formatted for D1 (`tier`: `1` = EASY, `2` = MEDIUM, `3` = BOSS):

```bash
# Local D1
npx wrangler d1 execute bomb-type-db --local --file=seed_phrases.sql

# Remote (Production) D1
npx wrangler d1 execute bomb-type-db --remote --file=seed_phrases.sql
```

## Routes

| Route          | Purpose                                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `/`            | **Game Screen** — Quick login, keyboard language reminder, bomb defusal gameplay, anti-cheat score submission, ranking & confetti |
| `/leaderboard` | **Live Display (Tablet/TV)** — Auto-refreshing (3s) split TH/EN Top 10, Best-per-Player toggle, New #1 celebration & Top Squads   |
| `/admin`       | **Staff Panel** — Admin login, live D1 timer/difficulty settings, phrase bank CRUD, score moderation, offline sync & CSV export   |

## API Endpoints

All API routes are served by the Hono Worker under `/api/*` (`run_worker_first: ["/api/*"]`).

| Method   | Endpoint                                      | Description                                                                   |
| -------- | --------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET`    | `/api/health`                                 | Health check                                                                  |
| `GET`    | `/api/admin/me`                               | Check current admin session status                                            |
| `POST`   | `/api/admin/login`                            | Authenticate staff password and set signed `HttpOnly` cookie                  |
| `POST`   | `/api/admin/logout`                           | Clear admin session cookie                                                    |
| `GET`    | `/api/settings`                               | Fetch live timer, difficulty, and streak settings from D1                     |
| `PUT`    | `/api/settings`                               | Update live game settings in D1 (Admin auth required)                         |
| `POST`   | `/api/game/start`                             | Issue a one-time anti-cheat game session token (`session_id`)                 |
| `GET`    | `/api/leaderboard?lang=all\|th\|en&best=true` | Top 20 entries (optionally deduplicated per player) + aggregated `top_squads` |
| `POST`   | `/api/leaderboard`                            | Verify one-time session + server physics, save score, and return live rank    |
| `DELETE` | `/api/leaderboard/:id`                        | Delete a single leaderboard entry (Admin auth required)                       |
| `DELETE` | `/api/leaderboard`                            | Clear all leaderboard entries (Admin auth required)                           |
| `GET`    | `/api/phrases`                                | List custom D1 phrases (supports optional `?lang=all\|th\|en&tier=1..5`)      |
| `POST`   | `/api/phrases`                                | Create a new phrase (Admin auth required)                                     |
| `DELETE` | `/api/phrases/:id`                            | Delete a phrase by ID (Admin auth required)                                   |

## Database Schema

Defined in `migrations/`:

- **`leaderboard`** (`0001_init.sql`): `id`, `name`, `squad`, `lang` (`th` | `en`), `bombs_defused`, `wpm`, `accuracy`, `created_at`
- **`phrases`** (`0001_init.sql`): `id`, `lang` (`th` | `en`), `tier`, `text`
- **`settings`** (`0002_settings.sql`): `key`, `value` (JSON), `updated_at`
- **`game_sessions`** (`0003_game_sessions.sql`): `id`, `name`, `squad`, `lang`, `started_at`, `initial_seconds`, `used`, `created_at`

## Available Scripts

| Script                      | Description                                                    |
| --------------------------- | -------------------------------------------------------------- |
| `npm run dev`               | Start local Vite + Cloudflare Workers dev server               |
| `npm run build`             | Run TypeScript project build and bundle Worker + client assets |
| `npm run preview`           | Preview the production build locally                           |
| `npm run typecheck`         | Run `tsc -b --noEmit` across app, worker, and node configs     |
| `npm run format`            | Format all files with Prettier                                 |
| `npm run format:check`      | Check formatting with Prettier                                 |
| `npm run cf-typegen`        | Regenerate `worker-configuration.d.ts` from `wrangler.jsonc`   |
| `npm run db:migrate:local`  | Apply D1 migrations to the local database                      |
| `npm run db:migrate:remote` | Apply D1 migrations to the remote Cloudflare D1 database       |
| `npm run deploy`            | Build and deploy to Cloudflare Workers                         |

## Deploying to Cloudflare Workers

1. Create the remote D1 database:

   ```bash
   npx wrangler d1 create bomb-type-db
   ```

2. Copy the returned `database_id` into `wrangler.jsonc` under `d1_databases[0].database_id` (keep `"binding": "DB"` and `"migrations_dir": "migrations"`).
3. Generate a random `ADMIN_SESSION_SECRET` (256-bit hex) using OpenSSL or Node.js:

   ```bash
   # Option 1: OpenSSL (macOS / Linux)
   openssl rand -hex 32

   # Option 2: Node.js (cross-platform)
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

4. Set the production admin secrets (paste the generated value when prompted for `ADMIN_SESSION_SECRET`):

   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put ADMIN_SESSION_SECRET
   ```

5. Apply migrations to the remote database:

   ```bash
   npm run db:migrate:remote
   ```

6. Deploy the unified Worker + Static Assets app:

   ```bash
   npm run deploy
   ```
