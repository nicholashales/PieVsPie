# Style Bible addendum — relative character height (v1)

Status: provisional production calibration, pending visual approval. The original Character Bible specifies relative stature, shared scale and foot placement but does not provide numerical heights. This addendum governs the new studio. The numeric register is not a claim that all celebrity heights have been verified.

## Shared geometry

- Master output: 1024 × 1024 RGBA PNG; common ground anchor (512,900), pixel coordinates from top left.
- Universal scale: 3.5 px per cm at 1024 resolution; targetHeightPx = round(referenceHeightCm * 3.5). If higher-resolution masters are used, multiply canvas, anchor and scale by the same resolution ratio.
- Measure the upright neutral body from the support-plane/sole landmark to the crown of the anatomical pie head, excluding hairstyle volume, hats, crowns, raised hands, weapons, separate props, flames and furniture. Use consistent footwear allowance; unusual high heels are additional silhouette height, not a reason to shrink the body.
- Target height refers to a standing-equivalent character, not the alpha bounding box. R2-D-Licious is measured from the ground contact to the top of its fixed dome, excluding extendable tools.
- Preserve the character-specific head/body ratio, broadness, limb lengths and approved face. Never stretch one axis. No automatic independent fill-to-canvas normalization.
- Use manual or validated landmarks to compute uniform scale from the upright neutral reference. Store the source landmarks and transform; derive comparable landmarks for each pose or use the calibrated neutral body dimensions. If the generation varies in anatomical proportions, flag for revision instead of distorting it.
- For seated Greggs Davies, use a standing model reference or calibrated head/torso/limb measurements to derive equivalent stature; the throne must not determine his scale. In seated/crouched/jumping/slumped poses, natural silhouette height varies. Do not scale such poses to standing target. Maintain floor contact (or an intentional documented airborne offset) and preserve prop placement.
- Allow overflow flags and regeneration/recomposition for oversized props; never shrink an entire character to fit a raised prop. Keep at least 40 px clearance to canvas edges where practical; do not clip. If the global standard is inadequate, adjust it consistently for the whole roster, with versioned exports.
- Store anchor, scale version, source pose, original dimensions, calibrated body height, scale factor, landmark coordinates, standing-equivalent height, alignment offset, and measured head-to-body ratio. Keep original artwork immutable. A height edit creates new derived exports; no destructive changes to approved sources.

## Register

See [HEIGHT_REGISTER.csv](HEIGHT_REGISTER.csv) for all 50 immutable IDs, source counterpart, height, target pixels, build, and provenance. Source-supported values and unverified design estimates are all provisional until user review. Particularly uncertain: Jasmin Paris, Courtney Dauwalter, Hassanal Bolkiah, Keke Rosberg. Fictional Star Wars character heights use the official Databank. Approximate celebrity heights are design inputs; do not present them as authoritative measurements.

## Artwork Studio implementation

Add a Height & Scale view with all 50 neutral sprites on one shared baseline and ruler, same pixels-per-centimetre at any zoom; horizontal scroll or wrapped groups with repeated rulers at identical scale. Show target height, actual calibrated standing-equivalent height, difference, source/verification status, and body build. Toggle roster order / height order without changing IDs. Include red/white comparison and pose switching, with standing reference guides retained for crouched poses. Use actual imported sprites; show a labelled placeholder for missing ones. Editable height and landmark fields, side-by-side before/after, lock calibration, flag tolerance beyond ±3% of target upright neutral height. Treat missing/uncalibrated measurements as unknown, not passing. Show versioned calibration state separately from artwork approval.

Use the provided [HEIGHT_PREVIEW.html](HEIGHT_PREVIEW.html) as a simple layout prototype. It accepts already-normalized neutral PNGs locally; it is not a calibration tool or a substitute for the persistent studio.

## Acceptance

Greggs Davies (203 cm / 711 px) is visibly larger than Brandy Toksvig (152 cm / 532 px); R2-D-Licious (109 cm / 382 px) is shorter still. Tall hats and props don't alter body scale. Crouched defeat does not enlarge relative to neutral. Red/white versions share anatomical scale and anchor. Test all 300 derived assets for no clipping and no distortion. Export scale metadata in the asset manifest.
