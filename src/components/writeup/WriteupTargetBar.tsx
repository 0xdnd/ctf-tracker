import React from 'react';
import { Check, Circle, Crown, Flag } from 'lucide-react';
import { CyberSelect } from '../common/CyberSelect';
import { PlatformIcon } from '../common/PlatformBadge';
import { isPlaceholderIp } from '../../utils/ipInput';
import type { WriteupReadiness } from '../../utils/writeupReadiness';
import type { Machine } from '../../types';

export type StudioLayout = 'split' | 'editor' | 'preview';

interface WriteupTargetBarProps {
  targetSelectorRef: React.RefObject<HTMLDivElement>;
  selectedMachine: Machine | undefined;
  retiredMachines: Machine[];
  soundEnabled: boolean;
  userPwned: boolean;
  rootPwned: boolean;
  readiness: WriteupReadiness;
  studioLayout: StudioLayout;
  onSelectMachine: (id: string) => void;
  onToggleUserFlag: (id: string) => void;
  onToggleRootFlag: (id: string) => void;
  onChangeLayout: (layout: StudioLayout) => void;
}

export const WriteupTargetBar: React.FC<WriteupTargetBarProps> = ({
  targetSelectorRef,
  selectedMachine,
  retiredMachines,
  soundEnabled,
  userPwned,
  rootPwned,
  readiness,
  studioLayout,
  onSelectMachine,
  onToggleUserFlag,
  onToggleRootFlag,
  onChangeLayout,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 w-full">
    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
      <div
        ref={targetSelectorRef}
        data-tour="writeup-target"
        className="flex items-center gap-1.5 bg-surface-sunken px-2.5 py-1 max-sm:py-1.5 rounded-lg border border-subtle max-sm:w-full"
      >
        <span className="text-xs font-medium text-muted flex-shrink-0">Target</span>
        <CyberSelect
          value={selectedMachine?.id || ''}
          onChange={onSelectMachine}
          options={retiredMachines.map((m) => ({
            value: m.id,
            label: `${m.name} (${m.platform})`,
            icon: <PlatformIcon platform={m.platform} className="w-3.5 h-3.5" />,
            description: `${m.ip} · ${m.difficulty}`,
          }))}
          searchable
          searchPlaceholder="Search box by name, IP..."
          variant="transparent"
          size="xs"
          triggerClassName="py-0 px-1 border-none bg-transparent hover:bg-transparent max-w-[210px] max-sm:max-w-none"
          soundEnabled={soundEnabled}
        />
      </div>

      {selectedMachine && !selectedMachine.isActive && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md border border-subtle bg-surface-sunken font-mono text-secondary">
            {selectedMachine.ip && !isPlaceholderIp(selectedMachine.ip) ? selectedMachine.ip : 'IP unset'}
          </span>
          <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md border border-subtle bg-surface-sunken text-secondary">
            {selectedMachine.os} · {selectedMachine.difficulty}
          </span>
          <button
            type="button"
            onClick={() => onToggleUserFlag(selectedMachine.id)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 sm:py-1 rounded-md border font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
              userPwned
                ? 'border-callout-success-border bg-callout-success-bg text-callout-success-fg'
                : 'border-subtle bg-surface-sunken text-muted hover:text-primary'
            }`}
            title="Toggle user.txt flag"
          >
            <Flag className="w-2.5 h-2.5" />
            <span>user.txt</span>
            {userPwned && <Check className="w-2.5 h-2.5" />}
          </button>
          <button
            type="button"
            onClick={() => onToggleRootFlag(selectedMachine.id)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 sm:py-1 rounded-md border font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
              rootPwned
                ? 'border-callout-danger-border bg-callout-danger-bg text-callout-danger-fg'
                : 'border-subtle bg-surface-sunken text-muted hover:text-primary'
            }`}
            title="Toggle root.txt flag"
          >
            <Crown className="w-2.5 h-2.5" />
            <span>root.txt</span>
            {rootPwned && <Check className="w-2.5 h-2.5" />}
          </button>
        </div>
      )}
    </div>

    {selectedMachine && !selectedMachine.isActive && (
      <div data-testid="writeup-readiness-bar" className="flex flex-wrap items-center gap-1.5 ml-auto">
        <div
          data-testid="writeup-readiness"
          className="hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded-lg border border-subtle bg-surface-sunken text-[11px]"
        >
          <span className="font-semibold text-secondary whitespace-nowrap">
            <span className="tabular-nums">{readiness.checks.filter((c) => c.ok).length}</span>/
            <span className="tabular-nums">{readiness.checks.length}</span>
            <span className="sr-only"> sections written</span>
          </span>
          <ul className="hidden xl:flex items-center gap-1.5 m-0 p-0 list-none">
            {readiness.checks.map((c) => (
              <li
                key={c.id}
                className={`inline-flex items-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                  c.ok ? 'text-callout-success-fg' : 'text-muted'
                }`}
              >
                {c.ok ? <Check className="w-3 h-3" aria-hidden="true" /> : <Circle className="w-3 h-3" aria-hidden="true" />}
                <span>{c.label}</span>
                <span className="sr-only">{c.ok ? ', done' : ', not done'}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="inline-flex items-center rounded-lg border border-subtle bg-surface-sunken p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onChangeLayout('split')}
            className={`hidden md:inline-flex items-center min-h-6 px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors ${
              studioLayout === 'split' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
            }`}
          >
            Split
          </button>
          <button
            type="button"
            onClick={() => onChangeLayout('editor')}
            className={`inline-flex items-center min-h-6 px-2 py-0.5 max-md:py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
              studioLayout === 'editor' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
            }`}
          >
            Editor
          </button>
          <button
            type="button"
            onClick={() => onChangeLayout('preview')}
            className={`inline-flex items-center min-h-6 px-2 py-0.5 max-md:py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
              studioLayout === 'preview' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
            }`}
          >
            Preview
          </button>
        </div>
      </div>
    )}
  </div>
);
