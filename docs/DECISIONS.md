# Design Decisions and Assumptions

## Phase 0 — discovery outcomes

- **Clinical inputs:** No user-supplied product lists, leaflet values, or verified dosing data were
  provided before implementation. Per the prompt, the project continued with all other modules; the
  configuration management interface and safety architecture are complete, and **all medication
  calculators remain disabled until the user creates, verifies and activates configurations**.
- **Verifier:** Verification supports both `LEAFLET_ATTESTATION` (parent/guardian attests to
  checking the named product leaflet) and `PROFESSIONAL_REVIEW` (pharmacist/doctor review).
- **Target host:** None confirmed. `public/_headers` and `public/_redirects` are provided for
  Netlify-style hosts; see DEPLOYMENT.md for Vercel/other hosts.
- **Bahasa Melayu:** v1.0 ships English only. Strings are accessed through a catalogue
  (`src/i18n/en.ts`, `useI18n()`) so a `ms` catalogue can be added without restructuring.
- **Git:** Repository initialised; implementation is on branch `v1.1-implementation`. Code commit:
  `796ccd0` (initial implementation), with a follow-up test/docs commit.

## Stack and versions (resolved and locked)

- React 19.3.1, React DOM 19.3.1, React Router DOM 7.18.8.
- TypeScript 6.0.3 (strict), Vite 8.4.5, Vitest 5.1.2.
- Tailwind CSS 4.3.5 with `@tailwindcss/vite` (CSS-first design tokens; no `tailwind.config.js`).
- Zod 4.6.7, React Hook Form 7.94.0, `@hookform/resolvers` 7.0.26.
- Dexie 4.4.7, `dexie-react-hooks` 4.4.0.
- Recharts 3.11.3, Lucide React 1.96.0.
- jsPDF 4.2.1 + jspdf-autotable 5.0.9 (bundled for offline PDF generation).
- vite-plugin-pwa 2.0.0 (Workbox), Playwright 1.66.1, fast-check 5.0.1, fake-indexeddb 6.2.9,
  axe-core via `@axe-core/playwright` 4.14.1.
- Versions were resolved fresh via npm and locked in `package-lock.json`.

## UI primitives

The prompt lists shadcn/ui. Rather than running the shadcn CLI generator, shadcn-style local
primitives were implemented in `src/components/ui/` (CVA variants, Tailwind tokens, native
accessible controls and native `<dialog>` with a fallback for environments without `showModal`).
This keeps the dependency footprint controlled and fully offline/testable. Components follow
shadcn naming and composition conventions.

## Clinical safety decisions

1. **Product is the single source of truth** for concentration, formulation and measurement
   increment. Configurations snapshot product values at creation; the engine reads the snapshot so
   later product edits cannot mutate an ACTIVE rule. Editing a product requires a new verified
   configuration version.
2. **Dose rule union** (`MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED`, `PRESCRIBED_ONLY`) is
   supported from the start.
3. **Band boundaries** are lower-bound inclusive and upper-bound exclusive. Eligibility
   `minimumAgeMonths`/`maximumAgeMonths` and weight bounds are treated as inclusive.
4. **Age** uses exact local-calendar age with clamped monthly anniversaries; fractional months are
   derived from the interval between anniversaries for band comparisons.
5. **Rounding:** floor to the product's measurement increment; never round up; re-check limits and
   floor further if needed; zero/sub-increment results are blocked.
6. **Cumulative limits** apply across the same canonical active ingredient across all products,
   using only non-superseded `ADMINISTERED` records within the configured window
   (`ROLLING_24H` `(now-24h, now]` or `CALENDAR_DAY` local midnight to now).
7. **Activation safety requirements:** at least one daily limit; a single-dose cap for
   `MG_PER_KG`; at least one of minimum interval or maximum administrations per window;
   weight-based limits only with weight-based rules; cetirizine weight-based guard requires
   `allowWeightBasedDosing: true` + `PROFESSIONAL_REVIEW`.
8. **DRAFT validation** intentionally skips the cetirizine weight-based guard so a draft can be
   prepared; verification and engine use enforce it. Empty fields remain empty — no pre-filled
   guessed values.
9. **Weight freshness defaults:** stale after 30 days, or 14 days for children under 12 months;
   requires explicit confirmation (engine returns `WEIGHT_STALE_CONFIRMATION_REQUIRED` otherwise).
   Future measurement dates are rejected.
10. **Clock integrity:** if `now` precedes any recorded administration for the child, calculation
    is blocked (`CLOCK_INCONSISTENT`).
11. **Screening catalogue** supplies labels only; severity (`BLOCK`/`WARN`) is chosen by the
    verifier. Newly added suggested items default visually to WARN but the form warns that
    severity is a clinical decision and must be reviewed.
12. **No clinical data is bundled.** Test fixtures are synthetic and live only under
    `tests/fixtures/`.

## Product catalogue import and KKM registration number

- `MedicationProduct` has an optional `registrationNumber` field for the KKM/NPRA MAL number
  printed on the product carton; it is displayed with the product and included in backup.
- A JSON product catalogue import was added to reduce manual entry of multiple products. The
  catalogue schema (`childcare-product-catalogue`, version 1) accepts products and optional
  `draftConfigs`. Imported configurations are **always DRAFT**; the import code path calls only
  `createDraftConfig` and never verify/activate. Existing matching products are reused.
- No product catalogue or KKM registration data is bundled with the application. Users supply
  product details from official sources (carton/leaflet/NPRA Quest3+); the app does not scrape or
  verify registration numbers online.

## Supplied Malaysian product dataset (catalogue generated, configs not generated)

- The user supplied a 95 MB dataset extracted from NPRA QUEST3+/registered product listings with
  115 paediatric products (84 paracetamol, 14 ibuprofen, 17 cetirizine) including leaflet dose
  summaries and estimate/OCR flags.
- A catalogue of the 99 oral-liquid products was generated (`catalogues/ubat_kanak_kanak_malaysia.json`)
  since v1.0 supports oral suspension/solution/syrup only; 16 entries (11 suppositories, 3 chewable
  tablets, 2 oral drops) were excluded.
- `measurementIncrementMl` is not present in the dataset. It was initially 0.25 ml, which rounded
  a 28.5 kg Panadol calculation (427.5 mg → 8.55 mL) down to 8.5 mL; it is now a documented
  **0.01 ml** placeholder so Omni's two-decimal volume result is preserved. The user must still
  verify it against their measuring device. Bundled import upgrades existing products that still
  carry the legacy 0.25 ml placeholder (audited via product UPDATE), while existing configuration
  snapshots remain immutable until a new DRAFT version is verified and activated.
- Curated configurations for all 99 products are kept in `catalogues/draft_configs.json` (keyed
  by MAL number) and generated by `scripts/build_draft_configs.py` from the dataset leaflet fields
  and the online verification report. Every entry is DRAFT only and requires human Verify →
  Activate.
- **Paracetamol (69 products):** leaflets are 10–15 mg/kg or 15 mg/kg, give a weight table at
  15 mg/kg, or give age-band mL ranges. To keep one consistent, testable calculation method (and
  because the user requested the Omni Calculator method), all paracetamol configs use `MG_PER_KG`
  15 mg/kg per dose, max single 15 mg/kg, max daily 60 mg/kg, max 4 doses/24 h, with per-leaflet
  minimum/maximum age, interval (4 h, or 6 h where the leaflet is every 6 h / at least 6 h) and
  adult caps (1000 mg single, 4000 mg daily where >12 years/adults are included). Paracil 250 is
  capped at 500 mg single / 2000 mg daily as its leaflet states. Where a leaflet gives age-band
  ranges only, the notes record that 15 mg/kg lies within the ranges and must be verified. Minimum
  age is 3 months for products covering infants (Omni's "children over 3 months"; more conservative
  than leaflet "not under 1 month" or doctor-only <3 month advice); products labelled from 1 year
  or 6 years keep those minimums, and products whose leaflets only describe a special infant
  schedule start at 1 year. Omni's FAQ table separately lists 20 mg/kg per dose and 65 mg/kg/day;
  these are not used (main 15/60 method and leaflet 60 mg/kg/day).
- **Ibuprofen (14 products):** leaflets give age-band fixed mL doses, so configs use `AGE_BAND`
  with mg converted from concentration; age ranges are lower-bound inclusive/upper-bound
  exclusive (e.g. 1–3 years = 12–<48 months; 4–6 years = 48–<84 months; 7–9 = 84–<120; 10–12 =
  120–<156). Nurofen 200 mg/5 mL is weight-based on its leaflet and uses `WEIGHT_BAND`
  (20–<30 kg → 200 mg, 30–<40 kg → 300 mg). Daily maxima are the leaflet largest band × daily
  frequency (e.g. 3 × 300 mg = 900 mg); the engine cannot encode additional mg/kg/day or <30 kg /
  500 mg caps from some leaflets, so those are documented in `referenceNotes` for the verifier.
  YSP Ibuprofen 20 mg/mL has no numeric table and is `PRESCRIBED_ONLY`.
- **Cetirizine (16 products):** leaflets are age-based; configs use `AGE_BAND` fixed mg (or
  `FIXED` 10 mg once daily where only ≥6 years once-daily dosing is given), daily maximum 10 mg,
  twice-daily bands 12 h min interval / max 2 administrations, once-daily bands 24 h / max 1. No
  cetirizine config uses `MG_PER_KG`. Ceritec Syrup has no numeric table and is
  `PRESCRIBED_ONLY`.
- `PRESCRIBED_ONLY` configs are allowed to activate without numeric dose/frequency limits (they
  fail closed with `PRESCRIBED_ONLY` and never calculate); all calculable rules still require
  daily limits, single-dose limits (MG_PER_KG) and interval/admin frequency at activation.
- **Online authority verification:** all 99 `url_risalah` NPRA QUEST3+ PDFs were fetched on
  28/12/2026 (`catalogues/source_verification.json`): 99 accessible, 98 ingredient-text verified
  (92 PDF text, 6 OCR fallback), 1 image-only scanned PDF (`MAL20142417AEZ`) accessible but
  flagged for manual visual verification. Leaflets marked OCR in the dataset are flagged in
  `referenceNotes`.
- The generated catalogue is bundled into the app and auto-imported whenever its content revision
  changes (hash stored in localStorage `childcare.bundledCatalogueRevision`, skipped in test mode),
  because the user requested direct import. Auto-import never creates child records, VERIFIED or
  ACTIVE configurations; bundled curated entries are always DRAFT. Product and draft-config
  duplicates are skipped (matching full config fields, or same clinicalReference + referenceVersion)
  so re-importing after catalogue updates does not duplicate or overwrite user-edited drafts. When
  a changed bundled draft shares the same clinicalReference, the new DRAFT version is created and
  older unverified DRAFTs from that reference are deleted (never VERIFIED/ACTIVE configs). A
  manual **Bundled catalogue** button re-runs the import with the same skip rules.

## Data and history decisions

- **Restore:** v1.0 supports full-replace restore only in a single transaction after preview. Merge
  restore is explicitly out of scope.
- **Deletion:** deleting a child removes the child, growth records, medication records, episodes
  and related audit events in one transaction, as required by the revised prompt. Archive remains
  reversible.
- **Corrections:** create a new record linked by `correctedFromId`; the original is marked
  `supersededById` and excluded from cumulative calculations. Dose fields are never edited in
  place; notes editing is audited.
- **Administration confirmation:** separate action; `administeredAt` defaults to now, may be set to
  the past, never the future; differing dose/volume requires acknowledgement and notes.
- **Audit storage:** audit payloads store only changed fields/summaries to limit sensitive data
  duplication. Deletion of a child also deletes its audit records per the prompt.
- **Backup checksum:** SHA-256 (Web Crypto) of `JSON.stringify(data)`; 20 MB max file size; strict
  Zod schemas; duplicate-ID and relationship checks.

## PWA / offline

- Service worker precaches the full app shell and assets; registration is manual via
  `virtual:pwa-register` so tests can stub it and so the update prompt is user-controlled.
- No external fonts/CDNs/analytics; system font stack.
- On iOS, browser storage eviction is mitigated by an in-app notice, persistent-storage request
  where supported, and backup guidance. Data is not encrypted at rest; documented in the UI.

## Out of scope for v1.0 (not implemented)

- Application lock / authentication / encryption at rest.
- Encrypted backups and merge restore.
- Profile images/avatars.
- WHO growth standard reference data / percentiles / z-scores.
- Cloud sync, multi-device sharing, multi-tenant or server infrastructure.
- Other medications or generic dosage formulas.
- Route-level code splitting (bundle currently ~470 kB gzip for the main chunk; noted as a
  performance optimization).

## Deviations / notes

- `MedicationProduct` includes an `archived` flag (not in the original schema snippet) to support
  the product archiving requirement in 9.5.1. It is optional in backup validation with a default of
  `false`.
- `AuditAction` was extended with `VERIFY`, `ACTIVATE`, `RETIRE` to represent configuration
  lifecycle events.
- The emergency phone number is not hardcoded; users can store a local note in Settings. Generic
  emergency guidance is shown on medication screens.
- Product management supports create/edit/archive; restore of archived products is not implemented
  in the UI (create a new product if needed).

## v2.0 redesign decisions (2026-12-28)

- **Two catalogues, one provider:** English UI strings remain the canonical keys (`src/i18n/en.ts`)
  and Bahasa Melayu is a phrase dictionary (`src/i18n/ms.ts`). The provider exposes the same
  `TranslationCatalog` shape plus `t(key, values)`; English is the default locale so existing
  tests and persisted data remain compatible. Language choice is a device preference in
  localStorage (`childcare.locale`).
- **Theme resolution:** `ThemeProvider` stores `light | dark | system`, resolves `system` against
  `prefers-color-scheme` (with a change listener) and applies `.dark` + `color-scheme` on the root
  element. Stored in localStorage (`childcare.theme`); first run defaults to system.
- **Design tokens over ad-hoc colours:** all surfaces, text, borders and semantic states use CSS
  variables with light and dark values, tuned to meet accessible contrast; no external fonts or
  assets are loaded (offline-first preserved).
- **Navigation and responsive strategy:** desktop uses a collapsible sidebar; tablet/mobile use a
  bottom navigation bar with the header child/language/theme controls. Layouts use fluid grids,
  wrapping card headers and horizontal-overflow tests at mobile and desktop widths.
- **Accessibility:** semantic landmarks, skip link, labelled icon buttons, visible focus rings,
  text+icon status badges, minimum touch targets, reduced-motion CSS and axe-core serious/critical
  checks for both light and dark modes.
- **Data and safety unchanged:** the v2.0 redesign is presentational and navigational only; the
  dosage engine, clinical-configuration lifecycle, persistence schema (`DB_SCHEMA_VERSION = 1`),
  backup format/schema, audit trail and fail-closed behaviour are unchanged. Growth deletion is
  the only new data action and is transactional with an audit event.
- **Versioning:** application/package version bumped to `2.0.0`; backup schema version remains `1`.
