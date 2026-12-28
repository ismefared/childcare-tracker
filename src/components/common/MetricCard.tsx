import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface MetricCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'primary' | 'success' | 'info' | 'warning' | 'neutral';
  className?: string;
}

const toneClasses: Record<NonNullable<MetricCardProps['tone']>, string> = {
  primary: 'bg-primary-50 text-primary dark:bg-primary-100',
  success: 'bg-success-bg text-success',
  info: 'bg-info-bg text-info',
  warning: 'bg-warning-bg text-warning',
  neutral: 'bg-surface-secondary text-text-secondary',
};

export function MetricCard({ label, value, hint, icon, tone = 'primary', className }: MetricCardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(37,35,53,0.04)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-text-secondary">{label}</p>
          <p className="mt-1.5 text-2xl font-bold leading-tight tracking-tight text-text-primary">
            {value}
          </p>
        </div>
        {icon ? (
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', toneClasses[tone])}>
            {icon}
          </span>
        ) : null}
      </div>
      {hint ? <div className="mt-2 text-xs leading-relaxed text-text-secondary">{hint}</div> : null}
    </div>
  );
}
