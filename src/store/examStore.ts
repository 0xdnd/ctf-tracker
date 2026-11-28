/**
 * examStore.ts
 * ZeroBox Tactical Certification Exam Simulator & Mission HUD State Store
 *
 * Zustand 5 Store with Persist Middleware (key: 'zerobox_exam_state_v1'):
 * - Drift-free absolute epoch clock (examExpiresAt)
 * - Session lifecycle, bio-break dual-clock, and 1Hz zero-write ticks
 * - Proof screenshots live in IndexedDB (utils/examProofImages.ts)
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { safeLocalStorage } from '../utils/safeLocalStorage';
import {
  EXAM_TRACK_CONFIGS,
  generateExamTargetsForTrack,
  resolveScoringMode,
  calculateExamScore,
  getPassingStatus as calculatePassingStatus,
} from '../utils/examComplianceUtils';
import { generateExamSeed, normalizeExamSeed } from '../utils/examTargetSelection';
import { playCyberAlert } from '../utils/audioAlerts';
import { RABBIT_HOLE_THRESHOLDS } from '../utils/rabbitHoleConfig';
import { migrateLegacyProofImages, purgeRemovedProofImages } from '../utils/examProofImages';
import { isSchemaWriteGated } from '../utils/schemaWriteGate';
import {
  DEFAULT_BREAK_STATE,
  EXAM_STORAGE_KEY,
  NO_ACTIVE_BOX,
  type ExamCustomHost,
  type ExamSessionState,
  type ExamStore,
} from './examStoreTypes';
import {
  buildRestoredExamPatch,
  createInitialSession,
  isPristineBox,
  mergeExamPersistedState,
  normalizeExamModeFields,
  partializeExamState,
  resumedRabbitHoleClock,
  selectiveExamStorage,
} from './examStorePersistence';
import { createExamContentActions } from './examContentActions';

export { EXAM_STORAGE_KEY, normalizeExamModeFields };
export type { ExamCustomHost, ExamSessionState, ExamStore };

let examAlertChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    examAlertChannel = new BroadcastChannel('zerobox_exam_alerts');
  } catch {
    /* BroadcastChannel unavailable or blocked; cross-tab alarm dedupe is best-effort */
  }
}

function playDedupedAlarm() {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const lastPlayed = parseInt(safeLocalStorage.getItem('zerobox_last_alarm_played_at') || '0', 10);
  if (now - lastPlayed < 4000) return;
  safeLocalStorage.tryWrite('zerobox_last_alarm_played_at', String(now));
  try {
    examAlertChannel?.postMessage({ type: 'ALARM_PLAYED', timestamp: now });
  } catch {
    /* channel unavailable; alarm still plays locally */
  }
  playCyberAlert('alarm');
}

export const useExamStore = create<ExamStore>()(
  persist(
    (set, get) => ({
      ...createInitialSession('OSCP'),
      ...createExamContentActions(set, get),

      startExam: (track, config, catalog, solvedIds) => {
        const selectedTrack = track || get().track;
        const trackConfig = EXAM_TRACK_CONFIGS[selectedTrack] || EXAM_TRACK_CONFIGS.OSCP;
        const now = Date.now();
        const duration = trackConfig.durationSeconds;
        const expiresAt = now + duration * 1000;
        const current = get();
        const previousBoxes = current.boxes;
        const scoringMode = resolveScoringMode(
          selectedTrack,
          selectedTrack === current.track ? current.scoringMode : 'official',
        );
        const keepPreview =
          current.status === 'idle' &&
          selectedTrack === current.track &&
          previousBoxes.length > 0 &&
          previousBoxes.every(isPristineBox);
        const boxes = keepPreview
          ? previousBoxes
          : generateExamTargetsForTrack(selectedTrack, catalog ?? [], {
              seed: current.seed,
              solvedIds,
              scoringMode,
            });

        set({
          id: `exam_${now}_${Math.random().toString(36).substring(2, 7)}`,
          track: selectedTrack,
          scoringMode,
          includeBonusPoints: false,
          status: 'running',
          startedAt: now,
          examExpiresAt: expiresAt,
          lastExpiresAt: expiresAt,
          totalDurationSeconds: duration,
          timerPausedRemainingSeconds: null,
          remainingSeconds: duration,
          boxes,
          candidateName: config?.candidateName || get().candidateName,
          candidateCallsign: config?.candidateCallsign || get().candidateCallsign,
          osid: config?.osid || get().osid,
          activeBreak: { ...DEFAULT_BREAK_STATE },
          breakHistory: [],
          reportExamDate: null,
          ...(!keepPreview ? { examGraphPositions: {}, examGraphEdges: [], examCustomNodes: [] } : {}),
          ...NO_ACTIVE_BOX,
          milestones: [
            {
              id: `ms_${now}_start`,
              targetId: 'exam',
              type: 'initial_access',
              timestamp: new Date(now).toISOString(),
              notes: `Exam session initiated for ${trackConfig.name}`,
            },
          ],
        });

        purgeRemovedProofImages(previousBoxes, boxes);
        playCyberAlert('flag_captured');
      },

      pauseExam: () => {
        const state = get();
        if (state.status !== 'running') return;

        const now = Date.now();
        const remaining = state.examExpiresAt
          ? Math.max(0, Math.floor((state.examExpiresAt - now) / 1000))
          : state.remainingSeconds;

        set({
          status: 'paused',
          examExpiresAt: null,
          lastExpiresAt: state.examExpiresAt ?? state.lastExpiresAt ?? null,
          timerPausedRemainingSeconds: remaining,
          remainingSeconds: remaining,
          activeBoxPausedAt: state.activeBoxId ? now : null,
        });

        playCyberAlert('tick');
      },

      resumeExam: () => {
        const state = get();
        if (state.status !== 'paused') return;

        const remaining = state.timerPausedRemainingSeconds ?? state.remainingSeconds;
        const now = Date.now();
        const expiresAt = now + remaining * 1000;

        set({
          status: 'running',
          examExpiresAt: expiresAt,
          lastExpiresAt: expiresAt,
          timerPausedRemainingSeconds: null,
          remainingSeconds: remaining,
          ...resumedRabbitHoleClock(state, now),
        });

        playCyberAlert('tick');
      },

      resetExam: (track, catalog, solvedIds) => {
        const { track: currentTrack, seed, scoringMode, boxes: previousBoxes } = get();
        const targetTrack = track || currentTrack;
        const session = createInitialSession(targetTrack, { seed, scoringMode, catalog, solvedIds });
        set(session);
        purgeRemovedProofImages(previousBoxes, session.boxes);
        playCyberAlert('tick');
      },

      setTrack: (track, catalog, solvedIds) => {
        if (get().status === 'running') {
          console.warn('[ExamStore] Cannot switch track while an exam is actively running.');
          return;
        }
        const previousBoxes = get().boxes;
        const { seed, scoringMode } = get();
        const session = createInitialSession(track, { seed, scoringMode, catalog, solvedIds });
        set(session);
        purgeRemovedProofImages(previousBoxes, session.boxes);
      },

      shuffleTargets: (catalog, solvedIds) => {
        if (get().status !== 'idle') return;
        const { track: currentTrack, scoringMode, boxes: previousBoxes } = get();
        const seed = generateExamSeed();
        const newBoxes = generateExamTargetsForTrack(currentTrack, catalog ?? [], { seed, solvedIds, scoringMode });
        set({ boxes: newBoxes, seed });
        purgeRemovedProofImages(previousBoxes, newBoxes);
        playCyberAlert('tick');
      },

      setSeed: (rawSeed, catalog, solvedIds) => {
        const state = get();
        if (state.status !== 'idle') return;
        const seed = normalizeExamSeed(rawSeed);
        if (!seed) return;
        const newBoxes = generateExamTargetsForTrack(state.track, catalog ?? [], {
          seed,
          solvedIds,
          scoringMode: state.scoringMode,
        });
        set({ boxes: newBoxes, seed });
        purgeRemovedProofImages(state.boxes, newBoxes);
      },

      setScoringMode: (mode, catalog, solvedIds) => {
        const state = get();
        const next = resolveScoringMode(state.track, mode);
        if (next === state.scoringMode) return;
        if (state.status === 'idle') {
          const newBoxes = generateExamTargetsForTrack(state.track, catalog ?? [], {
            seed: state.seed,
            solvedIds,
            scoringMode: next,
          });
          set({ scoringMode: next, boxes: newBoxes });
          purgeRemovedProofImages(state.boxes, newBoxes);
        }
      },

      startBreak: (type, customMinutes) => {
        const now = Date.now();
        let durationSeconds = 900;
        if (type === 'food') durationSeconds = 1800;
        else if (type === 'rest') durationSeconds = 7200;
        else if (type === 'custom' && customMinutes) {
          const safeMinutes = Math.min(720, Math.max(1, customMinutes));
          durationSeconds = safeMinutes * 60;
        }

        const expiresAt = now + durationSeconds * 1000;
        set((state) => ({
          activeBreak: {
            isActive: true,
            type,
            startedAt: now,
            durationSeconds,
            remainingSeconds: durationSeconds,
            expiresAt,
          },
          milestones: [
            ...state.milestones,
            {
              id: `ms_${now}_break_start`,
              targetId: 'break',
              type: 'break_start',
              timestamp: new Date(now).toISOString(),
              notes: `Operator initiated ${type} break (${Math.round(durationSeconds / 60)} minutes)`,
            },
          ],
        }));

        playCyberAlert('tick');
      },

      cancelBreak: () => {
        const state = get();
        if (!state.activeBreak.isActive) return;

        const now = Date.now();
        const duration = state.activeBreak.startedAt
          ? Math.max(0, Math.floor((now - state.activeBreak.startedAt) / 1000))
          : 0;

        set({
          activeBreak: { ...DEFAULT_BREAK_STATE },
          breakHistory: [
            ...state.breakHistory,
            { type: state.activeBreak.type, duration, timestamp: new Date(now).toISOString() },
          ],
          milestones: [
            ...state.milestones,
            {
              id: `ms_${now}_break_end`,
              targetId: 'break',
              type: 'break_end',
              timestamp: new Date(now).toISOString(),
              notes: `Break concluded. Elapsed: ${Math.round(duration / 60)}m`,
            },
          ],
        });

        playCyberAlert('tick');
      },

      endBreak: () => {
        get().cancelBreak();
      },

      addMilestone: (targetId, type, notes) => {
        const now = new Date().toISOString();
        set((state) => ({
          milestones: [
            ...state.milestones,
            {
              id: `ms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              targetId,
              type,
              timestamp: now,
              notes,
            },
          ],
        }));
      },

      setCandidateInfo: (info) => {
        set((state) => ({
          candidateName: info.candidateName !== undefined ? info.candidateName : state.candidateName,
          candidateCallsign: info.candidateCallsign !== undefined ? info.candidateCallsign : state.candidateCallsign,
          osid: info.osid !== undefined ? info.osid : state.osid,
          reportExamDate: info.reportExamDate !== undefined ? info.reportExamDate : state.reportExamDate,
        }));
      },

      setScratchNotes: (scratchNotes) => {
        set({ scratchNotes });
      },

      setQuickDrawerOpen: (isQuickDrawerOpen) => {
        set({ isQuickDrawerOpen });
      },

      toggleQuickDrawer: () => {
        set((state) => ({ isQuickDrawerOpen: !state.isQuickDrawerOpen }));
      },

      setActiveBox: (boxId) => {
        const state = get();
        if (state.status !== 'running' && state.status !== 'paused') return;
        if (state.activeBoxId === boxId) return;
        set({
          activeBoxId: boxId,
          activeBoxSince: boxId ? state.activeBoxPausedAt ?? Date.now() : null,
          activeBoxPausedAt: boxId && state.status === 'paused' ? state.activeBoxPausedAt ?? Date.now() : null,
          rabbitHoleSnoozeUntil: null,
        });
      },

      snoozeRabbitHole: (minutes = RABBIT_HOLE_THRESHOLDS.snoozeMinutes) => {
        const state = get();
        const ref = state.activeBoxPausedAt ?? Date.now();
        set({ rabbitHoleSnoozeUntil: ref + minutes * 60_000 });
      },

      tick: () => {
        const state = get();
        const now = Date.now();

        let remaining = state.remainingSeconds;
        let newStatus = state.status;
        if (state.status === 'running' && state.examExpiresAt) {
          remaining = Math.max(0, Math.floor((state.examExpiresAt - now) / 1000));
          if (remaining <= 0) {
            newStatus = 'completed';
            remaining = 0;
            playDedupedAlarm();
          }
        }

        let updatedBreak = state.activeBreak;
        let updatedBreakHistory = state.breakHistory;
        let updatedMilestones = state.milestones;

        if (state.activeBreak.isActive && state.activeBreak.expiresAt) {
          const breakRemaining = Math.max(0, Math.floor((state.activeBreak.expiresAt - now) / 1000));
          if (breakRemaining <= 0) {
            playDedupedAlarm();
            const duration = state.activeBreak.startedAt
              ? Math.max(0, Math.floor((now - state.activeBreak.startedAt) / 1000))
              : state.activeBreak.durationSeconds;

            updatedBreak = { ...DEFAULT_BREAK_STATE };
            updatedBreakHistory = [
              ...state.breakHistory,
              { type: state.activeBreak.type, duration, timestamp: new Date(now).toISOString() },
            ];
            updatedMilestones = [
              ...state.milestones,
              {
                id: `ms_${now}_break_end`,
                targetId: 'break',
                type: 'break_end',
                timestamp: new Date(now).toISOString(),
                notes: `Break concluded. Elapsed: ${Math.round(duration / 60)}m`,
              },
            ];
          } else {
            updatedBreak = { ...state.activeBreak, remainingSeconds: breakRemaining };
          }
        }

        set({
          status: newStatus,
          remainingSeconds: remaining,
          activeBreak: updatedBreak,
          breakHistory: updatedBreakHistory,
          milestones: updatedMilestones,
        });
      },

      checkTimeThresholds: () => {
        get().tick();
      },

      getRemainingSeconds: () => {
        const state = get();
        if (state.status === 'completed') return 0;
        if (state.status === 'running' && state.examExpiresAt) {
          return Math.max(0, Math.floor((state.examExpiresAt - Date.now()) / 1000));
        }
        if (state.status === 'paused') {
          return state.timerPausedRemainingSeconds ?? state.remainingSeconds;
        }
        return state.totalDurationSeconds;
      },

      getBreakRemainingSeconds: () => {
        const breakState = get().activeBreak;
        if (!breakState.isActive || !breakState.expiresAt) return 0;
        return Math.max(0, Math.floor((breakState.expiresAt - Date.now()) / 1000));
      },

      getScore: () => {
        const state = get();
        return calculateExamScore(state.track, state.boxes);
      },

      getPassingStatus: () => {
        const state = get();
        const scoreData = calculateExamScore(state.track, state.boxes);
        const remaining = get().getRemainingSeconds();
        const isExpired = state.status === 'completed' || (state.status === 'running' && remaining <= 0);
        return calculatePassingStatus(scoreData.totalScore, scoreData.passThreshold, remaining, isExpired);
      },
    }),
    {
      name: EXAM_STORAGE_KEY,
      storage: createJSONStorage(() => selectiveExamStorage),
      version: 1,
      migrate: (persistedState) => persistedState as ExamSessionState,
      merge: mergeExamPersistedState,
      partialize: partializeExamState,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const now = Date.now();
        if (state.status === 'running' && state.examExpiresAt) {
          state.remainingSeconds = Math.max(0, Math.floor((state.examExpiresAt - now) / 1000));
        }
        if (state.activeBreak && state.activeBreak.isActive && state.activeBreak.expiresAt) {
          state.activeBreak.remainingSeconds = Math.max(0, Math.floor((state.activeBreak.expiresAt - now) / 1000));
        }
        void Promise.resolve().then(() => migrateExamProofImages());
      },
    },
  ),
);

let proofImageMigration: Promise<number> | null = null;

/**
 * Moves legacy inline Base64 proof screenshots into IndexedDB (idempotent, safe to call repeatedly).
 */
export function migrateExamProofImages(): Promise<number> {
  if (!proofImageMigration) {
    proofImageMigration = migrateLegacyProofImages(
      () => useExamStore.getState().boxes,
      (update) => useExamStore.setState((state) => ({ boxes: update(state.boxes) })),
    )
      .catch((err) => {
        console.warn('[ExamStore] Proof image migration failed; inline Base64 kept:', err);
        return 0;
      })
      .finally(() => {
        proofImageMigration = null;
      });
  }
  return proofImageMigration;
}

/** Backup v3: the exam session exactly as persisted (the persist partialize snapshot), detached from the store. */
export function getExamBackupSnapshot(): Partial<ExamSessionState> {
  const state = useExamStore.getState();
  const partialize = useExamStore.persist?.getOptions().partialize;
  return JSON.parse(JSON.stringify(partialize ? partialize(state) : state));
}

/**
 * Backup v3 restore: replaces the exam session with a backup's snapshot.
 */
export function restoreExamBackupSnapshot(raw: unknown): boolean {
  if (isSchemaWriteGated()) return false;
  const patch = buildRestoredExamPatch(raw, useExamStore.getState());
  if (!patch) return false;
  useExamStore.setState(patch);
  void migrateExamProofImages();
  return true;
}
