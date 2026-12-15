import React from 'react';
import { ArrowLeft, Folder, Search, Hash, Zap, ExternalLink, type LucideIcon } from 'lucide-react';
import { Tooltip } from '../common/Tooltip';
import { openInNewTab } from '../../utils/openInNewTab';

import type { NotesPanelView } from '../../store/useNotesWorkspaceStore';

export type NotesRibbonPanel = NotesPanelView;

export interface NotesRibbonProps {
  /** null means the left sidebar is closed. */
  activePanel: NotesRibbonPanel | null;
  /** Pressing the active panel while it is open toggles the sidebar closed. */
  onSelectPanel: (p: NotesRibbonPanel) => void;
  onOpenSwitcher: () => void;
  /** Full-screen "Back to app". Ignored when `footer` is given. */
  onBack?: () => void;
  /** Replaces the default bottom buttons (open in new tab, back). `null` shows none. */
  footer?: React.ReactNode;
  /** One row of buttons for the app bar (phones) instead of a column. It never has a footer. */
  horizontal?: boolean;
  /** Extra attributes per panel button (test ids, tour anchors). */
  panelButtonProps?: Partial<Record<NotesRibbonPanel, Record<string, string>>>;
}

const PANELS: { id: NotesRibbonPanel; label: string; Icon: LucideIcon }[] = [
  { id: 'files', label: 'Files', Icon: Folder },
  { id: 'search', label: 'Search', Icon: Search },
  { id: 'tags', label: 'Tags', Icon: Hash },
];

const btn =
  'tap-target flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11';

export const NotesRibbon: React.FC<NotesRibbonProps> = ({
  activePanel,
  onSelectPanel,
  onOpenSwitcher,
  onBack,
  footer,
  horizontal = false,
  panelButtonProps,
}) => (
  <nav
    aria-label="Notes ribbon"
    data-testid="notes-ribbon"
    data-tour="notes-ribbon"
    className={
      horizontal
        ? 'flex flex-shrink-0 items-center gap-0.5 [&>button]:h-9 [&>button]:w-9 [@media(pointer:coarse)]:[&>button]:min-h-11 [@media(pointer:coarse)]:[&>button]:min-w-11'
        : 'flex w-11 flex-shrink-0 flex-col items-center gap-1 border-r border-subtle bg-surface-sunken py-2'
    }
  >
    {PANELS.map(({ id, label, Icon }) => {
      const active = activePanel === id;
      return (
        <button
          key={id}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={active}
          onClick={() => onSelectPanel(id)}
          {...panelButtonProps?.[id]}
          className={`${btn} ${active ? 'bg-surface-hover text-accent' : 'text-muted hover:bg-surface-hover hover:text-primary'}`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden={true} />
        </button>
      );
    })}
    <button
      type="button"
      aria-label="Quick switcher"
      title="Quick switcher (Ctrl+O)"
      onClick={onOpenSwitcher}
      className={`${btn} text-muted hover:bg-surface-hover hover:text-primary`}
    >
      <Zap className="h-[18px] w-[18px]" aria-hidden={true} />
    </button>
    {!horizontal && <div className="flex-1" />}
    {horizontal ? null : footer === undefined ? (
      <>
        <button
          type="button"
          aria-label="Open ZeroBox in new tab"
          title="Open ZeroBox in new tab"
          onClick={() => openInNewTab('/tracker')}
          className={`${btn} text-muted hover:bg-surface-hover hover:text-primary`}
        >
          <ExternalLink className="h-[18px] w-[18px]" aria-hidden={true} />
        </button>
        <Tooltip content="Back to app" side="right">
          <button
            type="button"
            aria-label="Back to app"
            onClick={() => onBack?.()}
            className={`${btn} border border-subtle text-secondary hover:bg-surface-hover hover:text-primary max-md:h-10 max-md:w-10 max-md:bg-accent-muted max-md:border-accent/40 max-md:text-accent`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </Tooltip>
      </>
    ) : (
      footer
    )}
  </nav>
);
