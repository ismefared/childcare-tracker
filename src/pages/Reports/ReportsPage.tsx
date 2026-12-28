import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarRange, FileDown, FileText, Printer, UserRound } from 'lucide-react';

import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionCard } from '@/components/common/SectionCard';
import { Alert } from '@/components/ui/alert';
import { Button, buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n';
import { downloadReport, type ReportType } from '@/services/report.service';
import type { GrowthRecord, MedicationRecord } from '@/types/domain';
import { formatDisplayDate } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';

export function ReportsPage() {
  const { t } = useI18n();
  const { selectedChild } = useSelectedChild();
  const childId = selectedChild?.id ?? '';
  const growth =
    useLiveQuery(
      () => (childId ? listGrowthByChild(childId) : Promise.resolve([])),
      [childId],
      [] as GrowthRecord[],
    ) ?? [];
  const medications =
    useLiveQuery(
      () => (childId ? listMedicationRecords({ childId }) : Promise.resolve([])),
      [childId],
      [] as MedicationRecord[],
    ) ?? [];
  const [type, setType] = useState<ReportType>('profile');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  if (!selectedChild) {
    return (
      <div>
        <PageHeader
          eyebrow={t('Reporting centre')}
          title={t('Reports & data export')}
          description={t('Generate downloadable PDF reports.')}
        />
        <EmptyState
          icon={<FileText className="h-7 w-7" aria-hidden="true" />}
          title={t('No child selected')}
          description={t('Create and select a child profile to generate a report.')}
          action={
            <Link to="/children" className={buttonClasses()}>
              {t('Go to children')}
            </Link>
          }
        />
      </div>
    );
  }

  const generate = () => {
    setError('');
    if (fromDate && toDate && fromDate > toDate) {
      setError(t('The start date must not be after the end date.'));
      return;
    }
    try {
      const filename = downloadReport({
        type,
        child: selectedChild,
        growthRecords: growth,
        medicationRecords: medications,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setStatus(t('PDF generated: {{filename}}', { filename }));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const reportOptions: { value: ReportType; label: string; description: string }[] = [
    {
      value: 'profile',
      label: t('Child profile report'),
      description: t('Profile details, allergies, conditions and latest records.'),
    },
    {
      value: 'growth',
      label: t('Growth history report'),
      description: t('Chronological growth measurements with units.'),
    },
    {
      value: 'medication',
      label: t('Medication history report'),
      description: t('Calculations and confirmed administrations, listed separately.'),
    },
  ];

  const withinRange = (date: string) =>
    (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
  const growthInRange = growth.filter((record) => withinRange(record.measuredAt)).length;
  const medsInRange = medications.filter(
    (record) => withinRange(record.calculatedAt.slice(0, 10)),
  ).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('Reporting centre')}
        title={t('Reports & data export')}
        description={t(
          'Generate a personal PDF summary of profiles, growth history or medication history. Reports are not official medical certificates.',
        )}
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {status ? <Alert variant="success">{status}</Alert> : null}

      <div className="grid gap-5 lg:grid-cols-5">
        <SectionCard
          title={t('Generate PDF report')}
          description={t(
            'For {{name}}. PDF generation works offline because the library is bundled with the application.',
            { name: selectedChild.name },
          )}
          className="lg:col-span-3"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('Report type')} htmlFor="report-type">
              <Select
                id="report-type"
                value={type}
                onChange={(event) => {
                  setType(event.target.value as ReportType);
                  setStatus('');
                }}
              >
                {reportOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label={t('Child')}
              htmlFor="report-child"
              hint={t('Change the selected child from the header selector.')}
            >
              <Input id="report-child" value={selectedChild.name} readOnly disabled />
            </FormField>
            <FormField label={t('From date (optional)')} htmlFor="report-from">
              <Input
                id="report-from"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </FormField>
            <FormField label={t('To date (optional)')} htmlFor="report-to">
              <Input
                id="report-to"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => setToDate(event.target.value)}
              />
            </FormField>
          </div>

          <Button onClick={generate} className="w-full sm:w-auto">
            <FileDown className="h-4 w-4" aria-hidden="true" />
            {t('Generate and download PDF')}
          </Button>

          <p className="text-xs leading-relaxed text-text-secondary">
            {t('Records: {{growth}} growth measurement(s), {{meds}} medication record(s). The report includes units, calculation versus administration status where relevant, and a disclaimer.', {
              growth: growth.length,
              meds: medications.length,
            })}
          </p>
        </SectionCard>

        <SectionCard
          title={t('Report preview')}
          description={t('A summary of the content that will be included.')}
          className="lg:col-span-2"
        >
          <div className="rounded-xl border border-border bg-surface-secondary/50 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-dark dark:text-primary">
                <Printer className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-text-primary">
                  {reportOptions.find((option) => option.value === type)?.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                  {reportOptions.find((option) => option.value === type)?.description}
                </p>
              </div>
            </div>
            <dl className="mt-4 flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-text-secondary">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  {t('Child')}
                </dt>
                <dd className="font-medium">{selectedChild.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="inline-flex items-center gap-2 text-text-secondary">
                  <CalendarRange className="h-4 w-4" aria-hidden="true" />
                  {t('Reporting period')}
                </dt>
                <dd className="font-medium">
                  {fromDate || toDate
                    ? `${fromDate ? formatDisplayDate(fromDate) : '…'} – ${toDate ? formatDisplayDate(toDate) : '…'}`
                    : t('All records')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">{t('Growth records')}</dt>
                <dd className="font-medium">{growthInRange}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">{t('Medication records')}</dt>
                <dd className="font-medium">{medsInRange}</dd>
              </div>
            </dl>
          </div>
        </SectionCard>
      </div>

      <Alert variant="warning" title={t('Clinical safety notice')}>
        {t(
          'Calculated doses shown in reports are records of calculations and are not proof that medication was administered. Administration is shown separately with its own timestamp. This report is not an official medical certificate.',
        )}
      </Alert>
    </div>
  );
}
