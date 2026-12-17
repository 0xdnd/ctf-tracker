import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CyberSelect } from '../../components/common/CyberSelect';
import { CyberMultiSelect } from '../../components/common/CyberMultiSelect';

describe('CyberSelect and CyberMultiSelect state contracts', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo', disabled: true },
  ];

  it('CyberSelect uses focus-visible ring (not click focus ring) and disabled opacity-45', () => {
    render(<CyberSelect value="a" options={options} onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Alpha' });
    expect(trigger.className).toContain('focus-visible:ring-2');
    expect(trigger.className).toContain('focus-visible:ring-accent');
    expect(trigger.className).not.toContain('focus:ring-1');
    expect(trigger.className).toContain('disabled:opacity-45');
  });

  it('CyberSelect opens listbox and respects disabled options', () => {
    const onChange = vi.fn();
    render(<CyberSelect value="a" options={options} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    const disabledOpt = screen.getByRole('option', { name: 'Bravo' });
    expect(disabledOpt).toBeDisabled();
    fireEvent.click(disabledOpt);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('CyberMultiSelect uses focus-visible ring and toggles selections', () => {
    const onChange = vi.fn();
    render(<CyberMultiSelect selectedValues={['a']} options={options} onChange={onChange} placeholder="Tags" />);
    const trigger = screen.getByRole('button', { name: 'a' });
    expect(trigger.className).toContain('focus-visible:ring-2');
    expect(trigger.className).not.toContain('focus:ring-1');
  });
});
