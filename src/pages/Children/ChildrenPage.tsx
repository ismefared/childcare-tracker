import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';

import {
  archiveChild,
  deleteChild,
  listChildren,
  restoreChild,
} from '@/database/repositories/children.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { ChildFormDialog } from '@/components/children/ChildFormDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import type { Child } from '@/types/domain';
import { calculateAge, formatAge, formatDisplayDate } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';

const GENDER_LABELS: Record<NonNullable<Child['gender']>, string> = {
  MALE: 'Male',
  FEMALE: 'Female',
  UNSPECIFIED: 'Not specified',
};

function safeAge(child: Child): string {
  try {
    return formatAge(calculateAge(child.dateOfBirth, new Date()));
  } catch {
    return 'Age unavailable';
  }
}

export function ChildrenPage() {
  const [showArchived, setShowArchived] = useState(false);
  const children =
    useLiveQuery(() => listChildren(showArchived), [showArchived], [] as Child[]) ?? [];
  const { selectedChildId, setSelectedChildId } = useSelectedChild();
  const [formOpen, setFormOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<Child | undefined>();
  const [deletingChild, setDeletingChild] = useState<Child | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const openCreate = () => {
    setEditingChild(undefined);
    setFormOpen(true);
  };

  const openEdit = (child: Child) => {
    setEditingChild(child);
    setFormOpen(true);
  };

  const handleArchive = async (child: Child) => {
    setError('');
    setBusyId(child.id);
    try {
      await archiveChild(child.id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleRestore = async (child: Child) => {
    setError('');
    setBusyId(child.id);
    try {
      await restoreChild(child.id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async () => {
    if (!deletingChild) return;
    setError('');
    setBusyId(deletingChild.id);
    try {
      await deleteChild(deletingChild.id);
      setDeletingChild(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div>
      <PageHeader
        title="Children"
        description="Create and manage child profiles. Each profile keeps its own growth and medication records on this device."
        actions={
          <>
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />
              Show archived
            </label>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add child
            </Button>
          </>
        }
      />

      {error ? (
        <Alert variant="danger" className="mb-4">
          {error}
        </Alert>
      ) : null}

      {children.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" aria-hidden="true" />}
          title={showArchived ? 'No child profiles' : 'No active child profiles'}
          description="Add a child profile to start recording growth measurements and medication calculations. No sample or fake records are created automatically."
          action={
            <Button onClick={openCreate}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add your first child
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {children.map((child) => (
            <Card key={child.id} className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-lg font-semibold">{child.name}</h2>
                    {child.id === selectedChildId && !child.archived ? (
                      <Badge variant="primary">Selected</Badge>
                    ) : null}
                    {child.archived ? <Badge variant="neutral">Archived</Badge> : null}
                  </div>
                  <p className="mt-1 text-sm text-text-secondary">
                    {safeAge(child)} · Born {formatDisplayDate(child.dateOfBirth)} ·{' '}
                    {GENDER_LABELS[child.gender ?? 'UNSPECIFIED']}
                  </p>
                </div>
              </div>

              <dl className="grid gap-1 text-sm text-text-secondary">
                <div className="flex gap-1">
                  <dt className="font-medium text-text-primary">Allergies:</dt>
                  <dd>{child.allergies.length > 0 ? child.allergies.join(', ') : 'None recorded'}</dd>
                </div>
                <div className="flex gap-1">
                  <dt className="font-medium text-text-primary">Conditions:</dt>
                  <dd>
                    {child.medicalConditions.length > 0
                      ? child.medicalConditions.join(', ')
                      : 'None recorded'}
                  </dd>
                </div>
              </dl>

              <div className="mt-auto flex flex-wrap gap-2">
                {!child.archived && child.id !== selectedChildId ? (
                  <Button variant="secondary" size="sm" onClick={() => setSelectedChildId(child.id)}>
                    Select
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" onClick={() => openEdit(child)}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Button>
                {child.archived ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === child.id}
                    onClick={() => void handleRestore(child)}
                  >
                    <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                    Restore
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === child.id}
                    onClick={() => void handleArchive(child)}
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    Archive
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => setDeletingChild(child)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-4">
        <Link to="/growth" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          Go to growth tracking
        </Link>
      </div>

      {formOpen ? (
        <ChildFormDialog
          open
          onOpenChange={setFormOpen}
          child={editingChild}
          onSaved={(saved) => {
            if (!saved.archived) setSelectedChildId(saved.id);
          }}
        />
      ) : null}

      <Dialog
        open={Boolean(deletingChild)}
        onOpenChange={(open) => {
          if (!open) setDeletingChild(null);
        }}
        title={deletingChild ? `Delete ${deletingChild.name}?` : 'Delete child'}
        description="This action cannot be undone."
        footer={
          <>
            <Button variant="outline" onClick={() => setDeletingChild(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={Boolean(busyId)}
              onClick={() => void handleDelete()}
            >
              Delete child and records
            </Button>
          </>
        }
      >
        <Alert variant="danger" title="Associated records will also be deleted">
          Deleting this child permanently removes the child profile and all associated growth
          records, medication calculations and administration records, illness episodes and related
          audit history from this device. Consider archiving instead if you want to keep the
          records.
        </Alert>
      </Dialog>
    </div>
  );
}
