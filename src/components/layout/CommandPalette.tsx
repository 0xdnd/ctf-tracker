import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { EASE_OUT } from '../../utils/motion';
import { MODAL_ASYMMETRIC_TRANSITION } from '../../utils/motionTokens';
import { ChevronRight, Search, ShieldAlert, Sliders, Terminal, X } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useNotesWorkspaceStore } from '../../store/useNotesWorkspaceStore';
import { useShallow } from 'zustand/react/shallow';
import { parseSearchQuery, matchesSearchQuery } from '../../utils/searchQuery';
import { isDueForReview } from '../../utils/spacedRepetition';
import { getSearchIndex, searchDocs, type Range, type SearchHit, type SearchSection } from '../../utils/searchIndex';
import { isPlaceholderIp } from '../../utils/ipInput';
import { useEffectiveGlobalVars } from '../../hooks/useActiveTargetIp';
import { ACTION_GROUP_ORDER, buildQuickActions, groupOfAction } from './commandPaletteActions';

const PALETTE_STATUS_LABELS: Record<string, string> = {
  backlog: 'Backlog',
  recon: 'Recon',
  foothold: 'Foothold',
  root: 'Rooted',
  completed: 'Completed',
};

/** Renders text with <mark> around the given ranges (token-styled, no raw HTML). */
const Highlight: React.FC<{ text: string; ranges: Range[] }> = ({ text, ranges }) => {
  if (ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach(([a, b], i) => {
    if (a > cursor) parts.push(text.slice(cursor, a));
    parts.push(
      <mark key={i} className="bg-accent-muted text-primary rounded-sm px-0.5">
        {text.slice(a, b)}
      </mark>,
    );
    cursor = b;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
};

const SEARCH_SECTIONS: { key: SearchSection; label: string }[] = [
  { key: 'notes', label: 'Notes' },
  { key: 'writeups', label: 'Writeups' },
  { key: 'vault', label: 'Evidence Vault' },
];

interface PaletteItem {
  id: string;
  type: 'action' | 'machine' | 'cheat' | 'note' | 'writeup' | 'vault';
  execute: () => void;
}

export const CommandPalette: React.FC = () => {
  const navigate = useNavigate();
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    machines,
    cheatsheets,
    setSelectedMachineId,
    setActiveTab,
    globalVars,
    soundEnabled,
    customNotes,
    userNotes,
    lootItems,
    credentials,
  } = useCtfStore(
    useShallow((s) => ({
      commandPaletteOpen: s.commandPaletteOpen,
      setCommandPaletteOpen: s.setCommandPaletteOpen,
      machines: s.machines,
      cheatsheets: s.cheatsheets,
      setSelectedMachineId: s.setSelectedMachineId,
      setActiveTab: s.setActiveTab,
      globalVars: s.globalVars,
      activeTargetId: s.activeTargetId,
      soundEnabled: s.soundEnabled,
      customNotes: s.customNotes,
      userNotes: s.userNotes,
      lootItems: s.lootItems,
      credentials: s.credentials,
    })),
  );

  const effectiveVars = useEffectiveGlobalVars(globalVars);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const closePalette = useCallback(() => {
    setQuery('');
    setCommandPaletteOpen(false);
  }, [setCommandPaletteOpen]);
  const trapRef = useFocusTrap<HTMLDivElement>({
    isActive: commandPaletteOpen,
    onClose: closePalette,
    autoFocusFirst: true,
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const filteredMachines = useMemo(() => {
    if (!query.trim()) return machines.slice(0, 6);
    const parsed = parseSearchQuery(query);
    const now = Date.now();
    return machines
      .filter((m) => matchesSearchQuery(m, parsed, { isDue: (x) => !x.isActive && isDueForReview(x, now) }))
      .slice(0, 8);
  }, [query, machines]);

  const filteredCheats = useMemo(() => {
    if (!query.trim()) return cheatsheets.slice(0, 4);
    const q = query.toLowerCase();
    return cheatsheets
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.commandTemplate.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q)),
      )
      .slice(0, 6);
  }, [query, cheatsheets]);

  const searchHits = useMemo<SearchHit[]>(() => {
    const q = query.trim();
    if (!commandPaletteOpen || q.length < 2) return [];
    const index = getSearchIndex({ machines, customNotes, userNotes, lootItems, credentials });
    return searchDocs(index, q, 5);
  }, [commandPaletteOpen, query, machines, customNotes, userNotes, lootItems, credentials]);

  const executeHit = useCallback(
    (hit: SearchHit) => {
      const ref = hit.doc.ref;
      closePalette();
      if (ref.kind === 'note') {
        useNotesWorkspaceStore.getState().openNote(ref.id);
      } else if (ref.kind === 'machine-note') {
        setSelectedMachineId(ref.id);
        navigate(`/target/${ref.id}`);
      } else if (ref.kind === 'writeup') {
        setSelectedMachineId(ref.id);
        setActiveTab('writeup');
        navigate(`/writeup/${ref.id}`);
      } else {
        setActiveTab('vault');
        navigate('/vault');
      }
    },
    [navigate, closePalette, setSelectedMachineId, setActiveTab],
  );

  const openCheatInDock = useCallback(
    (cheatId: string) => {
      closePalette();
      useNotesWorkspaceStore.getState().openCheat(cheatId);
    },
    [closePalette],
  );

  const quickActions = useMemo(
    () =>
      buildQuickActions({
        navigate,
        lhost: globalVars.lhost || '',
        targetIp: effectiveVars.targetIp || '',
        soundEnabled,
        close: closePalette,
      }),
    [navigate, globalVars.lhost, effectiveVars.targetIp, soundEnabled, closePalette],
  );

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q
      ? quickActions.filter((a) => a.label.toLowerCase().includes(q) || a.keywords?.some((k) => k.includes(q)))
      : quickActions;
    return [...matched].sort(
      (a, b) => ACTION_GROUP_ORDER.indexOf(groupOfAction(a.id)) - ACTION_GROUP_ORDER.indexOf(groupOfAction(b.id)),
    );
  }, [query, quickActions]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];

    filteredActions.forEach((a) => {
      list.push({ id: a.id, type: 'action', execute: a.execute });
    });

    filteredMachines.forEach((m) => {
      list.push({
        id: `machine-${m.id}`,
        type: 'machine',
        execute: () => {
          setSelectedMachineId(m.id);
          closePalette();
          setActiveTab('tracker');
          navigate('/tracker');
        },
      });
    });

    searchHits.forEach((h) => {
      list.push({
        id: `hit-${h.doc.id}`,
        type: h.doc.section === 'notes' ? 'note' : h.doc.section === 'writeups' ? 'writeup' : 'vault',
        execute: () => executeHit(h),
      });
    });

    filteredCheats.forEach((c) => {
      list.push({
        id: `cheat-${c.id}`,
        type: 'cheat',
        execute: () => openCheatInDock(c.id),
      });
    });

    return list;
  }, [
    filteredActions,
    filteredMachines,
    searchHits,
    executeHit,
    filteredCheats,
    openCheatInDock,
    setSelectedMachineId,
    closePalette,
    setActiveTab,
    navigate,
  ]);

  const itemIndexById = useMemo(() => {
    const map = new Map<string, number>();
    allItems.forEach((item, idx) => map.set(item.id, idx));
    return map;
  }, [allItems]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (selectedIndex >= allItems.length) {
      setSelectedIndex(Math.max(0, allItems.length - 1));
    }
  }, [allItems.length, selectedIndex]);

  useEffect(() => {
    if (!commandPaletteOpen) return;

    const handlePaletteKeyNav = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (allItems.length > 0 ? (prev + 1) % allItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (allItems.length > 0 ? (prev - 1 + allItems.length) % allItems.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (allItems[selectedIndex]) allItems[selectedIndex].execute();
      }
    };

    window.addEventListener('keydown', handlePaletteKeyNav);
    return () => window.removeEventListener('keydown', handlePaletteKeyNav);
  }, [commandPaletteOpen, allItems, selectedIndex]);

  useEffect(() => {
    if (!commandPaletteOpen) return;
    const activeEl = trapRef.current?.querySelector(`[data-palette-index="${selectedIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'instant' as ScrollBehavior });
    }
  }, [selectedIndex, commandPaletteOpen, trapRef]);

  const palette = (
    <AnimatePresence>
      {commandPaletteOpen && (
        <m.div
          key="command-palette-backdrop"
          data-command-palette-backdrop
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12, ease: EASE_OUT }}
          className="fixed inset-0 z-popover flex items-start justify-center pt-4 sm:pt-20 p-4 bg-surface-inverse/70 backdrop-blur-[2px] font-sans"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePalette();
          }}
        >
          <m.div
            ref={trapRef}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: MODAL_ASYMMETRIC_TRANSITION.enter }}
            exit={{ opacity: 0, scale: 0.96, y: 8, transition: MODAL_ASYMMETRIC_TRANSITION.exit }}
            className="w-full max-w-2xl rounded-xl border border-subtle bg-surface-elevated shadow-xl overflow-hidden surface-elevated-depth will-change-transform"
          >
        <div className="flex items-center gap-3 border-b border-subtle px-4 py-3 bg-surface-sunken/60 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent/60">
          <Search className="w-5 h-5 text-muted flex-shrink-0" />
          <input
            id="command-palette-search-input"
            name="command-palette-search"
            aria-label="Command palette search input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands, targets, notes"
            className="w-full bg-transparent text-sm text-primary placeholder:text-muted focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="tap-target-sm inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="px-2 py-0.5 rounded text-[11px] bg-surface-sunken text-muted border border-subtle font-mono">
            Esc
          </kbd>
        </div>

        <div ref={containerRef} className="max-h-[60vh] overflow-y-auto overscroll-contain p-3 space-y-4 text-xs">
          {ACTION_GROUP_ORDER.map((group) => {
            const groupActions = filteredActions.filter((a) => groupOfAction(a.id) === group);
            if (groupActions.length === 0) return null;
            return (
              <div key={group} role="group" aria-label={group}>
                <div className="px-2 pb-1.5 text-[11px] font-medium text-muted flex items-center gap-1.5">
                  <Sliders className="w-3 h-3" aria-hidden="true" /> {group}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {groupActions.map((action) => {
                    const itemIndex = itemIndexById.get(action.id) ?? -1;
                    const isSelected = itemIndex === selectedIndex;
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        data-palette-index={itemIndex}
                        onClick={() => action.execute()}
                        className={`interactive-surface relative flex items-center gap-2 p-2 [@media(pointer:coarse)]:min-h-11 rounded-lg text-left transition-[transform,background-color,border-color,color] duration-100 active:scale-[0.97] group cursor-pointer ${
                          isSelected
                            ? 'bg-surface-hover ring-1 ring-accent border-transparent before:absolute before:left-0 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-accent'
                            : 'bg-transparent border border-transparent'
                        }`}
                      >
                        <Icon className="w-4 h-4 text-muted" />
                        <span className="font-medium text-primary">{action.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div>
            <div className="px-2 pb-1.5 text-[11px] font-medium text-muted flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="w-3 h-3" /> Targets
              </span>
              <span className="text-[11px] text-muted tabular-nums">{filteredMachines.length} matches</span>
            </div>

            <div className="space-y-1">
              {filteredMachines.length === 0 ? (
                <div className="px-3 py-2 text-muted text-center">No matching machines found.</div>
              ) : (
                filteredMachines.map((m) => {
                  const itemIndex = itemIndexById.get(`machine-${m.id}`) ?? -1;
                  const isSelected = itemIndex === selectedIndex;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-palette-index={itemIndex}
                      onClick={() => {
                        setSelectedMachineId(m.id);
                        closePalette();
                        setActiveTab('tracker');
                        navigate('/tracker');
                      }}
                      className={`interactive-surface relative w-full flex items-center justify-between p-2 [@media(pointer:coarse)]:min-h-11 rounded-lg border transition-[transform,background-color,border-color,color] duration-100 active:scale-[0.97] text-left group cursor-pointer ${
                        isSelected
                          ? 'bg-surface-hover ring-1 ring-accent border-transparent before:absolute before:left-0 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-accent'
                          : 'border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium text-primary">{m.name}</span>
                        {m.ip && !isPlaceholderIp(m.ip) && (
                          <span className="text-[11px] text-muted font-mono tabular-nums">{m.ip}</span>
                        )}
                        <span className="text-[11px] text-muted">{m.os}</span>
                        <span className="text-[11px] text-muted">{m.difficulty}</span>
                      </div>

                      <div className="flex items-center gap-2 text-muted group-hover:text-primary">
                        <span className="text-[11px]">{PALETTE_STATUS_LABELS[m.status] || m.status}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {SEARCH_SECTIONS.map(({ key, label }) => {
            const sectionHits = searchHits.filter((h) => h.doc.section === key);
            if (sectionHits.length === 0) return null;
            return (
              <div key={key} role="group" aria-label={label}>
                <div className="px-2 pb-1.5 text-[11px] font-medium text-muted flex items-center justify-between">
                  <span>{label}</span>
                  <span className="text-[11px] text-muted tabular-nums">{sectionHits.length} matches</span>
                </div>
                <div className="space-y-1">
                  {sectionHits.map((h) => {
                    const itemIndex = itemIndexById.get(`hit-${h.doc.id}`) ?? -1;
                    const isSelected = itemIndex === selectedIndex;
                    return (
                      <button
                        key={h.doc.id}
                        type="button"
                        data-palette-index={itemIndex}
                        onClick={() => executeHit(h)}
                        className={`interactive-surface relative w-full p-2 [@media(pointer:coarse)]:min-h-11 rounded-lg border transition-[transform,background-color,border-color,color] duration-100 active:scale-[0.97] text-left cursor-pointer ${
                          isSelected
                            ? 'bg-surface-hover ring-1 ring-accent border-transparent before:absolute before:left-0 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-accent'
                            : 'border-transparent'
                        }`}
                      >
                        <div className="font-medium text-primary truncate">
                          <Highlight text={h.doc.title} ranges={h.titleRanges} />
                        </div>
                        {h.snippet && (
                          <div className="text-[11px] text-muted truncate">
                            <Highlight text={h.snippet} ranges={h.snippetRanges} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {filteredCheats.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-[11px] font-medium text-muted flex items-center gap-1.5">
                <Terminal className="w-3 h-3" /> Cheatsheet snippets
              </div>

              <div className="space-y-1">
                {filteredCheats.map((c) => {
                  const itemIndex = itemIndexById.get(`cheat-${c.id}`) ?? -1;
                  const isSelected = itemIndex === selectedIndex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-palette-index={itemIndex}
                      onClick={() => openCheatInDock(c.id)}
                      className={`interactive-surface relative w-full p-2 [@media(pointer:coarse)]:min-h-11 rounded-lg border transition-[transform,background-color,border-color,color] duration-100 active:scale-[0.97] text-left group cursor-pointer ${
                        isSelected
                          ? 'bg-surface-hover ring-1 ring-accent border-transparent before:absolute before:left-0 before:inset-y-1.5 before:w-0.5 before:rounded-full before:bg-accent'
                          : 'border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-primary">{c.title}</span>
                        <span className="text-[11px] text-muted">{c.category}</span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-on-inverse truncate bg-surface-inverse px-2 py-1 rounded border border-inverse">
                        {c.commandTemplate}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-subtle bg-surface-sunken/60 px-4 py-2 flex items-center justify-between text-[11px] text-muted">
          <div className="flex items-center gap-3">
            <span>
              Navigate <kbd className="bg-surface-sunken px-1 py-0.5 rounded font-mono">↑</kbd>{' '}
              <kbd className="bg-surface-sunken px-1 py-0.5 rounded font-mono">↓</kbd>
            </span>
            <span>
              Select <kbd className="bg-surface-sunken px-1 py-0.5 rounded font-mono">Enter</kbd>
            </span>
          </div>
          <span>ZeroBox command palette</span>
        </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(palette, document.body) : palette;
};
