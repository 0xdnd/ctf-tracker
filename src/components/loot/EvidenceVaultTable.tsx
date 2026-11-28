import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, Key, Search, Terminal, Trash2 } from 'lucide-react';
import { PlatformIcon } from '../common/PlatformBadge';
import { CyberButton } from '../common/CyberButton';
import { EmptyState } from '../common/EmptyState';
import { CyberBadge } from '../common/CyberBadge';
import { isPlaceholderIp } from '../../utils/ipInput';
import { identifyHash, getCrackingCommands } from '../../utils/hashIdentifier';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { toast } from '../../store/useToastStore';
import { formatIsoTimestamp, getCategoryVariant, type VaultEvidenceItem } from './evidenceVaultModel';

export interface EvidenceVaultTableProps {
  items: VaultEvidenceItem[];
  shownLimit: number;
  onShowMore: () => void;
  revealedIds: Record<string, boolean>;
  allRevealed: boolean;
  onToggleReveal: (id: string) => void;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
  onUseInHud: (item: VaultEvidenceItem) => void;
  onDeleteCustom: (id: string) => void;
  onClearFilters: () => void;
  onOpenAddModal: () => void;
  soundEnabled: boolean;
}

export const EvidenceVaultTable: React.FC<EvidenceVaultTableProps> = ({
  items,
  shownLimit,
  onShowMore,
  revealedIds,
  allRevealed,
  onToggleReveal,
  copiedId,
  onCopy,
  onUseInHud,
  onDeleteCustom,
  onClearFilters,
  onOpenAddModal,
  soundEnabled,
}) => {
  const navigate = useNavigate();
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [copiedCrackKey, setCopiedCrackKey] = useState<string | null>(null);

  const handleCopyCrackingCmd = useCallback(
    async (cmd: string, key: string, label: string) => {
      await safeCopyToClipboard(cmd);
      setCopiedCrackKey(key);
      toast.success(`${label} command copied`);
      if (soundEnabled) playCyberSound('copy');
      setTimeout(() => setCopiedCrackKey(null), 2000);
    },
    [soundEnabled],
  );

  return (
    <div className="sm:rounded-xl sm:border sm:border-subtle sm:bg-surface-card sm:overflow-hidden machined-edge">
      <div className="sm:overflow-x-auto sm:max-h-[calc(100vh-320px)]">
        <table role="table" className="block sm:table w-full text-left border-collapse sm:min-w-[960px]">
          {/* eslint-disable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role -- explicit table roles are required: the mobile layout sets display:block on table elements, which drops their native semantics in some browsers */}
          <thead
            role="rowgroup"
            className="hidden sm:table-header-group sticky top-0 z-10 bg-surface-base border-b border-subtle text-xs text-muted font-medium"
          >
            <tr role="row">
              <th role="columnheader" className="py-3 px-4 font-medium">Target</th>
              <th role="columnheader" className="py-3 px-3 font-medium">Category</th>
              <th role="columnheader" className="py-3 px-3 font-medium">Principal</th>
              <th role="columnheader" className="py-3 px-4 min-w-[320px] font-medium">Secret or proof</th>
              <th role="columnheader" className="py-3 px-3 font-medium">Discovered</th>
              <th role="columnheader" className="py-3 px-4 text-right pr-6 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="block sm:table-row-group sm:divide-y sm:divide-subtle max-sm:space-y-3">
            {items.slice(0, shownLimit).map((item) => {
              const isRevealed = Boolean(revealedIds[item.id] || allRevealed);
              const isCopied = copiedId === item.id;
              const isOpen = Boolean(expandedRows[item.id]);
              const openOnly = isOpen ? '' : 'max-sm:hidden';
              const hashCandidates = item.category === 'hash' ? identifyHash(item.secret) : [];

              return (
                <tr
                  key={item.id}
                  role="row"
                  className="group block sm:table-row max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-2 max-sm:gap-y-1 max-sm:px-3 max-sm:py-1.5 max-sm:rounded-xl max-sm:border max-sm:border-subtle max-sm:bg-surface-card hover:bg-surface-hover transition-colors text-xs"
                >
                  {/* Target */}
                  <td role="cell" className="block sm:table-cell py-2.5 sm:px-4 max-sm:relative max-sm:min-w-0 max-sm:flex-1 max-sm:py-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedRows((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                      aria-expanded={isOpen}
                      aria-label={`${isOpen ? 'Collapse' : 'Expand'} evidence for ${item.targetName}`}
                      className="absolute inset-0 z-0 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:hidden"
                    />
                    <div className="flex items-center gap-2">
                      <PlatformIcon platform={item.platform} className="w-3.5 h-3.5 flex-shrink-0" />
                      <div className="min-w-0 max-sm:flex-1">
                        <div className="font-semibold text-primary flex items-center gap-1.5">
                          <span className="max-sm:truncate">{item.targetName}</span>
                          {item.isCustom && (
                            <span title="Added by you">
                              <CyberBadge variant="warning" size="xs">Logged</CyberBadge>
                            </span>
                          )}
                        </div>
                        {isPlaceholderIp(item.targetIp) || item.targetIp === '0.0.0.0' ? null : (
                          <button
                            type="button"
                            onClick={() => onCopy(item.targetIp, `ip-${item.id}`)}
                            aria-label={`Copy IP ${item.targetIp}`}
                            title="Click to copy IP"
                            className={`relative z-10 mt-0.5 inline-flex min-h-6 items-center cursor-pointer text-left font-mono text-xs tabular-nums text-muted hover:text-primary ${openOnly}`}
                          >
                            {copiedId === `ip-${item.id}` ? 'Copied' : item.targetIp}
                          </button>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Category */}
                  <td role="cell" className="block sm:table-cell py-2.5 sm:px-3 max-sm:flex max-sm:items-center max-sm:gap-1 max-sm:py-0">
                    <CyberBadge variant={getCategoryVariant(item.category)} size="sm">
                      {item.typeLabel}
                    </CyberBadge>
                    <button
                      aria-label={isRevealed ? 'Mask secret' : 'Reveal secret'}
                      type="button"
                      onClick={() => {
                        onToggleReveal(item.id);
                        if (!isRevealed) setExpandedRows((prev) => ({ ...prev, [item.id]: true }));
                      }}
                      className="relative z-10 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-hover hover:text-primary active:scale-[0.97] sm:hidden"
                      title={isRevealed ? 'Mask secret' : 'Reveal secret'}
                    >
                      {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 sm:hidden ${isOpen ? 'rotate-180' : ''}`} />
                  </td>

                  {/* Principal */}
                  <td role="cell" className={`block sm:table-cell py-2.5 sm:px-3 max-sm:w-full max-sm:py-0 ${openOnly}`}>
                    <span className="font-medium text-secondary bg-surface-sunken px-2 py-1 rounded border border-subtle text-xs">
                      {item.username || 'N/A'}
                    </span>
                  </td>

                  {/* Secret (masked by default) */}
                  <td role="cell" className={`block sm:table-cell py-2.5 sm:px-4 max-sm:w-full max-sm:py-0 ${openOnly}`}>
                    <div className="flex items-center gap-2">
                      <div className={`flex-1 min-w-0 sm:max-w-md bg-surface-sunken border border-subtle rounded-lg px-2.5 py-1.5 font-mono text-xs text-secondary overflow-hidden text-ellipsis whitespace-nowrap tabular-nums ${isRevealed ? 'select-text' : 'select-none'}`}>
                        {isRevealed ? item.secret : '••••••••••••••••••••••••'}
                      </div>
                      <button
                        aria-label={isRevealed ? 'Mask secret' : 'Reveal secret'}
                        type="button"
                        onClick={() => onToggleReveal(item.id)}
                        className="p-1.5 tap-target rounded-md hover:bg-surface-hover text-muted hover:text-primary transition-colors cursor-pointer active:scale-[0.97] max-sm:hidden"
                        title={isRevealed ? 'Mask secret' : 'Reveal secret'}
                      >
                        {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {hashCandidates.length > 0 && (() => {
                      const cracking = getCrackingCommands(item.secret, hashCandidates[0]);
                      const isCopiedHc = copiedCrackKey === `hc-${item.id}`;
                      const isCopiedJtr = copiedCrackKey === `jtr-${item.id}`;

                      return (
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span
                            className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-sunken text-accent border border-subtle"
                            title={hashCandidates[0].hashcatMode !== null ? `Hashcat mode -m ${hashCandidates[0].hashcatMode}` : undefined}
                          >
                            {hashCandidates[0].name}
                            {hashCandidates[0].hashcatMode !== null ? ` (-m ${hashCandidates[0].hashcatMode})` : ''}
                          </span>

                          {cracking.hashcat && (
                            <button
                              type="button"
                              onClick={() => handleCopyCrackingCmd(cracking.hashcat!, `hc-${item.id}`, 'Hashcat')}
                              className="inline-flex min-h-6 items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface-sunken hover:bg-surface-hover border border-subtle text-[11px] font-mono text-secondary hover:text-accent cursor-pointer transition-colors active:scale-[0.97]"
                              title={cracking.hashcat}
                            >
                              {isCopiedHc ? <Check className="w-2.5 h-2.5 text-callout-success-fg" /> : <Terminal className="w-2.5 h-2.5" />}
                              <span>{isCopiedHc ? 'Copied' : 'Hashcat'}</span>
                            </button>
                          )}

                          {cracking.john && (
                            <button
                              type="button"
                              onClick={() => handleCopyCrackingCmd(cracking.john!, `jtr-${item.id}`, 'John')}
                              className="inline-flex min-h-6 items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface-sunken hover:bg-surface-hover border border-subtle text-[11px] font-mono text-secondary hover:text-accent cursor-pointer transition-colors active:scale-[0.97]"
                              title={cracking.john}
                            >
                              {isCopiedJtr ? <Check className="w-2.5 h-2.5 text-callout-success-fg" /> : <Terminal className="w-2.5 h-2.5" />}
                              <span>{isCopiedJtr ? 'Copied' : 'John'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </td>

                  {/* Discovered */}
                  <td role="cell" className={`block sm:table-cell py-2.5 sm:px-3 max-sm:py-0 text-xs font-mono text-muted whitespace-nowrap tabular-nums ${openOnly}`}>
                    {formatIsoTimestamp(item.discoveredAt)}
                  </td>

                  {/* Actions */}
                  <td role="cell" className={`block sm:table-cell py-2.5 sm:px-4 text-right sm:pr-6 max-sm:w-full max-sm:py-0 max-sm:pb-1 ${openOnly}`}>
                    <div className="flex items-center justify-end gap-1.5 opacity-85 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                      {(item.category === 'password' || item.category === 'hash' || item.category === 'token') && (
                        <button
                          aria-label="Use in HUD variables"
                          type="button"
                          onClick={() => onUseInHud(item)}
                          className="p-1.5 tap-target rounded-md border border-subtle bg-surface-sunken text-secondary hover:border-accent hover:text-accent transition-colors cursor-pointer active:scale-[0.97]"
                          title="Set active HUD credential"
                        >
                          <Key className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        aria-label="Copy secret to clipboard"
                        type="button"
                        onClick={() => onCopy(item.secret, item.id)}
                        className={`p-1.5 tap-target rounded-md border text-xs font-medium transition-colors cursor-pointer active:scale-[0.97] ${
                          isCopied
                            ? 'bg-callout-success-bg text-callout-success-fg border-callout-success-border'
                            : 'bg-surface-sunken border-subtle text-secondary hover:border-accent hover:text-accent'
                        }`}
                        title="Copy secret to clipboard"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>

                      {item.targetId && item.targetId !== 'global' && (
                        <button
                          aria-label="Inspect target details"
                          type="button"
                          onClick={() => navigate(`/target/${item.targetId}`)}
                          className="p-1.5 tap-target rounded-md border border-subtle bg-surface-sunken text-secondary hover:border-accent hover:text-accent transition-colors cursor-pointer active:scale-[0.97]"
                          title="Inspect target details"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustom(item.id)}
                          className="p-1.5 tap-target inline-flex items-center gap-1 rounded-md border border-subtle bg-surface-sunken text-muted hover:text-callout-danger-fg hover:border-callout-danger-border transition-colors cursor-pointer active:scale-[0.97]"
                          title="Delete custom loot entry"
                          aria-label="Delete custom loot entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline text-[11px] font-medium">Delete</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {items.length === 0 && (
              <tr role="row" className="block sm:table-row">
                <td role="cell" colSpan={6} className="block sm:table-cell py-12 text-center text-muted">
                  <EmptyState
                    icon={Search}
                    headingAs="h2"
                    title="No evidence matches these filters"
                    description="Try a different search or loosen the filters to see more of your vault."
                    action={{ label: 'Clear filters', onClick: onClearFilters }}
                    secondaryAction={{ label: 'Log new evidence', onClick: onOpenAddModal }}
                  />
                </td>
              </tr>
            )}
          </tbody>
          {/* eslint-enable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role */}
        </table>
      </div>
      {items.length > shownLimit && (
        <div className="flex items-center justify-center gap-3 border-t border-subtle p-3 text-xs text-muted max-sm:border-0">
          <span className="tabular-nums">Showing {shownLimit} of {items.length}</span>
          <CyberButton variant="secondary" size="sm" onClick={onShowMore}>
            Show more
          </CyberButton>
        </div>
      )}
    </div>
  );
};
