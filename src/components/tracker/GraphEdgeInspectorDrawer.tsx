import React, { useState, useEffect, useRef, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { confirmAction } from '../../store/useConfirmStore';
import { 
  X, 
  Terminal, 
  Copy, 
  Check, 
  Trash2, 
  ArrowRight, 
  Network} from 'lucide-react';
import { 
  AttackGraphEdge, 
  AttackEdgeType, 
  AttackEdgeStatus, 
  ATTACK_EDGE_TYPES, 
  ATTACK_EDGE_META 
} from '../../types/graph';
import { Machine } from '../../types';
import { useCtfStore } from '../../store/useCtfStore';
import { generatePivotCommands, PivotCommandOptions } from '../../utils/pivotCommandUtils';
import { safeCopyToClipboard, playCyberSound } from '../../utils/helpers';
import { SyntaxHighlightedCommand } from '../common/SyntaxHighlightedCommand';
import { DRAWER_RIGHT_VARIANTS } from '../../utils/motionTokens';
import { toMermaid } from '../../utils/mermaidExport';
import { isNtHash } from '../../utils/shellEncoders';

/** Pivot notes are saved this long after the last keystroke. */
export const NOTES_SAVE_DELAY_MS = 400;

export interface GraphEdgeInspectorDrawerProps {
  edge: AttackGraphEdge | null;
  sourceMachine?: Machine;
  targetMachine?: Machine;
  isOpen: boolean;
  onClose: () => void;
  onUpdateEdge: (edgeId: string, updates: Partial<AttackGraphEdge>) => void;
  onDeleteEdge: (edgeId: string) => void;
}

export const GraphEdgeInspectorDrawer: React.FC<GraphEdgeInspectorDrawerProps> = ({
  edge,
  sourceMachine,
  targetMachine,
  isOpen,
  onClose,
  onUpdateEdge,
  onDeleteEdge,
}) => {
  const uid = useId();
  const globalVars = useCtfStore((s) => s.globalVars);
  const soundEnabled = useCtfStore((s) => s.soundEnabled);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [customPort, setCustomPort] = useState<string>('');
  const [edgeNotes, setEdgeNotes] = useState<string>('');

  // Pivot notes autosave: typed text is saved NOTES_SAVE_DELAY_MS after the last keystroke, and any pending draft
  // is flushed on blur, close (button or Escape), switching to another edge, and unmount.
  const pendingNotesRef = useRef<{ edgeId: string; notes: string } | null>(null);
  const notesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onUpdateEdgeRef = useRef(onUpdateEdge);
  useEffect(() => {
    onUpdateEdgeRef.current = onUpdateEdge;
  }, [onUpdateEdge]);

  const flushNotes = useCallback(() => {
    if (notesTimerRef.current) {
      clearTimeout(notesTimerRef.current);
      notesTimerRef.current = null;
    }
    const pending = pendingNotesRef.current;
    pendingNotesRef.current = null;
    if (pending) onUpdateEdgeRef.current(pending.edgeId, { notes: pending.notes });
  }, []);

  useEffect(() => {
    if (edge) setCustomPort(edge.port ? String(edge.port) : '');
  }, [edge]);

  const edgeId = edge?.id;
  const savedNotes = edge?.notes;
  useEffect(() => {
    // Another edge (or none): save the previous edge's draft before showing this one's notes.
    if (pendingNotesRef.current && pendingNotesRef.current.edgeId !== edgeId) flushNotes();
    // Same edge with a draft still pending: an update to another field must not wipe what is being typed.
    if (pendingNotesRef.current) return;
    if (edgeId) setEdgeNotes(savedNotes || '');
  }, [edgeId, savedNotes, flushNotes]);

  useEffect(() => {
    if (!isOpen) flushNotes();
  }, [isOpen, flushNotes]);

  // Unmount: nothing typed may be lost.
  useEffect(() => flushNotes, [flushNotes]);

  const handleClose = useCallback(() => {
    flushNotes();
    onClose();
  }, [flushNotes, onClose]);

  const trapRef = useFocusTrap<HTMLDivElement>({
    isActive: Boolean(isOpen && edge),
    onClose: handleClose,
    autoFocusFirst: false,
  });

  const meta = edge ? (ATTACK_EDGE_META[edge.type] || ATTACK_EDGE_META['pivot-ssh']) : ATTACK_EDGE_META['pivot-ssh'];
  const srcIp = sourceMachine?.ip || edge?.sourceId || '';
  const tgtIp = targetMachine?.ip || edge?.targetId || '';

  // Credential placeholders in the templates (user, domain, password or NT hash) come from the HUD variables.
  const cred = globalVars.cred?.trim();
  const pivotOptions: PivotCommandOptions = {
    user: globalVars.user?.trim() || undefined,
    domain: targetMachine?.domain || sourceMachine?.domain || globalVars.domain?.trim() || undefined,
    sourceDomain: sourceMachine?.domain || undefined,
    pivotOs: sourceMachine?.os,
    hash: cred && isNtHash(cred) ? cred : undefined,
    password: cred && !isNtHash(cred) ? cred : undefined,
  };

  // Generate dynamic live commands reactive to active HUD variables
  const commands = edge ? generatePivotCommands(
    edge,
    srcIp,
    tgtIp,
    globalVars.lhost,
    globalVars.lport,
    pivotOptions
  ) : { listenerCommand: '', clientCommand: '', proxychainsSnippet: '', verificationCommand: '', quickCopyText: '' };

  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    safeCopyToClipboard(text);
    setCopiedKey(key);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1600);
  };

  const handleCopyMermaid = () => {
    if (!edge) return;
    const text = toMermaid(
      [
        { id: edge.sourceId, label: sourceMachine?.name || edge.sourceId, ip: sourceMachine?.ip },
        { id: edge.targetId, label: targetMachine?.name || edge.targetId, ip: targetMachine?.ip },
      ],
      [{ source: edge.sourceId, target: edge.targetId, label: edge.label || meta.label, status: edge.status }],
    );
    handleCopy(text, 'mermaid');
  };

  const handleTypeChange = (newType: AttackEdgeType) => {
    if (!edge) return;
    const newMeta = ATTACK_EDGE_META[newType];
    onUpdateEdge(edge.id, {
      type: newType,
      port: newMeta?.defaultPort || edge.port,
      protocol: newMeta?.defaultProtocol || edge.protocol,
    });
    if (soundEnabled) playCyberSound('click');
  };

  const handleStatusToggle = () => {
    if (!edge) return;
    const nextStatus: AttackEdgeStatus = edge.status === 'compromised' ? 'potential' : 'compromised';
    onUpdateEdge(edge.id, { status: nextStatus });
    if (soundEnabled) playCyberSound(nextStatus === 'compromised' ? 'root' : 'toggle');
  };

  const handlePortBlur = () => {
    if (!edge) return;
    const num = parseInt(customPort, 10);
    if (!isNaN(num) && num > 0 && num <= 65535) {
      onUpdateEdge(edge.id, { port: num });
    } else if (customPort.trim() === '') {
      onUpdateEdge(edge.id, { port: undefined });
    }
  };

  const handleNotesChange = (value: string) => {
    setEdgeNotes(value);
    if (!edge) return;
    pendingNotesRef.current = { edgeId: edge.id, notes: value };
    if (notesTimerRef.current) clearTimeout(notesTimerRef.current);
    notesTimerRef.current = setTimeout(flushNotes, NOTES_SAVE_DELAY_MS);
  };

  const handleDelete = async () => {
    if (!edge) return;
    const ok = await confirmAction({
      title: 'Delete this attack edge?',
      body: 'This attack vector / pivot edge will be permanently removed.',
      confirmLabel: 'Delete edge',
      tone: 'danger',
    });
    if (ok) {
      // The edge is gone: drop its unsaved draft rather than writing it to a deleted edge.
      if (pendingNotesRef.current?.edgeId === edge.id) pendingNotesRef.current = null;
      onDeleteEdge(edge.id);
      if (soundEnabled) playCyberSound('toggle');
      onClose();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && edge && (
        <div className="fixed inset-0 z-drawer pointer-events-none font-sans">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            role="presentation"
            className="fixed inset-0 bg-surface-inverse/35 pointer-events-auto"
            onClick={handleClose}
          />
          <m.div 
            key={`edge-drawer-${edge.id}`}
            ref={trapRef}
            variants={DRAWER_RIGHT_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-y-0 right-0 z-10 w-full max-w-md bg-surface-elevated border-l border-subtle shadow-2xl flex flex-col font-sans machined-edge pointer-events-auto"
            role="dialog"
            aria-label="Attack Vector Inspector"
          >
      {/* Header */}
      <div className="p-4 border-b border-subtle flex items-center justify-between bg-surface-sunken/90 backdrop-blur-sm machined-edge">
        <div className="flex items-center gap-2.5">
          <div 
            className="w-8 h-8 rounded-lg flex items-center justify-center shadow-sm"
            style={{ backgroundColor: `${meta.color}20`, border: `1px solid ${meta.color}60`, color: meta.color }}
          >
            <Network className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-primary">
                {meta.label}
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                  edge.status === 'compromised'
                    ? 'bg-callout-success-bg text-callout-success-fg border-callout-success-border'
                    : 'bg-callout-warn-bg text-callout-warn-fg border-callout-warn-border'
                }`}
              >
                {edge.status === 'compromised' ? 'Active / Established' : 'Potential Vector'}
              </span>
            </div>
            <p className="text-xs text-tertiary">
              {meta.description}
            </p>
          </div>
        </div>

        <button aria-label="Close inspector"
          onClick={handleClose}
          className="p-1.5 rounded-lg text-tertiary hover:text-primary hover:bg-surface-sunken transition-colors active:scale-[0.97] cursor-pointer"
          title="Close Inspector (Esc)"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 text-xs">
        {/* Topology Route Visualizer */}
        <div className="p-3 rounded-xl bg-surface-sunken border border-subtle flex items-center justify-between gap-2 machined-edge">
          {/* Source Box */}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-tertiary mb-1 flex items-center gap-1">
              <span>Pivot Origin</span>
              {sourceMachine?.status === 'root' && (
                <span className="text-callout-success-fg font-semibold">Root</span>
              )}
            </div>
            <div className="font-semibold text-primary text-xs truncate">
              {sourceMachine?.name || edge.sourceId}
            </div>
            <div className="font-mono text-xs text-tertiary truncate tabular-nums">
              {srcIp}
            </div>
          </div>

          <div className="flex flex-col items-center px-1">
            <ArrowRight className="w-4 h-4 text-callout-info-fg" />
            <span className="text-xs font-mono text-callout-info-fg font-semibold mt-0.5 tabular-nums">
              {edge.port ? `:${edge.port}` : meta.defaultPort ? `:${meta.defaultPort}` : ''}
            </span>
          </div>

          {/* Target Box */}
          <div className="flex-1 min-w-0 text-right">
            <div className="text-xs font-semibold text-tertiary mb-1 flex items-center justify-end gap-1">
              <span>Target Machine</span>
            </div>
            <div className="font-semibold text-primary text-xs truncate">
              {targetMachine?.name || edge.targetId}
            </div>
            <div className="font-mono text-xs text-tertiary truncate tabular-nums">
              {tgtIp}
            </div>
          </div>
        </div>

        {/* Vector Configuration Controls */}
        <div className="space-y-3">
          <div>
            <label htmlFor={`${uid}-305`} className="block text-xs font-semibold text-secondary mb-1">
              Pivot / Vector Protocol
            </label>
            <select id={`${uid}-305`}
              value={edge.type}
              onChange={(e) => handleTypeChange(e.target.value as AttackEdgeType)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-strong text-primary text-xs font-semibold focus:outline-none focus:border-accent"
            >
              {ATTACK_EDGE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ATTACK_EDGE_META[t].label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor={`${uid}-323`} className="block text-xs font-semibold text-secondary mb-1">
                Port / Listener Hop
              </label>
              <input id={`${uid}-323`}
                type="text"
                value={customPort}
                onChange={(e) => setCustomPort(e.target.value)}
                onBlur={handlePortBlur}
                placeholder={meta.defaultPort ? String(meta.defaultPort) : '1080'}
                className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-strong text-primary text-xs font-mono tabular-nums focus:outline-none focus:border-accent"
              />
            </div>

            <div>
              <div className="block text-xs font-semibold text-secondary mb-1">
                Link Status
              </div>
              <button
                type="button"
                onClick={handleStatusToggle}
                className={`w-full py-1.5 px-2 rounded-lg font-semibold text-xs border transition-colors flex items-center justify-center gap-1.5 active:scale-[0.97] cursor-pointer ${
                  edge.status === 'compromised'
                    ? 'bg-callout-success-bg border-callout-success-border text-callout-success-fg'
                    : 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg'
                }`}
              >
                <span>{edge.status === 'compromised' ? 'Established' : 'Potential'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Terminal Command Generator */}
        <div className="space-y-3 pt-1 border-t border-subtle">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-primary flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-callout-info-fg" />
              <span>Generated Terminal Commands</span>
            </span>
            <div className="text-xs text-tertiary">
              LHOST: <strong className="font-mono text-accent tabular-nums">{globalVars.lhost}</strong>
            </div>
          </div>

          {/* Listener / Server Command */}
          {commands.listenerCommand && (
            <div className="p-2.5 rounded-lg bg-surface-sunken border border-subtle space-y-1.5 machined-edge">
              <div className="flex items-center justify-between text-xs text-tertiary">
                <span className="font-semibold text-callout-info-fg">
                  1. Start here
                </span>
                <button
                  onClick={() => handleCopy(commands.listenerCommand, 'listener')}
                  className="px-2 py-0.5 rounded bg-surface-elevated hover:bg-accent hover:text-on-accent text-secondary text-xs font-semibold transition-colors flex items-center gap-1 active:scale-[0.97] cursor-pointer"
                >
                  {copiedKey === 'listener' ? <Check className="w-3 h-3 text-callout-success-fg" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'listener' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-xs font-mono text-callout-success-fg overflow-x-auto whitespace-pre-wrap select-text">
                <span className="sr-only">{commands.listenerCommand}</span>
                <span aria-hidden="true">
                  <SyntaxHighlightedCommand command={commands.listenerCommand} />
                </span>
              </div>
            </div>
          )}

          {/* Client / Agent Command */}
          {commands.clientCommand && (
            <div className="p-2.5 rounded-lg bg-surface-sunken border border-subtle space-y-1.5 machined-edge">
              <div className="flex items-center justify-between text-xs text-tertiary">
                <span className="font-semibold text-callout-tip-fg">
                  2. Next step
                </span>
                <button
                  onClick={() => handleCopy(commands.clientCommand, 'client')}
                  className="px-2 py-0.5 rounded bg-surface-elevated hover:bg-callout-tip-fg hover:text-primary text-secondary text-xs font-semibold transition-colors flex items-center gap-1 active:scale-[0.97] cursor-pointer"
                >
                  {copiedKey === 'client' ? <Check className="w-3 h-3 text-callout-success-fg" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'client' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-xs font-mono text-callout-tip-fg overflow-x-auto whitespace-pre-wrap select-text">
                <span className="sr-only">{commands.clientCommand}</span>
                <span aria-hidden="true">
                  {commands.clientCommand.startsWith('#') ? (
                    <span className="text-tertiary">
                      {commands.clientCommand}
                    </span>
                  ) : (
                    <SyntaxHighlightedCommand command={commands.clientCommand} />
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Proxychains Configuration */}
          {commands.proxychainsSnippet && (
            <div className="p-2.5 rounded-lg bg-surface-sunken border border-subtle space-y-1.5 machined-edge">
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-semibold text-callout-warn-fg font-sans">
                  3. Routing / proxy setup
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(commands.proxychainsSnippet, 'proxy')}
                  className="px-2 py-0.5 rounded bg-surface-elevated hover:bg-surface-hover text-secondary hover:text-primary text-xs font-semibold border border-subtle transition-colors flex items-center gap-1 active:scale-[0.97] cursor-pointer"
                >
                  {copiedKey === 'proxy' ? <Check className="w-3 h-3 text-callout-success-fg" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'proxy' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-xs font-mono text-callout-warn-fg overflow-x-auto whitespace-pre-wrap select-text">
                <span className="sr-only">{commands.proxychainsSnippet}</span>
                <span aria-hidden="true">
                  <SyntaxHighlightedCommand command={commands.proxychainsSnippet} />
                </span>
              </div>
            </div>
          )}

          {/* Verification Command */}
          {commands.verificationCommand && (
            <div className="p-2.5 rounded-lg bg-surface-sunken border border-subtle space-y-1.5 machined-edge">
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-semibold text-callout-info-fg font-sans">
                  4. Check it works
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(commands.verificationCommand, 'verify')}
                  className="px-2 py-0.5 rounded bg-surface-elevated hover:bg-surface-hover text-secondary hover:text-primary text-xs font-semibold border border-subtle transition-colors flex items-center gap-1 active:scale-[0.97] cursor-pointer"
                >
                  {copiedKey === 'verify' ? <Check className="w-3 h-3 text-callout-success-fg" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'verify' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-xs font-mono text-callout-info-fg overflow-x-auto whitespace-pre-wrap select-text">
                <SyntaxHighlightedCommand command={commands.verificationCommand} />
              </div>
            </div>
          )}
        </div>

        {/* Operator Notes */}
        <div>
          <label htmlFor={`${uid}-471`} className="block text-xs font-semibold text-secondary mb-1 font-sans">
            Pivot Notes & Credentials
          </label>
          <textarea id={`${uid}-471`}
            rows={2}
            value={edgeNotes}
            onChange={(e) => handleNotesChange(e.target.value)}
            onBlur={flushNotes}
            placeholder="Add operational notes (e.g. ssh user/pass, pivoting interface, subnet notes)..."
            className="w-full p-2 rounded-lg bg-surface-card border border-subtle text-primary text-xs focus:outline-none focus:border-accent resize-none"
          />
        </div>
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-subtle bg-surface-card/60 flex items-center justify-between gap-2 machined-edge">
        <button
          type="button"
          onClick={handleDelete}
          className="px-3 py-1.5 rounded-lg text-callout-danger-fg hover:bg-callout-danger-bg border border-callout-danger-border text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Vector</span>
        </button>

        <button
          type="button"
          onClick={handleCopyMermaid}
          className="px-3 py-1.5 rounded-lg bg-surface-card hover:bg-surface-hover border border-subtle text-secondary text-xs font-semibold transition-colors flex items-center gap-1.5 active:scale-[0.97] cursor-pointer"
        >
          {copiedKey === 'mermaid' ? <Check className="w-3.5 h-3.5 text-callout-success-fg" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedKey === 'mermaid' ? 'Copied' : 'Copy Mermaid'}</span>
        </button>

        <button
          type="button"
          onClick={handleClose}
          className="px-4 py-1.5 rounded-lg bg-surface-card hover:bg-surface-hover border border-subtle text-primary text-xs font-semibold transition-colors active:scale-[0.97] cursor-pointer"
        >
          Done
        </button>
      </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
