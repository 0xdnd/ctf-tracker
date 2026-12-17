import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useCtfStore } from '../store/useCtfStore';
import { useExamStore } from '../store/examStore';
import { useAuthStore } from '../store/useAuthStore';
import { useNotesWorkspaceStore } from '../store/useNotesWorkspaceStore';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound } from '../utils/helpers';
import { ViewMode } from '../types';
import { stripTrailingSlash } from '../utils/pathUtils';
import { useOnboardingStore } from '../onboarding/useOnboardingStore';
import { hasActiveFocusTrap } from './useFocusTrap';
import { createMachineFilter } from '../utils/machineFilter';

export function useTacticalHotkeys() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    setViewMode,
    selectedMachineId,
    setSelectedMachineId,
    activeTargetId,
    setActiveTarget,
    isTimerRunning,
    startTimer,
    pauseTimer,
    toggleUserFlag,
    toggleRootFlag,
    setCommandPaletteOpen,
    setReconAutomationModalOpen,
    setShortcutsModalOpen,
    setBackupModalOpen,
    setFlexCardModalOpen,
    setReportMachineId,
    setNotesImportModalOpen,
    setOperatorModalOpen,
    setLicenseModalOpen,
    currentProfileId,
    saveProfileData,
    soundEnabled,
    zoomIn,
    zoomOut,
    setUiScale,
    snippetsDrawerOpen,
    setSnippetsDrawerOpen,
    revShellModalOpen,
    setRevShellModalOpen,
    filterDrawerOpen,
    setFilterDrawerOpen,
  } = useCtfStore(
    useShallow((s) => ({
      setViewMode: s.setViewMode,
      selectedMachineId: s.selectedMachineId,
      setSelectedMachineId: s.setSelectedMachineId,
      activeTargetId: s.activeTargetId,
      setActiveTarget: s.setActiveTarget,
      isTimerRunning: s.isTimerRunning,
      startTimer: s.startTimer,
      pauseTimer: s.pauseTimer,
      toggleUserFlag: s.toggleUserFlag,
      toggleRootFlag: s.toggleRootFlag,
      setCommandPaletteOpen: s.setCommandPaletteOpen,
      setReconAutomationModalOpen: s.setReconAutomationModalOpen,
      setShortcutsModalOpen: s.setShortcutsModalOpen,
      setBackupModalOpen: s.setBackupModalOpen,
      setFlexCardModalOpen: s.setFlexCardModalOpen,
      reportMachineId: s.reportMachineId,
      setReportMachineId: s.setReportMachineId,
      setNotesImportModalOpen: s.setNotesImportModalOpen,
      setOperatorModalOpen: s.setOperatorModalOpen,
      setLicenseModalOpen: s.setLicenseModalOpen,
      currentProfileId: s.currentProfileId,
      saveProfileData: s.saveProfileData,
      soundEnabled: s.soundEnabled,
      zoomIn: s.zoomIn,
      zoomOut: s.zoomOut,
      setUiScale: s.setUiScale,
      snippetsDrawerOpen: s.snippetsDrawerOpen,
      setSnippetsDrawerOpen: s.setSnippetsDrawerOpen,
      revShellModalOpen: s.revShellModalOpen,
      setRevShellModalOpen: s.setRevShellModalOpen,
      filterDrawerOpen: s.filterDrawerOpen,
      setFilterDrawerOpen: s.setFilterDrawerOpen,
    }))
  );

  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      // The first-visit tour, section guides and Guide Center are modal: no global shortcuts (Ctrl+K, ?, ...) while one is up,
      // or while a guide launch is on its way to its page.
      // A hands-on step lets through only the shortcut it asks the visitor to try.
      const onboarding = useOnboardingStore.getState();
      if (onboarding.tourActive || onboarding.guide || onboarding.finishedGuide || onboarding.guideCenterOpen || onboarding.launchPending) {
        const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
        const allowed =
          (onboarding.handsOn === 'layout' && plain && ['1', '2', '3', '4'].includes(e.key)) ||
          (onboarding.handsOn === 'palette' && (e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K'));
        if (!allowed) return;
      }

      // 0. Escape Key: Dismiss open modals / selections, but blur active inputs first
      if (e.key === 'Escape') {
        if (
          e.defaultPrevented ||
          (typeof document !== 'undefined' && Boolean(document.querySelector('[data-escape-open="true"]')))
        ) {
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable)
        ) {
          activeEl.blur();
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        if (snippetsDrawerOpen) {
          setSnippetsDrawerOpen(false);
          return;
        }
        if (useExamStore.getState().isQuickDrawerOpen) {
          useExamStore.getState().setQuickDrawerOpen(false);
          return;
        }
        if (revShellModalOpen) {
          setRevShellModalOpen(false);
          return;
        }
        if (filterDrawerOpen) {
          setFilterDrawerOpen(false);
          return;
        }

        setShortcutsModalOpen(false);
        setCommandPaletteOpen(false);
        setReconAutomationModalOpen(false);
        setBackupModalOpen(false);
        setFlexCardModalOpen(false);
        setReportMachineId(null);
        setNotesImportModalOpen(false);
        setOperatorModalOpen(false);
        setLicenseModalOpen(false);
        if (selectedMachineId) {
          setSelectedMachineId(null);
        }
        return;
      }

      // Key repeat bounce protection for modal and drawer triggers
      if (e.repeat && (e.ctrlKey || e.altKey || e.metaKey || ['?', '/', '1', '2', '3', '4', 'f', 'F', 't', 'T', 'v', 'V', 'u', 'U', 'r', 'R', 'e', 'E', ' '].includes(e.key))) {
        return;
      }

      // Tactical 1-Click Save (Ctrl+S / Cmd+S)
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        e.stopPropagation();
        saveProfileData(currentProfileId);
        if (soundEnabled) playCyberSound('root');
        return;
      }

      // Tactical Command Palette (Ctrl+K / Cmd+K)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        e.stopPropagation();
        const currentOpen = useCtfStore.getState().commandPaletteOpen;
        setCommandPaletteOpen(!currentOpen);
        if (soundEnabled) playCyberSound('toggle');
        return;
      }

      // Alt+S or Ctrl+Space: Toggle Snippets Drawer
      if ((e.altKey && (e.key === 's' || e.key === 'S')) || (e.ctrlKey && e.code === 'Space')) {
        e.preventDefault();
        e.stopPropagation();
        setSnippetsDrawerOpen(!snippetsDrawerOpen);
        if (soundEnabled) playCyberSound('toggle');
        return;
      }

      // Alt+E: Toggle Exam Mission Quick Action Drawer
      if (e.altKey && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        e.stopPropagation();
        useExamStore.getState().toggleQuickDrawer();
        if (soundEnabled) playCyberSound('toggle');
        return;
      }

      // Alt+N: Toggle Field Notes Workspace Sidecar
      if (e.altKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        e.stopPropagation();
        useNotesWorkspaceStore.getState().toggleOpen();
        if (soundEnabled) playCyberSound('toggle');
        return;
      }

      // Ctrl/Cmd+O: note switcher. Works while typing in a field; yields to the command palette.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'o') {
        if (useCtfStore.getState().commandPaletteOpen) return;
        e.preventDefault();
        e.stopPropagation();
        useNotesWorkspaceStore.getState().openNoteSwitcher();
        return;
      }

      // Alt+K: "Open anything" switcher in the notes dock. Only while the dock is open, so it never
      // swallows the chord elsewhere. (Ctrl/Cmd+P is print, Alt+O is the operator switcher.)
      // On macOS Option+K types a dead-key character ("˚"), so there the physical-key match is skipped
      // while typing in a field and only a literal k/K counts; elsewhere the physical key is safe.
      const kTarget = e.target as HTMLElement | null;
      const typingInField = Boolean(
        kTarget && (kTarget.tagName === 'INPUT' || kTarget.tagName === 'TEXTAREA' || kTarget.isContentEditable)
      );
      const isMacPlatform =
        typeof navigator !== 'undefined' &&
        /mac|iphone|ipad/i.test(
          (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
            navigator.platform ||
            ''
        );
      const kByCode = e.code === 'KeyK' && !(isMacPlatform && typingInField);
      if (e.altKey && !e.ctrlKey && !e.metaKey && (kByCode || e.key === 'k' || e.key === 'K')) {
        const workspace = useNotesWorkspaceStore.getState();
        if (workspace.isOpen) {
          e.preventDefault();
          e.stopPropagation();
          workspace.setSwitcherOpen(!workspace.isSwitcherOpen);
          if (soundEnabled) playCyberSound('toggle');
          return;
        }
      }

      // Alt+F: Toggle Focus Mode
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        e.stopPropagation();
        useCtfStore.getState().toggleFocusMode();
        if (soundEnabled) playCyberSound('toggle');
        return;
      }

      // Executive Pre-Report Generator / Print Preview (Ctrl+P / Cmd+P)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        if (
          useCtfStore.getState().reportMachineId !== null ||
          Boolean(document.querySelector('[data-report-modal="true"], [role="dialog"][aria-label*="Report" i]'))
        ) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        const storeMachines = useCtfStore.getState().machines;
        const targetId = activeTargetId || selectedMachineId || (storeMachines.length > 0 ? storeMachines[0].id : null);
        if (targetId) {
          setReportMachineId(targetId);
          if (soundEnabled) playCyberSound('click');
        }
        return;
      }

      // Open modals/drawers own plain single-key typing; never fire background hotkeys behind them.
      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        const s = useCtfStore.getState();
        const anyStoreModal =
          s.commandPaletteOpen ||
          s.settingsModalOpen ||
          s.shortcutsModalOpen ||
          s.newMachineModalOpen ||
          s.backupModalOpen ||
          s.reconAutomationModalOpen ||
          s.selectedMachineId !== null ||
          s.reportMachineId !== null ||
          s.operatorModalOpen ||
          s.licenseModalOpen ||
          s.notesImportModalOpen ||
          s.flexCardModalOpen ||
          s.snippetsDrawerOpen ||
          s.revShellModalOpen ||
          s.filterDrawerOpen ||
          useExamStore.getState().isQuickDrawerOpen ||
          useAuthStore.getState().operatorProfileModalOpen ||
          useNotesWorkspaceStore.getState().isNoteSwitcherOpen;
        const modalAncestor = (e.target instanceof Element ? e.target : document.activeElement)?.closest?.('[aria-modal="true"]');
        const staleClosedShortcuts =
          modalAncestor?.getAttribute('aria-labelledby') === 'keyboard-shortcuts-title' && !s.shortcutsModalOpen;
        if (anyStoreModal || (hasActiveFocusTrap() && modalAncestor && !staleClosedShortcuts)) {
          return;
        }
      }

      // Ignore single-character keybindings when active element is an input, textarea, or select
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return;
      }

      // Focus Mode toggle: 'f' or 'F' (when outside inputs)
      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        useCtfStore.getState().toggleFocusMode();
        if (soundEnabled) playCyberSound('toggle');
        return;
      }

      // 1. Help / Shortcuts Cheat Sheet: '?' or Shift+'/'
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsModalOpen(true);
        if (soundEnabled) playCyberSound('click');
        return;
      }

      // 2. View Mode Switchers: '1' -> Kanban, '2' -> Table, '3' -> Grid (Cards), '4' -> Graph
      if (['1', '2', '3', '4'].includes(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        const currentPath = stripTrailingSlash(location.pathname);
        if (currentPath !== '/tracker' && currentPath !== '/') {
          navigate('/tracker');
        }
        const viewMap: Record<string, ViewMode> = {
          '1': 'kanban',
          '2': 'table',
          '3': 'grid',
          '4': 'graph',
        };
        setViewMode(viewMap[e.key]);
        if (soundEnabled) playCyberSound('click');
        return;
      }

      // 3. Focus Search: '/'
      if (e.key === '/' && !e.shiftKey && !e.ctrlKey) {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder*="Search"]') as HTMLInputElement | null;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
        return;
      }

      // 4. Timer Play/Pause: 't'
      if (e.key === 't' || e.key === 'T') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          if (isTimerRunning) {
            pauseTimer();
          } else {
            startTimer();
          }
          if (soundEnabled) playCyberSound('click');
          return;
        }
      }

      // 4.5. Open Rapid Reverse Shell Crafter: Alt+R, Alt+P, or Ctrl+Shift+R
      if (
        (e.altKey && (e.key === 'r' || e.key === 'R' || e.key === 'p' || e.key === 'P')) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'r' || e.key === 'R'))
      ) {
        e.preventDefault();
        setRevShellModalOpen(true);
        if (soundEnabled) playCyberSound('click');
        return;
      }

      // 5. Open Scan & Payload Crafter: 'p'
      if (e.key === 'p' || e.key === 'P') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          setReconAutomationModalOpen(true);
          if (soundEnabled) playCyberSound('click');
          return;
        }
      }

      // 6. Export Obsidian Vault: Alt+Shift+V (modifier required so stray 'v' keystrokes never trigger a zip download)
      if ((e.key === 'v' || e.key === 'V') && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        try {
          const currentStore = useCtfStore.getState();
          const { generateObsidianVaultZip } = await import('../utils/obsidianVaultExporter');
          const zipBlob = await generateObsidianVaultZip(currentStore.machines, currentStore.cheatsheets);
          const url = URL.createObjectURL(zipBlob);
          const link = document.createElement('a');
          link.href = url;
          const dateStr = new Date().toISOString().slice(0, 10);
          link.download = `ZeroBox-Obsidian-Vault-${dateStr}.zip`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          if (soundEnabled) playCyberSound('root');
        } catch (err) {
          console.error('Failed to export Obsidian Vault via hotkey:', err);
        }
        return;
      }

      // 7. Quick User Flag: 'u'
      if (e.key === 'u' || e.key === 'U') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey && activeTargetId) {
          e.preventDefault();
          toggleUserFlag(activeTargetId);
          if (soundEnabled) playCyberSound('flag');
          return;
        }
      }

      // 8. Quick Root Flag: 'r'
      if (e.key === 'r' || e.key === 'R') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey && activeTargetId) {
          e.preventDefault();
          toggleRootFlag(activeTargetId);
          if (soundEnabled) playCyberSound('root');
          return;
        }
      }

      // 9. Inspect Selected Target Modal: 'Space'
      // Never hijack Space when modifiers are held, an earlier keydown handler claimed it,
      // or a focused interactive control (such as a drag handle or button) owns Space.
      if (e.key === ' ' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.defaultPrevented && !selectedMachineId && activeTargetId) {
        const focusedInteractive = activeEl?.closest(
          'button, a[href], summary, [role="button"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="radio"], [role="slider"], [role="combobox"], [aria-roledescription="draggable"]'
        );
        if (!focusedInteractive) {
          e.preventDefault();
          setSelectedMachineId(activeTargetId);
          if (soundEnabled) playCyberSound('click');
          return;
        }
      }

      // 10. Target Navigation: 'j' or 'Alt+ArrowDown' (Next Target), 'k' or 'Alt+ArrowUp' (Previous Target)
      if ((e.key === 'j' && !e.ctrlKey && !e.altKey && !e.metaKey) || (e.altKey && e.key === 'ArrowDown')) {
        e.preventDefault();
        const store = useCtfStore.getState();
        const filtered = store.machines.filter(createMachineFilter(store.filters));
        const currentMachines = filtered.length > 0 ? filtered : store.machines;
        const currentIndex = currentMachines.findIndex((m) => m.id === activeTargetId);
        const nextIndex = currentIndex < currentMachines.length - 1 ? currentIndex + 1 : 0;
        if (currentMachines[nextIndex]) {
          setActiveTarget(currentMachines[nextIndex].id);
          if (soundEnabled) playCyberSound('click');
        }
        return;
      }

      if ((e.key === 'k' && !e.ctrlKey && !e.altKey && !e.metaKey) || (e.altKey && e.key === 'ArrowUp')) {
        e.preventDefault();
        const store = useCtfStore.getState();
        const filtered = store.machines.filter(createMachineFilter(store.filters));
        const currentMachines = filtered.length > 0 ? filtered : store.machines;
        const currentIndex = currentMachines.findIndex((m) => m.id === activeTargetId);
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : currentMachines.length - 1;
        if (currentMachines[prevIndex]) {
          setActiveTarget(currentMachines[prevIndex].id);
          if (soundEnabled) playCyberSound('click');
        }
        return;
      }

      // 10.5 Operator Profile Switcher: Alt+O or Ctrl+Shift+O
      if ((e.altKey && (e.key === 'o' || e.key === 'O')) || (e.ctrlKey && e.shiftKey && (e.key === 'o' || e.key === 'O'))) {
        e.preventDefault();
        useAuthStore.getState().setOperatorProfileModalOpen(true);
        if (soundEnabled) playCyberSound('engage');
        return;
      }

      // 11. UI Display Scale: '-' or '_' (Zoom Out / Smaller), '+' or '=' (Zoom In / Larger), '0' (Reset to 100%)
      if (e.key === '-' || e.key === '_') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          zoomOut();
          if (soundEnabled) playCyberSound('click');
          return;
        }
      }

      if (e.key === '+' || e.key === '=') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          zoomIn();
          if (soundEnabled) playCyberSound('click');
          return;
        }
      }

      if (e.key === '0') {
        if (!e.ctrlKey && !e.altKey && !e.metaKey) {
          e.preventDefault();
          setUiScale('normal');
          if (soundEnabled) playCyberSound('click');
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    navigate,
    location.pathname,
    setViewMode,
    selectedMachineId,
    setSelectedMachineId,
    activeTargetId,
    setActiveTarget,
    isTimerRunning,
    startTimer,
    pauseTimer,
    toggleUserFlag,
    toggleRootFlag,
    setCommandPaletteOpen,
    setReconAutomationModalOpen,
    setShortcutsModalOpen,
    setBackupModalOpen,
    setFlexCardModalOpen,
    setReportMachineId,
    setNotesImportModalOpen,
    setOperatorModalOpen,
    setLicenseModalOpen,
    currentProfileId,
    saveProfileData,
    soundEnabled,
    zoomIn,
    zoomOut,
    setUiScale,
    snippetsDrawerOpen,
    setSnippetsDrawerOpen,
    revShellModalOpen,
    setRevShellModalOpen,
    filterDrawerOpen,
    setFilterDrawerOpen,
  ]);
}
