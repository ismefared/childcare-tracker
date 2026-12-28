import { Archive, ArchiveRestore, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/i18n';
import type { Child } from '@/types/domain';
import { calculateAge, formatAge, formatDisplayDate } from '@/utils/date';

const AVATAR_PALETTE = [
  'bg-primary-100 text-primary-dark dark:text-primary',
  'bg-success-bg text-success',
  'bg-info-bg text-info',
  'bg-warning-bg text-warning',
];

function avatarTone(name: string): string {
  const total = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_PALETTE[total % AVATAR_PALETTE.length];
}

function safeAge(child: Child): string {
  try {
    return formatAge(calculateAge(child.dateOfBirth, new Date()));
  } catch {
    return '';
  }
}

export function ChildProfileCard({
  child,
  selected,
  busy,
  onSelect,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  child: Child;
  selected: boolean;
  busy: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const genderKey =
    child.gender === 'MALE' ? 'Male' : child.gender === 'FEMALE' ? 'Female' : 'Not specified';
  const age = safeAge(child);

  return (
    <Card
      className={`flex flex-col gap-4 p-5 transition-colors ${child.archived ? 'bg-surface-secondary/40' : ''} ${selected ? 'border-primary/50 ring-2 ring-primary/10' : ''}`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold ${avatarTone(child.name)}`}
          aria-hidden="true"
        >
          {child.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{child.name}</h2>
            {selected && !child.archived ? (
              <Badge variant="primary" icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}>
                {t('Selected')}
              </Badge>
            ) : null}
            {child.archived ? <Badge variant="neutral">{t('Archived')}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-text-secondary">
            {age ? `${age} · ` : ''}
            {t('Born')} {formatDisplayDate(child.dateOfBirth)} · {t(genderKey)}
          </p>
        </div>
      </div>

      <dl className="grid gap-2 rounded-xl bg-surface-secondary/60 p-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          <dt className="font-medium text-text-primary">{t('Allergies:')}</dt>
          <dd className="text-text-secondary">
            {child.allergies.length > 0 ? child.allergies.join(', ') : t('None recorded')}
          </dd>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <dt className="font-medium text-text-primary">{t('Conditions:')}</dt>
          <dd className="text-text-secondary">
            {child.medicalConditions.length > 0
              ? child.medicalConditions.join(', ')
              : t('None recorded')}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {!child.archived && !selected ? (
          <Button variant="secondary" size="sm" onClick={onSelect}>
            {t('Select')}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={onEdit}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {t('Edit')}
        </Button>
        {child.archived ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={onRestore}>
            <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
            {t('Restore')}
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled={busy} onClick={onArchive}>
            <Archive className="h-4 w-4" aria-hidden="true" />
            {t('Archive')}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="text-danger hover:bg-danger-bg hover:text-danger"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t('Delete')}
        </Button>
      </div>
    </Card>
  );
}
