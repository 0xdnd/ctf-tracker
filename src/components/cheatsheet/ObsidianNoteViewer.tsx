import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { PanelLeft, PanelRight } from 'lucide-react';
import { CptsNoteEntry, getAllCptsNotes, getNoteById } from '../../utils/obsidianManualUtils';
import { interpolateCommand, playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { useEffectiveGlobalVars } from '../../hooks/useActiveTargetIp';
import { NARROW_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { GlobalVariables } from '../../types';
import { SplitOrientation } from '../../types/workspace';
import { ObsidianTabContent } from './ObsidianTabContent';
import { ObsidianTabStrip } from './ObsidianTabStrip';
import { NoteMoreMenu, NoteMoreMenuEntry } from '../notes/NoteMoreMenu';
import { handleWorkspaceLinkClick, scrollToHeadingAnchor } from '../../utils/workspaceLinkInterceptor';
import { displayCategory, shouldShowSubCategory } from '../../utils/noteMeta';
import { useNotesWorkspaceStore, ObsidianViewMode } from '../../store/useNotesWorkspaceStore';
import { useToastStore } from '../../store/useToastStore';
import { buildNoteMenuEntries } from '../../utils/noteMenuEntries';

type ObsidianNoteLanguage = 'en' | 'he';
/** 'page' is the full-screen workspace; 'popout' is a detached window. */
type ObsidianDisplayMode = 'page' | 'popout';

export interface ObsidianNoteViewerProps {
  note: CptsNoteEntry;
  globalVars: GlobalVariables;
  soundEnabled: boolean;
  onClose: () => void;
  onNavigateToNote: (noteId: string) => void;
  onDeleteNote?: (noteId: string, noteTitle?: string) => void;
  defaultLanguage?: ObsidianNoteLanguage;
  openNotes?: CptsNoteEntry[];
  onSelectNote?: (noteId: string) => void;
  onCloseTab?: (noteId: string) => void;
  onNewTab?: (note: CptsNoteEntry) => void;
  onCloseAllTabs?: () => void;
  allAvailableNotes?: CptsNoteEntry[];
  displayMode?: ObsidianDisplayMode;
  onPopoutWindow?: () => void;
  onLanguageChange?: (l: ObsidianNoteLanguage) => void;
  isSplitView?: boolean;
  splitOrientation?: SplitOrientation;
  onToggleSplit?: (orientation?: SplitOrientation) => void;
  onMoveTabToOtherPane?: (tabId: string) => void;
  paneId?: string;
  isPaneActive?: boolean;
  onFocusPane?: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onSwitchToCards?: () => void;
  onTagClick?: (tag: string) => void;
  highlightQuery?: string;
  variant?: 'dock' | 'shell';
  headingRequest?: { slug: string; nonce: number };
  isRightPanelOpen?: boolean;
  onToggleRightPanel?: () => void;
}

export const ObsidianNoteViewer: React.FC<ObsidianNoteViewerProps> = ({
  note,
  globalVars,
  soundEnabled,
  onClose,
  onNavigateToNote,
  onDeleteNote,
  defaultLanguage = 'en',
  openNotes,
  onSelectNote,
  onCloseTab,
  onNewTab,
  onCloseAllTabs,
  allAvailableNotes,
  displayMode = 'page',
  onPopoutWindow,
  onLanguageChange,
  isSplitView = false,
  splitOrientation = 'horizontal',
  onToggleSplit,
  onMoveTabToOtherPane,
  paneId,
  isPaneActive = true,
  onFocusPane,
  isSidebarOpen = true,
  onToggleSidebar,
  onTagClick,
  highlightQuery,
  variant = 'dock',
  headingRequest,
  isRightPanelOpen = true,
  onToggleRightPanel,
}) => {
  const [viewMode, setViewMode] = useState<ObsidianViewMode>('reading');
  const [langMode, setLangMode] = useState<ObsidianNoteLanguage>(defaultLanguage);

  const storeFontSize = useNotesWorkspaceStore((state) => state.fontSize);
  const setStoreFontSize = useNotesWorkspaceStore((state) => state.setFontSize);

  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg' | 'xl'>(() => {
    try {
      const saved = localStorage.getItem('zerobox_note_font_size');
      if (saved === 'sm' || saved === 'base' || saved === 'lg' || saved === 'xl') return saved;
    } catch {
      /* storage unavailable */
    }
    return storeFontSize || 'base';
  });

  const handleIncreaseFontSize = useCallback(() => {
    const next = fontSize === 'sm' ? 'base' : fontSize === 'base' ? 'lg' : 'xl';
    try {
      localStorage.setItem('zerobox_note_font_size', next);
    } catch {
      /* storage unavailable */
    }
    setFontSize(next);
    setStoreFontSize(next);
  }, [fontSize, setStoreFontSize]);

  const handleDecreaseFontSize = useCallback(() => {
    const next = fontSize === 'xl' ? 'lg' : fontSize === 'lg' ? 'base' : 'sm';
    try {
      localStorage.setItem('zerobox_note_font_size', next);
    } catch {
      /* storage unavailable */
    }
    setFontSize(next);
    setStoreFontSize(next);
  }, [fontSize, setStoreFontSize]);

  const [pinnedTabIds, setPinnedTabIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('zerobox_pinned_tabs_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const togglePinTab = useCallback(
    (tabId: string) => {
      setPinnedTabIds((prev) => {
        const next = prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId];
        try {
          localStorage.setItem('zerobox_pinned_tabs_v1', JSON.stringify(next));
        } catch {
          /* storage unavailable */
        }
        return next;
      });
      if (soundEnabled) playCyberSound('click');
    },
    [soundEnabled],
  );

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [isTabsDrawerOpen, setIsTabsDrawerOpen] = useState(false);
  const workspaceContainerRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  const lastHandledNonce = useRef(headingRequest?.nonce ?? 0);
  const [pendingHeading, setPendingHeading] = useState<{ slug: string; nonce: number } | null>(null);
  const requestNonce = headingRequest?.nonce;
  const requestSlug = headingRequest?.slug;
  useEffect(() => {
    if (requestNonce === undefined || requestSlug === undefined) return;
    if (requestNonce <= lastHandledNonce.current) return;
    lastHandledNonce.current = requestNonce;
    if (viewMode !== 'reading') setViewMode('reading');
    setPendingHeading({ slug: requestSlug, nonce: requestNonce });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestNonce, requestSlug]);

  useEffect(() => {
    if (!pendingHeading || viewMode === 'raw') return;
    const frame = requestAnimationFrame(() => {
      const tab = Array.from(
        workspaceContainerRef.current?.querySelectorAll<HTMLElement>('[data-tab-note-id]') ?? [],
      ).find((el) => el.dataset.tabNoteId === note.id);
      if (tab) scrollToHeadingAnchor(tab, pendingHeading.slug);
      setPendingHeading(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingHeading, viewMode, note.id]);

  const safeOpenNotes = useMemo(() => (openNotes && openNotes.length > 0 ? openNotes : [note]), [openNotes, note]);

  const orderedTabs = useMemo(
    () =>
      [...safeOpenNotes].sort((a, b) => {
        const aPinned = pinnedTabIds.includes(a.id);
        const bPinned = pinnedTabIds.includes(b.id);
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        return 0;
      }),
    [safeOpenNotes, pinnedTabIds],
  );

  useEffect(() => {
    modalRef.current?.focus();
  }, [note.id]);

  const handleCloseSpecificTab = useCallback(
    (tabId: string) => {
      if (pinnedTabIds.includes(tabId)) return;
      if (safeOpenNotes.length <= 1) {
        onCloseTab?.(tabId);
        onClose();
      } else if (onCloseTab) {
        onCloseTab(tabId);
      } else {
        onClose();
      }
    },
    [safeOpenNotes.length, onCloseTab, onClose, pinnedTabIds],
  );

  // Keyboard navigation & tab cycling
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        if (isPickerOpen) {
          e.preventDefault();
          e.stopPropagation();
          setIsPickerOpen(false);
          return;
        }
        if (isTabsDrawerOpen) {
          e.preventDefault();
          e.stopPropagation();
          setIsTabsDrawerOpen(false);
          return;
        }
        if (displayMode === 'popout') {
          e.preventDefault();
          onClose();
        }
        return;
      }

      if (isInput) return;

      if (
        (e.altKey && e.key.toLowerCase() === 'w') ||
        (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'w') ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w')
      ) {
        e.preventDefault();
        e.stopPropagation();
        handleCloseSpecificTab(note.id);
        return;
      }

      if ((e.altKey && (e.key === 'ArrowRight' || e.key === ']')) || (e.ctrlKey && !e.shiftKey && e.key === 'Tab')) {
        e.preventDefault();
        e.stopPropagation();
        const currentIndex = safeOpenNotes.findIndex((n) => n.id === note.id);
        if (currentIndex !== -1 && safeOpenNotes.length > 1) {
          onSelectNote?.(safeOpenNotes[(currentIndex + 1) % safeOpenNotes.length].id);
        }
        return;
      }

      if ((e.altKey && (e.key === 'ArrowLeft' || e.key === '[')) || (e.ctrlKey && e.shiftKey && e.key === 'Tab')) {
        e.preventDefault();
        e.stopPropagation();
        const currentIndex = safeOpenNotes.findIndex((n) => n.id === note.id);
        if (currentIndex !== -1 && safeOpenNotes.length > 1) {
          onSelectNote?.(safeOpenNotes[(currentIndex - 1 + safeOpenNotes.length) % safeOpenNotes.length].id);
        }
        return;
      }

      if (e.altKey && /^[1-9]$/.test(e.key)) {
        const tabNumber = parseInt(e.key, 10);
        if (tabNumber <= safeOpenNotes.length) {
          e.preventDefault();
          e.stopPropagation();
          onSelectNote?.(safeOpenNotes[tabNumber - 1].id);
          return;
        }
      }

      if ((e.altKey && e.key.toLowerCase() === 't') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't')) {
        e.preventDefault();
        e.stopPropagation();
        setIsPickerOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [note.id, safeOpenNotes, onSelectNote, onClose, isPickerOpen, isTabsDrawerOpen, handleCloseSpecificTab, displayMode]);

  const openNoteFromLink = useCallback(
    (targetNoteId: string, options?: { background?: boolean; anchor?: string }) => {
      const pool = allAvailableNotes || getAllCptsNotes();
      const found = getNoteById(targetNoteId, pool);
      if (!found) return;

      if (options?.background) {
        if (onNewTab && !safeOpenNotes.some((n) => n.id === found.id)) {
          onNewTab(found);
          onSelectNote?.(note.id);
        }
      } else if (safeOpenNotes.some((n) => n.id === found.id)) {
        onSelectNote?.(found.id);
      } else if (onNewTab) {
        onNewTab(found);
      } else {
        onNavigateToNote(found.id);
      }

      if (options?.anchor && workspaceContainerRef.current) {
        setTimeout(() => {
          if (workspaceContainerRef.current && options.anchor) {
            scrollToHeadingAnchor(workspaceContainerRef.current, options.anchor);
          }
        }, 100);
      }
    },
    [allAvailableNotes, safeOpenNotes, onNewTab, onSelectNote, onNavigateToNote, note.id],
  );

  const handleContainerLinkClick = useCallback(
    (e: React.MouseEvent) => {
      handleWorkspaceLinkClick(e, {
        containerElement: workspaceContainerRef.current,
        onOpenNote: openNoteFromLink,
        notesPool: allAvailableNotes || getAllCptsNotes(),
        currentNoteId: note.id,
      });
    },
    [allAvailableNotes, openNoteFromLink, note.id],
  );

  const handleContainerAuxClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.button === 1) handleContainerLinkClick(e);
    },
    [handleContainerLinkClick],
  );

  const effectiveVars = useEffectiveGlobalVars(globalVars);

  const handleCopyAllCommands = useCallback(() => {
    if (!note.commands || note.commands.length === 0) return;
    const all = note.commands.map((cmd) => interpolateCommand(cmd, effectiveVars)).join('\n\n');
    safeCopyToClipboard(all);
    if (soundEnabled) playCyberSound('copy');
    useToastStore.getState().addToast({ type: 'success', message: 'Copied all commands' });
  }, [note.commands, effectiveVars, soundEnabled]);

  const isNarrow = useMediaQuery(NARROW_QUERY);
  const isPopout = displayMode === 'popout';
  const showRightPanelToggle = Boolean(onToggleRightPanel) && !isPopout && (!isSplitView || isPaneActive);
  const crumbCategory = displayCategory(note);

  const iconBtn =
    'inline-flex h-7 w-7 flex-shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 motion-reduce:transition-none hover:bg-surface-hover hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1';
  const segBtn =
    'cursor-pointer rounded-md px-2.5 py-1 transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 ';
  const segOn = 'bg-accent font-semibold text-on-accent';
  const segOff = 'text-primary hover:bg-surface-hover';

  const handleLanguageChange = useCallback(
    (l: ObsidianNoteLanguage) => {
      setLangMode(l);
      onLanguageChange?.(l);
    },
    [onLanguageChange],
  );

  const currentMarkdown = () =>
    getNoteById(note.id, allAvailableNotes)?.rawMarkdown ??
    note.rawMarkdown ??
    (note as unknown as { content?: string }).content ??
    '';

  const menuEntries: NoteMoreMenuEntry[] = buildNoteMenuEntries({
    note,
    soundEnabled,
    getMarkdown: currentMarkdown,
    onCopyCommands: handleCopyAllCommands,
    split: onToggleSplit ? { isSplitView, orientation: splitOrientation, onToggle: onToggleSplit } : undefined,
    onMoveTab:
      isSplitView && onMoveTabToOtherPane && safeOpenNotes.length > 1 ? () => onMoveTabToOtherPane(note.id) : undefined,
    popout: isPopout ? undefined : { onOpen: onPopoutWindow },
    pin: isPopout
      ? undefined
      : {
          onSelect: () => {
            useNotesWorkspaceStore.getState().openNote(note.id);
            useNotesWorkspaceStore.getState().setIsOpen(true);
            useNotesWorkspaceStore.getState().setIsPinned(true);
            if (soundEnabled) playCyberSound('click');
            useToastStore.getState().addToast({ type: 'success', message: 'Pinned. It stays open on other pages.' });
          },
        },
    onDeleteNote,
  });

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      role="region"
      aria-label="Note viewer workspace"
      data-testid="obsidian-note-viewer-docked"
      data-pane-id={paneId}
      className="w-full h-full flex flex-col outline-none select-none"
    >
      <div
        role="presentation"
        onClick={onFocusPane}
        className={`h-full w-full flex flex-col bg-surface-base overflow-hidden transition-opacity duration-150 motion-reduce:transition-none ${
          isSplitView && !isPaneActive ? 'opacity-80' : ''
        }`}
      >
        <ObsidianTabStrip
          note={note}
          safeOpenNotes={safeOpenNotes}
          orderedTabs={orderedTabs}
          pinnedTabIds={pinnedTabIds}
          allAvailableNotes={allAvailableNotes}
          soundEnabled={soundEnabled}
          isSplitView={isSplitView}
          isPaneActive={isPaneActive}
          isPickerOpen={isPickerOpen}
          setIsPickerOpen={setIsPickerOpen}
          pickerSearch={pickerSearch}
          setPickerSearch={setPickerSearch}
          isTabsDrawerOpen={isTabsDrawerOpen}
          setIsTabsDrawerOpen={setIsTabsDrawerOpen}
          onSelectNote={onSelectNote}
          onCloseTab={onCloseTab}
          onNewTab={onNewTab}
          onCloseAllTabs={onCloseAllTabs}
          onNavigateToNote={onNavigateToNote}
          onTogglePinTab={togglePinTab}
          onCloseSpecificTab={handleCloseSpecificTab}
        />

        {/* Note header */}
        <div
          dir="ltr"
          data-testid="note-header"
          className="flex h-9 min-h-[36px] flex-shrink-0 items-center justify-between gap-2 border-b border-subtle bg-surface-card px-3"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {onToggleSidebar && (
              <button
                type="button"
                data-testid="toggle-sidebar-button"
                onClick={() => {
                  if (soundEnabled) playCyberSound('click');
                  onToggleSidebar();
                }}
                className={iconBtn}
                title={isSidebarOpen ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
                aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              >
                <PanelLeft className={`h-[18px] w-[18px] ${isSidebarOpen ? 'text-accent' : ''}`} />
              </button>
            )}
            <nav
              aria-label="Breadcrumb"
              data-testid="note-breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-[13px] text-tertiary"
            >
              {crumbCategory && <span className="hidden truncate md:inline">{crumbCategory}</span>}
              {crumbCategory && shouldShowSubCategory(note) && (
                <>
                  <span aria-hidden="true" className="hidden flex-shrink-0 md:inline">/</span>
                  <span className="hidden truncate md:inline">{note.subCategory}</span>
                </>
              )}
              {crumbCategory && <span aria-hidden="true" className="hidden flex-shrink-0 md:inline">/</span>}
              <span className="truncate font-medium text-muted">{note.titleEn || note.title}</span>
            </nav>
          </div>

          <div className="flex flex-shrink-0 items-center gap-1">
            <div className="flex items-center rounded-lg border border-subtle bg-surface-sunken p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('reading')}
                aria-pressed={viewMode === 'reading'}
                className={segBtn + (viewMode === 'reading' ? segOn : segOff)}
                title="Obsidian rich formatted reading mode"
              >
                Reading
              </button>
              <button
                type="button"
                onClick={() => setViewMode(isNarrow ? 'raw' : 'split')}
                aria-pressed={viewMode !== 'reading'}
                className={segBtn + (viewMode !== 'reading' ? segOn : segOff)}
                title="Switch to Edit View"
              >
                Edit
              </button>
            </div>

            <NoteMoreMenu
              entries={menuEntries}
              language={langMode}
              onLanguageChange={handleLanguageChange}
              fontSize={fontSize}
              onFontSmaller={handleDecreaseFontSize}
              onFontLarger={handleIncreaseFontSize}
            />

            {showRightPanelToggle && (
              <button
                type="button"
                data-testid="toggle-right-panel"
                aria-label="Toggle right sidebar"
                aria-expanded={isRightPanelOpen}
                title="Toggle right sidebar"
                onClick={() => {
                  if (soundEnabled) playCyberSound('click');
                  onToggleRightPanel?.();
                }}
                className={iconBtn}
              >
                <PanelRight className={`h-[18px] w-[18px] ${isRightPanelOpen ? 'text-accent' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* DOM Keep-Alive Tab Workspace Container */}
        <div
          ref={workspaceContainerRef}
          data-testid="workspace-keepalive-container"
          onClickCapture={handleContainerLinkClick}
          onAuxClickCapture={handleContainerAuxClick}
          className="flex-1 min-h-0 relative overflow-hidden flex flex-col bg-surface-base"
        >
          {safeOpenNotes.map((tabNote) => {
            const isActive = tabNote.id === note.id;
            return (
              <div
                key={tabNote.id}
                data-testid={`tab-content-${tabNote.id}`}
                data-tab-note-id={tabNote.id}
                className={isActive ? 'h-full w-full flex-1 min-h-0 overflow-y-auto' : 'hidden'}
                style={{ display: isActive ? undefined : 'none' }}
              >
                <ObsidianTabContent
                  note={tabNote}
                  isActive={isActive}
                  globalVars={globalVars}
                  soundEnabled={soundEnabled}
                  onNavigateToNote={onNavigateToNote}
                  onOpenNote={openNoteFromLink}
                  defaultLanguage={langMode}
                  viewMode={viewMode}
                  fontSize={fontSize}
                  onTagClick={onTagClick}
                  highlightQuery={isActive ? highlightQuery : undefined}
                  variant={variant}
                  onOpenNotePicker={(query) => {
                    if (query) setPickerSearch(query);
                    setIsPickerOpen(true);
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
