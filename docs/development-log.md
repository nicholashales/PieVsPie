# Pie vs Pie 2026 development log

## 28 November 2026

Started from the owner handover on `2026-codex-development` (`daec026`), based on `2026-cloudflare-migration` (`b03238d`). Read `AGENTS.md`, the release gates, and the existing Worker, database migrations, arena, and reports.

### Backlog work

1. Added repeatable tests against local D1, SQLite and Chromium. The Worker uses the same compatibility date in the tests and in Wrangler. Tested upgrades with missing or partially applied migrations, input and method validation, same-origin guards, replay after lost acknowledgements, simultaneous edits, removed votes, report isolation, fractional scoring and convergence of the regularized BTL solution.
2. Replaced the legacy submission form and separate practice panel with one multi-judge workflow in the original arena. Registered codes resolve server-authoritative ordered pairs. Added winner and note corrections, confirmed removal, per-operation local storage, retry and confirmation states, and a review flow for conflicting edits. A rejected change can be reviewed against the latest vote before explicitly reapplying it. Reloading the arena after browser restart needs a connection. Once loaded, the voting form can queue work offline.
3. Added admin restoration from an explicit historical revision. The new event stores its source sequence and preserves all prior events. Added rate-limited Basic authentication, same-origin restore checks, and paginated audit and raw vote reports with CSV exports for history, votes, weights, standings, and legacy rows. Practised an exact local SQLite backup and independent D1 restore, including notes, revisions, timestamps and integrity checks.
4. Added versioned manifest validation, a repeatable local SQL import and printable QR cards. The manifest refers to the existing stable roster IDs. The database retains the legacy alias columns and enforces permanent ordered corners and case-insensitive code uniqueness. The final roster and production pairings were unavailable, so only disposable test fixtures were generated. Historical website files remain in the checkout.
5. Updated local setup, test deployment, card workflow and release documentation. The owner runbook covers clean separate D1, migration verification, exact backups, legacy archive, corporate network acceptance, HTTPS/DNS and rollback.

### Verification and resumption

- Run `npm ci`, `npm test`, `npm run build`, and `git diff --check` from the root. The final run passed all 13 tests and the legacy build.
- No remote deployment, database writes, DNS changes, or charges were made. The remote test D1 migration ledger remains unverified, particularly migration 0002. Use the [release runbook](production-release-checklist.md) with the owner before deployment.
- The final owner-approved roster, ordered pairings, physical QR proof and corporate network tests remain release inputs. The historical workbook was unavailable. BTL was verified against analytic and synthetic cases without needing the workbook.
- Resume on the development branch and target `2026-cloudflare-migration` for review. Confirm the Workers Builds trigger configuration before publishing a branch or opening a PR if either action can create a remote deployment.

### Local command results

- `npm ci --cache /workspace/.npm-cache --no-audit --no-fund` installed the locked dependencies on Node 24. npm printed lifecycle coverage warnings for esbuild and workerd. Both binaries ran successfully in the builds and tests.
- `npm test` validates the Worker asset build and runs the Chromium, local D1, SQLite backup and scoring suites. The volume test imports 200 disposable codes, generates 200 QR cards, and checks 1,000 acknowledged votes and 200 battle weights.
- `npm run build` built the unchanged legacy Vite root. `git diff --check` checks whitespace in the changes.
- `npm run fight-cards -- "$pvp_check/manifest.json" "$pvp_check/cards"` generated one local card and SQL file. `npx wrangler d1 migrations apply DB --local --persist-to "$pvp_check/state"` applied all five migrations. `npx wrangler d1 execute DB --local --persist-to "$pvp_check/state" --file "$pvp_check/cards/register.sql"` succeeded twice and the registration query returned one matching pair.
- `npx wrangler dev --local --ip 127.0.0.1 --port 8792 --persist-to "$pvp_check/state"` served the local health check, sample pair, arena and JavaScript with the expected content type. The first smoke run found that static asset HEAD requests returned 404. The route now handles HEAD and the repeat smoke passed.
- The browser restore form failed when the admin response used a no-referrer policy. Changing that policy to same-origin allowed Chromium to submit the form while preserving the exact same-origin POST check. The final browser run passed.

### Review handoff

- Implementation commit: `a10d27f`. The review destination is `2026-cloudflare-migration`. Native Git read and a dry-run push worked, but GitHub CLI authentication was unavailable for opening the PR. No remote branch was updated. Confirm the Workers Builds preview triggers before publishing.

### PR #1 release-readiness review

- GitHub [PR #1](https://github.com/nicholashales/PieVsPie/pull/1) targets `2026-cloudflare-migration` from `2026-codex-development`. The owner confirmed pushes to the development branch do not trigger Workers Builds.
- The private key had already been removed in `9323c53`. Removed the public companion from the development tip and verified both paths are ignored with `git check-ignore --no-index mykey mykey.pub`. Recorded the owner's key identification in the [historical remediation plan](ssh-key-remediation.md).
- `npm test` passed all 13 tests. `npm run build` passed. `npx --no-install wrangler d1 migrations apply DB --local --persist-to "$pvp_release/state"` applied migrations to a fresh disposable D1, and the corresponding `migrations list` reported none pending. With `npx --no-install wrangler dev --local --ip 127.0.0.1 --port 8793 --persist-to "$pvp_release/state"`, health, arena, and rules passed. Both key URLs and the disabled practice route returned 404.
- The checked-in Wrangler configuration targets test D1. Production readiness still needs a separate production binding, remote test migration-ledger reconciliation, final roster and ordered pairings, printed QR proofs, staging checks on phones and a corporate network, and a verified archive and rollback plan. No production or staging configuration was applied during this review.

## 29 November 2026 — Qualifying Session

- Added a code-free qualifying homepage using the arena's existing winner and loser poses and persistent browser outbox. The server draws distinct random pairs, signs each round, and uses its ID for idempotent receipts. Migration 0006 creates a separate vote table, with protected summary and raw CSV reports.
- Aligned candidate IDs with the artwork studio handoff. The existing 28 candidates are drawable. New candidates enter automatically when their complete six-pose approved exports land. Qualifying selection uses win rate and appearance counts. There is no automatic cut.
- The environment lacks a Cloudflare identity and the proxied API connection returned HTTP 403. No deployment, remote migration, DNS change, or charge was attempted. See the [qualifying launch runbook](qualifying-launch.md) for the live binding, secret, and smoke-test gates.
- Final validation passed all 17 tests with `npm test`, plus `npm run build` and `git diff --check`. The tests cover artwork eligibility, signed round validation, duplicate and conflicting receipts, separate reports, poses, and reconnect. Wrangler local smoke with a disposable state directory and env file applied the six migrations and verified health, homepage routing, a distinct random pair and a successful persisted vote receipt.

## Vote integrity, 6 December 2026

Registered votes now record the proof the server accepted and pseudonymous browser and network identifiers. Historical operations without evidence display as unknown. The password-protected /admin/integrity page supports filtering, CSV and append-only reasoned moderation in independent official and trial scopes. Six additions from a browser or twelve from a network in ten minutes flag a vote for review. The shared admin credential identifies actions as admin. Optionally bind a stable INTEGRITY_HMAC_KEY of at least 24 characters before launch to decouple network identifiers from ADMIN_PASSWORD rotation.

Built with node build-arena.mjs and ran node --test --test-concurrency=1 tests/*.test.mjs with PVP_CHROMIUM pointing to installed Chrome. All 40 tests passed, including browser restart, corrections, 1,000 submissions, family ballots and exclusion/reinstatement. All 168 private printed token/pair combinations passed local Worker verification. Applied and verified the eleven additive migration objects in the live test database. Before and after counts were eight trial events and zero official events.

## 2026-12-07 — Championship replay preview

Base: actual remote migration branch at 7d40a6829b255a82ccabafaed81fe3a0c5acee47.
Routes: /championship-preview/ and authenticated /admin/championship-preview.
No changes to voting handlers, homepage, arena assets, standings.js, or database writes.

Replay is derived on demand from a single consistent D1 query over registered
official judge events and official moderation events. It backfills existing
audit history automatically and handles revision edits, removal, restoration
and exclusion/reinstatement. Same-millisecond events form one time slice
because the two streams have independent sequences. Trial, qualifying,
legacy and unregistered battles are excluded. The current frame uses the
original battleWeights and standings functions. No persistent history table
was created: live schema inspection is blocked by Cloudflare authentication,
and the append-only audit log already supplies the history read-only.

Public data is restricted to rounded central quartiles of log strength,
based on daily snapshots delayed at least 48h after day-end. Requires 20
rated fighters, 30 scored battles and 20 distinct battles involving at least
20 distinct fighters in that day's audit slice. No individual paths, IDs,
names, results, exact times, counts or underlying events are sent to public
clients. This reduces inference risk but is not a formal differential privacy
guarantee against an attacker with extensive auxiliary information.
Admin uses existing Basic authentication and rate limiting, no-store and noindex.

Before deployment: authenticate to the correct Cloudflare account, confirm
the live Worker and D1 binding, then run the following READ-ONLY query:
SELECT type,name,sql FROM sqlite_master WHERE name IN
('registered_fights','judge_events','integrity_actions','counted_judges',
'btl_history','btl_ratings');
Do not create a history table speculatively. Check whether existing tables
have compatible history and compare replay's latest frame with live standings.
Deploy the preview routing changes only, preserving production bindings,
settings, secrets and all existing routes. Never deploy using the historical
test configuration without confirming the current deployment settings.

Local tests: node build-arena.mjs; node --test tests/championship-replay.test.mjs.
All three passed, including D1 matching current scoring, authentication,
synthetic edits/removals/moderation, delay and payload checks. Browser checks
also passed using PVP_CHROME pointing to installed Chrome.
Live curl checks: homepage redirected to arena and returned 200; both
pievspie.online/championship-preview/ and pievspie.nhales.workers.dev/championship-preview/
returned 404. Wrangler whoami reports unauthenticated. No remote writes or
deployment performed.

### Event-level replay refinement

Every accepted official judge action now produces a separate full-precision
BTL frame, including same-millisecond concurrent votes (ordered by audit
sequence). Multi-vote moderation batches remain atomic. The immutable
audit log is the durable source of truth; snapshots are deterministically
reconstructed on demand, without changing the voting transaction or
duplicating stored ratings. The private player shows the action counter
and uses faster playback. The public release remains a separate privacy
projection; grouping never removes source events. The three replay tests
and installed Chrome rendering check passed after this refinement.

### Stored championship history, 7 December 2026

Live D1 migration 0011 creates one btl_history row per accepted official vote or moderation action. The database inserts the history row with the audit event. A dedicated scheduled Worker fills pending ratings and battle weights every minute. A replay request can also fill pending rows. Completed frames are read from D1. Concurrent writers use conditional updates. Historical ties across audit streams use the documented vote-first order. New frames follow database insertion order.

The live backfill completed with 41 snapshots, 821 fighter ratings and zero pending rows. All 28 current ranks agreed with the official standings. The maximum absolute BTL difference in an independent Node calculation was 1.78e-15. The hosted public preview returned 200 and the admin route required authentication. Synthetic regression checks used node --test tests/championship-replay.test.mjs.

### Uniform-time championship replay

Playback covers the available timeline in 60 seconds at a constant clock rate.
The chart draws its paths through every available snapshot and reveals the paths
at screen refresh rate. Moving dots interpolate between scores, while the tables
show the last recorded action. Previous and next controls select exact snapshots,
including same-time actions. Chart height scales with the viewport from 460 to
800 pixels. The local Chrome replay regression passed, including chart height,
play, pause and stepping.

### Live admin replay with moving portraits

The protected /admin/championship-replay page is linked from the admin reports.
Portrait positions use the time-interpolated log scores. The speed selector
ranges from 0.25× to 8× and can change during playback. Fighter art is cropped
from existing sprites and missing art uses initials.

Twenty local replay, private inventory, holding-mode and voting tests passed,
including the Chrome replay test. Production version 2ae5eb15-327e-4acb-a33b-13bb364931bb
was deployed at 100%. The live admin URL challenged anonymous access, a portrait
asset returned 200 and the live arena HTML matched its pre-release copy. The
public replay is enabled only on the separate preview deployment.

## 2026-12-11 — Confidential product identities in weighted standings

- The authenticated official `/admin/standings` HTML page now displays the product name from `private_pie_assignments` next to each fighter. The fighter's stable roster ID and permanent card registration are used for matching, including historic names. Missing or conflicting mappings are labelled unverified rather than guessed.
- The lookup is read-only and happens after admin authentication, only on the official HTML report. CSV, demo standings, public endpoints, voting, rating calculations and inventory contents are unchanged. Existing no-store/noindex protections remain; the page adds no-referrer and a confidentiality warning. No real product mappings appear in source control or test fixtures.
- Local test command: `node --test tests/private-standings.test.mjs tests/private-inventory.test.mjs` — 7/7 passed, including authentication, escaping, alias matching, missing/conflicting IDs, and unchanged CSV.

## 17 December 2026 — Pie Command
Added the illustrated report, shared public navigation and CALM appeal. Selected pages 5, 85 and 159 of the 168-card backs PDF by shared image IDs. Verified all 38 assets with git hash-object against uploaded blob IDs. Ran node --input-type=module --check via stdin on worker.js, build-arena.mjs and behind-the-scenes/page.js (all passed). Checked navigation and appeal strings in three HTML files. Browser checks pending. No D1 changes.
