import React, { useMemo, useState, useEffect } from 'react';
import { ShieldAlert, Lock } from 'lucide-react';
import { useCtfStore } from '../store/useCtfStore';
import { useShallow } from 'zustand/react/shallow';
import { PageHeader } from '../components/common/PageHeader';
import { CyberSelect } from '../components/common/CyberSelect';
import { PlatformBadge, PlatformIcon } from '../components/common/PlatformBadge';
import { OsBadge } from '../components/common/OsBadge';
import { PrivEscTriageTab } from '../components/automation/PrivEscTriageTab';
import { TOTAL_INDEXED_UNIX_BINARIES } from '../data/privescBinaries';

export const PrivEscPage: React.FC = () => {
  const {
    machines,
    selectedMachineId,
    activeTargetId,
    soundEnabled,
    addFinding,
    addCredential,
    updateMachine,
    isCatalogLoaded,
    loadCatalog,
  } = useCtfStore(
    useShallow((s) => ({
      machines: s.machines,
      selectedMachineId: s.selectedMachineId,
      activeTargetId: s.activeTargetId,
      soundEnabled: s.soundEnabled,
      addFinding: s.addFinding,
      addCredential: s.addCredential,
      updateMachine: s.updateMachine,
      isCatalogLoaded: s.isCatalogLoaded,
      loadCatalog: s.loadCatalog,
    }))
  );

  useEffect(() => {
    document.title = 'PrivEsc & PEAS Triage — Full-Path Reference | ZeroBox';
  }, []);

  useEffect(() => {
    if (!isCatalogLoaded) {
      void loadCatalog();
    }
  }, [isCatalogLoaded, loadCatalog]);

  const availableMachines = useMemo(() => machines.filter((m) => !m.isActive), [machines]);
  const [targetMachineId, setTargetMachineId] = useState<string>('');
  const [rawText, setRawText] = useState('');

  useEffect(() => {
    if (targetMachineId && availableMachines.some((m) => m.id === targetMachineId)) return;
    const selected = machines.find((m) => m.id === selectedMachineId && !m.isActive);
    const active = machines.find((m) => m.id === activeTargetId && !m.isActive);
    if (selected) setTargetMachineId(selected.id);
    else if (active) setTargetMachineId(active.id);
    else if (availableMachines.length > 0) setTargetMachineId(availableMachines[0].id);
  }, [selectedMachineId, activeTargetId, machines, availableMachines, targetMachineId]);

  const targetMachine = useMemo(
    () => availableMachines.find((m) => m.id === targetMachineId) || availableMachines[0],
    [availableMachines, targetMachineId]
  );

  const isTargetFrozen = targetMachine?.status === 'completed';

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12 text-sm">
      <PageHeader
        title="PrivEsc & PEAS Triage"
        description={`Paste LinPEAS, WinPEAS, sudo -l, SUID, getcap, or whoami /all for offline full-path analysis — or search ${TOTAL_INDEXED_UNIX_BINARIES} indexed Unix binaries.`}
      />

      {/* Target Workspace Selector Bar */}
      <div className="p-3 rounded-xl bg-surface-card border border-subtle flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-muted font-semibold">
            <ShieldAlert className="w-3.5 h-3.5 text-callout-warn-fg" />
            <span>Target workspace</span>
          </span>
          <CyberSelect
            value={targetMachine?.id ?? ''}
            onChange={setTargetMachineId}
            options={availableMachines.map((m) => ({
              value: m.id,
              label: `${m.status === 'completed' ? '🔒 ' : ''}${m.name} (${m.platform})`,
              icon: <PlatformIcon platform={m.platform} className="w-3.5 h-3.5" />,
              description: `${m.ip} · ${m.status.toUpperCase()}`,
            }))}
            searchable
            searchPlaceholder="Search machine workspace..."
            variant="card"
            size="xs"
            triggerClassName="py-1 px-2.5 bg-surface-sunken border-subtle font-semibold text-primary max-w-[280px]"
          />
          {isTargetFrozen && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg font-semibold">
              <Lock className="w-3 h-3" />
              <span>Solve frozen</span>
            </span>
          )}
        </div>

        {targetMachine && (
          <div className="flex items-center gap-2">
            <PlatformBadge platform={targetMachine.platform} size="sm" />
            <OsBadge os={targetMachine.os} size="xs" />
            <span className="text-muted text-[11px] font-mono tabular-nums">{targetMachine.ip}</span>
          </div>
        )}
      </div>

      <PrivEscTriageTab
        rawText={rawText}
        onRawTextChange={setRawText}
        targetMachine={targetMachine}
        isTargetFrozen={Boolean(isTargetFrozen)}
        soundEnabled={soundEnabled}
        onAddFinding={addFinding}
        onAddCredential={addCredential}
        onUpdateMachine={updateMachine}
      />
    </div>
  );
};
