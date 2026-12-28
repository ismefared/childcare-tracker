import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function createChild(page: Page, name = 'Aisyah') {
  await page.goto('/children');
  await page.getByRole('button', { name: /add your first child|add child/i }).first().click();
  await page.getByLabel('Child name').fill(name);
  await page.getByLabel('Date of birth').fill('2024-01-15');
  await page.getByRole('button', { name: 'Save child' }).click();
  await expect(page.getByRole('heading', { name }).first()).toBeVisible();
}

async function addGrowth(page: Page, weight = '14', height = '95') {
  await page.goto('/growth');
  await page.getByRole('button', { name: /add measurement/i }).first().click();
  await page.getByLabel('Weight (kg)').fill(weight);
  await page.getByLabel(/Height \/ length/).fill(height);
  await page.getByRole('button', { name: 'Save measurement' }).click();
  await expect(page.getByText(`${weight} kg`).first()).toBeVisible();
}

async function configureParacetamol(page: Page) {
  await page.goto('/settings#clinical');

  await page.getByRole('button', { name: 'Add product' }).click();
  const productDialog = page.getByRole('dialog');
  await productDialog.getByLabel('Brand name (optional)').fill('Test Paracetamol');
  await productDialog.getByLabel('Concentration (mg per volume)').fill('120');
  await productDialog.getByLabel('Per volume (ml)').fill('5');
  await productDialog.getByLabel('Measurement increment (ml)').fill('0.25');
  await productDialog.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByText('Test Paracetamol (Paracetamol)').first()).toBeVisible();

  await page
    .getByRole('button', {
      name: 'New draft configuration for Test Paracetamol (Paracetamol)',
    })
    .click();
  const configDialog = page.getByRole('dialog');
  await configDialog.getByLabel('Rule type').selectOption('MG_PER_KG');
  await configDialog.getByLabel('Dose (mg per kg)').fill('10');
  await configDialog.getByLabel('Maximum single dose (mg)').fill('500');
  await configDialog.getByLabel('Maximum daily dose (mg)').fill('2000');
  await configDialog.getByLabel('Minimum interval (hours)').fill('6');
  await configDialog.getByLabel('Maximum administrations per window').fill('4');
  await configDialog.getByLabel('Clinical reference').fill('Synthetic e2e reference');
  await configDialog.getByLabel('Reference version / edition').fill('test-1');
  await configDialog.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft — not verified').first()).toBeVisible();

  await page
    .getByRole('button', {
      name: 'Verify configuration v1.0.0 for Test Paracetamol (Paracetamol)',
    })
    .click();
  const verifyDialog = page.getByRole('dialog');
  await verifyDialog.getByLabel('Verified by').fill('E2E Tester');
  await verifyDialog.getByLabel('Verification method').selectOption('LEAFLET_ATTESTATION');
  await verifyDialog.getByLabel('Clinical reference').fill('Synthetic e2e reference');
  await verifyDialog.getByLabel('Reference version / edition').fill('test-1');
  await verifyDialog.getByRole('button', { name: 'Mark as verified' }).click();
  await expect(page.getByText('Verified — not active').first()).toBeVisible();

  await page
    .getByRole('button', {
      name: 'Activate configuration v1.0.0 for Test Paracetamol (Paracetamol)',
    })
    .click();
  const activateDialog = page.getByRole('dialog');
  await activateDialog.getByRole('button', { name: 'Activate configuration' }).click();
  await expect(page.getByText('Active', { exact: true }).first()).toBeVisible();
}

test('dashboard empty state and child creation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText('No child profiles yet')).toBeVisible();
  // No fake child records: the header has no child selector.
  await expect(page.getByLabel('Selected child')).toHaveCount(0);

  await page.getByRole('link', { name: /add a child profile/i }).click();
  await page.getByRole('button', { name: /add your first child/i }).click();
  await page.getByLabel('Child name').fill('Aisyah');
  await page.getByLabel('Date of birth').fill('2024-01-15');
  await page.getByRole('button', { name: 'Save child' }).click();
  await expect(page.getByRole('heading', { name: 'Aisyah' }).first()).toBeVisible();

  await page.goto('/');
  await expect(page.getByText('No child profiles yet')).toHaveCount(0);
  await expect(page.locator('main').getByText(/Aisyah/).first()).toBeVisible();
});

test('growth measurement, chart data table and BMI', async ({ page }) => {
  await createChild(page);
  await addGrowth(page);

  await expect(page.getByText(/14 kg/).first()).toBeVisible();
  await expect(page.getByText(/95 cm/).first()).toBeVisible();
  await expect(page.getByText('Growth assessment reference data is not configured')).toBeVisible();
  await expect(page.getByText('BMI (numerical only)')).toBeVisible();
  await page.getByText('View data table').first().click();
  await expect(page.getByRole('table').first()).toBeVisible();
});

test('full clinical configuration, calculation and administration workflow', async ({ page }) => {
  await createChild(page, 'Workflow Child');
  await addGrowth(page, '14', '95');
  await configureParacetamol(page);

  await page.goto('/medication');
  await expect(page.getByText('Available', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: /Test Paracetamol/ }).click();

  await page.getByRole('button', { name: 'Calculate dose' }).click();
  await expect(page.getByText('Calculated result')).toBeVisible();
  await expect(page.getByText('138 mg')).toBeVisible();
  await expect(page.getByText('5.75 ml')).toBeVisible();

  await page.getByRole('button', { name: /save calculation/i }).click();
  await expect(page.getByText('Saved record')).toBeVisible();

  await page.getByRole('button', { name: 'Confirm administered' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Confirm administered' }).click();
  await expect(page.getByText('Administration confirmed')).toBeVisible();

  await page.goto('/history');
  await expect(page.getByText('Administered', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Test Paracetamol/).first()).toBeVisible();
});

test('history filters, backup download and dark mode', async ({ page }) => {
  await createChild(page, 'Backup Child');
  await addGrowth(page, '12.5');

  await page.goto('/settings');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /export json backup/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^childcare-backup-\d{8}\.json$/);

  await page.getByRole('button', { name: 'Toggle colour theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.goto('/children');
  await page.getByRole('button', { name: 'Add child' }).click();
  await page.getByLabel('Child name').fill('Second Child');
  await page.getByLabel('Date of birth').fill('2025-06-01');
  await page.getByRole('button', { name: 'Save child' }).click();
  await expect(page.getByRole('heading', { name: 'Second Child' }).first()).toBeVisible();

  await page.goto('/history');
  await page.getByLabel('Child', { exact: true }).selectOption({ label: 'Second Child' });
  await expect(page.getByText('No medication records yet')).toBeVisible();
  await page.getByLabel('Child', { exact: true }).selectOption({ label: 'Backup Child' });
  await expect(page.getByText('No medication records yet')).toBeVisible();
});

test('mobile layout has no horizontal overflow on core pages', async ({ page }) => {
  await createChild(page, 'Mobile Child');
  for (const path of ['/', '/children', '/growth', '/medication', '/history', '/settings', '/reports']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
  }
});

test('accessibility scan on dashboard and settings', async ({ page }) => {
  await page.goto('/');
  const dashboardResults = await new AxeBuilder({ page }).analyze();
  const seriousDashboard = dashboardResults.violations.filter((violation) =>
    ['critical', 'serious'].includes(violation.impact ?? ''),
  );
  expect(seriousDashboard, JSON.stringify(seriousDashboard, null, 2)).toEqual([]);

  await page.goto('/settings');
  const settingsResults = await new AxeBuilder({ page }).analyze();
  const seriousSettings = settingsResults.violations.filter((violation) =>
    ['critical', 'serious'].includes(violation.impact ?? ''),
  );
  expect(seriousSettings, JSON.stringify(seriousSettings, null, 2)).toEqual([]);
});

test('offline shell serves the application after initial cache', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await context.setOffline(false);
});

test('imports a product catalogue JSON as products and DRAFT configurations only', async ({ page }) => {
  await page.goto('/settings');
  const catalogue = {
    format: 'childcare-product-catalogue',
    version: 1,
    notes: 'Synthetic e2e catalogue',
    products: [
      {
        medicationId: 'PARACETAMOL',
        brandName: 'Catalogue Paracetamol',
        registrationNumber: 'MAL_SYNTHETIC_E2E',
        formulation: 'ORAL_SUSPENSION',
        concentrationMg: 120,
        concentrationVolumeMl: 5,
        measurementIncrementMl: 0.25,
      },
    ],
    draftConfigs: [
      {
        productIndex: 0,
        doseRule: { type: 'FIXED', doseMg: 5 },
        maximumSingleDoseMg: 10,
        maximumDailyDoseMg: 20,
        cumulativeWindow: 'ROLLING_24H',
        minimumIntervalHours: 6,
        maximumAdministrationsPerDay: 2,
        contraindications: [],
        clinicalReference: 'Synthetic e2e catalogue source',
        referenceVersion: 'test-1',
      },
    ],
  };
  await page.getByLabel('Select product catalogue file').setInputFiles({
    name: 'catalogue.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(catalogue)),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Draft configurations')).toBeVisible();
  await dialog.getByRole('button', { name: 'Import products and drafts' }).click();
  await expect(page.getByText('Catalogue import complete')).toBeVisible();
  await expect(page.getByText('Catalogue Paracetamol (Paracetamol)').first()).toBeVisible();
  await expect(page.getByText('KKM MAL_SYNTHETIC_E2E').first()).toBeVisible();
  await expect(page.getByText('Draft — not verified').first()).toBeVisible();
  await expect(page.getByText('Active', { exact: true })).toHaveCount(0);
});

test('bundled Malaysian catalogue imports automatically on first run', async ({ page }) => {
  await page.goto('/settings');
  await expect(
    page.getByText('Acetamol Syrup 120mg/5ml (Paracetamol)').first(),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('No medication products yet')).toHaveCount(0);

  await page.getByLabel('Search products').fill('ZYRTEC');
  await expect(page.getByText('ZYRTEC 1MG/ML ORAL SOLUTION (Cetirizine)').first()).toBeVisible();
  await expect(page.getByText('KKM MAL20000739ARZ').first()).toBeVisible();

  // The seeded catalogue ships one curated DRAFT configuration (Panadol) and nothing active.
  await page.getByLabel('Search products').fill('Panadol Children Suspension 250');
  await expect(
    page.getByText('Panadol Children Suspension 250mg/5ml (Paracetamol)').first(),
  ).toBeVisible();
  await expect(page.getByText('Draft — not verified')).toHaveCount(1);
  await expect(
    page.getByRole('button', {
      name: 'Verify configuration v1.0.0 for Panadol Children Suspension 250mg/5ml (Paracetamol)',
    }),
  ).toBeVisible();
  await expect(page.getByText('Active', { exact: true })).toHaveCount(0);
});

test('language and theme preferences switch and persist across reloads', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await page.getByRole('button', { name: 'Toggle colour theme' }).click();
  await expect.poll(() =>
    page.evaluate(() => document.documentElement.classList.contains('dark')),
  ).toBe(true);

  await page.getByLabel('Select language').selectOption('ms');
  await expect(page.getByRole('heading', { name: 'Papan Pemuka' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('ms');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Papan Pemuka' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);
  await expect(page.getByLabel('Pilih bahasa')).toHaveValue('ms');

  const darkResults = await new AxeBuilder({ page }).analyze();
  const seriousDark = darkResults.violations.filter((violation) =>
    ['critical', 'serious'].includes(violation.impact ?? ''),
  );
  expect(seriousDark, JSON.stringify(seriousDark, null, 2)).toEqual([]);
});


test('uploads a child profile photo and shows it across the app', async ({ page }) => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lw5D7wAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.goto('/children');
  await page.getByRole('button', { name: 'Add your first child' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Child name').fill('Photo Child');
  await dialog.getByLabel('Date of birth').fill('2024-01-15');
  await dialog.getByLabel('Upload child photo').setInputFiles({
    name: 'child.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(dialog.locator('img[src^="data:image/jpeg;base64,"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save child' }).click();
  await expect(page.getByRole('heading', { name: 'Photo Child' }).first()).toBeVisible();
  await expect(page.locator('img[src^="data:image/jpeg;base64,"]').first()).toBeVisible();

  await page.goto('/');
  await expect(page.locator('main img[src^="data:image/jpeg;base64,"]').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('main img[src^="data:image/jpeg;base64,"]').first()).toBeVisible();

  // Removing the photo falls back to the initial avatar.
  await page.goto('/children');
  await page.getByRole('button', { name: 'Edit' }).click();
  const editDialog = page.getByRole('dialog');
  await editDialog.getByRole('button', { name: 'Remove photo' }).click();
  await editDialog.getByRole('button', { name: 'Save child' }).click();
  await expect(page.locator('img[src^="data:image/jpeg;base64,"]')).toHaveCount(0);
});
