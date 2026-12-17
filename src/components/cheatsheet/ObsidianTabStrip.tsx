import { m } from 'framer-motion';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import React, { useMemo, useEffect, useRef, useCallback } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  Pin,
  Plus,
  Search,
  Target,
  X,
} from 'lucide-react';
import type { CptsNoteEntry } from '../../utils/obsidianManualUtils';
import { playCyberSound } from '../../utils/helpers';
import { displayCategory, shouldShowSubCategory } from '../../utils/noteMeta';

export interface ObsidianTabStripProps {
  note: CptsNoteEntry;
  safeOpenNotes: CptsNoteEntry[];
  orderedTabs: CptsNoteEntry[];
  pinnedTabIds: string[];
  allAvailableNotes?: CptsNoteEntry[];
  soundEnabled: boolean;
  isSplitView: boolean;
  isPaneActive: boolean;
  isPickerOpen: boolean;
  setIsPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pickerSearch: string;
  setPickerSearch: React.Dispatch<React.SetStateAction<string>>;
  isTabsDrawerOpen: boolean;
  setIsTabsDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onSelectNote?: (noteId: string) => void;
  onCloseTab?: (noteId: string) => void;
  onNewTab?: (note: CptsNoteEntry) => void;
  onCloseAllTabs?: () => void;
  onNavigateToNote: (noteId: string) => void;
  onTogglePinTab: (tabId: string) => void;
  onCloseSpecificTab: (tabId: string) => void;
}

export const ObsidianTabStrip: React.FC<ObsidianTabStripProps> = ({
  note,
  safeOpenNotes,
  orderedTabs,
  pinnedTabIds,
  allAvailableNotes,
  soundEnabled,
  isSplitView,
  isPaneActive,
  isPickerOpen,
  setIsPickerOpen,
  pickerSearch,
  setPickerSearch,
  isTabsDrawerOpen,
  setIsTabsDrawerOpen,
  onSelectNote,
  onCloseTab,
  onNewTab,
  onCloseAllTabs,
  onNavigateToNote,
  onTogglePinTab,
  onCloseSpecificTab,
}) => {
  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  const tabsDrawerRef = useRef<HTMLDivElement>(null);
  const tabStripScrollRef = useRef<HTMLDivElement>(null);
  const activeTabElementRef = useRef<HTMLDivElement | null>(null);

  const handleScrollTabsLeft = useCallback(() => {
    tabStripScrollRef.current?.scrollBy({ left: -180, behavior: 'smooth' });
  }, []);

  const handleScrollTabsRight = useCallback(() => {
    tabStripScrollRef.current?.scrollBy({ left: 180, behavior: 'smooth' });
  }, []);

  // Auto-scroll active tab horizontally into view inside tab strip without jumping outer page
  useEffect(() => {
    if (tabStripScrollRef.current && activeTabElementRef.current) {
      const container = tabStripScrollRef.current;
      const tab = activeTabElementRef.current;
      const tabLeft = tab.offsetLeft;
      const tabRight = tabLeft + tab.offsetWidth;
      if (tabLeft < container.scrollLeft) {
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ left: Math.max(0, tabLeft - 12), behavior: 'smooth' });
        } else {
          container.scrollLeft = Math.max(0, tabLeft - 12);
        }
      } else if (tabRight > container.scrollLeft + container.clientWidth) {
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ left: tabRight - container.clientWidth + 12, behavior: 'smooth' });
        } else {
          container.scrollLeft = tabRight - container.clientWidth + 12;
        }
      }
    }
  }, [note.id]);

  useEffect(() => {
    if (!isPickerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setIsPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isPickerOpen, setIsPickerOpen]);

  useEffect(() => {
    if (!isTabsDrawerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (tabsDrawerRef.current && !tabsDrawerRef.current.contains(e.target as Node)) {
        setIsTabsDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isTabsDrawerOpen, setIsTabsDrawerOpen]);

  useEffect(() => {
    if (isPickerOpen) {
      const t = setTimeout(() => pickerInputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
    setPickerSearch('');
  }, [isPickerOpen, setPickerSearch]);

  const filteredPickerNotes = useMemo(() => {
    const list = allAvailableNotes || [];
    if (!pickerSearch.trim()) return list.slice(0, 15);
    const q = pickerSearch.toLowerCase().trim();
    return list
      .filter((n) => {
        const matchTitle = (n.titleEn || n.title || '').toLowerCase().includes(q);
        const matchHe = (n.titleHe || '').toLowerCase().includes(q);
        const matchCat = (n.category || '').toLowerCase().includes(q);
        const matchSub = (n.subCategory || '').toLowerCase().includes(q);
        const matchTag = n.tags && n.tags.some((t) => t.toLowerCase().includes(q));
        return matchTitle || matchHe || matchCat || matchSub || matchTag;
      })
      .slice(0, 20);
  }, [allAvailableNotes, pickerSearch]);

  return (
    <div
      dir="ltr"
      className="flex items-center justify-between px-3 h-9 min-h-[36px] bg-surface-sunken border-b border-subtle select-none flex-shrink-0 overflow-hidden"
    >
      {/* Left scroll chevron */}
      <button
        type="button"
        onClick={handleScrollTabsLeft}
        className="relative inline-flex h-6 w-6 flex-shrink-0 items-center justify-center cursor-pointer rounded-sm text-muted after:absolute after:left-1/2 after:top-1/2 after:h-6 after:w-6 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:bg-surface-hover hover:text-primary transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
        title="Scroll tabs left"
        aria-label="Scroll tabs left"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      <div
        ref={tabStripScrollRef}
        data-testid="tab-strip-scroll-container"
        dir="ltr"
        className="flex-1 min-w-0 overflow-x-auto no-scrollbar h-full"
        onWheel={(e) => {
          if (e.deltaY !== 0) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        <div className="grid h-full w-max grid-flow-col auto-cols-max items-end gap-0.5">
          <div role="tablist" aria-label="Open notes" className="contents">
            {orderedTabs.map((tab, i) => {
              const isActive = tab.id === note.id;
              const isPinned = pinnedTabIds.includes(tab.id);

              return (
                <div
                  key={tab.id}
                  ref={isActive ? activeTabElementRef : undefined}
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (!isActive) onSelectNote?.(tab.id);
                      return;
                    }
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
                      e.preventDefault();
                      const count = orderedTabs.length;
                      if (count < 2) return;
                      const nextIdx =
                        e.key === 'Home'
                          ? 0
                          : e.key === 'End'
                          ? count - 1
                          : (i + (e.key === 'ArrowRight' ? 1 : -1) + count) % count;
                      const nextTab = orderedTabs[nextIdx];
                      if (nextTab) {
                        onSelectNote?.(nextTab.id);
                        const tablist = e.currentTarget.closest('[role="tablist"]');
                        const nextEl = tablist?.querySelector<HTMLElement>(`[data-testid="note-tab-${CSS.escape(nextTab.id)}"]`);
                        nextEl?.focus();
                      }
                    }
                  }}
                  data-testid={`note-tab-${tab.id}`}
                  dir="ltr"
                  style={{ gridColumn: i + 1, gridRow: 1 }}
                  onClick={() => {
                    if (soundEnabled && !isActive) playCyberSound('click');
                    onSelectNote?.(tab.id);
                  }}
                  onAuxClick={(e) => {
                    if (e.button === 1 && !isPinned) {
                      e.preventDefault();
                      if (soundEnabled) playCyberSound('click');
                      onCloseSpecificTab(tab.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onTogglePinTab(tab.id);
                  }}
                  className={`group relative flex items-center gap-1.5 sm:gap-2 ${isPinned ? 'pl-8 pr-3' : 'pl-3 pr-8'} rounded-t-md text-xs border border-b-0 cursor-pointer transition-colors duration-150 motion-reduce:transition-none max-w-[140px] md:max-w-[240px] flex-shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 ${
                    isActive
                      ? 'h-[31px] bg-surface-base border-subtle text-primary font-semibold'
                      : 'h-[30px] border-transparent text-muted hover:text-secondary hover:bg-surface-hover'
                  }`}
                  title={`${tab.titleEn || tab.title}${displayCategory(tab) ? ` (${displayCategory(tab)})` : ''}${isPinned ? ' [Pinned]' : ''}`}
                >
                  {isActive && (
                    <m.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={TACTICAL_SPRING}
                      aria-hidden="true"
                      data-testid="active-tab-line"
                      className={`pointer-events-none absolute -top-px left-0 right-0 h-0 border-t-2 ${isSplitView && !isPaneActive ? 'border-strong' : 'border-accent'}`}
                    />
                  )}
                  {!isPinned && (
                    <span className="flex-shrink-0 text-accent" aria-hidden="true">
                      {tab.stage ? <Target size={14} /> : <FileText size={14} />}
                    </span>
                  )}

                  <span className="truncate flex-1 text-left">{tab.titleEn || tab.title}</span>
                </div>
              );
            })}
          </div>
          <div role="presentation" className="contents">
            {orderedTabs.map((tab, i) => {
              const isPinned = pinnedTabIds.includes(tab.id);
              const tabTitleText = tab.titleEn || tab.title;
              return isPinned ? (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTogglePinTab(tab.id)}
                  style={{ gridColumn: i + 1, gridRow: 1, justifySelf: 'start', alignSelf: 'end' }}
                  className="z-10 mb-[3px] ml-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm text-accent transition-colors duration-150 motion-reduce:transition-none hover:text-callout-danger-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                  title="Unpin tab"
                  aria-label={`Unpin tab ${tabTitleText}`}
                >
                  <Pin className="w-3.5 h-3.5 fill-accent rotate-45" />
                </button>
              ) : (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`close-tab-${tab.id}`}
                  onClick={() => {
                    if (soundEnabled) playCyberSound('click');
                    onCloseSpecificTab(tab.id);
                  }}
                  style={{ gridColumn: i + 1, gridRow: 1, justifySelf: 'end', alignSelf: 'end' }}
                  className="z-10 mb-[3px] mr-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm text-muted transition-[background-color,color] duration-150 motion-reduce:transition-none hover:bg-callout-danger-bg hover:text-callout-danger-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                  title="Close tab (Alt+W)"
                  aria-label={`Close tab ${tabTitleText}`}
                >
                  <X className="w-3 h-3" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right scroll chevron */}
      <button
        type="button"
        onClick={handleScrollTabsRight}
        className="relative inline-flex h-6 w-6 flex-shrink-0 items-center justify-center cursor-pointer rounded-sm text-muted after:absolute after:left-1/2 after:top-1/2 after:h-6 after:w-6 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:bg-surface-hover hover:text-primary transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
        title="Scroll tabs right"
        aria-label="Scroll tabs right"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {/* Pinned New Tab (+) Button */}
      <div className="relative flex-shrink-0 pl-1">
        <button
          type="button"
          data-testid="new-tab-button"
          onClick={() => setIsPickerOpen((prev) => !prev)}
          className="flex h-7 flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-subtle px-2.5 text-xs text-secondary hover:bg-surface-hover hover:text-primary transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
          title="Open new tab (Ctrl+T / Alt+T)"
          aria-label="Open note in new tab"
        >
          <Plus className="w-3.5 h-3.5 text-accent" />
          <span className="hidden md:inline text-[11px] font-semibold">New Tab</span>
        </button>

        {isPickerOpen && (
          <div
            ref={pickerRef}
            data-testid="quick-note-picker"
            className="popover-enter absolute right-0 sm:left-0 top-full mt-1.5 w-72 sm:w-96 max-w-[calc(100vw-1rem)] max-h-80 bg-surface-elevated border border-strong rounded-md shadow-xl z-[100] overflow-hidden flex flex-col p-2 space-y-2"
          >
            <div className="flex items-center justify-between px-2 pt-1 border-b border-subtle pb-1.5">
              <span className="text-[11px] font-semibold text-secondary flex items-center gap-1.5">
                <BookOpen className="w-3 h-3 text-accent" />
                Notes quick picker
              </span>
              <span className="text-[11px] text-muted">Esc to close</span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={pickerInputRef}
                type="text"
                data-testid="picker-search-input"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setIsPickerOpen(false);
                  } else if (e.key === 'Enter' && filteredPickerNotes.length > 0) {
                    const first = filteredPickerNotes[0];
                    if (onNewTab) onNewTab(first);
                    else if (onSelectNote) onSelectNote(first.id);
                    setIsPickerOpen(false);
                  }
                }}
                placeholder="Search manual notes (e.g. nmap, privesc, ad)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md bg-surface-sunken border border-subtle focus:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 text-xs text-secondary placeholder:text-muted/60"
              />
            </div>

            <div className="overflow-y-auto max-h-56 space-y-1 pr-1 scrollbar-thin">
              {filteredPickerNotes.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted">No field notes match &quot;{pickerSearch}&quot;</div>
              ) : (
                filteredPickerNotes.map((n) => {
                  const isOpen = safeOpenNotes.some((openTab) => openTab.id === n.id);
                  return (
                    <button
                      key={n.id}
                      type="button"
                      data-testid={`picker-note-${n.id}`}
                      onClick={() => {
                        if (isOpen && onSelectNote) onSelectNote(n.id);
                        else if (onNewTab) onNewTab(n);
                        else onNavigateToNote(n.id);
                        setIsPickerOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-left text-xs hover:bg-surface-hover hover:text-primary transition-colors duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                    >
                      <div className="truncate flex-1">
                        <div className="font-semibold text-secondary truncate">{n.titleEn || n.title}</div>
                        <div className="text-[11px] text-muted truncate">
                          {[displayCategory(n), shouldShowSubCategory(n) ? `› ${n.subCategory}` : '']
                            .filter(Boolean)
                            .join(' ')}
                        </div>
                      </div>
                      {isOpen ? (
                        <span className="text-[11px] font-semibold text-callout-info-fg bg-accent-muted border border-subtle px-1.5 py-0.5 rounded flex-shrink-0">
                          Open
                        </span>
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-accent opacity-60 hover:opacity-100 flex-shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right tab strip controls */}
      <div dir="ltr" className="flex items-center gap-1.5 sm:gap-2 pl-2 sm:pl-3 text-[11px] text-muted flex-shrink-0">
        <div className="relative" ref={tabsDrawerRef}>
          <button
            type="button"
            data-testid="toggle-tabs-drawer"
            onClick={() => setIsTabsDrawerOpen((prev) => !prev)}
            className={`h-7 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 ${
              isTabsDrawerOpen
                ? 'bg-surface-hover border-strong text-primary'
                : 'border-subtle text-secondary hover:bg-surface-hover hover:text-primary'
            }`}
            title="View all open tabs. Alt+1..9 switch, Alt+W close"
            aria-label={`${safeOpenNotes.length} ${safeOpenNotes.length === 1 ? 'tab' : 'tabs'}, open list`}
          >
            <Layers className="w-3 h-3 text-accent" />
            <span>
              {safeOpenNotes.length} {safeOpenNotes.length === 1 ? 'tab' : 'tabs'}
            </span>
          </button>

          {isTabsDrawerOpen && (
            <div
              data-testid="tabs-drawer-popover"
              className="popover-enter absolute right-0 top-full mt-1.5 w-72 sm:w-80 max-w-[calc(100vw-1rem)] max-h-80 bg-surface-elevated border border-strong rounded-md shadow-xl z-[110] overflow-hidden flex flex-col p-2 space-y-2"
            >
              <div className="flex items-center justify-between px-2 pt-1 border-b border-subtle pb-1.5">
                <span className="text-[11px] font-semibold text-secondary flex items-center gap-1.5">
                  <Layers className="w-3 h-3 text-accent" />
                  Active note tabs ({safeOpenNotes.length})
                </span>
                {safeOpenNotes.length > 1 && onCloseAllTabs && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseAllTabs();
                      setIsTabsDrawerOpen(false);
                    }}
                    className="cursor-pointer rounded-sm px-1 text-[11px] text-callout-danger-fg hover:underline transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                  >
                    Close All
                  </button>
                )}
              </div>
              <div className="overflow-y-auto max-h-56 space-y-1 pr-1 scrollbar-thin">
                {safeOpenNotes.map((tab) => {
                  const isActive = tab.id === note.id;
                  const isPinned = pinnedTabIds.includes(tab.id);
                  return (
                    <div
                      key={tab.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm border transition-colors duration-150 motion-reduce:transition-none ${
                        isActive
                          ? 'bg-surface-hover border-subtle text-primary font-semibold'
                          : 'border-transparent text-muted hover:text-secondary hover:bg-surface-hover'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`drawer-tab-item-${tab.id}`}
                        onClick={() => {
                          onSelectNote?.(tab.id);
                          setIsTabsDrawerOpen(false);
                        }}
                        className="flex items-center gap-2 min-w-0 flex-1 rounded-sm text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                      >
                        <span className="text-accent flex-shrink-0" aria-hidden="true">
                          {tab.stage ? <Target size={14} /> : <FileText size={14} />}
                        </span>
                        <span className="truncate text-xs">{tab.titleEn || tab.title}</span>
                      </button>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => onTogglePinTab(tab.id)}
                          className={`cursor-pointer p-1 rounded-sm hover:bg-surface-hover transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1 ${
                            isPinned ? 'text-accent' : 'text-muted'
                          }`}
                          title={isPinned ? 'Unpin tab' : 'Pin tab'}
                        >
                          <Pin className={`w-3 h-3 ${isPinned ? 'fill-accent rotate-45' : ''}`} />
                        </button>
                        {!isPinned && (
                          <button
                            type="button"
                            data-testid={`drawer-close-tab-${tab.id}`}
                            onClick={() => {
                              if (onCloseTab) onCloseTab(tab.id);
                              else onCloseSpecificTab(tab.id);
                            }}
                            className="cursor-pointer p-1 rounded-sm text-muted hover:text-callout-danger-fg hover:bg-callout-danger-bg transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                            title="Close tab"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {safeOpenNotes.length > 1 && onCloseAllTabs && (
          <button
            type="button"
            data-testid="close-all-tabs-button"
            onClick={onCloseAllTabs}
            className="hidden sm:inline px-1.5 py-0.5 rounded-sm hover:bg-callout-danger-bg hover:text-callout-danger-fg border border-transparent hover:border-callout-danger-border transition-colors duration-150 motion-reduce:transition-none cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
            title="Close all tabs"
          >
            Close All
          </button>
        )}
      </div>
    </div>
  );
};
