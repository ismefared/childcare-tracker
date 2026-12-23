import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { FileDown, FileText } from 'lucide-react';

import { listGrowthByChild } from '@/database/repositories/growth.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { downloadReport, type ReportType } from '@/services/report.service';
import type { GrowthRecord, MedicationRecord } from '@/types/domain';
import { getErrorMessage } from '@/utils/errors';

export function ReportsPage() {
  const { selectedChild } = useSelectedChild();
  const childId = selectedChild?.id ?? '';
  const growth =
    useLiveQuery(
      () => (childId ? listGrowthByChild(childId) : Promise.resolve([])),
      [childId],
      [] as GrowthRecord[],
    ) ?? [];
  const medications =
    useLiveQuery(
      () => (childId ? listMedicationRecords({ childId }) : Promise.resolve([])),
      [childId],
      [] as MedicationRecord[],
    ) ?? [];
  const [type, setType] = useState<ReportType>('profile');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  if (!selectedChild) {
    return (
      <div>
        <PageHeader title="Reports & data export" description="Generate downloadable PDF reports." />
        <EmptyState
          icon={<FileText className="h-10 w-10" aria-hidden="true" />}
          title="No child selected"
          description="Create and select a child profile to generate a report."
          action={
            <Link to="/children" className={buttonClasses()}>
              Go to children
            </Link>
          }
        />
      </div>
    );
  }

  const generate = () => {
    setError('');
    if (fromDate && toDate && fromDate > toDate) {
      setError('The start date must not be after the end date.');
      return;
    }
    try {
      const filename = downloadReport({
        type,
        child: selectedChild,
        growthRecords: growth,
        medicationRecords: medications,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setStatus(`PDF generated: ${filename}`);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Reports & data export"
        description="Generate a personal PDF summary of profiles, growth history or medication history. Reports are not official medical certificates."
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {status ? <Alert variant="success">{status}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Generate PDF report</CardTitle>
          <CardDescription>
            For {selectedChild.name}. PDF generation works offline because the library is bundled
            with the application.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-type">Report type</Label>
              <Select
                id="report-type"
                value={type}
                onChange={(event) => setType(event.target.value as ReportType)}
              >
                <option value="profile">Child profile report</option>
                <option value="growth">Growth history report</option>
                <option value="medication">Medication history report</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-child">Child</Label>
              <Input id="report-child" value={selectedChild.name} readOnly disabled />
              <p className="text-xs text-text-secondary">
                Change the selected child from the header selector.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-from">From date (optional)</Label>
              <Input
                id="report-from"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="report-to">To date (optional)</Label>
              <Input
                id="report-to"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
          </div>

          <Button onClick={generate} className="w-full sm:w-auto">
            <FileDown className="h-4 w-4" aria-hidden="true" />
            Generate and download PDF
          </Button>

          <p className="text-xs text-text-secondary">
            Records: {growth.length} growth measurement{growth.length === 1 ? '' : 's'},{' '}
            {medications.length} medication record{medications.length === 1 ? '' : 's'}. The report
            includes units, calculation versus administration status where relevant, and a
            disclaimer.
          </p>
        </CardContent>
      </Card>

      <Alert variant="warning" title="Clinical safety notice">
        Calculated doses shown in reports are records of calculations and are not proof that
        medication was administered. Administration is shown separately with its own timestamp.
        This report is not an official medical certificate.
      </Alert>
    </div>
  );
}
