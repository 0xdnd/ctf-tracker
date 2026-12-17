import { isTauriTarget } from './runtimeTarget';

export interface PopoutWindowOptions {
  /** Deterministic window name / desktop label hint (reuses & focuses existing window on desktop). */
  windowName?: string;
  /** Optional window title on Tauri desktop. */
  title?: string;
  /** Browser `window.open` features string (ignored on Tauri desktop). */
  features?: string;
}

/** Full URL for an in-app path, matching the router mode (hash routing on desktop, clean paths on web). */
export const buildAppUrl = (path: string): string =>
  isTauriTarget()
    ? `${window.location.origin}${window.location.pathname}#${path}`
    : `${window.location.origin}${path}`;

/**
 * Opens an in-app path in a dedicated window:
 * - On Tauri desktop, invokes the Rust `open_popout_window` command so WebView2 / WKWebView / WebKitGTK
 *   all receive a managed `popout-*` window with least-privilege capabilities.
 * - On Web, opens a new browser tab/window via `window.open`.
 */
export const openPopoutWindow = (path: string, options: PopoutWindowOptions = {}): void => {
  const { windowName = '_blank', title, features = 'noopener' } = options;
  if (isTauriTarget()) {
    const labelHint = windowName === '_blank' ? path : windowName;
    void import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke('open_popout_window', { path, labelHint, title }))
      .catch((err) => {
        console.warn('[ZeroBox] Falling back to window.open for popout:', err);
        window.open(buildAppUrl(path), windowName, features);
      });
    return;
  }
  window.open(buildAppUrl(path), windowName, features);
};

/** Opens an in-app path in a new browser tab (or a managed desktop popout window on Tauri). */
export const openInNewTab = (path: string): void => {
  openPopoutWindow(path, { windowName: '_blank', features: 'noopener' });
};
