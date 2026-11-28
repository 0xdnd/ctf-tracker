import React, { useState, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Lock, Upload } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore, type MergeBackupResult } from '../../store/useCtfStore';
import { toast } from '../../store/useToastStore';
import { assertJsonFileWithinLimit } from '../../utils/importLimits';
import SyncConflictReview from './SyncConflictReview';
import type { ConflictChoice, SyncConflict, SyncMergeSummary } from '../../utils/syncMerge';
import { playCyberSound } from '../../utils/helpers';
import { decryptBackup, isEncryptedBackup } from '../../utils/backupCrypto';
import { checkBackupIntegrity, importBackupFile, isV3BackupText } from '../../store/backupFile';
import {
  PASSPHRASE_INPUT_CLASS,
  describeCryptoError,
  type BackupCryptoControl,
} from './BackupExportSection';

const MERGE_ERROR: Partial<Record<MergeBackupResult['status'], string>> = {
  invalid: 'Invalid backup format. Ensure it contains a valid "machines" array.',
  busy: 'Another ZeroBox tab is merging a sync file. Try again when it finishes.',
  gated:
    'Writes are blocked in this tab (another tab is restoring or merging, or ZeroBox was updated). Reload and try again.',
  'snapshot-failed': 'Could not save a pre-sync snapshot, so nothing was merged. Free up storage and try again.',
};

const describeMergeSummary = (s: SyncMergeSummary): string => {
  const extra = [
    s.notesAdded && `${s.notesAdded} notes`,
    s.sessionsAdded && `${s.sessionsAdded} sessions`,
    s.edgesAdded && `${s.edgesAdded} graph links`,
    s.lootAdded && `${s.lootAdded} loot entries`,
  ].filter(Boolean);
  return `Added ${s.added}, updated ${s.updated}, removed ${s.removed}, conflicts resolved ${s.conflictsResolved}.${
    extra.length ? ` Also added ${extra.join(', ')}.` : ''
  }`;
};

interface BackupImportSectionProps {
  crypto: BackupCryptoControl;
  mergeBusy: boolean;
  setMergeBusy: React.Dispatch<React.SetStateAction<boolean>>;
  onSnapshotSaved: () => void;
}

export const BackupImportSection: React.FC<BackupImportSectionProps> = ({
  crypto,
  mergeBusy,
  setMergeBusy,
  onSnapshotSaved,
}) => {
  const { setBackupModalOpen, importBackup, mergeBackup, soundEnabled } = useCtfStore(
    useShallow((s) => ({
      setBackupModalOpen: s.setBackupModalOpen,
      importBackup: s.importBackup,
      mergeBackup: s.mergeBackup,
      soundEnabled: s.soundEnabled,
    })),
  );

  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importPassphrase, setImportPassphrase] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [pendingMerge, setPendingMerge] = useState<{ payload: string; conflicts: SyncConflict[] } | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, ConflictChoice>>({});
  const [mergeResult, setMergeResult] = useState<
    Pick<Extract<MergeBackupResult, { status: 'merged' }>, 'summary' | 'legacy' | 'warnings' | 'snapshot'> | null
  >(null);
  const [mergeNotice, setMergeNotice] = useState('');

  const importIsEncrypted = useMemo(() => isEncryptedBackup(importText), [importText]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      assertJsonFileWithinLimit(file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err), 'File too large to import');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) setImportText(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const runMerge = async (payload: string, chosen?: Record<string, ConflictChoice>) => {
    setMergeBusy(true);
    setImportStatus('idle');
    setMergeResult(null);
    setMergeNotice('');
    let result: MergeBackupResult;
    try {
      result = await mergeBackup(payload, chosen);
    } catch (err) {
      result = { status: 'failed', error: err instanceof Error ? err.message : String(err) };
    } finally {
      setMergeBusy(false);
    }
    if (result.status === 'merged') {
      setPendingMerge(null);
      setResolutions({});
      setMergeResult({
        summary: result.summary,
        legacy: result.legacy,
        warnings: result.warnings ?? [],
        snapshot: result.snapshot,
      });
      setImportPassphrase('');
      setImportText('');
      onSnapshotSaved();
      if (soundEnabled) playCyberSound('root');
      return;
    }
    if (result.status === 'conflicts') {
      const ids = new Set(result.conflicts.map((c) => c.id));
      setResolutions((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => ids.has(id))));
      setPendingMerge({ payload, conflicts: result.conflicts });
      return;
    }
    setPendingMerge(null);
    setImportStatus('error');
    setErrorMessage(
      result.status === 'failed' ? `Merge failed: ${result.error}` : MERGE_ERROR[result.status] ?? 'Merge failed.',
    );
  };

  const runVerifiedImport = async (payload: string) => {
    if (importMode === 'merge') {
      const integrity = await checkBackupIntegrity(payload);
      if (integrity) {
        setImportStatus('error');
        setErrorMessage(integrity.message);
        return;
      }
      await runMerge(payload);
      return;
    }
    const result = await importBackupFile(payload);
    if (!result.ok) {
      setImportStatus('error');
      setErrorMessage(result.message);
      return;
    }
    setImportStatus('success');
    setErrorMessage('');
    setImportPassphrase('');
    setImportWarnings(result.warnings);
    if (soundEnabled) playCyberSound('root');
    if (result.warnings.length === 0) {
      setTimeout(() => {
        setBackupModalOpen(false);
        setImportStatus('idle');
      }, 1500);
    }
  };

  const handleExecuteImport = async () => {
    if (!importText.trim() || crypto.busyRef.current || mergeBusy || pendingMerge) return;
    setMergeResult(null);
    setMergeNotice('');
    let payload = importText;
    if (importIsEncrypted) {
      if (!importPassphrase) {
        setImportStatus('error');
        setErrorMessage('Enter the passphrase to decrypt this backup.');
        return;
      }
      const token = ++crypto.opToken.current;
      crypto.busyRef.current = true;
      setImportStatus('idle');
      crypto.setBusy('import');
      try {
        payload = await decryptBackup(importText, importPassphrase);
      } catch (err) {
        if (crypto.opToken.current === token) {
          setImportStatus('error');
          setErrorMessage(describeCryptoError(err));
        }
        return;
      } finally {
        if (crypto.opToken.current === token) {
          crypto.busyRef.current = false;
          crypto.setBusy(null);
        }
      }
      if (crypto.opToken.current !== token) return;
    }
    setImportWarnings([]);
    if (isV3BackupText(payload)) {
      await runVerifiedImport(payload);
      return;
    }
    if (importMode === 'merge') {
      await runMerge(payload);
      return;
    }
    if (!useCtfStore.getState().isCatalogLoaded) await useCtfStore.getState().loadCatalog();
    try {
      const success = importBackup(payload);
      if (success) {
        setImportStatus('success');
        setErrorMessage('');
        setImportPassphrase('');
        if (soundEnabled) playCyberSound('root');
        setTimeout(() => {
          setBackupModalOpen(false);
          setImportStatus('idle');
        }, 1500);
      } else {
        setImportStatus('error');
        setErrorMessage('Invalid backup format. Ensure it contains a valid "machines" array.');
      }
    } catch {
      setImportStatus('error');
      setErrorMessage('Malformed JSON syntax. Please check the imported text.');
    }
  };

  const handleApplyResolvedMerge = () => {
    if (!pendingMerge || mergeBusy) return;
    if (!pendingMerge.conflicts.every((c) => resolutions[c.id])) return;
    void runMerge(pendingMerge.payload, resolutions);
  };

  const handleCancelMerge = () => {
    setPendingMerge(null);
    setResolutions({});
    setMergeNotice('Merge cancelled. Nothing was changed.');
  };

  return (
    <div data-tour="backup-restore" className="p-3.5 rounded-lg bg-surface-card border border-subtle space-y-3">
      <div>
        <span className="font-semibold text-primary text-sm block">Restore or merge state</span>
        <span className="text-muted text-[11px]">
          Paste JSON content or upload a backup or sync file, then merge it into this device or replace your profile
          with it.
        </span>
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-[11px] font-medium text-secondary mb-1">How to apply the file</legend>
        <div className="flex items-start gap-2 text-[11px]">
          <input
            id="backup-import-mode-merge"
            type="radio"
            name="backup-import-mode"
            value="merge"
            checked={importMode === 'merge'}
            onChange={() => setImportMode('merge')}
            aria-describedby="backup-import-mode-merge-help"
            className="mt-0.5 text-accent focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer"
          />
          <div>
            <label
              htmlFor="backup-import-mode-merge"
              className={`font-medium cursor-pointer ${importMode === 'merge' ? 'text-primary' : 'text-secondary'}`}
            >
              Merge (recommended)
            </label>
            <p id="backup-import-mode-merge-help" className="text-muted">
              Adds what is new in the file and keeps your local work. Machines changed on both devices are shown for you
              to choose. A pre-sync snapshot is saved first.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2 text-[11px]">
          <input
            id="backup-import-mode-replace"
            type="radio"
            name="backup-import-mode"
            value="replace"
            checked={importMode === 'replace'}
            onChange={() => setImportMode('replace')}
            aria-describedby="backup-import-mode-replace-help"
            className="mt-0.5 text-accent focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer"
          />
          <div>
            <label
              htmlFor="backup-import-mode-replace"
              className={`font-medium cursor-pointer ${importMode === 'replace' ? 'text-primary' : 'text-secondary'}`}
            >
              Replace
            </label>
            <p id="backup-import-mode-replace-help" className="text-muted">
              Overwrites this profile with the file.
            </p>
          </div>
        </div>
        {importMode === 'replace' && (
          <div className="p-2.5 rounded-lg bg-callout-warn-bg border border-callout-warn-border text-[11px] text-callout-warn-fg flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Replace discards your current machines, notes, sessions and settings and uses the file&apos;s copy instead
              (credentials and loot are still merged). Changes made here since that file was exported are lost.
            </span>
          </div>
        )}
      </fieldset>

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5 px-3 py-1.5 max-sm:py-3 rounded-lg bg-surface-card border border-subtle text-secondary hover:border-strong cursor-pointer transition-colors">
          <Upload className="w-3.5 h-3.5" />
          <span>Upload JSON</span>
          <input
            id="backup-upload-json-file"
            name="backup-upload-json-file"
            aria-label="Upload JSON backup file"
            type="file"
            accept=".json,application/json"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>

      <textarea
        id="backup-import-json-text"
        name="backup-import-json-text"
        aria-label="Paste JSON backup content"
        rows={4}
        value={importText}
        onChange={(e) => setImportText(e.target.value)}
        placeholder="Or paste exported JSON content directly here..."
        className="w-full p-2.5 rounded bg-surface-card border border-subtle text-xs text-primary placeholder:text-muted focus:outline-none focus:border-accent resize-none font-mono text-xs"
      />

      {importIsEncrypted && (
        <div className="p-3 rounded-lg bg-surface-sunken border border-subtle space-y-2">
          <div className="flex items-center gap-1.5 font-semibold text-primary">
            <Lock className="w-3.5 h-3.5 text-muted" />
            <span>Encrypted backup detected</span>
          </div>
          <label htmlFor="backup-import-passphrase" className="block text-[11px] text-muted">
            Backup passphrase
          </label>
          <input
            id="backup-import-passphrase"
            name="backup-import-passphrase"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={importPassphrase}
            onChange={(e) => {
              setImportPassphrase(e.target.value);
              if (importStatus === 'error') setImportStatus('idle');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleExecuteImport();
              }
            }}
            disabled={crypto.busy === 'import'}
            className={PASSPHRASE_INPUT_CLASS}
          />
          {crypto.busy === 'import' && (
            <div role="status" aria-live="polite" className="flex items-center gap-2 text-[11px] text-secondary">
              <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
              <span>Decrypting backup (deriving key)...</span>
            </div>
          )}
        </div>
      )}

      {importStatus === 'error' && (
        <div role="alert" className="flex items-center gap-2 text-callout-danger-fg text-xs">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {importStatus === 'success' && (
        <div className="flex items-center gap-2 text-callout-success-fg text-xs">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>State restored. Refreshing...</span>
        </div>
      )}

      {importStatus === 'success' && importWarnings.length > 0 && (
        <div
          role="status"
          className="p-2.5 rounded-lg bg-callout-warn-bg border border-callout-warn-border text-[11px] text-callout-warn-fg flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <ul className="list-disc pl-4">
            {importWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {mergeNotice && (
        <p role="status" className="text-[11px] text-secondary">
          {mergeNotice}
        </p>
      )}

      {mergeResult && (
        <div
          role="status"
          className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
            mergeResult.warnings.length
              ? 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg'
              : 'bg-callout-success-bg border-callout-success-border text-callout-success-fg'
          }`}
        >
          {mergeResult.warnings.length ? (
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>
            <span className="font-semibold block">
              {mergeResult.warnings.length ? 'Merged with warnings' : 'Merge complete'}
            </span>
            <span className="block">{describeMergeSummary(mergeResult.summary)}</span>
            <span className="block">
              {mergeResult.snapshot === 'empty'
                ? 'There was no saved data on this device yet, so no pre-sync snapshot was needed'
                : 'A pre-sync snapshot was saved (you can restore it below)'}
              {mergeResult.legacy ? '. This file had no sync data, so it was merged as a union' : ''}.
            </span>
            {mergeResult.warnings.length > 0 && (
              <>
                <span className="block mt-1">
                  The merge is applied in this tab, but some data could not be saved yet. Export a backup now; ZeroBox
                  retries on the next save.
                </span>
                <ul className="list-disc pl-4">
                  {mergeResult.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </>
            )}
          </span>
        </div>
      )}

      {pendingMerge && (
        <SyncConflictReview
          conflicts={pendingMerge.conflicts}
          resolutions={resolutions}
          onChoose={(id, choice) => setResolutions((prev) => ({ ...prev, [id]: choice }))}
          onApply={handleApplyResolvedMerge}
          onCancel={handleCancelMerge}
          busy={mergeBusy}
        />
      )}

      {mergeBusy && !pendingMerge && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 text-[11px] text-secondary">
          <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
          <span>Merging (saving a pre-sync snapshot first)...</span>
        </div>
      )}

      {!pendingMerge && (
        <button
          disabled={!importText.trim() || crypto.busy !== null || mergeBusy || (importIsEncrypted && !importPassphrase)}
          onClick={handleExecuteImport}
          className="px-3.5 py-1.5 max-sm:py-3 rounded-lg bg-accent text-on-accent font-medium hover:brightness-110 active:scale-[0.97] transition-[opacity,filter,transform] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {importMode === 'merge'
            ? importIsEncrypted
              ? 'Decrypt and merge'
              : 'Merge into this device'
            : importIsEncrypted
              ? 'Decrypt and import'
              : 'Import and apply'}
        </button>
      )}
    </div>
  );
};
