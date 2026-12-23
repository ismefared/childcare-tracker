# QA Test Plan

## Scope

Version 1.0 of ChildCare Growth & Medication Tracker: seven modules, three medication engines,
clinical configuration management, safety validation, history, reports, PWA/offline behaviour,
backup/restore, accessibility, responsive layout and security checks.

## Test levels and tools

| Level | Tools | Location |
|---|---|---|
| Unit | Vitest | `tests/unit/` |
| Property-based | Vitest + fast-check | `tests/property/` |
| Integration (Dexie/fake-indexeddb) | Vitest + fake-indexeddb | `tests/integration/` |
| Component (RTL) | Vitest + Testing Library + jsdom | `tests/components/` |
| End-to-end | Playwright (Chromium desktop + Pixel 7 emulation) | `tests/e2e/` |
| Accessibility | axe-core via `@axe-core/playwright` | `tests/e2e/app.spec.ts` |
| Static | TypeScript strict, ESLint, Prettier | project root |
| Dependency scan | `npm audit` | report in Test Report |

## Test data policy

All clinical values used in tests are synthetic and marked `SYNTHETIC_TEST_ONLY` in
`tests/fixtures/clinicalFixtures.ts`. They are never imported by `src/` and never seeded into the
application database. Production builds ship with zero ACTIVE configurations.

## Functional acceptance criteria coverage

| ID | Requirement | Verification evidence |
|---|---|---|
| AC-001 | Create child | e2e dashboard/child creation; component test; children repo test |
| AC-002 | Edit child | children repo test (update + audit) |
| AC-003 | Add weight | e2e growth test; growth repo tests |
| AC-004 | Add height | e2e growth test; growth repo tests |
| AC-005 | Growth chart | e2e growth test (chart + data table); Recharts component |
| AC-006 | Calculate paracetamol | engine tests (synthetic ACTIVE fixture); e2e full workflow |
| AC-007 | Calculate ibuprofen | engine tests (weight band, ibuprofen record); config validation tests |
| AC-008 | Calculate cetirizine | engine age-band tests; cetirizine guard unit + repo tests |
| AC-009 | Invalid age | engine age range / invalid DOB tests |
| AC-010 | Invalid weight | engine weight invalid/out-of-range/required/future tests |
| AC-011 | Invalid concentration | engine + config validation tests; property test for non-positive concentration |
| AC-012 | Contraindication | engine BLOCK/WARN tests |
| AC-013 | Save calculation | medication service test; e2e workflow |
| AC-014 | Record administration | medication service test; e2e workflow; status transition tests |
| AC-015 | Search history | history page filters (component renders); e2e filter selecting; records query filtering in unit? (filters verified e2e) |
| AC-016 | PDF export | report service tests (PDF data URI, filename, pages); ui e2e not executed for download — covered by service test |
| AC-017 | JSON backup | backup tests + e2e download event |
| AC-018 | JSON restore | backup roundtrip test with full replace |
| AC-019 | Offline mode | e2e offline shell test (service worker + reload offline) |
| AC-020 | Mobile layout | e2e mobile project + overflow check on seven routes |
| AC-021 | Dark mode | e2e theme toggle, persistence and reload |
| AC-022 | Multiple children | children isolation tests (delete cascade keeps other child); e2e child switching |
| AC-023 | Historical integrity | medication service snapshot tests; e2e/workflow calculations |
| AC-024 | Clinical config unavailable | component + e2e calculator states; availability unit test |
| AC-025 | Archive child | children repo test |
| AC-026 | Restore archived child | children repo test |
| AC-027 | Delete child cascade | children repo cascade test (records + audits) |
| AC-028 | Create configuration DRAFT | config workflow repo test; e2e workflow |
| AC-029 | Verify configuration | repo tests (metadata required); e2e workflow |
| AC-030 | Activate configuration | repo tests (only VERIFIED, retires previous transactionally); e2e workflow |
| AC-031 | Retire configuration | repo test; medication service test (save blocked after retirement) |
| AC-032 | Non-ACTIVE config | engine + repo tests; availability test |
| AC-033 | Dose rule resolution | doseRule unit tests; engine weight/age band tests |
| AC-034 | Cetirizine weight-based guard | config validation unit + repo workflow tests |
| AC-035 | Rounding policy | engine rounding tests; property tests |
| AC-036 | Minimum interval | engine interval test; medication service test |
| AC-037 | Cumulative daily limit | engine daily cap/cross-product tests; property test |
| AC-038 | Maximum administrations | engine max administrations test |
| AC-039 | Duplicate active ingredient | engine warning test |
| AC-040 | Weight freshness | engine stale weight tests (adult/infant thresholds, acknowledgement) |
| AC-041 | Age-based calculation without weight | engine age-band test with `weight: undefined` |
| AC-042 | Product snapshot immutability | repo test (product edit does not change ACTIVE snapshot) |
| AC-043 | Restore validation | backup tests: tampered, malformed, unsupported, duplicate IDs, broken relationships, size limit |
| AC-044 | Data persistence | backup/restore + e2e reload checks (localStorage theme, IndexedDB persists across navigation/reload) |
| AC-045 | Clock inconsistency | engine clock test |
| AC-046 | Test fixture isolation | fixtures not imported by src (grep/build); production build seeds no configs (e2e empty settings) |
| AC-047 | Record correction | service correction test; detail dialog UI implemented |
| AC-048 | Administration timestamp | service future-time rejection test; different-dose acknowledgement tests |
| AC-049 | Historical snapshot completeness | service save/administration assertions; record detail UI |

## Out-of-automation / manual verification still required

- Safari iOS and Firefox/Edge manual smoke tests (not available in this environment; see Test
  Report).
- Visual inspection of PDF output in a PDF viewer (structure and filename verified automatically).
- Real-device PWA installation and offline test on iOS/Android (emulated Chromium only).
- Screen-reader manual pass (automated axe scan passed serious/critical checks).

## Regression strategy

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build` before
release. Any change to the dosage engine or clinical configuration rules must add or update unit
and property tests first.
