import React, { useState } from 'react';
import { useCtfStore } from '../../store/useCtfStore';
import { useTargetIpField } from '../../hooks/useTargetIpField';

const inputBase =
  'h-11 w-full min-w-0 rounded-lg border border-subtle bg-surface-sunken px-2.5 font-mono text-xs tabular-nums text-primary transition-colors placeholder:text-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-8';

interface YourDetailsCardProps {
  /** data-tour value for the card (first-visit guides). */
  tourAnchor: string;
  /** Heading level of the card title; h2 on pages whose title is the only h1. */
  headingLevel?: 'h2' | 'h3';
}

/**
 * LHOST / LPORT / TARGET fields backed by the active engagement context, shared by the Snippets
 * page and the Reverse shells page so a value typed on one shows on the other.
 */
export const YourDetailsCard: React.FC<YourDetailsCardProps> = ({ tourAnchor, headingLevel: Heading = 'h3' }) => {
  const globalVars = useCtfStore((s) => s.globalVars);
  const activeTargetId = useCtfStore((s) => s.activeTargetId);
  const setGlobalVars = useCtfStore((s) => s.setGlobalVars);
  const { displayIp, commit: commitTargetIp } = useTargetIpField();
  const [targetDraft, setTargetDraft] = useState<string | null>(null);
  const targetValue = targetDraft ?? displayIp;
  const flushTarget = () => {
    if (targetDraft === null) return;
    commitTargetIp(targetDraft);
    setTargetDraft(null);
  };
  const summaryTarget = targetValue || (activeTargetId ? '' : globalVars.targetIp);
  const allFilled = [globalVars.lhost, globalVars.lport, summaryTarget].every((v) => (v ?? '').trim() !== '');
  // Starts collapsed only when everything is already filled; once open it stays open until "Done",
  // so clearing a field while editing never collapses the card under the cursor.
  const [expanded, setExpanded] = useState(() => !allFilled);

  if (!expanded) {
    return (
      <div
        data-tour={tourAnchor}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-subtle bg-surface-card px-4 py-2.5"
      >
        <Heading className="text-sm font-semibold text-primary">Your details</Heading>
        <dl className="m-0 flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-primary">
          <div className="flex items-center gap-1.5">
            <dt className="font-sans text-muted">LHOST</dt>
            <dd className="m-0 truncate">{globalVars.lhost}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="font-sans text-muted">LPORT</dt>
            <dd className="m-0 truncate">{globalVars.lport}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="font-sans text-muted">TARGET</dt>
            <dd className="m-0 truncate">{summaryTarget || 'IP not set'}</dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex h-8 items-center rounded-lg border border-subtle bg-surface-sunken px-3 text-xs font-medium text-secondary transition-colors hover:text-primary cursor-pointer [@media(pointer:coarse)]:h-11"
        >
          Edit
        </button>
      </div>
    );
  }

  return (
    <div data-tour={tourAnchor} className="rounded-xl border border-subtle bg-surface-card p-4">
      <Heading className="text-sm font-semibold text-primary">Your details</Heading>
      <p className="mb-3 mt-0.5 text-xs text-secondary">
        LHOST is your own machine&apos;s IP address, LPORT is the port you listen on, and target is the machine you attack.
        Every command and payload uses them.
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem_minmax(0,1fr)] items-end gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
        <label className="flex flex-col gap-1 text-xs text-muted sm:flex-row sm:items-center sm:gap-2" htmlFor="cheatsheet-lhost-input">
          <span>LHOST</span>
          <input
            type="text"
            id="cheatsheet-lhost-input"
            name="cheatsheet-lhost"
            aria-label="Attacker Host LHOST"
            value={globalVars.lhost}
            onChange={(e) => setGlobalVars({ lhost: e.target.value })}
            className={`${inputBase} sm:w-32`}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-muted sm:flex-row sm:items-center sm:gap-2" htmlFor="cheatsheet-lport-input">
          <span>LPORT</span>
          <input
            type="text"
            id="cheatsheet-lport-input"
            name="cheatsheet-lport"
            aria-label="Attacker Port LPORT"
            value={globalVars.lport}
            onChange={(e) => setGlobalVars({ lport: e.target.value })}
            className={`${inputBase} sm:w-20`}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-muted sm:flex-row sm:items-center sm:gap-2" htmlFor="cheatsheet-target-input">
          <span>TARGET</span>
          <input
            type="text"
            id="cheatsheet-target-input"
            name="cheatsheet-target"
            aria-label="Target IP Address"
            value={targetValue}
            onChange={(e) => setTargetDraft(e.target.value)}
            onBlur={flushTarget}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            placeholder="10.10.10.X"
            className={`${inputBase} sm:w-32`}
          />
        </label>

        {allFilled && (
          <button
            type="button"
            onClick={() => {
              flushTarget();
              setExpanded(false);
            }}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-subtle bg-surface-sunken px-3 text-xs font-medium text-secondary transition-colors hover:text-primary cursor-pointer sm:h-8"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
};
