import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLocation } from 'react-router-dom';
import { confirmAction } from '../store/useConfirmStore';
import {
  GraduationCap,
  ShieldCheck,
  FileDown,
  FileText,
  Terminal,
  Coffee,
  Target,
  Network,
} from 'lucide-react';
import { useExamStore } from '../store/examStore';
import { useCtfStore } from '../store/useCtfStore';
import { getLoadedMachinesCatalog, loadMachinesCatalog } from '../data/loadMachinesCatalog';
import { normalizeExamSeed } from '../utils/examTargetSelection';
import type { Machine } from '../types';
import { triggerRootCelebration } from '../utils/helpers';
import { playCyberAlert } from '../utils/audioAlerts';
import {
  ExamTrack,
  ExamSessionState,
  EXAM_TRACK_CONFIGS,
  calculateExamScore,
  generateExamReportMarkdown,
  isActiveDirectoryBox,
} from '../utils/examComplianceUtils';
import { computeExamPacing, formatSecondsToHms } from '../utils/examPacingUtils';
import { ExamTargetCard } from '../components/exam/ExamTargetCard';
import { buildBurndownSeries, resolveChartWindow, readPersistedChartExpiry } from '../utils/examBurndown';
import { PageHeader } from '../components/common/PageHeader';
import { CyberButton } from '../components/common/CyberButton';
import { ExamBioBreakModal } from '../components/exam/ExamBioBreakModal';
import { ExamReportModal } from '../components/exam/ExamReportModal';
import { ExamPivotGraphPanel } from '../components/exam/ExamPivotGraphPanel';
import { ExamSetupView } from '../components/exam/ExamSetupView';
import { ExamCompletionView, ExamVictoryBanner } from '../components/exam/ExamCompletionViews';
import { ExamTelemetryGrid } from '../components/exam/ExamTelemetryGrid';
import { useExamRabbitHole } from '../hooks/useExamRabbitHole';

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
      <ExamVictoryBanner
        visible={showVictoryBanner}
        track={track}
        scoreData={scoreData}
        onExportMarkdown={handleDownloadQuickMarkdown}
        onDismiss={() => setShowVictoryBanner(false)}
      />

      {/* ================================================================= */}
      {/* 1. SETUP / PRE-FLIGHT VIEW (status === 'idle')                     */}
      {/* ================================================================= */}
      {status === 'idle' && (
        <ExamSetupView
          track={track}
          boxes={boxes}
          candidateName={candidateName}
          candidateCallsign={candidateCallsign}
          osid={osid}
          scoringMode={scoringMode}
          seed={seed}
          seedDraft={seedDraft}
          onSelectTrack={(t) => setTrack(t, pool, solvedIds)}
          onStartExam={handleStartExam}
          onUpdateCandidateInfo={setCandidateInfo}
          onSetScoringMode={(mode) => setScoringMode(mode, pool, solvedIds)}
          onRerollTargets={() => shuffleTargets(pool, solvedIds)}
          onSeedDraftChange={setSeedDraft}
          onApplySeedDraft={applySeedDraft}
        />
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

            <ExamTelemetryGrid
              status={status}
              scoringMode={scoringMode}
              scoreData={scoreData}
              currentRemaining={currentRemaining}
              pacing={pacing}
              burndownSeries={burndownSeries}
              chartNowMs={chartNowMs}
              onToggleTimer={handleToggleTimer}
              onResetExam={handleResetExam}
            />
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
        <ExamCompletionView
          candidateName={candidateName}
          candidateCallsign={candidateCallsign}
          scoreData={scoreData}
          onOpenReportPreview={handleOpenReportPreview}
          onExportMarkdown={handleDownloadQuickMarkdown}
          onResetExam={handleResetExam}
        />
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
