import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UnifiedHeader } from '../../components/layout/UnifiedHeader';
import { ExamHeaderCapsule } from '../../components/exam/ExamHeaderCapsule';
import { useCtfStore } from '../../store/useCtfStore';
import { useExamStore } from '../../store/examStore';
import type { Machine } from '../../types';
import { openSessionPanel } from './openSessionPanel';

describe('header controls stay reachable at every width', () => {
  it('keeps the pentest report shortcut in the Session popover, with no per-breakpoint ladder', async () => {
    useCtfStore.setState({
      activeTargetId: 'm1',
      machines: [
        { id: 'm1', name: 'Luanne', ip: '10.10.10.218', platform: 'HTB', status: 'foothold', difficulty: 'Easy', os: 'BSD', tags: [], certifications: [], timeSpentSeconds: 1, createdAt: new Date().toISOString() } as unknown as Machine,
      ],
    });
    render(
      <MemoryRouter>
        <UnifiedHeader />
      </MemoryRouter>,
    );
    // Not in the bar itself, so it cannot crowd the exam clock.
    expect(screen.queryByRole('button', { name: 'Pentest report for Luanne' })).toBeNull();
    await openSessionPanel();
    const btn = screen.getByRole('button', { name: 'Pentest report for Luanne' });
    expect(btn.className).not.toMatch(/\b(?:hidden|2xl:flex|xl:flex)\b/);
    fireEvent.click(btn);
    expect(useCtfStore.getState().reportMachineId).toBe('m1');
  });

  it('keeps the exam capsule chevron visible at every size', () => {
    useExamStore.getState().startExam('OSCP');
    render(
      <MemoryRouter>
        <ExamHeaderCapsule />
      </MemoryRouter>,
    );
    const chevron = screen.getByTestId('exam-header-capsule').querySelector('svg.lucide-chevron-down');
    expect(chevron).not.toBeNull();
    expect(chevron?.getAttribute('class')).not.toMatch(/\bhidden\b/);
  });

  it('never hides the exam capsule behind a breakpoint inside the header', () => {
    useExamStore.getState().startExam('OSCP');
    render(
      <MemoryRouter>
        <UnifiedHeader />
      </MemoryRouter>,
    );
    const capsule = screen.getByTestId('exam-header-capsule');
    expect(capsule.className).not.toMatch(/(^|\s)(?:max-[a-z0-9]+:|[a-z0-9]+:)?hidden(\s|$)/);
    expect(capsule.parentElement?.className ?? '').not.toMatch(/hidden/);
  });

  it('portals SettingsDropdownMenu and SessionPanel outside overflow-hidden app-header without backdrop-blur clipping', async () => {
    render(
      <MemoryRouter>
        <UnifiedHeader />
        <button type="button">external modal focus target</button>
      </MemoryRouter>,
    );
    const header = screen.getByTestId('app-header');
    expect(header.className).not.toMatch(/\bbackdrop-blur/);

    const settingsBtn = screen.getByRole('button', { name: 'Settings and options' });
    fireEvent.click(settingsBtn);
    const settingsMenu = await screen.findByTestId('settings-dropdown-menu');
    expect(header.contains(settingsMenu)).toBe(false);
    expect(settingsBtn.getAttribute('aria-expanded')).toBe('true');

    // Inside click keeps menu open; Escape closes and returns focus to the trigger.
    fireEvent.mouseDown(settingsMenu);
    expect(screen.getByTestId('settings-dropdown-menu')).toBeDefined();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('settings-dropdown-menu')).toBeNull();
    expect(document.activeElement).toBe(settingsBtn);

    // Moving focus outside (e.g. hotkey-opened modal) dismisses the portaled Settings menu.
    fireEvent.click(settingsBtn);
    await screen.findByTestId('settings-dropdown-menu');
    fireEvent.focusIn(screen.getByRole('button', { name: 'external modal focus target' }));
    expect(screen.queryByTestId('settings-dropdown-menu')).toBeNull();

    // SessionPanel portals outside app-header and closes on forward Tab past the final control.
    const sessionTrigger = screen.getByRole('button', { name: /^Session/ });
    const sessionPanel = await openSessionPanel();
    expect(header.contains(sessionPanel)).toBe(false);
    const fieldNotesBtn = screen.getByRole('button', { name: 'Field notes' });
    fieldNotesBtn.focus();
    fireEvent.keyDown(fieldNotesBtn, { key: 'Tab', shiftKey: false });
    expect(screen.queryByRole('dialog', { name: 'Session' })).toBeNull();
    expect(document.activeElement).toBe(sessionTrigger);
  });
});
