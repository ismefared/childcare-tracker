# Product catalogues

## `ubat_kanak_kanak_malaysia.json`

A ChildCare product catalogue generated from the user-supplied dataset (`data.zip` →
`data/ubat_kanak_kanak_malaysia.json`, sourced from NPRA QUEST3+ / registered-product listings
and product leaflets).

### Contents

- **99 oral-liquid products**:
  - Paracetamol: 69 (strengths 120 mg/5 ml and 250 mg/5 ml)
  - Ibuprofen: 14 (100 mg/5 ml, 200 mg/5 ml, 20 mg/ml)
  - Cetirizine: 16 (5 mg/5 ml and 1 mg/ml)
- Fields per product: `medicationId`, `brandName`, `registrationNumber` (MAL number),
  `formulation`, `concentrationMg`, `concentrationVolumeMl`, `measurementIncrementMl`.
- **99 DRAFT clinical configurations — one per product** (`draftConfigs`), built by
  `scripts/build_draft_configs.py` from each product's NPRA QUEST3+ leaflet text:
  - **69 paracetamol** products use `MG_PER_KG` **15 mg/kg per dose** (Omni Calculator
    Paracetamol Dosage Calculator formula: dose = weight × 15 mg; leaflet range 10–15 mg/kg),
    max single 15 mg/kg, max daily 60 mg/kg, rolling 24-hour window, max 4 doses/24 h. Minimum
    interval (4 h or the leaflet's stricter 6 h), age limits and adult caps (1000 mg single /
    4000 mg daily where the leaflet includes >12 years/adults) are set per product leaflet.
    Paracil 250 is capped at 500 mg single / 2000 mg daily as stated in its leaflet.
  - **12 ibuprofen** products use `AGE_BAND` fixed doses converted from the leaflet mL table
    (mg = mL × concentration), e.g. 100 mg/5 mL: 2.5 mL = 50 mg, 5 mL = 100 mg, 7.5 mL = 150 mg,
    10 mL = 200 mg, 15 mL = 300 mg; Nurofen 200 mg/5 mL uses `WEIGHT_BAND` (20–<30 kg → 200 mg,
    30–<40 kg → 300 mg) because its leaflet is weight-based.
  - **13 cetirizine** products use `AGE_BAND` fixed doses (or `FIXED` 10 mg once daily when the
    leaflet only gives ≥6 years once-daily dosing); daily maximum 10 mg; twice-daily bands use a
    12 h minimum interval and max 2 administrations/day. No cetirizine config uses weight-based
    dosing.
  - **2 PRESCRIBED_ONLY** configs (YSP Ibuprofen Suspension, Ceritec Syrup) because their
    leaflets contain no numeric dose table; they cannot calculate and direct the user to the
    prescriber.
  - All configs carry the leaflet title, NPRA QUEST3+ URL, original dosing text, interpretation
    notes, and the online-verification result.
- **No configuration is VERIFIED or ACTIVE after import.** Every entry is DRAFT; the app cannot
  calculate until a human verifies and activates that specific product config.
- Volume is calculated from the product concentration and rounded DOWN to
  `measurementIncrementMl` (0.01 mL placeholder, preserving two-decimal results such as
  28.5 kg → 427.5 mg → 8.55 mL); the exact unrounded volume is also shown.

### Authoritative source verification

Every product's NPRA QUEST3+ leaflet URL was fetched online on 28 December 2026 by
`scripts/verify_catalogue_sources.py`. Results are in `source_verification.json`:

- 99/99 leaflet PDFs accessible (HTTP 200, valid PDF).
- 98/99 ingredient text confirmed by extracting the online PDF text (92 directly; 6 scanned
  leaflets confirmed against the dataset OCR text).
- 1/99 scanned PDF accessible online but image-only with no OCR text available in the dataset
  (`MAL20142417AEZ`, Cetirizine Syrup 5 mg/5 mL) — its configuration is marked for manual
  visual verification before activation.
- Product data and configs remain DRAFT and require human Verify → Activate.

### Excluded from this catalogue (16 products)

The application supports oral suspension/solution/syrup only:

- 11 suppositories (paracetamol)
- 3 chewable tablets (paracetamol)
- 2 oral drops (paracetamol and cetirizine)

The original dataset remains the reference for those products.

### Important cautions before importing

1. **`measurementIncrementMl` is a placeholder** of `0.01 ml` for every product. This is the
   rounding increment used by the calculator. Verify it against the measuring syringe/device you
   will actually use and edit the product after import if needed. Existing products still carrying
   the earlier 0.25 ml placeholder are upgraded automatically when the bundled catalogue revision
   is imported.
2. **Product details must be verified** against the carton or the official NPRA/KKM record
   (registration status can change). Names, strengths and MAL numbers were mapped mechanically
   from the supplied dataset.
3. **Every config is DRAFT and unusable until a human verifies and activates it.** Review the
   leaflet and notes first; do not activate a product whose values or measuring device you have
   not checked. Where a leaflet has only age-band ranges, paracetamol uses the weight-based
   15 mg/kg Omni method and the notes explain the interpretation; verify it is appropriate.
4. **Age-band limits** follow the leaflet age table (lower-bound inclusive, upper-bound exclusive).
   A child just outside a band is blocked rather than guessed. Where the leaflet gives only a
   special infant schedule (e.g. under 6 months, or 2–3 months post-immunisation), the automatic
   config starts at the older age and the note says so.
5. **PRESCRIBED_ONLY configs** (YSP Ibuprofen, Ceritec Syrup) never calculate; use the
   prescriber's instructions and record administration through the normal workflow only after
   the config is verified/activated as prescribed-only.
6. Formulation (`ORAL_SUSPENSION` / `ORAL_SYRUP` / `ORAL_SOLUTION`) was inferred from the product
   name; treat it as a label detail to confirm.
7. Leaflets with OCR-extracted tables are flagged in `referenceNotes`; double-check the physical
   leaflet before activation.

### How to import

1. Open the application → **Settings → Clinical Configuration Management**.
2. Click **Import catalogue** and select `catalogues/ubat_kanak_kanak_malaysia.json` (or rely on
   the bundled auto-import / **Bundled catalogue** button).
3. Review the preview (99 products, 99 draft configurations) and click
   **Import products and drafts**.
4. Edit any product whose `measurementIncrementMl` differs from your measuring device.
5. Open each product you intend to use, read the DRAFT's reference/notes, click **Verify**, then
   **Activate** (this is the human attestation). Nothing is active automatically.

The catalogue can be regenerated from the original dataset:

```bash
python3 -I scripts/verify_catalogue_sources.py \
  /path/to/data/ubat_kanak_kanak_malaysia.json \
  catalogues/ubat_kanak_kanak_malaysia.json \
  /tmp/verify-downloads catalogues/source_verification.json \
  /path/to/data/text_ocr

python3 -I scripts/build_draft_configs.py \
  /path/to/data/ubat_kanak_kanak_malaysia.json \
  catalogues/ubat_kanak_kanak_malaysia.json \
  catalogues/source_verification.json \
  catalogues/draft_configs.json

python3 -I scripts/build_catalogue_from_dataset.py \
  /path/to/data/ubat_kanak_kanak_malaysia.json \
  catalogues/ubat_kanak_kanak_malaysia.json \
  catalogues/draft_configs.json
```
