import React, { useMemo, useState } from 'react';
import {
  Search,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle,
  FolderSearch,
  ShieldCheck,
} from 'lucide-react';
import {
  BinaryAuditProfile,
  BinaryCommandAudit,
  BinaryContext,
  TOTAL_INDEXED_UNIX_BINARIES,
  buildBinaryReferenceUrl,
  buildFullPathAuditCommands,
  findExactBinaryMatch,
  isNonStandardBinaryPath,
  listAllUnixBinaryProfiles,
  rankBinaryProfiles,
  resolveUnixBinary,
} from '../../data/privescBinaries';
import { buildEscalationSteps } from '../../data/privescNextSteps';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';

interface PrivEscBinaryReferenceViewProps {
  soundEnabled: boolean;
}

const CONTEXT_FILTERS: { id: BinaryContext | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'sudo', label: 'sudo' },
  { id: 'suid', label: 'SUID' },
  { id: 'cap', label: 'Capabilities' },
  { id: 'file-read', label: 'File Read' },
  { id: 'file-write', label: 'File Write' },
  { id: 'shell', label: 'Shell' },
  { id: 'lib-load', label: 'Lib Load' },
];

const CONTEXT_LABEL: Record<BinaryContext, string> = {
  sudo: 'sudo',
  suid: 'SUID',
  cap: 'Capabilities',
  'file-read': 'File Read',
  'file-write': 'File Write',
  shell: 'Shell',
  'lib-load': 'Lib Load',
};

const MAX_VISIBLE_ROWS = 60;

export const PrivEscBinaryReferenceView: React.FC<PrivEscBinaryReferenceViewProps> = ({
  soundEnabled,
}) => {
  const allProfiles = useMemo(() => listAllUnixBinaryProfiles(), []);
  const [query, setQuery] = useState('');
  const [contextFilter, setContextFilter] = useState<BinaryContext | 'all'>('all');
  const [selectedBinary, setSelectedBinary] = useState<BinaryAuditProfile>(() => allProfiles[0]);
  // True once the user clicks a list row after the last query change; stops exact-match auto-select.
  const [userPicked, setUserPicked] = useState(false);
  const [customFullPath, setCustomFullPath] = useState('');
  const [targetFile, setTargetFile] = useState('/etc/shadow');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // If the user types a full path in search (e.g., `/usr/local/bin/python3.11`), normalize for matching
  const resolvedQueryProfile = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return null;
    return resolveUnixBinary(trimmed);
  }, [query]);

  const filteredProfiles = useMemo(
    () => rankBinaryProfiles(allProfiles, query, contextFilter),
    [allProfiles, query, contextFilter]
  );

  const activeProfile = useMemo(() => {
    if (!userPicked) {
      const exact = findExactBinaryMatch(filteredProfiles, query);
      if (exact) {
        // Keep alias metadata (normalizedFrom) when the query resolved via a path/alias.
        return resolvedQueryProfile && resolvedQueryProfile.name === exact.name
          ? resolvedQueryProfile
          : exact;
      }
    }
    if (filteredProfiles.some((p) => p.name === selectedBinary?.name)) {
      return selectedBinary;
    }
    return filteredProfiles[0] ?? selectedBinary;
  }, [userPicked, resolvedQueryProfile, query, filteredProfiles, selectedBinary]);

  const effectiveFullPath = useMemo(() => {
    if (customFullPath.trim()) return customFullPath.trim();
    if (query.trim().startsWith('/')) return query.trim();
    return activeProfile?.defaultPath ?? '/usr/bin/find';
  }, [customFullPath, query, activeProfile]);

  const isCustomPath = isNonStandardBinaryPath(effectiveFullPath);

  const activeContexts: BinaryContext[] = useMemo(() => {
    if (!activeProfile) return [];
    if (contextFilter !== 'all' && activeProfile.contexts.includes(contextFilter)) {
      return [contextFilter];
    }
    return activeProfile.contexts.slice(0, 4);
  }, [activeProfile, contextFilter]);

  const commandCards = useMemo(() => {
    if (!activeProfile) return [];
    return activeContexts.flatMap((ctx) => [
      ...buildEscalationSteps(activeProfile, effectiveFullPath, ctx, { targetFile }),
      ...buildFullPathAuditCommands(activeProfile, effectiveFullPath, ctx, { targetFile }),
    ]);
  }, [activeProfile, activeContexts, effectiveFullPath, targetFile]);

  const handleCopy = (text: string, key: string) => {
    void safeCopyToClipboard(text);
    setCopiedKey(key);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const renderCard = (cmd: BinaryCommandAudit, idx: number) => {
                  const key = `${activeProfile?.name}-${cmd.context}-${idx}`;
                  return (
                    <div key={key} className="p-3 rounded-lg bg-surface-sunken border border-subtle space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-surface-card border border-subtle text-secondary">
                            {cmd.kind === 'escalate' ? `Next step (lab) · ${CONTEXT_LABEL[cmd.context]}` : CONTEXT_LABEL[cmd.context]}
                          </span>
                          <span className="text-xs font-semibold text-primary truncate">{cmd.label}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(cmd.command, key)}
                          className="px-2 py-1 rounded bg-surface-card border border-subtle text-[11px] text-secondary hover:text-primary inline-flex items-center gap-1 flex-shrink-0"
                        >
                          {copiedKey === key ? <Check className="w-3 h-3 text-callout-success-fg" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === key ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      {cmd.needsPathWarning && (
                        <div className="flex items-center gap-1.5 text-[11px] text-callout-warn-fg bg-callout-warn-bg border border-callout-warn-border rounded px-2 py-1">
                          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>Path contains whitespace or shell metacharacters — POSIX-quoted automatically; verify before running.</span>
                        </div>
                      )}

                      <pre className="text-xs font-mono text-primary bg-surface-card border border-subtle rounded px-2.5 py-1.5 overflow-x-auto whitespace-pre-wrap break-all">
                        {cmd.command}
                      </pre>
                      <p className="text-[11px] text-secondary">{cmd.howItWorks}</p>
                      <p className="text-[11px] text-muted">
                        <strong className="text-secondary">Why full path matters:</strong> {cmd.fullPathWhy}
                      </p>
                    </div>
                  );
  };

  return (
    <div className="space-y-4">
      {/* Header & Search Controls */}
      <div className="p-3.5 rounded-xl bg-surface-sunken border border-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-primary flex items-center gap-2">
              <FolderSearch className="w-3.5 h-3.5 text-callout-info-fg" />
              <span>Full-Path Unix Binary Audit Reference</span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-surface-card border border-subtle text-muted font-mono tabular-nums">
                {TOTAL_INDEXED_UNIX_BINARIES} binaries indexed
              </span>
            </div>
            <p className="text-[11px] text-muted mt-0.5">
              Search a binary name or paste an exact full path (e.g. <code className="font-mono text-secondary">/usr/local/bin/python3.11</code>) to inspect privilege surfaces, full-path mechanics, verification commands, and remediation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setUserPicked(false);
              }}
              placeholder="Search binary or paste /full/path..."
              aria-label="Search Unix binary or paste full path"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-surface-card border border-subtle text-xs text-primary placeholder:text-muted focus:outline-none focus:border-accent"
            />
          </div>

          <input
            type="text"
            value={customFullPath}
            onChange={(e) => setCustomFullPath(e.target.value)}
            placeholder={`Full path override (${activeProfile?.defaultPath ?? '/usr/bin/find'})`}
            aria-label="Full path override"
            className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-subtle text-xs font-mono text-primary placeholder:text-muted focus:outline-none focus:border-accent"
          />

          <input
            type="text"
            value={targetFile}
            onChange={(e) => setTargetFile(e.target.value)}
            placeholder="Target file path (/etc/shadow)"
            aria-label="Target file path"
            className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-subtle text-xs font-mono text-primary placeholder:text-muted focus:outline-none focus:border-accent"
          />
        </div>

        {/* Context Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {CONTEXT_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setContextFilter(f.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                contextFilter === f.id
                  ? 'bg-accent text-on-accent border-accent'
                  : 'bg-surface-card text-secondary border-subtle hover:text-primary hover:border-strong'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Binary List */}
        <div className="lg:col-span-4 rounded-xl border border-subtle bg-surface-card overflow-hidden flex flex-col max-h-[420px]">
          <div className="px-3 py-2 border-b border-subtle bg-surface-sunken text-[11px] font-semibold text-muted flex items-center justify-between">
            <span>Matching binaries</span>
            <span className="font-mono tabular-nums">{filteredProfiles.length}</span>
          </div>
          <div className="overflow-y-auto divide-y divide-subtle/60 flex-1">
            {filteredProfiles.slice(0, MAX_VISIBLE_ROWS).map((item) => {
              const selected = activeProfile?.name === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => {
                    setSelectedBinary(item);
                    setUserPicked(true);
                    setCustomFullPath('');
                  }}
                  className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-accent-muted text-primary'
                      : 'hover:bg-surface-sunken text-secondary'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold truncate">{item.name}</div>
                    <div className="text-[11px] text-muted truncate">{item.archetype}</div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end flex-shrink-0">
                    {item.contexts.slice(0, 3).map((ctx) => (
                      <span
                        key={ctx}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-surface-sunken border border-subtle text-muted font-mono"
                      >
                        {ctx}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
            {filteredProfiles.length > MAX_VISIBLE_ROWS && (
              <div className="px-3 py-2 text-[11px] text-muted text-center bg-surface-sunken">
                Showing first {MAX_VISIBLE_ROWS} of {filteredProfiles.length} — refine search to narrow.
              </div>
            )}
            {filteredProfiles.length === 0 && (
              <div className="px-3 py-6 text-xs text-muted text-center">
                No indexed Unix binary matched that query.
              </div>
            )}
          </div>
        </div>

        {/* Full-Path Detail Panel */}
        <div className="lg:col-span-8 space-y-3">
          {activeProfile && (
            <div className="p-4 rounded-xl border border-subtle bg-surface-card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-mono font-semibold text-primary">{effectiveFullPath}</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-secondary">
                      {activeProfile.archetype}
                    </span>
                    {activeProfile.normalizedFrom && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-callout-info-bg border border-callout-info-border text-callout-info-fg">
                        Matched {activeProfile.normalizedFrom} → {activeProfile.name}
                      </span>
                    )}
                    {isCustomPath && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg font-semibold">
                        Custom Non-Standard Path
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-secondary mt-1">{activeProfile.riskSummary}</p>
                </div>

                <a
                  href={buildBinaryReferenceUrl(
                    activeProfile.name,
                    contextFilter !== 'all' && activeProfile.contexts.includes(contextFilter)
                      ? contextFilter
                      : undefined
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] px-2.5 py-1 rounded-lg border border-subtle bg-surface-sunken text-secondary hover:text-primary hover:border-strong inline-flex items-center gap-1"
                >
                  <span>External Ref</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeProfile.contexts.map((ctx) => (
                  <span
                    key={ctx}
                    className="text-[11px] px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-primary font-semibold"
                  >
                    {CONTEXT_LABEL[ctx]}
                  </span>
                ))}
              </div>

              {/* Command Audit & Full-Path Explanations */}
              <div className="space-y-2.5">
                {commandCards.some((c) => c.kind === 'escalate') && (
                  <div className="space-y-2.5">
                    {commandCards.map((cmd, idx) => (cmd.kind === 'escalate' ? renderCard(cmd, idx) : null))}
                  </div>
                )}
                {commandCards.some((c) => c.kind !== 'escalate') && (
                  <details className="group/verify">
                    <summary className="cursor-pointer select-none text-[11px] font-semibold text-secondary hover:text-primary">
                      Verify &amp; fix
                    </summary>
                    <div className="space-y-2.5 pt-2">
                      {commandCards.map((cmd, idx) => (cmd.kind !== 'escalate' ? renderCard(cmd, idx) : null))}
                    </div>
                  </details>
                )}
              </div>

              <div className="p-2.5 rounded-lg bg-callout-success-bg/50 border border-callout-success-border text-[11px] text-secondary flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-callout-success-fg flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-primary">Remediation:</strong> {activeProfile.remediation}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
