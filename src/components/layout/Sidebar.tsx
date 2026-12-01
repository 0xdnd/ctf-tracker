import { APP_VERSION } from "../../utils/appVersion";
import React, { useState, useMemo, useEffect } from 'react';
import { AnalyticsMonitorIcon } from '../common/icons/AnalyticsMonitorIcon';
import { stripTrailingSlash } from '../../utils/pathUtils';
import { useNavigate, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import { CoffeeLink } from '../common/CoffeeLink';
import {
  Crosshair,
  Terminal,
  Kanban,
  Table,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Radio,
  KeyRound,
  Route,
  SquareTerminal,
  Code,
  NotebookPen,
  Timer,
  NotebookText,
  ExternalLink,
  ShieldAlert
} from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useExamStore } from '../../store/examStore';
import { useTrackerCounts } from '../../hooks/useTrackerCounts';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound } from '../../utils/helpers';
import { countDueReviews } from '../../utils/spacedRepetition';
import { countVaultItems } from '../../utils/vaultCount';
import { isTauriTarget } from '../../utils/runtimeTarget';
import { openInNewTab } from '../../utils/openInNewTab';

const DUE_REFRESH_MS = 60_000;

export const Sidebar: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const notesHref = isTauriTarget() ? '#/field-manual' : '/field-manual';
  const location = useLocation();
  const isNotesPage = location.pathname.startsWith('/field-manual') || location.pathname.startsWith('/notes');
  // The Layout switcher picks the board view; a target dossier is not a board, so it shows no selection there.
  const isTargetPage = location.pathname.startsWith('/target');

  // Track ids are already short (OSCP, CPTS, CRTO...), so the badge shows the track the setup screen is on
  const examTrack = useExamStore((s) => s.track);

  const { 
    activeTab, 
    setActiveTab, 
    viewMode, 
    setViewMode, 
    machines, 
    soundEnabled,
    setOperatorModalOpen,
    credentials,
    lootItems,
  } = useCtfStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      setActiveTab: s.setActiveTab,
      viewMode: s.viewMode,
      setViewMode: s.setViewMode,
      machines: s.machines,
      soundEnabled: s.soundEnabled,
      setOperatorModalOpen: s.setOperatorModalOpen,
      credentials: s.credentials,
      lootItems: s.lootItems,
    }))
  );

  const { totalMachines, rootedMachines, footholdMachines, pwnPercentage } = useTrackerCounts(machines);
  const vaultCount = useMemo(() => countVaultItems(machines, credentials, lootItems), [machines, credentials, lootItems]);

  // Reviews due: recomputed when the machine list changes and as time passes, so a review that
  // comes due while the app stays open (or the tab sat in the background) shows up without a reload.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, DUE_REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const dueReviews = useMemo(() => countDueReviews(machines, now), [machines, now]);

  const snippetCount = useCtfStore((s) => (s.cheatsheets ?? []).length);

  const navItems = [
    {
      id: 'tracker',
      path: '/tracker',
      label: 'Tracker',
      icon: Crosshair,
      badge: `${rootedMachines}/${totalMachines}`,
    },
    {
      id: 'vault',
      path: '/vault',
      label: 'Evidence Vault',
      icon: KeyRound,
      badge: `${vaultCount}`,
    },
    {
      id: 'methodology',
      path: '/methodology',
      label: 'Attack Methodology',
      icon: Route,
    },
    {
      id: 'revshell',
      path: '/reverse-shell',
      label: 'Reverse Shells',
      icon: SquareTerminal,
    },
    {
      id: 'privesc',
      path: '/privesc',
      label: 'PrivEsc & PEAS',
      icon: ShieldAlert,
      badge: 'PEAS',
    },
    {
      id: 'cheatsheet',
      path: '/cheatsheets',
      label: 'Snippets',
      icon: Code,
      badge: `${snippetCount}`,
    },
    {
      id: 'writeup',
      path: '/writeup',
      label: 'Writeup Studio',
      icon: NotebookPen,
    },
    {
      id: 'analytics',
      path: '/analytics',
      label: 'Analytics',
      icon: AnalyticsMonitorIcon,
      dueBadge: dueReviews,
    },
    {
      id: 'exam',
      path: '/exam',
      label: 'Exam Simulator',
      icon: Timer,
      badge: examTrack,
    },
  ] as const;

  const handleTabClick = (item: typeof navItems[number]) => {
    setActiveTab(item.id);
    if (item.id === 'analytics' && dueReviews > 0) navigate(item.path, { state: { scrollTo: 'review' } });
    else navigate(item.path);
    if (soundEnabled) playCyberSound('click');
  };

  const layoutModes = [
    { id: 'kanban', label: 'Kanban', title: 'Kanban Board View', Icon: Kanban },
    { id: 'table', label: 'Table', title: 'Data Table View', Icon: Table },
    { id: 'grid', label: 'Cards', title: 'Cards view', Icon: LayoutGrid },
    { id: 'graph', label: 'Graph', title: 'Attack Topology Network Graph', Icon: Radio },
  ] as const;

  return (
    <aside
      data-testid="app-sidebar"
      className={`hidden md:flex relative flex-col border-r border-subtle bg-surface-card text-primary font-sans transition-[width,background-color,border-color] duration-300 z-30 h-full max-h-full ${
        collapsed ? 'w-16' : 'w-72'
      }`}
    >
      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-5 z-40 flex h-6 w-6 items-center justify-center rounded-full border border-strong bg-surface-elevated text-secondary hover:text-primary transition-colors cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {collapsed ? <ChevronRight className="h-3.5 w-3.5 stroke-[2.5]" /> : <ChevronLeft className="h-3.5 w-3.5 stroke-[2.5]" />}
      </button>

      {/* Navigation */}
      <div data-tour="sidebar-nav" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-thin px-2.5 py-3 space-y-0.5">
        <div className={`px-2 text-[11px] font-medium text-muted mb-1.5 ${collapsed ? 'hidden' : 'block'}`}>
          Modules
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            stripTrailingSlash(location.pathname) === item.path ||
            (item.id === 'tracker' && (stripTrailingSlash(location.pathname) === '/' || location.pathname.startsWith('/target'))) ||
            (item.id === 'cheatsheet' && (location.pathname.startsWith('/cheatsheet') || location.pathname.startsWith('/cpts'))) ||
            (item.id === 'privesc' && location.pathname.startsWith('/privesc')) ||
            (item.id === 'vault' && (location.pathname.startsWith('/vault') || location.pathname.startsWith('/evidence') || location.pathname.startsWith('/loot')));
          return (
            <m.button
              key={item.id}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleTabClick(item)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive
                  ? 'bg-surface-hover text-primary font-medium'
                  : 'text-secondary hover:text-primary hover:bg-surface-hover/70'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-accent rounded-r" />
              )}
              <div className="flex-shrink-0">
                <Icon className={`w-4 h-4 ${isActive ? 'text-primary' : 'text-muted group-hover:text-secondary'}`} />
              </div>

              {!collapsed && (
                <div className="flex-1 flex items-center justify-between min-w-0 text-left">
                  <span className="truncate mr-2">{item.label}</span>
                  {'badge' in item && item.badge && (
                    <span
                      className="text-[11px] px-1.5 py-0.5 rounded bg-surface-sunken text-muted flex-shrink-0 font-mono font-medium whitespace-nowrap tabular-nums"
                    >
                      {item.badge}
                    </span>
                  )}
                  {'dueBadge' in item && item.dueBadge > 0 && (
                    <span
                      data-testid="review-due-badge"
                      title={`${item.dueBadge} ${item.dueBadge === 1 ? 'review' : 'reviews'} due`}
                      className="text-[11px] px-1.5 py-0.5 rounded-full bg-callout-warn-bg text-callout-warn-fg border border-callout-warn-border flex-shrink-0 font-mono font-bold whitespace-nowrap tabular-nums"
                    >
                      {item.dueBadge}
                      <span className="sr-only"> {item.dueBadge === 1 ? 'review' : 'reviews'} due</span>
                    </span>
                  )}
                </div>
              )}
              {collapsed && 'dueBadge' in item && item.dueBadge > 0 && (
                <span data-testid="review-due-dot" className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-callout-warn-fg">
                  <span className="sr-only">{item.dueBadge} {item.dueBadge === 1 ? 'review' : 'reviews'} due</span>
                </span>
              )}
            </m.button>
          );
        })}

        {/* Notes: a real link, so a plain click opens the full Notes page and Ctrl/Cmd+click or middle-click open a new tab */}
        <div className="relative">
          <m.a
            whileTap={{ scale: 0.97 }}
            href={notesHref}
            onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) {
                // Desktop uses hash routing in one webview, so open a new app window instead of navigating this one.
                if (isTauriTarget()) {
                  e.preventDefault();
                  openInNewTab('/field-manual');
                }
                return;
              }
              e.preventDefault();
              navigate('/field-manual');
              if (soundEnabled) playCyberSound('click');
            }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              collapsed ? '' : 'pr-9'
            } ${
              isNotesPage
                ? 'bg-surface-hover text-primary font-medium'
                : 'text-secondary hover:text-primary hover:bg-surface-hover/70'
            }`}
            title="Open Notes"
            aria-label="Notes"
            aria-current={isNotesPage ? 'page' : undefined}
          >
            {isNotesPage && (
              <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-accent rounded-r" />
            )}
            <div className="flex-shrink-0 relative">
              <NotebookText className={`w-4 h-4 ${isNotesPage ? 'text-accent' : 'text-muted group-hover:text-secondary'}`} />
            </div>

            {!collapsed && (
              <div className="flex-1 flex items-center justify-between min-w-0 text-left">
                <span className="truncate mr-2">Notes</span>
              </div>
            )}
          </m.a>
          {!collapsed && (
            <button
              type="button"
              onClick={() => openInNewTab('/field-manual')}
              title="Open notes in new tab"
              aria-label="Open notes in new tab"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden={true} />
            </button>
          )}
        </div>

        {/* View switcher when in Tracker view */}
        {activeTab === 'tracker' && !isTargetPage && (
          <div className="mt-3 pt-2.5 border-t border-subtle">
            {!collapsed && <div className="px-2 text-[11px] font-medium text-muted mb-1.5">Layout</div>}
            <div data-tour="layout-switcher" className={`grid ${collapsed ? 'grid-cols-1' : 'grid-cols-4'} gap-1 bg-surface-sunken p-1 rounded-lg border border-subtle`}>
              {layoutModes.map(({ id, label, title, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={collapsed ? title : undefined}
                  data-testid={`view-${id}`}
                  aria-pressed={viewMode === id}
                  onPointerEnter={() => {
                    if (id === 'table') void import('../tracker/TableView');
                    else if (id === 'grid') void import('../tracker/GridView');
                    else if (id === 'graph') void import('../tracker/GraphView');
                  }}
                  onClick={() => {
                    setViewMode(id);
                    if (soundEnabled) playCyberSound('click');
                  }}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-md text-[11px] transition-[transform,background-color,border-color,color] active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    viewMode === id
                      ? 'bg-surface-card text-primary font-medium border border-strong shadow-xs'
                      : 'text-muted hover:text-primary border border-transparent'
                  }`}
                  title={title}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" />
                  {!collapsed && <span>{label}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer: progress and about */}
      {!collapsed ? (
        <div className="flex-shrink-0 border-t border-subtle p-3 text-xs overflow-hidden space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <span className="text-xs font-medium text-secondary">Catalog solved</span>
              <span className="text-sm font-semibold text-primary font-mono tabular-nums">
                {rootedMachines > 0 && pwnPercentage < 1 ? '<1' : pwnPercentage}%
              </span>
            </div>

            {/* Solved out of the whole catalog: with a catalog this size one box is under 0.1%, so any rooted box keeps a small visible sliver. */}
            <div
              role="progressbar"
              aria-label="Machines rooted out of the catalog"
              aria-valuemin={0}
              aria-valuemax={totalMachines}
              aria-valuenow={rootedMachines}
              aria-valuetext={`${rootedMachines} of ${totalMachines} rooted`}
              className="w-full bg-surface-sunken rounded-full h-2 overflow-hidden mb-1.5 border border-strong"
            >
              <div
                className="h-full w-full origin-left bg-accent transition-transform duration-300 motion-reduce:transition-none"
                style={{ transform: `scaleX(${Math.max(rootedMachines > 0 ? 0.03 : 0, Math.min(100, Math.max(0, pwnPercentage)) / 100)})` }}
              />
            </div>

            <div className="flex items-center justify-between px-0.5 text-[11px] text-muted">
              <span>
                Rooted <span className="text-secondary font-mono tabular-nums">{rootedMachines} of {totalMachines}</span>
              </span>
              <span>
                Footholds <span className="text-secondary font-mono tabular-nums">{footholdMachines}</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOperatorModalOpen(true);
              if (soundEnabled) playCyberSound('click');
            }}
            className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-surface-hover text-secondary transition-[transform,background-color,color] active:scale-[0.97] group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            title="About ZeroBox & Credits"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="w-3.5 h-3.5 text-muted flex-shrink-0" />
              <div className="truncate text-left leading-tight">
                <div className="text-xs font-medium text-primary">ZeroBox</div>
                <div className="text-[11px] text-muted">v{APP_VERSION}, offline suite</div>
              </div>
            </div>
            <span className="text-[11px] text-muted flex-shrink-0 group-hover:text-secondary">About</span>
          </button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-[11px] text-muted">
            <a
              href={isTauriTarget() ? 'https://ctftracker.com/privacy/' : '/privacy/'}
              target={isTauriTarget() ? '_blank' : undefined}
              rel={isTauriTarget() ? 'noopener noreferrer' : undefined}
              className="inline-flex min-h-6 items-center hover:text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
            >
              Privacy
            </a>
            <a
              href={isTauriTarget() ? 'https://ctftracker.com/terms/' : '/terms/'}
              target={isTauriTarget() ? '_blank' : undefined}
              rel={isTauriTarget() ? 'noopener noreferrer' : undefined}
              className="inline-flex min-h-6 items-center hover:text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
            >
              Terms
            </a>
            <CoffeeLink />
          </div>
        </div>
      ) : (
        <div className="flex-shrink-0 border-t border-subtle p-2 flex flex-col items-center gap-2 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setOperatorModalOpen(true);
              if (soundEnabled) playCyberSound('click');
            }}
            className="w-8 h-8 rounded-lg bg-surface-hover border border-subtle flex items-center justify-center text-[11px] font-semibold text-primary hover:bg-surface-sunken transition-interactive active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            title="About ZeroBox & Credits"
            aria-label="About ZeroBox & Credits"
          >
            ZB
          </button>
        </div>
      )}
    </aside>
  );
};
