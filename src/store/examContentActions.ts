import {
  calculateExamScore,
  isDomainControllerBox,
  validateFlagFormat,
} from '../utils/examComplianceUtils';
import { playCyberAlert } from '../utils/audioAlerts';
import { purgeRemovedProofImages } from '../utils/examProofImages';
import type { AttackGraphEdge } from '../types/graph';
import type { Finding } from '../types/findings';
import type { ExamCustomHost, ExamStore, ExamStoreActions } from './examStoreTypes';
import { rabbitHoleProgressReset } from './examStorePersistence';

type ExamSet = (
  partial: Partial<ExamStore> | ((state: ExamStore) => Partial<ExamStore>),
) => void;
type ExamGet = () => ExamStore;

type ContentActionKeys =
  | 'submitFlag'
  | 'togglePwn'
  | 'updateProof'
  | 'addScreenshot'
  | 'removeScreenshot'
  | 'addFinding'
  | 'updateFinding'
  | 'deleteFinding'
  | 'setExamGraphNodePosition'
  | 'batchSetExamGraphNodePositions'
  | 'resetExamGraphLayout'
  | 'addExamGraphEdge'
  | 'updateExamGraphEdge'
  | 'deleteExamGraphEdge'
  | 'clearExamGraphEdges'
  | 'addExamCustomNode'
  | 'updateExamCustomNode'
  | 'deleteExamCustomNode';

export function createExamContentActions(set: ExamSet, get: ExamGet): Pick<ExamStoreActions, ContentActionKeys> {
  return {
    submitFlag: (boxId, flagType, flagText) => {
      const trimmed = (flagText || '').trim();
      const validation = validateFlagFormat(trimmed);
      if (!validation.valid) return false;

      const state = get();
      const box = state.boxes.find((b) => b.id === boxId);
      if (!box) return false;

      const scoreBefore = calculateExamScore(state.track, state.boxes);
      const now = new Date().toISOString();
      const wasAlreadyPwned = flagType === 'user' ? box.userPwned : box.rootPwned;

      const updatedBoxes = state.boxes.map((b) => {
        if (b.id !== boxId) return b;
        if (flagType === 'user') {
          return {
            ...b,
            userPwned: true,
            initialAccessAt: b.initialAccessAt || now,
            userProof: { ...b.userProof, flagText: trimmed, pwnedAt: now },
          };
        }
        const isDc = isDomainControllerBox(b);
        return {
          ...b,
          rootPwned: true,
          privEscAt: b.privEscAt || now,
          domainCompromiseAt: isDc ? b.domainCompromiseAt || now : b.domainCompromiseAt,
          rootProof: { ...b.rootProof, flagText: trimmed, pwnedAt: now },
        };
      });

      const newMilestones = [...state.milestones];
      if (!wasAlreadyPwned) {
        if (flagType === 'user') {
          newMilestones.push({
            id: `ms_${Date.now()}_user`,
            targetId: box.id,
            type: 'initial_access',
            timestamp: now,
            notes: `Foothold user flag submitted on ${box.name} (+${box.userPoints} pts)`,
          });
        } else {
          const isDc = isDomainControllerBox(box);
          newMilestones.push({
            id: `ms_${Date.now()}_root`,
            targetId: box.id,
            type: isDc ? 'domain_admin' : 'priv_esc',
            timestamp: now,
            notes: isDc
              ? `Domain Controller fully compromised on ${box.name} (+${box.rootPoints} pts)`
              : `Root/SYSTEM privileges achieved on ${box.name} (+${box.rootPoints} pts)`,
          });
        }
      }

      const scoreAfter = calculateExamScore(state.track, updatedBoxes);
      if (!scoreBefore.isPassing && scoreAfter.isPassing) {
        newMilestones.push({
          id: `ms_${Date.now()}_pass`,
          targetId: 'exam',
          type: 'pass_achieved',
          timestamp: now,
          notes: `PASSING THRESHOLD ACHIEVED: ${scoreAfter.totalScore} / ${scoreAfter.maxScore} PTS!`,
        });
        playCyberAlert('victory_fanfare');
      } else if (!wasAlreadyPwned) {
        playCyberAlert('flag_captured');
      }

      set({
        boxes: updatedBoxes,
        milestones: newMilestones,
        ...(!wasAlreadyPwned ? rabbitHoleProgressReset(state, boxId) : {}),
      });
      return true;
    },

    togglePwn: (boxId, flagType) => {
      const state = get();
      const now = new Date().toISOString();

      const updatedBoxes = state.boxes.map((b) => {
        if (b.id !== boxId) return b;
        if (flagType === 'user') {
          const nextPwned = !b.userPwned;
          return {
            ...b,
            userPwned: nextPwned,
            initialAccessAt: nextPwned ? b.initialAccessAt || now : undefined,
            userProof: { ...b.userProof, pwnedAt: nextPwned ? now : undefined },
          };
        }
        const nextPwned = !b.rootPwned;
        const isDc = isDomainControllerBox(b);
        return {
          ...b,
          rootPwned: nextPwned,
          privEscAt: nextPwned ? b.privEscAt || now : undefined,
          domainCompromiseAt: nextPwned && isDc ? b.domainCompromiseAt || now : undefined,
          rootProof: { ...b.rootProof, pwnedAt: nextPwned ? now : undefined },
        };
      });

      const scoreBefore = calculateExamScore(state.track, state.boxes);
      const scoreAfter = calculateExamScore(state.track, updatedBoxes);
      if (!scoreBefore.isPassing && scoreAfter.isPassing) {
        playCyberAlert('victory_fanfare');
      } else {
        playCyberAlert('tick');
      }

      const nowPwned = updatedBoxes.find((b) => b.id === boxId);
      const gained = flagType === 'user' ? nowPwned?.userPwned : nowPwned?.rootPwned;
      set({ boxes: updatedBoxes, ...(gained ? rabbitHoleProgressReset(state, boxId) : {}) });
    },

    updateProof: (boxId, flagType, proofUpdate) => {
      const previousBoxes = get().boxes;
      set((state) => ({
        boxes: state.boxes.map((b) => {
          if (b.id !== boxId) return b;
          const key = flagType === 'user' ? 'userProof' : 'rootProof';
          return { ...b, [key]: { ...b[key], ...proofUpdate } };
        }),
      }));
      if (proofUpdate.screenshots) purgeRemovedProofImages(previousBoxes, get().boxes);
    },

    addScreenshot: (boxId, flagType, screenshot) => {
      set((state) => ({
        boxes: state.boxes.map((b) => {
          if (b.id !== boxId) return b;
          const key = flagType === 'user' ? 'userProof' : 'rootProof';
          const currentProof = b[key];
          return {
            ...b,
            [key]: {
              ...currentProof,
              screenshotTaken: true,
              screenshots: [...(currentProof.screenshots || []), screenshot],
            },
          };
        }),
      }));
      playCyberAlert('tick');
    },

    removeScreenshot: (boxId, flagType, screenshotId) => {
      const previousBoxes = get().boxes;
      set((state) => ({
        boxes: state.boxes.map((b) => {
          if (b.id !== boxId) return b;
          const key = flagType === 'user' ? 'userProof' : 'rootProof';
          const currentProof = b[key];
          const filtered = (currentProof.screenshots || []).filter((sc) => sc.id !== screenshotId);
          return {
            ...b,
            [key]: { ...currentProof, screenshotTaken: filtered.length > 0, screenshots: filtered },
          };
        }),
      }));
      purgeRemovedProofImages(previousBoxes, get().boxes);
    },

    addFinding: (finding) => {
      const id = `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const created: Finding = {
        title: '',
        severity: 'info',
        affectedHosts: [],
        description: '',
        evidenceRefs: [],
        ...finding,
        id,
      };
      set((state) => ({ findings: [...(state.findings || []), created] }));
      return id;
    },

    updateFinding: (id, patch) => {
      set((state) => ({
        findings: (state.findings || []).map((f) => (f.id === id ? { ...f, ...patch, id } : f)),
      }));
    },

    deleteFinding: (id) => {
      set((state) => ({ findings: (state.findings || []).filter((f) => f.id !== id) }));
    },

    setExamGraphNodePosition: (id, pos) => {
      set((state) => ({
        examGraphPositions: {
          ...(state.examGraphPositions || {}),
          [id]: { x: pos.x, y: pos.y },
        },
      }));
    },

    batchSetExamGraphNodePositions: (positions) => {
      set((state) => ({
        examGraphPositions: { ...(state.examGraphPositions || {}), ...positions },
      }));
    },

    resetExamGraphLayout: () => {
      set({ examGraphPositions: {} });
    },

    addExamGraphEdge: (edge) => {
      const created: AttackGraphEdge = {
        ...edge,
        id: edge.id || `exedge_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        createdAt: edge.createdAt || new Date().toISOString(),
      };
      set((state) => ({ examGraphEdges: [...(state.examGraphEdges || []), created] }));
      return created;
    },

    updateExamGraphEdge: (id, updates) => {
      set((state) => ({
        examGraphEdges: (state.examGraphEdges || []).map((e) => (e.id === id ? { ...e, ...updates, id } : e)),
      }));
    },

    deleteExamGraphEdge: (id) => {
      set((state) => ({ examGraphEdges: (state.examGraphEdges || []).filter((e) => e.id !== id) }));
    },

    clearExamGraphEdges: () => {
      set({ examGraphEdges: [] });
    },

    addExamCustomNode: (host) => {
      const created: ExamCustomHost = {
        ...host,
        id: `exhost_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      set((state) => ({ examCustomNodes: [...(state.examCustomNodes || []), created] }));
      return created;
    },

    updateExamCustomNode: (id, patch) => {
      set((state) => ({
        examCustomNodes: (state.examCustomNodes || []).map((n) => (n.id === id ? { ...n, ...patch, id } : n)),
      }));
    },

    deleteExamCustomNode: (id) => {
      set((state) => {
        const nextPositions = { ...(state.examGraphPositions || {}) };
        delete nextPositions[id];
        return {
          examCustomNodes: (state.examCustomNodes || []).filter((n) => n.id !== id),
          examGraphEdges: (state.examGraphEdges || []).filter((e) => e.sourceId !== id && e.targetId !== id),
          examGraphPositions: nextPositions,
        };
      });
    },
  };
}
