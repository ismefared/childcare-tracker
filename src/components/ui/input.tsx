import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/utils/cn';

export const fieldClasses =
  'min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base text-text-primary shadow-[0_1px_1px_rgba(37,35,53,0.02)] placeholder:text-text-muted focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:bg-surface-secondary disabled:opacity-70 sm:text-sm';

export function Input({ className, ...props }: ComponentPropsWithRef<'input'>) {
  return <input className={cn(fieldClasses, className)} {...props} />;
}
