/** Default delay before revoking an object URL so WebView/browser download managers can finish reading it. */
export const DEFAULT_BLOB_REVOKE_DELAY_MS = 1000;

/**
 * Triggers a browser file download for a Blob and defers `URL.revokeObjectURL`
 * to prevent premature cancellation in Safari and Tauri WebViews.
 */
export function downloadBlob(
  blob: Blob,
  filename: string,
  revokeDelayMs: number = DEFAULT_BLOB_REVOKE_DELAY_MS,
): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, revokeDelayMs);
  }
}
