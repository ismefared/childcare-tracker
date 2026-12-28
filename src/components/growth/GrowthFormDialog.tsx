import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { createGrowth, updateGrowth } from '@/database/repositories/growth.repo';
import type { GrowthRecord } from '@/types/domain';
import { isFutureLocalDate, isValidDateString } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/i18n';

const schema = z.object({
  measuredAt: z
    .string()
    .refine(
      (value) => isValidDateString(value) && !isFutureLocalDate(value),
      'Enter a valid measurement date that is not in the future.',
    ),
  weightKg: z
    .number()
    .finite('Weight is required.')
    .positive('Weight must be greater than 0 kg.'),
  heightCm: z
    .string()
    .refine(
      (value) => value.trim() === '' || (Number(value) > 0 && Number.isFinite(Number(value))),
      'Height/length must be a positive number in centimetres, or left empty.',
    ),
  measurementType: z.enum(['STANDING_HEIGHT', 'RECUMBENT_LENGTH']),
  notes: z.string(),
});

type FormValues = z.infer<typeof schema>;

export interface GrowthFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  childId: string;
  record?: GrowthRecord;
  onSaved?: (record: GrowthRecord) => void;
}

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function toDefaults(record?: GrowthRecord): FormValues {
  return {
    measuredAt: record?.measuredAt ?? today(),
    weightKg: record?.weightKg ?? Number.NaN,
    heightCm: record?.heightCm !== undefined ? String(record.heightCm) : '',
    measurementType: record?.measurementType ?? 'RECUMBENT_LENGTH',
    notes: record?.notes ?? '',
  };
}

export function GrowthFormDialog({
  open,
  onOpenChange,
  childId,
  record,
  onSaved,
}: GrowthFormDialogProps) {
  const { t } = useI18n();
  const formId = useId();
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(record),
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError('');
    try {
      const payload = {
        measuredAt: values.measuredAt,
        weightKg: Number(values.weightKg.toFixed(3)),
        heightCm:
          values.heightCm.trim() === '' ? undefined : Number(Number(values.heightCm).toFixed(2)),
        measurementType: values.measurementType,
        notes: values.notes,
      };
      const saved = record
        ? await updateGrowth(record.id, payload)
        : await createGrowth({ childId, ...payload });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      setServerError(getErrorMessage(error));
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={record ? t('Correct measurement') : t('Add growth measurement')}
      description={
        record
          ? t('Corrections are recorded with an audit trail. Historical values are never overwritten silently.')
          : t('Each measurement is saved as a new historical record.')
      }
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            {isSubmitting ? t('Saving…') : t('Save measurement')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {serverError ? <Alert variant="danger">{serverError}</Alert> : null}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="growth-date">{t('Measurement date')}</Label>
          <Input
            id="growth-date"
            type="date"
            max={today()}
            {...register('measuredAt')}
            aria-invalid={Boolean(errors.measuredAt)}
          />
          {errors.measuredAt ? (
            <p className="text-sm text-danger">{errors.measuredAt.message}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="growth-weight">{t('Weight (kg)')}</Label>
            <Input
              id="growth-weight"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              {...register('weightKg', { valueAsNumber: true })}
              aria-invalid={Boolean(errors.weightKg)}
            />
            {errors.weightKg ? (
              <p className="text-sm text-danger">{errors.weightKg.message}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="growth-height">{t('Height / length (cm, optional)')}</Label>
            <Input
              id="growth-height"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              {...register('heightCm')}
              aria-invalid={Boolean(errors.heightCm)}
            />
            {errors.heightCm ? (
              <p className="text-sm text-danger">{errors.heightCm.message}</p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="growth-type">{t('Measurement type')}</Label>
          <Select id="growth-type" {...register('measurementType')}>
            <option value="RECUMBENT_LENGTH">{t('Recumbent length (lying down)')}</option>
            <option value="STANDING_HEIGHT">{t('Standing height')}</option>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="growth-notes">{t('Notes (optional)')}</Label>
          <Textarea id="growth-notes" rows={2} {...register('notes')} />
        </div>
      </form>
    </Dialog>
  );
}
