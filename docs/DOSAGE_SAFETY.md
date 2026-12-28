# Dosage Safety

## Current verification status

**No clinical configuration is ACTIVE in a fresh installation.** The application ships with zero
ACTIVE configurations. The bundled Malaysian catalogue contains 99 curated **DRAFT**
configurations (one per product) transcribed from NPRA QUEST3+ leaflets and source-verified
online, but DRAFT configurations cannot calculate. All three medication calculators (paracetamol,
ibuprofen, cetirizine) remain disabled until a human verifies and activates a configuration in
**Settings → Clinical Configuration Management**.

No generic formula is substituted. The repository's test fixtures (`tests/fixtures/`) contain
invented values marked `SYNTHETIC_TEST_ONLY`; they are never imported into application source or
the production database.

## Supported medications

Only these three medications are supported, each with independent configuration, validation and
safety rules:

| Medication | Supported rule types | Notes |
|---|---|---|
| Paracetamol | `MG_PER_KG`, `WEIGHT_BAND`, `FIXED` | Liver warnings and duplicate-ingredient warnings supported as configurable screening items |
| Ibuprofen | `MG_PER_KG`, `WEIGHT_BAND`, `FIXED` | Screening catalogue includes dehydration, vomiting/diarrhoea, kidney disease, GI bleeding/ulcer history, NSAID allergy, asthma/previous NSAID reaction |
| Cetirizine | `AGE_BAND`, `FIXED` | Weight-based `MG_PER_KG` is rejected unless `allowWeightBasedDosing` is explicitly true **and** verification method is `PROFESSIONAL_REVIEW` |

`PRESCRIBED_ONLY` is available for completeness and never produces a calculated dose.

## Calculation pipeline (implemented in `src/engine/dosage/engine.ts`)

1. **Configuration state** — must be `ACTIVE`; otherwise `CONFIG_NOT_ACTIVE`.
2. **Configuration validity** — full field validation including band contiguity, positive values,
   cetirizine guard. Invalid → `CONFIG_INVALID`.
3. **Age** — exact age computed from date of birth on the local date (never days ÷ 365).
   `minimumAgeMonths` and `maximumAgeMonths` are inclusive bounds. Invalid or out-of-range → block.
4. **Device clock integrity** — if the current time precedes any recorded administration for the
   child, block with `CLOCK_INCONSISTENT`.
5. **Weight** — for `MG_PER_KG` and `WEIGHT_BAND`: required, positive finite, within configured
   weight bounds, from a saved growth record, not future-dated. Stale weights (> 30 days, or
   > 14 days for children under 12 months by default) require explicit confirmation. For
   `AGE_BAND`/`FIXED`, weight is not required.
6. **Contraindications** — selected `BLOCK` items block calculation (`CONTRAINDICATION_BLOCKED`);
   selected `WARN` items are returned in result warnings.
7. **Dose rule resolution** — `MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED`. Bands are
   lower-bound inclusive / upper-bound exclusive; no match → block.
8. **Cumulative window** — window is `ROLLING_24H` `(now − 24 h, now]` or `CALENDAR_DAY` (local
   midnight to now). Sum and count apply to the **same canonical active ingredient across all
   products** for the selected child, using only non-superseded `ADMINISTERED` records.
   - `maximumDailyDoseMg` / `maximumDailyDoseMgPerKg` (lowest applies) → `DAILY_LIMIT_EXCEEDED`.
   - `maximumAdministrationsPerDay` → `MAX_ADMINISTRATIONS_REACHED`.
9. **Minimum interval** — time since the most recent administration of the same active ingredient
   must be at least `minimumIntervalHours`; otherwise `MIN_INTERVAL_NOT_ELAPSED` with earliest
   eligible time.
10. **Per-dose limits** — lowest of `maximumSingleDoseMg`, `maximumSingleDoseMgPerKg × weight`, and
    remaining daily allowance.
11. **Volume and rounding** — `volumeMl = doseMg / (concentrationMg / concentrationVolumeMl)`.
    Round **down (floor)** to a whole multiple of `measurementIncrementMl`. Re-check limits; if
    still above a limit, floor again. A result below one increment is blocked.
12. **Warnings** — stale weight acknowledgement, WARN contraindications, and another product with
    the same active ingredient administered in the last 24 hours.

All failures are fail-closed: the engine never returns a guessed dose. The unrounded dose and
volume are stored for audit alongside the rounded display values.

## Rounding policy

- Floor to the product's `measurementIncrementMl` only.
- Never round up; never use banker's rounding or round-half-up.
- Rounding can never increase the dose above the calculated or maximum allowed amount.

## Screening items

The screening catalogue provides **labels only** (for example "Dehydration", "Kidney disease").
Severity (`BLOCK` or `WARN`) is a clinical decision that must be selected by the person verifying
the configuration. No severity or dose value is pre-filled from a clinical source.

## Verification and activation requirements

A configuration can be saved as `DRAFT` if its fields are structurally valid. Verification
(`DRAFT → VERIFIED`) requires:

- clinical reference and reference version;
- verifier name and verification date;
- verification method: `LEAFLET_ATTESTATION` (parent/guardian checked every value against the named
  product leaflet) or `PROFESSIONAL_REVIEW` (reviewed by a pharmacist, doctor or other qualified
  professional).

Activation (`VERIFIED → ACTIVE`) additionally requires:

- for calculable rules (`MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED`):
  - a maximum daily dose (absolute or per kg);
  - for `MG_PER_KG`: a maximum single dose (absolute or per kg);
  - a minimum interval or maximum administrations per day;
  - weight-based limits only on weight-based rules.
- `PRESCRIBED_ONLY` never calculates, so it may be activated after verification without numeric
  dose/frequency limits; the calculator always returns `PRESCRIBED_ONLY`.
- the cetirizine guard when applicable.

Activating one configuration retires the previous ACTIVE configuration for the same product in a
single transaction with audit events. ACTIVE configurations are immutable; create a new version to
change a rule. Historical medication records keep the configuration ID/version and snapshot used at
the time.

## Verification checklist for each product

Before marking a configuration VERIFIED, confirm against the named source:

- [ ] Product brand, formulation and labelled concentration (mg per volume).
- [ ] Measurement increment matches the syringe/measuring device that will be used (ml).
- [ ] Dose rule and values (mg/kg, weight bands, age bands, or fixed dose).
- [ ] Applicable minimum/maximum age and weight range.
- [ ] Maximum single dose, maximum daily dose and their units.
- [ ] Cumulative window (rolling 24 hours or calendar day).
- [ ] Minimum dosing interval and maximum administrations per window.
- [ ] Contraindications/warnings and their BLOCK/WARN severity.
- [ ] Clinical reference title and version/edition.
- [ ] Verifier, verification date and verification method.

## Known limitations

- No clinical reference data is bundled; the application cannot verify the accuracy of values you
  enter beyond structural and safety-rule validation.
- No WHO growth reference data is installed, so no percentile/z-score interpretation is provided.
- Dose rules support one active rule per configuration; complex renal or hepatic dose adjustments
  must be represented as an explicit verified rule/band or left to a prescriber.
- Weight freshness thresholds (30 days, 14 days under 12 months) are defaults; they are not a
  substitute for clinical judgement.
- The engine does not provide pharmacokinetic modelling or interaction checking beyond duplicate
  active-ingredient warnings and the paracetamol/ibuprofen episode warning text.
- PDF reports use standard PDF fonts and may not render every Unicode character in names/notes.
- Device clock integrity checks detect recorded time inconsistencies but cannot prove the device
  clock is correct.
- This application is not a medical device and does not diagnose, prescribe or replace a doctor or
  pharmacist.
