import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Baby,
  CalendarDays,
  CheckCircle2,
  FileText,
  Pill,
  Plus,
  Ruler,
  Scale,
  ShieldAlert,
  Syringe,
  TrendingUp,
  UserPlus,
} from 'lucide-react';

import { listClinicalConfigs } from '@/database/repositories/clinicalConfig.repo';
import { listChildren } from '@/database/repositories/children.repo';
import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { listProducts } from '@/database/repositories/products.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { ChildAvatar } from '@/components/children/ChildAvatar';
import { MetricCard } from '@/components/common/MetricCard';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionCard } from '@/components/common/SectionCard';
import { TimelineItem } from '@/components/common/TimelineItem';
import { MedicationCard } from '@/components/medication/MedicationCard';
import {
  AvailabilityBadge,
  MedicationRecordStatusBadge,
} from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useI18n } from '@/i18n';
import {
  availabilityMessage,
  getConfigAvailability,
  type ConfigAvailability,
} from '@/services/medication.service';
import {
  CANONICAL_INGREDIENTS,
  MEDICATION_LABELS,
  MEDICATION_PURPOSES,
  type ClinicalMedicationConfig,
  type GrowthRecord,
  type MedicationProduct,
  type MedicationRecord,
} from '@/types/domain';
import {
  calculateAge,
  formatAge,
  formatDisplayDate,
  formatDisplayDateTime,
} from '@/utils/date';

interface MedSummary {
  state: ConfigAvailability;
  activeProducts: MedicationProduct[];
}

function summarizeMedication(
  medicationId: (typeof CANONICAL_INGREDIENTS)[number],
  products: MedicationProduct[],
  configs: ClinicalMedicationConfig[],
): MedSummary {
  const medProducts = products.filter(
    (product) => product.medicationId === medicationId && !product.archived,
  );
  const activeProducts = medProducts.filter((product) =>
    configs.some((config) => config.productId === product.id && config.status === 'ACTIVE'),
  );
  if (activeProducts.length > 0) return { state: 'ACTIVE', activeProducts };
  const relevantIds = new Set(medProducts.map((product) => product.id));
  const relevantConfigs = configs.filter((config) => relevantIds.has(config.productId));
  return { state: getConfigAvailability(relevantConfigs), activeProducts: [] };
}

export function DashboardPage() {
  const { t } = useI18n();
  const { selectedChild, children } = useSelectedChild();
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
  const products = useLiveQuery(() => listProducts(false), [], [] as MedicationProduct[]) ?? [];
  const configs =
    useLiveQuery(() => listClinicalConfigs(), [], [] as ClinicalMedicationConfig[]) ?? [];
  const allChildren =
    useLiveQuery(() => listChildren(false), [], [] as typeof children) ?? children;

  if (!selectedChild) {
    return (
      <div>
        <PageHeader
          title={t('Dashboard')}
          description={t("A personal, local-first record of your children's growth and medication.")}
        />
        <EmptyState
          icon={<Baby className="h-7 w-7" aria-hidden="true" />}
          title={allChildren.length === 0 ? t('No child profiles yet') : t('No child selected')}
          description={t(
            'Create a child profile to begin. This application never creates sample or fake child records automatically. All records stay on this device.',
          )}
          action={
            <Link to="/children" className={buttonClasses()}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('Add a child profile')}
            </Link>
          }
        />
      </div>
    );
  }

  const latest = growth[growth.length - 1];
  const previous = growth[growth.length - 2];
  const age = (() => {
    try {
      return formatAge(calculateAge(selectedChild.dateOfBirth, new Date()));
    } catch {
      return t('Age unavailable');
    }
  })();
  const recentMedications = medications.slice(0, 5);
  const weightChange =
    latest && previous ? Number((latest.weightKg - previous.weightKg).toFixed(2)) : undefined;
  const genderKey =
    selectedChild.gender === 'MALE'
      ? 'Male'
      : selectedChild.gender === 'FEMALE'
        ? 'Female'
        : 'Not specified';
  const allInactive = CANONICAL_INGREDIENTS.every(
    (medicationId) => summarizeMedication(medicationId, products, configs).state !== 'ACTIVE',
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Dashboard')}
        description={t('Child health overview, growth and medication tracker.')}
      />

      <section
        aria-label={t('Selected child overview')}
        className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(37,35,53,0.04)] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <ChildAvatar
              name={selectedChild.name}
              photoDataUrl={selectedChild.photoDataUrl}
              size="lg"
              className="shadow-sm ring-2 ring-surface"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-[22px] font-bold tracking-tight text-text-primary">
                  {selectedChild.name}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2.5 py-1 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('Active')}
                </span>
                <Link
                  to="/children"
                  className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                >
                  {t('View profile')}
                </Link>
              </div>
              <p className="mt-1 text-sm text-text-secondary">
                {age} · {t('Born')} {formatDisplayDate(selectedChild.dateOfBirth)} · {t(genderKey)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/growth" className={buttonClasses({ variant: 'outline', size: 'md' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('Add measurement')}
            </Link>
            <Link to="/medication" className={buttonClasses({ size: 'md' })}>
              <Pill className="h-4 w-4" aria-hidden="true" />
              {t('Dosage calculator')}
            </Link>
          </div>
        </div>
        {(selectedChild.allergies.length > 0 || selectedChild.medicalConditions.length > 0) && (
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {selectedChild.allergies.length > 0 ? (
              <span className="rounded-full border border-danger/25 bg-danger-bg px-3 py-1.5 font-medium text-danger">
                {t('Allergies:')} {selectedChild.allergies.join(', ')}
              </span>
            ) : null}
            {selectedChild.medicalConditions.length > 0 ? (
              <span className="rounded-full border border-warning/25 bg-warning-bg px-3 py-1.5 font-medium text-warning">
                {t('Conditions:')} {selectedChild.medicalConditions.join(', ')}
              </span>
            ) : null}
          </div>
        )}
      </section>

      <section aria-label={t('Key health metrics')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label={t('Current age')}
          value={age}
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
          tone="primary"
        />
        <MetricCard
          label={t('Latest weight')}
          value={latest ? `${latest.weightKg} kg` : '—'}
          icon={<Scale className="h-5 w-5" aria-hidden="true" />}
          tone="info"
          hint={
            weightChange !== undefined
              ? `${weightChange >= 0 ? '+' : ''}${weightChange} kg ${t('from previous')}`
              : undefined
          }
        />
        <MetricCard
          label={t('Latest height / length')}
          value={latest?.heightCm !== undefined ? `${latest.heightCm} cm` : '—'}
          icon={<Ruler className="h-5 w-5" aria-hidden="true" />}
          tone="success"
        />
        <MetricCard
          label={t('Last measurement')}
          value={
            latest ? (
              <span className="text-lg">{formatDisplayDate(latest.measuredAt)}</span>
            ) : (
              <span className="text-lg">{t('Not recorded')}</span>
            )
          }
          icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
          tone="primary"
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-5">
        <SectionCard
          title={t('Growth summary')}
          description={
            growth.length === 0
              ? t('No measurements recorded for this child yet.')
              : t('{{count}} measurement(s) recorded.', { count: growth.length })
          }
          className="xl:col-span-2"
          actions={
            <Link to="/growth" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
              {t('View growth')}
            </Link>
          }
        >
          {latest ? (
            <ul className="flex flex-col divide-y divide-border text-sm">
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="inline-flex items-center gap-2 text-text-secondary">
                  <Scale className="h-4 w-4 text-info" aria-hidden="true" />
                  {t('Weight')}
                </span>
                <span className="font-semibold">{latest.weightKg} kg</span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="inline-flex items-center gap-2 text-text-secondary">
                  <Ruler className="h-4 w-4 text-success" aria-hidden="true" />
                  {t('Height / length')}
                </span>
                <span className="font-semibold">
                  {latest.heightCm !== undefined ? `${latest.heightCm} cm` : t('Not recorded')}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="inline-flex items-center gap-2 text-text-secondary">
                  <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
                  {t('Last measurement')}
                </span>
                <span className="font-semibold">{formatDisplayDate(latest.measuredAt)}</span>
              </li>
            </ul>
          ) : (
            <Link to="/growth" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'self-start' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('Add the first measurement')}
            </Link>
          )}
          <div className="flex items-start gap-2 rounded-xl bg-surface-secondary/70 p-3 text-xs leading-relaxed text-text-secondary">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <p>{t('Growth assessment reference data is not configured. No percentile or z-score interpretation is applied.')}</p>
          </div>
        </SectionCard>

        <SectionCard
          title={t('Medication calculator shortcuts')}
          description={t('Calculations are available only for products with an ACTIVE, VERIFIED configuration.')}
          className="xl:col-span-3"
        >
          <div className="grid gap-3 md:grid-cols-3">
            {CANONICAL_INGREDIENTS.map((medicationId) => {
              const summary = summarizeMedication(medicationId, products, configs);
              return (
                <MedicationCard
                  key={medicationId}
                  title={t(MEDICATION_LABELS[medicationId])}
                  description={MEDICATION_PURPOSES[medicationId].map((purpose) => t(purpose)).join(' · ')}
                  status={<AvailabilityBadge state={summary.state} />}
                >
                  <div className="flex h-full flex-col justify-end gap-2">
                    <p className="text-xs leading-relaxed text-text-secondary">
                      {summary.state === 'ACTIVE'
                        ? t('{{count}} verified product(s) ready to calculate.', {
                            count: summary.activeProducts.length,
                          })
                        : t('No verified active product is available yet.')}
                    </p>
                    {summary.state === 'ACTIVE' ? (
                      <Link
                        to="/medication"
                        className={buttonClasses({ size: 'sm', variant: 'secondary', className: 'w-full' })}
                      >
                        {t('Open calculator')}
                      </Link>
                    ) : (
                      <Link
                        to="/settings#clinical"
                        className={buttonClasses({ size: 'sm', variant: 'outline', className: 'w-full' })}
                      >
                        {t('Configure')}
                      </Link>
                    )}
                  </div>
                </MedicationCard>
              );
            })}
          </div>
          {allInactive ? (
            <Alert variant="warning">
              {t(availabilityMessage('NO_CONFIGURATION'))}{' '}
              {t('Add a product and verify its clinical configuration in Settings before using the calculators.')}
            </Alert>
          ) : null}
        </SectionCard>
      </div>

      <SectionCard
        title={t('Recent medication history')}
        description={t('Recent calculations and administration records for {{name}}.', {
          name: selectedChild.name,
        })}
        actions={
          <Link to="/history" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
            {t('View all history')}
          </Link>
        }
      >
        {recentMedications.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-surface-secondary/40 px-4 py-8 text-center">
            <Syringe className="h-6 w-6 text-text-muted" aria-hidden="true" />
            <p className="text-sm text-text-secondary">
              {t('No medication records yet. Calculated doses and confirmed administrations will appear here separately.')}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {recentMedications.map((record) => (
              <TimelineItem
                key={record.id}
                tone={record.status === 'ADMINISTERED' ? 'success' : 'primary'}
                icon={<Syringe className="h-4 w-4" aria-hidden="true" />}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-text-primary">
                      {t(MEDICATION_LABELS[record.medicationId])} · {record.productName}
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      {formatDisplayDateTime(record.administeredAt ?? record.calculatedAt)}
                      {record.status === 'ADMINISTERED'
                        ? ` · ${record.administeredDoseMg ?? '—'} mg / ${record.administeredVolumeMl ?? '—'} ml`
                        : record.calculatedVolumeMl !== undefined
                          ? ` · ${t('calculated')} ${record.calculatedVolumeMl} ml`
                          : ''}
                    </p>
                  </div>
                  <MedicationRecordStatusBadge status={record.status} />
                </div>
              </TimelineItem>
            ))}
          </ul>
        )}
      </SectionCard>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/reports" className={buttonClasses({ variant: 'outline', size: 'md' })}>
          <FileText className="h-4 w-4" aria-hidden="true" />
          {t('Reports & export')}
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link to="/children" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
            {t('Children')}
          </Link>
          <Link to="/history" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
            {t('History')}
          </Link>
        </div>
      </div>

      <Alert variant="info" title={t('Personal record-keeping aid')}>
        {t('This application does not diagnose, prescribe or replace a doctor or pharmacist. Always follow the product leaflet and advice from a healthcare professional.')}
      </Alert>
    </div>
  );
}
