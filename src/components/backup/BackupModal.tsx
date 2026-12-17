import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AlertTriangle, Database, Package, RotateCcw, Sparkles, X, Zap } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore } from '../../store/useCtfStore';
import { Modal } from '../common/Modal';
import { CyberButton } from '../common/CyberButton';
import { IconButton } from '../common/IconButton';
import { SegmentedControl } from '../common/SegmentedControl';
import { ScrollFade } from '../common/ScrollFade';
import { confirmAction } from '../../store/useConfirmStore';
import PreUpdateSnapshots from './PreUpdateSnapshots';
import { playCyberSound, triggerRootCelebration } from '../../utils/helpers';
import { useOnboardingStore } from '../../onboarding/useOnboardingStore';
import { isCryptoAvailable } from '../../utils/backupCrypto';
import { SAMPLE_SOLVE_COUNT } from '../../data/demoSolvedRoster';
import { CATALOG_TOTAL } from '../../data/catalogStats';
import { BackupExportSection, type BackupCryptoControl } from './BackupExportSection';
import { BackupImportSection } from './BackupImportSection';
import { BulkPwnImportTab } from './BulkPwnImportTab';

export const BackupModal: React.FC = () => {
  const {
    backupModalOpen,
    setBackupModalOpen,
    resetAllProgress,
    machines,
    soundEnabled,
    userSolvesReset,
    resetSolvesToZero,
    restoreDanielSolves,
  } = useCtfStore(
    useShallow((s) => ({
      backupModalOpen: s.backupModalOpen,
      setBackupModalOpen: s.setBackupModalOpen,
      resetAllProgress: s.resetAllProgress,
      machines: s.machines,
      soundEnabled: s.soundEnabled,
      userSolvesReset: s.userSolvesReset,
      resetSolvesToZero: s.resetSolvesToZero,
      restoreDanielSolves: s.restoreDanielSolves,
    })),
  );

  // The first-visit guide can ask for the bulk import tab (see onboarding "Already rooted some machines?").
  const [activeTab, setActiveTab] = useState<'backup' | 'bulk_pwn'>(
    () => useOnboardingStore.getState().requestedBackupTab ?? 'backup',
  );
  useEffect(() => {
    const onboarding = useOnboardingStore.getState();
    onboarding.requestBackupTab(null);
    return () => onboarding.setBackupTab(null);
  }, []);
  useEffect(() => {
    useOnboardingStore.getState().setBackupTab(activeTab);
  }, [activeTab]);

  // Shared locks across export, import/merge, and pre-update snapshot restore
  const [snapshotRestoring, setSnapshotRestoring] = useState(false);
  const [mergeBusy, setMergeBusy] = useState(false);
  const [snapshotListVersion, setSnapshotListVersion] = useState(0);
  const [encryptExport, setEncryptExport] = useState(false);
  const [cryptoBusy, setCryptoBusy] = useState<'export' | 'import' | null>(null);
  const cryptoBusyRef = useRef(false);
  const cryptoOpToken = useRef(0);

  const solvedCount = useMemo(
    () => machines.filter((m) => m.status === 'completed' || m.status === 'foothold').length,
    [machines],
  );

  const cryptoAvailable = isCryptoAvailable();

  // Abandon any in-flight key derivation when the modal closes (sub-sections unmount and drop secrets).
  useEffect(() => {
    if (!backupModalOpen) {
      cryptoOpToken.current += 1;
      cryptoBusyRef.current = false;
      setCryptoBusy(null);
    }
  }, [backupModalOpen]);

  if (!backupModalOpen) return null;

  const requestClose = () => {
    if (snapshotRestoring || mergeBusy) return;
    setBackupModalOpen(false);
  };

  const cryptoControl: BackupCryptoControl = {
    available: cryptoAvailable,
    busy: cryptoBusy,
    setBusy: setCryptoBusy,
    busyRef: cryptoBusyRef,
    opToken: cryptoOpToken,
  };

  const handleResetProgress = async () => {
    const ok = await confirmAction({
      title: 'Reset all machine progress?',
      body: 'Flags, timers, and statuses will be cleared.',
      confirmLabel: 'Reset progress',
      tone: 'danger',
    });
    if (ok) {
      resetAllProgress();
      if (soundEnabled) playCyberSound('root');
      setBackupModalOpen(false);
    }
  };

  const handleResetSolvesToZero = async () => {
    const ok = await confirmAction({
      title: 'Start fresh CTF journey?',
      body: `This will reset all ${CATALOG_TOTAL} targets to unsolved (0% progress) so you can track your own personal solves from scratch. You can load the ${SAMPLE_SOLVE_COUNT} sample solves later with 1 click, but that does not bring back your own progress.`,
      confirmLabel: 'Reset to 0%',
      tone: 'danger',
    });
    if (ok) {
      resetSolvesToZero();
      if (soundEnabled) playCyberSound('root');
    }
  };

  const handleRestoreDanielSolves = async () => {
    const ok = await confirmAction({
      title: 'Restore sample solves?',
      body: `This replaces your current progress on catalog items with ${SAMPLE_SOLVE_COUNT} sample solves (flags and timestamps). Custom items are kept.`,
      confirmLabel: 'Restore solves',
      tone: 'danger',
    });
    if (ok) {
      restoreDanielSolves();
      triggerRootCelebration();
      if (soundEnabled) playCyberSound('flag');
    }
  };

  return (
    <Modal
      open
      onClose={requestClose}
      labelledBy="backup-modal-title"
      size="xl"
      closeOnBackdrop={false}
      closeOnEsc={!snapshotRestoring && !mergeBusy}
      className="backdrop-blur-md !bg-surface-inverse/60 max-sm:!p-0"
      panelClassName="!shadow-2xl max-sm:!mx-0 max-sm:!rounded-none max-sm:!border-0 max-sm:!h-full max-sm:!max-h-none"
    >
      <div className="flex flex-col min-h-0">
        {/* Header */}
        <div className="modal-header-bar sticky top-0 z-10 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-secondary" />
            <h3 id="backup-modal-title" className="text-base font-semibold tracking-[-0.01em] text-primary">
              Backup and bulk import
            </h3>
          </div>
          <IconButton
            aria-label="Close backup modal"
            onClick={requestClose}
            disabled={snapshotRestoring}
            title={snapshotRestoring ? 'Restoring a snapshot…' : undefined}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Tab Navigation */}
        <div
          data-tour="backup-tabs"
          className="border-b border-subtle bg-surface-sunken px-4 py-2 flex-shrink-0 min-w-0"
        >
          <ScrollFade fadeSize="2rem" className="max-w-full">
            <SegmentedControl<'backup' | 'bulk_pwn'>
              ariaLabel="Backup sections"
              mode="group"
              size="md"
              value={activeTab}
              onChange={(tab) => {
                setActiveTab(tab);
                if (soundEnabled) playCyberSound('click');
              }}
              options={[
                {
                  value: 'backup',
                  label: 'Backup',
                  icon: <Package className="w-3.5 h-3.5" />,
                },
                {
                  value: 'bulk_pwn',
                  label: 'Bulk import (HTB / THM / PG / VulnHub)',
                  icon: <Zap className="w-3.5 h-3.5" />,
                },
              ]}
            />
          </ScrollFade>
        </div>

        {/* Content */}
        <div className="p-5 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 text-xs">
          {activeTab === 'backup' ? (
            <>
              <BackupExportSection
                crypto={cryptoControl}
                encryptExport={encryptExport}
                setEncryptExport={setEncryptExport}
              />

              <BackupImportSection
                crypto={cryptoControl}
                mergeBusy={mergeBusy}
                setMergeBusy={setMergeBusy}
                onSnapshotSaved={() => setSnapshotListVersion((v) => v + 1)}
              />

              {/* Section 2.5: Solves lifecycle */}
              <div className="p-3.5 rounded-lg bg-surface-card border border-subtle space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary text-sm block">Solves baseline</span>
                      {userSolvesReset ? (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-secondary font-medium">
                          Personal mode (0% baseline)
                        </span>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-secondary font-medium">
                          Sample solves ({SAMPLE_SOLVE_COUNT})
                        </span>
                      )}
                    </div>
                    <span className="text-muted text-[11px] block mt-0.5">
                      Track your own progress from 0%, or explore the sample solves. Currently solved:{' '}
                      <strong className="text-primary font-mono tabular-nums">{solvedCount}</strong> targets.
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-lg bg-surface-card border border-subtle space-y-2 flex flex-col justify-between">
                    <div>
                      <div className="font-semibold text-primary text-xs flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-muted" />
                        <span>Start fresh (your own solves)</span>
                      </div>
                      <p className="text-muted text-[11px] leading-relaxed mt-1">
                        Clears solved flags and statuses so you start at 0% and track your own solves.
                      </p>
                    </div>
                    <CyberButton
                      variant="secondary"
                      size="md"
                      iconLeft={<RotateCcw className="w-3.5 h-3.5" />}
                      onClick={handleResetSolvesToZero}
                      className="w-full"
                    >
                      Reset solves to 0%
                    </CyberButton>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-card border border-subtle space-y-2 flex flex-col justify-between">
                    <div>
                      <div className="font-semibold text-primary text-xs flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-muted" />
                        <span>Restore sample solves</span>
                      </div>
                      <p className="text-muted text-[11px] leading-relaxed mt-1">
                        Restores {SAMPLE_SOLVE_COUNT} sample solves with flags and timestamps.
                      </p>
                    </div>
                    <CyberButton
                      variant="secondary"
                      size="md"
                      iconLeft={<Sparkles className="w-3.5 h-3.5" />}
                      onClick={handleRestoreDanielSolves}
                      className="w-full"
                    >
                      Restore sample solves ({SAMPLE_SOLVE_COUNT})
                    </CyberButton>
                  </div>
                </div>
              </div>

              <PreUpdateSnapshots key={snapshotListVersion} onBusyChange={setSnapshotRestoring} />

              {/* Section 3: Reset */}
              <div
                data-tour="backup-reset"
                className="p-3.5 rounded-lg bg-callout-danger-bg border border-callout-danger-border space-y-2"
              >
                <div className="flex items-center gap-2 text-callout-danger-fg">
                  <AlertTriangle className="w-4 h-4" />
                  <span className="font-semibold">Danger zone: reset all target states</span>
                </div>
                <p className="text-muted text-[11px]">
                  Clears flags and notes and resets every machine to its catalog default.
                </p>
                <CyberButton
                  variant="danger"
                  size="md"
                  iconLeft={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={handleResetProgress}
                >
                  Reset all progress
                </CyberButton>
              </div>
            </>
          ) : (
            <BulkPwnImportTab />
          )}
        </div>
      </div>
    </Modal>
  );
};
