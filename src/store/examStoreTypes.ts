import type {
  ExamTrack,
  ExamBox,
  ScreenshotProof,
  ExamTargetProof,
  PassingStatus,
  ExamScoringMode,
  calculateExamScore,
} from '../utils/examComplianceUtils';
import type { Machine, OperatingSystem } from '../types';
import type { AttackGraphEdge, AttackNodePosition } from '../types/graph';
import type { Finding } from '../types/findings';

export type ExamStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface ExamBreakState {
  isActive: boolean;
  type: 'bio' | 'food' | 'rest' | 'custom';
  startedAt: number | null;
  durationSeconds: number;
  remainingSeconds: number;
  expiresAt: number | null;
}

interface ExamMilestone {
  id: string;
  targetId: string;
  type: 'initial_access' | 'priv_esc' | 'domain_admin' | 'break_start' | 'break_end' | 'pass_achieved';
  timestamp: string;
  notes: string;
}

/** Extra internal host discovered mid-exam (e.g. DC01, pivot box, internal DB) plotted on the Exam Pivot Graph. */
export interface ExamCustomHost {
  id: string;
  name: string;
  ip: string;
  os: OperatingSystem;
  role: string;
  subnet?: string;
  domain?: string;
  username?: string;
  secret?: string;
  notes?: string;
  compromised?: boolean;
  createdAt: string;
}

type NewExamGraphEdge = Omit<AttackGraphEdge, 'id' | 'createdAt'> & { id?: string; createdAt?: string };

export interface ExamSessionState {
  id: string;
  track: ExamTrack;
  candidateName: string;
  candidateCallsign: string;
  osid: string;
  status: ExamStatus;
  startedAt: number | null;
  examExpiresAt: number | null;
  lastExpiresAt?: number | null;
  totalDurationSeconds: number;
  timerPausedRemainingSeconds: number | null;
  remainingSeconds: number;
  boxes: ExamBox[];
  activeBreak: ExamBreakState;
  breakHistory: Array<{ type: string; duration: number; timestamp: string }>;
  milestones: ExamMilestone[];
  isQuickDrawerOpen: boolean;
  scratchNotes: string;
  /** Removed OSCP bonus toggle. Always false; kept so the persisted shape stays unchanged. Scoring ignores it. */
  includeBonusPoints: boolean;
  /** Short seed code of the current target roll (same seed + catalog + solved set = same machines). */
  seed: string;
  /** Official (default) or weighted (redistributed by difficulty). A saved 'legacy' value loads as official. */
  scoringMode: ExamScoringMode;
  /** Report header date (YYYY-MM-DD) the operator set for this session; null = derive from startedAt. */
  reportExamDate: string | null;
  /** Box the operator is currently working (rabbit-hole clock). */
  activeBoxId: string | null;
  /** Effective ms timestamp the active box session began (shifted forward across pauses). */
  activeBoxSince: number | null;
  activeBoxPausedAt: number | null;
  rabbitHoleSnoozeUntil: number | null;
  /** Structured report findings for this exam session (additive; absent in older payloads). */
  findings: Finding[];
  /** Exam Pivot Graph node coordinates, pivot links, and custom discovered internal hosts (additive). */
  examGraphPositions: Record<string, AttackNodePosition>;
  examGraphEdges: AttackGraphEdge[];
  examCustomNodes: ExamCustomHost[];
}

export interface ExamStoreActions {
  startExam: (
    track?: ExamTrack,
    config?: Partial<{ candidateName: string; candidateCallsign: string; osid: string }>,
    catalog?: Machine[],
    solvedIds?: Iterable<string>,
  ) => void;
  pauseExam: () => void;
  resumeExam: () => void;
  resetExam: (track?: ExamTrack, catalog?: Machine[], solvedIds?: Iterable<string>) => void;
  setTrack: (track: ExamTrack, catalog?: Machine[], solvedIds?: Iterable<string>) => void;
  shuffleTargets: (catalog?: Machine[], solvedIds?: Iterable<string>) => void;
  setSeed: (seed: string, catalog?: Machine[], solvedIds?: Iterable<string>) => void;
  setScoringMode: (mode: ExamScoringMode, catalog?: Machine[], solvedIds?: Iterable<string>) => void;

  submitFlag: (boxId: string, flagType: 'user' | 'root', flagText: string) => boolean;
  togglePwn: (boxId: string, flagType: 'user' | 'root') => void;
  updateProof: (boxId: string, flagType: 'user' | 'root', proof: Partial<ExamTargetProof>) => void;
  addScreenshot: (boxId: string, flagType: 'user' | 'root', screenshot: ScreenshotProof) => void;
  removeScreenshot: (boxId: string, flagType: 'user' | 'root', screenshotId: string) => void;

  startBreak: (type: 'bio' | 'food' | 'rest' | 'custom', customMinutes?: number) => void;
  cancelBreak: () => void;
  endBreak: () => void;

  addMilestone: (targetId: string, type: ExamMilestone['type'], notes: string) => void;
  setCandidateInfo: (info: {
    candidateName?: string;
    candidateCallsign?: string;
    osid?: string;
    reportExamDate?: string | null;
  }) => void;
  setScratchNotes: (notes: string) => void;

  setActiveBox: (boxId: string | null) => void;
  snoozeRabbitHole: (minutes?: number) => void;

  addFinding: (finding?: Partial<Omit<Finding, 'id'>>) => string;
  updateFinding: (id: string, patch: Partial<Omit<Finding, 'id'>>) => void;
  deleteFinding: (id: string) => void;

  setExamGraphNodePosition: (id: string, pos: AttackNodePosition) => void;
  batchSetExamGraphNodePositions: (positions: Record<string, AttackNodePosition>) => void;
  resetExamGraphLayout: () => void;
  addExamGraphEdge: (edge: NewExamGraphEdge) => AttackGraphEdge;
  updateExamGraphEdge: (id: string, updates: Partial<AttackGraphEdge>) => void;
  deleteExamGraphEdge: (id: string) => void;
  clearExamGraphEdges: () => void;
  addExamCustomNode: (host: Omit<ExamCustomHost, 'id' | 'createdAt'>) => ExamCustomHost;
  updateExamCustomNode: (id: string, patch: Partial<Omit<ExamCustomHost, 'id' | 'createdAt'>>) => void;
  deleteExamCustomNode: (id: string) => void;

  setQuickDrawerOpen: (open: boolean) => void;
  toggleQuickDrawer: () => void;

  tick: () => void;
  checkTimeThresholds: () => void;

  getRemainingSeconds: () => number;
  getBreakRemainingSeconds: () => number;
  getScore: () => ReturnType<typeof calculateExamScore>;
  getPassingStatus: () => PassingStatus;
}

export type ExamStore = ExamSessionState & ExamStoreActions;

export interface InitialSessionOptions {
  seed?: string;
  scoringMode?: ExamScoringMode;
  catalog?: Machine[];
  solvedIds?: Iterable<string>;
}

export const EXAM_STORAGE_KEY = 'zerobox_exam_state_v1';

export const DEFAULT_BREAK_STATE: ExamBreakState = {
  isActive: false,
  type: 'bio',
  startedAt: null,
  durationSeconds: 0,
  remainingSeconds: 0,
  expiresAt: null,
};

export const NO_ACTIVE_BOX = {
  activeBoxId: null,
  activeBoxSince: null,
  activeBoxPausedAt: null,
  rabbitHoleSnoozeUntil: null,
} as const;
