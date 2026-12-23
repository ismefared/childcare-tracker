# ChildCare Growth & Medication Tracker

A personal, local-first web application and installable PWA for maintaining children's growth
records and medication calculations for **paracetamol, ibuprofen and cetirizine**.

> This is a personal record-keeping and calculation aid. It is not a diagnostic system, an
> automated prescription system, or a replacement for a doctor or pharmacist. It ships with **no
> active clinical configurations and no dosing values**; medication calculators remain disabled
> until you create, verify and activate a configuration from a reliable source (product leaflet or
> healthcare professional).

## Features

- Multiple child profiles with archive, restore and confirmed cascade delete.
- Immutable growth measurement history with weight/height charts, BMI (numerical only) and
  accessible data tables.
- Three independent medication engines (paracetamol, ibuprofen, cetirizine) with versioned clinical
  configuration management: `DRAFT → VERIFIED → ACTIVE → RETIRED`.
- Product as the single source of concentration; verified configurations snapshot product values.
- Dose rules: `MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED`, `PRESCRIBED_ONLY`.
- Deterministic rounding (floor to measurement increment, never above limits).
- Safety checks: age/weight eligibility, maximum single and daily doses, rolling 24-hour or
  calendar-day cumulative window, minimum interval, maximum administrations, weight freshness,
  contraindication screening (BLOCK/WARN), duplicate active-ingredient warnings, device clock
  integrity, cetirizine weight-based guard.
- Separate calculation and administration records, next-eligible-dose countdown, corrections with
  audit trail.
- Medication history filters, CSV export, illness episodes, PDF reports (profile, growth,
  medication, date-filtered).
- Checksummed JSON backup with strict validation and transactional full-replace restore.
- Installable PWA with offline application shell, update prompt and dark mode.
- WCAG 2.2 AA-targeted interface, keyboard navigation, responsive mobile-first layout.

## Technology stack

- React 19, TypeScript (strict), Vite 8, Tailwind CSS 4, shadcn-style local UI primitives, Lucide
  icons, React Router 7, React Hook Form + Zod, Recharts, jsPDF + jspdf-autotable.
- Dexie.js / IndexedDB (local-first, no backend).
- vite-plugin-pwa / Workbox.
- Vitest, React Testing Library, fast-check, fake-indexeddb, Playwright, axe-core.

Exact versions are locked in `package-lock.json`; key version decisions are recorded in
[`docs/DECISIONS.md`](docs/DECISIONS.md).

## Quick start

Requires Node.js 20+ (developed on Node 26) and npm.

```bash
npm install
npm run dev          # development server
npm run build        # typecheck + production build (includes service worker)
npm run preview      # preview the production build
npm test             # unit, integration, property and component tests (Vitest)
npm run test:coverage
npm run test:e2e     # Playwright on Chromium desktop + mobile emulation
npm run lint
```

First-time Playwright setup: `npx playwright install chromium`.

## Project structure

```text
src/
  app/            App, router and providers (theme, selected child)
  components/     UI primitives, forms, charts, medication and clinical-config components
  database/       Dexie database, schema and repositories
  engine/         Dose rules, dosage engine, clinical config validation, screening catalog
  i18n/           English string catalogue (Bahasa Melayu-ready structure)
  layouts/        Responsive app shell (desktop sidebar + mobile bottom navigation)
  pages/          Dashboard, Children, Growth, Medication, History, Reports, Settings
  services/       Medication, backup/restore, PDF reports, growth calculations
  styles/         Tailwind CSS entry and design tokens
  types/          Domain types
  utils/          Date/age, formatting, errors, IDs, preferences
tests/
  unit/ integration/ property/ components/ e2e/ fixtures/ mocks/
public/           Icons, offline shell, manifest assets, static host headers
docs/             Architecture, database, safety, QA, deployment, guides and release report
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [Dosage Safety](docs/DOSAGE_SAFETY.md)
- [QA Test Plan](docs/QA_TEST_PLAN.md)
- [Test Report](docs/TEST_REPORT.md)
- [User Guide](docs/USER_GUIDE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Decisions](docs/DECISIONS.md)
- [Release Report](docs/RELEASE_REPORT.md)
- [Changelog](docs/CHANGELOG.md)

## Privacy and storage

All records stay in IndexedDB on this device. There are no analytics, no external requests and no
data transmission. Browser storage is device-specific, is **not encrypted by default**, and can be
cleared by browser settings; export backups regularly. See the User Guide.
