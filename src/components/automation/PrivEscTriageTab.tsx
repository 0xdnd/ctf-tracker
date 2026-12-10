import React, { useMemo, useRef, useState } from 'react';
import {
  ShieldAlert,
  Upload,
  Sparkles,
  Copy,
  Check,
  AlertTriangle,
  Lock,
  ExternalLink,
  KeyRound,
  Network,
  FileText,
  FolderSearch,
  Trash2,
} from 'lucide-react';
import type { Machine, NewCredentialInput, NewLabFindingInput } from '../../types';
import type { FindingSeverity } from '../../types/findings';
import {
  MAX_PRIVESC_INPUT_BYTES,
  PrivEscFinding,
  parsePrivEscArtifact,
} from '../../utils/privescParser';
import type { BinaryCommandAudit } from '../../data/privescBinaries';
import { TOTAL_INDEXED_UNIX_BINARIES } from '../../data/privescBinaries';
import {
  SAMPLE_LINPEAS_ANSI,
  SAMPLE_SUDO_SUID_QUICK,
  SAMPLE_WINPEAS_WHOAMI,
} from './privescSamples';
import { PrivEscBinaryReferenceView } from './PrivEscBinaryReferenceView';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';

interface PrivEscTriageTabProps {
  rawText: string;
  onRawTextChange: (text: string) => void;
  targetMachine: Machine | undefined;
  isTargetFrozen: boolean;
  soundEnabled: boolean;
  onAddFinding: (machineId: string, input: NewLabFindingInput) => string;
  onAddCredential: (input: NewCredentialInput) => string;
  onUpdateMachine: (machineId: string, updates: Partial<Machine>) => void;
}

const SEVERITY_BADGE: Record<FindingSeverity, string> = {
  critical: 'bg-callout-danger-bg border-callout-danger-border text-callout-danger-fg',
  high: 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg',
  medium: 'bg-callout-info-bg border-callout-info-border text-callout-info-fg',
  low: 'bg-surface-sunken border-subtle text-secondary',
  info: 'bg-surface-sunken border-subtle text-muted',
};

const FORMAT_LABELS: Record<string, string> = {
  linpeas: 'LinPEAS',
  winpeas: 'WinPEAS',
  'sudo-l': 'sudo -l',
  'suid-list': 'SUID / SGID',
  capabilities: 'Linux Capabilities',
  'whoami-priv': 'whoami /all',
  'mixed-privesc': 'PrivEsc Audit',
};

export const PrivEscTriageTab: React.FC<PrivEscTriageTabProps> = ({
  rawText,
  onRawTextChange,
  targetMachine,
  isTargetFrozen,
  soundEnabled,
  onAddFinding,
  onAddCredential,
  onUpdateMachine,
}) => {
  const [subMode, setSubMode] = useState<'triage' | 'reference'>('triage');
  const [severityFilter, setSeverityFilter] = useState<FindingSeverity | 'all'>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Explicit opt-in switches before mutating target data (never auto-saves silently)
  const [optFindings, setOptFindings] = useState(true);
  const [optCreds, setOptCreds] = useState(false);
  const [optPorts, setOptPorts] = useState(true);
  const [optSummaryNote, setOptSummaryNote] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parsePrivEscArtifact(rawText), [rawText]);

  const visibleFindings = useMemo<PrivEscFinding[]>(() => {
    if (!parsed) return [];
    if (severityFilter === 'all') return parsed.findings;
    return parsed.findings.filter((f) => f.severity === severityFilter);
  }, [parsed, severityFilter]);

  const isTargetProtected = !targetMachine || isTargetFrozen || Boolean(targetMachine.isActive);

  const loadFile = (file: File) => {
    const slice = file.size > MAX_PRIVESC_INPUT_BYTES ? file.slice(0, MAX_PRIVESC_INPUT_BYTES) : file;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result;
      if (typeof content === 'string') {
        onRawTextChange(content);
      }
    };
    reader.readAsText(slice);
  };

  const handleCopy = (text: string, key: string) => {
    void safeCopyToClipboard(text);
    setCopiedKey(key);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleApplySelected = () => {
    if (!parsed || isTargetProtected || !targetMachine) return;
    if (!optFindings && !optCreds && !optPorts && !optSummaryNote) return;

    const actions: string[] = [];

    if (optFindings && parsed.findings.length > 0) {
      const existingTitles = new Set((targetMachine.findings || []).map((f) => f.title.toLowerCase()));
      const candidates = parsed.findings.filter((f) => f.severity === 'critical' || f.severity === 'high');
      let added = 0;
      for (const f of candidates) {
        if (existingTitles.has(f.title.toLowerCase())) continue;
        const fmt = (cs: BinaryCommandAudit[]) => cs.map((c) => `# ${c.label}\n${c.command}`).join('\n\n');
        const nextBlock = fmt(f.commands.filter((c) => c.kind === 'escalate'));
        const cmdBlock = fmt(f.commands.filter((c) => c.kind !== 'escalate'));
        const id = onAddFinding(targetMachine.id, {
          title: f.title,
          severity: f.severity,
          affectedService: f.fullPath || f.category,
          cweCve: f.technique,
          repro: [
            `Evidence: ${f.evidenceLine}`,
            `Full-path analysis: ${f.fullPathSummary}`,
            nextBlock ? `\nNext step (lab):\n${nextBlock}` : '',
            cmdBlock ? `\nVerification:\n${cmdBlock}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          remediation: f.remediation,
        });
        if (id) {
          existingTitles.add(f.title.toLowerCase());
          added++;
        }
      }
      if (added > 0) actions.push(`${added} finding${added === 1 ? '' : 's'}`);
    }

    if (optCreds && parsed.extractedCreds.length > 0) {
      let addedCreds = 0;
      for (const c of parsed.extractedCreds) {
        const id = onAddCredential({
          type: c.type,
          username: c.username,
          secret: c.secret,
          sourceMachineId: targetMachine.id,
          notes: `Extracted via PrivEsc Triage (${FORMAT_LABELS[parsed.format] || parsed.format}): ${c.label}`,
        });
        if (id) addedCreds++;
      }
      if (addedCreds > 0) actions.push(`${addedCreds} cred${addedCreds === 1 ? '' : 's'}`);
    }

    const machinePatch: Partial<Machine> = {};

    if (optPorts && parsed.internalPorts.length > 0) {
      const mergedPorts = Array.from(
        new Set([...(targetMachine.openPorts || []), ...parsed.internalPorts.map((p) => p.port)])
      ).sort((a, b) => a - b);
      machinePatch.openPorts = mergedPorts;
      actions.push(`${parsed.internalPorts.length} internal port${parsed.internalPorts.length === 1 ? '' : 's'}`);
    }

    // Never writes raw PEAS logs to quickNotes — compact structured summary only
    if (optSummaryNote && parsed.findings.length > 0) {
      const topLines = parsed.findings
        .slice(0, 8)
        .map((f) => {
          const next = f.commands.find((c) => c.kind === 'escalate');
          return `- [${f.severity.toUpperCase()}] ${f.title}${f.fullPath ? ` (${f.fullPath})` : ''}${next ? `\n  next: ${next.command}` : ''}`;
        })
        .join('\n');
      const block = `\n\n### PrivEsc Triage Summary [${FORMAT_LABELS[parsed.format] || parsed.format}]\n${topLines}\n`;
      const existing = targetMachine.quickNotes || '';
      machinePatch.quickNotes = existing ? `${existing}${block}` : block.trim();
      actions.push('compact summary note');
    }

    if (Object.keys(machinePatch).length > 0) {
      onUpdateMachine(targetMachine.id, machinePatch);
    }

    if (actions.length > 0) {
      setApplyFeedback(`Applied ${actions.join(', ')} to ${targetMachine.name}.`);
      if (soundEnabled) playCyberSound('flag');
      setTimeout(() => setApplyFeedback(null), 3500);
    } else {
      setApplyFeedback('No new Critical/High findings or items needed adding.');
      setTimeout(() => setApplyFeedback(null), 2500);
    }
  };

  const renderCommandCard = (findingId: string, cmd: BinaryCommandAudit, idx: number, isNextStep: boolean) => {
    const key = `${findingId}-cmd-${idx}`;
    return (
      <div key={key} className="p-2 rounded-lg bg-surface-sunken border border-subtle space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isNextStep && (
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-surface-card border border-subtle text-secondary flex-shrink-0">
                Next step (lab)
              </span>
            )}
            <span className="text-[11px] font-semibold text-secondary truncate">{cmd.label}</span>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(cmd.command, key)}
            className="px-2 py-0.5 rounded bg-surface-card border border-subtle text-[11px] text-secondary hover:text-primary inline-flex items-center gap-1"
          >
            {copiedKey === key ? <Check className="w-3 h-3 text-callout-success-fg" /> : <Copy className="w-3 h-3" />}
            <span>{copiedKey === key ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <pre className="text-[11px] font-mono text-primary overflow-x-auto whitespace-pre-wrap break-all">
          {cmd.command}
        </pre>
        <p className="text-[11px] text-muted">{cmd.howItWorks}</p>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-subtle bg-surface-sunken p-0.5">
          <button
            type="button"
            onClick={() => setSubMode('triage')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              subMode === 'triage'
                ? 'bg-surface-card text-primary shadow-sm'
                : 'text-muted hover:text-primary'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>PEAS &amp; PrivEsc Paste Triage</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('reference')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              subMode === 'reference'
                ? 'bg-surface-card text-primary shadow-sm'
                : 'text-muted hover:text-primary'
            }`}
          >
            <FolderSearch className="w-3.5 h-3.5" />
            <span>Full-Path Binary Reference ({TOTAL_INDEXED_UNIX_BINARIES})</span>
          </button>
        </div>

        {subMode === 'triage' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRawTextChange(SAMPLE_LINPEAS_ANSI)}
              className="px-2.5 py-1 rounded-md border border-subtle bg-surface-card text-[11px] font-semibold text-secondary hover:text-primary inline-flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" />
              <span>Sample LinPEAS</span>
            </button>
            <button
              type="button"
              onClick={() => onRawTextChange(SAMPLE_SUDO_SUID_QUICK)}
              className="px-2.5 py-1 rounded-md border border-subtle bg-surface-card text-[11px] font-semibold text-secondary hover:text-primary"
            >
              Sample sudo/SUID/Caps
            </button>
            <button
              type="button"
              onClick={() => onRawTextChange(SAMPLE_WINPEAS_WHOAMI)}
              className="px-2.5 py-1 rounded-md border border-subtle bg-surface-card text-[11px] font-semibold text-secondary hover:text-primary"
            >
              Sample WinPEAS
            </button>
            {rawText && (
              <button
                type="button"
                onClick={() => onRawTextChange('')}
                className="px-2 py-1 rounded-md border border-subtle bg-surface-sunken text-[11px] text-muted hover:text-primary inline-flex items-center gap-1"
                aria-label="Clear pasted audit output"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}
      </div>

      {subMode === 'reference' ? (
        <PrivEscBinaryReferenceView soundEnabled={soundEnabled} />
      ) : (
        <div className="space-y-4">
          {/* Dropzone & Paste Input */}
          <div
            role="presentation"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadFile(file);
            }}
            className={`rounded-xl border transition-colors p-3 space-y-2 ${
              isDragging
                ? 'border-accent bg-accent-muted/40'
                : 'border-subtle bg-surface-sunken'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-primary">
                Paste or drop LinPEAS, WinPEAS, <code className="font-mono">sudo -l</code>, SUID <code className="font-mono">find</code>, <code className="font-mono">getcap</code>, or <code className="font-mono">whoami /all</code>
              </span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.log,.out,.peas"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) loadFile(file);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-md border border-subtle bg-surface-card text-[11px] font-semibold text-secondary hover:text-primary inline-flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  <span>Load .txt / .log</span>
                </button>
              </div>
            </div>

            <textarea
              value={rawText}
              onChange={(e) => onRawTextChange(e.target.value)}
              rows={6}
              spellCheck={false}
              placeholder="Paste raw LinPEAS/WinPEAS output (ANSI colors preserved for 95% severity detection), sudo -l, find / -perm -4000, getcap -r /, or whoami /all..."
              aria-label="Paste privilege escalation audit output"
              className="w-full rounded-lg bg-surface-card border border-subtle p-2.5 text-xs font-mono text-primary placeholder:text-muted focus:outline-none focus:border-accent resize-y"
            />

            <div className="text-[11px] text-muted flex flex-wrap items-center justify-between gap-2">
              <span>100% local &amp; offline · ANSI Red-on-Yellow 95% detection · Exact full-path extraction</span>
              <span>Safety cap: 3 MB / 2,048 chars per line</span>
            </div>
          </div>

          {parsed?.truncated && (
            <div className="p-2.5 rounded-lg bg-callout-warn-bg border border-callout-warn-border text-xs text-callout-warn-fg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>Input exceeded the 3 MB safety cap and was truncated to keep the UI responsive.</span>
            </div>
          )}

          {/* Parsed Output Dashboard */}
          {parsed ? (
            <div className="space-y-4">
              {/* Summary Strip + Severity Filters */}
              <div className="p-3 rounded-xl bg-surface-card border border-subtle flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-accent-muted text-primary font-semibold">
                    {FORMAT_LABELS[parsed.format] || parsed.format}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-secondary uppercase text-[11px] font-mono">
                    {parsed.os}
                  </span>
                  <span className="text-muted text-[11px] font-mono tabular-nums">
                    {parsed.totalLines} lines scanned · {parsed.findings.length} findings
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'critical', 'high', 'medium', 'info'] as const).map((sev) => {
                    const count = sev === 'all' ? parsed.findings.length : parsed.counts[sev];
                    return (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setSeverityFilter(sev)}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
                          severityFilter === sev
                            ? 'bg-accent text-on-accent border-accent'
                            : 'bg-surface-sunken text-secondary border-subtle hover:text-primary'
                        }`}
                      >
                        {sev.toUpperCase()} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opt-In Apply Bar */}
              <div className="p-3 rounded-xl bg-surface-sunken border border-subtle space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-secondary">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={optFindings}
                        onChange={(e) => setOptFindings(e.target.checked)}
                        className="rounded border-subtle"
                      />
                      <span>Critical/High Findings ({parsed.counts.critical + parsed.counts.high})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={optCreds}
                        onChange={(e) => setOptCreds(e.target.checked)}
                        className="rounded border-subtle"
                      />
                      <span>Loot Creds ({parsed.extractedCreds.length})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={optPorts}
                        onChange={(e) => setOptPorts(e.target.checked)}
                        className="rounded border-subtle"
                      />
                      <span>Internal Ports ({parsed.internalPorts.length})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={optSummaryNote}
                        onChange={(e) => setOptSummaryNote(e.target.checked)}
                        className="rounded border-subtle"
                      />
                      <span>Compact Notes Summary</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={isTargetProtected || (!optFindings && !optCreds && !optPorts && !optSummaryNote)}
                    onClick={handleApplySelected}
                    className="px-3 py-1.5 rounded-lg bg-accent text-on-accent text-xs font-semibold hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                  >
                    {isTargetProtected && <Lock className="w-3.5 h-3.5" />}
                    <span>
                      {isTargetProtected
                        ? targetMachine?.isActive
                          ? 'Active Box Protected (AUP)'
                          : 'Target Frozen'
                        : `Apply Checked to ${targetMachine?.name}`}
                    </span>
                  </button>
                </div>

                {applyFeedback && (
                  <div className="text-[11px] text-callout-success-fg font-semibold">{applyFeedback}</div>
                )}
              </div>

              {/* Finding Cards */}
              <div className="space-y-2.5">
                {visibleFindings.map((finding) => (
                  <div
                    key={finding.id}
                    className="p-3.5 rounded-xl bg-surface-card border border-subtle space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded border ${SEVERITY_BADGE[finding.severity]}`}
                        >
                          {finding.severity}
                        </span>
                        <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-surface-sunken border border-subtle text-muted">
                          {finding.category}
                        </span>
                        {finding.ansiConfidence === '95-pe' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-callout-danger-bg border border-callout-danger-border text-callout-danger-fg">
                            ANSI 95% PEAS
                          </span>
                        )}
                        {finding.isCustomPath && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg">
                            Custom Path
                          </span>
                        )}
                        {finding.normalizedFrom && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-callout-info-bg border border-callout-info-border text-callout-info-fg">
                            {finding.normalizedFrom} → {finding.binaryName}
                          </span>
                        )}
                      </div>

                      {finding.referenceUrl && (
                        <a
                          href={finding.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-muted hover:text-primary inline-flex items-center gap-1"
                        >
                          <span>Ref</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-primary break-words">{finding.title}</div>

                    {finding.fullPath && (
                      <div className="text-[11px] font-mono text-callout-info-fg bg-callout-info-bg/50 border border-callout-info-border rounded px-2 py-1 break-all">
                        Full Path: {finding.fullPath}
                      </div>
                    )}

                    {finding.needsPathWarning && (
                      <div className="flex items-center gap-1.5 text-[11px] text-callout-warn-fg bg-callout-warn-bg border border-callout-warn-border rounded px-2 py-1">
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>Unusual characters in extracted path — review carefully before copying or executing.</span>
                      </div>
                    )}

                    <div className="text-[11px] font-mono text-muted bg-surface-sunken border border-subtle rounded px-2 py-1 break-all">
                      {finding.evidenceLine}
                    </div>

                    <p className="text-xs text-secondary">{finding.explanation}</p>
                    <p className="text-[11px] text-muted">
                      <strong className="text-secondary">Why full path matters:</strong> {finding.fullPathSummary}
                    </p>

                    {finding.commands.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {finding.commands
                          .filter((cmd) => cmd.kind === 'escalate')
                          .map((cmd) => {
                            const idx = finding.commands.indexOf(cmd);
                            return renderCommandCard(finding.id, cmd, idx, true);
                          })}
                        {finding.commands.some((cmd) => cmd.kind !== 'escalate') && (
                          <details className="group/verify">
                            <summary className="cursor-pointer select-none text-[11px] font-semibold text-secondary hover:text-primary">
                              Verify &amp; fix
                            </summary>
                            <div className="space-y-1.5 pt-1.5">
                              {finding.commands.map((cmd, idx) =>
                                cmd.kind === 'escalate' ? null : renderCommandCard(finding.id, cmd, idx, false)
                              )}
                            </div>
                          </details>
                        )}
                      </div>
                    )}

                    <div className="text-[11px] text-muted border-t border-subtle/60 pt-1.5">
                      <strong className="text-secondary">Remediation:</strong> {finding.remediation}
                    </div>
                  </div>
                ))}
              </div>

              {/* Internal Listening Ports & Extracted Creds */}
              {(parsed.internalPorts.length > 0 || parsed.extractedCreds.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {parsed.internalPorts.length > 0 && (
                    <div className="p-3 rounded-xl bg-surface-card border border-subtle space-y-2">
                      <div className="text-xs font-semibold text-primary flex items-center gap-1.5">
                        <Network className="w-3.5 h-3.5 text-callout-info-fg" />
                        <span>Internal Listening Ports (Tunnel / Pivot Targets)</span>
                      </div>
                      <div className="space-y-1.5">
                        {parsed.internalPorts.map((p) => (
                          <div
                            key={`${p.protocol}-${p.address}-${p.port}`}
                            className="text-[11px] font-mono bg-surface-sunken border border-subtle rounded px-2 py-1 flex items-center justify-between gap-2"
                          >
                            <span className="text-primary">
                              {p.address}:{p.port}/{p.protocol}
                            </span>
                            <span className="text-muted truncate">{p.process || 'local listener'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {parsed.extractedCreds.length > 0 && (
                    <div className="p-3 rounded-xl bg-surface-card border border-subtle space-y-2">
                      <div className="text-xs font-semibold text-primary flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-callout-warn-fg" />
                        <span>Extracted Credential Artifacts (Opt-in Loot)</span>
                      </div>
                      <div className="space-y-1.5">
                        {parsed.extractedCreds.map((c) => (
                          <div
                            key={c.id}
                            className="text-[11px] bg-surface-sunken border border-subtle rounded px-2 py-1 space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-primary">{c.label}</span>
                              <span className="font-mono text-muted">{c.username}</span>
                            </div>
                            <div className="font-mono text-secondary truncate">{c.secret}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            rawText.trim().length > 0 && (
              <div className="p-4 rounded-xl bg-surface-card border border-subtle text-xs text-muted flex items-center gap-2">
                <FileText className="w-4 h-4 flex-shrink-0" />
                <span>
                  No LinPEAS, WinPEAS, <code className="font-mono">sudo -l</code>, SUID, capability, or <code className="font-mono">whoami /all</code> indicators matched yet. Try one of the sample buttons above or switch to the Full-Path Binary Reference.
                </span>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
