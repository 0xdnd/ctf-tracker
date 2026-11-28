import React, { useState, useEffect, useRef } from 'react';
import { Crosshair, X, Clipboard, Globe, ArrowRight } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound } from '../../utils/helpers';
import {
  isPlaceholderIp,
  sanitizeIpInput,
  dismissAssignIpForMachine,
  getClearedTargetIp,
  clearRememberedTargetIp,
} from '../../utils/ipInput';
import { PlatformBadge } from './PlatformBadge';
import { OsBadge } from './OsBadge';
import { Modal } from './Modal';

export const QuickAssignIpModal: React.FC = () => {
  const {
    assignIpMachineId,
    setAssignIpMachineId,
    activeTargetId,
    machines,
    updateMachine,
    soundEnabled,
    setActiveTarget,
    startTimer,
  } = useCtfStore(
    useShallow((s) => ({
      assignIpMachineId: s.assignIpMachineId,
      setAssignIpMachineId: s.setAssignIpMachineId,
      activeTargetId: s.activeTargetId,
      machines: s.machines,
      updateMachine: s.updateMachine,
      soundEnabled: s.soundEnabled,
      setActiveTarget: s.setActiveTarget,
      startTimer: s.startTimer,
    }))
  );

  const machine = machines.find((m) => m.id === assignIpMachineId);
  const [ipInput, setIpInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (machine) {
      setIpInput(machine.ip && !isPlaceholderIp(machine.ip) ? machine.ip : '');
      setErrorMsg('');
      const timer = setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on machine id only so edits to machine do not reset the input
  }, [machine?.id]);

  if (!assignIpMachineId || !machine || machine.isActive) return null;

  const trimmedMachineIp = machine.ip?.trim() || '';
  const dismissLabel = trimmedMachineIp ? `Keep ${trimmedMachineIp}` : 'Skip for now';
  const previousRhost = getClearedTargetIp(machine.id);
  const isAlreadyActive = activeTargetId === machine.id;

  const commitIp = (rawIp: string) => {
    const cleanIp = sanitizeIpInput(rawIp);

    if (!cleanIp || isPlaceholderIp(cleanIp)) {
      setErrorMsg(
        cleanIp
          ? `Enter a real target IP (without "x") or click "${dismissLabel}".`
          : `Enter a target IP or click "${dismissLabel}".`
      );
      return;
    }

    // Update this target's IP first; when already active, updateMachine syncs globalVars.targetIp
    // without disturbing a paused timer. When engaging a new target, activate it and start the timer.
    updateMachine(machine.id, { ip: cleanIp });
    if (!isAlreadyActive) {
      setActiveTarget(machine.id);
      startTimer();
    }

    clearRememberedTargetIp(machine.id);
    if (soundEnabled) playCyberSound('engage');
    setAssignIpMachineId(null);
  };

  const handleClose = () => {
    dismissAssignIpForMachine(machine.id);
    clearRememberedTargetIp(machine.id);
    setAssignIpMachineId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    commitIp(ipInput);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const clean = sanitizeIpInput(text);
      if (clean) {
        setIpInput(clean);
        setErrorMsg('');
        if (soundEnabled) playCyberSound('copy');
      }
    } catch {
      // clipboard read denied; leave input unchanged
    }
  };

  const handlePreFill = (prefix: string) => {
    setIpInput(prefix);
    setErrorMsg('');
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  return (
    <Modal
      open
      onClose={handleClose}
      labelledBy="quick-assign-ip-title"
      initialFocusRef={inputRef}
      size="lg"
      zIndex="modalNested"
      className="!bg-surface-inverse/70"
    >
      <form data-testid="quick-assign-ip-modal" onSubmit={handleSubmit} noValidate>
        {/* Header Strip */}
        <div className="flex items-center justify-between border-b border-subtle p-4 bg-surface-card">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-surface-card border border-subtle flex items-center justify-center text-secondary">
              <Crosshair className="w-4 h-4" />
            </div>
            <div>
              <h3 id="quick-assign-ip-title" className="text-sm font-semibold text-primary flex items-center gap-1.5">
                <span>Assign spawned target IP</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-sunken text-secondary font-medium border border-subtle">
                  Live instance
                </span>
              </h3>
              <div className="text-[11px] text-muted">
                Each spawned CTF box gets its own IP address.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-md text-muted hover:text-primary hover:bg-surface-hover transition-[transform,background-color,border-color,color] active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 flex items-center justify-center"
            title="Close (Esc)"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Profile Card */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="p-3 rounded-xl bg-surface-sunken border border-subtle flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <PlatformBadge platform={machine.platform} size="md" />
              <div>
                <div className="text-sm font-semibold text-primary flex items-center gap-2">
                  <span>{machine.name}</span>
                  <OsBadge os={machine.os} size="xs" />
                </div>
                <div className="text-[11px] text-muted mt-0.5">
                  {trimmedMachineIp ? (
                    <>
                      {isPlaceholderIp(trimmedMachineIp) ? 'Current placeholder:' : 'Current IP:'}{' '}
                      <code className="text-secondary font-mono tabular-nums">{trimmedMachineIp}</code>
                    </>
                  ) : (
                    'No IP assigned yet'
                  )}
                </div>
              </div>
            </div>

            <span className="text-[11px] text-muted">
              {machine.difficulty}
            </span>
          </div>

          {/* Input Field */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-secondary flex items-center justify-between">
              <label htmlFor="quick-assign-ip-input">Spawned target IP</label>
              <button
                type="button"
                onClick={handlePaste}
                className="text-muted hover:text-primary flex items-center gap-1 text-[11px] cursor-pointer"
              >
                <Clipboard className="w-3 h-3" /> Paste from clipboard
              </button>
            </div>

            <div className="relative">
              <input
                ref={inputRef}
                id="quick-assign-ip-input"
                name="quick-assign-ip"
                aria-label="Target IP Address"
                type="text"
                value={ipInput}
                onChange={(e) => {
                  setIpInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder={machine.platform === 'HTB' ? 'e.g. 10.10.11.234 or 10.129.42.18' : 'e.g. 10.10.185.92'}
                className="w-full bg-surface-sunken px-3.5 py-2.5 rounded-xl border border-subtle focus:border-accent text-primary text-base font-mono tabular-nums font-semibold focus:outline-none pr-10"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-muted text-xs">
                <Globe className="w-4 h-4 text-muted" />
              </div>
            </div>

            {errorMsg && (
              <div className="text-[11px] text-callout-danger-fg font-medium" role="alert">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Quick Subnet Prefills + Previous RHOST option */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-muted font-medium">
              Quick subnet prefix
            </div>
            <div className="flex flex-wrap gap-1.5">
              {previousRhost && (
                <button
                  type="button"
                  onClick={() => commitIp(previousRhost)}
                  className="px-2.5 py-1 rounded bg-accent/10 border border-accent/40 hover:border-accent text-accent text-xs font-medium transition-colors cursor-pointer"
                  title={`Assign previous RHOST ${previousRhost} to ${machine.name}`}
                >
                  Use previous <span className="font-mono tabular-nums">{previousRhost}</span>
                </button>
              )}
              {machine.platform === 'HTB' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handlePreFill('10.10.11.')}
                    className="px-2 py-1 rounded bg-surface-sunken border border-subtle hover:border-strong text-secondary hover:text-primary text-xs font-mono tabular-nums transition-colors cursor-pointer"
                  >
                    10.10.11.
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreFill('10.129.')}
                    className="px-2 py-1 rounded bg-surface-sunken border border-subtle hover:border-strong text-secondary hover:text-primary text-xs font-mono tabular-nums transition-colors cursor-pointer"
                  >
                    10.129.
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreFill('10.10.10.')}
                    className="px-2 py-1 rounded bg-surface-sunken border border-subtle hover:border-strong text-secondary hover:text-primary text-xs font-mono tabular-nums transition-colors cursor-pointer"
                  >
                    10.10.10.
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handlePreFill('10.10.')}
                  className="px-2 py-1 rounded bg-surface-sunken border border-subtle hover:border-strong text-secondary hover:text-primary text-xs font-mono tabular-nums transition-colors cursor-pointer"
                >
                  10.10.
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-subtle p-3 sm:p-3.5 bg-surface-card flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-3.5 py-1.5 rounded-lg border border-subtle text-secondary hover:text-primary hover:bg-surface-hover text-xs transition-[transform,background-color,border-color,color] active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:min-h-11"
          >
            {trimmedMachineIp ? (
              <>
                Keep <span className="font-mono tabular-nums">{trimmedMachineIp}</span>
              </>
            ) : (
              'Skip for now'
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-on-accent font-medium text-xs hover:bg-accent-hover transition-[transform,background-color,border-color,color] active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:min-h-11"
            >
              <span>{isAlreadyActive ? 'Save target IP' : 'Save and engage target'}</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[3]" />
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
