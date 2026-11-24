/** Cleans a typed IP/host: trims, strips an accidental http(s):// prefix and anything after the first "/". */
export function sanitizeIpInput(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();
}

/** A machine IP that is empty, whitespace, or a template stand-in (contains "x" / "X"). */
export function isPlaceholderIp(ip: string | undefined | null): boolean {
  const trimmed = ip?.trim();
  return !trimmed || trimmed.toLowerCase().includes('x');
}
