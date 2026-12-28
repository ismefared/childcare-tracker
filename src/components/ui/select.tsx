import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/utils/cn';
import { fieldClasses } from './input';

export function Select({ className, ...props }: ComponentPropsWithRef<'select'>) {
  return <select className={cn(fieldClasses, 'pr-8', className)} {...props} />;
}
