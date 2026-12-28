/* eslint-disable react-hooks/set-state-in-effect -- editable form fields are synchronised when the async-loaded record arrives */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Ban, CheckCircle2, Clock, Pencil, Save } from 'lucide-react';

import { listAuditEvents } from '@/database/repositories/audit.repo';
import { listEpisodes } from '@/database/repositories/episodes.repo';
import { getMedicationRecord } from '@/database/repositories/medication.repo';
import {
  cancelRecord,
  correctRecord,
  markNotAdministered,
  updateRecordNotes,
} from '@/services/medication.service';
import type { AuditEvent, IllnessEpisode, MedicationRecord } from '@/types/domain';
import { MEDICATION_LABELS } from '@/types/domain';
import { formatDisplayDate, formatDisplayDateTime } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { toDateTimeLocalValue } from '@/utils/format';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n';
import { Textarea } from '@/components/ui/textarea';
import { MedicationRecordStatusBadge } from './StatusBadge';

export interface RecordDetailDialogProps {
  recordId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestAdminister: (record: MedicationRecord) => void;
}

export function RecordDetailDialog({
  recordId,
  open,
  onOpenChange,
  onRequestAdminister,
}: RecordDetailDialogProps) {
  const { t } = useI18n();
  const record = useLiveQuery(
    async () => {
      if (!recordId) return undefined;
      try {
        return await getMedicationRecord(recordId);
      } catch {
        return undefined;
      }
    },
    [recordId],
  );
  const audits =
    useLiveQuery(
      () => (recordId ? listAuditEvents({ entityId: recordId }) : Promise.resolve([])),
      [recordId],
      [] as AuditEvent[],
    ) ?? [];
  const episodes =
    useLiveQuery(
      () => (record?.childId ? listEpisodes(record.childId) : Promise.resolve([])),
      [record?.childId],
      [] as IllnessEpisode[],
    ) ?? [];

  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showCorrection, setShowCorrection] = useState(false);
  const [correctedAt, setCorrectedAt] = useState('');
  const [correctedDose, setCorrectedDose] = useState('');
  const [correctedVolume, setCorrectedVolume] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionNotes, setCorrectionNotes] = useState('');

  useEffect(() => {
    if (record) {
      setNotes(record.notes ?? '');
      setCorrectedAt(
        record.administeredAt ? toDateTimeLocalValue(new Date(record.administeredAt)) : '',
      );
      setCorrectedDose(
        record.administeredDoseMg !== undefined ? String(record.administeredDoseMg) : '',
      );
      setCorrectedVolume(
        record.administeredVolumeMl !== undefined ? String(record.administeredVolumeMl) : '',
      );
      setCorrectionReason('');
      setCorrectionNotes(record.notes ?? '');
      setShowCorrection(false);
      setError('');
    }
  }, [record]);

  const episode = episodes.find((item) => item.id === record?.episodeId);

  const saveNotes = async () => {
    if (!record) return;
    setError('');
    setBusy(true);
    try {
      await updateRecordNotes(record.id, notes);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const runStatusAction = async (action: 'not' | 'cancel') => {
    if (!record) return;
    setError('');
    setBusy(true);
    try {
      if (action === 'not') await markNotAdministered(record.id);
      else await cancelRecord(record.id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitCorrection = async () => {
    if (!record) return;
    setError('');
    setBusy(true);
    try {
      await correctRecord(record.id, {
        administeredAt: correctedAt ? new Date(correctedAt).toISOString() : undefined,
        administeredDoseMg: correctedDose.trim() === '' ? undefined : Number(correctedDose),
        administeredVolumeMl:
          correctedVolume.trim() === '' ? undefined : Number(correctedVolume),
        notes: correctionNotes,
        reason: correctionReason,
      });
      setShowCorrection(false);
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
      title={record ? `${t('Record details')} · ${t(MEDICATION_LABELS[record.medicationId])}` : t('Record details')}
      description={record ? record.productName : undefined}
      size="lg"
    >
      {!record ? (
        <p className="text-sm text-text-secondary">{t('Loading record…')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {error ? <Alert variant="danger">{error}</Alert> : null}

          <div className="flex flex-wrap items-center gap-2">
            <MedicationRecordStatusBadge status={record.status} />
            {record.supersededById ? (
              <span className="text-xs text-text-secondary">
                Superseded by correction {record.supersededById}
              </span>
            ) : null}
            {record.correctedFromId ? (
              <span className="text-xs text-text-secondary">
                Corrected from {record.correctedFromId}
              </span>
            ) : null}
          </div>

          <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-border p-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">{t('Active ingredient')}</dt>
              <dd className="font-medium">{MEDICATION_LABELS[record.activeIngredient]}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Product')}</dt>
              <dd className="font-medium">{record.productName}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Concentration snapshot')}</dt>
              <dd className="font-medium">
                {record.concentrationMg} mg / {record.concentrationVolumeMl} ml
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Clinical configuration')}</dt>
              <dd className="font-medium">
                {record.clinicalConfigVersion ? `Version ${record.clinicalConfigVersion}` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Calculated at')}</dt>
              <dd className="font-medium">{formatDisplayDateTime(record.calculatedAt)}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Calculated dose / volume')}</dt>
              <dd className="font-medium">
                {record.calculatedDoseMg ?? '—'} mg / {record.calculatedVolumeMl ?? '—'} ml
                {record.calculatedVolumeMlUnrounded !== undefined ? (
                  <span className="block text-xs text-text-secondary">
                    Unrounded: {record.calculatedDoseMgUnrounded ?? '—'} mg /{' '}
                    {record.calculatedVolumeMlUnrounded} ml
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Administered at')}</dt>
              <dd className="font-medium">
                {record.administeredAt ? formatDisplayDateTime(record.administeredAt) : 'Not administered'}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Administered dose / volume')}</dt>
              <dd className="font-medium">
                {record.administeredDoseMg !== undefined
                  ? `${record.administeredDoseMg} mg / ${record.administeredVolumeMl ?? '—'} ml`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Weight at calculation')}</dt>
              <dd className="font-medium">
                {record.weightKg !== undefined ? `${record.weightKg} kg` : 'Not required'}
                {record.weightMeasuredAt
                  ? ` · measured ${formatDisplayDate(record.weightMeasuredAt)}`
                  : ''}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{t('Age at calculation')}</dt>
              <dd className="font-medium">
                {record.ageMonths} months (exact age stored as {record.ageMonths.toFixed(2)})
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-text-secondary">{t('Illness episode')}</dt>
              <dd className="font-medium">
                {episode
                  ? `${formatDisplayDate(episode.startDate)}${
                      episode.endDate ? ` – ${formatDisplayDate(episode.endDate)}` : ' (ongoing)'
                    }`
                  : 'Not linked'}
              </dd>
            </div>
          </dl>

          {record.status === 'CALCULATED' && !record.supersededById ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => onRequestAdminister(record)} disabled={busy}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Confirm administered
              </Button>
              <Button variant="outline" onClick={() => void runStatusAction('not')} disabled={busy}>
                <Clock className="h-4 w-4" aria-hidden="true" />
                Mark not administered
              </Button>
              <Button variant="ghost" onClick={() => void runStatusAction('cancel')} disabled={busy}>
                <Ban className="h-4 w-4" aria-hidden="true" />
                Cancel record
              </Button>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
            <Label htmlFor="record-notes">{t('Notes')}</Label>
            <Textarea
              id="record-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <Button variant="outline" size="sm" onClick={() => void saveNotes()} disabled={busy}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {t('Save notes')}
            </Button>
            <p className="text-xs text-text-secondary">
              Notes can be edited with an audit trail. Dose, concentration and timestamp fields of
              an administered record are not edited in place.
            </p>
          </div>

          {!record.supersededById ? (
            <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{t('Correct this record')}</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCorrection((value) => !value)}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  {showCorrection ? 'Hide correction form' : 'Correct record'}
                </Button>
              </div>
              {showCorrection ? (
                <div className="flex flex-col gap-3">
                  <Alert variant="info">
                    A correction creates a new linked record and keeps this original record visible
                    in history with an audit trail. The original is no longer counted in dose
                    limits.
                  </Alert>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="correct-administered-at">{t('Administered at')}</Label>
                      <Input
                        id="correct-administered-at"
                        type="datetime-local"
                        value={correctedAt}
                        max={toDateTimeLocalValue(new Date())}
                        onChange={(event) => setCorrectedAt(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="correct-dose">{t('Administered dose (mg)')}</Label>
                      <Input
                        id="correct-dose"
                        type="number"
                        step="0.01"
                        value={correctedDose}
                        onChange={(event) => setCorrectedDose(event.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="correct-volume">{t('Administered volume (ml)')}</Label>
                      <Input
                        id="correct-volume"
                        type="number"
                        step="0.01"
                        value={correctedVolume}
                        onChange={(event) => setCorrectedVolume(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="correct-reason">{t('Correction reason (required)')}</Label>
                    <Input
                      id="correct-reason"
                      value={correctionReason}
                      onChange={(event) => setCorrectionReason(event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="correct-notes">{t('Notes')}</Label>
                    <Textarea
                      id="correct-notes"
                      rows={2}
                      value={correctionNotes}
                      onChange={(event) => setCorrectionNotes(event.target.value)}
                    />
                  </div>
                  <Button
                    onClick={() => void submitCorrection()}
                    disabled={busy}
                    className="self-start"
                  >
                    Save correction as new record
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <h3 className="mb-2 text-sm font-semibold">{t('Audit history for this record')}</h3>
            {audits.length === 0 ? (
              <p className="text-sm text-text-secondary">{t('No audit events recorded.')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {audits.map((event) => (
                  <li
                    key={event.id}
                    className="rounded-xl border border-border p-2.5 text-xs text-text-secondary"
                  >
                    <p className="font-medium text-text-primary">
                      {event.action} · {formatDisplayDateTime(event.timestamp)}
                    </p>
                    {event.previousValue !== undefined || event.newValue !== undefined ? (
                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-[11px]">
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
          </div>
        </div>
      )}
    </Dialog>
  );
}
