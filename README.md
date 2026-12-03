# BOMB TYPE: Office Edition

A fast-paced Thai & English office typing and bomb-defusal game built for **ttb spark** (Business Analysts, Testers, and Software Engineers) on a unified **Cloudflare Workers (Static Assets)** stack with **Hono**, **Cloudflare D1**, **Vite**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

## Features

- **Quick Player Login:** Sign in with Name, Squad, and Language (`🇹🇭 TH` / `🇺🇸 EN`) persisted in `localStorage`, with instant **Logout / Switch Player** for booth or shared-laptop play.
- **Thai & English Typing Engine:** Always-focused hidden `<input>` with IME composition support and `Intl.Segmenter` grapheme-cluster rendering so Thai vowels and tone marks compose cleanly without broken glyphs.
- **Bomb Defusal Game Loop (`IDLE` -> `COUNTDOWN` -> `PLAYING` -> `RESULT`):**
  - `requestAnimationFrame`-powered `15.00s` glowing digital countdown timer.
  - Progressive difficulty:
    - Bombs 1–3: **EASY** (`+3.0s`)
    - Bombs 4–7: **MEDIUM** (`+4.0s`)
    - Bombs 8+: **BOSS** (`+5.0s`)
  - Under `5.00s`: pulsing red danger vignette and faster tick-tock cadence.
  - Green `DEFUSED! +X.0s` stamp animation on completion; screen shake + flash on explosion.
- **100% Offline Web Audio Engine:** Synthesized tick-tock (normal & urgent), mechanical key click, error buzz, defused unlock chime, countdown beeps, and explosion boom — zero external audio files.
- **Built-in Phrase Bank:** Symbol-free programmer, office work, and **ttb spark** (BA / Tester / Software Engineer) humor phrases across `EASY`, `MEDIUM`, and `BOSS` tiers in both Thai and English, automatically merged with custom phrases stored in D1.
- **Live Leaderboard & Offline Fallback:** Scores auto-submit to `POST /api/leaderboard` with automatic `localStorage` fallback (`bomb-type-offline-scores`) if offline.

## Tech Stack

- **Runtime & Hosting:** Cloudflare Workers (Static Assets + Worker API via `@cloudflare/vite-plugin`)
- **API:** [Hono](https://hono.dev/) mounted under `/api/*`
- **Database:** Cloudflare D1 (SQLite at the edge)
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Lucide React
- **Routing, Data & State:** TanStack Router, TanStack Query, Zustand, Zod
- **Formatting:** Prettier

## Project Structure

```text
├── migrations/
│   └── 0001_init.sql               # D1 schema (leaderboard & phrases tables)
├── src/
│   ├── components/
│   │   ├── BombVisual.tsx          # Digital bomb timer, danger vignette, defuse stamp & flash
│   │   ├── QuickLoginCard.tsx      # Instant Name / Squad / TH-EN sign-in card
│   │   ├── RootLayout.tsx          # Top navigation shell
│   │   └── TypingDisplay.tsx       # Thai/English typing engine with real-time WPM & accuracy
│   ├── config/
│   │   └── gameSettings.ts         # Centralized timer, difficulty, and UI settings
│   ├── data/
│   │   └── defaultPhrases.ts       # Built-in TH & EN phrase bank (EASY / MEDIUM / BOSS)
│   ├── engine/
│   │   └── SoundManager.ts         # Offline Web Audio API sound synthesizer
│   ├── hooks/
│   │   └── useBombTimer.ts         # requestAnimationFrame precision countdown hook
│   ├── lib/
│   │   └── api.ts                  # Typed fetch client for /api/*
│   ├── pages/
│   │   ├── GamePage.tsx            # / — Game loop state machine
│   │   ├── LeaderboardPage.tsx     # /leaderboard — Live Tablet Display
│   │   └── AdminPage.tsx           # /admin — Staff Panel
│   ├── shared/
│   │   └── schemas.ts              # Shared Zod schemas & TypeScript types
│   ├── store/
│   │   └── usePlayerStore.ts       # Persisted Zustand active player store
│   ├── index.css                   # Tailwind CSS v4 entrypoint & keyframe animations
│   ├── main.tsx                    # React + Query + Router bootstrap
│   └── router.tsx                  # TanStack Router route definitions
├── worker/
│   ├── auth.ts                     # HMAC-SHA256 admin session & password verification
│   └── index.ts                    # Hono API Worker entrypoint
├── .dev.vars.example               # Local admin password / session secret template
├── .prettierrc
├── .prettierignore
├── index.html
├── package.json
├── vite.config.ts
└── wrangler.jsonc                  # Unified Workers + Static Assets + D1 config
```

## Prerequisites

- **Node.js** `>= 22.12.0` (required by Vite 7 and Wrangler 4)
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

All tunable gameplay settings live in a single file: **`src/config/gameSettings.ts`** (`GAME_SETTINGS`):

- `timer`: `initialSeconds`, `maxSeconds`, `dangerThresholdSeconds`, `normalTickMs`, `urgentTickMs`
- `difficulty`: bomb thresholds and bonus seconds for `easy`, `medium`, and `boss`
- `countdown`: `stepDurationMs`
- `effects`: `defuseStampDurationMs`, `explosionToResultDelayMs`
- `leaderboard`: `pollIntervalMs`

## Routes

| Route          | Purpose                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `/`            | **Game Screen** — Quick login, keyboard language reminder, bomb defusal gameplay, and score submission                   |
| `/leaderboard` | **Live Display (Tablet)** — Auto-refreshing Top 20 leaderboard (filterable by `all`, `en`, `th`) and Top Squads rankings |
| `/admin`       | **Staff Panel** — Manage custom D1 phrases (`en`/`th`, tiers) and moderate or reset leaderboard scores                   |

## API Endpoints

All API routes are served by the Hono Worker under `/api/*` (`run_worker_first: ["/api/*"]`).

| Method   | Endpoint                            | Description                                                                     |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| `GET`    | `/api/health`                       | Health check                                                                    |
| `GET`    | `/api/admin/me`                     | Check current admin session status                                              |
| `POST`   | `/api/admin/login`                  | Authenticate staff password and set signed `HttpOnly` cookie                    |
| `POST`   | `/api/admin/logout`                 | Clear admin session cookie                                                      |
| `GET`    | `/api/leaderboard?lang=all\|th\|en` | Top 20 entries (`bombs_defused DESC, wpm DESC`) + aggregated `top_squads` stats |
| `POST`   | `/api/leaderboard`                  | Submit a score and return live rank (`overall` + language rank)                 |
| `DELETE` | `/api/leaderboard/:id`              | Delete a single leaderboard entry (Admin auth required)                         |
| `DELETE` | `/api/leaderboard`                  | Clear all leaderboard entries (Admin auth required)                             |
| `GET`    | `/api/phrases`                      | List phrases (supports optional `?lang=all\|th\|en&tier=1..5`)                  |
| `POST`   | `/api/phrases`                      | Create a new phrase (Admin auth required)                                       |
| `DELETE` | `/api/phrases/:id`                  | Delete a phrase by ID (Admin auth required)                                     |

## Database Schema

Defined in `migrations/0001_init.sql`:

- **`leaderboard`**: `id`, `name`, `squad`, `lang` (`th` | `en`), `bombs_defused`, `wpm`, `accuracy`, `created_at`
- **`phrases`**: `id`, `lang` (`th` | `en`), `tier`, `text`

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

2. Copy the returned `database_id` into `wrangler.jsonc` under `d1_databases[0].database_id`.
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
