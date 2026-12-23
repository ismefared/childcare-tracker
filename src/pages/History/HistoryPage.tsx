import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Download, Eye, History as HistoryIcon, Plus, Trash2 } from 'lucide-react';

import { listChildren } from '@/database/repositories/children.repo';
import {
  createEpisode,
  deleteEpisode,
  listEpisodes,
} from '@/database/repositories/episodes.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmAdministrationDialog } from '@/components/medication/ConfirmAdministrationDialog';
import { RecordDetailDialog } from '@/components/medication/RecordDetailDialog';
import { MedicationRecordStatusBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  CANONICAL_INGREDIENTS,
  MEDICATION_LABELS,
  type Child,
  type IllnessEpisode,
  type MedicationRecord,
  type MedicationRecordStatus,
} from '@/types/domain';
import { formatDisplayDate, formatDisplayDateTime, formatLocalDate } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { buildHistoryCsv, csvFileName, downloadTextFile } from '@/utils/format';

const STATUS_OPTIONS: MedicationRecordStatus[] = [
  'CALCULATED',
  'ADMINISTERED',
  'NOT_ADMINISTERED',
  'CANCELLED',
];

function today(): string {
  return formatLocalDate(new Date());
}

export function HistoryPage() {
  const { selectedChild } = useSelectedChild();
  const children = useLiveQuery(() => listChildren(true), [], [] as Child[]) ?? [];
  const allRecords =
    useLiveQuery(() => listMedicationRecords({}), [], [] as MedicationRecord[]) ?? [];

  const [childFilter, setChildFilter] = useState('');
  const [medicationFilter, setMedicationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null);
  const [adminRecord, setAdminRecord] = useState<MedicationRecord | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [pageError, setPageError] = useState('');

  const childNameById = useMemo(() => {
    const map = new Map<string, string>();
    children.forEach((child) => map.set(child.id, child.name));
    return map;
  }, [children]);

  const filtered = useMemo(() => {
    return allRecords.filter((record) => {
      if (childFilter && record.childId !== childFilter) return false;
      if (medicationFilter && record.medicationId !== medicationFilter) return false;
      if (statusFilter && record.status !== statusFilter) return false;
      const datePart = formatLocalDate(new Date(record.calculatedAt));
      if (fromDate && datePart < fromDate) return false;
      if (toDate && datePart > toDate) return false;
      return true;
    });
  }, [allRecords, childFilter, medicationFilter, statusFilter, fromDate, toDate]);

  const exportCsv = () => {
    try {
      const csv = buildHistoryCsv(filtered, childNameById);
      downloadTextFile(csvFileName('medication-history'), csv, 'text/csv;charset=utf-8');
    } catch (err) {
      setPageError(getErrorMessage(err));
    }
  };

  const clearFilters = () => {
    setChildFilter('');
    setMedicationFilter('');
    setStatusFilter('');
    setFromDate('');
    setToDate('');
  };

  const selectedChildId = selectedChild?.id ?? '';
  const episodes =
    useLiveQuery(
      () => (selectedChildId ? listEpisodes(selectedChildId) : Promise.resolve([])),
      [selectedChildId],
      [] as IllnessEpisode[],
    ) ?? [];
  const [episodeDialogOpen, setEpisodeDialogOpen] = useState(false);
  const [episodeStart, setEpisodeStart] = useState(today());
  const [episodeEnd, setEpisodeEnd] = useState('');
  const [episodeSymptoms, setEpisodeSymptoms] = useState('');
  const [episodeNotes, setEpisodeNotes] = useState('');
  const [episodeError, setEpisodeError] = useState('');
  const [episodeToDelete, setEpisodeToDelete] = useState<IllnessEpisode | null>(null);

  const saveEpisode = async () => {
    if (!selectedChild) return;
    setEpisodeError('');
    try {
      await createEpisode({
        childId: selectedChild.id,
        startDate: episodeStart,
        endDate: episodeEnd || undefined,
        symptoms: episodeSymptoms.split(','),
        notes: episodeNotes,
      });
      setEpisodeDialogOpen(false);
      setEpisodeStart(today());
      setEpisodeEnd('');
      setEpisodeSymptoms('');
      setEpisodeNotes('');
    } catch (err) {
      setEpisodeError(getErrorMessage(err));
    }
  };

  const confirmDeleteEpisode = async () => {
    if (!episodeToDelete) return;
    try {
      await deleteEpisode(episodeToDelete.id);
      setEpisodeToDelete(null);
    } catch (err) {
      setPageError(getErrorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Medication history"
        description="Calculations and confirmed administrations are stored separately. Historical snapshots never change when weights or configurations are updated."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </Button>
        }
      />

      {pageError ? <Alert variant="danger">{pageError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Filters</CardTitle>
          <CardDescription>
            {filtered.length} of {allRecords.length} record
            {allRecords.length === 1 ? '' : 's'} shown, sorted newest to oldest.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filter-child">Child</Label>
              <Select
                id="filter-child"
                value={childFilter}
                onChange={(event) => setChildFilter(event.target.value)}
              >
                <option value="">All children</option>
                {children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name}
                    {child.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filter-medication">Medication</Label>
              <Select
                id="filter-medication"
                value={medicationFilter}
                onChange={(event) => setMedicationFilter(event.target.value)}
              >
                <option value="">All medications</option>
                {CANONICAL_INGREDIENTS.map((medication) => (
                  <option key={medication} value={medication}>
                    {MEDICATION_LABELS[medication]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filter-status">Status</Label>
              <Select
                id="filter-status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filter-from">From date</Label>
              <Input
                id="filter-from"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="filter-to">To date</Label>
              <Input
                id="filter-to"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={clearFilters} className="self-start">
            Clear filters
          </Button>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-10 w-10" aria-hidden="true" />}
          title={allRecords.length === 0 ? 'No medication records yet' : 'No records match these filters'}
          description={
            allRecords.length === 0
              ? 'Saved calculations and confirmed administrations will appear here.'
              : 'Adjust or clear the filters to see more records.'
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((record) => (
            <li key={record.id}>
              <Card className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      {MEDICATION_LABELS[record.medicationId]} · {record.productName}
                    </p>
                    <MedicationRecordStatusBadge status={record.status} />
                    {record.supersededById ? (
                      <span className="text-xs text-text-secondary">Superseded</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-text-secondary">
                    {childNameById.get(record.childId) ?? 'Unknown child'} · Calculated{' '}
                    {formatDisplayDateTime(record.calculatedAt)}
                  </p>
                  <p className="mt-1 text-sm">
                    {record.status === 'ADMINISTERED' ? (
                      <>
                        Administered {record.administeredDoseMg ?? '—'} mg /{' '}
                        {record.administeredVolumeMl ?? '—'} ml
                        {record.administeredAt
                          ? ` at ${formatDisplayDateTime(record.administeredAt)}`
                          : ''}
                      </>
                    ) : (
                      <>
                        Calculated {record.calculatedDoseMg ?? '—'} mg /{' '}
                        {record.calculatedVolumeMl ?? '—'} ml
                      </>
                    )}
                    {record.weightKg !== undefined ? ` · Weight ${record.weightKg} kg` : ''}
                  </p>
                  {record.notes ? (
                    <p className="mt-1 text-xs text-text-secondary">Notes: {record.notes}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {record.status === 'CALCULATED' && !record.supersededById ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setAdminRecord(record);
                        setAdminOpen(true);
                      }}
                    >
                      Confirm administered
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDetailRecordId(record.id)}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    Details
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle>Illness episodes</CardTitle>
              <CardDescription>
                {selectedChild
                  ? `Optional grouping of medication records for ${selectedChild.name}.`
                  : 'Select a child to manage illness episodes.'}
              </CardDescription>
            </div>
            {selectedChild ? (
              <Button size="sm" variant="outline" onClick={() => setEpisodeDialogOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New episode
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {!selectedChild ? (
            <p className="text-sm text-text-secondary">No child selected.</p>
          ) : episodes.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No illness episodes recorded for {selectedChild.name}.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {episodes.map((episode) => (
                <li
                  key={episode.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <CalendarPlus className="h-4 w-4 text-primary" aria-hidden="true" />
                      {formatDisplayDate(episode.startDate)}
                      {episode.endDate ? ` – ${formatDisplayDate(episode.endDate)}` : ' (ongoing)'}
                    </p>
                    {episode.symptoms && episode.symptoms.length > 0 ? (
                      <p className="text-xs text-text-secondary">
                        Symptoms: {episode.symptoms.join(', ')}
                      </p>
                    ) : null}
                    {episode.notes ? (
                      <p className="text-xs text-text-secondary">{episode.notes}</p>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-danger"
                    onClick={() => setEpisodeToDelete(episode)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={episodeDialogOpen}
        onOpenChange={setEpisodeDialogOpen}
        title="New illness episode"
        description="Optional grouping for medication records. No diagnosis is inferred."
        footer={
          <>
            <Button variant="outline" onClick={() => setEpisodeDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void saveEpisode()}>Save episode</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {episodeError ? <Alert variant="danger">{episodeError}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="episode-start">Start date</Label>
              <Input
                id="episode-start"
                type="date"
                max={today()}
                value={episodeStart}
                onChange={(event) => setEpisodeStart(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="episode-end">End date (optional)</Label>
              <Input
                id="episode-end"
                type="date"
                max={today()}
                value={episodeEnd}
                onChange={(event) => setEpisodeEnd(event.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="episode-symptoms">Symptoms (comma separated)</Label>
            <Input
              id="episode-symptoms"
              value={episodeSymptoms}
              onChange={(event) => setEpisodeSymptoms(event.target.value)}
              placeholder="e.g. fever, runny nose"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="episode-notes">Notes (optional)</Label>
            <Textarea
              id="episode-notes"
              rows={2}
              value={episodeNotes}
              onChange={(event) => setEpisodeNotes(event.target.value)}
            />
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(episodeToDelete)}
        onOpenChange={(open) => {
          if (!open) setEpisodeToDelete(null);
        }}
        title="Delete illness episode?"
        description="Medication records linked to this episode are kept but will no longer be linked to it."
        footer={
          <>
            <Button variant="outline" onClick={() => setEpisodeToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDeleteEpisode()}>
              Delete episode
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">
          {episodeToDelete
            ? `Episode starting ${formatDisplayDate(episodeToDelete.startDate)} will be removed. Medication records are not deleted.`
            : ''}
        </p>
      </Dialog>

      <RecordDetailDialog
        recordId={detailRecordId}
        open={Boolean(detailRecordId) && !adminOpen}
        onOpenChange={(open) => {
          if (!open) setDetailRecordId(null);
        }}
        onRequestAdminister={(record) => {
          setDetailRecordId(null);
          setAdminRecord(record);
          setAdminOpen(true);
        }}
      />

      {adminOpen && adminRecord ? (
        <ConfirmAdministrationDialog
          record={adminRecord}
          open
          onOpenChange={(open) => {
            setAdminOpen(open);
            if (!open) setAdminRecord(null);
          }}
          onDone={() => {
            setAdminRecord(null);
          }}
        />
      ) : null}
    </div>
  );
}
