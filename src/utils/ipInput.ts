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

// Transient in-memory session state for QuickAssignIpModal (never persisted, zero store API bloat).
let dismissedAssignIpMachineId: string | null = null;
let clearedTargetIpOffer: { machineId: string; ip: string } | null = null;

export function dismissAssignIpForMachine(machineId: string): void {
  dismissedAssignIpMachineId = machineId;
}

export function clearAssignIpDismissed(machineId?: string): void {
  if (!machineId || dismissedAssignIpMachineId === machineId) {
    dismissedAssignIpMachineId = null;
  }
}

export function isAssignIpDismissedForMachine(machineId: string): boolean {
  return dismissedAssignIpMachineId === machineId;
}

export function rememberClearedTargetIp(machineId: string, ip: string | undefined | null): void {
  const clean = ip ? sanitizeIpInput(ip) : '';
  if (!clean || isPlaceholderIp(clean)) {
    clearedTargetIpOffer = null;
    return;
  }
  clearedTargetIpOffer = { machineId, ip: clean };
}

export function getClearedTargetIp(machineId: string): string | null {
  return clearedTargetIpOffer && clearedTargetIpOffer.machineId === machineId
    ? clearedTargetIpOffer.ip
    : null;
}

export function clearRememberedTargetIp(machineId?: string): void {
  if (!machineId || clearedTargetIpOffer?.machineId === machineId) {
    clearedTargetIpOffer = null;
  }
}

export function resetAssignIpSession(): void {
  dismissedAssignIpMachineId = null;
  clearedTargetIpOffer = null;
}
