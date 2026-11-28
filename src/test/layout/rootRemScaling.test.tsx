import { render, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { App } from '../../App';
import { useCtfStore } from '../../store/useCtfStore';

describe('Task 2.1: Root rem font-size scaling (replaces CSS zoom)', () => {
  beforeEach(() => {
    document.documentElement.style.fontSize = '';
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom = '';
    document.documentElement.style.removeProperty('--app-zoom');
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.style.fontSize = '';
    document.documentElement.style.removeProperty('--app-zoom');
    useCtfStore.setState({ uiScale: 'normal' });
  });

  it('applies percentage root fontSize across uiScale presets without setting CSS zoom or --app-zoom', () => {
    useCtfStore.setState({ uiScale: 'normal' });
    render(<App />);

    const rootStyle = document.documentElement.style as CSSStyleDeclaration & { zoom?: string };
    expect(rootStyle.fontSize).toBe('');
    expect(rootStyle.zoom || '').toBe('');
    expect(rootStyle.getPropertyValue('--app-zoom')).toBe('');

    const expected: Array<['tiny' | 'compact' | 'normal' | 'large' | 'huge', string]> = [
      ['tiny', '80%'],
      ['compact', '90%'],
      ['large', '110%'],
      ['huge', '122%'],
      ['normal', ''],
    ];

    for (const [preset, pct] of expected) {
      act(() => {
        useCtfStore.setState({ uiScale: preset });
      });
      expect(rootStyle.fontSize).toBe(pct);
      expect(rootStyle.zoom || '').toBe('');
      expect(rootStyle.getPropertyValue('--app-zoom')).toBe('');
    }
  });
});
