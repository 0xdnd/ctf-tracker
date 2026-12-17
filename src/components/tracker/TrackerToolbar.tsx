import React, { useMemo, useCallback } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  Download,
  Kanban,
  LayoutGrid,
  Plus,
  Radio,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Table,
  Upload,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore, type HtbTargetStatus, type SortOption } from '../../store/useCtfStore';
import { playCyberSound } from '../../utils/helpers';
import { getActiveTrackIds } from '../../utils/machineFilter';
import type { TrackProgressLookup } from '../../utils/trackProgress';
import { resolveSortMode } from '../../utils/trackerSort';
import { AVAILABILITY_LABELS } from '../../utils/availabilityFilter';
import { PRACTICE_TRACKS, TRACK_BY_ID } from '../../data/tracksData';
import { CyberButton } from '../common/CyberButton';
import { IconButton } from '../common/IconButton';
import { CompactIconButton } from '../common/CompactIconButton';
import { SegmentedControl, type SegmentedOption } from '../common/SegmentedControl';
import { FilterChip } from '../common/FilterChip';
import { CyberSelect, type CyberSelectOption } from '../common/CyberSelect';
import { OverflowMenu, type OverflowItem } from '../common/OverflowMenu';
import { TrackPicker } from './TrackPicker';

const FILTER_BTN_PRESSED = 'aria-expanded:bg-surface-hover aria-expanded:text-primary';

const SORT_OPTIONS: CyberSelectOption[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'default', label: 'Randomized' },
  { value: 'difficulty', label: 'Difficulty (Easy → Hard)' },
  { value: 'name', label: 'Target Name (A-Z)' },
  { value: 'ip', label: 'IP Address' },
  { value: 'recent', label: 'Recently Solved' },
];

const TOOLBAR_TRIGGER_BTN =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-subtle bg-surface-card text-[13px] font-medium text-secondary hover:bg-surface-hover hover:border-strong hover:text-primary active:bg-surface-active transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base whitespace-nowrap btn-secondary-surface [@media(pointer:coarse)]:min-h-11';

type ViewMode = 'kanban' | 'table' | 'grid' | 'graph';

const MOBILE_VIEWS = [
  { mode: 'kanban', label: 'Kanban', Icon: Kanban },
  { mode: 'table', label: 'Table', Icon: Table },
  { mode: 'grid', label: 'Cards', Icon: LayoutGrid },
  { mode: 'graph', label: 'Graph', Icon: Radio },
] as const;

const STATUS_PILL_OPTIONS: readonly SegmentedOption<HtbTargetStatus>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'UNCOMPLETED', label: 'Unsolved' },
  { value: 'FOOTHOLD', label: 'Foothold' },
  { value: 'COMPLETED', label: 'Pwned' },
];

export interface TrackerToolbarProps {
  viewMode: 'kanban' | 'table' | 'grid' | 'graph';
  trackProgress: TrackProgressLookup;
  filterDrawerOpen: boolean;
  filterDrawerLoading: boolean;
  openFilters: () => void;
  hiddenByFilters: boolean;
  filteredCount: number;
  totalCount: number;
  importItems: OverflowItem[];
  onExportCsv: () => void;
  onOpenMultiImport: () => void;
}

export const TrackerToolbar: React.FC<TrackerToolbarProps> = ({
  viewMode,
  trackProgress,
  filterDrawerOpen,
  filterDrawerLoading,
  openFilters,
  hiddenByFilters,
  filteredCount,
  totalCount,
  importItems,
  onExportCsv,
  onOpenMultiImport,
}) => {
  const {
    filters,
    setFilters,
    resetFilters,
    setViewMode,
    setSelectedMachineId,
    soundEnabled,
    setFilterDrawerOpen,
    setNewMachineModalOpen,
    focusMode,
  } = useCtfStore(
    useShallow((s) => ({
      filters: s.filters,
      setFilters: s.setFilters,
      resetFilters: s.resetFilters,
      setViewMode: s.setViewMode,
      setSelectedMachineId: s.setSelectedMachineId,
      soundEnabled: s.soundEnabled,
      setFilterDrawerOpen: s.setFilterDrawerOpen,
      setNewMachineModalOpen: s.setNewMachineModalOpen,
      focusMode: s.focusMode,
    })),
  );

  const followsTrack = resolveSortMode(filters) === 'track';
  const sortOptions = useMemo(
    () =>
      SORT_OPTIONS.filter(
        (o) => !(followsTrack && o.value === 'default' && (filters.sortBy || 'default') !== 'default'),
      ).map((o) =>
        (o.value === 'default' || o.value === 'recommended') && followsTrack ? { ...o, label: 'Track order' } : o,
      ),
    [followsTrack, filters.sortBy],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.searchQuery) count++;
    if (filters.selectedPlatform !== 'ALL') count++;
    if (filters.selectedDifficulty !== 'ALL') count++;
    if (filters.selectedOs && filters.selectedOs !== 'ALL') count++;
    if (filters.selectedAvailability && filters.selectedAvailability !== 'ALL') count++;
    if (filters.selectedCert !== 'ALL') count++;
    if (filters.selectedStatus && filters.selectedStatus !== 'ALL') count++;
    if (filters.selectedLanguage && filters.selectedLanguage !== 'ALL') count++;
    if (filters.selectedAreaOfInterest && filters.selectedAreaOfInterest !== 'ALL') count++;
    if (filters.selectedTechnique && filters.selectedTechnique !== 'ALL') count++;
    if (filters.selectedVulnCategory && filters.selectedVulnCategory !== 'ALL') count++;
    if (filters.excludeActiveDirectory) count++;
    if (filters.selectedTags.length > 0) count += filters.selectedTags.length;
    return count;
  }, [filters]);

  const dueFilterOn = /(^|\s)review:due(\s|$)/i.test(filters.searchQuery);
  const toggleDueFilter = useCallback(() => {
    const rest = filters.searchQuery
      .replace(/(^|\s)review:due(?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    setFilters({ searchQuery: dueFilterOn ? rest : `${rest} review:due`.trim() });
    if (soundEnabled) playCyberSound('click');
  }, [filters.searchQuery, dueFilterOn, setFilters, soundEnabled]);

  const activeFilterPills = useMemo(() => {
    const pills: { id: string; label: string; onRemove: () => void }[] = [];
    if (filters.searchQuery) {
      pills.push({ id: 'search', label: `Search: "${filters.searchQuery}"`, onRemove: () => setFilters({ searchQuery: '' }) });
    }
    if (filters.selectedPlatform !== 'ALL') {
      pills.push({ id: 'platform', label: `Platform: ${filters.selectedPlatform}`, onRemove: () => setFilters({ selectedPlatform: 'ALL' }) });
    }
    if (filters.selectedDifficulty !== 'ALL') {
      pills.push({ id: 'diff', label: `Diff: ${filters.selectedDifficulty}`, onRemove: () => setFilters({ selectedDifficulty: 'ALL' }) });
    }
    if (filters.selectedOs && filters.selectedOs !== 'ALL') {
      pills.push({ id: 'os', label: `OS: ${filters.selectedOs}`, onRemove: () => setFilters({ selectedOs: 'ALL' }) });
    }
    if (filters.selectedAvailability && filters.selectedAvailability !== 'ALL') {
      pills.push({
        id: 'availability',
        label: `Availability: ${AVAILABILITY_LABELS[filters.selectedAvailability]}`,
        onRemove: () => setFilters({ selectedAvailability: 'ALL' }),
      });
    }
    if (filters.selectedCert !== 'ALL') {
      pills.push({ id: 'cert', label: `Cert: ${filters.selectedCert}`, onRemove: () => setFilters({ selectedCert: 'ALL' }) });
    }
    if (filters.selectedStatus && filters.selectedStatus !== 'ALL') {
      const statusLabels: Record<string, string> = { UNCOMPLETED: 'Unsolved', FOOTHOLD: 'Foothold', COMPLETED: 'Pwned' };
      pills.push({
        id: 'status',
        label: `Status: ${statusLabels[filters.selectedStatus] || filters.selectedStatus}`,
        onRemove: () => setFilters({ selectedStatus: 'ALL' }),
      });
    }
    if (filters.selectedLanguage && filters.selectedLanguage !== 'ALL') {
      pills.push({ id: 'lang', label: `Lang: ${filters.selectedLanguage}`, onRemove: () => setFilters({ selectedLanguage: 'ALL' }) });
    }
    if (filters.selectedAreaOfInterest && filters.selectedAreaOfInterest !== 'ALL') {
      pills.push({ id: 'area', label: `Area: ${filters.selectedAreaOfInterest}`, onRemove: () => setFilters({ selectedAreaOfInterest: 'ALL' }) });
    }
    if (filters.selectedTechnique && filters.selectedTechnique !== 'ALL') {
      pills.push({ id: 'tech', label: `Tech: ${filters.selectedTechnique}`, onRemove: () => setFilters({ selectedTechnique: 'ALL' }) });
    }
    if (filters.selectedVulnCategory && filters.selectedVulnCategory !== 'ALL') {
      pills.push({
        id: 'vuln',
        label: `Category: ${filters.selectedVulnCategory}`,
        onRemove: () => setFilters({ selectedVulnCategory: 'ALL', selectedCategory: 'ALL' }),
      });
    }
    if (filters.excludeActiveDirectory) {
      pills.push({ id: 'ad', label: 'No AD Labs', onRemove: () => setFilters({ excludeActiveDirectory: false }) });
    }
    filters.selectedTags.forEach((t) => {
      pills.push({
        id: `tag-${t}`,
        label: `#${t}`,
        onRemove: () => setFilters({ selectedTags: filters.selectedTags.filter((x) => x !== t) }),
      });
    });
    if (dueFilterOn) {
      pills.push({ id: 'due-filter', label: 'Due for review', onRemove: toggleDueFilter });
    }
    return pills;
  }, [filters, setFilters, dueFilterOn, toggleDueFilter]);

  const activeTrackIds = getActiveTrackIds(filters);
  const activeTrack = activeTrackIds.length === 1 ? TRACK_BY_ID.get(activeTrackIds[0]) : undefined;
  const activeTrackProgress = activeTrack ? trackProgress.get(activeTrack.id) : undefined;
  const nextMachine = activeTrack ? activeTrackProgress?.next ?? null : null;
  const hasOtherFilters = activeFilterPills.length > 0;

  const selectTrack = (trackId: string | null) => {
    setFilters(
      trackId ? { selectedTrack: trackId, selectedTracks: [trackId] } : { selectedTrack: 'ALL', selectedTracks: [] },
    );
    if (soundEnabled) playCyberSound('toggle');
  };
  const openTrackDrawer = () => {
    setFilterDrawerOpen(true);
    if (soundEnabled) playCyberSound('click');
  };

  const countLabel = (
    <span
      className={`items-center rounded-md border border-subtle bg-surface-sunken px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted whitespace-nowrap ${
        hiddenByFilters ? 'inline-flex' : 'hidden xl:inline-flex'
      }`}
      aria-live="polite"
    >
      {hiddenByFilters ? `${filteredCount} of ${totalCount}` : totalCount}
    </span>
  );

  const mobileViewOptions = useMemo<SegmentedOption<ViewMode>[]>(
    () =>
      MOBILE_VIEWS.map(({ mode, label, Icon }) => ({
        value: mode,
        label: viewMode === mode ? label : '',
        icon: <Icon className="w-4 h-4" />,
        ariaLabel: `${label} View`,
        title: `${label} View`,
        testId: `view-${mode}-mobile`,
      })),
    [viewMode],
  );

  const desktopViewOptions = useMemo<SegmentedOption<ViewMode>[]>(
    () =>
      MOBILE_VIEWS.map(({ mode, label, Icon }) => ({
        value: mode,
        label: '',
        icon: <Icon className="w-3.5 h-3.5" />,
        ariaLabel: `${label} View`,
        title: `${label} View`,
        testId: `view-${mode}`,
      })),
    [],
  );

  return (
    <div className="relative z-30 space-y-2">
      {/* MOBILE (< md) */}
      <div className="md:hidden space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-[7.5rem] group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-tertiary group-focus-within:text-accent transition-colors pointer-events-none" />
            <input
              type="text"
              id="tracker-search-input-mobile"
              name="tracker-search-input-mobile"
              aria-label="Search machines"
              value={filters.searchQuery}
              onChange={(e) => setFilters({ searchQuery: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setFilters({ searchQuery: '' });
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="Search targets or IP"
              className="control-input h-11 pl-9 pr-9 text-sm"
            />
            {filters.searchQuery && (
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => setFilters({ searchQuery: '' })}
                className="absolute right-1 top-1/2 -translate-y-1/2 text-tertiary hover:text-primary"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </IconButton>
            )}
          </div>

          <CyberButton
            variant="secondary"
            size="md"
            soundEnabled={soundEnabled}
            onClick={openFilters}
            aria-haspopup="dialog"
            aria-expanded={filterDrawerOpen}
            aria-busy={filterDrawerLoading}
            iconLeft={<SlidersHorizontal className={`w-4 h-4 ${filterDrawerLoading ? 'animate-pulse' : ''}`} />}
            className={`${FILTER_BTN_PRESSED} h-11 px-3.5 ${
              activeFilterCount > 0 ? '!border-accent !text-accent' : ''
            }`}
            title="Open filters"
            aria-label={activeFilterCount > 0 ? `Filters ${activeFilterCount} active` : 'Filters'}
          >
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="ml-1 font-mono text-xs tabular-nums">{activeFilterCount}</span>}
          </CyberButton>
          <IconButton
            variant="surface"
            size="lg"
            onClick={onOpenMultiImport}
            className="h-11 w-11"
            title="Bulk import scan records"
            aria-label="Bulk import scan records"
          >
            <Upload className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="flex items-center gap-2">
          <TrackPicker
            tracks={PRACTICE_TRACKS}
            progress={trackProgress}
            selectedTrackIds={activeTrackIds}
            onSelect={selectTrack}
            onOpenMulti={openTrackDrawer}
            buttonClassName={`${TOOLBAR_TRIGGER_BTN} h-11 px-3 w-full justify-start`}
            className="flex-1 min-w-0"
          />
          <div data-tour="tracker-views" className="shrink-0">
            <SegmentedControl
              options={mobileViewOptions}
              value={viewMode}
              onChange={(m) => setViewMode(m)}
              ariaLabel="View mode"
              mode="group"
              size="md"
              itemClassName="min-h-10 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
            />
          </div>
        </div>
        {hiddenByFilters && countLabel}
      </div>

      {/* DESKTOP (>= md) */}
      <div className="hidden md:flex flex-wrap items-center gap-1.5">
        <div className="relative h-8 w-36 xl:w-40 2xl:w-64 flex-shrink-0 group">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-tertiary group-focus-within:text-accent transition-colors pointer-events-none" />
          <input
            type="text"
            id="tracker-search-input"
            name="tracker-search-input"
            aria-label="Search machines"
            value={filters.searchQuery}
            onChange={(e) => setFilters({ searchQuery: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setFilters({ searchQuery: '' });
                (e.target as HTMLInputElement).blur();
              }
            }}
            placeholder="Search…"
            className="control-input h-8 pl-8 pr-9"
          />
          {filters.searchQuery ? (
            <CompactIconButton
              tone="muted"
              onClick={() => setFilters({ searchQuery: '' })}
              className="absolute right-1 top-1/2 -translate-y-1/2"
              title="Clear search (Esc)"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </CompactIconButton>
          ) : (
            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none px-1.5 h-5 inline-flex items-center text-xs font-mono text-tertiary bg-surface-sunken border border-subtle rounded">
              /
            </kbd>
          )}
        </div>

        <SegmentedControl
          options={STATUS_PILL_OPTIONS}
          value={filters.selectedStatus || 'ALL'}
          onChange={(st) => {
            setFilters({ selectedStatus: st });
            if (soundEnabled) playCyberSound('toggle');
          }}
          ariaLabel="Target status"
          mode="group"
          size="md"
        />

        <div className="contents">
          <TrackPicker
            tracks={PRACTICE_TRACKS}
            progress={trackProgress}
            selectedTrackIds={activeTrackIds}
            onSelect={selectTrack}
            onOpenMulti={openTrackDrawer}
            buttonClassName={`${TOOLBAR_TRIGGER_BTN} h-8 px-2 max-w-[14rem]`}
            className="ml-auto"
          />

          <CyberButton
            variant="secondary"
            size="md"
            soundEnabled={soundEnabled}
            onClick={openFilters}
            aria-haspopup="dialog"
            aria-expanded={filterDrawerOpen}
            aria-busy={filterDrawerLoading}
            iconLeft={<SlidersHorizontal className={`w-3.5 h-3.5 ${filterDrawerLoading ? 'animate-pulse' : ''}`} />}
            className={`${FILTER_BTN_PRESSED} px-2 2xl:px-2.5 ${
              activeFilterCount > 0 ? '!border-accent !text-accent' : ''
            }`}
            title="Open filters"
            aria-label={activeFilterCount > 0 ? `Filters ${activeFilterCount} active` : 'Filters'}
          >
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="ml-1 font-mono text-xs tabular-nums">{activeFilterCount}</span>}
          </CyberButton>

          <div className="min-h-8 sm:h-8 [@media(pointer:coarse)]:h-auto [@media(pointer:coarse)]:min-h-11 flex items-center gap-1 pl-2 rounded-md border border-subtle bg-surface-card text-xs shadow-xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-tertiary flex-shrink-0" />
            <CyberSelect
              id="tracker-sort-select"
              name="tracker-sort-select"
              aria-label={`Sort targets - ${sortOptions.find((o) => o.value === (filters.sortBy || 'default'))?.label || 'Default Order'}`}
              value={filters.sortBy || 'default'}
              onChange={(val) => setFilters({ sortBy: val as SortOption })}
              options={sortOptions}
              variant="transparent"
              size="xs"
              triggerClassName="tap-target-sm sm:h-7 py-0 px-1.5 border-none bg-transparent hover:bg-transparent text-secondary text-xs font-medium [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-h-11"
              soundEnabled={soundEnabled}
            />
          </div>

          {countLabel}

          <OverflowMenu
            label="Import"
            items={importItems}
            align="right"
            triggerClassName={`${TOOLBAR_TRIGGER_BTN} h-8 px-2 2xl:px-2.5`}
            triggerContent={
              <>
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">Import</span>
                <ChevronDown className="w-3 h-3 text-tertiary" aria-hidden="true" />
              </>
            }
          />

          <CyberButton
            variant="secondary"
            size="md"
            soundEnabled={soundEnabled}
            onClick={onExportCsv}
            iconLeft={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
            className="px-2 2xl:px-2.5 gap-0 2xl:gap-1.5"
            title={`Export ${hiddenByFilters ? 'filtered ' : ''}machines to CSV`}
            aria-label={hiddenByFilters ? 'Export CSV (filtered machines)' : 'Export CSV'}
          >
            <span className="hidden 2xl:inline">Export CSV</span>
          </CyberButton>

          <CyberButton
            variant="primary"
            size="md"
            soundEnabled={soundEnabled}
            onClick={() => setNewMachineModalOpen(true)}
            iconLeft={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
            className="px-2 2xl:px-2.5 gap-0 2xl:gap-1.5"
            title="Add target"
            aria-label="Add target"
          >
            <span className="hidden 2xl:inline">Add target</span>
          </CyberButton>

          {focusMode && (
            <SegmentedControl
              options={desktopViewOptions}
              value={viewMode}
              onChange={(m) => setViewMode(m)}
              ariaLabel="View mode"
              mode="group"
              size="md"
              itemClassName="w-7 px-0"
            />
          )}
        </div>
      </div>

      {/* Active filter pills */}
      {(hasOtherFilters || nextMachine) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeFilterPills.map((pill) => (
            <FilterChip
              key={pill.id}
              label={<span className="truncate max-w-[200px] block">{pill.label}</span>}
              removeLabel={`Remove filter ${pill.label}`}
              onRemove={() => {
                pill.onRemove();
                if (soundEnabled) playCyberSound('click');
              }}
            />
          ))}
          {hasOtherFilters && (
            <CyberButton
              variant="ghost"
              size="xs"
              soundType="toggle"
              soundEnabled={soundEnabled}
              onClick={resetFilters}
              iconLeft={<RotateCcw className="w-3 h-3" />}
              title="Reset all filters"
            >
              Clear all
            </CyberButton>
          )}
          {nextMachine && (
            <button
              type="button"
              onClick={() => setSelectedMachineId(nextMachine.id)}
              className="inline-flex items-center gap-1 min-h-6 px-1 rounded-md text-xs text-muted hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(pointer:coarse)]:min-h-11"
            >
              <span className="truncate max-w-[16rem]">Next: {nextMachine.name}</span>
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
