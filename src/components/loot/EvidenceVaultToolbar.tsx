import React, { useState } from 'react';
import { Filter, Search, X } from 'lucide-react';
import { ScrollFade } from '../common/ScrollFade';
import { CyberSelect, type CyberSelectOption } from '../common/CyberSelect';
import { CyberButton } from '../common/CyberButton';
import { CompactIconButton } from '../common/CompactIconButton';
import { SegmentedControl } from '../common/SegmentedControl';
import { FilterChip } from '../common/FilterChip';
import { playCyberSound } from '../../utils/helpers';
import { CATEGORY_LABELS, EVIDENCE_CATEGORIES, type EvidenceCategory } from './evidenceVaultModel';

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

  const handleViewChange = (next: 'table' | 'timeline' | 'matrix') => {
    setViewMode(next);
    if (next === 'timeline' && selectedCategory !== 'all') setSelectedCategory('all');
    if (soundEnabled) playCyberSound('click');
  };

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
            className="control-input !h-9 pl-9 pr-9 !bg-surface-card text-sm"
          />
          {searchQuery && (
            <CompactIconButton
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2"
            >
              <X className="w-3.5 h-3.5" />
            </CompactIconButton>
          )}
        </div>

        {/* View toggle: table vs kill-chain timeline vs matrix */}
        <SegmentedControl
          ariaLabel="Evidence view"
          mode="group"
          size="md"
          value={viewMode}
          onChange={handleViewChange}
          className="hidden sm:inline-flex"
          options={[
            { value: 'table', label: 'Table' },
            { value: 'timeline', label: 'Kill-chain timeline' },
            { value: 'matrix', label: 'Cross-host matrix' },
          ]}
        />

        {/* Filters disclosure: mobile only */}
        <CyberButton
          variant="secondary"
          size="md"
          aria-expanded={filtersOpen}
          aria-controls="vault-mobile-filters"
          onClick={() => setFiltersOpen((o) => !o)}
          className="sm:hidden h-11"
          iconLeft={<Filter className="w-4 h-4" />}
        >
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="ml-1 font-mono tabular-nums text-xs text-accent">{activeFilterCount}</span>
          )}
        </CyberButton>
      </div>

      {/* Row 2: category chips (desktop) + target and platform filters */}
      <div className="flex flex-wrap items-center gap-2">
        <ScrollFade
          role="group"
          aria-label="Filter by category"
          className="hidden sm:flex items-center gap-1.5 min-w-0 shrink py-0.5"
        >
          {EVIDENCE_CATEGORIES.map((cat) => (
            <FilterChip
              key={cat}
              label={CATEGORY_LABELS[cat]}
              selected={selectedCategory === cat}
              onToggle={() => setSelectedCategory(cat)}
            />
          ))}
        </ScrollFade>

        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center">
          <CyberSelect
            value={selectedTargetId}
            onChange={setSelectedTargetId}
            options={targetOptions}
            searchable
            searchPlaceholder="Find a target..."
            aria-label="Filter by target"
            variant="card"
            size="sm"
            className="w-full min-w-0 sm:w-52"
            soundEnabled={soundEnabled}
          />
          <CyberSelect
            value={selectedPlatform}
            onChange={setSelectedPlatform}
            options={platformOptions}
            aria-label="Filter by platform"
            variant="card"
            size="sm"
            className="w-full min-w-0 sm:w-40"
            soundEnabled={soundEnabled}
          />
        </div>
        {activeFilterCount > 0 && (
          <CyberButton
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            iconLeft={<X className="w-3.5 h-3.5" />}
          >
            Clear filters
          </CyberButton>
        )}
      </div>

      {/* Mobile filter panel (category + view) */}
      {filtersOpen && (
        <div id="vault-mobile-filters" className="popover-enter sm:hidden rounded-xl border border-subtle bg-surface-card p-3 space-y-3 dashboard-float">
          <div className="flex flex-wrap gap-1.5">
            {EVIDENCE_CATEGORIES.map((cat) => (
              <FilterChip
                key={cat}
                label={CATEGORY_LABELS[cat]}
                selected={selectedCategory === cat}
                onToggle={() => setSelectedCategory(cat)}
              />
            ))}
          </div>
          <SegmentedControl
            ariaLabel="Evidence view"
            mode="group"
            size="md"
            fullWidth
            value={viewMode}
            onChange={handleViewChange}
            options={[
              { value: 'table', label: 'List' },
              { value: 'timeline', label: 'Timeline' },
              { value: 'matrix', label: 'Matrix' },
            ]}
          />
        </div>
      )}
    </div>
  );
};
