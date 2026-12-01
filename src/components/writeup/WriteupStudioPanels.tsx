import React, { useDeferredValue, useMemo, useRef } from 'react';
import { BookOpen, Eye, Plus, Search, X } from 'lucide-react';
import { m } from 'framer-motion';
import { GlobalVariables, Machine } from '../../types';
import { useCtfStore } from '../../store/useCtfStore';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import { interpolateCommand } from '../../utils/helpers';
import { CptsNoteEntry } from '../../utils/obsidianManualUtils';
import { slugifyHeading } from '../../utils/workspaceLinkInterceptor';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import { useResolvedImageUrls } from '../../hooks/useResolvedImageUrls';
import { ScrollFade } from '../common/ScrollFade';
import { ObsidianMarkdownBody } from '../cheatsheet/ObsidianMarkdownBody';
import { forEachNonFencedLine } from '../../utils/writeupTemplates';
export { generateWriteupTemplate } from '../../utils/writeupTemplates';

export const DeferredMarkdownPreviewPane: React.FC<{ content: string; targetIp?: string }> = React.memo(
  ({ content, targetIp }) => {
    const deferredContent = useDeferredValue(content);
    const isStale = deferredContent !== content;

    const profileId = useCtfStore((s) => s.currentProfileId) || 'guest';
    const globalVars = useCtfStore((s) => s.globalVars);
    const soundEnabled = useCtfStore((s) => s.soundEnabled);
    const imageUrls = useResolvedImageUrls(deferredContent, profileId);
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const { frontmatter, bodyContent } = useMemo(() => {
      const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(deferredContent);
      if (!match) return { frontmatter: '', bodyContent: deferredContent };
      return { frontmatter: match[1], bodyContent: deferredContent.slice(match[0].length) };
    }, [deferredContent]);

    const headings = useMemo(() => {
      const out: { label: string; slug: string; sub: boolean }[] = [];
      forEachNonFencedLine(bodyContent, (line) => {
        if (line.startsWith('## ')) {
          const label = line.slice(3).trim();
          if (label) out.push({ label, slug: slugifyHeading(label), sub: false });
        } else if (/^### \d+\.\d+\b/.test(line)) {
          const label = line.slice(4).trim();
          if (label) out.push({ label, slug: slugifyHeading(label), sub: true });
        }
        return out.length < 16;
      });
      return out;
    }, [bodyContent]);

    const scrollToSection = (slug: string) => {
      const container = scrollContainerRef.current;
      if (!container || !slug) return;
      const safeSlug = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(slug) : slug.replace(/[^a-zA-Z0-9_-]/g, '');
      const target = container.querySelector<HTMLElement>(`#section-${safeSlug}`);
      target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    };

    return (
      <div
        className={`flex flex-col rounded-xl border border-subtle bg-surface-card machined-edge-subtle overflow-hidden transition-opacity duration-150 ${isStale ? 'opacity-85' : 'opacity-100'}`}
        style={{ contain: 'content' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-4 py-2.5 bg-surface-sunken text-xs">
          <span className="font-semibold text-primary flex items-center gap-2">
            <Eye className="w-4 h-4 text-accent" /> Preview
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {headings.length > 0 && (
              <ScrollFade tabIndex={0} role="region" aria-label="Preview outline" className="hidden min-w-0 max-w-[26rem] items-center gap-1 xl:flex">
                {headings.map((h, i) => (
                  <button
                    key={`${h.slug}-${i}`}
                    type="button"
                    onClick={() => scrollToSection(h.slug)}
                    className={`px-1.5 py-0.5 rounded bg-surface-card border border-subtle hover:border-strong text-[11px] hover:text-primary whitespace-nowrap flex-shrink-0 cursor-pointer transition-colors ${
                      h.sub ? 'text-muted font-mono' : 'text-secondary font-medium'
                    }`}
                    aria-label={h.sub ? `Jump to ${h.label}` : undefined}
                    title={`Jump to ${h.label}`}
                  >
                    {h.sub ? h.label.split(/\s+/)[0] : h.label}
                  </button>
                ))}
              </ScrollFade>
            )}
            {isStale && (
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-card text-muted border border-subtle">
                Syncing
              </span>
            )}
          </div>
        </div>

        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable region must be keyboard-focusable */}
        <div ref={scrollContainerRef} tabIndex={0} role="region" aria-label="Rendered markdown preview" className="flex-1 p-5 overflow-y-auto max-h-[calc(100vh-280px)] bg-surface-card">
          {frontmatter && (
            <details className="mb-4 rounded-lg border border-subtle bg-surface-sunken text-xs">
              <summary className="flex min-h-8 cursor-pointer select-none items-center gap-1.5 px-3 font-medium text-secondary hover:text-primary">
                Frontmatter ({frontmatter.split('\n').filter((l) => l.trim()).length} fields)
              </summary>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all border-t border-subtle px-3 py-2 font-mono text-[11px] text-secondary">
                {frontmatter}
              </pre>
            </details>
          )}
          <ObsidianMarkdownBody
            content={bodyContent}
            imageUrls={imageUrls}
            globalVars={globalVars}
            soundEnabled={soundEnabled}
            fontSize="sm"
            targetIp={targetIp}
          />
        </div>
      </div>
    );
  },
);

export const WriteupQuickRefDrawer: React.FC<{
  search: string;
  onSearchChange: (next: string) => void;
  matchingNotes: readonly CptsNoteEntry[];
  selectedMachine: Machine | undefined;
  globalVars: GlobalVariables;
  onInsertNote: (note: CptsNoteEntry) => void;
  onClose: () => void;
}> = ({ search, onSearchChange, matchingNotes, selectedMachine, globalVars, onInsertNote, onClose }) => (
  <m.div
    key="cpts-drawer"
    initial={{ opacity: 0, y: -8 }}
    animate={{ opacity: 1, y: 0, transition: TACTICAL_SPRING }}
    exit={{ opacity: 0, y: -8, transition: { duration: 0.14, ease: 'easeOut' } }}
    className="p-4 rounded-xl border border-subtle bg-surface-elevated machined-edge-subtle space-y-3 font-sans"
  >
    <div className="flex items-center justify-between border-b border-subtle pb-2.5">
      <div className="flex items-center gap-2">
        <BookOpen className="w-4 h-4 text-muted" />
        <span className="font-semibold text-primary text-xs">Quick reference from your notes</span>
        <span className="text-xs px-2 py-0.5 rounded bg-surface-sunken text-muted border border-subtle font-mono tabular-nums">
          {matchingNotes.length} matches (max 20)
        </span>
      </div>
      <button
        aria-label="Close quick reference"
        type="button"
        onClick={onClose}
        className="p-1 max-sm:p-3 rounded text-muted hover:text-primary cursor-pointer active:scale-[0.97]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="relative">
      <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        id="writeup-notes-search"
        name="writeup-notes-search"
        aria-label="Search your notes and commands"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search notes and commands (kerberoast, suid, lfi, bloodhound)..."
        className="w-full bg-surface-sunken border border-strong rounded-lg pl-8 pr-3 py-1.5 text-xs text-primary placeholder:text-muted focus:outline-none focus:border-accent"
      />
    </div>

    {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable region must be keyboard-focusable */}
    <div tabIndex={0} role="region" aria-label="Matching notes" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
      {matchingNotes.length === 0 ? (
        <div className="col-span-full p-4 text-center text-xs text-muted">No matching notes found.</div>
      ) : (
        matchingNotes.map((note) => (
          <div
            key={note.id}
            className="p-3 rounded-lg bg-surface-sunken border border-subtle hover:border-strong transition-colors space-y-2 flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-primary text-xs truncate" title={note.title}>
                  {note.title}
                </span>
                <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface-card text-muted border border-subtle flex-shrink-0">
                  {note.difficulty}
                </span>
              </div>
              <div className="text-[11px] text-muted line-clamp-2">{note.summary || note.subCategory}</div>
            </div>
            {note.commands && note.commands.length > 0 && (
              <div className="p-1.5 rounded bg-surface-inverse border border-inverse font-mono text-[11px] text-on-inverse truncate">
                {interpolateCommand(note.commands[0], {
                  ...globalVars,
                  targetIp: resolveMachineTargetIp(selectedMachine, globalVars.targetIp),
                })}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-subtle">
              <span className="text-[11px] text-muted truncate">{note.category}</span>
              <button
                type="button"
                onClick={() => onInsertNote(note)}
                className="flex items-center gap-1 px-2.5 py-1 max-sm:py-2.5 rounded bg-surface-card hover:bg-surface-hover border border-subtle text-secondary hover:text-primary text-xs font-medium transition-colors cursor-pointer active:scale-[0.97]"
                title="Insert this note and commands into active writeup"
              >
                <Plus className="w-3 h-3" />
                <span>Insert</span>
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  </m.div>
);
