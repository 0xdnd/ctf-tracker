import { APP_VERSION } from "../../utils/appVersion";
import React, { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { AnalyticsMonitorIcon } from '../common/icons/AnalyticsMonitorIcon';
import { stripTrailingSlash } from '../../utils/pathUtils';
import { useNavigate, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import { CoffeeLink } from '../common/CoffeeLink';
import { CompactIconButton } from '../common/CompactIconButton';
import { SegmentedControl } from '../common/SegmentedControl';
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
  const navContainerRef = useRef<HTMLDivElement>(null);
  const [navPill, setNavPill] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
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
    { id: 'tracker', path: '/tracker', label: 'Tracker', icon: Crosshair, badge: `${rootedMachines}/${totalMachines}`, group: 0 },
    { id: 'analytics', path: '/analytics', label: 'Analytics', icon: AnalyticsMonitorIcon, dueBadge: dueReviews, group: 0 },
    { id: 'exam', path: '/exam', label: 'Exam Simulator', icon: Timer, badge: examTrack, group: 0 },
    { id: 'vault', path: '/vault', label: 'Evidence Vault', icon: KeyRound, badge: `${vaultCount}`, group: 0 },
    { id: 'methodology', path: '/methodology', label: 'Attack Methodology', icon: Route, group: 1 },
    { id: 'revshell', path: '/reverse-shell', label: 'Reverse Shells', icon: SquareTerminal, group: 1 },
    { id: 'privesc', path: '/privesc', label: 'PrivEsc & PEAS', icon: ShieldAlert, badge: 'PEAS', group: 1 },
    { id: 'cheatsheet', path: '/cheatsheets', label: 'Snippets', icon: Code, badge: `${snippetCount}`, group: 1 },
    { id: 'writeup', path: '/writeup', label: 'Writeup Studio', icon: NotebookPen, group: 2 },
  ] as const;

  const secHead = 'px-2 mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted';
  const navCls = (active: boolean) =>
    `interactive-surface w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm border relative z-10 group cursor-pointer ${
      active
        ? navPill
          ? 'border-transparent bg-transparent text-primary font-semibold'
          : 'bg-surface-hover/85 border-subtle text-primary font-semibold'
        : 'border-transparent text-secondary hover:text-primary'
    }`;
  const extCls = 'ui-focus-tight inline-flex min-h-6 items-center hover:text-primary underline-offset-2 hover:underline rounded';
  const pathname = location.pathname;
  const cleanPath = stripTrailingSlash(pathname);
  const tauri = isTauriTarget();

  useLayoutEffect(() => {
    const container = navContainerRef.current;
    if (!container) return;
    const sync = () => {
      const activeEl = container.querySelector<HTMLElement>('[data-nav-active="true"]');
      if (!activeEl || activeEl.offsetHeight === 0) {
        setNavPill(null);
        return;
      }
      const cRect = container.getBoundingClientRect();
      const aRect = activeEl.getBoundingClientRect();
      if (aRect.height === 0) {
        setNavPill(null);
        return;
      }
      setNavPill({
        top: aRect.top - cRect.top + container.scrollTop,
        left: aRect.left - cRect.left + container.scrollLeft,
        width: aRect.width,
        height: aRect.height,
      });
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(container);
    return () => ro.disconnect();
  }, [cleanPath, pathname, collapsed]);

  const handleTabClick = (item: typeof navItems[number]) => {
    setActiveTab(item.id);
    if (item.id === 'analytics' && dueReviews > 0) navigate(item.path, { state: { scrollTo: 'review' } });
    else navigate(item.path);
    if (soundEnabled) playCyberSound('click');
  };

  const layoutOptions = useMemo(
    () =>
      (
        [
          { id: 'kanban', label: 'Kanban', title: 'Kanban Board View', Icon: Kanban },
          { id: 'table', label: 'Table', title: 'Data Table View', Icon: Table },
          { id: 'grid', label: 'Cards', title: 'Cards view', Icon: LayoutGrid },
          { id: 'graph', label: 'Graph', title: 'Attack Topology Network Graph', Icon: Radio },
        ] as const
      ).map(({ id, label, title, Icon }) => ({
        value: id,
        label: collapsed ? <Icon className="w-3.5 h-3.5" /> : <span className="flex flex-col items-center gap-0.5"><Icon className="w-3.5 h-3.5" /><span>{label}</span></span>,
        ariaLabel: collapsed ? title : label,
        title,
        testId: `view-${id}`,
      })),
    [collapsed],
  );

  return (
    <aside
      data-testid="app-sidebar"
      className={`hidden md:flex relative flex-col border-r border-subtle bg-surface-card text-primary font-sans transition-[width,background-color,border-color] duration-300 z-30 h-full max-h-full ${
        collapsed ? 'w-16' : 'w-72'
      }`}
    >
      {/* Collapse Toggle */}
      <CompactIconButton
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-4 z-40 rounded-full bg-surface-card border border-subtle text-secondary hover:border-strong shadow-sm"
        title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
      </CompactIconButton>

      {/* Navigation */}
      <div
        ref={navContainerRef}
        data-tour="sidebar-nav"
        className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-thin px-2.5 py-3 space-y-0.5"
      >
        {navPill && (
          <div
            aria-hidden="true"
            className="nav-rail-pill pointer-events-none absolute top-0 left-0 z-0 rounded-lg border border-accent/25 bg-accent/[0.08]"
            style={{
              width: navPill.width,
              height: navPill.height,
              transform: `translate3d(${navPill.left}px, ${navPill.top}px, 0)`,
            }}
          >
            <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-accent" />
          </div>
        )}
        {(['Track', 'Execute', 'Document'] as const).map((groupLabel, groupIdx) => (
          <div key={groupLabel} className={groupIdx > 0 ? (collapsed ? 'mt-2 pt-2 border-t border-subtle space-y-0.5' : 'mt-3 space-y-0.5') : 'space-y-0.5'}>
            {!collapsed && <div className={secHead}>{groupLabel}</div>}
            {navItems.filter((item) => item.group === groupIdx).map((item) => {
              const Icon = item.icon;
              const isActive =
                cleanPath === item.path ||
                (item.id === 'tracker' && (cleanPath === '/' || pathname.startsWith('/target'))) ||
                (item.id === 'cheatsheet' && (pathname.startsWith('/cheatsheet') || pathname.startsWith('/cpts'))) ||
                (item.id === 'privesc' && pathname.startsWith('/privesc')) ||
                (item.id === 'vault' && (pathname.startsWith('/vault') || pathname.startsWith('/evidence') || pathname.startsWith('/loot')));
              return (
                <m.button
                  key={item.id}
                  type="button"
                  data-nav-active={isActive ? 'true' : undefined}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleTabClick(item)}
                  className={navCls(isActive)}
                >
                  <div className="flex-shrink-0">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-accent' : 'text-muted group-hover:text-secondary'}`} />
                  </div>

                  {!collapsed && (
                    <div className="flex-1 flex items-center justify-between min-w-0 text-left">
                      <span className="truncate mr-2">{item.label}</span>
                      {'badge' in item && item.badge && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-sunken text-muted flex-shrink-0 font-mono font-medium whitespace-nowrap tabular-nums">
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
            {groupIdx === 2 && (
              <div className="relative">
                <m.a
                  whileTap={{ scale: 0.97 }}
                  href={notesHref}
                  data-nav-active={isNotesPage ? 'true' : undefined}
                  onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) {
                      // Desktop uses hash routing in one webview, so open a new app window instead of navigating this one.
                      if (tauri) {
                        e.preventDefault();
                        openInNewTab('/field-manual');
                      }
                      return;
                    }
                    e.preventDefault();
                    navigate('/field-manual');
                    if (soundEnabled) playCyberSound('click');
                  }}
                  className={`${navCls(isNotesPage)} ${collapsed ? '' : 'pr-9'}`}
                  title="Open Notes"
                  aria-label="Notes"
                  aria-current={isNotesPage ? 'page' : undefined}
                >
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
                  <CompactIconButton
                    onClick={() => openInNewTab('/field-manual')}
                    title="Open notes in new tab"
                    aria-label="Open notes in new tab"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden={true} />
                  </CompactIconButton>
                )}
              </div>
            )}
          </div>
        ))}

        {/* View switcher when in Tracker view */}
        {activeTab === 'tracker' && !isTargetPage && (
          <div className="mt-3 pt-2.5 border-t border-subtle">
            {!collapsed && <div className={secHead}>Layout</div>}
            <div
              data-tour="layout-switcher"
              onPointerEnter={() => {
                void import('../tracker/TableView');
                void import('../tracker/GridView');
                void import('../tracker/GraphView');
              }}
            >
              <SegmentedControl
                ariaLabel="Tracker layout"
                options={layoutOptions}
                value={viewMode}
                onChange={(id) => {
                  setViewMode(id);
                  if (soundEnabled) playCyberSound('click');
                }}
                fullWidth
                className={collapsed ? 'flex-col' : 'grid grid-cols-4'}
                itemClassName="!h-auto py-1.5 px-1 text-[11px]"
              />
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
            className="interactive-surface w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-secondary hover:text-primary transition-[transform,background-color,color] active:scale-[0.97] group cursor-pointer"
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
              href={tauri ? 'https://ctftracker.com/privacy/' : '/privacy/'}
              target={tauri ? '_blank' : undefined}
              rel={tauri ? 'noopener noreferrer' : undefined}
              className={extCls}
            >
              Privacy
            </a>
            <a
              href={tauri ? 'https://ctftracker.com/terms/' : '/terms/'}
              target={tauri ? '_blank' : undefined}
              rel={tauri ? 'noopener noreferrer' : undefined}
              className={extCls}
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
            className="interactive-surface w-8 h-8 rounded-lg bg-surface-sunken border border-subtle hover:border-strong flex items-center justify-center text-[11px] font-semibold text-primary transition-interactive active:scale-[0.97] cursor-pointer"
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
