import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../common/Modal';
import { CyberButton } from '../common/CyberButton';
import { IconButton } from '../common/IconButton';
import { CompactIconButton } from '../common/CompactIconButton';
import { Check, Edit3, RotateCcw, ShieldCheck, Sparkles, Trophy, UserPlus, Users, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAuthStore } from '../../store/useAuthStore';
import { useCtfStore, safeLocalStorage, getProfileStorageKey } from '../../store/useCtfStore';
import { confirmAction } from '../../store/useConfirmStore';
import { playCyberSound } from '../../utils/helpers';
import { getAvatarSvgDataUri } from '../../data/avatarPresets';
import { evaluateOperatorGamification, syncOperatorTrophies } from '../../utils/gamificationEngine';
import { SAMPLE_SOLVE_COUNT } from '../../data/demoSolvedRoster';
import { CATALOG_TOTAL } from '../../data/catalogStats';
import { NewOperatorTab } from './NewOperatorTab';
import { OperatorRosterTab, type OperatorProfileStat } from './OperatorRosterTab';
import { OperatorTrophiesTab } from './OperatorTrophiesTab';

export const OperatorProfileModal: React.FC = () => {
  const {
    user,
    profiles,
    operatorProfileModalOpen,
    setOperatorProfileModalOpen,
    updateProfile,
    updateUserTrophies,
  } = useAuthStore(
    useShallow((s) => ({
      user: s.user,
      profiles: s.profiles,
      operatorProfileModalOpen: s.operatorProfileModalOpen,
      setOperatorProfileModalOpen: s.setOperatorProfileModalOpen,
      updateProfile: s.updateProfile,
      updateUserTrophies: s.updateUserTrophies,
    })),
  );

  // Narrow selection: the whole store changes every second while the timer runs.
  const { machines, soundEnabled, userSolvesReset, resetSolvesToZero, restoreDanielSolves } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      soundEnabled: s.soundEnabled,
      userSolvesReset: s.userSolvesReset,
      resetSolvesToZero: s.resetSolvesToZero,
      restoreDanielSolves: s.restoreDanielSolves,
    })),
  );

  const [activeTab, setActiveTab] = useState<'roster' | 'new' | 'trophies'>('roster');
  const [isEditingActiveCallsign, setIsEditingActiveCallsign] = useState(false);
  const [activeCallsignInput, setActiveCallsignInput] = useState('');

  // Keep hook order unconditional across open/closed toggles; skip evaluation while modal is closed.
  const gamification = useMemo(() => {
    if (!operatorProfileModalOpen) return null;
    return evaluateOperatorGamification({
      machines,
      unlockedTrophies: user?.unlockedTrophies,
    });
  }, [operatorProfileModalOpen, machines, user?.unlockedTrophies]);

  // Synchronize newly unlocked trophies only while the modal is open and trophies actually changed.
  useEffect(() => {
    if (!operatorProfileModalOpen || !user || !gamification) return;
    const { newlyUnlocked, updatedTrophies } = syncOperatorTrophies(user.unlockedTrophies, gamification.trophies);
    if (newlyUnlocked.length > 0) {
      updateUserTrophies(
        updatedTrophies,
        gamification.totalXp,
        gamification.currentRank.tier,
        gamification.currentRank.title,
      );
    }
  }, [operatorProfileModalOpen, gamification, user, updateUserTrophies]);

  const currentRooted = useMemo(
    () => (operatorProfileModalOpen ? machines.filter((m) => m.status === 'root' || m.status === 'completed').length : 0),
    [operatorProfileModalOpen, machines],
  );

  const currentFootholds = useMemo(
    () => (operatorProfileModalOpen ? machines.filter((m) => m.status === 'foothold').length : 0),
    [operatorProfileModalOpen, machines],
  );

  const profileStatsMap = useMemo<Record<string, OperatorProfileStat>>(() => {
    if (!operatorProfileModalOpen) return {};
    const stats: Record<string, OperatorProfileStat> = {};

    profiles.forEach((p) => {
      if (user && p.id === user.id) {
        stats[p.id] = { totalPwned: currentRooted + currentFootholds, rooted: currentRooted, footholds: currentFootholds };
      } else {
        const raw = safeLocalStorage.getItem(getProfileStorageKey(p.id));
        if (raw) {
          try {
            const data = JSON.parse(raw);
            const machs = Array.isArray(data.machines) ? data.machines : [];
            const rooted = machs.filter((m: { status?: string }) => m.status === 'root' || m.status === 'completed').length;
            const footholds = machs.filter((m: { status?: string }) => m.status === 'foothold').length;
            stats[p.id] = { totalPwned: rooted + footholds, rooted, footholds };
          } catch {
            stats[p.id] = { totalPwned: 0, rooted: 0, footholds: 0 };
          }
        } else {
          stats[p.id] = { totalPwned: 0, rooted: 0, footholds: 0 };
        }
      }
    });

    return stats;
  }, [operatorProfileModalOpen, profiles, user, currentRooted, currentFootholds]);

  const currentStats = user
    ? profileStatsMap[user.id] || { totalPwned: currentRooted + currentFootholds, rooted: currentRooted, footholds: currentFootholds }
    : { totalPwned: currentRooted + currentFootholds, rooted: currentRooted, footholds: currentFootholds };

  const handleSaveActiveCallsign = () => {
    const clean = activeCallsignInput.trim().slice(0, 24);
    if (clean && user) {
      updateProfile(user.id, { callsign: clean, name: clean });
      if (soundEnabled) playCyberSound('root');
    }
    setIsEditingActiveCallsign(false);
  };

  return (
    <Modal
      open={operatorProfileModalOpen}
      onClose={() => setOperatorProfileModalOpen(false)}
      ariaLabel="Operator Identity and Profile Hub"
      size="xl"
      zIndex="modalNested"
      instant
    >
      <div className="flex flex-col min-h-0">
        {/* Header */}
        <div className="modal-header-bar sticky top-0 z-10 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-surface-sunken border border-subtle flex items-center justify-center text-accent">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-primary">Operator identity & profiles</h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-surface-sunken text-secondary border border-subtle">
                  Offline
                </span>
              </div>
              <p className="text-xs text-tertiary">
                Everything stays on this device. Switch operators or explore the creator&apos;s reference solves.
              </p>
            </div>
          </div>

          <IconButton
            aria-label="Close operator profiles"
            title="Close (Esc)"
            onClick={() => setOperatorProfileModalOpen(false)}
          >
            <X className="w-5 h-5" />
          </IconButton>
        </div>

        {/* Active Operator Banner */}
        {user && gamification ? (
          <div className="px-5 py-3 border-b border-subtle flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative">
                {user.avatarId ? (
                  <img
                    src={getAvatarSvgDataUri(user.avatarId)}
                    alt={user.callsign || user.name}
                    className="w-10 h-10 rounded-xl bg-surface-inverse border border-subtle p-0.5 object-contain"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-surface-sunken border border-subtle flex items-center justify-center text-primary font-semibold text-sm">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-callout-success-fg border-2 border-strong" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  {isEditingActiveCallsign ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        data-escape-consumer="true"
                        value={activeCallsignInput}
                        maxLength={24}
                        onChange={(e) => setActiveCallsignInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveActiveCallsign();
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsEditingActiveCallsign(false);
                          }
                        }}
                        className="control-input !h-7 !w-auto !px-2 text-xs font-medium"
                        // eslint-disable-next-line jsx-a11y/no-autofocus -- inline rename field, focus is the intent
                        autoFocus
                        placeholder="New Callsign"
                      />
                      <CompactIconButton
                        aria-label="Save callsign"
                        title="Save Callsign (Enter)"
                        onClick={handleSaveActiveCallsign}
                        className="bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-active"
                      >
                        <Check className="w-3 h-3" />
                      </CompactIconButton>
                      <CompactIconButton
                        aria-label="Cancel rename"
                        title="Cancel (Esc)"
                        onClick={() => setIsEditingActiveCallsign(false)}
                        className="bg-surface-hover text-muted"
                      >
                        <X className="w-3 h-3" />
                      </CompactIconButton>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm font-semibold text-primary">{user.callsign || user.name}</span>
                      <CompactIconButton
                        aria-label="Quick-edit active callsign"
                        title="Quick-Edit Active Callsign"
                        onClick={() => {
                          setIsEditingActiveCallsign(true);
                          setActiveCallsignInput(user.callsign || user.name);
                        }}
                        className="hover:text-accent hover:bg-surface-hover"
                      >
                        <Edit3 className="w-3 h-3" />
                      </CompactIconButton>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${gamification.currentRank.badgeColor} bg-surface-inverse border border-current`}
                      >
                        {gamification.currentRank.tier} {gamification.currentRank.title}
                      </span>
                    </>
                  )}
                </div>
                <div className="text-xs text-tertiary flex items-center gap-2">
                  <span>{user.role || 'Tactical Operator'}</span>
                  <span>•</span>
                  <span className="font-mono tabular-nums text-secondary font-medium">
                    {gamification.totalXp.toLocaleString()} XP
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 text-right">
              <div>
                <div className="text-sm font-semibold text-primary">
                  <span className="font-mono tabular-nums">{currentStats?.rooted || 0}</span> rooted
                </div>
                <div className="text-[11px] text-tertiary">
                  <span className="font-mono tabular-nums">{gamification.unlockedCount} / 16</span> trophies
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="px-5 py-3 border-b border-subtle flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-surface-hover border border-strong flex items-center justify-center text-secondary font-semibold text-xs">
                OP
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-primary">Local / Guest Operator</span>
                  <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-sunken text-secondary border border-subtle">
                    Local-first
                  </span>
                </div>
                <div className="text-xs text-tertiary">
                  Offline CTF workspace. Create an operator under &quot;New operator&quot; to save your own profile.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 text-right">
              <div>
                <div className="text-sm font-semibold text-primary">
                  <span className="font-mono tabular-nums">{currentRooted}</span> rooted
                </div>
                <div className="text-[11px] text-tertiary">
                  <span className="font-mono tabular-nums">{currentFootholds}</span> footholds
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Offline Workspace Solves Lifecycle Banner */}
        <div className="px-5 py-2.5 bg-surface-sunken border-b border-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-surface-card border border-subtle flex items-center justify-center text-muted flex-shrink-0">
              <RotateCcw className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-primary">Workspace solves:</span>
                <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-surface-card text-secondary border border-subtle">
                  {userSolvesReset ? 'Personal practice (0 solves)' : `Sample solves (${SAMPLE_SOLVE_COUNT})`}
                </span>
              </div>
              <p className="text-[11px] text-tertiary">
                {userSolvesReset
                  ? `Tracking your own progress from 0%. All ${CATALOG_TOTAL} targets ready.`
                  : 'Sample solves are loaded as reference walkthroughs.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {userSolvesReset ? (
              <CyberButton
                variant="secondary"
                size="sm"
                iconLeft={<Sparkles className="w-3.5 h-3.5" />}
                onClick={async () => {
                  const ok = await confirmAction({
                    title: 'Load sample solves?',
                    body: `This replaces your current progress on catalog items with ${SAMPLE_SOLVE_COUNT} sample solves (flags and timestamps). Custom items are kept.`,
                    confirmLabel: 'Load sample solves',
                    tone: 'danger',
                  });
                  if (ok) {
                    restoreDanielSolves();
                    if (soundEnabled) playCyberSound('engage');
                  }
                }}
                title={`Load ${SAMPLE_SOLVE_COUNT} sample solves as a reference baseline`}
              >
                Load sample solves ({SAMPLE_SOLVE_COUNT})
              </CyberButton>
            ) : (
              <CyberButton
                variant="secondary"
                size="sm"
                iconLeft={<RotateCcw className="w-3.5 h-3.5" />}
                onClick={async () => {
                  const ok = await confirmAction({
                    title: 'Reset all catalog solves to 0?',
                    body: 'Track your own progress from scratch. You can load the sample solves later, but that does not bring back your own progress.',
                    confirmLabel: 'Reset solves',
                    tone: 'danger',
                  });
                  if (ok) {
                    resetSolvesToZero();
                    if (soundEnabled) playCyberSound('root');
                  }
                }}
                title="Start fresh at 0% to track your own CTF conquests"
              >
                Reset to my solves (0)
              </CyberButton>
            )}
          </div>
        </div>

        {/* Tab Controls */}
        <div role="tablist" aria-label="Operator profile sections" className="flex border-b border-subtle bg-surface-sunken px-3 sm:px-5 pt-2 overflow-x-auto scrollbar-none">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'roster'}
            onClick={() => setActiveTab('roster')}
            className={`pb-2.5 px-3 [@media(pointer:coarse)]:min-h-11 text-xs font-semibold transition-colors border-b-2 flex items-center gap-1.5 rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'roster' ? 'border-accent text-primary' : 'border-transparent text-tertiary hover:text-primary'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Roster ({profiles.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'new'}
            onClick={() => setActiveTab('new')}
            className={`pb-2.5 px-3 [@media(pointer:coarse)]:min-h-11 text-xs font-semibold transition-colors border-b-2 flex items-center gap-1.5 rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'new' ? 'border-accent text-primary' : 'border-transparent text-tertiary hover:text-primary'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New operator</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'trophies'}
            onClick={() => setActiveTab('trophies')}
            className={`pb-2.5 px-3 [@media(pointer:coarse)]:min-h-11 text-xs font-semibold transition-colors border-b-2 flex items-center gap-1.5 rounded-t-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${
              activeTab === 'trophies'
                ? 'border-accent text-primary'
                : 'border-transparent text-tertiary hover:text-primary'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Trophies ({gamification?.unlockedCount ?? 0}/16)</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4">
          {activeTab === 'roster' && (
            <OperatorRosterTab profileStatsMap={profileStatsMap} onAddNew={() => setActiveTab('new')} />
          )}
          {activeTab === 'new' && <NewOperatorTab onCancel={() => setActiveTab('roster')} />}
          {activeTab === 'trophies' && gamification && <OperatorTrophiesTab gamification={gamification} />}

          {/* Local-first privacy note */}
          <div className="p-3 rounded-xl bg-surface-base border border-subtle text-[11px] text-tertiary flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-callout-success-fg flex-shrink-0" />
            <span>
              <strong className="font-medium">Local-first. No telemetry.</strong> Profiles and progress live in local
              browser storage.
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
};
