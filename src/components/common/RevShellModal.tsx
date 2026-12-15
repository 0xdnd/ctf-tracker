import React, { useState } from 'react';
import { X, Radio, ArrowRight } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useTargetIpField } from '../../hooks/useTargetIpField';
import { useShallow } from 'zustand/react/shallow';
import { useNavigate } from 'react-router-dom';
import { Modal } from './Modal';
import { IconButton } from './IconButton';
import { CyberButton } from './CyberButton';
import { ReverseShellGenerator } from '../cheatsheet/ReverseShellGenerator';

export const RevShellModal: React.FC = () => {
  const navigate = useNavigate();
  const {
    revShellModalOpen,
    setRevShellModalOpen,
    globalVars,
    setGlobalVars,
  } = useCtfStore(
    useShallow((s) => ({
      revShellModalOpen: s.revShellModalOpen,
      setRevShellModalOpen: s.setRevShellModalOpen,
      globalVars: s.globalVars,
      setGlobalVars: s.setGlobalVars,
    }))
  );
  const { displayIp, commit: commitTargetIp } = useTargetIpField();
  const [targetDraft, setTargetDraft] = useState<string | null>(null);
  const flushTarget = () => {
    if (targetDraft === null) return;
    commitTargetIp(targetDraft);
    setTargetDraft(null);
  };

  const labelCls = 'block text-[11px] text-muted font-medium mb-1';
  const inputCls = 'control-input !bg-surface-base font-mono tabular-nums';

  return (
    <Modal
      open={revShellModalOpen}
      onClose={() => {
        flushTarget();
        setRevShellModalOpen(false);
      }}
      labelledBy="revshell-modal-title"
      size="2xl"
      zIndex="modalNested"
    >
      <div data-testid="revshell-modal" className="flex flex-col min-h-0">
        {/* Header */}
        <div className="modal-header-bar sticky top-0 z-10 !py-3">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-accent" />
            <span id="revshell-modal-title" className="font-semibold text-sm text-primary tracking-tight">
              Reverse shell generator
            </span>
            <kbd className="text-[11px] px-1.5 py-0.5 rounded bg-surface-card border border-subtle text-muted font-mono">
              Alt+R
            </kbd>
          </div>
          <IconButton
            variant="ghost"
            size="md"
            onClick={() => setRevShellModalOpen(false)}
            aria-label="Close Reverse Shell Generator"
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Live variable sync */}
        <div data-tour="revshell-details" className="flex-shrink-0 px-5 py-3 border-b border-subtle bg-surface-card grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label htmlFor="revshell-lhost" className={labelCls}>
              LHOST (Tun0 / Attacker)
            </label>
            <input
              id="revshell-lhost"
              name="lhost"
              type="text"
              value={globalVars.lhost || ''}
              onChange={(e) => setGlobalVars({ lhost: e.target.value })}
              placeholder="10.10.14.X"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="revshell-lport" className={labelCls}>
              LPORT (Listener)
            </label>
            <input
              id="revshell-lport"
              name="lport"
              type="text"
              inputMode="numeric"
              maxLength={5}
              value={globalVars.lport || ''}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                if (!digits) {
                  setGlobalVars({ lport: '' });
                } else {
                  const num = parseInt(digits, 10);
                  if (num <= 65535) {
                    setGlobalVars({ lport: String(num) });
                  }
                }
              }}
              placeholder="4444"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="revshell-rhost" className={labelCls}>
              RHOST (Active Target)
            </label>
            <input
              id="revshell-rhost"
              name="rhost"
              type="text"
              value={targetDraft ?? displayIp}
              onChange={(e) => setTargetDraft(e.target.value)}
              onBlur={flushTarget}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="10.10.10.X"
              className={inputCls}
            />
          </div>
        </div>

        {/* Unified Full ReverseShellGenerator */}
        <div data-tour="revshell-list" className="p-5">
          <ReverseShellGenerator />
        </div>

        {/* Footer */}
        <div className="modal-footer-bar sticky bottom-0 z-10 !justify-between text-xs text-muted">
          <span>Variables auto-interpolated from active engagement context</span>
          <CyberButton
            variant="ghost"
            size="sm"
            onClick={() => {
              setRevShellModalOpen(false);
              navigate('/reverse-shell');
            }}
            data-tour="revshell-full"
            className="!text-accent"
            iconRight={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Full RevShell arsenal
          </CyberButton>
        </div>
      </div>
    </Modal>
  );
};

