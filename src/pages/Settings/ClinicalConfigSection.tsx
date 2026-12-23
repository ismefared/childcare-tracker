import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, History, Pencil, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';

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
import {
  FORMULATION_LABELS,
  MEDICATION_LABELS,
  type ClinicalMedicationConfig,
  type MedicationProduct,
} from '@/types/domain';
import { formatDisplayDate } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { formatDoseRule } from '@/utils/format';

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  action: () => Promise<void>;
}

export function ClinicalConfigSection() {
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

  return (
    <section id="clinical" className="scroll-mt-20">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-lg">Clinical configuration management</CardTitle>
              <CardDescription>
                Create medication products and versioned clinical rules, verify them against a
                reliable source, and activate them. The application ships with no ACTIVE
                configurations and never fabricates dosing values. DRAFT → VERIFIED → ACTIVE →
                RETIRED.
              </CardDescription>
            </div>
            <Button
              onClick={() => {
                setEditingProduct(undefined);
                setProductDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add product
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {error ? <Alert variant="danger">{error}</Alert> : null}

          {products.length === 0 ? (
            <Alert variant="info" title="No medication products yet">
              Add the exact product you use (brand, formulation, labelled concentration and
              measurement increment), then create a draft clinical configuration for that product.
              Medication calculators remain disabled until a configuration is verified and
              activated.
            </Alert>
          ) : (
            <div className="flex flex-col gap-4">
              {products.map((product) => {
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
                              onClick={() => setConfigDialog({ product })}
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                              New draft configuration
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
                              Archive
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
                                    <span className="font-medium">Version {config.version}</span>
                                    <ConfigStatusBadge status={config.status} />
                                  </div>
                                  <p className="mt-1 text-sm text-text-secondary">
                                    Rule: {formatDoseRule(config.doseRule)}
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
                                        Edit draft
                                      </Button>
                                      <Button
                                        size="sm"
                                        disabled={busy}
                                        onClick={() => setVerifyTarget(config)}
                                      >
                                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                        Verify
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
                                        Delete
                                      </Button>
                                    </>
                                  ) : null}

                                  {config.status === 'VERIFIED' ? (
                                    <>
                                      <Button
                                        size="sm"
                                        disabled={busy}
                                        onClick={() => setActivateTarget(config)}
                                      >
                                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                        Activate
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
                                        Return to draft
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
                                      Retire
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
                                      Duplicate as draft
                                    </Button>
                                  ) : null}

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setAuditTarget(config)}
                                  >
                                    <History className="h-4 w-4" aria-hidden="true" />
                                    History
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
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void executeConfirm()} disabled={busy}>
              {confirmState?.confirmLabel ?? 'Confirm'}
            </Button>
          </>
        }
      >
        {confirmError ? <Alert variant="danger">{confirmError}</Alert> : <p className="text-sm text-text-secondary">Confirm this action to continue.</p>}
      </Dialog>
    </section>
  );
}
