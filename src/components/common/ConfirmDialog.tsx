import React, { useId } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { useConfirmStore } from '../../store/useConfirmStore';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockBodyScroll, unlockBodyScroll } from './Modal';
import { CyberButton } from './CyberButton';
import { MODAL_ASYMMETRIC_TRANSITION } from '../../utils/motionTokens';
import { EASE_OUT } from '../../utils/motion';

const ConfirmCard: React.FC = () => {
  const pending = useConfirmStore((s) => s.pending);
  const settle = useConfirmStore((s) => s.settle);
  const titleId = useId();
  const bodyId = useId();
  const trapRef = useFocusTrap<HTMLDivElement>({
    isActive: !!pending,
    onClose: () => settle(false),
    autoFocusFirst: false,
  });
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const confirmRef = React.useRef<HTMLButtonElement>(null);

  // Cache last pending so the exit animation can render after pending becomes null.
  const lastPendingRef = React.useRef(pending);
  if (pending) lastPendingRef.current = pending;
  const shown = pending ?? lastPendingRef.current;

  const id = pending?.id;
  const danger = shown?.options.tone === 'danger';
  React.useEffect(() => {
    if (id === undefined) return;
    (danger ? cancelRef.current : confirmRef.current)?.focus();
  }, [id, danger]);

  React.useEffect(() => {
    if (!pending) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [pending]);

  if (!shown) return null;
  const { title, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel' } = shown.options;

  return (
    <m.div
      className="fixed inset-0 z-critical flex items-center justify-center p-4 bg-surface-inverse/65 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.14, ease: EASE_OUT } }}
      exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
    >
      <m.div
        ref={trapRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={body ? bodyId : undefined}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-subtle bg-surface-elevated p-5 surface-elevated-depth"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: MODAL_ASYMMETRIC_TRANSITION.enter }}
        exit={{ opacity: 0, scale: 0.96, y: 8, transition: MODAL_ASYMMETRIC_TRANSITION.exit }}
      >
        <h2 id={titleId} className="text-base font-semibold text-primary">{title}</h2>
        {body && <p id={bodyId} className="mt-2 text-sm text-secondary leading-relaxed">{body}</p>}
        <div className="mt-5 pt-3 border-t border-subtle flex justify-end gap-2">
          <CyberButton ref={cancelRef} variant="secondary" size="md" className="rounded-lg" onClick={() => settle(false)}>
            {cancelLabel}
          </CyberButton>
          <CyberButton
            ref={confirmRef}
            variant={danger ? 'danger' : 'primary'}
            size="md"
            className="rounded-lg"
            onClick={() => settle(true)}
          >
            {confirmLabel}
          </CyberButton>
        </div>
      </m.div>
    </m.div>
  );
};

export const ConfirmDialog: React.FC = () => {
  const open = useConfirmStore((s) => !!s.pending);
  const content = <AnimatePresence>{open && <ConfirmCard key="confirm" />}</AnimatePresence>;
  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
