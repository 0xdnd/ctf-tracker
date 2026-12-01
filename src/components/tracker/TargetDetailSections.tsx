import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode,
  Flag,
  Lock,
  Tag,
} from 'lucide-react';
import { GlobalVariables, Machine, PipelineStatus } from '../../types';
import { useCtfStore } from '../../store/useCtfStore';
import {
  formatSeconds,
  playCyberSound,
  safeCopyToClipboard,
  sanitizeExternalUrl,
  triggerRootCelebration,
} from '../../utils/helpers';
import { entersRootStage } from '../../utils/pipeline';
import { communityLink, ownWriteupHref, resolveHubRootWriteupHref } from '../../utils/machineLinks';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import { QuickNotesField } from './QuickNotesField';
import { InlineTimerEditor } from '../common/InlineTimerEditor';

export type TargetSurfaceVariant = 'drawer' | 'page';

export function applyMachineStatusChange(
  machine: Pick<Machine, 'id' | 'status'>,
  newStatus: PipelineStatus,
  updateMachineStatus: (id: string, status: PipelineStatus) => void,
  soundEnabled: boolean,
): void {
  const prevStatus = machine.status;
  updateMachineStatus(machine.id, newStatus);
  if (newStatus === 'root' || newStatus === 'completed') {
    if (entersRootStage(prevStatus, newStatus)) triggerRootCelebration();
    if (soundEnabled) playCyberSound('root');
  } else if (soundEnabled) {
    playCyberSound('toggle');
  }
}

export function resolveTargetExternalLinks(machine: Machine) {
  const roomUrl = sanitizeExternalUrl(machine.roomUrl);
  const ownHref = ownWriteupHref(machine);
  // A writeupUrl that is actually an external hub root (not a page for this target) resolves to
  // our own machine page when one exists, or shows no writeup link at all — never a guessed URL.
  const hubRootWriteup = resolveHubRootWriteupHref(machine);
  const community =
    hubRootWriteup !== undefined
      ? hubRootWriteup
        ? { href: hubRootWriteup, label: 'Writeup' }
        : null
      : communityLink(machine);
  return { roomUrl, ownHref, community };
}

export const TargetSessionTimerDisplay: React.FC<{
  machineId: string;
  fallbackSeconds: number;
  isActiveTarget: boolean;
  className: string;
  as?: 'div' | 'span';
  testId?: string;
}> = React.memo(({ machineId, fallbackSeconds, isActiveTarget, className, as = 'span', testId }) => {
  const activeTimerSeconds = useCtfStore((s) => (s.activeTargetId === machineId ? s.activeTimerSeconds : 0));
  const formatted = formatSeconds(isActiveTarget ? activeTimerSeconds : fallbackSeconds);
  const TagEl = as;
  return (
    <TagEl className={className} data-testid={testId}>
      {formatted}
    </TagEl>
  );
});

export const TargetActiveLockout: React.FC<{
  machine: Machine;
  variant: TargetSurfaceVariant;
  actions?: React.ReactNode;
}> = ({ machine, variant, actions }) => {
  const isActiveTarget = useCtfStore((s) => s.activeTargetId === machine.id);
  const roomUrl = sanitizeExternalUrl(machine.roomUrl);
  const isDrawer = variant === 'drawer';
  const Heading = isDrawer ? 'h3' : 'h2';

  return (
    <div
      className={
        isDrawer
          ? 'flex-1 overflow-y-auto p-6 sm:p-12 flex flex-col items-center justify-center text-center space-y-5'
          : 'rounded-2xl border border-subtle bg-surface-card p-6 sm:p-10 text-center space-y-6 max-w-2xl mx-auto my-8'
      }
    >
      <div className="w-12 h-12 rounded-xl bg-callout-warn-bg border border-callout-warn-border flex items-center justify-center mx-auto text-callout-warn-fg shadow-sm">
        <Lock className="w-6 h-6" />
      </div>
      <div className="space-y-1">
        <Heading className="text-xl font-semibold text-primary">{machine.name}</Heading>
        <p className="text-xs font-mono uppercase tracking-wider text-muted">Active Seasonal Target · Name Only</p>
      </div>
      {isDrawer && (
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-surface-sunken px-3 py-1.5">
          <TargetSessionTimerDisplay
            machineId={machine.id}
            fallbackSeconds={machine.timeSpentSeconds}
            isActiveTarget={isActiveTarget}
            className="font-mono tabular-nums text-sm font-semibold text-primary"
          />
          <InlineTimerEditor machineId={machine.id} showReset />
        </div>
      )}
      <p className="text-sm text-secondary leading-relaxed max-w-lg mx-auto">
        In strict compliance with <strong>Hack The Box Terms of Service (AUP §8.2)</strong>, active machines are restricted to name only. Reconnaissance data, open ports, flags, attack vectors, hints, and notes are prohibited until retirement. You can safely track your practice sessions and elapsed time with 100% peace of mind and zero risk to your HTB account.
      </p>
      {(actions || roomUrl) && (
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          {actions}
          {roomUrl && (
            <a
              href={roomUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-subtle text-primary font-medium text-xs transition-colors"
            >
              <span>Play on Hack The Box</span>
              <ExternalLink className="w-3.5 h-3.5 text-muted" />
            </a>
          )}
        </div>
      )}
    </div>
  );
};

export const TargetFlagsVault: React.FC<{
  machine: Machine;
  isUserPwned: boolean;
  isRootPwned: boolean;
  soundEnabled: boolean;
  updateMachine: (id: string, patch: Partial<Machine>) => void;
  variant: TargetSurfaceVariant;
}> = ({ machine, isUserPwned, isRootPwned, soundEnabled, updateMachine, variant }) => {
  const [revealed, setRevealed] = useState<{ user: boolean; root: boolean }>({ user: false, root: false });
  const [copiedFlag, setCopiedFlag] = useState<'user' | 'root' | null>(null);

  const handleCopy = (text: string, type: 'user' | 'root') => {
    if (!text) return;
    void safeCopyToClipboard(text);
    setCopiedFlag(type);
    setTimeout(() => setCopiedFlag((prev) => (prev === type ? null : prev)), 2000);
    if (soundEnabled) playCyberSound('copy');
  };

  const handleFlagChange = (type: 'user' | 'root', val: string) => {
    const trimmed = val.trim();
    if (type === 'user') {
      const keepTimestamp = trimmed || machine.status === 'foothold' || machine.status === 'root' || machine.status === 'completed';
      updateMachine(machine.id, {
        userFlag: val,
        ...(trimmed && !machine.userPwnedAt ? { userPwnedAt: new Date().toISOString() } : {}),
        ...(!keepTimestamp ? { userPwnedAt: undefined } : {}),
      });
    } else {
      const keepTimestamp = trimmed || machine.status === 'root' || machine.status === 'completed';
      updateMachine(machine.id, {
        rootFlag: val,
        ...(trimmed && !machine.rootPwnedAt ? { rootPwnedAt: new Date().toISOString() } : {}),
        ...(!keepTimestamp ? { rootPwnedAt: undefined } : {}),
      });
    }
  };

  const isDrawer = variant === 'drawer';
  const idPrefix = isDrawer ? 'machine' : 'target';
  const rows = [
    { type: 'user' as const, label: 'User flag', doneLabel: 'Pwned', isDone: isUserPwned, value: machine.userFlag || '', tone: 'text-accent' },
    { type: 'root' as const, label: 'Root / system flag', doneLabel: 'Rooted', isDone: isRootPwned, value: machine.rootFlag || '', tone: 'text-callout-success-fg' },
  ];

  return (
    <section
      aria-labelledby={isDrawer ? undefined : 'target-flags-heading'}
      className={isDrawer ? 'rounded-lg p-4 bg-surface-card border border-subtle surface-card-depth machined-edge space-y-3' : undefined}
    >
      {isDrawer ? (
        <div className="text-xs font-sans font-semibold text-secondary flex items-center gap-1.5">
          <Flag className="w-3.5 h-3.5 text-callout-warn-fg" /> Flags vault (masked &amp; copyable)
        </div>
      ) : (
        <h2 id="target-flags-heading" className="mb-2 text-sm font-semibold text-primary">
          Flags
        </h2>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {rows.map(({ type, label, doneLabel, isDone, value, tone }) => {
          const shown = revealed[type];
          const isCopied = copiedFlag === type;
          return (
            <div
              key={type}
              className={isDrawer ? 'p-3 rounded-md border border-subtle bg-surface-sunken/50 space-y-2 machined-edge' : 'space-y-1.5'}
            >
              <div className="flex items-center justify-between text-xs">
                <span className={isDrawer ? `${tone} font-semibold flex items-center gap-1 font-sans` : 'font-medium text-secondary'}>
                  {isDrawer && <Flag className="w-3 h-3" />} {label}
                </span>
                {isDone && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-callout-success-fg">
                    <Check className="h-3 w-3" aria-hidden="true" /> {doneLabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id={`${idPrefix}-${type}-flag-${machine.id}`}
                  name={`${idPrefix}-${type}-flag`}
                  aria-label={`Enter ${type} flag`}
                  type={shown ? 'text' : 'password'}
                  maxLength={256}
                  value={value}
                  onChange={(e) => handleFlagChange(type, e.target.value)}
                  placeholder={`Enter ${type} flag...`}
                  className="h-9 sm:h-8 min-w-0 flex-1 rounded-lg border border-subtle bg-surface-sunken px-3 font-mono tabular-nums text-xs text-primary transition-colors placeholder:text-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setRevealed((prev) => ({ ...prev, [type]: !prev[type] }))}
                  title={shown ? 'Hide Flag' : 'Show Flag'}
                  aria-label={shown ? `Hide ${type} flag` : `Show ${type} flag`}
                  className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-subtle bg-surface-card text-muted hover:text-primary transition-colors active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                >
                  {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(value, type)}
                  title={`Copy ${type === 'user' ? 'User' : 'Root'} Flag`}
                  aria-label={isCopied ? `Copied ${type} flag` : `Copy ${type} flag`}
                  className={`inline-flex h-9 sm:h-8 min-w-9 sm:min-w-8 px-2 items-center justify-center gap-1 rounded-lg border transition-colors active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 ${
                    isCopied
                      ? 'border-callout-success-border bg-callout-success-bg text-callout-success-fg font-semibold'
                      : 'border-subtle bg-surface-card text-muted hover:text-primary'
                  }`}
                >
                  {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const TargetFieldNotesSection: React.FC<{
  machine: Machine;
  globalVars: GlobalVariables;
  soundEnabled: boolean;
  updateMachine: (id: string, patch: Partial<Machine>) => void;
  variant: TargetSurfaceVariant;
}> = ({ machine, globalVars, soundEnabled, updateMachine, variant }) => {
  const isDrawer = variant === 'drawer';
  const targetIp = resolveMachineTargetIp(machine, globalVars.targetIp);

  return (
    <section
      aria-labelledby={isDrawer ? undefined : 'target-notes-heading'}
      className={isDrawer ? 'rounded-lg p-4 bg-surface-card border border-subtle surface-card-depth machined-edge space-y-3' : 'space-y-2'}
    >
      {isDrawer ? (
        <div className="flex items-center justify-between text-xs font-sans font-semibold text-secondary">
          <span className="flex items-center gap-1.5 text-callout-tip-fg">
            <FileCode className="w-3.5 h-3.5" /> Target field notes &amp; loot
          </span>
          <span className="text-xs text-muted font-normal font-sans">Auto-saved to target dossier</span>
        </div>
      ) : (
        <h2 id="target-notes-heading" className="text-sm font-semibold text-primary">
          Field notes
        </h2>
      )}
      <QuickNotesField
        id={isDrawer ? `machine-field-notes-${machine.id}` : 'target-detail-field-notes'}
        name={isDrawer ? 'machine-field-notes' : 'target-detail-field-notes'}
        aria-label={isDrawer ? 'Target Field Notes' : 'Tactical field notes'}
        value={machine.quickNotes || ''}
        onChange={(quickNotes) => updateMachine(machine.id, { quickNotes })}
        globalVars={globalVars}
        soundEnabled={soundEnabled}
        targetIp={targetIp}
        previewClassName={isDrawer ? undefined : 'rounded-xl'}
        placeholder="Record tactical field notes, credentials, and pivot paths (supports Markdown and [[wikilinks]]). Stored strictly offline in your browser."
        rows={4}
        className={
          isDrawer
            ? 'w-full p-3 rounded-md border border-subtle bg-surface-sunken text-primary placeholder:text-tertiary text-xs font-sans leading-relaxed focus:outline-none focus:border-accent selection:bg-accent/20 resize-y shadow-xs'
            : 'w-full resize-none rounded-xl border border-subtle bg-surface-sunken p-3 text-sm text-primary transition-colors placeholder:text-muted focus:border-accent focus:outline-none'
        }
      />
    </section>
  );
};

export const TargetHintSection: React.FC<{
  machine: Machine;
  variant: TargetSurfaceVariant;
}> = ({ machine, variant }) => {
  const [showHint, setShowHint] = useState(false);
  const isDrawer = variant === 'drawer';

  if (isDrawer && machine.isActive) {
    return (
      <div className="p-3 rounded-lg border border-callout-warn-border bg-callout-warn-bg text-callout-warn-fg flex items-center gap-2">
        <Lock className="w-4 h-4 text-callout-warn-fg flex-shrink-0" />
        <span className="text-xs">
          Active Lab: Intel hints, walkthroughs, and spoilers are strictly prohibited by Hack The Box Terms of Service (AUP §8.2).
        </span>
      </div>
    );
  }
  if (isDrawer && !machine.hint) return null;

  return (
    <section
      aria-labelledby={isDrawer ? undefined : 'target-hint-heading'}
      className={isDrawer ? 'p-3 rounded-lg border border-subtle bg-surface-sunken' : undefined}
    >
      <div className={isDrawer ? 'flex items-center justify-between mb-1' : 'mb-2 flex items-center justify-between gap-3'}>
        {isDrawer ? (
          <span className="text-xs text-callout-warn-fg font-semibold flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-callout-warn-fg" /> Hint (spoiler masked)
          </span>
        ) : (
          <h2 id="target-hint-heading" className="text-sm font-semibold text-primary">
            Hint
          </h2>
        )}
        <button
          type="button"
          onClick={() => setShowHint((v) => !v)}
          className="text-xs font-medium text-callout-info-fg hover:underline inline-flex items-center gap-1 min-h-6 cursor-pointer"
        >
          {isDrawer && (showHint ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />)}
          <span>{showHint ? 'Hide Hint' : 'Reveal Hint'}</span>
        </button>
      </div>
      <div
        role="presentation"
        onClick={() => setShowHint((v) => !v)}
        title="Click to toggle hint spoiler"
        className={`rounded-lg border px-3 py-2 cursor-pointer transition-colors ${isDrawer ? 'text-xs' : 'text-sm'} ${
          showHint
            ? 'border-callout-warn-border bg-callout-warn-bg text-primary'
            : 'select-none border-subtle bg-surface-hover/50 text-transparent blur-[4px] filter'
        }`}
      >
        {machine.hint || 'No specific hints recorded for this target.'}
      </div>
    </section>
  );
};

export const TargetTagsSection: React.FC<{
  machine: Machine;
  updateMachine: (id: string, patch: Partial<Machine>) => void;
  variant: TargetSurfaceVariant;
}> = ({ machine, updateMachine, variant }) => {
  const [newTagInput, setNewTagInput] = useState('');
  const isDrawer = variant === 'drawer';

  const handleAddTag = () => {
    const clean = newTagInput.trim();
    if (!clean) return;
    if (!machine.tags.includes(clean)) {
      updateMachine(machine.id, { tags: [...machine.tags, clean] });
    }
    setNewTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    updateMachine(machine.id, { tags: machine.tags.filter((t) => t !== tagToRemove) });
  };

  return (
    <section aria-labelledby={isDrawer ? undefined : 'target-tags-heading'} className="space-y-2">
      {isDrawer ? (
        <div className="text-xs font-semibold text-tertiary flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-callout-info-fg" /> Attack vectors &amp; tags
        </div>
      ) : (
        <h2 id="target-tags-heading" className="text-sm font-semibold text-primary">
          Attack vectors &amp; tags
        </h2>
      )}
      {machine.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {machine.tags.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 rounded-md border border-subtle bg-surface-sunken px-2 py-0.5 text-xs text-secondary"
            >
              <span>{t}</span>
              <button
                type="button"
                aria-label={`Remove tag ${t}`}
                onClick={() => handleRemoveTag(t)}
                className="text-muted transition-colors hover:text-callout-danger-fg cursor-pointer px-0.5"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className={`flex items-center gap-2 ${isDrawer ? '' : 'max-w-sm'}`}>
        <input
          id={isDrawer ? 'machine-new-tag-input' : 'target-detail-new-tag-input'}
          name={isDrawer ? 'machine-new-tag' : 'target-detail-new-tag'}
          aria-label={isDrawer ? 'Add new attack vector tag' : 'Add vector tag'}
          type="text"
          value={newTagInput}
          onChange={(e) => setNewTagInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddTag();
            }
          }}
          placeholder="Add tag (e.g. SSRF, Kerberoast)..."
          className="h-9 sm:h-8 min-w-0 flex-1 rounded-lg border border-strong bg-surface-sunken px-3 text-xs text-primary transition-colors placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAddTag}
          className="h-9 sm:h-8 px-3.5 rounded-lg bg-surface-sunken hover:bg-surface-hover border border-strong hover:border-accent text-primary text-xs font-medium active:scale-[0.98] transition-colors cursor-pointer [@media(pointer:coarse)]:h-11"
        >
          Add
        </button>
      </div>
    </section>
  );
};
