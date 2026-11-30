import type { Machine } from '../types';
import { normalizeThemePreset } from '../store/ctfTheme';
import { buildWriteupReportBodyHtml, type WriteupExportOptions } from './writeupHtmlExporter';
import { getScopedPrintCss, type ExportColorMode } from './writeupThemeTokens';

const PRINT_ROOT_ID = 'zerobox-writeup-print-root';
let activePrintCleanup: (() => void) | null = null;

function waitForImages(root: HTMLElement, timeoutMs = 800): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return Promise.resolve();
  const pending = imgs.map((img) => {
    // Force eager decoding: print root is display:none on screen, where loading="lazy" skips fetch/decode
    img.loading = 'eager';
    img.removeAttribute('loading');
    if (img.complete) return Promise.resolve();
    if (typeof img.decode === 'function') return img.decode().catch(() => undefined);
    return new Promise<void>((resolve) => {
      img.addEventListener('load', () => resolve(), { once: true });
      img.addEventListener('error', () => resolve(), { once: true });
    });
  });
  return Promise.race([
    Promise.all(pending).then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

/**
 * Registers cleanup across `afterprint`, `matchMedia('print')`, and a focus fallback so print
 * portals/attributes are reliably torn down in Chrome, Firefox, Safari, and Tauri WebKitGTK.
 * Returns the idempotent cleanup callback for error paths.
 */
export function registerPrintCleanup(onCleanup: () => void): () => void {
  if (typeof window === 'undefined') {
    onCleanup();
    return () => {};
  }
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('afterprint', cleanup);
    window.removeEventListener('focus', onFocus);
    mql?.removeEventListener?.('change', onMqlChange);
    onCleanup();
  };
  const onFocus = () => {
    setTimeout(cleanup, 150);
  };
  const mql = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;
  const onMqlChange = (e: MediaQueryListEvent) => {
    if (!e.matches) cleanup();
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  window.addEventListener('focus', onFocus, { once: true });
  mql?.addEventListener?.('change', onMqlChange);
  return cleanup;
}

/**
 * Prints the writeup directly as a PDF using an isolated in-document print portal styled with
 * the user's exact active theme preset and light/dark mode (Web + Tauri safe).
 */
export async function printWriteupAsPdf(
  machine: Machine,
  markdownContent: string,
  options: WriteupExportOptions = {},
): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // Tear down any in-flight print session first so document.title is never overwritten by a prior run
  activePrintCleanup?.();
  document.getElementById(PRINT_ROOT_ID)?.remove();

  const preset = normalizeThemePreset(options.themePreset);
  const mode: ExportColorMode = options.colorMode ?? 'dark';
  const root = document.createElement('div');
  root.id = PRINT_ROOT_ID;
  root.setAttribute('data-theme', preset);
  root.setAttribute('data-mode', mode);
  root.className = mode;

  const styleEl = document.createElement('style');
  styleEl.textContent = getScopedPrintCss(preset, mode);
  root.appendChild(styleEl);

  const wrapper = document.createElement('div');
  wrapper.innerHTML = buildWriteupReportBodyHtml(machine, markdownContent, options);
  root.appendChild(wrapper);

  const prevTitle = document.title;
  document.title = `${machine.name} - Penetration Testing Writeup`;
  document.body.appendChild(root);
  document.body.setAttribute('data-print-scope', 'writeup');

  const cleanup = registerPrintCleanup(() => {
    if (activePrintCleanup === cleanup) activePrintCleanup = null;
    document.body.removeAttribute('data-print-scope');
    root.remove();
    document.title = prevTitle;
  });
  activePrintCleanup = cleanup;

  await waitForImages(root);
  if (activePrintCleanup !== cleanup) return;

  try {
    window.print();
  } catch {
    cleanup();
  }
}
