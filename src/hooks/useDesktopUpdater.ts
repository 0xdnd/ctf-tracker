import { useState, useEffect, useCallback, useRef } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { checkpointTimerAndFlush } from '../store/useCtfStore';
import { useToastStore } from '../store/useToastStore';
import { APP_VERSION } from '../utils/appVersion';
import type { ElectronUpdateInfo, ElectronProgressInfo } from '../vite-env';

type UpdateStatus = 
  | 'idle' 
  | 'checking' 
  | 'available' 
  | 'downloading' 
  | 'downloaded' 
  | 'not-available' 
  | 'error';

export interface DesktopUpdaterState {
  /** True if running inside any desktop container (Tauri or Electron). Kept for backwards UI compatibility. */
  isElectron: boolean;
  /** True if running inside any desktop container (Tauri or Electron) */
  isDesktop: boolean;
  status: UpdateStatus;
  version: string | null;
  latestVersion: string | null;
  releaseNotes: string | null;
  progressPercent: number;
  errorMessage: string | null;
  retryTimeoutSeconds: number | null;
  checkForUpdates: () => Promise<void>;
  quitAndInstall: () => void;
}

// Same safety cap the native close handler gives the webview (see lib.rs) so async IndexedDB writes can commit.
const PRE_INSTALL_FLUSH_GRACE_MS = 600;

function detectIsTauri(): boolean {
  if (typeof window === 'undefined') return false;
  // window.isTauri is what @tauri-apps/api's isTauri() reads; checking it directly keeps that package out of the web entry bundle.
  const w = window as unknown as Record<string, unknown>;
  return Boolean(
    w.__TAURI_INTERNALS__ ||
    w.__TAURI__ ||
    w.isTauri
  );
}

function detectIsElectron(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
}

export function useDesktopUpdater(): DesktopUpdaterState {
  const isTauriApp = detectIsTauri();
  const isElectron = detectIsElectron();
  const isDesktop = isTauriApp || isElectron;

  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [version, setVersion] = useState<string | null>(null);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryTimeoutSeconds, setRetryTimeoutSeconds] = useState<number | null>(null);

  const pendingUpdateRef = useRef<Update | null>(null);
  const inFlightRef = useRef(false);
  const installingRef = useRef(false);

  // Initialize desktop version & listeners
  useEffect(() => {
    if (!isDesktop) return;

    if (isTauriApp) {
      import('@tauri-apps/api/app')
        .then(({ getVersion }) => getVersion())
        .then((ver) => setVersion(ver))
        .catch(() => setVersion(APP_VERSION));
      return;
    }

    if (isElectron && window.electronAPI) {
      window.electronAPI.getVersion().then((ver: string) => setVersion(ver)).catch(() => {});

      const cleanups: (() => void)[] = [];

      cleanups.push(
        window.electronAPI.onCheckingForUpdate(() => {
          setStatus('checking');
          setErrorMessage(null);
        })
      );

      cleanups.push(
        window.electronAPI.onUpdateAvailable((info: ElectronUpdateInfo) => {
          setStatus('available');
          setLatestVersion(info.version);
        })
      );

      cleanups.push(
        window.electronAPI.onUpdateNotAvailable(() => {
          setStatus('not-available');
        })
      );

      cleanups.push(
        window.electronAPI.onUpdateProgress((progress: ElectronProgressInfo) => {
          setStatus('downloading');
          setProgressPercent(progress.percent);
        })
      );

      cleanups.push(
        window.electronAPI.onUpdateDownloaded((info: ElectronUpdateInfo) => {
          setStatus('downloaded');
          setLatestVersion(info.version);
          setProgressPercent(100);
        })
      );

      cleanups.push(
        window.electronAPI.onUpdateError((err: { message: string }) => {
          setStatus('error');
          setErrorMessage(err.message);
        })
      );

      return () => {
        cleanups.forEach((c) => c());
      };
    }
  }, [isDesktop, isTauriApp, isElectron]);

  const checkForUpdates = useCallback(async () => {
    if (!isDesktop) return;

    if (isTauriApp) {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
    }

    setStatus('checking');
    setErrorMessage(null);
    setRetryTimeoutSeconds(null);

    if (isTauriApp) {
      try {
        // Loaded on demand so the updater plugin stays out of the web bundle.
        const { check: checkTauriUpdate } = await import('@tauri-apps/plugin-updater');
        const update = await checkTauriUpdate();
        if (update) {
          pendingUpdateRef.current = update;
          setLatestVersion(update.version);
          setReleaseNotes(typeof update.body === 'string' && update.body.trim() ? update.body : null);
          setStatus('available');

          // Download the update chunk-by-chunk and monitor progress
          setStatus('downloading');
          let downloaded = 0;
          let total = 0;

          await update.download((event) => {
            if (event.event === 'Started') {
              total = event.data.contentLength || 0;
              setProgressPercent(0);
            } else if (event.event === 'Progress') {
              downloaded += event.data.chunkLength;
              if (total > 0) {
                setProgressPercent(Math.min(100, Math.round((downloaded / total) * 100)));
              }
            } else if (event.event === 'Finished') {
              setProgressPercent(100);
            }
          });

          setStatus('downloaded');
        } else {
          setStatus('not-available');
        }
      } catch (e: unknown) {
        const err = e as { message?: string } | null | undefined;
        pendingUpdateRef.current = null;
        setProgressPercent(0);
        setStatus('error');
        const rawErr = err?.message || String(e || '');
        if (rawErr.includes('429')) {
          setErrorMessage('Rate limit reached (HTTP 429). Please wait before checking again.');
          setRetryTimeoutSeconds(60);
        } else if (rawErr.includes('500') || rawErr.includes('502') || rawErr.includes('503')) {
          setErrorMessage('Update server temporarily unavailable (HTTP 500/502/503).');
          setRetryTimeoutSeconds(30);
        } else if (rawErr.toLowerCase().includes('signature')) {
          setErrorMessage('Signature verification failed. Update package rejected for security.');
          setRetryTimeoutSeconds(null);
        } else if (rawErr.toLowerCase().includes('network') || rawErr.toLowerCase().includes('connection')) {
          setErrorMessage('Network connection lost during update download.');
          setRetryTimeoutSeconds(15);
        } else {
          setErrorMessage(rawErr || 'Update check failed');
          setRetryTimeoutSeconds(null);
        }
      } finally {
        inFlightRef.current = false;
      }
      return;
    }

    if (isElectron && window.electronAPI) {
      try {
        const res = await window.electronAPI.checkForUpdates();
        if (!res.success && res.error) {
          setStatus('error');
          setErrorMessage(res.error);
        }
      } catch (e: unknown) {
        setStatus('error');
        setErrorMessage((e as { message?: string } | null | undefined)?.message || 'Check failed');
      }
    }
  }, [isDesktop, isTauriApp, isElectron]);

  const quitAndInstall = useCallback(() => {
    if (!isDesktop) return;

    if (isTauriApp && pendingUpdateRef.current) {
      if (installingRef.current) return;
      installingRef.current = true;
      const update = pendingUpdateRef.current;
      void (async () => {
        try {
          // On Windows install() launches the installer and exits the process, skipping the close-requested
          // handler, so persist the profile first (same routine the native close event triggers).
          await Promise.race([
            Promise.resolve(checkpointTimerAndFlush()).catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, PRE_INSTALL_FLUSH_GRACE_MS)),
          ]);
          await update.install();
          // Windows never reaches this line (the installer exits the app); macOS/Linux need an explicit restart.
          const { relaunch } = await import('@tauri-apps/plugin-process');
          await relaunch();
        } catch (err) {
          console.error('[ZeroBox Desktop] Update installation failed:', err);
          setStatus('error');
          setErrorMessage((err as Error)?.message || 'Installation failed');
          installingRef.current = false;
          useToastStore.getState().addToast({
            type: 'error',
            title: 'Update failed',
            message: 'The update could not be installed. Try again from About.',
          });
        }
      })();
      return;
    }

    if (isElectron && window.electronAPI) {
      window.electronAPI.quitAndInstall();
    }
  }, [isDesktop, isTauriApp, isElectron]);

  return {
    isElectron: isDesktop,
    isDesktop,
    status,
    version,
    latestVersion,
    releaseNotes,
    progressPercent,
    errorMessage,
    retryTimeoutSeconds,
    checkForUpdates,
    quitAndInstall,
  };
}
