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
import { ConfirmAdministrationDialog } from '@/components/medication/ConfirmAdministrationDialog';
import { ConfigStatusBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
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

function describeLimit(absolute?: number, perKg?: number): string {
  const parts: string[] = [];
  if (absolute !== undefined) parts.push(`${absolute} mg`);
  if (perKg !== undefined) parts.push(`${perKg} mg/kg`);
  return parts.length > 0 ? parts.join(' · ') : 'Not configured';
}

function describeRange(min?: number, max?: number, unit = ''): string {
  if (min === undefined && max === undefined) return 'Not restricted';
  if (min !== undefined && max !== undefined) return `${min}–${max} ${unit}`.trim();
  if (min !== undefined) return `≥ ${min} ${unit}`.trim();
  return `≤ ${max} ${unit}`.trim();
}

export function MedicationCalculatorPage() {
  const { productId = '' } = useParams();
  const { selectedChild } = useSelectedChild();
  // Remounts inner state whenever the product or selected child changes.
  return (
    <MedicationCalculatorInner key={`${productId}:${selectedChild?.id ?? 'none'}`} />
  );
}

function MedicationCalculatorInner() {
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

  if (!selectedChild) {
    return (
      <div>
        <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to medications
        </Link>
        <div className="mt-4">
          <EmptyState
            icon={<Syringe className="h-10 w-10" aria-hidden="true" />}
            title="No child selected"
            description="Create a child profile before using the dosage calculator."
            action={
              <Link to="/children" className={buttonClasses()}>
                Go to children
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  if (product === undefined) {
    return <p className="text-sm text-text-secondary">Loading product…</p>;
  }

  if (product === null) {
    return (
      <div>
        <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to medications
        </Link>
        <div className="mt-4">
          <EmptyState
            icon={<ShieldAlert className="h-10 w-10" aria-hidden="true" />}
            title="Product not found"
            description="This medication product is not present in the local database."
            action={
              <Link to="/medication" className={buttonClasses()}>
                Back to medications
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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to medications
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {MEDICATION_LABELS[product.medicationId]} dosage calculator
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {product.brandName ? `${product.brandName} · ` : ''}
            {product.concentrationMg} mg / {product.concentrationVolumeMl} ml ·{' '}
            {MEDICATION_LABELS[product.medicationId]} for {selectedChild.name}
          </p>
        </div>
        <Link
          to="/settings#clinical"
          className={buttonClasses({ variant: 'outline', size: 'sm' })}
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          Clinical configurations
        </Link>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <Alert variant="danger" title="Emergency guidance">
        <p>
          If you suspect an overdose, or the child has difficulty breathing, is unconscious, has a
          seizure, or has a severe allergic reaction, seek urgent medical assessment or emergency
          services immediately.
        </p>
        {getEmergencyNote() ? <p className="mt-1">Emergency note: {getEmergencyNote()}</p> : null}
      </Alert>

      {!activeConfig ? (
        <Card>
          <CardHeader>
            <CardTitle>Calculation unavailable</CardTitle>
            <CardDescription>
              Product: {product.brandName ?? MEDICATION_LABELS[product.medicationId]} ·{' '}
              {product.concentrationMg} mg / {product.concentrationVolumeMl} ml
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert variant="warning">{availabilityMessage(availability)}</Alert>
            {configs.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {configs.map((config) => (
                  <li
                    key={config.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
                  >
                    <span>
                      Version {config.version} · {formatDoseRule(config.doseRule)}
                    </span>
                    <ConfigStatusBadge status={config.status} />
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-sm text-text-secondary">
              To enable calculation, create a product configuration in Settings, verify every value
              against the product leaflet or a healthcare professional, and activate it. The
              application never substitutes a generic formula.
            </p>
            <Link
              to="/settings#clinical"
              className={buttonClasses({ variant: 'primary', className: 'self-start' })}
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Open clinical configuration
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Active clinical configuration</CardTitle>
                <Badge variant="success">Version {activeConfig.version}</Badge>
              </div>
              <CardDescription>
                {activeConfig.productName} · verified {activeConfig.verifiedBy} ·{' '}
                {activeConfig.verifiedAt
                  ? formatDisplayDate(activeConfig.verifiedAt.slice(0, 10))
                  : 'date not recorded'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-text-secondary">Dose rule</dt>
                  <dd className="font-medium">{formatDoseRule(activeConfig.doseRule)}</dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Concentration</dt>
                  <dd className="font-medium">
                    {activeConfig.concentrationMg} mg / {activeConfig.concentrationVolumeMl} ml (
                    {(
                      activeConfig.concentrationMg / activeConfig.concentrationVolumeMl
                    ).toFixed(2)}{' '}
                    mg/ml)
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Measurement increment</dt>
                  <dd className="font-medium">{activeConfig.measurementIncrementMl} ml</dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Cumulative window</dt>
                  <dd className="font-medium">
                    {activeConfig.cumulativeWindow === 'ROLLING_24H'
                      ? 'Rolling 24 hours'
                      : 'Calendar day'}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Age range</dt>
                  <dd className="font-medium">
                    {describeRange(
                      activeConfig.minimumAgeMonths,
                      activeConfig.maximumAgeMonths,
                      'months',
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Weight range</dt>
                  <dd className="font-medium">
                    {weightBasedRule
                      ? describeRange(activeConfig.minimumWeightKg, activeConfig.maximumWeightKg, 'kg')
                      : 'Not applied for this rule'}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Maximum single dose</dt>
                  <dd className="font-medium">
                    {describeLimit(
                      activeConfig.maximumSingleDoseMg,
                      activeConfig.maximumSingleDoseMgPerKg,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Maximum daily dose</dt>
                  <dd className="font-medium">
                    {describeLimit(
                      activeConfig.maximumDailyDoseMg,
                      activeConfig.maximumDailyDoseMgPerKg,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Minimum interval</dt>
                  <dd className="font-medium">
                    {activeConfig.minimumIntervalHours !== undefined
                      ? `${activeConfig.minimumIntervalHours} hours`
                      : 'Not configured'}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Maximum administrations per window</dt>
                  <dd className="font-medium">
                    {activeConfig.maximumAdministrationsPerDay ?? 'Not configured'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-text-secondary">Clinical reference</dt>
                  <dd className="font-medium">
                    {activeConfig.clinicalReference || 'Not recorded'} —{' '}
                    {activeConfig.referenceVersion || 'version not recorded'} (
                    {activeConfig.verificationMethod?.replace(/_/g, ' ').toLowerCase() ??
                      'verification method not recorded'}
                    )
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {nextEligible ? (
            <Alert variant="info" title="Next eligible dose">
              The minimum dosing interval of {activeConfig.minimumIntervalHours} hours has not yet
              elapsed since the last administration at{' '}
              {nextEligible.lastAdministeredAt
                ? formatDisplayDateTime(nextEligible.lastAdministeredAt)
                : '—'}
              . Next eligible time:{' '}
              <strong>{formatDisplayDateTime(nextEligible.nextTime.toISOString())}</strong> (in{' '}
              {Math.max(
                1,
                Math.ceil((nextEligible.nextTime.getTime() - now.getTime()) / 60_000),
              )}{' '}
              minutes).
            </Alert>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Weight and age</CardTitle>
                <CardDescription>
                  {weightBasedRule
                    ? 'This weight-based rule requires a weight from a saved growth measurement.'
                    : 'This rule is based on age or a fixed dose. Weight is not required.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {weightBasedRule ? (
                  growth.length === 0 ? (
                    <Alert variant="danger">
                      No growth measurement exists for {selectedChild.name}. Add a weight
                      measurement before calculating this weight-based dose.{' '}
                      <Link to="/growth" className="underline">
                        Go to growth tracking
                      </Link>
                    </Alert>
                  ) : (
                    <>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="weight-record">Weight measurement to use</Label>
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
                      </div>
                      {selectedGrowth ? (
                        <p className="text-sm">
                          Using <strong>{selectedGrowth.weightKg} kg</strong>, measured{' '}
                          {formatDisplayDate(selectedGrowth.measuredAt)}.
                        </p>
                      ) : null}
                      {staleInfo ? (
                        <Alert variant="warning" title="Weight measurement is old">
                          <p>
                            This weight was measured {staleInfo.days} days ago. Confirm it is still
                            appropriate to use.
                          </p>
                          <label className="mt-2 flex items-start gap-2 text-sm">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4"
                              checked={acknowledgeStale}
                              onChange={(event) => setAcknowledgeStale(event.target.checked)}
                            />
                            <span>
                              I confirm this weight may still be used for the calculation.
                            </span>
                          </label>
                        </Alert>
                      ) : null}
                    </>
                  )
                ) : (
                  <p className="text-sm text-text-secondary">
                    Latest weight:{' '}
                    {latestGrowth
                      ? `${latestGrowth.weightKg} kg (${formatDisplayDate(latestGrowth.measuredAt)})`
                      : 'not recorded'}
                    . The dose is resolved from the configured{' '}
                    {activeConfig.doseRule.type === 'AGE_BAND' ? 'age bands' : 'fixed dose'} using
                    the child's exact age.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Safety screening</CardTitle>
                <CardDescription>
                  Select any applicable screening items. BLOCK items prevent calculation; WARN
                  items require acknowledgement and remain in the result warnings.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {activeConfig.contraindications.length === 0 ? (
                  <p className="text-sm text-text-secondary">
                    No screening items are configured for this product. Review the product leaflet
                    and the child's medical history before use.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {activeConfig.contraindications.map((item) => (
                      <li key={item.code}>
                        <label className="flex min-h-11 items-start gap-3 rounded-xl border border-border p-3 text-sm">
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4"
                            checked={selectedCodes.includes(item.code)}
                            onChange={() => toggleCode(item.code)}
                          />
                          <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                            <span>{item.label}</span>
                            <Badge variant={item.severity === 'BLOCK' ? 'danger' : 'warning'}>
                              {item.severity === 'BLOCK' ? 'Blocks calculation' : 'Warning'}
                            </Badge>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <div>
            <Button
              onClick={() => void handleCalculate()}
              disabled={busy}
              size="lg"
              className="w-full sm:w-auto"
            >
              <Calculator className="h-5 w-5" aria-hidden="true" />
              {busy ? 'Calculating…' : 'Calculate dose'}
            </Button>
          </div>

          {calc && !calc.result.ok ? (
            <Alert variant="danger" title="Calculation blocked">
              <p>{calc.result.message}</p>
              {calc.result.code === 'WEIGHT_STALE_CONFIRMATION_REQUIRED' ? (
                <p className="mt-1">
                  Tick the confirmation checkbox in the Weight and age section, then calculate
                  again.
                </p>
              ) : null}
              {calc.result.earliestEligibleAt ? (
                <p className="mt-1">
                  Earliest eligible time:{' '}
                  <strong>{formatDisplayDateTime(calc.result.earliestEligibleAt)}</strong>.
                </p>
              ) : null}
              <p className="mt-1 text-xs opacity-80">Reference: {calc.result.code}</p>
            </Alert>
          ) : null}

          {calc && calc.result.ok ? (
            <Card className="border-primary/40">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Calculated result</CardTitle>
                  <Badge variant="primary">Configuration v{calc.result.configVersion}</Badge>
                </div>
                <CardDescription>
                  Calculated for {selectedChild.name}. This is a calculation record only and is not
                  an administration.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-secondary p-4">
                    <p className="text-sm text-text-secondary">Dose</p>
                    <p className="text-3xl font-bold text-primary-dark dark:text-primary">
                      {calc.result.doseMg} mg
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      Unrounded value (audit): {calc.result.doseMgUnrounded} mg
                    </p>
                  </div>
                  <div className="rounded-xl bg-secondary p-4">
                    <p className="text-sm text-text-secondary">Volume to measure</p>
                    <p className="text-3xl font-bold text-primary-dark dark:text-primary">
                      {calc.result.volumeMl} ml
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      Unrounded volume: {calc.result.volumeMlUnrounded} ml · rounded down to{' '}
                      {activeConfig.measurementIncrementMl} ml increments
                    </p>
                  </div>
                </div>

                <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-text-secondary">Age at calculation</dt>
                    <dd className="font-medium">
                      {calc.result.age.years} yr {calc.result.age.months} mo {calc.result.age.days}{' '}
                      d ({calc.result.ageMonths.toFixed(2)} months)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Weight used</dt>
                    <dd className="font-medium">
                      {calc.result.weightKg !== undefined
                        ? `${calc.result.weightKg} kg (measured ${calc.result.weightMeasuredAt ? formatDisplayDate(calc.result.weightMeasuredAt) : '—'})`
                        : 'Not required for this rule'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Dose rule</dt>
                    <dd className="font-medium">{calc.result.ruleType}</dd>
                  </div>
                  <div>
                    <dt className="text-text-secondary">Cumulative dose already recorded</dt>
                    <dd className="font-medium">
                      {calc.result.existingDailyDoseMg} mg
                      {calc.result.dailyLimitMg !== undefined
                        ? ` of ${calc.result.dailyLimitMg.toFixed(2)} mg limit`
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
              </CardContent>
            </Card>
          ) : null}

          {calc && calc.result.ok && !savedRecord ? (
            <Card>
              <CardHeader>
                <CardTitle>Save calculation record</CardTitle>
                <CardDescription>
                  Saving stores the calculation snapshot (product, concentration, weight, age,
                  configuration version). It does not mark the medication as administered.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="calc-episode">Link to illness episode (optional)</Label>
                    <Select
                      id="calc-episode"
                      value={episodeId}
                      onChange={(event) => setEpisodeId(event.target.value)}
                    >
                      <option value="">No episode linked</option>
                      {episodes.map((episode) => (
                        <option key={episode.id} value={episode.id}>
                          {formatDisplayDate(episode.startDate)}
                          {episode.endDate ? ` – ${formatDisplayDate(episode.endDate)}` : ' (ongoing)'}
                          {episode.symptoms && episode.symptoms.length > 0
                            ? ` · ${episode.symptoms.join(', ')}`
                            : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="calc-notes">Notes (optional)</Label>
                    <Input
                      id="calc-notes"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="e.g. fever noted"
                    />
                  </div>
                </div>
                <Button onClick={() => void handleSave()} disabled={busy}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Saving…' : 'Save calculation (not yet administered)'}
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {savedRecord ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Saved record</CardTitle>
                  <Badge
                    variant={savedRecord.status === 'ADMINISTERED' ? 'success' : 'primary'}
                  >
                    {savedRecord.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
                <CardDescription>
                  Saved at {formatDisplayDateTime(savedRecord.calculatedAt)}. Confirmation of
                  administration is a separate action.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {savedRecord.status === 'ADMINISTERED' ? (
                  <Alert variant="success" title="Administration confirmed">
                    Recorded as administered at{' '}
                    {savedRecord.administeredAt
                      ? formatDisplayDateTime(savedRecord.administeredAt)
                      : '—'}{' '}
                    · {savedRecord.administeredDoseMg} mg / {savedRecord.administeredVolumeMl} ml.
                    This administration now counts toward cumulative dose limits.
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
                      Confirm administered
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void handleMarkNotAdministered()}
                    >
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      Mark not administered
                    </Button>
                    <Button variant="ghost" onClick={() => void handleCancelRecord()}>
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      Cancel record
                    </Button>
                  </div>
                ) : (
                  <Alert variant="info">
                    Status: {savedRecord.status.replace(/_/g, ' ')}. This record is not counted as
                    an administration.
                  </Alert>
                )}
              </CardContent>
            </Card>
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
