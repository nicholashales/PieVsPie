# Qualifying Session launch

In qualifying mode, the homepage opens the existing arena with two random characters. Voters choose a winner, see the win and loss poses, and can draw another pair after voting. No Mince Meet number is needed. Each signed round can contribute one vote. Retries reuse that round and recover the same receipt.

The public registered-battle and legacy practice endpoints are closed in this mode. Qualifying votes are stored in `qualifying_votes`. They never enter the registered competition's audit or BTL standings.

## Artwork and reports

The candidate IDs and aliases match the 50-character artwork handoff. The current checkout has three legacy poses for 28 of them. They serve as the qualifying artwork until approved replacements are supplied.

To publish studio artwork, put only approved transparent PNGs in `images/qualifying/`. Rename the six exported poses for each candidate to the stable numeric ID followed by corner and pose. For example, ID 29 uses `29-red-neutral.png`, `29-red-win.png`, `29-red-lose.png`, `29-white-neutral.png`, `29-white-win.png`, and `29-white-lose.png`. A candidate without legacy poses enters the draw once all six PNGs are present at build time. The build uses the complete corner-specific set when both formats are available. Keep private studio sources and drafts out of the public Worker assets.

The authenticated `/admin/qualifying` page and its CSV include wins, losses, appearance counts, win percentage, and whether each candidate can currently be drawn. `/admin/qualifying-votes.csv` exports the individual rounds. Compare win rates alongside the number of appearances, particularly when candidates joined at different times. Candidates with no votes have no win percentage. The report informs the owner's selection.

## Local rehearsal

1. Run `npm ci` and `npm test`.
2. Create a private, temporary Wrangler env file with `SITE_MODE=qualifying` and `QUALIFYING_SIGNING_KEY` set to 64 random hexadecimal characters. Keep the signing key stable while people may have pending votes. Use a disposable local database state directory.
3. Apply D1 migrations with `npx wrangler d1 migrations apply DB --local --persist-to <local-state>`. Start `npx wrangler dev --local --env-file <local-env-file> --persist-to <local-state>`.
4. Check that the homepage leads to `/qualifying/`, `/api/health` returns OK, and the arena draws, animates and saves multiple votes without a code. Verify voting after reconnect, disabled registered and practice endpoints, and access to the qualifying exports through admin authentication.

## Live launch and close

1. Prepare the approved live Worker and D1 binding. The checked-in Wrangler configuration points to the test database. Keep the 2025 site available and confirm the intended hostname and rollback routing before changing public traffic.
2. Back up the target database and reconcile the migration ledger. Apply migration `0006_qualifying_votes.sql` through the standard ordered migration flow. Store a 64-character random hexadecimal signing key as the Worker secret `QUALIFYING_SIGNING_KEY`. Configure the existing admin password and rate-limit binding for private results. Set `SITE_MODE=qualifying` and leave `ENABLE_PRACTICE` unset.
3. Before routing public traffic, run the local rehearsal checks against an approved staging Worker with its own database. Verify the draw contains the intended roster and review the physical devices and corporate-network checks in the [production runbook](production-release-checklist.md).
4. To close qualifying, export the raw and summary results and preserve the D1 backup. Switch away from qualifying mode once the replacement experience is ready. The qualifying API will close, and its stored votes will remain available to the admin reports. Reversing mode or routing does not require deleting votes.
