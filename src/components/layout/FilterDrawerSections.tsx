import React from 'react';
import { m, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Filter,
  Globe,
  Key,
  Layers,
  Search,
  Shield,
  ShieldAlert,
  Tag,
  Target,
  Terminal,
  X,
} from 'lucide-react';
import type { PracticeTrack } from '../../data/tracksData';
import type { FilterState } from '../../store/useCtfStore';
import { VULN_DOMAINS, type VulnCategoryDef, type VulnDomainId } from '../../utils/categoryUtils';
import { playCyberSound } from '../../utils/helpers';
import { CyberSelect, type CyberSelectOption } from '../common/CyberSelect';
import {
  AREA_OF_INTEREST_OPTIONS,
  LANGUAGE_OPTIONS,
  VULNERABILITY_OPTIONS,
} from './filterDrawerOptions';

export const FilterChip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({
  active,
  onClick,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`h-7 px-2.5 rounded-lg text-xs font-medium border transition-colors active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:h-11 ${
      active
        ? 'border-accent bg-accent-muted text-accent'
        : 'border-subtle bg-surface-card text-secondary hover:bg-surface-hover hover:text-primary'
    }`}
  >
    {children}
  </button>
);

export const AccordionSection: React.FC<{
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  sectionKey: string;
  isOpen: boolean;
  onToggle: (key: string) => void;
  badgeCount?: number;
  badgeContent?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, sectionKey, isOpen, onToggle, badgeCount, badgeContent, children }) => (
  <div className="border-t border-subtle pt-3">
    <button
      type="button"
      onClick={() => onToggle(sectionKey)}
      aria-expanded={isOpen}
      className="w-full flex items-center justify-between gap-2 py-1.5 text-left group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer [@media(pointer:coarse)]:min-h-11"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-primary font-sans">{title}</span>
          {badgeCount !== undefined && badgeCount > 0 && (
            <span className="text-xs px-1.5 h-5 inline-flex items-center rounded bg-accent-muted text-accent font-medium tabular-nums border border-accent/30">
              {badgeCount}
            </span>
          )}
          {badgeContent}
        </div>
        {subtitle && <div className="text-xs text-tertiary truncate font-sans mt-0.5">{subtitle}</div>}
      </div>
      <div className="text-tertiary group-hover:text-primary transition-colors">
        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </div>
    </button>
    <AnimatePresence initial={false}>
      {isOpen && (
        <m.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0, transition: { duration: 0.12, ease: 'easeOut' } }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="overflow-hidden"
        >
          <div className="pt-3 pb-1 space-y-3.5 font-sans text-xs">{children}</div>
        </m.div>
      )}
    </AnimatePresence>
  </div>
);

interface FilterTracksSectionProps {
  subtitle: string;
  isOpen: boolean;
  onToggle: (key: string) => void;
  activeTrackIds: string[];
  trackSearchTerm: string;
  onTrackSearchChange: (val: string) => void;
  displayedTracks: readonly PracticeTrack[];
  trackCounts: Record<string, number>;
  onToggleTrack: (trackId: string) => void;
  onSelectAllTracks: () => void;
  onClearTracks: () => void;
}

export const FilterTracksSection: React.FC<FilterTracksSectionProps> = ({
  subtitle,
  isOpen,
  onToggle,
  activeTrackIds,
  trackSearchTerm,
  onTrackSearchChange,
  displayedTracks,
  trackCounts,
  onToggleTrack,
  onSelectAllTracks,
  onClearTracks,
}) => (
  <AccordionSection
    title="Curated Practice Tracks"
    subtitle={subtitle}
    icon={<Target className="w-4 h-4 text-callout-danger-fg" />}
    sectionKey="tracks"
    isOpen={isOpen}
    onToggle={onToggle}
    badgeCount={activeTrackIds.length}
  >
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSelectAllTracks}
          className="flex-1 px-2.5 py-1.5 rounded-lg border border-subtle text-xs font-semibold text-muted hover:text-primary hover:border-strong transition-colors text-center"
        >
          Select All
        </button>
        <button
          type="button"
          onClick={onClearTracks}
          className="flex-1 px-2.5 py-1.5 rounded-lg border border-subtle text-xs font-semibold text-muted hover:text-primary hover:border-strong transition-colors text-center"
        >
          Clear Tracks
        </button>
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-tertiary" />
        <input
          type="text"
          placeholder="Search curated tracks..."
          value={trackSearchTerm}
          onChange={(e) => onTrackSearchChange(e.target.value)}
          className="w-full pl-8 pr-7 py-1.5 bg-surface-sunken border border-subtle rounded-lg text-xs text-secondary focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
        />
        {trackSearchTerm && (
          <button aria-label="Clear track search" onClick={() => onTrackSearchChange('')} className="absolute right-2 top-2">
            <X className="w-3.5 h-3.5 text-tertiary hover:text-muted" />
          </button>
        )}
      </div>

      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 border border-subtle rounded-xl p-1.5 bg-surface-sunken/50 custom-scrollbar">
        {displayedTracks.map((track) => {
          const isSelected = activeTrackIds.includes(track.id);
          const count = trackCounts[track.id] || 0;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => onToggleTrack(track.id)}
              className={`w-full px-3 py-2 rounded-lg border text-left flex items-center justify-between transition-colors ${
                isSelected
                  ? 'border-accent/50 bg-accent-muted text-accent font-semibold shadow-sm'
                  : 'border-transparent hover:bg-surface-sunken text-muted hover:text-primary'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="truncate text-xs">{track.name}</div>
                <div className="text-xs text-tertiary truncate font-normal">{track.description}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs px-1.5 py-0.5 rounded font-mono font-normal bg-surface-hover/60 text-muted">
                  {count}
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 text-accent" />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  </AccordionSection>
);

interface FilterDomainsSectionProps {
  subtitle: string;
  isOpen: boolean;
  onToggle: (key: string) => void;
  drawerDomain: VulnDomainId;
  onSelectDomain: (domain: VulnDomainId) => void;
  selectedVulnCategory: string | undefined;
  onSelectVulnCategory: (cat: string) => void;
  displayedCategories: readonly VulnCategoryDef[];
  categoryCounts: Record<string, number>;
}

export const FilterDomainsSection: React.FC<FilterDomainsSectionProps> = ({
  subtitle,
  isOpen,
  onToggle,
  drawerDomain,
  onSelectDomain,
  selectedVulnCategory,
  onSelectVulnCategory,
  displayedCategories,
  categoryCounts,
}) => (
  <AccordionSection
    title="Vulnerability Domains"
    subtitle={subtitle}
    icon={<ShieldAlert className="w-4 h-4 text-accent" />}
    sectionKey="domains"
    isOpen={isOpen}
    onToggle={onToggle}
    badgeCount={selectedVulnCategory && selectedVulnCategory !== 'ALL' ? 1 : 0}
  >
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {VULN_DOMAINS.map((domain) => {
          const isActive = drawerDomain === domain.id;
          const Icon =
            domain.id === 'web'
              ? Globe
              : domain.id === 'ad'
                ? Key
                : domain.id === 'system'
                  ? Terminal
                  : domain.id === 'advanced'
                    ? Shield
                    : Filter;
          return (
            <button
              key={domain.id}
              type="button"
              onClick={() => onSelectDomain(domain.id as VulnDomainId)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                isActive
                  ? 'bg-accent-muted border-accent text-accent shadow-sm'
                  : 'bg-surface-sunken border-subtle text-muted hover:border-strong'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {domain.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
        <button
          type="button"
          onClick={() => onSelectVulnCategory('ALL')}
          className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors text-left flex items-center justify-between ${
            !selectedVulnCategory || selectedVulnCategory === 'ALL'
              ? 'bg-accent-muted border-accent text-accent font-semibold'
              : 'border-subtle text-muted hover:text-primary'
          }`}
        >
          <span>All Categories</span>
          {(!selectedVulnCategory || selectedVulnCategory === 'ALL') && <Check className="w-3 h-3 text-accent" />}
        </button>
        {displayedCategories.map((cat) => {
          const isActive = selectedVulnCategory === cat.id;
          const count = categoryCounts[cat.id] || 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectVulnCategory(cat.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors text-left flex items-center justify-between ${
                isActive
                  ? 'bg-accent-muted border-accent text-accent font-semibold shadow-sm'
                  : 'border-subtle text-muted hover:text-primary'
              }`}
            >
              <span className="truncate pr-1">{cat.label}</span>
              <span className="text-xs font-mono opacity-70 shrink-0">({count})</span>
            </button>
          );
        })}
      </div>
    </div>
  </AccordionSection>
);

interface FilterSpecializedSectionProps {
  subtitle: string;
  isOpen: boolean;
  onToggle: (key: string) => void;
  filters: FilterState;
  setFilters: (patch: Partial<FilterState>) => void;
  techniqueOptions: CyberSelectOption<string>[];
  soundEnabled: boolean;
}

export const FilterSpecializedSection: React.FC<FilterSpecializedSectionProps> = ({
  subtitle,
  isOpen,
  onToggle,
  filters,
  setFilters,
  techniqueOptions,
  soundEnabled,
}) => (
  <AccordionSection
    title="Specialized & Tactical Filters"
    subtitle={subtitle}
    icon={<Layers className="w-4 h-4 text-accent" />}
    sectionKey="specialized"
    isOpen={isOpen}
    onToggle={onToggle}
    badgeCount={
      (filters.selectedLanguage && filters.selectedLanguage !== 'ALL' ? 1 : 0) +
      (filters.selectedAreaOfInterest && filters.selectedAreaOfInterest !== 'ALL' ? 1 : 0) +
      (filters.selectedTechnique && filters.selectedTechnique !== 'ALL' ? 1 : 0)
    }
  >
    <div className="space-y-3.5">
      <div>
        <label htmlFor="filter-language" className="text-xs font-semibold text-secondary block mb-1">
          Target Language / Stack
        </label>
        <CyberSelect
          id="filter-language"
          value={filters.selectedLanguage || 'ALL'}
          onChange={(val) => {
            setFilters({ selectedLanguage: val });
            if (soundEnabled) playCyberSound('toggle');
          }}
          options={LANGUAGE_OPTIONS}
          placeholder="Select Language..."
          variant="card"
          size="sm"
          soundEnabled={soundEnabled}
        />
      </div>

      <div>
        <label htmlFor="filter-area" className="text-xs font-semibold text-secondary block mb-1">
          Area of Security Focus
        </label>
        <CyberSelect
          id="filter-area"
          value={filters.selectedAreaOfInterest || 'ALL'}
          onChange={(val) => {
            setFilters({ selectedAreaOfInterest: val });
            if (soundEnabled) playCyberSound('toggle');
          }}
          options={AREA_OF_INTEREST_OPTIONS}
          placeholder="Select Area of Focus..."
          variant="card"
          size="sm"
          soundEnabled={soundEnabled}
        />
      </div>

      <div>
        <label htmlFor="filter-vuln" className="text-xs font-semibold text-secondary block mb-1">
          Specific Vulnerability Vector
        </label>
        <CyberSelect
          id="filter-vuln"
          value={filters.selectedVulnCategory || 'ALL'}
          onChange={(val) => {
            setFilters({ selectedVulnCategory: val });
            if (soundEnabled) playCyberSound('toggle');
          }}
          options={VULNERABILITY_OPTIONS}
          placeholder="Select Vulnerability..."
          variant="card"
          size="sm"
          soundEnabled={soundEnabled}
        />
      </div>

      <div>
        <label htmlFor="filter-technique" className="text-xs font-semibold text-secondary block mb-1">
          OS-Specific Technique
        </label>
        <CyberSelect
          id="filter-technique"
          value={filters.selectedTechnique || 'ALL'}
          onChange={(val) => {
            setFilters({ selectedTechnique: val });
            if (soundEnabled) playCyberSound('toggle');
          }}
          options={techniqueOptions}
          placeholder="Select Technique..."
          variant="card"
          size="sm"
          soundEnabled={soundEnabled}
        />
      </div>
    </div>
  </AccordionSection>
);

interface FilterTagsSectionProps {
  subtitle: string;
  isOpen: boolean;
  onToggle: (key: string) => void;
  selectedTags: string[];
  tagSearchTerm: string;
  onTagSearchChange: (val: string) => void;
  displayedTags: string[];
  tagCounts: Record<string, number>;
  onToggleTag: (tag: string) => void;
}

export const FilterTagsSection: React.FC<FilterTagsSectionProps> = ({
  subtitle,
  isOpen,
  onToggle,
  selectedTags,
  tagSearchTerm,
  onTagSearchChange,
  displayedTags,
  tagCounts,
  onToggleTag,
}) => (
  <AccordionSection
    title="Tags & Keywords"
    subtitle={subtitle}
    icon={<Tag className="w-4 h-4 text-accent" />}
    sectionKey="tags"
    isOpen={isOpen}
    onToggle={onToggle}
    badgeCount={selectedTags.length}
  >
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-tertiary" />
        <input
          type="text"
          placeholder="Search tags (sqli, cve, privesc)..."
          value={tagSearchTerm}
          onChange={(e) => onTagSearchChange(e.target.value)}
          className="w-full pl-8 pr-7 py-1.5 bg-surface-sunken border border-subtle rounded-lg text-xs text-secondary focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
        />
        {tagSearchTerm && (
          <button aria-label="Clear tag search" onClick={() => onTagSearchChange('')} className="absolute right-2 top-2">
            <X className="w-3.5 h-3.5 text-tertiary hover:text-muted" />
          </button>
        )}
      </div>

      {selectedTags.length > 0 && (
        <div className="space-y-1">
          <span className="text-xs font-semibold text-tertiary">Selected Tags</span>
          <div className="flex flex-wrap gap-1">
            {selectedTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onToggleTag(tag)}
                className="px-2 py-0.5 rounded-md text-xs font-medium bg-accent-muted text-accent border border-accent/40 flex items-center gap-1 transition-colors hover:bg-callout-danger-bg hover:text-callout-danger-fg hover:border-callout-danger-border group"
                title="Click to remove tag"
              >
                <span>#{tag}</span>
                <X className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
        {displayedTags.length === 0 ? (
          <div className="text-xs text-tertiary py-4 text-center w-full">No matching tags found</div>
        ) : (
          displayedTags.map((t) => {
            const isSelected = selectedTags.includes(t);
            const count = tagCounts[t] || 0;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onToggleTag(t)}
                className={`px-2 py-0.5 rounded-md text-xs transition-colors border flex items-center gap-1 ${
                  isSelected
                    ? 'bg-accent-muted border-accent/60 text-accent font-semibold shadow-sm'
                    : 'bg-surface-sunken border-subtle text-muted hover:border-strong hover:text-primary'
                }`}
              >
                <span>#{t}</span>
                <span className="text-xs opacity-60 font-mono">({count})</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  </AccordionSection>
);
