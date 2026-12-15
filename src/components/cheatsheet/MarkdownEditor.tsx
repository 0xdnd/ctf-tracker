import React, { useState, useRef, useEffect, useCallback, useMemo, useDeferredValue } from 'react';
import { 
  Bold, 
  Italic, 
  Strikethrough, 
  Code, 
  Terminal, 
  List, 
  ListOrdered, 
  CheckSquare, 
  Heading1, 
  Heading2, 
  Heading3, 
  Link as LinkIcon, 
  Table, 
  AlertTriangle, 
  Save, 
  Check, 
  ChevronDown, 
  Info, 
  Lightbulb, 
  Flame, 
  HelpCircle,
  Cpu,
  Columns,
  Sparkles,
  Zap,
  Radar
} from 'lucide-react';
import { GlobalVariables } from '../../types';
import { interpolateCommand, playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { useEffectiveGlobalVars } from '../../hooks/useActiveTargetIp';
import { useCtfStore } from '../../store/useCtfStore';
import { sanitizeHtml } from '../../utils/securityUtils';
import { parseMarkdownToHtml } from '../../utils/writeupHtmlExporter';
import { NOTE_TEMPLATES } from '../../data/noteTemplates';
import { useToastStore } from '../../store/useToastStore';
import { registerUnsavedNoteEdits } from '../../utils/unsavedNoteEdits';
import {
  computeMarkdownStats,
  NmapPopoverPanel,
  SnippetsPopoverPanel,
  useToolbarPopoverDismiss,
} from '../markdown/MarkdownToolPopovers';

type ToolbarPopover = 'callout' | 'vars' | 'templates' | 'snippets' | 'nmap' | null;

type FormatAction =
  | { kind: 'divider'; id: string }
  | {
      kind: 'btn';
      id: string;
      prefix: string;
      suffix: string;
      placeholder: string;
      title: string;
      ariaLabel: string;
      Icon: React.ComponentType<{ className?: string }>;
      extraClass?: string;
    };

const FORMAT_ACTIONS: readonly FormatAction[] = [
  { kind: 'btn', id: 'h1', prefix: '# ', suffix: '', placeholder: 'Heading 1', title: 'Heading 1 (#)', ariaLabel: 'Heading 1', Icon: Heading1 },
  { kind: 'btn', id: 'h2', prefix: '## ', suffix: '', placeholder: 'Heading 2', title: 'Heading 2 (##)', ariaLabel: 'Heading 2', Icon: Heading2 },
  { kind: 'btn', id: 'h3', prefix: '### ', suffix: '', placeholder: 'Heading 3', title: 'Heading 3 (###)', ariaLabel: 'Heading 3', Icon: Heading3 },
  { kind: 'divider', id: 'd1' },
  { kind: 'btn', id: 'bold', prefix: '**', suffix: '**', placeholder: 'bold', title: 'Bold (Ctrl+B)', ariaLabel: 'Bold', Icon: Bold, extraClass: 'font-semibold' },
  { kind: 'btn', id: 'italic', prefix: '*', suffix: '*', placeholder: 'italic', title: 'Italic (Ctrl+I)', ariaLabel: 'Italic', Icon: Italic, extraClass: 'italic' },
  { kind: 'btn', id: 'strike', prefix: '~~', suffix: '~~', placeholder: 'strikethrough', title: 'Strikethrough (~~)', ariaLabel: 'Strikethrough', Icon: Strikethrough },
  { kind: 'btn', id: 'code', prefix: '`', suffix: '`', placeholder: 'code', title: 'Inline Code (`)', ariaLabel: 'Inline Code', Icon: Code },
  { kind: 'divider', id: 'd2' },
  { kind: 'btn', id: 'bash', prefix: '```bash\n', suffix: '\n```\n', placeholder: '# Terminal command', title: 'Bash / Terminal Code Block', ariaLabel: 'Terminal Code Block', Icon: Terminal, extraClass: 'text-accent' },
  { kind: 'btn', id: 'ul', prefix: '- ', suffix: '', placeholder: 'List item', title: 'Bullet List (- )', ariaLabel: 'Bullet List', Icon: List },
  { kind: 'btn', id: 'ol', prefix: '1. ', suffix: '', placeholder: 'Numbered item', title: 'Numbered List (1. )', ariaLabel: 'Numbered List', Icon: ListOrdered },
  { kind: 'btn', id: 'todo', prefix: '- [ ] ', suffix: '', placeholder: 'Checklist task', title: 'Task Checklist (- [ ] )', ariaLabel: 'Task Checklist', Icon: CheckSquare },
  { kind: 'divider', id: 'd3' },
  { kind: 'btn', id: 'link', prefix: '[[', suffix: ']]', placeholder: 'Note Title', title: 'Obsidian Wikilink [[Note Title]] (Ctrl+K)', ariaLabel: 'Wikilink', Icon: LinkIcon, extraClass: 'text-accent' },
  { kind: 'btn', id: 'table', prefix: '\n| Column 1 | Column 2 | Column 3 |\n| :--- | :--- | :--- |\n| Data 1 | Data 2 | Data 3 |\n', suffix: '', placeholder: '', title: 'Markdown Table', ariaLabel: 'Markdown Table', Icon: Table },
];

const CALLOUT_OPTIONS = [
  { tag: 'NOTE', label: 'Note ([!NOTE])', placeholder: 'Note title and details', color: 'text-accent', Icon: Info },
  { tag: 'TIP', label: 'Tip ([!TIP])', placeholder: 'Pro-tip instructions', color: 'text-callout-success-fg', Icon: Lightbulb },
  { tag: 'WARNING', label: 'Warning ([!WARNING])', placeholder: 'Warning alert', color: 'text-callout-warn-fg', Icon: AlertTriangle },
  { tag: 'DANGER', label: 'Danger ([!DANGER])', placeholder: 'Danger / critical caveat', color: 'text-callout-danger-fg', Icon: Flame },
  { tag: 'QUESTION', label: 'Question ([!QUESTION])', placeholder: 'Question context', color: 'text-accent', Icon: HelpCircle },
] as const;

export interface MarkdownEditorProps {
  noteId: string;
  initialContent: string;
  /**
   * The store's current text for this note. When it changes to something this editor did not save (another tab
   * saved the note), the editor adopts it if it has no unsaved edits, and otherwise keeps the local text and warns.
   */
  storeContent?: string;
  onContentChange: (newContent: string) => void;
  onSave?: () => void;
  globalVars?: GlobalVariables;
  soundEnabled?: boolean;
  className?: string;
  isSplitView?: boolean;
  minHeight?: string;
}

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  noteId,
  initialContent,
  storeContent,
  onContentChange,
  onSave,
  globalVars,
  soundEnabled = true,
  className = '',
  isSplitView = false,
  minHeight = '400px',
}) => {
  const [content, setContent] = useState<string>(initialContent);
  const [, setIsDirty] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [activePopover, setActivePopover] = useState<ToolbarPopover>(null);
  const [snippetQuery, setSnippetQuery] = useState<string>('');
  const [rawNmapInput, setRawNmapInput] = useState<string>('');
  const [showSplitPreview, setShowSplitPreview] = useState<boolean>(false);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const updateNoteContent = useCtfStore((s) => s.updateNoteContent);
  const storeGlobalVars = useCtfStore((s) => s.globalVars);
  const cheatsheets = useCtfStore((s) => s.cheatsheets);
  const closePopover = useCallback(() => setActivePopover(null), []);
  useToolbarPopoverDismiss(toolbarRef, activePopover !== null, closePopover);
  // Engaged target's IP wins over the global RHOST (shared precedence helper).
  const effectiveVars = useEffectiveGlobalVars(globalVars ?? storeGlobalVars);
  const showPreview = showSplitPreview && !isSplitView;
  const deferredContent = useDeferredValue(content);
  const previewHtml = useMemo(
    () => (showPreview ? sanitizeHtml(parseMarkdownToHtml(deferredContent)) : ''),
    [showPreview, deferredContent]
  );

  // Give every <pre> in the sanitized preview a Copy button. React never
  // reconciles inside dangerouslySetInnerHTML, so decorating the DOM here is
  // safe; it re-runs whenever the preview HTML is replaced.
  useEffect(() => {
    const root = previewRef.current;
    if (!root) return;
    root.querySelectorAll('pre').forEach((pre) => {
      if (pre.parentElement?.hasAttribute('data-code-wrapper')) return;
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-code-wrapper', '');
      wrapper.className = 'relative';
      pre.replaceWith(wrapper);
      wrapper.appendChild(pre);
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-copy-code', '');
      button.setAttribute('aria-label', 'Copy resolved command');
      button.title = 'Copy with variables filled in';
      button.textContent = 'Copy';
      button.className =
        'absolute top-1 right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-subtle bg-surface-card px-2 text-[11px] font-medium text-secondary hover:bg-surface-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer';
      wrapper.appendChild(button);
    });
  }, [previewHtml, showPreview]);

  // Delegated click handler for those buttons; reads the latest vars via a ref.
  const copyVarsRef = useRef({ effectiveVars, soundEnabled });
  copyVarsRef.current = { effectiveVars, soundEnabled };
  useEffect(() => {
    const root = previewRef.current;
    if (!root) return;
    const onClick = (e: MouseEvent) => {
      const button = (e.target as Element | null)?.closest?.('button[data-copy-code]');
      const pre = button?.parentElement?.querySelector('pre');
      if (!button || !pre) return;
      const { effectiveVars: vars, soundEnabled: sound } = copyVarsRef.current;
      safeCopyToClipboard(interpolateCommand(pre.textContent || '', vars));
      if (sound) playCyberSound('copy');
      button.textContent = 'Copied';
      setTimeout(() => {
        button.textContent = 'Copy';
      }, 2000);
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [showPreview]);

  // Last text this editor knows the store holds for the note: what it last saved, or remote text it took over.
  // "Unsaved edits" means the editor content differs from it (saveStatus is not reliable for that: the sync
  // below resets it on every keystroke echo).
  const baselineRef = useRef<string>(initialContent);
  const contentRef = useRef<string>(content);
  contentRef.current = content;
  const saveFailedRef = useRef(false);
  const syncedNoteIdRef = useRef(noteId);

  // Sync initial content if noteId changes externally
  useEffect(() => {
    if (syncedNoteIdRef.current !== noteId) {
      syncedNoteIdRef.current = noteId;
      baselineRef.current = initialContent;
      saveFailedRef.current = false;
    } else if (initialContent !== contentRef.current) {
      // Text pushed in by the parent rather than typed here (e.g. a checkbox toggled in the preview, saved at once).
      baselineRef.current = initialContent;
    }
    setContent(initialContent);
    setIsDirty(false);
    setSaveStatus('saved');
  }, [noteId, initialContent]);

  // Execute debounced save to store
  const executeSave = useCallback((rawText: string) => {
    setSaveStatus('saving');
    // The store takes this text synchronously, so its echo must not look like a change from another tab.
    baselineRef.current = rawText;
    // updateNoteContent is async (promoting a catalog note lazy-loads its chunk): only report "saved"
    // once it resolves, and keep the edit marked dirty if it rejects.
    Promise.resolve(updateNoteContent(noteId, rawText))
      .then(() => {
        saveFailedRef.current = false;
        if (onSave) onSave();
        setIsDirty(false);
        setSaveStatus('saved');
      })
      .catch((err) => {
        console.warn('[ZeroBox] Could not save note', err);
        saveFailedRef.current = true;
        setIsDirty(true);
        setSaveStatus('dirty');
      });
  }, [noteId, updateNoteContent, onSave]);

  // The save the pending debounce timer would run (bound to the note it was typed into).
  const pendingSaveRef = useRef<(() => void) | null>(null);

  // Lets the field manual keep this note's tab open (instead of closing it) if the note is deleted while edits are unsaved.
  useEffect(
    () =>
      registerUnsavedNoteEdits(
        noteId,
        () => contentRef.current !== baselineRef.current || pendingSaveRef.current !== null || saveFailedRef.current,
      ),
    [noteId],
  );

  const scheduleSave = useCallback((nextVal: string) => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    const save = () => {
      saveTimeoutRef.current = null;
      pendingSaveRef.current = null;
      executeSave(nextVal);
    };
    pendingSaveRef.current = save;
    saveTimeoutRef.current = setTimeout(save, 600);
  }, [executeSave]);

  // Run a pending debounced save now: on unmount, when the tab is hidden and when the page is unloaded.
  useEffect(() => {
    const flushPending = () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      pendingSaveRef.current?.();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushPending);
    window.addEventListener('beforeunload', flushPending);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushPending);
      window.removeEventListener('beforeunload', flushPending);
      flushPending();
    };
  }, []);

  // The note was saved in another tab (the store's text changed to something this editor did not write).
  useEffect(() => {
    if (storeContent === undefined || storeContent === baselineRef.current) return;
    const hasUnsavedEdits =
      contentRef.current !== baselineRef.current || pendingSaveRef.current !== null || saveFailedRef.current;
    baselineRef.current = storeContent;
    if (!hasUnsavedEdits) {
      setContent(storeContent);
      onContentChange(storeContent);
      return;
    }
    if (storeContent === contentRef.current) return; // both tabs ended up with the same text
    // Keep the local text: the next save overwrites the other tab's version (last save wins).
    useToastStore.getState().addToast({
      type: 'warning',
      title: 'Note changed in another tab',
      message: "Your unsaved edits are kept; saving will overwrite the other tab's version.",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeContent]);

  // Handle text changes with debounce
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    setContent(nextVal);
    setIsDirty(true);
    setSaveStatus('dirty');
    onContentChange(nextVal);
    scheduleSave(nextVal);
  };

  // Immediate manual save (Ctrl+S or click)
  const handleManualSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    pendingSaveRef.current = null;
    executeSave(content);
    if (soundEnabled) playCyberSound('copy');
  }, [content, executeSave, soundEnabled]);

  // Helper to insert or wrap markdown at cursor position
  const insertTextAtCursor = useCallback((prefix: string, suffix: string = '', defaultPlaceholder: string = '') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentVal = textarea.value;
    const selectedText = currentVal.substring(start, end) || defaultPlaceholder;

    const replacement = `${prefix}${selectedText}${suffix}`;
    const nextVal = currentVal.substring(0, start) + replacement + currentVal.substring(end);

    setContent(nextVal);
    setIsDirty(true);
    setSaveStatus('dirty');
    onContentChange(nextVal);

    // Schedule debounced save
    scheduleSave(nextVal);

    // Reposition cursor inside wrapped text
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + selectedText.length);
    }, 0);

    if (soundEnabled) playCyberSound('click');
  }, [scheduleSave, onContentChange, soundEnabled]);

  // Keyboard shortcuts handler
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+S / Cmd+S: Save
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleManualSave();
      return;
    }

    // Ctrl+B / Cmd+B: Bold
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      insertTextAtCursor('**', '**', 'bold text');
      return;
    }

    // Ctrl+I / Cmd+I: Italic
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      insertTextAtCursor('*', '*', 'italic text');
      return;
    }

    // Ctrl+K / Cmd+K: Wikilink
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      insertTextAtCursor('[[', ']]', 'Note Title');
      return;
    }

    // Tab: Indent 2 spaces without losing focus
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const currentVal = textarea.value;

      const nextVal = currentVal.substring(0, start) + '  ' + currentVal.substring(end);
      setContent(nextVal);
      setIsDirty(true);
      setSaveStatus('dirty');
      onContentChange(nextVal);
      scheduleSave(nextVal);

      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      }, 0);
    }
  };

  // Line, character, and word statistics
  const rawStats = computeMarkdownStats(content);
  const stats = {
    lines: content ? rawStats.lines : 0,
    words: rawStats.words,
    chars: rawStats.chars,
  };

  return (
    <div className={`flex flex-col rounded-xl border border-strong bg-surface-sunken overflow-hidden machined-edge ${className}`}>
      
      {/* 1. Technical Formatting Toolbar */}
      <div ref={toolbarRef} className="flex flex-wrap items-center justify-between gap-1 p-1.5 px-2 bg-surface-sunken border-b border-strong select-none text-xs">
        
        {/* Left Formatting Cluster */}
        <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
          {FORMAT_ACTIONS.map((item) =>
            item.kind === 'divider' ? (
              <div key={item.id} className="w-px h-3.5 bg-surface-hover mx-0.5" />
            ) : (
              <button
                key={item.id}
                type="button"
                onClick={() => insertTextAtCursor(item.prefix, item.suffix, item.placeholder)}
                className={`p-1 sm:p-1.5 rounded hover:bg-surface-hover transition-colors ${item.extraClass ?? 'text-secondary'}`}
                title={item.title}
                aria-label={item.ariaLabel}
              >
                <item.Icon className="w-3.5 h-3.5" />
              </button>
            ),
          )}

          {/* Obsidian Callouts Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActivePopover((prev) => (prev === 'callout' ? null : 'callout'))}
              aria-expanded={activePopover === 'callout'}
              className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-surface-hover text-callout-warn-fg transition-colors cursor-pointer"
              title="Insert Obsidian Callout Box"
              aria-label="Obsidian Callouts"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span className="text-[11px] font-semibold hidden sm:inline">Callout</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {activePopover === 'callout' && (
              <div className="absolute left-0 top-full mt-1 w-44 p-1 rounded-lg bg-surface-card border border-strong shadow-xl z-50 text-[11px] space-y-0.5">
                {CALLOUT_OPTIONS.map(({ tag, label, placeholder, color, Icon }) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      insertTextAtCursor(`> [!${tag}]\n> `, '\n', placeholder);
                      setActivePopover(null);
                    }}
                    className={`w-full px-2 py-1 rounded flex items-center gap-1.5 hover:bg-surface-sunken text-left ${color}`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tactical Target Variables Inserter */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActivePopover((prev) => (prev === 'vars' ? null : 'vars'))}
              aria-expanded={activePopover === 'vars'}
              className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-surface-hover text-callout-success-fg transition-colors cursor-pointer"
              title="Insert Target Variables (LHOST, RHOST, LPORT)"
              aria-label="Target Variables"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span className="text-[11px] font-semibold hidden sm:inline">Vars</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {activePopover === 'vars' && (
              <div className="absolute left-0 top-full mt-1 w-56 p-1 rounded-lg bg-surface-card border border-strong shadow-xl z-50 text-[11px] space-y-0.5">
                {(
                  [
                    {
                      label: 'LHOST',
                      token: '{LHOST}',
                      value: effectiveVars.lhost,
                      color: 'text-accent',
                      tokenAria: 'Insert portable attacker IP token',
                    },
                    {
                      label: 'RHOST',
                      token: '{TARGET_IP}',
                      value: effectiveVars.targetIp,
                      color: 'text-callout-success-fg',
                      tokenAria: 'Insert portable target IP token',
                    },
                    {
                      label: 'LPORT',
                      token: '{LPORT}',
                      value: effectiveVars.lport,
                      color: 'text-accent',
                      tokenAria: 'Insert portable listener port token',
                    },
                  ] as const
                ).map((item) => (
                  <div key={item.label} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        insertTextAtCursor(item.value || item.token, '', '');
                        setActivePopover(null);
                      }}
                      className={`flex-1 min-w-0 px-2 py-1 rounded flex items-center justify-between hover:bg-surface-sunken text-left cursor-pointer ${item.color}`}
                    >
                      <span>{item.label}</span>
                      <span className="font-mono text-[11px] text-muted truncate ml-2">{item.value || 'unset'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        insertTextAtCursor(item.token, '', '');
                        setActivePopover(null);
                      }}
                      title={`Insert dynamic ${item.token} token`}
                      aria-label={item.tokenAria}
                      className="px-1.5 py-1 rounded border border-subtle bg-surface-sunken hover:border-accent text-[11px] font-mono text-secondary hover:text-primary cursor-pointer flex-shrink-0"
                    >
                      {'{}'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tactical Templates Inserter */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActivePopover((prev) => (prev === 'templates' ? null : 'templates'))}
              aria-expanded={activePopover === 'templates'}
              className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-surface-hover text-accent transition-colors cursor-pointer"
              title="Insert Offensive Note Templates (Recon, Web, Foothold, PrivEsc, Loot)"
              aria-label="Note Templates"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="text-[11px] font-semibold hidden sm:inline">Templates</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {activePopover === 'templates' && (
              <div className="absolute left-0 top-full mt-1 w-64 p-1.5 rounded-lg bg-surface-card border border-strong shadow-2xl z-50 text-[11px] space-y-1">
                <div className="text-[11px] font-semibold text-muted px-2 py-0.5 uppercase tracking-wider">
                  Offensive Templates
                </div>
                {NOTE_TEMPLATES.map((tmpl) => (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => {
                      const separator = content.trim() ? '\n\n---\n\n' : '';
                      const newContent = content + separator + tmpl.content;
                      setContent(newContent);
                      setIsDirty(true);
                      setSaveStatus('dirty');
                      onContentChange(newContent);
                      scheduleSave(newContent);
                      setActivePopover(null);
                      if (soundEnabled) playCyberSound('root');
                      useToastStore.getState().addToast({
                        type: 'success',
                        message: `Inserted ${tmpl.title} template`,
                      });
                    }}
                    className="w-full px-2 py-1.5 rounded flex flex-col text-left hover:bg-surface-sunken transition-colors group cursor-pointer"
                  >
                    <span className="font-semibold text-accent group-hover:text-primary">{tmpl.title}</span>
                    <span className="text-[11px] text-muted line-clamp-1">{tmpl.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {/* Quick Cheatsheet Snippet Dropper */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setActivePopover((prev) => (prev === 'snippets' ? null : 'snippets'));
                setSnippetQuery('');
              }}
              aria-expanded={activePopover === 'snippets'}
              data-testid="snippets-dropdown-btn"
              className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-surface-hover text-accent transition-colors cursor-pointer"
              title="Drop Pentest Command Snippet from 85+ Cheatsheets"
              aria-label="Insert Cheatsheet Snippet"
            >
              <Zap className="w-3.5 h-3.5" />
              <span className="text-[11px] font-semibold hidden sm:inline">Snippets</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {activePopover === 'snippets' && (
              <SnippetsPopoverPanel
                panelTestId="snippets-dropdown-panel"
                cheatsheets={cheatsheets}
                query={snippetQuery}
                onQueryChange={setSnippetQuery}
                onClose={() => setActivePopover(null)}
                onSelect={(cmd) => {
                  insertTextAtCursor(`\n\`\`\`bash\n# ${cmd.title}\n${cmd.commandTemplate}\n\`\`\`\n`, '', '');
                  setActivePopover(null);
                  setSnippetQuery('');
                  useToastStore.getState().addToast({
                    type: 'success',
                    message: `Dropped snippet: ${cmd.title}`,
                  });
                }}
              />
            )}
          </div>
          {/* Raw Nmap Output to Markdown Table & Port Sync */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActivePopover((prev) => (prev === 'nmap' ? null : 'nmap'))}
              aria-expanded={activePopover === 'nmap'}
              data-testid="nmap-parser-btn"
              className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-surface-hover text-callout-success-fg transition-colors cursor-pointer"
              title="Paste Nmap Output -> Convert to Markdown Table & Sync Open Ports"
              aria-label="Parse Nmap Output to Markdown Table"
            >
              <Radar className="w-3.5 h-3.5" />
              <span className="text-[11px] font-semibold hidden sm:inline">Parse Nmap</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {activePopover === 'nmap' && (
              <NmapPopoverPanel
                panelTestId="nmap-parser-panel"
                value={rawNmapInput}
                onChange={setRawNmapInput}
                onClose={() => setActivePopover(null)}
                onSubmit={({ rows, portNums, tableMarkdown }) => {
                  if (rows.length === 0) {
                    useToastStore.getState().addToast({
                      type: 'warning',
                      message: 'No open port lines (e.g. "80/tcp open http") found in pasted text',
                    });
                    return;
                  }
                  insertTextAtCursor(tableMarkdown, '', '');
                  const st = useCtfStore.getState();
                  if (st.activeTargetId && portNums.length > 0) {
                    st.setMachineOpenPorts(st.activeTargetId, Array.from(new Set(portNums)));
                  }
                  setRawNmapInput('');
                  setActivePopover(null);
                  useToastStore.getState().addToast({
                    type: 'success',
                    message: `Inserted ${portNums.length} ports table${st.activeTargetId ? ' & synced to target checklist' : ''}`,
                  });
                }}
              />
            )}
          </div>
        </div>

        {/* Right Save Cluster & Split Toggle */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {/* Dual-Pane Split Preview Toggle (available when not already wrapped in external split container) */}
          {!isSplitView && (
            <button
              type="button"
              onClick={() => {
                setShowSplitPreview((prev) => !prev);
                if (soundEnabled) playCyberSound('toggle');
              }}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold transition-colors active:scale-[0.97] cursor-pointer ${
                showSplitPreview
                  ? 'bg-accent-muted text-accent border border-accent'
                  : 'bg-surface-sunken hover:bg-surface-hover text-secondary border border-strong'
              }`}
              title="Toggle Dual-Pane Split Preview"
              aria-label="Toggle Dual-Pane Split Preview"
            >
              <Columns className="w-3 h-3" />
              <span className="hidden sm:inline">Dual-Pane</span>
            </button>
          )}

          {/* Status Indicator */}
          <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded transition-colors flex items-center gap-1 ${
            saveStatus === 'saved'
              ? 'text-callout-success-fg bg-callout-success-bg'
              : saveStatus === 'saving'
              ? 'text-callout-warn-fg bg-callout-warn-bg animate-pulse'
              : 'text-callout-warn-fg bg-callout-warn-bg'
          }`}>
            {saveStatus === 'saved' && <Check className="w-2.5 h-2.5" />}
            {saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving...' : 'Unsaved'}
          </span>

          {/* Manual Save Button */}
          <button
            type="button"
            onClick={handleManualSave}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-accent-muted hover:bg-callout-info-bg border border-callout-info-border text-accent text-xs font-semibold transition-[transform,background-color,border-color,color] active:scale-[0.97] cursor-pointer"
            title="Save Note Now (Ctrl+S)"
            aria-label="Save Note Now"
          >
            <Save className="w-3 h-3" />
            <span className="hidden sm:inline">Save</span>
          </button>
        </div>
      </div>

      {/* 2. Textarea Code Input & Dual-Pane Live Sanitized Preview */}
      <div className="relative flex-1 min-h-[300px]">
        {showPreview ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-full p-2.5">
            <textarea
              ref={textareaRef}
              value={content}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              data-testid="markdown-editor-textarea"
              aria-label="Markdown editor"
              placeholder="Type or paste Markdown notes here... (Obsidian callouts, wikilinks, code blocks supported)"
              style={{ minHeight }}
              className="w-full h-full p-3.5 bg-surface-sunken text-primary placeholder-muted text-xs sm:text-sm font-mono leading-relaxed resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent selection:bg-callout-info-bg border border-subtle rounded-lg"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
            />
            <div className="rounded-lg border border-subtle bg-surface-sunken p-4 overflow-y-auto max-h-[700px] machined-edge">
              <div className="text-[11px] font-semibold text-accent mb-2.5 pb-1.5 border-b border-subtle flex items-center justify-between">
                <span className="">MARKDOWN PREVIEW</span>
                <span className="text-[11px] text-callout-success-fg flex items-center gap-1">
                  ✓ DOMPurify Neutralized
                </span>
              </div>
              <div
                ref={previewRef}
                data-testid="markdown-split-preview"
                className="prose prose-sm dark:prose-invert max-w-none font-sans text-xs sm:text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            value={content}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            data-testid="markdown-editor-textarea"
            aria-label="Markdown editor"
            placeholder="Type or paste Markdown notes here... (Obsidian callouts, wikilinks, code blocks supported)"
            style={{ minHeight }}
            className="w-full h-full p-4 bg-transparent text-primary placeholder-muted text-xs sm:text-sm font-mono leading-relaxed resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent selection:bg-callout-info-bg"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        )}
      </div>

      {/* 3. Footer Statistics Bar */}
      <div className="flex items-center justify-between px-3 py-1 bg-surface-sunken border-t border-strong text-[11px] text-muted font-mono tabular-nums">
        <div className="flex items-center gap-3">
          <span>{stats.lines} lines</span>
          <span>{stats.words} words</span>
          <span>{stats.chars} chars</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted">
          <span>Ctrl+S Save</span>
          <span>•</span>
          <span>Ctrl+B Bold</span>
          <span>•</span>
          <span>Ctrl+K Wikilink</span>
        </div>
      </div>
    </div>
  );
};
