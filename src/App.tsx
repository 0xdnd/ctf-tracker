import { useDesktopNotifications } from './hooks/useDesktopNotifications';
import React, { useRef, useEffect, useState, Suspense, lazy, useMemo, useCallback } from 'react';
import { HashRouter, BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { m, AnimatePresence, MotionConfig, LazyMotion, domAnimation } from 'framer-motion';
import { UnifiedHeader } from './components/layout/UnifiedHeader';
import { Sidebar } from './components/layout/Sidebar';
import { MobileNav } from './components/layout/MobileNav';
import { ScrollProgressBar } from './components/common/ScrollProgressBar';
import { BackToTopButton } from './components/common/BackToTopButton';
import { ScrollProvider, useScrollActions } from './context/ScrollContext';
import { TrackerView, warmTrackerViewsInDev } from './components/tracker/TrackerView';
import { RouteErrorBoundary } from './components/common/RouteErrorBoundary';
import { ViewSkeleton } from './components/common/Skeleton';
import { useTacticalHotkeys } from './hooks/useTacticalHotkeys';
import { ThemeProvider } from './hooks/useTheme';
import { DesktopUpdateProvider } from './hooks/DesktopUpdateContext';
import { useCtfStore, UiScale } from './store/useCtfStore';
import { useExamStore } from './store/examStore';
import { useNotesWorkspaceStore } from './store/useNotesWorkspaceStore';
import { useAuthStore } from './store/useAuthStore';
import { useUpdateUiStore } from './store/useUpdateUiStore';
import { usePostUpdateWhatsNew } from './hooks/usePostUpdateWhatsNew';
import { EphemeralStorageBanner } from './components/common/EphemeralStorageBanner';
import { ensurePersistence, bindExportGuard } from './utils/resilientStorage';
import { OnboardingLayer } from './onboarding/OnboardingLayer';
import { BackupReminderCard } from './components/common/BackupReminderCard';
import { useFirstRunTour, isFirstRunTourExcludedPath } from './onboarding/useFirstRunTour';
import { ToastContainer } from './components/common/ToastContainer';
import { ConfirmDialog } from "./components/common/ConfirmDialog";
import { AlertTriangle, Database } from 'lucide-react';
import { isTauriTarget } from './utils/runtimeTarget';
import { afterFirstPaint } from './utils/afterFirstPaint';
import { useRouteMeta } from './hooks/useRouteMeta';
import { LegacyNotesRedirect } from './components/common/LegacyNotesRedirect';
import { getShellChrome, isFullscreenNotesPath } from './utils/fullscreenRoutes';
import { rememberAppRoute } from './utils/lastAppRoute';
import { EASE_OUT } from './utils/motion';

// Code-Split Overlay Modals (Zero initial bundle overhead)
const MachineDetailModal = lazy(() => import('./components/tracker/MachineDetailModal').then(m => ({ default: m.MachineDetailModal })));
const NewMachineModal = lazy(() => import('./components/tracker/NewMachineModal').then(m => ({ default: m.NewMachineModal })));
const PentestReportModal = lazy(() => import('./components/writeup/PentestReportModal').then(m => ({ default: m.PentestReportModal })));
const OperatorDossierModal = lazy(() => import('./components/common/OperatorDossierModal').then(m => ({ default: m.OperatorDossierModal })));
const OperatorProfileModal = lazy(() => import('./components/auth/OperatorProfileModal').then(m => ({ default: m.OperatorProfileModal })));
const LicenseModal = lazy(() => import('./components/common/LicenseModal').then(m => ({ default: m.LicenseModal })));
const NotesImportModal = lazy(() => import('./components/cheatsheet/NotesImportModal').then(m => ({ default: m.NotesImportModal })));
const OperatorFlexCardModal = lazy(() => import('./components/common/OperatorFlexCardModal').then(m => ({ default: m.OperatorFlexCardModal })));
const QuickAssignIpModal = lazy(() => import('./components/common/QuickAssignIpModal').then(m => ({ default: m.QuickAssignIpModal })));
const KeyboardShortcutsModal = lazy(() => import('./components/common/KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal })));
const BackupModal = lazy(() => import('./components/backup/BackupModal').then(m => ({ default: m.BackupModal })));
const ReconAutomationModal = lazy(() => import('./components/automation/ReconAutomationModal').then(m => ({ default: m.ReconAutomationModal })));
const SettingsModal = lazy(() => import('./components/common/SettingsModal').then(m => ({ default: m.SettingsModal })));
const UpdateAvailableModal = lazy(() => import('./components/common/UpdateAvailableModal').then(m => ({ default: m.UpdateAvailableModal })));
const WhatsNewModal = lazy(() => import('./components/common/WhatsNewModal').then(m => ({ default: m.WhatsNewModal })));

// Code-split global overlays: mounted (and fetched) only once they are first needed
const SnippetsDrawer = lazy(() => import('./components/layout/SnippetsDrawer').then(m => ({ default: m.SnippetsDrawer })));
const RevShellModal = lazy(() => import('./components/common/RevShellModal').then(m => ({ default: m.RevShellModal })));
const CommandPalette = lazy(() => import('./components/layout/CommandPalette').then(m => ({ default: m.CommandPalette })));
const NoteSwitcherModal = lazy(() => import('./components/notes/NoteSwitcherModal'));
const ExamQuickActionDrawer = lazy(() => import('./components/exam/ExamQuickActionDrawer').then(m => ({ default: m.ExamQuickActionDrawer })));
const PersistentNotesWorkspace = lazy(() => import('./components/workspace/PersistentNotesWorkspace').then(m => ({ default: m.PersistentNotesWorkspace })));
const FloatingPayloadBar = lazy(() => import('./components/common/FloatingPayloadBar').then(m => ({ default: m.FloatingPayloadBar })));

/** Stays true once `flag` has been true, so lazy overlays keep their state and exit animations. */
const useEverTrue = (flag: boolean): boolean => {
  const [seen, setSeen] = useState(flag);
  if (flag && !seen) setSeen(true);
  return seen || flag;
};

// Code-Split Route Modules (Zero-overhead on initial tracker load)
const CheatsheetView = lazy(() => import('./components/cheatsheet/CheatsheetView').then(m => ({ default: m.CheatsheetView })));
const WriteupStudio = lazy(() => import('./components/writeup/WriteupStudio').then(m => ({ default: m.WriteupStudio })));
const AnalyticsView = lazy(() => import('./components/analytics/AnalyticsView').then(m => ({ default: m.AnalyticsView })));
const TargetDetailPage = lazy(() => import('./pages/TargetDetailPage').then(m => ({ default: m.TargetDetailPage })));
const ReverseShellsPage = lazy(() => import('./pages/ReverseShellsPage').then(m => ({ default: m.ReverseShellsPage })));
const PrivEscPage = lazy(() => import('./pages/PrivEscPage').then(m => ({ default: m.PrivEscPage })));
const MethodologyPage = lazy(() => import('./pages/MethodologyPage').then(m => ({ default: m.MethodologyPage })));
const ExamSimulatorPage = lazy(() => import('./pages/ExamSimulatorPage').then(m => ({ default: m.ExamSimulatorPage })));
const OscpPointsCalculatorPage = lazy(() => import('./pages/OscpPointsCalculatorPage').then(m => ({ default: m.OscpPointsCalculatorPage })));
const EvidenceVaultPage = lazy(() => import('./pages/EvidenceVaultPage').then(m => ({ default: m.EvidenceVaultPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));

const CyberRouteLoader: React.FC = () => <ViewSkeleton />;

const TimerController: React.FC = () => {
  const isTimerRunning = useCtfStore((s) => s.isTimerRunning);
  const tickTimer = useCtfStore((s) => s.tickTimer);
  const isExamActive = useExamStore((s) => s.status === 'running' || s.activeBreak.isActive);
  const tickExam = useExamStore((s) => s.tick);
  useDesktopNotifications();

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      tickTimer();
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, tickTimer]);

  useEffect(() => {
    if (!isExamActive) return;
    const interval = setInterval(() => {
      tickExam();
    }, 1000);
    return () => clearInterval(interval);
  }, [isExamActive, tickExam]);

  return null;
};

const GlobalModals: React.FC = () => {
  const selectedMachineId = useCtfStore((s) => s.selectedMachineId);
  const backupModalOpen = useCtfStore((s) => s.backupModalOpen);
  const reconAutomationModalOpen = useCtfStore((s) => s.reconAutomationModalOpen);
  const assignIpMachineId = useCtfStore((s) => s.assignIpMachineId);
  const newMachineModalOpen = useCtfStore((s) => s.newMachineModalOpen);
  const reportMachineId = useCtfStore((s) => s.reportMachineId);
  const setReportMachineId = useCtfStore((s) => s.setReportMachineId);
  const operatorModalOpen = useCtfStore((s) => s.operatorModalOpen);
  const licenseModalOpen = useCtfStore((s) => s.licenseModalOpen);
  const notesImportModalOpen = useCtfStore((s) => s.notesImportModalOpen);
  const flexCardModalOpen = useCtfStore((s) => s.flexCardModalOpen);
  const shortcutsModalOpen = useCtfStore((s) => s.shortcutsModalOpen);
  const settingsModalOpen = useCtfStore((s) => s.settingsModalOpen);
  const commandPaletteOpen = useCtfStore((s) => s.commandPaletteOpen);
  const snippetsDrawerOpen = useCtfStore((s) => s.snippetsDrawerOpen);
  const revShellModalOpen = useCtfStore((s) => s.revShellModalOpen);
  const examDrawerOpen = useExamStore((s) => s.isQuickDrawerOpen);
  const noteSwitcherOpen = useNotesWorkspaceStore((s) => s.isNoteSwitcherOpen);
  const operatorProfileModalOpen = useAuthStore((s) => s.operatorProfileModalOpen);
  const updateAvailableOpen = useUpdateUiStore((s) => s.updateAvailableOpen);
  const whatsNewOpen = useUpdateUiStore((s) => s.whatsNewOpen);

  const mountCommandPalette = useEverTrue(commandPaletteOpen);
  const mountSnippetsDrawer = useEverTrue(snippetsDrawerOpen);
  const mountRevShell = useEverTrue(revShellModalOpen);
  const mountExamDrawer = useEverTrue(examDrawerOpen);
  const mountNoteSwitcher = useEverTrue(noteSwitcherOpen);
  const mountOperatorProfile = useEverTrue(operatorProfileModalOpen);
  const mountNotesImport = useEverTrue(notesImportModalOpen);
  const mountSettings = useEverTrue(settingsModalOpen);
  const mountMachineDetail = useEverTrue(Boolean(selectedMachineId));
  const mountUpdateAvailable = useEverTrue(updateAvailableOpen);
  const mountWhatsNew = useEverTrue(whatsNewOpen);

  return (
    <>
      {/* Global Quick Command Palette (Ctrl+K) */}
      {mountCommandPalette && <Suspense fallback={null}><CommandPalette /></Suspense>}
      {mountNoteSwitcher && <Suspense fallback={null}><NoteSwitcherModal /></Suspense>}

      {/* Heavy Tactical Modals (Deferred Lazy Loading - Isolated Suspense boundaries prevent one lazy modal from suspending sibling AnimatePresence exits) */}
      <RouteErrorBoundary>
        <Suspense fallback={null}>
          <AnimatePresence>
            {backupModalOpen && <BackupModal key="backup-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {reconAutomationModalOpen && <ReconAutomationModal key="recon-automation-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          {mountMachineDetail && <MachineDetailModal />}
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {assignIpMachineId && <QuickAssignIpModal key="quick-assign-ip-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {newMachineModalOpen && <NewMachineModal key="new-machine-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {reportMachineId && (
              <PentestReportModal
                key="pentest-report-modal"
                machineId={reportMachineId}
                isOpen={Boolean(reportMachineId)}
                onClose={() => setReportMachineId(null)}
              />
            )}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {operatorModalOpen && <OperatorDossierModal key="operator-dossier-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          {mountOperatorProfile && <OperatorProfileModal />}
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {licenseModalOpen && <LicenseModal key="license-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          {mountNotesImport && <NotesImportModal />}
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {flexCardModalOpen && <OperatorFlexCardModal key="flex-card-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {shortcutsModalOpen && <KeyboardShortcutsModal key="shortcuts-modal" />}
          </AnimatePresence>
        </Suspense>
        <Suspense fallback={null}>
          {mountSettings && <SettingsModal />}
        </Suspense>
        <Suspense fallback={null}>
          {mountUpdateAvailable && <UpdateAvailableModal />}
        </Suspense>
        <Suspense fallback={null}>
          {mountWhatsNew && <WhatsNewModal />}
        </Suspense>
      </RouteErrorBoundary>

      {/* Slide-over Cheatsheet & Snippets Drawer (Alt+S) */}
      {mountSnippetsDrawer && <Suspense fallback={null}><SnippetsDrawer /></Suspense>}

      {/* Slide-over Exam Mission Quick Action Drawer (Alt+E) */}
      {mountExamDrawer && <Suspense fallback={null}><ExamQuickActionDrawer /></Suspense>}

      {/* Rapid Reverse Shell Crafter Modal */}
      {mountRevShell && <Suspense fallback={null}><RevShellModal /></Suspense>}
    </>
  );
};

const NotesDockHost: React.FC = () => {
  const notesWorkspaceOpen = useNotesWorkspaceStore((s) => s.isOpen);
  const mountNotesWorkspace = useEverTrue(notesWorkspaceOpen);
  if (!mountNotesWorkspace) return null;
  return <Suspense fallback={null}><PersistentNotesWorkspace /></Suspense>;
};

const MainAppContent: React.FC = () => {
  const { setScrollElement } = useScrollActions();
  const mainRef = useRef<HTMLElement | null>(null);
  const attachMainRef = useCallback((el: HTMLElement | null) => {
    mainRef.current = el;
    setScrollElement(el);
  }, [setScrollElement]);
  const location = useLocation();
  useRouteMeta();
  const isPopout = useMemo(() => new URLSearchParams(location.search).get('popout') === 'true', [location.search]);
  const setActiveTab = useCtfStore((s) => s.setActiveTab);
  const focusMode = useCtfStore((s) => s.focusMode);
  const setFocusMode = useCtfStore((s) => s.setFocusMode);
  const uiScale = useCtfStore((s) => s.uiScale || 'normal');
  const isHydrated = useCtfStore((s) => s.isHydrated);
  const chrome = useMemo(
    () => getShellChrome({ pathname: location.pathname, isPopout, focusMode }),
    [location.pathname, isPopout, focusMode],
  );

  // First visit: open the Welcome screen / guided tour once.
  useFirstRunTour(!isPopout && !isFirstRunTourExcludedPath(location.pathname));
  // Returning visits after an app or catalog update: show concise What's New once when idle.
  usePostUpdateWhatsNew(!isPopout && !isFirstRunTourExcludedPath(location.pathname));

  // Storage quota / error notification banner
  const [storageAlert, setStorageAlert] = React.useState<{ kind: string; message: string } | null>(null);

  useEffect(() => {
    const handleStorageEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail) {
        setStorageAlert(detail);
        // Failed saves stay up until dismissed: the data is only in memory until the user exports or frees space.
        if (!detail.sticky) setTimeout(() => setStorageAlert((cur) => (cur === detail ? null : cur)), 9000);
      }
    };
    window.addEventListener('zerobox:storage', handleStorageEvent);
    return () => window.removeEventListener('zerobox:storage', handleStorageEvent);
  }, []);

  // Tactical keyboard hotkeys engine
  useTacticalHotkeys();

  // Request durable persistent storage and bind beforeunload unexported guard
  useEffect(() => {
    ensurePersistence().catch(() => {});
  }, []);

  useEffect(() => {
    const unbind = bindExportGuard(() => useCtfStore.getState().unexportedChangesCount || 0);
    return () => unbind();
  }, []);

  // Escape key handler to easily exit Zen Focus Mode
  useEffect(() => {
    if (!chrome.zenEscape || !focusMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const ctf = useCtfStore.getState();
        const updateUi = useUpdateUiStore.getState();
        const isAnyModalOpen = Boolean(
          ctf.selectedMachineId ||
          ctf.commandPaletteOpen ||
          ctf.newMachineModalOpen ||
          ctf.backupModalOpen ||
          ctf.reconAutomationModalOpen ||
          ctf.reportMachineId ||
          ctf.operatorModalOpen ||
          useAuthStore.getState().operatorProfileModalOpen ||
          ctf.licenseModalOpen ||
          ctf.notesImportModalOpen ||
          ctf.flexCardModalOpen ||
          ctf.shortcutsModalOpen ||
          ctf.settingsModalOpen ||
          ctf.snippetsDrawerOpen ||
          ctf.revShellModalOpen ||
          ctf.filterDrawerOpen ||
          useExamStore.getState().isQuickDrawerOpen ||
          useNotesWorkspaceStore.getState().isNoteSwitcherOpen ||
          updateUi.updateAvailableOpen ||
          updateUi.whatsNewOpen
        );
        if (!isAnyModalOpen) {
          setFocusMode(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [chrome.zenEscape, focusMode, setFocusMode]);

  // Handle opt-in UI scale via root rem font-size (avoids CSS zoom getBoundingClientRect coordinate drift)
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const scalePercentMap: Record<Exclude<UiScale, 'auto'>, string> = {
      tiny: '80%',
      compact: '90%',
      normal: '',
      large: '110%',
      huge: '122%',
    };

    const rootStyle = document.documentElement.style as CSSStyleDeclaration & { zoom?: string };
    const fontSizeVal = uiScale === 'auto' || uiScale === 'normal' ? '' : (scalePercentMap[uiScale] || '');

    const rafId = requestAnimationFrame(() => {
      if (rootStyle.zoom) rootStyle.zoom = '';
      if (rootStyle.getPropertyValue('--app-zoom')) rootStyle.removeProperty('--app-zoom');
      if (rootStyle.fontSize === fontSizeVal) return;
      rootStyle.fontSize = fontSizeVal;
    });
    return () => cancelAnimationFrame(rafId);
  }, [uiScale]);

  // The persist `merge` already merges machines with the catalog and forces the ZEROBOX brand on
  // rehydrate, and the store's profile auto-save subscriber persists later changes, so no extra
  // merge / saveProfileData pass is needed here.
  useEffect(() => {
    // Auto-hydrate private field manual notes and wikilinks from local IndexedDB
    useCtfStore.getState().loadUserNotesFromDb();
    // Hydrate the full master catalog (separate ~600 KB chunk) off the critical path: afterFirstPaint waits for
    // load, two frames and an idle moment, so the chunk requests start after the largest contentful paint.
    // Routes that need it sooner (target detail, the importers) call loadCatalog() themselves.
    let live = true;
    void afterFirstPaint().then(async () => {
      if (!live) return;
      await warmTrackerViewsInDev();
      if (live) void useCtfStore.getState().loadCatalog();
    });
    return () => {
      live = false;
    };
  }, []);

  // Sync store activeTab with route
  useEffect(() => {
    const path = location.pathname;
    if (!isPopout && !isFullscreenNotesPath(path)) {
      rememberAppRoute(path + location.search + location.hash);
    }
    if (path.startsWith('/methodology')) {
      setActiveTab('methodology');
    } else if (path.startsWith('/reverse-shell')) {
      setActiveTab('revshell');
    } else if (path.startsWith('/privesc')) {
      setActiveTab('privesc');
    } else if (path.startsWith('/field-manual')) {
      setActiveTab('field-manual');
    } else if (path.startsWith('/cheatsheet') || path.startsWith('/notes') || path.startsWith('/cpts')) {
      setActiveTab('cheatsheet');
    } else if (path.startsWith('/writeup')) {
      setActiveTab('writeup');
    } else if (path.startsWith('/analytics')) {
      setActiveTab('analytics');
    } else if (path.startsWith('/exam') || path.startsWith('/oscp-points-calculator')) {
      setActiveTab('exam');
    } else if (path.startsWith('/vault') || path.startsWith('/evidence') || path.startsWith('/loot')) {
      setActiveTab('vault');
    } else {
      setActiveTab('tracker');
    }
  }, [location.pathname, location.search, location.hash, isPopout, setActiveTab]);

  // Close slide-over drawers when navigating between routes
  const prevPathRef = useRef(location.pathname);
  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      useCtfStore.getState().setSnippetsDrawerOpen(false);
      useExamStore.getState().setQuickDrawerOpen(false);
      if (mainRef.current) {
        mainRef.current.scrollTop = 0;
      }
    }
  }, [location.pathname]);

  if (!isHydrated) {
    return <CyberRouteLoader />;
  }

  return (
    <div
      className="h-screen h-[100dvh] max-h-screen max-h-[100dvh] w-full overflow-hidden bg-surface-base text-primary flex flex-col font-sans selection:bg-cyan-500/25 selection:text-current dark:selection:bg-cyan-400/25 dark:selection:text-white relative"
    >
      {chrome.mainLayout !== 'fullscreen' && (
        <a
          href="#main"
          onClick={(e) => {
            e.preventDefault();
            const el = document.getElementById('main');
            el?.focus();
            el?.scrollIntoView();
          }}
          className="ui-focus-tight sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[1000] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-on-accent focus:shadow-lg"
        >
          Skip to content
        </a>
      )}

      {/* Scroll Progress Bar */}
      <ScrollProgressBar />

      {/* Back to Top */}
      <BackToTopButton />

      {/* Zen Focus Mode Recovery Banner */}
      <AnimatePresence>
        {chrome.zenBanner && (
          <m.aside
            aria-label="Focus mode controls"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.15 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3 py-1.5 bg-surface-card text-primary border border-strong rounded-lg shadow-lg text-xs"
          >
            <span className="flex items-center gap-1.5 font-semibold text-primary">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" aria-hidden="true" />
              Focus mode
            </span>
            <span className="text-muted text-[11px] hidden sm:inline">Press Esc or</span>
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="ui-control-states px-2.5 min-h-6 rounded-md text-[11px] font-semibold bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-active flex items-center gap-1 focus-visible:ring-offset-surface-card"
              title="Exit focus mode"
            >
              Exit focus
            </button>
          </m.aside>
        )}
      </AnimatePresence>

      {/* Global Lazy Modals, Palette & Drawers (Isolated from MainAppContent route tree re-renders) */}
      <GlobalModals />

      {/* Background Timer Controller (Zero-Lag 1Hz Clock Isolation) */}
      <TimerController />

      {/* Ephemeral Memory Fallback Storage Alert Banner */}
      <EphemeralStorageBanner />

      {/* First-visit tour and one-time page hints */}
      {chrome.onboarding && <OnboardingLayer />}
      {chrome.backupReminder && <BackupReminderCard placement={chrome.backupPlacement} />}

      {/* Storage Quota Alert Banner with 1-Click Export Action */}
      <AnimatePresence>
        {storageAlert && (
          <m.div
            role="alert"
            data-testid="storage-quota-alert"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] inset-x-3 md:inset-x-auto md:bottom-4 md:right-4 z-drawer p-4 rounded-xl bg-surface-inverse text-on-inverse border border-callout-warn-border shadow-xl text-xs font-mono md:max-w-md flex flex-col gap-2.5"
          >
            <div className="flex items-center gap-2 text-callout-warn-fg font-semibold font-sans">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Storage quota warning</span>
            </div>
            <p className="text-on-inverse text-[11px] leading-relaxed font-sans">
              {storageAlert.message}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1 font-sans">
              <button
                type="button"
                onClick={() => {
                  useCtfStore.getState().exportWorkspace();
                  setStorageAlert(null);
                }}
                className="ui-control-states px-3 py-1.5 bg-accent text-on-accent font-semibold rounded-lg text-xs hover:bg-accent-hover active:bg-accent-active flex items-center gap-1.5 focus-visible:ring-offset-surface-inverse [@media(pointer:coarse)]:min-h-11"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Export Backup</span>
              </button>
              <button
                type="button"
                onClick={() => setStorageAlert(null)}
                className="ui-focus-tight px-2.5 py-1.5 rounded-lg text-on-inverse-muted hover:text-on-inverse hover:bg-surface-inverse-elevated active:scale-[0.97] text-xs transition-colors cursor-pointer [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:px-3"
              >
                Dismiss
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Tactical Top Header (Unified Single Bar Cockpit) */}
      {chrome.header && <UnifiedHeader />}

      {/* Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Responsive Collapsible Sidebar - Hidden in Focus Mode and Popout Mode */}
        {chrome.sidebar && <Sidebar />}

        {/* Main Stage View */}
        <main
          id="main"
          tabIndex={-1}
          ref={attachMainRef}
          className={`outline-none flex-1 min-h-0 relative transition-colors ${
            chrome.mainLayout === 'default' ? 'workspace-canvas' : 'bg-surface-base'
          } ${
            chrome.mainLayout === 'fullscreen' ? 'overflow-hidden' : 'overflow-y-auto'
          } ${
            chrome.mainLayout === 'default' ? 'p-3 pb-24 sm:p-4 md:p-6 md:pb-20' : chrome.mainLayout === 'bare' ? 'p-0 pb-0' : 'p-0'
          } ${
            focusMode && chrome.mainLayout !== 'fullscreen' ? 'max-w-7xl mx-auto w-full' : ''
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={location.pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className={chrome.mainLayout === 'fullscreen' ? 'h-full' : undefined}
            >
              <RouteErrorBoundary resetKey={location.pathname}>
                <Suspense fallback={<CyberRouteLoader />}>
                  <Routes location={location} key={location.pathname}>
                    <Route path="/" element={<Navigate to="/tracker/" replace />} />
                    <Route path="/tracker" element={<TrackerView />} />
                    <Route path="/target/:id" element={<TargetDetailPage />} />
                    <Route path="/target/:id/focus" element={<TargetDetailPage />} />
                    <Route path="/targets/:id" element={<TargetDetailPage />} />
                    <Route path="/targets/:id/focus" element={<TargetDetailPage />} />
                    <Route path="/methodology" element={<MethodologyPage />} />
                    <Route path="/reverse-shell" element={<ReverseShellsPage />} />
                    <Route path="/privesc" element={<PrivEscPage />} />
                    <Route path="/cheatsheets" element={<CheatsheetView />} />
                    <Route path="/cheatsheet" element={<CheatsheetView />} />
                    <Route path="/notes" element={<CheatsheetView defaultMode="cpts-manual" />} />
                    <Route path="/field-manual" element={<CheatsheetView defaultMode="cpts-manual" />} />
                    {/* Old notes URLs: redirect so bookmarks still resolve */}
                    <Route path="/cpts" element={<LegacyNotesRedirect />} />
                    <Route path="/cpts-manual" element={<LegacyNotesRedirect />} />
                    <Route path="/writeup" element={<WriteupStudio />} />
                    <Route path="/writeup/:id" element={<WriteupStudio />} />
                    <Route path="/writeups" element={<Navigate to="/writeup" replace />} />
                    <Route path="/analytics" element={<AnalyticsView />} />
                    <Route path="/exam" element={<ExamSimulatorPage />} />
                    <Route path="/exam-simulator" element={<ExamSimulatorPage />} />
                    <Route path="/oscp-points-calculator" element={<OscpPointsCalculatorPage />} />
                    <Route path="/vault" element={<EvidenceVaultPage />} />
                    <Route path="/evidence" element={<EvidenceVaultPage />} />
                    <Route path="/loot" element={<EvidenceVaultPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </RouteErrorBoundary>
            </m.div>
          </AnimatePresence>
        </main>
        {/* Global Persistent Multi-Tab Notes Workspace Sidecar (Non-blocking) */}
        {chrome.notesDock && <NotesDockHost />}
      </div>

      {/* Global Floating LHOST/LPORT Payload Bar - Hidden in Popout Mode */}
      {chrome.payloadBar && <Suspense fallback={null}><FloatingPayloadBar /></Suspense>}

      {/* Tactical Mobile Bottom Navigation Bar (md:hidden) */}
      {chrome.mobileNav && <MobileNav />}

      {/* Global Non-Blocking In-App Toast Container */}
      <ToastContainer />
      <ConfirmDialog />
    </div>
  );
};

export const App: React.FC = () => {
  // Desktop (Tauri) keeps hash routing; the web build uses clean URLs.
  const Router = isTauriTarget() ? HashRouter : BrowserRouter;
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation}>
        <Router>
          <ScrollProvider>
            <ThemeProvider>
              <DesktopUpdateProvider>
                <MainAppContent />
              </DesktopUpdateProvider>
            </ThemeProvider>
          </ScrollProvider>
        </Router>
      </LazyMotion>
    </MotionConfig>
  );
};

