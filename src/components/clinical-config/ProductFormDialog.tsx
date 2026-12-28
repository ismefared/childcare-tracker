import { useState } from 'react';

import { createProduct, updateProduct } from '@/database/repositories/products.repo';
import {
  CANONICAL_INGREDIENTS,
  FORMULATIONS,
  FORMULATION_LABELS,
  MEDICATION_LABELS,
  type CanonicalIngredient,
  type Formulation,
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

export interface ProductFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: MedicationProduct;
  onSaved?: (product: MedicationProduct) => void;
}

function parseOptionalNumber(value: string): number {
  return value.trim() === '' ? Number.NaN : Number(value);
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  onSaved,
}: ProductFormDialogProps) {
  const { t } = useI18n();
  const [medicationId, setMedicationId] = useState<CanonicalIngredient>(
    product?.medicationId ?? 'PARACETAMOL',
  );
  const [brandName, setBrandName] = useState(product?.brandName ?? '');
  const [registrationNumber, setRegistrationNumber] = useState(
    product?.registrationNumber ?? '',
  );
  const [formulation, setFormulation] = useState<Formulation>(
    product?.formulation ?? 'ORAL_SUSPENSION',
  );
  const [concentrationMg, setConcentrationMg] = useState(
    product ? String(product.concentrationMg) : '',
  );
  const [concentrationVolumeMl, setConcentrationVolumeMl] = useState(
    product ? String(product.concentrationVolumeMl) : '',
  );
  const [measurementIncrementMl, setMeasurementIncrementMl] = useState(
    product ? String(product.measurementIncrementMl) : '',
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    const mg = parseOptionalNumber(concentrationMg);
    const volume = parseOptionalNumber(concentrationVolumeMl);
    const increment = parseOptionalNumber(measurementIncrementMl);
    if (!Number.isFinite(mg) || !Number.isFinite(volume) || !Number.isFinite(increment)) {
      setError('Enter valid positive numbers for concentration and measurement increment.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        brandName: brandName.trim() || undefined,
        registrationNumber: registrationNumber.trim() || undefined,
        formulation,
        concentrationMg: mg,
        concentrationVolumeMl: volume,
        measurementIncrementMl: increment,
      };
      const saved = product
        ? await updateProduct(product.id, payload)
        : await createProduct({ medicationId, ...payload });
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
      title={product ? t('Edit medication product') : t('Add medication product')}
      description={t('Enter the exact product details from its label and leaflet. These values are snapshotted into each configuration when it is created.')}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? t('Saving…') : t('Save product')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-medication">{t('Medication')}</Label>
            <Select
              id="product-medication"
              value={medicationId}
              disabled={Boolean(product)}
              onChange={(event) => setMedicationId(event.target.value as CanonicalIngredient)}
            >
              {CANONICAL_INGREDIENTS.map((item) => (
                <option key={item} value={item}>
                  {t(MEDICATION_LABELS[item])}
                </option>
              ))}
            </Select>
            {product ? (
              <p className="text-xs text-text-secondary">
                {t('Medication cannot be changed on an existing product.')}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-brand">{t('Brand name (optional)')}</Label>
            <Input
              id="product-brand"
              value={brandName}
              onChange={(event) => setBrandName(event.target.value)}
              placeholder={t('As printed on the label')}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-registration">
            {t('KKM registration number (MAL, optional)')}
          </Label>
          <Input
            id="product-registration"
            value={registrationNumber}
            onChange={(event) => setRegistrationNumber(event.target.value)}
            placeholder={t('Copy exactly from the product carton, e.g. MALxxxxxxxxxAC')}
          />
          <p className="text-xs text-text-secondary">
            {t('Verify the registration number and product details against the official NPRA/KKM product record or the carton before relying on them.')}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-formulation">{t('Formulation')}</Label>
          <Select
            id="product-formulation"
            value={formulation}
            onChange={(event) => setFormulation(event.target.value as Formulation)}
          >
            {FORMULATIONS.map((item) => (
              <option key={item} value={item}>
                {t(FORMULATION_LABELS[item])}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-mg">{t('Concentration (mg per volume)')}</Label>
            <Input
              id="product-mg"
              type="number"
              inputMode="decimal"
              step="0.01"
              value={concentrationMg}
              onChange={(event) => setConcentrationMg(event.target.value)}
              placeholder={t('e.g. 120')}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-volume">{t('Per volume (ml)')}</Label>
            <Input
              id="product-volume"
              type="number"
              inputMode="decimal"
              step="0.01"
              value={concentrationVolumeMl}
              onChange={(event) => setConcentrationVolumeMl(event.target.value)}
              placeholder={t('e.g. 5')}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-increment">{t('Measurement increment (ml)')}</Label>
          <Input
            id="product-increment"
            type="number"
            inputMode="decimal"
            step="0.01"
            value={measurementIncrementMl}
            onChange={(event) => setMeasurementIncrementMl(event.target.value)}
            placeholder={t('e.g. 0.25 for a 0.25 ml syringe increment')}
          />
          <p className="text-xs text-text-secondary">
            {t('The rounding policy floors the calculated volume to this increment and never rounds up.')}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
