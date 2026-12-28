import { LoaderCircle } from 'lucide-react';
import { useI18n } from '@/i18n';

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-text-secondary">
      <LoaderCircle className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
      <span>{label ?? t('Loading…')}</span>
    </div>
  );
}
