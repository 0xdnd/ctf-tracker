import React, { useState, useMemo } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Flame,
  HelpCircle,
  ShieldAlert,
  Terminal,
  Zap,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore } from '../../store/useCtfStore';
import { playCyberSound, triggerRootCelebration, safeCopyToClipboard } from '../../utils/helpers';
import { extractCandidateNames, matchCandidateNamesToCatalog } from '../../utils/bulkPwnImporter';
import { CATALOG_TOTAL } from '../../data/catalogStats';
import type { PipelineStatus } from '../../types';

export const BulkPwnImportTab: React.FC = () => {
  const { machines, soundEnabled, batchUpdateMachineStatus } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      soundEnabled: s.soundEnabled,
      batchUpdateMachineStatus: s.batchUpdateMachineStatus,
    })),
  );

  const [bulkInputText, setBulkInputText] = useState('');
  const [targetStatus, setTargetStatus] = useState<PipelineStatus>('completed');
  const [bulkApplied, setBulkApplied] = useState(false);
  const [showExportGuide, setShowExportGuide] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState<'htb' | 'thm' | null>(null);

  const candidates = useMemo(() => extractCandidateNames(bulkInputText), [bulkInputText]);
  const parseResult = useMemo(() => matchCandidateNamesToCatalog(candidates, machines), [candidates, machines]);

  const handleCopyHtbSnippet = async () => {
    const code = `copy(Array.from(document.querySelectorAll('a[href*="/machines/"]')).map(e => e.innerText.trim()).filter(n => n.length > 2 && !n.includes('\\n')).filter((v, i, a) => a.indexOf(v) === i).join('\\n')); console.log('Copied HTB machines to clipboard!');`;
    await safeCopyToClipboard(code);
    setCopiedSnippet('htb');
    setTimeout(() => setCopiedSnippet(null), 2000);
    if (soundEnabled) playCyberSound('copy');
  };

  const handleCopyThmSnippet = async () => {
    const code = `copy(Array.from(document.querySelectorAll('div, a, span')).map(e => e.innerText.trim()).filter(t => t.length > 2 && t.length < 30 && !t.includes('\\n')).filter((v, i, a) => a.indexOf(v) === i).join('\\n')); console.log('Copied THM rooms to clipboard!');`;
    await safeCopyToClipboard(code);
    setCopiedSnippet('thm');
    setTimeout(() => setCopiedSnippet(null), 2000);
    if (soundEnabled) playCyberSound('copy');
  };

  const handleApplyBulkSolves = () => {
    if (parseResult.newSolves.length === 0) return;

    const updates = parseResult.newSolves.map((m) => ({
      machineId: m.machineId,
      status: targetStatus,
    }));

    batchUpdateMachineStatus(updates);
    triggerRootCelebration();
    if (soundEnabled) playCyberSound('root');

    setBulkApplied(true);
    setTimeout(() => {
      setBulkApplied(false);
      setBulkInputText('');
    }, 2500);
  };

  const handleSamplePwns = () => {
    setBulkInputText('Lame, Forest, Sauna, Shocker, Blue, Jerry, Legacy, Devel');
    if (soundEnabled) playCyberSound('click');
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl border border-subtle bg-surface-sunken space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <Flame className="w-4 h-4 text-muted" />
            <span>Import solved machines</span>
          </div>
          <button
            onClick={handleSamplePwns}
            className="px-2 py-1 max-sm:py-2.5 rounded bg-surface-card hover:bg-surface-hover border border-subtle text-xs text-secondary transition-colors"
          >
            Load sample
          </button>
        </div>
        <p className="text-muted text-[11px] leading-relaxed">
          Paste a list of machines you have already solved on <strong>Hack The Box</strong> or{' '}
          <strong>TryHackMe</strong> (comma separated, line-by-line, or exported CSV). ZeroBox matches them against
          the {CATALOG_TOTAL}-target catalog and marks them solved.
        </p>
      </div>

      {/* Collapsible Help Accordion: How to grab solves from HTB / THM */}
      <div className="rounded-xl border border-subtle bg-surface-card overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setShowExportGuide(!showExportGuide)}
          className="w-full flex items-center justify-between p-2.5 px-3.5 hover:bg-surface-card transition-colors text-left"
        >
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-muted" />
            <span className="font-medium text-primary text-xs">How to export your solves from HTB or THM</span>
          </div>
          {showExportGuide ? (
            <ChevronUp className="w-4 h-4 text-muted" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted" />
          )}
        </button>

        {showExportGuide && (
          <div className="p-3.5 pt-0 space-y-3 border-t border-subtle bg-surface-base text-[11px]">
            <div className="space-y-1">
              <div className="font-medium text-primary flex items-center gap-1">
                <span>1. Simple way: highlight and copy</span>
              </div>
              <p className="text-muted leading-relaxed">
                • <strong className="text-primary">Hack The Box:</strong> Go to <em>Profile → Activity</em> (or{' '}
                <em>Labs → Machines → State: Owned</em>), select the machine names with your cursor, copy, and paste
                below.
                <br />• <strong className="text-primary">TryHackMe:</strong> Open{' '}
                <em>tryhackme.com/p/YOUR_USERNAME</em>, scroll to <em>Rooms Completed</em>, highlight the text, and
                paste below.
              </p>
            </div>

            <div className="space-y-2">
              <div className="font-medium text-primary flex items-center gap-1">
                <Terminal className="w-3.5 h-3.5" />
                <span>2. One-liner in the DevTools console</span>
              </div>
              <p className="text-muted">
                Press{' '}
                <kbd className="px-1 py-0.5 rounded bg-surface-card border border-subtle text-primary text-[11px]">
                  F12
                </kbd>{' '}
                on HTB or THM, click <strong>Console</strong>, and paste one of these snippets. It will copy all your
                solved machines directly to your clipboard:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="p-2.5 rounded-lg bg-surface-card border border-subtle space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-secondary font-medium text-xs">Hack The Box snippet</span>
                    <button
                      type="button"
                      onClick={handleCopyHtbSnippet}
                      className="px-2 py-0.5 rounded bg-surface-card border border-subtle hover:border-strong text-muted hover:text-primary text-[11px] flex items-center gap-1 transition-colors"
                    >
                      {copiedSnippet === 'htb' ? (
                        <Check className="w-3 h-3 text-callout-success-fg" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedSnippet === 'htb' ? 'Copied' : 'Copy script'}</span>
                    </button>
                  </div>
                  <pre className="text-[11px] font-mono text-on-inverse-muted overflow-x-auto p-1.5 rounded bg-surface-inverse border border-inverse whitespace-pre-wrap break-all">
                    {`copy(Array.from(document.querySelectorAll('a[href*="/machines/"]')).map(e=>e.innerText.trim()).filter(n=>n.length>2&&!n.includes('\\n')).filter((v,i,a)=>a.indexOf(v)===i).join('\\n'))`}
                  </pre>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-card border border-subtle space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-secondary font-medium text-xs">TryHackMe snippet</span>
                    <button
                      type="button"
                      onClick={handleCopyThmSnippet}
                      className="px-2 py-0.5 rounded bg-surface-card border border-subtle hover:border-strong text-muted hover:text-primary text-[11px] flex items-center gap-1 transition-colors"
                    >
                      {copiedSnippet === 'thm' ? (
                        <Check className="w-3 h-3 text-callout-success-fg" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedSnippet === 'thm' ? 'Copied' : 'Copy script'}</span>
                    </button>
                  </div>
                  <pre className="text-[11px] font-mono text-on-inverse-muted overflow-x-auto p-1.5 rounded bg-surface-inverse border border-inverse whitespace-pre-wrap break-all">
                    {`copy(Array.from(document.querySelectorAll('div, a, span')).map(e=>e.innerText.trim()).filter(t=>t.length>2&&t.length<30&&!t.includes('\\n')).filter((v,i,a)=>a.indexOf(v)===i).join('\\n'))`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Target Status Selector */}
      <div data-tour="bulk-status" className="flex items-center gap-3 bg-surface-card p-2.5 rounded-xl border border-subtle">
        <span className="text-muted text-xs font-medium">Apply as</span>
        <label className="flex items-center gap-1.5 cursor-pointer text-xs">
          <input
            id="bulk-status-completed"
            aria-label="Mark targets as Completed Rooted"
            type="radio"
            name="targetStatus"
            value="completed"
            checked={targetStatus === 'completed'}
            onChange={() => setTargetStatus('completed')}
            className="text-accent focus-visible:ring-2 focus-visible:ring-accent/50"
          />
          <span className={targetStatus === 'completed' ? 'text-primary font-medium' : 'text-muted'}>
            Completed (rooted)
          </span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer text-xs">
          <input
            id="bulk-status-foothold"
            aria-label="Mark targets as Foothold User Only"
            type="radio"
            name="targetStatus"
            value="foothold"
            checked={targetStatus === 'foothold'}
            onChange={() => setTargetStatus('foothold')}
            className="text-accent focus-visible:ring-2 focus-visible:ring-accent/50"
          />
          <span className={targetStatus === 'foothold' ? 'text-primary font-medium' : 'text-muted'}>
            Foothold (user only)
          </span>
        </label>
      </div>

      {/* Paste Text Area */}
      <div data-tour="bulk-input" className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-muted font-medium">Machine names or CSV</span>
          {candidates.length > 0 && (
            <span className="text-secondary font-medium">
              <span className="font-mono tabular-nums">{candidates.length}</span> candidate(s) detected
            </span>
          )}
        </div>
        <textarea
          id="bulk-import-machine-names"
          name="bulk-import-machine-names"
          aria-label="Paste machine names or CSV"
          rows={5}
          value={bulkInputText}
          onChange={(e) => setBulkInputText(e.target.value)}
          placeholder={'Paste names here, e.g.:\nLame\nForest\nSauna\nShocker\nBlue'}
          className="w-full p-3 rounded-xl bg-surface-card border border-subtle text-xs text-primary placeholder:text-muted focus:outline-none focus:border-accent resize-none font-mono"
        />
      </div>

      {/* Live Parsing Telemetry Cards */}
      {candidates.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-lg bg-surface-card border border-subtle text-center">
            <div className="text-base font-semibold text-primary font-mono tabular-nums">
              {parseResult.totalInputTokens}
            </div>
            <div className="text-[11px] text-muted">Detected</div>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-card border border-subtle text-center">
            <div className="text-base font-semibold text-primary font-mono tabular-nums">
              {parseResult.allMatches.length}
            </div>
            <div className="text-[11px] text-muted">Matched</div>
          </div>
          <div className="p-2.5 rounded-lg bg-accent-muted border border-accent/40 text-center">
            <div className="text-base font-semibold text-primary font-mono tabular-nums">
              {parseResult.newSolves.length}
            </div>
            <div className="text-[11px] text-secondary font-medium">New solves</div>
          </div>
          <div className="p-2.5 rounded-lg bg-surface-card border border-subtle text-center">
            <div className="text-base font-semibold text-muted font-mono tabular-nums">
              {parseResult.unmatched.length}
            </div>
            <div className="text-[11px] text-muted">Unmatched</div>
          </div>
        </div>
      )}

      {/* Matched Preview List */}
      {parseResult.allMatches.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted">
            Matched catalog targets ({parseResult.allMatches.length})
          </div>
          <div
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable region must be keyboard-focusable (WCAG 2.1.1)
            tabIndex={0}
            className="max-h-36 overflow-y-auto space-y-1 p-2 rounded-lg bg-surface-card border border-subtle text-[11px] scrollbar-thin focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {parseResult.allMatches.map((m) => {
              const isAlready = m.currentStatus === 'completed' || m.currentStatus === 'root';
              return (
                <div
                  key={m.machineId}
                  className="flex items-center justify-between p-1 px-2 rounded hover:bg-surface-card transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="px-1 rounded text-[11px] font-semibold bg-surface-sunken text-secondary border border-subtle">
                      {m.platform}
                    </span>
                    <span className="font-semibold text-primary">{m.machineName}</span>
                    <span className="text-[11px] text-muted">({m.difficulty})</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {isAlready ? (
                      <span className="text-muted">Already solved</span>
                    ) : (
                      <span className="text-primary font-medium">Will mark solved</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Unmatched list warning */}
      {parseResult.unmatched.length > 0 && (
        <div className="p-2.5 rounded-lg bg-callout-warn-bg border border-callout-warn-border text-[11px] text-callout-warn-fg flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold block">Unmatched items ({parseResult.unmatched.length})</span>
            <span className="text-muted truncate block">
              {parseResult.unmatched.slice(0, 8).join(', ')}
              {parseResult.unmatched.length > 8 ? '...' : ''}
            </span>
          </div>
        </div>
      )}

      {/* Action Button */}
      <div className="flex items-center justify-between pt-2 border-t border-subtle">
        <span className="text-[11px] text-muted">Preserves all custom notes and never deletes progress.</span>

        <button
          onClick={handleApplyBulkSolves}
          data-tour="bulk-apply"
          disabled={parseResult.newSolves.length === 0 || bulkApplied}
          className="flex items-center gap-2 px-4 py-2 max-sm:py-3 rounded-xl text-xs font-medium bg-accent hover:brightness-110 text-on-accent disabled:opacity-40 disabled:cursor-not-allowed transition-[filter,transform] active:scale-[0.97]"
        >
          {bulkApplied ? (
            <>
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Solves applied</span>
            </>
          ) : (
            <>
              <Zap className="w-4 h-4" />
              <span>Apply {parseResult.newSolves.length} solves to catalog</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
