import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function TimelineItem({
  icon,
  children,
  tone = 'primary',
  className,
}: {
  icon?: ReactNode;
  children: ReactNode;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  className?: string;
}) {
  const toneClass = {
    primary: 'bg-primary-50 text-primary dark:bg-primary-100',
    success: 'bg-success-bg text-success',
    warning: 'bg-warning-bg text-warning',
    danger: 'bg-danger-bg text-danger',
    neutral: 'bg-surface-secondary text-text-secondary',
  }[tone];
  return (
    <li className={cn('flex gap-3', className)}>
      <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', toneClass)}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}
