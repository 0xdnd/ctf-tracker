import React, { useState, useMemo } from 'react';
import { m } from 'framer-motion';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  MinusCircle, 
  AlertTriangle, 
  Compass, 
  RotateCcw, 
  Download, 
  Copy, 
  Check, 
  Plus, 
  FileCode, 
  FileText,
  Terminal, 
  ChevronDown, 
  ChevronRight,
  Zap} from 'lucide-react';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import { confirmAction } from '../../store/useConfirmStore';
import { toast } from '../../store/useToastStore';
import { Machine } from '../../types';
import { ChecklistItemStatus } from '../../types/checklist';
import { useCtfStore } from '../../store/useCtfStore';
import { useShallow } from 'zustand/react/shallow';
import { generateApplicablePhases } from '../../data/methodologyFramework';
import { hiddenItemsMessage } from '../../utils/hiddenItems';
import { detectAndParseScan } from '../../utils/scanParserUtils';
import { Modal } from '../common/Modal';
import { computeChecklistProgress, isSkippedUnchecked, skippedUncheckedIdsFor } from '../../utils/checklistProgress';
import { exportChecklistToMarkdown } from '../../utils/checklistMarkdownExporter';
import { evaluateRabbitHoleStatus } from '../../utils/rabbitHoleDetector';
import { interpolateCommand, playCyberSound, triggerRootCelebration, safeCopyToClipboard } from '../../utils/helpers';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import { phaseSectionId } from '../methodology/PhaseNav';
import { NextUpCard } from '../methodology/NextUpCard';
import { splitBranchTitle } from '../../utils/methodologyDisplay';

interface ChecklistWorkspaceProps {
  machine: Machine;
  onOpenInWriteup?: () => void;
  /** 'methodology' swaps the "Current objective" breadcrumb for the Next up focus card. */
  variant?: 'default' | 'methodology';
  /** Controlled accordion state, set by an external PhaseNav (methodology variant only). */
  expandedPhaseId?: string;
  onPhaseExpand?: (phaseId: string) => void;
}

export const ChecklistWorkspace: React.FC<ChecklistWorkspaceProps> = ({
  machine,
  variant = 'default',
  expandedPhaseId: externalExpandedPhaseId,
  onPhaseExpand,
}) => {
  const {
    setMachineOpenPorts,
    setChecklistItemStatus,
    setChecklistItemNotes,
    resetMachineChecklist,
    globalVars,
    soundEnabled,
  } = useCtfStore(
    useShallow((s) => ({
      setMachineOpenPorts: s.setMachineOpenPorts,
      setChecklistItemStatus: s.setChecklistItemStatus,
      setChecklistItemNotes: s.setChecklistItemNotes,
      resetMachineChecklist: s.resetMachineChecklist,
      globalVars: s.globalVars,
      soundEnabled: s.soundEnabled,
    }))
  );

  // Scope {TARGET_IP} strictly to this machine's own IP (never borrow stale globalVars.targetIp
  // for non-active boxes without an IP; live `isActive` boxes still use globalVars.targetIp).
  const effectiveVars = useMemo(() => {
    const resolvedIp = resolveMachineTargetIp({ ip: machine.ip, isActive: machine.isActive }, globalVars.targetIp);
    return resolvedIp === globalVars.targetIp ? globalVars : { ...globalVars, targetIp: resolvedIp };
  }, [globalVars, machine.ip, machine.isActive]);

  const [internalExpandedPhaseId, setInternalExpandedPhaseId] = useState<string>('phase-01-surface-mapping');
  const expandedPhaseId = externalExpandedPhaseId !== undefined ? externalExpandedPhaseId : internalExpandedPhaseId;
  const setExpandedPhaseId = (id: string) => {
    if (onPhaseExpand) onPhaseExpand(id);
    else setInternalExpandedPhaseId(id);
  };
  const [nmapModalOpen, setNmapModalOpen] = useState(false);
  const [nmapInputText, setNmapInputText] = useState('');
  const [customPortInput, setCustomPortInput] = useState('');
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const [notesOpenMap, setNotesOpenMap] = useState<Record<string, boolean>>({});
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const openPorts = useMemo(() => machine.openPorts || [], [machine.openPorts]);
  const checklist = machine.checklist;
  const itemsState = useMemo(() => checklist?.itemsState || {}, [checklist?.itemsState]);
  const activeItemId = checklist?.activeItemId;

  // Generate applicable methodology phases based on OS and detected ports
  const applicablePhases = useMemo(() => {
    return generateApplicablePhases(machine, openPorts);
  }, [machine, openPorts]);

  const hiddenNote = useMemo(() => hiddenItemsMessage(applicablePhases, machine.os), [applicablePhases, machine.os]);

  // Rabbit hole status evaluation
  const rabbitHoleEval = useMemo(() => {
    return evaluateRabbitHoleStatus(machine, 30);
  }, [machine]);

  // Items added after a machine was finished stay out of its totals and "next up" (see checklistProgress).
  const skipUnchecked = useMemo(() => skippedUncheckedIdsFor({ status: machine.status }), [machine.status]);

  // Compute overall statistics
  const stats = useMemo(
    () => computeChecklistProgress(applicablePhases, itemsState, skipUnchecked),
    [applicablePhases, itemsState, skipUnchecked]
  );

  // Determine current active objective breadcrumb
  const currentBreadcrumb = useMemo(() => {
    if (!activeItemId) return null;
    for (const phase of applicablePhases) {
      for (const subcat of phase.subcategories) {
        const item = subcat.items.find((i) => i.id === activeItemId);
        if (item) {
          return {
            phaseTitle: `Phase 0${phase.phaseNumber}`,
            subcatTitle: subcat.title.replace(/^Branch [A-Z]:\s*/, ''),
            itemTitle: item.title,
          };
        }
      }
    }
    return null;
  }, [activeItemId, applicablePhases]);

  // "Next up" focus item for the methodology checklist variant: the active item if it's still
  // actionable, otherwise the first not-done/not-n/a item in phase order. `null` means the card
  // doesn't apply here (wrong variant, or an active-target machine where edits are no-ops).
  // `{ phase: null, item: null }` means every applicable item is done or n/a.
  const nextUpInfo = useMemo(() => {
    if (variant !== 'methodology' || machine.isActive) return null;

    const isActionable = (itemId: string) => {
      const status = itemsState[itemId]?.status || 'todo';
      return status !== 'done' && status !== 'na' && !isSkippedUnchecked(skipUnchecked, itemId, status);
    };

    if (activeItemId && isActionable(activeItemId)) {
      for (const phase of applicablePhases) {
        for (const subcat of phase.subcategories) {
          const item = subcat.items.find((i) => i.id === activeItemId);
          if (item) return { phase, item };
        }
      }
    }

    for (const phase of applicablePhases) {
      for (const subcat of phase.subcategories) {
        for (const item of subcat.items) {
          if (isActionable(item.id)) return { phase, item };
        }
      }
    }

    return { phase: null, item: null };
  }, [variant, machine.isActive, activeItemId, applicablePhases, itemsState, skipUnchecked]);

  // Port management handlers
  const handleTogglePort = (port: number) => {
    let nextPorts: number[];
    if (openPorts.includes(port)) {
      nextPorts = openPorts.filter((p) => p !== port);
    } else {
      nextPorts = [...openPorts, port].sort((a, b) => a - b);
    }
    setMachineOpenPorts(machine.id, nextPorts);
    if (soundEnabled) playCyberSound('toggle');
  };

  const handleAddCustomPort = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseInt(customPortInput.trim(), 10);
    if (!isNaN(p) && p >= 1 && p <= 65535 && !openPorts.includes(p)) {
      const nextPorts = [...openPorts, p].sort((a, b) => a - b);
      setMachineOpenPorts(machine.id, nextPorts);
      setCustomPortInput('');
      if (soundEnabled) playCyberSound('click');
    }
  };

  const handleApplyNmapScan = () => {
    if (!nmapInputText.trim()) return;
    const ports = detectAndParseScan(nmapInputText)?.ports.map((p) => p.port) ?? [];
    if (ports.length > 0) {
      const merged = Array.from(new Set([...openPorts, ...ports])).sort((a, b) => a - b);
      setMachineOpenPorts(machine.id, merged);
      setNmapModalOpen(false);
      setNmapInputText('');
      if (soundEnabled) playCyberSound('root');
    }
  };

  const handleStatusClick = (itemId: string, nextStatus: ChecklistItemStatus) => {
    setChecklistItemStatus(machine.id, itemId, nextStatus);
    if (nextStatus === 'done') {
      if (soundEnabled) playCyberSound('toggle');
      // If reached 100% celebration
      if (stats.completed + 1 >= stats.activeTotal && stats.activeTotal > 0) {
        triggerRootCelebration();
        if (soundEnabled) playCyberSound('root');
      }
    } else {
      if (soundEnabled) playCyberSound('click');
    }
  };

  const handleCopySnippet = (rawSnippet: string, copyKey: string) => {
    const interpolated = interpolateCommand(rawSnippet, effectiveVars);
    void safeCopyToClipboard(interpolated);
    toast.success('Command copied to clipboard');
    setCopiedItemId(copyKey);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedItemId(null), 2000);
  };

  const handleExportMarkdown = () => {
    const md = exportChecklistToMarkdown(machine);
    void safeCopyToClipboard(md);
    toast.success('Checklist markdown copied');
    setCopiedMarkdown(true);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedMarkdown(false), 2500);
  };

  const handleDownloadMarkdown = () => {
    const md = exportChecklistToMarkdown(machine);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${machine.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-attack-checklist.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (soundEnabled) playCyberSound('root');
  };

  const commonPortPresets = [
    { label: 'Web (80, 443)', ports: [80, 443] },
    { label: 'SMB (445)', ports: [445] },
    { label: 'SSH (22)', ports: [22] },
    { label: 'WinRM / RDP', ports: [5985, 3389] },
    { label: 'SQL (1433, 3306)', ports: [1433, 3306] },
    { label: 'AD / LDAP (88, 389)', ports: [88, 389] },
    { label: 'DNS / SNMP', ports: [53, 161] },
  ];

  return (
    <div className="space-y-4 text-xs text-primary">
      
      {/* SECTION 1: TOP TACTICAL BREADCRUMB & PROGRESS HUD */}
      <div className="p-3.5 rounded-2xl border border-subtle bg-surface-card machined-edge space-y-3">
        
        {/* Breadcrumb Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-2.5">
          {variant === 'methodology' && !machine.isActive ? (
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-muted" />
              <span className="text-[11px] text-muted font-semibold">Live checklist</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-muted" />
              <span className="text-[11px] text-muted font-semibold ">
                Current objective:
              </span>
              {currentBreadcrumb ? (
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className="text-secondary ">{currentBreadcrumb.phaseTitle}</span>
                  <span className="text-muted">➔</span>
                  <span className="text-callout-warn-fg">{currentBreadcrumb.subcatTitle}</span>
                  <span className="text-muted">➔</span>
                  <span className="text-primary font-semibold">{currentBreadcrumb.itemTitle}</span>
                </div>
              ) : (
                <span className="text-xs text-muted italic">
                  Standby. Select a micro-task to set active engagement focus.
                </span>
              )}
            </div>
          )}

          {/* Quick Export / Reset Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportMarkdown}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-card border border-subtle hover:border-strong text-secondary text-[11px] transition-[transform,background-color,border-color,color] active:scale-[0.98]"
              title="Copy Obsidian / GitBook formatted Markdown checklist"
            >
              {copiedMarkdown ? (
                <>
                  <Check className="w-3 h-3 text-callout-success-fg" />
                  <span className="text-callout-success-fg font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-muted " />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownloadMarkdown}
              className="p-1 rounded-lg bg-surface-card border border-subtle hover:border-callout-success-border text-muted hover:text-callout-success-fg transition-[transform,background-color,border-color,color] active:scale-[0.98]"
              title="Download .md checklist file"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={async () => {
                const ok = await confirmAction({
                  title: `Reset checklist for ${machine.name}?`,
                  body: 'All task progress and notes for this target will be cleared.',
                  confirmLabel: 'Reset',
                  tone: 'danger',
                });
                if (ok) {
                  resetMachineChecklist(machine.id);
                  if (soundEnabled) playCyberSound('root');
                }
              }}
              className="p-1 rounded-lg bg-surface-card border border-subtle text-muted hover:text-callout-danger-fg transition-[transform,background-color,border-color,color] active:scale-[0.98]"
              title="Reset Checklist Progress"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-primary flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-callout-success-fg" /> Methodology completion
            </span>
            <span className="text-callout-success-fg font-mono tabular-nums">
              {stats.completed} / {stats.activeTotal} Tasks ({stats.percentage}%)
            </span>
          </div>

          <div className="w-full bg-surface-elevated h-2 rounded-full border border-subtle overflow-hidden">
            <m.div
              initial={{ width: 0 }}
              animate={{ width: `${stats.percentage}%` }}
              transition={TACTICAL_SPRING}
              className="h-full bg-callout-success-fg"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-muted font-mono tabular-nums pt-0.5">
            <span>Completed: <strong className="text-callout-success-fg">{stats.completed}</strong></span>
            <span>In Progress: <strong className="text-secondary">{stats.inProgress}</strong></span>
            <span>Pending: <strong className="text-callout-warn-fg">{stats.activeTotal - stats.completed - stats.inProgress}</strong></span>
            <span>N/A: <strong className="text-muted">{stats.na}</strong></span>
          </div>
          {hiddenNote && <p className="text-[11px] text-muted pt-0.5">{hiddenNote}</p>}
        </div>

      </div>

      {/* SECTION 1.5: NEXT UP FOCUS CARD (methodology variant only; hidden for active-target machines) */}
      {nextUpInfo && (
        <NextUpCard
          phaseNumber={nextUpInfo.phase?.phaseNumber ?? null}
          phaseTitle={nextUpInfo.phase?.title ?? null}
          item={nextUpInfo.item}
          interpolatedCommands={nextUpInfo.item?.commandSnippets.map((s) => interpolateCommand(s, effectiveVars))}
          copiedKey={copiedItemId}
          onCopy={handleCopySnippet}
          onMarkDone={(itemId) => handleStatusClick(itemId, 'done')}
          onStart={(itemId) => handleStatusClick(itemId, 'in_progress')}
        />
      )}

      {/* SECTION 2: HEURISTIC RABBIT-HOLE WARNING & DEAD-END FALLBACK BANNER */}
      {rabbitHoleEval.isRabbitHole && (
        <m.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 rounded-2xl border border-callout-warn-border bg-callout-warn-bg flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 max-w-xl">
            <AlertTriangle className="w-5 h-5 text-callout-warn-fg flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold text-primary text-xs block">
                Heuristic alert: potential rabbit hole detected ({rabbitHoleEval.elapsedMinutes}m elapsed)
              </span>
              <p className="text-[11px] text-muted leading-relaxed mt-0.5">
                {rabbitHoleEval.message}
              </p>
            </div>
          </div>

          {rabbitHoleEval.recommendedFallback && (
            <button
              onClick={() => {
                if (rabbitHoleEval.recommendedFallback) {
                  setChecklistItemStatus(machine.id, rabbitHoleEval.recommendedFallback.id, 'in_progress');
                  if (soundEnabled) playCyberSound('root');
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-callout-warn-fg text-surface-base font-semibold text-xs transition-[transform,box-shadow,background-color,border-color,color] active:scale-[0.98]"
            >
              <span>Dead-End Fallback:</span>
              <span className="underline truncate max-w-[180px]">
                {rabbitHoleEval.recommendedFallback.title}
              </span>
            </button>
          )}
        </m.div>
      )}

      {/* SECTION 3: OPEN PORTS PROFILER & SERVICE BRANCH INJECTOR */}
      <div className="p-3.5 rounded-2xl border border-subtle bg-surface-card machined-edge space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-muted " />
            <span className="font-semibold text-primary text-xs ">
              Service branching & open ports
            </span>
            <span className="text-[11px] text-muted tabular-nums">
              ({openPorts.length} detected ports)
            </span>
          </div>

          {/* Import Nmap Scan Button */}
          <button
            onClick={() => setNmapModalOpen(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-card border border-subtle text-secondary hover:bg-accent hover:text-on-accent text-xs font-semibold transition-[transform,box-shadow,background-color,border-color,color] active:scale-[0.98]"
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>Import Nmap Scan</span>
          </button>
        </div>

        {/* Quick Port Presets Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted font-semibold mr-1">
            Quick Toggle:
          </span>
          {commonPortPresets.map((preset) => {
            const hasAny = preset.ports.some((p) => openPorts.includes(p));
            return (
              <button
                key={preset.label}
                onClick={() => {
                  if (hasAny) {
                    // Remove
                    const updated = openPorts.filter((p) => !preset.ports.includes(p));
                    setMachineOpenPorts(machine.id, updated);
                  } else {
                    // Add
                    const updated = Array.from(new Set([...openPorts, ...preset.ports])).sort((a, b) => a - b);
                    setMachineOpenPorts(machine.id, updated);
                  }
                  if (soundEnabled) playCyberSound('toggle');
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-[transform,background-color,border-color,color] active:scale-[0.98] ${
                  hasAny
                    ? 'bg-surface-sunken text-secondary border-subtle'
                    : 'bg-surface-card border-subtle text-muted hover:text-primary'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Active Open Ports Badges & Custom Add */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {openPorts.length === 0 ? (
            <span className="text-[11px] text-muted italic">
              No open ports assigned yet. Click a quick toggle above or paste your Nmap output to inject service-specific tasks.
            </span>
          ) : (
            openPorts.map((p) => (
              <span
                key={p}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-card border border-subtle text-callout-success-fg font-semibold text-xs group"
              >
                <span>Port {p}</span>
                <button
                  type="button"
                  onClick={() => handleTogglePort(p)}
                  className="text-muted hover:text-callout-danger-fg ml-0.5"
                  title="Remove port"
                  aria-label={`Remove port ${p}`}
                >
                  ✕
                </button>
              </span>
            ))
          )}

          {/* Add Port Field */}
          <form onSubmit={handleAddCustomPort} className="flex items-center gap-1.5 ml-auto">
            <input
              id="custom-port-input"
              name="custom-port"
              aria-label="Custom Port Number"
              type="number"
              min="1"
              max="65535"
              value={customPortInput}
              onChange={(e) => setCustomPortInput(e.target.value)}
              placeholder="+ Port..."
              className="font-mono tabular-nums w-28 bg-surface-card px-2.5 py-1 rounded-lg border border-subtle text-primary text-xs focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="p-1.5 rounded-lg bg-surface-card border border-subtle text-muted hover:text-primary transition-[transform,background-color,border-color,color] active:scale-[0.98]"
              title="Add Port"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* SECTION 4: THE 8-PHASE METHODOLOGY ACCORDION WORKSPACE */}
      <div className="space-y-3">
        {applicablePhases.map((phase) => {
          const isExpanded = expandedPhaseId === phase.id;

          // Phase statistics
          let phaseItemsCount = 0;
          let phaseDoneCount = 0;
          phase.subcategories.forEach((sub) => {
            sub.items.forEach((it) => {
              const s = itemsState[it.id]?.status || 'todo';
              if (isSkippedUnchecked(skipUnchecked, it.id, s)) return;
              if (s !== 'na') phaseItemsCount++;
              if (s === 'done') phaseDoneCount++;
            });
          });

          const phasePct = phaseItemsCount > 0 ? Math.round((phaseDoneCount / phaseItemsCount) * 100) : 0;

          return (
            <div
              key={phase.id}
              id={phaseSectionId(phase.id)}
              className="rounded-2xl border border-subtle bg-surface-card overflow-hidden transition-[box-shadow,background-color,border-color,color]"
            >
              {/* Phase Header Accordion Trigger */}
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setExpandedPhaseId(isExpanded ? '' : phase.id)}
                className={`w-full flex items-center justify-between p-3.5 text-left transition-colors ${
                  isExpanded ? 'bg-surface-card border-b border-subtle' : 'hover:bg-surface-card'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-surface-elevated border border-subtle text-secondary font-semibold text-xs">
                    0{phase.phaseNumber}
                  </div>
                  <div>
                    <div className="font-semibold text-primary text-xs sm:text-sm flex items-center gap-2">
                      <span>{phase.title}</span>
                      {phasePct === 100 && (
                        <span className="text-[11px] px-1.5 py-0.2 rounded bg-callout-success-bg border border-callout-success-border text-callout-success-fg font-semibold">
                          Completed
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted mt-0.5">{phase.subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Mini Phase Progress Bar */}
                  <div className="hidden sm:flex items-center gap-2">
                    <div className="w-24 bg-surface-elevated h-1.5 rounded-full border border-subtle overflow-hidden">
                      <div
                        className="h-full bg-callout-success-fg transition-colors duration-300"
                        style={{ width: `${phasePct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-callout-success-fg font-semibold w-9 text-right">
                      {phasePct}%
                    </span>
                  </div>

                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-muted" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-muted" />
                  )}
                </div>
              </button>

              {/* Phase Subcategories & Micro-Tasks (CSS grid-rows accordion avoids JS height:'auto' layout thrash) */}
              <div
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
                  isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden">
                  {isExpanded && (
                    <div className="overflow-hidden p-3.5 space-y-4 bg-surface-sunken/40">
                    {phase.subcategories.map((subcat) => {
                      const { letter: subcatLetter, label: subcatLabel } = splitBranchTitle(subcat.title);
                      return (
                      <div key={subcat.id} className="space-y-2">
                        {/* Subcategory Header */}
                        <div className="flex items-center justify-between border-b border-subtle/70 pb-1 text-[11px] font-semibold text-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            {subcatLetter && (
                              <span className="font-mono text-[11px] text-muted" aria-hidden="true">{subcatLetter}</span>
                            )}
                            <span>{subcatLabel}</span>
                          </span>
                          {subcat.serviceBranch && subcat.serviceBranch !== 'universal' && (
                            <span className="text-[11px] px-1.5 py-0.2 rounded bg-accent-muted border border-subtle text-secondary">
                              {subcat.serviceBranch}
                            </span>
                          )}
                        </div>

                        {/* Subcategory Items */}
                        <div className="space-y-1.5">
                          {subcat.items.map((item) => {
                            const itemRecord = itemsState[item.id];
                            const status: ChecklistItemStatus = itemRecord?.status || 'todo';
                            const isCurrentActive = activeItemId === item.id;
                            const isNotesOpen = Boolean(notesOpenMap[item.id]);

                            return (
                              <div
                                key={item.id}
                                className={`p-3 rounded-lg border transition-colors ${
                                  isCurrentActive
                                    ? 'bg-surface-card border-subtle ring-1 ring-accent'
                                    : status === 'done'
                                    ? 'bg-surface-card border-callout-success-border'
                                    : status === 'na'
                                    ? 'bg-surface-elevated border-subtle opacity-60'
                                    : 'bg-surface-card border-subtle hover:border-subtle'
                                }`}
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  {/* Left: 4-State Cycle Button & Title */}
                                  <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        // Cycle through states: todo -> in_progress -> done -> na -> todo
                                        const next: ChecklistItemStatus =
                                          status === 'todo'
                                            ? 'in_progress'
                                            : status === 'in_progress'
                                            ? 'done'
                                            : status === 'done'
                                            ? 'na'
                                            : 'todo';
                                        handleStatusClick(item.id, next);
                                      }}
                                      className="mt-0.5 p-1 rounded-lg hover:bg-surface-elevated transition-[transform,background-color,border-color,color] active:scale-[0.98]"
                                      title={`Current: ${status.toUpperCase()} (Click to toggle)`}
                                      aria-label={`Cycle status for ${item.title} (currently ${status.replace('_', ' ')})`}
                                    >
                                      {status === 'done' ? (
                                        <CheckCircle2 className="w-4 h-4 text-callout-success-fg" />
                                      ) : status === 'in_progress' ? (
                                        <Clock className="w-4 h-4 text-muted" />
                                      ) : status === 'na' ? (
                                        <MinusCircle className="w-4 h-4 text-muted" />
                                      ) : (
                                        <Circle className="w-4 h-4 text-muted hover:text-primary" />
                                      )}
                                    </button>

                                    <div>
                                      <div
                                        className={`font-semibold text-xs transition-colors ${
                                          status === 'done'
                                            ? 'text-callout-success-fg line-through opacity-85'
                                            : status === 'in_progress'
                                            ? 'text-primary font-semibold'
                                            : status === 'na'
                                            ? 'text-muted line-through'
                                            : 'text-primary '
                                        }`}
                                      >
                                        {item.title}
                                      </div>
                                      {item.description && (
                                        <div className="text-[11px] text-muted mt-0.5">
                                          {item.description}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Right: State Selector Pills & Action Buttons */}
                                  <div className="flex items-center gap-1.5 text-[11px]">
                                    {/* State Switcher Buttons */}
                                    <div className="flex items-center gap-1 bg-surface-elevated p-0.5 rounded-lg border border-subtle">
                                      <button
                                        onClick={() => handleStatusClick(item.id, 'todo')}
                                        className={`px-2 min-h-6 rounded-md transition-[transform,background-color,border-color,color] active:scale-[0.98] [@media(pointer:coarse)]:min-h-11 ${
                                          status === 'todo'
                                            ? 'bg-surface-card text-primary font-semibold border border-subtle'
                                            : 'text-muted hover:text-primary'
                                        }`}
                                      >
                                        Todo
                                      </button>
                                      <button
                                        onClick={() => handleStatusClick(item.id, 'in_progress')}
                                        className={`px-2 min-h-6 rounded-md transition-[transform,background-color,border-color,color] active:scale-[0.98] [@media(pointer:coarse)]:min-h-11 ${
                                          status === 'in_progress'
                                            ? 'bg-surface-sunken text-secondary font-semibold border border-subtle'
                                            : 'text-muted hover:text-primary'
                                        }`}
                                      >
                                        In-Progress
                                      </button>
                                      <button
                                        onClick={() => handleStatusClick(item.id, 'done')}
                                        className={`px-2 min-h-6 rounded-md transition-[transform,background-color,border-color,color] active:scale-[0.98] [@media(pointer:coarse)]:min-h-11 ${
                                          status === 'done'
                                            ? 'bg-callout-success-bg text-callout-success-fg font-semibold border border-callout-success-border'
                                            : 'text-muted hover:text-primary'
                                        }`}
                                      >
                                        Done
                                      </button>
                                      <button
                                        onClick={() => handleStatusClick(item.id, 'na')}
                                        className={`px-2 min-h-6 rounded-md transition-[transform,background-color,border-color,color] active:scale-[0.98] [@media(pointer:coarse)]:min-h-11 ${
                                          status === 'na'
                                            ? 'bg-surface-hover text-secondary font-semibold'
                                            : 'text-muted hover:text-primary'
                                        }`}
                                      >
                                        N/A
                                      </button>
                                    </div>

                                    {/* Toggle Notes Drawer Button */}
                                    <button
                                      type="button"
                                      aria-expanded={isNotesOpen}
                                      onClick={() =>
                                        setNotesOpenMap((prev) => ({
                                          ...prev,
                                          [item.id]: !prev[item.id],
                                        }))
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border transition-[transform,background-color,border-color,color] active:scale-[0.98] ${
                                        itemRecord?.notes
                                          ? 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg font-semibold'
                                          : 'bg-surface-card border-subtle text-muted hover:text-primary'
                                      }`}
                                    >
                                      {itemRecord?.notes ? (
                                        <>
                                          <FileText className="w-3 h-3" aria-hidden="true" />
                                          <span>Note</span>
                                        </>
                                      ) : (
                                        '+ Note'
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {/* Command Snippet Preview */}
                                {item.commandSnippets.map((snippet, snippetIndex) => {
                                  const copyKey = `${item.id}#${snippetIndex}`;
                                  const interpolatedSnippet = interpolateCommand(snippet, effectiveVars);
                                  return (
                                  <div key={copyKey} className="mt-2 flex items-center justify-between gap-2 p-2 rounded-lg bg-surface-card border border-subtle text-[11px] font-mono">
                                    <span className={`text-primary select-text ${interpolatedSnippet.includes('\n') ? 'whitespace-pre-wrap break-all' : 'truncate'}`}>
                                      {interpolatedSnippet}
                                    </span>
                                    <button
                                      onClick={() => handleCopySnippet(snippet, copyKey)}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-card hover:bg-surface-elevated border border-subtle text-muted hover:text-primary flex-shrink-0 transition-[transform,box-shadow,background-color,border-color,color] active:scale-[0.98]"
                                      title="Copy interpolated command"
                                    >
                                      {copiedItemId === copyKey ? (
                                        <>
                                          <Check className="w-3 h-3 text-callout-success-fg" />
                                          <span className="text-callout-success-fg font-semibold">Copied</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3 h-3" />
                                          <span>Copy</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  );
                                })}

                                {/* Inline Field Notes Drawer */}
                                {isNotesOpen && (
                                  <div className="mt-2 pt-2 border-t border-subtle">
                                    <textarea
                                      id={`checklist-notes-${machine.id}-${item.id}`}
                                      name={`checklist-notes-${item.id}`}
                                      aria-label="Record task notes, credentials, or parameters"
                                      rows={2}
                                      value={itemRecord?.notes || ''}
                                      onChange={(e) =>
                                        setChecklistItemNotes(machine.id, item.id, e.target.value)
                                      }
                                      placeholder="Record discovered credentials, parameters, or scan snippets for this task..."
                                      className="w-full bg-surface-card p-2.5 rounded-lg border border-subtle text-primary text-[11px] focus:outline-none focus:border-accent resize-none"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      );
                    })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: IMPORT NMAP SCAN RESULTS */}
      <Modal
        open={nmapModalOpen}
        onClose={() => setNmapModalOpen(false)}
        labelledBy="nmap-import-title"
        size="lg"
        zIndex="modalNested"
        closeOnBackdrop={false}
        className="!bg-surface-inverse/80"
        panelClassName="!max-w-xl !shadow-2xl"
      >
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-subtle pb-2.5">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-muted " />
                <h3 id="nmap-import-title" className="font-semibold text-primary text-sm">Import Nmap scan output</h3>
              </div>
              <button
                aria-label="Close Nmap import"
                onClick={() => setNmapModalOpen(false)}
                className="p-1 rounded-lg text-muted hover:text-primary transition-[transform,background-color,border-color,color] active:scale-[0.98]"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted">
              Paste the stdout of your Nmap scan (e.g. <code className="text-primary ">nmap -sC -sV</code>). The parser will extract all open TCP/UDP ports and dynamically inject the corresponding methodology branches!
            </p>

            <textarea
              id="nmap-import-textarea"
              name="nmap-import-text"
              aria-label="Paste Nmap scan stdout"
              rows={8}
              value={nmapInputText}
              onChange={(e) => setNmapInputText(e.target.value)}
              placeholder={`22/tcp   open  ssh     OpenSSH 8.2p1\n80/tcp    http    Apache httpd 2.4.41\n445/tcp   microsoft-ds\n1433/tcp  ms-sql-s`}
              className="w-full bg-surface-card p-3 rounded-lg border border-subtle text-primary text-xs font-mono focus:outline-none focus:border-accent resize-none"
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-subtle">
              <button
                onClick={() => setNmapModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-surface-elevated border border-subtle text-muted hover:text-primary text-xs transition-[transform,background-color,border-color,color] active:scale-[0.98]"
              >
                Cancel
              </button>
              <button
                onClick={handleApplyNmapScan}
                disabled={!nmapInputText.trim()}
                className="px-4 py-2 rounded-lg bg-accent text-on-accent font-semibold text-xs transition-[transform,box-shadow,background-color,border-color,color] active:scale-[0.98] disabled:opacity-50"
              >
                Extract Ports & Update Checklist
              </button>
            </div>
          </div>
      </Modal>

    </div>
  );
};
