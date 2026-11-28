import { ScrollFade } from '../common/ScrollFade';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { computeWriteupReadiness } from '../../utils/writeupReadiness';
import { useParams, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { confirmAction } from '../../store/useConfirmStore';
import {
  FileText,
  ChevronDown,
  Circle,
  Download,
  Copy,
  Check,
  RotateCcw,
  Code,
  BookOpen,
  Printer,
  Globe,
  Lock,
  ListChecks,
  Bold,
  Terminal,
  Table,
  CheckSquare,
  AlertTriangle,
  Image as ImageIcon,
  KeyRound,
  Radar,
  Flag,
  Crown,
  Sparkles,
  Heading2,
  Heading3,
} from 'lucide-react';
import { useCtfStore, BRAND_THEMES } from '../../store/useCtfStore';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import { useToastStore } from '../../store/useToastStore';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound, interpolateCommand, safeCopyToClipboard } from '../../utils/helpers';
import { downloadWriteupHtml } from '../../utils/writeupHtmlExporter';
import { sanitizeFilename } from '../../utils/workspaceStorage';
import { PentestReportModal } from './PentestReportModal';
import { CptsNoteEntry, searchCptsNotes, getRecommendedNotesForMachine, mergeUserNotePools } from '../../utils/obsidianManualUtils';
import { PlatformIcon } from '../common/PlatformBadge';
import { CyberSelect } from '../common/CyberSelect';
import { PageHeader } from '../common/PageHeader';
import type { OverflowItem } from '../common/PageHeader';
import { OverflowMenu } from '../common/OverflowMenu';
import { Tooltip } from '../common/Tooltip';
import { EmptyState } from '../common/EmptyState';
import { IMAGE_URL_SCHEME, compressToWebp, newImageId, putImage } from '../../utils/imageStore';
import { buildLabSummaryMarkdown } from '../../utils/labMarkdownSummary';
import { BacklinksPanel, buildBacklinkDocs, getBacklinks } from './BacklinksPanel';
import { inlineIndexedDbImages } from '../../utils/imageExportInliner';
import {
  computeMarkdownStats,
  NmapPopoverPanel,
  SnippetsPopoverPanel,
  useToolbarPopoverDismiss,
} from '../markdown/MarkdownToolPopovers';
import {
  DeferredMarkdownPreviewPane,
  generateWriteupTemplate,
  WriteupQuickRefDrawer,
} from './WriteupStudioPanels';
import { isPlaceholderIp } from '../../utils/ipInput';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';

export const computeWriteupTelemetry = computeMarkdownStats;

const WRITEUP_QUICK_TOOLS = [
  { id: 'h2', snippet: '\n## Section Heading\n', title: 'Insert H2 Heading', Icon: Heading2 },
  { id: 'h3', snippet: '\n### Subheading\n', title: 'Insert H3 Heading', Icon: Heading3 },
  { id: 'bold', snippet: '**bold**', title: 'Bold', Icon: Bold },
  { id: 'bash', snippet: '\n```bash\n# Command\n```\n', title: 'Insert Bash Code Block', Icon: Terminal, iconClass: 'text-accent', desktopLabel: 'Bash' },
  { id: 'table', snippet: '\n| Port | Service | Version | Notes |\n| :--- | :--- | :--- | :--- |\n| 80/tcp | http | Apache | Enumerate |\n', title: 'Insert Markdown Table', Icon: Table },
  { id: 'todo', snippet: '\n- [ ] Task item\n', title: 'Insert Checklist', Icon: CheckSquare },
  { id: 'callout', snippet: '\n> [!NOTE] Tactical Observation\n> Detail critical finding here\n', title: 'Insert Obsidian Callout', Icon: AlertTriangle, iconClass: 'text-callout-warn-fg', desktopLabel: 'Callout' },
] as const;

/**
 * Machine the studio opens on: the route id (`/writeup/:id`) wins outright; otherwise the active
 * target when the selector lists it (retired machines only); otherwise the first retired machine,
 * then the first machine.
 */
export const pickWriteupMachine = <M extends { id: string; isActive?: boolean }>(
  machines: readonly M[],
  pickedId: string | null,
  activeTargetId: string | null
): M => {
  const retired = machines.filter((m) => !m.isActive);
  return (
    (pickedId ? machines.find((m) => m.id === pickedId) : undefined) ||
    (activeTargetId ? retired.find((m) => m.id === activeTargetId) : undefined) ||
    retired[0] ||
    machines[0]
  );
};

export const WriteupStudio: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    machines,
    activeTargetId,
    setWriteupMachineId,
    updateMachine,
    toggleUserFlag,
    toggleRootFlag,
    soundEnabled,
    globalVars,
    appBrand,
    isDeepStorageLoaded,
    customNotes,
    userNotes,
    credentials,
    cheatsheets,
    currentProfileId,
  } = useCtfStore(
    useShallow((s) => ({
      customNotes: s.customNotes,
      userNotes: s.userNotes,
      credentials: s.credentials,
      cheatsheets: s.cheatsheets,
      currentProfileId: s.currentProfileId,
      machines: s.machines,
      activeTargetId: s.activeTargetId,
      setWriteupMachineId: s.setWriteupMachineId,
      updateMachine: s.updateMachine,
      toggleUserFlag: s.toggleUserFlag,
      toggleRootFlag: s.toggleRootFlag,
      soundEnabled: s.soundEnabled,
      globalVars: s.globalVars,
      appBrand: s.appBrand,
      isDeepStorageLoaded: s.isDeepStorageLoaded,
    }))
  );

  useEffect(() => {
    if (id && machines.some((m) => m.id === id)) {
      setWriteupMachineId(id);
    }
  }, [id, machines, setWriteupMachineId]);

  const retiredMachines = useMemo(() => machines.filter((m) => !m.isActive), [machines]);
  const selectedMachine = pickWriteupMachine(machines, id ?? null, activeTargetId);
  const isPhone = useMediaQuery(PHONE_QUERY);

  const [copied, setCopied] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [editorContent, setEditorContent] = useState('');
  const [cptsDrawerOpen, setCptsDrawerOpen] = useState(false);
  const [cptsSearch, setCptsSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [studioLayout, setStudioLayout] = useState<'split' | 'editor' | 'preview'>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches
      ? 'editor'
      : 'split'
  );
  const [activeToolbarPopover, setActiveToolbarPopover] = useState<'nmap' | 'snippets' | null>(null);
  const [rawNmapText, setRawNmapText] = useState('');
  const [snippetQuery, setSnippetQuery] = useState('');
  const toolbarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const targetSelectorRef = useRef<HTMLDivElement>(null);
  const closeToolbarPopover = useCallback(() => setActiveToolbarPopover(null), []);
  useToolbarPopoverDismiss(toolbarRef, activeToolbarPopover !== null, closeToolbarPopover);

  // Debounce search query by 150ms to maintain 120 FPS
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(cptsSearch);
    }, 150);
    return () => clearTimeout(timer);
  }, [cptsSearch]);

  const userNotePool = useMemo(() => mergeUserNotePools(customNotes, userNotes), [customNotes, userNotes]);
  const hasUserNotes = userNotePool.length > 0;
  const matchingNotes = useMemo(() => {
    if (userNotePool.length === 0) return [];
    if (!debouncedSearch.trim()) {
      return selectedMachine
        ? getRecommendedNotesForMachine(selectedMachine, 20, userNotePool)
        : userNotePool.slice(0, 20);
    }
    return searchCptsNotes(debouncedSearch, 'ALL', null, userNotePool).slice(0, 20);
  }, [debouncedSearch, selectedMachine, userNotePool]);

  const handleInsertNote = (note: CptsNoteEntry) => {
    if (!selectedMachine) return;
    const targetVars = { ...globalVars, targetIp: resolveMachineTargetIp(selectedMachine, globalVars.targetIp) };
    const cmdsFormatted = note.commands && note.commands.length > 0
      ? `\n\`\`\`bash\n# ${note.title}\n${note.commands.map(c => interpolateCommand(c, targetVars)).join('\n')}\n\`\`\`\n`
      : '';

    const snippet = `\n\n---\n\n### 📚 Notes: ${note.title}\n> **Category:** ${note.category} | **Difficulty:** ${note.difficulty}\n> ${note.summary || note.subCategory}\n${cmdsFormatted}`;

    const updated = editorContent + snippet;
    setEditorContent(updated);
    updateMachine(selectedMachine.id, { writeupMarkdown: updated });
    if (soundEnabled) playCyberSound('root');
  };

  // Debounce refs for fluid, 120 FPS typing in the editor
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMachineIdRef = useRef<string | null>(null);
  const pendingContentRef = useRef<string>('');

  const flushDebouncedSave = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (pendingMachineIdRef.current && pendingContentRef.current !== '') {
      updateMachine(pendingMachineIdRef.current, { writeupMarkdown: pendingContentRef.current });
      pendingMachineIdRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      flushDebouncedSave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount-only flush; flushDebouncedSave reads refs
  }, []);

  useEffect(() => {
    if (!selectedMachine) return;

    if (selectedMachine.isActive) {
      flushDebouncedSave();
      setEditorContent('');
      return;
    }

    if (selectedMachine.writeupMarkdown) {
      flushDebouncedSave();
      setEditorContent(selectedMachine.writeupMarkdown);
      return;
    }

    if (isDeepStorageLoaded && !selectedMachine.writeupMarkdown) {
      flushDebouncedSave();
      const tmpl = generateWriteupTemplate(selectedMachine);
      // Show the template without saving it: opening a machine must not count as an unexported change.
      // The first edit or insert saves the full editor content (template included).
      editorContentRef.current = tmpl;
      setEditorContent(tmpl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on machine identity/content; flushDebouncedSave reads refs
  }, [selectedMachine?.id, selectedMachine?.writeupMarkdown, selectedMachine?.isActive, isDeepStorageLoaded]);

  const telemetry = useMemo(() => computeWriteupTelemetry(editorContent), [editorContent]);

  // Memoize the baseline template independently of editorContent / writeupMarkdown so typing does not regenerate it.
  const selectedTagsKey = selectedMachine ? selectedMachine.tags.join(',') : '';
  const machineTemplate = useMemo(
    () => (selectedMachine ? generateWriteupTemplate(selectedMachine) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on template fields, excluding writeupMarkdown
    [
      selectedMachine?.id,
      selectedMachine?.name,
      selectedMachine?.ip,
      selectedMachine?.os,
      selectedMachine?.platform,
      selectedMachine?.difficulty,
      selectedMachine?.perceivedDifficulty,
      selectedMachine?.status,
      selectedMachine?.userFlag,
      selectedMachine?.rootFlag,
      selectedMachine?.timeSpentSeconds,
      selectedTagsKey,
    ],
  );

  // Writeup Completeness & Quality Readiness Meter
  const readiness = useMemo(
    () => computeWriteupReadiness(editorContent, machineTemplate),
    [editorContent, machineTemplate],
  );

  const handleEditorChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setEditorContent(val);
    if (selectedMachine) {
      pendingMachineIdRef.current = selectedMachine.id;
      pendingContentRef.current = val;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        if (selectedMachine) {
          updateMachine(selectedMachine.id, { writeupMarkdown: val });
          pendingMachineIdRef.current = null;
        }
      }, 400);
    }
  };

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const editorContentRef = useRef('');
  editorContentRef.current = editorContent;
  const selectedMachineIdRef = useRef<string | undefined>(undefined);
  selectedMachineIdRef.current = selectedMachine?.id;
  const profileId = currentProfileId || 'guest';

  // Insert at the textarea cursor (or replace its selection); appends when the editor never had focus.
  const insertAtCursor = (snippet: string, range?: { start: number; end: number }) => {
    if (!selectedMachine || selectedMachine.isActive) return;
    const current = editorContentRef.current;
    const el = editorRef.current;
    const start = Math.min(range?.start ?? el?.selectionStart ?? current.length, current.length);
    const end = Math.min(range?.end ?? el?.selectionEnd ?? start, current.length);
    const updated = current.slice(0, start) + snippet + current.slice(end);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingMachineIdRef.current = null;
    editorContentRef.current = updated;
    setEditorContent(updated);
    updateMachine(selectedMachine.id, { writeupMarkdown: updated });
    const caret = start + snippet.length;
    requestAnimationFrame(() => {
      const target = editorRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(caret, caret);
    });
  };

  // Pull Field Log from Notes Workspace or Machine Quick Notes
  const handlePullFieldLog = () => {
    if (!selectedMachine) return;
    const targetLower = selectedMachine.name.toLowerCase();
    const boundNote =
      customNotes.find((n) => n.title.toLowerCase().includes(targetLower)) ||
      userNotes.find((n) => n.title.toLowerCase().includes(targetLower));

    const quick = selectedMachine.quickNotes?.trim();
    if (!boundNote && !quick) {
      useToastStore.getState().addToast({
        type: 'info',
        message: `No Field Log or Quick Notes found for ${selectedMachine.name} yet`,
      });
      return;
    }

    const parts: string[] = [];
    if (boundNote?.rawMarkdown) {
      parts.push(`\n\n---\n\n## Imported Field Log (${boundNote.title})\n\n${boundNote.rawMarkdown.trim()}`);
    }
    if (quick) {
      parts.push(`\n\n---\n\n## Imported Quick Notes\n\n${quick}`);
    }
    insertAtCursor(parts.join('\n') + '\n');
    if (soundEnabled) playCyberSound('root');
    useToastStore.getState().addToast({
      type: 'success',
      message: `Pulled Field Log into ${selectedMachine.name} writeup`,
    });
  };

  // Insert Captured Credentials from Vault
  const handleInsertVaultLoot = () => {
    if (!selectedMachine) return;
    const pool = credentials.filter((c) => c.sourceMachineId === selectedMachine.id);
    if (pool.length === 0) {
      useToastStore.getState().addToast({
        type: 'info',
        message: `No credentials captured for ${selectedMachine.name} yet. Use "+ Loot" to capture credentials first.`,
      });
      return;
    }
    const rows = pool.map(
      (c) => `| \`${c.username}\` | \`${c.secret}\` | ${c.type} | ${c.notes || selectedMachine.name} |`
    );
    const tableMd = `\n\n### Captured Credentials & Loot\n| Username | Secret / Hash | Type | Notes |\n| :--- | :--- | :--- | :--- |\n${rows.join('\n')}\n`;
    insertAtCursor(tableMd);
    if (soundEnabled) playCyberSound('root');
    useToastStore.getState().addToast({
      type: 'success',
      message: `Inserted ${pool.length} credential(s) from Vault`,
    });
  };

  // Handle Screenshot File Upload Button
  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedMachine || selectedMachine.isActive) return;
    const machineId = selectedMachine.id;
    void (async () => {
      try {
        const compressed = await compressToWebp(file);
        const imageId = newImageId();
        await putImage(profileId, imageId, compressed);
        if (selectedMachineIdRef.current !== machineId) return;
        insertAtCursor(`\n![screenshot](${IMAGE_URL_SCHEME}${imageId})\n`);
        if (soundEnabled) playCyberSound('root');
        useToastStore.getState().addToast({
          type: 'success',
          message: 'Screenshot compressed to WebP & embedded in writeup',
        });
      } catch (err) {
        console.warn('Could not store uploaded image', err);
      }
    })();
  };

  const labSummary = useMemo(
    () => (selectedMachine && !selectedMachine.isActive ? buildLabSummaryMarkdown(selectedMachine) : ''),
    [selectedMachine]
  );

  const handleInsertLabSummary = (markdown: string = labSummary) => {
    if (!markdown) return;
    const current = editorContentRef.current;
    const pos = Math.min(editorRef.current?.selectionStart ?? current.length, current.length);
    const before = current.slice(0, pos);
    const lead = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    insertAtCursor(`${lead}${markdown}\n\n`, { start: pos, end: pos });
    if (soundEnabled) playCyberSound('root');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    if (items.some((it) => it.kind === 'string' && it.type === 'text/plain')) return;
    const imageItem = items.find((it) => it.kind === 'file' && it.type.startsWith('image/'));
    const file = imageItem?.getAsFile();
    if (!file || !selectedMachine || selectedMachine.isActive) return;

    e.preventDefault();
    const machineId = selectedMachine.id;
    const range = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd };
    void (async () => {
      try {
        const compressed = await compressToWebp(file);
        const imageId = newImageId();
        await putImage(profileId, imageId, compressed);
        if (selectedMachineIdRef.current !== machineId) return;
        insertAtCursor(`![screenshot](${IMAGE_URL_SCHEME}${imageId})`, range);
      } catch (err) {
        console.warn('Could not store pasted image', err);
      }
    })();
  };

  const backlinkDocs = useMemo(() => buildBacklinkDocs(userNotePool, machines), [userNotePool, machines]);
  const backlinks = useMemo(
    () => (selectedMachine && !selectedMachine.isActive ? getBacklinks(backlinkDocs, selectedMachine.name) : []),
    [backlinkDocs, selectedMachine]
  );

  const handleResetToTemplate = async () => {
    if (!selectedMachine) return;
    const ok = await confirmAction({
      title: `Reset writeup for ${selectedMachine.name}?`,
      body: 'This replaces the current writeup with the standard template. Unsaved edits will be lost.',
      confirmLabel: 'Reset',
      tone: 'danger',
    });
    if (ok) {
      const tmpl = machineTemplate || generateWriteupTemplate(selectedMachine);
      setEditorContent(tmpl);
      updateMachine(selectedMachine.id, { writeupMarkdown: tmpl });
      if (soundEnabled) playCyberSound('root');
    }
  };

  const handleCopyMarkdown = async () => {
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    await safeCopyToClipboard(inlined);
    setCopied(true);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMarkdown = async () => {
    if (!selectedMachine) return;
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    const blob = new Blob([inlined], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const rawSlug = (selectedMachine.name || 'writeup').toLowerCase().replace(/[^a-z0-9]/g, '-');
    const safeSlug = sanitizeFilename(rawSlug, 'writeup');
    link.download = `${safeSlug}-writeup.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (soundEnabled) playCyberSound('root');
  };

  const handleDownloadHtml = async () => {
    if (!selectedMachine) return;
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    const activeBrandObj = BRAND_THEMES.find((b) => b.id === appBrand) || BRAND_THEMES[0];
    downloadWriteupHtml(selectedMachine, inlined, {
      brandName: `${activeBrandObj.namePrefix}${activeBrandObj.nameSuffix}`,
    });
    if (soundEnabled) playCyberSound('export');
  };

  const exportItems: OverflowItem[] = [
    {
      id: 'export-html',
      label: 'HTML report',
      icon: <Globe className="w-3.5 h-3.5" />,
      onSelect: handleDownloadHtml,
    },
    {
      id: 'export-md',
      label: 'Markdown (.md)',
      icon: <Download className="w-3.5 h-3.5" />,
      onSelect: handleDownloadMarkdown,
    },
    {
      id: 'executive-report',
      label: 'Executive report',
      icon: <Printer className="w-3.5 h-3.5" />,
      onSelect: () => setReportModalOpen(true),
    },
  ];

  const overflowItems: OverflowItem[] = [
    ...(hasUserNotes
      ? [
          {
            id: 'field-manual',
            label: cptsDrawerOpen ? 'Hide your notes' : `Your notes (${matchingNotes.length})`,
            icon: <BookOpen className="w-3.5 h-3.5" />,
            onSelect: () => setCptsDrawerOpen((prev) => !prev),
          },
        ]
      : []),
    ...(labSummary
      ? [
          {
            id: 'lab-summary',
            label: 'Insert lab summary',
            icon: <ListChecks className="w-3.5 h-3.5" />,
            onSelect: () => handleInsertLabSummary(),
          },
        ]
      : []),
    {
      id: 'copy-raw',
      label: copied ? 'Copied' : 'Copy raw Markdown',
      icon: <Copy className="w-3.5 h-3.5" />,
      onSelect: handleCopyMarkdown,
    },
    {
      id: 'reset-template',
      label: 'Reset to template',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      onSelect: handleResetToTemplate,
      danger: true,
    },
  ];

  const iconBtn =
    'flex items-center justify-center w-8 h-8 max-sm:w-11 max-sm:h-11 rounded-lg bg-surface-card border border-subtle hover:border-strong text-secondary hover:text-primary transition-[transform,background-color,border-color,color] cursor-pointer active:scale-[0.97]';
  const miniToolBtn =
    'inline-flex min-h-6 min-w-6 items-center justify-center gap-1 px-1 py-1 rounded hover:bg-surface-hover text-secondary hover:text-primary text-[11px] font-medium transition-colors cursor-pointer active:scale-[0.97]';

  // The studio fell back to a sample machine: nothing picked in the route, not the active target, nothing written yet.
  const isSampleTarget = Boolean(
    selectedMachine &&
      !selectedMachine.isActive &&
      selectedMachine.id !== id &&
      selectedMachine.id !== activeTargetId &&
      !selectedMachine.writeupMarkdown
  );
  const focusTargetSelector = () => {
    const el = targetSelectorRef.current;
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.querySelector<HTMLElement>('button')?.focus();
  };

  if (machines.length === 0) {
    return (
      <div className="w-full font-sans">
        <EmptyState
          icon={FileText}
          title="No targets yet"
          description="Add a target in the tracker to start writing its writeup."
          action={{ label: 'Open the tracker', onClick: () => navigate('/tracker') }}
        />
      </div>
    );
  }

  const userPwned = Boolean(selectedMachine?.userPwnedAt);
  const rootPwned = Boolean(selectedMachine?.rootPwnedAt);

  return (
    <div className="space-y-3 w-full font-sans">
      <PageHeader
        title="Writeup Studio"
        description={isPhone ? undefined : 'Write in Markdown with a live preview. Exports to Obsidian and GitBook.'}
        icon={<FileText />}
        primaryAction={
          selectedMachine?.isActive ? undefined : (
            <span className="inline-flex" data-tour="writeup-export">
              <OverflowMenu
                items={exportItems}
                label="Export writeup"
                align="right"
                triggerClassName="inline-flex items-center gap-1.5 h-9 px-3.5 max-sm:h-11 rounded-lg bg-accent text-on-accent text-sm font-semibold cursor-pointer transition-[transform,opacity] hover:opacity-90 active:scale-[0.97]"
                triggerContent={
                  <>
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export</span>
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </>
                }
              />
            </span>
          )
        }
        actions={
          selectedMachine?.isActive ? null : (
            <>
              {hasUserNotes && (
                <Tooltip content="Toggle the quick reference from your notes">
                  <button
                    type="button"
                    onClick={() => setCptsDrawerOpen((prev) => !prev)}
                    aria-pressed={cptsDrawerOpen}
                    aria-label={`Your notes (${matchingNotes.length})`}
                    className={`${iconBtn} lg:w-auto lg:gap-1.5 lg:px-2.5 ${cptsDrawerOpen ? 'border-accent text-primary' : ''}`}
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden text-xs font-medium lg:inline">Your notes</span>
                  </button>
                </Tooltip>
              )}
              <Tooltip
                content={
                  labSummary
                    ? 'Insert ports, triage notes, findings and timeline at the cursor'
                    : 'No ports, triage notes, findings or timeline recorded for this lab yet'
                }
              >
                <span className="inline-flex">
                  <button
                    type="button"
                    onClick={() => handleInsertLabSummary()}
                    disabled={!labSummary}
                    aria-label="Insert summary (lab summary)"
                    className={`${iconBtn} lg:w-auto lg:gap-1.5 lg:px-2.5 disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden text-xs font-medium lg:inline">Insert summary</span>
                  </button>
                </span>
              </Tooltip>
            </>
          )
        }
        overflow={selectedMachine?.isActive ? [] : overflowItems}
      >
        {/* Machine selector + Target Intelligence & Writeup Readiness Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div ref={targetSelectorRef} data-tour="writeup-target" className="flex items-center gap-1.5 bg-surface-sunken px-2.5 py-1 max-sm:py-1.5 rounded-lg border border-subtle max-sm:w-full">
              <span className="text-xs font-medium text-muted flex-shrink-0">Target</span>
              <CyberSelect
                value={selectedMachine?.id || ''}
                onChange={(v) => {
                  setWriteupMachineId(v);
                  navigate(`/writeup/${encodeURIComponent(v)}`);
                }}
                options={retiredMachines.map((m) => ({
                  value: m.id,
                  label: `${m.name} (${m.platform})`,
                  icon: <PlatformIcon platform={m.platform} className="w-3.5 h-3.5" />,
                  description: `${m.ip} · ${m.difficulty}`,
                }))}
                searchable
                searchPlaceholder="Search box by name, IP..."
                variant="transparent"
                size="xs"
                triggerClassName="py-0 px-1 border-none bg-transparent hover:bg-transparent max-w-[210px] max-sm:max-w-none"
                soundEnabled={soundEnabled}
              />
            </div>

            {selectedMachine && !selectedMachine.isActive && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md border border-subtle bg-surface-sunken font-mono text-secondary">
                  {selectedMachine.ip && !isPlaceholderIp(selectedMachine.ip) ? selectedMachine.ip : 'IP unset'}
                </span>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md border border-subtle bg-surface-sunken text-secondary">
                  {selectedMachine.os} · {selectedMachine.difficulty}
                </span>
                <button
                  type="button"
                  onClick={() => toggleUserFlag(selectedMachine.id)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 sm:py-1 rounded-md border font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                    userPwned
                      ? 'border-callout-success-border bg-callout-success-bg text-callout-success-fg'
                      : 'border-subtle bg-surface-sunken text-muted hover:text-primary'
                  }`}
                  title="Toggle user.txt flag"
                >
                  <Flag className="w-2.5 h-2.5" />
                  <span>user.txt</span>
                  {userPwned && <Check className="w-2.5 h-2.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => toggleRootFlag(selectedMachine.id)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 sm:py-1 rounded-md border font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                    rootPwned
                      ? 'border-callout-danger-border bg-callout-danger-bg text-callout-danger-fg'
                      : 'border-subtle bg-surface-sunken text-muted hover:text-primary'
                  }`}
                  title="Toggle root.txt flag"
                >
                  <Crown className="w-2.5 h-2.5" />
                  <span>root.txt</span>
                  {rootPwned && <Check className="w-2.5 h-2.5" />}
                </button>
              </div>
            )}
          </div>

          {/* Writeup Readiness Meter & Layout Mode Switcher */}
          {selectedMachine && !selectedMachine.isActive && (
            <div data-testid="writeup-readiness-bar" className="flex flex-wrap items-center gap-1.5 ml-auto">
              <div
                data-testid="writeup-readiness"
                className="hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded-lg border border-subtle bg-surface-sunken text-[11px]"
              >
                <span className="font-semibold text-secondary whitespace-nowrap">
                  <span className="tabular-nums">{readiness.checks.filter((c) => c.ok).length}</span>/
                  <span className="tabular-nums">{readiness.checks.length}</span>
                  <span className="sr-only"> sections written</span>
                </span>
                <ul className="hidden xl:flex items-center gap-1.5 m-0 p-0 list-none">
                  {readiness.checks.map((c) => (
                    <li
                      key={c.id}
                      className={`inline-flex items-center gap-0.5 text-[11px] font-medium whitespace-nowrap ${
                        c.ok ? 'text-callout-success-fg' : 'text-muted'
                      }`}
                    >
                      {c.ok ? (
                        <Check className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Circle className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{c.label}</span>
                      <span className="sr-only">{c.ok ? ', done' : ', not done'}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="inline-flex items-center rounded-lg border border-subtle bg-surface-sunken p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setStudioLayout('split')}
                  className={`hidden md:inline-flex items-center min-h-6 px-2 py-0.5 rounded-md font-medium cursor-pointer transition-colors ${
                    studioLayout === 'split' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  Split
                </button>
                <button
                  type="button"
                  onClick={() => setStudioLayout('editor')}
                  className={`inline-flex items-center min-h-6 px-2 py-0.5 max-md:py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                    studioLayout === 'editor' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  Editor
                </button>
                <button
                  type="button"
                  onClick={() => setStudioLayout('preview')}
                  className={`inline-flex items-center min-h-6 px-2 py-0.5 max-md:py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                    studioLayout === 'preview' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
                  }`}
                >
                  Preview
                </button>
              </div>
            </div>
          )}
        </div>
      </PageHeader>
      {isSampleTarget && (
        <div
          data-testid="writeup-sample-notice"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-subtle bg-surface-sunken px-3 py-1.5 text-xs text-secondary"
        >
          <span>This is a sample target. Pick your own to start.</span>
          <button
            type="button"
            onClick={focusTargetSelector}
            className="font-medium text-accent hover:underline cursor-pointer max-md:min-h-8"
          >
            Pick a target
          </button>
        </div>
      )}


      {/* Field Manual Quick Reference Drawer */}
      <AnimatePresence initial={false}>
        {cptsDrawerOpen && hasUserNotes && (
          <WriteupQuickRefDrawer
            search={cptsSearch}
            onSearchChange={setCptsSearch}
            matchingNotes={matchingNotes}
            selectedMachine={selectedMachine}
            globalVars={globalVars}
            onInsertNote={handleInsertNote}
            onClose={() => setCptsDrawerOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Dual-Pane Editor Workspace or HTB ToS Active Target Lockout */}
      {selectedMachine?.isActive ? (
        <div className="rounded-2xl border border-subtle bg-surface-card p-8 sm:p-12 text-center space-y-4 max-w-2xl mx-auto my-8">
          <div className="w-12 h-12 rounded-xl bg-callout-warn-bg border border-callout-warn-border flex items-center justify-center text-callout-warn-fg mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-primary">Writeups Prohibited for Active Targets</h3>
          <p className="text-xs text-secondary max-w-md mx-auto leading-relaxed">
            Under Hack The Box Terms of Service (AUP §8.2) and Community Rules, authoring or publishing writeups, walkthroughs, attack vectors, or solutions for active seasonal machines is strictly prohibited. Full Writeup Studio documentation will unlock automatically once this machine is retired.
          </p>
        </div>
      ) : (
        <>
          <div className={`grid grid-cols-1 ${studioLayout === 'split' ? 'lg:grid-cols-2' : 'lg:grid-cols-1'} gap-4 items-stretch lg:min-h-[calc(100vh-250px)]`}>
            
            {/* Left Pane: Raw Markdown Editor + Tactical Authoring Toolbar */}
            {studioLayout !== 'preview' && (
              <div data-tour="writeup-editor" className="flex flex-col rounded-xl border border-subtle bg-surface-card machined-edge-subtle overflow-hidden" style={{ contain: 'content' }}>
                <div className="flex items-center justify-between border-b border-subtle px-4 py-2 bg-surface-sunken text-xs">
                  <span className="font-semibold text-primary flex items-center gap-2">
                    <Code className="w-4 h-4 text-accent" /> Markdown
                  </span>
                  <span className="text-[11px] text-muted font-mono tabular-nums">
                    {telemetry.chars} chars · {telemetry.words} words · {telemetry.lines} lines
                  </span>
                </div>

                {/* Tactical Writeup Authoring Toolbar (single compact row on desktop split & scrolling row on phones) */}
                <div ref={toolbarRef} className="relative">
                <ScrollFade
                  data-testid="writeup-editor-toolbar"
                  className="flex flex-nowrap items-center gap-0.5 px-2 py-1 bg-surface-sunken/70 border-b border-subtle text-[11px] md:flex-wrap md:overflow-visible [&>*]:flex-shrink-0 [&>*]:whitespace-nowrap"
                >
                  {WRITEUP_QUICK_TOOLS.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => insertAtCursor(tool.snippet)}
                      className={miniToolBtn}
                      title={tool.title}
                      aria-label={tool.title}
                    >
                      <tool.Icon className={`w-3.5 h-3.5 ${'iconClass' in tool ? tool.iconClass : ''}`} aria-hidden="true" />
                      {'desktopLabel' in tool && <span className="hidden 2xl:inline">{tool.desktopLabel}</span>}
                    </button>
                  ))}

                  <div className="w-px h-3.5 bg-subtle mx-1" />

                  {/* Upload Screenshot Button */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    aria-label="Choose image file to insert"
                    accept="image/*"
                    onChange={handleImageFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="upload-screenshot-btn"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer"
                    title="Upload & compress screenshot (or Ctrl+V paste in editor)"
                  >
                    <ImageIcon className="w-3 h-3 text-accent" aria-hidden="true" />
                    <span>Image</span>
                  </button>

                  {/* Pull Field Log from Notes Workspace */}
                  <button
                    type="button"
                    onClick={handlePullFieldLog}
                    data-testid="pull-field-log-btn"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer"
                    title="Import Field Log note & Quick Notes for this target"
                  >
                    <BookOpen className="w-3 h-3 text-accent" aria-hidden="true" />
                    <span>Field Log</span>
                  </button>

                  {/* Insert Vault Loot Table */}
                  <button
                    type="button"
                    onClick={handleInsertVaultLoot}
                    data-testid="insert-vault-loot-btn"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer"
                    title="Insert captured credentials from Vault as a Markdown table"
                  >
                    <KeyRound className="w-3 h-3 text-callout-warn-fg" aria-hidden="true" />
                    <span>Loot</span>
                  </button>

                  {/* Parse Nmap Popover */}
                  <div className="md:relative">
                    <button
                      type="button"
                      onClick={() => setActiveToolbarPopover((p) => (p === 'nmap' ? null : 'nmap'))}
                      aria-expanded={activeToolbarPopover === 'nmap'}
                      data-testid="writeup-nmap-btn"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer"
                      title="Paste raw Nmap output and convert to Markdown table"
                    >
                      <Radar className="w-3 h-3 text-callout-success-fg" aria-hidden="true" />
                      <span>Nmap</span>
                    </button>
                    {activeToolbarPopover === 'nmap' && (
                      <NmapPopoverPanel
                        value={rawNmapText}
                        onChange={setRawNmapText}
                        onClose={closeToolbarPopover}
                        title="Paste Raw Nmap"
                        submitLabel="Convert & Insert"
                        closeStyle="icon"
                        widthClass="w-72"
                        parseOptions={{
                          heading: '### Nmap Scan Results',
                          notesHeader: 'Notes',
                          withTacticalHints: false,
                        }}
                        onSubmit={({ rows, tableMarkdown }) => {
                          if (rows.length > 0) {
                            insertAtCursor(tableMarkdown);
                            setRawNmapText('');
                            closeToolbarPopover();
                            useToastStore.getState().addToast({ type: 'success', message: `Inserted ${rows.length} ports into writeup` });
                          }
                        }}
                      />
                    )}
                  </div>

                  {/* Quick Cheatsheet Snippets Popover */}
                  <div className="md:relative">
                    <button
                      type="button"
                      onClick={() => setActiveToolbarPopover((p) => (p === 'snippets' ? null : 'snippets'))}
                      aria-expanded={activeToolbarPopover === 'snippets'}
                      data-testid="writeup-snippets-btn"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer"
                      title={`Drop command from ${cheatsheets.length} Cheatsheets`}
                    >
                      <Sparkles className="w-3 h-3 text-accent" aria-hidden="true" />
                      <span>Snippets</span>
                    </button>
                    {activeToolbarPopover === 'snippets' && (
                      <SnippetsPopoverPanel
                        cheatsheets={cheatsheets}
                        query={snippetQuery}
                        onQueryChange={setSnippetQuery}
                        onClose={closeToolbarPopover}
                        align="right"
                        showHeader={false}
                        showCategoryBadge={false}
                        placeholder={`Search ${cheatsheets.length} commands...`}
                        onSelect={(cmd) => {
                          const resolved = interpolateCommand(cmd.commandTemplate, {
                            ...globalVars,
                            targetIp: resolveMachineTargetIp(selectedMachine, globalVars.targetIp),
                          });
                          insertAtCursor(`\n\`\`\`bash\n# ${cmd.title}\n${resolved}\n\`\`\`\n`);
                          closeToolbarPopover();
                        }}
                      />
                    )}
                  </div>
                </ScrollFade>
                </div>

                <textarea
                  ref={editorRef}
                  id="writeup-markdown-editor"
                  name="writeup-markdown-editor"
                  aria-label="Markdown report editor"
                  value={editorContent}
                  onChange={handleEditorChange}
                  onPaste={handlePaste}
                  onBlur={flushDebouncedSave}
                  placeholder="Write your penetration testing report or paste notes here..."
                  className="flex-1 w-full min-h-[320px] p-4 bg-transparent text-primary font-mono text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 resize-none leading-relaxed overflow-y-auto"
                  spellCheck={false}
                />
              </div>
            )}

            {/* Right Pane: Live Rendered Preview (with Tables, Callouts, Checklists & Copyable Code Blocks) */}
            {studioLayout !== 'editor' && (
              <DeferredMarkdownPreviewPane
                content={editorContent}
                targetIp={selectedMachine ? resolveMachineTargetIp(selectedMachine, globalVars.targetIp) : undefined}
              />
            )}

          </div>

          {/* Entries (notes, writeups, lab notes) whose [[wikilinks]] point at this box */}
          <BacklinksPanel backlinks={backlinks} title={selectedMachine?.name ?? ''} />

          {/* Footer Telemetry Strip */}
          <div
            data-testid="writeup-telemetry"
            className="flex items-center justify-end gap-4 px-4 py-2 rounded-lg border border-subtle bg-surface-sunken text-[11px] text-muted font-mono tabular-nums"
          >
            <span data-testid="writeup-telemetry-chars">{telemetry.chars} chars</span>
            <span data-testid="writeup-telemetry-words">{telemetry.words} words</span>
            <span data-testid="writeup-telemetry-lines">{telemetry.lines} lines</span>
          </div>
        </>
      )}

      {/* Executive Pentest Report Modal */}
      <PentestReportModal
        machine={selectedMachine || machines[0] || null}
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        onInsertSummary={(markdown) => {
          handleInsertLabSummary(markdown);
          setReportModalOpen(false);
        }}
      />
    </div>
  );
};
