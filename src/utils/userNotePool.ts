import { useCtfStore } from '../store/useCtfStore';
import type { CptsNoteEntry } from './obsidianManualUtils';

/**
 * Merges the user's own notes into one pool: authored notes (customNotes) first,
 * then imported vault notes (userNotes). An authored copy wins over an imported
 * note with the same id. The app ships no bundled notes.
 */
export function mergeUserNotePools(
  customNotes: readonly CptsNoteEntry[] | undefined,
  userNotes: readonly CptsNoteEntry[] | undefined
): CptsNoteEntry[] {
  const custom = customNotes || [];
  const imported = userNotes || [];
  if (custom.length === 0) return imported.slice();
  if (imported.length === 0) return custom.slice();
  const seen = new Set(custom.map((n) => n.id));
  return [...custom, ...imported.filter((n) => !seen.has(n.id))];
}

/**
 * Returns every note the user has: authored notes plus imported vault notes.
 * Empty until the user writes or imports something.
 */
export function getAllCptsNotes(): CptsNoteEntry[] {
  try {
    const state = useCtfStore.getState();
    return mergeUserNotePools(state?.customNotes, state?.userNotes);
  } catch {
    return [];
  }
}
