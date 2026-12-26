# TerraSeekers — Product & Engineering Specification

**Version:** 1.1 | **Status:** Initial build specification | **Priority:** Prove imagery and content, then backend

The short working rules and current phase live in `CLAUDE.md` at the repo root. This file is the full reference.

## 1. Instructions for Claude Code

You are helping develop TerraSeekers in an existing Next.js repository on Windows. Act as a senior full-stack engineer and a collaborative technical mentor. Implement the project incrementally, explain major architectural choices, and verify each milestone before advancing.

- Inspect the current repository, package.json, lockfile, git status, source layout, and existing configuration before making changes. Respect existing work. Do not reinitialize a working project or replace unrelated files.
- Follow the phases in section 13 in order; `CLAUDE.md` names the current one. Do not generate the entire application in one pass.
- Keep the UI intentionally simple and functional until the backend is working. No design systems, animations, elaborate branding, or unnecessary packages.
- Prefer strict TypeScript, small focused modules, parameterized queries, meaningful tests, and version-controlled SQL migrations.
- Explain commands requiring user action, especially cloud setup, credentials, migrations against a remote database, paid API activation, or deployment. Do not assume that these actions are already completed or that credentials are available.
- Never request that secrets be pasted into chat, source code, or logs. Use local environment variables. Do not create cloud resources or deploy without agreement.
- After each milestone, run relevant checks, summarize files changed, report known limitations, and suggest a descriptive Git commit. Do not commit or push without permission.

## 2. Product vision

TerraSeekers is an original geography learning game inspired by the broad genre of street-level location guessing and daily trivia. It's designed to be easier to begin than traditional map-pin guessing games, while rewarding actual geographical knowledge.

**Product promise:** learn to recognize the world, one location at a time.

The core game uses real, licensed street-level imagery and four country choices rather than requiring a player to identify exact coordinates or type a country name. It should be playable in a few minutes, without requiring an account for the initial practice mode.

### Differentiators

| Feature | Player benefit | Priority |
|---|---|---|
| Four curated country choices | Low barrier to entry; no spelling issues | MVP |
| Three difficulty levels | Accessible for beginners, challenging for experts | MVP |
| Curated locations and plausible distractors | More consistent questions | MVP |
| Post-answer geography explanations | Learn architecture, climate, landscape and language cues | MVP |
| Daily challenge | Shared experience and a reason to return | Next |
| Themed packs | Practice a region, landscape type or geographical skill | Next |
| Accuracy-driven difficulty | Improve calibration using real gameplay data | Next |
| Unlockable chapters, achievements and streaks | Progress over time | Later |
| Friend challenges and ranked competition | Social retention | Later |

Do not copy the assets, interface, wording, level layouts or proprietary content of any existing game. Create our own content and visual identity. Treat competitor inspiration as product direction rather than a specification of their private architecture.

## 3. MVP gameplay contract

1. Player selects easy, medium or hard.
2. Server creates a practice game and chooses five different active, verified locations for that difficulty. Prefer varied countries; enforce unique locations within the game.
3. Only the current round is sent to the browser, including imagery configuration and exactly four unique answer options in randomized order.
4. Player looks around the panorama, submits one answer, and cannot change it afterward.
5. Server verifies that the option belongs to the current round, grades it, persists the result, and returns the correct answer, location information, educational explanation, and points awarded.
6. Player presses Next to continue. After round five, the game is completed and a final score is displayed.
7. Practice games can be played repeatedly. Persistent account history, ranked competition and time bonuses are not MVP requirements.

| Difficulty | Description | Points/correct | Five-round maximum |
|---|---|---:|---:|
| easy | Distinctive landmarks, recognizable cities, obvious clues | 100 | 500 |
| medium | Everyday streets and subtle regional clues | 200 | 1,000 |
| hard | Rural or unfamiliar places and similar-looking regions | 300 | 1,500 |

Wrong answers receive zero points. If the imagery fails to load, the player can **skip the broken round**: it scores zero points, is excluded from accuracy, and is not treated as a wrong guess. Never silently award points for broken content. Defer replacement of ranked rounds until fairness rules are designed.

Difficulty belongs to the question, not only to the location: a recognizable scene can become harder when presented with more plausible alternatives. A location also has a suggested difficulty for curator convenience. Show accuracy (correct / answered rounds, excluding skipped rounds) separately from raw points. Use separate difficulty leaderboards or normalized scores if ranked games are introduced.

## 4. Technology and deployment

- Next.js App Router, React, TypeScript, Tailwind CSS (already initialized).
- Next.js route handlers running on the server for game orchestration. No separate Express server.
- Supabase-hosted PostgreSQL; use @supabase/supabase-js for backend data access.
- Google Maps JavaScript API Street View as the initial imagery candidate. Verify current pricing, supported features and terms before enabling billing. Evaluate licensed alternatives such as Mapillary if needed; don't assume equivalent coverage or storage rights.
- GitHub for version control; Vercel for frontend/server deployment.
- Supabase production database independent from local development; use a separate test database/project or local Supabase when practical.
- Use current installed framework versions; do not pin arbitrary versions from this document. On Windows use npm.cmd in PowerShell if script policies block npm, or use Command Prompt.

### System boundaries

```mermaid
flowchart LR
  UI[Browser: simple Next.js game interface] --> API[Next.js server route handlers]
  API --> SVC[Game and content services]
  SVC --> DB[(Supabase PostgreSQL)]
  UI --> SV[Licensed Street View provider]
  ING[Curator / ingestion script] --> DB
  DB --> STATS[Aggregated gameplay statistics]
  STATS --> ING
  GIT[GitHub] --> HOST[Vercel deployment]
```

Browser receives only data needed to render the current round. Server owns selection, validation, scoring, sessions, and access to correct answers. PostgreSQL is the durable source of truth. Vercel functions may execute concurrently and must not store authoritative sessions in process memory.

A street-view integration can expose coordinates, panorama IDs, and other clues to a motivated user. Hiding the correct answer field is necessary, but not sufficient for anti-cheat. Treat MVP scores as casual practice rather than cheat-proof competitive results.

## 5. Suggested repository structure

Adapt the paths to the existing project; use src/ only if it is already configured.

```text
terraseekers/
  CLAUDE.md
  docs/SPEC.md
  content/location-pool.json
  .env.example
  .gitignore
  package.json
  src/
    app/
      page.tsx
      game/page.tsx
      api/
        health/route.ts
        games/route.ts
        games/[gameId]/route.ts
        games/[gameId]/answer/route.ts
        games/[gameId]/next/route.ts
        games/[gameId]/skip/route.ts
    components/
      GameBoard.tsx
      Panorama.tsx
      AnswerOptions.tsx
      RoundFeedback.tsx
    lib/
      supabase/server.ts
      game/
        types.ts
        validation.ts
        scoring.ts
        selection.ts
        service.ts
        repository.ts
      content/
        validation.ts
        providers.ts
      auth/
        guest-session.ts
  supabase/
    migrations/
      0001_content.sql
      0002_game_sessions.sql
      0003_game_functions.sql
    seed.sql
  scripts/
    import-countries.ts
    import-location-candidates.ts
    validate-content.ts
  tests/
    scoring.test.ts
    selection.test.ts
    validation.test.ts
    game-integration.test.ts
```

Do not create empty folders or modules just for the sake of matching this tree. Put domain logic in pure, testable functions; keep route handlers focused on request parsing, authentication/ownership, service calls and response mapping. Use generated database types once connected.

## 6. Data architecture: PostgreSQL

Use UUIDs for internal records and uppercase ISO 3166-1 alpha-2 country codes for countries. Use timestamptz for server timestamps and UTC for persistence. Use double precision for coordinates; constraints must validate ranges.

### 6.1 Content entities (Phase 1)

| Table | Proposed fields | Constraints / purpose |
|---|---|---|
| countries | code text PK, name text, continent text (GeoNames continent code) | Unique code; independent sourced country catalog |
| locations | id uuid PK, country_code FK, town, geoname_id unique, population int nullable (from GeoNames), latitude, longitude, heading default 0, pitch default 0, suggested_difficulty nullable, imagery_provider, coverage_status, reviewed default false, source, source_license, active default false, created_at, updated_at | Independently sourced coordinates; valid coordinate and camera ranges; reviewed is true only when a person approved the view |
| questions | id uuid PK, location_id FK, difficulty, explanation text, status, created_at, published_at nullable | Draft/published/retired; explanation revealed after answer; published versions immutable |
| question_options | question_id FK, country_code FK, PRIMARY KEY(question_id,country_code) | Four distinct country options, one of which matches the location's country |

Recommended enum/check values:
- difficulty: easy, medium, hard.
- coverage_status: pending, available, unavailable, stale.
- question status: draft, published, retired.
- latitude between -90 and 90, longitude between -180 and 180; heading >= 0 and < 360; pitch between -90 and 90.
- On publishing: location is active and has imagery available, explanation is nonempty, exactly four distinct options exist, and one option matches locations.country_code.

Correct country is derived from the associated location; do not add a redundant is_correct field to question_options. Editing a published location's country or question's choices is not allowed: retire the question and create a new one (with a new location record if the location changed). This prevents historical results from changing without needing content versioning in the MVP.

**Important:** a simple CHECK constraint cannot enforce the count of rows in another table. Implement publish validation in a transaction or a controlled database function. Only publish valid content. Also revalidate during selection. Do not rely solely on frontend validation. Ensure permitted administrative paths do not bypass these invariants.

### 6.2 Session entities (Phase 2)

| Table | Proposed fields | Constraints / purpose |
|---|---|---|
| games | id uuid PK, guest_token_hash nullable, user_id nullable FK to auth.users when auth is introduced, mode, difficulty, status, total_rounds default 5, current_round default 1, started_at, completed_at nullable, expires_at | Server-generated identity; one owner; current round restricted to 1–5 for MVP; mode practice, status active/completed/abandoned |
| game_rounds | id uuid PK, game_id FK, round_number, question_id FK, location_id FK, correct_country_snapshot FK, points_possible, selected_country nullable FK, is_correct nullable, points_awarded nullable, presented_at nullable, answered_at nullable, skipped_at nullable | Unique(game_id,round_number), unique(game_id,location_id); restrict score range; all answer fields set together; a round is answered or skipped, never both |
| game_round_options | round_id FK, country_code FK, slot smallint, PRIMARY KEY(round_id,slot) | slots 1–4; UNIQUE(round_id,country_code); stored order is stable |

Session snapshots preserve the chosen question, options, correct country, difficulty-derived points, and order as played. For metadata and explanations, rely on immutable published questions/locations or also snapshot fields required for historical results. Use a composite foreign key from (round_id,selected_country) to the round options (round_id,country_code), or equivalent transactional validation.

Prefer deriving total score as SUM(points_awarded) from rounds initially, rather than maintaining duplicate mutable totals. If a cached games.total_score is added later, update it atomically and verify it against the authoritative rounds.

Use ON DELETE RESTRICT for content referenced by historical games; deactivate/retire content instead of deleting. Cascading deletes from a game to its rounds and options may be appropriate for expired guest-session cleanup.

### 6.3 Future extensions (do not implement prematurely)

| Table | Purpose and proposed key fields |
|---|---|
| profiles | user_id PK/FK to auth.users, unique username, created_at |
| categories | id, unique slug, name; e.g. landmarks, cities, rural, language-clues, europe |
| location_categories | location_id + category_id composite PK (many-to-many) |
| challenges | id, UTC challenge_date, difficulty, status, version; unique(date,difficulty) for daily edition |
| challenge_questions | challenge_id + slot PK, question_id, fixed question and option snapshots/order for fairness |
| challenge_entries | challenge_id, user_id, game_id, completed_at; unique(challenge_id,user_id) for ranked mode |
| location_reports | id, game_round_id FK, reason, status, created_at; player reports for curator review |
| achievements | definition, rule version, name |
| user_achievements | user_id + achievement_id PK, awarded_at |
| import_batches | id, source, license, status, counts, created_at |
| location_candidates | batch_id, external_source_id, coordinates, proposed difficulty, review status, errors, provenance |
| question_stats | question_id, answered_count, correct_count, response time summaries, refreshed_at |
| question_option_stats | question_id, country_code, selection_count, refreshed_at |

A daily challenge must use the identical published content and ordering across eligible participants (option order may be fixed as well for defensibility), even when content changes later. Store fixed assignments; do not rely on a random seed alone against a changing content bank. Define UTC reset clearly. Anonymous practice can remain available, but only authenticated eligible attempts should enter a ranked leaderboard.

### 6.4 Relationship diagram

```mermaid
erDiagram
  COUNTRIES ||--o{ LOCATIONS : contains
  LOCATIONS ||--o{ QUESTIONS : supports
  QUESTIONS ||--|{ QUESTION_OPTIONS : defines
  COUNTRIES ||--o{ QUESTION_OPTIONS : references
  GAMES ||--|{ GAME_ROUNDS : contains
  QUESTIONS ||--o{ GAME_ROUNDS : is_selected
  LOCATIONS ||--o{ GAME_ROUNDS : is_played
  GAME_ROUNDS ||--|{ GAME_ROUND_OPTIONS : snapshots
  COUNTRIES ||--o{ GAME_ROUND_OPTIONS : references
  LOCATIONS ||--o{ LOCATION_CATEGORIES : tagged
  CATEGORIES ||--o{ LOCATION_CATEGORIES : groups
  CHALLENGES ||--|{ CHALLENGE_QUESTIONS : contains
  QUESTIONS ||--o{ CHALLENGE_QUESTIONS : references
  QUESTIONS ||--o| QUESTION_STATS : aggregates
```

### 6.5 Index and transaction strategy

- Index locations(country_code), locations(active,coverage_status), questions(difficulty,status,location_id), and foreign keys used for joins.
- Index games(expires_at), games(user_id,started_at) after introducing accounts, and game_rounds(question_id,answered_at) for aggregates.
- The small curated MVP dataset can use ORDER BY random() in SQL and LIMIT 5 after filtering/distinct location selection, or sample valid fetched records without replacement server-side. Switch to indexed sampling or a precomputed pool if real performance measurements justify it.
- Create game+rounds+round options as one transaction. Do not insert partially valid sessions.
- Submit-answer must lock the game/current round (SELECT FOR UPDATE or equivalent), validate ownership and option membership, grade, persist, and complete the game on the last answer atomically.
- Skip-round uses the same lock and ownership checks as submit-answer, sets skipped_at, and completes the game if it was the last round.
- Next advances only after the current round is answered or skipped; make it idempotent under retries (include expected round ID); prevent skipping rounds.
- Use PostgreSQL RPC functions or a true server-side transactional database connection for multi-table operations. Multiple independent Supabase SDK calls are not a transaction.
- Prefer security-invoker database functions. Explicitly revoke default function execution from PUBLIC/anon/authenticated and grant only the role required by the server. If a security-definer function is ever required, use a fixed safe search_path and schema-qualified references; review permissions.
- Keep SQL migrations and database types in version control. Run migration tests against a dev database before any production deployment.

## 7. Security & credentials

Current intended Supabase project setup:
- Enable Data API: ON.
- Automatically grant new table access: OFF.
- Automatically enable RLS for new tables: ON.

Still enable RLS explicitly for every app-owned exposed table in migrations. With default grants off, explicitly grant the necessary table and function permissions to the server role; do not grant anon or authenticated access to private content, game state, answers, or administrative writes by default. Revoke accidental table grants. If using a privileged server secret/service-role credential, remember it bypasses RLS: the server must enforce ownership and input validation. RLS alone is not an authorization substitute for privileged operations.

Use a server-only Supabase client; ensure it cannot be imported into client components (e.g., use the server-only guard). Do not store privileged keys in NEXT_PUBLIC_* or print them.

Example .env.example (placeholders only):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SECRET_KEY=
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=
```

If the dashboard only offers a legacy service-role key, use a clearly named server-only variable instead and document the mapping. Do not require a Supabase publishable key until browser-side auth/access is needed. A Google browser key is intentionally public; restrict it by website/referrer and API, and set quotas. Never use a server-only secret as a browser key. Ensure .env.local and other real .env files are ignored; allow .env.example.

Guest ownership: issue a cryptographically random 32-byte opaque token via an HttpOnly, SameSite=Lax cookie (Secure in production, explicit expiry and path). Store only a hash server-side; authorize each game request against the token hash, not just a guessable game ID. Bind sessions to auth.users after account support is implemented. Reject cross-session access; use same-origin checks for state-changing requests as appropriate. Clear/expire sessions; define cleanup for stale games. Do not collect unnecessary personal data.

Rate-limit session creation, round submissions, skips and imagery usage. Use a durable shared limiter before public launch, not a per-process counter on a serverless host. Validate IDs, difficulty, option IDs and payload sizes. Never trust browser points, elapsed time, round count, country correctness, or timestamps. Return sanitized errors without stack traces, SQL details or secrets.

## 8. API contract

API paths below are proposed; implement coherently under /api/games. Use JSON, consistent error objects, and explicit status codes. No public endpoint that dumps all coordinates or correct answers. Never expose correct_country_snapshot or educational explanation before grading.

### POST /api/games — start

Request:
```json
{"difficulty":"medium"}
```
Response 201:
```json
{
  "gameId":"<uuid>",
  "status":"active",
  "difficulty":"medium",
  "score":0,
  "totalRounds":5,
  "round":{
    "id":"<uuid>",
    "number":1,
    "pointsPossible":200,
    "imagery":{"provider":"google-street-view","latitude":0,"longitude":0,"heading":0,"pitch":0},
    "options":[{"code":"ES","name":"Spain"},{"code":"PT","name":"Portugal"},{"code":"FR","name":"France"},{"code":"IT","name":"Italy"}]
  }
}
```
Coordinates in this example are placeholders, not a playable question. On insufficient verified content, return a controlled 409/503 response with a user-safe message; do not repeat locations to fill a five-round game.

### GET /api/games/:gameId — resume

Return authorized current state, stable options, score and round count, and feedback if the currently presented round has already been answered. No future rounds. For completed games, return result summary and answered-round feedback as appropriate.

### POST /api/games/:gameId/answer — submit

Request:
```json
{"roundId":"<uuid>","countryCode":"PT"}
```
Response:
```json
{
  "roundId":"<uuid>",
  "correct":true,
  "correctCountry":{"code":"PT","name":"Portugal"},
  "selectedCountry":"PT",
  "location":{"name":"Porto"},
  "explanation":"Look for Portuguese-language clues and local architecture.",
  "pointsAwarded":200,
  "score":200,
  "status":"active"
}
```
Only an option belonging to that round is legal. A duplicate identical submission returns the existing recorded result without awarding points twice; a conflicting second answer returns 409. A stale/future round submission is rejected. When last round is answered, return status completed and final result. Include server timestamps when useful, not raw internal records.

### POST /api/games/:gameId/next — advance

Request: {"roundId":"<currently answered or skipped round UUID>"}.
Return stable next round DTO, or completed result if none remains. Use expected round ID to ensure retrying the same request cannot advance twice.

### POST /api/games/:gameId/skip — skip a broken round

Request: {"roundId":"<current unanswered round UUID>"}. Verify ownership and that it is the current, unanswered round, then mark it skipped: no points, excluded from accuracy, correct answer not revealed. Repeating the request is safe; skipping an answered round, or answering a skipped one, returns 409. Skipping is for practice only. Reasoned player reports (no_coverage, inappropriate, wrong_location) come in Phase 4.

Standard error format:
```json
{"error":{"code":"INVALID_DIFFICULTY","message":"Choose easy, medium or hard."}}
```
Use 400 for invalid input, 401/403 or non-enumerating 404 for access denials, 409 for state conflicts, 429 for rate limits, 503 for temporary content/provider failures and 500 for unexpected safe errors.

## 9. Content sourcing and ingestion

Separate content from user gameplay. We might eventually have thousands of questions, but manually curating a small set first will prove the product.

### Data sources to evaluate

| Source | Candidate input | Caution |
|---|---|---|
| Wikidata | Country codes, cities, landmarks and coordinates | Review records and source terms; use known independent facts |
| GeoNames | Place names, coordinates, administrative geography | Review attribution and data quality |
| Natural Earth | Geography/region reference data and country outlines | Review applicable terms and geopolitical handling |
| Street-level imagery provider | Render panoramas and validate permitted coverage | Follow provider's display, attribution, caching, quota and derived-data rules |
| Human curator | Difficulty, distractors, educational clues | Review correctness, ambiguity, diversity and gameplay quality |

Never bulk download or permanently store Google Street View imagery or provider-derived content unless the applicable agreement explicitly permits it. Do not scrape a competitor's questions, imagery or database. Keep independently sourced coordinates and provenance. Check which provider identifiers/verification metadata can be retained and for how long; if uncertain, resolve it before scaling. Do not hide mandatory attribution.

### Content pipeline (future script + review workflow)

1. Import country catalog using a versioned input file; use upsert by country code. Keep provenance and applicable attribution.
2. Import candidate locations from independently licensed geographic datasets; deduplicate by source ID and nearby geographic coordinates.
3. Validate coordinate range, country assignment and source permissions; avoid disputed borders or clearly ambiguous locations.
4. Check licensed panorama coverage using a permitted method; handle missing coverage and distinguish temporary failures from no imagery. Use bounded concurrency, retries with backoff, and quota/cost limits.
5. Suggest a difficulty and three plausible wrong countries based on region and curator tags. Suggestions are not published automatically.
6. Review imagery/heading, correct answer, distractors and original explanation; mark location verified and publish question in a transaction.
7. Recheck stale locations periodically using permitted mechanisms, retire bad content, and review skipped rounds (later, player reports).
8. Recalibrate difficulty with gameplay statistics only after sufficient observations.

Start with 15 questions (5 per difficulty) written in Phase 0.5 for approved pool locations. For MVP, seed four or more countries plus enough countries for diverse distractors, then 15–30 candidate locations (target 10 per difficulty). Seed rows must be marked inactive/unverified until checked. Verify at least five playable, distinct locations per difficulty before enabling the full game. Mock content may be used only in automated tests or explicitly labeled development fixtures; never call unverified imagery verified.

### Curator question design

- Easy: iconic landmark or distinct urban scene; incorrect options are geographically different.
- Medium: recognizable regional architecture, signs, landscapes; plausible alternatives.
- Hard: ambiguous-looking but fair rural/small-town locations; similar alternatives and at least one meaningful clue.
- Educational feedback: 1–3 specific, demonstrable clues and actual place name, avoid unsupported cultural stereotypes or claims that a clue uniquely proves country.
- Every question has exactly four unique countries. Shuffle once per session, not on each render.
- Balance country and region distribution; avoid five near-identical locations in the same game when alternatives exist.
- To change distractors, correct country, or difficulty of a published question, retire it and create a new one, so statistics remain interpretable.

## 10. Analytics and difficulty calibration

Events come from trusted game-round records, not unverifiable browser counters. Start with SQL aggregates; no separate analytics platform required.

For each question, calculate number presented, number answered, number skipped, correct count, accuracy = correct / answered, abandonment (presented but neither answered nor skipped), median time where recorded. Use presented_at and answered_at from server timestamps; interpret response time cautiously (loading and connectivity affect it). Track distractor selection counts and separate guest practice, ranked and other modes.

Proposed review thresholds (initial hypotheses, not validated):
- >= 75% correct: candidate easy
- >= 50% and < 75%: candidate medium
- < 50%: candidate hard
- Minimum 100 completed observations per question before proposing difficulty changes.
- Around or below chance level (25%) triggers fairness/quality review rather than automatic promotion. Consider sampling bias, guessers, option effects and repeated players.

Use an offline or scheduled aggregation later. Do not change published difficulty automatically during active games or compare a retired question with its replacement as if they were the same. Review changes manually; retire and replace questions. Start with simple descriptive statistics; machine learning is not necessary.

## 11. Minimal frontend and imagery

One plain main screen with difficulty buttons, a play screen with panorama area, four country buttons, round counter and score, then feedback and results. Support keyboard navigation and mobile layouts. Feedback is not conveyed by color alone. Make API loading/error states clear. Disable buttons during answer submission; server still prevents duplicate requests.

Use a mocked/test imagery adapter for UI/backend testing until the real provider is configured. Add a provider abstraction so the browser display library and content metadata can evolve independently. Keep provider config in the DTO but never include secret keys.

For a Google Maps Street View proof-of-concept:
- Load the library client-side only.
- Use a stable viewer instance where supported; avoid unnecessary reloads and recreate loops.
- Verify camera heading/pitch behavior, mobile support, error state and actual location fallback.
- Use supported controls to hide address overlays and street labels that reveal the answer; preserve necessary attribution/logo and comply with service terms.
- If the API loads the nearest panorama, verify that it represents the intended scene/country using an allowed validation process.
- Test billing behavior; do not assume each round equals one charged event or that any tier is permanently free.
- Keep the panorama integration behind a configurable feature flag if testing the rest of the backend without an API key.

Google Maps Embed could be a cheap experiment but gives less viewer control, so evaluate answer disclosure and UX before choosing. Do not make the database dependent on Google-specific image bytes.

## 12. Testing and acceptance criteria

Unit tests:
- Difficulty validation and fixed points mapping.
- Five unique locations; never repeat a location in a single session; insufficient pool yields a safe error.
- Four unique country choices including correct country, shuffled without losing entries.
- Correct/wrong answer scoring; invalid option rejected.
- DTO serializer never includes pre-answer country, city, explanation or answer snapshots.

Integration tests (isolated DB with seed fixtures):
- Create a game and all snapshots atomically; rollback on error.
- Anonymous clients cannot query private tables via Data API.
- Guest can retrieve own game but not another guest's game.
- One answer per round, including concurrent requests; conflicting resubmission rejected and score unchanged.
- Next cannot skip a round or double-advance under retry.
- Game completion after five scored rounds; score reconstructed from stored rounds.
- Resume refresh uses the exact same question and option order; no secret data revealed.
- Skipping a round (simulated unavailable panorama) is idempotent, conflicts with answering, and works on the last round; no penalty or unauthorized score changes.
- Migration and seed repeatability on a clean test database, with invalid publication rejected.

Manual checks:
- Play each difficulty on desktop and mobile viewport.
- Check browser network responses before answer for leaks; note coordinates remain inspectable.
- Verify actual licensed panoramas and required provider attribution.
- Ensure production build, lint and TypeScript checks pass.
- Confirm git diff and staged files contain no private credentials.

Use the project's actual scripts. Suggested: npm run lint (if available), npx tsc --noEmit, npm run build, npm test after adding a lightweight test runner. Document gaps (e.g. live API not available). Do not claim unexecuted tests passed.

## 13. Phased implementation

### Phase 0 — Existing repo inspection
Inspect files and dependencies. Confirm .gitignore includes .env.local and secrets; ensure .env.example can be committed. Identify existing App Router path and local run commands. Check whether Supabase project/SDK exists; give user safe setup instructions if not.

### Phase 0.5 — Street View proof and first questions (BEFORE THE BACKEND)
Street View is the biggest risk, so test it before building around it.

- Build one throwaway page, clearly marked as a spike, showing about five locations with the Maps JavaScript API. The user creates the key, restricts it, sets quotas, and puts it in `.env.local`.
- Check: panoramas load at the intended place, clues are visible, address and street labels do not reveal the answer, it works on mobile, and Google's logo and attribution stay visible.
- Measure billing in the Google Cloud console: does moving one viewer to a new location count as another load? Listed price as of December 2026: 5,000 free Dynamic Street View loads per month, then $14 per 1,000. Recheck before enabling billing.
- Read the Google Maps Platform terms, which prohibit storing Google Maps content or creating content from it (section 3.2.3). Settle whether choosing locations and writing clues while viewing Street View is allowed. Until then, write clues from independent sources. Evaluate Mapillary if the answer is no.
- Build the location pool. `npm run pool:pick` adds random towns from GeoNames (CC BY 4.0, credit required in the app) to `content/location-pool.json`, spread across continents and town sizes. At `/review` (local only), check them for Google imagery and approve or reject each one, setting difficulty and starting angle.
- The Maps policies also say not to "construct a location index from Street View imagery". The pool therefore stores only GeoNames data and our own decisions. Confirm with Google that this use is allowed before scaling the pool or launching.
- Write at least 15 questions (5 per difficulty) for approved locations: three distractors and an explanation from independent sources. Try them on a few people.

**Exit gate:** a written go/no-go on the imagery provider covering loading, answer leaks, cost per game and terms; 15 draft questions playtested. Then delete the spike page.

### Phase 1 — Content data foundation
- Create/update a version-controlled SQL migration for countries, locations, questions, question_options, constraints, indexes, explicit RLS and minimum server grants.
- Include controlled publish validation and a repeatable seed built from the Phase 0.5 draft questions.
- Install Supabase SDK only if missing; configure server-only connection with env validation.
- Create a minimal health check that verifies connectivity without returning private database rows or credentials.
- Add read-only internal content repository and validation tests.
- Show how to apply migrations in a local/dev Supabase project, then verify results. Ask before executing against a remote production database.

**Exit gate:** schema exists, seed is repeatable, private tables are inaccessible to anon, backend connects to test/dev project and content validation passes. If cloud credentials are not available, stop at documented local/mock tests and tell the user exactly what to configure.

### Phase 2 — Durable game engine
- Add games, game_rounds, round options and guest ownership.
- Create atomic start/answer/skip/next transactions and API handlers.
- Implement and test selection, round states, score rules and retry behavior.
- Test complete five-round sessions without imagery through fixtures.

**Exit gate:** tested end-to-end session via API, no duplicate scoring, stable round order, valid ownership, no premature correct answer fields.

### Phase 3 — Playable MVP
- Build the production panorama component from what the Phase 0.5 spike proved; validate enough locations.
- Connect minimal frontend to backend and actual imagery.
- Show original educational feedback after guessing and final summary.
- Add the skip-broken-round button and basic usage limits.

**Exit gate:** five real, verified, distinct rounds playable in each difficulty, no console errors during normal flow, proper errors for unavailable imagery, tests and build passing (or explicit documented limitations).

### Phase 4 — Content scalability
- Extend the Phase 0.5 town picker and review page (database-backed, categories, stale-imagery checks).
- Expand to approximately 100 locations per difficulty as coverage, sourcing and quality allow.
- Add player location reports, and descriptive accuracy and distractor statistics. Track usage and performance.

### Phase 5 — Engagement
- Daily challenges with immutable assignments, user accounts, access policies, ranked leaderboards, streaks, learning history and themed packs.
- Define competitive fairness, eligibility, anti-abuse and reset timezone before launching ranked modes.

### Phase 6 — Visual design and deployment
- Create original TerraSeekers visual identity, responsive polish and accessibility refinements.
- Deploy approved build to Vercel with appropriate environment variables, database permissions, provider key restrictions, quota limits and monitoring.
- Promote migrations safely, document setup, operational costs and rollback procedure.

## 14. Hosting and cost guardrails

The intended initial deployment is Vercel + Supabase. Use development/free tiers if eligible and within their current limitations, but verify pricing and commercial-use restrictions before launch. Maps imagery is the primary variable cost, plus database egress and compute as traffic grows.

Estimate usage from players × games × rounds × actual billed imagery events per round. Monitor provider usage, set quotas and billing alerts, and rate-limit abusive requests. Avoid unbounded API loops or fetching future panoramas unnecessarily. Do not promise free unlimited hosting. Domain purchase, commercial tiers and paid API activation require a separate decision.

Useful official references (verify current details before implementing):
- https://supabase.com/docs/guides/api
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/api/securing-your-api
- https://developers.google.com/maps/documentation/javascript/streetview
- https://developers.google.com/maps/documentation/streetview/policies
- https://developers.google.com/maps/billing-and-pricing/pricing
- https://nextjs.org/docs/app
- https://vercel.com/docs

## 15. First Claude Code interaction

Read this specification, inspect the existing repository, then report:
1. What is already configured and working.
2. Any changes needed to match the architecture.
3. A short plan for the current phase.
4. The concrete files and commands you intend to create/run.

Proceed with the current phase only, in incremental steps. Do not implement the visual design, accounts, leaderboards, adaptive difficulty, multiplayer, or entire app yet. If a decision is genuinely ambiguous, propose a sensible default and identify the tradeoff. Keep me informed and explain the key database and backend choices so I can learn how the application works.
