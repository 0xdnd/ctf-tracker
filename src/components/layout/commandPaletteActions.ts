import type { LucideIcon } from 'lucide-react';
import {
  Award,
  Calculator,
  Code,
  Copy,
  Crosshair,
  Database,
  GraduationCap,
  KeyRound,
  Keyboard,
  NotebookPen,
  NotebookText,
  Plus,
  Route,
  Settings,
  ShieldAlert,
  SquareTerminal,
  Terminal,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useNotesWorkspaceStore } from '../../store/useNotesWorkspaceStore';
import { useOnboardingStore } from '../../onboarding/useOnboardingStore';
import { PHASE_COUNT } from '../../data/catalogStats';
import { safeCopyToClipboard, playCyberSound } from '../../utils/helpers';

export const ACTION_GROUP_ORDER = ['Pages', 'Actions', 'Appearance and help'] as const;
export type ActionGroup = (typeof ACTION_GROUP_ORDER)[number];

const ACTION_GROUPS: Record<string, ActionGroup> = {
  'action-exam': 'Pages',
  'action-vault': 'Pages',
  'action-reverse-shells': 'Pages',
  'action-privesc': 'Pages',
  'action-methodology': 'Pages',
  'action-writeup': 'Pages',
  'action-oscp-points-calculator': 'Pages',
  'theme-offsec': 'Appearance and help',
  'theme-htb': 'Appearance and help',
  'theme-obsidian': 'Appearance and help',
  'action-settings': 'Appearance and help',
  'action-shortcuts': 'Appearance and help',
  'action-replay-tour': 'Appearance and help',
};

export const groupOfAction = (id: string): ActionGroup => ACTION_GROUPS[id] ?? 'Actions';

export interface PaletteQuickAction {
  id: string;
  label: string;
  keywords?: string[];
  icon: LucideIcon;
  execute: () => void;
}

export interface BuildQuickActionsDeps {
  navigate: (to: string) => void;
  lhost: string;
  targetIp: string;
  soundEnabled: boolean;
  close: () => void;
}

export function buildQuickActions({
  navigate,
  lhost,
  targetIp,
  soundEnabled,
  close,
}: BuildQuickActionsDeps): PaletteQuickAction[] {
  const ctf = () => useCtfStore.getState();

  return [
    {
      id: 'action-copy-lhost',
      label: `Copy LHOST / Attacker IP (${lhost || '10.10.14.X'})`,
      icon: Copy,
      execute: () => {
        safeCopyToClipboard(lhost || '10.10.14.X');
        if (soundEnabled) playCyberSound('click');
        close();
      },
    },
    {
      id: 'action-copy-target',
      label: `Copy Active Target IP (${targetIp || '10.10.10.X'})`,
      icon: Crosshair,
      execute: () => {
        safeCopyToClipboard(targetIp || '10.10.10.X');
        if (soundEnabled) playCyberSound('click');
        close();
      },
    },
    {
      id: 'action-snippets',
      label: 'Open snippets drawer (Alt+S)',
      icon: Code,
      execute: () => {
        close();
        ctf().setSnippetsDrawerOpen(true);
      },
    },
    {
      id: 'action-notes-workspace',
      label: 'Open or close the notes panel (Alt+N)',
      keywords: ['field notes', 'workspace', 'sidecar', 'notes'],
      icon: NotebookText,
      execute: () => {
        close();
        useNotesWorkspaceStore.getState().toggleOpen();
      },
    },
    {
      id: 'action-revshell',
      label: 'Open reverse shell generator',
      icon: Zap,
      execute: () => {
        close();
        ctf().setRevShellModalOpen(true);
      },
    },
    {
      id: 'action-exam',
      label: 'Jump to Exam Simulator (Alt+E)',
      keywords: ['oscp', 'cpts', 'simulator'],
      icon: Timer,
      execute: () => {
        close();
        navigate('/exam');
      },
    },
    {
      id: 'action-vault',
      label: 'Jump to Evidence & Loot Vault',
      keywords: ['evidence', 'loot'],
      icon: KeyRound,
      execute: () => {
        close();
        navigate('/vault');
      },
    },
    {
      id: 'action-switch-operator',
      label: 'Switch profile or log in (Alt+O)',
      keywords: ['operator', 'profile', 'login'],
      icon: Users,
      execute: () => {
        close();
        useAuthStore.getState().setOperatorProfileModalOpen(true);
      },
    },
    {
      id: 'action-dossier',
      label: 'About ZeroBox and its creator',
      keywords: ['dossier', 'daniel', 'dayan', 'creator', 'about'],
      icon: Terminal,
      execute: () => {
        close();
        ctf().setOperatorModalOpen(true);
      },
    },
    {
      id: 'action-recon',
      label: 'Recon and scan automation',
      icon: Zap,
      execute: () => {
        close();
        ctf().setReconAutomationModalOpen(true);
      },
    },
    {
      id: 'action-add-box',
      label: 'Add Custom Box',
      icon: Plus,
      execute: () => {
        close();
        ctf().setNewMachineModalOpen(true);
      },
    },
    {
      id: 'action-reverse-shells',
      label: 'Reverse Shells',
      keywords: ['forge', 'payloads', 'listener', 'revshell'],
      icon: SquareTerminal,
      execute: () => {
        close();
        navigate('/reverse-shell');
      },
    },
    {
      id: 'action-privesc',
      label: 'PrivEsc & PEAS Triage (Full-Path Binary Reference)',
      keywords: ['linpeas', 'winpeas', 'privesc', 'sudo', 'suid', 'getcap', 'capabilities', 'gtfobins', 'full path', 'whoami'],
      icon: ShieldAlert,
      execute: () => {
        close();
        ctf().setActiveTab('privesc');
        navigate('/privesc');
      },
    },
    {
      id: 'action-methodology',
      label: `Attack Methodology (${PHASE_COUNT}-Phases)`,
      icon: Route,
      execute: () => {
        close();
        navigate('/methodology');
      },
    },
    {
      id: 'action-writeup',
      label: 'Open Writeup Studio',
      icon: NotebookPen,
      execute: () => {
        close();
        ctf().setActiveTab('writeup');
        navigate('/writeup');
      },
    },
    {
      id: 'action-backup',
      label: 'Backup and restore',
      keywords: ['json', 'export', 'import', 'backup'],
      icon: Database,
      execute: () => {
        close();
        ctf().setBackupModalOpen(true);
      },
    },
    {
      id: 'action-settings',
      label: 'Open settings and themes',
      keywords: ['operator', 'settings', 'themes', 'preferences'],
      icon: Settings,
      execute: () => {
        close();
        ctf().setSettingsModalOpen(true);
      },
    },
    {
      id: 'theme-offsec',
      label: 'Switch theme: Red Team / OffSec',
      icon: Crosshair,
      execute: () => {
        ctf().setThemePreset('offsec');
        close();
      },
    },
    {
      id: 'theme-htb',
      label: 'Switch theme: Hack The Box',
      icon: Terminal,
      execute: () => {
        ctf().setThemePreset('htb');
        close();
      },
    },
    {
      id: 'theme-obsidian',
      label: 'Switch theme: Obsidian',
      icon: Zap,
      execute: () => {
        ctf().setThemePreset('obsidian');
        close();
      },
    },
    {
      id: 'action-flexcard',
      label: 'Export operator flex card (PNG)',
      icon: Award,
      execute: () => {
        close();
        ctf().setFlexCardModalOpen(true);
      },
    },
    {
      id: 'action-share-passed',
      label: 'Share that I passed',
      keywords: ['passed', 'exam', 'certification', 'oscp', 'cpts', 'crto', 'oswe', 'card', 'png'],
      icon: Award,
      execute: () => {
        close();
        ctf().setFlexCardModalOpen(true, 'passed');
      },
    },
    {
      id: 'action-oscp-points-calculator',
      label: 'OSCP points calculator',
      icon: Calculator,
      execute: () => {
        close();
        navigate('/oscp-points-calculator');
      },
    },
    {
      id: 'action-shortcuts',
      label: 'Keyboard shortcuts (?)',
      icon: Keyboard,
      execute: () => {
        close();
        ctf().setShortcutsModalOpen(true);
      },
    },
    {
      id: 'action-replay-tour',
      label: 'Replay the tour',
      keywords: ['tour', 'help', 'guide', 'welcome'],
      icon: GraduationCap,
      execute: () => {
        close();
        useOnboardingStore.getState().replayTour('full');
      },
    },
  ];
}
