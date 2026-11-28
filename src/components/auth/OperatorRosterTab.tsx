import React, { useState } from 'react';
import { ArrowRight, Check, Edit3, Sparkles, Trash2, User, UserPlus, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAuthStore, DEFAULT_DANIEL_PROFILE } from '../../store/useAuthStore';
import { useCtfStore } from '../../store/useCtfStore';
import { confirmAction } from '../../store/useConfirmStore';
import { toast } from '../../store/useToastStore';
import { playCyberSound } from '../../utils/helpers';
import { getAvatarSvgDataUri } from '../../data/avatarPresets';
import { SAMPLE_SOLVE_COUNT } from '../../data/demoSolvedRoster';

export interface OperatorProfileStat {
  totalPwned: number;
  rooted: number;
  footholds: number;
}

interface OperatorRosterTabProps {
  profileStatsMap: Record<string, OperatorProfileStat>;
  onAddNew: () => void;
}

export const OperatorRosterTab: React.FC<OperatorRosterTabProps> = ({ profileStatsMap, onAddNew }) => {
  const { user, profiles, loginAsOperator, switchProfile, updateProfile, deleteProfile } = useAuthStore(
    useShallow((s) => ({
      user: s.user,
      profiles: s.profiles,
      loginAsOperator: s.loginAsOperator,
      switchProfile: s.switchProfile,
      updateProfile: s.updateProfile,
      deleteProfile: s.deleteProfile,
    })),
  );
  const { soundEnabled, restoreDanielSolves } = useCtfStore(
    useShallow((s) => ({
      soundEnabled: s.soundEnabled,
      restoreDanielSolves: s.restoreDanielSolves,
    })),
  );

  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleSwitchOperator = (profileId: string) => {
    if (user?.id === profileId) return;
    switchProfile(profileId);
    if (soundEnabled) playCyberSound('engage');
  };

  const handleSaveRename = (profileId: string) => {
    const clean = editingName.trim().slice(0, 24);
    if (clean) {
      updateProfile(profileId, { name: clean, callsign: clean });
      if (soundEnabled) playCyberSound('root');
    }
    setEditingProfileId(null);
  };

  const handleDeleteProfile = async (profileId: string, name: string) => {
    if (profiles.length <= 1) {
      toast.error('Cannot delete the last active operator profile.');
      return;
    }
    const ok = await confirmAction({
      title: `Delete profile "${name}"?`,
      body: 'All isolated progress for this operator will be permanently removed.',
      confirmLabel: 'Delete profile',
      tone: 'danger',
    });
    if (ok) {
      deleteProfile(profileId);
      if (soundEnabled) playCyberSound('toggle');
    }
  };

  return (
    <div className="space-y-3">
      <div className="text-xs text-tertiary flex items-center justify-between">
        <span>Select an operator to switch workspaces immediately:</span>
        <span className="text-[11px]">
          <span className="font-mono tabular-nums">{profiles.length}</span> operator{profiles.length === 1 ? '' : 's'}
        </span>
      </div>

      {profiles.length === 0 && (
        <div className="p-4 rounded-xl border border-dashed border-strong text-center space-y-2">
          <div className="w-8 h-8 rounded-full bg-surface-sunken text-muted flex items-center justify-center mx-auto">
            <User className="w-4 h-4" />
          </div>
          <div className="text-xs font-semibold text-secondary">No custom profiles created yet</div>
          <p className="text-[11px] text-tertiary max-w-sm mx-auto">
            Progress is stored locally. Create a named operator to track your solves, or explore the creator profile
            below.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {profiles.map((p) => {
          const isActive = user?.id === p.id;
          const stats = profileStatsMap[p.id] || { totalPwned: 0, rooted: 0, footholds: 0 };
          const isEditing = editingProfileId === p.id;

          return (
            <div
              key={p.id}
              className={`p-3 rounded-xl border transition-colors flex flex-col justify-between ${
                isActive ? 'bg-accent-muted border-accent' : 'bg-surface-base hover:bg-surface-sunken border-subtle'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {p.avatarId ? (
                    <img
                      src={getAvatarSvgDataUri(p.avatarId)}
                      alt={p.name}
                      className={`w-8 h-8 rounded-lg p-0.5 object-contain flex-shrink-0 border ${
                        isActive ? 'border-accent bg-surface-inverse' : 'border-strong bg-surface-sunken'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-xs flex-shrink-0 ${
                        isActive ? 'bg-accent text-on-accent' : 'bg-surface-hover text-secondary'
                      }`}
                    >
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          data-escape-consumer="true"
                          value={editingName}
                          maxLength={24}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(p.id);
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingProfileId(null);
                            }
                          }}
                          className="px-2 py-0.5 text-xs rounded border border-strong bg-surface-card text-primary focus:outline-none focus:border-accent"
                          // eslint-disable-next-line jsx-a11y/no-autofocus -- inline rename field, focus is the intent
                          autoFocus
                          placeholder="Callsign"
                        />
                        <button
                          aria-label="Save callsign"
                          type="button"
                          onClick={() => handleSaveRename(p.id)}
                          className="p-1 rounded bg-accent text-on-accent hover:brightness-105 transition-colors cursor-pointer"
                          title="Save Callsign (Enter)"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          aria-label="Cancel rename"
                          type="button"
                          onClick={() => setEditingProfileId(null)}
                          className="p-1 rounded bg-surface-hover text-muted hover:bg-surface-hover transition-colors cursor-pointer"
                          title="Cancel (Esc)"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-xs text-primary truncate">{p.callsign || p.name}</span>
                        {isActive && <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true" />}
                      </div>
                    )}
                    <div className="text-[11px] text-tertiary truncate">{p.role || 'Tactical Operator'}</div>
                  </div>
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-1">
                    <button
                      aria-label="Rename callsign"
                      onClick={() => {
                        setEditingProfileId(p.id);
                        setEditingName(p.name);
                      }}
                      className="p-1 rounded text-tertiary hover:text-muted transition-colors"
                      title="Rename Call-sign"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        aria-label="Delete profile"
                        onClick={() => handleDeleteProfile(p.id, p.name)}
                        className="p-1 rounded text-tertiary hover:text-callout-danger-fg transition-colors"
                        title="Delete Profile"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 pt-2.5 border-t border-subtle flex items-center justify-between text-xs">
                <div className="text-[11px] text-muted">
                  <span className="font-mono tabular-nums font-semibold text-primary">{stats.rooted}</span> rooted ·{' '}
                  <span className="font-mono tabular-nums text-secondary">{stats.footholds}</span> footholds
                </div>

                {isActive ? (
                  <span className="text-[11px] font-medium text-accent flex items-center gap-1">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                    <span>Active</span>
                  </span>
                ) : (
                  <button
                    onClick={() => handleSwitchOperator(p.id)}
                    className="px-2 py-1 max-sm:py-2.5 rounded-lg text-xs font-medium bg-surface-hover hover:bg-surface-hover text-secondary hover:text-primary transition-colors flex items-center gap-1"
                  >
                    <span>Switch</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Creator Showcase Reference Profile Card */}
        {!profiles.some((p) => p.id === 'usr_daniel' || p.name.toLowerCase() === 'daniel') && (
          <div className="p-3 rounded-xl border border-subtle bg-surface-sunken flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={getAvatarSvgDataUri('terminal-sentinel')}
                  alt="Daniel Dayan"
                  className="w-8 h-8 rounded-lg bg-surface-sunken border border-subtle p-0.5 object-contain flex-shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs text-primary truncate">Daniel Dayan</span>
                    <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-surface-sunken text-secondary border border-subtle">
                      Creator showcase
                    </span>
                  </div>
                  <div className="text-[11px] text-tertiary truncate">
                    Lead pentester, {SAMPLE_SOLVE_COUNT} sample solves
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-subtle flex items-center justify-between text-xs">
              <div className="text-[11px] text-secondary">
                <span className="font-mono tabular-nums font-semibold">{SAMPLE_SOLVE_COUNT}</span> sample solves
              </div>

              <button
                onClick={async () => {
                  await loginAsOperator(DEFAULT_DANIEL_PROFILE);
                  await restoreDanielSolves();
                  if (soundEnabled) playCyberSound('engage');
                }}
                className="px-2.5 py-1 max-sm:py-2.5 rounded-lg text-xs font-medium bg-surface-card hover:bg-surface-hover text-secondary hover:text-primary border border-subtle transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-secondary" />
                <span>Explore showcase</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="pt-2">
        <button
          onClick={onAddNew}
          className="w-full py-2.5 max-sm:py-3.5 rounded-xl border border-dashed border-strong hover:border-accent text-muted hover:text-primary text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
        >
          <UserPlus className="w-4 h-4" />
          <span>Log in as a different operator</span>
        </button>
      </div>
    </div>
  );
};
