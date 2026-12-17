import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ToastContainer } from '../../components/common/ToastContainer';
import { useToastStore } from '../../store/useToastStore';

describe('Task 0.2: mobile bottom-nav clearance for notifications & quota banner', () => {
  it('offsets ToastContainer above the mobile bottom navigation bar and sizes dismiss button for touch', () => {
    useToastStore.setState({
      toasts: [{ id: 't1', type: 'warning', title: 'Storage', message: 'Test warning' }],
    });
    render(<ToastContainer />);
    const region = screen.getByRole('region', { name: 'Notifications' });
    expect(region.className).toContain('bottom-[calc(4.5rem+env(safe-area-inset-bottom))]');
    expect(region.className).toContain('md:bottom-16');

    const dismiss = screen.getByRole('button', { name: 'Dismiss notification' });
    expect(dismiss.className).toContain('[@media(pointer:coarse)]:min-h-11');
    expect(dismiss.className).toContain('[@media(pointer:coarse)]:min-w-11');
  });
});
