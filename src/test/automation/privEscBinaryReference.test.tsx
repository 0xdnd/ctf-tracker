// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrivEscBinaryReferenceView } from '../../components/automation/PrivEscBinaryReferenceView';

const heading = () => screen.getByRole('heading', { level: 3 });

describe('PrivEscBinaryReferenceView search', () => {
  it('selects the exact binary typed, and lets the user click another afterwards', () => {
    render(<PrivEscBinaryReferenceView soundEnabled={false} />);
    const input = screen.getByPlaceholderText('Search binary or paste /full/path...');

    fireEvent.change(input, { target: { value: 'vim' } });
    expect(heading().textContent).toBe('/usr/bin/vim');
    expect(heading().textContent).not.toContain('nvim');

    const nvimRow = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('nvim'));
    expect(nvimRow).toBeTruthy();
    fireEvent.click(nvimRow!);
    expect(heading().textContent).toContain('nvim');
    expect(heading().textContent).not.toBe('/usr/bin/vim');
  });
});
