import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Plus,
  ShieldAlert,
  Table,
  Terminal,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { Machine } from '../../types';
import {
  addSection,
  extractReportTitle,
  getMarkdownBeforeSectionOffset,
  moveSection,
  parseWriteupDocument,
  removeSection,
  SECTION_PRESETS,
  serializeWriteupDocument,
  updateFrontmatterField,
  updateReportTitle,
  updateSection,
  type ParsedWriteupDocument,
} from '../../utils/writeupDocumentModel';
import {
  buildStructuredFindingMarkdown,
  type StructuredFindingInput,
} from '../../utils/writeupTemplates';
import { applySmartEnter, applyTabIndent } from '../../utils/markdownEditorHelpers';
import { WriteupFindingComposer } from './WriteupFindingComposer';

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const QUICK_LANGS = ['bash', 'python', 'powershell', 'http', 'sql'] as const;
const QUICK_CALLOUTS = ['NOTE', 'TIP', 'WARNING', 'DANGER'] as const;

const MINI_ACTION =
  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-subtle bg-surface-sunken hover:bg-surface-hover text-[11px] font-medium text-secondary hover:text-primary transition-colors cursor-pointer';

export type GuidedInsertHandler = (snippet: string | ((beforeCursor: string) => string)) => void;

interface WriteupGuidedBuilderProps {
  editorContent: string;
  selectedMachine: Machine | undefined;
  activeSectionIndex: number;
  onActiveSectionChange: (index: number) => void;
  onReplaceContent: (nextMarkdown: string) => void;
  onSaveNow: () => void;
  onAutoFillTarget: () => void;
  onEmbedImageForInsert: (file: File, insert: GuidedInsertHandler) => void;
  guidedInsertRef: React.MutableRefObject<GuidedInsertHandler | null>;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export const WriteupGuidedBuilder: React.FC<WriteupGuidedBuilderProps> = ({
  editorContent,
  selectedMachine,
  activeSectionIndex,
  onActiveSectionChange,
  onReplaceContent,
  onSaveNow,
  onAutoFillTarget,
  onEmbedImageForInsert,
  guidedInsertRef,
}) => {
  const doc = useMemo(() => parseWriteupDocument(editorContent), [editorContent]);
  const [collapsedMap, setCollapsedMap] = useState<Record<number, boolean>>({});
  const [showMetaFields, setShowMetaFields] = useState(false);
  const [findingForSection, setFindingForSection] = useState<number | null>(null);
  const [sectionPicker, setSectionPicker] = useState<{ idx: number; kind: 'code' | 'callout' } | null>(null);

  const sectionRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const sectionFileInputRef = useRef<HTMLInputElement>(null);
  const pendingImageSectionRef = useRef<number>(0);
  const latestInsertRef = useRef<(idx: number, snippet: string | ((beforeCursor: string) => string)) => void>(() => {});

  const commitDoc = (nextDoc: ParsedWriteupDocument) => {
    onReplaceContent(serializeWriteupDocument(nextDoc));
  };

  const insertIntoSection = (
    idx: number,
    snippet: string | ((beforeCursor: string) => string),
  ) => {
    if (doc.sections.length === 0) {
      const text = typeof snippet === 'function' ? snippet(editorContent) : snippet;
      const joined = doc.preamble ? `${doc.preamble.trimEnd()}\n\n${text.trimStart()}` : text.trimStart();
      commitDoc({ ...doc, preamble: joined });
      return;
    }
    const safeIdx = Math.min(Math.max(idx, 0), doc.sections.length - 1);
    const sec = doc.sections[safeIdx];
    const el = sectionRefs.current[safeIdx];
    const body = sec.body;
    const start = el ? Math.min(el.selectionStart ?? body.length, body.length) : body.length;
    const end = el ? Math.min(el.selectionEnd ?? start, body.length) : body.length;
    const beforeDoc = getMarkdownBeforeSectionOffset(doc, safeIdx, start);
    const resolved = typeof snippet === 'function' ? snippet(beforeDoc) : snippet;
    const needsLead = start > 0 && !body.slice(0, start).endsWith('\n') && !resolved.startsWith('\n');
    const insertion = (needsLead ? '\n' : '') + resolved;
    const nextBody = body.slice(0, start) + insertion + body.slice(end);
    commitDoc(updateSection(doc, safeIdx, { body: nextBody }));
    const caret = start + insertion.length;
    requestAnimationFrame(() => {
      const target = sectionRefs.current[safeIdx];
      if (!target) return;
      target.focus();
      target.setSelectionRange(caret, caret);
    });
  };

  latestInsertRef.current = insertIntoSection;

  // Expose active-section insertion so top-bar actions (Image, Field Log, Loot, Nmap, Snippets) target the active card.
  guidedInsertRef.current = (snippet) => {
    latestInsertRef.current(activeSectionIndex, snippet);
  };

  useEffect(() => {
    return () => {
      guidedInsertRef.current = null;
    };
  }, [guidedInsertRef]);

  const handleSectionKeyDown = (idx: number, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const { value, selectionStart: start, selectionEnd: end } = el;
    const applyResult = (next: { value: string; selectionStart: number; selectionEnd: number }) => {
      commitDoc(updateSection(doc, idx, { body: next.value }));
      requestAnimationFrame(() => {
        const target = sectionRefs.current[idx];
        if (!target) return;
        target.focus();
        target.setSelectionRange(next.selectionStart, next.selectionEnd);
      });
    };

    if (e.key === 'Tab') {
      e.preventDefault();
      applyResult(applyTabIndent(value, start, end, e.shiftKey));
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const next = applySmartEnter(value, start, end);
      if (next) {
        e.preventDefault();
        applyResult(next);
      }
      return;
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    const wrap = (before: string, after: string, fallback: string) => {
      e.preventDefault();
      const sel = value.slice(start, end) || fallback;
      const nextVal = value.slice(0, start) + before + sel + after + value.slice(end);
      applyResult({ value: nextVal, selectionStart: start + before.length, selectionEnd: start + before.length + sel.length });
    };
    if (key === 'b') wrap('**', '**', 'bold');
    else if (key === 'i') wrap('*', '*', 'italic');
    else if (key === 'e') wrap('`', '`', 'code');
    else if (key === 'k') wrap('[', '](https://)', 'link text');
    else if (key === 's') {
      e.preventDefault();
      onSaveNow();
    }
  };

  const handleSectionPaste = (idx: number, e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    if (items.some((it) => it.kind === 'string' && it.type === 'text/plain')) return;
    const file = items.find((it) => it.kind === 'file' && it.type.startsWith('image/'))?.getAsFile();
    if (!file) return;
    e.preventDefault();
    onEmbedImageForInsert(file, (md) => latestInsertRef.current(idx, md));
  };

  const handleSectionDrop = (idx: number, e: React.DragEvent<HTMLTextAreaElement>) => {
    const file = Array.from(e.dataTransfer?.files ?? []).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    onEmbedImageForInsert(file, (md) => latestInsertRef.current(idx, md));
  };

  const handleFindingInsert = (idx: number, values: StructuredFindingInput) => {
    insertIntoSection(idx, (beforeCursor) => buildStructuredFindingMarkdown(values, beforeCursor));
    setFindingForSection(null);
  };

  const handleAddPreset = (heading: string, body: string) => {
    const nextDoc = addSection(doc, heading, body);
    const nextIdx = nextDoc.sections.length - 1;
    commitDoc(nextDoc);
    onActiveSectionChange(nextIdx);
    setCollapsedMap((prev) => ({ ...prev, [nextIdx]: false }));
    requestAnimationFrame(() => sectionRefs.current[nextIdx]?.focus());
  };

  const reportTitle = extractReportTitle(doc.preamble);
  const findingsCount = selectedMachine?.findings?.length ?? 0;
  const topSeverity = useMemo(() => {
    const list = selectedMachine?.findings ?? [];
    if (list.length === 0) return null;
    return [...list].sort((a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9))[0].severity;
  }, [selectedMachine?.findings]);

  return (
    <div
      data-testid="writeup-guided-builder"
      className="flex-1 overflow-y-auto rounded-b-xl p-3 sm:p-4 space-y-3 bg-surface-sunken/30 max-h-[calc(100vh-280px)]"
    >
      <input
        ref={sectionFileInputRef}
        type="file"
        accept="image/*"
        aria-label="Upload section screenshot"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          const targetIdx = pendingImageSectionRef.current;
          if (file) onEmbedImageForInsert(file, (md) => latestInsertRef.current(targetIdx, md));
        }}
      />

      {/* Executive-style Report Header & Metadata Card */}
      <div className="rounded-xl border border-subtle bg-surface-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-accent flex-shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-primary">Report Overview</span>
            <span className="px-1.5 py-0.5 rounded border border-subtle bg-surface-sunken text-[11px] text-secondary font-medium">
              {topSeverity ? `Risk: ${topSeverity}` : 'Risk: Unscored'}
              {findingsCount > 0 ? ` · ${findingsCount} finding${findingsCount === 1 ? '' : 's'}` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onAutoFillTarget}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-accent-muted border border-accent/40 text-accent hover:bg-accent hover:text-on-accent text-[11px] font-semibold transition-colors cursor-pointer"
              title="Auto-assemble ports, findings, vault loot, and notes into an Executive Report"
            >
              <Wand2 className="w-3 h-3" aria-hidden="true" />
              <span>Auto-fill from target</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMetaFields((v) => !v)}
              aria-expanded={showMetaFields}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-subtle bg-surface-sunken text-[11px] font-medium text-secondary hover:text-primary cursor-pointer"
            >
              <span>Metadata</span>
              {showMetaFields ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          </div>
        </div>

        <input
          type="text"
          value={reportTitle}
          onChange={(e) => commitDoc({ ...doc, preamble: updateReportTitle(doc.preamble, e.target.value) })}
          placeholder={selectedMachine ? `${selectedMachine.name} — Penetration Testing Report` : 'Report Title'}
          aria-label="Report title"
          className="w-full rounded-lg border border-subtle bg-surface-sunken px-3 py-1.5 text-sm font-semibold text-primary placeholder:text-muted focus:outline-none focus:border-accent"
        />

        {selectedMachine && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-subtle bg-surface-sunken/70 px-3 py-2 text-[11px]">
            <div>
              <div className="text-muted">Target</div>
              <div className="font-semibold text-primary truncate">{selectedMachine.name}</div>
            </div>
            <div>
              <div className="text-muted">Primary IP</div>
              <div className="font-mono font-semibold text-primary truncate">{selectedMachine.ip || 'Unset'}</div>
            </div>
            <div>
              <div className="text-muted">OS / Platform</div>
              <div className="font-semibold text-primary truncate">
                {selectedMachine.os} · {selectedMachine.platform}
              </div>
            </div>
            <div>
              <div className="text-muted">Difficulty</div>
              <div className="font-semibold text-primary truncate">{selectedMachine.difficulty}</div>
            </div>
          </div>
        )}

        {showMetaFields && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-subtle text-xs">
            <label className="space-y-0.5">
              <span className="text-[11px] text-muted">Author</span>
              <input
                type="text"
                value={doc.frontmatterFields.author ?? ''}
                onChange={(e) => commitDoc(updateFrontmatterField(doc, 'author', e.target.value))}
                placeholder="ZeroBox Operator"
                className="w-full rounded-md border border-subtle bg-surface-sunken px-2 py-1 text-xs text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[11px] text-muted">Date</span>
              <input
                type="text"
                value={doc.frontmatterFields.date ?? ''}
                onChange={(e) => commitDoc(updateFrontmatterField(doc, 'date', e.target.value))}
                placeholder="YYYY-MM-DD"
                className="w-full rounded-md border border-subtle bg-surface-sunken px-2 py-1 text-xs font-mono text-primary focus:outline-none focus:border-accent"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[11px] text-muted">Tags</span>
              <input
                type="text"
                value={(doc.frontmatterFields.tags ?? '').replace(/^\[|\]$/g, '')}
                onChange={(e) => commitDoc(updateFrontmatterField(doc, 'tags', e.target.value))}
                placeholder="pentest, web, ctf"
                className="w-full rounded-md border border-subtle bg-surface-sunken px-2 py-1 text-xs font-mono text-primary focus:outline-none focus:border-accent"
              />
            </label>
          </div>
        )}
      </div>

      {/* Intro card when document has no ## sections yet */}
      {doc.sections.length === 0 && (
        <div className="rounded-xl border border-subtle bg-surface-card p-3 space-y-2">
          <div className="text-xs font-semibold text-primary">Report Body</div>
          <textarea
            value={doc.preamble}
            onChange={(e) => commitDoc({ ...doc, preamble: e.target.value })}
            aria-label="Report introduction"
            rows={6}
            placeholder="Start writing your writeup or add structured sections below..."
            className="w-full rounded-lg border border-subtle bg-surface-sunken p-2.5 text-xs font-mono text-primary placeholder:text-muted focus:outline-none focus:border-accent resize-y leading-relaxed"
            spellCheck={false}
          />
        </div>
      )}

      {/* Structured Section Cards */}
      <div className="space-y-2.5">
        {doc.sections.map((sec, idx) => {
          const safeActive = Math.min(activeSectionIndex, Math.max(0, doc.sections.length - 1));
          const isCollapsed = Boolean(collapsedMap[idx]);
          const isActive = idx === safeActive;
          const words = countWords(sec.body);
          const pickerOpen = sectionPicker?.idx === idx ? sectionPicker.kind : null;

          const swapCollapsed = (from: number, to: number) => {
            setCollapsedMap((prev) => ({ ...prev, [from]: Boolean(prev[to]), [to]: Boolean(prev[from]) }));
          };

          return (
            <div
              key={sec.id}
              data-testid={`guided-section-${idx}`}
              onFocusCapture={() => onActiveSectionChange(idx)}
              className={`rounded-xl border bg-surface-card transition-colors ${
                isActive ? 'border-accent/60' : 'border-subtle'
              }`}
            >
              <div className="flex items-center gap-1.5 px-3 py-2 border-b border-subtle/80 bg-surface-sunken/50 rounded-t-xl">
                <button
                  type="button"
                  onClick={() => setCollapsedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  aria-expanded={!isCollapsed}
                  aria-label={isCollapsed ? `Expand ${sec.heading}` : `Collapse ${sec.heading}`}
                  className="p-0.5 rounded text-muted hover:text-primary cursor-pointer"
                >
                  {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                <input
                  type="text"
                  value={sec.heading}
                  onFocus={() => onActiveSectionChange(idx)}
                  onChange={(e) => commitDoc(updateSection(doc, idx, { heading: e.target.value }))}
                  aria-label={`Section ${idx + 1} heading`}
                  className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-primary focus:outline-none focus:bg-surface-sunken rounded px-1.5 py-0.5"
                />

                <span className="text-[11px] font-mono text-muted tabular-nums px-1.5">{words}w</span>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const target = Math.max(0, idx - 1);
                      commitDoc(moveSection(doc, idx, -1));
                      swapCollapsed(idx, target);
                      onActiveSectionChange(target);
                    }}
                    aria-label={`Move ${sec.heading} up`}
                    title="Move section up"
                    className="p-1 rounded text-muted hover:text-primary hover:bg-surface-hover disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === doc.sections.length - 1}
                    onClick={() => {
                      const target = Math.min(doc.sections.length - 1, idx + 1);
                      commitDoc(moveSection(doc, idx, 1));
                      swapCollapsed(idx, target);
                      onActiveSectionChange(target);
                    }}
                    aria-label={`Move ${sec.heading} down`}
                    title="Move section down"
                    className="p-1 rounded text-muted hover:text-primary hover:bg-surface-hover disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitDoc(removeSection(doc, idx));
                      setCollapsedMap((prev) => {
                        const next: Record<number, boolean> = {};
                        for (const [k, v] of Object.entries(prev)) {
                          const n = Number(k);
                          if (n < idx) next[n] = v;
                          else if (n > idx) next[n - 1] = v;
                        }
                        return next;
                      });
                      setFindingForSection((prev) => (prev === null || prev === idx ? null : prev > idx ? prev - 1 : prev));
                      setSectionPicker((prev) =>
                        !prev || prev.idx === idx ? null : prev.idx > idx ? { ...prev, idx: prev.idx - 1 } : prev,
                      );
                      onActiveSectionChange(Math.max(0, idx - 1));
                    }}
                    aria-label={`Remove ${sec.heading}`}
                    title="Remove section"
                    className="p-1 rounded text-muted hover:text-callout-danger-fg hover:bg-callout-danger-bg/50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div className="p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setFindingForSection((prev) => (prev === idx ? null : idx))}
                      className={MINI_ACTION}
                    >
                      <ShieldAlert className="w-3 h-3 text-callout-danger-fg" aria-hidden="true" />
                      <span>+ Finding</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSectionPicker((prev) =>
                          prev?.idx === idx && prev.kind === 'code' ? null : { idx, kind: 'code' },
                        )
                      }
                      className={MINI_ACTION}
                    >
                      <Terminal className="w-3 h-3 text-accent" aria-hidden="true" />
                      <span>+ Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSectionPicker((prev) =>
                          prev?.idx === idx && prev.kind === 'callout' ? null : { idx, kind: 'callout' },
                        )
                      }
                      className={MINI_ACTION}
                    >
                      <AlertTriangle className="w-3 h-3 text-callout-warn-fg" aria-hidden="true" />
                      <span>+ Callout</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        insertIntoSection(
                          idx,
                          '\n| Column 1 | Column 2 | Notes |\n| :--- | :--- | :--- |\n| Value | Details | Notes |\n',
                        )
                      }
                      className={MINI_ACTION}
                    >
                      <Table className="w-3 h-3" aria-hidden="true" />
                      <span>+ Table</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => insertIntoSection(idx, '\n- [ ] Action item\n')}
                      className={MINI_ACTION}
                    >
                      <CheckSquare className="w-3 h-3" aria-hidden="true" />
                      <span>+ Checklist</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pendingImageSectionRef.current = idx;
                        sectionFileInputRef.current?.click();
                      }}
                      className={MINI_ACTION}
                    >
                      <ImageIcon className="w-3 h-3 text-accent" aria-hidden="true" />
                      <span>+ Image</span>
                    </button>
                  </div>

                  {pickerOpen === 'code' && (
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-subtle bg-surface-sunken px-2 py-1 text-[11px]">
                      <span className="text-muted mr-1">Language:</span>
                      {QUICK_LANGS.map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => {
                            insertIntoSection(idx, `\n\`\`\`${lang}\n# ${lang} snippet\n\`\`\`\n`);
                            setSectionPicker(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-surface-card border border-subtle hover:border-accent font-mono text-secondary hover:text-primary cursor-pointer"
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  )}

                  {pickerOpen === 'callout' && (
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-subtle bg-surface-sunken px-2 py-1 text-[11px]">
                      <span className="text-muted mr-1">Callout:</span>
                      {QUICK_CALLOUTS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            insertIntoSection(idx, `\n> [!${tag}] ${tag[0] + tag.slice(1).toLowerCase()}\n> Detail here\n`);
                            setSectionPicker(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-surface-card border border-subtle hover:border-accent font-mono text-secondary hover:text-primary cursor-pointer"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}

                  {findingForSection === idx && (
                    <WriteupFindingComposer
                      defaultAsset={selectedMachine?.ip ? `http://${selectedMachine.ip}/endpoint` : '/endpoint'}
                      onInsert={(vals) => handleFindingInsert(idx, vals)}
                      onCancel={() => setFindingForSection(null)}
                    />
                  )}

                  <textarea
                    ref={(el) => {
                      sectionRefs.current[idx] = el;
                    }}
                    value={sec.body}
                    onFocus={() => onActiveSectionChange(idx)}
                    onChange={(e) => commitDoc(updateSection(doc, idx, { body: e.target.value }))}
                    onKeyDown={(e) => handleSectionKeyDown(idx, e)}
                    onPaste={(e) => handleSectionPaste(idx, e)}
                    onDragOver={(e) => {
                      if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) e.preventDefault();
                    }}
                    onDrop={(e) => handleSectionDrop(idx, e)}
                    aria-label={`${sec.heading} content`}
                    rows={Math.min(12, Math.max(4, sec.body.split('\n').length + 1))}
                    placeholder="Write notes, paste screenshots (Ctrl+V), or insert findings & code blocks above..."
                    className="w-full rounded-lg border border-subtle bg-surface-sunken/70 p-2.5 text-xs font-mono text-primary placeholder:text-muted focus:outline-none focus:border-accent resize-y leading-relaxed"
                    spellCheck={false}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Section Preset Strip */}
      <div className="rounded-xl border border-dashed border-strong bg-surface-card/70 p-3 space-y-2">
        <div className="text-[11px] font-semibold text-muted flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
          <span>Add Report Section</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SECTION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`add-section-${preset.id}`}
              onClick={() => handleAddPreset(preset.heading, preset.body)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-subtle bg-surface-sunken hover:bg-surface-hover hover:border-strong text-[11px] font-medium text-secondary hover:text-primary transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3 text-accent" aria-hidden="true" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
