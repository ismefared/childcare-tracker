# User Guide

## Getting started

1. Open the application in a modern browser (Chrome, Edge, Firefox or Safari).
2. To install as an app: use your browser's **Install** / **Add to Home Screen** option. The
   application then works offline after the first load.
3. Create a child profile under **Children → Add child**. No sample records are created for you.
4. Add a growth measurement under **Growth → Add measurement**.

All data is stored only on this device (IndexedDB). It is not sent anywhere. Browser settings or
clearing site data can delete it, so export a backup regularly from **Settings**.

## Children

- **Add child:** name, date of birth, optional gender, allergies, medical conditions and notes.
  Allergies and conditions are only what you enter; the app never infers them.
- **Select child:** use the child selector in the header or the Select button on a card. The
  selection is remembered on this device.
- **Edit:** profile edits never change historical medication or growth records.
- **Archive / Restore:** archiving hides a child from active lists while keeping records. Prefer
  archiving over deletion.
- **Delete:** permanent; removes the child profile plus all associated growth records, medication
  records, illness episodes and related audit events in one transaction. A confirmation explains
  this before you proceed.

## Growth tracking

- Each measurement is a new historical record: date, weight (kg), optional height/length (cm),
  measurement type (recumbent length or standing height) and notes.
- **Correct:** use the Correct button on a record. Corrections keep an audit trail and are never
  silent overwrites.
- The summary shows latest weight/height, previous-record changes, last measurement date and BMI as
  a **numerical value only** (adult BMI classification is never applied to children).
- Charts: Weight over time and Height/length over time, each with a **View data table** alternative
  for accessibility.
- Growth assessment reference data (WHO percentiles/z-scores) is not installed. The app states
  this and does not interpret measurements as normal or abnormal.

## Clinical configurations (required before medication calculations)

A fresh installation has **no ACTIVE configurations**, so all medication calculators are disabled.
This is intentional: the app never includes unverified dosing values or generic formulas.

1. Go to **Settings → Clinical Configuration Management**.
2. **Add product:** choose paracetamol, ibuprofen or cetirizine; enter the brand name, formulation,
   concentration (mg per volume), and measurement increment (ml) from the product label/measuring
   device.
3. Click **New draft configuration** on the product:
   - Choose the dose rule: `MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED` or `PRESCRIBED_ONLY`.
   - Enter rule values, eligibility age/weight ranges, maximum single/daily doses, cumulative
     window (rolling 24 hours or calendar day), minimum interval, maximum administrations per
     window.
   - Add contraindications/warnings and choose **BLOCK** or **WARN** for each.
   - Add the clinical reference details.
   - Save as **DRAFT**.
4. Click **Verify** on the draft:
   - Enter who verified it, the date, and the method:
     - **LEAFLET_ATTESTATION** — you checked every value against the named product leaflet; or
     - **PROFESSIONAL_REVIEW** — a doctor/pharmacist reviewed it.
   - Fill the reference title and version. Mark as verified.
5. Click **Activate** on the verified configuration and confirm. Activation validates safety
   requirements and retires any previous ACTIVE configuration for that product in the same
   transaction. All changes are recorded in the configuration's **History**.

Important rules:
- DRAFT, VERIFIED-only and RETIRED configurations never calculate doses.
- An ACTIVE configuration is immutable. Use **Duplicate as draft** to create a new version, then
  verify and activate it. Editing the product does not change existing configuration snapshots.
- **Retire** disables the calculator for that product; historical records are unchanged.
- Cetirizine cannot use `MG_PER_KG` unless the draft explicitly allows weight-based dosing and is
  verified with `PROFESSIONAL_REVIEW`.
- Only DRAFT configurations can be deleted; a configuration referenced by medication records cannot
  be deleted.

### Bundled Malaysian catalogue

On first run — and whenever the bundled catalogue content changes — the app automatically imports
`catalogues/ubat_kanak_kanak_malaysia.json` (99 Malaysian oral-liquid products: paracetamol,
ibuprofen and cetirizine) together with **99 curated DRAFT clinical configurations — one per
product**. Everything is imported as **DRAFT only** — nothing is verified or activated. You can
re-run it any time with the **Bundled catalogue** button in Settings → Clinical Configuration
Management; existing products and identical drafts are skipped, and a newer draft version replaces
an older unverified draft from the same leaflet reference.

Every product now has a configuration to review:
- Paracetamol products: 15 mg/kg per dose (Omni Calculator method), max single 15 mg/kg, max daily
  60 mg/kg, max 4 doses/24 h, with per-leaflet age limits, interval (4 h or 6 h) and adult caps.
- Ibuprofen products: age-band fixed doses from the leaflet (Nurofen 200 mg/5 mL uses weight
  bands 20–<30 kg and 30–<40 kg).
- Cetirizine products: age-band fixed doses from the leaflet (or fixed 10 mg once daily for
  ≥6 years), daily maximum 10 mg.
- YSP Ibuprofen Suspension and Ceritec Syrup: **Prescribed only** (their leaflets have no numeric
  dose table); they cannot calculate and direct you to the prescriber.

To use any product: search its name in Clinical Configuration Management, open the DRAFT, read
the leaflet citation and interpretation notes, check the values and the `measurementIncrementMl`
placeholder (0.01 ml) against the leaflet and your measuring device, then click **Verify** →
**Activate**. The app refuses to calculate for a DRAFT. `catalogues/source_verification.json`
records the online NPRA QUEST3+ verification for all 99 leaflet URLs (98 text-confirmed; one
scanned PDF requires visual check).

### Importing a product catalogue (JSON)

To add several products at once, use **Settings → Clinical Configuration Management → Import
catalogue**. Download **Catalogue template** first to see the format. A generated catalogue of 99
Malaysian oral-liquid products (from the supplied NPRA/KKM dataset) is available at
`catalogues/ubat_kanak_kanak_malaysia.json`; see `catalogues/README.md` for the exclusions and
cautions (99 products and 99 DRAFT configurations, `measurementIncrementMl` placeholder 0.01 ml
to verify):

```json
{
  "format": "childcare-product-catalogue",
  "version": 1,
  "notes": "Optional notes",
  "products": [
    {
      "medicationId": "PARACETAMOL",
      "brandName": "Brand from carton",
      "registrationNumber": "MAL... from carton",
      "formulation": "ORAL_SUSPENSION",
      "concentrationMg": 120,
      "concentrationVolumeMl": 5,
      "measurementIncrementMl": 0.01
    }
  ],
  "draftConfigs": [
    {
      "productIndex": 0,
      "doseRule": { "type": "FIXED", "doseMg": 5 },
      "cumulativeWindow": "ROLLING_24H",
      "maximumDailyDoseMg": 20,
      "minimumIntervalHours": 6,
      "contraindications": [],
      "clinicalReference": "Product leaflet title",
      "referenceVersion": "edition/date"
    }
  ]
}
```

Rules:

- `products` is required (at least one). `draftConfigs` is optional and may be omitted.
- `productIndex` refers to the zero-based position in `products` in the same file.
- The file must be valid JSON, at most 1 MB, with format `childcare-product-catalogue` and version
  `1`. Invalid products or configurations are skipped and listed after import; valid entries are
  still imported.
- Products already present with the same KKM registration number (or identical medication,
  formulation, brand name, concentration and increment) are skipped and reused.
- **Configurations are always imported as DRAFT.** They are never verified or activated
  automatically; the product catalogue preview states this before import. You must still open
  **Verify** and **Activate** for each configuration after checking the values against the official
  product leaflet or with a healthcare professional.
- The optional registration number field accepts the MAL number printed on the carton. Verify it
  against the official NPRA/KKM product record; the app does not validate registration numbers
  online.

## Medication calculator

1. Open **Dosage** and select the exact product you are using (only products with an ACTIVE
   configuration are selectable).
2. Review the active configuration summary: version, concentration, rule, limits, interval,
   cumulative window, verification details.
3. **Weight:** for weight-based rules, choose the weight measurement to use (defaults to latest).
   If the measurement is older than 30 days (14 days under 12 months), confirm it is still
   appropriate. Future-dated measurements are rejected. Age/fixed rules do not require weight.
4. **Safety screening:** tick any applicable contraindication items. BLOCK items stop the
   calculation; WARN items appear in the result warnings.
5. Click **Calculate dose**. The result shows dose (mg), volume to measure (ml), unrounded values
   for audit, age, weight used, cumulative dose already recorded, and warnings. If blocked, the
   reason (and earliest eligible time where computable) is shown and no dose is produced.
6. **Save calculation** stores a calculation snapshot (product, concentration, weight/date, age,
   configuration version, rule snapshot) with status `CALCULATED`. It does **not** count as
   administered.
7. In the Saved record panel, confirm administration separately:
   - **Confirm administered:** enter the time given, actual dose and volume. Future times are
     rejected. If the administered dose/volume differs from the calculated value, you must tick the
     acknowledgement and enter a reason in notes.
   - **Mark not administered** or **Cancel record** if it was not given.
8. The next eligible dose time/countdown is shown when the minimum interval has not elapsed.
   Cumulative dose, maximum administrations, minimum interval and duplicate active-ingredient
   warnings are enforced before a result is returned.

Emergency guidance is always displayed at the top of medication screens. If you suspect an
overdose, or the child has difficulty breathing, is unconscious, has a seizure, or has a severe
allergic reaction, seek urgent medical assessment or emergency services immediately. You can save
an optional local emergency note in Settings; it is shown with the guidance.

## Medication history

- **History** lists calculations and administrations separately, newest first.
- Filters: child, medication, status, from/to date. Use **Clear filters** to reset.
- **Details** shows the full snapshot, configuration version, audit history, editable notes, and a
  **Correct record** form. Corrections create a new linked record and keep the original visible as
  superseded; the original no longer counts toward dose limits.
- **Confirm administered** is available directly for CALCULATED records.
- **Export CSV** downloads the currently filtered records.
- **Illness episodes:** optionally create episodes (start/end date, symptoms, notes) for the
  selected child. Delete an episode to unlink (not delete) its medication records.

## Reports

- **Reports** → choose Child profile, Growth history or Medication history; optional from/to date
  filter; **Generate and download PDF**.
- PDFs include the application name, child details, generation date, units, calculation versus
  administration status, and a disclaimer. They are not official medical certificates. PDF
  generation works offline.

## Settings and backup

- **Appearance:** choose **Light**, **Dark** or **System**. System follows your device's colour
  scheme. The header also has a quick theme toggle; the choice is saved on this device.
- **Language:** choose **English** or **Bahasa Melayu** in Settings or from the `EN`/`BM` selector
  in the header. Navigation, pages, dialogs and status labels update immediately and the choice is
  saved on this device. Clinical values and user-entered records are not translated.
- **Backup:** **Export JSON backup** downloads a checksummed file containing all tables, app
  version and schema version. Store it securely; it is unencrypted and contains personal data.
- **Restore:** select a backup file. The app validates size, JSON, schema version, checksum, data
  types, duplicates and relationships, then shows a summary and warnings. Confirming performs a
  **full replace** restore in one transaction. Merge restore is not available in v1.0.
- **Storage:** shows estimated usage/quota, persistent-storage status, and a button to request
  persistent storage. IndexedDB is not encrypted by default.
- **Emergency information note:** optional local note shown with emergency guidance (not included
  in backups).
- **Data management:** **Clear all local data** permanently deletes everything after confirmation.
- **About:** app version, schema version and active clinical configuration versions.

## Offline use

After the first successful load, the application shell and assets are cached. Core functions
(children, growth, calculator, history, reports, backup/restore) work offline. When a new version
is available, a banner appears; choose **Reload to update** when convenient.

## Troubleshooting

- **Calculator unavailable:** check Settings → Clinical Configuration Management. A product must
  exist and its configuration must be ACTIVE for the selected product.
- **"Weight measurement is old":** add a new growth measurement or tick the confirmation box if the
  weight is still appropriate.
- **"Minimum dosing interval has not yet elapsed":** wait until the displayed earliest eligible
  time.
- **"Device clock appears to be earlier…":** check the device date/time and correct it before
  calculating.
- **Storage full:** export a backup, free browser storage, or clear old site data after backing up.
- **iPhone/iPad:** add the app to the Home Screen and export backups regularly to reduce risk of
  browser data eviction.
