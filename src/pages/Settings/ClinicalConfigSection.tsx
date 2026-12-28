import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  Download,
  History,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';

import {
  deleteDraftConfig,
  duplicateConfig,
  listClinicalConfigs,
  revertToDraft,
  retireConfig,
} from '@/database/repositories/clinicalConfig.repo';
import {
  archiveProduct,
  listProducts,
  productDisplayName,
} from '@/database/repositories/products.repo';
import { ConfigFormDialog } from '@/components/clinical-config/ConfigFormDialog';
import { ProductFormDialog } from '@/components/clinical-config/ProductFormDialog';
import {
  ActivateConfigDialog,
  ConfigAuditDialog,
  VerifyConfigDialog,
} from '@/components/clinical-config/ConfigWorkflowDialogs';
import { ConfigStatusBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  FORMULATION_LABELS,
  MEDICATION_LABELS,
  type ClinicalMedicationConfig,
  type MedicationProduct,
} from '@/types/domain';
import { formatDisplayDate } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import {
  catalogueTemplate,
  importCatalogue,
  parseCatalogueText,
  type CataloguePreview,
} from '@/services/catalogue.service';
import { importBundledCatalogue } from '@/services/bundledCatalogue.service';
import { downloadTextFile, formatDoseRule } from '@/utils/format';
import { useI18n } from '@/i18n';

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  action: () => Promise<void>;
}

export function ClinicalConfigSection() {
  const { t } = useI18n();
  const products =
    useLiveQuery(() => listProducts(true), [], [] as MedicationProduct[]) ?? [];
  const configs =
    useLiveQuery(() => listClinicalConfigs(), [], [] as ClinicalMedicationConfig[]) ?? [];

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<MedicationProduct | undefined>();
  const [configDialog, setConfigDialog] = useState<{
    product: MedicationProduct;
    existing?: ClinicalMedicationConfig;
  } | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<ClinicalMedicationConfig | null>(null);
  const [activateTarget, setActivateTarget] = useState<ClinicalMedicationConfig | null>(null);
  const [auditTarget, setAuditTarget] = useState<ClinicalMedicationConfig | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmError, setConfirmError] = useState('');
  const catalogueInputRef = useRef<HTMLInputElement>(null);
  const [cataloguePreview, setCataloguePreview] = useState<CataloguePreview | null>(null);
  const [catalogueError, setCatalogueError] = useState('');
  const [catalogueMessage, setCatalogueMessage] = useState('');
  const [catalogueErrors, setCatalogueErrors] = useState<string[]>([]);
  const [catalogueBusy, setCatalogueBusy] = useState(false);
  const [productQuery, setProductQuery] = useState('');

  const handleCatalogueFile = async (file: File | undefined) => {
    setCatalogueError('');
    setCatalogueMessage('');
    setCatalogueErrors([]);
    if (!file) return;
    setCatalogueBusy(true);
    try {
      const text = await file.text();
      setCataloguePreview(parseCatalogueText(text));
    } catch (err) {
      setCatalogueError(getErrorMessage(err));
    } finally {
      setCatalogueBusy(false);
      if (catalogueInputRef.current) catalogueInputRef.current.value = '';
    }
  };

  const handleBundledImport = async () => {
    setCatalogueError('');
    setCatalogueMessage('');
    setCatalogueErrors([]);
    setCatalogueBusy(true);
    try {
      const result = await importBundledCatalogue();
      setCatalogueErrors(result.errors);
      setCatalogueMessage(
        `Bundled Malaysian catalogue: imported ${result.productsCreated} product(s) and ${result.draftConfigsCreated} DRAFT configuration(s). Skipped ${result.productsSkipped} existing product(s) and ${result.draftConfigsSkipped} existing draft(s). No configuration is ACTIVE; verify and activate drafts and create configurations from each product leaflet.`,
      );
    } catch (err) {
      setCatalogueError(getErrorMessage(err));
    } finally {
      setCatalogueBusy(false);
    }
  };

  const confirmCatalogueImport = async () => {
    if (!cataloguePreview) return;
    setCatalogueError('');
    setCatalogueBusy(true);
    try {
      const result = await importCatalogue(cataloguePreview.catalogue);
      setCataloguePreview(null);
      setCatalogueErrors(result.errors);
      setCatalogueMessage(
        `Imported ${result.productsCreated} product(s) and ${result.draftConfigsCreated} DRAFT configuration(s). Skipped ${result.productsSkipped} existing product(s) and ${result.draftConfigsSkipped} existing draft(s). No configuration is ACTIVE; verify and activate each draft before calculation.`,
      );
    } catch (err) {
      setCatalogueError(getErrorMessage(err));
    } finally {
      setCatalogueBusy(false);
    }
  };

  const runSimpleAction = async (action: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setConfirmError('');
    setBusy(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (err) {
      setConfirmError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const normalizedQuery = productQuery.trim().toLowerCase();
  const visibleProducts = normalizedQuery
    ? products.filter((product) =>
        [
          productDisplayName(product),
          product.brandName ?? '',
          product.registrationNumber ?? '',
          MEDICATION_LABELS[product.medicationId],
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery),
      )
    : products;

  return (
    <section id="clinical" className="scroll-mt-20">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-lg">{t('Clinical configuration management')}</CardTitle>
              <CardDescription>
                Create medication products and versioned clinical rules, verify them against a
                reliable source, and activate them. The application ships with no ACTIVE
                configurations and never fabricates dosing values. DRAFT → VERIFIED → ACTIVE →
                RETIRED.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={catalogueBusy}
                onClick={() => void handleBundledImport()}
              >
                <Package className="h-4 w-4" aria-hidden="true" />
                {t('Bundled catalogue')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadTextFile(
                    'childcare-catalogue-template.json',
                    catalogueTemplate(),
                    'application/json',
                  )
                }
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('Catalogue template')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={catalogueBusy}
                onClick={() => catalogueInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {t('Import catalogue')}
              </Button>
              <input
                ref={catalogueInputRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                aria-label={t('Select product catalogue file')}
                onChange={(event) => void handleCatalogueFile(event.target.files?.[0])}
              />
              <Button
                onClick={() => {
                  setEditingProduct(undefined);
                  setProductDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('Add product')}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {error ? <Alert variant="danger">{error}</Alert> : null}
          {catalogueError ? <Alert variant="danger">{catalogueError}</Alert> : null}
          {catalogueMessage ? (
            <Alert variant="success" title={t('Catalogue import complete')}>
              {catalogueMessage}
            </Alert>
          ) : null}
          {catalogueErrors.length > 0 ? (
            <Alert variant="warning" title="Some catalogue entries were skipped">
              <ul className="list-disc pl-4">
                {catalogueErrors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </Alert>
          ) : null}

          {products.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="product-search">{t('Search products')}</Label>
              <Input
                id="product-search"
                type="search"
                value={productQuery}
                onChange={(event) => setProductQuery(event.target.value)}
                placeholder={t('Search brand, KKM number or medication')}
              />
            </div>
          ) : null}

          {products.length === 0 ? (
            <Alert variant="info" title={t('No medication products yet')}>
              {t('Add the exact product you use (brand, formulation, labelled concentration and measurement increment), then create a draft clinical configuration for that product. Medication calculators remain disabled until a configuration is verified and activated.')}
            </Alert>
          ) : (
            <div className="flex flex-col gap-4">
              {visibleProducts.length === 0 ? (
                <p className="text-sm text-text-secondary">No products match this search.</p>
              ) : null}
              {visibleProducts.map((product) => {
                const productConfigs = configs
                  .filter((config) => config.productId === product.id)
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
                return (
                  <div
                    key={product.id}
                    className="rounded-2xl border border-border p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">
                            {productDisplayName(product)}
                          </h3>
                          <Badge variant="primary">
                            {MEDICATION_LABELS[product.medicationId]}
                          </Badge>
                          {product.archived ? <Badge variant="neutral">Archived</Badge> : null}
                        </div>
                        <p className="mt-1 text-sm text-text-secondary">
                          {FORMULATION_LABELS[product.formulation]} · {product.concentrationMg} mg /{' '}
                          {product.concentrationVolumeMl} ml · increment{' '}
                          {product.measurementIncrementMl} ml
                          {product.registrationNumber
                            ? ` · KKM ${product.registrationNumber}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setEditingProduct(product);
                            setProductDialogOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          Edit
                        </Button>
                        {!product.archived ? (
                          <>
                            <Button
                              size="sm"
                              disabled={busy}
                              aria-label={`New draft configuration for ${productDisplayName(product)}`}
                              onClick={() => setConfigDialog({ product })}
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                              {t('New draft configuration')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void runSimpleAction(async () => {
                                  await archiveProduct(product.id);
                                })
                              }
                            >
                              <Archive className="h-4 w-4" aria-hidden="true" />
                              {t('Archive')}
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {product.archived ? (
                      <p className="mt-2 text-xs text-text-secondary">
                        Archived products cannot receive new configurations. Existing configurations
                        and historical records are retained.
                      </p>
                    ) : null}

                    <div className="mt-3">
                      {productConfigs.length === 0 ? (
                        <p className="text-sm text-text-secondary">
                          No configurations for this product yet.
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {productConfigs.map((config) => (
                            <li
                              key={config.id}
                              className="flex flex-col gap-2 rounded-xl border border-border p-3"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium">{t('Version')} {config.version}</span>
                                    <ConfigStatusBadge status={config.status} />
                                  </div>
                                  <p className="mt-1 text-sm text-text-secondary">
                                    {t('Rule:')} {formatDoseRule(config.doseRule)}
                                  </p>
                                  <p className="text-xs text-text-secondary">
                                    Created {formatDisplayDate(config.createdAt.slice(0, 10))}
                                    {config.verifiedBy
                                      ? ` · Verified by ${config.verifiedBy} (${config.verifiedAt ?? 'date not set'})`
                                      : ''}
                                    {config.supersedesId ? ' · Supersedes an earlier version' : ''}
                                  </p>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  {config.status === 'DRAFT' ? (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={busy}
                                        onClick={() =>
                                          setConfigDialog({ product, existing: config })
                                        }
                                      >
                                        <Pencil className="h-4 w-4" aria-hidden="true" />
                                        {t('Edit draft')}
                                      </Button>
                                      <Button
                                        size="sm"
                                        disabled={busy}
                                        aria-label={`Verify configuration v${config.version} for ${productDisplayName(product)}`}
                                        onClick={() => setVerifyTarget(config)}
                                      >
                                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                        {t('Verify')}
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-danger"
                                        disabled={busy}
                                        onClick={() =>
                                          setConfirmState({
                                            title: `Delete draft v${config.version}?`,
                                            description:
                                              'Only DRAFT configurations can be deleted. This cannot be undone.',
                                            confirmLabel: 'Delete draft',
                                            action: async () => {
                                              await deleteDraftConfig(config.id);
                                            },
                                          })
                                        }
                                      >
                                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                                        {t('Delete')}
                                      </Button>
                                    </>
                                  ) : null}

                                  {config.status === 'VERIFIED' ? (
                                    <>
                                      <Button
                                        size="sm"
                                        disabled={busy}
                                        aria-label={`Activate configuration v${config.version} for ${productDisplayName(product)}`}
                                        onClick={() => setActivateTarget(config)}
                                      >
                                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                        {t('Activate')}
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={busy}
                                        onClick={() =>
                                          void runSimpleAction(async () => {
                                            await revertToDraft(config.id);
                                          })
                                        }
                                      >
                                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                        {t('Return to draft')}
                                      </Button>
                                    </>
                                  ) : null}

                                  {config.status === 'ACTIVE' ? (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={busy}
                                      onClick={() =>
                                        setConfirmState({
                                          title: `Retire configuration v${config.version}?`,
                                          description:
                                            'Retiring disables the calculator for this product. Historical medication records remain unchanged.',
                                          confirmLabel: 'Retire configuration',
                                          action: async () => {
                                            await retireConfig(config.id);
                                          },
                                        })
                                      }
                                    >
                                      {t('Retire')}
                                    </Button>
                                  ) : null}

                                  {config.status !== 'DRAFT' ? (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={busy}
                                      onClick={() =>
                                        void runSimpleAction(async () => {
                                          await duplicateConfig(config.id);
                                        })
                                      }
                                    >
                                      <Plus className="h-4 w-4" aria-hidden="true" />
                                      {t('Duplicate as draft')}
                                    </Button>
                                  ) : null}

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setAuditTarget(config)}
                                  >
                                    <History className="h-4 w-4" aria-hidden="true" />
                                    {t('History')}
                                  </Button>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {productDialogOpen ? (
        <ProductFormDialog
          open
          onOpenChange={(open) => {
            setProductDialogOpen(open);
            if (!open) setEditingProduct(undefined);
          }}
          product={editingProduct}
        />
      ) : null}

      {configDialog ? (
        <ConfigFormDialog
          open={Boolean(configDialog)}
          onOpenChange={(open) => {
            if (!open) setConfigDialog(null);
          }}
          product={configDialog.product}
          existing={configDialog.existing}
          onSaved={() => setConfigDialog(null)}
        />
      ) : null}

      {verifyTarget ? (
        <VerifyConfigDialog
          open={Boolean(verifyTarget)}
          onOpenChange={(open) => {
            if (!open) setVerifyTarget(null);
          }}
          config={verifyTarget}
          onDone={() => setVerifyTarget(null)}
        />
      ) : null}

      {activateTarget ? (
        <ActivateConfigDialog
          open={Boolean(activateTarget)}
          onOpenChange={(open) => {
            if (!open) setActivateTarget(null);
          }}
          config={activateTarget}
          onDone={() => setActivateTarget(null)}
        />
      ) : null}

      <ConfigAuditDialog
        open={Boolean(auditTarget)}
        onOpenChange={(open) => {
          if (!open) setAuditTarget(null);
        }}
        config={auditTarget}
      />

      <Dialog
        open={Boolean(cataloguePreview)}
        onOpenChange={(open) => {
          if (!open) setCataloguePreview(null);
        }}
        title={t('Import product catalogue')}
        description="Review the catalogue before importing. Products are created or matched; configurations are always imported as DRAFT."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCataloguePreview(null)} disabled={catalogueBusy}>
              Cancel
            </Button>
            <Button onClick={() => void confirmCatalogueImport()} disabled={catalogueBusy}>
              {catalogueBusy ? t('Importing…') : t('Import products and drafts')}
            </Button>
          </>
        }
      >
        {cataloguePreview ? (
          <div className="flex flex-col gap-3">
            <Alert variant="warning" title="DRAFT only">
              Every configuration in the catalogue is imported with status DRAFT. It cannot
              calculate doses until you verify and activate it. Nothing is activated automatically.
            </Alert>
            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border p-3 text-sm">
              <div>
                <dt className="text-text-secondary">{t('Products')}</dt>
                <dd className="font-semibold">{cataloguePreview.summary.products}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">{t('Draft configurations')}</dt>
                <dd className="font-semibold">{cataloguePreview.summary.draftConfigs}</dd>
              </div>
            </dl>
            {cataloguePreview.catalogue.notes ? (
              <p className="text-sm text-text-secondary">{cataloguePreview.catalogue.notes}</p>
            ) : null}
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {cataloguePreview.catalogue.products.map((item, index) => (
                <li key={index}>
                  {item.brandName?.trim() || '(no brand name)'} —{' '}
                  {MEDICATION_LABELS[item.medicationId]} · {item.concentrationMg} mg /{' '}
                  {item.concentrationVolumeMl} ml · increment {item.measurementIncrementMl} ml
                  {item.registrationNumber ? ` · KKM ${item.registrationNumber}` : ''}
                </li>
              ))}
            </ul>
            <p className="text-xs text-text-secondary">
              Products already present with the same KKM registration number or identical label
              details are skipped and reused.
            </p>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmState(null);
            setConfirmError('');
          }
        }}
        title={confirmState?.title ?? ''}
        description={confirmState?.description}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmState(null)}>
              {t('Cancel')}
            </Button>
            <Button variant="danger" onClick={() => void executeConfirm()} disabled={busy}>
              {confirmState?.confirmLabel ? t(confirmState.confirmLabel) : t('Confirm')}
            </Button>
          </>
        }
      >
        {confirmError ? <Alert variant="danger">{confirmError}</Alert> : <p className="text-sm text-text-secondary">{t('Confirm this action to continue.')}</p>}
      </Dialog>
    </section>
  );
}
