import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Loader2,
  Lock,
  Package,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore } from '../../store/useCtfStore';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { formatBackupAge, recordBackupSuccess, useBackupReminderStore } from '../../utils/backupReminder';
import {
  BackupCryptoError,
  MIN_PASSPHRASE_LENGTH,
  WRONG_PASSPHRASE_MESSAGE,
  encryptBackup,
  passphraseLength,
  passphraseStrength,
  type PassphraseStrength,
} from '../../utils/backupCrypto';
import { buildBackupFile } from '../../store/backupFile';
import { CatalogNotLoadedError } from '../../store/catalogGuard';
import { isChecksumAvailable } from '../../utils/backupChecksum';

const STRENGTH_LABEL: Record<PassphraseStrength, string> = {
  'too-short': 'Too short',
  weak: 'Weak',
  fair: 'Fair',
  strong: 'Strong',
};

const STRENGTH_CLASS: Record<PassphraseStrength, string> = {
  'too-short': 'text-callout-warn-fg',
  weak: 'text-callout-warn-fg',
  fair: 'text-secondary',
  strong: 'text-callout-success-fg',
};

const EXPORT_BUILD_ERROR = 'Could not read your notes from IndexedDB, so no backup was made. Try again.';

export const PASSPHRASE_INPUT_CLASS =
  'w-full p-2.5 rounded bg-surface-card border border-subtle text-xs text-primary placeholder:text-muted focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/50 font-mono';

export const describeCryptoError = (err: unknown): string =>
  err instanceof BackupCryptoError || err instanceof CatalogNotLoadedError ? err.message : WRONG_PASSPHRASE_MESSAGE;

export interface BackupCryptoControl {
  available: boolean;
  busy: 'export' | 'import' | null;
  setBusy: React.Dispatch<React.SetStateAction<'export' | 'import' | null>>;
  busyRef: React.MutableRefObject<boolean>;
  opToken: React.MutableRefObject<number>;
}

interface BackupExportSectionProps {
  crypto: BackupCryptoControl;
  encryptExport: boolean;
  setEncryptExport: React.Dispatch<React.SetStateAction<boolean>>;
}

export const BackupExportSection: React.FC<BackupExportSectionProps> = ({
  crypto,
  encryptExport,
  setEncryptExport,
}) => {
  const { exportSyncFile, machines, cheatsheets, soundEnabled } = useCtfStore(
    useShallow((s) => ({
      exportSyncFile: s.exportSyncFile,
      machines: s.machines,
      cheatsheets: s.cheatsheets,
      soundEnabled: s.soundEnabled,
    })),
  );
  const lastBackupAt = useBackupReminderStore((s) => s.lastBackupAt);

  const [copied, setCopied] = useState(false);
  const [redactSecrets, setRedactSecrets] = useState(false);
  const [isExportingVault, setIsExportingVault] = useState(false);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [exportPassphraseConfirm, setExportPassphraseConfirm] = useState('');
  const [exportError, setExportError] = useState('');
  const [syncExportNotice, setSyncExportNotice] = useState('');

  const encrypting = encryptExport && crypto.available;
  const exportPassphraseLength = passphraseLength(exportPassphrase);
  const exportPassphraseTooShort = exportPassphrase.length > 0 && exportPassphraseLength < MIN_PASSPHRASE_LENGTH;
  const exportPassphraseMismatch =
    exportPassphraseConfirm.length > 0 &&
    exportPassphrase.normalize('NFC') !== exportPassphraseConfirm.normalize('NFC');
  const exportPassphraseValid =
    exportPassphraseLength >= MIN_PASSPHRASE_LENGTH &&
    exportPassphrase.normalize('NFC') === exportPassphraseConfirm.normalize('NFC');
  const exportBlocked = crypto.busy !== null || (encrypting && !exportPassphraseValid);
  const strength = passphraseStrength(exportPassphrase);
  const exportPassphraseNotice = exportPassphraseTooShort
    ? `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`
    : exportPassphraseMismatch
      ? 'Passphrases do not match.'
      : '';

  const buildEncryptedExport = async (
    makePlaintext: () => string | Promise<string> = () => buildBackupFile({ redactSecrets }),
  ): Promise<string | null> => {
    if (crypto.busyRef.current || !exportPassphraseValid) return null;
    const token = ++crypto.opToken.current;
    crypto.busyRef.current = true;
    setExportError('');
    crypto.setBusy('export');
    try {
      const envelope = await encryptBackup(await makePlaintext(), exportPassphrase);
      return crypto.opToken.current === token ? envelope : null;
    } catch (err) {
      if (crypto.opToken.current === token) setExportError(describeCryptoError(err));
      return null;
    } finally {
      if (crypto.opToken.current === token) {
        crypto.busyRef.current = false;
        crypto.setBusy(null);
      }
    }
  };

  const triggerBackupDownload = (text: string, encrypted: boolean, kind: 'backup' | 'sync' = 'backup') => {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStr = new Date().toISOString().slice(0, 10);
    const variant = encrypted ? 'encrypted_' : redactSecrets ? 'redacted_' : '';
    link.download = kind === 'sync' ? `zerobox_sync_${dateStr}.json` : `zerobox_ctf_backup_${variant}${dateStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (kind === 'backup') recordBackupSuccess();
    if (soundEnabled) playCyberSound('root');
  };

  const buildPlainExport = async (): Promise<string | null> => {
    if (crypto.busyRef.current) return null;
    setExportError('');
    try {
      return await buildBackupFile({ redactSecrets });
    } catch (err) {
      console.error('Failed to build the backup file:', err);
      setExportError(err instanceof CatalogNotLoadedError ? err.message : EXPORT_BUILD_ERROR);
      return null;
    }
  };

  const handleDownloadBackup = async () => {
    if (!encrypting) {
      const text = await buildPlainExport();
      if (text !== null) triggerBackupDownload(text, false);
      return;
    }
    const envelope = await buildEncryptedExport();
    if (envelope !== null) {
      triggerBackupDownload(envelope, true);
      setExportPassphrase('');
      setExportPassphraseConfirm('');
    }
  };

  const handleExportSyncFile = async () => {
    if (!crypto.available) return;
    if (!encrypting) {
      setEncryptExport(true);
      setExportError('');
      setSyncExportNotice('Sync files are always encrypted. Enter and confirm a passphrase above, then export again.');
      return;
    }
    setSyncExportNotice('');
    const envelope = await buildEncryptedExport(() => exportSyncFile());
    if (envelope !== null) {
      triggerBackupDownload(envelope, true, 'sync');
      setExportPassphrase('');
      setExportPassphraseConfirm('');
    }
  };

  const handleExportObsidianVault = async () => {
    try {
      setIsExportingVault(true);
      const { generateObsidianVaultZip } = await import('../../utils/obsidianVaultExporter');
      const zipBlob = await generateObsidianVaultZip(machines, cheatsheets);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.download = `ZeroBox-Obsidian-Vault-${dateStr}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      if (soundEnabled) playCyberSound('root');
    } catch (err) {
      console.error('Failed to generate Obsidian Vault zip:', err);
    } finally {
      setIsExportingVault(false);
    }
  };

  const handleCopyBackup = async () => {
    const text = encrypting ? await buildEncryptedExport() : await buildPlainExport();
    if (text === null) return;
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setExportError('Could not write to the clipboard. Use Download instead.');
      return;
    }
    setCopied(true);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      {/* Section 1: Export JSON */}
      <div data-tour="backup-export" className="p-3.5 rounded-lg bg-surface-card border border-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-semibold text-primary text-sm block">Export state (JSON)</span>
            <span className="text-muted text-[11px]">
              Snapshot of machine flags, writeups, custom boxes, timers and payloads.
            </span>
            <span data-testid="backup-last-backup" className="text-muted text-[11px] block mt-0.5">
              {lastBackupAt ? `Last backup: ${formatBackupAge(lastBackupAt, Date.now())}` : 'Never backed up'}
            </span>
            <span id="backup-export-contents-note" className="text-muted text-[11px] block mt-0.5">
              {isChecksumAvailable()
                ? 'Also includes your exam simulator data and notes, with a checksum that is verified on import.'
                : 'Also includes your exam simulator data and notes. This page cannot add a checksum (open ZeroBox over HTTPS or on localhost for a verified backup).'}
            </span>
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] text-secondary hover:text-primary pt-0.5">
          <input
            type="checkbox"
            checked={redactSecrets}
            onChange={(e) => setRedactSecrets(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-strong text-accent focus-visible:ring-2 focus-visible:ring-accent/50 bg-surface-card cursor-pointer"
          />
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-muted" />
            <span>Redact sensitive credentials (LHOST, target IPs, passwords and tokens)</span>
          </span>
        </label>

        <div className="space-y-2">
          <label
            className={`flex items-center gap-2 select-none text-[11px] pt-0.5 ${
              crypto.available ? 'cursor-pointer text-secondary hover:text-primary' : 'cursor-not-allowed text-muted'
            }`}
          >
            <input
              id="backup-encrypt-toggle"
              name="backup-encrypt-toggle"
              type="checkbox"
              checked={encrypting}
              disabled={!crypto.available}
              aria-describedby={crypto.available ? undefined : 'backup-encrypt-unavailable'}
              onChange={(e) => {
                setEncryptExport(e.target.checked);
                setExportError('');
                if (!e.target.checked) {
                  setExportPassphrase('');
                  setExportPassphraseConfirm('');
                }
              }}
              className="w-3.5 h-3.5 rounded border-strong text-accent focus-visible:ring-2 focus-visible:ring-accent/50 bg-surface-card cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-muted" />
              <span>Encrypt with passphrase</span>
            </span>
          </label>

          {!crypto.available && (
            <p id="backup-encrypt-unavailable" className="text-[11px] text-muted pl-5">
              Encryption is unavailable because this page is not in a secure context. Open ZeroBox over HTTPS or on
              localhost to encrypt backups.
            </p>
          )}

          {encrypting && (
            <div className="space-y-2.5 pl-0 sm:pl-5">
              <div className="p-2.5 rounded-lg bg-callout-warn-bg border border-callout-warn-border text-[11px] text-callout-warn-fg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>There is no recovery. If you lose this passphrase, the backup cannot be opened.</span>
              </div>

              <div className="space-y-1">
                <label htmlFor="backup-export-passphrase" className="block text-[11px] font-medium text-secondary">
                  Export passphrase
                </label>
                <input
                  id="backup-export-passphrase"
                  name="backup-export-passphrase"
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={exportPassphrase}
                  onChange={(e) => setExportPassphrase(e.target.value)}
                  aria-describedby="backup-export-passphrase-strength backup-export-passphrase-notice"
                  aria-invalid={exportPassphraseTooShort || undefined}
                  className={PASSPHRASE_INPUT_CLASS}
                />
                {exportPassphrase.length > 0 && (
                  <p id="backup-export-passphrase-strength" className={`text-[11px] ${STRENGTH_CLASS[strength]}`}>
                    Strength: {STRENGTH_LABEL[strength]}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="backup-export-passphrase-confirm"
                  className="block text-[11px] font-medium text-secondary"
                >
                  Confirm export passphrase
                </label>
                <input
                  id="backup-export-passphrase-confirm"
                  name="backup-export-passphrase-confirm"
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={exportPassphraseConfirm}
                  onChange={(e) => setExportPassphraseConfirm(e.target.value)}
                  aria-describedby="backup-export-passphrase-notice"
                  aria-invalid={exportPassphraseMismatch || undefined}
                  className={PASSPHRASE_INPUT_CLASS}
                />
              </div>

              <div
                id="backup-export-passphrase-notice"
                role="status"
                aria-live="polite"
                className="text-[11px] text-callout-danger-fg min-h-[1rem]"
              >
                {exportPassphraseNotice}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pt-1 flex-wrap">
          <button
            onClick={handleDownloadBackup}
            disabled={exportBlocked}
            className="flex items-center gap-1.5 px-3 py-1.5 max-sm:py-3 rounded-lg bg-surface-hover text-primary font-medium hover:bg-surface-hover transition-[background-color,border-color,color,transform] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" /> {encrypting ? 'Download encrypted JSON' : 'Download JSON'}
          </button>
          <button
            onClick={handleCopyBackup}
            disabled={exportBlocked}
            className="flex items-center gap-1 px-3 py-1.5 max-sm:py-3 rounded-lg bg-surface-card border border-subtle text-primary hover:border-strong transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-callout-success-fg" />
                <span className="text-callout-success-fg font-medium">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{encrypting ? 'Copy encrypted JSON' : 'Copy JSON'}</span>
              </>
            )}
          </button>
        </div>

        {crypto.busy === 'export' && (
          <div role="status" aria-live="polite" className="flex items-center gap-2 text-[11px] text-secondary">
            <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />
            <span>Encrypting backup (deriving key)...</span>
          </div>
        )}

        {exportError && (
          <div role="alert" className="flex items-center gap-2 text-callout-danger-fg text-xs">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{exportError}</span>
          </div>
        )}

        <div className="pt-3 border-t border-subtle space-y-2">
          <div>
            <span className="font-semibold text-primary text-xs flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
              <span>Sync file (move progress between your devices)</span>
            </span>
            <span id="backup-sync-export-help" className="text-muted text-[11px] block mt-0.5">
              Always encrypted with the passphrase above and never redacted. Nothing leaves this device unless you move
              the file yourself. Import it on the other device with Merge.
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportSyncFile}
            disabled={!crypto.available || crypto.busy !== null || (encrypting && !exportPassphraseValid)}
            aria-describedby="backup-sync-export-help"
            className="flex items-center gap-1.5 px-3 py-1.5 max-sm:py-3 rounded-lg bg-surface-card border border-subtle text-primary font-medium hover:border-strong transition-colors active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Export sync file
          </button>
          {syncExportNotice && (
            <p role="status" className="text-[11px] text-secondary">
              {syncExportNotice}
            </p>
          )}
        </div>
      </div>

      {/* Section 1B: Export as Standalone Obsidian Vault (.zip) */}
      <div className="p-3.5 rounded-lg bg-surface-sunken border border-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-primary text-sm block">Obsidian vault export (.zip)</span>
            </div>
            <span className="text-muted text-[11px] block mt-0.5">
              Packages all {machines.length} target cards, solves, official walkthroughs, methodology and cheatsheets as
              a standalone Obsidian vault with frontmatter, wikilinks and tags.
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={isExportingVault}
            onClick={handleExportObsidianVault}
            className="flex items-center gap-2 px-3.5 py-2 max-sm:py-3 rounded-lg bg-accent text-on-accent font-medium hover:brightness-110 active:brightness-95 active:scale-[0.97] transition-[background-color,border-color,color,transform] disabled:opacity-50"
          >
            {isExportingVault ? (
              <>
                <Sparkles className="w-4 h-4 motion-safe:animate-spin text-on-accent" />
                <span>Compiling vault...</span>
              </>
            ) : (
              <>
                <Package className="w-4 h-4" />
                <span>Export vault (.zip)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
};
