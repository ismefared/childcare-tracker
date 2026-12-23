# MASTER ENGINEERING PROMPT
# CHILDCARE TRACKER v1.1

**Project:** ChildCare Growth & Medication Tracker  
**Version:** 1.1.0  
**Document Type:** Master Engineering & Implementation Specification  
**Development Approach:** Production-Grade, Mobile-First, Local-First  
**Platform:** Responsive Web Application / Progressive Web App (PWA)  
**Deployment:** Local Development + Static Web Hosting  
**Primary Language:** English (UI language architecture must support Bahasa Melayu in future)  

**Revision 1.1 Summary:** Revises sections 2.1, 8.1, 8.2, 9.2, 9.3, 9.4, 9.5, 10.3, 11.1, 12.3, 12.4, 16, 17.1, 20, 21 and 22. Adds: a clinical configuration management workflow with verification and activation states; the medication product as the single source of concentration; dose rule types (mg/kg, weight band, age band, fixed, prescribed-only); a deterministic rounding policy; explicit cumulative-window, interval and administration-count safety rules; weight freshness rules; and expanded acceptance criteria AC-025 to AC-049. A Revision Summary appears at the end of this document.  

---

# 1. ROLE AND ENGINEERING RESPONSIBILITY

Act as a Senior Full-Stack Engineer, Software Architect, UI/UX Designer, Database Engineer, Healthcare Software Safety Engineer and QA Automation Specialist.

Your responsibility is to design, implement, test and deliver a fully functional web application named:

**ChildCare Growth & Medication Tracker**

This is a personal-use application intended to help parents:

1. Maintain multiple children's profiles.
2. Track children's weight and height development.
3. Calculate medication dosages for three supported medications.
4. Maintain medication calculation and administration history.
5. Review growth trends.
6. Generate downloadable reports.
7. Securely maintain personal records locally.

Do not build this as a static prototype.

All major buttons, forms, navigation, database operations, calculators, filters, reports and backup functionality must work.

The final application must be usable on mobile browsers, desktop browsers and supported PWA installations.

## 1.1 Development Principles

Follow these principles:

- Production-grade implementation.
- Mobile-first responsive design.
- Local-first architecture.
- Offline-capable operation.
- Data integrity and auditability.
- Strict medication calculation safety.
- Clear error handling.
- Accessible interface.
- Maintainable modular architecture.
- Automated testing.
- No unnecessary enterprise features.

Do not introduce authentication, role-based dashboards, multi-tenant architecture or server infrastructure in v1.0.

This is a personal application, not an enterprise SaaS product.

---

# 2. PRODUCT SCOPE

## 2.1 Core Modules

The application consists of seven modules:

1. Dashboard
2. Child Profile Management
3. Growth Tracking
4. Medication Calculator
5. Medication History
6. Reports & Data Export
7. Settings & Backup

Clinical Configuration Management is a sub-module of Settings & Backup (see 9.4 and 9.5). It is where medication products and their versioned clinical rules are created, verified, activated and retired. It is not a separate top-level navigation destination.

## 2.2 Supported Medications

ONLY support these three medications in v1.0:

| Medication | Primary Use | Calculator |
|---|---|---|
| Paracetamol | Fever and pain | Enabled |
| Ibuprofen | Fever, pain and inflammation | Enabled |
| Cetirizine | Allergy symptoms | Enabled |

Do not add other medication calculators.

Do not introduce cough syrup, antibiotics, decongestants, antihistamines other than cetirizine or other medications.

The application may maintain historical records of the three supported medications only.

## 2.3 Application Limitations

The application is a personal record-keeping and calculation aid.

It is NOT:

- A diagnostic system.
- A replacement for a doctor or pharmacist.
- An emergency medical service.
- An automated prescription system.
- A clinical decision support system independently determining treatment.

All medication calculation rules must be verified against authoritative clinical references and the specific registered product information before being activated.

---

# 3. TECHNOLOGY STACK

Use the following technology stack.

## 3.1 Frontend

- React 19+
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Lucide Icons
- React Router
- React Hook Form
- Zod

## 3.2 Database

- IndexedDB
- Dexie.js
- Dexie migrations
- Structured repositories
- Transaction-based data operations

IndexedDB is the primary data store.

Do not use localStorage as the primary database.

LocalStorage may only store non-sensitive UI preferences.

## 3.3 Visualization

- Recharts
- Responsive charts
- Historical trend visualization

## 3.4 PWA

- Web App Manifest
- Service Worker
- Workbox or equivalent
- Offline application shell
- Installable application support
- Cache version management

## 3.5 Testing

- Vitest
- React Testing Library
- Playwright
- axe-core
- TypeScript strict mode
- ESLint
- Prettier

Use compatible stable package versions and lock dependencies.

Do not blindly upgrade dependencies to incompatible versions.

---

# 4. APPLICATION ARCHITECTURE

Implement modular architecture with separation of concerns.

Recommended project structure:

```text
childcare-tracker/
│
├── public/
│   ├── icons/
│   ├── manifest.json
│   └── offline.html
│
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── router.tsx
│   │   └── providers/
│   │
│   ├── components/
│   │   ├── common/
│   │   ├── forms/
│   │   ├── charts/
│   │   ├── navigation/
│   │   └── feedback/
│   │
│   ├── layouts/
│   │   ├── MobileLayout.tsx
│   │   └── DesktopLayout.tsx
│   │
│   ├── pages/
│   │   ├── Dashboard/
│   │   ├── Children/
│   │   ├── Growth/
│   │   ├── Medication/
│   │   ├── History/
│   │   ├── Reports/
│   │   └── Settings/
│   │
│   ├── modules/
│   │   ├── paracetamol/
│   │   ├── ibuprofen/
│   │   └── cetirizine/
│   │
│   ├── engine/
│   │   ├── dosage/
│   │   ├── safety/
│   │   ├── validation/
│   │   └── clinical-config/
│   │
│   ├── database/
│   │   ├── db.ts
│   │   ├── schema.ts
│   │   ├── migrations/
│   │   └── repositories/
│   │
│   ├── services/
│   │   ├── growth.service.ts
│   │   ├── medication.service.ts
│   │   ├── report.service.ts
│   │   └── backup.service.ts
│   │
│   ├── hooks/
│   ├── types/
│   ├── utils/
│   └── styles/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   ├── accessibility/
│   └── fixtures/
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── DOSAGE_SAFETY.md
│   ├── TEST_REPORT.md
│   └── USER_GUIDE.md
│
├── package.json
├── vite.config.ts
└── README.md
```

The actual implementation may refine this structure, but all modules must remain logically separated.

---

# 5. UI/UX DESIGN SPECIFICATION

## 5.1 Design Direction

Create a modern, professional pediatric healthcare dashboard.

Visual characteristics:

- Clean and minimal.
- Soft lavender and purple accents.
- White or neutral background.
- Rounded cards.
- Clear typography.
- Consistent iconography.
- Good visual hierarchy.
- Minimal unnecessary decoration.

Suggested color palette:

| Element | Color |
|---|---|
| Primary | #6D45B5 |
| Primary Dark | #50318C |
| Secondary | #EDE7F7 |
| Background | #F8F7FB |
| Surface | #FFFFFF |
| Text Primary | #252033 |
| Text Secondary | #777185 |
| Success | #16845B |
| Warning | #C58A22 |
| Danger | #C63D48 |

Support light and dark themes.

Use CSS variables or design tokens for consistent styling.

## 5.2 Responsive Breakpoints

Implement mobile-first responsive design.

| Device | Width |
|---|---|
| Small Mobile | 320–374px |
| Standard Mobile | 375–767px |
| Tablet | 768–1023px |
| Desktop | 1024–1439px |
| Large Desktop | 1440px+ |

Requirements:

- No horizontal overflow.
- Touch targets minimum 44x44 CSS pixels.
- Mobile forms use a single-column layout.
- Desktop forms may use multiple columns.
- Tables must transform into mobile-friendly cards when appropriate.
- Charts must resize correctly.
- Dialogs must fit within mobile viewport.
- Keyboard must not obscure important form controls.
- Support portrait and landscape orientations.

## 5.3 Navigation

Mobile:

Use bottom navigation with five destinations:

1. Home
2. Children
3. Dosage
4. History
5. Settings

Desktop:

Use a collapsible sidebar.

Navigation must preserve current child selection when moving between modules.

## 5.4 Dashboard

Display:

- Application title.
- Selected child.
- Current age.
- Latest weight.
- Latest height.
- Last measurement date.
- Growth summary.
- Medication calculator shortcuts.
- Recent medication history.
- Quick actions.

Dashboard must display an empty state when no child profile exists.

Never create fake child records automatically.

Use demonstration data only in an explicitly labelled demo environment.

---

# 6. CHILD PROFILE MANAGEMENT

Allow users to create and maintain multiple child profiles.

## 6.1 Child Profile Fields

Required:

- Child ID
- Child Name
- Date of Birth
- Gender, where required for growth assessment
- Created At
- Updated At

Optional:

- Profile image or avatar.
- Medical notes.
- Allergies.
- Relevant medical conditions.
- Medication warnings.
- Emergency notes.

Do not infer allergies or medical conditions.

Allow the user to update profile details without modifying historical medication records.

## 6.2 Profile Operations

Implement:

- Create child.
- View child.
- Edit child.
- Archive child.
- Restore archived child.
- Delete child with explicit confirmation.

Deleting a child must explain that associated growth and medication records will also be deleted.

Prefer archive over deletion.

## 6.3 Age Calculation

Calculate age using the child's date of birth and the relevant local date.

Display:

- Years and months.
- Months for younger children.
- Days where appropriate.

Use a tested date utility.

Do not calculate age by dividing days by 365.

For growth assessment, calculate age using an appropriate exact age convention supported by the selected reference standard.

Store dates consistently and display them in the user's local timezone.

---

# 7. GROWTH TRACKING MODULE

This module records children's physical development.

## 7.1 Growth Record Fields

Every measurement must create a new immutable historical record.

Fields:

- Record ID
- Child ID
- Measurement Date
- Weight (kg)
- Height / Length (cm)
- Measurement Type
- Notes
- Created At
- Updated At

Measurement Type:

- Standing Height
- Recumbent Length

Allow the user to correct a measurement with an audit trail.

Never overwrite historical values silently.

## 7.2 Growth Dashboard

Display:

- Latest weight.
- Latest height or length.
- Previous measurement.
- Weight change.
- Height change.
- Date of last measurement.
- Historical growth charts.

## 7.3 Growth Charts

Provide separate charts:

1. Weight over time.
2. Height/Length over time.

Requirements:

- Date-based X-axis.
- Measurement-based Y-axis.
- Tooltips.
- Responsive rendering.
- Historical data selection.
- Empty-state handling.

## 7.4 BMI Calculation

Calculate:

BMI = Weight (kg) / Height (m)²

BMI must be displayed as a numerical measurement only unless a validated age- and sex-specific assessment reference is configured.

Never apply adult BMI classification to children.

## 7.5 Growth Assessment

Future-compatible architecture for WHO growth standards.

Potential indicators:

- Weight-for-age.
- Length/Height-for-age.
- Weight-for-length/height.
- BMI-for-age.

Use appropriate WHO standards, age ranges, sex-specific reference data and measurement conventions.

Do not invent percentile values or z-scores.

If the reference data is not installed or validated, display:

"Growth assessment reference data is not configured."

Do not silently interpret measurements as normal or abnormal.

Account for prematurity and corrected age where clinically appropriate, with an explicit configurable assessment method.

---

# 8. MEDICATION CALCULATOR MODULE

This is a safety-critical module.

Implement three independent medication engines:

1. Paracetamol.
2. Ibuprofen.
3. Cetirizine.

Do not use one generic dosage formula for all three medications.

Each module must have independent clinical configuration, validation and safety rules.

## 8.1 Common Calculator Workflow

1. Select child.
2. Select medication. Only medications that have at least one product with an ACTIVE, VERIFIED clinical configuration may proceed. Otherwise show the status message defined in 9.5 and stop.
3. Select the exact product (brand, formulation, concentration) the user is using.
4. Load the ACTIVE clinical configuration for that product and resolve which dose rule applies to this child: MG_PER_KG, WEIGHT_BAND, AGE_BAND or FIXED. Display the configuration version and the resolved rule.
5. Validate age eligibility against the configuration.
6. For weight-based rules (MG_PER_KG, WEIGHT_BAND): retrieve the latest eligible growth measurement, display the weight, its measurement date and its age, and require the user to confirm the weight to be used. If no eligible weight record exists, block the calculation and direct the user to add a growth measurement. For AGE_BAND and FIXED rules, weight is not required; display it if available.
7. Evaluate the cumulative exposure window, minimum interval, maximum administrations per window and daily dose limits for the same active ingredient across all products (see 10.3).
8. Validate contraindications and safety conditions.
9. Calculate only when an ACTIVE, VERIFIED configuration exists and all validations pass.
10. Apply the rounding policy in 9.3 and display the result, the unrounded value, the configuration version and all warnings.
11. Allow saving as a calculation record (status CALCULATED).
12. Allow separate confirmation if medication was actually administered (status ADMINISTERED). This step must be explicit and must never be automatic.

Never automatically administer, prescribe or recommend medication.

## 8.2 Medication Selection and Product Model

Provide three medication cards: Paracetamol, Ibuprofen and Cetirizine. Each card must display the medication name, purpose and a status badge:

- AVAILABLE — at least one product has an ACTIVE, VERIFIED configuration.
- VERIFICATION PENDING — a product exists but no configuration is ACTIVE.
- NO CONFIGURATION — no product or configuration has been created.

A card without an AVAILABLE product must remain visible but disabled. Selecting it must show the appropriate message from 9.5 and must not open a result screen.

Product model rules:

- The user must select the exact product (brand/formulation) being used. The calculator must never infer concentration from the medication name.
- `MedicationProduct` (12.3) is the single source of truth for concentration, formulation and measurement increment.
- A `ClinicalMedicationConfig` references a product by `productId` and stores a snapshot of those values taken at verification time. Do not duplicate concentration input in both places.
- Changing a product must never silently change an ACTIVE configuration. A product change requires creating and verifying a new configuration version (see 9.4).

### A. Paracetamol

Purpose:

- Fever.
- Mild to moderate pain.

Configuration must support:

- Product reference (formulation, concentration, measurement increment).
- Dose rule of type MG_PER_KG, WEIGHT_BAND or FIXED, as stated on the verified product label.
- Minimum eligible age and maximum age where applicable.
- Weight eligibility where applicable.
- Maximum single dose: absolute cap and, where applicable, weight-based cap.
- Maximum daily dose: absolute and, where applicable, weight-based.
- Cumulative window (ROLLING_24H or CALENDAR_DAY — see 10.3).
- Minimum dosing interval.
- Maximum number of administrations per cumulative window.
- Contraindications with BLOCK or WARN severity.
- Liver-related safety warnings.
- Duplicate paracetamol active-ingredient warnings.

### B. Ibuprofen

Purpose:

- Fever.
- Pain.
- Inflammation.

Configuration must support:

- Product reference (formulation, concentration, measurement increment).
- Dose rule of type MG_PER_KG, WEIGHT_BAND or FIXED, as stated on the verified product label.
- Age eligibility; weight eligibility where applicable.
- Maximum single dose; maximum daily dose; cumulative window; minimum dosing interval; maximum administrations per window.
- Contraindications with BLOCK or WARN severity.
- NSAID-specific safety warnings.

Important safety screening (configurable contraindication items, each with severity):

- Dehydration.
- Vomiting or diarrhoea with dehydration risk.
- Kidney disease.
- Gastrointestinal bleeding or ulcer history.
- NSAID allergy.
- Asthma or previous NSAID reaction.
- Relevant medical conditions.

If a contraindication with severity BLOCK is reported, block automatic calculation and display the clear reason. If severity is WARN, display a prominent warning and require explicit acknowledgement before continuing.

### C. Cetirizine

Purpose:

- Allergic rhinitis.
- Sneezing.
- Itchy eyes.
- Urticaria and other approved allergy indications.

Configuration must support:

- Product reference (formulation, concentration, measurement increment).
- Dose rule of type AGE_BAND or FIXED. Dose bands define contiguous, non-overlapping age ranges and an approved dose for each band.
- Maximum daily dose.
- Administration frequency (maximum administrations per window and/or minimum interval).
- Minimum and maximum eligible age.
- Renal impairment warnings and contraindications with BLOCK or WARN severity.
- Relevant contraindications.

Cetirizine must NOT use a weight-based MG_PER_KG rule unless a specific, verified clinical protocol explicitly supports it. Schema validation must reject an MG_PER_KG rule for cetirizine unless the configuration carries an explicit `allowWeightBasedDosing: true` flag, `verificationMethod: "PROFESSIONAL_REVIEW"`, and a clinical reference that supports weight-based dosing.

Prefer approved age/formulation-specific rules.

If the child's age falls outside all approved age bands, block automated dosage calculation. Do not interpolate between bands and do not fall back to an adjacent band.

---

# 9. DOSAGE ENGINE - MATHEMATICAL SPECIFICATION

Build a deterministic and testable dosage engine.

## 9.1 Basic Calculation

For a verified weight-based dosing protocol:

Dose in mg:

`doseMg = weightKg * approvedDoseMgPerKg`

For an oral liquid:

`volumeMl = doseMg / concentrationMgPerMl`

Where:

`concentrationMgPerMl = concentrationMg / productVolumeMl`

Example:

A product labelled 120 mg / 5 ml has a concentration of:

`120 / 5 = 24 mg/ml`

This is a mathematical example, not a recommended pediatric dose.

## 9.2 Required Validation

Before calculation:

- Product must be selected and must match the product referenced by the configuration.
- Configuration must reference that product, be VERIFIED and be ACTIVE.
- Age must be calculated correctly (see 6.3).
- Age must fall within the configured age range.
- Concentration must be positive and the product formulation must match the approved configuration.
- The configured dose rule must resolve to exactly one band or value for the child's age and weight.
- For weight-based rules: weight must be positive, within the approved protocol range, come from a valid growth record, and be current within the configured maximum weight age (see 10.3). For AGE_BAND and FIXED rules, weight is not required.
- Contraindications must be checked.
- Cumulative exposure for the same active ingredient across all products must be evaluated for the configured window.
- Minimum interval and maximum administrations per window must be evaluated.
- Device time must be consistent with the most recent administration record (see 10.3).

Reject:

- Zero weight.
- Negative weight.
- Invalid concentration.
- Missing product concentration.
- Invalid age.
- Missing clinical configuration.
- Configuration that is DRAFT, VERIFIED-only, RETIRED or not applicable to the selected product.
- Expired clinical configuration, where expiry is configured.
- Incompatible formulation.
- Unsupported medication.
- PRESCRIBED_ONLY dose rule (display the prescribed-only message; no calculation).
- Child outside all configured bands.
- Stale weight, or missing weight for a weight-based rule.
- Minimum interval not yet elapsed.
- Daily dose limit or maximum administrations already reached.
- Device clock inconsistency.

## 9.3 Maximum Dose Enforcement

The engine must enforce the lowest applicable limit:

- Maximum per-dose amount.
- Maximum per-dose weight-based amount.
- Maximum daily amount.
- Maximum administrations per day.
- Minimum dosing interval.
- Product-specific limits.

Never allow a calculated result to exceed the approved configuration.

### 9.3.1 Deterministic Dose Resolution and Rounding Policy

Dose resolution must apply limits in this exact order:

1. Resolve `doseMg` from the configured dose rule (MG_PER_KG, WEIGHT_BAND, AGE_BAND or FIXED). If the rule does not resolve to exactly one value, block the calculation.
2. Apply the lowest applicable per-dose limit: configured `maximumSingleDoseMg`, weight-based cap `maximumSingleDoseMgPerKg × weightKg` (where configured), and the remaining daily allowance (`maximumDailyDoseMg` or `maximumDailyDoseMgPerKg × weightKg` minus the cumulative administered dose already given in the configured window — see 10.3). If the remaining allowed dose is zero or negative, block the calculation.
3. Compute `volumeMl = doseMg / concentrationMgPerMl`.
4. Apply the rounding policy: round DOWN (floor) to the nearest whole multiple of `measurementIncrementMl` from the product record. Never round upward.
5. Re-check the rounded volume against all limits. If it exceeds any limit, floor again to the next lower increment. If that yields zero or a volume below the minimum measurable increment, block the calculation.

Show the unrounded mathematical result internally for audit purposes.

Display the safe measurable volume only after applying the approved rounding policy.

Rounding must never increase the dose above the calculated or maximum allowed amount.

The same rounding policy applies to every medication. Do not use banker's rounding or round-half-up anywhere in the dosage engine.

## 9.4 Clinical Configuration Architecture

Do not hardcode clinical rules throughout React components, services or pages.

Store rules separately using a versioned configuration model.

Canonical active-ingredient values are an enum, not free text:

```ts
type CanonicalIngredient = "PARACETAMOL" | "IBUPROFEN" | "CETIRIZINE";
```

Dose rules are a discriminated union. The engine must support all of these rule types from the start:

```ts
type DoseRule =
  | { type: "MG_PER_KG"; doseMgPerKg: number }
  | {
      type: "WEIGHT_BAND";
      bands: { minWeightKg: number; maxWeightKg: number; doseMg: number }[];
    }
  | {
      type: "AGE_BAND";
      bands: { minAgeMonths: number; maxAgeMonths: number; doseMg: number }[];
    }
  | { type: "FIXED"; doseMg: number }
  | { type: "PRESCRIBED_ONLY" };

interface ContraindicationRule {
  code: string;
  label: string;
  severity: "BLOCK" | "WARN";
}
```

Conceptual schema:

```ts
interface ClinicalMedicationConfig {
  id: string;
  version: string;

  medicationId: CanonicalIngredient;
  productId: string; // references MedicationProduct
  productName: string; // snapshot of the product label name
  activeIngredient: CanonicalIngredient;
  formulation: string;

  // Snapshot of MedicationProduct values taken at verification time.
  // The engine reads these snapshot values, not the live product record.
  concentrationMg: number;
  concentrationVolumeMl: number;
  measurementIncrementMl: number;

  doseRule: DoseRule;

  // Cetirizine only: must be explicitly true, with PROFESSIONAL_REVIEW
  // verification, before an MG_PER_KG rule is accepted (see 8.2C).
  allowWeightBasedDosing?: boolean;

  minimumAgeMonths?: number;
  maximumAgeMonths?: number;

  minimumWeightKg?: number;
  maximumWeightKg?: number;

  maximumSingleDoseMg?: number;
  maximumSingleDoseMgPerKg?: number;
  maximumDailyDoseMg?: number;
  maximumDailyDoseMgPerKg?: number;

  cumulativeWindow: "ROLLING_24H" | "CALENDAR_DAY";
  minimumIntervalHours?: number;
  maximumAdministrationsPerDay?: number;

  contraindications: ContraindicationRule[];

  clinicalReference: string;
  referenceVersion: string;
  referenceNotes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationMethod?:
    | "LEAFLET_ATTESTATION"
    | "PROFESSIONAL_REVIEW";

  status:
    | "DRAFT"
    | "VERIFIED"
    | "ACTIVE"
    | "RETIRED";

  supersedesId?: string;
  supersededById?: string;

  createdAt: string;
  updatedAt: string;
}
```

Configuration rules:

- `productId` is the only link to concentration, formulation and measurement increment. The configuration stores a snapshot taken at verification time so that the engine is reproducible and a later product edit cannot alter an ACTIVE rule.
- An ACTIVE configuration is immutable. Editing any field creates a new DRAFT version. The new version, once verified and activated, supersedes the previous version (`supersedesId` / `supersededById`).
- Only one configuration per `productId` may be ACTIVE at any time.
- `version` must be unique per configuration lineage and must be recorded on every medication record snapshot.
- Dose bands must be validated on save and activation: positive values, contiguous, non-overlapping, ascending, no gaps and no ambiguity at boundaries. Boundaries are lower-bound inclusive and upper-bound exclusive. A child who falls on a boundary must match exactly one band.
- Age for band comparison is the exact age in months at the calculation date (see 6.3), not integer-truncated months.
- `cumulativeWindow` is required for every configuration that defines a daily limit. Do not assume a default silently.
- `MG_PER_KG` is forbidden for cetirizine unless the configuration has `allowWeightBasedDosing: true` with `verificationMethod: "PROFESSIONAL_REVIEW"` and a clinical reference supporting it (see 8.2C).
- `PRESCRIBED_ONLY` never produces a calculated dose. The UI must show that dosing must come from a prescription or healthcare professional.
- The dose-resolution function must be pure and deterministic:

```ts
resolveDoseMg(rule: DoseRule, input: { weightKg?: number; ageMonths: number }): DoseResolution
// DoseResolution is either { ok: true; doseMg: number } or { ok: false; reason: string }
```

Never assume one configuration applies to every brand or product.

## 9.5 Clinical Rule Verification, Activation and Configuration Management

CRITICAL REQUIREMENT:

Do not activate medication configurations containing unverified values.

### 9.5.1 Configuration Management Interface

Implement a Settings → Clinical Configuration Management sub-module. It must provide:

- Medication product management: create, edit, list and archive products (brand name, formulation, concentration, measurement increment).
- Configuration list per medication/product with status badges (DRAFT, VERIFIED, ACTIVE, RETIRED) and version numbers.
- Create a new DRAFT configuration for a product.
- Edit a DRAFT configuration.
- Verify a DRAFT configuration.
- Activate a VERIFIED configuration.
- Retire an ACTIVE configuration.
- Duplicate an existing configuration as a new DRAFT version.
- View the audit history of a configuration.
- Display the currently ACTIVE configuration version for each product.

Production constraint:

- The application must ship with zero ACTIVE configurations and zero fabricated dosing values.
- Test fixtures must live only under `tests/fixtures/`, must carry a `SYNTHETIC_TEST_ONLY` marker, and must never be imported into the application database or bundled as ACTIVE configurations.
- Seed data must not create active clinical rules automatically.

### 9.5.2 State Transitions

Allowed transitions:

- DRAFT → VERIFIED
- VERIFIED → ACTIVE
- ACTIVE → RETIRED
- VERIFIED → DRAFT (correction before activation)
- DRAFT → deleted (deletion is allowed only for DRAFT configurations)

A configuration in DRAFT, VERIFIED-only or RETIRED status must never be used by the dosage engine.

Activating a configuration must, in a single transaction:

1. Set the new configuration to ACTIVE.
2. Set the previously ACTIVE configuration for the same product to RETIRED and set its `supersededById`.
3. Write audit events for both changes.

A configuration referenced by any medication record must not be deleted; it must be retained so historical snapshots remain explainable.

### 9.5.3 Verification Requirements

A configuration can move from DRAFT to VERIFIED only when:

- A reliable clinical source is identified (`clinicalReference` and `referenceVersion`).
- Product formulation and concentration are confirmed against the source.
- Applicable age range (and weight range where applicable) is established.
- Dose rules are reviewed.
- Maximum limits are reviewed.
- Contraindications are documented with severity.
- Verification date is recorded (`verifiedAt`).
- `verifiedBy` is recorded.
- `verificationMethod` is recorded:
  - `LEAFLET_ATTESTATION` — the parent or guardian attests that each value was checked against the named product leaflet or official product information.
  - `PROFESSIONAL_REVIEW` — a pharmacist, doctor or other qualified healthcare professional reviewed the configuration.

A configuration can become ACTIVE only when it is VERIFIED and passes all schema and band validation rules in 9.4.

Activation must show a confirmation dialog that displays the product, configuration version, dose rule summary, limits and verification metadata.

### 9.5.4 Unavailability Messages

If no configuration can be used, show the message matching the state. Do not show a dosage result.

- No product or configuration exists:
  "Medication calculation is currently unavailable because no clinical configuration exists for this product."
- Only DRAFT configurations exist:
  "Medication calculation is currently unavailable because its clinical configuration has not been verified."
- A VERIFIED configuration exists but none is ACTIVE:
  "Medication calculation is currently unavailable because its clinical configuration has not been activated."
- The configuration was retired:
  "Medication calculation is currently unavailable because its clinical configuration has been retired."
- Rule type PRESCRIBED_ONLY:
  "This medication must be dosed according to a prescription or healthcare professional's instructions. The application will not calculate a dose."

Do not substitute a generic internet formula.

Do not fabricate dosing values.

Do not pre-fill a DRAFT configuration with guessed values. Empty fields must stay empty until the user enters verified values.

---

# 10. MEDICATION SAFETY ENGINE

Create a dedicated safety validation layer.

## 10.1 Duplicate Ingredient Detection

Warn when the medication history contains another product with the same active ingredient.

For Paracetamol, detect duplicate paracetamol-containing products.

For Ibuprofen, detect duplicate NSAID exposure where product data is available.

Do not rely solely on product brand names.

## 10.2 Medication Administration History

Separate these concepts:

- Calculated.
- Saved for reference.
- Administered.
- Not administered.
- Cancelled.

A calculated dose must never automatically become an administered dose.

## 10.3 Medication Timing, Eligibility Windows and Historical Snapshots

Record:

- Calculation timestamp (`calculatedAt` — when the calculation was performed).
- Administration timestamp (`administeredAt` — when the medication was actually given; set only by explicit user confirmation).
- Medication ID and canonical active ingredient.
- Product ID, product name and concentration snapshot (`concentrationMg`, `concentrationVolumeMl`).
- Clinical configuration ID, version and the dose rule snapshot used.
- Child weight at calculation, the measurement date of that weight, and the age of the weight record.
- Child age at calculation (exact years, months and days, plus age in months used for band evaluation).
- Calculated dose (mg) and calculated volume (ml): store both the unrounded value and the rounded display value.
- Administered dose (mg) and administered volume (ml).
- Illness episode ID where linked.
- Notes.
- Correction links (`correctedFromId`, `supersededById`) where applicable.

### 10.3.1 Status and Administration Rules

The system must distinguish between historical calculations and actual administration events.

- A calculation is saved with status `CALCULATED`. It never counts toward dose limits and never becomes `ADMINISTERED` automatically.
- `ADMINISTERED` is set only by explicit confirmation by the user. The confirmation must be a separate action from saving the calculation.
- `CALCULATED` may transition to `ADMINISTERED`, `NOT_ADMINISTERED` or `CANCELLED`.
- `administeredAt` defaults to the current time at confirmation. It may be edited to an earlier time only; a future time must be rejected. When edited, record both the entered `administeredAt` and the confirmation timestamp.
- If `administeredAt` is earlier than `calculatedAt`, store the record and warn the user.
- If the administered dose or volume differs from the calculated value, require explicit confirmation, store both values, require a reason in notes, and count the actual administered dose toward cumulative limits.

### 10.3.2 Cumulative Eligibility Window

All cumulative and frequency checks apply to the same canonical active ingredient across all products, for the selected child only. Records with status `CALCULATED`, `NOT_ADMINISTERED` or `CANCELLED` are excluded.

Define the window using the configuration's `cumulativeWindow`:

- `ROLLING_24H`: `(now − 24 hours, now]`.
- `CALENDAR_DAY`: from local midnight of the current day to `now`.

Required checks before calculation:

- Daily dose: existing administered dose sum within the window plus the proposed dose must not exceed `maximumDailyDoseMg` (or the weight-based daily limit where configured).
- Maximum administrations: count of `ADMINISTERED` records within the window must be less than `maximumAdministrationsPerDay`.
- Minimum interval: elapsed time since the most recent `ADMINISTERED` record for the same active ingredient must be at least `minimumIntervalHours`.

If any check fails, the calculation is blocked (fail closed). Display the reason and the earliest eligible time, if one can be computed. Do not offer an override that produces a dose.

The UI must display a next-eligible-dose countdown for the selected child and active ingredient on the medication screen and dashboard when a recent administration exists.

### 10.3.3 Weight Freshness

- For weight-based rules, the weight must come from a saved growth record, must not be dated in the future, and must be the most recent eligible measurement.
- If the selected weight record is older than the configured maximum weight age (default: 30 days; default for children under 12 months: 14 days), display a warning with the measurement date and require explicit confirmation before calculation. The threshold may be overridden by configuration.
- If no growth record exists and the rule is weight-based, block calculation and direct the user to add a measurement.
- For AGE_BAND and FIXED rules, weight is optional. Display it when available but do not block on its absence or age.

### 10.3.4 Device Clock Integrity

- If the device's current time is earlier than the most recent `administeredAt` for the child, or the clock appears to have moved backwards, do not compute eligibility silently. Display a warning and block calculation until the inconsistency is resolved.
- Record timestamps in ISO 8601 format so that records remain comparable even if the display timezone changes.

### 10.3.5 Historical Immutability and Corrections

- Stored snapshots (product, concentration, configuration version, dose rule, weight, age, calculated values) must never change when the child profile, weight record, product or configuration is edited later.
- Dose, concentration and timestamp fields of an `ADMINISTERED` record are not editable.
- Notes are editable, with an audit event.
- Correcting an erroneous record must create a new linked record and mark the original as superseded. The original must remain visible in history and audit. Corrections follow the same `administeredAt` and cumulative rules as new records.
- Deleting a child deletes the child's medication records, growth records, episodes and related audit events in the same transaction (see 6.2).

The system must distinguish between historical calculations and actual administration events.

## 10.4 Paracetamol and Ibuprofen Interaction Warning

If both medications are recorded within the same illness episode:

Display a warning:

"Paracetamol and ibuprofen should not be given simultaneously or alternated routinely without advice from a healthcare professional. Follow the prescribed or professional treatment plan."

Do not automatically recommend alternating schedules.

## 10.5 Emergency and Referral Warnings

Display prominent guidance when users report serious symptoms or possible overdose.

Examples:

- Suspected medication overdose.
- Difficulty breathing.
- Unconsciousness.
- Seizures.
- Severe allergic reaction.
- Severe dehydration.
- Significant deterioration.

The application must direct users to urgent medical assessment or emergency services when appropriate.

Do not attempt to diagnose the child.

---

# 11. MEDICATION HISTORY MODULE

Build a unified history interface.

## 11.1 History Fields

```ts
interface MedicationRecord {
  id: string;
  childId: string;

  medicationId: "PARACETAMOL" | "IBUPROFEN" | "CETIRIZINE";
  productId?: string;
  productName: string;
  activeIngredient: "PARACETAMOL" | "IBUPROFEN" | "CETIRIZINE";

  concentrationMg: number;
  concentrationVolumeMl: number;

  weightKg?: number; // required for weight-based rules; optional for age-based/fixed rules
  weightMeasuredAt?: string;
  ageMonths: number;

  calculatedDoseMg?: number;
  calculatedDoseMgUnrounded?: number;
  calculatedVolumeMl?: number;
  calculatedVolumeMlUnrounded?: number;

  administeredDoseMg?: number;
  administeredVolumeMl?: number;

  status:
    | "CALCULATED"
    | "ADMINISTERED"
    | "NOT_ADMINISTERED"
    | "CANCELLED";

  calculatedAt: string;
  administeredAt?: string;

  clinicalConfigId?: string;
  clinicalConfigVersion?: string;
  doseRuleSnapshot?: string;

  episodeId?: string;

  correctedFromId?: string;
  supersededById?: string;

  notes?: string;

  createdAt: string;
  updatedAt: string;
}
```

## 11.2 History Features

Implement:

- Search by child.
- Filter by medication.
- Filter by date.
- Filter by status.
- Sort newest to oldest.
- View record details.
- Edit notes.
- Correct erroneous records with audit trail.
- Export history.

Historical medication records must not change when:

- Child weight changes.
- Child profile is updated.
- Medication configuration is updated.
- A new product concentration is added.

Preserve the original calculation snapshot.

---

# 12. DATABASE SCHEMA

Use Dexie.js with versioned migrations.

Required tables:

## 12.1 Children

```ts
interface Child {
  id: string;
  name: string;
  dateOfBirth: string;
  gender?: "MALE" | "FEMALE" | "UNSPECIFIED";

  allergies: string[];
  medicalConditions: string[];

  medicalNotes?: string;

  archived: boolean;

  createdAt: string;
  updatedAt: string;
}
```

## 12.2 Growth Records

```ts
interface GrowthRecord {
  id: string;
  childId: string;

  measuredAt: string;

  weightKg: number;
  heightCm?: number;

  measurementType:
    | "STANDING_HEIGHT"
    | "RECUMBENT_LENGTH";

  notes?: string;

  createdAt: string;
  updatedAt: string;
}
```

## 12.3 Medication Products

```ts
type CanonicalIngredient = "PARACETAMOL" | "IBUPROFEN" | "CETIRIZINE";

interface MedicationProduct {
  id: string;
  medicationId: CanonicalIngredient;

  brandName?: string;
  activeIngredient: CanonicalIngredient;

  formulation: "ORAL_SUSPENSION" | "ORAL_SOLUTION" | "ORAL_SYRUP";

  // Single source of truth for concentration.
  concentrationMg: number;
  concentrationVolumeMl: number;

  // Required for all products; used by the rounding policy in 9.3.
  measurementIncrementMl: number;

  createdAt: string;
  updatedAt: string;
}
```

`MedicationProduct` is the single source of truth for concentration, formulation and measurement increment. Active ingredient is a canonical enum, not free text. In the UI, concentration may be entered as mg per volume (for example "120 mg / 5 ml") and stored as `concentrationMg` and `concentrationVolumeMl`.

Editing a product does not affect any ACTIVE configuration snapshot. A product change requires creating and verifying a new configuration version (see 9.4).

## 12.4 Clinical Configurations

Store versioned clinical rules separately using the `ClinicalMedicationConfig` schema in 9.4.

Include:

- Configuration ID, version and supersession links (`supersedesId` / `supersededById`).
- Medication ID and product ID.
- A snapshot of product formulation, active ingredient, concentration and measurement increment taken at verification time.
- Dose rule (MG_PER_KG, WEIGHT_BAND, AGE_BAND, FIXED or PRESCRIBED_ONLY).
- Age restrictions.
- Weight restrictions.
- Maximum single dose (absolute and weight-based).
- Maximum daily dose (absolute and weight-based).
- Cumulative window (ROLLING_24H or CALENDAR_DAY).
- Interval and administration count rules.
- Contraindications with severity.
- Clinical reference, reference version and reference notes.
- Verification metadata (verifiedBy, verifiedAt, verificationMethod).
- Activation status (DRAFT, VERIFIED, ACTIVE, RETIRED).

Rules:

- Only one configuration per `productId` may be ACTIVE at a time.
- An ACTIVE configuration is immutable. Editing creates a new DRAFT version.
- The application must ship with zero ACTIVE configurations and no fabricated dosing values.
- Deleting a configuration is allowed only in DRAFT status. A configuration referenced by any medication record must be retained.

## 12.5 Medication Records

Store the historical calculation and administration snapshots.

## 12.6 Illness Episodes

Optional grouping structure:

```ts
interface IllnessEpisode {
  id: string;
  childId: string;

  startDate: string;
  endDate?: string;

  symptoms?: string[];
  notes?: string;

  createdAt: string;
}
```

This enables medication history to be grouped by illness episode.

## 12.7 Audit Events

```ts
interface AuditEvent {
  id: string;

  entityType: string;
  entityId: string;

  action:
    | "CREATE"
    | "UPDATE"
    | "ARCHIVE"
    | "RESTORE"
    | "DELETE";

  previousValue?: unknown;
  newValue?: unknown;

  timestamp: string;
}
```

Avoid storing unnecessary sensitive information in audit events.

Implement transactions for related operations.

Enforce valid foreign-key relationships at repository/service level.

---

# 13. DATA MANAGEMENT AND BACKUP

The application must work without a backend.

## 13.1 Backup

Provide JSON backup.

Backup must include:

- Child profiles.
- Growth records.
- Medication products.
- Medication history.
- Clinical configurations.
- Audit records.
- Application schema version.

## 13.2 Restore

Restore process:

1. Select backup file.
2. Validate file format.
3. Validate schema version.
4. Validate data types.
5. Validate relationships.
6. Detect duplicate IDs.
7. Show restore summary.
8. Request confirmation.
9. Execute transactional restore.
10. Show success or error.

Support:

- Full restore.
- Merge restore, if safely implemented.

Never overwrite existing data silently.

## 13.3 PDF Reports

Provide:

- Child profile report.
- Growth history report.
- Medication history report.
- Date-filtered report.

PDF should include:

- Application name.
- Child name.
- Report generation date.
- Relevant records.
- Measurement units.
- Medication calculation versus administration status.
- Disclaimer.

Do not label the report as an official medical certificate.

## 13.4 Local Data Protection

Implement:

- Safe input handling.
- Content Security Policy.
- Dependency vulnerability checks.
- Protection against XSS.
- No unnecessary third-party analytics.
- No external transmission of children's information.

Explain that browser storage is device-specific and can be cleared by browser settings.

For sensitive-data protection, implement an optional application lock and encrypted backup.

Do not claim IndexedDB is encrypted by default.

---

# 14. PWA REQUIREMENTS

Implement:

- Installable PWA.
- App manifest.
- Custom icons.
- Service worker.
- Offline application shell.
- Offline route handling.
- Cache versioning.
- Update notification.
- Recovery from failed updates.

All critical application functions must remain available offline after initial installation.

Do not cache external medical pages as authoritative clinical configuration.

Medication rules must be bundled locally and versioned.

The application must continue to identify its active clinical configuration version when offline.

---

# 15. ACCESSIBILITY AND USABILITY

Target WCAG 2.2 AA.

Implement:

- Semantic HTML.
- Keyboard navigation.
- Visible focus states.
- Proper labels.
- Accessible error messages.
- Sufficient color contrast.
- Screen-reader support.
- Accessible charts with text alternatives.
- Touch-friendly controls.

Do not communicate medication safety status through color alone.

Use text labels and icons together.

---

# 16. FUNCTIONAL ACCEPTANCE CRITERIA

The following requirements are mandatory.

| ID | Requirement | Expected Result |
|---|---|---|
| AC-001 | Create child | Profile saved |
| AC-002 | Edit child | Profile updated |
| AC-003 | Add weight | Growth record saved |
| AC-004 | Add height | Growth record saved |
| AC-005 | Growth chart | Historical values displayed |
| AC-006 | Calculate paracetamol | Only an ACTIVE, VERIFIED configuration for the selected product is accepted; result shows configuration version |
| AC-007 | Calculate ibuprofen | Only an ACTIVE, VERIFIED configuration for the selected product is accepted; result shows configuration version |
| AC-008 | Calculate cetirizine | Only an ACTIVE, VERIFIED configuration for the selected product is accepted; result shows configuration version |
| AC-009 | Invalid age | Calculation blocked |
| AC-010 | Invalid weight | Calculation blocked |
| AC-011 | Invalid concentration | Calculation blocked |
| AC-012 | Contraindication | Appropriate safety block/warning |
| AC-013 | Save calculation | Historical record created |
| AC-014 | Record administration | Actual administration separately saved |
| AC-015 | Search history | Correct results returned |
| AC-016 | PDF export | Valid PDF generated |
| AC-017 | JSON backup | Valid backup generated |
| AC-018 | JSON restore | Data restored correctly |
| AC-019 | Offline mode | Core application functions work |
| AC-020 | Mobile layout | No horizontal overflow |
| AC-021 | Dark mode | All screens render correctly |
| AC-022 | Multiple children | Records remain isolated |
| AC-023 | Historical integrity | Old records remain unchanged |
| AC-024 | Clinical config unavailable | No dosage result generated |
| AC-025 | Archive child | Child hidden from active lists; records retained; child can be restored |
| AC-026 | Restore archived child | Child and records visible again |
| AC-027 | Delete child | Explicit confirmation explains cascade; child, growth, medication, episode and related audit records deleted in one transaction |
| AC-028 | Create clinical configuration (DRAFT) | Configuration saved with status DRAFT; no calculation uses it |
| AC-029 | Verify clinical configuration | VERIFIED requires verifiedBy, verifiedAt, verificationMethod and clinicalReference |
| AC-030 | Activate clinical configuration | Only a VERIFIED configuration can become ACTIVE; previous ACTIVE for the same product is RETIRED in the same transaction with audit events |
| AC-031 | Retire clinical configuration | Calculator disabled for that product; historical records unchanged |
| AC-032 | Non-ACTIVE configuration | DRAFT, VERIFIED-only and RETIRED configurations never produce a dosage result |
| AC-033 | Dose rule resolution | MG_PER_KG, WEIGHT_BAND, AGE_BAND and FIXED resolve correctly; child outside all bands is blocked; PRESCRIBED_ONLY is blocked |
| AC-034 | Cetirizine weight-based guard | MG_PER_KG rule for cetirizine is rejected unless explicitly verified as defined in 8.2C |
| AC-035 | Rounding policy | Displayed volume is floored to measurementIncrementMl; rounding never pushes dose above any limit |
| AC-036 | Minimum interval | Calculation blocked before minimumIntervalHours elapses; earliest eligible time is shown |
| AC-037 | Cumulative daily limit | Administered doses of the same active ingredient across all products are summed in the configured window; calculation blocked when the limit would be exceeded |
| AC-038 | Maximum administrations | Calculation blocked when maximumAdministrationsPerDay for the window is reached |
| AC-039 | Duplicate active ingredient | Warning displayed using canonical active ingredient, not brand name |
| AC-040 | Weight freshness | Stale weight triggers warning and explicit confirmation; future-dated measurement rejected; missing weight blocks weight-based rules |
| AC-041 | Age-based calculation without weight | AGE_BAND or FIXED rule calculates using age when no weight record exists |
| AC-042 | Product snapshot immutability | Editing a medication product does not change an ACTIVE configuration snapshot; a new verified version is required |
| AC-043 | Restore validation | Tampered JSON, invalid types, broken relationships or unsupported schema version are rejected without changing data |
| AC-044 | Data persistence | Records survive page reload and PWA update |
| AC-045 | Clock inconsistency | Calculation blocked with warning when device time precedes the latest administration timestamp for that child |
| AC-046 | Test fixture isolation | Synthetic test configurations never appear as ACTIVE in a production build |
| AC-047 | Record correction | Correction creates a linked record with audit trail; original retained; dose fields are not editable |
| AC-048 | Administration timestamp | administeredAt cannot be set in the future; edited past times are recorded with the confirmation timestamp |
| AC-049 | Historical snapshot completeness | Medication record contains product snapshot, configuration ID and version, weight and its measurement date, age, and calculated and administered values |

Do not mark any acceptance criterion as passed without actual testing.

AC-006, AC-007 and AC-008 may be verified using clearly labelled synthetic test configurations in the test suite. They must not be verified by activating fabricated configurations in the production database or application build.

---

# 17. QA AND AUTOMATION TESTING

Testing is mandatory.

Use a structured QA approach.

## 17.1 Unit Testing

Test:

- Age calculation.
- Date handling.
- Weight validation.
- Height validation.
- BMI calculation.
- Concentration conversion.
- Dose calculation.
- Maximum dose enforcement.
- Daily dose accumulation.
- Interval validation.
- Rounding precision.
- Contraindication evaluation.
- Duplicate ingredient detection.
- Dose rule resolution (MG_PER_KG, WEIGHT_BAND, AGE_BAND, FIXED, PRESCRIBED_ONLY).
- Rounding policy (floor to measurement increment; never exceeds any limit).
- Rolling 24-hour and calendar-day cumulative window evaluation.
- Maximum administrations per window.
- Weight freshness evaluation.
- Configuration state transitions and product snapshot immutability.
- Clock inconsistency detection.

## 17.2 Dosage Engine Testing

Test the following categories:

1. Valid configuration.
2. Missing configuration.
3. Unverified configuration.
4. Expired configuration.
5. Invalid product concentration.
6. Unsupported formulation.
7. Age below permitted range.
8. Age above permitted range.
9. Weight outside permitted range.
10. Dose exceeds maximum.
11. Daily limit exceeded.
12. Invalid interval.
13. Duplicate active ingredient.
14. Missing required clinical data.
15. Contraindication present.
16. Not-ACTIVE configuration (DRAFT, VERIFIED-only or RETIRED).
17. Dose rule PRESCRIBED_ONLY.
18. Child outside all configured bands.
19. Stale weight, or missing weight for a weight-based rule.
20. Minimum interval not elapsed.
21. Maximum administrations per window reached.
22. Weight-based rule for cetirizine without explicit verified authorization.
23. Device clock inconsistency.

Expected behavior:

Invalid or unsafe calculations must fail closed.

Never return a guessed dose.

## 17.3 Property-Based Testing

Where practical, implement property-based tests for mathematical functions.

Examples:

- Negative weight must never produce a valid dose.
- Zero concentration must never produce a valid volume.
- A calculated amount must never exceed configured maximums.
- Increasing weight must not bypass fixed maximum dose limits.
- Unsupported medication must never produce a result.
- Invalid decimal values must be rejected.

Use synthetic test configurations only.

Clearly distinguish test fixtures from verified clinical configurations.

## 17.4 Integration Testing

Test complete workflows:

- Create child → Add growth → Open calculator.
- Add growth → Latest measurement selection.
- Calculate medication → Save record.
- Save calculation → Confirm administration.
- Change weight → Verify old medication record remains unchanged.
- Update child → Verify history integrity.
- Backup → Clear test database → Restore.
- Delete or archive child → Verify associated data behavior.

## 17.5 End-to-End Testing

Use Playwright.

Test:

- Dashboard loading.
- Navigation.
- Child profile creation.
- Child profile editing.
- Growth record creation.
- Growth chart rendering.
- Medication selection.
- Medication configuration validation.
- History search.
- History filters.
- PDF download.
- JSON backup.
- JSON restore.
- Offline behavior.
- Responsive layout.
- Dark mode.

## 17.6 Device Testing

Test browser viewport sizes:

- 320 × 568.
- 360 × 800.
- 375 × 812.
- 390 × 844.
- 430 × 932.
- 768 × 1024.
- 1024 × 768.
- 1366 × 768.
- 1920 × 1080.

Test:

- Chrome Android.
- Safari iOS.
- Chrome Desktop.
- Microsoft Edge.
- Firefox.

Document browser-specific limitations.

## 17.7 Accessibility Testing

Use axe-core.

Test:

- Contrast.
- Labels.
- Keyboard access.
- Focus management.
- Dialog accessibility.
- Screen reader semantics.
- Form validation messages.

## 17.8 Performance Testing

Measure:

- Initial application load.
- Dashboard rendering.
- Database query performance.
- Chart rendering.
- PDF generation.
- Backup and restore performance.

Set realistic performance budgets.

Avoid unnecessary dependencies and excessive re-rendering.

---

# 18. SECURITY TESTING

Perform:

- Dependency vulnerability scanning.
- XSS testing.
- Unsafe input testing.
- JSON import validation.
- Backup tampering tests.
- IndexedDB corruption recovery tests.
- Unauthorized cross-child record access tests within the application logic.
- CSP verification.
- Service worker cache integrity testing.

The application must never execute imported backup content as code.

Imported files must be treated as untrusted data.

---

# 19. ERROR HANDLING

Implement a consistent error-handling system.

Examples:

- Database unavailable.
- Storage quota exceeded.
- Invalid backup file.
- Unsupported backup version.
- Invalid growth measurement.
- Invalid medication configuration.
- Calculation blocked.
- PDF generation failure.
- Offline state.
- Failed database migration.

Display understandable messages.

Do not expose stack traces or internal database details in the user interface.

Preserve user input when validation fails.

---

# 20. DOCUMENTATION REQUIREMENTS

Generate:

1. README.md
2. ARCHITECTURE.md
3. DATABASE.md
4. DOSAGE_SAFETY.md
5. QA_TEST_PLAN.md
6. TEST_REPORT.md
7. USER_GUIDE.md
8. DEPLOYMENT.md
9. CHANGELOG.md
10. DECISIONS.md (assumptions, open clinical inputs and design decisions recorded during development)

DOSAGE_SAFETY.md must document:

- Each medication's calculation method.
- Approved clinical configuration.
- Source references.
- Verification status.
- Applicable age and weight restrictions.
- Contraindications.
- Maximum dose rules.
- Rounding policy.
- Known limitations.

Do not document unverified clinical assumptions as approved rules.

---

# 21. DEVELOPMENT EXECUTION PHASES

Execute development in the following sequence.

## PHASE 0 - CLINICAL INPUT DISCOVERY AND PROJECT BASELINE

Before implementation begins:

- Ask the user for the exact medication products they use (brand name, active ingredient, formulation, labelled concentration) for paracetamol, ibuprofen and cetirizine.
- Ask who will verify configurations: the parent/guardian via leaflet attestation, or a pharmacist/doctor via professional review.
- If no verified clinical data is provided, record that fact in docs/DECISIONS.md and proceed with all other phases. Build the configuration management workflow and test fixtures, and keep all medication calculators disabled until verified configurations are entered and activated by the user.
- Confirm whether the target deployment host is known, so that static header files (for example CSP headers) can be prepared.
- Initialize git if the project is not already a git repository, and make an initial commit.
- Record assumptions and decisions in docs/DECISIONS.md.

Deliverable: documented clinical inputs (or their documented absence) and baseline repository.

## PHASE 1 - PROJECT FOUNDATION

- Inspect existing repository.
- Identify existing application functionality.
- Preserve useful existing components.
- Initialize or update project structure.
- Configure TypeScript.
- Configure Tailwind.
- Configure routing.
- Establish design tokens.

Deliverable: Working application foundation.

## PHASE 2 - DATABASE AND DATA MODEL

- Implement Dexie database.
- Implement schema.
- Implement migrations.
- Implement repositories.
- Implement validation.
- Implement backup/restore foundations.

Deliverable: Fully functional local database.

## PHASE 3 - CHILD PROFILE AND GROWTH

- Child profile management.
- Multiple child support.
- Growth records.
- Weight history.
- Height history.
- Growth charts.
- BMI calculation.

Deliverable: Functional growth management.

## PHASE 4 - MEDICATION ENGINE

- Implement common calculation interfaces.
- Implement independent medication configurations.
- Implement clinical configuration management under Settings (product records, DRAFT → VERIFIED → ACTIVE → RETIRED workflow, activation confirmation, audit events).
- Implement configuration validation (band contiguity, snapshot immutability, product linkage, cetirizine weight-based guard).
- Implement Paracetamol module.
- Implement Ibuprofen module.
- Implement Cetirizine module.
- Implement safety validation (cumulative window, interval, administration count, contraindications, weight freshness, clock integrity).
- Implement historical snapshots.

Deliverable: Tested medication calculation framework.

Clinical calculations must remain disabled until the relevant configuration has been verified.

## PHASE 5 - MEDICATION HISTORY

- Calculation history.
- Administration records.
- Search.
- Filters.
- Illness episode grouping.
- Record correction and audit history.

Deliverable: Complete medication history.

## PHASE 6 - UI/UX IMPLEMENTATION

- Dashboard.
- Mobile navigation.
- Desktop navigation.
- Responsive forms.
- Responsive tables.
- Charts.
- Dark mode.
- Accessibility.

Deliverable: Complete responsive interface.

## PHASE 7 - PWA AND DATA MANAGEMENT

- Service worker.
- Offline support.
- Installation support.
- PDF export.
- JSON backup.
- JSON restore.

Deliverable: Offline-capable installable web application.

## PHASE 8 - QUALITY ASSURANCE

- Unit tests.
- Integration tests.
- E2E tests.
- Security tests.
- Accessibility tests.
- Responsive tests.
- Performance tests.

Deliverable: Complete QA evidence.

## PHASE 9 - PRODUCTION READINESS

- Fix all critical defects.
- Review dependencies.
- Verify build.
- Verify offline behavior.
- Verify data integrity.
- Verify clinical configuration status.
- Prepare deployment documentation.

Deliverable: Production-ready release candidate.

---

# 22. DEFINITION OF DONE

The project is complete only when:

- All seven modules are implemented.
- All navigation works.
- Multiple child profiles work.
- Growth records are persistent.
- Weight and height charts work.
- All three medication modules are implemented.
- Medication configurations are independently managed (create, verify, activate, retire).
- Unverified or non-ACTIVE medication configurations cannot calculate doses.
- Product concentration is stored once in the product record and snapshotted into configurations.
- Dose rule types (MG_PER_KG, WEIGHT_BAND, AGE_BAND, FIXED, PRESCRIBED_ONLY) are implemented and tested.
- The rounding policy, cumulative window, interval, administration count, weight freshness and clock integrity rules are implemented and tested.
- Safety validation works.
- Medication history is persistent.
- Historical snapshots are immutable.
- Backup and restore work.
- PDF reports work.
- PWA installation works.
- Offline application functionality works.
- Mobile layouts are verified.
- Accessibility tests are completed.
- Automated tests are executed.
- No unresolved critical or high-severity defects remain.
- Documentation is complete.
- Production build succeeds.

A medication module may be technically implemented but must remain disabled if its clinical rules have not passed verification.

---

# 23. FINAL QA RELEASE GATE

Before declaring the application ready, produce a final release report.

Required report structure:

## Application Information

- Application name.
- Version.
- Build number.
- Build timestamp.
- Git commit.

## Implementation Status

- Module.
- Implementation status.
- Test status.
- Outstanding issues.

## Test Summary

- Total tests.
- Passed tests.
- Failed tests.
- Skipped tests.
- Coverage.

## Security Assessment

- Vulnerabilities.
- Data protection findings.
- Backup/restore findings.
- CSP findings.

## Medication Safety Assessment

For each medication:

- Calculation engine status.
- Clinical configuration status.
- Source verification status.
- Safety validation status.
- Activation eligibility.

## Responsive Assessment

- Mobile.
- Tablet.
- Desktop.
- Browser compatibility.

## Release Decision

Choose one:

- APPROVED
- APPROVED WITH LIMITATIONS
- NOT APPROVED

Never issue APPROVED if critical defects remain or medication safety verification is incomplete.

Clearly identify disabled medication calculators.

---

# 24. CODING AGENT EXECUTION INSTRUCTIONS

Follow these instructions strictly.

1. Inspect the existing repository before changing anything.
2. Do not assume that existing files are disposable.
3. Create a development plan.
4. Implement the application in phases.
5. Write working code, not pseudocode.
6. Do not leave placeholder buttons.
7. Do not use fake persistent storage.
8. Do not fabricate medication dosage rules.
9. Do not use unverified clinical values.
10. Do not silently ignore errors.
11. Execute tests after each major phase.
12. Fix defects before moving to the next phase.
13. Maintain documentation as implementation progresses.
14. Record important design decisions.
15. Preserve all historical records during updates.
16. Do not claim tests passed unless they were executed.
17. Do not claim production readiness without release-gate evidence.

If a required clinical source or verification is unavailable:

- Document the missing information.
- Implement the configuration interface.
- Keep the relevant calculator disabled.
- Continue development of the remaining modules.

Do not stop the entire project because one medication configuration is pending verification.

## FINAL DELIVERY

Provide:

1. Complete source code.
2. Working responsive web application.
3. Installable PWA.
4. Local database implementation.
5. Three medication modules.
6. Growth tracking module.
7. Medication history.
8. PDF and JSON export.
9. Automated test suite.
10. QA report.
11. Deployment instructions.
12. User documentation.
13. Release readiness assessment.

The final objective is a dependable, maintainable and safety-conscious personal child growth and medication tracking application.

**Build a complete working product, not merely a visual prototype.**

---

# REVISION SUMMARY — 1.1

Changes from 1.0:

- 2.1: Clinical Configuration Management defined as a sub-module of Settings & Backup.
- 8.1: Calculator workflow expanded with product selection, rule resolution, weight requirements by rule type, eligibility-window checks and explicit rounding step.
- 8.2: Medication selection and product model rewritten. Product is the single source of concentration; card status badges; rule types per medication; BLOCK/WARN contraindications; cetirizine weight-based guard; band fallback prohibited.
- 9.2: Validation list expanded for configuration state, band resolution, weight freshness, cumulative window, interval and clock integrity.
- 9.3: Deterministic dose resolution and rounding policy added (floor to measurement increment; never round up; re-check after rounding).
- 9.4: Configuration schema rewritten with canonical ingredient enum, DoseRule union, productId reference with snapshot, cumulativeWindow, verification metadata, supersession links and configuration rules.
- 9.5: Verification, activation and configuration management workflow added (DRAFT → VERIFIED → ACTIVE → RETIRED), production seed constraint, transition rules and state-specific unavailability messages.
- 10.3: Timing, cumulative eligibility window, weight freshness, device clock integrity, historical immutability and correction rules added.
- 11.1: MedicationRecord extended with productId, weightMeasuredAt, unrounded values, doseRuleSnapshot, episodeId and correction links.
- 12.3: MedicationProduct updated with canonical enum, required measurementIncrementMl and single-source-of-truth rules.
- 12.4: Clinical configuration requirements aligned with the 9.4 schema.
- 16: AC-006 to AC-008 clarified; AC-025 to AC-049 added; synthetic fixture rule added.
- 17.1 / 17.2: Additional unit and dosage engine test categories.
- 20: DECISIONS.md added.
- 21: Phase 0 added; Phase 4 expanded with configuration management.
- 22: Definition of Done expanded.

Not changed in 1.1 (recommended for a future revision): i18n string catalog requirements, explicit PWA/storage persistence behavior on iOS, CSP header templates per host, encrypted backup algorithm, PDF library selection, concrete performance budgets, and removal or confirmation of "optional" items such as application lock, profile images, merge restore and WHO growth assessment.