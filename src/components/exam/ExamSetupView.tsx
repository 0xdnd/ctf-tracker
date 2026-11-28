import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Play, Shuffle, Target, User } from 'lucide-react';
import { PageHeader } from '../common/PageHeader';
import { CyberButton } from '../common/CyberButton';
import { OsBadge } from '../common/OsBadge';
import { DifficultyBadge } from '../common/DifficultyBadge';
import {
  EXAM_TRACK_CONFIGS,
  supportsWeightedScoring,
  type ExamBox,
  type ExamTrack,
} from '../../utils/examComplianceUtils';
import type { ExamScoringMode } from '../../utils/examComplianceUtils';
import { normalizeExamSeed } from '../../utils/examTargetSelection';

const formatExamLength = (sec: number): string => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (!m && h >= 48 && h % 24 === 0) return `${h / 24} days`;
  return `${h} hours${m ? ` ${m} min` : ''}`;
};

interface ExamSetupViewProps {
  track: ExamTrack;
  boxes: ExamBox[];
  candidateName: string;
  candidateCallsign: string;
  osid: string;
  scoringMode: ExamScoringMode;
  seed: string;
  seedDraft: string;
  onSelectTrack: (t: ExamTrack) => void;
  onStartExam: () => void;
  onUpdateCandidateInfo: (patch: { candidateName?: string; candidateCallsign?: string; osid?: string }) => void;
  onSetScoringMode: (mode: ExamScoringMode) => void;
  onRerollTargets: () => void;
  onSeedDraftChange: (val: string) => void;
  onApplySeedDraft: () => void;
}

export const ExamSetupView: React.FC<ExamSetupViewProps> = ({
  track,
  boxes,
  candidateName,
  candidateCallsign,
  osid,
  scoringMode,
  seed,
  seedDraft,
  onSelectTrack,
  onStartExam,
  onUpdateCandidateInfo,
  onSetScoringMode,
  onRerollTargets,
  onSeedDraftChange,
  onApplySeedDraft,
}) => (
  <div data-testid="exam-setup-view" className="space-y-6 animate-in fade-in duration-200">
    <PageHeader
      title="Exam Simulator"
      description={`Timed practice across ${Object.keys(EXAM_TRACK_CONFIGS).length} certification tracks (${Object.keys(EXAM_TRACK_CONFIGS).join(', ')}) with scoring, pacing and an evidence checklist.`}
      icon={<GraduationCap />}
      primaryAction={
        <CyberButton
          variant="primary"
          size="md"
          data-testid="exam-start-btn"
          data-tour="exam-start"
          className="max-sm:h-11 max-sm:flex-1"
          iconLeft={<Play className="w-3.5 h-3.5 fill-current" />}
          onClick={onStartExam}
        >
          Launch {track} exam clock
        </CyberButton>
      }
    />

    {/* Track Selection Cards */}
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="text-sm font-semibold text-primary">Select certification ruleset</h2>
        <span className="text-[11px] text-muted">Matches the official syllabus scoring</span>
      </div>

      <div data-tour="exam-tracks" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">
        {(Object.keys(EXAM_TRACK_CONFIGS) as ExamTrack[]).map((t) => {
          const conf = EXAM_TRACK_CONFIGS[t];
          const isSelected = track === t;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={isSelected}
              data-testid={`exam-track-select-${t.toLowerCase()}`}
              onClick={() => onSelectTrack(t)}
              className={`flex h-full w-full cursor-pointer flex-col p-4 rounded-2xl border text-left transition-interactive active:scale-[0.97] machined-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isSelected ? 'bg-accent-muted border-accent ring-1 ring-accent' : 'bg-surface-card border-strong hover:border-accent'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-surface-sunken text-secondary border border-subtle">
                    {t}
                  </span>
                  {conf.scoringNote && (
                    <span
                      data-testid={`exam-track-note-${t.toLowerCase()}`}
                      className="inline-block whitespace-nowrap text-[11px] font-medium px-1.5 py-0.5 rounded bg-surface-sunken text-secondary border border-subtle"
                    >
                      {conf.scoringNote}
                    </span>
                  )}
                </div>
                <span className="whitespace-nowrap text-[11px] font-medium text-muted font-mono tabular-nums">
                  {conf.scoringModel === 'objective' ? 'Pass: all objectives' : `Pass: ${conf.passThreshold} pts`}
                </span>
              </div>

              <h3 className="mb-1 text-sm font-semibold text-primary">{conf.name}</h3>
              <p className="text-xs text-secondary mb-3 leading-relaxed">{conf.description}</p>

              <div className="mt-auto flex flex-col gap-1 border-t border-subtle pt-2 text-[11px] text-muted">
                <span className="font-mono tabular-nums">
                  <span className="text-sm font-semibold text-primary">{formatExamLength(conf.durationSeconds)}</span>
                  {conf.reportWindowSeconds ? ` + ${Math.round(conf.reportWindowSeconds / 3600)}h report` : ''}
                </span>
                <span>{conf.targetSummary}</span>
              </div>
            </button>
          );
        })}
      </div>

      {track === 'OSCP' && (
        <div className="p-3 rounded-xl bg-surface-sunken border border-subtle text-xs text-secondary flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-primary font-semibold">From 1 Dec 2026</strong> OSCP+ uses a scaled score (
            <span className="font-mono tabular-nums">100–500</span>, <span className="font-mono tabular-nums">400</span> to pass). This mock tracks the raw 100 points.
          </span>
          <Link to="/oscp-points-calculator/" className="text-accent font-medium hover:underline whitespace-nowrap">
            Open OSCP+ points calculator →
          </Link>
        </div>
      )}
    </div>

    {/* Candidate Profile & Configuration */}
    <div data-tour="exam-candidate" className="space-y-4 pt-2">
      <h2 className="text-sm font-semibold text-primary flex items-center gap-1.5">
        <User className="w-4 h-4 text-muted" />
        <span>2. Candidate identity and lab parameters</span>
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <label htmlFor="candidate-name" className="block text-[11px] text-muted mb-1">
            Candidate full name
          </label>
          <input
            id="candidate-name"
            name="candidateName"
            type="text"
            value={candidateName}
            onChange={(e) => onUpdateCandidateInfo({ candidateName: e.target.value })}
            className="w-full bg-surface-sunken border border-subtle rounded-lg px-3 py-1.5 text-primary text-xs focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
            placeholder="Your name"
          />
        </div>

        <div>
          <label htmlFor="candidate-callsign" className="block text-[11px] text-muted mb-1">
            Candidate callsign
          </label>
          <input
            id="candidate-callsign"
            name="candidateCallsign"
            type="text"
            value={candidateCallsign}
            onChange={(e) => onUpdateCandidateInfo({ candidateCallsign: e.target.value })}
            className="w-full bg-surface-sunken border border-subtle rounded-lg px-3 py-1.5 text-primary text-xs focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
            placeholder="Your callsign"
          />
        </div>

        <div>
          <label htmlFor="candidate-osid" className="block text-[11px] text-muted mb-1">
            OffSec OSID or HTB ID
          </label>
          <input
            id="candidate-osid"
            name="osid"
            type="text"
            value={osid}
            onChange={(e) => onUpdateCandidateInfo({ osid: e.target.value })}
            className="w-full bg-surface-sunken border border-subtle rounded-lg px-3 py-1.5 text-primary text-xs focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
            placeholder="Your ID"
          />
        </div>
      </div>

      {/* Scoring mode */}
      <div className="pt-2 space-y-2" data-testid="exam-scoring-options">
        <p className="text-[11px] text-muted">
          Scoring: <strong className="font-medium text-secondary">{scoringMode === 'weighted' ? 'Weighted by difficulty' : 'Official'}</strong>
        </p>
        {supportsWeightedScoring(track) && (
          <div>
            <label className="flex items-center gap-2 max-md:min-h-8 cursor-pointer text-xs text-secondary">
              <input
                type="checkbox"
                data-testid="exam-weighted-toggle"
                checked={scoringMode === 'weighted'}
                onChange={(e) => onSetScoringMode(e.target.checked ? 'weighted' : 'official')}
                className="rounded border-strong bg-surface-sunken text-accent focus-visible:ring-2 focus-visible:ring-accent h-6 w-6"
              />
              <span className="font-medium text-secondary">Weight points by difficulty</span>
            </label>
            <p className="mt-1 text-[11px] text-muted pl-6">
              {track === 'OSCP'
                ? 'Redistributes the 60 standalone points (Easy 1, Medium 1.5, Hard 2, Insane 2.5). The Active Directory set (10, 10 and 20 points per machine) and the 70-point pass mark are unchanged.'
                : 'Redistributes the 100 points across the web apps by difficulty (Easy 1, Medium 1.5, Hard 2, Insane 2.5). The pass mark stays at 85%.'}
            </p>
          </div>
        )}
        {track === 'OSCP' && (
          <p className="text-[11px] text-muted">
            <Link
              to="/oscp-points-calculator"
              data-testid="exam-oscp-calculator-link"
              className="text-secondary underline underline-offset-2 hover:text-primary max-md:inline-block max-md:py-1.5 max-md:-my-1.5"
            >
              Open the OSCP points calculator
            </Link>{' '}
            to check a flag combination against the current rules.
          </p>
        )}
      </div>
    </div>

    {/* Target Set Preview */}
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary flex items-center gap-1.5">
          <Target className="w-4 h-4 text-muted" />
          <span>3. Mock target set ({boxes.length} machines)</span>
        </h2>
        <button
          type="button"
          data-testid="exam-reroll-btn"
          onClick={onRerollTargets}
          className="px-2.5 py-1 max-sm:py-3 rounded-lg bg-surface-sunken hover:bg-surface-hover text-secondary text-xs font-medium border border-subtle flex items-center gap-1 active:scale-[0.97] transition-interactive"
        >
          <Shuffle className="w-3.5 h-3.5" />
          <span>Re-roll targets</span>
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-2 text-xs">
        <div>
          <label htmlFor="exam-seed" className="block text-[11px] text-muted mb-1">
            Roll seed (same seed, catalog and solved set give the same machines)
          </label>
          <input
            id="exam-seed"
            name="examSeed"
            type="text"
            data-testid="exam-seed-input"
            value={seedDraft}
            maxLength={16}
            spellCheck={false}
            onChange={(e) => onSeedDraftChange(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onApplySeedDraft();
            }}
            className="w-40 bg-surface-sunken border border-subtle rounded-lg px-3 py-1.5 text-primary text-xs font-mono tracking-wider focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
          />
        </div>
        <button
          type="button"
          data-testid="exam-seed-apply-btn"
          onClick={onApplySeedDraft}
          disabled={normalizeExamSeed(seedDraft) === seed}
          className="px-2.5 py-1.5 max-sm:py-3 rounded-lg bg-surface-sunken hover:bg-surface-hover text-secondary text-xs font-medium border border-subtle disabled:opacity-50 active:scale-[0.97] transition-interactive"
        >
          Use seed
        </button>
        <span className="text-[11px] text-muted pb-2">
          Current seed: <strong data-testid="exam-seed-display" className="font-mono text-primary tracking-wider">{seed}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {boxes.map((b) => (
          <div key={b.id} className="p-3 rounded-lg bg-surface-sunken border border-subtle text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-primary truncate">{b.name}</span>
              <DifficultyBadge difficulty={b.difficulty} size="xs" />
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>
                IP: <strong className="font-medium text-primary font-mono tabular-nums">{b.ip}</strong>
              </span>
              <OsBadge os={b.os} size="xs" />
            </div>
            <div className="text-[11px] text-muted pt-1 border-t border-subtle flex items-center justify-between">
              <span>{b.label}</span>
              <span className="font-semibold text-secondary font-mono tabular-nums">{b.userPoints + b.rootPoints} pts</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);
