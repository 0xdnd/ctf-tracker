import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Link, useLocation } from 'react-router-dom';
import { confirmAction } from '../store/useConfirmStore';
import { m, AnimatePresence } from 'framer-motion';
import { 
  GraduationCap, 
  Play, 
  Pause, 
  RotateCcw, 
  Shuffle, 
  ShieldCheck, 
  AlertTriangle, 
  Clock, 
  FileDown, 
  FileText,
  Terminal,
  Trophy,
  Coffee,
  Zap,
  Target,
  User,
  Layers,
  Flame,
  Network,
  X
} from 'lucide-react';
import { useExamStore } from '../store/examStore';
import { useCtfStore } from '../store/useCtfStore';
import { getLoadedMachinesCatalog, loadMachinesCatalog } from '../data/loadMachinesCatalog';
import { normalizeExamSeed } from '../utils/examTargetSelection';
import type { Machine } from '../types';
import { OsBadge } from '../components/common/OsBadge';
import { DifficultyBadge } from '../components/common/DifficultyBadge';
import { triggerRootCelebration } from '../utils/helpers';
import { playCyberAlert } from '../utils/audioAlerts';
import { 
  ExamTrack, 
  ExamSessionState,
  EXAM_TRACK_CONFIGS,
  calculateExamScore, 
  generateExamReportMarkdown,
  isActiveDirectoryBox,
  supportsWeightedScoring} from '../utils/examComplianceUtils';
import { computeExamPacing, formatSecondsToHms } from '../utils/examPacingUtils';
import { ExamTargetCard } from '../components/exam/ExamTargetCard';
import { ExamBurndownChart } from '../components/exam/ExamBurndownChart';
import { buildBurndownSeries, resolveChartWindow, readPersistedChartExpiry } from '../utils/examBurndown';
import { PageHeader } from '../components/common/PageHeader';
import { CyberButton } from '../components/common/CyberButton';
import { ExamBioBreakModal } from '../components/exam/ExamBioBreakModal';
import { ExamReportModal } from '../components/exam/ExamReportModal';
import { ExamPivotGraphPanel } from '../components/exam/ExamPivotGraphPanel';
import { useExamRabbitHole } from '../hooks/useExamRabbitHole';
import { TACTICAL_SPRING } from '../utils/motionTokens';

const formatExamLength = (sec: number): string => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (!m && h >= 48 && h % 24 === 0) return `${h / 24} days`;
  return `${h} hours${m ? ` ${m} min` : ''}`;
};

export const ExamSimulatorPage: React.FC = () => {
  const {
    id,
    track,
    status,
    boxes,
    startedAt,
    examExpiresAt,
    lastExpiresAt,
    totalDurationSeconds,
    timerPausedRemainingSeconds,
    activeBreak,
    milestones,
    scratchNotes,
    seed,
    scoringMode,
    findings,
    candidateName,
    candidateCallsign,
    osid,
    startExam,
    pauseExam,
    resumeExam,
    resetExam,
    setTrack,
    shuffleTargets,
    togglePwn,
    setCandidateInfo,
    setScratchNotes,
    setScoringMode,
    setSeed,
    getRemainingSeconds,
    getBreakRemainingSeconds,
    getPassingStatus,
  } = useExamStore(
    useShallow((s) => ({
      id: s.id,
      track: s.track,
      status: s.status,
      boxes: s.boxes,
      startedAt: s.startedAt,
      examExpiresAt: s.examExpiresAt,
      lastExpiresAt: s.lastExpiresAt,
      totalDurationSeconds: s.totalDurationSeconds,
      timerPausedRemainingSeconds: s.timerPausedRemainingSeconds,
      remainingSeconds: s.remainingSeconds,
      activeBreak: s.activeBreak,
      breakHistory: s.breakHistory,
      milestones: s.milestones,
      scratchNotes: s.scratchNotes,
      seed: s.seed,
      scoringMode: s.scoringMode,
      findings: s.findings,
      candidateName: s.candidateName,
      candidateCallsign: s.candidateCallsign,
      osid: s.osid,
      startExam: s.startExam,
      pauseExam: s.pauseExam,
      resumeExam: s.resumeExam,
      resetExam: s.resetExam,
      setTrack: s.setTrack,
      shuffleTargets: s.shuffleTargets,
      submitFlag: s.submitFlag,
      togglePwn: s.togglePwn,
      setCandidateInfo: s.setCandidateInfo,
      setScratchNotes: s.setScratchNotes,
      setScoringMode: s.setScoringMode,
      setSeed: s.setSeed,
      getRemainingSeconds: s.getRemainingSeconds,
      getBreakRemainingSeconds: s.getBreakRemainingSeconds,
      getScore: s.getScore,
      getPassingStatus: s.getPassingStatus,
      tick: s.tick,
    }))
  );

  // Machine pool for target rolls: the lazy catalog chunk plus the user custom machines. The store never
  // imports the catalog; the page loads it and passes it (with the solved ids) into the store actions.
  const [catalog, setCatalog] = useState<Machine[] | null>(() => getLoadedMachinesCatalog());
  const location = useLocation();
  const userMachines = useCtfStore((s) => s.machines);
  useEffect(() => {
    if (catalog) return;
    let cancelled = false;
    loadMachinesCatalog()
      .then((loaded) => {
        if (!cancelled) setCatalog(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [catalog]);
  const pool = useMemo<Machine[] | undefined>(() => {
    if (!catalog) return undefined;
    const known = new Set(catalog.map((m) => m.id));
    return [...catalog, ...userMachines.filter((m) => m.isCustom && !known.has(m.id))];
  }, [catalog, userMachines]);
  const solvedKey = useMemo(
    () =>
      userMachines
        .filter((m) => m.status === 'completed' || Boolean(m.rootPwnedAt))
        .map((m) => m.id)
        .sort()
        .join(','),
    [userMachines]
  );
  const solvedIds = useMemo(() => (solvedKey ? solvedKey.split(',') : []), [solvedKey]);

  // Support ?track=CPTS / ?track=OSCP deep-linking on the idle setup screen
  useEffect(() => {
    if (!location.search || status !== 'idle') return;
    const rawTrack = new URLSearchParams(location.search).get('track')?.trim().toUpperCase();
    if (rawTrack && rawTrack in EXAM_TRACK_CONFIGS && rawTrack !== useExamStore.getState().track) {
      setTrack(rawTrack as ExamTrack, pool, solvedIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, status]);

  // Once the catalog is available (or the solved set changes) re-roll the idle preview from the current seed.
  useEffect(() => {
    if (!pool || status !== 'idle') return;
    const current = useExamStore.getState();
    current.setSeed(current.seed, pool, solvedIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, solvedKey, status]);

  const [seedDraft, setSeedDraft] = useState(seed);
  useEffect(() => {
    setSeedDraft(seed);
  }, [seed]);

  const applySeedDraft = () => {
    const normalized = normalizeExamSeed(seedDraft);
    if (!normalized) {
      setSeedDraft(seed);
      return;
    }
    setSeed(normalized, pool, solvedIds);
  };

  // Expanded box card for evidence dropzones
  const [expandedBoxId, setExpandedBoxId] = useState<string | null>(null);
  const [activeProofTab, setActiveProofTab] = useState<'user' | 'root'>('user');
  const [workspaceTab, setWorkspaceTab] = useState<'targets' | 'graph'>('targets');
  const examCustomNodeCount = useExamStore((s) => (s.examCustomNodes || []).length);
  const examGraphEdgeCount = useExamStore((s) => (s.examGraphEdges || []).length);

  const rabbitHole = useExamRabbitHole();
  const setActiveBox = useExamStore((s) => s.setActiveBox);
  const snoozeRabbitHole = useExamStore((s) => s.snoozeRabbitHole);

  // Bio-Break Modal visibility
  const [isBioBreakModalOpen, setIsBioBreakModalOpen] = useState(false);

  // Exam Report Generator Modal visibility
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Victory celebration state
  const [showVictoryBanner, setShowVictoryBanner] = useState(false);
  const prevIsPassingRef = useRef(false);

  // Score & passing status
  const scoreData = useMemo(() => {
    return calculateExamScore(track, boxes);
  }, [track, boxes]);

  const passingStatus = getPassingStatus();
  const currentRemaining = getRemainingSeconds();
  const trackConfig = EXAM_TRACK_CONFIGS[track] || EXAM_TRACK_CONFIGS.OSCP;

  const handleResetExam = async () => {
    const ok = await confirmAction({
      title: 'Reset this exam session?',
      body: 'Timer, flags, screenshots and notes for the current simulation will be cleared. This cannot be undone. The same machines (same seed) come back; use Re-roll targets on the setup screen for a new set.',
      confirmLabel: 'Reset exam',
      tone: 'danger',
    });
    if (ok) resetExam(track, pool, solvedIds);
  };

  // Dynamic Pacing Telemetry: refreshes once per elapsed minute (never 1Hz) so warmup & velocity stay accurate
  const elapsedMinuteBucket = Math.floor(Math.max(0, totalDurationSeconds - currentRemaining) / 60);
  const pacing = useMemo(() => {
    return computeExamPacing(
      {
        examStartedAt: startedAt,
        examExpiresAt,
        timerPausedRemainingSeconds,
        totalDurationSeconds,
        boxes,
      },
      {
        totalScore: scoreData.totalScore,
        passThreshold: scoreData.passThreshold,
      },
      Date.now(),
      trackConfig
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- elapsedMinuteBucket refreshes pacing once per minute
  }, [startedAt, examExpiresAt, timerPausedRemainingSeconds, totalDurationSeconds, boxes, scoreData, trackConfig, elapsedMinuteBucket]);

  // Burn-down series: memoized on boxes/session only (NOT on the 1Hz tick) so the
  // step path never re-renders; only the "now" marker moves.
  // While paused examExpiresAt is null; use lastExpiresAt from the store (with fallback to persisted cache)
  // so the chart window stays stably anchored on the wall-clock axis across pauses and reloads.
  const resolvedLastExpiresAt = examExpiresAt ?? lastExpiresAt ?? (startedAt ? readPersistedChartExpiry(startedAt) : null);
  const chartWindow = startedAt
    ? resolveChartWindow({
        startedAt,
        examExpiresAt,
        lastExpiresAt: resolvedLastExpiresAt,
        totalDurationSeconds,
        timerPausedRemainingSeconds,
        currentRemainingSeconds: currentRemaining,
        boxes,
      })
    : null;
  const chartExpiresAt = chartWindow ? chartWindow.end : null;
  const burndownSeries = useMemo(() => {
    if (!startedAt || !chartExpiresAt) return null;
    return buildBurndownSeries(boxes, startedAt, chartExpiresAt, scoreData.passThreshold, {
      track,
    });
  }, [boxes, startedAt, chartExpiresAt, scoreData.passThreshold, track]);
  const chartNowMs = chartWindow ? chartWindow.nowMs : 0;

  // Victory Celebration Trigger when passing threshold is first reached
  useEffect(() => {
    if (scoreData.isPassing && !prevIsPassingRef.current && status !== 'idle') {
      setShowVictoryBanner(true);
      triggerRootCelebration();
      playCyberAlert('victory_fanfare');
    }
    prevIsPassingRef.current = scoreData.isPassing;
  }, [scoreData.isPassing, status]);

  // Open report preview modal without triggering an unsolicited download
  const handleOpenReportPreview = () => {
    setIsReportModalOpen(true);
  };

  // Explicit Markdown file download action (decoupled from opening the preview modal)
  const handleDownloadQuickMarkdown = () => {
    const sessionPayload: ExamSessionState = {
      id,
      track,
      candidateName,
      candidateCallsign,
      osid,
      examStartedAt: startedAt || Date.now(),
      examDurationSeconds: totalDurationSeconds,
      examExpiresAt,
      isTimerRunning: status === 'running',
      timerPausedRemainingSeconds,
      boxes,
      scratchNotes,
      findings,
    };
    const md = generateExamReportMarkdown(sessionPayload);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track}_EXAM_REPORT_${candidateCallsign || 'candidate'}_${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    try {
      a.click();
    } catch {
      // jsdom may not implement anchor navigation; the download click is best-effort.
    } finally {
      document.body.removeChild(a);
    }
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleToggleBoxExpand = useCallback(
    (boxId: string, currentlyExpanded: boolean) => {
      if (!currentlyExpanded) {
        setActiveBox(boxId);
        setActiveProofTab('user');
      }
      setExpandedBoxId(currentlyExpanded ? null : boxId);
    },
    [setActiveBox],
  );

  const handleSnoozeRabbitHole = useCallback(() => {
    snoozeRabbitHole();
  }, [snoozeRabbitHole]);

  // Toggle Timer Play / Pause
  const handleToggleTimer = () => {
    if (status === 'running') {
      pauseExam();
    } else if (status === 'paused') {
      resumeExam();
    }
  };

  // Handle Starting the Exam from Pre-flight Setup
  const handleStartExam = () => {
    startExam(track, { candidateName, candidateCallsign, osid }, pool, solvedIds);
  };

  // Separate Active Directory boxes from Standalones
  const adBoxes = useMemo(() => {
    return boxes.filter((b) => isActiveDirectoryBox(b));
  }, [boxes]);

  const standaloneBoxes = useMemo(() => {
    return boxes.filter((b) => !isActiveDirectoryBox(b));
  }, [boxes]);

  return (
    <div
      className="w-full space-y-6 pb-12"
      data-testid="exam-simulator-page"
    >
      {/* ================================================================= */}
      {/* VICTORY CELEBRATION MODAL / BANNER                                */}
      {/* ================================================================= */}
      <AnimatePresence>
        {showVictoryBanner && scoreData.isPassing && (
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
                  onClick={handleDownloadQuickMarkdown}
                  className="px-4 py-2 max-sm:py-3 rounded-lg bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5 active:scale-[0.97] transition-interactive"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Export report (.md)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVictoryBanner(false)}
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

      {/* ================================================================= */}
      {/* 1. SETUP / PRE-FLIGHT VIEW (status === 'idle')                     */}
      {/* ================================================================= */}
      {status === 'idle' && (
        <div
          data-testid="exam-setup-view"
          className="space-y-6 animate-in fade-in duration-200"
        >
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
                onClick={handleStartExam}
              >
                Launch {track} exam clock
              </CyberButton>
            }
          />

          {/* Track Selection Cards */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-sm font-semibold text-primary">
                Select certification ruleset
              </h2>
              <span className="text-[11px] text-muted">
                Matches the official syllabus scoring
              </span>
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
                    onClick={() => setTrack(t, pool, solvedIds)}
                    className={`flex h-full w-full cursor-pointer flex-col p-4 rounded-2xl border text-left transition-interactive active:scale-[0.97] machined-edge focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
 isSelected
? 'bg-accent-muted border-accent ring-1 ring-accent'
: 'bg-surface-card border-strong hover:border-accent'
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

                    <h3 className="mb-1 text-sm font-semibold text-primary">
                      {conf.name}
                    </h3>
                    <p className="text-xs text-secondary mb-3 leading-relaxed">
                      {conf.description}
                    </p>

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
                  <strong className="text-primary font-semibold">From 1 Dec 2026</strong> OSCP+ uses a scaled score (<span className="font-mono tabular-nums">100–500</span>, <span className="font-mono tabular-nums">400</span> to pass). This mock tracks the raw 100 points.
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
                  onChange={(e) => setCandidateInfo({ candidateName: e.target.value })}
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
                  onChange={(e) => setCandidateInfo({ candidateCallsign: e.target.value })}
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
                  onChange={(e) => setCandidateInfo({ osid: e.target.value })}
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
                      onChange={(e) => setScoringMode(e.target.checked ? 'weighted' : 'official', pool, solvedIds)}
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
                onClick={() => shuffleTargets(pool, solvedIds)}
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
                  onChange={(e) => setSeedDraft(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applySeedDraft();
                  }}
                  className="w-40 bg-surface-sunken border border-subtle rounded-lg px-3 py-1.5 text-primary text-xs font-mono tracking-wider focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors"
                />
              </div>
              <button
                type="button"
                data-testid="exam-seed-apply-btn"
                onClick={applySeedDraft}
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
                <div
                  key={b.id}
                  className="p-3 rounded-lg bg-surface-sunken border border-subtle text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-primary truncate">{b.name}</span>
                    <DifficultyBadge difficulty={b.difficulty} size="xs" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>IP: <strong className="font-medium text-primary font-mono tabular-nums">{b.ip}</strong></span>
                    <OsBadge os={b.os} size="xs" />
                  </div>
                  <div className="text-[11px] text-muted pt-1 border-t border-subtle flex items-center justify-between">
                    <span>{b.label}</span>
                    <span className="font-semibold text-secondary font-mono tabular-nums">
                      {b.userPoints + b.rootPoints} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. ACTIVE COCKPIT VIEW (status === 'running' | 'paused')          */}
      {/* ================================================================= */}
      {(status === 'running' || status === 'paused') && (
        <div
          data-testid="exam-active-cockpit"
          className="space-y-6 animate-in fade-in duration-200"
        >
          {/* Top Telemetry & Control HUD */}
          <div className="space-y-4">
            <PageHeader
              title={trackConfig.name}
              description={
                [
                  candidateName.trim() || candidateCallsign.trim()
                    ? `Candidate ${[candidateName.trim(), candidateCallsign.trim() ? `(${candidateCallsign.trim()})` : ''].filter(Boolean).join(' ')}`
                    : null,
                  osid.trim() ? `OSID ${osid.trim()}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || trackConfig.targetSummary
              }
              icon={<GraduationCap />}
              overflowAnchor="exam-room-menu"
              actions={
                <CyberButton
                  variant="secondary"
                  size="md"
                  data-testid="exam-open-bio-break-btn"
                  data-tour="exam-room-break"
                  onClick={() => setIsBioBreakModalOpen(true)}
                  title="Open the bio-break manager"
                  iconLeft={<Coffee className="w-3.5 h-3.5" />}
                >
                  <span>{activeBreak.isActive ? 'Active break' : 'Bio break'}</span>
                  {activeBreak.isActive && (
                    <span className="ml-1 font-mono tabular-nums text-callout-warn-fg">
                      ({formatSecondsToHms(getBreakRemainingSeconds())})
                    </span>
                  )}
                </CyberButton>
              }
              primaryAction={
                <CyberButton
                  variant="secondary"
                  size="md"
                  data-testid="exam-export-report-btn"
                  className="max-sm:h-11 max-sm:flex-1"
                  onClick={handleOpenReportPreview}
                  title="Preview submission report and export options"
                  iconLeft={<FileText className="w-3.5 h-3.5" />}
                >
                  Open report preview
                </CyberButton>
              }
              overflow={[
                {
                  id: 'bio-break',
                  label: activeBreak.isActive ? 'Active break' : 'Bio break',
                  icon: <Coffee className="w-3.5 h-3.5" />,
                  onSelect: () => setIsBioBreakModalOpen(true),
                },
                {
                  id: 'download-md',
                  label: 'Download Markdown (.md)',
                  icon: <FileDown className="w-3.5 h-3.5" />,
                  onSelect: handleDownloadQuickMarkdown,
                },
              ]}
            >
              <span
                data-testid="exam-status-badge"
                className={`inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded font-medium border ${
 scoreData.isPassing
 ? 'bg-callout-success-bg text-callout-success-fg border-callout-success-border'
 : passingStatus === 'Critical'
 ? 'bg-callout-danger-bg text-callout-danger-fg border-callout-danger-border'
 : 'bg-surface-sunken text-secondary border-subtle'
 }`}
              >
                {passingStatus}
              </span>
            </PageHeader>

            {/* Telemetry Numbers Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Card 1: Score Counter */}
              <div data-tour="exam-room-score" className="p-3.5 sm:p-4 rounded-lg bg-surface-card border border-strong flex items-center justify-between gap-3 shadow-xs machined-edge sm:col-span-2 lg:col-span-1">
                <div>
                  <span className="text-xs text-muted font-medium">
                    Total exam score
                  </span>
                  <div
                    data-testid="exam-score-display"
                    className="flex items-baseline gap-1 mt-0.5"
                  >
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
                    Scoring: <span className="font-medium text-secondary">{scoringMode === 'weighted' ? 'Scaled by difficulty' : 'Official, fixed points'}</span>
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
              <div data-tour="exam-room-clock" className="p-4 sm:p-5 rounded-lg bg-surface-card border border-strong flex items-center justify-between gap-4 shadow-md machined-edge sm:col-span-2 lg:col-span-1 order-first">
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
                    onClick={handleToggleTimer}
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
                    onClick={handleResetExam}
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
              {/* Card 3: Pacing Velocity */}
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

              {/* Card 4: Unrooted Boxes & Time Budget */}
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

              {/* Burn-down / velocity chart */}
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
                    Every flag needs a proof screenshot plus <code className="font-mono">whoami</code> and network configuration (<code className="font-mono">ip a</code> or <code className="font-mono">ipconfig</code>) output. Expand a target below to attach evidence.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Cockpit Workspace Switcher: Targets vs Isolated Exam Pivot Graph */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Exam workspace view"
              className="inline-flex items-center gap-1 rounded-xl border border-subtle bg-surface-card p-1"
            >
              <button
                type="button"
                role="tab"
                data-testid="exam-tab-targets"
                aria-selected={workspaceTab === 'targets'}
                onClick={() => setWorkspaceTab('targets')}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(pointer:coarse)]:h-10 ${
                  workspaceTab === 'targets'
                    ? 'bg-accent text-on-accent shadow-xs'
                    : 'text-secondary hover:bg-surface-hover hover:text-primary'
                }`}
              >
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Targets ({boxes.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="exam-tab-pivot-graph"
                aria-selected={workspaceTab === 'graph'}
                onClick={() => setWorkspaceTab('graph')}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [@media(pointer:coarse)]:h-10 ${
                  workspaceTab === 'graph'
                    ? 'bg-accent text-on-accent shadow-xs'
                    : 'text-secondary hover:bg-surface-hover hover:text-primary'
                }`}
              >
                <Network className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pivot Graph ({boxes.length + examCustomNodeCount})</span>
                {examGraphEdgeCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[11px] font-mono tabular-nums ${
                      workspaceTab === 'graph'
                        ? 'bg-surface-base/20 text-on-accent'
                        : 'bg-surface-sunken text-accent'
                    }`}
                  >
                    {examGraphEdgeCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {workspaceTab === 'graph' ? (
            <ExamPivotGraphPanel />
          ) : (
          /* Target Inventory Sections */
          <div data-tour="exam-room-targets" className="space-y-4">
            {/* Section A: Active Directory Set (for OSCP / AD tracks) */}
            {adBoxes.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h2 className="px-2 py-0.5 rounded text-xs font-medium bg-surface-sunken text-secondary border border-subtle">
                      Active Directory set (40 pts)
                    </h2>
                    <span className="text-xs text-muted" data-testid="exam-ad-points">
                      {scoreData.adSetCompromised
                        ? '✓ Fully compromised'
                        : track === 'OSCP'
                          ? `${scoreData.adPoints} pts earned, scored per machine`
                          : 'Chained domain privilege escalation'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {adBoxes.map((box) => {
                    const isBoxRabbitHole = rabbitHole.isRabbitHole && rabbitHole.boxId === box.id;
                    return (
                      <ExamTargetCard
                        key={box.id}
                        box={box}
                        isExpanded={expandedBoxId === box.id}
                        activeProofTab={activeProofTab}
                        isRabbitHole={isBoxRabbitHole}
                        rabbitHoleMinutes={isBoxRabbitHole ? Math.floor(rabbitHole.timeSpentSeconds / 60) : 0}
                        onToggleExpand={handleToggleBoxExpand}
                        onSelectProofTab={setActiveProofTab}
                        onTogglePwn={togglePwn}
                        onSnoozeRabbitHole={handleSnoozeRabbitHole}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section B: Standalone Targets */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="px-2 py-0.5 rounded text-xs font-medium bg-surface-sunken text-secondary border border-subtle">
                    Standalone machines ({standaloneBoxes.length})
                  </h2>
                  <span className="text-xs text-muted">
                    Independent user and root flags
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {standaloneBoxes.map((box) => {
                  const isBoxRabbitHole = rabbitHole.isRabbitHole && rabbitHole.boxId === box.id;
                  return (
                    <ExamTargetCard
                      key={box.id}
                      box={box}
                      isExpanded={expandedBoxId === box.id}
                      activeProofTab={activeProofTab}
                      isRabbitHole={isBoxRabbitHole}
                      rabbitHoleMinutes={isBoxRabbitHole ? Math.floor(rabbitHole.timeSpentSeconds / 60) : 0}
                      onToggleExpand={handleToggleBoxExpand}
                      onSelectProofTab={setActiveProofTab}
                      onTogglePwn={togglePwn}
                      onSnoozeRabbitHole={handleSnoozeRabbitHole}
                    />
                  );
                })}
              </div>
            </div>
          </div>
          )}

          {/* Exam Scratchpad & Evidence Vault */}
          <div data-tour="exam-room-notes" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-sm font-semibold text-primary flex items-center gap-2">
                <Terminal className="w-4 h-4 text-muted" />
                <span>Evidence and credential scratchpad</span>
              </h2>
              <span className="text-[11px] text-muted">
                Included in the exported report
              </span>
            </div>
            <textarea
              id="exam-scratch-notes"
              data-testid="exam-scratch-notes"
              aria-label="Exam Scratchpad Notes"
              value={scratchNotes}
              onChange={(e) => setScratchNotes(e.target.value)}
              rows={6}
              className="w-full p-3.5 rounded-lg bg-surface-sunken border border-subtle text-xs text-primary placeholder:text-muted focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 leading-relaxed resize-none"
              placeholder="Record compromised credentials, active SOCKS5 tunnels, pivot routing tables, and Nmap discovery logs here..."
            />
          </div>

          {/* Operational Timeline / Milestones */}
          {milestones.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-primary flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-muted" />
                  <span>Milestones ({milestones.length})</span>
                </h2>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {milestones.slice().reverse().map((m, idx) => (
                  <div
                    key={`${m.id}_${idx}`}
                    className="p-2 rounded-lg bg-surface-sunken border border-subtle text-xs flex items-start justify-between gap-3"
                  >
                    <span className="text-secondary">{m.notes}</span>
                    <span className="text-xs text-muted font-mono flex-shrink-0 tabular-nums">
                      {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. COMPLETION VIEW (status === 'completed')                        */}
      {/* ================================================================= */}
      {status === 'completed' && (
        <div
          data-testid="exam-completion-view"
          className="p-6 rounded-2xl border border-subtle bg-surface-card machined-edge space-y-6 text-center animate-in fade-in"
        >
          <div className="max-w-md mx-auto space-y-3">
            <div className="inline-flex p-3 rounded-2xl bg-surface-sunken border border-subtle text-accent mb-2">
              <Trophy className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-semibold text-primary">
              Exam session concluded
            </h1>
            <p className="text-xs text-muted leading-relaxed">
              Final score evaluation completed for candidate <strong>{candidateName} ({candidateCallsign})</strong>.
            </p>
          </div>

          {/* Final Score Card */}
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

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            <button
              type="button"
              onClick={handleOpenReportPreview}
              className="px-5 py-2.5 max-sm:py-3.5 rounded-lg bg-accent hover:bg-accent-hover text-on-accent font-medium text-xs flex items-center gap-1.5 transition-interactive active:scale-[0.97]"
            >
              <FileText className="w-4 h-4" />
              <span>Open report preview</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadQuickMarkdown}
              className="px-5 py-2.5 max-sm:py-3.5 rounded-lg bg-surface-sunken hover:bg-surface-hover text-primary border border-subtle font-medium text-xs flex items-center gap-1.5 transition-interactive active:scale-[0.97]"
            >
              <FileDown className="w-4 h-4" />
              <span>Export submission report (.md)</span>
            </button>
            <button
              type="button"
              onClick={handleResetExam}
              className="px-5 py-2.5 max-sm:py-3.5 rounded-lg bg-surface-sunken hover:bg-surface-hover text-secondary border border-subtle font-medium text-xs transition-interactive active:scale-[0.97]"
            >
              Start new simulation
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BIO-BREAK MANAGER MODAL                                           */}
      {/* ================================================================= */}
      <ExamBioBreakModal
        isOpen={isBioBreakModalOpen}
        onClose={() => setIsBioBreakModalOpen(false)}
      />

      {/* ================================================================= */}
      {/* 1-CLICK SUBMISSION-READY EXAM REPORT MODAL                         */}
      {/* ================================================================= */}
      <ExamReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
      />
    </div>
  );
};
