import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

export function FilterToolbar({
  title,
  description,
  children,
  actions,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card className="p-4 sm:p-5">
      {title || description || actions ? (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {title ? <h2 className="text-[15px] font-semibold">{title}</h2> : null}
            {description ? <p className="text-xs text-text-secondary">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </Card>
  );
}
