import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { ScrollFade } from '../components/common/ScrollFade';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import {
  ArrowLeft,
  Crosshair,
  ExternalLink,
  Clock,
  Play,
  Pause,
  FileText,
  Eye,
  AlertCircle,
  X,
  Lock,
} from 'lucide-react';
import { useCtfStore } from '../store/useCtfStore';
import { useShallow } from 'zustand/react/shallow';
import { PipelineStatus } from '../types';
import { isTauriTarget } from '../utils/runtimeTarget';
import { ChecklistWorkspace } from '../components/checklist/ChecklistWorkspace';
import { playCyberSound } from '../utils/helpers';
import { STARTING_POINT_HUB_LABEL, isStartingPointHubUrl } from '../utils/roomLink';
import { PlatformBadge } from '../components/common/PlatformBadge';
import { OsBadge } from '../components/common/OsBadge';
import { DifficultyBadge } from '../components/common/DifficultyBadge';
import { EditableIpBadge } from '../components/common/EditableIpBadge';
import { InlineTimerEditor } from '../components/common/InlineTimerEditor';
import { QuickCommandsTab } from '../components/tracker/QuickCommandsTab';
import { TargetReconDropzone } from '../components/tracker/TargetReconDropzone';
import { PageHeader } from '../components/common/PageHeader';
import { BadgeOverflow } from '../components/common/BadgeOverflow';
import { useMediaQuery, PHONE_QUERY } from '../hooks/useMediaQuery';
import { TargetTypeBadge } from '../components/common/TargetTypeBadge';
import { CyberButton } from '../components/common/CyberButton';
import { EmptyState } from '../components/common/EmptyState';
import { Skeleton, SkeletonRegion, SkeletonText } from '../components/common/Skeleton';
import { DomainVhostSection } from '../components/tracker/DomainVhostSection';
import { PortTriageTable } from '../components/tracker/PortTriageTable';
import { LabFindingsPanel } from '../components/tracker/LabFindingsPanel';
import { LabTimelineAndIndependence } from '../components/tracker/LabTimelineAndIndependence';
import { MachineSummaryStrip } from '../components/tracker/MachineSummaryStrip';
import { HostLootPanel } from '../components/tracker/HostLootPanel';
import {
  applyMachineStatusChange,
  resolveTargetExternalLinks,
  TargetActiveLockout,
  TargetFieldNotesSection,
  TargetFlagsVault,
  TargetHintSection,
  TargetSessionTimerDisplay,
  TargetTagsSection,
} from '../components/tracker/TargetDetailSections';
import { getMachineLoot } from '../utils/machineLoot';
import { isUserFlagDone, isRootFlagDone } from '../utils/machineGlance';
import { findMachineByRouteId } from '../utils/machineRoute';

const PrivEscTriageTab = lazy(() =>
  import('../components/automation/PrivEscTriageTab').then((m) => ({ default: m.PrivEscTriageTab }))
);

export const TargetDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const isFocusMode = location.pathname.endsWith('/focus');

  const {
    machines,
    updateMachine,
    updateMachineStatus,
    addFinding,
    addCredential,
    activeTargetId,
    setActiveTarget,
    isTimerRunning,
    startTimer,
    pauseTimer,
    soundEnabled,
    globalVars,
    setWriteupMachineId,
    isCatalogLoaded,
    loadCatalog,
  } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      updateMachine: s.updateMachine,
      updateMachineStatus: s.updateMachineStatus,
      addFinding: s.addFinding,
      addCredential: s.addCredential,
      activeTargetId: s.activeTargetId,
      setActiveTarget: s.setActiveTarget,
      isTimerRunning: s.isTimerRunning,
      startTimer: s.startTimer,
      pauseTimer: s.pauseTimer,
      soundEnabled: s.soundEnabled,
      globalVars: s.globalVars,
      setWriteupMachineId: s.setWriteupMachineId,
      isCatalogLoaded: s.isCatalogLoaded,
      loadCatalog: s.loadCatalog,
    }))
  );

  const { credentials, credAttempts, lootItems } = useCtfStore(
    useShallow((s) => ({
      credentials: s.credentials,
      credAttempts: s.credAttempts,
      lootItems: s.lootItems,
    }))
  );

  useEffect(() => {
    if (!isCatalogLoaded) {
      loadCatalog();
    }
  }, [isCatalogLoaded, loadCatalog]);

  const machine = findMachineByRouteId(machines, id);

  // Update document.title when viewing a target (prevents staying stuck on "Page not found | ZeroBox" after 404.html SPA boot).
  useEffect(() => {
    if (!isCatalogLoaded) {
      document.title = 'Loading target… | ZeroBox';
    } else if (machine) {
      document.title = `${machine.name} (${machine.platform}) | ZeroBox`;
    } else {
      document.title = 'Target not found | ZeroBox';
    }
  }, [isCatalogLoaded, machine]);

  const machineId = machine?.id;
  const machineLoot = useMemo(
    () => getMachineLoot({ credentials, credAttempts, lootItems }, machineId ?? ''),
    [credentials, credAttempts, lootItems, machineId]
  );

  const [activeTab, setActiveTab] = useState<'checklist' | 'overview' | 'commands' | 'recon' | 'privesc'>('checklist');
  const [privescPasteText, setPrivescPasteText] = useState('');

  useEffect(() => {
    setPrivescPasteText('');
  }, [machineId]);

  if (!isCatalogLoaded) {
    return (
      <SkeletonRegion label="Loading target…" className="mx-auto max-w-6xl space-y-5 pb-12">
        <Skeleton height={32} width={96} />
        <div aria-hidden="true" className="space-y-3">
          <Skeleton height={28} width="40%" />
          <div className="flex gap-2">
            <Skeleton height={20} width={56} rounded="rounded" />
            <Skeleton height={20} width={64} rounded="rounded" />
            <Skeleton height={20} width={72} rounded="rounded" />
          </div>
        </div>
        <div aria-hidden="true" className="flex gap-4 border-b border-subtle pb-2">
          {[72, 104, 56, 80].map((w, i) => (
            <Skeleton key={i} height={20} width={w} rounded="rounded" />
          ))}
        </div>
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-subtle bg-surface-card p-4 lg:col-span-2">
            <Skeleton height={16} width="30%" rounded="rounded" />
            <SkeletonText lines={5} />
          </div>
          <div className="space-y-3 rounded-2xl border border-subtle bg-surface-card p-4">
            <Skeleton height={16} width="50%" rounded="rounded" />
            <SkeletonText lines={3} />
          </div>
        </div>
      </SkeletonRegion>
    );
  }

  if (!machine) {
    return (
      <EmptyState
        className="min-h-[500px]"
        icon={AlertCircle}
        title="Target not found"
        description={
          <>
            The requested target ID <code className="font-mono tabular-nums text-primary">{id}</code> could not be located in the local catalog.
          </>
        }
        action={{ label: 'Back to tracker', icon: ArrowLeft, onClick: () => navigate('/tracker') }}
      />
    );
  }

  const isActiveTarget = activeTargetId === machine.id;

  const isUserPwned = isUserFlagDone(machine);
  const isRootPwned = isRootFlagDone(machine);

  const handleStatusChange = (newStatus: PipelineStatus) => {
    applyMachineStatusChange(machine, newStatus, updateMachineStatus, soundEnabled);
  };

  const openWriteup = () => {
    setWriteupMachineId(machine.id);
    navigate(`/writeup/${encodeURIComponent(machine.id)}`);
  };

  const engage = () => {
    setActiveTarget(machine.id);
    startTimer();
  };

  const pipelineStages: { id: PipelineStatus; label: string; dot: string }[] = [
    { id: 'backlog', label: 'Backlog', dot: 'bg-cyber-muted' },
    { id: 'recon', label: 'Recon in progress', dot: 'bg-callout-info-fg' },
    { id: 'foothold', label: 'Foothold obtained', dot: 'bg-callout-warn-fg' },
    { id: 'root', label: 'Root / system pwned', dot: 'bg-callout-danger-fg' },
    { id: 'completed', label: 'Completed & logged', dot: 'bg-callout-success-fg' },
  ];

  const tabs: { id: typeof activeTab; testId: string; label: string; count?: number }[] = [
    { id: 'checklist', testId: 'tab-checklist', label: 'Checklist' },
    { id: 'overview', testId: 'tab-flags', label: 'Flags & intel' },
    { id: 'recon', testId: 'tab-recon', label: 'Recon', count: machine.services?.length || undefined },
    { id: 'privesc', testId: 'tab-privesc', label: 'PrivEsc & PEAS' },
    { id: 'commands', testId: 'tab-commands', label: 'Commands' },
  ];

  const badges: React.ReactNode[] = [
    <PlatformBadge key="platform" platform={machine.platform} size="sm" />,
    <OsBadge key="os" os={machine.os} size="sm" />,
    <DifficultyBadge key="difficulty" difficulty={machine.difficulty} size="sm" />,
  ];

  const { roomUrl, ownHref, community } = resolveTargetExternalLinks(machine);

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="mx-auto max-w-6xl space-y-5 pb-12 text-sm"
    >
      <div data-tour="machine-header" className="space-y-2">
        {isFocusMode ? (
          <button
            aria-label="Exit focus, back to the full target page"
            onClick={() => navigate(`/target/${machine.id}`)}
            title="Exit focus mode"
            data-tour="machine-exit-focus"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[13px] font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary active:scale-[0.97] [@media(pointer:coarse)]:h-11"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Exit focus</span>
          </button>
        ) : (
          <button
            aria-label="Targets, back to target list"
            onClick={() => navigate('/tracker')}
            title="Back to Target List"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[13px] font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-primary active:scale-[0.97] [@media(pointer:coarse)]:h-11"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Targets</span>
          </button>
        )}

        <PageHeader
          title={machine.name}
          overflowAnchor="machine-menu"
          primaryAction={
            isActiveTarget ? (
              <CyberButton
                variant="secondary"
                size="md"
                iconLeft={isTimerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                aria-label={isTimerRunning ? 'Pause timer' : 'Resume timer'}
                title={isTimerRunning ? 'Pause' : 'Resume'}
                onClick={isTimerRunning ? pauseTimer : startTimer}
                data-tour="machine-engage"
                className="[@media(pointer:coarse)]:h-11"
              >
                {isTimerRunning ? 'Pause' : 'Resume'}
              </CyberButton>
            ) : (
              <CyberButton
                variant="primary"
                size="md"
                onClick={engage}
                data-tour="machine-engage"
                className="[@media(pointer:coarse)]:h-11"
              >
                Engage
              </CyberButton>
            )
          }
          actions={
            <>
              {isActiveTarget && (
                <button
                  onClick={() => {
                    setActiveTarget(null);
                    if (soundEnabled) playCyberSound('click');
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-secondary transition-colors hover:bg-surface-hover hover:text-callout-danger-fg active:scale-[0.97]"
                  title="Disengage Active Target"
                  aria-label="Disengage active target"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              {!machine.isActive && (
                <>
                  <CyberButton
                    variant="ghost"
                    size="md"
                    iconLeft={<FileText className="h-3.5 w-3.5" />}
                    onClick={openWriteup}
                  >
                    Writeup Studio
                  </CyberButton>
                  {!isFocusMode && (
                    <button
                      aria-label="Enter focus mode"
                      onClick={() => navigate(`/target/${machine.id}/focus`)}
                      title="Enter Focus Mode"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-secondary transition-colors hover:bg-surface-hover hover:text-primary active:scale-[0.97]"
                    >
                      <Crosshair className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </>
          }
          overflow={
            machine.isActive
              ? (isActiveTarget ? [{ id: 'disengage', label: 'Disengage target', icon: <X className="h-4 w-4" />, danger: true, onSelect: () => setActiveTarget(null) }] : [])
              : [
                  { id: 'writeup', label: 'Writeup Studio', icon: <FileText className="h-4 w-4" />, onSelect: openWriteup },
                  isFocusMode
                    ? { id: 'focus', label: 'Exit focus mode', icon: <Eye className="h-4 w-4" />, onSelect: () => navigate(`/target/${machine.id}`) }
                    : { id: 'focus', label: 'Focus mode', icon: <Crosshair className="h-4 w-4" />, onSelect: () => navigate(`/target/${machine.id}/focus`) },
                  ...(isActiveTarget
                    ? [{ id: 'disengage', label: 'Disengage target', icon: <X className="h-4 w-4" />, danger: true, onSelect: () => setActiveTarget(null) }]
                    : []),
                ]
          }
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-x-4 sm:gap-y-2">
            <TargetTypeBadge machine={machine} size="sm" />
            <BadgeOverflow badges={badges} max={isPhone ? 3 : 2} inline={isPhone} />
            {machine.isActive ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-callout-warn-fg">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Active Lab · HTB ToS Protected</span>
              </span>
            ) : (
              <EditableIpBadge machineId={machine.id} initialIp={machine.ip} size="sm" showLabel />
            )}
            <span className="inline-flex items-center gap-1.5 text-secondary">
              <Clock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <TargetSessionTimerDisplay
                machineId={machine.id}
                fallbackSeconds={machine.timeSpentSeconds}
                isActiveTarget={isActiveTarget}
                className="font-mono tabular-nums text-sm font-semibold text-primary"
                testId="target-timer"
              />
              <InlineTimerEditor machineId={machine.id} showReset />
            </span>
            {roomUrl && (
              <a
                href={roomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-callout-info-fg hover:underline max-sm:min-h-6"
              >
                {isStartingPointHubUrl(machine.roomUrl) ? STARTING_POINT_HUB_LABEL : 'Official room'} <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            {!machine.isActive && ownHref && (
              <a
                href={ownHref}
                {...(isTauriTarget() ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="inline-flex items-center gap-1 text-xs font-medium text-callout-info-fg hover:underline max-sm:min-h-6"
              >
                Writeup
              </a>
            )}
            {!machine.isActive && community && (
              <a
                href={community.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-callout-info-fg hover:underline max-sm:min-h-6"
              >
                {ownHref && machine.platform !== 'HTB' ? 'Community writeup' : community.label} <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </PageHeader>
      </div>

      {machine.isActive ? (
        <TargetActiveLockout machine={machine} variant="page" />
      ) : (
        <>
          <div data-tour="machine-summary">
            <MachineSummaryStrip machine={machine} machineLoot={machineLoot} onNavigate={setActiveTab} />
          </div>

          {/* Navigation tabs: single line, horizontally scrollable */}
          <ScrollFade data-tour="machine-tabs" fadeSize="3.5rem" className="-mx-4 border-b border-subtle px-4 sm:mx-0 sm:px-0 max-sm:pr-14">
            <div className="flex min-w-max items-center gap-1">
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    data-testid={tab.testId}
                    className={`-mb-px inline-flex min-h-11 flex-shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[13px] font-medium transition-colors sm:min-h-9 ${
                      selected
                        ? 'border-accent text-primary'
                        : 'border-transparent text-muted hover:text-primary'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className="rounded px-1.5 text-xs font-medium tabular-nums bg-surface-sunken text-secondary">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </ScrollFade>

      {/* Main tab stage */}
      {activeTab === 'checklist' ? (
        <ChecklistWorkspace
          machine={machine}
          onOpenInWriteup={openWriteup}
        />
      ) : activeTab === 'commands' ? (
        <div>
          <QuickCommandsTab machine={machine} />
        </div>
      ) : activeTab === 'recon' ? (
        <div>
          <TargetReconDropzone
            machine={machine}
            onUpdateMachine={updateMachine}
            soundEnabled={soundEnabled}
          />
        </div>
      ) : activeTab === 'privesc' ? (
        <Suspense
          fallback={
            <SkeletonRegion label="Loading PrivEsc & PEAS Triage…" className="space-y-3">
              <Skeleton height={44} width="100%" />
              <SkeletonText lines={5} />
            </SkeletonRegion>
          }
        >
          <PrivEscTriageTab
            key={machine.id}
            rawText={privescPasteText}
            onRawTextChange={setPrivescPasteText}
            targetMachine={machine}
            isTargetFrozen={machine.status === 'completed'}
            soundEnabled={soundEnabled}
            onAddFinding={addFinding}
            onAddCredential={addCredential}
            onUpdateMachine={updateMachine}
          />
        </Suspense>
      ) : (
        <div className="space-y-8">

          {/* Lifecycle */}
          <section aria-labelledby="target-lifecycle-heading">
            <h2 id="target-lifecycle-heading" className="mb-2 text-sm font-semibold text-primary">Attack lifecycle</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {pipelineStages.map((stage) => {
                const isSelected = machine.status === stage.id;
                return (
                  <button
                    key={stage.id}
                    onClick={() => handleStatusChange(stage.id)}
                    aria-pressed={isSelected}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border px-2.5 py-2 text-center text-[13px] font-medium transition-[transform,background-color,border-color,color] active:scale-[0.97] sm:min-h-9 ${
                      isSelected
                        ? 'border-accent bg-accent-muted text-primary'
                        : 'border-subtle bg-surface-card text-muted hover:border-strong hover:text-primary'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${stage.dot}`} aria-hidden="true" />
                    <span>{stage.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Flags */}
          <TargetFlagsVault
            machine={machine}
            isUserPwned={isUserPwned}
            isRootPwned={isRootPwned}
            soundEnabled={soundEnabled}
            updateMachine={updateMachine}
            variant="page"
          />

          {/* Loot on this host */}
          <HostLootPanel key={machine.id} machine={machine} machineLoot={machineLoot} />

          {/* Domain & Virtual Hosts */}
          <DomainVhostSection machine={machine} />

          {/* Port Triage (shown when no recon services exist, or when manual triage entries do) */}
          {(!machine.services || machine.services.length === 0 || Object.keys(machine.portTriage ?? {}).length > 0) && <PortTriageTable machine={machine} />}

          {/* Security Findings */}
          <LabFindingsPanel machine={machine} />

          {/* Solve Independence & Review Timeline */}
          <LabTimelineAndIndependence machine={machine} />

          {/* Discovered attack surface */}
          {machine.services && machine.services.length > 0 && (
            <section aria-labelledby="target-surface-heading">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h2 id="target-surface-heading" className="text-sm font-semibold text-primary">
                  Attack surface ({machine.services.length} ports)
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('recon')}
                  className="text-xs font-medium text-callout-info-fg hover:underline"
                >
                  View full recon matrix &rarr;
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {machine.services.map((svc) => (
                  <span
                    key={`${svc.port}-${svc.protocol}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-subtle bg-surface-card px-2 py-1 text-xs"
                  >
                    <span className="font-mono tabular-nums font-medium text-primary">{svc.port}/{svc.protocol}</span>
                    <span className="text-secondary">{svc.service}</span>
                    {svc.version && <span className="text-[11px] text-muted">({svc.version})</span>}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Spoiler hint */}
          <TargetHintSection machine={machine} variant="page" />

          {/* Tags */}
          <TargetTagsSection machine={machine} updateMachine={updateMachine} variant="page" />

          {/* Field notes */}
          <TargetFieldNotesSection
            machine={machine}
            globalVars={globalVars}
            soundEnabled={soundEnabled}
            updateMachine={updateMachine}
            variant="page"
          />

        </div>
      )}
        </>
      )}
    </m.div>
  );
};
