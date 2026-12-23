import type { ComponentPropsWithRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-contrast hover:opacity-90',
        secondary: 'bg-secondary text-text-primary hover:bg-secondary/80',
        outline: 'border border-border bg-surface text-text-primary hover:bg-surface-muted',
        ghost: 'text-text-primary hover:bg-surface-muted',
        danger: 'bg-danger text-white hover:opacity-90 dark:text-[#2a1014]',
      },
      size: {
        sm: 'min-h-9 px-3 text-xs',
        md: 'min-h-11 px-4',
        lg: 'min-h-12 px-5 text-base',
        icon: 'h-11 w-11 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export function buttonClasses(
  options?: VariantProps<typeof buttonVariants> & { className?: string },
): string {
  return cn(
    buttonVariants({ variant: options?.variant, size: options?.size }),
    options?.className,
  );
}

export type ButtonProps = ComponentPropsWithRef<'button'> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
