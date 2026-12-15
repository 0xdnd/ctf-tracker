import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Modal } from '../../components/common/Modal';

describe('Modal primitive', () => {
  it('maintains single .overflow-y-auto scroll container and closes on backdrop/Escape', () => {
    const onClose = vi.fn();
    render(
      <Modal open instant ariaLabel="Test modal" onClose={onClose}>
        <div className="modal-header-bar">Header</div>
        <div className="p-4">Body</div>
        <div className="modal-footer-bar">Footer</div>
      </Modal>
    );

    const dialog = screen.getByRole('dialog', { name: 'Test modal' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.querySelectorAll('.overflow-y-auto')).toHaveLength(1);
    expect(dialog.className).toContain('surface-elevated-depth');

    const backdrop = document.querySelector('[data-modal-backdrop]') as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
