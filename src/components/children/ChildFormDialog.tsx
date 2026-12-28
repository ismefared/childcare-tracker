import { useId, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { createChild, updateChild } from '@/database/repositories/children.repo';
import type { Child } from '@/types/domain';
import { isFutureLocalDate, isValidDateString } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ChildAvatar } from '@/components/children/ChildAvatar';
import { buttonClasses } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import {
  CHILD_PHOTO_ACCEPT,
  ChildPhotoError,
  fileToChildPhotoDataUrl,
} from '@/utils/image';
import { Upload, X } from 'lucide-react';

const schema = z.object({
  name: z.string().trim().min(1, 'Child name is required.'),
  dateOfBirth: z
    .string()
    .refine(
      (value) => isValidDateString(value) && !isFutureLocalDate(value),
      'Enter a valid date of birth that is not in the future.',
    ),
  gender: z.enum(['MALE', 'FEMALE', 'UNSPECIFIED']),
  allergies: z.string(),
  medicalConditions: z.string(),
  medicalNotes: z.string(),
});

type FormValues = z.infer<typeof schema>;

export interface ChildFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  child?: Child;
  onSaved?: (child: Child) => void;
}

function toDefaults(child?: Child): FormValues {
  return {
    name: child?.name ?? '',
    dateOfBirth: child?.dateOfBirth ?? '',
    gender: child?.gender ?? 'UNSPECIFIED',
    allergies: child?.allergies.join(', ') ?? '',
    medicalConditions: child?.medicalConditions.join(', ') ?? '',
    medicalNotes: child?.medicalNotes ?? '',
  };
}

export function ChildFormDialog({ open, onOpenChange, child, onSaved }: ChildFormDialogProps) {
  const { t } = useI18n();
  const formId = useId();
  const photoInputId = useId();
  const [serverError, setServerError] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState(child?.photoDataUrl ?? '');
  const [photoError, setPhotoError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaults(child),
  });
  const watchedName = watch('name');

  const photoErrorMessage = (code: string) => {
    if (code === 'TYPE') return t('Photo must be a JPG, PNG or WebP image.');
    if (code === 'SIZE') return t('Photo must be 5 MB or smaller.');
    return t('Photo could not be processed. Please try another image.');
  };

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    setPhotoBusy(true);
    try {
      setPhotoDataUrl(await fileToChildPhotoDataUrl(file));
    } catch (error) {
      setPhotoError(
        photoErrorMessage(error instanceof ChildPhotoError ? error.code : 'PROCESS'),
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setServerError('');
    try {
      const payload = {
        name: values.name,
        dateOfBirth: values.dateOfBirth,
        gender: values.gender,
        allergies: values.allergies.split(',').map((item) => item.trim()),
        medicalConditions: values.medicalConditions.split(',').map((item) => item.trim()),
        medicalNotes: values.medicalNotes,
        photoDataUrl: photoDataUrl || null,
      };
      const saved = child ? await updateChild(child.id, payload) : await createChild(payload);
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
      title={child ? t('Edit child profile') : t('Add child profile')}
      description={t('Profile updates never change historical medication or growth records.')}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting}>
            {isSubmitting ? t('Saving…') : t('Save child')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {serverError ? <Alert variant="danger">{serverError}</Alert> : null}

        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-secondary/40 p-3">
          <div className="flex flex-wrap items-center gap-3">
            <ChildAvatar
              name={watchedName || child?.name || '?'}
              photoDataUrl={photoDataUrl || undefined}
              size="xl"
              className="shadow-sm ring-2 ring-surface"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text-primary">{t('Child photo')}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
                {t('Photo is optional. It is resized and stored only on this device.')}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  id={photoInputId}
                  type="file"
                  accept={CHILD_PHOTO_ACCEPT}
                  className="visually-hidden"
                  aria-label={t('Upload child photo')}
                  onChange={(event) => void handlePhotoChange(event)}
                  disabled={photoBusy}
                />
                <label
                  htmlFor={photoInputId}
                  className={buttonClasses({
                    variant: 'outline',
                    size: 'sm',
                    className: photoBusy ? 'pointer-events-none opacity-50' : 'cursor-pointer',
                  })}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {photoBusy
                    ? t('Processing…')
                    : photoDataUrl
                      ? t('Change photo')
                      : t('Upload photo')}
                </label>
                {photoDataUrl ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPhotoDataUrl('');
                      setPhotoError('');
                    }}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('Remove photo')}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
          {photoError ? (
            <p role="alert" className="text-sm text-danger">
              {photoError}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="child-name">{t('Child name')}</Label>
          <Input id="child-name" autoComplete="off" {...register('name')} aria-invalid={Boolean(errors.name)} />
          {errors.name ? <p className="text-sm text-danger">{errors.name.message}</p> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="child-dob">{t('Date of birth')}</Label>
            <Input
              id="child-dob"
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              {...register('dateOfBirth')}
              aria-invalid={Boolean(errors.dateOfBirth)}
            />
            {errors.dateOfBirth ? (
              <p className="text-sm text-danger">{errors.dateOfBirth.message}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="child-gender">{t('Gender')}</Label>
            <Select id="child-gender" {...register('gender')}>
              <option value="UNSPECIFIED">{t('Not specified')}</option>
              <option value="FEMALE">{t('Female')}</option>
              <option value="MALE">{t('Male')}</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="child-allergies">{t('Allergies (optional)')}</Label>
          <Input
            id="child-allergies"
            placeholder={t('Comma separated, only if known')}
            autoComplete="off"
            {...register('allergies')}
          />
          <p className="text-xs text-text-secondary">
            {t('The application only records what you enter. It never infers allergies.')}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="child-conditions">{t('Medical conditions (optional)')}</Label>
          <Input
            id="child-conditions"
            placeholder={t('Comma separated, only if known')}
            autoComplete="off"
            {...register('medicalConditions')}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="child-notes">{t('Medical notes (optional)')}</Label>
          <Textarea id="child-notes" rows={3} {...register('medicalNotes')} />
        </div>
      </form>
    </Dialog>
  );
}
