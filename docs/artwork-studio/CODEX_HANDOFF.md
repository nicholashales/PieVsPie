# Pie vs Pie Artwork Studio — Codex handoff

Build a working private artwork production studio on this branch, separate from the public game. Do not alter public voting or deployment. Implement and test, not just propose.

## UI
50 stable numbered rows; sticky headings and fighter ID/name/face thumbnail, six aligned image cells (red neutral/win/lose, white neutral/win/lose), comments, progress, controls. Adjustable thumbnail size, full-size inspection, responsive horizontal scroll, filters All/Not started/In progress/Needs revision/Ready for review/Success. Success moves a character out of the active queue without deleting history; reopen supported. Show approved poses /300 and completed fighters /50. Every cell has upload, generate/revise, previous/next versions, comparison, rollback, approve, download and comments. Maintain immutable versions; restoring changes current pointer only. Protect approved artwork. Persist across devices with authentication and private storage; keep artwork out of public repository and public site.

## Generation
Secure server-side OpenAI API key in environment/secret manager, never client or git. Verify current official API model IDs, sizes, transparency and edit/mask support; configurable model/quality/resolution. Dry run, cost estimates and spending controls, explicit batch confirmation, queue pause/retry/cancel. Use approved face plus relevant character specification and current image for targeted revision. Prompt preview editable. Support neutral, three red poses, six-pose draft, individual pose, white counterpart and masked edit. No unrelated characters. Generate individual final PNGs; review sheets assembled from them. Never flip handedness or lettering. Retain version metadata including prompts, references, settings, dates, comments and costs when reported. Never regenerate approved poses without explicit unlock.

## Art rules
Actual anthropomorphic mince-pie head, not human head; approved likeness, varied shapes, simple noses, solid black pupils (mechanical eyes/eyewear exceptions), bold ink comic style, rich colour and subtle grain. No ground shadows, red underlines, victory dashes, frustration squiggles, extra limbs or unexplained floating/disappearing props. Exact readable lettering, correct anatomical handedness and physical rotation. Individual character-specific joke communicates outcome. Red faces right with holly + visible red accent, white faces left with mistletoe + visible white accent; both cues on character. Consistent relative scale and feet anchors; generous margins. Transparent PNGs; target 1024 square or higher where native resolution permits; no false claims of native detail from upscaling.

## Import/export
Import existing Character Bible Markdown, CSV face choices, JSON, PNG and ZIP; don't invent missing references or mark drafts approved. Import six-pose sheets with interactive crop boundaries, alpha preview, scale and anchor adjustment; validate dimensions, alpha, empty/duplicates/clipping, completeness. Export selected/current approved PNGs, six per fighter, ZIP, 50-page review PDF, contact sheets, JSON manifest and backup with versions/comments. Naming 03-brandy-toksvig-red-neutral.png. Review row order red N/W/L, white N/W/L. Private source assets supplied separately by user; do not expose them in public repo.

## Roster (immutable IDs)
01 Alan Star
02 Billie Pieper
03 Brandy Toksvig
04 C3-Pie0
05 Camilla Mixing-Bowls
06 Crustia Winkleman
07 Crustin Hoffman
08 Crusty Springfield
09 Dave Grohlling Pin
10 Dr Choux
11 Greggs Davies
12 Icing Charles
13 Jasmin Pieris
14 Kevin Pietersen
15 Linford Crusty
16 Luke Piewalker
17 Miley Pyrus
18 Mince Pyson
19 Mr Feast
20 Oscar Pastry
21 Piela Radcliffe
22 Pieman Cowell
23 Pieter Schmeichel
24 Princess Pieanna
25 R2-D-Licious
26 Shortcrustney Dauwalter
27 Stephen Pie
28 The Sultana of Brunei
29 Pyle Walker
30 Romesh Raisinathan
31 Piegel Mansell
32 Cakey Rosberg
33 Kylie Minceoge
34 Dough-a-Lipa
35 Jammy Oliver
36 Bruno Marzipan
37 Benedict Crumberbatch
38 Tom Crust
39 A-Dough-le
40 Taylor Sift
41 Geri Bakewell
42 Catherine Tart
43 Bake-oncé
44 Ryehanna
45 Ariana Gran-dough
46 Phoebe Waller-Brioche
47 Victoria Spongeham
48 Merry Berry
49 Dough-lly Parton
50 Pie-rce Brosnan

## Latest pilot overrides
03 holly tie/ruby earrings vs mistletoe tie/pearl earrings, exact QI — Quite Intoxicating card, tilted spilling brandy in defeat.
13 flat brows, circular normal-size watch on anatomical left wrist, text oriented elbow to hand; win 59:58:21, lose 60:00:01. Candy-cane hiking poles in every pose, broken in defeat. No book pages in neutral; actual printed torn book pages in other poses, retained in right vest pocket if present. White-ish top in white corner. Holly/mistletoe vest patch, red/white strap. Resolve any ambiguity with actual latest successful sheet.
15 dark pastry face matching skin tone, red kit and shorts in red corner, white kit and shorts in white corner, athletic build, large lunchbox closed until defeat reveals socks, holly/mistletoe badge. Fictional joke.
16 mousey brown hair, hood up, conventional green lightsabre anatomical right hand, fork left, neutral assesses both, win intact pie raised on fork, lose flaming pie on sabre. Holly/mistletoe clasp, red/white belt.
50 clipped waist ID 007 / LICENCE TO FILL, DVD PIE ANOTHER DAY in left hand, martini in right, garnish on stick, composed win, spill in defeat, holly/mistletoe boutonniere and red/white pocket square.
26 mirrored glasses from newer face (not 24). Sultana is male. 18 tattoo anatomical left eye and gap between front teeth; 19 rounded rosy cheeks; 35 fuller lips rounded chin; 39 both black pupils. Use actual approved references where supplied.

## Build order and tests
Phase 1 persistent dashboard, import, versions, comments, approval, Success, backup. Phase 2 secure API/queue/cost. Phase 3 crop/alignment/export. Future animation from approved sprites. Inspect existing architecture and deployment before selecting stack. Test import sheet, extract six, comment, mock revise, new image in place, compare/rollback, approve, Success, refresh, export and restore. Report branch, commits, tests, setup and limitations. Do not claim real paid generation or missing approved media. No automatic spending.

## Required height calibration addendum
Implement [STYLE_BIBLE_HEIGHT.md](STYLE_BIBLE_HEIGHT.md) and import [HEIGHT_REGISTER.csv](HEIGHT_REGISTER.csv). Use [HEIGHT_PREVIEW.html](HEIGHT_PREVIEW.html) as the common-baseline layout reference. Do not normalize by whole-image bounds.
