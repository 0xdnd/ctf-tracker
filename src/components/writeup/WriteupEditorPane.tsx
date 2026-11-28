import React, { useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  BookOpen,
  CheckSquare,
  Code,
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
import type { CheatsheetCommand, GlobalVariables, Machine } from '../../types';

const WRITEUP_QUICK_TOOLS = [
  { id: 'h2', snippet: '\n## Section Heading\n', title: 'Insert H2 Heading', Icon: Heading2 },
  { id: 'h3', snippet: '\n### Subheading\n', title: 'Insert H3 Heading', Icon: Heading3 },
  { id: 'bold', snippet: '**bold**', title: 'Bold', Icon: Bold },
  { id: 'bash', snippet: '\n```bash\n# Command\n```\n', title: 'Insert Bash Code Block', Icon: Terminal, iconClass: 'text-accent', desktopLabel: 'Bash' },
  { id: 'table', snippet: '\n| Port | Service | Version | Notes |\n| :--- | :--- | :--- | :--- |\n| 80/tcp | http | Apache | Enumerate |\n', title: 'Insert Markdown Table', Icon: Table },
  { id: 'todo', snippet: '\n- [ ] Task item\n', title: 'Insert Checklist', Icon: CheckSquare },
  { id: 'callout', snippet: '\n> [!NOTE] Tactical Observation\n> Detail critical finding here\n', title: 'Insert Obsidian Callout', Icon: AlertTriangle, iconClass: 'text-callout-warn-fg', desktopLabel: 'Callout' },
] as const;

const MINI_TOOL_BTN =
  'inline-flex min-h-6 min-w-6 items-center justify-center gap-1 px-1 py-1 rounded hover:bg-surface-hover text-secondary hover:text-primary text-[11px] font-medium transition-colors cursor-pointer active:scale-[0.97]';

const ACTION_TOOL_BTN =
  'inline-flex items-center gap-1 px-1.5 py-0.5 min-h-6 rounded border border-subtle bg-surface-card text-secondary hover:text-primary hover:bg-surface-hover text-[11px] font-semibold cursor-pointer';

interface WriteupEditorPaneProps {
  editorRef: React.RefObject<HTMLTextAreaElement>;
  editorContent: string;
  telemetry: { chars: number; words: number; lines: number };
  cheatsheets: CheatsheetCommand[];
  globalVars: GlobalVariables;
  selectedMachine: Machine | undefined;
  onEditorChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onPaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onBlur: () => void;
  onInsertAtCursor: (snippet: string) => void;
  onImageFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onPullFieldLog: () => void;
  onInsertVaultLoot: () => void;
}

export const WriteupEditorPane: React.FC<WriteupEditorPaneProps> = ({
  editorRef,
  editorContent,
  telemetry,
  cheatsheets,
  globalVars,
  selectedMachine,
  onEditorChange,
  onPaste,
  onBlur,
  onInsertAtCursor,
  onImageFileUpload,
  onPullFieldLog,
  onInsertVaultLoot,
}) => {
  const [activeToolbarPopover, setActiveToolbarPopover] = useState<'nmap' | 'snippets' | null>(null);
  const [rawNmapText, setRawNmapText] = useState('');
  const [snippetQuery, setSnippetQuery] = useState('');
  const toolbarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeToolbarPopover = useCallback(() => setActiveToolbarPopover(null), []);
  useToolbarPopoverDismiss(toolbarRef, activeToolbarPopover !== null, closeToolbarPopover);

  return (
    <div
      data-tour="writeup-editor"
      className="flex flex-col rounded-xl border border-subtle bg-surface-card machined-edge-subtle overflow-hidden"
      style={{ contain: 'content' }}
    >
      <div className="flex items-center justify-between border-b border-subtle px-4 py-2 bg-surface-sunken text-xs">
        <span className="font-semibold text-primary flex items-center gap-2">
          <Code className="w-4 h-4 text-accent" /> Markdown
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
              onClick={() => onInsertAtCursor(tool.snippet)}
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
            title="Upload & compress screenshot (or Ctrl+V paste in editor)"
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
              onClick={() => setActiveToolbarPopover((p) => (p === 'nmap' ? null : 'nmap'))}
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
              onClick={() => setActiveToolbarPopover((p) => (p === 'snippets' ? null : 'snippets'))}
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
        </ScrollFade>
      </div>

      <textarea
        ref={editorRef}
        id="writeup-markdown-editor"
        name="writeup-markdown-editor"
        aria-label="Markdown report editor"
        value={editorContent}
        onChange={onEditorChange}
        onPaste={onPaste}
        onBlur={onBlur}
        placeholder="Write your penetration testing report or paste notes here..."
        className="flex-1 w-full min-h-[320px] p-4 bg-transparent text-primary font-mono text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 resize-none leading-relaxed overflow-y-auto"
        spellCheck={false}
      />
    </div>
  );
};
