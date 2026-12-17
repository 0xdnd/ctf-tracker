import React from 'react';
import { useEngageTarget } from '../../hooks/useEngageTarget';
import { 
  Crosshair, 
  Clock, 
  ChevronRight, 
  ChevronLeft, 
  FileText, 
  Sparkles,
  Layers,
  Radio,
  Key,
  Zap,
  Award,
  Plus,
  Lock,
  GripVertical
} from 'lucide-react';
import { Machine, PipelineStatus } from '../../types';
import { useCtfStore } from '../../store/useCtfStore';
import { entersRootStage, STAGE_LABEL } from '../../utils/pipeline';
import { useShallow } from 'zustand/react/shallow';
import { formatDurationHuman, playCyberSound, triggerRootCelebration } from '../../utils/helpers';
import { CardIpBadge } from './CardIpBadge';
import { BadgeOverflow } from '../common/BadgeOverflow';
import { ShareLinkButton } from '../common/ShareLinkButton';
import { TargetTypeBadge } from '../common/TargetTypeBadge';
import { CyberButton } from '../common/CyberButton';
import { CompactIconButton } from '../common/CompactIconButton';
import { useMediaQuery, matchesQuery, LG_QUERY, PHONE_QUERY } from '../../hooks/useMediaQuery';
import { GridView } from './GridView';
import { FlagPill } from './FlagPill';
import { machineChips } from './machineChips';
import { ScrollFade } from '../common/ScrollFade';

import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  POINTER_SENSOR_OPTIONS,
  kanbanCollisionDetection,
  shouldIgnoreCardDragStart,
} from './kanbanDnd';

export { kanbanCollisionDetection, shouldIgnoreCardDragStart };


interface KanbanBoardProps {
  filteredMachines: Machine[];
}

interface LaneConfig {
  id: PipelineStatus;
  title: string;
  subtitle: string;
  dotClass: string;
  icon: React.ComponentType<{ className?: string }>;
  emptyLine: string;
}

const LANES: LaneConfig[] = [
  {
    id: 'backlog',
    title: STAGE_LABEL.backlog,
    subtitle: 'Queued and scoped labs',
    dotClass: 'bg-surface-hover border border-strong',
    icon: Layers,
    emptyLine: 'No queued machines.',
  },
  {
    id: 'recon',
    title: STAGE_LABEL.recon,
    subtitle: 'Port and web enumeration',
    dotClass: 'bg-accent',
    icon: Radio,
    emptyLine: 'Drag a target here to start recon.',
  },
  {
    id: 'foothold',
    title: STAGE_LABEL.foothold,
    subtitle: 'User shell and initial access',
    dotClass: 'bg-callout-warn-fg',
    icon: Key,
    emptyLine: 'Drag a target here once you have a user shell.',
  },
  {
    id: 'root',
    title: 'Rooted',
    subtitle: 'Root flag captured',
    dotClass: 'bg-callout-success-fg',
    icon: Zap,
    emptyLine: 'Drag a target here after capturing root.',
  },
  {
    id: 'completed',
    title: STAGE_LABEL.completed,
    subtitle: 'Writeup archived and retired',
    dotClass: 'bg-callout-tip-fg',
    icon: Award,
    emptyLine: 'Move finished machines here to log writeups.',
  },
];

/** Cards rendered per lane initially, and added per scroll / "Load more" step (keeps the DOM small). */
const LANE_PAGE_SIZE = 24;

const LANE_DOT_BY_STATUS: Record<string, string> = Object.fromEntries(LANES.map((l) => [l.id, l.dotClass]));

const LANE_STRIP_BY_STATUS: Record<string, string> = {
  backlog: 'bg-border-strong',
  recon: 'bg-accent',
  foothold: 'bg-callout-warn-fg',
  root: 'bg-callout-success-fg',
  completed: 'bg-callout-tip-fg',
};

/** Hover/focus reveal for secondary actions; always visible on touch. Opacity only, so keyboard focus still works. */
const REVEAL =
  'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 transition-opacity duration-150';

const SHARE_ICON_BTN =
  'h-6 w-6 tap-target-sm !border-transparent !bg-transparent hover:!bg-surface-hover hover:!text-accent';

interface KanbanCardProps {
  machine: Machine;
  isActiveTarget: boolean;
  justDropped?: boolean;
  onSelect: (id: string) => void;
  onSetTarget: (e: React.MouseEvent, id: string) => void;
  onAdvance: (e: React.MouseEvent, m: Machine, nextStatus: PipelineStatus) => void;
  onRetreat: (e: React.MouseEvent, m: Machine, prevStatus: PipelineStatus) => void;
  onOpenReport: (id: string) => void;
  onToggleUserFlag: (id: string) => void;
  onToggleRootFlag: (id: string, hasRoot: boolean) => void;
  prevLane?: PipelineStatus;
  nextLane?: PipelineStatus;
}

const KanbanCard = React.memo<KanbanCardProps>(({
  machine: m,
  isActiveTarget,
  justDropped = false,
  onSelect,
  onSetTarget,
  onAdvance,
  onRetreat,
  onOpenReport,
  onToggleUserFlag,
  onToggleRootFlag,
  prevLane,
  nextLane,
}) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: m.id,
    data: { machine: m },
  });

  // Whole-card dragging works for mouse/pen (ignoring editable inputs); touch drags start
  // exclusively from the 44px touch-none grip handle so vertical lane swipes scroll naturally.
  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || shouldIgnoreCardDragStart(e.target)) return;
    listeners?.onPointerDown?.(e);
  };

  const handleDragHandlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    listeners?.onPointerDown?.(e);
  };

  const handleDragHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    listeners?.onKeyDown?.(e);
  };

  const { badges: metaBadges, labels: chipLabels } = machineChips(m, {
    order: ['platform', 'os', 'difficulty'],
    extras: m.certifications || [],
  });

  const isRootStage = m.status === 'root' || m.status === 'completed';

  return (
    <div
      ref={setNodeRef}
      onPointerDown={handleCardPointerDown}
      data-testid="kanban-card"
      role="presentation"
      onClick={() => onSelect(m.id)}
      className={`group cyber-kanban-contain relative cursor-pointer active:cursor-grabbing overflow-hidden rounded-lg border p-3 transition-interactive duration-150 surface-card-depth ${
        isDragging
          ? 'opacity-40 border-dashed border-accent/60 bg-surface-sunken'
          : isActiveTarget
          ? 'border-accent bg-accent-muted ring-1 ring-accent/40'
          : 'border-subtle bg-surface-card hover:border-strong hover:bg-surface-hover hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:transform-none'
      } ${justDropped && isRootStage ? 'root-shimmer' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full ${LANE_STRIP_BY_STATUS[m.status] ?? LANE_STRIP_BY_STATUS.backlog}`}
      />
      {/* Row 1: drag handle, status dot, name, stage and engage controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onPointerDown={handleDragHandlePointerDown}
          onKeyDown={handleDragHandleKeyDown}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex h-6 w-5 -ml-1 shrink-0 items-center justify-center rounded-sm text-muted hover:text-primary hover:bg-surface-hover cursor-grab active:cursor-grabbing touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:w-8"
          aria-label={`Drag ${m.name} to another stage`}
          title="Drag to move between stages"
        >
          <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${LANE_DOT_BY_STATUS[m.status] ?? LANE_DOT_BY_STATUS.backlog} ${isActiveTarget ? 'live-pulse-dot ring-2 ring-accent/35' : ''}`}
        />
        {/* Primary keyboard activator: kept separate from dnd-kit drag listeners so Enter/Space reliably opens details. */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(m.id);
          }}
          className={`line-clamp-2 min-h-6 min-w-0 flex-1 cursor-pointer break-words rounded-xs xl:group-hover:pr-16 xl:group-focus-within:pr-16 ${isActiveTarget ? 'xl:pr-6' : ''} border-0 bg-transparent p-0 text-left font-sans text-sm font-semibold leading-snug text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
        >
          {m.name}
        </button>
        <TargetTypeBadge machine={m} />

        {/* From xl (>= 1280px) the stage and engage controls float over the card corner so they never overlap narrow 1024px card titles. */}
        <div role="presentation" onClick={(e) => e.stopPropagation()} className="flex shrink-0 items-center gap-0.5 xl:absolute xl:right-1.5 xl:top-2 xl:rounded-md xl:group-hover:bg-surface-card xl:group-focus-within:bg-surface-card">
        <div className={`flex shrink-0 items-center gap-0.5 [@media(pointer:coarse)]:gap-3 ${REVEAL}`}>
          {prevLane && (
            <CompactIconButton
              tone="muted"
              onClick={(e) => onRetreat(e, m, prevLane)}
              title={`Move back to ${prevLane}`}
              aria-label={`Move ${m.name} back to ${prevLane}`}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </CompactIconButton>
          )}
          {nextLane && (
            <CompactIconButton
              tone="muted"
              onClick={(e) => onAdvance(e, m, nextLane)}
              className="hover:text-accent"
              title={`Advance stage to ${nextLane}`}
              aria-label={`Advance ${m.name} to ${nextLane}`}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </CompactIconButton>
          )}
        </div>

        <CompactIconButton
          tone="muted"
          onClick={(e) => onSetTarget(e, m.id)}
          className={isActiveTarget ? '!text-accent' : REVEAL}
          title={isActiveTarget ? 'Currently engaged target' : 'Engage target and start timer'}
          aria-label={isActiveTarget ? `Currently engaged target: ${m.name}` : `Engage target ${m.name} and start timer`}
        >
          <Crosshair className="h-4 w-4" />
        </CompactIconButton>
        </div>
      </div>

      {/* Row 2: IP (telemetry) and time spent */}
      {m.isActive ? (
        <div className="mt-1.5 pl-4 text-xs text-muted font-mono flex items-center justify-between">
          <span className="flex items-center gap-1 text-callout-warn-fg">
            <Lock className="h-3 w-3 text-callout-warn-fg" /> HTB ToS Protected
          </span>
          <div className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted">
            <Clock className="h-3 w-3" />
            <span>{formatDurationHuman(m.timeSpentSeconds)}</span>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-1 flex items-center justify-between gap-2 pl-4">
            <CardIpBadge machineId={m.id} initialIp={m.ip} size="xs" className="font-mono text-xs tabular-nums" />
            <div className={`flex items-center gap-1 font-mono text-xs tabular-nums text-muted ${REVEAL}`}>
              <Clock className="h-3 w-3" />
              <span>{formatDurationHuman(m.timeSpentSeconds)}</span>
            </div>
          </div>

          {/* Row 3: platform/OS/difficulty badges (+N), interactive flags and utility actions */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-4">
            <BadgeOverflow
              badges={metaBadges}
              labels={chipLabels}
              max={3}
              className="flex-wrap"
            />
            <div role="presentation" onClick={(e) => e.stopPropagation()} className="flex shrink-0 items-center gap-1">
              <div className={`flex items-center gap-0.5 ${REVEAL}`}>
                <ShareLinkButton
                  path={`/target/${m.id}`}
                  title={m.name}
                  iconOnly
                  className={SHARE_ICON_BTN}
                />
                <CompactIconButton
                  tone="muted"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReport(m.id);
                  }}
                  className="hover:text-accent"
                  title="Open pentest pre-report"
                  aria-label={`Open pentest pre-report for ${m.name}`}
                >
                  <FileText className="h-3 w-3" />
                </CompactIconButton>
              </div>
              <FlagPill machine={m} onToggleUserFlag={onToggleUserFlag} onToggleRootFlag={onToggleRootFlag} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}, (prev, next) => {
  return (
    prev.machine === next.machine &&
    prev.isActiveTarget === next.isActiveTarget &&
    prev.justDropped === next.justDropped &&
    prev.prevLane === next.prevLane &&
    prev.nextLane === next.nextLane
  );
});


interface KanbanLaneProps {
  lane: LaneConfig;
  /** Read once in KanbanBoard (one media-query listener for the board, not one per lane). */
  isPhone: boolean;
  isDesktop: boolean;
  isMobileActive: boolean;
  isDraggingAny: boolean;
  justDroppedId: string | null;
  laneMachines: Machine[];
  limit: number;
  setLaneLimits: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  displayedMachines: Machine[];
  activeTargetId: string | null;
  prevLane: PipelineStatus | undefined;
  nextLane: PipelineStatus | undefined;
  setSelectedMachineId: (id: string) => void;
  handleSetTarget: (e: React.MouseEvent, id: string) => void;
  handleAdvance: (e: React.MouseEvent, m: Machine, nextStatus: PipelineStatus) => void;
  handleRetreat: (e: React.MouseEvent, m: Machine, prevStatus: PipelineStatus) => void;
  onToggleUserFlag: (id: string) => void;
  onToggleRootFlag: (id: string, hasRoot: boolean) => void;
  setReportMachineId: (id: string) => void;
}

const KanbanLane = React.memo<KanbanLaneProps>(({
  lane, isPhone, isDesktop, isMobileActive, isDraggingAny, justDroppedId, laneMachines, limit, setLaneLimits, displayedMachines, activeTargetId, prevLane, nextLane, setSelectedMachineId, handleSetTarget, handleAdvance, handleRetreat, onToggleUserFlag, onToggleRootFlag, setReportMachineId
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: lane.id,
    data: { lane, laneId: lane.id },
    disabled: !isDesktop && !isMobileActive,
  });

  const handleLaneScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 400) {
      if (limit < laneMachines.length) {
        setLaneLimits(prev => ({ ...prev, [lane.id]: Math.min(laneMachines.length, limit + LANE_PAGE_SIZE) }));
      }
    }
  };

  const LaneIcon = lane.icon;
  const setNewMachineModalOpen = useCtfStore((st) => st.setNewMachineModalOpen);

  return (
    <div
      ref={setNodeRef}
      data-lane-id={lane.id}
      className={`rounded-xl border transition-all duration-150 overflow-hidden surface-card-depth ${
        isOver 
          ? 'border-accent bg-accent/[0.10] ring-2 ring-accent/50' 
          : isDraggingAny
          ? 'border-subtle bg-surface-sunken/80 opacity-85'
          : 'border-subtle bg-surface-sunken/80'
      } backdrop-blur-sm ${
        isMobileActive ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
      } lg:h-[var(--kanban-h,calc(100vh-270px))] lg:min-h-[480px] lg:snap-start ${
        laneMachines.length === 0 ? 'lg:w-40 lg:shrink-0' : 'lg:w-60 lg:min-w-[10.5rem] lg:max-w-[30rem] lg:flex-1'
      }`}
    >
      {/* Lane header: sentence-case title, mono count */}
      <div className={`border-b px-3 py-2.5 flex-shrink-0 flex items-center justify-between gap-3 font-sans transition-colors duration-150 ${isOver ? 'border-accent/60 bg-accent/15' : 'border-subtle bg-surface-card/90'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <LaneIcon className="w-3.5 h-3.5 shrink-0 text-muted" />
          <div className="min-w-0">
            <h2 className="text-[13px] xl:text-sm font-semibold text-primary font-sans whitespace-nowrap truncate">
              {lane.title}
            </h2>
            <div className={`text-xs text-muted truncate font-sans ${laneMachines.length === 0 ? 'lg:hidden' : 'lg:hidden xl:block'}`} title={lane.subtitle}>{lane.subtitle}</div>
            {laneMachines.length > limit && (
                <CyberButton
                  variant="secondary"
                  size="xs"
                  onClick={() => setLaneLimits(prev => ({ ...prev, [lane.id]: laneMachines.length }))}
                  className="mt-1 border-accent/30 bg-accent-muted text-accent hover:bg-accent/20"
                  title="Render all targets in this lane immediately"
                >
                  Show all
                </CyberButton>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span data-testid="kanban-lane-count" className="font-mono text-xs font-medium text-muted tabular-nums select-none">
            {laneMachines.length}
          </span>
        </div>
      </div>

      <div 
        onScroll={handleLaneScroll}
        className={`flex-1 p-2 space-y-2 md:overflow-y-auto ${isDraggingAny ? '' : 'scroll-smooth'}`}
      >
        {isDraggingAny && isOver && laneMachines.length > 0 && !isPhone && (
          <div
            aria-hidden="true"
            className="h-10 rounded-lg border-2 border-dashed border-accent/60 bg-accent/10 transition-opacity duration-150"
          />
        )}
        {isPhone ? (
          // Phones: the same compact row the Cards layout uses (6+ targets per screen); stage moves go through the flags.
          // Only the open lane is mounted; the others are display:none on a phone, so their cards would be dead DOM.
          isMobileActive ? <GridView filteredMachines={displayedMachines} /> : null
        ) : (
          displayedMachines.map((m) => (
            <div
              key={m.id}
              className={m.id === justDroppedId ? '' : 'card-enter'}
            >
              <KanbanCard
                machine={m}
                isActiveTarget={activeTargetId === m.id}
                justDropped={m.id === justDroppedId}
                prevLane={prevLane}
                nextLane={nextLane}
                onSelect={setSelectedMachineId}
                onSetTarget={handleSetTarget}
                onAdvance={handleAdvance}
                onRetreat={handleRetreat}
                onOpenReport={setReportMachineId}
                onToggleUserFlag={onToggleUserFlag}
                onToggleRootFlag={onToggleRootFlag}
              />
            </div>
          ))
        )}

        {laneMachines.length > displayedMachines.length && (
          <div className="pt-2 pb-1 px-2 flex flex-col items-center gap-2 border-t border-subtle bg-surface-sunken/60 rounded-lg">
            <div className="text-xs text-muted font-sans">
              Showing <span className="font-mono text-primary font-medium tabular-nums">{displayedMachines.length}</span> of <span className="font-mono text-primary font-medium tabular-nums">{laneMachines.length}</span> targets
            </div>
            <div className="flex items-center gap-2 w-full">
              <CyberButton
                variant="secondary"
                size="sm"
                iconLeft={<Sparkles className="w-3.5 h-3.5" />}
                onClick={() => setLaneLimits(prev => ({ ...prev, [lane.id]: Math.min(laneMachines.length, limit + LANE_PAGE_SIZE) }))}
                className="flex-1 text-accent hover:border-accent"
              >
                Load +{LANE_PAGE_SIZE} More
              </CyberButton>
              {laneMachines.length > limit + LANE_PAGE_SIZE && (
                <CyberButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setLaneLimits(prev => ({ ...prev, [lane.id]: laneMachines.length }))}
                  title="Render all remaining targets in this lane"
                >
                  Show all
                </CyberButton>
              )}
            </div>
          </div>
        )}

        {laneMachines.length === 0 && (
          <div
            className={`min-h-[144px] rounded-xl border border-dashed p-3 flex flex-col items-center justify-center gap-2.5 text-center transition-colors duration-150 ${
              isOver
                ? 'border-accent bg-accent/10'
                : 'border-subtle bg-surface-card/40'
            }`}
          >
            {/* Ghost wireframe card silhouette so empty lanes read as crisp drop targets */}
            <div
              aria-hidden="true"
              className={`w-full max-w-[136px] rounded-lg border border-dashed p-2 space-y-1.5 transition-colors duration-150 ${
                isOver
                  ? 'border-accent/60 bg-surface-card/90'
                  : 'border-subtle/80 bg-surface-card/70 opacity-75'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full shrink-0 ${lane.dotClass}`} />
                <span className="h-2 flex-1 rounded bg-surface-sunken" />
              </div>
              <div className="h-1.5 w-3/4 rounded bg-surface-sunken/90" />
              <div className="flex gap-1 pt-0.5">
                <span className="h-2.5 w-8 rounded bg-surface-sunken/80" />
                <span className="h-2.5 w-10 rounded bg-surface-sunken/80" />
              </div>
            </div>
            <p className={`text-xs leading-snug max-w-[16ch] font-sans ${isOver ? 'text-accent font-medium' : 'text-muted'}`}>
              {isOver ? `Drop into ${lane.title}` : lane.emptyLine}
            </p>
            {lane.id === 'backlog' && (
              <CyberButton
                variant="secondary"
                size="xs"
                iconLeft={<Plus className="w-3 h-3" />}
                onClick={() => setNewMachineModalOpen(true)}
              >
                Add machine
              </CyberButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

interface MobileLaneTabProps {
  lane: LaneConfig;
  laneCount: number;
  isSelected: boolean;
  isDesktop: boolean;
  onSelect: (laneId: PipelineStatus) => void;
}

const MobileLaneTab = React.memo<MobileLaneTabProps>(({
  lane,
  laneCount,
  isSelected,
  isDesktop,
  onSelect,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: `tab-${lane.id}`,
    data: { laneId: lane.id },
    disabled: isDesktop,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={isSelected}
      onClick={() => onSelect(lane.id)}
      className={`interactive-surface px-3 py-1.5 min-h-[44px] rounded-lg text-sm font-medium whitespace-nowrap flex items-center gap-1.5 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isOver
          ? 'bg-accent/15 border border-accent text-accent ring-2 ring-accent/50'
          : isSelected
          ? 'bg-surface-card border border-accent text-accent'
          : 'bg-surface-card text-tertiary border border-subtle'
      }`}
    >
      <span>{lane.title}</span>
      <span className="font-mono text-xs tabular-nums">
        {laneCount}
      </span>
    </button>
  );
});

export const KanbanBoard: React.FC<KanbanBoardProps> = ({ filteredMachines }) => {
  const {
    setSelectedMachineId,
    updateMachineStatus,
    toggleUserFlag,
    toggleRootFlag,
    activeTargetId,
    soundEnabled,
    setReportMachineId,
    hideEmptyLanes,
  } = useCtfStore(
    useShallow((s) => ({
      setSelectedMachineId: s.setSelectedMachineId,
      updateMachineStatus: s.updateMachineStatus,
      toggleUserFlag: s.toggleUserFlag,
      toggleRootFlag: s.toggleRootFlag,
      activeTargetId: s.activeTargetId,
      soundEnabled: s.soundEnabled,
      setReportMachineId: s.setReportMachineId,
      hideEmptyLanes: s.filters.hideEmptyLanes,
    }))
  );

  const isPhone = useMediaQuery(PHONE_QUERY);
  const isDesktop = useMediaQuery(LG_QUERY);
  const [laneLimits, setLaneLimits] = React.useState<Record<string, number>>({});
  const [mobileActiveLane, setMobileActiveLane] = React.useState<PipelineStatus>('backlog');
  const [activeDragMachine, setActiveDragMachine] = React.useState<Machine | null>(null);
  const [justDroppedId, setJustDroppedId] = React.useState<string | null>(null);
  const dropClearTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDraggingAny = activeDragMachine !== null;

  React.useEffect(() => {
    return () => {
      if (dropClearTimerRef.current) clearTimeout(dropClearTimerRef.current);
    };
  }, []);

  // Fill the main scroll area: lane height = visible main height - board offset - 20px gap.
  // The wrapper's lg:-mb-7 cancels most of main's 48px bottom padding so no page-level scrollbar appears.
  const gridRef = React.useRef<HTMLDivElement>(null);
  const [laneHeight, setLaneHeight] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    const grid = gridRef.current;
    const main = grid?.closest('main') as HTMLElement | null;
    if (!grid || !main) return;
    const measure = () => {
      if (!matchesQuery(LG_QUERY)) {
        setLaneHeight((prev) => (prev === null ? prev : null));
        return;
      }
      const mainRect = main.getBoundingClientRect();
      const scale = main.offsetHeight > 0 ? mainRect.height / main.offsetHeight : 1;
      const top = (grid.getBoundingClientRect().top - mainRect.top) / (scale || 1) + main.scrollTop;
      const next = Math.max(480, Math.floor(main.clientHeight - top - 20));
      setLaneHeight((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    let el: HTMLElement | null = grid.parentElement;
    ro.observe(main);
    while (el && el !== main) {
      ro.observe(el);
      el = el.parentElement;
    }
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [filteredMachines.length]);

  const handleAdvance = React.useCallback((e: React.MouseEvent, m: Machine, nextStatus: PipelineStatus) => {
    e.stopPropagation();
    updateMachineStatus(m.id, nextStatus);
    const shouldPlaySound = useCtfStore.getState().soundEnabled;
    if (nextStatus === 'root' || nextStatus === 'completed') {
      if (entersRootStage(m.status, nextStatus)) triggerRootCelebration();
      if (shouldPlaySound) playCyberSound('root');
    } else {
      if (shouldPlaySound) playCyberSound('toggle');
    }
  }, [updateMachineStatus]);

  const handleRetreat = React.useCallback((e: React.MouseEvent, m: Machine, prevStatus: PipelineStatus) => {
    e.stopPropagation();
    updateMachineStatus(m.id, prevStatus);
    if (useCtfStore.getState().soundEnabled) playCyberSound('toggle');
  }, [updateMachineStatus]);

  const handleToggleRootFlag = React.useCallback((id: string, hasRoot: boolean) => {
    toggleRootFlag(id);
    if (!hasRoot) {
      triggerRootCelebration();
      if (useCtfStore.getState().soundEnabled) playCyberSound('root');
    }
  }, [toggleRootFlag]);

  const engage = useEngageTarget();
  const handleSetTarget = React.useCallback((e: React.MouseEvent, machineId: string) => {
    e.stopPropagation();
    engage(machineId);
  }, [engage]);

  const visibleLanes = React.useMemo(() => {
    if (!hideEmptyLanes || isDraggingAny) return LANES;
    const populated = LANES.filter((lane) => filteredMachines.some((m) => m.status === lane.id));
    return populated.length > 0 ? populated : LANES;
  }, [hideEmptyLanes, isDraggingAny, filteredMachines]);

  // If the active mobile lane is hidden by empty-lanes filter, fallback to first visible lane
  React.useEffect(() => {
    if (hideEmptyLanes && !visibleLanes.some((l) => l.id === mobileActiveLane)) {
      if (visibleLanes[0]) {
        setMobileActiveLane(visibleLanes[0].id);
      }
    }
  }, [hideEmptyLanes, visibleLanes, mobileActiveLane]);

  // One memo for every lane: stable per-lane arrays (full lane + displayed slice) so React.memo(KanbanLane) holds
  // across unrelated parent re-renders. The engaged target is pinned into the displayed slice.
  const laneData = React.useMemo(() => {
    const byLane = new Map<PipelineStatus, { laneMachines: Machine[]; displayedMachines: Machine[] }>();
    for (const lane of LANES) {
      byLane.set(lane.id, { laneMachines: [], displayedMachines: [] });
    }
    for (const m of filteredMachines) {
      byLane.get(m.status)?.laneMachines.push(m);
    }
    for (const lane of LANES) {
      const entry = byLane.get(lane.id)!;
      const all = entry.laneMachines;
      const limit = laneLimits[lane.id] ?? LANE_PAGE_SIZE;
      if (all.length <= limit) {
        entry.displayedMachines = all;
        continue;
      }
      let slice = all.slice(0, limit);
      if (activeTargetId && !slice.some((m) => m.id === activeTargetId)) {
        const activeM = all.find((m) => m.id === activeTargetId);
        if (activeM) {
          slice = [activeM, ...slice.slice(0, limit - 1)];
        }
      }
      entry.displayedMachines = slice;
    }
    return byLane;
  }, [filteredMachines, laneLimits, activeTargetId]);

  const sensors = useSensors(
    useSensor(PointerSensor, POINTER_SENSOR_OPTIONS),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = (e: DragStartEvent) => {
    setActiveDragMachine(e.active.data.current?.machine || null);
  };

  const handleDragCancel = () => {
    setActiveDragMachine(null);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveDragMachine(null);
    const { active, over } = e;
    if (!over) return;

    const machine = active.data.current?.machine as Machine;
    const newStatus = (over.data.current?.laneId ?? over.id) as PipelineStatus;

    if (machine && newStatus && machine.status !== newStatus) {
      if (soundEnabled) playCyberSound('flag');
      if (dropClearTimerRef.current) clearTimeout(dropClearTimerRef.current);
      setJustDroppedId(machine.id);
      dropClearTimerRef.current = setTimeout(() => {
        setJustDroppedId((curr) => (curr === machine.id ? null : curr));
      }, 350);
      updateMachineStatus(machine.id, newStatus);
      if (entersRootStage(machine.status, newStatus)) {
        triggerRootCelebration();
      }
    }
  };

  const handleSelectMobileLane = React.useCallback((laneId: PipelineStatus) => {
    setMobileActiveLane(laneId);
    if (soundEnabled) playCyberSound('toggle');
  }, [soundEnabled]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={kanbanCollisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div style={laneHeight ? ({ '--kanban-h': `${laneHeight}px` } as React.CSSProperties) : undefined} className="w-full pb-8 lg:pb-0 lg:h-[calc(var(--kanban-h,calc(100vh-270px))-28px)] lg:min-h-[452px]">
      {/* 1. MOBILE RESPONSIVE STICKY LANE TABS (< lg) - Eliminates Nested Scroll Trap & Pinching */}
      <div className="lg:hidden sticky top-0 z-20 bg-surface-sunken/95 py-1.5 mb-2 backdrop-blur-md border-b border-subtle">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {visibleLanes.map((lane) => (
            <MobileLaneTab
              key={lane.id}
              lane={lane}
              laneCount={laneData.get(lane.id)?.laneMachines.length ?? 0}
              isSelected={mobileActiveLane === lane.id}
              isDesktop={isDesktop}
              onSelect={handleSelectMobileLane}
            />
          ))}
        </div>
      </div>

      {/* 2. RESPONSIVE GRID LAYOUT: Single un-trapped container on mobile, multi-column lane grid on desktop */}
      <ScrollFade
        ref={gridRef}
        unstyled
        fade="end"
        fadeSize="56px"
        role="region"
        aria-label="Kanban lanes, scroll horizontally"
        className={`grid grid-cols-1 gap-3.5 lg:gap-2.5 items-start transition-colors lg:flex lg:overflow-x-auto ${isDraggingAny ? '' : 'lg:snap-x lg:snap-mandatory'} lg:pb-3 lg:scroll-pl-0 rounded-xl`}
      >
        {visibleLanes.map((lane) => {
          const { laneMachines, displayedMachines } = laneData.get(lane.id)!;
          const limit = laneLimits[lane.id] ?? LANE_PAGE_SIZE;
          const isMobileActive = mobileActiveLane === lane.id;

          const fullLaneIdx = LANES.findIndex((l) => l.id === lane.id);
          const prevLane = fullLaneIdx > 0 ? LANES[fullLaneIdx - 1].id : undefined;
          const nextLane = fullLaneIdx < LANES.length - 1 ? LANES[fullLaneIdx + 1].id : undefined;

          return (
            <KanbanLane
              key={lane.id}
              lane={lane}
              isPhone={isPhone}
              isDesktop={isDesktop}
              isMobileActive={isMobileActive}
              isDraggingAny={isDraggingAny}
              justDroppedId={justDroppedId}
              laneMachines={laneMachines}
              limit={limit}
              setLaneLimits={setLaneLimits}
              displayedMachines={displayedMachines}
              activeTargetId={activeTargetId}
              prevLane={prevLane}
              nextLane={nextLane}
              setSelectedMachineId={setSelectedMachineId}
              handleSetTarget={handleSetTarget}
              handleAdvance={handleAdvance}
              handleRetreat={handleRetreat}
              onToggleUserFlag={toggleUserFlag}
              onToggleRootFlag={handleToggleRootFlag}
              setReportMachineId={setReportMachineId}
            />
          );
        })}
      </ScrollFade>
      </div>
      <DragOverlay
        className="pointer-events-none"
        style={{ pointerEvents: 'none' }}
        dropAnimation={{ duration: 150, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }}
      >
        {activeDragMachine ? (
          <div aria-hidden="true" className="rotate-2 scale-105 rounded-lg surface-elevated-depth shadow-2xl ring-1 ring-accent/30 opacity-90 cursor-grabbing pointer-events-none">
            <KanbanCard
              machine={activeDragMachine}
              isActiveTarget={activeTargetId === activeDragMachine.id}
              onSelect={() => {}}
              onSetTarget={() => {}}
              onAdvance={() => {}}
              onRetreat={() => {}}
              onOpenReport={() => {}}
              onToggleUserFlag={() => {}}
              onToggleRootFlag={() => {}}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};