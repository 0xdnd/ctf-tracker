import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CyberButton } from '../../components/common/CyberButton';

describe('CyberButton Primitive', () => {
  it('renders children with tactile tap class and default variant', () => {
    render(<CyberButton>Deploy Exploit</CyberButton>);
    const button = screen.getByRole('button', { name: /Deploy Exploit/i });
    expect(button).toBeInTheDocument();
    expect(button.className).toContain('active:scale-[0.97]');
    expect(button.className).toContain('machined-edge');
    expect(button.className).toContain('active:bg-surface-active');
  });

  it('uses opaque hover/active accent tokens on primary and calibrated disabled opacity', () => {
    render(<CyberButton variant="primary">Add target</CyberButton>);
    const button = screen.getByRole('button', { name: /Add target/i });
    expect(button.className).toContain('bg-accent');
    expect(button.className).toContain('hover:bg-accent-hover');
    expect(button.className).toContain('active:bg-accent-active');
    expect(button.className).toContain('disabled:opacity-45');
    expect(button.className).toContain('focus-visible:ring-2');
    expect(button.className).toContain('focus-visible:ring-offset-2');
  });

  it('handles click events and disabled state properly', () => {
    const handleClick = vi.fn();
    const { rerender } = render(<CyberButton onClick={handleClick}>Click Me</CyberButton>);
    fireEvent.click(screen.getByRole('button', { name: /Click Me/i }));
    expect(handleClick).toHaveBeenCalledTimes(1);

    rerender(<CyberButton onClick={handleClick} disabled>Click Me</CyberButton>);
    fireEvent.click(screen.getByRole('button', { name: /Click Me/i }));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('renders loading spinner and sets aria-busy', () => {
    render(<CyberButton isLoading>Saving...</CyberButton>);
    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toBeDisabled();
  });
});
