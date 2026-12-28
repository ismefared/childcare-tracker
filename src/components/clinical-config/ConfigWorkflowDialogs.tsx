import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldCheck } from 'lucide-react';

import { listAuditEvents } from '@/database/repositories/audit.repo';
import {
  activateConfig,
  verifyConfig,
} from '@/database/repositories/clinicalConfig.repo';
import type {
  AuditEvent,
  ClinicalMedicationConfig,
  VerificationMethod,
} from '@/types/domain';
import { formatDisplayDate, formatDisplayDateTime } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { formatDoseRule } from '@/utils/format';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ConfigStatusBadge } from '@/components/medication/StatusBadge';

function todayLocal(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export interface VerifyConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: ClinicalMedicationConfig;
  onDone: (config: ClinicalMedicationConfig) => void;
}

export function VerifyConfigDialog({
  open,
  onOpenChange,
  config,
  onDone,
}: VerifyConfigDialogProps) {
  const { t } = useI18n();
  const [verifiedBy, setVerifiedBy] = useState(config.verifiedBy ?? '');
  const [verifiedAt, setVerifiedAt] = useState(
    config.verifiedAt?.slice(0, 10) ?? todayLocal(),
  );
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod | ''>(
    config.verificationMethod ?? '',
  );
  const [clinicalReference, setClinicalReference] = useState(config.clinicalReference ?? '');
  const [referenceVersion, setReferenceVersion] = useState(config.referenceVersion ?? '');
  const [referenceNotes, setReferenceNotes] = useState(config.referenceNotes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!verificationMethod) {
      setError('Select a verification method.');
      return;
    }
    setBusy(true);
    try {
      const updated = await verifyConfig(config.id, {
        verifiedBy,
        verifiedAt,
        verificationMethod,
        clinicalReference,
        referenceVersion,
        referenceNotes,
      });
      onDone(updated);
      onOpenChange(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${t('Verify configuration')} v${config.version}`}
      description={t('Every value must be checked against a reliable source before this step.')}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? t('Saving…') : t('Mark as verified')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <Alert variant="warning">
          Do not mark this configuration verified unless you have checked the product formulation,
          concentration, age and weight ranges, dose rule, maximum limits, interval rules and
          contraindications against the named source.
        </Alert>
        {config.medicationId === 'CETIRIZINE' && config.doseRule.type === 'MG_PER_KG' ? (
          <Alert variant="warning">
            Cetirizine weight-based dosing requires verification method PROFESSIONAL_REVIEW and
            the allow-weight-based flag on the draft.
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="verify-by">{t('Verified by')}</Label>
            <Input
              id="verify-by"
              value={verifiedBy}
              onChange={(event) => setVerifiedBy(event.target.value)}
              placeholder={t('Name of parent, guardian or professional')}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="verify-at">{t('Verification date')}</Label>
            <Input
              id="verify-at"
              type="date"
              max={todayLocal()}
              value={verifiedAt}
              onChange={(event) => setVerifiedAt(event.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="verify-method">{t('Verification method')}</Label>
          <Select
            id="verify-method"
            value={verificationMethod}
            onChange={(event) =>
              setVerificationMethod(event.target.value as VerificationMethod | '')
            }
          >
            <option value="">{t('Select verification method…')}</option>
            <option value="LEAFLET_ATTESTATION">
              LEAFLET_ATTESTATION — checked against the product leaflet
            </option>
            <option value="PROFESSIONAL_REVIEW">
              PROFESSIONAL_REVIEW — reviewed by a pharmacist or doctor
            </option>
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="verify-reference">{t('Clinical reference')}</Label>
            <Input
              id="verify-reference"
              value={clinicalReference}
              onChange={(event) => setClinicalReference(event.target.value)}
              placeholder={t('Leaflet or reference title')}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="verify-reference-version">{t('Reference version / edition')}</Label>
            <Input
              id="verify-reference-version"
              value={referenceVersion}
              onChange={(event) => setReferenceVersion(event.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="verify-notes">{t('Reference notes (optional)')}</Label>
          <Textarea
            id="verify-notes"
            rows={2}
            value={referenceNotes}
            onChange={(event) => setReferenceNotes(event.target.value)}
          />
        </div>
      </div>
    </Dialog>
  );
}

export interface ActivateConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: ClinicalMedicationConfig;
  onDone: (config: ClinicalMedicationConfig) => void;
}

export function ActivateConfigDialog({
  open,
  onOpenChange,
  config,
  onDone,
}: ActivateConfigDialogProps) {
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      const updated = await activateConfig(config.id);
      onDone(updated);
      onOpenChange(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${t('Activate configuration')} v${config.version}?`}
      description={t('Activation enables dose calculation for this product.')}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {busy ? t('Activating…') : t('Activate configuration')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <Alert variant="warning">
          Activating this configuration retires the currently ACTIVE configuration for the same
          product. Historical medication records keep their original snapshots. Activation requires
          a maximum daily dose and at least one interval or administration limit.
        </Alert>

        <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-border p-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-text-secondary">{t('Product')}</dt>
            <dd className="font-medium">{config.productName}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Configuration version')}</dt>
            <dd className="font-medium">v{config.version}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Concentration snapshot')}</dt>
            <dd className="font-medium">
              {config.concentrationMg} mg / {config.concentrationVolumeMl} ml · increment{' '}
              {config.measurementIncrementMl} ml
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Dose rule')}</dt>
            <dd className="font-medium">{formatDoseRule(config.doseRule)}</dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Maximum single dose')}</dt>
            <dd className="font-medium">
              {config.maximumSingleDoseMg ?? '—'} mg · {config.maximumSingleDoseMgPerKg ?? '—'}{' '}
              mg/kg
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Maximum daily dose')}</dt>
            <dd className="font-medium">
              {config.maximumDailyDoseMg ?? '—'} mg · {config.maximumDailyDoseMgPerKg ?? '—'}{' '}
              mg/kg
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Cumulative window')}</dt>
            <dd className="font-medium">
              {config.cumulativeWindow === 'ROLLING_24H' ? 'Rolling 24 hours' : 'Calendar day'}
            </dd>
          </div>
          <div>
            <dt className="text-text-secondary">{t('Interval / administrations')}</dt>
            <dd className="font-medium">
              {config.minimumIntervalHours ?? '—'} h · {config.maximumAdministrationsPerDay ?? '—'} per
              window
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-text-secondary">{t('Verification')}</dt>
            <dd className="font-medium">
              {config.verifiedBy} · {config.verifiedAt} ·{' '}
              {config.verificationMethod === 'LEAFLET_ATTESTATION'
                ? 'Leaflet attestation'
                : 'Professional review'}{' '}
              · {config.clinicalReference} ({config.referenceVersion})
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-text-secondary">{t('Screening items')}</dt>
            <dd className="font-medium">
              {config.contraindications.length > 0
                ? config.contraindications
                    .map((item) => `${item.label} (${item.severity})`)
                    .join('; ')
                : 'None configured'}
            </dd>
          </div>
        </dl>
      </div>
    </Dialog>
  );
}

export interface ConfigAuditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: ClinicalMedicationConfig | null;
}

export function ConfigAuditDialog({ open, onOpenChange, config }: ConfigAuditDialogProps) {
  const { t } = useI18n();
  const events =
    useLiveQuery(
      () => (config ? listAuditEvents({ entityId: config.id }) : Promise.resolve([])),
      [config?.id],
      [] as AuditEvent[],
    ) ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={config ? `Audit history · v${config.version}` : 'Audit history'}
      description={config ? config.productName : undefined}
      size="lg"
    >
      <div className="flex flex-col gap-3">
        {config ? <ConfigStatusBadge status={config.status} /> : null}
        {events.length === 0 ? (
          <p className="text-sm text-text-secondary">{t('No audit events recorded.')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {events.map((event) => (
              <li key={event.id} className="rounded-xl border border-border p-3 text-xs">
                <p className="font-semibold text-text-primary">
                  {event.action} · {formatDisplayDateTime(event.timestamp)}
                </p>
                {event.previousValue !== undefined || event.newValue !== undefined ? (
                  <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-[11px] text-text-secondary">
                    {JSON.stringify(
                      { previous: event.previousValue, next: event.newValue },
                      null,
                      2,
                    )}
                  </pre>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {config?.verifiedAt ? (
          <p className="text-xs text-text-secondary">
            Verified {formatDisplayDate(config.verifiedAt.slice(0, 10))} by {config.verifiedBy}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
