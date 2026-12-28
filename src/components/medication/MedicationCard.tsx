import type { ReactNode } from 'react';
import { Pill } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function MedicationCard({
  title,
  description,
  status,
  children,
  icon,
}: {
  title: string;
  description?: string;
  status?: ReactNode;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary dark:bg-primary-100">
              {icon ?? <Pill className="h-5 w-5" aria-hidden="true" />}
            </span>
            <CardTitle className="text-[17px]">{title}</CardTitle>
          </div>
          {status}
        </div>
        {description ? <CardDescription className="mt-1">{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
    </Card>
  );
}
