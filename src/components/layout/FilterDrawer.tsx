import { createPortal } from 'react-dom';
import React, { useMemo, useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import {
  X,
  RotateCcw,
  Check,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useShallow } from 'zustand/react/shallow';
import { PRACTICE_TRACKS, TRACK_BY_ID } from '../../data/tracksData';
import { VULN_CATEGORIES, VULN_DOMAINS, VulnDomainId, classifyMachine } from '../../utils/categoryUtils';
import { playCyberSound } from '../../utils/helpers';
import { AVAILABILITY_LABELS } from '../../utils/availabilityFilter';
import { createMachineFilter } from '../../utils/machineFilter';
import {
  AVAILABILITY_FILTER_OPTIONS,
  CERT_OPTIONS,
  DIFFICULTY_FILTER_OPTIONS,
  getTechniqueOptions,
  OS_FILTER_OPTIONS,
  PLATFORM_FILTER_OPTIONS,
  STATUS_OPTIONS,
} from './filterDrawerOptions';
import {
  AccordionSection,
  FilterChip,
  FilterDomainsSection,
  FilterSpecializedSection,
  FilterTagsSection,
  FilterTracksSection,
} from './FilterDrawerSections';

export const FilterDrawer: React.FC = () => {
  const {
    filterDrawerOpen,
    setFilterDrawerOpen,
    filters,
    setFilters,
    resetFilters,
    machines: liveMachines,
    soundEnabled,
    viewMode,
  } = useCtfStore(
    useShallow((s) => ({
      filterDrawerOpen: s.filterDrawerOpen,
      setFilterDrawerOpen: s.setFilterDrawerOpen,
      filters: s.filters,
      setFilters: s.setFilters,
      resetFilters: s.resetFilters,
      machines: s.machines,
      soundEnabled: s.soundEnabled,
      viewMode: s.viewMode,
    }))
  );

  // Always mounted: derive its counts from a deferred copy so the catalog swap re-render stays interruptible.
  const machines = React.useDeferredValue(liveMachines);

  const trapRef = useFocusTrap<HTMLDivElement>({
    isActive: filterDrawerOpen,
    onClose: () => setFilterDrawerOpen(false),
  });

  const [tagSearchTerm, setTagSearchTerm] = useState('');
  const [trackSearchTerm, setTrackSearchTerm] = useState('');
  // The domain tab lives in the shared filter state so the drawer count and the target list agree.
  const drawerDomain: VulnDomainId = filters.selectedDomain ?? 'all';
  const setDrawerDomain = (selectedDomain: VulnDomainId) => setFilters({ selectedDomain });
  
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    target: true,
    status: true,
    tracks: false,
    domains: false,
    specialized: false,
    tags: false,
  });

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
    if (soundEnabled) playCyberSound('click');
  };

  const activeTrackIds: string[] = useMemo(() => {
    return filters.selectedTracks && filters.selectedTracks.length > 0
      ? filters.selectedTracks
      : (filters.selectedTrack && filters.selectedTrack !== 'ALL' ? [filters.selectedTrack] : []);
  }, [filters.selectedTracks, filters.selectedTrack]);

  const { categoryCounts } = useMemo(() => {
    const catCounts: Record<string, number> = { ALL: machines.length };
    VULN_CATEGORIES.forEach(c => { catCounts[c.id] = 0; });
    machines.forEach(m => {
      const res = classifyMachine(m);
      res.categories.forEach(catId => { if (catCounts[catId] !== undefined) catCounts[catId]++; });
    });
    return { categoryCounts: catCounts };
  }, [machines]);

  const displayedCategories = useMemo(() => {
    if (drawerDomain === 'all') {
      return [...VULN_CATEGORIES].sort((a, b) => (categoryCounts[b.id] || 0) - (categoryCounts[a.id] || 0)).slice(0, 12);
    }
    return VULN_CATEGORIES.filter(c => c.domain === drawerDomain);
  }, [drawerDomain, categoryCounts]);

  const techniqueOptions = useMemo(() => getTechniqueOptions(filters.selectedOs), [filters.selectedOs]);

  const { allTags, tagCounts } = useMemo(() => {
    const counts: Record<string, number> = {};
    machines.forEach((m) => {
      m.tags.forEach((t) => {
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    const tags = Object.keys(counts).sort();
    return { allTags: tags, tagCounts: counts };
  }, [machines]);

  const displayedTags = useMemo(() => {
    if (!tagSearchTerm.trim()) return allTags;
    const q = tagSearchTerm.toLowerCase();
    return allTags.filter((t) => t.toLowerCase().includes(q));
  }, [allTags, tagSearchTerm]);

  const trackCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    PRACTICE_TRACKS.forEach((track) => {
      counts[track.id] = machines.filter(track.filterFn).length;
    });
    return counts;
  }, [machines]);

  const displayedTracks = useMemo(() => {
    if (!trackSearchTerm.trim()) return PRACTICE_TRACKS;
    const q = trackSearchTerm.toLowerCase();
    return PRACTICE_TRACKS.filter((t) => 
      t.name.toLowerCase().includes(q) || 
      t.description.toLowerCase().includes(q) ||
      t.shortName.toLowerCase().includes(q)
    );
  }, [trackSearchTerm]);

  const handleToggleTrack = (trackId: string) => {
    const next = activeTrackIds.includes(trackId)
      ? activeTrackIds.filter((id) => id !== trackId)
      : [...activeTrackIds, trackId];
    setFilters({
      selectedTracks: next,
      selectedTrack: next.length === 1 ? next[0] : (next.length > 1 ? 'MULTI' : 'ALL'),
    });
    if (soundEnabled) playCyberSound('toggle');
  };

  const handleSelectAllTracks = () => {
    const allIds = PRACTICE_TRACKS.map((t) => t.id);
    setFilters({ selectedTracks: allIds, selectedTrack: 'MULTI' });
    if (soundEnabled) playCyberSound('click');
  };

  const handleClearTracks = () => {
    setFilters({ selectedTracks: [], selectedTrack: 'ALL' });
    if (soundEnabled) playCyberSound('click');
  };

  const handleTagToggle = (tag: string) => {
    if (filters.selectedTags.includes(tag)) {
      setFilters({ selectedTags: filters.selectedTags.filter((t) => t !== tag) });
    } else {
      setFilters({ selectedTags: [...filters.selectedTags, tag] });
    }
    if (soundEnabled) playCyberSound('toggle');
  };

  // Live matching target count computation
  const matchingMachinesCount = useMemo(
    () => machines.filter(createMachineFilter(filters)).length,
    [machines, filters],
  );

  // Construct active filter chips list
  const activeFilterList = useMemo(() => {
    const list: { label: string; onRemove: () => void }[] = [];

    if (filters.selectedPlatform && filters.selectedPlatform !== 'ALL') {
      list.push({
        label: `Platform: ${filters.selectedPlatform}`,
        onRemove: () => setFilters({ selectedPlatform: 'ALL' }),
      });
    }

    if (filters.selectedDifficulty && filters.selectedDifficulty !== 'ALL') {
      list.push({
        label: `Diff: ${filters.selectedDifficulty}`,
        onRemove: () => setFilters({ selectedDifficulty: 'ALL' }),
      });
    }

    if (filters.selectedOs && filters.selectedOs !== 'ALL') {
      list.push({
        label: `OS: ${filters.selectedOs}`,
        onRemove: () => setFilters({ selectedOs: 'ALL' }),
      });
    }

    if (filters.selectedAvailability && filters.selectedAvailability !== 'ALL') {
      list.push({
        label: `Availability: ${AVAILABILITY_LABELS[filters.selectedAvailability]}`,
        onRemove: () => setFilters({ selectedAvailability: 'ALL' }),
      });
    }

    if (filters.selectedStatus && filters.selectedStatus !== 'ALL') {
      const opt = STATUS_OPTIONS.find(s => s.value === filters.selectedStatus);
      list.push({
        label: `Status: ${opt?.label || filters.selectedStatus}`,
        onRemove: () => setFilters({ selectedStatus: 'ALL' })
      });
    }

    if (filters.selectedCert && filters.selectedCert !== 'ALL') {
      list.push({
        label: `Cert: ${filters.selectedCert}`,
        onRemove: () => setFilters({ selectedCert: 'ALL' })
      });
    }

    if (filters.excludeActiveDirectory) {
      list.push({
        label: 'Exclude AD',
        onRemove: () => setFilters({ excludeActiveDirectory: false })
      });
    }

    activeTrackIds.forEach((tId) => {
      const track = TRACK_BY_ID.get(tId);
      list.push({
        label: `Track: ${track ? track.shortName : tId}`,
        onRemove: () => handleToggleTrack(tId)
      });
    });

    if (drawerDomain !== 'all') {
      const d = VULN_DOMAINS.find(dm => dm.id === drawerDomain);
      list.push({
        label: `Domain: ${d ? d.shortLabel : drawerDomain}`,
        onRemove: () => setDrawerDomain('all')
      });
    }

    if (filters.selectedVulnCategory && filters.selectedVulnCategory !== 'ALL') {
      list.push({
        label: `Vuln: ${filters.selectedVulnCategory}`,
        onRemove: () => setFilters({ selectedVulnCategory: 'ALL' })
      });
    }

    if (filters.selectedLanguage && filters.selectedLanguage !== 'ALL') {
      list.push({
        label: `Lang: ${filters.selectedLanguage}`,
        onRemove: () => setFilters({ selectedLanguage: 'ALL' })
      });
    }

    if (filters.selectedAreaOfInterest && filters.selectedAreaOfInterest !== 'ALL') {
      list.push({
        label: `Area: ${filters.selectedAreaOfInterest}`,
        onRemove: () => setFilters({ selectedAreaOfInterest: 'ALL' })
      });
    }

    if (filters.selectedTechnique && filters.selectedTechnique !== 'ALL') {
      list.push({
        label: `Tech: ${filters.selectedTechnique}`,
        onRemove: () => setFilters({ selectedTechnique: 'ALL' })
      });
    }

    filters.selectedTags.forEach((tag) => {
      list.push({
        label: `#${tag}`,
        onRemove: () => handleTagToggle(tag)
      });
    });

    return list;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers close over `filters`, which is already a dependency
  }, [filters, activeTrackIds, drawerDomain]);

  // Subtitle previews for headers
  const targetSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (filters.selectedPlatform && filters.selectedPlatform !== 'ALL') parts.push(filters.selectedPlatform);
    if (filters.selectedOs && filters.selectedOs !== 'ALL') parts.push(filters.selectedOs);
    if (filters.selectedDifficulty && filters.selectedDifficulty !== 'ALL') parts.push(filters.selectedDifficulty);
    return parts.length > 0 ? parts.join(' · ') : 'All platforms, systems and difficulties';
  }, [filters.selectedPlatform, filters.selectedOs, filters.selectedDifficulty]);

  const statusSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (filters.selectedStatus && filters.selectedStatus !== 'ALL') {
      const opt = STATUS_OPTIONS.find(s => s.value === filters.selectedStatus);
      parts.push(opt?.label || filters.selectedStatus);
    }
    if (filters.selectedCert && filters.selectedCert !== 'ALL') {
      parts.push(`Cert: ${filters.selectedCert}`);
    }
    if (filters.excludeActiveDirectory) {
      parts.push('No AD');
    }
    return parts.length > 0 ? parts.join(' · ') : 'All Statuses & Certifications';
  }, [filters.selectedStatus, filters.selectedCert, filters.excludeActiveDirectory]);

  const tracksSubtitle = useMemo(() => {
    if (activeTrackIds.length === 0) return 'No tracks selected';
    if (activeTrackIds.length === 1) {
      const tr = TRACK_BY_ID.get(activeTrackIds[0]);
      return tr ? tr.name : '1 Track selected';
    }
    return `${activeTrackIds.length} Tracks selected`;
  }, [activeTrackIds]);

  const domainsSubtitle = useMemo(() => {
    const d = VULN_DOMAINS.find(dm => dm.id === drawerDomain)?.shortLabel || 'All Vectors';
    if (filters.selectedVulnCategory && filters.selectedVulnCategory !== 'ALL') {
      return `${d} · ${filters.selectedVulnCategory}`;
    }
    return d;
  }, [drawerDomain, filters.selectedVulnCategory]);

  const specializedSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (filters.selectedLanguage && filters.selectedLanguage !== 'ALL') parts.push(filters.selectedLanguage);
    if (filters.selectedAreaOfInterest && filters.selectedAreaOfInterest !== 'ALL') parts.push(filters.selectedAreaOfInterest);
    if (filters.selectedTechnique && filters.selectedTechnique !== 'ALL') parts.push(filters.selectedTechnique);
    return parts.length > 0 ? parts.join(' · ') : 'Language, Area & Techniques';
  }, [filters.selectedLanguage, filters.selectedAreaOfInterest, filters.selectedTechnique]);

  const tagsSubtitle = useMemo(() => {
    if (filters.selectedTags.length === 0) return 'No tags selected';
    return `${filters.selectedTags.length} tag${filters.selectedTags.length > 1 ? 's' : ''} applied`;
  }, [filters.selectedTags]);

  if (!filterDrawerOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100]">
      {/* Backdrop */}
      <div 
        role="presentation"
        className="absolute inset-0 bg-surface-inverse/70 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
        onClick={() => setFilterDrawerOpen(false)}
      />
      
      {/* Slide-out Drawer */}
      <div 
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-label="Advanced filters drawer"
        className="absolute inset-y-0 right-0 w-full max-w-[420px] sm:max-w-[460px] bg-surface-card border-l border-subtle shadow-2xl flex flex-col will-change-transform animate-in slide-in-from-right duration-200"
        style={{ transform: 'translate3d(0, 0, 0)', contain: 'layout paint' }}
      >
        
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-subtle bg-surface-card">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-base text-primary font-sans tracking-tight">
                Advanced Filters
              </h2>
              {activeFilterList.length > 0 && (
                <span className="px-1.5 h-5 inline-flex items-center rounded text-xs font-medium tabular-nums bg-accent-muted text-accent border border-accent/30">
                  {activeFilterList.length} active
                </span>
              )}
            </div>
            <div className="text-xs text-tertiary font-sans">
              Narrow targets by platform, OS, difficulty and more
            </div>
          </div>
          <div className="flex items-center gap-1">
            {activeFilterList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  if (soundEnabled) playCyberSound('toggle');
                }}
                className="text-xs text-muted hover:text-primary font-medium px-2 h-8 rounded-lg hover:bg-surface-hover flex items-center gap-1 transition-colors active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:h-11"
                title="Reset all active filters"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
            <button
              onClick={() => setFilterDrawerOpen(false)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-tertiary hover:text-primary hover:bg-surface-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer active:scale-[0.97] [@media(pointer:coarse)]:w-11 [@media(pointer:coarse)]:h-11"
              title="Close Drawer (Esc)"
              aria-label="Close filter drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 pb-20 custom-scrollbar">

          {/* Match count */}
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-sm text-secondary font-sans">
              <span className="font-mono tabular-nums font-semibold text-primary">{matchingMachinesCount}</span>
              <span className="text-muted"> of </span>
              <span className="font-mono tabular-nums">{machines.length}</span>
              <span className="text-muted"> targets match</span>
            </div>
          </div>

          {/* Active filter chips */}
          {activeFilterList.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar" aria-label="Active filters">
              {activeFilterList.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md text-xs font-medium bg-surface-sunken text-secondary border border-subtle"
                >
                  <span className="truncate max-w-[180px]">{item.label}</span>
                  <button
                    aria-label="Remove filter"
                    type="button"
                    onClick={item.onRemove}
                    className="inline-flex items-center justify-center w-4 h-4 rounded text-tertiary hover:text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                    title="Remove filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Quick presets */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted font-sans">Quick presets</div>
            <div className="flex flex-wrap gap-1.5">
              {([
                {
                  label: 'OSCP Sprint',
                  title: 'Filter for unsolved OSCP machines',
                  active: filters.selectedCert === 'OSCP' && filters.selectedStatus === 'UNCOMPLETED',
                  apply: () => setFilters({ selectedCert: 'OSCP', selectedStatus: 'UNCOMPLETED' }),
                },
                {
                  label: 'Active Directory',
                  title: 'Filter for Active Directory lab environments',
                  active: filters.selectedVulnCategory === 'Active Directory' && !filters.excludeActiveDirectory,
                  apply: () => setFilters({ selectedVulnCategory: 'Active Directory', excludeActiveDirectory: false }),
                },
                {
                  label: 'Web Exploits',
                  title: 'Filter for Web Application exploits',
                  active: filters.selectedAreaOfInterest === 'Web Application',
                  apply: () => setFilters({ selectedAreaOfInterest: 'Web Application', selectedVulnCategory: 'ALL' }),
                },
                {
                  label: 'Easy Unsolved',
                  title: 'Filter for Easy uncompleted machines',
                  active: filters.selectedDifficulty === 'Easy' && filters.selectedStatus === 'UNCOMPLETED',
                  apply: () => setFilters({ selectedDifficulty: 'Easy', selectedStatus: 'UNCOMPLETED' }),
                },
                {
                  label: 'Completed Solves',
                  title: 'Filter for Completed and Pwned solves',
                  active: filters.selectedStatus === 'COMPLETED',
                  apply: () => setFilters({ selectedStatus: 'COMPLETED' }),
                },
                {
                  label: 'CPTS Win',
                  title: 'Filter for the CPTS track, Windows targets only',
                  active: activeTrackIds.length === 1 && activeTrackIds[0] === 'cpts-path' && filters.selectedOs === 'Windows',
                  apply: () => setFilters({ selectedTracks: ['cpts-path'], selectedTrack: 'cpts-path', selectedOs: 'Windows' }),
                },
              ]).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    preset.apply();
                    if (soundEnabled) playCyberSound('toggle');
                  }}
                  aria-pressed={preset.active}
                  className={`h-7 px-2.5 rounded-lg text-xs font-medium border transition-colors active:scale-[0.97] cursor-pointer [@media(pointer:coarse)]:h-11 ${
                    preset.active
                      ? 'border-accent bg-accent-muted text-accent'
                      : 'border-subtle bg-surface-card text-secondary hover:bg-surface-hover hover:text-primary'
                  }`}
                  title={preset.title}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section 0: Platform, OS & difficulty (moved here from the toolbar) */}
          <AccordionSection
            title="Platform, OS & Difficulty"
            subtitle={targetSubtitle}
            icon={<Layers className="w-4 h-4" />}
            sectionKey="target"
            isOpen={openSections.target}
            onToggle={toggleSection}
            badgeCount={(filters.selectedPlatform !== 'ALL' ? 1 : 0) + (filters.selectedOs && filters.selectedOs !== 'ALL' ? 1 : 0) + (filters.selectedDifficulty !== 'ALL' ? 1 : 0) + (filters.selectedAvailability && filters.selectedAvailability !== 'ALL' ? 1 : 0)}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-secondary">Platform</div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Platform">
                  {PLATFORM_FILTER_OPTIONS.map((opt) => (
                    <FilterChip
                      key={opt.value}
                      active={filters.selectedPlatform === opt.value}
                      onClick={() => {
                        setFilters({ selectedPlatform: opt.value });
                        if (soundEnabled) playCyberSound('toggle');
                      }}
                    >
                      {opt.label}
                    </FilterChip>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-secondary">Operating system</div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Operating system">
                  {OS_FILTER_OPTIONS.map((opt) => (
                    <FilterChip
                      key={opt.value}
                      active={(filters.selectedOs || 'ALL') === opt.value}
                      onClick={() => {
                        setFilters({ selectedOs: opt.value });
                        if (soundEnabled) playCyberSound('toggle');
                      }}
                    >
                      {opt.label}
                    </FilterChip>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-secondary">Availability</div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Availability">
                  {AVAILABILITY_FILTER_OPTIONS.map((opt) => (
                    <FilterChip
                      key={opt.value}
                      active={(filters.selectedAvailability || 'ALL') === opt.value}
                      onClick={() => {
                        setFilters({ selectedAvailability: opt.value });
                        if (soundEnabled) playCyberSound('toggle');
                      }}
                    >
                      {opt.label}
                    </FilterChip>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-secondary">Difficulty</div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Difficulty">
                  {DIFFICULTY_FILTER_OPTIONS.map((opt) => (
                    <FilterChip
                      key={opt.value}
                      active={filters.selectedDifficulty === opt.value}
                      onClick={() => {
                        setFilters({ selectedDifficulty: opt.value });
                        if (soundEnabled) playCyberSound('toggle');
                      }}
                    >
                      {opt.label}
                    </FilterChip>
                  ))}
                </div>
              </div>
            </div>
          </AccordionSection>

          {/* Section 1: Status & Completion */}
          <AccordionSection
            title="Status & Certification Scopes"
            subtitle={statusSubtitle}
            icon={<CheckCircle2 className="w-4 h-4 text-accent" />}
            sectionKey="status"
            isOpen={openSections.status}
            onToggle={toggleSection}
            badgeCount={(filters.selectedStatus && filters.selectedStatus !== 'ALL' ? 1 : 0) + (filters.selectedCert !== 'ALL' ? 1 : 0) + (filters.excludeActiveDirectory ? 1 : 0)}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs text-secondary font-semibold block">Target Completion Status</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {STATUS_OPTIONS.map((st) => {
                    const isSelected = (filters.selectedStatus || 'ALL') === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => {
                          setFilters({ selectedStatus: st.value });
                          if (soundEnabled) playCyberSound('toggle');
                        }}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center justify-between transition-colors ${
                          isSelected
                            ? 'border-accent bg-accent-muted text-accent shadow-sm'
                            : 'border-subtle text-muted hover:text-primary hover:border-strong'
                        }`}
                      >
                        <span>{st.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-accent" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-subtle">
                <span className="text-xs text-secondary font-semibold block">Certification Scopes</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {CERT_OPTIONS.map((cert) => {
                    const isSelected = filters.selectedCert === cert;
                    return (
                      <button
                        key={cert}
                        type="button"
                        onClick={() => {
                          setFilters({ selectedCert: cert });
                          if (soundEnabled) playCyberSound('toggle');
                        }}
                        className={`py-1.5 rounded-lg text-xs font-semibold border transition-colors text-center ${
                          isSelected
                            ? 'border-accent bg-accent-muted text-accent shadow-sm'
                            : 'border-subtle text-muted hover:text-primary hover:border-strong'
                        }`}
                      >
                        {cert}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-subtle">
                <label htmlFor="filter-exclude-ad" aria-label="Exclude Active Directory" className="flex items-center justify-between cursor-pointer group py-1">
                  <div>
                    <span className="text-xs font-semibold text-secondary group-hover:text-accent transition-colors">
                      Exclude Active Directory
                    </span>
                    <span className="block text-xs text-tertiary">
                      Hide domains, Kerberos, and forest lab boxes
                    </span>
                  </div>
                  <div className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${filters.excludeActiveDirectory ? 'bg-accent' : 'bg-surface-hover'}`}>
                    <div className={`w-4 h-4 rounded-full bg-surface-card transition-transform ${filters.excludeActiveDirectory ? 'translate-x-4' : 'translate-x-0 bg-surface-hover'}`} />
                  </div>
                  <input
                    id="filter-exclude-ad"
                    type="checkbox"
                    className="sr-only"
                    checked={Boolean(filters.excludeActiveDirectory)}
                    onChange={(e) => {
                      setFilters({ excludeActiveDirectory: e.target.checked });
                      if (soundEnabled) playCyberSound('toggle');
                    }}
                  />
                </label>
              </div>

              {viewMode === 'kanban' && (
                <div className="pt-2 border-t border-subtle">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(filters.hideEmptyLanes)}
                    onClick={() => {
                      setFilters({ hideEmptyLanes: !filters.hideEmptyLanes });
                      if (soundEnabled) playCyberSound('toggle');
                    }}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <span>
                      <span className="text-xs font-semibold text-secondary group-hover:text-accent transition-colors">
                        Hide empty lanes
                      </span>
                      <span className="block text-xs text-tertiary">
                        Kanban board only: collapse lanes with no targets
                      </span>
                    </span>
                    <span aria-hidden="true" className={`w-9 h-5 flex-shrink-0 rounded-full transition-colors flex items-center px-0.5 ${filters.hideEmptyLanes ? 'bg-accent' : 'bg-surface-hover'}`}>
                      <span className={`w-4 h-4 rounded-full bg-surface-card transition-transform ${filters.hideEmptyLanes ? 'translate-x-4' : 'translate-x-0 bg-surface-hover'}`} />
                    </span>
                  </button>
                </div>
              )}
            </div>
          </AccordionSection>

          {/* Section 2: Practice Tracks */}
          <FilterTracksSection
            subtitle={tracksSubtitle}
            isOpen={openSections.tracks}
            onToggle={toggleSection}
            activeTrackIds={activeTrackIds}
            trackSearchTerm={trackSearchTerm}
            onTrackSearchChange={setTrackSearchTerm}
            displayedTracks={displayedTracks}
            trackCounts={trackCounts}
            onToggleTrack={handleToggleTrack}
            onSelectAllTracks={handleSelectAllTracks}
            onClearTracks={handleClearTracks}
          />

          {/* Section 3: Knowledge Domains */}
          <FilterDomainsSection
            subtitle={domainsSubtitle}
            isOpen={openSections.domains}
            onToggle={toggleSection}
            drawerDomain={drawerDomain}
            onSelectDomain={setDrawerDomain}
            selectedVulnCategory={filters.selectedVulnCategory}
            onSelectVulnCategory={(selectedVulnCategory) => setFilters({ selectedVulnCategory })}
            displayedCategories={displayedCategories}
            categoryCounts={categoryCounts}
          />

          {/* Section 4: Specialized Filters */}
          <FilterSpecializedSection
            subtitle={specializedSubtitle}
            isOpen={openSections.specialized}
            onToggle={toggleSection}
            filters={filters}
            setFilters={setFilters}
            techniqueOptions={techniqueOptions}
            soundEnabled={soundEnabled}
          />

          {/* Section 5: Tags */}
          <FilterTagsSection
            subtitle={tagsSubtitle}
            isOpen={openSections.tags}
            onToggle={toggleSection}
            selectedTags={filters.selectedTags}
            tagSearchTerm={tagSearchTerm}
            onTagSearchChange={setTagSearchTerm}
            displayedTags={displayedTags}
            tagCounts={tagCounts}
            onToggleTag={handleTagToggle}
          />
          
        </div>

        {/* Footer Actions */}
        <div className="p-3.5 border-t border-subtle bg-surface-card flex items-center justify-between gap-3 mt-auto shrink-0 z-10">
          <button
            type="button"
            onClick={() => {
              resetFilters();
              if (soundEnabled) playCyberSound('click');
            }}
            disabled={activeFilterList.length === 0}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors border ${
              activeFilterList.length > 0
                ? 'border-callout-danger-border bg-callout-danger-bg text-callout-danger-fg hover:bg-callout-danger-bg shadow-sm cursor-pointer'
                : 'border-transparent text-tertiary opacity-40 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All</span>
          </button>
          
          <button
            type="button"
            onClick={() => {
              setFilterDrawerOpen(false);
              if (soundEnabled) playCyberSound('click');
            }}
            className="flex-1 flex justify-center items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-accent hover:bg-accent-hover text-on-accent transition-[transform,background-color,border-color,color] active:scale-[0.98] cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Show {matchingMachinesCount} Targets</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
