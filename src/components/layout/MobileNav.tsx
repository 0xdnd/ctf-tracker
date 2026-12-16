import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import { stripTrailingSlash } from '../../utils/pathUtils';
import { Crosshair, Zap, Menu, Route, Code, NotebookText } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useNotesWorkspaceStore } from '../../store/useNotesWorkspaceStore';
import { useOpenTabCount } from '../../hooks/useOpenTabCount';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound } from '../../utils/helpers';
import { afterFirstPaint } from '../../utils/afterFirstPaint';

// The slide-out menu behind "More" is only needed once someone opens it, so it loads as its own chunk. The request
// starts after the first paint has settled, so the menu is usually ready by the time it is tapped.
const loadMobileNavDrawer = () => import('./MobileNavDrawer');
const MobileNavDrawer = React.lazy(loadMobileNavDrawer);

export const MobileNav: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    setActiveTab,
    reconAutomationModalOpen,
    setReconAutomationModalOpen,
    mobileMenuOpen,
    setMobileMenuOpen,
    soundEnabled,
  } = useCtfStore(
    useShallow((s) => ({
      setActiveTab: s.setActiveTab,
      reconAutomationModalOpen: s.reconAutomationModalOpen,
      setReconAutomationModalOpen: s.setReconAutomationModalOpen,
      mobileMenuOpen: s.mobileMenuOpen,
      setMobileMenuOpen: s.setMobileMenuOpen,
      soundEnabled: s.soundEnabled,
    }))
  );

  // Mounted from the first time the menu opens and kept, so the close animation still plays.
  const [drawerEverOpened, setDrawerEverOpened] = React.useState(mobileMenuOpen);
  if (mobileMenuOpen && !drawerEverOpened) setDrawerEverOpened(true);
  React.useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    let live = true;
    void afterFirstPaint().then(() => {
      if (live) void loadMobileNavDrawer().catch(() => {});
    });
    return () => {
      live = false;
    };
  }, []);

  const isNotesOpen = useNotesWorkspaceStore((s) => s.isOpen);
  const openNotesCount = useOpenTabCount();
  const toggleNotesWorkspace = useNotesWorkspaceStore((s) => s.toggleOpen);

  const handleNavClick = (path: string, tabId: Parameters<typeof setActiveTab>[0], state?: { scrollTo: string }) => {
    setActiveTab(tabId);
    navigate(path, state ? { state } : undefined);
    setMobileMenuOpen(false);
    useNotesWorkspaceStore.getState().setIsOpen(false);
    if (soundEnabled) playCyberSound('click');
  };

  const tabBase =
    'ui-focus-tight flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-1 rounded-lg transition-colors relative cursor-pointer active:bg-surface-active active:scale-[0.97] focus-visible:ring-offset-surface-card';
  const tabState = (active: boolean) => (active ? 'text-primary font-medium' : 'text-muted hover:text-primary hover:bg-surface-hover/50');
  const pillCls = (active: boolean) => (active ? 'mobile-nav-pill mobile-nav-pill-on' : 'mobile-nav-pill');
  const dotBar = <span className="absolute -top-1 h-0.5 w-6 rounded-b-full bg-accent" aria-hidden="true" />;
  const currentPath = stripTrailingSlash(location.pathname);
  const isMethod = location.pathname.startsWith('/methodology');
  const isCheat = location.pathname.startsWith('/cheatsheet');
  const isTracker = currentPath === '/tracker' || currentPath === '/' || location.pathname.startsWith('/target');

  return (
    <>
      {/* Fixed mobile bottom navigation (screens < 768px) */}
      <nav data-testid="app-mobile-nav" data-tour="sidebar-nav" className="mobile-nav-bar">
        <div className="flex items-center justify-around">
          {/* Targets */}
          <button
            type="button"
            onClick={() => handleNavClick('/tracker', 'tracker')}
            aria-current={isTracker ? 'page' : undefined}
            className={`${tabBase} ${tabState(isTracker)}`}
          >
            <span className={pillCls(isTracker)}><Crosshair className="w-4 h-4" /></span>
            <span className="text-[11px] mt-0.5">Tracker</span>
            {isTracker && dotBar}
          </button>

          {/* Methodology */}
          <button
            type="button"
            onClick={() => handleNavClick('/methodology', 'methodology')}
            aria-current={isMethod ? 'page' : undefined}
            className={`${tabBase} ${tabState(isMethod)}`}
          >
            <span className={pillCls(isMethod)}><Route className="w-4 h-4" /></span>
            <span className="text-[11px] mt-0.5">Methodology</span>
            {isMethod && dotBar}
          </button>

          {/* Automations */}
          <m.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setReconAutomationModalOpen(true);
              if (soundEnabled) playCyberSound('engage');
            }}
            className={`${tabBase} ${tabState(reconAutomationModalOpen)}`}
          >
            <span className={pillCls(reconAutomationModalOpen)}><Zap className="w-4 h-4" /></span>
            <span className="text-[11px] mt-0.5">Recon</span>
          </m.button>

          {/* Cheatsheets */}
          <button
            type="button"
            onClick={() => handleNavClick('/cheatsheets', 'cheatsheet')}
            aria-current={isCheat ? 'page' : undefined}
            className={`${tabBase} ${tabState(isCheat)}`}
          >
            <span className={pillCls(isCheat)}><Code className="w-4 h-4" /></span>
            <span className="text-[11px] mt-0.5">Snippets</span>
            {isCheat && dotBar}
          </button>

          {/* Notes workspace */}
          <button
            type="button"
            onClick={() => {
              toggleNotesWorkspace();
              if (soundEnabled) playCyberSound('click');
            }}
            className={`${tabBase} ${tabState(isNotesOpen)}`}
          >
            <span className={`relative ${pillCls(isNotesOpen)}`}>
              <NotebookText className="w-4 h-4" />
              {openNotesCount > 0 && (
                <span aria-label={`${openNotesCount} open`} className="absolute -top-1 -right-1 min-w-[16px] text-center text-[11px] leading-[16px] px-1 rounded-full bg-accent text-on-accent font-medium tabular-nums">
                  {openNotesCount}
                </span>
              )}
            </span>
            <span className="text-[11px] mt-0.5">Notes</span>
          </button>

          {/* More */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(!mobileMenuOpen);
              if (soundEnabled) playCyberSound('toggle');
            }}
            aria-expanded={mobileMenuOpen}
            className={`${tabBase} ${tabState(mobileMenuOpen)}`}
          >
            <span className={pillCls(mobileMenuOpen)}><Menu className="w-4 h-4" /></span>
            <span className="text-[11px] mt-0.5">More</span>
          </button>
        </div>
      </nav>

      {/* Slide-out drawer: loaded when the menu is first opened, then kept mounted so it can animate closed */}
      {drawerEverOpened && (
        <React.Suspense fallback={null}>
          <MobileNavDrawer onNavigate={handleNavClick} />
        </React.Suspense>
      )}
    </>
  );
};
