import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Ban,
  Calculator,
  CheckCircle2,
  Clock,
  Save,
  Settings2,
  ShieldAlert,
  Syringe,
} from 'lucide-react';

import { db } from '@/database/db';
import { getConfigsByProduct } from '@/database/repositories/clinicalConfig.repo';
import { listEpisodes } from '@/database/repositories/episodes.repo';
import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionCard } from '@/components/common/SectionCard';
import { ConfirmAdministrationDialog } from '@/components/medication/ConfirmAdministrationDialog';
import { ConfigStatusBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n';
import {
  availabilityMessage,
  calculateMedication,
  cancelRecord,
  getConfigAvailability,
  markNotAdministered,
  saveCalculation,
  type CalculateMedicationOutput,
} from '@/services/medication.service';
import type {
  ClinicalMedicationConfig,
  GrowthRecord,
  IllnessEpisode,
  MedicationRecord,
} from '@/types/domain';
import { MEDICATION_LABELS } from '@/types/domain';
import {
  calculateAge,
  daysBetweenLocalDates,
  formatDisplayDate,
  formatDisplayDateTime,
  parseLocalDate,
  startOfLocalDay,
} from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { getEmergencyNote } from '@/utils/preferences';
import { formatDoseRule } from '@/utils/format';

export function MedicationCalculatorPage() {
  const { productId = '' } = useParams();
  const { selectedChild } = useSelectedChild();
  return <MedicationCalculatorInner key={`${productId}:${selectedChild?.id ?? 'none'}`} />;
}

function MedicationCalculatorInner() {
  const { t } = useI18n();
  const { productId = '' } = useParams();
  const { selectedChild } = useSelectedChild();
  const childId = selectedChild?.id ?? '';

  const product = useLiveQuery(async () => {
    if (!productId) return null;
    return (await db.medicationProducts.get(productId)) ?? null;
  }, [productId]);

  const configs =
    useLiveQuery(
      () => (productId ? getConfigsByProduct(productId) : Promise.resolve([])),
      [productId],
      [] as ClinicalMedicationConfig[],
    ) ?? [];
  const growth =
    useLiveQuery(
      () => (childId ? listGrowthByChild(childId) : Promise.resolve([])),
      [childId],
      [] as GrowthRecord[],
    ) ?? [];
  const records =
    useLiveQuery(
      () => (childId ? listMedicationRecords({ childId }) : Promise.resolve([])),
      [childId],
      [] as MedicationRecord[],
    ) ?? [];
  const episodes =
    useLiveQuery(
      () => (childId ? listEpisodes(childId) : Promise.resolve([])),
      [childId],
      [] as IllnessEpisode[],
    ) ?? [];

  const [weightRecordId, setWeightRecordId] = useState('');
  const [acknowledgeStale, setAcknowledgeStale] = useState(false);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [calc, setCalc] = useState<CalculateMedicationOutput | null>(null);
  const [savedRecord, setSavedRecord] = useState<MedicationRecord | null>(null);
  const [notes, setNotes] = useState('');
  const [episodeId, setEpisodeId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminTarget, setAdminTarget] = useState<MedicationRecord | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const describeLimit = (absolute?: number, perKg?: number): string => {
    const parts: string[] = [];
    if (absolute !== undefined) parts.push(`${absolute} mg`);
    if (perKg !== undefined) parts.push(`${perKg} mg/kg`);
    return parts.length > 0 ? parts.join(' · ') : t('Not configured');
  };
  const describeRange = (min?: number, max?: number, unit = ''): string => {
    if (min === undefined && max === undefined) return t('Not restricted');
    if (min !== undefined && max !== undefined) return `${min}–${max} ${unit}`.trim();
    if (min !== undefined) return `≥ ${min} ${unit}`.trim();
    return `≤ ${max} ${unit}`.trim();
  };

  if (!selectedChild) {
    return (
      <div>
        <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('Back to medications')}
        </Link>
        <div className="mt-4">
          <EmptyState
            icon={<Syringe className="h-7 w-7" aria-hidden="true" />}
            title={t('No child selected')}
            description={t('Create a child profile before using the dosage calculator.')}
            action={
              <Link to="/children" className={buttonClasses()}>
                {t('Go to children')}
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  if (product === undefined) {
    return <p className="text-sm text-text-secondary">{t('Loading product…')}</p>;
  }

  if (product === null) {
    return (
      <div>
        <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('Back to medications')}
        </Link>
        <div className="mt-4">
          <EmptyState
            icon={<ShieldAlert className="h-7 w-7" aria-hidden="true" />}
            title={t('Product not found')}
            description={t('This medication product is not present in the local database.')}
            action={
              <Link to="/medication" className={buttonClasses()}>
                {t('Back to medications')}
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const activeConfig = configs.find((config) => config.status === 'ACTIVE');
  const availability = getConfigAvailability(configs);
  const latestGrowth = growth[growth.length - 1];
  const selectedGrowth = growth.find((record) => record.id === weightRecordId) ?? latestGrowth;
  const weightBasedRule =
    activeConfig?.doseRule.type === 'MG_PER_KG' || activeConfig?.doseRule.type === 'WEIGHT_BAND';

  const staleInfo = (() => {
    if (!selectedGrowth) return undefined;
    try {
      const ageMonths = calculateAge(selectedChild.dateOfBirth, now).exactMonths;
      const threshold = ageMonths < 12 ? 14 : 30;
      const days = daysBetweenLocalDates(
        parseLocalDate(selectedGrowth.measuredAt),
        startOfLocalDay(now),
      );
      return days > threshold ? { days, threshold } : undefined;
    } catch {
      return undefined;
    }
  })();

  const nextEligible = (() => {
    if (!activeConfig?.minimumIntervalHours) return null;
    const same = records.filter(
      (record) =>
        record.childId === selectedChild.id &&
        record.activeIngredient === activeConfig.activeIngredient &&
        record.status === 'ADMINISTERED' &&
        !record.supersededById &&
        record.administeredAt,
    );
    if (same.length === 0) return null;
    const latest = same.reduce((a, b) =>
      new Date(a.administeredAt as string).getTime() >
      new Date(b.administeredAt as string).getTime()
        ? a
        : b,
    );
    const nextTime =
      new Date(latest.administeredAt as string).getTime() +
      activeConfig.minimumIntervalHours * 3_600_000;
    if (now.getTime() >= nextTime) return null;
    return { nextTime: new Date(nextTime), lastAdministeredAt: latest.administeredAt };
  })();

  const toggleCode = (code: string) => {
    setSelectedCodes((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    );
  };

  const handleCalculate = async () => {
    setError('');
    setCalc(null);
    setSavedRecord(null);
    setBusy(true);
    try {
      const output = await calculateMedication({
        childId: selectedChild.id,
        productId: product.id,
        weight: selectedGrowth
          ? {
              weightKg: selectedGrowth.weightKg,
              measuredAt: selectedGrowth.measuredAt,
              recordId: selectedGrowth.id,
            }
          : undefined,
        acknowledgeStaleWeight: acknowledgeStale,
        contraindicationCodes: selectedCodes,
        now: new Date(),
      });
      setCalc(output);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!calc || !calc.result.ok || !activeConfig) return;
    setError('');
    setBusy(true);
    try {
      const record = await saveCalculation({
        childId: selectedChild.id,
        configId: activeConfig.id,
        result: calc.result,
        notes,
        episodeId: episodeId || undefined,
      });
      setSavedRecord(record);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMarkNotAdministered = async () => {
    if (!savedRecord) return;
    setError('');
    try {
      const updated = await markNotAdministered(savedRecord.id);
      setSavedRecord(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleCancelRecord = async () => {
    if (!savedRecord) return;
    setError('');
    try {
      const updated = await cancelRecord(savedRecord.id);
      setSavedRecord(updated);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const emergencyNote = getEmergencyNote();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('Back to medications')}
        </Link>
      </div>

      <PageHeader
        eyebrow={t('Safety-critical module')}
        title={t('{{medication}} dosage calculator', {
          medication: t(MEDICATION_LABELS[product.medicationId]),
        })}
        description={`${product.brandName ? `${product.brandName} · ` : ''}${product.concentrationMg} mg / ${product.concentrationVolumeMl} ml · ${t(MEDICATION_LABELS[product.medicationId])} · ${selectedChild.name}`}
        actions={
          <Link to="/settings#clinical" className={buttonClasses({ variant: 'outline', size: 'md' })}>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            {t('Clinical configurations')}
          </Link>
        }
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <Alert variant="danger" title={t('Emergency guidance')}>
        <p>
          {t(
            'If you suspect an overdose, or the child has difficulty breathing, is unconscious, has a seizure, or has a severe allergic reaction, seek urgent medical assessment or emergency services immediately.',
          )}
        </p>
        {emergencyNote ? (
          <p className="mt-1 font-medium">
            {t('Emergency note:')} {emergencyNote}
          </p>
        ) : null}
      </Alert>

      {!activeConfig ? (
        <SectionCard
          title={t('Calculation unavailable')}
          description={`${t('Product')}: ${product.brandName ?? t(MEDICATION_LABELS[product.medicationId])} · ${product.concentrationMg} mg / ${product.concentrationVolumeMl} ml`}
        >
          <Alert variant="warning">{t(availabilityMessage(availability))}</Alert>
          {configs.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {configs.map((config) => (
                <li
                  key={config.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
                >
                  <span>
                    {t('Version')} {config.version} · {formatDoseRule(config.doseRule)}
                  </span>
                  <ConfigStatusBadge status={config.status} />
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-sm leading-relaxed text-text-secondary">
            {t(
              'To enable calculation, create a product configuration in Settings, verify every value against the product leaflet or a healthcare professional, and activate it. The application never substitutes a generic formula.',
            )}
          </p>
          <Link
            to="/settings#clinical"
            className={buttonClasses({ variant: 'primary', className: 'self-start' })}
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            {t('Open clinical configuration')}
          </Link>
        </SectionCard>
      ) : (
        <>
          <SectionCard
            title={t('Active clinical configuration')}
            description={`${activeConfig.productName} · ${t('verified')} ${activeConfig.verifiedBy} · ${
              activeConfig.verifiedAt
                ? formatDisplayDate(activeConfig.verifiedAt.slice(0, 10))
                : t('date not recorded')
            }`}
            actions={<Badge variant="success">{t('Version')} {activeConfig.version}</Badge>}
          >
            <dl className="grid gap-x-5 gap-y-3 rounded-xl bg-surface-secondary/50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-text-secondary">{t('Dose rule')}</dt>
                <dd className="mt-0.5 font-medium">{formatDoseRule(activeConfig.doseRule)}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Concentration')}</dt>
                <dd className="mt-0.5 font-medium">
                  {activeConfig.concentrationMg} mg / {activeConfig.concentrationVolumeMl} ml (
                  {(activeConfig.concentrationMg / activeConfig.concentrationVolumeMl).toFixed(2)} mg/ml)
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Measurement increment')}</dt>
                <dd className="mt-0.5 font-medium">{activeConfig.measurementIncrementMl} ml</dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Cumulative window')}</dt>
                <dd className="mt-0.5 font-medium">
                  {activeConfig.cumulativeWindow === 'ROLLING_24H'
                    ? t('Rolling 24 hours')
                    : t('Calendar day')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Age range')}</dt>
                <dd className="mt-0.5 font-medium">
                  {describeRange(activeConfig.minimumAgeMonths, activeConfig.maximumAgeMonths, t('months'))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Weight range')}</dt>
                <dd className="mt-0.5 font-medium">
                  {weightBasedRule
                    ? describeRange(activeConfig.minimumWeightKg, activeConfig.maximumWeightKg, 'kg')
                    : t('Not applied for this rule')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Maximum single dose')}</dt>
                <dd className="mt-0.5 font-medium">
                  {describeLimit(activeConfig.maximumSingleDoseMg, activeConfig.maximumSingleDoseMgPerKg)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Maximum daily dose')}</dt>
                <dd className="mt-0.5 font-medium">
                  {describeLimit(activeConfig.maximumDailyDoseMg, activeConfig.maximumDailyDoseMgPerKg)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Minimum interval')}</dt>
                <dd className="mt-0.5 font-medium">
                  {activeConfig.minimumIntervalHours !== undefined
                    ? t('{{hours}} hours', { hours: activeConfig.minimumIntervalHours })
                    : t('Not configured')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">{t('Maximum administrations per window')}</dt>
                <dd className="mt-0.5 font-medium">
                  {activeConfig.maximumAdministrationsPerDay ?? t('Not configured')}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs text-text-secondary">{t('Clinical reference')}</dt>
                <dd className="mt-0.5 font-medium">
                  {activeConfig.clinicalReference || t('Not recorded')} —{' '}
                  {activeConfig.referenceVersion || t('version not recorded')} (
                  {activeConfig.verificationMethod?.replace(/_/g, ' ').toLowerCase() ??
                    t('verification method not recorded')}
                  )
                </dd>
              </div>
            </dl>
          </SectionCard>

          {nextEligible ? (
            <Alert variant="info" title={t('Next eligible dose')}>
              {t(
                'The minimum dosing interval of {{hours}} hours has not yet elapsed since the last administration at {{time}}. Next eligible time: {{next}} (in {{minutes}} minutes).',
                {
                  hours: activeConfig.minimumIntervalHours ?? 0,
                  time: nextEligible.lastAdministeredAt
                    ? formatDisplayDateTime(nextEligible.lastAdministeredAt)
                    : '—',
                  next: formatDisplayDateTime(nextEligible.nextTime.toISOString()),
                  minutes: Math.max(
                    1,
                    Math.ceil((nextEligible.nextTime.getTime() - now.getTime()) / 60_000),
                  ),
                },
              )}
            </Alert>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-2">
            <SectionCard
              title={t('Weight and age')}
              description={
                weightBasedRule
                  ? t('This weight-based rule requires a weight from a saved growth measurement.')
                  : t('This rule is based on age or a fixed dose. Weight is not required.')
              }
            >
              {weightBasedRule ? (
                growth.length === 0 ? (
                  <Alert variant="danger">
                    {t('No growth measurement exists for {{name}}. Add a weight measurement before calculating this weight-based dose.', {
                      name: selectedChild.name,
                    })}{' '}
                    <Link to="/growth" className="font-semibold underline">
                      {t('Go to growth tracking')}
                    </Link>
                  </Alert>
                ) : (
                  <>
                    <FormField label={t('Weight measurement to use')} htmlFor="weight-record">
                      <Select
                        id="weight-record"
                        value={selectedGrowth?.id ?? ''}
                        onChange={(event) => {
                          setWeightRecordId(event.target.value);
                          setAcknowledgeStale(false);
                        }}
                      >
                        {[...growth].reverse().map((record) => (
                          <option key={record.id} value={record.id}>
                            {formatDisplayDate(record.measuredAt)} — {record.weightKg} kg
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    {selectedGrowth ? (
                      <p className="text-sm">
                        {t('Using {{weight}} kg, measured {{date}}.', {
                          weight: selectedGrowth.weightKg,
                          date: formatDisplayDate(selectedGrowth.measuredAt),
                        })}
                      </p>
                    ) : null}
                    {staleInfo ? (
                      <Alert variant="warning" title={t('Weight measurement is old')}>
                        <p>
                          {t('This weight was measured {{days}} days ago. Confirm it is still appropriate to use.', {
                            days: staleInfo.days,
                          })}
                        </p>
                        <label className="mt-2 flex items-start gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                            checked={acknowledgeStale}
                            onChange={(event) => setAcknowledgeStale(event.target.checked)}
                          />
                          <span>{t('I confirm this weight may still be used for the calculation.')}</span>
                        </label>
                      </Alert>
                    ) : null}
                  </>
                )
              ) : (
                <p className="text-sm leading-relaxed text-text-secondary">
                  {latestGrowth
                    ? t(
                        'Latest weight: {{weight}} kg ({{date}}). The dose is resolved from the configured {{rule}} using the child\'s exact age.',
                        {
                          weight: latestGrowth.weightKg,
                          date: formatDisplayDate(latestGrowth.measuredAt),
                          rule:
                            activeConfig.doseRule.type === 'AGE_BAND'
                              ? t('age bands')
                              : t('fixed dose'),
                        },
                      )
                    : t(
                        'Latest weight: not recorded. The dose is resolved from the configured {{rule}} using the child\'s exact age.',
                        {
                          rule:
                            activeConfig.doseRule.type === 'AGE_BAND'
                              ? t('age bands')
                              : t('fixed dose'),
                        },
                      )}
                </p>
              )}
            </SectionCard>

            <SectionCard
              title={t('Safety screening')}
              description={t(
                'Select any applicable screening items. BLOCK items prevent calculation; WARN items require acknowledgement and remain in the result warnings.',
              )}
            >
              {activeConfig.contraindications.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  {t('No screening items are configured for this product. Review the product leaflet and the child\'s medical history before use.')}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {activeConfig.contraindications.map((item) => (
                    <li key={item.code}>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm hover:bg-surface-secondary/50">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-[var(--primary)]"
                          checked={selectedCodes.includes(item.code)}
                          onChange={() => toggleCode(item.code)}
                        />
                        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                          <span>{item.label}</span>
                          <Badge variant={item.severity === 'BLOCK' ? 'danger' : 'warning'}>
                            {item.severity === 'BLOCK' ? t('Blocks calculation') : t('Warning')}
                          </Badge>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void handleCalculate()} disabled={busy} size="lg" className="w-full sm:w-auto">
              <Calculator className="h-5 w-5" aria-hidden="true" />
              {busy ? t('Calculating…') : t('Calculate dose')}
            </Button>
            <p className="text-xs text-text-secondary">
              {t('Calculation does not administer medication.')}
            </p>
          </div>

          {calc && !calc.result.ok ? (
            <Alert variant="danger" title={t('Calculation blocked')}>
              <p>{calc.result.message}</p>
              {calc.result.code === 'WEIGHT_STALE_CONFIRMATION_REQUIRED' ? (
                <p className="mt-1">
                  {t('Tick the confirmation checkbox in the Weight and age section, then calculate again.')}
                </p>
              ) : null}
              {calc.result.earliestEligibleAt ? (
                <p className="mt-1">
                  {t('Earliest eligible time:')}{' '}
                  <strong>{formatDisplayDateTime(calc.result.earliestEligibleAt)}</strong>.
                </p>
              ) : null}
              <p className="mt-1 text-xs opacity-80">{t('Reference:')} {calc.result.code}</p>
            </Alert>
          ) : null}

          {calc && calc.result.ok ? (
            <SectionCard
              title={t('Calculated result')}
              description={t(
                'Calculated for {{name}}. This is a calculation record only and is not an administration.',
                { name: selectedChild.name },
              )}
              className="border-primary/35"
              actions={<Badge variant="primary">{t('Configuration')} v{calc.result.configVersion}</Badge>}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-primary/25 bg-primary-50 p-4 dark:bg-primary-100">
                  <p className="text-sm font-medium text-primary-dark dark:text-primary">{t('Dose')}</p>
                  <p className="mt-1 text-[30px] font-bold leading-tight text-primary-dark dark:text-primary">
                    {calc.result.doseMg} mg
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {t('Unrounded value (audit):')} {calc.result.doseMgUnrounded} mg
                  </p>
                </div>
                <div className="rounded-2xl border border-primary/25 bg-primary-50 p-4 dark:bg-primary-100">
                  <p className="text-sm font-medium text-primary-dark dark:text-primary">
                    {t('Volume to measure')}
                  </p>
                  <p className="mt-1 text-[30px] font-bold leading-tight text-primary-dark dark:text-primary">
                    {calc.result.volumeMl} ml
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {t('Unrounded volume: {{volume}} ml · rounded down to {{increment}} ml increments', {
                      volume: calc.result.volumeMlUnrounded,
                      increment: activeConfig.measurementIncrementMl,
                    })}
                  </p>
                </div>
              </div>

              <dl className="grid gap-x-5 gap-y-3 rounded-xl bg-surface-secondary/50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-text-secondary">{t('Age at calculation')}</dt>
                  <dd className="mt-0.5 font-medium">
                    {t('{{years}} yr {{months}} mo {{days}} d ({{exact}} months)', {
                      years: calc.result.age.years,
                      months: calc.result.age.months,
                      days: calc.result.age.days,
                      exact: calc.result.ageMonths.toFixed(2),
                    })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">{t('Weight used')}</dt>
                  <dd className="mt-0.5 font-medium">
                    {calc.result.weightKg !== undefined
                      ? `${calc.result.weightKg} kg (${t('measured')} ${calc.result.weightMeasuredAt ? formatDisplayDate(calc.result.weightMeasuredAt) : '—'})`
                      : t('Not required for this rule')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">{t('Dose rule')}</dt>
                  <dd className="mt-0.5 font-medium">{calc.result.ruleType}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">{t('Cumulative dose already recorded')}</dt>
                  <dd className="mt-0.5 font-medium">
                    {calc.result.existingDailyDoseMg} mg
                    {calc.result.dailyLimitMg !== undefined
                      ? ` ${t('of')} ${calc.result.dailyLimitMg.toFixed(2)} mg ${t('limit')}`
                      : ''}
                  </dd>
                </div>
              </dl>

              {calc.result.warnings.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {calc.result.warnings.map((warning, index) => (
                    <Alert key={`${warning}-${index}`} variant="warning">
                      {warning}
                    </Alert>
                  ))}
                </div>
              ) : null}
            </SectionCard>
          ) : null}

          {calc && calc.result.ok && !savedRecord ? (
            <SectionCard
              title={t('Save calculation record')}
              description={t(
                'Saving stores the calculation snapshot (product, concentration, weight, age, configuration version). It does not mark the medication as administered.',
              )}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label={t('Link to illness episode (optional)')} htmlFor="calc-episode">
                  <Select
                    id="calc-episode"
                    value={episodeId}
                    onChange={(event) => setEpisodeId(event.target.value)}
                  >
                    <option value="">{t('No episode linked')}</option>
                    {episodes.map((episode) => (
                      <option key={episode.id} value={episode.id}>
                        {formatDisplayDate(episode.startDate)}
                        {episode.endDate ? ` – ${formatDisplayDate(episode.endDate)}` : ` (${t('ongoing')})`}
                        {episode.symptoms && episode.symptoms.length > 0
                          ? ` · ${episode.symptoms.join(', ')}`
                          : ''}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label={t('Notes (optional)')} htmlFor="calc-notes">
                  <Input
                    id="calc-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder={t('e.g. fever noted')}
                  />
                </FormField>
              </div>
              <Button onClick={() => void handleSave()} disabled={busy}>
                <Save className="h-4 w-4" aria-hidden="true" />
                {busy ? t('Saving…') : t('Save calculation (not yet administered)')}
              </Button>
            </SectionCard>
          ) : null}

          {savedRecord ? (
            <SectionCard
              title={t('Saved record')}
              description={t('Saved at {{date}}. Confirmation of administration is a separate action.', {
                date: formatDisplayDateTime(savedRecord.calculatedAt),
              })}
              actions={
                <Badge variant={savedRecord.status === 'ADMINISTERED' ? 'success' : 'primary'}>
                  {t(savedRecord.status === 'ADMINISTERED' ? 'Administered' : savedRecord.status === 'CALCULATED' ? 'Calculated only' : savedRecord.status === 'NOT_ADMINISTERED' ? 'Not administered' : 'Cancelled')}
                </Badge>
              }
            >
              {savedRecord.status === 'ADMINISTERED' ? (
                <Alert variant="success" title={t('Administration confirmed')}>
                  {t('Recorded as administered at {{time}} · {{dose}} mg / {{volume}} ml. This administration now counts toward cumulative dose limits.', {
                    time: savedRecord.administeredAt
                      ? formatDisplayDateTime(savedRecord.administeredAt)
                      : '—',
                    dose: savedRecord.administeredDoseMg ?? '—',
                    volume: savedRecord.administeredVolumeMl ?? '—',
                  })}
                </Alert>
              ) : savedRecord.status === 'CALCULATED' ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => {
                      setAdminTarget(savedRecord);
                      setAdminOpen(true);
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {t('Confirm administered')}
                  </Button>
                  <Button variant="outline" onClick={() => void handleMarkNotAdministered()}>
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    {t('Mark not administered')}
                  </Button>
                  <Button variant="ghost" onClick={() => void handleCancelRecord()}>
                    <Ban className="h-4 w-4" aria-hidden="true" />
                    {t('Cancel record')}
                  </Button>
                </div>
              ) : (
                <Alert variant="info">
                  {t('Status: {{status}}. This record is not counted as an administration.', {
                    status: t(
                      savedRecord.status === 'NOT_ADMINISTERED' ? 'Not administered' : 'Cancelled',
                    ),
                  })}
                </Alert>
              )}
            </SectionCard>
          ) : null}
        </>
      )}

      {adminOpen && adminTarget ? (
        <ConfirmAdministrationDialog
          record={adminTarget}
          open
          onOpenChange={(open) => {
            setAdminOpen(open);
            if (!open) setAdminTarget(null);
          }}
          onDone={(updated) => {
            setSavedRecord(updated);
          }}
        />
      ) : null}
    </div>
  );
}
