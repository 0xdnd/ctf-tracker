import React, { useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  BookOpen,
  CheckSquare,
  Code,
  FileText,
  Heading2,
  Heading3,
  Image as ImageIcon,
  KeyRound,
  Radar,
  Sparkles,
  Table,
  Terminal,
} from 'lucide-react';
import { ScrollFade } from '../common/ScrollFade';
import {
  NmapPopoverPanel,
  SnippetsPopoverPanel,
  useToolbarPopoverDismiss,
} from '../markdown/MarkdownToolPopovers';
import { useToastStore } from '../../store/useToastStore';
import { interpolateCommand } from '../../utils/helpers';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import { FINDING_BLOCK_SNIPPET, WRITEUP_TEMPLATES, type WriteupTemplateId } from '../../utils/writeupTemplates';
import type { AiBriefMode } from '../../utils/writeupAiBrief';
import type { CheatsheetCommand, GlobalVariables, Machine } from '../../types';

const WRITEUP_QUICK_TOOLS = [
  { id: 'h2', snippet: '\n## Section Heading\n', title: 'Insert H2 Heading', Icon: Heading2 },
  { id: 'h3', snippet: '\n### Subheading\n', title: 'Insert H3 Heading', Icon: Heading3 },
  { id: 'bold', wrap: ['**', '**', 'bold'] as const, title: 'Bold (Ctrl+B)', Icon: Bold },
  { id: 'inline-code', wrap: ['`', '`', 'code'] as const, title: 'Inline Code (Ctrl+E)', Icon: Code },
  { id: 'bash', snippet: '\n```bash\n# Command\n```\n', title: 'Insert Bash Code Block', Icon: Terminal, iconClass: 'text-accent', desktopLabel: 'Bash' },
  { id: 'table', snippet: '\n| Port | Service | Version | Notes |\n| :--- | :--- | :--- | :--- |\n| 80/tcp | http | Apache | Enumerate |\n', title: 'Insert Markdown Table', Icon: Table },
  { id: 'todo', snippet: '\n- [ ] Task item\n', title: 'Insert Checklist', Icon: CheckSquare },
  { id: 'callout', snippet: '\n> [!NOTE] Tactical Observation\n> Detail critical finding here\n', title: 'Insert Obsidian Callout', Icon: AlertTriangle, iconClass: 'text-callout-warn-fg', desktopLabel: 'Callout' },
  { id: 'finding', snippet: FINDING_BLOCK_SNIPPET, title: 'Insert Structured Finding Block', Icon: FileText, iconClass: 'text-callout-danger-fg', desktopLabel: 'Finding' },
] as const;

const AI_BRIEF_MODES: readonly { mode: AiBriefMode; label: string; hint: string }[] = [
  { mode: 'draft', label: 'Draft full report from notes', hint: 'Target info, lab data, notes & draft' },
  { mode: 'polish', label: 'Polish & tighten draft', hint: 'Improve structure while keeping zerobox-img://' },
  { mode: 'findings', label: 'Extract findings table', hint: 'Build Severity / CWE / Remediation matrix' },
];

const MINI_TOOL_BTN =
  'inline-flex min-h-6 min-w-6 items-center justify-center gap-1 px-1 py-1 rounded hover:bg-surface-hover text-secondary hover:text-primary text-[11px] font-medium transition-colors cursor-pointer active:scale-[0.97]';

const ACTION_TOOL_BTN =
  'inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer';

interface WriteupEditorPaneProps {
  editorRef: React.RefObject<HTMLTextAreaElement>;
  editorContent: string;
  telemetry: { chars: number; words: number; lines: number };
  saveStatus: 'saved' | 'saving';
  cheatsheets: CheatsheetCommand[];
  globalVars: GlobalVariables;
  selectedMachine: Machine | undefined;
  onEditorChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onBlur: () => void;
  onSaveNow: () => void;
  onInsertAtCursor: (snippet: string) => void;
  onWrapSelection: (before: string, after: string, fallbackText: string) => void;
  onImageFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDropImageFile: (file: File) => void;
  onPullFieldLog: () => void;
  onInsertVaultLoot: () => void;
  onSelectTemplate: (templateId: WriteupTemplateId) => void;
  onCopyAiBrief: (mode: AiBriefMode, includeSecrets: boolean) => void;
}

type ActivePopover = 'nmap' | 'snippets' | 'templates' | 'ai-brief' | null;

export const WriteupEditorPane: React.FC<WriteupEditorPaneProps> = ({
  editorRef,
  editorContent,
  telemetry,
  saveStatus,
  cheatsheets,
  globalVars,
  selectedMachine,
  onEditorChange,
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
  onCopyAiBrief,
}) => {
  const [activeToolbarPopover, setActiveToolbarPopover] = useState<ActivePopover>(null);
  const [rawNmapText, setRawNmapText] = useState('');
  const [snippetQuery, setSnippetQuery] = useState('');
  const [includeSecretsInBrief, setIncludeSecretsInBrief] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeToolbarPopover = useCallback(() => setActiveToolbarPopover(null), []);
  useToolbarPopoverDismiss(toolbarRef, activeToolbarPopover !== null, closeToolbarPopover);

  const togglePopover = (name: Exclude<ActivePopover, null>) =>
    setActiveToolbarPopover((prev) => (prev === name ? null : name));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'b') {
      e.preventDefault();
      onWrapSelection('**', '**', 'bold');
    } else if (key === 'e') {
      e.preventDefault();
      onWrapSelection('`', '`', 'code');
    } else if (key === 'k') {
      e.preventDefault();
      onWrapSelection('[', '](https://)', 'link text');
    } else if (key === 's') {
      e.preventDefault();
      onSaveNow();
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLTextAreaElement>) => {
    if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) {
      e.preventDefault();
      setIsDragOver(true);
    }
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = (e: React.DragEvent<HTMLTextAreaElement>) => {
    setIsDragOver(false);
    const file = Array.from(e.dataTransfer?.files ?? []).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    onDropImageFile(file);
  };

  return (
    <div
      data-tour="writeup-editor"
      className="flex flex-col rounded-xl border border-subtle bg-surface-card machined-edge-subtle overflow-hidden"
      style={{ contain: 'content' }}
    >
      <div className="flex items-center justify-between border-b border-subtle px-4 py-2 bg-surface-sunken text-xs">
        <span className="font-semibold text-primary flex items-center gap-2">
          <Code className="w-4 h-4 text-accent" /> Markdown
          <span
            data-testid="writeup-save-status"
            className="text-[11px] font-normal text-muted"
          >
            · {saveStatus === 'saving' ? 'Saving…' : 'Saved'}
          </span>
        </span>
        <span className="text-[11px] text-muted font-mono tabular-nums">
          {telemetry.chars} chars · {telemetry.words} words · {telemetry.lines} lines
        </span>
      </div>

      {/* Tactical Writeup Authoring Toolbar */}
      <div ref={toolbarRef} className="relative">
        <ScrollFade
          data-testid="writeup-editor-toolbar"
          className="flex flex-nowrap items-center gap-0.5 px-2 py-1 bg-surface-sunken/70 border-b border-subtle text-[11px] md:flex-wrap md:overflow-visible [&>*]:flex-shrink-0 [&>*]:whitespace-nowrap"
        >
          {WRITEUP_QUICK_TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() =>
                'wrap' in tool
                  ? onWrapSelection(tool.wrap[0], tool.wrap[1], tool.wrap[2])
                  : onInsertAtCursor(tool.snippet)
              }
              className={MINI_TOOL_BTN}
              title={tool.title}
              aria-label={tool.title}
            >
              <tool.Icon className={`w-3.5 h-3.5 ${'iconClass' in tool ? tool.iconClass : ''}`} aria-hidden="true" />
              {'desktopLabel' in tool && <span className="hidden 2xl:inline">{tool.desktopLabel}</span>}
            </button>
          ))}

          <div className="w-px h-3.5 bg-subtle mx-1" />

          <input
            ref={fileInputRef}
            type="file"
            aria-label="Choose image file to insert"
            accept="image/*"
            onChange={onImageFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="upload-screenshot-btn"
            className={ACTION_TOOL_BTN}
            title="Upload, paste (Ctrl+V), or drag-and-drop screenshot"
          >
            <ImageIcon className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>Image</span>
          </button>

          <button
            type="button"
            onClick={onPullFieldLog}
            data-testid="pull-field-log-btn"
            className={ACTION_TOOL_BTN}
            title="Import Field Log note & Quick Notes for this target"
          >
            <BookOpen className="w-3 h-3 text-accent" aria-hidden="true" />
            <span>Field Log</span>
          </button>

          <button
            type="button"
            onClick={onInsertVaultLoot}
            data-testid="insert-vault-loot-btn"
            className={ACTION_TOOL_BTN}
            title="Insert captured credentials from Vault as a Markdown table"
          >
            <KeyRound className="w-3 h-3 text-callout-warn-fg" aria-hidden="true" />
            <span>Loot</span>
          </button>

          <div className="md:relative">
            <button
              type="button"
              onClick={() => togglePopover('nmap')}
              aria-expanded={activeToolbarPopover === 'nmap'}
              data-testid="writeup-nmap-btn"
              className={ACTION_TOOL_BTN}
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
                    onInsertAtCursor(tableMarkdown);
                    setRawNmapText('');
                    closeToolbarPopover();
                    useToastStore.getState().addToast({ type: 'success', message: `Inserted ${rows.length} ports into writeup` });
                  }
                }}
              />
            )}
          </div>

          <div className="md:relative">
            <button
              type="button"
              onClick={() => togglePopover('snippets')}
              aria-expanded={activeToolbarPopover === 'snippets'}
              data-testid="writeup-snippets-btn"
              className={ACTION_TOOL_BTN}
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
                  onInsertAtCursor(`\n\`\`\`bash\n# ${cmd.title}\n${resolved}\n\`\`\`\n`);
                  closeToolbarPopover();
                }}
              />
            )}
          </div>

          <div className="md:relative">
            <button
              type="button"
              onClick={() => togglePopover('templates')}
              aria-expanded={activeToolbarPopover === 'templates'}
              data-testid="writeup-template-btn"
              className={ACTION_TOOL_BTN}
              title="Switch report template (CTF, OSCP/CPTS Exam, Client Pentest)"
            >
              <FileText className="w-3 h-3 text-accent" aria-hidden="true" />
              <span>Template</span>
            </button>
            {activeToolbarPopover === 'templates' && (
              <div
                role="dialog"
                aria-label="Report templates"
                className="absolute right-0 top-full mt-1.5 z-50 w-64 rounded-xl border border-subtle bg-surface-elevated p-2 shadow-xl whitespace-normal"
              >
                <div className="px-2 py-1 text-[11px] font-semibold text-muted">Choose report structure</div>
                <div className="space-y-1">
                  {WRITEUP_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        closeToolbarPopover();
                        onSelectTemplate(tpl.id);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-primary">{tpl.label}</div>
                      <div className="text-[11px] text-muted">{tpl.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="md:relative">
            <button
              type="button"
              onClick={() => togglePopover('ai-brief')}
              aria-expanded={activeToolbarPopover === 'ai-brief'}
              data-testid="writeup-ai-brief-btn"
              className={ACTION_TOOL_BTN}
              title="Copy offline prompt + context bundle for ChatGPT, Claude, or local Ollama"
            >
              <Sparkles className="w-3 h-3 text-accent" aria-hidden="true" />
              <span>AI Brief</span>
            </button>
            {activeToolbarPopover === 'ai-brief' && (
              <div
                role="dialog"
                aria-label="Copy AI Report Brief"
                className="absolute right-0 top-full mt-1.5 z-50 w-72 rounded-xl border border-subtle bg-surface-elevated p-2.5 shadow-xl whitespace-normal space-y-2"
              >
                <div>
                  <div className="text-xs font-semibold text-primary">Offline AI Report Brief</div>
                  <p className="text-[11px] text-muted mt-0.5">
                    Copies structured target data + prompt to paste into any AI. Preserves screenshots.
                  </p>
                </div>
                <div className="space-y-1">
                  {AI_BRIEF_MODES.map((item) => (
                    <button
                      key={item.mode}
                      type="button"
                      data-testid={`ai-brief-${item.mode}`}
                      onClick={() => {
                        onCopyAiBrief(item.mode, includeSecretsInBrief);
                        closeToolbarPopover();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg border border-subtle bg-surface-card hover:bg-surface-hover hover:border-strong transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-primary">{item.label}</div>
                      <div className="text-[11px] text-muted">{item.hint}</div>
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 pt-1 border-t border-subtle text-[11px] text-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSecretsInBrief}
                    onChange={(e) => setIncludeSecretsInBrief(e.target.checked)}
                    className="rounded border-subtle"
                  />
                  <span>Include flags &amp; vault secrets (redacted by default)</span>
                </label>
              </div>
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
        onChange={onEditorChange}
        onKeyDown={handleKeyDown}
        onPaste={onPaste}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onBlur={onBlur}
        placeholder="Write your penetration testing report, drop screenshots here, or copy an AI Brief..."
        className={`flex-1 w-full min-h-[320px] p-4 bg-transparent text-primary font-mono text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 resize-none leading-relaxed overflow-y-auto ${
          isDragOver ? 'ring-2 ring-inset ring-accent bg-accent-muted/30' : ''
        }`}
        spellCheck={false}
      />
    </div>
  );
};
