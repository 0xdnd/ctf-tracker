import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { parseTimerInput } from '../../utils/timerInput';
import { useCtfStore } from '../../store/useCtfStore';
import { useConfirmStore } from '../../store/useConfirmStore';
import { InlineTimerEditor } from '../../components/common/InlineTimerEditor';
import type { Machine } from '../../types';

const makeBox = (id: string, name: string, timeSpentSeconds = 0): Machine =>
  ({
    id,
    name,
    ip: '10.10.10.1',
    os: 'Linux',
    platform: 'THM',
    difficulty: 'Medium',
    status: 'in_progress',
    tags: [],
    certifications: [],
    timeSpentSeconds,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  }) as unknown as Machine;

describe('parseTimerInput', () => {
  it('parses bare minutes, unit strings, H:MM:SS, and rejects invalid input', () => {
    expect(parseTimerInput('70')).toBe(4200);
    expect(parseTimerInput('0')).toBe(0);
    expect(parseTimerInput('1h 10m')).toBe(4200);
    expect(parseTimerInput('1h10m')).toBe(4200);
    expect(parseTimerInput('2m30s')).toBe(150);
    expect(parseTimerInput('1.5h')).toBe(5400);
    expect(parseTimerInput('45m 30s')).toBe(2730);
    expect(parseTimerInput('1:10:00')).toBe(4200);
    expect(parseTimerInput('')).toBeNull();
    expect(parseTimerInput('-5')).toBeNull();
    expect(parseTimerInput('abc')).toBeNull();
  });
});

describe('timerSlice.setTimerSeconds & resetTimer', () => {
  beforeEach(() => {
    useCtfStore.setState({
      machines: [makeBox('a', 'Support', 149 * 60), makeBox('b', 'Other', 300)],
      activeTargetId: 'a',
      isTimerRunning: true,
      activeTimerSeconds: 149 * 60,
      timerLastTick: Date.now() - 5000,
      soundEnabled: false,
    } as never);
  });

  it('sets manual time for an active machine and syncs activeTimerSeconds without stopping', () => {
    useCtfStore.getState().setTimerSeconds(70 * 60, 'a');
    const st = useCtfStore.getState();
    expect(st.machines.find((m) => m.id === 'a')?.timeSpentSeconds).toBe(4200);
    expect(st.activeTimerSeconds).toBe(4200);
    expect(st.isTimerRunning).toBe(true);

    // Non-finite input must be ignored instead of zeroing elapsed time
    useCtfStore.getState().setTimerSeconds(Number.NaN, 'a');
    expect(useCtfStore.getState().machines.find((m) => m.id === 'a')?.timeSpentSeconds).toBe(4200);
  });

  it('sets or resets time on an inactive machine without stopping a different running machine', () => {
    useCtfStore.getState().setTimerSeconds(45 * 60, 'b');
    expect(useCtfStore.getState().machines.find((m) => m.id === 'b')?.timeSpentSeconds).toBe(2700);
    expect(useCtfStore.getState().activeTimerSeconds).toBe(149 * 60);
    expect(useCtfStore.getState().isTimerRunning).toBe(true);

    useCtfStore.getState().resetTimer('b');
    expect(useCtfStore.getState().machines.find((m) => m.id === 'b')?.timeSpentSeconds).toBe(0);
    expect(useCtfStore.getState().isTimerRunning).toBe(true);
  });
});

describe('InlineTimerEditor', () => {
  beforeEach(() => {
    useCtfStore.setState({
      machines: [makeBox('a', 'Support', 149 * 60)],
      activeTargetId: null,
      isTimerRunning: false,
      activeTimerSeconds: 0,
      soundEnabled: false,
    } as never);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('edits elapsed time manually even when target has not been engaged yet', () => {
    render(<InlineTimerEditor machineId="a" showReset />);
    fireEvent.click(screen.getByLabelText('Set elapsed time'));
    const input = screen.getByLabelText('Set elapsed time (minutes or 1h 10m)') as HTMLInputElement;
    expect(input.value).toBe('149');
    fireEvent.change(input, { target: { value: '1h 10m' } });
    fireEvent.submit(screen.getByTestId('inline-timer-form'));
    expect(useCtfStore.getState().machines.find((m) => m.id === 'a')?.timeSpentSeconds).toBe(4200);
  });

  it('resets elapsed time after confirmation', async () => {
    render(<InlineTimerEditor machineId="a" showReset />);
    fireEvent.click(screen.getByLabelText('Reset session timer'));
    await waitFor(() => expect(useConfirmStore.getState().pending).not.toBeNull());
    useConfirmStore.getState().settle(true);
    await waitFor(() => expect(useCtfStore.getState().machines.find((m) => m.id === 'a')?.timeSpentSeconds).toBe(0));
  });

  it('guards Escape inside modals, flags invalid input with aria-invalid, and restores trigger focus', () => {
    const { rerender } = render(<InlineTimerEditor machineId="a" showReset />);
    fireEvent.click(screen.getByLabelText('Set elapsed time'));
    const form = screen.getByTestId('inline-timer-form');
    expect(form.getAttribute('data-escape-consumer')).toBe('true');
    expect(form.getAttribute('data-escape-open')).toBe('true');

    const input = screen.getByLabelText('Set elapsed time (minutes or 1h 10m)');
    fireEvent.change(input, { target: { value: 'invalid' } });
    fireEvent.submit(form);
    expect(input.getAttribute('aria-invalid')).toBe('true');

    fireEvent.keyDown(form, { key: 'Escape' });
    expect(screen.queryByTestId('inline-timer-form')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Set elapsed time'));

    // Switching machineId exits edit mode cleanly
    fireEvent.click(screen.getByLabelText('Set elapsed time'));
    rerender(<InlineTimerEditor machineId="b" showReset />);
    expect(screen.queryByTestId('inline-timer-form')).toBeNull();
  });
});
