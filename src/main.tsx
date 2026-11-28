import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import './index.css';
import './styles/utilities.css';
import { isTauriTarget } from './utils/runtimeTarget';
import { installExternalLinkHandler } from './utils/externalLinks';
import { initServiceWorkerUpdates } from './utils/swUpdate';
import { flushProfileSave, useCtfStore } from './store/useCtfStore';
import { useToastStore } from './store/useToastStore';
import { useUpdateUiStore } from './store/useUpdateUiStore';
import { isOperatorInterruptSensitive } from './hooks/usePostUpdateWhatsNew';
import { registerBackupImageProvider } from './store/backupFile';
import { imageBackupProvider } from './utils/backupImageProvider';

registerBackupImageProvider(imageBackupProvider);
installExternalLinkHandler();

// One-time cleanup of keys left behind by a removed feature.
for (const key of ['zerobox_anthropic_api_key', 'zerobox_anthropic_remember_key', 'zerobox_anthropic_model', 'zerobox_ai_consent_redacted']) {
  try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
}

// Register offline Service Worker only in production builds; clear any stale SW in DEV mode
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const reg of registrations) {
        reg.unregister().catch(() => {});
      }
    });
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) caches.delete(key);
      });
    }
  } else if (isTauriTarget()) {
    // Desktop shell: never run a service worker; drop any stale registration and ZeroBox caches.
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const reg of registrations) reg.unregister().catch(() => {});
    });
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) if (key.startsWith('zerobox-')) caches.delete(key);
      });
    }
  } else {
    window.addEventListener('load', () => {
      initServiceWorkerUpdates({
        navigator,
        location,
        now: Date.now,
        flushBeforeReload: () => flushProfileSave(),
        notify: ({ onAction }) => {
          const autoOpen = !isOperatorInterruptSensitive();
          useUpdateUiStore.getState().setWebUpdateReady(onAction, autoOpen);
        },
      }).catch((err) => {
        console.warn('[ZeroBox SW] Service Worker registration failed:', err);
      });
    });
  }
}

// Request durable non-evictable storage quota and monitor usage
if (typeof window !== 'undefined' && 'storage' in navigator) {
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().then((persistent) => {
      if (import.meta.env.DEV) {
        console.info(`[ZeroBox Storage] Persistent storage mode: ${persistent ? 'GRANTED' : 'DEFAULT_EVICTABLE'}`);
      }
    }).catch((err) => {
      console.warn('[ZeroBox Storage] Could not request persistent storage:', err);
    });
  }
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(({ quota, usage }) => {
      if (quota && usage) {
        const percentUsed = (usage / quota) * 100;
        if (percentUsed > 80) {
          console.warn(
            `[ZeroBox Storage Warning] Approaching quota limits: ${percentUsed.toFixed(1)}% used (${Math.round(usage / (1024 * 1024))}MB / ${Math.round(quota / (1024 * 1024))}MB). Consider exporting a workspace backup.`
          );
        }
        if (percentUsed > 85) {
          useToastStore.getState().addToast({
            type: 'warning',
            message: `Browser storage is ${percentUsed.toFixed(0)}% full (${Math.round(usage / (1024 * 1024))} MB used). Export a workspace backup to avoid quota failures.`,
            durationMs: 0,
            action: {
              label: 'Export Backup',
              onClick: () => useCtfStore.getState().setBackupModalOpen(true),
            },
          });
        }
      }
    }).catch(() => {});
  }
}

(window as unknown as Record<string, unknown>).__SPECTER_LOADED__ = true;

// The first render runs as a transition: React then slices the render work into short tasks instead of building the
// whole app shell in one long one. The prerendered page stays visible until the commit.
const root = ReactDOM.createRoot(document.getElementById('root')!);
React.startTransition(() => {
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
});
