import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pill, Settings2, ShieldAlert, Syringe } from 'lucide-react';

import { listClinicalConfigs } from '@/database/repositories/clinicalConfig.repo';
import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { listProducts } from '@/database/repositories/products.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { AvailabilityBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { buttonClasses } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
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
} from '@/types/domain';
import { calculateAge, formatAge, formatDisplayDate } from '@/utils/date';
import { getEmergencyNote } from '@/utils/preferences';

export function MedicationPage() {
  const { selectedChild } = useSelectedChild();
  const childId = selectedChild?.id ?? '';
  const products = useLiveQuery(() => listProducts(false), [], [] as MedicationProduct[]) ?? [];
  const configs =
    useLiveQuery(() => listClinicalConfigs(), [], [] as ClinicalMedicationConfig[]) ?? [];
  const growth =
    useLiveQuery(
      () => (childId ? listGrowthByChild(childId) : Promise.resolve([])),
      [childId],
      [] as GrowthRecord[],
    ) ?? [];

  const latest = growth[growth.length - 1];

  if (!selectedChild) {
    return (
      <div>
        <PageHeader title="Dosage calculator" description="Select a child to begin." />
        <EmptyState
          icon={<Syringe className="h-10 w-10" aria-hidden="true" />}
          title="No child selected"
          description="Create a child profile first. Dosage calculations require a child profile and an ACTIVE, VERIFIED clinical configuration."
          action={
            <Link to="/children" className={buttonClasses()}>
              Go to children
            </Link>
          }
        />
      </div>
    );
  }

  const ageText = (() => {
    try {
      return formatAge(calculateAge(selectedChild.dateOfBirth, new Date()));
    } catch {
      return 'Age unavailable';
    }
  })();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Dosage calculator"
        description={`${selectedChild.name} · ${ageText}${
          latest
            ? ` · Latest weight ${latest.weightKg} kg (${formatDisplayDate(latest.measuredAt)})`
            : ' · No weight measured yet'
        }`}
        actions={
          <Link to="/settings#clinical" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Clinical configurations
          </Link>
        }
      />

      <Alert variant="danger" title="Emergency guidance">
        <p>
          If you suspect an overdose, or the child has difficulty breathing, is unconscious, has a
          seizure, or has a severe allergic reaction, seek urgent medical assessment or emergency
          services immediately. This application does not diagnose, prescribe or replace a doctor or
          pharmacist.
        </p>
        {getEmergencyNote() ? <p className="mt-1">Emergency note: {getEmergencyNote()}</p> : null}
      </Alert>

      <Alert variant="info" title="Medication calculation safety">
        Calculations are available only for products with an ACTIVE, VERIFIED clinical
        configuration. A calculated dose is never treated as administered. Dosage values are never
        pre-filled; they must be entered and verified from the product leaflet or by a healthcare
        professional.
      </Alert>

      <div className="grid gap-4 lg:grid-cols-3">
        {CANONICAL_INGREDIENTS.map((medicationId) => {
          const medProducts = products.filter(
            (product) => product.medicationId === medicationId && !product.archived,
          );
          const activeProducts = medProducts.filter((product) =>
            configs.some((config) => config.productId === product.id && config.status === 'ACTIVE'),
          );
          const relevantIds = new Set(medProducts.map((product) => product.id));
          const state: ConfigAvailability =
            activeProducts.length > 0
              ? 'ACTIVE'
              : getConfigAvailability(configs.filter((config) => relevantIds.has(config.productId)));

          return (
            <Card key={medicationId} className="flex flex-col gap-3">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-primary">
                      <Pill className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <CardTitle>{MEDICATION_LABELS[medicationId]}</CardTitle>
                  </div>
                  <AvailabilityBadge state={state} />
                </div>
                <CardDescription>{MEDICATION_PURPOSES[medicationId].join(' · ')}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                {state === 'ACTIVE' ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-sm text-text-secondary">
                      Select the exact product you are using:
                    </p>
                    {activeProducts.map((product) => (
                      <Link
                        key={product.id}
                        to={`/medication/${product.id}`}
                        className={buttonClasses({ variant: 'secondary', className: 'w-full justify-start' })}
                      >
                        <Syringe className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 text-left">
                          {product.brandName ?? MEDICATION_LABELS[medicationId]}
                          <span className="block text-xs font-normal opacity-80">
                            {product.concentrationMg} mg / {product.concentrationVolumeMl} ml
                          </span>
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Alert variant="warning">
                      <p>{availabilityMessage(state)}</p>
                      <p className="mt-1">
                        A clinical configuration must be created, verified against a reliable source
                        and activated before calculation is allowed. No generic formula is
                        substituted.
                      </p>
                    </Alert>
                    <Link
                      to="/settings#clinical"
                      className={buttonClasses({ variant: 'outline', size: 'sm', className: 'self-start' })}
                    >
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      Manage clinical configuration
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Medication rules in version 1.0</CardTitle>
          <CardDescription>
            Only paracetamol, ibuprofen and cetirizine are supported. Each medication has its own
            independent configuration and safety rules. Cough syrups, antibiotics, decongestants
            and other antihistamines are not supported.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
