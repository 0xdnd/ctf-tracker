import React, { useState } from 'react';
import { Filter, Search, X } from 'lucide-react';
import { ScrollFade } from '../common/ScrollFade';
import { CyberSelect, type CyberSelectOption } from '../common/CyberSelect';
import { playCyberSound } from '../../utils/helpers';
import { CATEGORY_LABELS, EVIDENCE_CATEGORIES, type EvidenceCategory } from './evidenceVaultModel';

const SEG_BASE =
  'flex items-center gap-1.5 px-3 h-8 max-sm:h-11 rounded-md text-xs font-medium transition-[transform,background-color,color] active:scale-[0.97] cursor-pointer whitespace-nowrap';

export interface EvidenceVaultToolbarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: EvidenceCategory;
  setSelectedCategory: (c: EvidenceCategory) => void;
  selectedPlatform: string;
  setSelectedPlatform: (p: string) => void;
  selectedTargetId: string;
  setSelectedTargetId: (id: string) => void;
  viewMode: 'table' | 'timeline' | 'matrix';
  setViewMode: (m: 'table' | 'timeline' | 'matrix') => void;
  activeFilterCount: number;
  clearFilters: () => void;
  targetOptions: CyberSelectOption<string>[];
  platformOptions: CyberSelectOption<string>[];
  soundEnabled: boolean;
}

export const EvidenceVaultToolbar: React.FC<EvidenceVaultToolbarProps> = ({
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  selectedPlatform,
  setSelectedPlatform,
  selectedTargetId,
  setSelectedTargetId,
  viewMode,
  setViewMode,
  activeFilterCount,
  clearFilters,
  targetOptions,
  platformOptions,
  soundEnabled,
}) => {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div data-tour="vault-search" className="relative flex-1 min-w-[14rem]">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search credentials, targets, IPs..."
            className="w-full pl-9 pr-9 h-9 max-sm:h-11 rounded-lg bg-surface-card border border-subtle text-sm text-primary placeholder:text-muted focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          {searchQuery && (
            <button
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-muted hover:text-primary cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View toggle: table vs kill-chain timeline vs matrix */}
        <div
          role="group"
          aria-label="Evidence view"
          className="hidden sm:flex items-center p-0.5 rounded-lg bg-surface-sunken border border-subtle flex-shrink-0"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'table'}
            onClick={() => {
              setViewMode('table');
              if (soundEnabled) playCyberSound('click');
            }}
            className={`${SEG_BASE} ${viewMode === 'table' ? 'bg-surface-card text-primary shadow-xs' : 'text-muted hover:text-primary'}`}
          >
            Table
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'timeline'}
            onClick={() => {
              setViewMode('timeline');
              if (selectedCategory !== 'all') setSelectedCategory('all');
              if (soundEnabled) playCyberSound('click');
            }}
            className={`${SEG_BASE} ${viewMode === 'timeline' ? 'bg-surface-card text-primary shadow-xs' : 'text-muted hover:text-primary'}`}
          >
            Kill-chain timeline
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'matrix'}
            onClick={() => {
              setViewMode('matrix');
              if (soundEnabled) playCyberSound('click');
            }}
            className={`${SEG_BASE} ${viewMode === 'matrix' ? 'bg-surface-card text-primary shadow-xs' : 'text-muted hover:text-primary'}`}
          >
            Cross-host matrix
          </button>
        </div>

        {/* Filters disclosure: mobile only */}
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="vault-mobile-filters"
          onClick={() => setFiltersOpen((o) => !o)}
          className="sm:hidden flex items-center gap-1.5 px-3 h-11 rounded-lg border border-subtle bg-surface-card text-sm font-medium text-secondary active:scale-[0.97] cursor-pointer flex-shrink-0"
        >
          <Filter className="w-4 h-4" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="font-mono tabular-nums text-xs text-accent">{activeFilterCount}</span>
          )}
        </button>
      </div>

      {/* Row 2: category chips (desktop) + target and platform filters */}
      <div className="flex flex-wrap items-center gap-2">
        <ScrollFade
          role="group"
          aria-label="Filter by category"
          className="hidden sm:flex items-center gap-1 min-w-0 shrink"
        >
          {EVIDENCE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              aria-pressed={selectedCategory === cat}
              className={`px-2.5 h-8 rounded-md text-xs font-medium transition-[transform,background-color,color] whitespace-nowrap active:scale-[0.97] cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-accent text-on-accent'
                  : 'text-muted hover:text-primary hover:bg-surface-hover'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </ScrollFade>

        <CyberSelect
          value={selectedTargetId}
          onChange={setSelectedTargetId}
          options={targetOptions}
          searchable
          searchPlaceholder="Find a target..."
          aria-label="Filter by target"
          variant="card"
          size="sm"
          className="w-full sm:w-52"
          soundEnabled={soundEnabled}
        />
        <CyberSelect
          value={selectedPlatform}
          onChange={setSelectedPlatform}
          options={platformOptions}
          aria-label="Filter by platform"
          variant="card"
          size="sm"
          className="w-full sm:w-40"
          soundEnabled={soundEnabled}
        />
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 px-2 h-8 max-sm:h-11 rounded-md text-xs font-medium text-muted hover:text-primary hover:bg-surface-hover cursor-pointer active:scale-[0.97]"
          >
            <X className="w-3.5 h-3.5" />
            Clear filters
          </button>
        )}
      </div>

      {/* Mobile filter panel (category + view) */}
      {filtersOpen && (
        <div id="vault-mobile-filters" className="sm:hidden rounded-xl border border-subtle bg-surface-card p-3 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {EVIDENCE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                aria-pressed={selectedCategory === cat}
                className={`px-3 h-11 rounded-lg text-sm font-medium cursor-pointer active:scale-[0.97] ${
                  selectedCategory === cat ? 'bg-accent text-on-accent' : 'bg-surface-sunken text-secondary'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`flex-1 h-11 rounded-lg text-sm font-medium cursor-pointer ${viewMode === 'table' ? 'bg-accent text-on-accent' : 'bg-surface-sunken text-secondary'}`}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('timeline');
                if (selectedCategory !== 'all') setSelectedCategory('all');
              }}
              aria-pressed={viewMode === 'timeline'}
              className={`flex-1 h-11 rounded-lg text-sm font-medium cursor-pointer ${viewMode === 'timeline' ? 'bg-accent text-on-accent' : 'bg-surface-sunken text-secondary'}`}
            >
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              aria-pressed={viewMode === 'matrix'}
              className={`flex-1 h-11 rounded-lg text-sm font-medium cursor-pointer ${viewMode === 'matrix' ? 'bg-accent text-on-accent' : 'bg-surface-sunken text-secondary'}`}
            >
              Matrix
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
