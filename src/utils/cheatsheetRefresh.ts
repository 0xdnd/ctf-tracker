import { INITIAL_CHEATSHEET } from '../data/cheatsheetsData';
import type { CheatsheetCommand } from '../types';

const BUILT_IN_BY_ID: Map<string, CheatsheetCommand> = new Map(INITIAL_CHEATSHEET.map((c) => [c.id, c]));

const sameTags = (a: string[] | undefined, b: string[] | undefined): boolean => {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((tag, i) => tag === b[i]);
};

const matchesBuiltIn = (saved: CheatsheetCommand, built: CheatsheetCommand, starred: boolean): boolean =>
  saved.title === built.title &&
  saved.category === built.category &&
  saved.subcategory === built.subcategory &&
  saved.description === built.description &&
  saved.commandTemplate === built.commandTemplate &&
  saved.platform === built.platform &&
  saved.runsOn === built.runsOn &&
  Boolean(saved.isCustom) === Boolean(built.isCustom) &&
  sameTags(saved.tags, built.tags) &&
  (starred ? saved.isStarred === true : saved.isStarred === built.isStarred);

/**
 * Brings the built-in snippets in saved data up to date with the current list, keeping only the user's star.
 * Custom snippets and unknown ids stay as they are, the saved order is kept, and built-ins the user removed
 * are not added back. Returns the same array when nothing changed so change detection does not fire.
 */
export function refreshBuiltInCheatsheets(saved: CheatsheetCommand[] | undefined | null): CheatsheetCommand[] {
  if (!Array.isArray(saved)) return INITIAL_CHEATSHEET;
  let changed = false;
  const next = saved.map((entry) => {
    if (!entry || entry.isCustom === true) return entry;
    const built = BUILT_IN_BY_ID.get(entry.id);
    if (!built) return entry;
    const starred = entry.isStarred === true;
    if (matchesBuiltIn(entry, built, starred)) return entry;
    changed = true;
    return starred ? { ...built, isStarred: true } : built;
  });
  return changed ? next : saved;
}
