import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/utils/cn';
import { fieldClasses } from './input';

export function Textarea({ className, ...props }: ComponentPropsWithRef<'textarea'>) {
  return <textarea className={cn(fieldClasses, 'min-h-24 py-2', className)} {...props} />;
}
