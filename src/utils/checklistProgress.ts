import { Machine } from '../types';
import { ChecklistItemStatus, MachineChecklistState, MethodologyPhase } from '../types/checklist';
import { CHECKLIST_ITEMS_ADDED_2026_12, generateApplicablePhases } from '../data/methodologyFramework';
import { isCompleted } from './machineFilter';

export interface ChecklistProgress {
  total: number;
  completed: number;
  inProgress: number;
  na: number;
  activeTotal: number;
  percentage: number;
}

type ItemsState = MachineChecklistState['itemsState'];

/**
 * Item ids that were added to the checklist after some machines were already finished.
 * For a finished machine (root / completed) the unchecked ones stay out of the totals and out
 * of "next up", so adding items never lowers progress for work that is already done.
 * Every other machine counts them normally (returns undefined).
 */
export function skippedUncheckedIdsFor(machine: Pick<Machine, 'status'>): ReadonlySet<string> | undefined {
  return isCompleted(machine) ? CHECKLIST_ITEMS_ADDED_2026_12 : undefined;
}

/** True when an item must be ignored: it is on the skip list and still unchecked. */
export function isSkippedUnchecked(
  skip: ReadonlySet<string> | undefined,
  itemId: string,
  status: ChecklistItemStatus | undefined
): boolean {
  return Boolean(skip?.has(itemId)) && (status ?? 'todo') === 'todo';
}

export function computeChecklistProgress(
  phases: MethodologyPhase[],
  itemsState: ItemsState | undefined,
  skipUnchecked?: ReadonlySet<string>
): ChecklistProgress {
  let total = 0;
  let completed = 0;
  let inProgress = 0;
  let na = 0;

  phases.forEach((phase) => {
    phase.subcategories.forEach((subcat) => {
      subcat.items.forEach((item) => {
        const status = itemsState?.[item.id]?.status || 'todo';
        if (isSkippedUnchecked(skipUnchecked, item.id, status)) return;
        if (status === 'done') completed++;
        else if (status === 'in_progress') inProgress++;
        else if (status === 'na') na++;
        total++;
      });
    });
  });

  const activeTotal = total - na;
  const percentage = activeTotal > 0 ? Math.round((completed / activeTotal) * 100) : 0;

  return { total, completed, inProgress, na, activeTotal, percentage };
}

export function computeChecklistProgressForMachine(machine: Machine): ChecklistProgress {
  const phases = generateApplicablePhases(machine, machine.openPorts || []);
  return computeChecklistProgress(phases, machine.checklist?.itemsState, skippedUncheckedIdsFor(machine));
}
