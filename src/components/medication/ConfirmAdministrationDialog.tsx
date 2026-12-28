import { useState } from 'react';

import { recordAdministration } from '@/services/medication.service';
import type { MedicationRecord } from '@/types/domain';
import { getErrorMessage } from '@/utils/errors';
import { toDateTimeLocalValue } from '@/utils/format';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/i18n';

export interface ConfirmAdministrationDialogProps {
  record: MedicationRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (updated: MedicationRecord) => void;
}

export function ConfirmAdministrationDialog({
  record,
  open,
  onOpenChange,
  onDone,
}: ConfirmAdministrationDialogProps) {
  const { t } = useI18n();
  const [administeredAt, setAdministeredAt] = useState(() => toDateTimeLocalValue(new Date()));
  const [doseMg, setDoseMg] = useState(
    record?.calculatedDoseMg !== undefined ? String(record.calculatedDoseMg) : '',
  );
  const [volumeMl, setVolumeMl] = useState(
    record?.calculatedVolumeMl !== undefined ? String(record.calculatedVolumeMl) : '',
  );
  const [notes, setNotes] = useState(record?.notes ?? '');
  const [acknowledgeDifferent, setAcknowledgeDifferent] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!record) return null;

  const doseNumber = Number(doseMg);
  const volumeNumber = Number(volumeMl);
  const differs =
    Number.isFinite(doseNumber) &&
    Number.isFinite(volumeNumber) &&
    record.calculatedDoseMg !== undefined &&
    record.calculatedVolumeMl !== undefined &&
    (Math.abs(doseNumber - record.calculatedDoseMg) > 1e-6 ||
      Math.abs(volumeNumber - record.calculatedVolumeMl) > 1e-6);

  const submit = async () => {
    setError('');
    if (!administeredAt) {
      setError('Administration time is required.');
      return;
    }
    setSaving(true);
    try {
      const parsed = new Date(administeredAt);
      const updated = await recordAdministration(record.id, {
        administeredAt: parsed.toISOString(),
        administeredDoseMg: doseNumber,
        administeredVolumeMl: volumeNumber,
        notes,
        acknowledgeDifferentDose: acknowledgeDifferent,
      });
      onOpenChange(false);
      onDone(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('Confirm medication administered')}
      description={t('This is a separate confirmation. A saved calculation is never treated as administered automatically.')}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? t('Saving…') : t('Confirm administered')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}

        <Alert variant="info">
          {t('Calculated:')} <strong>{record.calculatedDoseMg ?? '—'} mg</strong> /{' '}
          <strong>{record.calculatedVolumeMl ?? '—'} ml</strong> of {record.productName}.
        </Alert>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="administered-at">{t('Time administered')}</Label>
          <Input
            id="administered-at"
            type="datetime-local"
            value={administeredAt}
            max={toDateTimeLocalValue(new Date())}
            onChange={(event) => setAdministeredAt(event.target.value)}
          />
          <p className="text-xs text-text-secondary">
            {t('Past times can be corrected here. Future times are rejected.')}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="administered-dose">{t('Actual administered dose (mg)')}</Label>
            <Input
              id="administered-dose"
              type="number"
              inputMode="decimal"
              step="0.01"
              value={doseMg}
              onChange={(event) => setDoseMg(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="administered-volume">{t('Actual administered volume (ml)')}</Label>
            <Input
              id="administered-volume"
              type="number"
              inputMode="decimal"
              step="0.01"
              value={volumeMl}
              onChange={(event) => setVolumeMl(event.target.value)}
            />
          </div>
        </div>

        {differs ? (
          <div className="flex flex-col gap-2 rounded-xl border border-warning/40 bg-warning-bg p-3">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={acknowledgeDifferent}
                onChange={(event) => setAcknowledgeDifferent(event.target.checked)}
              />
              <span>
                {t('I confirm the administered dose differs from the calculated value and I have recorded a reason in notes.')}
              </span>
            </label>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="administered-notes">
            {t('Notes')} {differs ? t('(a reason is required for a different dose)') : t('(optional)')}
          </Label>
          <Textarea
            id="administered-notes"
            rows={3}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
      </div>
    </Dialog>
  );
}
