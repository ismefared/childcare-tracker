import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export type ToastTone = 'success' | 'info' | 'warning' | 'danger';

const tones: Record<ToastTone, string> = {
  success: 'border-success/30 bg-success-bg text-success',
  info: 'border-info/30 bg-info-bg text-info',
  warning: 'border-warning/30 bg-warning-bg text-warning',
  danger: 'border-danger/30 bg-danger-bg text-danger',
};

export function ToastNotification({
  message,
  tone = 'success',
  onDismiss,
  className,
}: {
  message: string;
  tone?: ToastTone;
  onDismiss?: () => void;
  className?: string;
}) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : TriangleAlert;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-medium shadow-sm',
        tones[tone],
        className,
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{message}</span>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-md p-1 hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
