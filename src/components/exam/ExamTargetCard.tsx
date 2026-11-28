import React from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Flag, Trophy } from 'lucide-react';
import { ExamBox } from '../../utils/examComplianceUtils';
import { OsBadge } from '../common/OsBadge';
import { DifficultyBadge } from '../common/DifficultyBadge';
import { ExamEvidenceDropzone } from './ExamEvidenceDropzone';

export interface ExamTargetCardProps {
  box: ExamBox;
  isExpanded: boolean;
  activeProofTab: 'user' | 'root';
  isRabbitHole: boolean;
  rabbitHoleMinutes: number;
  onToggleExpand: (boxId: string, currentlyExpanded: boolean) => void;
  onSelectProofTab: (tab: 'user' | 'root') => void;
  onTogglePwn: (boxId: string, flagType: 'user' | 'root') => void;
  onSnoozeRabbitHole: () => void;
}

export const ExamTargetCard: React.FC<ExamTargetCardProps> = React.memo(
  ({
    box,
    isExpanded,
    activeProofTab,
    isRabbitHole,
    rabbitHoleMinutes,
    onToggleExpand,
    onSelectProofTab,
    onTogglePwn,
    onSnoozeRabbitHole,
  }) => {
    const isFullyPwned =
      (box.userPoints === 0 || box.userPwned) && (box.rootPoints === 0 || box.rootPwned);
    const effectiveProofTab: 'user' | 'root' =
      box.userPoints === 0 ? 'root' : box.rootPoints === 0 ? 'user' : activeProofTab;

    return (
      <div
        className={`p-4 rounded-2xl border bg-surface-card transition-interactive machined-edge ${
          isFullyPwned ? 'border-callout-success-border' : 'border-subtle hover:border-strong'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="min-w-0 truncate text-[11px] px-2 py-0.5 rounded font-semibold bg-surface-sunken text-secondary border border-subtle">
            {box.label}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="whitespace-nowrap text-xs font-semibold text-primary px-2 py-0.5 rounded bg-surface-sunken border border-subtle font-mono tabular-nums">
              {box.userPoints + box.rootPoints} pts total
            </span>
            <button
              aria-label={isExpanded ? 'Collapse evidence drawer' : 'Expand evidence drawer'}
              aria-expanded={isExpanded}
              type="button"
              onClick={() => onToggleExpand(box.id, isExpanded)}
              className="p-1 max-sm:p-3 rounded-lg bg-surface-sunken hover:bg-surface-hover text-muted hover:text-primary transition-interactive border border-subtle active:scale-[0.97]"
              title={isExpanded ? 'Collapse evidence drawer' : 'Expand evidence drawer'}
            >
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-semibold text-primary tracking-[-0.01em]">{box.name}</h3>
            <div className="text-[11px] text-muted flex items-center gap-2 mt-0.5">
              <span>
                IP: <strong className="font-medium text-primary font-mono tabular-nums">{box.ip}</strong>
              </span>
              <span>•</span>
              <OsBadge os={box.os} size="xs" />
            </div>
          </div>
          <DifficultyBadge difficulty={box.difficulty} size="xs" />
        </div>

        {isRabbitHole && (
          <div
            role="alert"
            data-testid={`exam-rabbit-hole-${box.id}`}
            className="mb-3 p-2 rounded-lg border border-callout-danger-border bg-callout-danger-bg text-callout-danger-fg text-xs flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Rabbit hole: {rabbitHoleMinutes}m without a flag. Pivot to another target.
            </span>
            <button
              type="button"
              onClick={onSnoozeRabbitHole}
              className="px-2 py-1 max-sm:py-2 rounded border border-callout-danger-border font-semibold transition-interactive active:scale-[0.97]"
            >
              Snooze 30m
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 mb-3">
          {box.userPoints > 0 ? (
            <button
              type="button"
              onClick={() => onTogglePwn(box.id, 'user')}
              className={`p-2 max-sm:p-3 rounded-lg border text-xs flex items-center justify-between transition-interactive active:scale-[0.97] ${
                box.userPwned
                  ? 'bg-callout-success-bg border-callout-success-border text-callout-success-fg font-medium'
                  : 'bg-surface-sunken hover:bg-surface-hover border-subtle text-muted hover:text-primary'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5" />
                <span>User Flag</span>
              </span>
              <span className="font-mono tabular-nums">
                {box.userPwned ? `✓ +${box.userPoints}` : `+${box.userPoints}`}
              </span>
            </button>
          ) : (
            <div />
          )}

          {box.rootPoints > 0 ? (
            <button
              type="button"
              onClick={() => onTogglePwn(box.id, 'root')}
              className={`p-2 max-sm:p-3 rounded-lg border text-xs flex items-center justify-between transition-interactive active:scale-[0.97] ${
                box.rootPwned
                  ? 'bg-callout-success-bg border-callout-success-border text-callout-success-fg font-medium'
                  : 'bg-surface-sunken hover:bg-surface-hover border-subtle text-muted hover:text-primary'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                <span>Root Flag</span>
              </span>
              <span className="font-mono tabular-nums">
                {box.rootPwned ? `✓ +${box.rootPoints}` : `+${box.rootPoints}`}
              </span>
            </button>
          ) : (
            <div />
          )}
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            {isExpanded && (
              <div className="pt-3 border-t border-subtle space-y-3">
                <div className="flex gap-2">
                  {box.userPoints > 0 && (
                    <button
                      type="button"
                      onClick={() => onSelectProofTab('user')}
                      className={`flex-1 py-1 max-sm:py-3 px-2 rounded-lg text-xs font-medium border transition-interactive active:scale-[0.97] ${
                        effectiveProofTab === 'user'
                          ? 'bg-accent-muted border-accent text-accent'
                          : 'bg-surface-sunken border-subtle text-muted hover:text-primary'
                      }`}
                    >
                      User Evidence ({box.userProof.flagText ? '✓' : '○'})
                    </button>
                  )}

                  {box.rootPoints > 0 && (
                    <button
                      type="button"
                      onClick={() => onSelectProofTab('root')}
                      className={`flex-1 py-1 max-sm:py-3 px-2 rounded-lg text-xs font-medium border transition-interactive active:scale-[0.97] ${
                        effectiveProofTab === 'root'
                          ? 'bg-accent-muted border-accent text-accent'
                          : 'bg-surface-sunken border-subtle text-muted hover:text-primary'
                      }`}
                    >
                      Root Evidence ({box.rootProof.flagText ? '✓' : '○'})
                    </button>
                  )}
                </div>

                <ExamEvidenceDropzone box={box} flagType={effectiveProofTab} />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  },
);
