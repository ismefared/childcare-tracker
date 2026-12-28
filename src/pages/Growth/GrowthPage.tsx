import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Baby, Pencil, Plus, Ruler, Scale, Trash2, TrendingUp } from 'lucide-react';

import { deleteGrowth, listGrowthByChild } from '@/database/repositories/growth.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { ChartContainer } from '@/components/common/ChartContainer';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { FormField } from '@/components/common/FormField';
import { MetricCard } from '@/components/common/MetricCard';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionCard } from '@/components/common/SectionCard';
import { GrowthChart } from '@/components/growth/GrowthChart';
import { GrowthFormDialog } from '@/components/growth/GrowthFormDialog';
import { Alert } from '@/components/ui/alert';
import { Button, buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n';
import { computeBmi, heightChange, weightChange } from '@/services/growth.service';
import type { GrowthRecord } from '@/types/domain';
import { calculateAge, formatAge, formatDisplayDate } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';

function formatChange(value: number | undefined, unit: string, notEnough: string): string {
  if (value === undefined) return notEnough;
  const sign = value > 0 ? '+' : '';
  return `${sign}${value} ${unit}`;
}

export function GrowthPage() {
  const { t } = useI18n();
  const { selectedChild } = useSelectedChild();
  const childId = selectedChild?.id ?? '';
  const liveRecords = useLiveQuery(
    () => (childId ? listGrowthByChild(childId) : Promise.resolve([])),
    [childId],
  );
  const records = useMemo(() => liveRecords ?? [], [liveRecords]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GrowthRecord | undefined>();
  const [deletingRecord, setDeletingRecord] = useState<GrowthRecord | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(
    () =>
      records.filter((record) => {
        if (fromDate && record.measuredAt < fromDate) return false;
        if (toDate && record.measuredAt > toDate) return false;
        return true;
      }),
    [records, fromDate, toDate],
  );

  if (!selectedChild) {
    return (
      <div>
        <PageHeader
          eyebrow={t('Growth monitoring')}
          title={t('Growth tracking')}
          description={t('Record weight and height over time.')}
        />
        <EmptyState
          icon={<Baby className="h-7 w-7" aria-hidden="true" />}
          title={t('No child selected')}
          description={t('Create a child profile first, then add growth measurements here.')}
          action={
            <Link to="/children" className={buttonClasses()}>
              {t('Go to children')}
            </Link>
          }
        />
      </div>
    );
  }

  const latest = records[records.length - 1];
  const previous = records[records.length - 2];
  const bmi = latest ? computeBmi(latest.weightKg, latest.heightCm) : undefined;
  const weightData = filtered.map((record) => ({ date: record.measuredAt, value: record.weightKg }));
  const heightData = filtered
    .filter((record) => record.heightCm !== undefined)
    .map((record) => ({ date: record.measuredAt, value: record.heightCm as number }));

  const ageText = (() => {
    try {
      return formatAge(calculateAge(selectedChild.dateOfBirth, new Date()));
    } catch {
      return t('Age unavailable');
    }
  })();

  const openAdd = () => {
    setEditingRecord(undefined);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deletingRecord) return;
    setError('');
    try {
      await deleteGrowth(deletingRecord.id);
      setDeletingRecord(null);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('Growth monitoring')}
        title={t('Growth tracking')}
        description={`${selectedChild.name} · ${ageText}`}
        actions={
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('Add measurement')}
          </Button>
        }
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {records.length === 0 ? (
        <EmptyState
          icon={<Scale className="h-7 w-7" aria-hidden="true" />}
          title={t('No growth measurements yet')}
          description={t(
            'Add the first weight and height or length measurement. Every measurement is stored as a new historical record.',
          )}
          action={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('Add measurement')}
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label={t('Key health metrics')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label={t('Latest weight')}
              value={latest ? `${latest.weightKg} kg` : '—'}
              hint={latest ? `${t('Measured')} ${formatDisplayDate(latest.measuredAt)}` : undefined}
              icon={<Scale className="h-5 w-5" aria-hidden="true" />}
              tone="info"
            />
            <MetricCard
              label={t('Latest height / length')}
              value={latest?.heightCm !== undefined ? `${latest.heightCm} cm` : '—'}
              hint={latest?.heightCm !== undefined ? t('From latest measurement') : t('Not recorded yet')}
              icon={<Ruler className="h-5 w-5" aria-hidden="true" />}
              tone="success"
            />
            <MetricCard
              label={t('Weight change')}
              value={formatChange(weightChange(latest, previous), 'kg', t('Not enough data'))}
              hint={t('Compared with previous record')}
              icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
              tone="primary"
            />
            <MetricCard
              label={t('Height change')}
              value={formatChange(heightChange(latest, previous), 'cm', t('Not enough data'))}
              hint={t('Compared with previous record')}
              icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
              tone="warning"
            />
          </section>

          <div className="grid gap-5 lg:grid-cols-3">
            <SectionCard title={t('BMI (numerical only)')} description={t('BMI = weight (kg) / height (m)². Adult BMI classification is never applied to children.')}>
              <p className="text-3xl font-bold tracking-tight text-text-primary">
                {bmi !== undefined ? bmi : '—'}
              </p>
              {bmi === undefined ? (
                <p className="text-sm text-text-secondary">
                  {t('Add a height or length to the latest measurement to calculate BMI.')}
                </p>
              ) : (
                <p className="text-sm text-text-secondary">
                  {t('Numerical measurement only. No age- and sex-specific assessment reference is configured.')}
                </p>
              )}
            </SectionCard>
            <div className="lg:col-span-2">
              <Alert variant="info" title={t('Growth assessment reference data is not configured')}>
                {t('WHO growth standard reference data is not installed. Measurements are recorded and charted without percentile or z-score interpretation. The application will not silently classify measurements as normal or abnormal.')}
              </Alert>
            </div>
          </div>

          <SectionCard
            title={t('Filters')}
            description={t('Filter charts and measurement history by date.')}
            actions={
              fromDate || toDate ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                  }}
                >
                  {t('Clear filters')}
                </Button>
              ) : null
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
              <FormField label={t('From date')} htmlFor="growth-from">
                <Input
                  id="growth-from"
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                />
              </FormField>
              <FormField label={t('To date')} htmlFor="growth-to">
                <Input
                  id="growth-to"
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </FormField>
            </div>
          </SectionCard>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartContainer
              title={t('Weight over time')}
              description={t('Historical weight measurements in kilograms.')}
            >
              <GrowthChart
                title={t('Weight')}
                description={t('Weight in kilograms plotted by measurement date.')}
                unit="kg"
                data={weightData}
                color="var(--primary-600)"
              />
            </ChartContainer>
            <ChartContainer
              title={t('Height / length over time')}
              description={t('Historical height or length measurements in centimetres.')}
            >
              <GrowthChart
                title={t('Height / length')}
                description={t('Height or length in centimetres plotted by measurement date.')}
                unit="cm"
                data={heightData}
                color="var(--success)"
              />
            </ChartContainer>
          </div>

          <SectionCard
            title={t('Measurement history')}
            description={t('{{count}} record(s). Corrections keep an audit trail.', {
              count: filtered.length,
            })}
          >
            {filtered.length === 0 ? (
              <p className="text-sm text-text-secondary">{t('No records match these filters.')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {[...filtered].reverse().map((record) => (
                  <li
                    key={record.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{formatDisplayDate(record.measuredAt)}</p>
                        {record.id === latest?.id ? (
                          <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-dark dark:text-primary">
                            {t('Latest')}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-secondary">
                        <span className="inline-flex items-center gap-1.5">
                          <Scale className="h-4 w-4" aria-hidden="true" />
                          {record.weightKg} kg
                        </span>
                        {record.heightCm !== undefined ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Ruler className="h-4 w-4" aria-hidden="true" />
                            {record.heightCm} cm
                          </span>
                        ) : null}
                        <span>
                          {record.measurementType === 'RECUMBENT_LENGTH'
                            ? t('Recumbent length')
                            : t('Standing height')}
                        </span>
                      </p>
                      {record.notes ? (
                        <p className="mt-1 text-sm text-text-secondary">{record.notes}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingRecord(record);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        {t('Correct')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-danger hover:bg-danger-bg hover:text-danger"
                        onClick={() => setDeletingRecord(record)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {t('Delete')}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <div>
            <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              {t('Open medication calculator')}
            </Link>
          </div>
        </>
      )}

      {formOpen ? (
        <GrowthFormDialog
          open
          onOpenChange={setFormOpen}
          childId={selectedChild.id}
          record={editingRecord}
        />
      ) : null}

      <ConfirmationDialog
        open={Boolean(deletingRecord)}
        onOpenChange={(open) => {
          if (!open) setDeletingRecord(null);
        }}
        title={t('Delete measurement?')}
        description={t('This action cannot be undone. The deletion is recorded in the audit history.')}
        confirmLabel={t('Delete measurement')}
        tone="danger"
        onConfirm={() => void handleDelete()}
      >
        {deletingRecord ? (
          <p className="text-sm text-text-secondary">
            {formatDisplayDate(deletingRecord.measuredAt)} · {deletingRecord.weightKg} kg
            {deletingRecord.heightCm !== undefined ? ` · ${deletingRecord.heightCm} cm` : ''}
          </p>
        ) : null}
      </ConfirmationDialog>
    </div>
  );
}
