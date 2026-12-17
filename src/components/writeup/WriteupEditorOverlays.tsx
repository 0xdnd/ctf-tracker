import React from 'react';
import { X } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import {
  NmapPopoverPanel,
  SnippetsPopoverPanel,
} from '../markdown/MarkdownToolPopovers';
import { useToastStore } from '../../store/useToastStore';
import { interpolateCommand } from '../../utils/helpers';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import {
  WRITEUP_TEMPLATES,
  type StructuredFindingInput,
  type WriteupTemplateId,
} from '../../utils/writeupTemplates';
import type { AiBriefMode } from '../../utils/writeupAiBrief';
import type { CheatsheetCommand, GlobalVariables, Machine } from '../../types';
import { WriteupFindingComposer } from './WriteupFindingComposer';
import type { GuidedInsertHandler } from './WriteupGuidedBuilder';
import { CompactIconButton } from '../common/CompactIconButton';

export type ActiveToolbarPopover =
  | 'code-lang'
  | 'callout'
  | 'finding'
  | 'nmap'
  | 'snippets'
  | 'templates'
  | 'ai-brief'
  | null;

const CODE_LANGUAGES = ['bash', 'python', 'powershell', 'http', 'sql', 'json', 'text'] as const;

const CALLOUT_TYPES = [
  { tag: 'NOTE', label: 'Note', hint: 'Tactical observation', tone: 'text-accent' },
  { tag: 'TIP', label: 'Tip', hint: 'Remediation or shortcut', tone: 'text-callout-success-fg' },
  { tag: 'IMPORTANT', label: 'Important', hint: 'Key proof or caveat', tone: 'text-accent' },
  { tag: 'WARNING', label: 'Warning', hint: 'High-risk finding or caution', tone: 'text-callout-warn-fg' },
  { tag: 'DANGER', label: 'Danger', hint: 'Critical impact or exploit risk', tone: 'text-callout-danger-fg' },
] as const;

const AI_BRIEF_MODES: readonly { mode: AiBriefMode; label: string; hint: string }[] = [
  { mode: 'draft', label: 'Draft full report from notes', hint: 'Target info, lab data, notes & draft' },
  { mode: 'polish', label: 'Polish & tighten draft', hint: 'Improve structure while keeping zerobox-img://' },
  { mode: 'findings', label: 'Extract findings table', hint: 'Build Severity / CWE / Remediation matrix' },
];

interface TrappedPopoverShellProps {
  ariaLabel: string;
  className: string;
  onClose: () => void;
  children: React.ReactNode;
}

const TrappedPopoverShell: React.FC<TrappedPopoverShellProps> = ({ ariaLabel, className, onClose, children }) => {
  const trapRef = useFocusTrap<HTMLDivElement>({
    isActive: true,
    onClose,
    autoFocusFirst: true,
  });
  return (
    <div ref={trapRef} role="dialog" aria-modal="true" aria-label={ariaLabel} className={className}>
      {children}
    </div>
  );
};

interface WriteupToolbarPopoverLayerProps {
  activePopover: ActiveToolbarPopover;
  selectedMachine: Machine | undefined;
  cheatsheets: CheatsheetCommand[];
  globalVars: GlobalVariables;
  rawNmapText: string;
  onRawNmapChange: (next: string) => void;
  snippetQuery: string;
  onSnippetQueryChange: (next: string) => void;
  includeSecretsInBrief: boolean;
  onIncludeSecretsChange: (next: boolean) => void;
  onRouteInsert: GuidedInsertHandler;
  onInsertFinding: (values: StructuredFindingInput) => void;
  onSelectTemplate: (templateId: WriteupTemplateId) => void;
  onCopyAiBrief: (mode: AiBriefMode, includeSecrets: boolean) => void;
  onClose: () => void;
}

export const WriteupToolbarPopoverLayer: React.FC<WriteupToolbarPopoverLayerProps> = ({
  activePopover,
  selectedMachine,
  cheatsheets,
  globalVars,
  rawNmapText,
  onRawNmapChange,
  snippetQuery,
  onSnippetQueryChange,
  includeSecretsInBrief,
  onIncludeSecretsChange,
  onRouteInsert,
  onInsertFinding,
  onSelectTemplate,
  onCopyAiBrief,
  onClose,
}) => {
  if (!activePopover) return null;

  if (activePopover === 'code-lang') {
    return (
      <TrappedPopoverShell
        key="code-lang"
        ariaLabel="Choose code block language"
        onClose={onClose}
        className="popover-enter absolute left-2 top-full mt-1 z-50 w-56 max-w-[calc(100vw-1rem)] rounded-xl border border-strong bg-surface-elevated p-2 shadow-2xl space-y-1.5"
      >
        <div className="text-[11px] font-semibold text-muted px-1">Insert code block</div>
        <div className="flex flex-wrap gap-1">
          {CODE_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => {
                onRouteInsert(`\n\`\`\`${lang}\n# ${lang} command\n\`\`\`\n`);
                onClose();
              }}
              className="px-2 py-1 rounded-md border border-subtle bg-surface-card hover:bg-surface-hover hover:border-accent font-mono text-[11px] text-secondary hover:text-primary cursor-pointer"
            >
              {lang}
            </button>
          ))}
        </div>
      </TrappedPopoverShell>
    );
  }

  if (activePopover === 'callout') {
    return (
      <TrappedPopoverShell
        key="callout"
        ariaLabel="Choose callout style"
        onClose={onClose}
        className="popover-enter absolute left-2 top-full mt-1 z-50 w-60 max-w-[calc(100vw-1rem)] rounded-xl border border-strong bg-surface-elevated p-1.5 shadow-2xl space-y-0.5"
      >
        {CALLOUT_TYPES.map((item) => (
          <button
            key={item.tag}
            type="button"
            onClick={() => {
              onRouteInsert(`\n> [!${item.tag}] ${item.label}\n> ${item.hint}\n`);
              onClose();
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-surface-hover transition-colors cursor-pointer flex items-center justify-between gap-2"
          >
            <span className={`text-xs font-semibold ${item.tone}`}>[!{item.tag}]</span>
            <span className="text-[11px] text-muted truncate">{item.hint}</span>
          </button>
        ))}
      </TrappedPopoverShell>
    );
  }

  if (activePopover === 'finding') {
    return (
      <div className="absolute left-2 right-2 sm:left-auto sm:right-2 sm:w-[420px] top-full mt-1 z-50">
        <WriteupFindingComposer
          defaultAsset={selectedMachine?.ip ? `http://${selectedMachine.ip}/endpoint` : '/endpoint'}
          onInsert={onInsertFinding}
          onCancel={onClose}
        />
      </div>
    );
  }

  if (activePopover === 'nmap') {
    return (
      <div className="relative">
        <NmapPopoverPanel
          value={rawNmapText}
          onChange={onRawNmapChange}
          onClose={onClose}
          title="Paste Raw Nmap"
          submitLabel="Convert & Insert"
          closeStyle="icon"
          widthClass="w-72 left-2"
          parseOptions={{ heading: '### Nmap Scan Results', notesHeader: 'Notes', withTacticalHints: false }}
          onSubmit={({ rows, tableMarkdown }) => {
            if (rows.length > 0) {
              onRouteInsert(tableMarkdown);
              onRawNmapChange('');
              onClose();
              useToastStore.getState().addToast({ type: 'success', message: `Inserted ${rows.length} ports into writeup` });
            }
          }}
        />
      </div>
    );
  }

  if (activePopover === 'snippets') {
    return (
      <div className="relative">
        <SnippetsPopoverPanel
          cheatsheets={cheatsheets}
          query={snippetQuery}
          onQueryChange={onSnippetQueryChange}
          onClose={onClose}
          align="right"
          showHeader={false}
          showCategoryBadge={false}
          placeholder={`Search ${cheatsheets.length} commands...`}
          onSelect={(cmd) => {
            const resolved = interpolateCommand(cmd.commandTemplate, {
              ...globalVars,
              targetIp: resolveMachineTargetIp(selectedMachine, globalVars.targetIp),
            });
            onRouteInsert(`\n\`\`\`bash\n# ${cmd.title}\n${resolved}\n\`\`\`\n`);
            onClose();
          }}
        />
      </div>
    );
  }

  if (activePopover === 'templates') {
    return (
      <TrappedPopoverShell
        key="templates"
        ariaLabel="Report templates"
        onClose={onClose}
        className="popover-enter absolute right-2 top-full mt-1 z-50 w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-strong bg-surface-elevated p-2 shadow-2xl whitespace-normal"
      >
        <div className="px-2 py-1 text-[11px] font-semibold text-muted">Choose report structure</div>
        <div className="space-y-1">
          {WRITEUP_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                onClose();
                onSelectTemplate(tpl.id);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-primary">{tpl.label}</div>
              <div className="text-[11px] text-muted">{tpl.description}</div>
            </button>
          ))}
        </div>
      </TrappedPopoverShell>
    );
  }

  return (
    <TrappedPopoverShell
      key="ai-brief"
      ariaLabel="Copy AI Report Brief"
      onClose={onClose}
      className="popover-enter absolute right-2 top-full mt-1 z-50 w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-strong bg-surface-elevated p-2.5 shadow-2xl whitespace-normal space-y-2"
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
              onClose();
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
          onChange={(e) => onIncludeSecretsChange(e.target.checked)}
          className="rounded border-subtle"
        />
        <span>Include flags &amp; vault secrets (redacted by default)</span>
      </label>
    </TrappedPopoverShell>
  );
};

interface WriteupFindBarProps {
  findInputRef: React.RefObject<HTMLInputElement>;
  findQuery: string;
  replaceQuery: string;
  matchCount: number;
  activeMatchIndex: number;
  onFindChange: (next: string) => void;
  onReplaceChange: (next: string) => void;
  onStep: (delta: 1 | -1) => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const WriteupFindBar: React.FC<WriteupFindBarProps> = ({
  findInputRef,
  findQuery,
  replaceQuery,
  matchCount,
  activeMatchIndex,
  onFindChange,
  onReplaceChange,
  onStep,
  onReplaceOne,
  onReplaceAll,
  onClose,
}) => (
  <div
    data-testid="writeup-find-bar"
    className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-subtle bg-surface-sunken/80 text-[11px]"
  >
    <input
      ref={findInputRef}
      type="text"
      value={findQuery}
      onChange={(e) => onFindChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        else if (e.key === 'Enter') {
          e.preventDefault();
          onStep(e.shiftKey ? -1 : 1);
        }
      }}
      placeholder="Find..."
      aria-label="Find text in writeup"
      className="control-input !h-7 !w-36 sm:!w-44 !px-2 !bg-surface-card text-[11px]"
    />
    <span className="font-mono text-muted tabular-nums min-w-[3.2rem] text-center">
      {matchCount > 0 ? `${activeMatchIndex + 1}/${matchCount}` : '0/0'}
    </span>
    <button
      type="button"
      onClick={() => onStep(-1)}
      disabled={matchCount === 0}
      className="px-1.5 py-0.5 [@media(pointer:coarse)]:min-h-11 rounded border border-subtle bg-surface-card text-secondary hover:text-primary disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      Prev
    </button>
    <button
      type="button"
      onClick={() => onStep(1)}
      disabled={matchCount === 0}
      className="px-1.5 py-0.5 [@media(pointer:coarse)]:min-h-11 rounded border border-subtle bg-surface-card text-secondary hover:text-primary disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      Next
    </button>
    <input
      type="text"
      value={replaceQuery}
      onChange={(e) => onReplaceChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      placeholder="Replace..."
      aria-label="Replace text in writeup"
      className="control-input !h-7 !w-32 sm:!w-40 !px-2 !bg-surface-card text-[11px]"
    />
    <button
      type="button"
      onClick={onReplaceOne}
      disabled={matchCount === 0}
      className="px-2 py-0.5 [@media(pointer:coarse)]:min-h-11 rounded border border-subtle bg-surface-card text-secondary hover:text-primary disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      Replace
    </button>
    <button
      type="button"
      onClick={onReplaceAll}
      disabled={matchCount === 0}
      className="px-2 py-0.5 [@media(pointer:coarse)]:min-h-11 rounded border border-subtle bg-surface-card text-secondary hover:text-primary disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      All
    </button>
    <CompactIconButton
      onClick={onClose}
      aria-label="Close find bar"
      className="ml-auto"
    >
      <X className="w-3.5 h-3.5" />
    </CompactIconButton>
  </div>
);
