import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { m } from 'framer-motion';
import {
  Flame,
  Award,
  Clock,
  Target,
  ShieldCheck,
  Radar,
  Zap,
  Calendar,
  Trophy
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCtfStore } from '../../store/useCtfStore';
import { formatSeconds, formatDurationHuman } from '../../utils/helpers';
import { Difficulty, Platform } from '../../types';
import { classifyMachine } from '../../utils/categoryUtils';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import { CyberButton } from '../common/CyberButton';
import { AnalyticsEmptyState } from './AnalyticsEmptyState';
import { EmptyState } from '../common/EmptyState';
import { ReadinessSection } from './ReadinessSection';
import { useGoalsStore, MAX_WEEKLY_ROOT_TARGET } from '../../store/useGoalsStore';
import { buildActivityCounts, computeStreaks, startOfWeek, weeklyProgress } from '../../utils/streakEngine';
import { PageHeader } from '../common/PageHeader';
import { AnalyticsMonitorIcon } from '../common/icons/AnalyticsMonitorIcon';
import { buildHeatmapWeeks, WEEKDAY_LONG, WEEKDAY_SHORT, type HeatLevel } from '../../utils/analyticsHeatmap';

// Theme-token paint for SVG attributes (Tailwind has no stroke/fill utilities for the text/border token sets).
const RADAR_GRID_STYLE: React.CSSProperties = { stroke: 'rgb(var(--border-strong))' };
const RADAR_LABEL_STYLE: React.CSSProperties = { fill: 'rgb(var(--text-muted))' };

// Matches the --ease-out CSS token.
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
// Per-item stagger: at most 40ms per item, capped at 6 items.
const stagger = (i: number) => Math.min(i, 6) * 0.04;

const tiers: Difficulty[] = ['Very Easy', 'Easy', 'Medium', 'Hard', 'Insane'];
const CARD = 'p-5 rounded-2xl border border-subtle bg-surface-card dashboard-float';

const PLATFORM_DOT: Record<Platform, string> = {
  HTB: 'bg-callout-success-fg',
  THM: 'bg-diff-hard',
  PG: 'bg-accent',
  VulnHub: 'bg-callout-warn-fg',
  Custom: 'bg-callout-tip-fg',
};

const QUICK_WEEKLY_GOALS = [3, 5, 7] as const;

const TIER_COLOR: Record<Difficulty, string> = {
  'Very Easy': 'bg-diff-very-easy',
  Easy: 'bg-diff-easy',
  Medium: 'bg-diff-medium',
  Hard: 'bg-diff-hard',
  Insane: 'bg-diff-insane',
};

// Sequential intensity ramp: one hue (accent) at increasing opacity.
const HEAT_CLASS: Record<HeatLevel, string> = {
  0: 'bg-surface-sunken border-strong/40',
  1: 'bg-accent/30 border-accent/45',
  2: 'bg-accent/60 border-accent/70',
  3: 'bg-accent border-accent',
};

const CELL_BASE =
  'block w-4 h-4 rounded-xs border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card';

interface ActivityHeatmapProps {
  counts: Record<string, number>;
  longestStreak: number;
}

const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ counts, longestStreak }) => {
  const grid = useMemo(() => buildHeatmapWeeks(counts), [counts]);
  const cellRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [activeDate, setActiveDate] = useState<string | null>(null);

  const pulse = useMemo(() => {
    let activeDays = 0;
    let totalEvents = 0;
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    for (const cell of grid.cells) {
      if (cell.count > 0) {
        activeDays += 1;
        totalEvents += cell.count;
        weekdayTotals[cell.row] += cell.count;
      }
    }
    let bestRow = -1;
    let bestCount = 0;
    weekdayTotals.forEach((v, idx) => {
      if (v > bestCount) {
        bestCount = v;
        bestRow = idx;
      }
    });
    return {
      activeDays,
      activePct: grid.cells.length > 0 ? Math.round((activeDays / grid.cells.length) * 100) : 0,
      totalEvents,
      peakWeekday: bestRow >= 0 ? WEEKDAY_LONG[bestRow] : 'None yet',
    };
  }, [grid.cells]);

  const lastCell = grid.cells[grid.cells.length - 1];
  const active = grid.cells.find((c) => c.date === activeDate) ?? lastCell;

  const focusCell = (date: string) => {
    setActiveDate(date);
    cellRefs.current[date]?.focus();
  };

  // Walk in a direction, skipping padding slots, until a real cell is found.
  const findCell = (row: number, col: number, dRow: number, dCol: number) => {
    let r = row + dRow;
    let c = col + dCol;
    while (r >= 0 && r < 7 && c >= 0 && c < grid.weekCount) {
      const cell = grid.rows[r][c];
      if (cell) return cell;
      r += dRow;
      c += dCol;
    }
    return null;
  };

  const onKeyDown = (e: React.KeyboardEvent, row: number, col: number) => {
    let target = null;
    switch (e.key) {
      case 'ArrowRight': target = findCell(row, col, 0, 1); break;
      case 'ArrowLeft': target = findCell(row, col, 0, -1); break;
      case 'ArrowDown': target = findCell(row, col, 1, 0); break;
      case 'ArrowUp': target = findCell(row, col, -1, 0); break;
      case 'Home': target = findCell(row, -1, 0, 1); break;
      case 'End': target = findCell(row, grid.weekCount, 0, -1); break;
      default: return;
    }
    e.preventDefault();
    if (target) focusCell(target.date);
  };

  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
      <div className="overflow-x-auto py-1">
        <div className="inline-block">
          <div
            role="grid"
            aria-label="Activity heatmap, past 90 days. Use arrow keys to move between days."
            aria-rowcount={7}
            aria-colcount={grid.weekCount}
            className="inline-flex flex-col gap-1"
          >
            {grid.rows.map((weekRow, r) => (
              <div key={WEEKDAY_SHORT[r]} role="row" className="flex items-center gap-1">
                <span
                  role="rowheader"
                  aria-label={WEEKDAY_LONG[r]}
                  className="w-8 text-[11px] text-muted"
                >
                  {r % 2 === 0 ? WEEKDAY_SHORT[r] : <span className="sr-only">{WEEKDAY_LONG[r]}</span>}
                </span>
                {weekRow.map((cell, c) =>
                  cell ? (
                    <span
                      key={cell.date}
                      ref={(el) => { cellRefs.current[cell.date] = el; }}
                      role="gridcell"
                      tabIndex={cell.date === active.date ? 0 : -1}
                      aria-label={cell.label}
                      title={cell.label}
                      data-date={cell.date}
                      data-level={cell.level}
                      onKeyDown={(e) => onKeyDown(e, r, c)}
                      onFocus={() => setActiveDate(cell.date)}
                      onClick={() => setActiveDate(cell.date)}
                      className={`${CELL_BASE} cursor-pointer ${HEAT_CLASS[cell.level]} ${cell.date === active.date ? 'ring-1 ring-accent' : ''}`}
                    />
                  ) : (
                    <span
                      key={`pad-${r}-${c}`}
                      aria-hidden="true"
                      data-placeholder="true"
                      className="block w-4 h-4"
                    />
                  )
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 text-[11px] text-muted pt-2.5 pl-9">
            <span>90 days ago</span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span>Less</span>
              {([0, 1, 2, 3] as HeatLevel[]).map((lvl) => (
                <span key={lvl} className={`block w-3 h-3 rounded-xs border ${HEAT_CLASS[lvl]}`} />
              ))}
              <span>More</span>
            </div>
            <span>Today</span>
          </div>
          {active && (
            <div className="pt-1.5 pl-9 text-[11px] font-mono text-secondary tabular-nums truncate" aria-live="polite">
              {active.label}
            </div>
          )}
        </div>
      </div>

      {/* Compact 90-Day Pulse summary rail beside the square grid */}
      <div className="lg:w-80 xl:w-96 shrink-0 rounded-xl border border-subtle bg-surface-sunken/70 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-primary">90-Day Pulse</span>
          <span className="text-[11px] font-mono tabular-nums text-accent font-semibold">{pulse.activePct}% consistency</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-subtle bg-surface-card/85 px-3 py-2">
            <div className="text-[11px] text-muted">Active days</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-primary mt-0.5">
              {pulse.activeDays} <span className="text-xs font-normal text-muted">/ 90</span>
            </div>
          </div>
          <div className="rounded-lg border border-subtle bg-surface-card/85 px-3 py-2">
            <div className="text-[11px] text-muted">Events logged</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-primary mt-0.5">
              {pulse.totalEvents.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-subtle bg-surface-card/85 px-3 py-2">
            <div className="text-[11px] text-muted">Peak weekday</div>
            <div className="text-sm font-semibold text-primary mt-0.5 truncate">
              {pulse.peakWeekday}
            </div>
          </div>
          <div className="rounded-lg border border-subtle bg-surface-card/85 px-3 py-2">
            <div className="text-[11px] text-muted">Longest streak</div>
            <div className="text-sm font-semibold font-mono tabular-nums text-primary mt-0.5">
              {longestStreak} {longestStreak === 1 ? 'day' : 'days'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AnalyticsView: React.FC = () => {
  const machines = useCtfStore((s) => s.machines);
  const activitySessions = useCtfStore((s) => s.activitySessions);
  const restoreDanielSolves = useCtfStore((s) => s.restoreDanielSolves);
  const setFlexCardModalOpen = useCtfStore((s) => s.setFlexCardModalOpen);
  const setFilters = useCtfStore((s) => s.setFilters);
  const weeklyRootTarget = useGoalsStore((s) => s.weeklyRootTarget);
  const setWeeklyRootTarget = useGoalsStore((s) => s.setWeeklyRootTarget);
  const navigate = useNavigate();
  const location = useLocation();
  const [goalDraft, setGoalDraft] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);
  const [hoveredDim, setHoveredDim] = useState<number | null>(null);
  const radarId = useId();
  const radarTitleId = `${radarId}-title`;
  const radarDescId = `${radarId}-desc`;
  const radarFillId = `${radarId}-fill`;

  // Completed / Rooted machines
  const rootedMachines = useMemo(() => {
    return machines.filter((m) => m.status === 'root' || m.status === 'completed');
  }, [machines]);

  const footholdsCount = useMemo(() => {
    return machines.filter((m) => m.status === 'foothold').length;
  }, [machines]);

  // Overall time metrics
  const totalSecondsTracked = useMemo(() => {
    return machines.reduce((acc, m) => acc + (m.timeSpentSeconds || 0), 0);
  }, [machines]);

  // Average time to user and root
  const avgTimeToUser = useMemo(() => {
    const list = machines.filter((m) => m.timeToUserSeconds && m.timeToUserSeconds > 0);
    if (list.length === 0) return 0;
    const sum = list.reduce((acc, m) => acc + (m.timeToUserSeconds || 0), 0);
    return Math.round(sum / list.length);
  }, [machines]);

  const avgTimeToRoot = useMemo(() => {
    const list = machines.filter((m) => m.timeToRootSeconds && m.timeToRootSeconds > 0);
    if (list.length === 0) return 0;
    const sum = list.reduce((acc, m) => acc + (m.timeToRootSeconds || 0), 0);
    return Math.round(sum / list.length);
  }, [machines]);

  // Skill Radar Dimensions Calculation based on classified categories of pwned boxes
  const skillDimensions = useMemo(() => {
    const dimensions = [
      { key: 'Web Exploitation', categoryIds: ['Web', 'SQLi', 'RCE', 'File Upload', 'LFI', 'SSRF', 'SSTI', 'Deserialization', 'IDOR', 'API & GraphQL', 'XXE', 'CMS Exploits', 'XSS'] },
      { key: 'Active Directory', categoryIds: ['Active Directory', 'ADCS'] },
      { key: 'Linux PrivEsc', categoryIds: ['Linux PrivEsc', 'Kernel Exploits'] },
      { key: 'Windows PrivEsc', categoryIds: ['Windows PrivEsc'] },
      { key: 'Network & Pivoting', categoryIds: ['Network / SMB', 'Pivoting'] },
      { key: 'Binary / BOF', categoryIds: ['Binary / BOF', 'Reverse Engineering', 'Cryptography'] },
    ];

    return dimensions.map((dim) => {
      let score = 0;
      rootedMachines.forEach((m) => {
        const res = classifyMachine(m);
        const hasMatchingCat = dim.categoryIds.some((cid) => res.categories.includes(cid));
        if (hasMatchingCat) score += 1;
      });
      const normalized = Math.min(100, Math.max(10, score * 15));
      return {
        name: dim.key,
        score: normalized,
        rawCount: score,
      };
    });
  }, [rootedMachines]);

  // Difficulty Tier Progress Matrix
  const difficultyMatrix = useMemo(() => {
    return tiers.map((tier) => {
      const totalInTier = machines.filter((m) => m.difficulty === tier).length;
      const rootedInTier = rootedMachines.filter((m) => m.difficulty === tier).length;
      const pct = totalInTier > 0 ? Math.round((rootedInTier / totalInTier) * 100) : 0;
      return {
        tier,
        total: totalInTier,
        rooted: rootedInTier,
        percentage: pct,
      };
    });
  }, [machines, rootedMachines]);

  // Platform Distribution
  const platformStats = useMemo(() => {
    const platforms: Platform[] = ['HTB', 'THM', 'PG', 'VulnHub', 'Custom'];
    return platforms.map((p) => {
      const total = machines.filter((m) => m.platform === p).length;
      const rooted = rootedMachines.filter((m) => m.platform === p).length;
      return { platform: p, total, rooted };
    });
  }, [machines, rootedMachines]);

  // SVG Radar Chart Math Generator
  const renderRadarChart = () => {
    const size = 320;
    const center = size / 2;
    const radius = 110;
    const angleStep = (Math.PI * 2) / skillDimensions.length;
    const levels = [0.25, 0.5, 0.75, 1.0];
    const summary = skillDimensions
      .map((d) => `${d.name} ${d.score}% (${d.rawCount} ${d.rawCount === 1 ? 'pwn' : 'pwns'})`)
      .join(', ');

    const points = skillDimensions.map((dim, i) => {
      const r = (dim.score / 100) * radius;
      const angle = i * angleStep - Math.PI / 2;
      const x = center + r * Math.cos(angle);
      const y = center + r * Math.sin(angle);
      return `${x},${y}`;
    }).join(' ');

    return (
      <svg
        viewBox="-110 -18 540 356"
        className="mx-auto w-full max-w-[500px] h-auto"
        role="img"
        aria-labelledby={`${radarTitleId} ${radarDescId}`}
      >
        <title id={radarTitleId}>Offensive skill radar</title>
        <desc id={radarDescId}>{`Skill score per attack vector, from 0 to 100 percent: ${summary}.`}</desc>

        <defs>
          <linearGradient id={radarFillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--border-accent))" stopOpacity="0.34" />
            <stop offset="100%" stopColor="rgb(var(--border-accent))" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        {levels.map((lvl) => {
          const webPoints = skillDimensions.map((_, i) => {
            const r = radius * lvl;
            const angle = i * angleStep - Math.PI / 2;
            const x = center + r * Math.cos(angle);
            const y = center + r * Math.sin(angle);
            return `${x},${y}`;
          }).join(' ');
          return (
            <polygon
              key={lvl}
              points={webPoints}
              fill="none"
              style={RADAR_GRID_STYLE}
              strokeOpacity={lvl === 1 ? 0.9 : 0.45}
              strokeWidth="1"
            />
          );
        })}

        {skillDimensions.map((_, i) => {
          const angle = i * angleStep - Math.PI / 2;
          const x = center + radius * Math.cos(angle);
          const y = center + radius * Math.sin(angle);
          return (
            <line
              key={i}
              x1={center}
              y1={center}
              x2={x}
              y2={y}
              style={RADAR_GRID_STYLE}
              strokeOpacity={hoveredDim === i ? 0.95 : 0.5}
              strokeWidth={hoveredDim === i ? '1.5' : '1'}
            />
          );
        })}

        {/* Animated Radar Polygon */}
        <m.polygon
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
          style={{ transformOrigin: `${center}px ${center}px` }}
          points={points}
          fill={`url(#${radarFillId})`}
          className="stroke-accent"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        <g aria-hidden="true">
          {skillDimensions.map((dim, i) => {
            const r = (dim.score / 100) * radius;
            const angle = i * angleStep - Math.PI / 2;
            const x = center + r * Math.cos(angle);
            const y = center + r * Math.sin(angle);

            const labelRadius = radius + 20;
            const lx = center + labelRadius * Math.cos(angle);
            const ly = center + labelRadius * Math.sin(angle);
            const cos = Math.cos(angle);
            const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
            const isHovered = hoveredDim === i;

            return (
              <g
                key={i}
                onMouseEnter={() => setHoveredDim(i)}
                onMouseLeave={() => setHoveredDim(null)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <circle cx={x} cy={y} r="9" className="fill-accent/20" />
                )}
                <m.circle
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, ease: EASE_OUT, delay: stagger(i) }}
                  style={{ transformOrigin: `${x}px ${y}px` }}
                  cx={x}
                  cy={y}
                  r={isHovered ? '5.5' : '4'}
                  className="fill-accent"
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor={anchor}
                  dominantBaseline="central"
                  style={isHovered ? { fill: 'rgb(var(--text-primary))', fontWeight: 600 } : RADAR_LABEL_STYLE}
                  fontSize="12"
                >
                  {dim.name} ({dim.score}%)
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    );
  };

  // Activity counts (past 90 days): study-timer sessions plus machine user/root pwn dates.
  // Shared with the streak engine so the streak always agrees with the heatmap.
  const heatmapCounts = useMemo(
    () => buildActivityCounts(activitySessions, machines),
    [activitySessions, machines],
  );

  const streak = useMemo(() => computeStreaks(heatmapCounts, new Date()), [heatmapCounts]);
  const weekly = useMemo(() => weeklyProgress(machines, startOfWeek(new Date())), [machines]);
  const goalPct = weeklyRootTarget ? Math.min(100, Math.round((weekly.rootedThisWeek / weeklyRootTarget) * 100)) : 0;

  const hasData =
    activitySessions.length > 0 ||
    rootedMachines.length > 0 ||
    footholdsCount > 0 ||
    totalSecondsTracked > 0 ||
    Object.keys(heatmapCounts).length > 0;
  const hasRooted = rootedMachines.length > 0;
  const hasRadarData = skillDimensions.some((d) => d.rawCount > 0);

  // Arriving from the sidebar review badge: bring the review queue into view once it is rendered.
  const scrollTarget = (location.state as { scrollTo?: string } | null)?.scrollTo;
  useEffect(() => {
    if (scrollTarget !== 'review' || !hasData) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('review')?.scrollIntoView?.({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }, [scrollTarget, hasData, location.key]);

  const saveGoal = () => {
    const n = Number(goalDraft);
    setWeeklyRootTarget(Number.isFinite(n) && n >= 1 ? n : null);
    setEditingGoal(false);
  };

  const solvedPct = machines.length > 0 ? (rootedMachines.length / machines.length) * 100 : 0;
  const solvedShare = `${solvedPct > 0 && solvedPct < 1 ? '<1' : Math.round(solvedPct)}%`;

  const kpis = [
    {
      label: 'Total pwned',
      val: rootedMachines.length.toLocaleString(),
      icon: Award,
      iconTone: 'bg-accent/15 border-accent/30 text-accent',
      sub: `${solvedShare} of ${machines.length.toLocaleString()} boxes`,
      progressPct: solvedPct > 0 ? Math.max(4, Math.min(100, solvedPct)) : 0,
    },
    {
      label: 'Engagement time',
      val: formatDurationHuman(totalSecondsTracked),
      icon: Clock,
      iconTone: 'bg-callout-tip-bg border-callout-tip-border text-callout-tip-fg',
      sub: `${formatSeconds(totalSecondsTracked)} exact timer`,
    },
    {
      label: 'Avg time to user',
      val: avgTimeToUser > 0 ? formatDurationHuman(avgTimeToUser) : 'N/A',
      icon: Target,
      iconTone: 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg',
      sub: avgTimeToUser > 0 ? 'Initial foothold benchmark' : 'Appears after a timed user flag',
    },
    {
      label: 'Avg time to root',
      val: avgTimeToRoot > 0 ? formatDurationHuman(avgTimeToRoot) : 'N/A',
      icon: Zap,
      iconTone: 'bg-callout-success-bg border-callout-success-border text-callout-success-fg',
      sub: avgTimeToRoot > 0 ? 'Privesc benchmark' : 'Appears after a timed root',
    },
    {
      label: 'Streak',
      val: streak.current === 0 ? 'None yet' : `${streak.current} ${streak.current === 1 ? 'day' : 'days'}`,
      icon: Flame,
      iconTone: streak.activeToday
        ? 'bg-accent/15 border-accent/30 text-accent'
        : 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg',
      sub: streak.current === 0 && streak.longest === 0 ? 'Log a session today to start one' : `Longest ${streak.longest} ${streak.longest === 1 ? 'day' : 'days'}`,
      active: streak.activeToday,
      wide: true,
    },
  ];

  return (
    <div className="space-y-6 w-full pb-12">

      <PageHeader
        title="Analytics"
        description="Time benchmarks, difficulty progress and your attack-vector strengths."
        icon={<AnalyticsMonitorIcon aria-hidden="true" />}
      >
        <div data-tour="analytics-totals" className="flex flex-wrap items-center gap-2 text-xs">
          {hasData && footholdsCount > 0 && (
            <span className="px-3 py-1 rounded-lg bg-surface-sunken border border-subtle text-secondary font-medium">
              <span className="tabular-nums font-mono text-primary">{footholdsCount}</span> footholds
            </span>
          )}
          {hasRooted && (
            <CyberButton
              size="sm"
              variant="secondary"
              iconLeft={<Award className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => setFlexCardModalOpen(true, 'passed')}
            >
              Share my progress
            </CyberButton>
          )}
        </div>
      </PageHeader>

      {!hasData ? (
        <div className="space-y-4">
          <AnalyticsEmptyState
            onOpenTracker={() => navigate('/tracker')}
            onLoadDemo={() => { void restoreDanielSolves(); }}
          />
        </div>
      ) : (
      <>
      {/* KPI Metrics Cards */}
      <div data-tour="analytics-kpis" className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <m.div
              key={kpi.label}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ ...TACTICAL_SPRING, delay: stagger(idx) }}
              className={`p-3.5 sm:p-4 rounded-2xl border border-subtle bg-surface-card dashboard-float dashboard-float-hover min-w-0 flex flex-col ${'wide' in kpi && kpi.wide ? 'col-span-2 lg:col-span-1' : ''}`}
            >
              <div className="flex items-center justify-between gap-2 text-muted text-xs mb-2">
                <span className="font-medium text-xs truncate">{kpi.label}</span>
                <span className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-lg border shrink-0 ${kpi.iconTone}`} aria-hidden="true">
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-semibold font-mono text-primary tabular-nums tracking-tight truncate">{kpi.val}</div>
              <div className="text-[11px] text-muted mt-1 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
                <span>{kpi.sub}</span>
                {'active' in kpi && kpi.active && (
                  <span className="inline-flex items-center gap-1.5 text-accent font-medium shrink-0">
                    <span className="live-pulse-dot w-1.5 h-1.5 rounded-full bg-accent" aria-hidden="true" />
                    Active today
                  </span>
                )}
              </div>
              {'progressPct' in kpi && typeof kpi.progressPct === 'number' && (
                <div aria-hidden="true" className="mt-2.5 h-1 w-full rounded-full bg-surface-sunken overflow-hidden">
                  <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${kpi.progressPct}%` }} />
                </div>
              )}
            </m.div>
          );
        })}
      </div>

      {/* Weekly goal + Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
      <m.div
        initial={{ opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={TACTICAL_SPRING}
        className={`${CARD} space-y-3 h-full flex flex-col justify-between`}
      >
        <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg shrink-0" aria-hidden="true">
              <Trophy className="w-3.5 h-3.5" />
            </span>
            <h2 className="font-semibold text-primary text-sm">Weekly goal</h2>
          </div>
          <span className="text-xs text-muted">Resets Monday</span>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xl font-semibold font-mono text-primary tabular-nums tracking-tight" data-testid="weekly-goal-value">
              {weeklyRootTarget
                ? `${weekly.rootedThisWeek} / ${weeklyRootTarget}`
                : `${weekly.rootedThisWeek}`}
              <span className="ml-2 text-xs font-sans font-normal text-muted">boxes rooted this week</span>
            </div>
            <div className="text-[11px] text-muted mt-1 tabular-nums">
              {weekly.flagsThisWeek} {weekly.flagsThisWeek === 1 ? 'flag' : 'flags'} captured this week
            </div>
          </div>

          {editingGoal || !weeklyRootTarget ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); saveGoal(); }}
            >
              <label htmlFor="weekly-goal-input" className="sr-only">Boxes to root per week</label>
              <input
                id="weekly-goal-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_WEEKLY_ROOT_TARGET}
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                placeholder="Boxes per week"
                className="control-input !h-8 !w-32 !bg-surface-base !border-strong px-2.5 text-xs tabular-nums"
              />
              <CyberButton type="submit" size="md" variant="primary" disabled={!goalDraft} className="disabled:!opacity-100 disabled:!border-subtle disabled:!bg-surface-sunken disabled:!text-muted">Set goal</CyberButton>
              {weeklyRootTarget && (
                <CyberButton size="md" variant="ghost" onClick={() => setEditingGoal(false)}>Cancel</CyberButton>
              )}
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <CyberButton size="sm" variant="secondary" onClick={() => { setGoalDraft(String(weeklyRootTarget)); setEditingGoal(true); }}>Edit goal</CyberButton>
              <CyberButton size="sm" variant="ghost" onClick={() => { setWeeklyRootTarget(null); setGoalDraft(''); }}>Clear</CyberButton>
            </div>
          )}
        </div>
        </div>

        {weeklyRootTarget ? (
          <div className="space-y-1.5 pt-1">
            <div
              role="progressbar"
              aria-label="Weekly rooted boxes"
              aria-valuemin={0}
              aria-valuemax={weeklyRootTarget}
              aria-valuenow={Math.min(weekly.rootedThisWeek, weeklyRootTarget)}
              className="w-full bg-surface-sunken h-2 rounded-full border border-subtle overflow-hidden"
            >
              <m.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: goalPct / 100 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                style={{ transformOrigin: 'left' }}
                className="h-full w-full bg-accent"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted">Set a weekly target to track how many boxes you root.</p>
            <div className="flex items-center gap-1.5">
              {QUICK_WEEKLY_GOALS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setWeeklyRootTarget(preset);
                    setGoalDraft(String(preset));
                    setEditingGoal(false);
                  }}
                  className="px-2 py-0.5 rounded-md border border-subtle bg-surface-sunken text-[11px] font-mono font-medium text-secondary hover:border-accent/50 hover:text-primary transition-colors cursor-pointer"
                >
                  {preset}/wk
                </button>
              ))}
            </div>
          </div>
        )}
      </m.div>

      <ReadinessSection />
      </div>

      {/* Main Grid: Skill Radar Chart + Difficulty Progress Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Left: Skill Radar Chart */}
        <m.div
          data-tour="analytics-radar"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={TACTICAL_SPRING}
          className={`${CARD} flex flex-col justify-between`}
        >
          <div>
            <div className="flex items-center justify-between border-b border-subtle pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-accent/15 border-accent/30 text-accent shrink-0" aria-hidden="true">
                  <Radar className="w-3.5 h-3.5" />
                </span>
                <h2 className="font-semibold text-primary text-sm">Offensive skill vector radar</h2>
              </div>
              <span className="text-xs text-muted">From pwned tags</span>
            </div>

            <p className="text-xs text-muted mb-3">
              Scored from the attack vectors of the machines you have rooted.
            </p>

            {hasRadarData ? (
              <div className="py-2">{renderRadarChart()}</div>
            ) : (
              <EmptyState
                compact
                icon={Radar}
                title="No skill data yet"
                description={hasRooted ? 'The radar fills in once a rooted box has an attack-vector tag.' : 'The radar fills in once you root a box.'}
              />
            )}
          </div>

          {hasRadarData && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-4 border-t border-subtle text-[11px]">
            {skillDimensions.map((d, i) => {
              const isHovered = hoveredDim === i;
              return (
                <div
                  key={d.name}
                  onMouseEnter={() => setHoveredDim(i)}
                  onMouseLeave={() => setHoveredDim(null)}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    isHovered
                      ? 'bg-surface-card border-accent/60'
                      : 'bg-surface-sunken border-subtle'
                  }`}
                >
                  <div className="text-muted truncate text-[11px]">{d.name}</div>
                  <div className="text-primary font-semibold text-xs mt-0.5 tabular-nums font-mono">{d.score}% ({d.rawCount} {d.rawCount === 1 ? 'pwn' : 'pwns'})</div>
                  <div aria-hidden="true" className="mt-1.5 h-1 w-full rounded-full bg-surface-card overflow-hidden">
                    <div className="h-full rounded-full bg-accent/80 transition-[width] duration-300" style={{ width: `${d.score}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </m.div>

        {/* Right: Difficulty Tier Progress Matrix & Platform Breakdown */}
        <div className="space-y-4">

          {/* Difficulty Tier Progress Matrix */}
          <m.div
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ ...TACTICAL_SPRING, delay: 0.04 }}
            className={`${CARD} space-y-4`}
          >
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg shrink-0" aria-hidden="true">
                  <Flame className="w-3.5 h-3.5" />
                </span>
                <h2 className="font-semibold text-primary text-sm">Pwn progress matrix</h2>
              </div>
              <span className="text-xs text-muted">By difficulty</span>
            </div>

            <div className="space-y-3">
              {difficultyMatrix.map((item, i) => (
                <div key={item.tier} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between font-medium">
                    <span className="text-primary flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${TIER_COLOR[item.tier]}`} aria-hidden="true" />
                      {item.tier}
                    </span>
                    <span className="text-muted font-mono tabular-nums">
                      {item.rooted} / {item.total} ({item.percentage}%)
                    </span>
                  </div>

                  <div className="w-full bg-surface-sunken h-2 rounded-full border border-subtle overflow-hidden">
                    <m.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: item.percentage / 100 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.3, ease: EASE_OUT, delay: stagger(i) }}
                      style={{ transformOrigin: 'left' }}
                      className={`h-full w-full ${TIER_COLOR[item.tier]}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </m.div>

          {/* Platform Distribution Card */}
          <m.div
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ ...TACTICAL_SPRING, delay: 0.08 }}
            className={`${CARD} space-y-3`}
          >
            <div className="flex items-center justify-between border-b border-subtle pb-2.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-callout-success-bg border-callout-success-border text-callout-success-fg shrink-0" aria-hidden="true">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <h2 className="font-semibold text-primary text-sm">Lab platform roster</h2>
              </div>
              <span className="text-xs text-muted">Click to filter</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 text-xs">
              {platformStats.map((p) => {
                const pct = p.total > 0 ? Math.round((p.rooted / p.total) * 100) : 0;
                return (
                  <button
                    key={p.platform}
                    type="button"
                    onClick={() => {
                      setFilters({ selectedPlatform: p.platform });
                      navigate('/tracker');
                    }}
                    className="p-2 rounded-lg bg-surface-sunken border border-subtle hover:border-accent/50 hover:bg-surface-hover text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    title={`Open ${p.platform} machines in Tracker`}
                  >
                    <div className="flex items-center gap-1 text-muted text-[11px] font-medium">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PLATFORM_DOT[p.platform]}`} aria-hidden="true" />
                      <span className="truncate">{p.platform}</span>
                    </div>
                    <div className="text-[13px] font-semibold text-primary mt-1 tabular-nums font-mono whitespace-nowrap">
                      {p.rooted}<span className="text-[11px] text-muted font-normal">/{p.total}</span>
                    </div>
                    <div aria-hidden="true" className="mt-1.5 h-1 w-full rounded-full bg-surface-card overflow-hidden">
                      <div className={`h-full rounded-full transition-[width] duration-300 ${PLATFORM_DOT[p.platform]}`} style={{ width: `${pct > 0 ? Math.max(6, pct) : 0}%` }} />
                    </div>
                    <div className="text-[11px] text-secondary mt-1 tabular-nums">
                      {pct}%
                    </div>
                  </button>
                );
              })}
            </div>
          </m.div>

        </div>

      </div>

      {/* Activity Heatmap: weekday rows by week columns */}
      <m.div
        data-tour="analytics-heatmap"
        initial={{ opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={TACTICAL_SPRING}
        className={`${CARD} space-y-3`}
      >
        <div className="flex items-center justify-between border-b border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-accent/15 border-accent/30 text-accent shrink-0" aria-hidden="true">
              <Calendar className="w-3.5 h-3.5" />
            </span>
            <h2 className="font-semibold text-primary text-sm">Engagement activity heatmap</h2>
          </div>
          <span className="text-xs text-muted">Past 90 days</span>
        </div>

        <p className="text-xs text-muted">
          Study sessions and pwn events per day.
        </p>

        <ActivityHeatmap counts={heatmapCounts} longestStreak={streak.longest} />
      </m.div>
      </>
      )}

    </div>
  );
};
