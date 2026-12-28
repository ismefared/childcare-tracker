import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, UserPlus, Users } from 'lucide-react';

import {
  archiveChild,
  deleteChild,
  listChildren,
  restoreChild,
} from '@/database/repositories/children.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { ChildFormDialog } from '@/components/children/ChildFormDialog';
import { ChildProfileCard } from '@/components/children/ChildProfileCard';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button, buttonClasses } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { EmptyState } from '@/components/ui/empty-state';
import { useI18n } from '@/i18n';
import type { Child } from '@/types/domain';
import { getErrorMessage } from '@/utils/errors';

export function ChildrenPage() {
  const { t } = useI18n();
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
        eyebrow={t('Family profiles')}
        title={t('Children')}
        description={t(
          'Create and manage child profiles. Each profile keeps its own growth and medication records on this device.',
        )}
        actions={
          <>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text-secondary hover:bg-surface-secondary">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--primary)]"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />
              {t('Show archived')}
            </label>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('Add child')}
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
          icon={<Users className="h-7 w-7" aria-hidden="true" />}
          title={showArchived ? t('No child profiles') : t('No active child profiles')}
          description={t(
            'Add a child profile to start recording growth measurements and medication calculations. No sample or fake records are created automatically.',
          )}
          action={
            <Button onClick={openCreate}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('Add your first child')}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {children.map((child) => (
            <ChildProfileCard
              key={child.id}
              child={child}
              selected={child.id === selectedChildId}
              busy={busyId === child.id}
              onSelect={() => setSelectedChildId(child.id)}
              onEdit={() => openEdit(child)}
              onArchive={() => void handleArchive(child)}
              onRestore={() => void handleRestore(child)}
              onDelete={() => setDeletingChild(child)}
            />
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Link to="/growth" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
          {t('Go to growth tracking')}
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

      <ConfirmationDialog
        open={Boolean(deletingChild)}
        onOpenChange={(open) => {
          if (!open) setDeletingChild(null);
        }}
        title={deletingChild ? `${t('Delete')} ${deletingChild.name}?` : t('Delete child')}
        description={t('This action cannot be undone.')}
        confirmLabel={t('Delete child and records')}
        tone="danger"
        busy={Boolean(busyId)}
        onConfirm={() => void handleDelete()}
      >
        <Alert variant="danger" title={t('Associated records will also be deleted')}>
          {t(
            'Deleting this child permanently removes the child profile and all associated growth records, medication calculations and administration records, illness episodes and related audit history from this device. Consider archiving instead if you want to keep the records.',
          )}
        </Alert>
      </ConfirmationDialog>
    </div>
  );
}
