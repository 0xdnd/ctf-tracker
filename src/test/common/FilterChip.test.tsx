import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FilterChip } from '../../components/common/FilterChip';

describe('FilterChip', () => {
  it('renders toggle mode with aria-pressed and handles click', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<FilterChip label="Linux" selected={false} onToggle={onToggle} />);
    const chip = screen.getByRole('button', { name: 'Linux' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    expect(chip.className).toContain('chip-base');
    fireEvent.click(chip);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<FilterChip label="Linux" selected onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: 'Linux' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders removable pill mode with CompactIconButton remove trigger', () => {
    const onRemove = vi.fn();
    render(<FilterChip label="Very Easy" onRemove={onRemove} removeLabel="Remove Very Easy filter" />);
    expect(screen.getByText('Very Easy')).toBeInTheDocument();
    const removeBtn = screen.getByRole('button', { name: 'Remove Very Easy filter' });
    expect(removeBtn.className).toContain('tap-target-sm');
    fireEvent.click(removeBtn);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
