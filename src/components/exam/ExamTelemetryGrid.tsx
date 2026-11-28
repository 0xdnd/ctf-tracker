import React from 'react';
import { AlertTriangle, Clock, Flame, Layers, Pause, Play, RotateCcw, Target, Zap } from 'lucide-react';
import { ExamBurndownChart } from './ExamBurndownChart';
import { formatSecondsToHms, type PacingAnalysis } from '../../utils/examPacingUtils';
import type { BurndownSeries } from '../../utils/examBurndown';
import type { ExamScoreResult, ExamScoringMode } from '../../utils/examComplianceUtils';

interface ExamTelemetryGridProps {
  status: 'running' | 'paused';
  scoringMode: ExamScoringMode;
  scoreData: ExamScoreResult;
  currentRemaining: number;
  pacing: PacingAnalysis;
  burndownSeries: BurndownSeries | null;
  chartNowMs: number;
  onToggleTimer: () => void;
  onResetExam: () => void;
}

export const ExamTelemetryGrid: React.FC<ExamTelemetryGridProps> = ({
  status,
  scoringMode,
  scoreData,
  currentRemaining,
  pacing,
  burndownSeries,
  chartNowMs,
  onToggleTimer,
  onResetExam,
}) => (
  <>
    {/* Telemetry Numbers Grid */}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {/* Card 1: Score Counter */}
      <div
        data-tour="exam-room-score"
        className="p-3.5 sm:p-4 rounded-lg bg-surface-card border border-strong flex items-center justify-between gap-3 shadow-xs machined-edge sm:col-span-2 lg:col-span-1"
      >
        <div>
          <span className="text-xs text-muted font-medium">Total exam score</span>
          <div data-testid="exam-score-display" className="flex items-baseline gap-1 mt-0.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                scoreData.isPassing ? 'text-callout-success-fg' : 'text-primary'
              }`}
            >
              {scoreData.totalScore}
            </span>
            <span className="text-muted text-xs font-mono tabular-nums">/ {scoreData.maxScore} pts</span>
          </div>
          <span data-testid="exam-scoring-mode" className="mt-1 block text-[11px] text-muted">
            Scoring:{' '}
            <span className="font-medium text-secondary">
              {scoringMode === 'weighted' ? 'Scaled by difficulty' : 'Official, fixed points'}
            </span>
          </span>
        </div>
        <div className="text-right">
          {scoreData.isPassing ? (
            <span className="text-xs font-medium text-callout-success-fg px-2 py-0.5 rounded bg-callout-success-bg border border-callout-success-border">
              Passed
            </span>
          ) : (
            <span className="text-xs font-medium text-secondary px-2 py-0.5 rounded bg-surface-sunken border border-subtle font-mono tabular-nums">
              {scoreData.pointsNeeded} pts needed
            </span>
          )}
        </div>
      </div>

      {/* Card 2: Countdown Timer */}
      <div
        data-tour="exam-room-clock"
        className="p-4 sm:p-5 rounded-lg bg-surface-card border border-strong flex items-center justify-between gap-4 shadow-md machined-edge sm:col-span-2 lg:col-span-1 order-first"
      >
        <div className="min-w-0">
          <span className="text-xs text-muted font-medium flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Countdown clock</span>
          </span>
          <div
            data-testid="exam-countdown-timer"
            className="text-4xl min-[420px]:text-5xl sm:text-6xl lg:text-[2rem] xl:text-5xl 2xl:text-6xl font-semibold font-mono text-primary mt-1 tabular-nums leading-none flex-shrink-0"
          >
            {formatSecondsToHms(currentRemaining)}
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="exam-timer-toggle-btn"
            onClick={onToggleTimer}
            className={`p-2 max-sm:p-3 rounded-lg border transition-interactive active:scale-[0.97] ${
              status === 'running'
                ? 'bg-surface-card border-subtle text-secondary hover:bg-surface-hover'
                : 'bg-accent border-accent text-on-accent'
            }`}
            title={status === 'running' ? 'Pause exam' : 'Resume exam'}
            aria-label={status === 'running' ? 'Pause exam' : 'Resume exam'}
          >
            {status === 'running' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            data-testid="exam-timer-reset-btn"
            onClick={onResetExam}
            className="p-2 max-sm:p-3 rounded-lg bg-surface-card hover:bg-surface-hover border border-subtle text-muted hover:text-primary active:scale-[0.97] transition-interactive"
            title="Reset exam session"
            aria-label="Reset exam session"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    {/* Pacing cards + burn-down chart */}
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 lg:col-span-1">
        <div className="p-3.5 rounded-lg bg-surface-card border border-strong shadow-xs machined-edge">
          <span className="text-xs text-muted font-medium flex items-center gap-1">
            <Flame className="w-3 h-3" />
            <span>Velocity pacing</span>
          </span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-xl font-semibold font-mono text-primary tabular-nums">
              {pacing.paceWarmingUp ? '--' : pacing.currentPacePtsPerHour}
            </span>
            <span className="text-[11px] text-muted" data-testid="exam-pace-hint">
              {pacing.paceWarmingUp ? 'warming up (needs 10 min)' : 'pts / hr current'}
            </span>
          </div>
          <div className="text-[11px] text-muted mt-1">
            Required: <span className="font-mono tabular-nums">{pacing.requiredPacePtsPerHour}</span> pts/hr
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-surface-card border border-strong shadow-xs machined-edge">
          <span className="text-xs text-muted font-medium flex items-center gap-1">
            <Layers className="w-3 h-3" />
            <span>Target budget</span>
          </span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-xl font-semibold font-mono text-primary tabular-nums">
              {pacing.unrootedBoxesCount}
            </span>
            <span className="text-[11px] text-muted">unrooted targets</span>
          </div>
          <div className="text-[11px] text-muted mt-1">
            ~<span className="font-mono tabular-nums">{Math.round(pacing.timeRemainingPerUnrootedBoxSeconds / 60)}</span>m per box
          </div>
        </div>
      </div>

      <div className="p-3.5 rounded-lg bg-surface-card border border-strong shadow-xs machined-edge lg:col-span-2">
        <span className="text-xs text-muted font-medium flex items-center gap-1 mb-2">
          <Target className="w-3 h-3" />
          <span>Burn-down to pass</span>
        </span>
        {burndownSeries ? (
          <ExamBurndownChart
            series={burndownSeries}
            nowMs={chartNowMs}
            currentPoints={scoreData.totalScore}
            remainingSeconds={currentRemaining}
          />
        ) : null}
      </div>
    </div>

    {/* Pacing Recommendation Strip */}
    <div className="p-2.5 rounded-lg bg-surface-card border border-strong text-xs text-secondary flex items-center gap-2">
      <Zap className="w-4 h-4 text-muted flex-shrink-0" />
      <span className="text-[11px] leading-snug">
        <strong className="font-medium">Guidance:</strong> {pacing.recommendation}
      </span>
    </div>

    {/* Compliance Warning if flags lack proofs */}
    {scoreData.complianceIssues.length > 0 && scoreData.totalScore > 0 && (
      <div className="p-3 rounded-lg bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg text-xs flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-callout-warn-fg flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="font-semibold flex items-center gap-2">
            <span>Proof compliance: {scoreData.complianceIssues.length} items missing</span>
          </div>
          <p className="text-[11px] text-callout-warn-fg mt-0.5">
            Every flag needs a proof screenshot plus <code className="font-mono">whoami</code> and network configuration (
            <code className="font-mono">ip a</code> or <code className="font-mono">ipconfig</code>) output. Expand a target below to attach evidence.
          </p>
        </div>
      </div>
    )}
  </>
);
