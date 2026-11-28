import React from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { FileDown, FileText, Trophy, X } from 'lucide-react';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import type { ExamScoreResult, ExamTrack } from '../../utils/examComplianceUtils';

interface ExamVictoryBannerProps {
  visible: boolean;
  track: ExamTrack;
  scoreData: ExamScoreResult;
  onExportMarkdown: () => void;
  onDismiss: () => void;
}

export const ExamVictoryBanner: React.FC<ExamVictoryBannerProps> = ({
  visible,
  track,
  scoreData,
  onExportMarkdown,
  onDismiss,
}) => (
  <AnimatePresence>
    {visible && scoreData.isPassing && (
      <m.div
        initial={{ opacity: 0, y: -20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.96 }}
        transition={TACTICAL_SPRING}
        data-testid="exam-victory-banner"
        className="p-4 sm:p-5 rounded-2xl bg-surface-elevated border border-callout-success-border machined-edge relative overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-callout-success-bg border border-callout-success-border text-callout-success-fg flex-shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-2 py-0.5 rounded font-semibold bg-accent text-on-accent">
                  Victory confirmed
                </span>
                <span className="text-xs text-callout-success-fg font-semibold tabular-nums font-mono">
                  {scoreData.totalScore} / {scoreData.maxScore} pts achieved
                </span>
              </div>
              <h2 className="text-lg font-semibold text-primary mt-0.5 tracking-[-0.01em]">
                {track} passing threshold surpassed
              </h2>
              <p className="text-xs text-secondary mt-0.5">
                Verify every proof screenshot, <code className="font-mono">whoami</code> and network output before you export your report.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportMarkdown}
              className="px-4 py-2 max-sm:py-3 rounded-lg bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5 active:scale-[0.97] transition-interactive"
            >
              <FileDown className="w-4 h-4" />
              <span>Export report (.md)</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="p-2 max-sm:p-3 rounded-lg bg-surface-sunken hover:bg-surface-hover text-muted hover:text-primary border border-subtle active:scale-[0.97] transition-interactive"
              aria-label="Dismiss victory banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </m.div>
    )}
  </AnimatePresence>
);

interface ExamCompletionViewProps {
  candidateName: string;
  candidateCallsign: string;
  scoreData: ExamScoreResult;
  onOpenReportPreview: () => void;
  onExportMarkdown: () => void;
  onResetExam: () => void;
}

export const ExamCompletionView: React.FC<ExamCompletionViewProps> = ({
  candidateName,
  candidateCallsign,
  scoreData,
  onOpenReportPreview,
  onExportMarkdown,
  onResetExam,
}) => (
  <div
    data-testid="exam-completion-view"
    className="p-6 rounded-2xl border border-subtle bg-surface-card machined-edge space-y-6 text-center animate-in fade-in"
  >
    <div className="max-w-md mx-auto space-y-3">
      <div className="inline-flex p-3 rounded-2xl bg-surface-sunken border border-subtle text-accent mb-2">
        <Trophy className="w-8 h-8" />
      </div>
      <h1 className="text-2xl font-semibold text-primary">Exam session concluded</h1>
      <p className="text-xs text-muted leading-relaxed">
        Final score evaluation completed for candidate <strong>{candidateName} ({candidateCallsign})</strong>.
      </p>
    </div>

    <div className="max-w-xs mx-auto p-4 rounded-2xl bg-surface-sunken border border-subtle space-y-2 shadow-xs machined-edge">
      <div className="text-xs text-muted font-medium">Final score</div>
      <div className="text-3xl font-semibold font-mono text-primary tabular-nums">
        {scoreData.totalScore} / {scoreData.maxScore} pts
      </div>
      <div>
        {scoreData.isPassing ? (
          <span className="px-3 py-1 rounded text-xs font-semibold bg-callout-success-bg text-callout-success-fg border border-callout-success-border">
            Passed (threshold: {scoreData.passThreshold} pts)
          </span>
        ) : (
          <span className="px-3 py-1 rounded text-xs font-semibold bg-callout-danger-bg text-callout-danger-fg border border-callout-danger-border">
            Failed (threshold: {scoreData.passThreshold} pts)
          </span>
        )}
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
      <button
        type="button"
        onClick={onOpenReportPreview}
        className="px-5 py-2.5 max-sm:py-3.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5 transition-interactive active:scale-[0.97]"
      >
        <FileText className="w-4 h-4" />
        <span>Open report preview</span>
      </button>
      <button
        type="button"
        onClick={onExportMarkdown}
        className="px-5 py-2.5 max-sm:py-3.5 rounded-lg bg-surface-sunken hover:bg-surface-hover text-primary border border-subtle font-medium text-xs flex items-center gap-1.5 transition-interactive active:scale-[0.97]"
      >
        <FileDown className="w-4 h-4" />
        <span>Export submission report (.md)</span>
      </button>
      <button
        type="button"
        onClick={onResetExam}
        className="px-5 py-2.5 max-sm:py-3.5 rounded-lg bg-surface-sunken hover:bg-surface-hover text-secondary border border-subtle font-medium text-xs transition-interactive active:scale-[0.97]"
      >
        Start new simulation
      </button>
    </div>
  </div>
);
