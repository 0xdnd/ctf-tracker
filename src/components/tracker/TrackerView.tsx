import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ClipboardPaste, RotateCcw, Upload, Zap } from 'lucide-react';
import { useCtfStore, FilterState } from '../../store/useCtfStore';
import { useOnboardingStore } from '../../onboarding/useOnboardingStore';
import { toast } from '../../store/useToastStore';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound } from '../../utils/helpers';
import { afterFirstPaint } from '../../utils/afterFirstPaint';
import { Platform, Difficulty, OperatingSystem } from '../../types';
import { createMachineFilter, getActiveTrackIds } from '../../utils/machineFilter';
import { createTrackProgressLookup } from '../../utils/trackProgress';
import { getOrderedActiveTrack, resolveSortMode, sortMachines } from '../../utils/trackerSort';
import { parseTrackParam } from '../../utils/trackUrl';
import { safeLocalStorage } from '../../utils/safeLocalStorage';
const loadTableView = () => import('./TableView');
const loadGridView = () => import('./GridView');
const loadGraphView = () => import('./GraphView');
let devViewsWarmPromise: Promise<unknown> | null = null;
export const warmTrackerViewsInDev = (): Promise<unknown> => {
  if (!import.meta.env.DEV || import.meta.env.MODE === 'test') return Promise.resolve();
  return (devViewsWarmPromise ??= loadTableView()
    .then(() => loadGraphView())
    .then(() => loadGridView())
    .catch(() => undefined));
};
const loadKanbanBoard = () => import('./KanbanBoard');
const KanbanBoard = React.lazy(() => loadKanbanBoard().then((m) => ({ default: m.KanbanBoard })));
// The default view is the board: start fetching its chunk (dnd-kit included) as soon as this module loads.
if (import.meta.env.MODE !== 'test') void loadKanbanBoard().catch(() => {});
const TableView = React.lazy(() => loadTableView().then((m) => ({ default: m.TableView })));
const GridView = React.lazy(() => loadGridView().then((m) => ({ default: m.GridView })));
const GraphView = React.lazy(() => loadGraphView().then((m) => ({ default: m.GraphView })));
const MultiRecordImportModal = React.lazy(() => import('./MultiRecordImportModal').then((m) => ({ default: m.MultiRecordImportModal })));
const ImportPanels = React.lazy(() => import('../import/ImportPanels').then((m) => ({ default: m.ImportPanels })));
const loadFilterDrawer = () => import('../layout/FilterDrawer');
const FilterDrawer = React.lazy(() => loadFilterDrawer().then((m) => ({ default: m.FilterDrawer })));
import type { OverflowItem } from '../common/OverflowMenu';
import { CanvasSkeleton, ViewSkeleton } from '../common/Skeleton';
import { EmptyState } from '../common/EmptyState';
import { PRACTICE_TRACKS, TRACK_BY_ID } from '../../data/tracksData';
import { getCategoryDef } from '../../utils/categoryUtils';
import { AnimatePresence, m } from 'framer-motion';
import { EASE_OUT } from '../../utils/motion';
import { TrackerToolbar } from './TrackerToolbar';

// Rough height of the import card per breakpoint (measured), used only while it is not on screen yet.
const IMPORT_SLOT = 'mb-4 min-h-[557px] sm:min-h-[290px] xl:min-h-[326px]';
// A first visit starts on the one-row banner; the tall slot is for a card that opens expanded.
const IMPORT_SLOT_BANNER = 'mb-4 min-h-[82px] sm:min-h-[58px]';

export const IMPORT_PANEL_HINT_ID = 'tracker-import-panel';

export const TrackerView: React.FC = () => {
  const {
    machines: liveMachines,
    filters,
    setFilters,
    resetFilters,
    viewMode: storeViewMode,
    setViewMode,
    setReconAutomationModalOpen,
    setSelectedMachineId,
    soundEnabled,
    loadCatalog,
    isCatalogLoaded,
    setFilterDrawerOpen,
    addCustomMachine,
    updateMachine,
  } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      filters: s.filters,
      setFilters: s.setFilters,
      resetFilters: s.resetFilters,
      viewMode: s.viewMode,
      setViewMode: s.setViewMode,
      setReconAutomationModalOpen: s.setReconAutomationModalOpen,
      setSelectedMachineId: s.setSelectedMachineId,
      soundEnabled: s.soundEnabled,
      loadCatalog: s.loadCatalog,
      isCatalogLoaded: s.isCatalogLoaded,
      setFilterDrawerOpen: s.setFilterDrawerOpen,
      addCustomMachine: s.addCustomMachine,
      updateMachine: s.updateMachine,
    }))
  );

  const location = useLocation();
  const navigate = useNavigate();

  // Nothing solved yet (or the welcome card asked for it): offer the paste importer above the board.
  const storageReady = useCtfStore((s) => s.isDeepStorageLoaded);
  const hasSolved = useCtfStore((s) => s.machines.some((m) => m.status === 'root' || m.status === 'completed'));
  const [importDismissed, setImportDismissed] = useState(false);
  const importParams = new URLSearchParams(location.search);
  const importRequested = importParams.get('import') === '1';
  const csvRequested = importRequested && importParams.get('csv') === '1';
  const importSkipped = useOnboardingStore((s) => s.dismissedHints.includes(IMPORT_PANEL_HINT_ID));
  // Bumped by the Import menu so an already-open card remounts and takes focus again.
  const [importNonce, setImportNonce] = useState(0);
  // Skip folds the card away (a short height transition) before it unmounts, so the board does not jump up.
  const [importClosing, setImportClosing] = useState(false);
  useEffect(() => {
    if (!importClosing) return;
    const t = setTimeout(() => {
      setImportDismissed(true);
      setImportClosing(false);
    }, 220);
    return () => clearTimeout(t);
  }, [importClosing]);
  // While the welcome card is up it already offers the import, so the banner waits behind it (one prompt, not two).
  // On the Attack Graph canvas, hide the passive first-run banner so the graph keeps full vertical space unless import was explicitly opened.
  const welcomeOpen = useOnboardingStore((s) => s.tourActive && s.stepIndex === 0);
  const autoHideOnGraph = storeViewMode === 'graph' && !importRequested && importNonce === 0;
  const wantsImportPanel = importClosing || (!importDismissed && !autoHideOnGraph && (importRequested || (!hasSolved && !importSkipped && !welcomeOpen)));
  const showImportPanel = storageReady && wantsImportPanel;
  const slotClass = importRequested || importNonce > 0 ? IMPORT_SLOT : IMPORT_SLOT_BANNER;
  // Storage can stay unavailable (private browsing): give the placeholder a bounded wait, then drop it.
  const [slotExpired, setSlotExpired] = useState(false);
  const holdingSlot = wantsImportPanel && !storageReady;
  useEffect(() => {
    if (!holdingSlot) return;
    const t = setTimeout(() => setSlotExpired(true), 3000);
    return () => clearTimeout(t);
  }, [holdingSlot]);

  // The filter drawer chunk is fetched the first time it is opened, then kept mounted for its exit animation.
  const filterDrawerOpen = useCtfStore((s) => s.filterDrawerOpen);
  const [filterDrawerSeen, setFilterDrawerSeen] = useState(filterDrawerOpen);
  if (filterDrawerOpen && !filterDrawerSeen) setFilterDrawerSeen(true);
  const [filterDrawerLoading, setFilterDrawerLoading] = useState(false);
  const playClick = () => { if (soundEnabled) playCyberSound('click'); };
  const openFilters = () => {
    setFilterDrawerOpen(true);
    if (!filterDrawerSeen) {
      setFilterDrawerLoading(true);
      void loadFilterDrawer().finally(() => setFilterDrawerLoading(false));
    }
    playClick();
  };

  // The catalog swap (starter rows -> the full catalog of 1000+ machines) re-derives every list below. Rendering from a deferred
  // copy lets React keep the UI responsive and interrupt that re-render. (startTransition around a zustand
  // set() would not, since the store is read through useSyncExternalStore.)
  const machines = React.useDeferredValue(liveMachines);

  const sessionSeed = React.useMemo(() => Math.floor(Math.random() * 1000000), []);

  // Progress per track (track menu, strip and track counts), each track worked out when first read.
  const trackProgress = React.useMemo(
    // Track totals only mean something against the full catalog: until it merges, no counts are shown.
    () => createTrackProgressLookup(isCatalogLoaded ? PRACTICE_TRACKS : [], machines),
    [machines, isCatalogLoaded],
  );

  // Load the master machine catalog once the first paint has settled, so its chunks never race the largest
  // contentful paint. Until then the page shows the starter rows (see catalogPending below). Opening the
  // scan importer asks for it at once.
  // A load that fails (offline, a stale deploy) drops the skeleton and shows an error state with a Retry button.
  const [catalogFailed, setCatalogFailed] = useState(false);
  const retryCatalog = useCallback(() => {
    setCatalogFailed(false);
    void loadCatalog().then(() => {
      const s = useCtfStore.getState();
      if (!s.isCatalogLoaded && !s.isCatalogLoading) setCatalogFailed(true);
    });
  }, [loadCatalog]);
  React.useEffect(() => {
    let live = true;
    void warmTrackerViewsInDev();
    void afterFirstPaint()
      .then(async () => {
        if (!live) return;
        await warmTrackerViewsInDev();
        if (live) await loadCatalog();
      })
      .then(() => {
        const s = useCtfStore.getState();
        if (live && !s.isCatalogLoaded && !s.isCatalogLoading) setCatalogFailed(true);
      });
    return () => {
      live = false;
    };
  }, [loadCatalog]);


  // On mobile viewports (< 768px), default to cards view on initial mount if not explicitly set. The pick is
  // made before the first render (the store still says kanban then), so the board never renders kanban and swaps.
  const [mobileGridDefault, setMobileGridDefault] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.innerWidth < 768 &&
      !safeLocalStorage.getItem('ctf_tracker_view_mode_set')
  );
  React.useEffect(() => {
    if (!mobileGridDefault) return;
    setViewMode('grid');
    safeLocalStorage.tryWrite('ctf_tracker_view_mode_set', 'true');
    setMobileGridDefault(false);
  }, [mobileGridDefault, setViewMode]);
  const viewMode = mobileGridDefault ? 'grid' : storeViewMode;

  // URL-synchronized filters & deep-linking for target sharing (#/tracker?target=RootMe or ?search=...)
  const lastSyncedSearchRef = useRef<string | null>(null);
  const lastHydratedFiltersSearchRef = useRef<string | null>(null);
  const handledTargetKeyRef = useRef<string | null>(null);
  const urlHydratedRef = useRef(false);

  // 1a. URL -> Store filter hydration: runs only when location.search actually changes externally,
  // never on catalog load or machine mutations so user filter edits cannot be clobbered mid-debounce.
  React.useEffect(() => {
    if (
      location.search === lastSyncedSearchRef.current ||
      location.search === lastHydratedFiltersSearchRef.current
    ) {
      urlHydratedRef.current = true;
      return;
    }
    lastHydratedFiltersSearchRef.current = location.search;
    if (!location.search) {
      urlHydratedRef.current = true;
      return;
    }
    const params = new URLSearchParams(location.search);
    if (params.has('addCustom')) {
      urlHydratedRef.current = true;
      return;
    }

    const updates: Partial<FilterState> = {};
    const search = params.get('search') || params.get('q');
    if (search !== null) updates.searchQuery = search;

    const platform = params.get('platform');
    if (platform && ['HTB', 'THM', 'PG', 'VulnHub', 'Custom', 'ALL'].includes(platform)) {
      updates.selectedPlatform = platform as Platform | 'ALL';
    }

    const difficulty = params.get('difficulty') || params.get('diff');
    if (difficulty && ['Very Easy', 'Easy', 'Medium', 'Hard', 'Insane', 'ALL'].includes(difficulty)) {
      updates.selectedDifficulty = difficulty as Difficulty | 'ALL';
    }

    const os = params.get('os');
    if (os && ['Linux', 'Windows', 'Android', 'BSD', 'macOS', 'Other', 'ALL'].includes(os)) {
      updates.selectedOs = os as OperatingSystem | 'ALL';
    }

    const availability = params.get('availability')?.toUpperCase();
    if (availability && ['ALL', 'ACTIVE', 'RETIRED'].includes(availability)) {
      updates.selectedAvailability = availability as 'ALL' | 'ACTIVE' | 'RETIRED';
    }

    const cert = params.get('cert');
    if (cert && ['OSCP', 'CPTS', 'CRTO', 'ALL'].includes(cert)) {
      updates.selectedCert = cert as 'OSCP' | 'CPTS' | 'CRTO' | 'ALL';
    }

    const trackIds = parseTrackParam(params.get('track'), (id) => TRACK_BY_ID.has(id));
    if (trackIds.length > 0) {
      updates.selectedTracks = trackIds;
      updates.selectedTrack = trackIds.length === 1 ? trackIds[0] : 'MULTI';
    }

    if (Object.keys(updates).length > 0) {
      setFilters(updates);
    }
    urlHydratedRef.current = true;
  }, [location.search, setFilters]);

  // 1b. Deep-link actions (?target= / ?machine= / ?addCustom=): decoupled from filter hydration so
  // waiting on deferred catalog load never re-applies stale URL filter params.
  React.useEffect(() => {
    if (!location.search) return;
    const params = new URLSearchParams(location.search);

    const targetParam = params.get('target') || params.get('machine');
    if (targetParam) {
      const targetKey = `${location.pathname}:${targetParam.toLowerCase().trim()}`;
      if (handledTargetKeyRef.current !== targetKey) {
        if (!isCatalogLoaded) void loadCatalog();
        if (machines.length > 0) {
          const q = targetParam.toLowerCase().trim();
          const match = machines.find((m) => m.id.toLowerCase() === q || m.name.toLowerCase() === q);
          if (match) {
            handledTargetKeyRef.current = targetKey;
            setSelectedMachineId(match.id);
          }
        }
      }
    }

    // Opt-in "Add to my tracker" action from static guides (creates a Custom target once catalog is ready)
    const addCustomParam = params.get('addCustom');
    if (addCustomParam) {
      if (!isCatalogLoaded) {
        void loadCatalog();
      } else {
        const rawName = addCustomParam.trim().slice(0, 64);
        if (rawName) {
          const existing = liveMachines.find((m) => m.name.toLowerCase() === rawName.toLowerCase());
          if (existing) {
            setSelectedMachineId(existing.id);
            toast.info(`Opened "${existing.name}" in your tracker.`);
          } else {
            const osRaw = params.get('os') || 'Linux';
            const validOs: OperatingSystem = ['Linux', 'Windows', 'Android', 'BSD', 'macOS', 'Other'].includes(osRaw)
              ? (osRaw as OperatingSystem)
              : 'Linux';
            const certRaw = params.get('cert');
            addCustomMachine({
              name: rawName,
              ip: '',
              os: validOs,
              platform: 'Custom',
              difficulty: 'Medium',
              status: 'backlog',
              tags: ['TJ Null'],
              certifications: certRaw && ['OSCP', 'CPTS', 'CRTO', 'OSEP', 'OSWE', 'CWEE'].includes(certRaw) ? [certRaw as 'OSCP'] : [],
              timeSpentSeconds: 0,
            });
            const created = useCtfStore.getState().machines.find((m) => m.name.toLowerCase() === rawName.toLowerCase());
            if (created) setSelectedMachineId(created.id);
            toast.success(`Added "${rawName}" as a Custom target.`);
          }
        }
        const cleaned = new URLSearchParams(location.search);
        cleaned.delete('addCustom');
        cleaned.delete('os');
        cleaned.delete('cert');
        const nextSearch = cleaned.toString();
        navigate({ pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : '' }, { replace: true });
      }
    }
  }, [location.pathname, location.search, machines, liveMachines, isCatalogLoaded, loadCatalog, addCustomMachine, navigate, setSelectedMachineId]);

  // 2. Debounced Store -> URL 2-way filter sync (replaceState only; preserves non-filter params like ?target=).
  const activeTrackIdsKey = getActiveTrackIds(filters).join(',');
  React.useEffect(() => {
    if (!urlHydratedRef.current) return;
    const currentParams = new URLSearchParams(location.search);
    if (currentParams.has('addCustom')) return;

    const timer = setTimeout(() => {
      const params = new URLSearchParams(location.search);
      for (const key of ['search', 'q', 'platform', 'difficulty', 'diff', 'os', 'availability', 'cert', 'track']) {
        params.delete(key);
      }
      const trimmedSearch = filters.searchQuery.trim();
      if (trimmedSearch) params.set('search', trimmedSearch);
      if (filters.selectedPlatform && filters.selectedPlatform !== 'ALL') params.set('platform', filters.selectedPlatform);
      if (filters.selectedDifficulty && filters.selectedDifficulty !== 'ALL') params.set('difficulty', filters.selectedDifficulty);
      if (filters.selectedOs && filters.selectedOs !== 'ALL') params.set('os', filters.selectedOs);
      if (filters.selectedAvailability && filters.selectedAvailability !== 'ALL') {
        params.set('availability', filters.selectedAvailability.toLowerCase());
      }
      if (filters.selectedCert && filters.selectedCert !== 'ALL') params.set('cert', filters.selectedCert);
      if (activeTrackIdsKey) params.set('track', activeTrackIdsKey);

      const serialized = params.toString();
      const nextSearch = serialized ? `?${serialized}` : '';
      if (nextSearch === location.search) return;
      lastSyncedSearchRef.current = nextSearch;
      lastHydratedFiltersSearchRef.current = nextSearch;
      navigate({ pathname: location.pathname, search: nextSearch }, { replace: true });
    }, 250);

    return () => clearTimeout(timer);
  }, [
    location.pathname,
    location.search,
    filters.searchQuery,
    filters.selectedPlatform,
    filters.selectedDifficulty,
    filters.selectedOs,
    filters.selectedAvailability,
    filters.selectedCert,
    activeTrackIdsKey,
    navigate,
  ]);

  // Global search keyboard shortcut ('/') — Ctrl+K / Cmd+K belongs exclusively to CommandPalette
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        const searchInput = (document.getElementById('tracker-search-input') || document.getElementById('tracker-search-input-mobile')) as HTMLInputElement | null;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Synchronize domain tab when a specific category is selected
  React.useEffect(() => {
    if (filters.selectedVulnCategory && filters.selectedVulnCategory !== 'ALL') {
      const def = getCategoryDef(filters.selectedVulnCategory);
      if (def && def.domain !== (filters.selectedDomain ?? 'all')) {
        setFilters({ selectedDomain: def.domain });
      }
    }
  }, [filters.selectedVulnCategory, filters.selectedDomain, setFilters]);

  // Deferred filter state for 120 FPS typing responsiveness
  const deferredFilters = React.useDeferredValue(filters);

  // The sort the filters resolve to: with the default sort and one ordered track active, the track's order.
  const sortMode = resolveSortMode(deferredFilters);
  const orderedTrack = getOrderedActiveTrack(deferredFilters);

  // Filter and sort machines based on active filter state
  const filteredMachines = useMemo(() => {
    const list = machines.filter(createMachineFilter(deferredFilters));
    return sortMachines(list, {
      mode: sortMode,
      direction: deferredFilters.sortDirection,
      seed: sessionSeed,
      catalog: machines,
      track: orderedTrack,
    });
  }, [machines, deferredFilters, sessionSeed, sortMode, orderedTrack]);

  const [multiImportOpen, setMultiImportOpen] = useState(false);
  React.useEffect(() => {
    if (multiImportOpen) void loadCatalog();
  }, [multiImportOpen, loadCatalog]);

  const hiddenByFilters = isCatalogLoaded && filteredMachines.length !== machines.length;

  const handleExportCsv = useCallback(async () => {
    const { downloadMachinesCsv } = await import('../../utils/machineCsvExport');
    downloadMachinesCsv(filteredMachines);
    if (soundEnabled) playCyberSound('export');
    toast.success(`Exported ${filteredMachines.length.toLocaleString('en-US')} machine${filteredMachines.length === 1 ? '' : 's'} to CSV`);
  }, [filteredMachines, soundEnabled]);

  const importItems: OverflowItem[] = [
    {
      id: 'solved',
      label: 'Import solved boxes',
      icon: <ClipboardPaste className="w-3.5 h-3.5" />,
      onSelect: () => {
        setImportDismissed(false);
        setImportNonce((n) => n + 1);
        navigate('/tracker?import=1');
      },
    },
    {
      id: 'csv',
      label: 'Import machines from CSV',
      icon: <Upload className="w-3.5 h-3.5" />,
      onSelect: () => {
        setImportDismissed(false);
        setImportNonce((n) => n + 1);
        navigate('/tracker?import=1&csv=1');
      },
    },
    {
      id: 'scan',
      label: 'Import scan output',
      icon: <Zap className="w-3.5 h-3.5" />,
      onSelect: () => setReconAutomationModalOpen(true),
    },
    {
      id: 'bulk',
      label: 'Bulk import scan records',
      icon: <Upload className="w-3.5 h-3.5" />,
      onSelect: () => {
        setMultiImportOpen(true);
        playClick();
      },
    },
  ];

  return (
    <div className="space-y-3 w-full">
      <h1 className="sr-only text-xl font-semibold tracking-tight">CTF tracker</h1>
      {multiImportOpen && (
        <React.Suspense fallback={null}>
        <MultiRecordImportModal
          open={multiImportOpen}
          onClose={() => setMultiImportOpen(false)}
          machines={liveMachines}
          catalogReady={isCatalogLoaded}
          soundEnabled={soundEnabled}
          addCustomMachine={addCustomMachine}
          updateMachine={updateMachine}
        />
        </React.Suspense>
      )}
      <TrackerToolbar
        viewMode={viewMode}
        trackProgress={trackProgress}
        filterDrawerOpen={filterDrawerOpen}
        filterDrawerLoading={filterDrawerLoading}
        openFilters={openFilters}
        hiddenByFilters={hiddenByFilters}
        filteredCount={filteredMachines.length}
        totalCount={machines.length}
        importItems={importItems}
        onExportCsv={handleExportCsv}
        onOpenMultiImport={() => {
          setMultiImportOpen(true);
          playClick();
        }}
      />

      {/* Slide-over Filter Drawer */}
      {filterDrawerSeen && (
        <React.Suspense fallback={null}>
          <FilterDrawer />
        </React.Suspense>
      )}

      {/* The card's space is held from the first render (storage not ready, chunk still loading), so the board below stays put. */}
      {wantsImportPanel && !showImportPanel && !slotExpired && <div aria-hidden="true" data-testid="import-slot" className={slotClass} />}
      {showImportPanel && (
        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${importClosing ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'}`}>
          <div className={`min-h-0 ${importClosing ? 'overflow-hidden' : ''}`}>
            <React.Suspense fallback={<div aria-hidden="true" data-testid="import-slot" className={slotClass} />}>
              <ImportPanels
                key={importNonce}
                csvRequested={csvRequested}
                focusOnMount={importRequested || importNonce > 0}
                onApplied={() => {
                  // One batched update with the store write: the tour moves to its last card before the panel goes,
                  // so it never shows the import step without its target.
                  useOnboardingStore.getState().advanceTourFrom('import');
                  setImportDismissed(true);
                }}
                onSkip={() => {
                  useOnboardingStore.getState().advanceTourFrom('import');
                  useOnboardingStore.getState().dismissHint(IMPORT_PANEL_HINT_ID);
                  setImportClosing(true);
                  // A ?import=1 link must not bring the card back on reload.
                  if (importRequested) navigate(location.pathname, { replace: true });
                }}
                className="mb-4"
              />
            </React.Suspense>
          </div>
        </div>
      )}

      {/* Main View Renderer */}
      {filteredMachines.length === 0 && !isCatalogLoaded && !catalogFailed ? (
        // The full catalog is still loading: the starter rows alone say nothing about what the filters match.
        <div data-testid="catalog-pending">
          <ViewSkeleton label="Loading machines…" />
        </div>
      ) : filteredMachines.length === 0 && catalogFailed && !isCatalogLoaded ? (
        <div data-testid="catalog-error" role="alert">
          <EmptyState
            icon={AlertCircle}
            title="Could not load the machine list."
            description="Check your connection, then try again."
            action={{ label: 'Retry', onClick: retryCatalog, icon: RotateCcw }}
          />
        </div>
      ) : filteredMachines.length === 0 ? (
        <EmptyState
          title={
            filters.searchQuery
              ? `No machines match "${filters.searchQuery}" with the current filters.`
              : 'No machines match the current filters.'
          }
          action={{
            label: 'Reset filters',
            icon: RotateCcw,
            onClick: () => {
              resetFilters();
              if (soundEnabled) playCyberSound('toggle');
            },
          }}
          className="rounded-2xl border border-dashed border-strong"
        />
      ) : (
        <div
          data-tour="tracker-board"
          className={`transition-opacity duration-150 ${deferredFilters !== filters ? 'opacity-75' : 'opacity-100'}`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={viewMode}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12, ease: EASE_OUT }}
            >
              {viewMode === 'kanban' && (
                <React.Suspense fallback={<ViewSkeleton />}>
                  <KanbanBoard filteredMachines={filteredMachines} />
                </React.Suspense>
              )}
              {viewMode === 'table' && (
                <React.Suspense fallback={<ViewSkeleton />}>
                  <TableView filteredMachines={filteredMachines} />
                </React.Suspense>
              )}
              {viewMode === 'grid' && (
                <React.Suspense fallback={<ViewSkeleton />}>
                  <GridView filteredMachines={filteredMachines} />
                </React.Suspense>
              )}
              {viewMode === 'graph' && (
                <React.Suspense fallback={<CanvasSkeleton label="Loading attack graph…" />}>
                  <GraphView filteredMachines={filteredMachines} />
                </React.Suspense>
              )}
            </m.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
