import { useState, type Dispatch, type SetStateAction } from 'react';
import { Plus, Trash2 } from 'lucide-react';

import {
  createDraftConfig,
  updateDraftConfig,
  type ClinicalConfigDraftInput,
} from '@/database/repositories/clinicalConfig.repo';
import { SCREENING_CATALOG } from '@/engine/clinical-config/screening';
import {
  MEDICATION_LABELS,
  type ClinicalMedicationConfig,
  type CumulativeWindow,
  type DoseRule,
  type MedicationProduct,
} from '@/types/domain';
import { getErrorMessage } from '@/utils/errors';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useI18n } from '@/i18n';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface BandRow {
  min: string;
  max: string;
  dose: string;
}

interface ContraRow {
  code: string;
  label: string;
  severity: 'BLOCK' | 'WARN';
}

const RULE_OPTIONS: { value: DoseRule['type']; label: string }[] = [
  { value: 'MG_PER_KG', label: 'MG_PER_KG — dose per kilogram' },
  { value: 'WEIGHT_BAND', label: 'WEIGHT_BAND — dose by weight band' },
  { value: 'AGE_BAND', label: 'AGE_BAND — dose by age band' },
  { value: 'FIXED', label: 'FIXED — fixed dose' },
  { value: 'PRESCRIBED_ONLY', label: 'PRESCRIBED_ONLY — no calculation' },
];

function toBandRows(bands: { min: number; max: number; dose: number }[]): BandRow[] {
  return bands.length > 0
    ? bands.map((band) => ({ min: String(band.min), max: String(band.max), dose: String(band.dose) }))
    : [{ min: '', max: '', dose: '' }];
}

function numText(value?: number): string {
  return value !== undefined ? String(value) : '';
}

function initialWeightBands(config?: ClinicalMedicationConfig): BandRow[] {
  if (config?.doseRule.type !== 'WEIGHT_BAND') return toBandRows([]);
  return toBandRows(
    config.doseRule.bands.map((band) => ({
      min: band.minWeightKg,
      max: band.maxWeightKg,
      dose: band.doseMg,
    })),
  );
}

function initialAgeBands(config?: ClinicalMedicationConfig): BandRow[] {
  if (config?.doseRule.type !== 'AGE_BAND') return toBandRows([]);
  return toBandRows(
    config.doseRule.bands.map((band) => ({
      min: band.minAgeMonths,
      max: band.maxAgeMonths,
      dose: band.doseMg,
    })),
  );
}

export interface ConfigFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: MedicationProduct;
  existing?: ClinicalMedicationConfig;
  onSaved?: (config: ClinicalMedicationConfig) => void;
}

export function ConfigFormDialog({
  open,
  onOpenChange,
  product,
  existing,
  onSaved,
}: ConfigFormDialogProps) {
  const { t } = useI18n();
  const [ruleType, setRuleType] = useState<DoseRule['type'] | ''>(
    existing?.doseRule.type ?? '',
  );
  const [mgPerKg, setMgPerKg] = useState(
    existing?.doseRule.type === 'MG_PER_KG' ? String(existing.doseRule.doseMgPerKg) : '',
  );
  const [fixedDoseMg, setFixedDoseMg] = useState(
    existing?.doseRule.type === 'FIXED' ? String(existing.doseRule.doseMg) : '',
  );
  const [weightBands, setWeightBands] = useState<BandRow[]>(() => initialWeightBands(existing));
  const [ageBands, setAgeBands] = useState<BandRow[]>(() => initialAgeBands(existing));
  const [allowWeightBasedDosing, setAllowWeightBasedDosing] = useState(
    existing?.allowWeightBasedDosing ?? false,
  );

  const [minimumAgeMonths, setMinimumAgeMonths] = useState(
    numText(existing?.minimumAgeMonths),
  );
  const [maximumAgeMonths, setMaximumAgeMonths] = useState(
    numText(existing?.maximumAgeMonths),
  );
  const [minimumWeightKg, setMinimumWeightKg] = useState(numText(existing?.minimumWeightKg));
  const [maximumWeightKg, setMaximumWeightKg] = useState(numText(existing?.maximumWeightKg));
  const [maximumSingleDoseMg, setMaximumSingleDoseMg] = useState(
    numText(existing?.maximumSingleDoseMg),
  );
  const [maximumSingleDoseMgPerKg, setMaximumSingleDoseMgPerKg] = useState(
    numText(existing?.maximumSingleDoseMgPerKg),
  );
  const [maximumDailyDoseMg, setMaximumDailyDoseMg] = useState(
    numText(existing?.maximumDailyDoseMg),
  );
  const [maximumDailyDoseMgPerKg, setMaximumDailyDoseMgPerKg] = useState(
    numText(existing?.maximumDailyDoseMgPerKg),
  );
  const [cumulativeWindow, setCumulativeWindow] = useState<CumulativeWindow>(
    existing?.cumulativeWindow ?? 'ROLLING_24H',
  );
  const [minimumIntervalHours, setMinimumIntervalHours] = useState(
    numText(existing?.minimumIntervalHours),
  );
  const [maximumAdministrationsPerDay, setMaximumAdministrationsPerDay] = useState(
    numText(existing?.maximumAdministrationsPerDay),
  );

  const [contraindications, setContraindications] = useState<ContraRow[]>(
    () => existing?.contraindications.map((item) => ({ ...item })) ?? [],
  );
  const [suggestionCode, setSuggestionCode] = useState('');
  const [clinicalReference, setClinicalReference] = useState(existing?.clinicalReference ?? '');
  const [referenceVersion, setReferenceVersion] = useState(existing?.referenceVersion ?? '');
  const [referenceNotes, setReferenceNotes] = useState(existing?.referenceNotes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const suggestions = SCREENING_CATALOG[product.medicationId];

  const updateBand = (
    setter: Dispatch<SetStateAction<BandRow[]>>,
    index: number,
    key: keyof BandRow,
    value: string,
  ) => {
    setter((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  };

  const addSuggestion = (code: string) => {
    setSuggestionCode(code);
    if (!code) return;
    const suggestion = suggestions.find((item) => item.code === code);
    if (!suggestion) return;
    setContraindications((rows) => {
      if (rows.some((row) => row.code === suggestion.code)) return rows;
      return [...rows, { code: suggestion.code, label: suggestion.label, severity: 'WARN' }];
    });
  };

  const submit = async () => {
    setError('');
    if (!ruleType) {
      setError('Select a dose rule type.');
      return;
    }

    const numericStrings: [string, string][] = [
      ['Minimum age', minimumAgeMonths],
      ['Maximum age', maximumAgeMonths],
      ['Minimum weight', minimumWeightKg],
      ['Maximum weight', maximumWeightKg],
      ['Maximum single dose', maximumSingleDoseMg],
      ['Maximum single dose per kg', maximumSingleDoseMgPerKg],
      ['Maximum daily dose', maximumDailyDoseMg],
      ['Maximum daily dose per kg', maximumDailyDoseMgPerKg],
      ['Minimum interval', minimumIntervalHours],
      ['Maximum administrations per day', maximumAdministrationsPerDay],
    ];
    for (const [label, value] of numericStrings) {
      if (value.trim() !== '' && !Number.isFinite(Number(value))) {
        setError(`${label} must be a number.`);
        return;
      }
    }

    let doseRule: DoseRule;
    if (ruleType === 'MG_PER_KG') {
      if (!Number.isFinite(Number(mgPerKg)) || mgPerKg.trim() === '') {
        setError('Enter a valid dose per kg.');
        return;
      }
      doseRule = { type: 'MG_PER_KG', doseMgPerKg: Number(mgPerKg) };
    } else if (ruleType === 'FIXED') {
      if (!Number.isFinite(Number(fixedDoseMg)) || fixedDoseMg.trim() === '') {
        setError('Enter a valid fixed dose.');
        return;
      }
      doseRule = { type: 'FIXED', doseMg: Number(fixedDoseMg) };
    } else if (ruleType === 'WEIGHT_BAND') {
      if (weightBands.some((row) => Object.values(row).some((value) => value.trim() === ''))) {
        setError('Complete every weight band row (minimum, maximum and dose).');
        return;
      }
      doseRule = {
        type: 'WEIGHT_BAND',
        bands: weightBands.map((row) => ({
          minWeightKg: Number(row.min),
          maxWeightKg: Number(row.max),
          doseMg: Number(row.dose),
        })),
      };
    } else if (ruleType === 'AGE_BAND') {
      if (ageBands.some((row) => Object.values(row).some((value) => value.trim() === ''))) {
        setError('Complete every age band row (minimum, maximum and dose).');
        return;
      }
      doseRule = {
        type: 'AGE_BAND',
        bands: ageBands.map((row) => ({
          minAgeMonths: Number(row.min),
          maxAgeMonths: Number(row.max),
          doseMg: Number(row.dose),
        })),
      };
    } else {
      doseRule = { type: 'PRESCRIBED_ONLY' };
    }

    const optionalNumber = (value: string): number | undefined =>
      value.trim() === '' ? undefined : Number(value);

    const input: ClinicalConfigDraftInput = {
      doseRule,
      allowWeightBasedDosing:
        product.medicationId === 'CETIRIZINE' && ruleType === 'MG_PER_KG'
          ? allowWeightBasedDosing
          : undefined,
      minimumAgeMonths: optionalNumber(minimumAgeMonths),
      maximumAgeMonths: optionalNumber(maximumAgeMonths),
      minimumWeightKg: optionalNumber(minimumWeightKg),
      maximumWeightKg: optionalNumber(maximumWeightKg),
      maximumSingleDoseMg: optionalNumber(maximumSingleDoseMg),
      maximumSingleDoseMgPerKg: optionalNumber(maximumSingleDoseMgPerKg),
      maximumDailyDoseMg: optionalNumber(maximumDailyDoseMg),
      maximumDailyDoseMgPerKg: optionalNumber(maximumDailyDoseMgPerKg),
      cumulativeWindow,
      minimumIntervalHours: optionalNumber(minimumIntervalHours),
      maximumAdministrationsPerDay: optionalNumber(maximumAdministrationsPerDay),
      contraindications: contraindications.map((row) => ({
        code: row.code.trim(),
        label: row.label.trim(),
        severity: row.severity,
      })),
      clinicalReference: clinicalReference.trim(),
      referenceVersion: referenceVersion.trim(),
      referenceNotes: referenceNotes.trim() || undefined,
    };

    setBusy(true);
    try {
      const saved = existing
        ? await updateDraftConfig(existing.id, input)
        : await createDraftConfig(product.id, input);
      onOpenChange(false);
      onSaved?.(saved);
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
      title={existing ? `${t('Edit draft configuration')} v${existing.version}` : t('New draft clinical configuration')}
      description={`${MEDICATION_LABELS[product.medicationId]} · ${
        product.brandName ?? t('Unnamed product')
      } · ${product.concentrationMg} mg / ${product.concentrationVolumeMl} ml`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? t('Saving…') : t('Save draft')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <Alert variant="info">
          Enter only values you have verified against the product leaflet or a healthcare
          professional. Saving creates a DRAFT; it cannot calculate doses until it is verified and
          activated.
        </Alert>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('Dose rule')}</h3>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="config-rule-type">{t('Rule type')}</Label>
            <Select
              id="config-rule-type"
              value={ruleType}
              onChange={(event) => setRuleType(event.target.value as DoseRule['type'] | '')}
            >
              <option value="">{t('Select a dose rule type…')}</option>
              {RULE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          {ruleType === 'MG_PER_KG' ? (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="config-mg-per-kg">{t('Dose (mg per kg)')}</Label>
                <Input
                  id="config-mg-per-kg"
                  type="number"
                  step="0.001"
                  value={mgPerKg}
                  onChange={(event) => setMgPerKg(event.target.value)}
                />
              </div>
              {product.medicationId === 'CETIRIZINE' ? (
                <div className="rounded-xl border border-warning/40 bg-warning-bg p-3 text-sm">
                  <p>
                    Cetirizine weight-based dosing is blocked unless explicitly authorised. It
                    requires the flag below, verification method PROFESSIONAL_REVIEW, and a
                    clinical reference that supports weight-based dosing.
                  </p>
                  <label className="mt-2 flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4"
                      checked={allowWeightBasedDosing}
                      onChange={(event) => setAllowWeightBasedDosing(event.target.checked)}
                    />
                    <span>{t('Allow weight-based dosing for cetirizine (requires professional review).')}</span>
                  </label>
                </div>
              ) : null}
            </>
          ) : null}

          {ruleType === 'FIXED' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-fixed-dose">{t('Fixed dose (mg)')}</Label>
              <Input
                id="config-fixed-dose"
                type="number"
                step="0.01"
                value={fixedDoseMg}
                onChange={(event) => setFixedDoseMg(event.target.value)}
              />
            </div>
          ) : null}

          {ruleType === 'WEIGHT_BAND' ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-text-secondary">
                Weight bands: lower bound inclusive, upper bound exclusive. Bands must be
                contiguous and non-overlapping.
              </p>
              {weightBands.map((row, index) => (
                <div key={index} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`weight-band-min-${index}`}>{t('Min kg')}</Label>
                    <Input
                      id={`weight-band-min-${index}`}
                      type="number"
                      step="0.01"
                      value={row.min}
                      onChange={(event) =>
                        updateBand(setWeightBands, index, 'min', event.target.value)
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`weight-band-max-${index}`}>{t('Max kg (excl.)')}</Label>
                    <Input
                      id={`weight-band-max-${index}`}
                      type="number"
                      step="0.01"
                      value={row.max}
                      onChange={(event) =>
                        updateBand(setWeightBands, index, 'max', event.target.value)
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`weight-band-dose-${index}`}>{t('Dose mg')}</Label>
                    <Input
                      id={`weight-band-dose-${index}`}
                      type="number"
                      step="0.01"
                      value={row.dose}
                      onChange={(event) =>
                        updateBand(setWeightBands, index, 'dose', event.target.value)
                      }
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove weight band"
                    disabled={weightBands.length <= 1}
                    onClick={() =>
                      setWeightBands((rows) => rows.filter((_, i) => i !== index))
                    }
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => setWeightBands((rows) => [...rows, { min: '', max: '', dose: '' }])}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('Add weight band')}
              </Button>
            </div>
          ) : null}

          {ruleType === 'AGE_BAND' ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-text-secondary">
                Age bands in months: lower bound inclusive, upper bound exclusive. Bands must be
                contiguous and non-overlapping.
              </p>
              {ageBands.map((row, index) => (
                <div key={index} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`age-band-min-${index}`}>{t('Min months')}</Label>
                    <Input
                      id={`age-band-min-${index}`}
                      type="number"
                      step="0.1"
                      value={row.min}
                      onChange={(event) => updateBand(setAgeBands, index, 'min', event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`age-band-max-${index}`}>{t('Max months (excl.)')}</Label>
                    <Input
                      id={`age-band-max-${index}`}
                      type="number"
                      step="0.1"
                      value={row.max}
                      onChange={(event) => updateBand(setAgeBands, index, 'max', event.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`age-band-dose-${index}`}>{t('Dose mg')}</Label>
                    <Input
                      id={`age-band-dose-${index}`}
                      type="number"
                      step="0.01"
                      value={row.dose}
                      onChange={(event) => updateBand(setAgeBands, index, 'dose', event.target.value)}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove age band"
                    disabled={ageBands.length <= 1}
                    onClick={() => setAgeBands((rows) => rows.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => setAgeBands((rows) => [...rows, { min: '', max: '', dose: '' }])}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('Add age band')}
              </Button>
            </div>
          ) : null}

          {ruleType === 'PRESCRIBED_ONLY' ? (
            <Alert variant="info">
              PRESCRIBED_ONLY configurations are implemented for completeness but never calculate a
              dose. The calculator will show that dosing must follow a prescription or healthcare
              professional instructions.
            </Alert>
          ) : null}
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">{t('Eligibility and limits')}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-min-age">{t('Minimum age (months)')}</Label>
              <Input
                id="config-min-age"
                type="number"
                step="0.1"
                value={minimumAgeMonths}
                onChange={(event) => setMinimumAgeMonths(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-age">{t('Maximum age (months)')}</Label>
              <Input
                id="config-max-age"
                type="number"
                step="0.1"
                value={maximumAgeMonths}
                onChange={(event) => setMaximumAgeMonths(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-cumulative-window">{t('Cumulative window')}</Label>
              <Select
                id="config-cumulative-window"
                value={cumulativeWindow}
                onChange={(event) =>
                  setCumulativeWindow(event.target.value as CumulativeWindow)
                }
              >
                <option value="ROLLING_24H">{t('Rolling 24 hours')}</option>
                <option value="CALENDAR_DAY">{t('Calendar day (local midnight)')}</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-min-weight">{t('Minimum weight (kg)')}</Label>
              <Input
                id="config-min-weight"
                type="number"
                step="0.01"
                value={minimumWeightKg}
                onChange={(event) => setMinimumWeightKg(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-weight">{t('Maximum weight (kg)')}</Label>
              <Input
                id="config-max-weight"
                type="number"
                step="0.01"
                value={maximumWeightKg}
                onChange={(event) => setMaximumWeightKg(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-single">{t('Maximum single dose (mg)')}</Label>
              <Input
                id="config-max-single"
                type="number"
                step="0.01"
                value={maximumSingleDoseMg}
                onChange={(event) => setMaximumSingleDoseMg(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-single-kg">{t('Maximum single dose (mg/kg)')}</Label>
              <Input
                id="config-max-single-kg"
                type="number"
                step="0.01"
                value={maximumSingleDoseMgPerKg}
                onChange={(event) => setMaximumSingleDoseMgPerKg(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-daily">{t('Maximum daily dose (mg)')}</Label>
              <Input
                id="config-max-daily"
                type="number"
                step="0.01"
                value={maximumDailyDoseMg}
                onChange={(event) => setMaximumDailyDoseMg(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-daily-kg">{t('Maximum daily dose (mg/kg)')}</Label>
              <Input
                id="config-max-daily-kg"
                type="number"
                step="0.01"
                value={maximumDailyDoseMgPerKg}
                onChange={(event) => setMaximumDailyDoseMgPerKg(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-min-interval">{t('Minimum interval (hours)')}</Label>
              <Input
                id="config-min-interval"
                type="number"
                step="0.1"
                value={minimumIntervalHours}
                onChange={(event) => setMinimumIntervalHours(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-max-admins">{t('Maximum administrations per window')}</Label>
              <Input
                id="config-max-admins"
                type="number"
                step="1"
                value={maximumAdministrationsPerDay}
                onChange={(event) => setMaximumAdministrationsPerDay(event.target.value)}
              />
            </div>
          </div>
          <p className="text-xs text-text-secondary">
            Blank fields are stored as not configured. Activation requires a maximum daily dose and
            at least one of minimum interval or maximum administrations per window.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{t('Contraindications and warnings')}</h3>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-56 flex-1 flex-col gap-1.5">
              <Label htmlFor="config-suggestion">{t('Add screening item (label only)')}</Label>
              <Select
                id="config-suggestion"
                value={suggestionCode}
                onChange={(event) => addSuggestion(event.target.value)}
              >
                <option value="">{t('Choose a screening item…')}</option>
                {suggestions.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setContraindications((rows) => [
                  ...rows,
                  { code: '', label: '', severity: 'WARN' },
                ])
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add custom item
            </Button>
          </div>
          {contraindications.length === 0 ? (
            <p className="text-sm text-text-secondary">{t('No contraindications added yet.')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {contraindications.map((row, index) => (
                <li key={index} className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto_auto] sm:items-end">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`contra-code-${index}`}>{t('Code')}</Label>
                    <Input
                      id={`contra-code-${index}`}
                      value={row.code}
                      onChange={(event) =>
                        setContraindications((rows) =>
                          rows.map((item, i) =>
                            i === index ? { ...item, code: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`contra-label-${index}`}>{t('Label')}</Label>
                    <Input
                      id={`contra-label-${index}`}
                      value={row.label}
                      onChange={(event) =>
                        setContraindications((rows) =>
                          rows.map((item, i) =>
                            i === index ? { ...item, label: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`contra-severity-${index}`}>{t('Severity')}</Label>
                    <Select
                      id={`contra-severity-${index}`}
                      value={row.severity}
                      onChange={(event) =>
                        setContraindications((rows) =>
                          rows.map((item, i) =>
                            i === index
                              ? { ...item, severity: event.target.value as 'BLOCK' | 'WARN' }
                              : item,
                          ),
                        )
                      }
                    >
                      <option value="WARN">{t('WARN — warning only')}</option>
                      <option value="BLOCK">{t('BLOCK — prevent calculation')}</option>
                    </Select>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove contraindication"
                    onClick={() =>
                      setContraindications((rows) => rows.filter((_, i) => i !== index))
                    }
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-text-secondary">
            Severity is a clinical decision. Review every item and choose BLOCK or WARN explicitly.
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">{t('Clinical source')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-reference">{t('Clinical reference')}</Label>
              <Input
                id="config-reference"
                value={clinicalReference}
                onChange={(event) => setClinicalReference(event.target.value)}
                placeholder={t('e.g. product leaflet title')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="config-reference-version">{t('Reference version / edition')}</Label>
              <Input
                id="config-reference-version"
                value={referenceVersion}
                onChange={(event) => setReferenceVersion(event.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="config-reference-notes">{t('Reference notes (optional)')}</Label>
            <Textarea
              id="config-reference-notes"
              rows={2}
              value={referenceNotes}
              onChange={(event) => setReferenceNotes(event.target.value)}
            />
          </div>
        </section>
      </div>
    </Dialog>
  );
}
