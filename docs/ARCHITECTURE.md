# Architecture

## Overview

ChildCare Growth & Medication Tracker is a single-page progressive web application with no backend.
The browser is the entire runtime: UI, domain logic and data (IndexedDB via Dexie) all live on the
device. The application is built as a static bundle (`dist/`) with a generated Workbox service
worker.

```text
┌──────────────────────────── UI (React 19 + React Router 7) ────────────────────────────┐
│ layouts/AppShell  →  pages/*  →  components/* (UI primitives, forms, charts, dialogs)   │
└───────────────▲───────────────────────────────────────────────────────▲────────────────┘
                │ hooks: useLiveQuery, providers (theme, selected child)  │
┌───────────────┴───────────────┐                     ┌─────────────────┴────────────────┐
│ services/                     │                     │ engine/                          │
│ medication, backup, report,   │                     │ dosage/engine, doseRule,         │
│ growth                        │                     │ clinical-config/validation,      │
└───────────────▲───────────────┘                     │ screening                        │
                │                                     └──────────────────────────────────┘
┌───────────────┴────────────────────────────────────────────────────────────────────────┐
│ database/  db.ts (Dexie)  +  repositories/ (children, growth, products, configs,       │
│            medication, episodes, audit)                                                │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

## Layers and responsibilities

- **Types** (`src/types/domain.ts`): all persisted domain interfaces, canonical active-ingredient
  enum, enums for statuses, and the backup envelope type.
- **Utils** (`src/utils/`): pure date/age calculations using local calendar dates with clamped
  month anniversaries; formatting/CSV/PDF helpers; `AppError` and safe error messages; ID and
  timestamp generation.
- **Engine** (`src/engine/`):
  - `clinical-config/validation.ts`: configuration field validation, band contiguity/overlap checks,
    cetirizine weight-based guard, state transition matrix, verification/activation requirements,
    product snapshot comparison.
  - `clinical-config/screening.ts`: screening item labels only (no severity or dose values).
  - `dosage/doseRule.ts`: pure resolution of `MG_PER_KG`, `WEIGHT_BAND`, `AGE_BAND`, `FIXED`,
    `PRESCRIBED_ONLY`.
  - `dosage/engine.ts`: deterministic, fail-closed calculation pipeline — configuration state,
    age bounds, device clock integrity, weight validity/freshness, contraindications, rule
    resolution, cumulative window limits, interval/administration limits, per-dose caps, volume
    rounding down to the product increment, duplicate-ingredient warnings.
- **Database** (`src/database/`): Dexie schema version 1 and repositories that own transactions,
  validation and audit events. UI and services do not write tables directly except for controlled
  test setup and backup restore/clear.
- **Services**:
  - `medication.service.ts`: calculator context, availability states/messages, calculate →
    save calculation → confirm administration → not administered/cancel → notes → correction.
  - `backup.service.ts`: envelope build with SHA-256 checksum, strict Zod validation, relationship
    and duplicate checks, full-replace transactional restore, clear all data.
  - `report.service.ts`: jsPDF report builder/download (profile, growth, medication, date filter).
  - `growth.service.ts`: BMI and change calculations.
- **State**: server state is local IndexedDB, observed with `dexie-react-hooks` `useLiveQuery`. UI
  preferences (theme mode, language, sidebar collapse state, selected child ID, bundled-catalogue
  revision, optional emergency note) use `localStorage` only.
- **Routing**: `src/app/router.tsx` maps `/`, `/children`, `/growth`, `/medication`,
  `/medication/:productId`, `/history`, `/reports`, `/settings`; unknown routes redirect to `/`.
- **Layout**: desktop collapsible sidebar (7 destinations, collapsed preference persisted) and
  mobile bottom navigation (Home, Children, Dosage, History, Settings). Growth and Reports are
  reachable from dashboard quick actions and desktop navigation; child selection is preserved
  across routes via the provider. The sticky header holds the child selector, language selector
  (English/Bahasa Melayu) and theme toggle (Light/Dark/System).
- **Presentation layer (v2.0):** CSS-variable design tokens with light/dark palettes, reusable
  components in `src/components/common/` and `src/components/layout/`, and `I18nProvider`/`useI18n`
  (`src/i18n/`) with English keys plus a Bahasa Melayu phrase dictionary. Presentation changes do
  not alter repositories, the dosage engine or persistence schema.

## Medication data flow

1. The user creates a product (brand/formulation/concentration/measurement increment) in
   Settings → Clinical Configuration Management.
2. A DRAFT configuration snapshots the product values and stores the dose rule, limits,
   contraindications and clinical reference.
3. Verification records `verifiedBy`, `verifiedAt`, `verificationMethod` and reference details.
4. Activation validates safety requirements, atomically retires the previously ACTIVE
   configuration for that product, sets the new one ACTIVE and writes audit events.
5. The calculator loads the ACTIVE configuration, resolves the rule from child age/weight,
   evaluates limits from ADMINISTERED records (excluding superseded records), and returns a
   success result or a typed failure with a safe message and optional earliest eligible time.
6. Saving creates a `CALCULATED` snapshot record. Administration is a separate explicit action that
   sets `ADMINISTERED`, `administeredAt`, actual dose/volume and confirmation timestamp.

## PWA and offline

- `vite-plugin-pwa` (generateSW, Workbox) precaches the built shell and assets.
- Registration uses `registerType: 'prompt'`; the app shows a "New version available" banner and
  reloads only on user action. `clientsClaim` is enabled; `cleanupOutdatedCaches` is enabled.
- `public/offline.html` is a fallback shell for first-load failure.
- No external fonts, CDNs, analytics or network calls are used at runtime, so all core functions
  work offline after first load. Fonts use system font stacks.
- CSS/JS for PDF generation (jsPDF) are bundled and precached.

## Security posture

- React escapes rendered text by default; backup files are parsed as JSON and validated with Zod,
  never executed.
- Static host headers in `public/_headers` define a restrictive CSP (`default-src 'self'`,
  `connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, and `style-src 'self'
  'unsafe-inline'` because chart/PDF libraries set inline styles). `public/_redirects` provides SPA
  fallback for Netlify-style hosts.
- Backup integrity uses SHA-256 (Web Crypto) plus size (20 MB), schema version, type, duplicate-ID
  and relationship validation before any restore.
- IndexedDB is not encrypted by default; this is documented in the UI and User Guide. The optional
  encrypted-backup/app-lock items are out of scope for this build (see DECISIONS.md).

## Key design choices

- **Local shadcn-style primitives**: `src/components/ui/*` follow shadcn/ui conventions (Tailwind +
  CVA variants + tokens) and provide accessible native-based controls/dialogs without the CLI
  scaffolding.
- **Fail closed**: the dosage engine returns typed failures rather than estimated doses. Hidden
  invalid inputs (NaN, Infinity, negative values) are rejected.
- **Snapshots everywhere**: medication records, configurations and audit events preserve the
  values used at the time so later edits cannot rewrite history.
