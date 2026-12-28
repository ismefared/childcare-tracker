import type { ReactNode } from 'react';
import { Card } from './card';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      {icon ? (
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary dark:bg-primary-100">
          {icon}
        </div>
      ) : null}
      <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
      <p className="max-w-md text-sm leading-relaxed text-text-secondary">{description}</p>
      {action ? <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </Card>
  );
}
