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
