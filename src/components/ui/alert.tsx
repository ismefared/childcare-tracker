import type { ComponentPropsWithRef, ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { cn } from '@/utils/cn';

type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

const styles: Record<AlertVariant, string> = {
  info: 'border-border bg-surface-muted text-text-primary',
  success: 'border-success/40 bg-success-bg text-text-primary',
  warning: 'border-warning/40 bg-warning-bg text-text-primary',
  danger: 'border-danger/40 bg-danger-bg text-text-primary',
};

function Icon({ variant }: { variant: AlertVariant }) {
  const className = 'h-5 w-5 shrink-0';
  if (variant === 'success') return <CheckCircle2 className={cn(className, 'text-success')} aria-hidden="true" />;
  if (variant === 'warning') return <AlertTriangle className={cn(className, 'text-warning')} aria-hidden="true" />;
  if (variant === 'danger') return <ShieldAlert className={cn(className, 'text-danger')} aria-hidden="true" />;
  return <Info className={cn(className, 'text-primary')} aria-hidden="true" />;
}

export interface AlertProps extends ComponentPropsWithRef<'div'> {
  variant?: AlertVariant;
  title?: string;
  icon?: ReactNode;
}

export function Alert({
  variant = 'info',
  title,
  icon,
  className,
  children,
  ...props
}: AlertProps) {
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-xl border p-3 text-sm', styles[variant], className)}
      {...props}
    >
      {icon ?? <Icon variant={variant} />}
      <div className="flex min-w-0 flex-col gap-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-sm leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}
