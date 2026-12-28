import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarPlus,
  Download,
  Eye,
  History as HistoryIcon,
  Plus,
  Trash2,
} from 'lucide-react';

import { listChildren } from '@/database/repositories/children.repo';
import { createEpisode, deleteEpisode, listEpisodes } from '@/database/repositories/episodes.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { FilterToolbar } from '@/components/common/FilterToolbar';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionCard } from '@/components/common/SectionCard';
import { SearchInput } from '@/components/common/SearchInput';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmAdministrationDialog } from '@/components/medication/ConfirmAdministrationDialog';
import { RecordDetailDialog } from '@/components/medication/RecordDetailDialog';
import { MedicationRecordStatusBadge } from '@/components/medication/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/i18n';
import {
  CANONICAL_INGREDIENTS,
  MEDICATION_LABELS,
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
  const { t } = useI18n();
  const { selectedChild } = useSelectedChild();
  const liveChildren = useLiveQuery(() => listChildren(true), []);
  const children = useMemo(() => liveChildren ?? [], [liveChildren]);
  const liveRecords = useLiveQuery(() => listMedicationRecords({}), []);
  const allRecords = useMemo(() => liveRecords ?? [], [liveRecords]);

  const [childFilter, setChildFilter] = useState('');
  const [medicationFilter, setMedicationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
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
    const query = search.trim().toLowerCase();
    return allRecords
      .filter((record) => {
        if (childFilter && record.childId !== childFilter) return false;
        if (medicationFilter && record.medicationId !== medicationFilter) return false;
        if (statusFilter && record.status !== statusFilter) return false;
        const datePart = formatLocalDate(new Date(record.calculatedAt));
        if (fromDate && datePart < fromDate) return false;
        if (toDate && datePart > toDate) return false;
        if (query) {
          const haystack = `${record.productName} ${record.notes ?? ''} ${childNameById.get(record.childId) ?? ''} ${record.medicationId}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => b.calculatedAt.localeCompare(a.calculatedAt));
  }, [allRecords, childFilter, medicationFilter, statusFilter, fromDate, toDate, search, childNameById]);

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
    setSearch('');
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
  const hasFilters = Boolean(childFilter || medicationFilter || statusFilter || search || fromDate || toDate);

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
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('Longitudinal record')}
        title={t('Medication history')}
        description={t(
          'Calculations and confirmed administrations are stored separately. Historical snapshots never change when weights or configurations are updated.',
        )}
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('Export CSV')}
          </Button>
        }
      />

      {pageError ? <Alert variant="danger">{pageError}</Alert> : null}

      <FilterToolbar
        title={t('Filters')}
        description={t('{{shown}} of {{total}} record(s) shown, sorted newest to oldest.', {
          shown: filtered.length,
          total: allRecords.length,
        })}
        actions={
          hasFilters ? (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {t('Clear filters')}
            </Button>
          ) : null
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <FormField label={t('Child')} htmlFor="filter-child" className="lg:col-span-1">
            <Select
              id="filter-child"
              value={childFilter}
              onChange={(event) => setChildFilter(event.target.value)}
            >
              <option value="">{t('All children')}</option>
              {children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                  {child.archived ? ` (${t('Archived').toLowerCase()})` : ''}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('Medication')} htmlFor="filter-medication">
            <Select
              id="filter-medication"
              value={medicationFilter}
              onChange={(event) => setMedicationFilter(event.target.value)}
            >
              <option value="">{t('All medications')}</option>
              {CANONICAL_INGREDIENTS.map((medication) => (
                <option key={medication} value={medication}>
                  {t(MEDICATION_LABELS[medication])}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('Status')} htmlFor="filter-status">
            <Select
              id="filter-status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">{t('All statuses')}</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {t(status === 'CALCULATED' ? 'Calculated only' : status === 'ADMINISTERED' ? 'Administered (confirmed)' : status === 'NOT_ADMINISTERED' ? 'Not administered' : 'Cancelled')}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('Search')} htmlFor="filter-search">
            <SearchInput
              id="filter-search"
              value={search}
              placeholder={t('Product or notes')}
              onChange={(event) => setSearch(event.target.value)}
            />
          </FormField>
          <FormField label={t('From date')} htmlFor="filter-from">
            <Input
              id="filter-from"
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </FormField>
          <FormField label={t('To date')} htmlFor="filter-to">
            <Input
              id="filter-to"
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </FormField>
        </div>
      </FilterToolbar>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-7 w-7" aria-hidden="true" />}
          title={
            allRecords.length === 0
              ? t('No medication records yet')
              : t('No records match these filters')
          }
          description={
            allRecords.length === 0
              ? t('Saved calculations and confirmed administrations will appear here.')
              : t('Adjust or clear the filters to see more records.')
          }
        />
      ) : (
        <ol className="relative flex flex-col gap-4">
          {filtered.map((record) => (
            <li key={record.id} className="relative pl-5 sm:pl-7">
              <span
                className="absolute left-0 top-5 flex h-3 w-3 -translate-x-1/2 items-center justify-center rounded-full border-2 border-surface bg-primary sm:left-3"
                aria-hidden="true"
              />
              <div className="rounded-2xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(37,35,53,0.04)] sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-text-primary">
                        {t(MEDICATION_LABELS[record.medicationId])} · {record.productName}
                      </p>
                      <MedicationRecordStatusBadge status={record.status} />
                      {record.supersededById ? (
                        <StatusBadge tone="neutral">{t('Superseded')}</StatusBadge>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-sm text-text-secondary">
                      {childNameById.get(record.childId) ?? t('Unknown child')} · {t('Calculated')}{' '}
                      {formatDisplayDateTime(record.calculatedAt)}
                    </p>
                    <p className="mt-2 text-sm font-medium text-text-primary">
                      {record.status === 'ADMINISTERED' ? (
                        <>
                          {t('Administered')} {record.administeredDoseMg ?? '—'} mg /{' '}
                          {record.administeredVolumeMl ?? '—'} ml
                          {record.administeredAt
                            ? ` · ${formatDisplayDateTime(record.administeredAt)}`
                            : ''}
                        </>
                      ) : (
                        <>
                          {t('Calculated')} {record.calculatedDoseMg ?? '—'} mg /{' '}
                          {record.calculatedVolumeMl ?? '—'} ml
                        </>
                      )}
                      {record.weightKg !== undefined ? ` · ${t('Weight')} ${record.weightKg} kg` : ''}
                    </p>
                    {record.notes ? (
                      <p className="mt-1.5 text-xs text-text-secondary">
                        {t('Notes:')} {record.notes}
                      </p>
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
                        {t('Confirm administered')}
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDetailRecordId(record.id)}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      {t('Details')}
                    </Button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      <SectionCard
        title={t('Illness episodes')}
        description={
          selectedChild
            ? t('Optional grouping of medication records for {{name}}.', {
                name: selectedChild.name,
              })
            : t('Select a child to manage illness episodes.')
        }
        actions={
          selectedChild ? (
            <Button size="sm" variant="outline" onClick={() => setEpisodeDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('New episode')}
            </Button>
          ) : null
        }
      >
        {!selectedChild ? (
          <p className="text-sm text-text-secondary">{t('No child selected.')}</p>
        ) : episodes.length === 0 ? (
          <p className="text-sm text-text-secondary">
            {t('No illness episodes recorded for {{name}}.', { name: selectedChild.name })}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {episodes.map((episode) => (
              <li
                key={episode.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3.5"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold">
                    <CalendarPlus className="h-4 w-4 text-primary" aria-hidden="true" />
                    {formatDisplayDate(episode.startDate)}
                    {episode.endDate ? ` – ${formatDisplayDate(episode.endDate)}` : ` (${t('ongoing')})`}
                  </p>
                  {episode.symptoms && episode.symptoms.length > 0 ? (
                    <p className="mt-1 text-xs text-text-secondary">
                      {t('Symptoms:')} {episode.symptoms.join(', ')}
                    </p>
                  ) : null}
                  {episode.notes ? (
                    <p className="mt-1 text-xs text-text-secondary">{episode.notes}</p>
                  ) : null}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:bg-danger-bg hover:text-danger"
                  onClick={() => setEpisodeToDelete(episode)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {t('Delete')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <Dialog
        open={episodeDialogOpen}
        onOpenChange={setEpisodeDialogOpen}
        title={t('New illness episode')}
        description={t('Optional grouping for medication records. No diagnosis is inferred.')}
        footer={
          <>
            <Button variant="outline" onClick={() => setEpisodeDialogOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button onClick={() => void saveEpisode()}>{t('Save episode')}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {episodeError ? <Alert variant="danger">{episodeError}</Alert> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label={t('Start date')} htmlFor="episode-start">
              <Input
                id="episode-start"
                type="date"
                max={today()}
                value={episodeStart}
                onChange={(event) => setEpisodeStart(event.target.value)}
              />
            </FormField>
            <FormField label={t('End date (optional)')} htmlFor="episode-end">
              <Input
                id="episode-end"
                type="date"
                max={today()}
                value={episodeEnd}
                onChange={(event) => setEpisodeEnd(event.target.value)}
              />
            </FormField>
          </div>
          <FormField label={t('Symptoms (comma separated)')} htmlFor="episode-symptoms">
            <Input
              id="episode-symptoms"
              value={episodeSymptoms}
              onChange={(event) => setEpisodeSymptoms(event.target.value)}
              placeholder={t('e.g. fever, runny nose')}
            />
          </FormField>
          <FormField label={t('Notes (optional)')} htmlFor="episode-notes">
            <Textarea
              id="episode-notes"
              rows={2}
              value={episodeNotes}
              onChange={(event) => setEpisodeNotes(event.target.value)}
            />
          </FormField>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(episodeToDelete)}
        onOpenChange={(open) => {
          if (!open) setEpisodeToDelete(null);
        }}
        title={t('Delete illness episode?')}
        description={t(
          'Medication records linked to this episode are kept but will no longer be linked to it.',
        )}
        confirmLabel={t('Delete episode')}
        tone="danger"
        onConfirm={() => void confirmDeleteEpisode()}
      >
        <p className="text-sm text-text-secondary">
          {episodeToDelete
            ? t('Episode starting {{date}} will be removed. Medication records are not deleted.', {
                date: formatDisplayDate(episodeToDelete.startDate),
              })
            : ''}
        </p>
      </ConfirmationDialog>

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
