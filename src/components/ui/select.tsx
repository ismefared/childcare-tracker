import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/utils/cn';

export function Select({ className, ...props }: ComponentPropsWithRef<'select'>) {
  return (
    <select
      className={cn(
        'min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:text-sm',
        className,
      )}
      {...props}
    />
  );
}
