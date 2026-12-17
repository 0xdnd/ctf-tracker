import React from 'react';
import { ScrollFade, useScrollEdges } from '../common/ScrollFade';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { X, Volume2, VolumeX, Database, Plus, Search, Server, Copy, Check, ChevronRight, ChevronDown, Save, Coffee, Scale, Settings, User, KeyRound, SquareTerminal, NotebookPen, Timer, Compass, ShieldAlert } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockBodyScroll, unlockBodyScroll } from '../common/Modal';
import { stripTrailingSlash } from '../../utils/pathUtils';
import { useCtfStore, type ActiveTab } from '../../store/useCtfStore';
import { useOnboardingStore } from '../../onboarding/useOnboardingStore';
import { countDueReviews } from '../../utils/spacedRepetition';
import { useAuthStore } from '../../store/useAuthStore';
import { playCyberSound, safeCopyToClipboard, CREATOR_PROFILE_LINKS } from '../../utils/helpers';
import { CyberLogo } from '../common/CyberLogo';
import { AnalyticsMonitorIcon } from '../common/icons/AnalyticsMonitorIcon';
import { ThemeToggle } from '../common/ThemeToggle';

// Only shown inside the opened menu sheet, so it loads on first use.
const ThemePresetDropdown = React.lazy(() =>
  import('../common/ThemePresetDropdown').then((m) => ({ default: m.ThemePresetDropdown }))
);

interface MobileNavDrawerProps {
  /** Same handler the bottom tabs use: sets the tab, navigates and closes the menu. */
  onNavigate: (path: string, tabId: ActiveTab, state?: { scrollTo: string }) => void;
}

/**
 * The slide-out menu behind the mobile "More" tab. Loaded the first time the menu opens (MobileNav keeps it
 * mounted afterwards so the close animation still plays), so it stays out of the entry bundle.
 */
const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({ onNavigate }) => {
  const location = useLocation();

  const {
    machines,
    mobileMenuOpen,
    setMobileMenuOpen,
    setCommandPaletteOpen,
    setNewMachineModalOpen,
    setBackupModalOpen,
    soundEnabled,
    toggleSound,
    globalVars,
    setGlobalVars,
    saveProfileData,
    currentProfileId,
    setOperatorModalOpen,
    setLicenseModalOpen,
    setSettingsModalOpen,
  } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      mobileMenuOpen: s.mobileMenuOpen,
      setMobileMenuOpen: s.setMobileMenuOpen,
      setCommandPaletteOpen: s.setCommandPaletteOpen,
      setNewMachineModalOpen: s.setNewMachineModalOpen,
      setBackupModalOpen: s.setBackupModalOpen,
      soundEnabled: s.soundEnabled,
      toggleSound: s.toggleSound,
      globalVars: s.globalVars,
      setGlobalVars: s.setGlobalVars,
      saveProfileData: s.saveProfileData,
      currentProfileId: s.currentProfileId,
      setOperatorModalOpen: s.setOperatorModalOpen,
      setLicenseModalOpen: s.setLicenseModalOpen,
      setSettingsModalOpen: s.setSettingsModalOpen,
    }))
  );

  const user = useAuthStore((s) => s.user);
  const [copiedVar, setCopiedVar] = React.useState<'lhost' | 'lport' | null>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  // The body only mounts while the menu is open, so re-measure on open. The "scroll down" cue shows while more is below.
  const bodyAtEnd = !useScrollEdges(bodyRef, 'y', mobileMenuOpen).end;
  const [justSavedMobile, setJustSavedMobile] = React.useState(false);

  const drawerRef = useFocusTrap<HTMLDivElement>({
    isActive: mobileMenuOpen,
    onClose: () => setMobileMenuOpen(false),
  });

  // Lock page scroll while the drawer is open using ref-counted modal lock.
  React.useLayoutEffect(() => {
    if (!mobileMenuOpen) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [mobileMenuOpen]);

  const { totalMachines, rootedMachines } = React.useMemo(() => {
    let rooted = 0;
    for (let i = 0; i < machines.length; i++) {
      const s = machines[i].status;
      if (s === 'root' || s === 'completed') rooted++;
    }
    return { totalMachines: machines.length, rootedMachines: rooted };
  }, [machines]);

  const handleMobileQuickSave = () => {
    saveProfileData(currentProfileId);
    setJustSavedMobile(true);
    if (soundEnabled) playCyberSound('root');
    setTimeout(() => setJustSavedMobile(false), 2000);
  };

  const dueReviews = React.useMemo(() => countDueReviews(machines, Date.now()), [machines]);

  const handleCopyVar = async (val: string, field: 'lhost' | 'lport') => {
    if (!val) return;
    await safeCopyToClipboard(val);
    setCopiedVar(field);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedVar(null), 2000);
  };

  const rowBase =
    'interactive-surface w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-left transition-colors cursor-pointer';
  const rowState = (active: boolean) =>
    active
      ? 'bg-surface-hover text-primary font-medium'
      : 'text-secondary hover:text-primary';
  const sectionLabel = 'text-[11px] font-medium text-muted px-1 mb-1';
  const iconCls = 'w-4 h-4 text-muted flex-shrink-0';

  if (typeof document === 'undefined') return null;

  return createPortal(
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-drawer flex font-sans">
            {/* Backdrop */}
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] } }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-surface-inverse/70 backdrop-blur-[2px]"
            />

            {/* Sliding panel */}
            <m.div
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%', transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] } }}
              transition={{ type: 'spring', duration: 0.28, bounce: 0 }}
              className="relative ml-auto w-[85%] max-w-sm h-full max-h-[100dvh] bg-surface-elevated border-l border-subtle surface-elevated-depth flex flex-col z-10 overflow-hidden"
            >
              {/* Drawer header */}
              <div className="p-4 border-b border-subtle flex items-center justify-between bg-surface-elevated">
                <div className="flex items-center gap-2.5">
                  <CyberLogo size="md" />
                  <div>
                    <div className="font-semibold text-primary text-sm tracking-tight">
                      ZERO<span className="text-accent">BOX</span>
                    </div>
                    <div className="text-[11px] text-muted">Lab and CTF suite</div>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-11 h-11 flex items-center justify-center rounded-lg text-muted hover:text-primary hover:bg-surface-hover active:bg-surface-active active:scale-[0.97] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer body */}
              <ScrollFade ref={bodyRef} unstyled axis="y" fade="end" fadeSize="28px" className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-10 space-y-5 text-sm scrollbar-thin">
                {/* Operator and save */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <div className="text-xs text-muted">
                      Profile <span className="text-primary font-medium">{user ? user.name : 'Local profile'}</span>
                    </div>
                    <div className="text-xs text-muted tabular-nums">
                      <span className="font-mono tabular-nums text-secondary">{rootedMachines} / {totalMachines}</span> solved
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleMobileQuickSave}
                      className={`min-h-[44px] px-2 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-1.5 border cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        justSavedMobile
                          ? 'bg-callout-success-bg border-callout-success-border text-callout-success-fg'
                          : 'bg-surface-base border-subtle text-primary hover:bg-surface-hover active:bg-surface-active'
                      }`}
                    >
                      {justSavedMobile ? <Check className="w-3.5 h-3.5 copy-pop" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{justSavedMobile ? 'Saved' : 'Save data'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        useAuthStore.getState().setOperatorProfileModalOpen(true);
                        if (soundEnabled) playCyberSound('click');
                      }}
                      className="min-h-[44px] px-2 rounded-lg font-medium text-sm bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-active active:scale-[0.97] transition-colors flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Profiles</span>
                    </button>
                  </div>
                </div>

                {/* Payload variables */}
                <div className="space-y-2">
                  <div className={`${sectionLabel} flex items-center gap-1.5`}>
                    <Server className="w-3 h-3" /> Your IP and listener port
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-muted">Your IP (LHOST)</span>
                      <div className={`flex items-center gap-1 mt-0.5 bg-surface-sunken px-2 min-h-[44px] rounded-lg border transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40 ${
                        copiedVar === 'lhost' ? 'border-callout-success-border' : 'border-subtle'
                      }`}>
                        <input
                          type="text"
                          id="mobile-lhost-input"
                          name="mobile-lhost"
                          aria-label="Attacker Host LHOST"
                          value={globalVars.lhost}
                          onChange={(e) => setGlobalVars({ lhost: e.target.value })}
                          className="h-11 w-full bg-transparent text-primary font-mono tabular-nums text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="Copy LHOST"
                          onClick={() => handleCopyVar(globalVars.lhost, 'lhost')}
                          className="p-2 rounded-md transition-colors inline-flex items-center justify-center gap-0.5 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 text-muted hover:text-primary hover:bg-surface-hover active:bg-surface-active cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          title="Copy LHOST"
                        >
                          {copiedVar === 'lhost' ? (
                            <Check className="w-3.5 h-3.5 copy-pop text-callout-success-fg" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="text-[11px] text-muted">Listener port (LPORT)</span>
                      <div className={`flex items-center gap-1 mt-0.5 bg-surface-sunken px-2 min-h-[44px] rounded-lg border transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40 ${
                        copiedVar === 'lport' ? 'border-callout-success-border' : 'border-subtle'
                      }`}>
                        <input
                          type="text"
                          id="mobile-lport-input"
                          name="mobile-lport"
                          aria-label="Attacker Port LPORT"
                          value={globalVars.lport}
                          onChange={(e) => setGlobalVars({ lport: e.target.value })}
                          className="h-11 w-full bg-transparent text-primary font-mono tabular-nums text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="Copy LPORT"
                          onClick={() => handleCopyVar(globalVars.lport, 'lport')}
                          className="p-2 rounded-md transition-colors inline-flex items-center justify-center gap-0.5 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 text-muted hover:text-primary hover:bg-surface-hover active:bg-surface-active cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          title="Copy LPORT"
                        >
                          {copiedVar === 'lport' ? (
                            <Check className="w-3.5 h-3.5 copy-pop text-callout-success-fg" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Modules */}
                <div className="space-y-0.5">
                  <div className={sectionLabel}>Modules</div>

                  <button
                    onClick={() => onNavigate('/vault', 'vault')}
                    className={`${rowBase} ${rowState(location.pathname.startsWith('/vault') || location.pathname.startsWith('/evidence') || location.pathname.startsWith('/loot'))}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <KeyRound className={iconCls} />
                      <span>Evidence Vault</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => onNavigate('/reverse-shell', 'revshell')}
                    className={`${rowBase} ${rowState(location.pathname.startsWith('/reverse-shell'))}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <SquareTerminal className={iconCls} />
                      <span>Reverse Shells</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => onNavigate('/privesc', 'privesc')}
                    className={`${rowBase} ${rowState(location.pathname.startsWith('/privesc'))}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldAlert className={iconCls} />
                      <span>PrivEsc &amp; PEAS</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => onNavigate('/writeup', 'writeup')}
                    className={`${rowBase} ${rowState(location.pathname.startsWith('/writeup'))}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <NotebookPen className={iconCls} />
                      <span>Writeup Studio</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => onNavigate('/exam', 'exam')}
                    className={`${rowBase} ${rowState(stripTrailingSlash(location.pathname) === '/exam')}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Timer className={iconCls} />
                      <span>Exam Simulator (OSCP)</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => onNavigate('/analytics', 'analytics', dueReviews > 0 ? { scrollTo: 'review' } : undefined)}
                    className={`${rowBase} ${rowState(stripTrailingSlash(location.pathname) === '/analytics')}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <AnalyticsMonitorIcon className={iconCls} />
                      <span>Analytics</span>
                      {dueReviews > 0 && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-callout-warn-bg text-callout-warn-fg border border-callout-warn-border font-mono font-bold tabular-nums">
                          {dueReviews}
                          <span className="sr-only"> {dueReviews === 1 ? 'review' : 'reviews'} due</span>
                        </span>
                      )}
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setCommandPaletteOpen(true);
                    }}
                    className={`${rowBase} ${rowState(false)}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Search className={iconCls} />
                      <span>Command Search<span className="[@media(hover:none)]:hidden"> (Ctrl+K)</span></span>
                    </div>
                    <kbd className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-sunken text-muted border border-subtle [@media(hover:none)]:hidden">Ctrl+K</kbd>
                  </button>

                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setNewMachineModalOpen(true);
                    }}
                    className={`${rowBase} ${rowState(false)}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Plus className={iconCls} />
                      <span>Add target</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setBackupModalOpen(true);
                    }}
                    className={`${rowBase} ${rowState(false)}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Database className={iconCls} />
                      <span>Backup and restore</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>
                </div>

                {/* Environment and theme */}
                <div className="space-y-1">
                  <div className={sectionLabel}>Environment and theme</div>
                  <div className="px-3 min-h-[56px] rounded-lg bg-surface-card border border-subtle flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-primary">Appearance</div>
                      <div className="text-[11px] text-muted">Light or dark</div>
                    </div>
                    <ThemeToggle size="sm" showLabel />
                  </div>

                  <div className="px-3 min-h-[56px] rounded-lg bg-surface-card border border-subtle flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-primary">Theme Preset</div>
                      <div className="text-[11px] text-muted">Obsidian, Red Team / OffSec, Hack The Box</div>
                    </div>
                    <React.Suspense fallback={null}>
                      <ThemePresetDropdown />
                    </React.Suspense>
                  </div>

                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setSettingsModalOpen(true);
                      if (soundEnabled) playCyberSound('click');
                    }}
                    className={`${rowBase} ${rowState(false)}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Settings className={iconCls} />
                      <span>Settings and themes</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      useOnboardingStore.getState().openGuideCenter();
                      if (soundEnabled) playCyberSound('click');
                    }}
                    className={`${rowBase} ${rowState(false)}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Compass className={iconCls} />
                      <span>Full guide</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-muted" />
                  </button>

                  <button
                    onClick={toggleSound}
                    className={`${rowBase} ${rowState(false)}`}
                  >
                    <div className="flex items-center gap-2.5">
                      {soundEnabled ? <Volume2 className={iconCls} /> : <VolumeX className={iconCls} />}
                      <span>{soundEnabled ? 'Audio on' : 'Audio muted'}</span>
                    </div>
                    <span className={`text-[11px] font-medium ${soundEnabled ? 'text-callout-success-fg' : 'text-muted'}`}>
                      {soundEnabled ? 'On' : 'Off'}
                    </span>
                  </button>
                </div>

                {/* Creator and support */}
                <div className="pt-3 border-t border-subtle space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-md bg-surface-hover border border-subtle flex items-center justify-center text-primary text-[11px] font-semibold">
                        DD
                      </div>
                      <div>
                        <div className="text-primary font-medium text-sm">Daniel Dayan</div>
                        <div className="text-[11px] text-muted">@0xdnd, creator and architect</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setOperatorModalOpen(true);
                      }}
                      className="min-h-[44px] px-2 rounded-md text-xs text-accent hover:underline font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      Dossier
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={CREATOR_PROFILE_LINKS.coffee}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] rounded-lg bg-surface-card hover:bg-surface-hover active:bg-surface-active border border-subtle text-secondary hover:text-primary flex items-center justify-center gap-1.5 font-medium text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      <span>Buy a Coffee</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setLicenseModalOpen(true);
                      }}
                      className="min-h-[44px] rounded-lg bg-surface-card hover:bg-surface-hover active:bg-surface-active border border-subtle text-secondary hover:text-primary flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>License</span>
                    </button>
                  </div>
                </div>
              </ScrollFade>

              {!bodyAtEnd && (
                <button
                  type="button"
                  aria-label="Scroll the menu down"
                  onClick={() => bodyRef.current?.scrollBy({ top: 320, behavior: "smooth" })}
                  className="absolute bottom-14 left-1/2 z-10 inline-flex h-8 w-8 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 -translate-x-1/2 items-center justify-center rounded-full border border-subtle bg-surface-card text-muted shadow-md transition-[transform,color] duration-150 hover:text-primary active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              {/* Drawer footer */}
              <div className="p-3 border-t border-subtle bg-surface-elevated text-center text-[11px] text-muted">
                ZeroBox mobile
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>,
    document.body
  );
};

export default MobileNavDrawer;
