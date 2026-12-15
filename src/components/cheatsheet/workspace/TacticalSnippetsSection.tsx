import React, { useState, useMemo, useEffect } from 'react';
import { BookOpen, Plus, Search, Star, Terminal, Upload } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore } from '../../../store/useCtfStore';
import { CHEATSHEET_CATEGORIES } from '../../../data/cheatsheetsData';
import { playCyberSound, safeCopyToClipboard } from '../../../utils/helpers';
import type { GlobalVariables } from '../../../types';
import { ScrollFade } from '../../common/ScrollFade';
import { PageHeader } from '../../common/PageHeader';
import { CyberButton } from '../../common/CyberButton';
import { YourDetailsCard } from '../YourDetailsCard';
import { SNIPPET_PAGE_SIZE } from './constants';
import { SnippetList } from './SnippetList';
import { AddSnippetModal } from './AddSnippetModal';

const SWITCH_BASE =
  'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-[transform,background-color,color] active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:min-h-11';
const CAT_BASE =
  'flex min-h-11 flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-md border px-3 text-left text-[13px] transition-colors select-none cursor-pointer lg:min-h-8 lg:w-full';
const CAT_ON = 'border-accent bg-accent-muted font-medium text-primary lg:border-transparent lg:bg-surface-hover';
const CAT_OFF = 'border-subtle text-secondary hover:bg-surface-hover hover:text-primary lg:border-transparent';

export interface TacticalSnippetsSectionProps {
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  searchQuery: string;
  deferredSearchQuery: string;
  setSearchQuery: (q: string) => void;
  effectiveVars: GlobalVariables;
  onSwitchToNotes: () => void;
}

export const TacticalSnippetsSection: React.FC<TacticalSnippetsSectionProps> = ({
  selectedCategory,
  setSelectedCategory,
  searchQuery,
  deferredSearchQuery,
  setSearchQuery,
  effectiveVars,
  onSwitchToNotes,
}) => {
  const {
    cheatsheets,
    addCustomCommand,
    deleteCustomCommand,
    toggleStarCommand,
    soundEnabled,
    setNotesImportModalOpen,
  } = useCtfStore(
    useShallow((s) => ({
      cheatsheets: s.cheatsheets,
      addCustomCommand: s.addCustomCommand,
      deleteCustomCommand: s.deleteCustomCommand,
      toggleStarCommand: s.toggleStarCommand,
      soundEnabled: s.soundEnabled,
      setNotesImportModalOpen: s.setNotesImportModalOpen,
    })),
  );

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('linux-privesc');
  const [newDesc, setNewDesc] = useState('');
  const [newTemplate, setNewTemplate] = useState('');
  const [newTags, setNewTags] = useState('');
  const [visibleCommandCount, setVisibleCommandCount] = useState(SNIPPET_PAGE_SIZE);

  useEffect(() => {
    setVisibleCommandCount(SNIPPET_PAGE_SIZE);
  }, [deferredSearchQuery, selectedCategory]);

  const filteredCommands = useMemo(
    () =>
      cheatsheets.filter((cmd) => {
        if (selectedCategory === 'starred') {
          if (!cmd.isStarred) return false;
        } else if (selectedCategory === 'custom') {
          if (!cmd.isCustom) return false;
        } else if (selectedCategory !== 'all') {
          if (cmd.category !== selectedCategory) return false;
        }

        if (deferredSearchQuery.trim()) {
          const q = deferredSearchQuery.toLowerCase();
          return (
            cmd.title.toLowerCase().includes(q) ||
            cmd.description.toLowerCase().includes(q) ||
            cmd.commandTemplate.toLowerCase().includes(q) ||
            cmd.tags.some((t) => t.toLowerCase().includes(q))
          );
        }
        return true;
      }),
    [cheatsheets, selectedCategory, deferredSearchQuery],
  );

  const handleCopy = (text: string, id: string) => {
    void safeCopyToClipboard(text);
    setCopiedId(id);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newTemplate.trim()) return;

    addCustomCommand({
      title: newTitle.trim(),
      category: newCategory,
      description: newDesc.trim(),
      commandTemplate: newTemplate.trim(),
      tags: newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });

    if (soundEnabled) playCyberSound('root');
    setIsNewModalOpen(false);
    setNewTitle('');
    setNewDesc('');
    setNewTemplate('');
    setNewTags('');
  };

  return (
    <>
      <PageHeader
        title="Snippets"
        icon={<Terminal />}
        description="Ready-made commands for common hacking jobs, with your own details filled in."
        primaryAction={
          <CyberButton
            variant="primary"
            size="md"
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsNewModalOpen(true)}
            data-tour="snippets-add"
            className="[@media(pointer:coarse)]:h-11"
          >
            Add snippet
          </CyberButton>
        }
        overflow={[
          {
            id: 'import-vault',
            label: 'Import vault',
            icon: <Upload className="h-4 w-4" />,
            onSelect: () => {
              if (soundEnabled) playCyberSound('click');
              setNotesImportModalOpen(true);
            },
          },
        ]}
      >
        <ScrollFade fadeSize="3.5rem" className="-mx-4 px-4 sm:mx-0 sm:px-0 max-sm:pr-14">
          <div className="flex min-w-max items-center gap-3 sm:min-w-0 sm:flex-wrap">
            <div
              role="group"
              data-tour="snippets-library"
              aria-label="Library"
              className="inline-flex items-center gap-0.5 rounded-lg border border-subtle bg-surface-sunken p-0.5"
            >
              <button type="button" aria-pressed={true} className={`${SWITCH_BASE} bg-surface-card text-primary`}>
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Snippets</span>
                <span className="tabular-nums text-muted">{cheatsheets.length}</span>
              </button>
              <button
                type="button"
                aria-pressed={false}
                onClick={onSwitchToNotes}
                title="Switch to your notes"
                className={`${SWITCH_BASE} text-muted hover:text-primary`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Notes</span>
              </button>
            </div>
          </div>
        </ScrollFade>
      </PageHeader>

      <YourDetailsCard tourAnchor="snippets-params" headingLevel="h2" />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-4">
        <div className="space-y-1">
          <div className="items-center justify-between px-2 py-1 text-xs font-medium text-muted select-none hidden lg:flex">
            <span>Categories</span>
            <span className="tabular-nums">{cheatsheets.length}</span>
          </div>

          <ScrollFade
            unstyled
            fadeSize="3.5rem"
            className="-mx-4 flex gap-1.5 overflow-x-auto no-scrollbar px-4 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0 max-lg:pr-14"
          >
            {CHEATSHEET_CATEGORIES.filter((cat) => cat.id !== 'revshell').map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  aria-pressed={isSelected}
                  className={`${CAT_BASE} ${isSelected ? CAT_ON : CAT_OFF}`}
                >
                  <span className="truncate">{cat.name}</span>
                </button>
              );
            })}

            <div className="flex flex-shrink-0 lg:mt-1 lg:border-t lg:border-subtle lg:pt-2">
              <button
                onClick={() => setSelectedCategory('starred')}
                aria-pressed={selectedCategory === 'starred'}
                className={`${CAT_BASE} ${selectedCategory === 'starred' ? CAT_ON : CAT_OFF}`}
              >
                <Star className="h-3.5 w-3.5 text-callout-warn-fg" aria-hidden="true" />
                <span>Starred Snippets</span>
              </button>
            </div>
          </ScrollFade>
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-center gap-3">
            <div data-tour="snippets-search" className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                type="text"
                id="cheatsheet-search-input"
                name="cheatsheet-search"
                aria-label="Search cheatsheets and notes"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search commands, flags, tools (e.g. nmap, ffuf, bloodhound, impacket)..."
                className="control-input !h-11 sm:!h-9 !bg-surface-card !pl-9 !pr-9 text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 items-center justify-center rounded-md text-xs text-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <SnippetList
            filteredCommands={filteredCommands}
            visibleCommandCount={visibleCommandCount}
            setVisibleCommandCount={setVisibleCommandCount}
            effectiveVars={effectiveVars}
            copiedId={copiedId}
            toggleStarCommand={toggleStarCommand}
            deleteCustomCommand={deleteCustomCommand}
            handleCopy={handleCopy}
          />
        </div>
      </div>

      <AddSnippetModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSubmit={handleCreateCustom}
        newTitle={newTitle}
        setNewTitle={setNewTitle}
        newCategory={newCategory}
        setNewCategory={setNewCategory}
        newDesc={newDesc}
        setNewDesc={setNewDesc}
        newTemplate={newTemplate}
        setNewTemplate={setNewTemplate}
        newTags={newTags}
        setNewTags={setNewTags}
      />
    </>
  );
};
