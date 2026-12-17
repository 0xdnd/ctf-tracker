import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ScrollFade } from '../common/ScrollFade';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useEngageTarget } from '../../hooks/useEngageTarget';
import { isPlaceholderIp } from '../../utils/ipInput';
import { m, AnimatePresence } from 'framer-motion';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockBodyScroll, unlockBodyScroll } from '../common/Modal';
import {
  X,
  ExternalLink,
  Play,
  Pause,
  Check,
  FileText,
  Crosshair,
  Trash2,
  ListChecks,
  Maximize2,
  Zap,
  BookOpen,
  Lock,
  MoreHorizontal,
  Share2,
} from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useShallow } from 'zustand/react/shallow';
import { PipelineStatus, Machine } from '../../types';
import { EASE_OUT } from '../../utils/motion';
import { playCyberSound, sanitizeExternalUrl } from '../../utils/helpers';
import { STARTING_POINT_HUB_LABEL, isStartingPointHubUrl } from '../../utils/roomLink';
import { ChecklistWorkspace } from '../checklist/ChecklistWorkspace';
import { PlatformBadge } from '../common/PlatformBadge';
import { OsBadge } from '../common/OsBadge';
import { EditableIpBadge } from '../common/EditableIpBadge';
import { CategoryBadge } from '../common/CategoryBadge';
import { DifficultyBadge } from '../common/DifficultyBadge';
import { TargetTypeBadge } from '../common/TargetTypeBadge';
import { ShareLinkButton } from '../common/ShareLinkButton';
import { BadgeOverflow } from '../common/BadgeOverflow';
import { getRecommendedNotesForMachine, mergeUserNotePools } from '../../utils/obsidianManualUtils';
import { QuickCommandsTab } from './QuickCommandsTab';
import { DRAWER_SLIDE_TRANSITION } from '../../utils/motionTokens';
import { confirmAction } from '../../store/useConfirmStore';
import { DomainVhostSection } from './DomainVhostSection';
import { PortTriageTable } from './PortTriageTable';
import { LabFindingsPanel } from './LabFindingsPanel';
import { LabTimelineAndIndependence } from './LabTimelineAndIndependence';
import { isTauriTarget } from '../../utils/runtimeTarget';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import { OverflowMenu, type OverflowItem } from '../common/OverflowMenu';
import { CyberButton } from '../common/CyberButton';
import { IconButton } from '../common/IconButton';
import { SegmentedControl, type SegmentedOption } from '../common/SegmentedControl';
import { copyShareLink } from '../../utils/shareLink';
import {
  applyMachineStatusChange,
  resolveTargetExternalLinks,
  TargetActiveLockout,
  TargetFieldNotesSection,
  TargetFlagsVault,
  TargetHintSection,
  TargetTagsSection,
} from './TargetDetailSections';
import {
  TargetRatingAndArchetypes,
  TargetRecommendedNotesSection,
  TargetReconIntakeHud,
  TargetReportTab,
  TargetSessionMetricsBar,
  TargetWalkthroughTab,
} from './TargetDrawerTabs';

const HEADER_SHARE_BTN =
  'h-8 w-8 tap-target !border-transparent !bg-transparent text-muted hover:!bg-surface-hover hover:!text-primary';

/** One header or footer action: rendered inline on desktop and as a menu item on phones. */
interface ModalAction {
  id: string;
  label: string;
  /** Desktop tooltip. */
  title?: string;
  ariaLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  danger?: boolean;
}

export const MachineDetailModal: React.FC = () => {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const {
    selectedMachineId,
    setSelectedMachineId,
    setFilters,
    machines,
    updateMachine,
    updateMachineStatus,
    activeTargetId,
    isTimerRunning,
    startTimer,
    pauseTimer,
    soundEnabled,
    appBrand,
    setActiveTab,
    setWriteupMachineId,
    setReportMachineId,
    deleteMachine,
    setReconAutomationModalOpen,
    openReconAutomationWithHandoff,
    setAssignIpMachineId,
    globalVars,
    userNotes = [],
    customNotes,
  } = useCtfStore(
    useShallow((s) => ({
      selectedMachineId: s.selectedMachineId,
      setSelectedMachineId: s.setSelectedMachineId,
      machines: s.machines,
      updateMachine: s.updateMachine,
      updateMachineStatus: s.updateMachineStatus,
      activeTargetId: s.activeTargetId,
      isTimerRunning: s.isTimerRunning,
      startTimer: s.startTimer,
      pauseTimer: s.pauseTimer,
      soundEnabled: s.soundEnabled,
      appBrand: s.appBrand,
      setActiveTab: s.setActiveTab,
      setWriteupMachineId: s.setWriteupMachineId,
      setReportMachineId: s.setReportMachineId,
      deleteMachine: s.deleteMachine,
      setReconAutomationModalOpen: s.setReconAutomationModalOpen,
      openReconAutomationWithHandoff: s.openReconAutomationWithHandoff,
      setAssignIpMachineId: s.setAssignIpMachineId,
      setFilters: s.setFilters,
      globalVars: s.globalVars,
      userNotes: s.userNotes,
      customNotes: s.customNotes,
    }))
  );

  const navigate = useNavigate();
  const engage = useEngageTarget();

  const [activeModalTab, setActiveModalTab] = useState<'overview' | 'checklist' | 'commands' | 'report' | 'walkthrough'>('overview');

  const currentMachine = machines.find((m) => m.id === selectedMachineId);
  const lastMachineRef = useRef<Machine | undefined>(currentMachine);
  if (currentMachine) {
    lastMachineRef.current = currentMachine;
  }
  const machine = currentMachine || lastMachineRef.current;
  const isActiveTarget = Boolean(machine && activeTargetId === machine.id);

  const isUserPwned = Boolean(
    machine && (
      Boolean(machine.userFlag?.trim()) ||
      ((machine.status === 'foothold' || machine.status === 'root' || machine.status === 'completed') && Boolean(machine.userPwnedAt))
    )
  );

  const isRootPwned = Boolean(
    machine && (
      Boolean(machine.rootFlag?.trim()) ||
      ((machine.status === 'root' || machine.status === 'completed') && Boolean(machine.rootPwnedAt))
    )
  );

  const checklistCompletedCount = useMemo(() => {
    if (!machine?.checklist?.itemsState) return 0;
    return Object.values(machine.checklist.itemsState).filter((s) => s.status === 'done').length;
  }, [machine?.checklist?.itemsState]);

  // Recommendations come only from the user's own notes (authored + imported).
  const recommendedNotes = useMemo(
    () => (machine ? getRecommendedNotesForMachine(machine, 4, mergeUserNotePools(customNotes, userNotes)) : []),
    [machine, customNotes, userNotes]
  );

  const isOpen = Boolean(selectedMachineId && machine);

  const modalRef = useFocusTrap<HTMLDivElement>({
    isActive: isOpen,
    onClose: () => setSelectedMachineId(null),
    initialFocus: 'container',
  });

  // Ref-counted body scroll lock shared with <Modal> so nested dialogs don't unlock early.
  useEffect(() => {
    if (!isOpen) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [isOpen]);

  if (!machine) return null;
  const { roomUrl: roomHref, ownHref, community } = resolveTargetExternalLinks(machine);

  const handleStatusChange = (newStatus: PipelineStatus) => {
    applyMachineStatusChange(machine, newStatus, updateMachineStatus, soundEnabled);
  };

  const handleOpenInWriteup = () => {
    setWriteupMachineId(machine.id);
    setSelectedMachineId(null);
    setActiveTab('writeup');
    navigate(`/writeup/${machine.id}`);
  };

  const NEXT_STEP: Partial<Record<PipelineStatus, [PipelineStatus, string]>> = {
    backlog: ['recon', 'Start recon'],
    recon: ['foothold', 'Mark foothold'],
    foothold: ['root', 'Mark root'],
    root: ['completed', 'Mark completed'],
  };

  const pipelineStages: { id: PipelineStatus; label: string; title: string }[] = [
    { id: 'backlog', label: 'Backlog', title: 'Backlog' },
    { id: 'recon', label: 'Recon', title: 'Recon in progress' },
    { id: 'foothold', label: 'Foothold', title: 'Foothold obtained' },
    { id: 'root', label: 'Root', title: 'Root / system pwned' },
    { id: 'completed', label: 'Completed', title: 'Completed and logged' },
  ];

  // One list drives the header actions: inline icon buttons on desktop, the "More actions" menu on phones.
  // Pre-Report PDF lives in the modal footer bar so the header stays uncluttered (Share, Full page, Delete).
  const headerActions: ModalAction[] = [
    {
      id: 'share',
      label: 'Share link',
      ariaLabel: `Share direct link to ${machine.name}`,
      Icon: Share2,
      onSelect: () => {
        void copyShareLink(`/target/${machine.id}`).then((ok) => {
          if (ok && soundEnabled) playCyberSound('copy');
        });
      },
    },
    {
      id: 'full',
      label: 'Full page',
      title: 'Open Dedicated Full Page Mission Workspace',
      ariaLabel: 'Open full page mission workspace',
      Icon: Maximize2,
      onSelect: () => {
        navigate(`/target/${machine.id}`);
        setSelectedMachineId(null);
      },
    },
    ...(machine.isCustom
      ? [{
          id: 'delete',
          label: 'Delete machine',
          title: 'Delete Custom Machine',
          ariaLabel: 'Delete custom machine',
          Icon: Trash2,
          danger: true,
          onSelect: () => {
            void confirmAction({
              title: `Delete custom machine ${machine.name}?`,
              body: 'This custom machine and its notes will be permanently removed.',
              confirmLabel: 'Delete machine',
              tone: 'danger',
            }).then((ok) => {
              if (ok) deleteMachine(machine.id);
            });
          },
        }]
      : []),
  ];
  // Phones: the header links that no longer fit inline live in the same menu.
  const openExternal = (href: string) => window.open(href, '_blank', 'noopener,noreferrer');
  const phoneLinkItems: OverflowItem[] = machine.isActive
    ? []
    : [
        ...(isPlaceholderIp(machine.ip)
          ? [{ id: 'assign-ip', label: 'Assign IP', icon: <Crosshair className="w-3.5 h-3.5" />, onSelect: () => setAssignIpMachineId(machine.id) }]
          : []),
        ...(roomHref
          ? [{ id: 'room', label: isStartingPointHubUrl(machine.roomUrl) ? STARTING_POINT_HUB_LABEL : 'Official room', icon: <ExternalLink className="w-3.5 h-3.5" />, onSelect: () => openExternal(roomHref) }]
          : []),
        ...(community
          ? [{ id: 'community', label: ownHref && machine.platform !== 'HTB' ? 'Community writeup' : community.label, icon: <ExternalLink className="w-3.5 h-3.5" />, onSelect: () => openExternal(community.href) }]
          : []),
      ];
  const headerOverflowItems: OverflowItem[] = [...headerActions.map(({ id, label, ariaLabel, Icon, danger, onSelect }) => ({
    id,
    label,
    ariaLabel,
    icon: <Icon className="w-3.5 h-3.5" />,
    danger,
    onSelect,
  })), ...phoneLinkItems];
  // Desktop order: the destructive action leads, then the rest.
  const inlineHeaderActions = [...headerActions.filter((a) => a.danger), ...headerActions.filter((a) => !a.danger)];

  const nextStep = NEXT_STEP[machine.status];
  const footerActions: ModalAction[] = machine.isActive
    ? []
    : [
        { id: 'pdf', label: 'Pre-Report PDF', title: 'Open Printable Pentest Report PDF', ariaLabel: 'Pre-Report PDF', Icon: FileText, onSelect: () => setReportMachineId(machine.id) },
        { id: 'writeup', label: 'Writeup Studio', ariaLabel: 'Writeup Studio', Icon: FileText, onSelect: handleOpenInWriteup },
      ];
  const footerOverflowItems: OverflowItem[] = [
    ...footerActions.map(({ id, label, Icon, onSelect }) => ({ id, label, icon: <Icon className="w-3.5 h-3.5" />, onSelect })),
    ...(nextStep ? [{ id: 'done', label: 'Done', icon: <Check className="w-3.5 h-3.5" />, onSelect: () => setSelectedMachineId(null) }] : []),
  ];

  const modalContent = (
    <m.div
      key="machine-detail-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[100] bg-surface-inverse/80 backdrop-blur-sm font-sans overflow-hidden"
      onClick={() => setSelectedMachineId(null)}
    >
      <m.div 
        ref={modalRef}
        tabIndex={-1}
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%', transition: DRAWER_SLIDE_TRANSITION.exit }}
        transition={DRAWER_SLIDE_TRANSITION.enter}
        role="dialog"
        aria-modal="true"
        aria-label={`Machine details for ${machine.name}`}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent fixed inset-y-0 right-0 w-full sm:max-w-3xl md:max-w-4xl h-full flex flex-col sm:rounded-l-2xl border-l border-subtle shadow-2xl bg-surface-elevated surface-elevated-depth machined-edge overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (Pinned at Top) */}
        <div className="modal-header-bar items-start sm:rounded-tl-2xl">
          <div className="min-w-0 max-sm:flex max-sm:flex-1 max-sm:flex-wrap max-sm:items-center max-sm:gap-x-2 max-sm:gap-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap max-sm:contents">
              <h2 className="text-lg font-semibold text-primary tracking-tight font-sans max-sm:w-full max-sm:truncate">{machine.name}</h2>
              {/* Phones: the chips wrap on their own row under the title; from sm up the wrapper disappears (display: contents). */}
              <div className="flex min-w-0 items-center gap-2 max-sm:flex-wrap sm:contents">
              <TargetTypeBadge machine={machine} size="sm" />
              <BadgeOverflow
                inline
                dense
                max={isPhone ? 2 : 3}
                badges={[
                  ...(machine.platform ? [<PlatformBadge key="plat" platform={machine.platform} size="md" />] : []),
                  ...(isPhone ? [<DifficultyBadge key="diff" difficulty={machine.difficulty} size="sm" />] : []),
                  <OsBadge key="os" os={machine.os} size="sm" />,
                  ...(isPhone ? [] : [<DifficultyBadge key="diff" difficulty={machine.difficulty} size="sm" />]),
                  ...(!machine.isActive ? [<CategoryBadge key="cat" machine={machine} size="sm" />] : []),
                ]}
              />
              {machine.isActive && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-callout-warn-fg border border-callout-warn-border bg-callout-warn-bg px-2 py-0.5 rounded-md">
                  <Lock className="w-3 h-3" />
                  <span>Active Lab · HTB ToS Protected</span>
                </span>
              )}
              </div>
            </div>
            {!machine.isActive && (
              <div className="text-xs text-tertiary mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 max-sm:contents">
                <EditableIpBadge machineId={machine.id} initialIp={machine.ip} size="sm" showLabel className="font-mono tabular-nums" />
                {isPlaceholderIp(machine.ip) && (
                  <button
                    type="button"
                    onClick={() => setAssignIpMachineId(machine.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary underline-offset-2 hover:underline transition-colors active:scale-[0.97] cursor-pointer min-h-6 max-sm:hidden"
                    title="Target has placeholder IP. Click to assign live spawned IP"
                  >
                    <Crosshair className="w-3 h-3" />
                    <span className="max-sm:hidden">Assign spawned IP</span>
                    <span className="sm:hidden">Assign IP</span>
                  </button>
                )}
                {Boolean(sanitizeExternalUrl(machine.roomUrl)) && (
                  <a
                    href={sanitizeExternalUrl(machine.roomUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary underline-offset-2 hover:underline transition-colors min-h-6 max-sm:hidden"
                  >
                    {isStartingPointHubUrl(machine.roomUrl) ? STARTING_POINT_HUB_LABEL : 'Official room'} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {ownHref && (
                  <a
                    href={ownHref}
                    {...(isTauriTarget() ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary underline-offset-2 hover:underline transition-colors min-h-6"
                  >
                    Writeup
                  </a>
                )}
                {community && (
                  <a
                    href={community.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-secondary hover:text-primary underline-offset-2 hover:underline transition-colors min-h-6 max-sm:hidden"
                  >
                    {ownHref && machine.platform !== 'HTB' ? 'Community writeup' : community.label} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {/* Secondary scan import action in header */}
            {!machine.isActive && (
              <CyberButton
                variant="secondary"
                size="sm"
                soundEnabled={soundEnabled}
                iconLeft={<Zap className="w-3.5 h-3.5" />}
                onClick={() => {
                  setSelectedMachineId(machine.id);
                  setReconAutomationModalOpen(true);
                }}
                className="mr-1"
                title="Open Multi-Format Scan Importer & Payload Crafter for this target"
              >
                <span className="hidden sm:inline">Import scan &amp; payloads</span>
              </CyberButton>
            )}

            {isPhone ? (
              <OverflowMenu
                portal
                items={headerOverflowItems}
                label="More actions"
                triggerContent={<MoreHorizontal className="w-4 h-4" aria-hidden="true" />}
                triggerClassName="tap-target inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-primary hover:bg-surface-hover active:bg-surface-active transition-colors active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            ) : (
              inlineHeaderActions.map((a) =>
                a.id === 'share' ? (
                  <ShareLinkButton key={a.id} path={`/target/${machine.id}`} title={machine.name} iconOnly className={HEADER_SHARE_BTN} />
                ) : a.id === 'full' ? (
                  // The tour spotlights this one, so its anchor stays a literal attribute.
                  <IconButton
                    key={a.id}
                    data-tour="quick-full"
                    variant="ghost"
                    size="md"
                    tapTarget
                    onClick={a.onSelect}
                    title={a.title}
                    aria-label={a.ariaLabel}
                  >
                    <a.Icon className="w-4 h-4" />
                  </IconButton>
                ) : (
                  <IconButton
                    key={a.id}
                    variant={a.danger ? 'danger' : 'ghost'}
                    size="md"
                    tapTarget
                    onClick={a.onSelect}
                    title={a.title}
                    aria-label={a.ariaLabel}
                  >
                    <a.Icon className="w-4 h-4" />
                  </IconButton>
                )
              )
            )}
            <IconButton
              aria-label="Close machine details"
              title="Close (Esc)"
              variant="ghost"
              size="md"
              tapTarget
              onClick={() => setSelectedMachineId(null)}
            >
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        {/* Modal Navigation Tabs (pinned below header, single-line, scrollable) */}
        {!machine.isActive && (
          <ScrollFade
            data-tour="quick-tabs"
            fadeSize="2.5rem"
            className="flex-shrink-0 flex items-center justify-between gap-3 border-b border-subtle bg-surface-card px-4 py-2 max-sm:pr-10"
          >
            <SegmentedControl<typeof activeModalTab>
              mode="tablist"
              size="md"
              ariaLabel="Machine detail sections"
              value={activeModalTab}
              onChange={setActiveModalTab}
              options={([
                { value: 'overview', label: 'Overview', icon: <Crosshair className="w-3.5 h-3.5" /> },
                { value: 'commands', label: 'Commands', icon: <Zap className="w-3.5 h-3.5" /> },
                {
                  value: 'checklist',
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Checklist</span>
                      {checklistCompletedCount > 0 && (
                        <span className="text-[11px] px-1.5 h-4 inline-flex items-center rounded bg-accent-muted text-accent font-medium tabular-nums">
                          {checklistCompletedCount} done
                        </span>
                      )}
                    </span>
                  ),
                  icon: <ListChecks className="w-3.5 h-3.5" />,
                },
                { value: 'report', label: 'Report', icon: <FileText className="w-3.5 h-3.5" /> },
                ...(!machine.isActive && Boolean(machine.officialSynopsis || (machine.skillsLearned && machine.skillsLearned.length > 0) || machine.officialPdf)
                  ? [{ value: 'walkthrough' as const, label: isPhone ? 'Intel' : 'Official intel', icon: <BookOpen className="w-3.5 h-3.5" /> }]
                  : []),
              ] satisfies SegmentedOption<typeof activeModalTab>[])}
            />
            <span className="hidden md:inline text-xs font-mono text-muted tabular-nums shrink-0">
              Stage {Math.max(1, pipelineStages.findIndex((s) => s.id === machine.status) + 1)} of 5 · {pipelineStages.find((s) => s.id === machine.status)?.label ?? machine.status}
            </span>
          </ScrollFade>
        )}

        {/* Modal Body (Scrollable Center Workspace) */}
        {machine.isActive ? (
          <TargetActiveLockout
            machine={machine}
            variant="drawer"
            actions={
              isActiveTarget ? (
                <CyberButton
                  variant="default"
                  size="md"
                  soundEnabled={soundEnabled}
                  iconLeft={isTimerRunning ? <Pause className="w-3.5 h-3.5 text-callout-warn-fg" /> : <Play className="w-3.5 h-3.5 text-callout-success-fg" />}
                  onClick={isTimerRunning ? pauseTimer : startTimer}
                >
                  {isTimerRunning ? 'Pause Session Timer' : 'Resume Session Timer'}
                </CyberButton>
              ) : (
                <CyberButton
                  variant="primary"
                  size="md"
                  soundEnabled={soundEnabled}
                  iconLeft={<Play className="w-3.5 h-3.5" />}
                  onClick={() => {
                    engage(machine.id, { sound: 'engage', beforeNavigate: () => setSelectedMachineId(null) });
                  }}
                >
                  Engage &amp; Start Timer
                </CyberButton>
              )
            }
          />
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 text-xs scrollbar-thin">
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={activeModalTab}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.11, ease: EASE_OUT }}
            >
          {activeModalTab === 'commands' ? (
            <QuickCommandsTab machine={machine} />
          ) : activeModalTab === 'checklist' ? (
            <ChecklistWorkspace machine={machine} onOpenInWriteup={handleOpenInWriteup} />
          ) : activeModalTab === 'report' ? (
            <TargetReportTab
              machine={machine}
              appBrand={appBrand}
              globalVars={globalVars}
              soundEnabled={soundEnabled}
              onOpenPrintReport={setReportMachineId}
            />
          ) : activeModalTab === 'walkthrough' ? (
            <TargetWalkthroughTab machine={machine} onOpenWriteup={handleOpenInWriteup} />
          ) : (
            <div className="space-y-6">
              <TargetReconIntakeHud
                machine={machine}
                soundEnabled={soundEnabled}
                updateMachine={updateMachine}
                onOpenAdvancedRecon={() => setReconAutomationModalOpen(true)}
                onOpenPrivEsc={() =>
                  openReconAutomationWithHandoff({ tab: 'privesc', text: '', machineId: machine.id })
                }
                onHandoffPrivEsc={(rawText) =>
                  openReconAutomationWithHandoff({ tab: 'privesc', text: rawText, machineId: machine.id })
                }
              />

          {/* Section 1: Attack lifecycle (progress stepper) */}
          <div>
            <div className="text-sm font-semibold text-secondary mb-3 flex items-center gap-1.5 font-sans">
              Attack lifecycle
            </div>
            <ol data-tour="quick-stages" className="flex items-start" aria-label="Attack lifecycle status">
              {pipelineStages.map((stage, idx) => {
                const isSelected = machine.status === stage.id;
                const currentIdx = pipelineStages.findIndex((s) => s.id === machine.status);
                const isReached = currentIdx >= idx;
                const isLast = idx === pipelineStages.length - 1;
                return (
                  <li key={stage.id} className="flex flex-1 items-start min-w-0">
                    <button
                      type="button"
                      onClick={() => handleStatusChange(stage.id)}
                      aria-current={isSelected ? 'step' : undefined}
                      title={stage.title}
                      className="group flex w-full min-w-0 flex-col items-center gap-1.5 rounded-lg px-1 py-1 text-center cursor-pointer transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(pointer:coarse)]:min-h-11"
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs font-medium tabular-nums transition-colors ${
                          isSelected
                            ? 'border-accent bg-accent text-on-accent ring-2 ring-accent/30'
                            : isReached
                              ? 'border-accent bg-accent-muted text-accent'
                              : 'border-strong bg-surface-sunken text-muted group-hover:text-primary'
                        }`}
                      >
                        {isReached && !isSelected ? <Check className="h-3 w-3 stroke-[3]" /> : idx + 1}
                      </span>
                      <span
                        className={`w-full truncate text-xs max-sm:text-[11px] font-medium ${
                          isSelected ? 'text-primary' : isReached ? 'text-secondary' : 'text-muted group-hover:text-primary'
                        }`}
                      >
                        <span className="max-sm:hidden">{stage.label}</span>
                        <span className="sm:hidden">{stage.id === 'completed' ? 'Done' : stage.label}</span>
                      </span>
                    </button>
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`mt-3 h-px w-1.5 shrink-0 sm:w-6 ${currentIdx > idx ? 'bg-accent' : 'bg-surface-hover'}`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          <TargetSessionMetricsBar
            machine={machine}
            isActiveTarget={isActiveTarget}
            isTimerRunning={isTimerRunning}
            onEngage={() => engage(machine.id, { sound: 'timer', beforeNavigate: () => setSelectedMachineId(null) })}
            onStartTimer={startTimer}
            onPauseTimer={pauseTimer}
          />

          <TargetFlagsVault
            machine={machine}
            isUserPwned={isUserPwned}
            isRootPwned={isRootPwned}
            soundEnabled={soundEnabled}
            updateMachine={updateMachine}
            variant="drawer"
          />

          <DomainVhostSection machine={machine} />
          <PortTriageTable machine={machine} />
          <LabFindingsPanel machine={machine} />
          <LabTimelineAndIndependence machine={machine} />

          <TargetFieldNotesSection
            machine={machine}
            globalVars={globalVars}
            soundEnabled={soundEnabled}
            updateMachine={updateMachine}
            variant="drawer"
          />

          {machine.officialSynopsis && (
            <div className="p-3.5 rounded-lg border border-callout-success-border bg-callout-success-bg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-callout-success-fg font-semibold flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-callout-success-fg" /> Official HTB synopsis &amp; intel
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModalTab('walkthrough')}
                  className="text-xs text-callout-success-fg hover:underline flex items-center gap-1 font-semibold"
                >
                  <span>Open full walkthrough</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <p className="text-xs text-secondary leading-relaxed font-sans font-normal">{machine.officialSynopsis}</p>
              {machine.skillsLearned && machine.skillsLearned.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {machine.skillsLearned.slice(0, 4).map((sk, skIdx) => (
                    <span key={skIdx} className="px-2 py-0.5 rounded bg-surface-card border border-callout-success-border text-callout-success-fg text-xs font-medium shadow-xs">
                      {sk}
                    </span>
                  ))}
                  {machine.skillsLearned.length > 4 && (
                    <span className="text-xs text-tertiary self-center">+{machine.skillsLearned.length - 4} more</span>
                  )}
                </div>
              )}
            </div>
          )}

          <TargetHintSection machine={machine} variant="drawer" />

          <TargetRatingAndArchetypes
            machine={machine}
            soundEnabled={soundEnabled}
            updateMachine={updateMachine}
            onSelectArchetype={(catId) => {
              setFilters({ selectedVulnCategory: catId, selectedCategory: 'ALL' });
              setSelectedMachineId(null);
            }}
          />

          <TargetTagsSection machine={machine} updateMachine={updateMachine} variant="drawer" />

          <TargetRecommendedNotesSection
            machine={machine}
            recommendedNotes={recommendedNotes}
            globalVars={globalVars}
            soundEnabled={soundEnabled}
          />
        </div>
      )}
            </m.div>
          </AnimatePresence>
    </div>
  )}

        {/* Modal Footer (Pinned at Bottom) */}
        <div className="modal-footer-bar justify-between">
          <div className="text-xs text-tertiary max-sm:hidden">
            Created: {new Date(machine.createdAt).toLocaleDateString()}
          </div>

          <div className={isPhone ? 'flex w-full items-center justify-between gap-2' : 'flex items-center gap-2'}>
            {isPhone ? (
              <OverflowMenu
                portal
                align="left"
                items={footerOverflowItems}
                label="More actions"
                triggerContent={<MoreHorizontal className="w-4 h-4" aria-hidden="true" />}
                triggerClassName="tap-target inline-flex h-9 w-9 items-center justify-center rounded-lg border border-strong text-secondary transition-colors hover:bg-surface-hover hover:text-primary active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            ) : (
              footerActions.map((a) => (
                <CyberButton
                  key={a.id}
                  variant={a.id === 'writeup' ? 'ghost' : 'secondary'}
                  size="sm"
                  soundEnabled={soundEnabled}
                  iconLeft={<a.Icon className="w-3.5 h-3.5" />}
                  onClick={a.onSelect}
                  title={a.title}
                >
                  {a.label}
                </CyberButton>
              ))
            )}
            {(!isPhone || !nextStep) && (
              <CyberButton
                variant={isPhone && !nextStep ? 'primary' : 'secondary'}
                size={isPhone ? 'md' : 'sm'}
                soundEnabled={soundEnabled}
                onClick={() => setSelectedMachineId(null)}
                className={isPhone ? 'flex-1' : ''}
              >
                Done
              </CyberButton>
            )}
            {nextStep && (
              <CyberButton
                variant="primary"
                size={isPhone ? 'md' : 'sm'}
                soundEnabled={soundEnabled}
                iconLeft={<Play className="w-3.5 h-3.5" />}
                onClick={() => handleStatusChange(nextStep[0])}
                className={isPhone ? 'flex-1' : ''}
              >
                {nextStep[1]}
              </CyberButton>
            )}
          </div>
        </div>

        </m.div>
      </m.div>
  );

  const animatedModal = (
    <AnimatePresence>
      {Boolean(selectedMachineId) && modalContent}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(animatedModal, document.body) : animatedModal;
};
