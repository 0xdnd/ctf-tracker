import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Settings } from 'lucide-react';
import { IconButton } from '../../components/common/IconButton';
import { CompactIconButton } from '../../components/common/CompactIconButton';

describe('IconButton and CompactIconButton', () => {
  it('renders IconButton with required aria-label, 5-state classes, and pressed state', () => {
    const onClick = vi.fn();
    render(
      <IconButton aria-label="Settings" variant="surface" size="md" pressed onClick={onClick}>
        <Settings className="h-4 w-4" />
      </IconButton>
    );
    const btn = screen.getByRole('button', { name: 'Settings' });
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(btn.className).toContain('h-8');
    expect(btn.className).toContain('w-8');
    expect(btn.className).toContain('ui-control-states');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('supports tapTarget mode and loading state on IconButton', () => {
    render(
      <IconButton aria-label="Export" tapTarget isLoading>
        <Settings className="h-4 w-4" />
      </IconButton>
    );
    const btn = screen.getByRole('button', { name: 'Export' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn.className).toContain('tap-target');
  });

  it('renders CompactIconButton with tap-target-sm and disabled opacity-45', () => {
    render(
      <CompactIconButton aria-label="Remove tag" tone="danger">
        ×
      </CompactIconButton>
    );
    const btn = screen.getByRole('button', { name: 'Remove tag' });
    expect(btn.className).toContain('tap-target-sm');
    expect(btn.className).toContain('disabled:opacity-45');
    expect(btn.className).toContain('focus-visible:ring-2');
  });
});
