import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ChecklistWorkspace } from '../../components/checklist/ChecklistWorkspace';
import { CHECKLIST_ITEMS_ADDED_2026_12, generateApplicablePhases } from '../../data/methodologyFramework';
import type { Machine } from '../../types';

const base = { id: 'm-added', name: 'AddedBox', os: 'Linux', platform: 'HackTheBox', difficulty: 'Easy', openPorts: [80] };
const phases = generateApplicablePhases(base as unknown as Machine, [80]);
const ids = phases.flatMap((p) => p.subcategories.flatMap((s) => s.items.map((i) => i.id)));
const preExisting = ids.filter((id) => !CHECKLIST_ITEMS_ADDED_2026_12.has(id));
const firstAdded = phases
  .flatMap((p) => p.subcategories.flatMap((s) => s.items))
  .find((i) => CHECKLIST_ITEMS_ADDED_2026_12.has(i.id))!;

const withStatus = (status: string) =>
  ({
    ...base,
    status,
    checklist: {
      openPorts: [80],
      activeItemId: null,
      itemsState: Object.fromEntries(preExisting.map((id) => [id, { status: 'done' }])),
    },
  }) as unknown as Machine;

describe('Next up and progress for items added in 2026-12', () => {
  it('leaves new unchecked items out of next up on a finished machine', () => {
    render(<ChecklistWorkspace machine={withStatus('root')} variant="methodology" />);
    expect(screen.getByText(/done or marked N\/A/i)).toBeInTheDocument();
    expect(screen.queryByTestId('next-up-card')).not.toBeInTheDocument();
  });

  it('offers the first new item as next up on a machine that is still in progress', () => {
    render(<ChecklistWorkspace machine={withStatus('foothold')} variant="methodology" />);
    expect(within(screen.getByTestId('next-up-card')).getByText(firstAdded.title)).toBeInTheDocument();
  });
});
