import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { EASE_OUT } from '../utils/motion';
import { useSearchParams } from 'react-router-dom';
import { Database, Download, FileText, Flag, Hash, KeyRound, Lock, Plus, Radar, Terminal, Unlock } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCtfStore } from '../store/useCtfStore';
import { PageHeader } from '../components/common/PageHeader';
import { CyberButton } from '../components/common/CyberButton';
import { EmptyState } from '../components/common/EmptyState';
import { playCyberSound, safeCopyToClipboard } from '../utils/helpers';
import type { Platform } from '../types';
import { LootTimeline } from '../components/loot/LootTimeline';
import { AddLootModal } from '../components/loot/AddLootModal';
import { ExportLootDrawer } from '../components/loot/ExportLootDrawer';
import { LootVerificationMatrix } from '../components/loot/LootVerificationMatrix';
import { toCsv } from '../utils/csv';
import { toast } from '../store/useToastStore';
import { confirmAction } from '../store/useConfirmStore';
import {
  CATEGORY_CREDENTIAL_TYPE,
  aggregateEvidenceItems,
  computeEvidenceMetrics,
  credentialToEvidenceItem,
  filterEvidenceItems,
  formatIsoTimestamp,
  lootItemToEvidenceItem,
  type EvidenceCategory,
  type VaultEvidenceItem,
} from '../components/loot/evidenceVaultModel';
import { EvidenceVaultToolbar } from '../components/loot/EvidenceVaultToolbar';
import { EvidenceVaultTable } from '../components/loot/EvidenceVaultTable';

export { formatIsoTimestamp, credentialToEvidenceItem, lootItemToEvidenceItem };
export type { EvidenceCategory, VaultEvidenceItem };

const PAGE_SIZE = 30;

export const EvidenceVaultPage: React.FC = () => {
  const [searchParams] = useSearchParams();

  const {
    machines,
    soundEnabled,
    credentials,
    lootItems,
    addCredential,
    addLootItem,
    setGlobalVars,
    restoreDanielSolves,
  } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      soundEnabled: s.soundEnabled,
      credentials: s.credentials,
      lootItems: s.lootItems,
      addCredential: s.addCredential,
      addLootItem: s.addLootItem,
      setGlobalVars: s.setGlobalVars,
      restoreDanielSolves: s.restoreDanielSolves,
    })),
  );

  const customLoot = useMemo<VaultEvidenceItem[]>(() => {
    const items = [
      ...[...credentials].reverse().map((c) => credentialToEvidenceItem(c, machines)),
      ...[...lootItems].reverse().map((l) => lootItemToEvidenceItem(l, machines)),
    ];
    return items.sort((a, b) => Date.parse(b.discoveredAt) - Date.parse(a.discoveredAt));
  }, [credentials, lootItems, machines]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<EvidenceCategory>('all');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [selectedTargetId, setSelectedTargetId] = useState<string>(() => {
    const t = searchParams.get('target');
    return t && machines.some((m) => m.id === t) ? t : 'all';
  });
  const appliedDeepLinkTargetRef = useRef<string | null>(selectedTargetId !== 'all' ? selectedTargetId : null);
  useEffect(() => {
    const t = searchParams.get('target');
    if (!t || appliedDeepLinkTargetRef.current === t) return;
    if (machines.some((m) => m.id === t)) {
      appliedDeepLinkTargetRef.current = t;
      setSelectedTargetId(t);
    }
  }, [searchParams, machines]);

  const [pageShown, setPageShown] = useState({ key: '', n: PAGE_SIZE });
  const [viewMode, setViewMode] = useState<'table' | 'timeline' | 'matrix'>('table');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [allRevealed, setAllRevealed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isExportDrawerOpen, setIsExportDrawerOpen] = useState(false);

  const evidenceItems = useMemo(() => aggregateEvidenceItems(machines, customLoot), [machines, customLoot]);
  const filteredItems = useMemo(
    () => filterEvidenceItems(evidenceItems, selectedCategory, selectedPlatform, selectedTargetId, searchQuery),
    [evidenceItems, selectedCategory, selectedPlatform, selectedTargetId, searchQuery],
  );
  const metrics = useMemo(() => computeEvidenceMetrics(evidenceItems), [evidenceItems]);

  const handleToggleReveal = useCallback(
    (id: string) => {
      setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
      if (soundEnabled) playCyberSound('toggle');
    },
    [soundEnabled],
  );

  const handleToggleAllRevealed = useCallback(() => {
    const nextState = !allRevealed;
    setAllRevealed(nextState);
    const updated: Record<string, boolean> = {};
    evidenceItems.forEach((i) => {
      updated[i.id] = nextState;
    });
    setRevealedIds(updated);
    if (soundEnabled) playCyberSound('toggle');
  }, [allRevealed, evidenceItems, soundEnabled]);

  const handleCopy = useCallback(
    async (text: string, id: string) => {
      const success = await safeCopyToClipboard(text);
      if (success) {
        setCopiedId(id);
        if (soundEnabled) playCyberSound('copy');
        setTimeout(() => setCopiedId(null), 1800);
      }
    },
    [soundEnabled],
  );

  const handleSaveCustomLoot = useCallback(
    (newItem: VaultEvidenceItem) => {
      const machineId = newItem.targetId && newItem.targetId !== 'global' ? newItem.targetId : undefined;
      const notes = newItem.notes || undefined;
      const credentialType = CATEGORY_CREDENTIAL_TYPE[newItem.category];
      if (credentialType) {
        addCredential({
          id: newItem.id,
          type: credentialType,
          username: newItem.username,
          secret: newItem.secret,
          sourceMachineId: machineId,
          notes,
          createdAt: newItem.discoveredAt,
        });
      } else {
        addLootItem({
          id: newItem.id,
          category: newItem.category === 'flag' || newItem.category === 'service' ? newItem.category : 'note',
          title: newItem.typeLabel,
          value: newItem.secret,
          username: newItem.username || undefined,
          notes,
          machineId,
          createdAt: newItem.discoveredAt,
        });
      }
    },
    [addCredential, addLootItem],
  );

  const handleDeleteCustomLoot = useCallback(
    async (id: string) => {
      const ok = await confirmAction({
        title: 'Delete this custom loot entry?',
        body: 'The entry will be permanently removed from the vault.',
        confirmLabel: 'Delete entry',
        tone: 'danger',
      });
      if (!ok) return;
      const { credentials: current, deleteCredential, deleteLootItem } = useCtfStore.getState();
      if (current.some((c) => c.id === id)) deleteCredential(id);
      else deleteLootItem(id);
      if (soundEnabled) playCyberSound('toggle');
    },
    [soundEnabled],
  );

  const handleUseInHud = useCallback(
    (item: VaultEvidenceItem) => {
      let domain: string | undefined;
      let username = item.username;
      if (username && username.includes('\\')) {
        const parts = username.split('\\');
        domain = parts[0];
        username = parts.slice(1).join('\\');
      }
      setGlobalVars({
        user: username || undefined,
        cred: item.secret || undefined,
        domain,
        targetIp: item.targetIp && item.targetIp !== '0.0.0.0' ? item.targetIp : undefined,
      });
      toast.success(`Active HUD variables updated: ${username || (item.secret ? item.secret.slice(0, 10) : 'cred')}`);
      if (soundEnabled) playCyberSound('engage');
    },
    [setGlobalVars, soundEnabled],
  );

  const handleExportCsv = useCallback(async () => {
    const hasSecrets = filteredItems.some((item) => Boolean(item.secret?.trim()));
    if (hasSecrets) {
      const ok = await confirmAction({
        title: 'Export unmasked secrets to CSV?',
        body: `This CSV contains ${filteredItems.length} vault entries including plaintext flags, passwords, hashes, or keys. Store the downloaded file securely.`,
        confirmLabel: 'Export CSV',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!ok) return;
    }

    const headers = ['Target', 'IP', 'Platform', 'Category', 'Type', 'Identity/Username', 'Secret', 'DiscoveredAt', 'Notes'];
    const rows = filteredItems.map((item) => [
      item.targetName,
      item.targetIp,
      item.platform,
      item.category,
      item.typeLabel,
      item.username,
      item.secret,
      item.discoveredAt,
      item.notes,
    ]);

    const blob = new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zerobox-evidence-vault-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (soundEnabled) playCyberSound('click');
  }, [filteredItems, soundEnabled]);

  const handleExportJson = useCallback(() => {
    const payload = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      evidenceCount: filteredItems.length,
      items: filteredItems,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zerobox-evidence-vault-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (soundEnabled) playCyberSound('click');
  }, [filteredItems, soundEnabled]);

  const activeFilterCount =
    (selectedCategory !== 'all' ? 1 : 0) + (selectedPlatform !== 'all' ? 1 : 0) + (selectedTargetId !== 'all' ? 1 : 0);

  const clearFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setSelectedPlatform('all');
    setSelectedTargetId('all');
  };

  const targetOptions = useMemo(
    () => [
      { value: 'all', label: 'All targets' },
      ...[...machines]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((m) => ({ value: m.id, label: m.name, description: m.platform })),
    ],
    [machines],
  );

  const platformOptions = [
    { value: 'all', label: 'All platforms' },
    ...(['HTB', 'THM', 'PG', 'VulnHub', 'Custom'] as Platform[]).map((p) => ({ value: p, label: p })),
  ];

  const statTiles: {
    label: string;
    value: number;
    category: EvidenceCategory;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    barClass: string;
  }[] = [
    { label: 'Total artifacts', value: metrics.total, category: 'all', icon: Database, tone: 'bg-accent/15 border-accent/30 text-accent', barClass: 'bg-accent' },
    { label: 'Flags captured', value: metrics.flags, category: 'flag', icon: Flag, tone: 'bg-callout-success-bg border-callout-success-border text-callout-success-fg', barClass: 'bg-callout-success-fg' },
    { label: 'Passwords', value: metrics.passwords, category: 'password', icon: KeyRound, tone: 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg', barClass: 'bg-callout-warn-fg' },
    { label: 'Hashes', value: metrics.hashes, category: 'hash', icon: Hash, tone: 'bg-callout-tip-bg border-callout-tip-border text-callout-tip-fg', barClass: 'bg-callout-tip-fg' },
    { label: 'SSH keys', value: metrics.keys, category: 'ssh_key', icon: Terminal, tone: 'bg-accent/15 border-accent/30 text-accent', barClass: 'bg-accent' },
    { label: 'Recon services', value: metrics.services, category: 'service', icon: Radar, tone: 'bg-surface-sunken border-subtle text-secondary', barClass: 'bg-cat-2-fg' },
  ];
  const categoryBreakdown = statTiles.filter((t) => t.category !== 'all' && t.value > 0);
  const breakdownTotal = categoryBreakdown.reduce((sum, t) => sum + t.value, 0);

  const filterKey = `${searchQuery}|${selectedCategory}|${selectedPlatform}|${selectedTargetId}`;
  const shownLimit = pageShown.key === filterKey ? pageShown.n : PAGE_SIZE;

  return (
    <div className="w-full space-y-6 font-sans text-primary pb-12" data-testid="evidence-vault-page">
      <PageHeader
        title="Evidence Vault"
        description="Credentials, flags, hashes, keys and recon findings across your targets."
        icon={<Database />}
        overflowAnchor="vault-menu"
        primaryAction={
          evidenceItems.length === 0 ? undefined : (
            <CyberButton
              variant="primary"
              size="md"
              className="max-sm:h-11 max-sm:flex-1"
              iconLeft={<Plus className="w-3.5 h-3.5" />}
              onClick={() => setIsAddModalOpen(true)}
              data-tour="vault-add"
            >
              Log evidence
            </CyberButton>
          )
        }
        actions={
          evidenceItems.length === 0 ? undefined : (
            <>
              <CyberButton
                variant="secondary"
                size="md"
                onClick={handleToggleAllRevealed}
                data-tour="vault-reveal"
                title={allRevealed ? 'Mask all secrets' : 'Reveal all secrets'}
                iconLeft={allRevealed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              >
                {allRevealed ? 'Mask all' : 'Reveal all'}
              </CyberButton>
              <CyberButton
                variant="secondary"
                size="md"
                onClick={() => setIsExportDrawerOpen(true)}
                data-tour="vault-export"
                title="Open the evidence exporter"
                iconLeft={<Download className="w-3.5 h-3.5" />}
              >
                Export loot
              </CyberButton>
            </>
          )
        }
        overflow={
          evidenceItems.length === 0
            ? undefined
            : [
                {
                  id: 'reveal',
                  label: allRevealed ? 'Mask all secrets' : 'Reveal all secrets',
                  icon: allRevealed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />,
                  onSelect: handleToggleAllRevealed,
                },
                {
                  id: 'export-drawer',
                  label: 'Export loot',
                  icon: <Download className="w-3.5 h-3.5" />,
                  onSelect: () => setIsExportDrawerOpen(true),
                },
                {
                  id: 'export-csv',
                  label: 'Download CSV',
                  icon: <Download className="w-3.5 h-3.5" />,
                  onSelect: handleExportCsv,
                },
                {
                  id: 'export-json',
                  label: 'Download JSON',
                  icon: <FileText className="w-3.5 h-3.5" />,
                  onSelect: handleExportJson,
                },
              ]
        }
      />

      {evidenceItems.length === 0 ? (
        <EmptyState
          icon={Database}
          headingAs="h2"
          title="Your vault is empty"
          description="Flags, credentials, hashes, SSH keys and recon findings collected across targets aggregate here automatically — masked by default and ready to export."
          action={{ label: 'Log new evidence', icon: Plus, onClick: () => setIsAddModalOpen(true) }}
          secondaryAction={{
            label: 'Load demo data',
            onClick: () => {
              void restoreDanielSolves();
              if (soundEnabled) playCyberSound('click');
            },
          }}
        />
      ) : (
        <>
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
              {statTiles.map((tile) => {
                const Icon = tile.icon;
                const isSelected = selectedCategory === tile.category;
                const isFilteredSelection = isSelected && tile.category !== 'all';
                const isEmptyTile = tile.value === 0 && tile.category !== 'all';
                return (
                  <button
                    key={tile.label}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedCategory(tile.category);
                      if (soundEnabled) playCyberSound('click');
                    }}
                    className={`px-2.5 py-2 sm:px-3 sm:py-2.5 rounded-xl border text-left interactive-surface active:scale-[0.97] cursor-pointer dashboard-float dashboard-float-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base ${
                      isFilteredSelection
                        ? 'border-accent bg-accent-muted shadow-xs'
                        : isEmptyTile
                          ? 'border-subtle/70 bg-surface-card/70 hover:bg-surface-card hover:border-strong'
                          : 'border-subtle bg-surface-card hover:border-strong'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className={`text-[11px] truncate ${isFilteredSelection ? 'text-primary font-medium' : 'text-muted'}`}>{tile.label}</div>
                        <div
                          className={`mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold font-mono tabular-nums ${
                            isFilteredSelection ? 'text-accent' : isEmptyTile ? 'text-muted' : 'text-primary'
                          }`}
                        >
                          {tile.value}
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-md border shrink-0 ${
                          isEmptyTile ? 'bg-surface-sunken border-subtle text-muted' : tile.tone
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            {breakdownTotal > 0 && (
              <div
                aria-hidden="true"
                className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken border border-subtle/60 gap-px"
              >
                {categoryBreakdown.map((seg) => (
                  <div
                    key={seg.category}
                    className={`h-full transition-[width] duration-300 ${seg.barClass}`}
                    style={{ width: `${(seg.value / breakdownTotal) * 100}%` }}
                  />
                ))}
              </div>
            )}
          </div>

          <EvidenceVaultToolbar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            selectedPlatform={selectedPlatform}
            setSelectedPlatform={setSelectedPlatform}
            selectedTargetId={selectedTargetId}
            setSelectedTargetId={setSelectedTargetId}
            viewMode={viewMode}
            setViewMode={setViewMode}
            activeFilterCount={activeFilterCount}
            clearFilters={clearFilters}
            targetOptions={targetOptions}
            platformOptions={platformOptions}
            soundEnabled={soundEnabled}
          />

          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={viewMode}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12, ease: EASE_OUT }}
            >
          {viewMode === 'timeline' ? (
            <LootTimeline
              items={filteredItems}
              revealedIds={revealedIds}
              onToggleReveal={handleToggleReveal}
              copiedId={copiedId}
              onCopy={handleCopy}
              onDeleteCustom={handleDeleteCustomLoot}
              soundEnabled={soundEnabled}
            />
          ) : viewMode === 'matrix' ? (
            <LootVerificationMatrix credentials={credentials} machines={machines} />
          ) : (
            <EvidenceVaultTable
              items={filteredItems}
              shownLimit={shownLimit}
              onShowMore={() => setPageShown({ key: filterKey, n: shownLimit + PAGE_SIZE })}
              revealedIds={revealedIds}
              allRevealed={allRevealed}
              onToggleReveal={handleToggleReveal}
              copiedId={copiedId}
              onCopy={handleCopy}
              onUseInHud={handleUseInHud}
              onDeleteCustom={handleDeleteCustomLoot}
              onClearFilters={clearFilters}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              soundEnabled={soundEnabled}
            />
          )}
            </m.div>
          </AnimatePresence>
        </>
      )}

      <AddLootModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={handleSaveCustomLoot}
        machines={machines}
        soundEnabled={soundEnabled}
      />

      <ExportLootDrawer
        isOpen={isExportDrawerOpen}
        onClose={() => setIsExportDrawerOpen(false)}
        items={evidenceItems}
        filteredItems={filteredItems}
        soundEnabled={soundEnabled}
      />
    </div>
  );
};
