import {
  EXAM_SCORING_MODES,
  EXAM_TRACK_CONFIGS,
  generateExamTargetsForTrack,
  resolveScoringMode,
  type ExamBox,
  type ExamScoringMode,
  type ExamTargetProof,
  type ExamTrack,
} from '../utils/examComplianceUtils';
import { generateExamSeed, normalizeExamSeed } from '../utils/examTargetSelection';
import { isSchemaWriteGated } from '../utils/schemaWriteGate';
import {
  DEFAULT_BREAK_STATE,
  NO_ACTIVE_BOX,
  type ExamBreakState,
  type ExamSessionState,
  type ExamStatus,
  type ExamStore,
  type InitialSessionOptions,
} from './examStoreTypes';

/** Progress on the active box (new flag) restarts its rabbit-hole clock. */
export function rabbitHoleProgressReset(state: ExamSessionState, boxId: string): Partial<ExamSessionState> {
  if (state.activeBoxId !== boxId) return {};
  return { activeBoxSince: state.activeBoxPausedAt ?? Date.now(), rabbitHoleSnoozeUntil: null };
}

/** Shift the rabbit-hole clock forward by the pause duration so paused time does not count. */
export function resumedRabbitHoleClock(state: ExamSessionState, now: number): Partial<ExamSessionState> {
  if (!state.activeBoxId || state.activeBoxPausedAt === null) return { activeBoxPausedAt: null };
  const paused = Math.max(0, now - state.activeBoxPausedAt);
  return {
    activeBoxPausedAt: null,
    activeBoxSince: state.activeBoxSince === null ? null : state.activeBoxSince + paused,
    rabbitHoleSnoozeUntil: state.rabbitHoleSnoozeUntil === null ? null : state.rabbitHoleSnoozeUntil + paused,
  };
}

/** A box with no progress or evidence attached (safe to keep as the previewed target). */
export function isPristineBox(box: ExamBox): boolean {
  const untouched = (proof: ExamTargetProof) =>
    !proof.flagText?.trim() && !proof.screenshotTaken && !(proof.screenshots && proof.screenshots.length > 0);
  return !box.userPwned && !box.rootPwned && untouched(box.userProof) && untouched(box.rootProof);
}

export function createInitialSession(track: ExamTrack = 'OSCP', options: InitialSessionOptions = {}): ExamSessionState {
  const config = EXAM_TRACK_CONFIGS[track] || EXAM_TRACK_CONFIGS.OSCP;
  const seed = options.seed || generateExamSeed();
  const scoringMode = resolveScoringMode(track, options.scoringMode);
  const boxes = generateExamTargetsForTrack(track, options.catalog ?? [], {
    seed,
    solvedIds: options.solvedIds,
    scoringMode,
  });

  return {
    id: `exam_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    track,
    candidateName: '',
    candidateCallsign: '',
    osid: '',
    status: 'idle',
    startedAt: null,
    examExpiresAt: null,
    lastExpiresAt: null,
    totalDurationSeconds: config.durationSeconds,
    timerPausedRemainingSeconds: null,
    remainingSeconds: config.durationSeconds,
    boxes,
    activeBreak: { ...DEFAULT_BREAK_STATE },
    breakHistory: [],
    milestones: [],
    isQuickDrawerOpen: false,
    scratchNotes: `# CANDIDATE LOG // ZEROBOX OPERATIONAL NOTES\n\n## Target Credential Vault\n\n## Active Tunnels & Pivots\n`,
    includeBonusPoints: false,
    seed,
    scoringMode,
    reportExamDate: null,
    findings: [],
    examGraphPositions: {},
    examGraphEdges: [],
    examCustomNodes: [],
    ...NO_ACTIVE_BOX,
  };
}

/**
 * Fills the seed and scoring mode of a persisted or backed-up exam. Older payloads may lack both, or carry the
 * removed 'legacy' bonus mode / `includeBonusPoints: true`: all of these load as official scoring.
 */
export function normalizeExamModeFields<T extends Record<string, unknown>>(
  persisted: T,
  fallbackTrack?: ExamTrack,
): T & { seed: string; scoringMode: ExamScoringMode; includeBonusPoints: boolean } {
  const track = (
    typeof persisted.track === 'string' && persisted.track in EXAM_TRACK_CONFIGS
      ? persisted.track
      : fallbackTrack ?? 'OSCP'
  ) as ExamTrack;
  const rawMode = persisted.scoringMode;
  const requested: ExamScoringMode = EXAM_SCORING_MODES.includes(rawMode as ExamScoringMode)
    ? (rawMode as ExamScoringMode)
    : 'official';
  const scoringMode = resolveScoringMode(track, requested);
  const seed = typeof persisted.seed === 'string' ? normalizeExamSeed(persisted.seed) : '';
  return {
    ...persisted,
    seed: seed || generateExamSeed(),
    scoringMode,
    includeBonusPoints: false,
  };
}

/**
 * Selective Storage Engine: prevents 1Hz clock tick write amplification to localStorage.
 * Only invokes disk I/O when discrete state payload strings actually change.
 */
let lastStoredPayload = '';

export const selectiveExamStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      const val = localStorage.getItem(name);
      lastStoredPayload = val || '';
      return val;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    if (typeof window === 'undefined' || isSchemaWriteGated()) return;
    if (value === lastStoredPayload) return;
    try {
      localStorage.setItem(name, value);
      lastStoredPayload = value;
    } catch (err) {
      console.warn('[ExamStore] Failed to write to localStorage:', err);
    }
  },
  removeItem: (name: string): void => {
    if (typeof window === 'undefined' || isSchemaWriteGated()) return;
    try {
      localStorage.removeItem(name);
      lastStoredPayload = '';
    } catch {
      /* storage unavailable (private mode); nothing to remove */
    }
  },
};

export function mergeExamPersistedState(persistedState: unknown, currentState: ExamStore): ExamStore {
  if (!persistedState) return currentState;
  const normalized = normalizeExamModeFields(persistedState as Record<string, unknown>);
  const raw = persistedState as Partial<ExamSessionState>;
  return {
    ...currentState,
    ...normalized,
    examGraphPositions:
      raw.examGraphPositions && typeof raw.examGraphPositions === 'object' && !Array.isArray(raw.examGraphPositions)
        ? raw.examGraphPositions
        : currentState.examGraphPositions,
    examGraphEdges: Array.isArray(raw.examGraphEdges) ? raw.examGraphEdges : currentState.examGraphEdges,
    examCustomNodes: Array.isArray(raw.examCustomNodes) ? raw.examCustomNodes : currentState.examCustomNodes,
  };
}

export function partializeExamState(state: ExamStore): Partial<ExamSessionState> {
  return {
    id: state.id,
    track: state.track,
    candidateName: state.candidateName,
    candidateCallsign: state.candidateCallsign,
    osid: state.osid,
    status: state.status,
    startedAt: state.startedAt,
    examExpiresAt: state.examExpiresAt,
    lastExpiresAt: state.lastExpiresAt ?? null,
    totalDurationSeconds: state.totalDurationSeconds,
    timerPausedRemainingSeconds: state.timerPausedRemainingSeconds,
    boxes: state.boxes,
    activeBreak: {
      isActive: state.activeBreak.isActive,
      type: state.activeBreak.type,
      startedAt: state.activeBreak.startedAt,
      durationSeconds: state.activeBreak.durationSeconds,
      expiresAt: state.activeBreak.expiresAt,
      remainingSeconds: 0,
    },
    breakHistory: state.breakHistory,
    milestones: state.milestones,
    scratchNotes: state.scratchNotes,
    includeBonusPoints: state.includeBonusPoints,
    seed: state.seed,
    scoringMode: state.scoringMode,
    reportExamDate: state.reportExamDate,
    findings: state.findings,
    examGraphPositions: state.examGraphPositions,
    examGraphEdges: state.examGraphEdges,
    examCustomNodes: state.examCustomNodes,
    activeBoxId: state.activeBoxId,
    activeBoxSince: state.activeBoxSince,
    activeBoxPausedAt: state.activeBoxPausedAt,
    rabbitHoleSnoozeUntil: state.rabbitHoleSnoozeUntil,
    isQuickDrawerOpen: state.isQuickDrawerOpen,
  };
}

const EXAM_SNAPSHOT_FIELDS = {
  id: 'string',
  track: 'string',
  candidateName: 'string',
  candidateCallsign: 'string',
  osid: 'string',
  status: 'string',
  startedAt: 'number?',
  examExpiresAt: 'number?',
  lastExpiresAt: 'number?',
  totalDurationSeconds: 'number',
  timerPausedRemainingSeconds: 'number?',
  boxes: 'array',
  activeBreak: 'object',
  breakHistory: 'array',
  milestones: 'array',
  scratchNotes: 'string',
  includeBonusPoints: 'boolean',
  reportExamDate: 'string?',
  seed: 'string',
  scoringMode: 'string',
  findings: 'array',
  examGraphPositions: 'object',
  examGraphEdges: 'array',
  examCustomNodes: 'array',
  activeBoxId: 'string?',
  activeBoxSince: 'number?',
  activeBoxPausedAt: 'number?',
  rabbitHoleSnoozeUntil: 'number?',
  isQuickDrawerOpen: 'boolean',
} as const satisfies Partial<Record<keyof ExamSessionState, string>>;

const EXAM_STATUSES: readonly ExamStatus[] = ['idle', 'running', 'paused', 'completed'];

const matchesKind = (value: unknown, kind: string): boolean => {
  const nullable = kind.endsWith('?');
  if (value === null) return nullable;
  const base = nullable ? kind.slice(0, -1) : kind;
  if (base === 'array') return Array.isArray(value);
  if (base === 'object') return typeof value === 'object' && !Array.isArray(value);
  if (base === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === base;
};

/** Validates and builds a restored state patch from a backup v3 exam snapshot. */
export function buildRestoredExamPatch(
  raw: unknown,
  current: ExamSessionState,
): Partial<ExamSessionState> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const incoming = raw as Record<string, unknown>;
  if (
    !matchesKind(incoming.id, 'string') ||
    typeof incoming.track !== 'string' ||
    !(incoming.track in EXAM_TRACK_CONFIGS) ||
    !EXAM_STATUSES.includes(incoming.status as ExamStatus) ||
    !Array.isArray(incoming.boxes)
  ) {
    return null;
  }
  const patch: Record<string, unknown> = {};
  for (const [key, kind] of Object.entries(EXAM_SNAPSHOT_FIELDS)) {
    if (key in incoming && matchesKind(incoming[key], kind)) patch[key] = incoming[key];
  }
  if (!('examGraphPositions' in patch)) patch.examGraphPositions = {};
  if (!('examGraphEdges' in patch)) patch.examGraphEdges = [];
  if (!('examCustomNodes' in patch)) patch.examCustomNodes = [];
  Object.assign(
    patch,
    normalizeExamModeFields(
      {
        track: patch.track ?? current.track,
        seed: patch.seed,
        scoringMode: patch.scoringMode,
        includeBonusPoints: patch.includeBonusPoints,
      },
      incoming.track as ExamTrack,
    ),
  );
  const next = { ...current, ...patch } as ExamSessionState;
  const now = Date.now();
  const activeBreak: ExamBreakState = {
    ...DEFAULT_BREAK_STATE,
    ...(patch.activeBreak as Partial<ExamBreakState> | undefined),
  };
  activeBreak.remainingSeconds =
    activeBreak.isActive && activeBreak.expiresAt
      ? Math.max(0, Math.floor((activeBreak.expiresAt - now) / 1000))
      : 0;
  const remainingSeconds =
    next.status === 'running' && next.examExpiresAt
      ? Math.max(0, Math.floor((next.examExpiresAt - now) / 1000))
      : next.timerPausedRemainingSeconds ?? next.totalDurationSeconds;
  return { ...patch, activeBreak, remainingSeconds } as Partial<ExamSessionState>;
}
