import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Baby,
  CalendarDays,
  FileText,
  Pill,
  Plus,
  Ruler,
  Scale,
  Syringe,
  UserPlus,
} from 'lucide-react';

import { listClinicalConfigs } from '@/database/repositories/clinicalConfig.repo';
import { listChildren } from '@/database/repositories/children.repo';
import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { listProducts } from '@/database/repositories/products.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { AvailabilityBadge, MedicationRecordStatusBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { buttonClasses } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { availabilityMessage, getConfigAvailability, type ConfigAvailability } from '@/services/medication.service';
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
          title="Dashboard"
          description="A personal, local-first record of your children's growth and medication."
        />
        <EmptyState
          icon={<Baby className="h-10 w-10" aria-hidden="true" />}
          title={allChildren.length === 0 ? 'No child profiles yet' : 'No child selected'}
          description="Create a child profile to begin. This application never creates sample or fake child records automatically. All records stay on this device."
          action={
            <Link to="/children" className={buttonClasses()}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add a child profile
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
      return 'Age unavailable';
    }
  })();
  const recentMedications = medications.slice(0, 5);
  const weightChange =
    latest && previous ? Number((latest.weightKg - previous.weightKg).toFixed(2)) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Dashboard"
        description={`${selectedChild.name} · ${age} · Born ${formatDisplayDate(selectedChild.dateOfBirth)}`}
        actions={
          <>
            <Link to="/growth" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add measurement
            </Link>
            <Link to="/medication" className={buttonClasses({ size: 'sm' })}>
              <Pill className="h-4 w-4" aria-hidden="true" />
              Dosage calculator
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Current age</CardDescription>
            <CardTitle className="text-2xl">{age}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Latest weight</CardDescription>
            <CardTitle className="text-2xl">
              {latest ? `${latest.weightKg} kg` : '—'}
            </CardTitle>
          </CardHeader>
          {weightChange !== undefined ? (
            <p className="text-xs text-text-secondary">
              {weightChange >= 0 ? '+' : ''}
              {weightChange} kg from previous
            </p>
          ) : null}
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Latest height / length</CardDescription>
            <CardTitle className="text-2xl">
              {latest?.heightCm !== undefined ? `${latest.heightCm} cm` : '—'}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Last measurement</CardDescription>
            <CardTitle className="text-lg">
              {latest ? formatDisplayDate(latest.measuredAt) : 'Not recorded'}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Growth summary</CardTitle>
            <CardDescription>
              {growth.length === 0
                ? 'No measurements recorded for this child yet.'
                : `${growth.length} measurement${growth.length === 1 ? '' : 's'} recorded.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {latest ? (
              <ul className="flex flex-col gap-2 text-sm">
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-text-secondary">
                    <Scale className="h-4 w-4" aria-hidden="true" />
                    Weight
                  </span>
                  <span className="font-medium">{latest.weightKg} kg</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-text-secondary">
                    <Ruler className="h-4 w-4" aria-hidden="true" />
                    Height / length
                  </span>
                  <span className="font-medium">
                    {latest.heightCm !== undefined ? `${latest.heightCm} cm` : 'Not recorded'}
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-text-secondary">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    Last measurement
                  </span>
                  <span className="font-medium">{formatDisplayDate(latest.measuredAt)}</span>
                </li>
              </ul>
            ) : (
              <Link to="/growth" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add the first measurement
              </Link>
            )}
            <p className="text-xs text-text-secondary">
              Growth assessment reference data is not configured. No percentile or z-score
              interpretation is applied.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Medication calculator shortcuts</CardTitle>
            <CardDescription>
              Calculations are available only for products with an ACTIVE, VERIFIED configuration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2">
              {CANONICAL_INGREDIENTS.map((medicationId) => {
                const summary = summarizeMedication(medicationId, products, configs);
                return (
                  <li
                    key={medicationId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{MEDICATION_LABELS[medicationId]}</p>
                      <p className="text-xs text-text-secondary">
                        {MEDICATION_PURPOSES[medicationId].join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <AvailabilityBadge state={summary.state} />
                      {summary.state === 'ACTIVE' ? (
                        <Link
                          to="/medication"
                          className={buttonClasses({ size: 'sm', variant: 'outline' })}
                        >
                          Open calculator
                        </Link>
                      ) : (
                        <Link
                          to="/settings#clinical"
                          className={buttonClasses({ size: 'sm', variant: 'ghost' })}
                        >
                          Configure
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {CANONICAL_INGREDIENTS.every(
              (medicationId) => summarizeMedication(medicationId, products, configs).state !== 'ACTIVE',
            ) ? (
              <Alert variant="warning">
                {availabilityMessage('NO_CONFIGURATION')} Add a product and verify its clinical
                configuration in Settings before using the calculators.
              </Alert>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent medication history</CardTitle>
          <CardDescription>
            Recent calculations and administration records for {selectedChild.name}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentMedications.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No medication records yet. Calculated doses and confirmed administrations will appear
              here separately.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {recentMedications.map((record) => (
                <li
                  key={record.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <Syringe className="h-4 w-4 text-primary" aria-hidden="true" />
                      {MEDICATION_LABELS[record.medicationId]} · {record.productName}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {formatDisplayDateTime(record.administeredAt ?? record.calculatedAt)}
                      {record.status === 'ADMINISTERED'
                        ? ` · ${record.administeredDoseMg ?? '—'} mg / ${record.administeredVolumeMl ?? '—'} ml`
                        : record.calculatedVolumeMl !== undefined
                          ? ` · calculated ${record.calculatedVolumeMl} ml`
                          : ''}
                    </p>
                  </div>
                  <MedicationRecordStatusBadge status={record.status} />
                </li>
              ))}
            </ul>
          )}
          <Link to="/history" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
            View all history
          </Link>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link to="/reports" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
          <FileText className="h-4 w-4" aria-hidden="true" />
          Reports & export
        </Link>
      </div>

      <Alert variant="info" title="Personal record-keeping aid">
        This application does not diagnose, prescribe or replace a doctor or pharmacist. Always
        follow the product leaflet and advice from a healthcare professional.
      </Alert>
    </div>
  );
}
