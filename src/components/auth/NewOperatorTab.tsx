import React, { useState, useEffect, useRef } from 'react';
import { Award, Check, Layers, Sparkles, Target, Terminal, UserPlus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAuthStore } from '../../store/useAuthStore';
import { useCtfStore } from '../../store/useCtfStore';
import { playCyberSound } from '../../utils/helpers';
import type { OperatorLoginOptions } from '../../types/auth';
import { CYBER_AVATAR_PRESETS } from '../../data/avatarPresets';
import { CATALOG_TOTAL } from '../../data/catalogStats';

const ROLE_OPTIONS = [
  { id: 'Tactical CTF Operator', label: 'General CTF Operator', icon: Target },
  { id: 'Web Exploitation Specialist', label: 'Web Exploit Specialist', icon: Terminal },
  { id: 'Active Directory / Red Team', label: 'Active Directory / Red Team', icon: Layers },
  { id: 'Certification Candidate (OSCP/CPTS)', label: 'Cert Candidate (OSCP/CPTS)', icon: Award },
  { id: 'Reverse Engineer / Binary Ninja', label: 'Reverse Engineer / Pwn', icon: Sparkles },
];

const ACCENT_COLORS = [
  { id: 'emerald', name: 'Tactical Emerald', bg: 'bg-callout-success-fg' },
  { id: 'cyan', name: 'Electric Cyan', bg: 'bg-accent' },
  { id: 'amber', name: 'Warning Amber', bg: 'bg-callout-warn-fg' },
  { id: 'crimson', name: 'Red Team Crimson', bg: 'bg-callout-danger-fg' },
  { id: 'purple', name: 'Domain Purple', bg: 'bg-callout-tip-fg' },
];

export const NewOperatorTab: React.FC<{ onCancel: () => void }> = ({ onCancel }) => {
  const { loginAsOperator, setOperatorProfileModalOpen } = useAuthStore(
    useShallow((s) => ({
      loginAsOperator: s.loginAsOperator,
      setOperatorProfileModalOpen: s.setOperatorProfileModalOpen,
    })),
  );
  const soundEnabled = useCtfStore((s) => s.soundEnabled);

  const [operatorName, setOperatorName] = useState('');
  const [selectedAvatarId, setSelectedAvatarId] = useState('glitch-skull');
  const [selectedRole, setSelectedRole] = useState(ROLE_OPTIONS[0].id);
  const [selectedColor, setSelectedColor] = useState('emerald');
  const [workspaceMode, setWorkspaceMode] = useState<'fresh' | 'clone'>('fresh');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  const handleCreateOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = operatorName.trim().slice(0, 24);
    if (!clean) {
      setErrorMsg('Please enter an operator callsign or name');
      return;
    }

    setErrorMsg(null);
    const opts: OperatorLoginOptions = {
      name: clean,
      callsign: clean,
      avatarId: selectedAvatarId,
      role: selectedRole,
      badgeColor: selectedColor,
      startFresh: workspaceMode === 'fresh',
      cloneFromCurrent: workspaceMode === 'clone',
    };

    await loginAsOperator(opts);
    if (soundEnabled) playCyberSound('root');
    setOperatorName('');
    setOperatorProfileModalOpen(false);
  };

  return (
    <form onSubmit={handleCreateOrLogin} className="space-y-4">
      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-callout-danger-bg border border-callout-danger-border text-callout-danger-fg text-xs">
          {errorMsg}
        </div>
      )}

      <div>
        <label htmlFor="operator-profile-name" className="block text-xs font-medium text-secondary mb-1">
          Operator name or callsign <span className="text-callout-danger-fg">*</span>
        </label>
        <input
          ref={inputRef}
          id="operator-profile-name"
          type="text"
          maxLength={24}
          value={operatorName}
          onChange={(e) => setOperatorName(e.target.value)}
          placeholder="e.g. Sarah, Alex, GhostNinja"
          className="w-full px-3 py-2 max-sm:py-3 rounded-xl bg-surface-base border border-strong text-primary text-sm font-medium focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-[box-shadow,background-color,border-color,color]"
          required
        />
        <span className="text-[11px] text-tertiary mt-0.5 block">
          Entering an existing callsign logs directly into that operator&apos;s saved progress.
        </span>
      </div>

      <div>
        <label className="block text-xs font-medium text-secondary mb-1.5 flex items-center justify-between">
          <span>Avatar</span>
          <span className="text-[11px] text-muted">
            {CYBER_AVATAR_PRESETS.find((p) => p.id === selectedAvatarId)?.name || 'Glitch Skull'}
          </span>
        </label>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {CYBER_AVATAR_PRESETS.map((avatar) => {
            const isSelected = selectedAvatarId === avatar.id;
            return (
              <button
                key={avatar.id}
                type="button"
                onClick={() => setSelectedAvatarId(avatar.id)}
                className={`group relative p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-surface-sunken border-subtle ring-2 ring-accent scale-105'
                    : 'bg-surface-base border-subtle hover:border-accent'
                }`}
                title={`${avatar.name}: ${avatar.description}`}
              >
                <img
                  src={avatar.dataUri}
                  alt={avatar.name}
                  className="w-10 h-10 object-contain rounded-lg p-0.5 transition-transform group-hover:scale-105"
                />
                <span className="text-[11px] font-medium truncate w-full text-center text-muted">
                  {avatar.name.split(' ')[0]}
                </span>
                {isSelected && (
                  <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-accent text-on-accent flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="block text-xs font-medium text-secondary mb-1">Role</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {ROLE_OPTIONS.map((r) => {
            const isSelected = selectedRole === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRole(r.id)}
                className={`p-2 rounded-lg text-left text-xs font-medium border transition-colors flex items-center gap-2 ${
                  isSelected
                    ? 'bg-accent-muted border-accent text-primary font-semibold'
                    : 'bg-surface-base border-subtle text-secondary hover:border-strong '
                }`}
              >
                <r.icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{r.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="block text-xs font-medium text-secondary mb-1">Accent color</span>
        <div className="flex items-center gap-2">
          {ACCENT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedColor(c.id)}
              className={`w-7 h-7 rounded-lg ${c.bg} flex items-center justify-center transition-transform ${
                selectedColor === c.id
                  ? 'ring-2 ring-offset-2 ring-offset-surface-card ring-accent scale-110'
                  : 'opacity-80 hover:opacity-100'
              }`}
              title={c.name}
            >
              {selectedColor === c.id && <Check className="w-3.5 h-3.5 text-primary stroke-[3]" />}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="block text-xs font-medium text-secondary mb-1">Workspace for new operators</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={workspaceMode === 'fresh'}
            onClick={() => setWorkspaceMode('fresh')}
            className={`p-3 rounded-xl border cursor-pointer transition-colors text-left ${
              workspaceMode === 'fresh'
                ? 'bg-surface-sunken border-subtle '
                : 'bg-surface-base border-subtle opacity-70 hover:opacity-100'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-xs text-primary">
              <span>Fresh start</span>
              <span className="text-[11px] px-1 rounded bg-surface-card text-secondary border border-subtle">
                Recommended
              </span>
            </div>
            <p className="text-[11px] text-tertiary mt-1 leading-snug">
              All {CATALOG_TOTAL} targets loaded with 0 solves and empty flags and notes.
            </p>
          </button>

          <button
            type="button"
            aria-pressed={workspaceMode === 'clone'}
            onClick={() => setWorkspaceMode('clone')}
            className={`p-3 rounded-xl border cursor-pointer transition-colors text-left ${
              workspaceMode === 'clone'
                ? 'bg-surface-sunken border-subtle '
                : 'bg-surface-base border-subtle opacity-70 hover:opacity-100'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-xs text-primary">
              <span>Copy current progress</span>
            </div>
            <p className="text-[11px] text-tertiary mt-1 leading-snug">
              Copies your machines, flags and notes into the new operator.
            </p>
          </button>
        </div>
      </div>

      <div className="pt-2 flex items-center justify-end gap-2 border-t border-subtle">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 max-sm:py-3 rounded-xl text-xs font-medium text-muted hover:bg-surface-sunken transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="px-5 py-2 max-sm:py-3 rounded-xl text-xs font-medium bg-accent hover:bg-accent-hover text-on-accent transition-[background-color,border-color,color,transform] active:scale-[0.97] flex items-center gap-1.5"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Log in as {operatorName.trim() || 'Operator'}</span>
        </button>
      </div>
    </form>
  );
};
