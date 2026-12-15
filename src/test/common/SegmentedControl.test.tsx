import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SegmentedControl } from '../../components/common/SegmentedControl';

describe('SegmentedControl', () => {
  const options = [
    { value: 'all', label: 'All' },
    { value: 'unsolved', label: 'Unsolved' },
    { value: 'pwned', label: 'Pwned', disabled: true },
  ] as const;

  it('renders group mode with aria-pressed and invokes onChange', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        ariaLabel="Filter status"
        options={options}
        value="all"
        onChange={onChange}
      />
    );
    expect(screen.getByRole('group', { name: 'Filter status' })).toBeInTheDocument();
    const allBtn = screen.getByRole('button', { name: 'All' });
    const unsolvedBtn = screen.getByRole('button', { name: 'Unsolved' });
    const pwnedBtn = screen.getByRole('button', { name: 'Pwned' });

    expect(allBtn).toHaveAttribute('aria-pressed', 'true');
    expect(unsolvedBtn).toHaveAttribute('aria-pressed', 'false');
    expect(pwnedBtn).toBeDisabled();

    fireEvent.click(unsolvedBtn);
    expect(onChange).toHaveBeenCalledWith('unsolved');
    fireEvent.click(pwnedBtn);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('renders tablist mode with role=tab and aria-selected', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        ariaLabel="Detail sections"
        mode="tablist"
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'commands', label: 'Commands' },
        ]}
        value="commands"
        onChange={onChange}
      />
    );
    expect(screen.getByRole('tablist', { name: 'Detail sections' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tab', { name: 'Commands' })).toHaveAttribute('aria-selected', 'true');
  });
});
