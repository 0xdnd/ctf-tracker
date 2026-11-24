import React, { useState, useCallback, useMemo, useEffect, useId, Suspense, lazy } from 'react';
import { INLINE_TAG_RE } from '../../utils/noteIndex';
import {
  Check,
  Copy,
  Terminal,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Lightbulb,
  Flame,
  ShieldAlert,
  Quote,
  HelpCircle,
  Info,
  CheckCircle2,
  Link as LinkIcon,
  Search,
  FolderGit2,
  ImageOff,
} from 'lucide-react';
import { resolveWikilink, ObsidianCallout } from '../../utils/obsidianManualUtils';
import { interpolateCommand, playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { useEffectiveGlobalVars } from '../../hooks/useActiveTargetIp';
import { isPlaceholderIp } from '../../utils/ipInput';
import { sanitizeSvg } from '../../utils/securityUtils';
import { GlobalVariables } from '../../types';
import { OpenNoteOptions } from '../../types/workspace';
import { slugifyHeading } from '../../utils/workspaceLinkInterceptor';
import { getHeadingLineMatching } from '../../utils/noteMeta';
import { renderPlaceholderChips } from '../common/PlaceholderChip';
import { Skeleton } from '../common/Skeleton';

const MermaidDiagram = lazy(() => import('./MermaidDiagram'));

export type ObsidianFontSize = 'sm' | 'base' | 'lg' | 'xl';

export function getObsidianSizeClasses(fontSize: ObsidianFontSize) {
  switch (fontSize) {
    case 'sm':
      return {
        body: 'text-sm',
        callout: 'text-sm',
        table: 'text-xs sm:text-sm',
        h1: 'text-xl sm:text-2xl',
        h2: 'text-base sm:text-lg',
        h3: 'text-sm sm:text-base',
        code: 'text-xs sm:text-sm',
        bannerTitle: 'text-xl sm:text-2xl',
      };
    case 'lg':
      return {
        body: 'text-lg',
        callout: 'text-lg',
        table: 'text-base sm:text-lg',
        h1: 'text-3xl sm:text-4xl',
        h2: 'text-xl sm:text-2xl',
        h3: 'text-lg',
        code: 'text-base',
        bannerTitle: 'text-3xl sm:text-4xl',
      };
    case 'xl':
      return {
        body: 'text-xl',
        callout: 'text-xl',
        table: 'text-lg sm:text-xl',
        h1: 'text-4xl sm:text-5xl',
        h2: 'text-2xl sm:text-3xl',
        h3: 'text-xl',
        code: 'text-lg',
        bannerTitle: 'text-4xl sm:text-5xl',
      };
    case 'base':
    default:
      return {
        body: 'text-base',
        callout: 'text-base',
        table: 'text-sm sm:text-base',
        h1: 'text-2xl sm:text-3xl',
        h2: 'text-lg sm:text-xl',
        h3: 'text-base',
        code: 'text-sm sm:text-base',
        bannerTitle: 'text-2xl sm:text-3xl',
      };
  }
}

export interface ObsidianMarkdownBodyProps {
  /** Raw Obsidian-flavoured markdown. */
  content: string;
  globalVars: GlobalVariables;
  soundEnabled: boolean;
  fontSize?: ObsidianFontSize;
  onNavigateToNote?: (noteId: string) => void;
  onOpenNote?: (noteId: string, options?: OpenNoteOptions) => void;
  onOpenNotePicker?: (query?: string) => void;
  /**
   * Pin `{TARGET}` to this IP (machine-scoped notes). Without it the engaged
   * target's IP wins over the global RHOST.
   */
  targetIp?: string;
  onToggleCheckbox?: (lineIndex: number, newChecked: boolean) => void;
  /** When set, inline `#tag` text in paragraphs, lists and tables renders as a button. */
  onTagClick?: (tag: string) => void;
  /**
   * Titles of the note. The first `# ` line outside fences whose text matches one of them is not
   * rendered (the page already shows the title). Line indices are unchanged, so checkbox toggles
   * still address the right source line.
   */
  hideTitleHeading?: readonly string[];
  /** Resolved object URLs for `![alt](zerobox-img://<id>)` screenshots (Writeup Studio). */
  imageUrls?: ReadonlyMap<string, string | null>;
}

const ZEROBOX_IMG_LINE_RE = /^!\[([^\]]*)\]\(zerobox-img:\/\/([A-Za-z0-9_-]+)\)\s*$/;
const INLINE_EMPH_LINK_RE = /(\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|(?<!\*)\*[^*\n]+\*(?!\*))/g;

/**
 * Obsidian markdown renderer shared by the notes workspace and machine quick
 * notes: callouts, tables, checklists, wikilinks, inline code and fenced code
 * blocks (with Copy of the resolved command and placeholder chips).
 */
export const ObsidianMarkdownBody: React.FC<ObsidianMarkdownBodyProps> = ({
  content,
  globalVars,
  soundEnabled,
  fontSize = 'base',
  onNavigateToNote,
  onOpenNote,
  onOpenNotePicker,
  targetIp,
  onToggleCheckbox,
  onTagClick,
  hideTitleHeading,
  imageUrls,
}) => {
  const [openCallouts, setOpenCallouts] = useState<Record<number, boolean>>({});
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Text selected inside one of this body's code blocks; the block's Copy button copies it instead.
  const [codeSelection, setCodeSelection] = useState<{ block: string; text: string } | null>(null);
  const blockPrefix = useId();

  useEffect(() => {
    const blockOf = (node: Node | null) =>
      (node && (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement))
        ?.closest('[data-code-block]')
        ?.getAttribute('data-code-block');
    const onSelectionChange = () => {
      const sel = window.getSelection();
      let next: { block: string; text: string } | null = null;
      if (sel && !sel.isCollapsed) {
        const block = blockOf(sel.anchorNode);
        const text = sel.toString();
        if (block?.startsWith(blockPrefix) && block === blockOf(sel.focusNode) && text.trim()) next = { block, text };
      }
      setCodeSelection((prev) => (prev?.block === next?.block && prev?.text === next?.text ? prev : next));
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [blockPrefix]);

  // Engaged target's IP wins over the global RHOST unless a per-machine caller explicitly scopes `targetIp`.
  const engagedVars = useEffectiveGlobalVars(globalVars);
  const effectiveVars = useMemo(() => {
    if (targetIp !== undefined) {
      const clean = isPlaceholderIp(targetIp) ? '' : targetIp.trim();
      return clean === globalVars.targetIp ? globalVars : { ...globalVars, targetIp: clean };
    }
    return engagedVars;
  }, [targetIp, globalVars, engagedVars]);
  const sizeClasses = getObsidianSizeClasses(fontSize);

  const handleCopyText = useCallback((id: string, text: string) => {
    safeCopyToClipboard(text);
    setCopiedId(id);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedId(null), 2000);
  }, [soundEnabled]);

  const toggleCallout = useCallback((idx: number) => {
    setOpenCallouts((prev) => ({
      ...prev,
      [idx]: prev[idx] !== undefined ? !prev[idx] : false, // Default is usually open, toggle flips
    }));
    if (soundEnabled) playCyberSound('click');
  }, [soundEnabled]);

  const toggleChecklist = useCallback((idx: number, currentChecked: boolean) => {
    const nextState = !currentChecked;
    setCheckedItems((prev) => ({
      ...prev,
      [idx]: nextState,
    }));
    if (onToggleCheckbox) {
      onToggleCheckbox(idx, nextState);
    }
    if (soundEnabled) playCyberSound('click');
  }, [onToggleCheckbox, soundEnabled]);

  // Inline `code` spans render as <code> with placeholder chips; the rest
  // of the line goes through the wikilink renderer.
  const renderWithWikilinks = (text: string, tags = true): React.ReactNode => {
    if (!text.includes('`')) return renderWikilinks(text, tags);
    const chunks = text.split('`');
    // An unmatched trailing backtick stays literal text.
    if (chunks.length % 2 === 0) chunks[chunks.length - 2] += '`' + chunks.pop();
    return chunks.map((chunk, idx) =>
      idx % 2 === 1 && chunk ? (
        <code
          key={`code-${idx}`}
          className="rounded border border-subtle bg-surface-sunken px-1 py-px font-mono tabular-nums text-[0.9em] text-primary"
        >
          {renderPlaceholderChips(chunk, effectiveVars)}
        </code>
      ) : (
        <React.Fragment key={`txt-${idx}`}>{renderWikilinks(idx % 2 === 1 ? '``' : chunk, tags, idx === 0)}</React.Fragment>
      )
    );
  };

  // Inline wikilink renderer with zero-popup navigation
  // Plain text between wikilinks: `#tag` becomes a button when onTagClick is set.
  const renderTextWithTags = (text: string, tags: boolean, keyBase: number, atStart: boolean): React.ReactNode => {
    if (!tags || !onTagClick || !text.includes('#')) return text;
    const out: React.ReactNode[] = [];
    let last = 0;
    // Fresh regex: the shared INLINE_TAG_RE is global and carries lastIndex state.
    for (const m of text.matchAll(new RegExp(INLINE_TAG_RE.source, INLINE_TAG_RE.flags))) {
      // `^` only counts at the real start of the text chunk, never right after a wikilink or code span.
      if (m[0].startsWith('#') && !(atStart && m.index === 0)) continue;
      const tagStart = (m.index ?? 0) + m[0].length - m[1].length - 1;
      if (tagStart > last) out.push(text.slice(last, tagStart));
      const written = m[1];
      out.push(
        <button
          key={`tag-${keyBase}-${tagStart}`}
          type="button"
          onClick={() => onTagClick(written.toLowerCase())}
          className="inline-flex min-h-6 items-center align-middle text-[0.85em] px-1.5 rounded bg-accent-muted border border-accent/40 text-accent cursor-pointer hover:bg-accent/20 transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          #{written}
        </button>
      );
      last = tagStart + 1 + written.length;
    }
    if (out.length === 0) return text;
    if (last < text.length) out.push(text.slice(last));
    return out;
  };

  const renderRichSegment = (text: string, tags: boolean, keyBase: number, atStart: boolean): React.ReactNode => {
    if (!text.includes('*') && !text.includes('_') && !text.includes('[')) {
      return renderTextWithTags(text, tags, keyBase, atStart);
    }
    const tokens = text.split(INLINE_EMPH_LINK_RE);
    if (tokens.length === 1) return renderTextWithTags(text, tags, keyBase, atStart);
    return tokens.map((tok, idx) => {
      if (!tok) return null;
      const k = `${keyBase}-${idx}`;
      if ((tok.startsWith('**') && tok.endsWith('**')) || (tok.startsWith('__') && tok.endsWith('__'))) {
        return <strong key={`b-${k}`} className="font-semibold text-primary">{tok.slice(2, -2)}</strong>;
      }
      const linkMatch = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        return (
          <a
            key={`a-${k}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent hover:underline font-medium"
          >
            {linkMatch[1]}
          </a>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length >= 3) {
        return <em key={`i-${k}`} className="italic text-secondary">{tok.slice(1, -1)}</em>;
      }
      return <React.Fragment key={`t-${k}`}>{renderTextWithTags(tok, tags, keyBase + idx * 100, atStart && idx === 0)}</React.Fragment>;
    });
  };

  const renderWikilinks = (text: string, tags = true, chunkStart = true) => {
    const parts: React.ReactNode[] = [];
    const wikiRegex = /\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = wikiRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(renderRichSegment(text.slice(lastIndex, match.index), tags, lastIndex, chunkStart && lastIndex === 0));
      }

      const targetRaw = match[1].trim();
      const anchor = match[2] ? match[2].trim() : undefined;
      const alias = match[3] ? match[3].trim() : undefined;
      const res = resolveWikilink(targetRaw);
      const displayText = alias || (anchor ? `${res.label} › ${anchor}` : res.label);

      if (res.exists && res.targetNoteId) {
        const targetId = res.targetNoteId;
        parts.push(
          <a
            key={match.index}
            href={`#note-${targetId}${anchor ? '#' + slugifyHeading(anchor) : ''}`}
            data-wikilink={targetId}
            data-anchor={anchor ? slugifyHeading(anchor) : undefined}
            onClick={(e) => {
              e.preventDefault();
              if (onOpenNote) {
                onOpenNote(targetId, {
                  background: e.ctrlKey || e.metaKey || e.button === 1,
                  anchor: anchor ? slugifyHeading(anchor) : undefined,
                });
              } else {
                onNavigateToNote?.(targetId);
              }
            }}
            className="inline-flex items-center gap-1 font-semibold text-accent rounded-sm underline underline-offset-2 decoration-accent/50 hover:decoration-accent transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            title={`Open note: ${res.label}${anchor ? ' #' + anchor : ''}`}
          >
            <LinkIcon className="w-3 h-3 text-accent/70 inline flex-shrink-0" />
            <span>{displayText}</span>
          </a>
        );
      } else {
        parts.push(
          <a
            key={match.index}
            href={`#search-${encodeURIComponent(targetRaw)}`}
            data-wikilink={targetRaw}
            onClick={(e) => {
              e.preventDefault();
              if (onOpenNotePicker) {
                onOpenNotePicker(targetRaw);
              } else if (onNavigateToNote) {
                onNavigateToNote(targetRaw);
              }
            }}
            className="inline-flex items-center gap-1 font-medium text-accent rounded-sm underline underline-offset-2 decoration-accent/40 hover:decoration-accent transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            title={`Search notes for: ${targetRaw}`}
          >
            <Search className="w-2.5 h-2.5 opacity-70 inline flex-shrink-0 text-accent" />
            <span>{displayText}</span>
          </a>
        );
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parts.push(renderRichSegment(text.slice(lastIndex), tags, lastIndex, chunkStart && lastIndex === 0));
    }

    return parts.length > 0 ? parts : text;
  };

  // Render stylized Obsidian callouts
  const renderCallout = (callout: ObsidianCallout, idx: number) => {
    const isOpen = openCallouts[idx] !== undefined 
      ? openCallouts[idx] 
      : !callout.isFoldedByDefault;

    let icon = <Info className="w-4 h-4 text-muted" />;
    let variant = 'callout-info';
    let borderColor = 'border-subtle';
    let bgColor = 'bg-surface-sunken';
    let titleColor = 'text-secondary';

    const VARIANTS = {
      info: { variant: 'callout-info', border: 'border-subtle', bg: 'bg-surface-sunken', fg: 'text-secondary' },
      tip: { variant: 'callout-tip', border: 'border-subtle', bg: 'bg-surface-sunken', fg: 'text-secondary' },
      warn: { variant: 'callout-warn', border: 'border-callout-warn-border', bg: 'bg-callout-warn-bg', fg: 'text-callout-warn-fg' },
      danger: { variant: 'callout-danger', border: 'border-callout-danger-border', bg: 'bg-callout-danger-bg', fg: 'text-callout-danger-fg' },
      success: { variant: 'callout-success', border: 'border-callout-success-border', bg: 'bg-callout-success-bg', fg: 'text-callout-success-fg' },
    } as const;
    const setVariant = (v: keyof typeof VARIANTS) => {
      variant = VARIANTS[v].variant;
      borderColor = VARIANTS[v].border;
      bgColor = VARIANTS[v].bg;
      titleColor = VARIANTS[v].fg;
    };

    switch (callout.type) {
      case 'tip':
        icon = <Lightbulb className="w-4 h-4 text-muted" />;
        setVariant('tip');
        break;
      case 'warning':
        icon = <AlertTriangle className="w-4 h-4 text-callout-warn-fg" />;
        setVariant('warn');
        break;
      case 'danger':
        icon = <Flame className="w-4 h-4 text-callout-danger-fg" />;
        setVariant('danger');
        break;
      case 'important':
        icon = <ShieldAlert className="w-4 h-4 text-callout-warn-fg" />;
        setVariant('warn');
        break;
      case 'cite':
        icon = <Quote className="w-4 h-4 text-secondary" />;
        variant = 'callout-cite';
        borderColor = 'border-strong';
        bgColor = 'bg-surface-sunken';
        titleColor = 'text-secondary';
        break;
      case 'question':
        icon = <HelpCircle className="w-4 h-4 text-muted" />;
        setVariant('info');
        break;
      case 'success':
        icon = <CheckCircle2 className="w-4 h-4 text-callout-success-fg" />;
        setVariant('success');
        break;
    }

    const isRtl = /[\u0590-\u05FF]/.test(callout.title + ' ' + callout.content);

    return (
      <div
        key={`callout-${idx}`}
        className={`my-3 rounded-lg border border-l-2 ${variant} ${borderColor} ${bgColor} overflow-hidden`}
      >
        <div
          role={callout.isFoldable ? 'button' : 'presentation'}
          tabIndex={callout.isFoldable ? 0 : undefined}
          aria-expanded={callout.isFoldable ? isOpen : undefined}
          onKeyDown={(e) => {
            if (callout.isFoldable && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              toggleCallout(idx);
            }
          }}
          onClick={() => callout.isFoldable && toggleCallout(idx)}
          className={`flex items-center justify-between px-3.5 py-2 select-none ${
            callout.isFoldable ? 'cursor-pointer hover:bg-surface-hover' : ''
          }`}
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          <div className={`flex items-center gap-2 font-semibold ${fontSize === 'xl' || fontSize === 'lg' ? 'text-sm' : 'text-xs'}`}>
            {icon}
            <span className={titleColor}>{callout.title}</span>
          </div>
          {callout.isFoldable && (
            <div className="text-muted">
              {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </div>
          )}
        </div>

        {isOpen && (
          <div
            className={`px-4 py-3 pt-1 ${sizeClasses.callout || sizeClasses.body} font-sans leading-relaxed text-secondary border-t border-subtle`}
            dir={isRtl ? 'rtl' : 'ltr'}
          >
            {renderFormattedMarkdown(callout.content)}
          </div>
        )}
      </div>
    );
  };

  // Render markdown line-by-line with code blocks, tables, lists, and anchors
  const renderFormattedMarkdown = (raw: string) => {
    if (!raw) return null;
    const lines = raw.split('\n');
    const elements: React.ReactNode[] = [];
    // Only the top-level body hides the title; callout content is rendered through this same function.
    const hiddenTitleLine =
      hideTitleHeading && hideTitleHeading.length > 0 && raw === content
        ? getHeadingLineMatching(raw, hideTitleHeading)
        : -1;

    let inCodeBlock = false;
    let codeLanguage = '';
    let codeBuffer: string[] = [];

    let inTable = false;
    let tableBuffer: string[] = [];
    let bulletBuffer: React.ReactElement[] = [];
    let orderedBuffer: React.ReactElement[] = [];

    const flushLists = (idx: number) => {
      if (bulletBuffer.length > 0) {
        elements.push(
          <ul key={`ul-${idx}`} className={`my-2 ml-5 list-disc space-y-1 ${sizeClasses.body} text-secondary font-sans`}>
            {bulletBuffer}
          </ul>
        );
        bulletBuffer = [];
      }
      if (orderedBuffer.length > 0) {
        elements.push(
          <ol key={`ol-${idx}`} className={`my-2 ml-5 list-decimal space-y-1 ${sizeClasses.body} text-secondary font-sans`}>
            {orderedBuffer}
          </ol>
        );
        orderedBuffer = [];
      }
    };

    const flushCodeBlock = (idx: number) => {
      if (codeBuffer.length === 0) return;
      const rawCode = codeBuffer.join('\n');
      const interpCode = interpolateCommand(rawCode, effectiveVars);
      const isCopied = copiedId === `code-${idx}`;
      const isMermaid = codeLanguage.toLowerCase() === 'mermaid';
      const blockKey = `${blockPrefix}code-${idx}`;
      const selectedText = codeSelection?.block === blockKey ? codeSelection.text : null;
      const codeBody = (
        <pre
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard-focusable scroll container
          tabIndex={0}
          data-code-block={blockKey}
          className={`p-3.5 ${sizeClasses.code} font-mono tabular-nums text-on-inverse overflow-x-auto select-text selection:bg-accent-muted selection:text-primary leading-relaxed`}
        >
          {renderPlaceholderChips(rawCode, effectiveVars, 'inverse')}
        </pre>
      );

      elements.push(
        <div
          key={`code-block-${idx}`}
          className="my-3 rounded-xl border border-subtle bg-surface-inverse text-on-inverse overflow-hidden group"
        >
          <div className="flex items-center justify-between px-3 py-1.5 bg-surface-inverse-elevated text-[11px] text-on-inverse-muted">
            <span className="flex items-center gap-1.5 font-medium">
              <Terminal className="w-3 h-3" />
              <span>{codeLanguage || 'Command / script'}</span>
            </span>
            <button
              type="button"
              // Keep the code selection alive: a mousedown would collapse it before the click lands.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleCopyText(`code-${idx}`, selectedText ?? (isMermaid ? rawCode : interpCode))}
              className="active:scale-[0.97] flex min-h-6 items-center gap-1 px-2 py-0.5 rounded text-on-inverse-muted hover:bg-surface-inverse hover:text-on-inverse transition-interactive cursor-pointer text-[11px]"
              title={selectedText ? 'Copy the selected text' : 'Copy interpolated code'}
            >
              {isCopied ? (
                <>
                  <Check className="w-3 h-3 text-syntax-string" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>{selectedText ? 'Copy selection' : 'Copy'}</span>
                </>
              )}
            </button>
          </div>
          {isMermaid ? (
            <Suspense fallback={<Skeleton height={160} className="w-full" />}>
              <MermaidDiagram source={rawCode} fallback={codeBody} />
            </Suspense>
          ) : (
            codeBody
          )}
        </div>
      );
      codeBuffer = [];
      inCodeBlock = false;
    };

    const flushTable = (idx: number) => {
      if (tableBuffer.length < 2) {
        tableBuffer = [];
        return;
      }
      const headerRow = tableBuffer[0];
      const bodyRows = tableBuffer.slice(2);
      const headers = headerRow.split('|').filter(c => c.trim()).map(c => c.trim());

      elements.push(
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard-focusable scroll container for wide tables
        <div key={`table-${idx}`} tabIndex={0} className="my-4 overflow-x-auto rounded-xl border border-accent/40 bg-surface-sunken">
          <table className={`w-full ${sizeClasses.table} text-left`}>
            <thead className="bg-accent-muted text-accent border-b border-accent/50">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className={`px-4 py-2.5 font-semibold ${hIdx === 0 ? 'whitespace-nowrap w-12' : ''}`}>{renderWithWikilinks(h, false)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle text-primary">
              {bodyRows.map((r, rIdx) => {
                const cells = r.split('|').filter(c => c.trim()).map(c => c.trim());
                return (
                  <tr key={rIdx} className="hover:bg-accent-muted transition-colors">
                    {cells.map((c, cIdx) => (
                      <td key={cIdx} className={`px-4 py-2.5 ${cIdx === 0 ? 'whitespace-nowrap font-semibold text-accent' : ''}`}>
                        {renderWithWikilinks(c)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
      tableBuffer = [];
      inTable = false;
    };

    let startLineIdx = 0;
    if (raw === content && lines[0]?.trim() === '---') {
      const endFm = lines.findIndex((l, idx) => idx > 0 && l.trim() === '---');
      if (endFm > 0) {
        const fmLines = lines.slice(1, endFm);
        elements.push(
          <div key="fm-0" className="mb-4 p-3 rounded-lg bg-surface-sunken border border-subtle text-[11px] font-mono text-secondary space-y-0.5">
            <div className="text-[11px] font-semibold text-muted mb-1 flex items-center gap-1">
              <FolderGit2 className="w-3 h-3" /> YAML frontmatter
            </div>
            {fmLines.map((fl, fIdx) => (
              <div key={fIdx}>{fl}</div>
            ))}
          </div>
        );
        startLineIdx = endFm + 1;
      }
    }

    for (let i = startLineIdx; i < lines.length; i++) {
      const line = lines[i];

      // Code block start/end
      if (line.trim().startsWith('```')) {
        flushLists(i);
        if (inCodeBlock) {
          flushCodeBlock(i);
        } else {
          inCodeBlock = true;
          codeLanguage = line.trim().replace(/^```/, '').trim();
          codeBuffer = [];
        }
        continue;
      }

      if (inCodeBlock) {
        codeBuffer.push(line);
        continue;
      }

      // Markdown Tables
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        flushLists(i);
        inTable = true;
        tableBuffer.push(line);
        continue;
      } else if (inTable) {
        flushTable(i);
      }

      // Pasted screenshot stored in the local image store (`zerobox-img://<id>`)
      const imageMatch = line.match(ZEROBOX_IMG_LINE_RE);
      if (imageMatch) {
        flushLists(i);
        const url = imageUrls?.get(imageMatch[2]);
        elements.push(
          url ? (
            <img
              key={`img-${i}`}
              src={url}
              alt={imageMatch[1] || 'screenshot'}
              loading="lazy"
              className="my-2 max-w-full h-auto rounded-lg border border-subtle"
            />
          ) : (
            <div
              key={`img-miss-${i}`}
              className="my-2 flex items-center gap-2 rounded-lg border border-subtle bg-surface-sunken px-3 py-2 text-[11px] text-muted"
            >
              <ImageOff className="w-3.5 h-3.5" />
              {url === null ? 'Image not found in this browser' : 'Loading image...'}
            </div>
          )
        );
        continue;
      }

      // Headings with slugified ID anchors
      if (line.startsWith('#### ')) {
        flushLists(i);
        const titleText = line.replace('#### ', '').trim();
        const headingSlug = slugifyHeading(titleText);
        elements.push(
          <h4
            key={`h4-${i}`}
            id={`section-${headingSlug}`}
            className="text-xs sm:text-sm font-semibold text-secondary mt-3 mb-1 scroll-mt-6"
          >
            {renderWithWikilinks(titleText, false)}
          </h4>
        );
        continue;
      }

      if (line.startsWith('# ')) {
        flushLists(i);
        if (i === hiddenTitleLine) continue;
        const titleText = line.replace('# ', '').trim();
        const headingSlug = slugifyHeading(titleText);
        elements.push(
          <h1
            key={`h1-${i}`}
            id={`section-${headingSlug}`}
            className={`${sizeClasses.h1} font-semibold text-primary tracking-tight mt-6 mb-2 pb-1 border-b border-accent/30 scroll-mt-6`}
          >
            {renderWithWikilinks(titleText, false)}
          </h1>
        );
        continue;
      }

      if (line.startsWith('## ')) {
        flushLists(i);
        const titleText = line.replace('## ', '').trim();
        const headingSlug = slugifyHeading(titleText);
        elements.push(
          <h2
            key={`h2-${i}`}
            id={`section-${headingSlug}`}
            className={`${sizeClasses.h2} font-semibold text-accent tracking-tight mt-5 mb-2 scroll-mt-6 flex items-center gap-1.5`}
          >
            {renderWithWikilinks(titleText, false)}
          </h2>
        );
        continue;
      }

      if (line.startsWith('### ')) {
        flushLists(i);
        const titleText = line.replace('### ', '').trim();
        const headingSlug = slugifyHeading(titleText);
        elements.push(
          <h3
            key={`h3-${i}`}
            id={`section-${headingSlug}`}
            className={`${sizeClasses.h3} font-semibold text-accent mt-4 mb-1 scroll-mt-6`}
          >
            {renderWithWikilinks(titleText, false)}
          </h3>
        );
        continue;
      }

      // Callouts > [!type]
      if (line.startsWith('> [!')) {
        flushLists(i);
        const headerMatch = line.match(/^>\s*\[!([a-zA-Z_-]+)\]([+-])?\s*(.*)$/);
        if (headerMatch) {
          const rawType = headerMatch[1].toLowerCase();
          const foldChar = headerMatch[2];
          const calloutTitle = headerMatch[3].trim();

          let type: ObsidianCallout['type'] = 'note';
          if (['tip', 'hint'].includes(rawType)) type = 'tip';
          else if (['warning', 'caution', 'attention'].includes(rawType)) type = 'warning';
          else if (['danger', 'bug', 'failure', 'error'].includes(rawType)) type = 'danger';
          else if (['example', 'meta'].includes(rawType)) type = 'example';
          else if (rawType === 'important') type = 'important';
          else if (['cite', 'quote'].includes(rawType)) type = 'cite';
          else if (['success', 'check', 'done'].includes(rawType)) type = 'success';
          else if (rawType === 'question') type = 'question';

          const bodyLines: string[] = [];
          let j = i + 1;
          while (j < lines.length && (lines[j].startsWith('>') || lines[j].trim() === '')) {
            if (lines[j].startsWith('> [!')) break;
            if (lines[j].trim() === '') {
              if (j + 1 < lines.length && lines[j + 1].startsWith('>')) {
                bodyLines.push('');
                j++;
                continue;
              } else {
                break;
              }
            }
            bodyLines.push(lines[j].replace(/^>\s?/, ''));
            j++;
          }
          i = j - 1;

          elements.push(renderCallout({
            type,
            title: calloutTitle || type.toUpperCase(),
            content: bodyLines.join('\n').trim(),
            isFoldable: foldChar === '+' || foldChar === '-',
            isFoldedByDefault: foldChar === '-',
          }, i));
          continue;
        }
      }

      // Plain Blockquotes (> text)
      if (line.startsWith('>')) {
        flushLists(i);
        const cleanQuote = line.replace(/^>\s?/, '');
        elements.push(
          <blockquote
            key={`bq-${i}`}
            className={`my-2 pl-3.5 border-l-2 border-accent/50 ${sizeClasses.body} text-secondary italic font-sans`}
          >
            {renderWithWikilinks(cleanQuote)}
          </blockquote>
        );
        continue;
      }

      // Checklists - [ ] or - [x]
      if (/^[-*]\s+\[([ xX])\]\s+(.*)$/.test(line.trim())) {
        flushLists(i);
        const chkMatch = line.trim().match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (chkMatch) {
          const isInitialChecked = chkMatch[1].toLowerCase() === 'x';
          const itemText = chkMatch[2];
          const isChecked = checkedItems[i] !== undefined ? checkedItems[i] : isInitialChecked;

          elements.push(
            <div
              key={`chk-${i}`}
              role="presentation"
              onClick={(e) => {
                if ((e.target as HTMLElement).tagName.toLowerCase() !== 'input') {
                  toggleChecklist(i, isChecked);
                }
              }}
              className={`flex items-start gap-2.5 my-1.5 px-2.5 py-1.5 rounded hover:bg-accent-muted transition-colors cursor-pointer select-none ${sizeClasses.body} font-sans`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                aria-label={itemText.trim() || 'Checklist item'}
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggleChecklist(i, isChecked)}
                className="mt-1 w-4 h-4 max-md:w-6 max-md:h-6 max-md:mt-0 rounded border-accent/50 bg-surface-sunken text-accent focus:ring-accent cursor-pointer flex-shrink-0"
              />
              <span className={isChecked ? 'line-through text-muted' : 'text-primary'}>
                {renderWithWikilinks(itemText)}
              </span>
            </div>
          );
          continue;
        }
      }

      // Unordered Bullets (- or *)
      if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
        if (orderedBuffer.length > 0) flushLists(i);
        const bulletText = line.trim().slice(2);
        bulletBuffer.push(
          <li key={`bullet-${i}`} className="text-secondary leading-relaxed">
            {renderWithWikilinks(bulletText)}
          </li>
        );
        continue;
      }

      // Ordered Lists (1. / 2. / ...)
      const orderedMatch = line.trim().match(/^\d+\.\s+(.*)$/);
      if (orderedMatch) {
        if (bulletBuffer.length > 0) flushLists(i);
        orderedBuffer.push(
          <li key={`ol-li-${i}`} className="text-secondary leading-relaxed">
            {renderWithWikilinks(orderedMatch[1])}
          </li>
        );
        continue;
      }

      flushLists(i);

      // Horizontal Rule
      if (['---', '***'].includes(line.trim())) {
        elements.push(<hr key={`hr-${i}`} className="my-4 border-accent/30" />);
        continue;
      }

      // Sanitized SVG
      if (line.trim().startsWith('<svg') && line.trim().endsWith('</svg>')) {
        const cleanSvg = sanitizeSvg(line.trim());
        if (cleanSvg) {
          elements.push(
            <div
              key={`svg-${i}`}
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard-focusable scroll container
              tabIndex={0}
              className="my-3 overflow-x-auto rounded-lg border border-accent/30 p-2 bg-surface-sunken"
              dangerouslySetInnerHTML={{ __html: cleanSvg }}
            />
          );
          continue;
        }
      }

      // Standard Paragraph
      if (line.trim()) {
        const isRtl = /[\u0590-\u05FF]/.test(line);
        elements.push(
          <p
            key={`p-${i}`}
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`my-2 ${sizeClasses.body} text-secondary leading-relaxed font-sans ${
              isRtl ? 'text-right' : 'text-left'
            }`}
          >
            {renderWithWikilinks(line)}
          </p>
        );
      }
    }

    flushLists(lines.length);
    if (inCodeBlock) flushCodeBlock(lines.length);
    if (inTable) flushTable(lines.length);

    return elements;
  };

  return <>{renderFormattedMarkdown(content)}</>;
};
