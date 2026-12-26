@AGENTS.md

# TerraSeekers

A geography learning game: look around real street-level imagery, pick the right country from four choices, then learn which clues gave it away. Five rounds per practice game, three difficulties, no account needed.

Full specification: `docs/SPEC.md`. Read the relevant section before starting work on it: 3 gameplay, 6 database, 7 security, 8 API, 9 content, 11 frontend and imagery, 12 tests, 13 phases.

## Current phase: 1 — Content database

1. Done: tables and rules in `supabase/migrations/`, tests, import script, `/api/health`.
2. The user runs the migration in the Supabase SQL editor, then `npm run db:import`, then checks `/api/health`.
3. Write questions for pool locations (three distractors and an explanation from independent sources), import them as drafts, and publish.

Still open from Phase 0.5: how Google bills a five-round game, and whether its terms allow this use. `src/app/spike` can be deleted once billing is known. Towns were added to the pool without anyone viewing them (`auto_approved`); `/review` can still approve or reject each one.

Work on the current phase only, and update this section when it changes.

## How to work

- Act as a senior engineer and a mentor: explain the main database and backend choices so the user can learn from them.
- Work in small steps. After each milestone, run the checks, summarize changed files and known gaps, and suggest a commit message. Never claim a test passed unless it ran.
- Ask before committing, pushing, deploying, creating cloud resources, enabling paid APIs, or running migrations on a remote database.
- Never ask for secrets in chat or print them. They go in `.env.local`; `.env.example` holds placeholders only.
- Keep the UI plain until the backend works. Add packages only when needed.

## Rules that must hold

- The server picks questions, grades answers and keeps score. Never trust points, timing or correctness from the browser.
- Never send the correct country, place name or explanation before the round is answered, and never send future rounds.
- Each round has exactly four different countries in a stored order, and accepts one answer. Retries must not score twice.
- A broken round can be skipped: no points, and not counted as wrong.
- Multi-table writes happen in one Postgres transaction (a database function), not several Supabase calls.
- Published questions are never edited: retire and replace them.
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
