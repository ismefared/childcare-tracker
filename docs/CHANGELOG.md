# Changelog

All notable changes to this project are documented here.

## [1.0.0] — 2026-12-23

First implementation of the master engineering prompt (revision 1.1).

### Added

- Project foundation: React 19 + TypeScript strict + Vite 8 + Tailwind CSS 4 design tokens, routing,
  responsive app shell (desktop collapsible sidebar, mobile bottom navigation), light/dark themes.
- Local-first database: Dexie/IndexedDB schema v1 with children, growth records, medication
  products, clinical configurations, medication records, illness episodes and audit events;
  transaction-based repositories with validation.
- Child profile management: create, edit, archive, restore, cascade delete with explicit
  confirmation; multiple children with per-device selection.
- Growth tracking: immutable measurement records, corrections with audit, summaries, BMI (numerical
  only), responsive Recharts weight and height charts with accessible data tables, empty states and
  "reference data not configured" notice.
- Medication engine: independent paracetamol, ibuprofen and cetirizine configurations; dose rules
  (`MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED`, `PRESCRIBED_ONLY`); deterministic rounding down
  to measurement increment; maximum single/daily dose enforcement; rolling 24-hour and calendar-day
  cumulative windows; minimum interval; maximum administrations; weight freshness; device clock
  integrity; contraindication BLOCK/WARN; duplicate active-ingredient warnings; cetirizine
  weight-based guard; fail-closed typed errors.
- Clinical configuration management under Settings: product records, DRAFT → VERIFIED → ACTIVE →
  RETIRED workflow, product snapshot immutability, transactional activation/retirement, verification
  metadata, audit history, unavailability messages per state, zero ACTIVE configurations shipped.
- Medication calculator UI: product selection, configuration summary, weight selection with stale
  warning/confirmation, screening checklist, calculated result with unrounded audit values, next
  eligible dose countdown, save calculation, separate administration confirmation with difference
  acknowledgement, not administered/cancel actions.
- Medication history: filters (child, medication, status, date range), record detail dialog with
  audit trail, notes editing, correction chain, CSV export, illness episodes.
- Reports: PDF generation for child profile, growth history, medication history and date-filtered
  reports, with disclaimer and units.
- Backup/restore: checksummed JSON export, strict validation (size, JSON, schema version, checksum,
  Zod types, duplicate IDs, relationships), preview summary, transactional full-replace restore,
  clear-all-data action.
- Settings: theme, storage estimate and persistent-storage request, emergency information note,
  About with active configuration versions, data management.
- PWA: manifest, generated PNG icons (192/512/maskable/apple-touch), Workbox service worker,
  offline shell, update prompt, cache cleanup.
- Security/deployment assets: CSP and security headers (`public/_headers`), SPA fallback
  (`public/_redirects`), no external requests.
- Testing: Vitest unit/integration/property/component tests (82 tests), Playwright E2E (14 runs
  across desktop Chromium and Pixel 7 emulation) including axe accessibility scans, offline reload,
  mobile overflow checks; documentation suite.

### Out of scope in 1.0.0

- Application lock, encrypted backup, merge restore, profile images, WHO growth reference data,
  cloud sync, medications beyond the three supported ones.
