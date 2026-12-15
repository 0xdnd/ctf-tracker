import React, { useState, useEffect, useMemo, useRef } from 'react';
import { computeWriteupReadiness } from '../../utils/writeupReadiness';
import { useParams, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  FileText,
  ChevronDown,
  Download,
  Copy,
  RotateCcw,
  BookOpen,
  Printer,
  Globe,
  Lock,
  ListChecks,
} from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { useTheme } from '../../hooks/useTheme';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import { useToastStore } from '../../store/useToastStore';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound, interpolateCommand } from '../../utils/helpers';
import { PentestReportModal } from './PentestReportModal';
import { CptsNoteEntry, searchCptsNotes, getRecommendedNotesForMachine, mergeUserNotePools } from '../../utils/obsidianManualUtils';
import { PageHeader } from '../common/PageHeader';
import type { OverflowItem } from '../common/PageHeader';
import { CyberButton } from '../common/CyberButton';
import { OverflowMenu } from '../common/OverflowMenu';
import { Tooltip } from '../common/Tooltip';
import { EmptyState } from '../common/EmptyState';
import { IMAGE_URL_SCHEME, compressToWebp, newImageId, putImage } from '../../utils/imageStore';
import { buildLabSummaryMarkdown } from '../../utils/labMarkdownSummary';
import { BacklinksPanel, buildBacklinkDocs, getBacklinks } from './BacklinksPanel';
import { computeMarkdownStats } from '../markdown/MarkdownToolPopovers';
import {
  DeferredMarkdownPreviewPane,
  generateWriteupTemplate,
  WriteupQuickRefDrawer,
} from './WriteupStudioPanels';
import { WRITEUP_TEMPLATES } from '../../utils/writeupTemplates';
import { WriteupEditorPane } from './WriteupEditorPane';
import { WriteupTargetBar, type StudioLayout } from './WriteupTargetBar';
import { useWriteupExportActions } from './useWriteupExportActions';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';

export const computeWriteupTelemetry = computeMarkdownStats;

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
    themePreset,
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
      themePreset: s.themePreset,
      isDeepStorageLoaded: s.isDeepStorageLoaded,
    }))
  );
  const { isDark } = useTheme();

  useEffect(() => {
    if (id && machines.some((m) => m.id === id)) {
      setWriteupMachineId(id);
    }
  }, [id, machines, setWriteupMachineId]);

  const retiredMachines = useMemo(() => machines.filter((m) => !m.isActive), [machines]);
  const selectedMachine = pickWriteupMachine(machines, id ?? null, activeTargetId);
  const isPhone = useMediaQuery(PHONE_QUERY);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [editorContent, setEditorContent] = useState('');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [cptsDrawerOpen, setCptsDrawerOpen] = useState(false);
  const [cptsSearch, setCptsSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [studioLayout, setStudioLayout] = useState<StudioLayout>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches
      ? 'editor'
      : 'split'
  );
  const targetSelectorRef = useRef<HTMLDivElement>(null);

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

    const snippet = `\n\n---\n\n### Notes: ${note.title}\n> **Category:** ${note.category} | **Difficulty:** ${note.difficulty}\n> ${note.summary || note.subCategory}\n${cmdsFormatted}`;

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
    setSaveStatus('saved');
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

  // Memoize baseline templates independently of editorContent / writeupMarkdown so typing does not regenerate them.
  const selectedTagsKey = selectedMachine ? selectedMachine.tags.join(',') : '';
  const allTemplates = useMemo(
    () => (selectedMachine ? WRITEUP_TEMPLATES.map((t) => generateWriteupTemplate(selectedMachine, t.id)) : []),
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
      selectedMachine?.services,
      selectedMachine?.openPorts,
      selectedMachine?.findings,
      selectedTagsKey,
    ],
  );
  const machineTemplate = useMemo(
    () => (selectedMachine ? generateWriteupTemplate(selectedMachine) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- matches allTemplates dependencies
    [allTemplates],
  );

  // Writeup Completeness & Quality Readiness Meter: score against the closest matching template so any untouched template scores 0%.
  const readiness = useMemo(() => {
    if (allTemplates.length === 0) return computeWriteupReadiness(editorContent, '');
    return allTemplates.reduce(
      (best, tpl) => {
        const candidate = computeWriteupReadiness(editorContent, tpl);
        return candidate.words < best.words || (candidate.words === best.words && candidate.score < best.score)
          ? candidate
          : best;
      },
      computeWriteupReadiness(editorContent, allTemplates[0]),
    );
  }, [editorContent, allTemplates]);

  const handleDraftChange = (val: string, selection?: { start: number; end: number }) => {
    editorContentRef.current = val;
    setEditorContent(val);
    if (selectedMachine) {
      setSaveStatus('saving');
      pendingMachineIdRef.current = selectedMachine.id;
      pendingContentRef.current = val;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        if (selectedMachine) {
          updateMachine(selectedMachine.id, { writeupMarkdown: val });
          pendingMachineIdRef.current = null;
          pendingContentRef.current = '';
          setSaveStatus('saved');
        }
      }, 400);
    }
    if (selection) {
      requestAnimationFrame(() => {
        const target = editorRef.current;
        if (!target) return;
        target.focus();
        target.setSelectionRange(selection.start, selection.end);
      });
    }
  };

  const handleEditorChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => handleDraftChange(e.target.value);

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const editorContentRef = useRef('');
  editorContentRef.current = editorContent;
  const selectedMachineIdRef = useRef<string | undefined>(undefined);
  selectedMachineIdRef.current = selectedMachine?.id;
  const profileId = currentProfileId || 'guest';

  const commitEditorEdit = (updated: string, selStart: number, selEnd: number) => {
    if (!selectedMachine) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    pendingMachineIdRef.current = null;
    pendingContentRef.current = '';
    editorContentRef.current = updated;
    setEditorContent(updated);
    setSaveStatus('saved');
    updateMachine(selectedMachine.id, { writeupMarkdown: updated });
    requestAnimationFrame(() => {
      const target = editorRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(selStart, selEnd);
    });
  };

  // Insert at the textarea cursor (or replace its selection); appends when the editor never had focus.
  const insertAtCursor = (
    snippet: string | ((beforeCursor: string) => string),
    range?: { start: number; end: number },
  ) => {
    if (!selectedMachine || selectedMachine.isActive) return;
    const current = editorContentRef.current;
    const el = editorRef.current;
    const start = Math.min(range?.start ?? el?.selectionStart ?? current.length, current.length);
    const end = Math.min(range?.end ?? el?.selectionEnd ?? start, current.length);
    const text = typeof snippet === 'function' ? snippet(current.slice(0, start)) : snippet;
    const caret = start + text.length;
    commitEditorEdit(current.slice(0, start) + text + current.slice(end), caret, caret);
  };

  const wrapSelection = (before: string, after: string, fallbackText: string) => {
    if (!selectedMachine || selectedMachine.isActive) return;
    const current = editorContentRef.current;
    const el = editorRef.current;
    const start = Math.min(el?.selectionStart ?? current.length, current.length);
    const end = Math.min(el?.selectionEnd ?? start, current.length);
    const selected = current.slice(start, end) || fallbackText;
    const selStart = start + before.length;
    commitEditorEdit(current.slice(0, start) + before + selected + after + current.slice(end), selStart, selStart + selected.length);
  };

  type InsertFn = (snippet: string | ((beforeCursor: string) => string)) => void;

  // Pull Field Log from Notes Workspace or Machine Quick Notes
  const handlePullFieldLog = (customInsert?: InsertFn) => {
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
    (customInsert ?? insertAtCursor)(parts.join('\n') + '\n');
    if (soundEnabled) playCyberSound('root');
    useToastStore.getState().addToast({ type: 'success', message: `Pulled Field Log into ${selectedMachine.name} writeup` });
  };

  // Insert Captured Credentials from Vault
  const handleInsertVaultLoot = (customInsert?: InsertFn) => {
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
    (customInsert ?? insertAtCursor)(tableMd);
    if (soundEnabled) playCyberSound('root');
    useToastStore.getState().addToast({ type: 'success', message: `Inserted ${pool.length} credential(s) from Vault` });
  };

  const embedImageFile = (file: File, customInsert?: InsertFn) => {
    if (!selectedMachine || selectedMachine.isActive) return;
    const machineId = selectedMachine.id;
    void (async () => {
      try {
        const compressed = await compressToWebp(file);
        const imageId = newImageId();
        await putImage(profileId, imageId, compressed);
        if (selectedMachineIdRef.current !== machineId) return;
        (customInsert ?? insertAtCursor)(`\n![screenshot](${IMAGE_URL_SCHEME}${imageId})\n`);
        if (soundEnabled) playCyberSound('root');
        useToastStore.getState().addToast({ type: 'success', message: 'Screenshot compressed to WebP & embedded in writeup' });
      } catch (err) {
        console.warn('Could not store uploaded image', err);
      }
    })();
  };

  // Handle Screenshot File Upload Button
  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>, customInsert?: InsertFn) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) embedImageFile(file, customInsert);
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

  const {
    copied,
    handleCopyMarkdown,
    handleDownloadMarkdown,
    handleDownloadHtml,
    handleExportPdf,
    handleCopyAiBrief,
    handleResetToTemplate,
    handleSelectTemplate,
    handleAutoFillTarget,
  } = useWriteupExportActions({
    selectedMachine,
    editorContent,
    machineTemplate,
    profileId,
    appBrand,
    themePreset,
    isDark,
    globalVars,
    soundEnabled,
    customNotes,
    userNotes,
    credentials,
    onReplaceContent: (nextContent) => {
      if (!selectedMachine) return;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingMachineIdRef.current = null;
      pendingContentRef.current = '';
      editorContentRef.current = nextContent;
      setEditorContent(nextContent);
      setSaveStatus('saved');
      updateMachine(selectedMachine.id, { writeupMarkdown: nextContent });
    },
  });

  const exportItems: OverflowItem[] = [
    { id: 'export-pdf', label: 'Save as PDF / Print', icon: <Printer className="w-3.5 h-3.5" />, onSelect: handleExportPdf },
    { id: 'export-html', label: 'HTML report', icon: <Globe className="w-3.5 h-3.5" />, onSelect: handleDownloadHtml },
    { id: 'export-md', label: 'Markdown (.md)', icon: <Download className="w-3.5 h-3.5" />, onSelect: handleDownloadMarkdown },
    { id: 'executive-report', label: 'Executive report', icon: <FileText className="w-3.5 h-3.5" />, onSelect: () => setReportModalOpen(true) },
  ];

  const overflowItems: OverflowItem[] = [
    ...(hasUserNotes ? [{ id: 'field-manual', label: cptsDrawerOpen ? 'Hide your notes' : `Your notes (${matchingNotes.length})`, icon: <BookOpen className="w-3.5 h-3.5" />, onSelect: () => setCptsDrawerOpen((p) => !p) }] : []),
    ...(labSummary ? [{ id: 'lab-summary', label: 'Insert lab summary', icon: <ListChecks className="w-3.5 h-3.5" />, onSelect: () => handleInsertLabSummary() }] : []),
    { id: 'copy-raw', label: copied ? 'Copied' : 'Copy raw Markdown', icon: <Copy className="w-3.5 h-3.5" />, onSelect: handleCopyMarkdown },
    { id: 'reset-template', label: 'Reset to template', icon: <RotateCcw className="w-3.5 h-3.5" />, onSelect: handleResetToTemplate, danger: true },
  ];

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
                triggerClassName="ui-control-states inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-md bg-accent hover:bg-accent-hover active:bg-accent-active text-on-accent text-xs font-semibold border border-accent btn-primary-surface [@media(pointer:coarse)]:min-h-11"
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
                  <CyberButton
                    variant="secondary"
                    size="md"
                    soundEnabled={soundEnabled}
                    iconLeft={<BookOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => setCptsDrawerOpen((prev) => !prev)}
                    aria-pressed={cptsDrawerOpen}
                    aria-label={`Your notes (${matchingNotes.length})`}
                    className={`w-8 px-0 gap-0 lg:w-auto lg:px-3 lg:gap-1.5 [@media(pointer:coarse)]:min-w-11 ${cptsDrawerOpen ? 'border-accent text-primary' : ''}`}
                  >
                    <span className="hidden lg:inline">Your notes</span>
                  </CyberButton>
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
                  <CyberButton
                    variant="secondary"
                    size="md"
                    soundEnabled={soundEnabled}
                    iconLeft={<ListChecks className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => handleInsertLabSummary()}
                    disabled={!labSummary}
                    aria-label="Insert summary (lab summary)"
                    className="w-8 px-0 gap-0 lg:w-auto lg:px-3 lg:gap-1.5 [@media(pointer:coarse)]:min-w-11"
                  >
                    <span className="hidden lg:inline">Insert summary</span>
                  </CyberButton>
                </span>
              </Tooltip>
            </>
          )
        }
        overflow={selectedMachine?.isActive ? [] : overflowItems}
      >
        <div className="w-full [@media(pointer:coarse)]:[&_button]:min-h-11">
          <WriteupTargetBar
            targetSelectorRef={targetSelectorRef}
            selectedMachine={selectedMachine}
            retiredMachines={retiredMachines}
            soundEnabled={soundEnabled}
            userPwned={userPwned}
            rootPwned={rootPwned}
            readiness={readiness}
            studioLayout={studioLayout}
            onSelectMachine={(v) => {
              setWriteupMachineId(v);
              navigate(`/writeup/${encodeURIComponent(v)}`);
            }}
            onToggleUserFlag={toggleUserFlag}
            onToggleRootFlag={toggleRootFlag}
            onChangeLayout={setStudioLayout}
          />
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
              <WriteupEditorPane
                editorRef={editorRef}
                editorContent={editorContent}
                telemetry={telemetry}
                saveStatus={saveStatus}
                cheatsheets={cheatsheets}
                globalVars={globalVars}
                selectedMachine={selectedMachine}
                onEditorChange={handleEditorChange}
                onDraftChange={handleDraftChange}
                onPaste={handlePaste}
                onBlur={flushDebouncedSave}
                onSaveNow={() => {
                  flushDebouncedSave();
                  useToastStore.getState().addToast({ type: 'success', message: 'Writeup saved' });
                }}
                onInsertAtCursor={(snippet) => insertAtCursor(snippet)}
                onWrapSelection={wrapSelection}
                onImageFileUpload={handleImageFileUpload}
                onDropImageFile={embedImageFile}
                onPullFieldLog={handlePullFieldLog}
                onInsertVaultLoot={handleInsertVaultLoot}
                onSelectTemplate={handleSelectTemplate}
                onAutoFillTarget={handleAutoFillTarget}
                onCopyAiBrief={handleCopyAiBrief}
              />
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
        liveWriteupMarkdown={
          selectedMachine?.writeupMarkdown || (editorContent.trim() && editorContent !== machineTemplate)
            ? editorContent
            : undefined
        }
        onClose={() => setReportModalOpen(false)}
        onInsertSummary={(markdown) => {
          handleInsertLabSummary(markdown);
          setReportModalOpen(false);
        }}
      />
    </div>
  );
};
