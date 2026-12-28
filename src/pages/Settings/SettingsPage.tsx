import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  Globe2,
  HardDrive,
  Languages,
  Monitor,
  Moon,
  Phone,
  RotateCcw,
  Save,
  ShieldAlert,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';

import { listClinicalConfigs } from '@/database/repositories/clinicalConfig.repo';
import { listProducts, productDisplayName } from '@/database/repositories/products.repo';
import { useSelectedChild } from '@/app/providers/SelectedChildProvider';
import { useTheme, type ThemeMode } from '@/app/providers/ThemeProvider';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { FormField } from '@/components/common/FormField';
import { PageHeader } from '@/components/common/PageHeader';
import { SectionCard } from '@/components/common/SectionCard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LOCALES, useI18n } from '@/i18n';
import {
  backupFileName,
  buildBackup,
  clearAllData,
  parseBackupText,
  restoreFromEnvelope,
  type RestorePreview,
} from '@/services/backup.service';
import {
  APP_NAME,
  APP_VERSION,
  DB_SCHEMA_VERSION,
  type ClinicalMedicationConfig,
  type MedicationProduct,
} from '@/types/domain';
import { formatDisplayDateTime } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { downloadTextFile } from '@/utils/format';
import { EMERGENCY_NOTE_KEY } from '@/utils/preferences';
import { ClinicalConfigSection } from './ClinicalConfigSection';

function formatBytes(bytes?: number): string {
  if (bytes === undefined) return 'Unknown';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const { themeMode, setThemeMode } = useTheme();
  const { children, selectedChildId, setSelectedChildId } = useSelectedChild();
  const configs =
    useLiveQuery(() => listClinicalConfigs(), [], [] as ClinicalMedicationConfig[]) ?? [];
  const products =
    useLiveQuery(() => listProducts(true), [], [] as MedicationProduct[]) ?? [];

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [usage, setUsage] = useState<number | undefined>();
  const [quota, setQuota] = useState<number | undefined>();
  const [persisted, setPersisted] = useState<boolean | undefined>();
  const [storageError, setStorageError] = useState('');

  const [emergencyNote, setEmergencyNote] = useState(() => {
    try {
      return window.localStorage.getItem(EMERGENCY_NOTE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [emergencySaved, setEmergencySaved] = useState(false);

  const refreshStorage = useCallback(async () => {
    setStorageError('');
    try {
      if (navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        setUsage(estimate.usage);
        setQuota(estimate.quota);
      }
      if (navigator.storage?.persisted) {
        setPersisted(await navigator.storage.persisted());
      }
    } catch {
      setStorageError(t('Storage estimate is not available in this browser.'));
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage estimate resolves asynchronously
    void refreshStorage();
  }, [refreshStorage]);

  const activeConfigs = configs.filter((config) => config.status === 'ACTIVE');

  const exportBackup = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const envelope = await buildBackup();
      downloadTextFile(backupFileName(), JSON.stringify(envelope, null, 2), 'application/json');
      setMessage(t('JSON backup generated. Keep the file safe; it contains personal child data.'));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    setError('');
    setMessage('');
    setRestoreError('');
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const preview = await parseBackupText(text);
      setRestorePreview(preview);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmRestore = async () => {
    if (!restorePreview) return;
    setRestoreError('');
    setBusy(true);
    try {
      await restoreFromEnvelope(restorePreview.envelope);
      setRestorePreview(null);
      setMessage(t('Backup restored. All records were replaced in one transaction.'));
    } catch (err) {
      setRestoreError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmClearAll = async () => {
    setError('');
    setBusy(true);
    try {
      await clearAllData();
      setConfirmClearOpen(false);
      setMessage(t('All local data has been cleared.'));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const requestPersistentStorage = async () => {
    setStorageError('');
    try {
      if (navigator.storage?.persist) {
        await navigator.storage.persist();
      } else {
        setStorageError(t('Persistent storage requests are not supported in this browser.'));
      }
      await refreshStorage();
    } catch {
      setStorageError(t('Persistent storage could not be requested in this browser.'));
    }
  };

  const saveEmergencyNote = () => {
    try {
      window.localStorage.setItem(EMERGENCY_NOTE_KEY, emergencyNote.trim());
      setEmergencySaved(true);
      setTimeout(() => setEmergencySaved(false), 2500);
    } catch {
      setError(t('The emergency note could not be saved in this browser.'));
    }
  };

  const themeOptions: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: t('Light'), icon: Sun },
    { value: 'dark', label: t('Dark'), icon: Moon },
    { value: 'system', label: t('System'), icon: Monitor },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t('Preferences & administration')}
        title={t('Settings & backup')}
        description={t(
          'Manage appearance, storage, backups, emergency information and clinical configurations. All data remains on this device.',
        )}
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          title={t('General')}
          description={t('Application preferences and default child.')}
        >
          <FormField label={t('Default child')} htmlFor="default-child" hint={t('Used by the header selector and dashboard.')}>
            <Select
              id="default-child"
              value={selectedChildId}
              disabled={children.length === 0}
              onChange={(event) => setSelectedChildId(event.target.value)}
            >
              {children.length === 0 ? <option value="">{t('No child profiles yet')}</option> : null}
              {children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </Select>
          </FormField>
        </SectionCard>

        <SectionCard
          title={t('Appearance')}
          description={t('Light and dark themes are supported on every screen.')}
        >
          <div className="flex flex-col gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Sun className="h-4 w-4 text-primary" aria-hidden="true" />
                {t('Theme')}
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Theme')}>
                {themeOptions.map((option) => {
                  const Icon = option.icon;
                  return (
                    <Button
                      key={option.value}
                      variant={themeMode === option.value ? 'primary' : 'outline'}
                      size="sm"
                      aria-pressed={themeMode === option.value}
                      onClick={() => setThemeMode(option.value)}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {option.label}
                    </Button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Languages className="h-4 w-4 text-primary" aria-hidden="true" />
                {t('Language')}
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Language')}>
                {LOCALES.map((item) => (
                  <Button
                    key={item.value}
                    variant={locale === item.value ? 'primary' : 'outline'}
                    size="sm"
                    aria-pressed={locale === item.value}
                    onClick={() => setLocale(item.value)}
                  >
                    <Globe2 className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Button>
                ))}
              </div>
              <p className="mt-2 text-xs text-text-secondary">
                {t('Changes apply immediately across the application and are saved on this device.')}
              </p>
            </div>
          </div>
        </SectionCard>
      </div>

      <ClinicalConfigSection />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          title={t('Backup and restore')}
          description={t(
            'JSON backup includes child profiles, growth records, medication products, medication history, clinical configurations, illness episodes, audit events and the schema version.',
          )}
        >
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void exportBackup()} disabled={busy}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('Export JSON backup')}
            </Button>
            <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={busy}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t('Restore from backup file')}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              aria-label={t('Select backup file')}
              onChange={(event) => void handleFileSelected(event.target.files?.[0])}
            />
          </div>
          <p className="text-xs leading-relaxed text-text-secondary">
            {t(
              'Restore validates the file format, schema version, data types, relationships, duplicates and checksum before showing a summary. Version 1.0 supports full replace restore only; existing data is never overwritten silently.',
            )}
          </p>
        </SectionCard>

        <SectionCard
          title={t('Storage on this device')}
          description={t(
            'IndexedDB storage is device-specific and is not encrypted by default. Browser settings or clearing site data can delete it.',
          )}
        >
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface-secondary/60 p-3 text-sm">
            <div>
              <dt className="text-xs text-text-secondary">{t('Estimated usage')}</dt>
              <dd className="mt-1 font-semibold">{formatBytes(usage)}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">{t('Estimated quota')}</dt>
              <dd className="mt-1 font-semibold">{formatBytes(quota)}</dd>
            </div>
            <div>
              <dt className="text-xs text-text-secondary">{t('Persistent storage')}</dt>
              <dd className="mt-1 font-semibold">
                {persisted === undefined
                  ? t('Unknown')
                  : persisted
                    ? t('Granted')
                    : t('Not granted')}
              </dd>
            </div>
          </dl>
          {storageError ? <Alert variant="warning">{storageError}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void requestPersistentStorage()}>
              <HardDrive className="h-4 w-4" aria-hidden="true" />
              {t('Request persistent storage')}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void refreshStorage()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t('Refresh storage estimate')}
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-text-secondary">
            {t(
              'On iPhone and iPad, add the application to the Home Screen and export backups regularly; mobile browsers can evict site data after periods of non-use.',
            )}
          </p>
        </SectionCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          title={t('Emergency information note')}
          description={t(
            'Optional note shown with emergency guidance (for example your local emergency number or poison centre number). It is stored only in this browser and is not part of backups.',
          )}
        >
          <FormField label={t('Emergency contact note')} htmlFor="emergency-note">
            <Input
              id="emergency-note"
              value={emergencyNote}
              onChange={(event) => setEmergencyNote(event.target.value)}
              placeholder={t('e.g. Emergency: 999 · Poison Centre: <number from official source>')}
            />
          </FormField>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" onClick={saveEmergencyNote}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {t('Save note')}
            </Button>
            {emergencySaved ? (
              <p className="text-sm font-medium text-success">{t('Emergency note saved.')}</p>
            ) : null}
          </div>
        </SectionCard>

        <SectionCard title={t('About')} description={APP_NAME}>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-xl bg-surface-secondary/60 p-3">
              <dt className="text-xs text-text-secondary">{t('Application version')}</dt>
              <dd className="mt-1 font-semibold">{APP_VERSION}</dd>
            </div>
            <div className="rounded-xl bg-surface-secondary/60 p-3">
              <dt className="text-xs text-text-secondary">{t('Database schema version')}</dt>
              <dd className="mt-1 font-semibold">{DB_SCHEMA_VERSION}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-text-secondary">{t('ACTIVE clinical configurations')}</dt>
              <dd className="mt-1 font-medium">
                {activeConfigs.length === 0 ? (
                  <span className="text-text-secondary">
                    {t(
                      'None. All medication calculators are disabled until a configuration is verified and activated.',
                    )}
                  </span>
                ) : (
                  <ul className="mt-1 flex flex-col gap-1.5">
                    {activeConfigs.map((config) => {
                      const product = products.find((item) => item.id === config.productId);
                      return (
                        <li key={config.id} className="rounded-lg bg-success-bg px-2.5 py-1.5 text-success">
                          {product ? productDisplayName(product) : config.productName} — {t('Version')}{' '}
                          {config.version}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-text-secondary">
            {t(
              'This is a personal record-keeping and calculation aid. It is not a diagnostic system, an automated prescription system, or a replacement for a doctor or pharmacist.',
            )}
          </p>
        </SectionCard>
      </div>

      <SectionCard
        title={t('Data management')}
        description={t(
          'Clearing data removes every child profile, record, configuration and audit event from this device. Export a backup first.',
        )}
        className="border-danger/30"
      >
        <Button
          variant="danger"
          className="self-start"
          onClick={() => setConfirmClearOpen(true)}
          disabled={busy}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {t('Clear all local data')}
        </Button>
      </SectionCard>

      <Dialog
        open={Boolean(restorePreview)}
        onOpenChange={(open) => {
          if (!open) setRestorePreview(null);
        }}
        title={t('Restore backup')}
        description={t('Review the backup contents before replacing all local data.')}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setRestorePreview(null)} disabled={busy}>
              {t('Cancel')}
            </Button>
            <Button variant="danger" onClick={() => void confirmRestore()} disabled={busy}>
              {busy ? t('Restoring…') : t('Replace all data with backup')}
            </Button>
          </>
        }
      >
        {restorePreview ? (
          <div className="flex flex-col gap-4">
            {restoreError ? <Alert variant="danger">{restoreError}</Alert> : null}
            <Alert variant="warning" title={t('Full replace restore')}>
              {t(
                'This restores the backup in one transaction and replaces all current local data. No existing data is merged or overwritten silently.',
              )}
            </Alert>
            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border p-3 text-sm sm:grid-cols-4">
              {[
                [t('Children'), restorePreview.summary.children],
                [t('Growth records'), restorePreview.summary.growthRecords],
                [t('Products'), restorePreview.summary.medicationProducts],
                [t('Configurations'), restorePreview.summary.clinicalConfigs],
                [t('Medication records'), restorePreview.summary.medicationRecords],
                [t('Episodes'), restorePreview.summary.illnessEpisodes],
                [t('Audit events'), restorePreview.summary.auditEvents],
                [t('Schema version'), restorePreview.envelope.schemaVersion],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg bg-surface-secondary/60 p-2">
                  <dt className="text-xs text-text-secondary">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-text-secondary">
              {t('Backup app version')} {restorePreview.envelope.appVersion} · {t('exported')}{' '}
              {formatDisplayDateTime(restorePreview.envelope.exportedAt)} · {t('checksum verified')}
            </p>
            {restorePreview.warnings.length > 0 ? (
              <Alert variant="warning" title={t('Warnings')}>
                <ul className="list-disc pl-4">
                  {restorePreview.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <ConfirmationDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title={t('Clear all local data?')}
        description={t('This cannot be undone.')}
        confirmLabel={t('Clear all data')}
        tone="danger"
        busy={busy}
        onConfirm={() => void confirmClearAll()}
      >
        <Alert variant="danger" title={t('Permanent deletion')}>
          <p className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {t(
                'All children, growth records, medication products, clinical configurations, medication records, episodes and audit events will be permanently deleted from this device.',
              )}
            </span>
          </p>
        </Alert>
        <p className="mt-3 flex items-center gap-2 text-xs text-text-secondary">
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          {t('Export a JSON backup before clearing data.')}
        </p>
      </ConfirmationDialog>
    </div>
  );
}
