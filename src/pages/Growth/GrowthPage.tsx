import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Baby, Pencil, Plus, Ruler, Scale, TrendingUp } from 'lucide-react';

import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { GrowthChart } from '@/components/growth/GrowthChart';
import { GrowthFormDialog } from '@/components/growth/GrowthFormDialog';
import { Alert } from '@/components/ui/alert';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { computeBmi, heightChange, weightChange } from '@/services/growth.service';
import type { GrowthRecord } from '@/types/domain';
import { calculateAge, formatAge, formatDisplayDate } from '@/utils/date';

function formatChange(value: number | undefined, unit: string): string {
  if (value === undefined) return 'Not enough data';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value} ${unit}`;
}

export function GrowthPage() {
  const { selectedChild } = useSelectedChild();
  const childId = selectedChild?.id ?? '';
  const records =
    useLiveQuery(
      () => (childId ? listGrowthByChild(childId) : Promise.resolve([])),
      [childId],
      [] as GrowthRecord[],
    ) ?? [];
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GrowthRecord | undefined>();

  if (!selectedChild) {
    return (
      <div>
        <PageHeader title="Growth tracking" description="Record weight and height over time." />
        <EmptyState
          icon={<Baby className="h-10 w-10" aria-hidden="true" />}
          title="No child selected"
          description="Create a child profile first, then add growth measurements here."
          action={
            <Link to="/children" className={buttonClasses()}>
              Go to children
            </Link>
          }
        />
      </div>
    );
  }

  const latest = records[records.length - 1];
  const previous = records[records.length - 2];
  const bmi = latest ? computeBmi(latest.weightKg, latest.heightCm) : undefined;
  const weightData = records.map((record) => ({
    date: record.measuredAt,
    value: record.weightKg,
  }));
  const heightData = records
    .filter((record) => record.heightCm !== undefined)
    .map((record) => ({ date: record.measuredAt, value: record.heightCm as number }));

  const ageText = (() => {
    try {
      return formatAge(calculateAge(selectedChild.dateOfBirth, new Date()));
    } catch {
      return 'Age unavailable';
    }
  })();

  return (
    <div>
      <PageHeader
        title="Growth tracking"
        description={`${selectedChild.name} · ${ageText}`}
        actions={
          <Button
            onClick={() => {
              setEditingRecord(undefined);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add measurement
          </Button>
        }
      />

      {records.length === 0 ? (
        <EmptyState
          icon={<Scale className="h-10 w-10" aria-hidden="true" />}
          title="No growth measurements yet"
          description="Add the first weight and height or length measurement. Every measurement is stored as a new historical record."
          action={
            <Button
              onClick={() => {
                setEditingRecord(undefined);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add measurement
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <CardDescription>Latest weight</CardDescription>
                <CardTitle className="text-2xl">
                  {latest ? `${latest.weightKg} kg` : '—'}
                </CardTitle>
              </CardHeader>
              <p className="text-xs text-text-secondary">
                {latest ? `Measured ${formatDisplayDate(latest.measuredAt)}` : ''}
              </p>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Latest height / length</CardDescription>
                <CardTitle className="text-2xl">
                  {latest?.heightCm !== undefined ? `${latest.heightCm} cm` : '—'}
                </CardTitle>
              </CardHeader>
              <p className="text-xs text-text-secondary">
                {latest?.heightCm !== undefined ? 'From latest measurement' : 'Not recorded yet'}
              </p>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Weight change</CardDescription>
                <CardTitle className="text-2xl">
                  {formatChange(weightChange(latest, previous), 'kg')}
                </CardTitle>
              </CardHeader>
              <p className="text-xs text-text-secondary">Compared with previous record</p>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Height change</CardDescription>
                <CardTitle className="text-2xl">
                  {formatChange(heightChange(latest, previous), 'cm')}
                </CardTitle>
              </CardHeader>
              <p className="text-xs text-text-secondary">Compared with previous record</p>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>BMI (numerical only)</CardTitle>
              <CardDescription>
                BMI = weight (kg) / height (m)². Adult BMI classification is never applied to
                children.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{bmi !== undefined ? bmi : '—'}</p>
              {bmi === undefined ? (
                <p className="text-sm text-text-secondary">
                  Add a height or length to the latest measurement to calculate BMI.
                </p>
              ) : (
                <p className="text-sm text-text-secondary">
                  Numerical measurement only. No age- and sex-specific assessment reference is
                  configured.
                </p>
              )}
            </CardContent>
          </Card>

          <Alert variant="info" title="Growth assessment reference data is not configured">
            WHO growth standard reference data is not installed. Measurements are recorded and
            charted without percentile or z-score interpretation. The application will not
            silently classify measurements as normal or abnormal.
          </Alert>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Weight over time</CardTitle>
                <CardDescription>Historical weight measurements in kilograms.</CardDescription>
              </CardHeader>
              <GrowthChart
                title="Weight"
                description="Weight in kilograms plotted by measurement date."
                unit="kg"
                data={weightData}
                color="#6D45B5"
              />
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Height / length over time</CardTitle>
                <CardDescription>Historical height or length measurements in centimetres.</CardDescription>
              </CardHeader>
              <GrowthChart
                title="Height / length"
                description="Height or length in centimetres plotted by measurement date."
                unit="cm"
                data={heightData}
                color="#16845B"
              />
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Measurement history</CardTitle>
              <CardDescription>
                {records.length} record{records.length === 1 ? '' : 's'}. Corrections keep an audit
                trail.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-3">
                {[...records].reverse().map((record) => (
                  <li
                    key={record.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{formatDisplayDate(record.measuredAt)}</p>
                        {record.id === latest?.id ? <span className="text-xs font-semibold text-primary">Latest</span> : null}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-secondary">
                        <span className="inline-flex items-center gap-1">
                          <Scale className="h-4 w-4" aria-hidden="true" />
                          {record.weightKg} kg
                        </span>
                        {record.heightCm !== undefined ? (
                          <span className="inline-flex items-center gap-1">
                            <Ruler className="h-4 w-4" aria-hidden="true" />
                            {record.heightCm} cm
                          </span>
                        ) : null}
                        <span>
                          {record.measurementType === 'RECUMBENT_LENGTH'
                            ? 'Recumbent length'
                            : 'Standing height'}
                        </span>
                      </p>
                      {record.notes ? (
                        <p className="mt-1 text-sm text-text-secondary">{record.notes}</p>
                      ) : null}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingRecord(record);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      Correct
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <div>
            <Link to="/medication" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              Open medication calculator
            </Link>
          </div>
        </div>
      )}

      {formOpen ? (
        <GrowthFormDialog
          open
          onOpenChange={setFormOpen}
          childId={selectedChild.id}
          record={editingRecord}
        />
      ) : null}
    </div>
  );
}
