import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  BookOpen,
  CheckSquare,
  ChevronDown,
  Code,
  FileText,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  KeyRound,
  LayoutList,
  Link as LinkIcon,
  Radar,
  Search,
  ShieldAlert,
  Sparkles,
  Table,
  Terminal,
  Wand2,
} from 'lucide-react';
import { ScrollFade } from '../common/ScrollFade';
import { useToolbarPopoverDismiss } from '../markdown/MarkdownToolPopovers';
import { useToastStore } from '../../store/useToastStore';
import { safeLocalStorage } from '../../utils/safeLocalStorage';
import {
  buildNumberedHeadingSnippet,
  buildStructuredFindingMarkdown,
  type StructuredFindingInput,
  type WriteupTemplateId,
} from '../../utils/writeupTemplates';
import {
  applySmartEnter,
  applyTabIndent,
  findTextMatches,
  replaceAllMatches,
} from '../../utils/markdownEditorHelpers';
import type { AiBriefMode } from '../../utils/writeupAiBrief';
import type { CheatsheetCommand, GlobalVariables, Machine } from '../../types';
import { WriteupGuidedBuilder, type GuidedInsertHandler } from './WriteupGuidedBuilder';
import {
  WriteupFindBar,
  WriteupToolbarPopoverLayer,
  type ActiveToolbarPopover,
} from './WriteupEditorOverlays';

export type WriteupEditorMode = 'markdown' | 'guided';

const EDITOR_MODE_KEY = 'zerobox_writeup_editor_mode';

const MINI_TOOL_BTN =
  'inline-flex min-h-6 min-w-6 items-center justify-center gap-1 px-1.5 py-1 rounded hover:bg-surface-hover text-secondary hover:text-primary text-[11px] font-medium transition-colors cursor-pointer active:scale-[0.97]';

const ACTION_TOOL_BTN =
  'inline-flex items-center gap-1 px-2 py-0.5 min-h-6 rounded-md border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold transition-colors cursor-pointer';

export interface WriteupEditorPaneProps {
  editorRef: React.RefObject<HTMLTextAreaElement>;
  editorContent: string;
  telemetry: { chars: number; words: number; lines: number };
  saveStatus: 'saved' | 'saving';
  cheatsheets: CheatsheetCommand[];
  globalVars: GlobalVariables;
  selectedMachine: Machine | undefined;
  onEditorChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onDraftChange: (nextContent: string, selection?: { start: number; end: number }) => void;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onBlur: () => void;
  onSaveNow: () => void;
  onInsertAtCursor: (snippet: string | ((beforeCursor: string) => string)) => void;
  onWrapSelection: (before: string, after: string, fallbackText: string) => void;
  onImageFileUpload: (e: React.ChangeEvent<HTMLInputElement>, customInsert?: GuidedInsertHandler) => void;
  onDropImageFile: (file: File, customInsert?: GuidedInsertHandler) => void;
  onPullFieldLog: (customInsert?: GuidedInsertHandler) => void;
  onInsertVaultLoot: (customInsert?: GuidedInsertHandler) => void;
  onSelectTemplate: (templateId: WriteupTemplateId) => void;
  onAutoFillTarget: () => void;
  onCopyAiBrief: (mode: AiBriefMode, includeSecrets: boolean) => void;
}

function readSavedEditorMode(): WriteupEditorMode {
  return safeLocalStorage.getItem(EDITOR_MODE_KEY) === 'guided' ? 'guided' : 'markdown';
}

export const WriteupEditorPane: React.FC<WriteupEditorPaneProps> = ({
  editorRef,
  editorContent,
  telemetry,
  saveStatus,
  cheatsheets,
  globalVars,
  selectedMachine,
  onEditorChange,
  onDraftChange,
  onPaste,
  onBlur,
  onSaveNow,
  onInsertAtCursor,
  onWrapSelection,
  onImageFileUpload,
  onDropImageFile,
  onPullFieldLog,
  onInsertVaultLoot,
  onSelectTemplate,
  onAutoFillTarget,
  onCopyAiBrief,
}) => {
  const [editorMode, setEditorMode] = useState<WriteupEditorMode>(readSavedEditorMode);
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [activeToolbarPopover, setActiveToolbarPopover] = useState<ActiveToolbarPopover>(null);
  const [rawNmapText, setRawNmapText] = useState('');
  const [snippetQuery, setSnippetQuery] = useState('');
  const [includeSecretsInBrief, setIncludeSecretsInBrief] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [matchIdx, setMatchIdx] = useState(0);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const guidedInsertRef = useRef<GuidedInsertHandler | null>(null);

  const closeToolbarPopover = useCallback(() => setActiveToolbarPopover(null), []);
  useToolbarPopoverDismiss(toolbarRef, activeToolbarPopover !== null, closeToolbarPopover);

  const switchEditorMode = (nextMode: WriteupEditorMode) => {
    setEditorMode(nextMode);
    setActiveToolbarPopover(null);
    if (nextMode === 'guided') setFindOpen(false);
    safeLocalStorage.tryWrite(EDITOR_MODE_KEY, nextMode);
  };

  const togglePopover = (name: Exclude<ActiveToolbarPopover, null>) =>
    setActiveToolbarPopover((prev) => (prev === name ? null : name));

  const getCustomInsert = (): GuidedInsertHandler | undefined =>
    editorMode === 'guided' ? (s) => guidedInsertRef.current?.(s) : undefined;

  const routeInsert: GuidedInsertHandler = (snippet) => {
    if (editorMode === 'guided' && guidedInsertRef.current) guidedInsertRef.current(snippet);
    else onInsertAtCursor(snippet);
  };

  const matches = useMemo(
    () => (findOpen && findQuery ? findTextMatches(editorContent, findQuery) : []),
    [findOpen, findQuery, editorContent],
  );
  const activeMatchIndex = matches.length > 0 ? matchIdx % matches.length : 0;

  const stepMatch = (delta: 1 | -1) => {
    if (matches.length === 0) return;
    const next = (activeMatchIndex + delta + matches.length) % matches.length;
    setMatchIdx(next);
    const el = editorRef.current;
    if (el) {
      el.focus();
      el.setSelectionRange(matches[next].start, matches[next].end);
    }
  };

  const handleReplaceOne = () => {
    if (matches.length === 0) return;
    const target = matches[activeMatchIndex];
    const next = editorContent.slice(0, target.start) + replaceQuery + editorContent.slice(target.end);
    onDraftChange(next, { start: target.start, end: target.start + replaceQuery.length });
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const { value, count } = replaceAllMatches(editorContent, findQuery, replaceQuery);
    if (count > 0) {
      onDraftChange(value);
      useToastStore.getState().addToast({ type: 'success', message: `Replaced ${count} occurrence${count === 1 ? '' : 's'}` });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Tab') {
      e.preventDefault();
      const res = applyTabIndent(el.value, el.selectionStart, el.selectionEnd, e.shiftKey);
      onDraftChange(res.value, { start: res.selectionStart, end: res.selectionEnd });
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const res = applySmartEnter(el.value, el.selectionStart, el.selectionEnd);
      if (res) {
        e.preventDefault();
        onDraftChange(res.value, { start: res.selectionStart, end: res.selectionEnd });
      }
      return;
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'b') {
      e.preventDefault();
      onWrapSelection('**', '**', 'bold');
    } else if (key === 'i') {
      e.preventDefault();
      onWrapSelection('*', '*', 'italic');
    } else if (key === 'e') {
      e.preventDefault();
      onWrapSelection('`', '`', 'code');
    } else if (key === 'k') {
      e.preventDefault();
      onWrapSelection('[', '](https://)', 'link text');
    } else if (key === 's') {
      e.preventDefault();
      onSaveNow();
    } else if (key === 'f') {
      e.preventDefault();
      setFindOpen(true);
      requestAnimationFrame(() => findInputRef.current?.focus());
    }
  };

  const handleInsertFinding = (values: StructuredFindingInput) => {
    routeInsert((before) => buildStructuredFindingMarkdown(values, before));
    closeToolbarPopover();
  };

  return (
    <div
      data-tour="writeup-editor"
      className="flex flex-col rounded-xl border border-subtle bg-surface-card machined-edge-subtle"
    >
      {/* Header: Mode Switch + Save Status + Find + Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-3 py-2 bg-surface-sunken rounded-t-xl text-xs">
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Editor mode"
            className="inline-flex items-center rounded-lg border border-subtle bg-surface-card p-0.5 text-[11px]"
          >
            <button
              type="button"
              data-testid="editor-mode-guided"
              aria-pressed={editorMode === 'guided'}
              onClick={() => switchEditorMode('guided')}
              title="Visual section cards & structured report builder"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                editorMode === 'guided' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
              }`}
            >
              <LayoutList className="w-3 h-3 text-accent" aria-hidden="true" />
              <span>Guided</span>
            </button>
            <button
              type="button"
              data-testid="editor-mode-markdown"
              aria-pressed={editorMode === 'markdown'}
              onClick={() => switchEditorMode('markdown')}
              title="Raw Markdown editor"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                editorMode === 'markdown' ? 'bg-accent-muted text-primary' : 'text-muted hover:text-primary'
              }`}
            >
              <Code className="w-3 h-3 text-accent" aria-hidden="true" />
              <span>Markdown</span>
            </button>
          </div>

          <span
            data-testid="writeup-save-status"
            className="inline-flex items-center gap-1 text-[11px] font-normal text-muted"
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full ${
                saveStatus === 'saving' ? 'bg-callout-warn-fg animate-pulse' : 'bg-callout-success-fg'
              }`}
            />
            {saveStatus === 'saving' ? 'Saving…' : 'Saved'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {editorMode === 'markdown' && (
            <button
              type="button"
              data-testid="writeup-find-btn"
              onClick={() => {
                setFindOpen((prev) => {
                  const next = !prev;
                  if (next) requestAnimationFrame(() => findInputRef.current?.focus());
                  return next;
                });
              }}
              aria-expanded={findOpen}
              aria-label="Find and replace"
              title="Find & Replace (Ctrl+F)"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] transition-colors cursor-pointer ${
                findOpen
                  ? 'border-accent bg-accent-muted text-primary'
                  : 'border-subtle bg-surface-card text-secondary hover:text-primary'
              }`}
            >
              <Search className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Find</span>
            </button>
          )}
          <span className="text-[11px] text-muted font-mono tabular-nums">
            <span className="hidden sm:inline">{telemetry.chars} chars · </span>
            {telemetry.words} words · {telemetry.lines} lines
          </span>
        </div>
      </div>

      {/* Organized 2-Strip Toolbar + Zero-Clipping Popover Layer */}
      <div ref={toolbarRef} className="relative border-b border-subtle bg-surface-sunken/60">
        {editorMode === 'markdown' && (
          <ScrollFade
            data-testid="writeup-editor-toolbar"
            className="flex flex-nowrap items-center gap-0.5 px-2 py-1 border-b border-subtle/70 text-[11px] [&>*]:flex-shrink-0 [&>*]:whitespace-nowrap"
          >
            <button type="button" onClick={() => onInsertAtCursor((b) => buildNumberedHeadingSnippet(b, 2))} className={MINI_TOOL_BTN} title="Insert numbered section (## N.)" aria-label="Insert numbered section (## N.)">
              <Heading2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onInsertAtCursor((b) => buildNumberedHeadingSnippet(b, 3))} className={MINI_TOOL_BTN} title="Insert numbered subsection (### N.M)" aria-label="Insert numbered subsection (### N.M)">
              <Heading3 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <div className="w-px h-3.5 bg-subtle mx-1" />

            <button type="button" onClick={() => onWrapSelection('**', '**', 'bold')} className={MINI_TOOL_BTN} title="Bold (Ctrl+B)" aria-label="Bold (Ctrl+B)">
              <Bold className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onWrapSelection('*', '*', 'italic')} className={MINI_TOOL_BTN} title="Italic (Ctrl+I)" aria-label="Italic (Ctrl+I)">
              <Italic className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onWrapSelection('`', '`', 'code')} className={MINI_TOOL_BTN} title="Inline Code (Ctrl+E)" aria-label="Inline Code (Ctrl+E)">
              <Code className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onWrapSelection('[', '](https://)', 'link text')} className={MINI_TOOL_BTN} title="Link (Ctrl+K)" aria-label="Link (Ctrl+K)">
              <LinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <div className="w-px h-3.5 bg-subtle mx-1" />

            <button type="button" onClick={() => togglePopover('code-lang')} aria-expanded={activeToolbarPopover === 'code-lang'} className={MINI_TOOL_BTN} title="Insert Code Block (choose language)" aria-label="Insert Code Block">
              <Terminal className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>Code</span>
              <ChevronDown className="w-2.5 h-2.5 opacity-70" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => togglePopover('callout')} aria-expanded={activeToolbarPopover === 'callout'} className={MINI_TOOL_BTN} title="Insert Obsidian Callout (Note, Tip, Warning, Danger)" aria-label="Insert Callout">
              <AlertTriangle className="w-3.5 h-3.5 text-callout-warn-fg" aria-hidden="true" />
              <span>Callout</span>
              <ChevronDown className="w-2.5 h-2.5 opacity-70" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onInsertAtCursor('\n| Port | Service | Version | Notes |\n| :--- | :--- | :--- | :--- |\n| 80/tcp | http | Apache | Enumerate |\n')} className={MINI_TOOL_BTN} title="Insert Markdown Table" aria-label="Insert Markdown Table">
              <Table className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onInsertAtCursor('\n- [ ] Task item\n')} className={MINI_TOOL_BTN} title="Insert Checklist" aria-label="Insert Checklist">
              <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <div className="w-px h-3.5 bg-subtle mx-1" />

            <button type="button" data-testid="writeup-finding-btn" onClick={() => togglePopover('finding')} aria-expanded={activeToolbarPopover === 'finding'} className={`${MINI_TOOL_BTN} text-callout-danger-fg font-semibold`} title="Open Structured Finding Builder (Severity, CWE, PoC, Remediation)" aria-label="Insert numbered finding block (### N.M)">
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>+ Finding</span>
            </button>
          </ScrollFade>
        )}

        <ScrollFade
          data-testid={editorMode === 'guided' ? 'writeup-editor-toolbar' : 'writeup-actions-toolbar'}
          className="flex flex-nowrap items-center gap-1 px-2 py-1.5 text-[11px] [&>*]:flex-shrink-0 [&>*]:whitespace-nowrap"
        >
          <button type="button" onClick={onAutoFillTarget} data-testid="writeup-autofill-btn" className="inline-flex items-center gap-1 px-2 py-0.5 min-h-6 rounded-md border border-accent/40 bg-accent-muted text-accent hover:bg-accent hover:text-on-accent text-[11px] font-semibold transition-colors cursor-pointer" title="Auto-fill Executive Report from target ports, findings, vault loot & notes">
            <Wand2 className="w-3 h-3" aria-hidden="true" />
            <span>Auto-fill</span>
          </button>

          <div className="w-px h-3.5 bg-subtle mx-0.5" />

          <input ref={fileInputRef} type="file" aria-label="Choose image file to insert" accept="image/*" onChange={(e) => onImageFileUpload(e, getCustomInsert())} className="hidden" />
          <button type="button" onClick={() => fileInputRef.current?.click()} data-testid="upload-screenshot-btn" className={ACTION_TOOL_BTN} title="Upload, paste (Ctrl+V), or drag-and-drop screenshot">
            <ImageIcon className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>Image</span>
          </button>
          <button type="button" onClick={() => onPullFieldLog(getCustomInsert())} data-testid="pull-field-log-btn" className={ACTION_TOOL_BTN} title="Import Field Log note & Quick Notes for this target">
            <BookOpen className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>Field Log</span>
          </button>
          <button type="button" onClick={() => onInsertVaultLoot(getCustomInsert())} data-testid="insert-vault-loot-btn" className={ACTION_TOOL_BTN} title="Insert captured credentials from Vault as a Markdown table">
            <KeyRound className="w-3 h-3 text-callout-warn-fg" aria-hidden="true" />
            <span>Loot</span>
          </button>
          <button type="button" onClick={() => togglePopover('nmap')} aria-expanded={activeToolbarPopover === 'nmap'} data-testid="writeup-nmap-btn" className={ACTION_TOOL_BTN} title="Paste raw Nmap output and convert to Markdown table">
            <Radar className="w-3 h-3 text-callout-success-fg" aria-hidden="true" />
            <span>Nmap</span>
          </button>
          <button type="button" onClick={() => togglePopover('snippets')} aria-expanded={activeToolbarPopover === 'snippets'} data-testid="writeup-snippets-btn" className={ACTION_TOOL_BTN} title={`Drop command from ${cheatsheets.length} Cheatsheets`}>
            <Sparkles className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>Snippets</span>
          </button>

          <div className="w-px h-3.5 bg-subtle mx-0.5" />

          <button type="button" onClick={() => togglePopover('templates')} aria-expanded={activeToolbarPopover === 'templates'} data-testid="writeup-template-btn" className={ACTION_TOOL_BTN} title="Switch report template (Executive, Structured, CTF, OSCP/CPTS Exam, Client Pentest)">
            <FileText className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>Template</span>
          </button>
          <button type="button" onClick={() => togglePopover('ai-brief')} aria-expanded={activeToolbarPopover === 'ai-brief'} data-testid="writeup-ai-brief-btn" className={ACTION_TOOL_BTN} title="Copy offline prompt + context bundle for ChatGPT, Claude, or local Ollama">
            <Sparkles className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>AI Brief</span>
          </button>
        </ScrollFade>

        <WriteupToolbarPopoverLayer
          activePopover={activeToolbarPopover}
          selectedMachine={selectedMachine}
          cheatsheets={cheatsheets}
          globalVars={globalVars}
          rawNmapText={rawNmapText}
          onRawNmapChange={setRawNmapText}
          snippetQuery={snippetQuery}
          onSnippetQueryChange={setSnippetQuery}
          includeSecretsInBrief={includeSecretsInBrief}
          onIncludeSecretsChange={setIncludeSecretsInBrief}
          onRouteInsert={routeInsert}
          onInsertFinding={handleInsertFinding}
          onSelectTemplate={onSelectTemplate}
          onCopyAiBrief={onCopyAiBrief}
          onClose={closeToolbarPopover}
        />
      </div>

      {editorMode === 'markdown' && findOpen && (
        <WriteupFindBar
          findInputRef={findInputRef}
          findQuery={findQuery}
          replaceQuery={replaceQuery}
          matchCount={matches.length}
          activeMatchIndex={activeMatchIndex}
          onFindChange={(next) => {
            setFindQuery(next);
            setMatchIdx(0);
          }}
          onReplaceChange={setReplaceQuery}
          onStep={stepMatch}
          onReplaceOne={handleReplaceOne}
          onReplaceAll={handleReplaceAll}
          onClose={() => setFindOpen(false)}
        />
      )}

      {editorMode === 'guided' ? (
        <WriteupGuidedBuilder
          editorContent={editorContent}
          selectedMachine={selectedMachine}
          activeSectionIndex={activeSectionIndex}
          onActiveSectionChange={setActiveSectionIndex}
          onReplaceContent={(next) => onDraftChange(next)}
          onSaveNow={onSaveNow}
          onAutoFillTarget={onAutoFillTarget}
          onEmbedImageForInsert={(file, insert) => onDropImageFile(file, insert)}
          guidedInsertRef={guidedInsertRef}
        />
      ) : (
        <textarea
          ref={editorRef}
          id="writeup-markdown-editor"
          name="writeup-markdown-editor"
          aria-label="Markdown report editor"
          value={editorContent}
          onChange={onEditorChange}
          onKeyDown={handleKeyDown}
          onPaste={onPaste}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) {
              e.preventDefault();
              setIsDragOver(true);
            }
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            setIsDragOver(false);
            const file = Array.from(e.dataTransfer?.files ?? []).find((f) => f.type.startsWith('image/'));
            if (!file) return;
            e.preventDefault();
            onDropImageFile(file);
          }}
          onBlur={onBlur}
          placeholder="Write your penetration testing report, drop screenshots here, or switch to Guided mode..."
          className={`flex-1 w-full min-h-[320px] p-4 rounded-b-xl bg-transparent text-primary font-mono text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 resize-none leading-relaxed overflow-y-auto ${
            isDragOver ? 'ring-2 ring-inset ring-accent bg-accent-muted/30' : ''
          }`}
          spellCheck={false}
        />
      )}
    </div>
  );
};
