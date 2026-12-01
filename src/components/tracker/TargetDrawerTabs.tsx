import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crosshair,
  FileText,
  Lock,
  Pause,
  Play,
  Printer,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
} from 'lucide-react';
import { Difficulty, GlobalVariables, Machine } from '../../types';
import { BRAND_THEMES } from '../../store/useCtfStore';
import {
  formatSeconds,
  interpolateCommand,
  playCyberSound,
  safeCopyToClipboard,
  sanitizeExternalUrl,
} from '../../utils/helpers';
import { applyScanTextToMachine } from '../../utils/scanCardHelper';
import { detectPrivEscHint } from '../../utils/privescDetect';
import { classifyMachine, VULN_CATEGORIES } from '../../utils/categoryUtils';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import { STARTING_POINT_HUB_LABEL, isStartingPointHubUrl } from '../../utils/roomLink';
import { CptsNoteEntry } from '../../utils/obsidianManualUtils';
import { platformFullName } from '../common/PlatformBadge';
import { ObsidianMarkdownBody } from '../cheatsheet/ObsidianMarkdownBody';
import { TargetSessionTimerDisplay } from './TargetDetailSections';
import { InlineTimerEditor } from '../common/InlineTimerEditor';

const FINDING_RANK: Readonly<Record<string, number>> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

const MAX_HUD_DROP_BYTES = 3 * 1024 * 1024;

export const TargetReconIntakeHud: React.FC<{
  machine: Machine;
  soundEnabled: boolean;
  updateMachine: (id: string, patch: Partial<Machine>) => void;
  onOpenAdvancedRecon: () => void;
  onOpenPrivEsc?: () => void;
  onHandoffPrivEsc?: (rawText: string) => void;
}> = ({ machine, soundEnabled, updateMachine, onOpenAdvancedRecon, onOpenPrivEsc, onHandoffPrivEsc }) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [scanToast, setScanToast] = useState<{ message: string; isError?: boolean } | null>(null);

  const handleFileDrop = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const slice = file.size > MAX_HUD_DROP_BYTES ? file.slice(0, MAX_HUD_DROP_BYTES) : file;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) {
        setScanToast({ message: 'Scan file was empty', isError: true });
        setTimeout(() => setScanToast(null), 2500);
        return;
      }
      const privEscHint = detectPrivEscHint(content);
      const res = applyScanTextToMachine(machine, content);
      if (privEscHint && (!res || res.format === 'raw-ports') && onHandoffPrivEsc) {
        if (soundEnabled) playCyberSound('engage');
        onHandoffPrivEsc(content);
        return;
      }
      if (res) {
        updateMachine(machine.id, res.updatedMachine);
        if (soundEnabled) playCyberSound('engage');
        setScanToast({ message: `Successfully ingested ${res.parsedCount} open ports [${res.format.toUpperCase()}]` });
      } else {
        setScanToast({ message: 'No open ports detected in scan output', isError: true });
      }
      setTimeout(() => setScanToast(null), 3000);
    };
    reader.readAsText(slice);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        handleFileDrop(e.dataTransfer.files);
      }}
      className={`p-3.5 rounded-xl border transition-colors relative overflow-hidden ${
        isDragOver ? 'border-2 border-dashed border-accent bg-accent-muted' : 'border-subtle bg-surface-sunken/70'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold text-callout-info-fg flex items-center gap-1.5">
          <Radio className="w-3.5 h-3.5" /> Recon intake &amp; open ports ({machine.openPorts?.length || 0})
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer px-2.5 py-1 rounded bg-surface-card border border-strong hover:border-accent text-secondary text-xs font-semibold flex items-center gap-1.5 transition-colors">
            <Upload className="w-3 h-3" /> Drop / Upload Scan
            <input type="file" accept=".nmap,.gnmap,.xml,.txt,.log" className="hidden" onChange={(e) => handleFileDrop(e.target.files)} />
          </label>
          {onOpenPrivEsc && (
            <button
              type="button"
              onClick={onOpenPrivEsc}
              className="px-2 py-1 rounded bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg text-xs font-semibold flex items-center gap-1 transition-colors hover:brightness-110"
              title="Open PrivEsc & PEAS Triage (LinPEAS, WinPEAS, sudo -l, SUID, full-path binary reference)"
            >
              <ShieldAlert className="w-3 h-3" />
              <span>PrivEsc / PEAS</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAdvancedRecon}
            className="px-2 py-1 rounded bg-surface-hover text-secondary text-xs font-medium transition-colors"
            title="Open full Recon & Payload Crafter"
          >
            Advanced Recon
          </button>
        </div>
      </div>

      {scanToast && (
        <div
          className={`mb-2.5 p-2 rounded text-xs font-semibold flex items-center gap-2 ${
            scanToast.isError
              ? 'bg-callout-danger-bg border border-callout-danger-border text-callout-danger-fg'
              : 'bg-callout-success-bg border border-callout-success-border text-callout-success-fg'
          }`}
        >
          {scanToast.isError ? <AlertCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
          <span>{scanToast.message}</span>
        </div>
      )}

      {machine.openPorts && machine.openPorts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 items-center">
          {machine.openPorts.map((port) => (
            <span
              key={port}
              className="px-2 py-0.5 rounded bg-surface-card border border-strong text-primary font-mono text-xs font-semibold shadow-xs"
            >
              {port}
            </span>
          ))}
        </div>
      ) : (
        <div className="text-xs text-muted py-1">
          No open ports recorded yet. Drag &amp; drop a <code>.nmap</code> or <code>.gnmap</code> file directly onto this card to ingest.
        </div>
      )}
    </div>
  );
};

export const TargetSessionMetricsBar: React.FC<{
  machine: Machine;
  isActiveTarget: boolean;
  isTimerRunning: boolean;
  onEngage: () => void;
  onStartTimer: () => void;
  onPauseTimer: () => void;
}> = ({ machine, isActiveTarget, isTimerRunning, onEngage, onStartTimer, onPauseTimer }) => (
  <div className="p-3.5 rounded-lg bg-surface-sunken border border-subtle grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
    <div>
      <div className="text-xs font-semibold text-tertiary flex items-center gap-1">
        <Clock className="w-3 h-3 text-callout-info-fg" /> Session timer
      </div>
      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
        <TargetSessionTimerDisplay
          machineId={machine.id}
          fallbackSeconds={machine.timeSpentSeconds}
          isActiveTarget={isActiveTarget}
          as="div"
          className="text-xl font-semibold text-primary font-mono"
        />
        <InlineTimerEditor machineId={machine.id} showReset />
      </div>
      <div className="text-xs text-tertiary">{isActiveTarget ? 'Active Engagement' : 'Standby'}</div>
    </div>

    <div className="flex items-center gap-2">
      {!isActiveTarget ? (
        <button
          type="button"
          onClick={onEngage}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-callout-success-bg border border-callout-success-border text-callout-success-fg hover:bg-callout-success-fg hover:text-primary font-semibold transition-colors"
        >
          <Crosshair className="w-3.5 h-3.5" /> Set Active Target
        </button>
      ) : (
        <button
          type="button"
          onClick={isTimerRunning ? onPauseTimer : onStartTimer}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-md border font-semibold transition-colors ${
            isTimerRunning
              ? 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg hover:bg-callout-warn-fg hover:text-primary'
              : 'bg-callout-success-bg border-callout-success-border text-callout-success-fg hover:bg-callout-success-fg hover:text-primary'
          }`}
        >
          {isTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isTimerRunning ? 'Pause' : 'Resume'}
        </button>
      )}
    </div>

    <div className="grid grid-cols-2 gap-2 text-xs w-full sm:w-auto border-t sm:border-t-0 sm:border-l border-subtle pt-2 sm:pt-0 sm:pl-4">
      <div>
        <span className="text-tertiary block">Time to User:</span>
        <span className="font-semibold text-callout-info-fg font-mono">
          {machine.timeToUserSeconds ? formatSeconds(machine.timeToUserSeconds) : '--:--:--'}
        </span>
      </div>
      <div>
        <span className="text-tertiary block">Time to Root:</span>
        <span className="font-semibold text-callout-danger-fg font-mono">
          {machine.timeToRootSeconds ? formatSeconds(machine.timeToRootSeconds) : '--:--:--'}
        </span>
      </div>
    </div>
  </div>
);

export const TargetRatingAndArchetypes: React.FC<{
  machine: Machine;
  soundEnabled: boolean;
  updateMachine: (id: string, patch: Partial<Machine>) => void;
  onSelectArchetype: (catId: string) => void;
}> = ({ machine, soundEnabled, updateMachine, onSelectArchetype }) => {
  const categories = classifyMachine(machine).categories;
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-lg border border-subtle bg-surface-sunken">
          <div className="text-xs font-semibold text-tertiary mb-2">Perceived difficulty vs official</div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['Very Easy', 'Easy', 'Medium', 'Hard', 'Insane'] as Difficulty[]).map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => updateMachine(machine.id, { perceivedDifficulty: diff })}
                className={`px-2 py-1 rounded text-xs border transition-colors ${
                  machine.perceivedDifficulty === diff
                    ? 'bg-callout-success-fg text-surface-base font-semibold border-callout-success-border shadow-xs'
                    : 'bg-surface-card text-secondary border-subtle hover:text-primary'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-subtle bg-surface-sunken">
          <div className="text-xs font-semibold text-tertiary mb-2">Enjoyment rating</div>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => updateMachine(machine.id, { rating: star })}
                aria-label={`Rate ${star} out of 5 stars`}
                aria-pressed={(machine.rating || 0) >= star}
                title={`Rate ${star} out of 5 stars`}
                className="p-1 min-h-6 min-w-6 inline-flex items-center justify-center text-tertiary hover:text-callout-warn-fg transition-colors"
              >
                <Star className={`w-4 h-4 ${(machine.rating || 0) >= star ? 'text-callout-warn-fg fill-callout-warn-fg' : ''}`} />
              </button>
            ))}
            <span className="text-xs text-muted ml-2">{machine.rating ? `${machine.rating} / 5 Stars` : 'Unrated'}</span>
          </div>
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold text-tertiary mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-callout-tip-fg" />
            <span>Identified vulnerability archetypes ({categories.length})</span>
          </div>
          <span className="text-xs text-tertiary">Click to filter targets</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.length > 0 ? (
            categories.map((catId) => {
              const catDef = VULN_CATEGORIES.find((c) => c.id === catId);
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => {
                    onSelectArchetype(catId);
                    if (soundEnabled) playCyberSound('click');
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-[transform,box-shadow,background-color,border-color,color] active:scale-[0.98] cursor-pointer flex items-center gap-1.5 shadow-xs ${catDef?.badgeColor || 'bg-surface-card border-subtle text-primary'}`}
                  title={`Click to filter CTF Tracker targets with ${catDef?.label || catId}`}
                >
                  <span>{catDef?.label || catId}</span>
                  <span className="text-xs opacity-60">↗</span>
                </button>
              );
            })
          ) : (
            <span className="text-xs text-tertiary">Standard Host Operations</span>
          )}
        </div>
      </div>
    </>
  );
};

export const TargetReportTab: React.FC<{
  machine: Machine;
  appBrand: string;
  globalVars: GlobalVariables;
  soundEnabled: boolean;
  onOpenPrintReport: (machineId: string) => void;
}> = ({ machine, appBrand, globalVars, soundEnabled, onOpenPrintReport }) => {
  const [copiedReportMd, setCopiedReportMd] = useState(false);

  const sortedFindings = useMemo(
    () =>
      [...(machine.findings ?? [])].sort(
        (a, b) => (FINDING_RANK[a.severity] ?? 9) - (FINDING_RANK[b.severity] ?? 9) || (b.cvssScore ?? 0) - (a.cvssScore ?? 0),
      ),
    [machine.findings],
  );

  const topFindingSummary = useMemo(() => {
    if (sortedFindings.length === 0) return null;
    const top = sortedFindings[0];
    const sev = top.severity.toUpperCase();
    return top.cvssScore !== undefined
      ? `CVSS ${top.cvssScore.toFixed(1)} ${sev}`
      : `${sev} (${sortedFindings.length} finding${sortedFindings.length === 1 ? '' : 's'})`;
  }, [sortedFindings]);

  const handleCopyReportMd = () => {
    const activeBrand = BRAND_THEMES.find((b) => b.id === appBrand) || BRAND_THEMES[0];
    const findingsBlock =
      sortedFindings.length > 0
        ? sortedFindings
            .map((f) => `- **${f.title}** (${f.severity.toUpperCase()}${f.cvssScore !== undefined ? `, CVSS ${f.cvssScore.toFixed(1)}` : ''})`)
            .join('\n')
        : '_No scored findings recorded for this target yet._';

    const md = `# EXECUTIVE PENETRATION TESTING REPORT
**Classification:** STRICTLY CONFIDENTIAL // PROPRIETARY
**Target:** ${machine.name} (${machine.ip})
**Platform / OS:** ${machine.platform} // ${machine.os}
**Difficulty:** ${machine.difficulty}
**Assessment Date:** ${new Date().toLocaleDateString()}
**Assessor:** ${activeBrand.namePrefix}${activeBrand.nameSuffix} Offensive Operations

## 1. Executive Summary
${
  sortedFindings.length > 0
    ? `During the security assessment of target host ${machine.name} (${machine.ip}), ${sortedFindings.length} finding${sortedFindings.length === 1 ? ' was' : 's were'} documented across the engagement.`
    : `Security assessment record for target host ${machine.name} (${machine.ip}). No scored findings have been recorded yet.`
}

## 2. Threat Findings Matrix
${findingsBlock}

## 3. Proof of Concept & Compromise Flags
- **User Flag:** ${machine.userFlag || (machine.userPwnedAt ? 'CAPTURED' : 'PENDING')}
- **Root Flag:** ${machine.rootFlag || (machine.rootPwnedAt ? 'CAPTURED' : 'PENDING')}
- **Notes:** ${machine.quickNotes || machine.writeupMarkdown || 'No detailed transcript logged.'}

## 4. Remediation Plan
1. Immediate: Patch vulnerable exposed services and restrict listening ports.
2. Short-Term: Enforce strict least-privilege policies.
3. Long-Term: Deploy centralized audit logging and EDR telemetry.
`;
    void safeCopyToClipboard(md);
    setCopiedReportMd(true);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedReportMd(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-surface-sunken border border-subtle machined-edge">
        <div>
          <div className="text-xs text-callout-tip-fg font-semibold mb-1 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" /> Executive security assessment pre-report
          </div>
          <h3 className="text-lg font-semibold text-primary flex items-center gap-2">
            <span>{machine.name}</span>
            <span className="text-tertiary font-normal text-xs font-mono tabular-nums">({machine.ip})</span>
          </h3>
          <div className="text-xs text-muted mt-1">
            Classification: <span className="text-callout-warn-fg font-semibold">Confidential · client penetration audit</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReportMd}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-card border border-subtle hover:border-accent text-secondary hover:text-primary text-xs transition-colors active:scale-[0.97] cursor-pointer"
          >
            {copiedReportMd ? <Check className="w-3.5 h-3.5 text-callout-success-fg" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedReportMd ? 'Copied' : 'Copy MD'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPrintReport(machine.id)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-callout-tip-bg border border-callout-tip-border text-callout-tip-fg font-semibold text-xs transition-colors shadow-sm active:scale-[0.97] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-surface-sunken border border-subtle machined-edge">
          <div className="text-xs text-tertiary font-semibold mb-1">Compromise status</div>
          <div className="text-sm font-semibold flex items-center gap-2">
            {machine.status === 'completed' || machine.status === 'root' ? (
              <span className="text-callout-success-fg flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> 100% root pwned
              </span>
            ) : machine.status === 'foothold' ? (
              <span className="text-callout-warn-fg flex items-center gap-1">
                <AlertOctagon className="w-4 h-4" /> Foothold obtained
              </span>
            ) : (
              <span className="text-callout-info-fg flex items-center gap-1">
                <AlertCircle className="w-4 h-4" /> Recon in progress
              </span>
            )}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-surface-sunken border border-subtle machined-edge">
          <div className="text-xs text-tertiary font-semibold mb-1">Risk severity</div>
          {topFindingSummary ? (
            <div className="text-sm font-semibold text-callout-danger-fg flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span className="tabular-nums">{topFindingSummary}</span>
            </div>
          ) : (
            <div className="text-sm font-semibold text-muted flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              <span>Unscored (no findings)</span>
            </div>
          )}
        </div>
        <div className="p-3.5 rounded-xl bg-surface-sunken border border-subtle machined-edge">
          <div className="text-xs text-tertiary font-semibold mb-1">Total time logged</div>
          <div className="text-sm font-semibold text-callout-info-fg flex items-center gap-1.5 font-mono tabular-nums">
            <Clock className="w-4 h-4" />
            <span>{formatSeconds(machine.timeSpentSeconds)}</span>
          </div>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-surface-sunken/80 border border-subtle space-y-2 machined-edge">
        <div className="text-xs font-semibold text-callout-info-fg">1. Executive summary</div>
        <p className="text-muted leading-relaxed">
          During security validation on target host <strong className="text-primary">{machine.name}</strong> (
          <span className="tabular-nums">{machine.ip}</span>), high-impact vulnerabilities were verified. Remote access vectors allowed adversaries to breach network perimeters and subsequently escalate privileges to root / system administrator.
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-surface-sunken/80 border border-subtle space-y-3 machined-edge">
        <div className="text-xs font-semibold text-callout-success-fg">2. Attack chain &amp; proof of compromise</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-surface-card border border-subtle machined-edge">
            <div className="text-xs text-callout-info-fg font-semibold mb-1 flex items-center justify-between">
              <span>User access flag</span>
              <span>{machine.userPwnedAt ? 'Pwned' : 'Pending'}</span>
            </div>
            <div className="p-2 rounded bg-surface-sunken text-secondary text-xs font-mono truncate tabular-nums">
              {machine.userFlag || (machine.userPwnedAt ? 'HTB{user_flag_verified}' : 'Not Captured')}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface-card border border-subtle machined-edge">
            <div className="text-xs text-callout-success-fg font-semibold mb-1 flex items-center justify-between">
              <span>Root / system flag</span>
              <span>{machine.rootPwnedAt ? 'Rooted' : 'Pending'}</span>
            </div>
            <div className="p-2 rounded bg-surface-sunken text-secondary text-xs font-mono truncate tabular-nums">
              {machine.rootFlag || (machine.rootPwnedAt ? 'HTB{root_flag_verified}' : 'Not Captured')}
            </div>
          </div>
        </div>
        {machine.quickNotes && (
          <div className="p-3 rounded-lg bg-surface-card border border-subtle space-y-1 machined-edge">
            <div className="text-xs text-tertiary font-semibold">Assessor Field Notes:</div>
            <div className="text-secondary">
              <ObsidianMarkdownBody
                content={machine.quickNotes}
                globalVars={globalVars}
                soundEnabled={soundEnabled}
                fontSize="sm"
                targetIp={resolveMachineTargetIp(machine, globalVars.targetIp)}
              />
            </div>
          </div>
        )}
      </div>

      <div className="p-4 rounded-xl bg-surface-sunken/80 border border-subtle space-y-2">
        <div className="text-xs font-semibold text-callout-warn-fg">3. Strategic remediation roadmap</div>
        <ul className="space-y-1.5 text-muted list-disc list-inside">
          <li><strong className="text-primary">Immediate:</strong> Terminate vulnerable listening services and patch software packages to stable releases.</li>
          <li><strong className="text-primary">Defensive:</strong> Harden local sudoers configurations and eliminate unauthorized SUID binaries.</li>
          <li><strong className="text-primary">Monitoring:</strong> Deploy SIEM ingestion for authentication failure telemetry and privilege escalation alerting.</li>
        </ul>
      </div>
    </div>
  );
};

export const TargetWalkthroughTab: React.FC<{
  machine: Machine;
  onOpenWriteup: () => void;
}> = ({ machine, onOpenWriteup }) => {
  if (machine.isActive) {
    return (
      <div className="p-8 rounded-xl border border-callout-warn-border bg-callout-warn-bg text-center space-y-3">
        <Lock className="w-8 h-8 text-callout-warn-fg mx-auto" />
        <h3 className="text-sm font-semibold text-callout-warn-fg">Active Lab · Walkthroughs Strictly Prohibited</h3>
        <p className="text-xs text-muted max-w-md mx-auto">
          Hack The Box Acceptable Use Policy (§8.2) strictly prohibits walkthroughs, writeups, and solutions for active seasonal content.
        </p>
      </div>
    );
  }

  const safeHref = machine.roomUrl ? sanitizeExternalUrl(machine.roomUrl) : undefined;
  const platformName = platformFullName(machine.platform);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-surface-sunken border border-subtle">
        <div>
          <div className="text-xs text-callout-success-fg font-semibold mb-1 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-callout-success-fg" /> Official Hack The Box intelligence briefing
          </div>
          <h3 className="text-base font-semibold text-primary flex items-center gap-2">
            <span>{machine.name}</span>
            <span className="text-tertiary font-normal text-xs font-mono">({machine.ip})</span>
            <span className="text-xs px-1.5 py-0.5 rounded-md bg-callout-success-bg text-callout-success-fg font-semibold border border-callout-success-border">
              Official HTB
            </span>
          </h3>
          {machine.officialPdf && (
            <div className="text-xs text-tertiary mt-1 flex items-center gap-1.5">
              <span>Source:</span>
              <span title={machine.officialPdf} className="text-callout-info-fg font-mono text-xs bg-surface-card px-1.5 py-0.5 rounded border border-subtle">
                {`${machine.name} — ${machine.platform} Official Writeup`}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenWriteup}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-callout-success-bg border border-callout-success-border text-callout-success-fg hover:bg-callout-success-fg hover:text-primary font-semibold text-xs transition-colors shadow-sm"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Writeup Studio</span>
        </button>
      </div>

      {machine.officialSynopsis && (
        <div className="p-4 rounded-xl bg-surface-sunken/80 border border-subtle space-y-2">
          <div className="text-xs font-semibold text-callout-info-fg flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-callout-info-fg" /> Official synopsis &amp; threat overview
          </div>
          <p className="text-secondary text-xs sm:text-sm leading-relaxed font-sans font-normal">{machine.officialSynopsis}</p>
        </div>
      )}

      {machine.skillsLearned && machine.skillsLearned.length > 0 && (
        <div className="p-4 rounded-xl bg-surface-sunken/80 border border-subtle space-y-2.5">
          <div className="text-xs font-semibold text-callout-success-fg flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-callout-success-fg" /> Skills required &amp; learned
          </div>
          <div className="flex flex-wrap gap-2">
            {machine.skillsLearned.map((skill, sIdx) => (
              <span key={sIdx} className="px-2.5 py-1 rounded-lg bg-callout-success-bg border border-callout-success-border text-callout-success-fg text-xs font-medium flex items-center gap-1.5">
                <Check className="w-3 h-3 text-callout-success-fg stroke-[2.5]" />
                <span>{skill}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {safeHref && (
        <div className="p-4 rounded-xl bg-surface-sunken/80 border border-subtle">
          <a href={safeHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-callout-tip-fg hover:underline">
            <FileText className="w-3.5 h-3.5" /> {isStartingPointHubUrl(machine.roomUrl) ? STARTING_POINT_HUB_LABEL : `View on ${platformName}`} ↗
          </a>
        </div>
      )}
    </div>
  );
};

export const TargetRecommendedNotesSection: React.FC<{
  machine: Machine;
  recommendedNotes: readonly CptsNoteEntry[];
  globalVars: GlobalVariables;
  soundEnabled: boolean;
}> = ({ machine, recommendedNotes, globalVars, soundEnabled }) => {
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [copiedCommand, setCopiedCommand] = useState<string | null>(null);

  if (recommendedNotes.length === 0) return null;
  const targetVars = { ...globalVars, targetIp: resolveMachineTargetIp(machine, globalVars.targetIp) };

  const copyCmd = async (interpolated: string) => {
    await safeCopyToClipboard(interpolated);
    setCopiedCommand(interpolated);
    setTimeout(() => setCopiedCommand(null), 2000);
    if (soundEnabled) playCyberSound('copy');
  };

  return (
    <div className="p-3.5 rounded-xl bg-callout-tip-bg border border-callout-tip-border space-y-3 shadow-sm">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs text-callout-tip-fg font-semibold flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-callout-tip-fg" />
          Related notes from your vault ({recommendedNotes.length} matching)
        </span>
        <span className="text-xs px-2 py-0.5 rounded bg-callout-tip-bg border border-callout-tip-border text-callout-tip-fg font-semibold">
          Your notes
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {recommendedNotes.map((note) => {
          const isExpanded = Boolean(expandedNotes[note.id]);
          const cmds = note.commands ?? [];
          const visibleCmds = isExpanded ? cmds : cmds.slice(0, 1);
          const extraCount = cmds.length - 1;
          return (
            <div key={note.id} className="p-2.5 rounded-lg bg-surface-card border border-subtle hover:border-callout-tip-border transition-colors space-y-1.5 shadow-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-primary truncate max-w-[210px]" title={note.title}>{note.title}</span>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-xs px-1.5 py-0.5 rounded bg-callout-tip-bg text-callout-tip-fg border border-callout-tip-border font-semibold">{note.difficulty}</span>
                  {cmds.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setExpandedNotes((prev) => ({ ...prev, [note.id]: !prev[note.id] }))}
                      className="text-xs text-callout-info-fg hover:underline flex items-center gap-0.5 font-semibold"
                      title="Toggle all commands"
                    >
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      <span>{cmds.length} cmds</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="text-xs text-muted line-clamp-2 font-sans">{note.summary || note.subCategory}</div>
              {visibleCmds.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {visibleCmds.map((cmd, idx) => {
                    const interpolated = interpolateCommand(cmd, targetVars);
                    const isFirst = idx === 0;
                    return (
                      <div key={idx} className={`flex items-center justify-between gap-2 p-1.5 rounded bg-surface-sunken border ${isFirst ? 'border-subtle' : 'border-callout-tip-border'} font-mono text-xs`}>
                        <code className={`${isFirst ? 'text-callout-info-fg' : 'text-callout-tip-fg'} truncate flex-1 select-text`} title={interpolated}>{interpolated}</code>
                        <button
                          type="button"
                          onClick={() => void copyCmd(interpolated)}
                          className={`px-1.5 py-0.5 rounded text-xs bg-surface-card hover:bg-surface-elevated ${isFirst ? 'text-secondary' : 'text-callout-tip-fg'} hover:text-primary transition-colors flex-shrink-0 font-semibold`}
                          title="Copy command"
                        >
                          {copiedCommand === interpolated ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    );
                  })}
                  {extraCount > 0 && !isExpanded && (
                    <button
                      type="button"
                      onClick={() => setExpandedNotes((prev) => ({ ...prev, [note.id]: true }))}
                      className="text-xs text-muted hover:text-callout-tip-fg transition-colors"
                    >
                      + {extraCount} more commands from this note...
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
