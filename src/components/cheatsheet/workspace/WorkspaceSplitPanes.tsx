import React from 'react';
import { isTauriTarget } from '../../../utils/runtimeTarget';
import { getNoteById, type CptsNoteEntry } from '../../../utils/obsidianManualUtils';
import { playCyberSound } from '../../../utils/helpers';
import type { GlobalVariables } from '../../../types';
import type { SplitOrientation } from '../../../types/workspace';
import { ObsidianNoteViewer, type ObsidianNoteViewerProps } from '../ObsidianNoteViewer';
import type { CptsLanguageMode } from './types';

export interface WorkspaceSplitPanesProps {
  mode: 'page' | 'popout';
  activeObsidianNote: CptsNoteEntry | null;
  openObsidianNotes: CptsNoteEntry[];
  secondaryActiveNote: CptsNoteEntry | null;
  secondaryOpenNotes: CptsNoteEntry[];
  allActiveNotes: CptsNoteEntry[];
  effectiveVars: GlobalVariables;
  soundEnabled: boolean;
  cptsLangMode: CptsLanguageMode;
  setCptsLangMode: (l: CptsLanguageMode) => void;
  isSplitView: boolean;
  splitOrientation: SplitOrientation;
  activePaneId: string;
  setActivePaneId: (id: 'pane-primary' | 'pane-secondary') => void;
  leftOpenNow: boolean;
  isRightPanelOpen: boolean;
  highlightByNote: Record<string, string>;
  headingRequest: { paneId: string; slug: string; nonce: number } | null;
  onSelectPrimaryTab: (id: string) => void;
  onClosePrimaryTab: (id: string) => void;
  onOpenPrimaryNote: (note: CptsNoteEntry) => void;
  onCloseAllPrimaryTabs: () => void;
  onDeleteNote: (noteId: string) => void;
  onSelectSecondaryTab: (id: string) => void;
  onCloseSecondaryTab: (id: string) => void;
  onOpenSecondaryNote: (note: CptsNoteEntry) => void;
  onCloseSecondaryPane: () => void;
  onToggleSplit: (orientation?: SplitOrientation) => void;
  onMoveTabBetweenPanes: (tabId: string, from: 'pane-primary' | 'pane-secondary') => void;
  onToggleSidebar: () => void;
  onToggleRightPanel: () => void;
  onSwitchToCards: () => void;
  onTagClick: (tag: string) => void;
}

export const WorkspaceSplitPanes: React.FC<WorkspaceSplitPanesProps> = ({
  mode,
  activeObsidianNote,
  openObsidianNotes,
  secondaryActiveNote,
  secondaryOpenNotes,
  allActiveNotes,
  effectiveVars,
  soundEnabled,
  cptsLangMode,
  setCptsLangMode,
  isSplitView,
  splitOrientation,
  activePaneId,
  setActivePaneId,
  leftOpenNow,
  isRightPanelOpen,
  highlightByNote,
  headingRequest,
  onSelectPrimaryTab,
  onClosePrimaryTab,
  onOpenPrimaryNote,
  onCloseAllPrimaryTabs,
  onDeleteNote,
  onSelectSecondaryTab,
  onCloseSecondaryTab,
  onOpenSecondaryNote,
  onCloseSecondaryPane,
  onToggleSplit,
  onMoveTabBetweenPanes,
  onToggleSidebar,
  onToggleRightPanel,
  onSwitchToCards,
  onTagClick,
}) => {
  if (!activeObsidianNote) return null;

  const handleViewerClose = mode === 'popout' ? () => window.close() : onCloseAllPrimaryTabs;

  const sharedPrimaryProps: Omit<ObsidianNoteViewerProps, 'isSplitView'> = {
    note: activeObsidianNote,
    openNotes: openObsidianNotes,
    onSelectNote: onSelectPrimaryTab,
    onCloseTab: onClosePrimaryTab,
    onNewTab: onOpenPrimaryNote,
    onCloseAllTabs: onCloseAllPrimaryTabs,
    allAvailableNotes: allActiveNotes,
    globalVars: effectiveVars,
    soundEnabled,
    onClose: handleViewerClose,
    onNavigateToNote: (noteId) => {
      const found = getNoteById(noteId, allActiveNotes);
      if (found) onOpenPrimaryNote(found);
    },
    defaultLanguage: cptsLangMode,
    displayMode: mode,
    onLanguageChange: setCptsLangMode,
    splitOrientation,
    onToggleSplit,
    onMoveTabToOtherPane: (tabId) => onMoveTabBetweenPanes(tabId, 'pane-primary'),
    paneId: 'pane-primary',
    isPaneActive: activePaneId === 'pane-primary',
    onFocusPane: () => setActivePaneId('pane-primary'),
    isSidebarOpen: leftOpenNow,
    onToggleSidebar: mode === 'page' ? onToggleSidebar : undefined,
    onSwitchToCards,
    onTagClick,
    highlightQuery: highlightByNote[activeObsidianNote.id],
    variant: 'shell',
    headingRequest: headingRequest?.paneId === 'pane-primary' ? headingRequest : undefined,
    isRightPanelOpen,
    onToggleRightPanel,
  };

  if (!isSplitView || !secondaryActiveNote) {
    return (
      <ObsidianNoteViewer
        {...sharedPrimaryProps}
        isSplitView={isSplitView}
        onDeleteNote={(noteId) => {
          onDeleteNote(noteId);
          if (soundEnabled) playCyberSound('root');
          onClosePrimaryTab(noteId);
        }}
        onPopoutWindow={() => {
          const popoutUrl = isTauriTarget()
            ? `${window.location.origin}${window.location.pathname}#/field-manual?note=${activeObsidianNote.id}&popout=true`
            : `${window.location.origin}/field-manual?note=${activeObsidianNote.id}&popout=true`;
          window.open(
            popoutUrl,
            `ZeroBoxFieldManual_${activeObsidianNote.id}`,
            'width=1100,height=850,menubar=no,status=no,toolbar=no',
          );
        }}
      />
    );
  }

  return (
    <div
      data-testid="dual-split-workspace"
      className={`w-full h-full flex ${splitOrientation === 'horizontal' ? 'flex-col md:flex-row' : 'flex-col'} gap-2 overflow-hidden`}
    >
      <div className={`${splitOrientation === 'horizontal' ? 'w-full md:w-1/2' : 'w-full h-1/2'} min-h-0 flex flex-col`}>
        <ObsidianNoteViewer {...sharedPrimaryProps} isSplitView={true} />
      </div>
      <div className={`${splitOrientation === 'horizontal' ? 'w-full md:w-1/2' : 'w-full h-1/2'} min-h-0 flex flex-col`}>
        <ObsidianNoteViewer
          note={secondaryActiveNote}
          openNotes={secondaryOpenNotes}
          onSelectNote={onSelectSecondaryTab}
          onCloseTab={onCloseSecondaryTab}
          onNewTab={onOpenSecondaryNote}
          onCloseAllTabs={onCloseSecondaryPane}
          allAvailableNotes={allActiveNotes}
          globalVars={effectiveVars}
          soundEnabled={soundEnabled}
          onClose={onCloseSecondaryPane}
          onNavigateToNote={(noteId) => {
            const found = getNoteById(noteId, allActiveNotes);
            if (found) onOpenSecondaryNote(found);
          }}
          defaultLanguage={cptsLangMode}
          displayMode={mode}
          onLanguageChange={setCptsLangMode}
          isSplitView={true}
          splitOrientation={splitOrientation}
          onToggleSplit={onToggleSplit}
          onMoveTabToOtherPane={(tabId) => onMoveTabBetweenPanes(tabId, 'pane-secondary')}
          paneId="pane-secondary"
          isPaneActive={activePaneId === 'pane-secondary'}
          onFocusPane={() => setActivePaneId('pane-secondary')}
          onTagClick={onTagClick}
          highlightQuery={highlightByNote[secondaryActiveNote.id]}
          variant="shell"
          headingRequest={headingRequest?.paneId === 'pane-secondary' ? headingRequest : undefined}
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={onToggleRightPanel}
        />
      </div>
    </div>
  );
};
