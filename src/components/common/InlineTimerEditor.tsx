import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil, RotateCcw, X } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { confirmAction } from '../../store/useConfirmStore';
import { playCyberSound } from '../../utils/helpers';
import { parseTimerInput } from '../../utils/timerInput';

interface InlineTimerEditorProps {
  machineId: string;
  showReset?: boolean;
}

const BTN = 'inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer hover:bg-surface-hover active:bg-surface-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent tap-target-sm';
const FORM_BTN = `${BTN} border border-subtle bg-surface-card`;
const ICO = { className: 'h-3 w-3', 'aria-hidden': true as const };

function getLiveSeconds(machineId: string): number {
  const s = useCtfStore.getState();
  if (s.activeTargetId === machineId) return s.activeTimerSeconds;
  return s.machines.find((m) => m.id === machineId)?.timeSpentSeconds || 0;
}

/** Compact inline Set-Time + optional Reset controls for any machine stopwatch surface. */
export const InlineTimerEditor: React.FC<InlineTimerEditorProps> = ({
  machineId,
  showReset = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);

  useEffect(() => {
    setEditing(false);
    setInvalid(false);
    restoreFocusRef.current = false;
  }, [machineId]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      triggerRef.current?.focus();
    }
  }, [editing]);

  const closeEdit = () => {
    restoreFocusRef.current = true;
    setEditing(false);
    setInvalid(false);
  };

  const openEdit = () => {
    const sec = getLiveSeconds(machineId);
    setDraft(sec <= 0 ? '' : sec < 60 ? `${sec}s` : String(Math.round(sec / 60)));
    setInvalid(false);
    setEditing(true);
  };

  const commit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseTimerInput(draft);
    if (parsed === null) {
      setInvalid(true);
      return;
    }
    const s = useCtfStore.getState();
    s.setTimerSeconds(parsed, machineId);
    if (s.soundEnabled) playCyberSound('click');
    closeEdit();
  };

  const handleReset = async () => {
    if (getLiveSeconds(machineId) > 0) {
      const ok = await confirmAction({
        title: 'Reset session timer?',
        body: 'The elapsed session time for this machine will be cleared.',
        confirmLabel: 'Reset timer',
        tone: 'danger',
      });
      if (!ok) return;
    }
    const s = useCtfStore.getState();
    s.resetTimer(machineId);
    if (s.soundEnabled) playCyberSound('click');
  };

  if (editing) {
    return (
      // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from any control inside the form cancels edit mode
      <form
        onSubmit={commit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeEdit();
          }
        }}
        data-escape-consumer="true"
        data-escape-open="true"
        className="inline-flex items-center gap-1"
        data-testid="inline-timer-form"
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          aria-invalid={invalid || undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            if (invalid) setInvalid(false);
          }}
          placeholder="70 or 1h 10m"
          aria-label="Set elapsed time (minutes or 1h 10m)"
          className={`h-6 w-28 rounded border bg-surface-sunken px-1.5 font-mono text-[11px] text-primary focus-visible:outline-none focus-visible:ring-2 ${
            invalid ? 'border-callout-danger-border focus-visible:ring-callout-danger-border' : 'border-accent/50 focus-visible:ring-accent'
          }`}
        />
        <button type="submit" aria-label="Apply elapsed time" title="Set time" className={`${FORM_BTN} text-callout-success-fg`}>
          <Check {...ICO} />
        </button>
        <button type="button" onClick={closeEdit} aria-label="Cancel setting time" title="Cancel" className={`${FORM_BTN} text-muted hover:text-primary`}>
          <X {...ICO} />
        </button>
      </form>
    );
  }

  return (
    <span className="inline-flex items-center gap-0.5">
      <button ref={triggerRef} type="button" onClick={openEdit} aria-label="Set elapsed time" title="Set time (e.g. 70 or 1h 10m)" className={`${BTN} text-muted hover:text-primary`}>
        <Pencil {...ICO} />
      </button>
      {showReset && (
        <button type="button" onClick={handleReset} aria-label="Reset session timer" title="Reset timer" className={`${BTN} text-muted hover:text-callout-danger-fg`}>
          <RotateCcw {...ICO} />
        </button>
      )}
    </span>
  );
};
