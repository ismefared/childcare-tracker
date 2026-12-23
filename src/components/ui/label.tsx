import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/utils/cn';

export function Label({ className, ...props }: ComponentPropsWithRef<'label'>) {
  return (
    <label
      className={cn('text-sm font-medium text-text-primary', className)}
      {...props}
    />
  );
}
