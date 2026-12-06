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
