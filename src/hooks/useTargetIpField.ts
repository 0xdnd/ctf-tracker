import { useCtfStore } from '../store/useCtfStore';
import { isPlaceholderIp, sanitizeIpInput } from '../utils/ipInput';
import { selectEngagedOwnedIp } from './useActiveTargetIp';

/**
 * Shared RHOST field logic (header "R" input, Session panel, methodology HUD TARGET_IP).
 * Display: when a non-active box is engaged, strictly its own real IP (or `''` if unset/placeholder);
 * when nothing is engaged or the engaged box is a live HTB box (`isActive`), the global RHOST.
 * Commit: always updates the global value; also writes the engaged machine's IP when that machine is
 * not a live box (`isActive` machines keep `ip: ''`) and the IP actually changed.
 */
export function useTargetIpField(): { displayIp: string; commit: (raw: string) => void } {
  const globalTargetIp = useCtfStore((s) => s.globalVars.targetIp);
  const ownedIp = useCtfStore(selectEngagedOwnedIp);
  const updateMachine = useCtfStore((s) => s.updateMachine);
  const setGlobalVars = useCtfStore((s) => s.setGlobalVars);

  const displayIp =
    ownedIp !== null ? ownedIp : isPlaceholderIp(globalTargetIp) ? '' : (globalTargetIp ?? '').trim();

  const commit = (raw: string) => {
    const clean = sanitizeIpInput(raw);
    const state = useCtfStore.getState();
    const engaged = state.activeTargetId
      ? state.machines.find((m) => m.id === state.activeTargetId)
      : undefined;
    const writesMachine = Boolean(engaged && !engaged.isActive && (engaged.ip || '') !== clean);
    if (!writesMachine && clean === (state.globalVars.targetIp || '')) return;
    if (engaged && writesMachine) updateMachine(engaged.id, { ip: clean });
    setGlobalVars({ targetIp: clean });
  };

  return { displayIp, commit };
}
