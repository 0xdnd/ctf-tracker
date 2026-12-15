import { clearLegacyViewerPrefs } from '../../utils/notesViewerPrefs';
import React, { useState, useMemo, useEffect, useDeferredValue, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Upload } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useNotesWorkspaceStore } from '../../store/useNotesWorkspaceStore';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound } from '../../utils/helpers';
import { useEffectiveGlobalVars } from '../../hooks/useActiveTargetIp';
import {
  CptsNoteEntry,
  CptsTreeNode,
  getCategoryTopicGroups,
  searchCptsNotes,
  CptsSortOrder,
  sortNotesByNumber,
} from '../../utils/obsidianManualUtils';
import { FieldManualShell } from '../notes/FieldManualShell';
import { NotesRibbon, type NotesRibbonPanel } from '../notes/NotesRibbon';
import { NotesAppBar } from '../notes/NotesAppBar';
import { NotesLeftPanel } from '../notes/NotesLeftPanel';
import { NotesRightPanel } from '../notes/NotesRightPanel';
import { NotesStatusBar } from '../notes/NotesStatusBar';
import { countWords } from '../../utils/noteMeta';
import { isFullscreenNotesPath } from '../../utils/fullscreenRoutes';
import { safeLocalStorage } from '../../utils/safeLocalStorage';
import { getLastAppRoute } from '../../utils/lastAppRoute';
import { useNoteIndex } from '../../hooks/useNoteIndex';
import { NewCptsNoteModal } from './NewCptsNoteModal';
import { EmptyState } from '../common/EmptyState';
import { confirmAction } from '../../store/useConfirmStore';
import type { CptsLanguageMode, CptsDisplayLayout } from './workspace/types';
import { DEFAULT_EXPANDED_FOLDERS } from './workspace/constants';
import { FieldManualHeader } from './workspace/FieldManualHeader';
import { QuickIndexTable, NotesLoadMore } from './workspace/QuickIndexTable';
import { NotesCardsGallery } from './workspace/NotesCardsGallery';
import { EmptyWorkspace } from './workspace/EmptyWorkspace';
import { TacticalSnippetsSection } from './workspace/TacticalSnippetsSection';
import { WorkspaceSplitPanes } from './workspace/WorkspaceSplitPanes';
import { useWorkspaceTabState, useWorkspaceTabs, useWorkspaceSplitPanes } from './workspace/useWorkspaceTabs';
import { useActiveNotesPool, useNotesTree } from './workspace/useNotesPool';
import { useFieldManualRouteSync } from './workspace/useFieldManualRouteSync';
import { useNotesPanels } from './workspace/useNotesPanels';

interface CheatsheetViewProps {
  defaultMode?: 'tactical' | 'cpts-manual';
}

const CheatsheetViewContent: React.FC<CheatsheetViewProps> = ({ defaultMode }) => {
  const location = useLocation();
  const {
    globalVars,
    soundEnabled,
    customNotes = [],
    deletedNoteIds = [],
    addCustomNote,
    deleteNote,
    restoreDeletedNotes,
    userNotes = [],
    deleteNotes,
    setNotesImportModalOpen,
  } = useCtfStore(
    useShallow((s) => ({
      globalVars: s.globalVars,
      soundEnabled: s.soundEnabled,
      customNotes: s.customNotes,
      deletedNoteIds: s.deletedNoteIds,
      addCustomNote: s.addCustomNote,
      deleteNote: s.deleteNote,
      restoreDeletedNotes: s.restoreDeletedNotes,
      userNotes: s.userNotes,
      deleteNotes: s.deleteNotes,
      setNotesImportModalOpen: s.setNotesImportModalOpen,
    })),
  );

  const effectiveVars = useEffectiveGlobalVars(globalVars);
  const navigate = useNavigate();

  const isFullscreen = isFullscreenNotesPath(location.pathname);
  const isManualRoute =
    defaultMode === 'cpts-manual' ||
    location.pathname.includes('note') ||
    location.pathname.includes('manual') ||
    location.search.includes('manual') ||
    location.search.includes('cpts');

  const [viewModeState, setViewMode] = useState<'tactical' | 'cpts-manual'>(isManualRoute ? 'cpts-manual' : 'tactical');
  const viewMode: 'tactical' | 'cpts-manual' = isFullscreen ? 'cpts-manual' : viewModeState;
  const [cptsLangMode, setCptsLangMode] = useState<CptsLanguageMode>('en');

  useEffect(() => {
    if (location.pathname.replace(/[/]+$/, '').toLowerCase() === '/field-manual') {
      document.title = 'Field Manual: Your Notes and Commands | ZeroBox';
    }
  }, [location.pathname]);

  useEffect(() => {
    clearLegacyViewerPrefs();
  }, []);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCptsCategory, setSelectedCptsCategory] = useState('ALL');
  const [selectedCptsSubCategory, setSelectedCptsSubCategory] = useState<string>('ALL');
  const [selectedTreePath, setSelectedTreePath] = useState<string | null>(null);
  const [expandedTreeFolders, setExpandedTreeFolders] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('zerobox_obsidian_expanded_folders');
      if (saved) return JSON.parse(saved);
    } catch {
      /* best effort */
    }
    return { ...DEFAULT_EXPANDED_FOLDERS };
  });

  const [isNewCptsModalOpen, setIsNewCptsModalOpen] = useState(false);
  const [newNoteInitialDir, setNewNoteInitialDir] = useState<string | undefined>(undefined);
  const [cptsDisplayLayout, setCptsDisplayLayout] = useState<CptsDisplayLayout>('cards');
  const [cptsSortOrder, setCptsSortOrder] = useState<CptsSortOrder>('number');
  const [jumpDropdownOpen, setJumpDropdownOpen] = useState(false);
  const [jumpSearchQuery, setJumpSearchQuery] = useState('');
  const [cptsLimit, setCptsLimit] = useState(30);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const { openObsidianNotes, setOpenObsidianNotes, activeObsidianNoteId, setActiveObsidianNoteId, isPopout } =
    useWorkspaceTabState({ location, isManualRoute });

  const {
    isObsidianSidebarOpen,
    setIsObsidianSidebarOpen,
    isRightPanelOpen,
    setRightPanelOpenPersisted,
    isNarrow,
    leftDrawerOpen,
    setLeftDrawerOpen,
    rightDrawerOpen,
    setRightDrawerOpen,
    closeDrawers,
    handleToggleRightPanel,
    headingRequest,
    setHeadingRequest,
    handleToggleObsidianSidebar,
  } = useNotesPanels({ viewMode, soundEnabled });

  const [obsidianNavView, setObsidianNavView] = useState<'files' | 'cards' | 'index'>('files');
  const [leftView, setLeftView] = useState<NotesRibbonPanel>('files');
  const [searchFocusTick, setSearchFocusTick] = useState(0);

  const setObsidianSidebarOpenPersisted = useCallback(
    (open: boolean) => {
      setIsObsidianSidebarOpen(open);
      safeLocalStorage.tryWrite('zerobox_obsidian_sidebar_open', String(open));
    },
    [setIsObsidianSidebarOpen],
  );

  const leftOpenNow = isNarrow ? leftDrawerOpen : isObsidianSidebarOpen;
  const ribbonActivePanel: NotesRibbonPanel | null = leftOpenNow ? leftView : null;

  const handleRibbonSelectPanel = useCallback(
    (p: NotesRibbonPanel) => {
      if (p === ribbonActivePanel) {
        if (isNarrow) setLeftDrawerOpen(false);
        else setObsidianSidebarOpenPersisted(false);
        return;
      }
      setLeftView(p);
      setObsidianNavView('files');
      if (isNarrow) {
        setLeftDrawerOpen(true);
        setRightDrawerOpen(false);
      } else {
        setObsidianSidebarOpenPersisted(true);
      }
      if (p === 'search') setSearchFocusTick((n) => n + 1);
    },
    [ribbonActivePanel, isNarrow, setObsidianSidebarOpenPersisted, setLeftDrawerOpen, setRightDrawerOpen],
  );

  const [activeTag, setActiveTag] = useState<string | null>(null);
  const noteIndex = useNoteIndex();
  const [treeSearchQuery, setTreeSearchQuery] = useState('');
  const deferredTreeQuery = useDeferredValue(treeSearchQuery);

  const { allActiveNotes, restorableCount } = useActiveNotesPool({ deletedNoteIds, customNotes, userNotes });

  const {
    activeObsidianNote,
    handleOpenObsidianNote,
    handleSelectObsidianTab,
    handleCloseObsidianTab,
    handleCloseAllObsidianTabs,
    highlightByNote,
    openFromResults,
    setActiveObsidianNote,
  } = useWorkspaceTabs({
    openObsidianNotes,
    setOpenObsidianNotes,
    activeObsidianNoteId,
    setActiveObsidianNoteId,
    deferredSearchQuery,
  });

  const { exitingFromPathRef } = useFieldManualRouteSync({
    location,
    navigate,
    defaultMode,
    isFullscreen,
    allActiveNotes,
    setActiveObsidianNote,
    setViewMode,
    setObsidianNavView,
    setSelectedCategory,
    setNewNoteInitialDir,
    setIsNewCptsModalOpen,
  });

  const { searchResults, handleSelectTag, cptsFileTree, existingDirectories } = useNotesTree({
    allActiveNotes,
    activeTag,
    noteIndex,
    deferredTreeQuery,
    expandedTreeFolders,
    setActiveTag,
    setObsidianNavView,
    setLeftView,
  });

  const {
    isSplitView,
    splitOrientation,
    secondaryOpenNotes,
    secondaryActiveNote,
    activePaneId,
    setActivePaneId,
    activePanelPaneId,
    liveActiveNote,
    panelBacklinks,
    panelOutline,
    handleSelectSecondaryTab,
    handleOpenSecondaryNote,
    handleCloseSecondaryTab,
    handleCloseSecondaryPane,
    handleToggleSplit,
    handleMoveTabBetweenPanes,
  } = useWorkspaceSplitPanes({
    noteIndex,
    allActiveNotes,
    deletedNoteIds,
    activeObsidianNote,
    openObsidianNotes,
    setOpenObsidianNotes,
    handleCloseObsidianTab,
    handleOpenObsidianNote,
  });

  const renderWorkspacePanes = (mode: 'page' | 'popout') => (
    <WorkspaceSplitPanes
      mode={mode}
      activeObsidianNote={activeObsidianNote}
      openObsidianNotes={openObsidianNotes}
      secondaryActiveNote={secondaryActiveNote}
      secondaryOpenNotes={secondaryOpenNotes}
      allActiveNotes={allActiveNotes}
      effectiveVars={effectiveVars}
      soundEnabled={soundEnabled}
      cptsLangMode={cptsLangMode}
      setCptsLangMode={setCptsLangMode}
      isSplitView={isSplitView}
      splitOrientation={splitOrientation}
      activePaneId={activePaneId}
      setActivePaneId={setActivePaneId}
      leftOpenNow={leftOpenNow}
      isRightPanelOpen={isRightPanelOpen}
      highlightByNote={highlightByNote}
      headingRequest={headingRequest}
      onSelectPrimaryTab={handleSelectObsidianTab}
      onClosePrimaryTab={handleCloseObsidianTab}
      onOpenPrimaryNote={handleOpenObsidianNote}
      onCloseAllPrimaryTabs={handleCloseAllObsidianTabs}
      onDeleteNote={deleteNote}
      onSelectSecondaryTab={handleSelectSecondaryTab}
      onCloseSecondaryTab={handleCloseSecondaryTab}
      onOpenSecondaryNote={handleOpenSecondaryNote}
      onCloseSecondaryPane={handleCloseSecondaryPane}
      onToggleSplit={handleToggleSplit}
      onMoveTabBetweenPanes={handleMoveTabBetweenPanes}
      onToggleSidebar={handleToggleObsidianSidebar}
      onToggleRightPanel={handleToggleRightPanel}
      onSwitchToCards={() => setObsidianNavView('cards')}
      onTagClick={handleSelectTag}
    />
  );

  const filteredCptsNotes = useMemo(() => {
    let pool = searchCptsNotes(deferredSearchQuery, selectedCptsCategory, selectedCptsSubCategory, allActiveNotes);

    if (selectedTreePath) {
      const normalizedSelected = selectedTreePath.replace(/\\/g, '/').toLowerCase();
      pool = pool.filter((n) => {
        const relNorm = (n.relPath || '').replace(/\\/g, '/').toLowerCase();
        const catNorm = (n.category || '').toLowerCase();
        return (
          relNorm === normalizedSelected ||
          relNorm.startsWith(normalizedSelected + '/') ||
          relNorm.includes('/' + normalizedSelected + '/') ||
          catNorm === normalizedSelected ||
          catNorm.startsWith(normalizedSelected)
        );
      });
    }

    if (cptsSortOrder === 'number') return sortNotesByNumber(pool);
    if (cptsSortOrder === 'title') {
      return [...pool].sort((a, b) => (a.titleEn || a.title).localeCompare(b.titleEn || b.title));
    }
    return pool;
  }, [deferredSearchQuery, selectedCptsCategory, selectedCptsSubCategory, allActiveNotes, selectedTreePath, cptsSortOrder]);

  const activeCategoryTopicGroups = useMemo(
    () => getCategoryTopicGroups(selectedCptsCategory, allActiveNotes),
    [selectedCptsCategory, allActiveNotes],
  );

  const visibleCptsNotes = useMemo(() => filteredCptsNotes.slice(0, cptsLimit), [filteredCptsNotes, cptsLimit]);

  const handleSelectTreeFolder = (fullPath: string) => {
    setSelectedTreePath(selectedTreePath === fullPath ? null : fullPath);
    setSelectedCptsCategory('ALL');
    setSelectedCptsSubCategory('ALL');
    setCptsLimit(30);
    if (soundEnabled) playCyberSound('click');
  };

  const handleToggleTreeFolder = (nodeId: string) => {
    setExpandedTreeFolders((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
    if (soundEnabled) playCyberSound('click');
  };

  const handleExpandAllTreeFolders = () => {
    const all: Record<string, boolean> = {};
    const traverse = (nodes: CptsTreeNode[]) => {
      for (const n of nodes) {
        if (n.isFolder) {
          all[n.id] = true;
          traverse(n.children);
        }
      }
    };
    traverse(cptsFileTree);
    setExpandedTreeFolders(all);
    if (soundEnabled) playCyberSound('click');
  };

  const handleCollapseAllTreeFolders = () => {
    setExpandedTreeFolders({});
    if (soundEnabled) playCyberSound('click');
  };

  const handleDeleteNoteWithConfirm = async (noteId: string, noteTitle?: string) => {
    const title = noteTitle || 'this field note';
    if (
      await confirmAction({
        title: `Delete field note "${title}"?`,
        body: 'This is permanent and cannot be undone.',
        tone: 'danger',
      })
    ) {
      deleteNote(noteId);
      if (soundEnabled) playCyberSound('root');
    }
  };

  const handleWipeVaultConfirm = () => {
    deleteNotes(allActiveNotes.map((n) => n.id));
    if (soundEnabled) playCyberSound('root');
    if (!isFullscreen) setViewMode('tactical');
  };

  const handleRestoreDeletedNotes = async () => {
    if (
      await confirmAction({
        title: `Restore all ${restorableCount} deleted field notes?`,
        body: 'They will be moved back into your active manual.',
        tone: 'default',
      })
    ) {
      restoreDeletedNotes();
      if (soundEnabled) playCyberSound('flag');
    }
  };

  const handleSaveCustomNote = (newNote: Partial<CptsNoteEntry> & { title: string }) => {
    addCustomNote(newNote);
    if (soundEnabled) playCyberSound('root');
  };

  if (isPopout && activeObsidianNote) {
    return (
      <div
        data-testid="standalone-popout-window"
        className="fixed inset-0 w-full h-full min-h-screen bg-surface-sunken z-[99999] overflow-hidden flex flex-col"
      >
        {renderWorkspacePanes('popout')}
      </div>
    );
  }

  const hasNotes = allActiveNotes.length > 0;
  const renderNotesLeft = () => (
    <NotesLeftPanel
      view={leftView}
      onCollapse={handleToggleObsidianSidebar}
      focusSignal={searchFocusTick}
      tree={cptsFileTree}
      expandedFolders={expandedTreeFolders}
      onToggleFolder={handleToggleTreeFolder}
      selectedPath={selectedTreePath}
      onSelectFolder={handleSelectTreeFolder}
      onSelectNote={(note) => {
        if (soundEnabled) playCyberSound('click');
        openFromResults(note, '');
        setObsidianNavView('files');
        if (isNarrow) closeDrawers();
      }}
      onDeleteNote={handleDeleteNoteWithConfirm}
      onAddNoteToFolder={(folderPath) => {
        setNewNoteInitialDir(folderPath);
        setIsNewCptsModalOpen(true);
        if (soundEnabled) playCyberSound('click');
      }}
      langMode={cptsLangMode}
      activeNoteId={activeObsidianNote?.id}
      onExpandAll={handleExpandAllTreeFolders}
      onCollapseAll={handleCollapseAllTreeFolders}
      onNewNote={() => {
        setNewNoteInitialDir(undefined);
        setIsNewCptsModalOpen(true);
        if (soundEnabled) playCyberSound('click');
      }}
      onImport={() => {
        if (soundEnabled) playCyberSound('click');
        setNotesImportModalOpen(true);
      }}
      activeTag={activeTag}
      onClearTag={() => setActiveTag(null)}
      query={treeSearchQuery}
      onQueryChange={setTreeSearchQuery}
      results={searchResults}
      resultsPending={deferredTreeQuery !== treeSearchQuery}
      onOpenResult={(note) => {
        if (soundEnabled) playCyberSound('click');
        openFromResults(note, treeSearchQuery);
        setObsidianNavView('files');
        if (isNarrow) closeDrawers();
      }}
      tags={noteIndex.tags}
      onSelectTag={handleSelectTag}
      deletedCount={restorableCount}
      onRestoreDeleted={handleRestoreDeletedNotes}
      wipeCount={allActiveNotes.length}
      onWipeVault={handleWipeVaultConfirm}
      onShowCards={() => {
        setObsidianNavView('cards');
        setCptsDisplayLayout('cards');
      }}
      onShowTable={() => {
        setObsidianNavView('index');
        setCptsDisplayLayout('quick-index');
      }}
      onBackToSnippets={() => {
        setViewMode('tactical');
        setSearchQuery('');
        navigate('/cheatsheets');
      }}
      onBackToTracker={() => navigate('/tracker')}
    />
  );

  const renderNotesMain = () => (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-surface-card">
      {obsidianNavView === 'files' ? (
        activeObsidianNote ? (
          <div
            data-testid="docked-note-viewer-pane"
            className="w-full h-full min-h-[600px] flex-1 flex flex-col min-w-0 overflow-hidden"
          >
            {renderWorkspacePanes('page')}
          </div>
        ) : (
          <EmptyWorkspace
            allActiveNotes={allActiveNotes}
            soundEnabled={soundEnabled}
            setActiveObsidianNote={setActiveObsidianNote}
            setObsidianNavView={setObsidianNavView}
            setCptsDisplayLayout={setCptsDisplayLayout}
            leftOpenNow={leftOpenNow}
            handleToggleObsidianSidebar={handleToggleObsidianSidebar}
          />
        )
      ) : (
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto lg:h-full max-h-[calc(100vh-10rem)]">
          <FieldManualHeader
            handleToggleObsidianSidebar={handleToggleObsidianSidebar}
            leftOpenNow={leftOpenNow}
            selectedCptsCategory={selectedCptsCategory}
            selectedCptsSubCategory={selectedCptsSubCategory}
            setSelectedCptsSubCategory={setSelectedCptsSubCategory}
            allActiveNotes={allActiveNotes}
            filteredCptsNotes={filteredCptsNotes}
            jumpDropdownOpen={jumpDropdownOpen}
            setJumpDropdownOpen={setJumpDropdownOpen}
            jumpSearchQuery={jumpSearchQuery}
            setJumpSearchQuery={setJumpSearchQuery}
            setActiveObsidianNote={setActiveObsidianNote}
            obsidianNavView={obsidianNavView}
            setObsidianNavView={setObsidianNavView}
            soundEnabled={soundEnabled}
            cptsSortOrder={cptsSortOrder}
            setCptsSortOrder={setCptsSortOrder}
            setCptsLimit={setCptsLimit}
            setCptsDisplayLayout={setCptsDisplayLayout}
            selectedTreePath={selectedTreePath}
            setSelectedTreePath={setSelectedTreePath}
            activeCategoryTopicGroups={activeCategoryTopicGroups}
          />

          {obsidianNavView === 'index' || cptsDisplayLayout === 'quick-index' ? (
            <QuickIndexTable
              visibleCptsNotes={visibleCptsNotes}
              openFromResults={openFromResults}
              setObsidianNavView={setObsidianNavView}
              isNarrow={isNarrow}
              closeDrawers={closeDrawers}
              deferredSearchQuery={deferredSearchQuery}
            />
          ) : (
            <NotesCardsGallery
              visibleCptsNotes={visibleCptsNotes}
              openFromResults={openFromResults}
              setObsidianNavView={setObsidianNavView}
              isNarrow={isNarrow}
              closeDrawers={closeDrawers}
              deferredSearchQuery={deferredSearchQuery}
            />
          )}

          <NotesLoadMore
            visibleCount={visibleCptsNotes.length}
            totalCount={filteredCptsNotes.length}
            setCptsLimit={setCptsLimit}
          />
        </div>
      )}
    </div>
  );

  const goBackToApp = () => {
    exitingFromPathRef.current = location.pathname;
    navigate(getLastAppRoute() ?? '/tracker');
  };
  const ribbonInBar = isFullscreen && isNarrow;
  const ribbonEl = (
    <NotesRibbon
      activePanel={hasNotes ? ribbonActivePanel : null}
      onSelectPanel={handleRibbonSelectPanel}
      onOpenSwitcher={() => useNotesWorkspaceStore.getState().openNoteSwitcher()}
      onBack={goBackToApp}
      horizontal={ribbonInBar}
      footer={isFullscreen ? null : undefined}
    />
  );

  return (
    <div className={`w-full ${viewMode === 'cpts-manual' ? 'h-full' : 'space-y-6 pb-12'} text-sm`}>
      {viewMode === 'cpts-manual' && <h1 className="sr-only text-xl font-semibold tracking-tight">Field Manual</h1>}
      {viewMode === 'cpts-manual' ? (
        <div className="flex h-full flex-col">
          {isFullscreen && <NotesAppBar onBack={goBackToApp} ribbon={ribbonInBar ? ribbonEl : undefined} />}
          <div className="min-h-0 flex-1">
            <FieldManualShell
              resizeStorageKey="zerobox.notes.leftWidth.page"
              ribbon={isFullscreen ? (ribbonInBar ? null : ribbonEl) : ribbonEl}
              left={hasNotes ? renderNotesLeft() : null}
              right={
                hasNotes ? (
                  <NotesRightPanel
                    note={liveActiveNote}
                    backlinks={panelBacklinks}
                    outline={panelOutline}
                    onOpenNote={(id) => {
                      const found = noteIndex.byId.get(id);
                      if (!found) return;
                      if (activePanelPaneId === 'pane-secondary') handleOpenSecondaryNote(found);
                      else handleOpenObsidianNote(found);
                      if (isNarrow) closeDrawers();
                    }}
                    onSelectHeading={(slug) => {
                      setHeadingRequest((prev) => ({
                        paneId: activePanelPaneId,
                        slug,
                        nonce: Math.max(Date.now(), (prev?.nonce ?? 0) + 1),
                      }));
                      if (isNarrow) closeDrawers();
                    }}
                    onCollapse={() => (isNarrow ? setRightDrawerOpen(false) : setRightPanelOpenPersisted(false))}
                  />
                ) : null
              }
              statusBar={
                hasNotes && liveActiveNote ? (
                  <NotesStatusBar
                    wordCount={countWords(liveActiveNote.rawMarkdown ?? '')}
                    backlinkCount={panelBacklinks.length}
                  />
                ) : null
              }
              isLeftOpen={hasNotes && leftOpenNow}
              isRightOpen={hasNotes && (isNarrow ? rightDrawerOpen : isRightPanelOpen)}
              isNarrow={isNarrow}
              onCloseDrawers={closeDrawers}
            >
              {hasNotes ? (
                renderNotesMain()
              ) : (
                <div data-testid="notes-empty-state" className="flex h-full items-center justify-center overflow-y-auto p-6">
                  <div className="w-full max-w-xl rounded-md border border-subtle bg-surface-card">
                    <EmptyState
                      icon={BookOpen}
                      title="No notes yet"
                      headingAs="h2"
                      description="It shows your own Markdown notes, for example an Obsidian vault. You need to import them first."
                      action={{
                        label: 'Import your notes',
                        icon: Upload,
                        tourAnchor: 'notes-page-import',
                        onClick: () => {
                          if (soundEnabled) playCyberSound('click');
                          setNotesImportModalOpen(true);
                        },
                      }}
                      secondaryAction={{
                        label: 'New note',
                        onClick: () => {
                          setNewNoteInitialDir(undefined);
                          setIsNewCptsModalOpen(true);
                        },
                      }}
                    />
                    <p className="border-t border-subtle px-6 py-3 text-center text-xs text-muted">
                      Stored locally in your browser with wikilinks, multi-tab reading, and live{' '}
                      <code className="font-mono text-secondary">{'{TARGET_IP}'}</code> substitution.
                    </p>
                    {restorableCount > 0 && (
                      <div className="flex justify-center pb-6">
                        <button
                          type="button"
                          onClick={handleRestoreDeletedNotes}
                          className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-callout-warn-fg hover:bg-callout-warn-bg"
                        >
                          Restore {restorableCount} deleted {restorableCount === 1 ? 'note' : 'notes'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </FieldManualShell>
          </div>
        </div>
      ) : (
        <div className="space-y-6 [@media(pointer:coarse)]:[&_.cyber-snippet-contain_button]:min-h-11 [@media(pointer:coarse)]:[&_.cyber-snippet-contain_button]:min-w-11 [@media(pointer:coarse)]:[&_.cyber-snippet-contain_button]:tap-target">
          <TacticalSnippetsSection
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            searchQuery={searchQuery}
            deferredSearchQuery={deferredSearchQuery}
            setSearchQuery={setSearchQuery}
            effectiveVars={effectiveVars}
            onSwitchToNotes={() => {
              setViewMode('cpts-manual');
              navigate('/field-manual');
            }}
          />
        </div>
      )}

      <NewCptsNoteModal
        isOpen={isNewCptsModalOpen}
        onClose={() => {
          setIsNewCptsModalOpen(false);
          setNewNoteInitialDir(undefined);
        }}
        onSave={handleSaveCustomNote}
        existingDirectories={existingDirectories}
        initialDirectory={newNoteInitialDir}
      />
    </div>
  );
};

/** The app ships no bundled notes, so the view mounts straight away with the user's own notes. */
export const CheatsheetView: React.FC<CheatsheetViewProps> = (props) => <CheatsheetViewContent {...props} />;
