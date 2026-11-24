import { useMemo } from 'react';
import { useCtfStore } from '../store/useCtfStore';
import { isPlaceholderIp } from '../utils/ipInput';
import type { GlobalVariables, Machine } from '../types';

/**
 * Single source of truth for per-machine target IP resolution:
 * - Non-active machine: strictly owns its own IP (`''` when empty or placeholder, never falls back to stale global RHOST).
 * - Live HTB ToS machine (`isActive`) or no machine: uses global RHOST (`''` when empty or placeholder).
 */
export function resolveMachineTargetIp(
  machine: Pick<Machine, 'ip' | 'isActive'> | null | undefined,
  globalTargetIp?: string
): string {
  if (machine && !machine.isActive) {
    return isPlaceholderIp(machine.ip) ? '' : machine.ip.trim();
  }
  return isPlaceholderIp(globalTargetIp) ? '' : (globalTargetIp ?? '').trim();
}

/**
 * Primitive selector for strict engaged-machine IP ownership:
 * - `null`: no strict override (nothing engaged, or engaged box is a live `isActive` HTB box).
 * - `''`: engaged non-active box has no real IP set (blocks stale global RHOST fallback).
 * - non-empty string: engaged non-active box's real IP.
 */
export function selectEngagedOwnedIp(state: {
  activeTargetId: string | null;
  machines: Machine[];
}): string | null {
  if (!state.activeTargetId) return null;
  const m = state.machines.find((box) => box.id === state.activeTargetId);
  if (!m || m.isActive) return null;
  return isPlaceholderIp(m.ip) ? '' : m.ip.trim();
}

/**
 * Engaged machine's real IP, or `undefined` when nothing is engaged, it is a live `isActive` box,
 * or its IP is empty/placeholder (`10.10.x.x`, `10.10.10.X`).
 */
export function selectActiveTargetIp(state: {
  activeTargetId: string | null;
  machines: Machine[];
}): string | undefined {
  return selectEngagedOwnedIp(state) || undefined;
}

/** Reactive engaged-machine real IP (`undefined` when nothing is engaged or it has no real IP). */
export function useActiveTargetIp(): string | undefined {
  return useCtfStore(selectActiveTargetIp);
}

/**
 * Effective `GlobalVariables` for the active engagement context:
 * - Engaged non-active box with real IP -> `targetIp: machine.ip`
 * - Engaged non-active box with unset/placeholder IP -> `targetIp: ''` (never leaks stale global RHOST)
 * - Live `isActive` HTB box or no target engaged -> `vars.targetIp` (normalized if placeholder)
 */
export function useEffectiveGlobalVars(vars: GlobalVariables): GlobalVariables {
  const ownedIp = useCtfStore(selectEngagedOwnedIp);
  const effectiveIp =
    ownedIp !== null ? ownedIp : isPlaceholderIp(vars.targetIp) ? '' : (vars.targetIp ?? '').trim();
  return useMemo(
    () => (effectiveIp === vars.targetIp ? vars : { ...vars, targetIp: effectiveIp }),
    [vars, effectiveIp]
  );
}
