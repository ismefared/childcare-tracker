import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  HardDrive,
  Phone,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';

import { listClinicalConfigs } from '@/database/repositories/clinicalConfig.repo';
import { listProducts, productDisplayName } from '@/database/repositories/products.repo';
import { useTheme } from '@/app/providers/ThemeProvider';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  const { theme, setTheme } = useTheme();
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

  const refreshStorage = async () => {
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
      setStorageError('Storage estimate is not available in this browser.');
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage estimate resolves asynchronously
    void refreshStorage();
  }, []);

  const activeConfigs = configs.filter((config) => config.status === 'ACTIVE');

  const exportBackup = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const envelope = await buildBackup();
      downloadTextFile(
        backupFileName(),
        JSON.stringify(envelope, null, 2),
        'application/json',
      );
      setMessage('JSON backup generated. Keep the file safe; it contains personal child data.');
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
      setMessage('Backup restored. All records were replaced in one transaction.');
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
      setMessage('All local data has been cleared.');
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
        setStorageError('Persistent storage requests are not supported in this browser.');
      }
      await refreshStorage();
    } catch {
      setStorageError('Persistent storage could not be requested in this browser.');
    }
  };

  const saveEmergencyNote = () => {
    try {
      window.localStorage.setItem(EMERGENCY_NOTE_KEY, emergencyNote.trim());
      setEmergencySaved(true);
      setTimeout(() => setEmergencySaved(false), 2500);
    } catch {
      setError('The emergency note could not be saved in this browser.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Settings & backup"
        description="Manage appearance, storage, backups, emergency information and clinical configurations. All data remains on this device."
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}

      <ClinicalConfigSection />

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Light and dark themes are supported on every screen.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Theme">
            <Button
              variant={theme === 'light' ? 'primary' : 'outline'}
              size="sm"
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
            >
              Light
            </Button>
            <Button
              variant={theme === 'dark' ? 'primary' : 'outline'}
              size="sm"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
            >
              Dark
            </Button>
          </div>
          <p className="text-xs text-text-secondary">
            Language: English. UI strings are stored in a catalogue so Bahasa Melayu can be added
            without restructuring components.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Backup and restore</CardTitle>
          <CardDescription>
            JSON backup includes child profiles, growth records, medication products, medication
            history, clinical configurations, illness episodes, audit events and the schema version.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void exportBackup()} disabled={busy}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export JSON backup
            </Button>
            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Restore from backup file
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              aria-label="Select backup file"
              onChange={(event) => void handleFileSelected(event.target.files?.[0])}
            />
          </div>
          <p className="text-xs text-text-secondary">
            Restore validates the file format, schema version, data types, relationships,
            duplicates and checksum before showing a summary. Version 1.0 supports full replace
            restore only; existing data is never overwritten silently.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Storage on this device</CardTitle>
          <CardDescription>
            IndexedDB storage is device-specific and is not encrypted by default. Browser settings
            or clearing site data can delete it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-text-secondary">Estimated usage</dt>
              <dd className="font-medium">{formatBytes(usage)}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Estimated quota</dt>
              <dd className="font-medium">{formatBytes(quota)}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Persistent storage</dt>
              <dd className="font-medium">
                {persisted === undefined ? 'Unknown' : persisted ? 'Granted' : 'Not granted'}
              </dd>
            </div>
          </dl>
          {storageError ? <Alert variant="warning">{storageError}</Alert> : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void requestPersistentStorage()}>
              <HardDrive className="h-4 w-4" aria-hidden="true" />
              Request persistent storage
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void refreshStorage()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Refresh storage estimate
            </Button>
          </div>
          <p className="text-xs text-text-secondary">
            On iPhone and iPad, add the application to the Home Screen and export backups
            regularly; mobile browsers can evict site data after periods of non-use.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Emergency information note</CardTitle>
          <CardDescription>
            Optional note shown with emergency guidance (for example your local emergency number
            or poison centre number). It is stored only in this browser and is not part of backups.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emergency-note">Emergency contact note</Label>
            <Input
              id="emergency-note"
              value={emergencyNote}
              onChange={(event) => setEmergencyNote(event.target.value)}
              placeholder="e.g. Emergency: 999 · Poison Centre: <number from official source>"
            />
          </div>
          <Button variant="outline" size="sm" className="self-start" onClick={saveEmergencyNote}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Save note
          </Button>
          {emergencySaved ? <p className="text-sm text-success">Emergency note saved.</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>About</CardTitle>
          <CardDescription>{APP_NAME}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">Application version</dt>
              <dd className="font-medium">{APP_VERSION}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">Database schema version</dt>
              <dd className="font-medium">{DB_SCHEMA_VERSION}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-text-secondary">ACTIVE clinical configurations</dt>
              <dd className="font-medium">
                {activeConfigs.length === 0 ? (
                  'None. All medication calculators are disabled until a configuration is verified and activated.'
                ) : (
                  <ul className="mt-1 flex flex-col gap-1">
                    {activeConfigs.map((config) => {
                      const product = products.find((item) => item.id === config.productId);
                      return (
                        <li key={config.id}>
                          {product ? productDisplayName(product) : config.productName} — version{' '}
                          {config.version}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-text-secondary">
            This is a personal record-keeping and calculation aid. It is not a diagnostic system, an
            automated prescription system, or a replacement for a doctor or pharmacist.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-danger">Data management</CardTitle>
          <CardDescription>
            Clearing data removes every child profile, record, configuration and audit event from
            this device. Export a backup first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="danger"
            className="self-start"
            onClick={() => setConfirmClearOpen(true)}
            disabled={busy}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear all local data
          </Button>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(restorePreview)}
        onOpenChange={(open) => {
          if (!open) setRestorePreview(null);
        }}
        title="Restore backup"
        description="Review the backup contents before replacing all local data."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setRestorePreview(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmRestore()} disabled={busy}>
              {busy ? 'Restoring…' : 'Replace all data with backup'}
            </Button>
          </>
        }
      >
        {restorePreview ? (
          <div className="flex flex-col gap-4">
            {restoreError ? <Alert variant="danger">{restoreError}</Alert> : null}
            <Alert variant="warning" title="Full replace restore">
              This restores the backup in one transaction and replaces all current local data. No
              existing data is merged or overwritten silently.
            </Alert>
            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-border p-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-text-secondary">Children</dt>
                <dd className="font-semibold">{restorePreview.summary.children}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Growth records</dt>
                <dd className="font-semibold">{restorePreview.summary.growthRecords}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Products</dt>
                <dd className="font-semibold">{restorePreview.summary.medicationProducts}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Configurations</dt>
                <dd className="font-semibold">{restorePreview.summary.clinicalConfigs}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Medication records</dt>
                <dd className="font-semibold">{restorePreview.summary.medicationRecords}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Episodes</dt>
                <dd className="font-semibold">{restorePreview.summary.illnessEpisodes}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Audit events</dt>
                <dd className="font-semibold">{restorePreview.summary.auditEvents}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Schema version</dt>
                <dd className="font-semibold">{restorePreview.envelope.schemaVersion}</dd>
              </div>
            </dl>
            <p className="text-xs text-text-secondary">
              Backup app version {restorePreview.envelope.appVersion} · exported{' '}
              {formatDisplayDateTime(restorePreview.envelope.exportedAt)} · checksum verified
            </p>
            {restorePreview.warnings.length > 0 ? (
              <Alert variant="warning" title="Warnings">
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

      <Dialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Clear all local data?"
        description="This cannot be undone."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmClearOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmClearAll()} disabled={busy}>
              Clear all data
            </Button>
          </>
        }
      >
        <Alert variant="danger" title="Permanent deletion">
          <p className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              All children, growth records, medication products, clinical configurations,
              medication records, episodes and audit events will be permanently deleted from this
              device.
            </span>
          </p>
        </Alert>
        <p className="mt-3 flex items-center gap-2 text-xs text-text-secondary">
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          Export a JSON backup before clearing data.
        </p>
      </Dialog>
    </div>
  );
}
