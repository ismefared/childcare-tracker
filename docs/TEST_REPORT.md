# Test Report

- **Date executed:** 2026-12-23
- **Environment:** macOS (Darwin 25.6.0), Node v26.14.0, npm 11.21.3
- **Browser automation:** Playwright 1.66.1, Chromium headless shell 161.0.8219.4
- **Application build:** `1.0.0` at commit `796ccd0` (build re-run after final documentation/test updates; see Release Report)
- **Code commit for these results:** `796ccd0` plus the added history filter integration test

All results below were executed, not assumed. No acceptance criterion was marked passed without
an automated test or explicit note.

## Summary

| Check | Command | Result |
|---|---|---|
| TypeScript strict typecheck | `npm run typecheck` | Passed (0 errors) |
| ESLint | `npm run lint` | Passed: 0 errors, 7 warnings (fast-refresh export and exhaustive-deps advisories) |
| Unit / integration / property / component | `npx vitest run` | **82 passed / 0 failed / 0 skipped** in 9 test files |
| Coverage | `npx vitest run --coverage` | Statements 80.45% (959/1192), Branches 71.88% (721/1003), Functions 83.18% (193/232), Lines 83.48% (920/1102); thresholds (70/65/70/70) passed |
| End-to-end | `npx playwright test` | **14 passed / 0 failed** (7 scenarios × 2 projects: desktop Chromium, Pixel 7 mobile emulation) |
| Production build + PWA | `npm run build` | Passed; service worker and manifest generated; 21 precache entries (1,961.95 KiB) |
| Production dependency audit | `npm audit --omit=dev` | 0 vulnerabilities |
| Full dependency audit | `npm audit` | 4 moderate dev-only findings (see Security Assessment) |
| Unsafe patterns / external URLs | static grep in `src/` | No `dangerouslySetInnerHTML`, `eval`, `new Function`, `document.write`, or external HTTP(S) URLs |

## Unit / integration / property / component tests (Vitest)

| File | Tests | Focus |
|---|---|---|
| `tests/unit/date.test.ts` | 9 | Local date formatting, validation, leap-day clamping, exact age, age display, future-day checks |
| `tests/unit/doseRule.test.ts` | 6 | Rule resolution: mg/kg, weight band boundaries, age band boundaries, fixed, prescribed-only |
| `tests/unit/engine.test.ts` | 25 | Valid dosing, rounding down, max single cap, daily remaining allowance, weight/age bands, age/weight/prescription/contraindication/interval/administration/cumulative/clock failures, cross-product cumulative, duplicate warning, superseded/non-administered exclusion |
| `tests/unit/configValidation.test.ts` | 9 | Field validation, band overlap/gap/order, cetirizine guard (validation + engine), transitions, verification/activation requirements, snapshot drift |
| `tests/integration/repositories.test.ts` | 14 | Child CRUD/archive/restore/delete cascade, growth validation/audit, product CRUD, full configuration lifecycle incl. transaction activation/retirement, draft deletion protection, cetirizine verification flow, episodes, history query filters/sort |
| `tests/integration/medicationService.test.ts` | 5 | Calculate → save → confirm administration; different-dose acknowledgement; snapshot immutability after weight/product changes; future-time rejection; status transitions; correction chain; retirement behaviour; availability states |
| `tests/integration/backupAndReports.test.ts` | 5 | Checksummed export, full-replace restore roundtrip, tampered/malformed/unsupported/oversized/duplicate/broken-relationship rejection, PDF generation for profile/growth/medication, date filter, empty sets |
| `tests/property/dosage.property.test.ts` | 6 | fast-check properties: dose caps, never rounding upward, increment multiples, negative/NaN/Infinity weights, non-positive concentration, increasing weight vs fixed max, cumulative daily limit invariant |
| `tests/components/app.test.tsx` | 4 | Dashboard empty state, create child via form, unavailable calculators with no active configuration, settings sections render |

### Coverage notes

Uncovered paths are mostly UI-only formatting helpers and rare branch paths in repositories
(episode update, some error branches). The dosage engine and clinical configuration validation
(most safety-critical code) are at approximately 90% / 78% line coverage respectively, with the
engine's failure branches exercised directly.

## End-to-end tests (Playwright)

Both projects (Chromium desktop; Pixel 7 mobile emulation) passed all 7 scenarios (14 runs):

1. Dashboard empty state (no fake child records, no child selector) and child creation.
2. Growth measurement creation, summary values, BMI (numerical only), reference-data warning, chart
   data table.
3. Full workflow: create child → add growth → create product → create DRAFT config → verify →
   activate → open calculator → calculate → save calculation → confirm administration → history.
4. History route, JSON backup download (filename pattern), dark mode toggle + persistence across
   reload, multiple children creation and filter selection.
5. Mobile layout: no horizontal overflow (`scrollWidth ≤ innerWidth + 1`) on `/`, `/children`,
   `/growth`, `/medication`, `/history`, `/settings`, `/reports`.
6. Accessibility: axe-core scan on Dashboard and Settings — no serious or critical violations.
7. Offline shell: service worker ready → reload → context offline → reload → Dashboard renders.

## Device and browser testing

| Target | Status |
|---|---|
| Chromium desktop (Playwright) | Executed — passed |
| Chrome Android equivalent (Pixel 7 emulation) | Executed in Chromium emulation — passed |
| Real Android device / Chrome Android | Not executed in this environment |
| Safari iOS (real device) | Not executed — pending manual verification |
| Firefox | Not executed — pending manual verification |
| Microsoft Edge | Not executed — pending manual verification |

Browser-specific limitation documented: on iOS Safari, site data may be evicted after periods of
non-use; the app requests persistent storage where supported and advises Home Screen installation
and regular JSON backups.

## Security assessment evidence

- `npm audit --omit=dev`: 0 vulnerabilities.
- Full `npm audit`: 4 moderate findings, dev-only, transitive through `vite-plugin-pwa` →
  `glob`/`minimatch` (advisories GHSA-3g3m-2fjr-6pw4, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4).
  `npm audit fix --force` would downgrade `vite-plugin-pwa` to 1.1.0 (breaking). Not applied; these
  packages are build-time only and not shipped to the browser bundle.
- Backup hardening tests: tampered checksum, empty/invalid JSON, unsupported schema version,
  20 MB size limit, duplicate IDs, broken relationships all rejected without changing existing data.
- `public/_headers` provides a CSP (`default-src 'self'`, `connect-src 'self'`, `object-src 'none'`,
  `frame-ancestors 'none'`, `style-src 'self' 'unsafe-inline'`), `nosniff`, no-referrer and
  restrictive permissions policy. Static review confirmed no external runtime requests and no
  dynamic HTML injection sinks.

## Known issues / limitations at test time

1. **No cross-browser manual pass** on Safari iOS, Firefox or Edge (see table above).
2. **Main bundle size:** 1,572.52 kB minified (470.20 kB gzip) before route-level code splitting;
   build warns about chunks > 500 kB. Functional offline behaviour verified, but code splitting is a
   recommended optimization.
3. **Dev dependency advisories** (4 moderate) described above.
4. **No clinical configuration is ACTIVE** by design; all medication calculators are disabled until
   the user creates, verifies and activates configurations. Full calculator flows were verified
   using synthetic test configurations in tests and during the E2E run; no clinical values are
   shipped.
5. **PDF visual inspection** was not performed in a PDF viewer; automated tests assert valid PDF
   data and page generation.
6. **No WHO growth reference** data installed; percentile/z-score features are intentionally not
   implemented.
7. **Out of scope for v1.0:** application lock, encrypted backup, merge restore, profile images,
   WHO reference data, shared cloud/device sync.
