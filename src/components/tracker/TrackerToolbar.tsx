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

const TOOLBAR_BTN =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-subtle bg-surface-card text-xs font-medium text-secondary hover:bg-surface-hover hover:text-primary transition-colors active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap';
const SEGMENT_WRAP =
  'inline-flex items-center gap-0.5 rounded-lg border border-subtle bg-surface-sunken p-0.5 flex-shrink-0';
const VIEW_BTN =
  'inline-flex items-center justify-center rounded-md transition-colors cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const VIEW_BTN_ON = 'bg-surface-card text-accent shadow-xs';
const VIEW_BTN_OFF = 'text-tertiary hover:text-primary';

const MOBILE_VIEWS = [
  { mode: 'kanban', label: 'Kanban', Icon: Kanban },
  { mode: 'table', label: 'Table', Icon: Table },
  { mode: 'grid', label: 'Cards', Icon: LayoutGrid },
  { mode: 'graph', label: 'Graph', Icon: Radio },
] as const;

const STATUS_PILL_OPTIONS: { value: HtbTargetStatus; label: string }[] = [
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
    <span className="font-mono tabular-nums text-xs text-muted whitespace-nowrap px-1" aria-live="polite">
      {hiddenByFilters ? `${filteredCount} of ${totalCount}` : ''}
    </span>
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
              className="w-full h-11 pl-9 pr-9 bg-surface-card border border-subtle rounded-lg text-sm font-sans text-primary placeholder:text-tertiary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 transition-colors"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => setFilters({ searchQuery: '' })}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-tertiary hover:text-primary cursor-pointer transition-colors"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={openFilters}
            aria-haspopup="dialog"
            aria-expanded={filterDrawerOpen}
            aria-busy={filterDrawerLoading}
            className={`${TOOLBAR_BTN} ${FILTER_BTN_PRESSED} h-11 px-3.5 ${
              activeFilterCount > 0 ? 'border-accent text-accent' : ''
            }`}
            title="Open filters"
            aria-label={activeFilterCount > 0 ? `Filters ${activeFilterCount} active` : 'Filters'}
          >
            <SlidersHorizontal className={`w-4 h-4 ${filterDrawerLoading ? 'animate-pulse' : ''}`} />
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="font-mono text-xs tabular-nums">{activeFilterCount}</span>}
          </button>
          <button
            type="button"
            onClick={onOpenMultiImport}
            className={`${TOOLBAR_BTN} h-11 px-2.5`}
            title="Bulk import scan records"
            aria-label="Bulk import scan records"
          >
            <Upload className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <TrackPicker
            tracks={PRACTICE_TRACKS}
            progress={trackProgress}
            selectedTrackIds={activeTrackIds}
            onSelect={selectTrack}
            onOpenMulti={openTrackDrawer}
            buttonClassName={`${TOOLBAR_BTN} h-11 px-3 w-full justify-start`}
            className="flex-1 min-w-0"
          />
          <div role="group" aria-label="View mode" data-tour="tracker-views" className={SEGMENT_WRAP}>
            {MOBILE_VIEWS.map(({ mode, label, Icon }) => {
              const on = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  data-testid={`view-${mode}-mobile`}
                  aria-label={`${label} View`}
                  aria-pressed={on}
                  onClick={() => setViewMode(mode)}
                  className={`${VIEW_BTN} h-11 gap-1.5 text-xs font-medium ${on ? 'px-2.5' : 'w-11'} ${on ? VIEW_BTN_ON : VIEW_BTN_OFF}`}
                  title={`${label} View`}
                >
                  <Icon className="w-4 h-4" />
                  {on && <span>{label}</span>}
                </button>
              );
            })}
          </div>
        </div>
        {hiddenByFilters && countLabel}
      </div>

      {/* DESKTOP (>= md) */}
      <div className="hidden md:flex flex-wrap items-center gap-2">
        <div className="relative h-8 w-52 2xl:w-64 flex-shrink-0 group">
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
            placeholder="Search targets, IP"
            className="w-full h-8 pl-8 pr-9 bg-surface-card border border-subtle rounded-lg text-xs font-sans text-primary placeholder:text-tertiary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/30 transition-colors"
          />
          {filters.searchQuery ? (
            <button
              type="button"
              onClick={() => setFilters({ searchQuery: '' })}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded text-tertiary hover:text-primary cursor-pointer transition-colors"
              title="Clear search (Esc)"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none px-1.5 h-5 inline-flex items-center text-xs font-mono text-tertiary bg-surface-sunken border border-subtle rounded">
              /
            </kbd>
          )}
        </div>

        <div role="group" aria-label="Target status" className={SEGMENT_WRAP}>
          {STATUS_PILL_OPTIONS.map((st) => {
            const active = (filters.selectedStatus || 'ALL') === st.value;
            return (
              <button
                key={st.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilters({ selectedStatus: st.value });
                  if (soundEnabled) playCyberSound('toggle');
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer active:scale-[0.97] ${
                  active ? 'bg-surface-card text-primary shadow-xs' : 'text-muted hover:text-primary'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <div className="contents">
          <TrackPicker
            tracks={PRACTICE_TRACKS}
            progress={trackProgress}
            selectedTrackIds={activeTrackIds}
            onSelect={selectTrack}
            onOpenMulti={openTrackDrawer}
            buttonClassName={`${TOOLBAR_BTN} h-8 px-2.5 max-w-[16rem]`}
            className="ml-auto"
          />

          <button
            type="button"
            onClick={openFilters}
            aria-haspopup="dialog"
            aria-expanded={filterDrawerOpen}
            aria-busy={filterDrawerLoading}
            className={`${TOOLBAR_BTN} ${FILTER_BTN_PRESSED} h-8 px-2.5 ${
              activeFilterCount > 0 ? 'border-accent text-accent' : ''
            }`}
            title="Open filters"
            aria-label={activeFilterCount > 0 ? `Filters ${activeFilterCount} active` : 'Filters'}
          >
            <SlidersHorizontal className={`w-3.5 h-3.5 ${filterDrawerLoading ? 'animate-pulse' : ''}`} />
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="font-mono text-xs tabular-nums">{activeFilterCount}</span>}
          </button>

          <div className="h-8 flex items-center gap-1 pl-2 rounded-lg border border-subtle bg-surface-card text-xs">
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
              triggerClassName="h-7 py-0 px-1.5 border-none bg-transparent hover:bg-transparent text-secondary text-xs font-medium"
              soundEnabled={soundEnabled}
            />
          </div>

          {hiddenByFilters && countLabel}

          <OverflowMenu
            label="Import"
            items={importItems}
            align="right"
            triggerClassName={`${TOOLBAR_BTN} h-8 px-2.5`}
            triggerContent={
              <>
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">Import</span>
                <ChevronDown className="w-3 h-3 text-tertiary" aria-hidden="true" />
              </>
            }
          />

          <button
            type="button"
            onClick={onExportCsv}
            className={`${TOOLBAR_BTN} h-8 px-2.5`}
            title={`Export ${hiddenByFilters ? 'filtered ' : ''}machines to CSV`}
            aria-label={hiddenByFilters ? 'Export CSV (filtered machines)' : 'Export CSV'}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden 2xl:inline">Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNewMachineModalOpen(true);
              if (soundEnabled) playCyberSound('click');
            }}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent text-xs font-medium whitespace-nowrap transition-interactive active:scale-[0.97] cursor-pointer"
            title="Add target"
            aria-label="Add target"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden 2xl:inline">Add target</span>
          </button>

          {focusMode && (
            <div role="group" aria-label="View mode" className={SEGMENT_WRAP}>
              {MOBILE_VIEWS.map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`view-${mode}`}
                  aria-label={`${label} View`}
                  aria-pressed={viewMode === mode}
                  onClick={() => setViewMode(mode as typeof viewMode)}
                  className={`${VIEW_BTN} w-7 h-7 ${viewMode === mode ? VIEW_BTN_ON : VIEW_BTN_OFF}`}
                  title={`${label} View`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active filter pills */}
      {(hasOtherFilters || nextMachine) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeFilterPills.map((pill) => (
            <span
              key={pill.id}
              className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md text-xs font-medium bg-surface-sunken border border-subtle text-secondary"
            >
              <span className="truncate max-w-[200px]">{pill.label}</span>
              <button
                type="button"
                onClick={() => {
                  pill.onRemove();
                  if (soundEnabled) playCyberSound('click');
                }}
                className="inline-flex items-center justify-center w-6 h-6 -m-1 rounded text-tertiary hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer [@media(pointer:coarse)]:w-8 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:m-0"
                title={`Remove ${pill.label}`}
                aria-label={`Remove filter ${pill.label}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {hasOtherFilters && (
            <button
              type="button"
              onClick={() => {
                resetFilters();
                if (soundEnabled) playCyberSound('toggle');
              }}
              className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-xs font-medium text-muted hover:text-primary hover:bg-surface-hover transition-colors active:scale-[0.97] cursor-pointer"
              title="Reset all filters"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear all</span>
            </button>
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
