@AGENTS.md

# TerraSeekers

A geography learning game: look around a real street-level photo, pick the continent (one try), type the country (three tries with hints), then pick the town from four choices. Every round has a 60-second timer. Five rounds per practice game, three difficulties, no account needed.

Full specification: `docs/SPEC.md`. Read the relevant section before starting work on it: 3 gameplay, 6 database, 7 security, 8 API, 9 content, 11 frontend and imagery, 12 tests, 13 phases.

## Current phase: 3 — Playable MVP

Done: content tables, location pool, game rules (database functions), API and a plain playable screen at `/`.

Next: play-test with people, remove bad places at `/review`, then distance clues (capital to capital; see spec section 3).

Before launch: a quota at Google (someone can copy the browser key, and our own daily limits don't cover that), deleting expired games, and whether Google's terms allow this use. Google bills one Street View viewer per game, plus one per page reload; confirm in the billing report. `src/app/spike` can be deleted. Many places were added without anyone viewing them (`auto_approved`).

Work on the current phase only, and update this section when it changes.

## How to work

- Act as a senior engineer and a mentor: explain the main database and backend choices so the user can learn from them.
- Work in small steps. After each milestone, run the checks, summarize changed files and known gaps, and suggest a commit message. Never claim a test passed unless it ran.
- Ask before committing, pushing, deploying, creating cloud resources, enabling paid APIs, or running migrations on a remote database.
- Never ask for secrets in chat or print them. They go in `.env.local`; `.env.example` holds placeholders only.
- Keep the UI plain until the backend works. Add packages only when needed.

## Rules that must hold

- The server picks questions, grades answers and keeps score. Never trust points, timing or correctness from the browser.
- Never send the continent, country or town before it is guessed or the round is over, and never send future rounds. `game_state` in the migrations is the only place that decides this.
- The server keeps the clock. The browser's countdown is only a display.
- Each round allows one continent pick, three different country guesses, then one town pick. Retries must not score twice.
- A broken round can be skipped: no points, and not counted as wrong.
- Multi-table writes happen in one Postgres transaction (a database function), not several Supabase calls.
- Every table has RLS enabled explicitly, with no `anon` or `authenticated` access to game or content tables. Supabase secret keys stay in server-only modules.
- Do not store Google imagery or anything its lookups return (addresses, panorama IDs, dates, coordinates), hide its attribution, or copy other games' content. Never mark a location verified unless someone checked it; `auto_approved` is not verified.

Not in the MVP: accounts, leaderboards, daily challenges, multiplayer, content versioning, location reports, visual design.

## Commands

On Windows, use `npm.cmd` / `npx.cmd` if PowerShell blocks scripts.

- `npm run dev`: start the app at http://localhost:3000
- `npm run lint`
- `npx next typegen` then `npx tsc --noEmit`: type check
- `npm run build`
- `npm run pool:pick -- 50`: add 50 more random towns to review

- `npm test`: runs the real migrations on PGlite, a local Postgres; no Supabase needed
- `npm run db:import -- --dry-run`: preview the import; without the flag it writes to Supabase, so ask first

Never edit a migration that has been run on Supabase; add a new file.

Stack: Next.js App Router, TypeScript, Tailwind, Supabase Postgres. Code is in `src/`, and `@/` maps to `src/`.
