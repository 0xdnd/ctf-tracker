import { ScrollFade } from '../components/common/ScrollFade';
import React, { useEffect, useState, useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { 
  Compass, 
  Search, 
  Copy, 
  Check, 
  ChevronDown, 
  ChevronRight, 
  Download, 
  Sparkles, 
  Layers, 
  Globe, 
  FolderLock, 
  Key, 
  Database, 
  Network, 
  Cpu, 
  ExternalLink,
  BookOpen,
  CheckCircle2,
  ListChecks,
  Plus,
  Terminal,
  Code,
  Filter,
  ShieldAlert,
  X
} from 'lucide-react';
import { useCtfStore } from '../store/useCtfStore';
import { resolveMachineTargetIp, useEffectiveGlobalVars } from '../hooks/useActiveTargetIp';
import { 
  MASTER_METHODOLOGY_FRAMEWORK, 
  SERVICE_BRANCHES, 
  generateApplicablePhases 
} from '../data/methodologyFramework';
import { PHASE_COUNT, PHASE_COUNT_WORD } from '../data/catalogStats';
import { hiddenItemsMessage } from '../utils/hiddenItems';
import { ServiceBranchType } from '../types/checklist';
import { playCyberSound, safeCopyToClipboard } from '../utils/helpers';
import { resolveTemplate, contextFromGlobalVars } from '../utils/variableSubstitution';
import { isNtHash, encodeUtf16LeBase64 } from '../utils/shellEncoders';
import { toast } from '../store/useToastStore';
import { PlatformIcon } from '../components/common/PlatformBadge';
import { CyberSelect } from '../components/common/CyberSelect';
import { PageHeader } from '../components/common/PageHeader';
import { CyberButton } from '../components/common/CyberButton';
import { CompactIconButton } from '../components/common/CompactIconButton';
import { SegmentedControl, type SegmentedOption } from '../components/common/SegmentedControl';
import { FilterChip } from '../components/common/FilterChip';
import { ChecklistWorkspace } from '../components/checklist/ChecklistWorkspace';
import { GlobalHudVarsBar } from '../components/methodology/GlobalHudVarsBar';
import { FileTransferCheatsheet } from '../components/methodology/FileTransferCheatsheet';
import { TtyStabilizationCheatsheet } from '../components/methodology/TtyStabilizationCheatsheet';
import { PowerShellEncoderTool } from '../components/methodology/PowerShellEncoderTool';
import { PhaseNav, phaseSectionId } from '../components/methodology/PhaseNav';
import { EmptyState } from '../components/common/EmptyState';
import { useShallow } from 'zustand/react/shallow';
import { TACTICAL_SPRING } from '../utils/motionTokens';
import { EASE_OUT } from '../utils/motion';
import { SyntaxHighlightedCommand } from '../components/common/SyntaxHighlightedCommand';
import { splitBranchTitle, shortenBranchLabel } from '../utils/methodologyDisplay';
import { computeChecklistProgress, skippedUncheckedIdsFor } from '../utils/checklistProgress';

const SHORT_PHASE_RAIL_LABELS: Record<string, string> = {
  'phase-01-surface-mapping': 'Recon & Port Sweep',
  'phase-02-service-enumeration': 'Service Inspection',
  'phase-03-threat-modeling': 'Vuln & CVE Mapping',
  'phase-04-initial-access': 'Initial Access',
  'phase-05-shell-stabilization': 'Shell & TTY Audit',
  'phase-06-internal-recon': 'Internal Recon',
  'phase-07-privilege-escalation': 'Privilege Escalation',
  'phase-08-post-exploitation': 'Post-Exploitation',
};

const shortPhaseNavLabel = (phase: { id: string; subtitle: string }): string =>
  SHORT_PHASE_RAIL_LABELS[phase.id] ?? phase.subtitle;

export const MethodologyPage: React.FC = () => {
  const navigate = useNavigate();
  const { 
    machines, 
    activeTargetId, 
    globalVars, 
    soundEnabled,
    setActiveTarget,
    startTimer,
    setNewMachineModalOpen
  } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      activeTargetId: s.activeTargetId,
      globalVars: s.globalVars,
      soundEnabled: s.soundEnabled,
      setActiveTarget: s.setActiveTarget,
      startTimer: s.startTimer,
      setNewMachineModalOpen: s.setNewMachineModalOpen,
    }))
  );

  const [viewMode, setViewMode] = useState<'playbook' | 'checklist' | 'transfers' | 'tty' | 'encoder'>('playbook');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedPhaseNumber, setSelectedPhaseNumber] = useState<number | 'all'>('all');
  const [selectedBranch, setSelectedBranch] = useState<ServiceBranchType | 'all'>('all');
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({
    'phase-01-surface-mapping': true,
    'phase-02-service-enumeration': true,
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedPsId, setCopiedPsId] = useState<string | null>(null);
  const [copiedAllMd, setCopiedAllMd] = useState(false);
  const [targetContextId, setTargetContextId] = useState<string | 'universal'>('universal');

  // Selected Target for context-aware highlighting
  const contextMachine = useMemo(() => {
    if (targetContextId === 'universal') return null;
    return machines.find(m => m.id === targetContextId) || null;
  }, [targetContextId, machines]);

  // Selected context machine strictly owns its IP; otherwise follow the engaged target / global RHOST.
  const engagedVars = useEffectiveGlobalVars(globalVars);
  const effectiveGlobalVars = useMemo(() => {
    if (!contextMachine) return engagedVars;
    const contextIp = resolveMachineTargetIp(contextMachine, globalVars.targetIp);
    return contextIp === globalVars.targetIp ? globalVars : { ...globalVars, targetIp: contextIp };
  }, [contextMachine, engagedVars, globalVars]);
  const substitutionContext = useMemo(
    () => contextFromGlobalVars(effectiveGlobalVars),
    [effectiveGlobalVars]
  );

  const isNtHashCred = Boolean(globalVars.cred && isNtHash(globalVars.cred));

  const formatMethodologyCommand = (commandSnippet: string): string => {
    let finalCmd = resolveTemplate(commandSnippet, substitutionContext, { legacyAliases: true }).text;
    if (isNtHashCred && globalVars.cred) {
      const hash = globalVars.cred;
      // Automatic Pass-The-Hash switching for NT hashes
      finalCmd = finalCmd.replace(/-p\s+["']?\{PASSWORD\}["']?/gi, `-H ${hash}`);
      finalCmd = finalCmd.replace(/-p\s+["']?\{CRED\}["']?/gi, `-H ${hash}`);
      if (finalCmd.includes('impacket-') && finalCmd.includes(':{PASSWORD}')) {
        finalCmd = finalCmd.replace(':{PASSWORD}', ` -hashes :${hash}`);
      }
    }
    return finalCmd;
  };

  // Active target resolution for live checklist execution.
  // No silent default: with nothing explicitly chosen, the checklist renders an empty state.
  const activeTargetMachine = useMemo(() => {
    if (contextMachine) return contextMachine;
    if (activeTargetId) return machines.find(m => m.id === activeTargetId) || null;
    return null;
  }, [contextMachine, activeTargetId, machines]);

  // Phase navigator state for the checklist view (mirrors ChecklistWorkspace's own accordion
  // when lifted into a controlled PhaseNav).
  const [checklistExpandedPhaseId, setChecklistExpandedPhaseId] = useState<string>('phase-01-surface-mapping');
  const [, setChecklistSelectedPhase] = useState<number | 'all'>('all');

  useEffect(() => {
    setChecklistExpandedPhaseId('phase-01-surface-mapping');
    setChecklistSelectedPhase('all');
  }, [activeTargetMachine?.id]);

  const checklistApplicablePhases = useMemo(() => {
    if (!activeTargetMachine) return [];
    return generateApplicablePhases(activeTargetMachine, activeTargetMachine.openPorts || []);
  }, [activeTargetMachine]);

  const checklistProgressByPhaseId = useMemo(() => {
    const itemsState = activeTargetMachine?.checklist?.itemsState;
    const skip = activeTargetMachine ? skippedUncheckedIdsFor(activeTargetMachine) : undefined;
    const map: Record<string, { done: number; total: number }> = {};
    checklistApplicablePhases.forEach((phase) => {
      const { completed, activeTotal } = computeChecklistProgress([phase], itemsState, skip);
      map[phase.id] = { done: completed, total: activeTotal };
    });
    return map;
  }, [checklistApplicablePhases, activeTargetMachine]);

  // Compute phases based on context machine (or full universal framework)
  const displayPhases = useMemo(() => {
    if (contextMachine) {
      return generateApplicablePhases(contextMachine, contextMachine.openPorts || []);
    }
    return MASTER_METHODOLOGY_FRAMEWORK;
  }, [contextMachine]);

  const hiddenNote = useMemo(
    () => (contextMachine ? hiddenItemsMessage(displayPhases, contextMachine.os) : null),
    [contextMachine, displayPhases]
  );

  // Toggle Phase Expansion
  const togglePhase = (phaseId: string) => {
    setExpandedPhases(prev => ({
      ...prev,
      [phaseId]: !prev[phaseId]
    }));
    if (soundEnabled) playCyberSound('toggle');
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    displayPhases.forEach(p => { all[p.id] = true; });
    setExpandedPhases(all);
  };

  const collapseAll = () => {
    setExpandedPhases({});
  };

  // Filter items based on search and selected filters
  const filteredPhases = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return displayPhases
      .filter(phase => {
        if (selectedPhaseNumber !== 'all' && phase.phaseNumber !== selectedPhaseNumber) {
          return false;
        }
        return true;
      })
      .map(phase => {
        const matchingSubcats = phase.subcategories
          .filter(subcat => {
            if (selectedBranch !== 'all' && subcat.serviceBranch !== selectedBranch && subcat.serviceBranch !== 'universal') {
              return false;
            }
            return true;
          })
          .map(subcat => {
            const matchingItems = subcat.items.filter(item => {
              if (!q) return true;
              return (
                item.title.toLowerCase().includes(q) ||
                Boolean(item.description && item.description.toLowerCase().includes(q)) ||
                item.commandSnippets.some((snippet) => snippet.toLowerCase().includes(q))
              );
            });

            return {
              ...subcat,
              items: matchingItems,
            };
          })
          .filter(subcat => subcat.items.length > 0);

        return {
          ...phase,
          subcategories: matchingSubcats,
        };
      })
      .filter(phase => phase.subcategories.length > 0);
  }, [displayPhases, selectedPhaseNumber, selectedBranch, searchQuery]);

  // Command Copy Handler
  const handleCopy = (commandSnippet: string, id: string) => {
    const finalCmd = formatMethodologyCommand(commandSnippet);
    void safeCopyToClipboard(finalCmd);
    toast.success('Command copied to clipboard');
    setCopiedId(id);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // PowerShell UTF-16LE Base64 Encoded Command Copy Handler
  const handleCopyPsEncoded = (commandSnippet: string, id: string) => {
    const finalCmd = formatMethodologyCommand(commandSnippet);
    const b64 = encodeUtf16LeBase64(finalCmd);
    const psCmd = `powershell -nop -w hidden -EncodedCommand ${b64}`;
    void safeCopyToClipboard(psCmd);
    toast.success('PowerShell Base64 command copied');
    setCopiedPsId(id);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedPsId(null), 2000);
  };

  const phaseCount = MASTER_METHODOLOGY_FRAMEWORK.length;
  const phaseCountWord = phaseCount === PHASE_COUNT ? PHASE_COUNT_WORD : String(phaseCount);

  // Export Full Methodology as Obsidian/GitBook Markdown
  const handleExportFullMarkdown = () => {
    let md = `# ZEROBOX // UNIVERSAL ${phaseCount}-PHASE PENETRATION TESTING PLAYBOOK\n\n`;
    md += `*Standardized Offensive Methodology & Service Branch Execution Framework*\n\n`;
    md += `**Target IP:** \`${effectiveGlobalVars.targetIp || '10.10.10.X'}\` | **Attacker Host:** \`${effectiveGlobalVars.lhost || '10.10.14.X'}\` | **LPORT:** \`${effectiveGlobalVars.lport || '4444'}\`\n\n`;
    md += `---\n\n`;

    MASTER_METHODOLOGY_FRAMEWORK.forEach(phase => {
      md += `## Phase 0${phase.phaseNumber}: ${phase.title}\n`;
      md += `*${phase.subtitle}*\n\n`;
      md += `${phase.description}\n\n`;

      phase.subcategories.forEach(subcat => {
        md += `### ${subcat.title}\n`;
        if (subcat.serviceBranch) {
          md += `*Branch: \`${subcat.serviceBranch}\`*\n\n`;
        }

        subcat.items.forEach(item => {
          md += `- [ ] **${item.title}**\n`;
          md += `  - *Description:* ${item.description}\n`;
          item.commandSnippets.forEach((snippet) => {
            const interpolated = formatMethodologyCommand(snippet);
            md += `  \`\`\`bash\n${interpolated.replace(/^/gm, '  ')}\n  \`\`\`\n`;
          });
          md += `\n`;
        });
      });
      md += `---\n\n`;
    });

    void safeCopyToClipboard(md);
    toast.success('Playbook markdown copied');
    setCopiedAllMd(true);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedAllMd(false), 2500);
  };

  // Branch icons map
  const getBranchIcon = (branch: ServiceBranchType) => {
    switch (branch) {
      case 'web': return <Globe className="w-3.5 h-3.5 text-callout-info-fg" />;
      case 'file_sharing': return <FolderLock className="w-3.5 h-3.5 text-callout-success-fg" />;
      case 'remote_access': return <Key className="w-3.5 h-3.5 text-callout-warn-fg" />;
      case 'database': return <Database className="w-3.5 h-3.5 text-callout-tip-fg" />;
      case 'network_mgmt': return <Network className="w-3.5 h-3.5 text-callout-info-fg" />;
      case 'linux_privesc': return <Cpu className="w-3.5 h-3.5 text-callout-danger-fg" />;
      case 'windows_privesc': return <Layers className="w-3.5 h-3.5 text-callout-info-fg" />;
      default: return <Compass className="w-3.5 h-3.5 text-muted" />;
    }
  };

  const chipBase =
    'inline-flex min-h-11 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[13px] font-medium transition-[transform,background-color,border-color,color] active:scale-[0.97] sm:min-h-8 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface-base';
  const chipOn = 'border-accent bg-accent-muted text-primary';
  const chipOff = 'border-subtle bg-surface-card text-secondary hover:border-strong hover:text-primary';

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={TACTICAL_SPRING}
      className="mx-auto max-w-6xl space-y-3 sm:space-y-4 pb-20 text-sm"
    >
      <PageHeader
        title="Attack Methodology"
        description={`${phaseCountWord}-phase playbook with copyable commands that fill in your target and attacker values.`}
        primaryAction={
          <CyberButton
            variant="secondary"
            size="md"
            title={`Copy entire ${phaseCount}-Phase Playbook to Obsidian / GitBook Markdown`}
            onClick={handleExportFullMarkdown}
            iconLeft={copiedAllMd ? <Check className="h-3.5 w-3.5 text-callout-success-fg copy-pop" /> : <Download className="h-3.5 w-3.5" />}
            className="[@media(pointer:coarse)]:h-11"
          >
            {copiedAllMd ? 'Copied playbook' : 'Export playbook (.md)'}
          </CyberButton>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* View mode: reference playbook vs live target checklist vs transfers vs tty vs encoder */}
          <ScrollFade data-tour="methodology-tabs" fadeSize="3.5rem" className="-mx-4 px-4 sm:mx-0 sm:px-0 max-sm:pr-14">
            <SegmentedControl<typeof viewMode>
              mode="tablist"
              size="md"
              ariaLabel="Methodology views"
              value={viewMode}
              onChange={(next) => {
                setViewMode(next);
                if (soundEnabled) playCyberSound('click');
              }}
              options={([
                { value: 'playbook', label: 'Playbook', icon: <BookOpen className="h-3.5 w-3.5" /> },
                {
                  value: 'checklist',
                  label: activeTargetMachine ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Live checklist</span>
                      <span className="rounded bg-surface-sunken px-1.5 text-xs font-medium text-secondary">
                        {activeTargetMachine.name}
                      </span>
                    </span>
                  ) : (
                    'Live checklist'
                  ),
                  icon: <CheckCircle2 className="h-3.5 w-3.5" />,
                },
                { value: 'transfers', label: 'File Transfers', icon: <Download className="h-3.5 w-3.5" /> },
                { value: 'tty', label: 'TTY Stabilization', icon: <Terminal className="h-3.5 w-3.5" /> },
                { value: 'encoder', label: 'PowerShell Encoder', icon: <Cpu className="h-3.5 w-3.5" /> },
              ] satisfies SegmentedOption<typeof viewMode>[])}
            />
          </ScrollFade>
          {!activeTargetMachine && (
            <span
              className="inline-flex items-center gap-1.5 rounded-md border border-subtle bg-surface-sunken px-2 py-1 text-[11px] font-medium text-secondary whitespace-nowrap"
              title="Engage a target in Tracker to save checklist progress per box"
            >
              Global scratchpad
            </span>
          )}
        </div>
      </PageHeader>

      {/* Your details (global variables) */}
      <GlobalHudVarsBar />

      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={viewMode}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12, ease: EASE_OUT }}
        >
      {viewMode === 'transfers' ? (
        <FileTransferCheatsheet />
      ) : viewMode === 'tty' ? (
        <TtyStabilizationCheatsheet />
      ) : viewMode === 'encoder' ? (
        <PowerShellEncoderTool />
      ) : viewMode === 'checklist' ? (
        activeTargetMachine ? (
          <div className="lg:flex lg:gap-6 lg:items-start">
            <PhaseNav
              phases={checklistApplicablePhases.map((p) => ({
                id: p.id,
                phaseNumber: p.phaseNumber,
                title: shortPhaseNavLabel(p),
                tooltip: p.subtitle,
              }))}
              mode="checklist"
              selected="all"
              onSelectPhase={setChecklistSelectedPhase}
              onExpandPhase={setChecklistExpandedPhaseId}
              progress={checklistProgressByPhaseId}
              getSectionId={phaseSectionId}
              className="mb-3 lg:mb-0 lg:w-64 lg:flex-shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-4">
              {/* Checklist target selector */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-secondary">Checklist target</span>

                  <CyberSelect
                    value={activeTargetMachine.id}
                    onChange={(val) => {
                      setTargetContextId(val);
                    }}
                    options={machines.map((m) => ({
                      value: m.id,
                      label: `${m.name} (${m.platform})`,
                      icon: <PlatformIcon platform={m.platform} className="w-3.5 h-3.5" />,
                      description: `${m.os} · ${m.difficulty}`,
                    }))}
                    searchable
                    searchPlaceholder="Switch target..."
                    variant="card"
                    size="sm"
                    soundEnabled={soundEnabled}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted">{activeTargetMachine.os}</span>
                    {activeTargetId !== activeTargetMachine.id ? (
                      <CyberButton
                        variant="secondary"
                        size="sm"
                        iconLeft={<Sparkles className="h-3 w-3" />}
                        onClick={() => {
                          setActiveTarget(activeTargetMachine.id);
                          startTimer();
                          if (soundEnabled) playCyberSound('engage');
                        }}
                      >
                        Engage as Active
                      </CyberButton>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
                        <span className="h-1.5 w-1.5 rounded-full bg-callout-success-fg" aria-hidden="true" />
                        Active target
                      </span>
                    )}
                    <button
                      onClick={() => navigate(`/target/${activeTargetMachine.id}`)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-callout-info-fg hover:underline cursor-pointer"
                    >
                      <span>Target Dossier</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <CyberButton
                  variant="ghost"
                  size="sm"
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setNewMachineModalOpen(true)}
                >
                  New Target Box
                </CyberButton>
              </div>

              {/* Live interactive checklist workspace */}
              <ChecklistWorkspace
                machine={activeTargetMachine}
                variant="methodology"
                expandedPhaseId={checklistExpandedPhaseId}
                onPhaseExpand={setChecklistExpandedPhaseId}
                onOpenInWriteup={() => navigate(`/writeup/${activeTargetMachine.id}`)}
              />
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-md space-y-3 py-12 text-center">
            <ListChecks className="mx-auto h-10 w-10 text-muted" aria-hidden="true" />
            <h3 className="text-lg font-semibold tracking-[-0.015em] text-primary">No target selected</h3>
            <p className="text-sm text-muted">
              The checklist tracks one target at a time. {machines.length > 0 ? 'Pick a target below, or create a new one.' : 'Create a target to get started.'}
            </p>
            {machines.length > 0 && (
              <div className="flex justify-center pt-1">
                <CyberSelect
                  value={targetContextId !== 'universal' ? targetContextId : ''}
                  onChange={(val) => setTargetContextId(val)}
                  options={machines.map((m) => ({
                    value: m.id,
                    label: `${m.name} (${m.platform})`,
                    icon: <PlatformIcon platform={m.platform} className="w-3.5 h-3.5" />,
                    description: `${m.os} · ${m.difficulty}`,
                  }))}
                  placeholder="Select a target..."
                  searchable
                  searchPlaceholder="Search target box..."
                  variant="card"
                  size="sm"
                  soundEnabled={soundEnabled}
                  aria-label="Select checklist target"
                />
              </div>
            )}
            <CyberButton
              variant={machines.length > 0 ? 'ghost' : 'primary'}
              size="md"
              iconLeft={<Plus className="h-4 w-4" />}
              onClick={() => setNewMachineModalOpen(true)}
            >
              {machines.length > 0 ? 'New Target Box' : 'Deploy Target Machine'}
            </CyberButton>
          </div>
        )
      ) : (
        <>
          {/* Target context + Search (combined row on desktop so Phase 01 starts higher) */}
          <div className="space-y-2.5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <div data-tour="methodology-target" className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-shrink-0">
                <span className="text-xs font-medium text-secondary">Target context</span>

                <CyberSelect
                  value={targetContextId}
                  onChange={setTargetContextId}
                  options={[
                    { value: 'universal', label: 'Universal reference', icon: <Globe className="w-3.5 h-3.5 text-muted" /> },
                    ...machines.map((m) => ({
                      value: m.id,
                      label: `${m.name} (${m.platform})`,
                      icon: <PlatformIcon platform={m.platform} className="w-3.5 h-3.5" />,
                      description: `${m.os} · ${m.difficulty}`,
                    })),
                  ]}
                  searchable
                  searchPlaceholder="Search target box..."
                  variant="card"
                  size="sm"
                  soundEnabled={soundEnabled}
                />

                {contextMachine && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted">{contextMachine.os}</span>
                    <button
                      onClick={() => navigate(`/target/${contextMachine.id}`)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-callout-info-fg hover:underline cursor-pointer"
                    >
                      <span>Open Target Page</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 items-center gap-2">
                <div data-tour="methodology-search" className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    id="methodology-search-input"
                    name="methodology-search"
                    aria-label="Search methodology commands and techniques"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search commands, techniques, tools (ffuf, linpeas, kerberoast…)"
                    className="control-input !h-11 !bg-surface-card pl-10 pr-10 text-sm sm:!h-9"
                  />
                  {searchQuery && (
                    <CompactIconButton
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </CompactIconButton>
                  )}
                </div>

                {/* Phones: branch + phase filters collapse behind one inline control beside Search */}
                <button
                  type="button"
                  onClick={() => setFiltersOpen((o) => !o)}
                  aria-expanded={filtersOpen}
                  aria-controls="methodology-filter-panel"
                  className={`${chipBase} h-11 shrink-0 gap-1.5 px-3 sm:hidden ${filtersOpen ? chipOn : chipOff}`}
                >
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Filters</span>
                  {(selectedBranch !== 'all' || selectedPhaseNumber !== 'all') && (
                    <span className="rounded bg-accent px-1.5 text-[11px] tabular-nums text-on-accent">
                      {(selectedBranch !== 'all' ? 1 : 0) + (selectedPhaseNumber !== 'all' ? 1 : 0)}
                    </span>
                  )}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${filtersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              </div>
            </div>
            {hiddenNote && <p className="text-xs text-muted">{hiddenNote}</p>}

            {/* Service branch chips */}
            <div id="methodology-filter-panel" className={`flex-wrap items-center justify-between gap-x-3 gap-y-2 ${filtersOpen ? 'flex' : 'max-sm:hidden sm:flex'}`}>
              <div className="min-w-0 flex-1 basis-full sm:basis-0">
                <ScrollFade fadeSize="3rem" className="flex flex-nowrap items-center gap-1.5 py-1 pl-1 pr-8">
                  <span className="mr-1 flex-shrink-0 text-xs text-muted">Branches</span>
                  <FilterChip
                    label="All Branches"
                    selected={selectedBranch === 'all'}
                    onToggle={() => setSelectedBranch('all')}
                  />

                  {SERVICE_BRANCHES.map((b) => {
                    const isSelected = selectedBranch === b.type;
                    const { label } = splitBranchTitle(b.name);
                    const shortLabel = shortenBranchLabel(label);
                    return (
                      <FilterChip
                        key={b.type}
                        icon={getBranchIcon(b.type)}
                        label={shortLabel}
                        title={b.name}
                        selected={isSelected}
                        onToggle={() => setSelectedBranch(b.type)}
                      />
                    );
                  })}
                </ScrollFade>
              </div>

              <div className="ml-auto flex flex-shrink-0 items-center justify-end gap-2 text-xs">
                <button
                  onClick={expandAll}
                  className="inline-flex min-h-8 items-center text-muted underline-offset-2 hover:text-primary hover:underline cursor-pointer [@media(pointer:coarse)]:min-h-11"
                >
                  Expand All
                </button>
                <span className="text-muted" aria-hidden="true">|</span>
                <button
                  onClick={collapseAll}
                  className="inline-flex min-h-8 items-center text-muted underline-offset-2 hover:text-primary hover:underline cursor-pointer [@media(pointer:coarse)]:min-h-11"
                >
                  Collapse All
                </button>
              </div>
            </div>
          </div>

          {/* Phase navigator + phases: sticky left column at desktop widths */}
          <div className="lg:flex lg:gap-6 lg:items-start">
            <PhaseNav
              phases={MASTER_METHODOLOGY_FRAMEWORK.map((p) => ({
                id: p.id,
                phaseNumber: p.phaseNumber,
                title: shortPhaseNavLabel(p),
                tooltip: p.subtitle,
              }))}
              mode="playbook"
              selected={selectedPhaseNumber}
              onSelectPhase={setSelectedPhaseNumber}
              getSectionId={phaseSectionId}
              className={`mb-3 lg:mb-0 lg:w-64 lg:flex-shrink-0 ${filtersOpen ? '' : 'max-sm:hidden'}`}
            />
            <div className="min-w-0 flex-1">
            {filteredPhases.length === 0 ? (
              <EmptyState
                icon={Compass}
                title="No matching methodology tasks found"
                description="Try a different query, or reset the phase and branch filters."
              />
            ) : (
              filteredPhases.map((phase) => {
                const isExpanded = Boolean(searchQuery.trim()) || Boolean(expandedPhases[phase.id]);
                const taskCount = phase.subcategories.reduce((acc, s) => acc + s.items.length, 0);

                return (
                  <m.section
                    key={phase.id}
                    id={phaseSectionId(phase.id)}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.08 }}
                    transition={TACTICAL_SPRING}
                    className="border-b border-subtle"
                  >
                    <button
                      onClick={() => togglePhase(phase.id)}
                      aria-expanded={isExpanded}
                      className="flex min-h-11 w-full items-center justify-between gap-4 rounded-xl px-2 -mx-2 py-3 text-left transition-colors duration-150 hover:bg-surface-hover/70 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 inline-flex h-6 w-7 flex-shrink-0 items-center justify-center rounded-md border border-subtle bg-surface-sunken font-mono text-xs font-semibold tabular-nums text-accent">
                          0{phase.phaseNumber}
                        </span>
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold text-primary">{phase.title}</h2>
                          <p className="mt-0.5 text-xs text-muted">{phase.description}</p>
                        </div>
                      </div>

                      <div className="flex flex-shrink-0 items-center gap-2.5">
                        <span className="text-xs tabular-nums text-muted">
                          {taskCount} micro-tasks
                        </span>
                        <ChevronRight
                          className={`h-4 w-4 text-muted transition-transform duration-200 motion-reduce:transition-none ${isExpanded ? 'rotate-90 text-accent' : ''}`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    <AnimatePresence>
                      {isExpanded && (
                        <m.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0, transition: { duration: 0.12 } }}
                          transition={TACTICAL_SPRING}
                          className="space-y-6 overflow-hidden pb-5 pl-0 sm:pl-9"
                        >
                          {phase.id === 'phase-07-privilege-escalation' && (
                            <div className="p-3.5 rounded-xl border border-callout-warn-border bg-callout-warn-bg/60 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <ShieldAlert className="h-4 w-4 text-callout-warn-fg flex-shrink-0 mt-0.5" aria-hidden="true" />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-primary">
                                    Offline LinPEAS / WinPEAS Triage &amp; Full-Path Unix Binary Reference
                                  </div>
                                  <p className="text-xs text-secondary mt-0.5">
                                    Paste <code className="font-mono">linpeas</code>, <code className="font-mono">winpeas</code>, <code className="font-mono">sudo -l</code>, SUID, <code className="font-mono">getcap</code>, or <code className="font-mono">whoami /all</code> to extract full-path vectors and remediation offline.
                                  </p>
                                </div>
                              </div>
                              <CyberButton
                                variant="primary"
                                size="sm"
                                onClick={() => navigate('/privesc')}
                                className="flex-shrink-0"
                              >
                                Open PrivEsc &amp; PEAS
                              </CyberButton>
                            </div>
                          )}
                          {phase.subcategories.map((subcat) => (
                            <div key={subcat.id} className="space-y-1">
                              <div className="flex items-center justify-between pb-1">
                                <div className="flex items-center gap-2">
                                  {subcat.serviceBranch && getBranchIcon(subcat.serviceBranch)}
                                  <h3 className="text-xs font-semibold text-secondary">
                                    {subcat.title}
                                  </h3>
                                </div>

                                {subcat.serviceBranch && subcat.serviceBranch !== 'universal' && (
                                  <span className="text-xs text-muted">
                                    {subcat.serviceBranch}
                                  </span>
                                )}
                              </div>

                              <div className="divide-y divide-cyber-border">
                                {subcat.items.map((item) => {
                                  return (
                                    <div key={item.id} className="space-y-2 py-3">
                                      <div>
                                        <div className="text-sm font-medium text-primary">{item.title}</div>
                                        <div className="mt-0.5 text-xs text-muted">
                                          {item.description}
                                        </div>
                                      </div>

                                      {item.commandSnippets.map((snippet, snippetIndex) => {
                                        const snippetKey = `${item.id}#${snippetIndex}`;
                                        const isCopied = copiedId === snippetKey;
                                        return (
                                        <div key={snippetKey} className="overflow-hidden rounded-lg border border-inverse bg-surface-inverse text-[12px]">
                                          <div className="flex items-center justify-end gap-1 border-b border-inverse/70 bg-surface-inverse-elevated/60 px-2 py-1">
                                            <button
                                              type="button"
                                              onClick={() => handleCopyPsEncoded(snippet, snippetKey)}
                                              className="inline-flex min-h-6 flex-shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-inverse-muted transition-[transform,background-color,color] hover:bg-surface-inverse-elevated hover:text-accent active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:min-h-11"
                                              title="Copy as PowerShell UTF-16LE Base64 -EncodedCommand"
                                            >
                                              {copiedPsId === snippetKey ? (
                                                <>
                                                  <Check className="h-3.5 w-3.5 text-syntax-string copy-pop" />
                                                  <span className="text-syntax-string">Copied PS</span>
                                                </>
                                              ) : (
                                                <>
                                                  <Code className="h-3.5 w-3.5" />
                                                  <span>PS Base64</span>
                                                </>
                                              )}
                                            </button>

                                            <button
                                              type="button"
                                              onClick={() => handleCopy(snippet, snippetKey)}
                                              className="inline-flex min-h-6 flex-shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-inverse-muted transition-[transform,background-color,color] hover:bg-surface-inverse-elevated hover:text-on-inverse active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:min-h-11"
                                              title="Copy command to clipboard"
                                            >
                                              {isCopied ? (
                                                <>
                                                  <Check className="h-3.5 w-3.5 text-syntax-string copy-pop" />
                                                  <span className="text-syntax-string">Copied</span>
                                                </>
                                              ) : (
                                                <>
                                                  <Copy className="h-3.5 w-3.5" />
                                                  <span>Copy</span>
                                                </>
                                              )}
                                            </button>
                                          </div>
                                          <div
                                            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard-focusable scroll region so overflowing commands can be scrolled without a mouse
                                            tabIndex={0}
                                            role="region"
                                            aria-label={`Command for ${item.title}`}
                                            className="min-w-0 select-text overflow-x-auto px-3 py-2 whitespace-pre scrollbar-thin focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
                                          >
                                            <SyntaxHighlightedCommand
                                              command={formatMethodologyCommand(snippet)}
                                              className="text-[12px]"
                                            />
                                          </div>
                                        </div>
                                        );
                                      })}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </m.div>
                      )}
                    </AnimatePresence>
                  </m.section>
                );
              })
            )}
            </div>
          </div>
        </>
      )}
        </m.div>
      </AnimatePresence>
    </m.div>
  );
};

