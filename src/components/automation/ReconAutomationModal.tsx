import React, { useState, useMemo, useRef } from 'react';
import { m } from 'framer-motion';
import { Modal } from '../common/Modal';
import { 
  X, 
  Zap, 
  Terminal, 
  Check, 
  ShieldAlert, 
  Flame, 
  Cpu, 
  RotateCcw,
  Sparkles,
  ArrowRight,
  Upload,
  FileCode,
  Lock,
  Radio,
  AlertTriangle
} from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import { useShallow } from 'zustand/react/shallow';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { PlatformBadge, PlatformIcon } from '../common/PlatformBadge';
import { OsBadge } from '../common/OsBadge';
import { CyberSelect } from '../common/CyberSelect';
import { CyberButton } from '../common/CyberButton';
import { IconButton } from '../common/IconButton';
import { ScrollFade } from '../common/ScrollFade';
import { 
  detectAndParseScan, 
  ScanImportResult} from '../../utils/scanParserUtils';
import { 
  getTacticalPayloads, 
  BypassEncoderType} from '../../utils/payloadCrafterUtils';
import {
  SAMPLE_LINUX_SCAN,
  SAMPLE_WINDOWS_AD_SCAN,
  SAMPLE_RUSTSCAN,
  SAMPLE_NMAP_XML,
} from './reconAutomationSamples';
import { ReconPayloadCrafterTab, type PayloadCategoryFilter } from './ReconPayloadCrafterTab';
import { ReconExploitRulesTab } from './ReconExploitRulesTab';
import { PrivEscTriageTab } from './PrivEscTriageTab';
import { detectPrivEscHint, formatPrivEscHintLabel } from '../../utils/privescDetect';

export const ReconAutomationModal: React.FC = () => {
  const { 
    setReconAutomationModalOpen, 
    reconHandoff,
    clearReconHandoff,
    machines, 
    selectedMachineId, 
    activeTargetId,
    updateMachine,
    updateMachineStatus,
    setMachineOpenPorts,
    setChecklistItemStatus,
    addFinding,
    addCredential,
    globalVars,
    setGlobalVars,
    soundEnabled 
  } = useCtfStore(
    useShallow((s) => ({
      reconAutomationModalOpen: s.reconAutomationModalOpen,
      setReconAutomationModalOpen: s.setReconAutomationModalOpen,
      reconHandoff: s.reconHandoff,
      clearReconHandoff: s.clearReconHandoff,
      machines: s.machines,
      selectedMachineId: s.selectedMachineId,
      activeTargetId: s.activeTargetId,
      updateMachine: s.updateMachine,
      updateMachineStatus: s.updateMachineStatus,
      setMachineOpenPorts: s.setMachineOpenPorts,
      setChecklistItemStatus: s.setChecklistItemStatus,
      addFinding: s.addFinding,
      addCredential: s.addCredential,
      globalVars: s.globalVars,
      setGlobalVars: s.setGlobalVars,
      soundEnabled: s.soundEnabled,
    }))
  );

  const availableMachines = useMemo(() => {
    return machines.filter((m) => !m.isActive);
  }, [machines]);

  const [activeTab, setActiveTab] = useState<'parser' | 'privesc' | 'payloads' | 'rules'>('parser');
  const [scanText, setScanText] = useState('');
  const [privescText, setPrivescText] = useState('');
  const [targetMachineId, setTargetMachineId] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Payload Crafter state
  const [payloadCategory, setPayloadCategory] = useState<PayloadCategoryFilter>('all');
  const [selectedEncoder, setSelectedEncoder] = useState<BypassEncoderType>('raw');
  const [payloadSearch, setPayloadSearch] = useState('');
  const [copiedPayloadKey, setCopiedPayloadKey] = useState<string | null>(null);

  // Auto-initialize target machine selection only when unset/invalid and no explicit handoff target is pending
  React.useEffect(() => {
    if (reconHandoff?.machineId) return;
    if (targetMachineId && availableMachines.some((m) => m.id === targetMachineId)) return;
    const selected = machines.find((m) => m.id === selectedMachineId);
    const active = machines.find((m) => m.id === activeTargetId);
    if (selected && !selected.isActive) {
      setTargetMachineId(selected.id);
    } else if (active && !active.isActive) {
      setTargetMachineId(active.id);
    } else if (availableMachines.length > 0) {
      setTargetMachineId(availableMachines[0].id);
    }
  }, [reconHandoff?.machineId, selectedMachineId, activeTargetId, machines, availableMachines, targetMachineId]);

  const targetMachine = useMemo(() => {
    return availableMachines.find((m) => m.id === targetMachineId) || availableMachines[0];
  }, [availableMachines, targetMachineId]);

  // Frozen Solve Protection Guard: completed targets cannot be overwritten
  const isTargetFrozen = useMemo(() => {
    return targetMachine?.status === 'completed';
  }, [targetMachine]);

  // Consume transient handoff from TargetReconDropzone (never persisted to localStorage)
  React.useEffect(() => {
    if (!reconHandoff) return;
    setActiveTab(reconHandoff.tab);
    if (reconHandoff.tab === 'privesc') {
      setPrivescText(reconHandoff.text);
    } else {
      setScanText(reconHandoff.text);
    }
    if (reconHandoff.machineId && availableMachines.some((m) => m.id === reconHandoff.machineId)) {
      setTargetMachineId(reconHandoff.machineId);
    }
    clearReconHandoff();
  }, [reconHandoff, availableMachines, clearReconHandoff]);

  const detectedPrivEscInScanBox = useMemo(() => detectPrivEscHint(scanText), [scanText]);

  // Universal Auto-detecting Multi-Format Scan Parser Engine
  const parsedResults = useMemo<ScanImportResult | null>(() => {
    return detectAndParseScan(scanText);
  }, [scanText]);

  // Check if detected IP matches another machine in the catalog
  const autoMatchedTarget = useMemo(() => {
    if (!parsedResults?.detectedIp) return null;
    return availableMachines.find((m) => m.ip === parsedResults.detectedIp && m.id !== targetMachineId) || null;
  }, [parsedResults?.detectedIp, availableMachines, targetMachineId]);

  // Non-blocking heads-up when the scan's OS family (Windows vs Linux/Unix) disagrees with the target's saved OS
  const osMismatch = useMemo(() => {
    const family = (s?: string) => (/windows/i.test(s || '') ? 'windows' : /linux|unix|ubuntu|debian|bsd/i.test(s || '') ? 'unix' : '');
    const detected = family(parsedResults?.detectedOs);
    const saved = family(targetMachine?.os);
    return detected && saved && detected !== saved;
  }, [parsedResults?.detectedOs, targetMachine?.os]);

  const readBoundedScanFile = (file: File) => {
    const MAX_SCAN_FILE_BYTES = 3 * 1024 * 1024;
    const slice = file.size > MAX_SCAN_FILE_BYTES ? file.slice(0, MAX_SCAN_FILE_BYTES) : file;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) setScanText(content);
    };
    reader.readAsText(slice);
  };

  // File Drop Handler
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      readBoundedScanFile(files[0]);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      readBoundedScanFile(files[0]);
    }
  };

  // Safe Apply Automation to Target Machine (Guarded from mutating completed solves or active ToS-protected targets)
  const handleApplyToMachine = () => {
    if (!targetMachine || !parsedResults || isTargetFrozen || targetMachine.isActive) return;

    const portNumbers = parsedResults.ports.map(p => p.port);
    
    // Generate automated markdown summary
    const timestamp = new Date().toLocaleTimeString();
    const portSummary = parsedResults.ports.map(p => 
      `- **Port ${p.port}/${p.protocol}** (${p.service.toUpperCase()}): ${p.version}${p.cveNotes ? ` ➔ 🚨 *${p.cveNotes}*` : ''}`
    ).join('\n');

    const reconNotes = `\n\n### ⚡ Automated Scan Intake [${parsedResults.format.toUpperCase()}] (${timestamp})\n` +
      `- **Target Host**: ${parsedResults.detectedHost || targetMachine.ip}\n` +
      `- **${parsedResults.detectedOs ? 'Detected OS' : 'Machine OS'}**: ${parsedResults.detectedOs || targetMachine.os}\n` +
      `#### Open Services (${parsedResults.ports.length}):\n${portSummary}\n`;

    const existingNotes = targetMachine.quickNotes || '';
    const updatedNotes = existingNotes ? `${existingNotes}${reconNotes}` : reconNotes.trim();

    // 1. Update machine open ports & quick notes safely
    updateMachine(targetMachine.id, {
      openPorts: Array.from(new Set([...(targetMachine.openPorts || []), ...portNumbers])),
      quickNotes: updatedNotes,
    });

    // 2. Safely sync openPorts to machine checklist
    setMachineOpenPorts(targetMachine.id, portNumbers);

    // 3. Mark surface discovery checklist items done
    setChecklistItemStatus(targetMachine.id, 'p01-fast-syn', 'done');
    setChecklistItemStatus(targetMachine.id, 'p01-full-tcp', 'done');
    setChecklistItemStatus(targetMachine.id, 'p02-banner-grab', 'done');

    // 4. Advance status from backlog to recon if still in backlog
    if (targetMachine.status === 'backlog') {
      updateMachineStatus(targetMachine.id, 'recon');
    }

    setAppliedSuccess(true);
    if (soundEnabled) playCyberSound('flag');

    setTimeout(() => {
      setAppliedSuccess(false);
    }, 3000);
  };

  // Dynamic Tactical Payloads Catalog
  const payloadTargetIp = resolveMachineTargetIp(targetMachine, globalVars.targetIp) || '10.10.10.X';
  const lhost = globalVars.lhost || '10.10.14.X';
  const lport = globalVars.lport || '4444';

  const tacticalPayloads = useMemo(() => {
    return getTacticalPayloads({
      lhost,
      lport,
      targetIp: payloadTargetIp,
    });
  }, [lhost, lport, payloadTargetIp]);

  const filteredPayloads = useMemo(() => {
    return tacticalPayloads.filter((p) => {
      if (payloadCategory !== 'all' && p.category !== payloadCategory) return false;
      if (payloadSearch.trim()) {
        const query = payloadSearch.toLowerCase();
        return (
          p.title.toLowerCase().includes(query) ||
          p.subCategory.toLowerCase().includes(query) ||
          p.commandTemplate.toLowerCase().includes(query) ||
          p.description.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [tacticalPayloads, payloadCategory, payloadSearch]);

  const copyPayload = (text: string, key: string) => {
    void safeCopyToClipboard(text);
    setCopiedPayloadKey(key);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedPayloadKey(null), 2000);
  };

  return (
    <Modal
      open
      onClose={() => setReconAutomationModalOpen(false)}
      labelledBy="recon-automation-title"
      size="full"
      className="!bg-surface-inverse/75 backdrop-blur-md max-sm:!p-0"
      panelClassName="!max-w-5xl !shadow-2xl max-sm:!mx-0 max-sm:!rounded-none max-sm:!border-0 max-sm:!h-full max-sm:!max-h-none sm:h-[92dvh] sm:!max-h-[860px]"
    >
      <div className="flex flex-col h-full min-h-0">
        {/* Modal Header */}
        <div className="modal-header-bar !py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-surface-card border border-subtle flex items-center justify-center text-secondary">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="recon-automation-title" className="text-sm font-semibold text-primary">
                  ZEROBOX TACTICAL AUTOMATION HUB
                </h2>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-surface-card border border-subtle text-secondary font-semibold">
                  MULTI-FORMAT SCAN & PAYLOAD CRAFTER
                </span>
              </div>
              <p className="text-[11px] text-muted">
                Multi-format scan ingestion (XML, Nmap, Grepable, Rustscan), freeze-guarded auto-apply, and real-time bypass encoders.
              </p>
            </div>
          </div>

          <IconButton
            variant="surface"
            size="md"
            aria-label="Close automation hub"
            onClick={() => setReconAutomationModalOpen(false)}
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Target Machine Selection Bar */}
        <div className="flex-shrink-0 px-4 py-2.5 bg-surface-sunken border-b border-subtle flex items-center justify-between gap-4 flex-wrap text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-muted text-[11px] font-semibold">Target workspace</span>
            <CyberSelect
              value={targetMachineId}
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
              triggerClassName="py-1 px-2.5 bg-surface-card border-subtle font-semibold text-primary max-w-[280px]"
            />

            {isTargetFrozen && (
              <span className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg font-semibold">
                <Lock className="w-3 h-3 text-callout-warn-fg" />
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

        {/* Auto-detected Target Match Prompt */}
        {autoMatchedTarget && (
          <div className="flex-shrink-0 px-4 py-2 bg-accent-muted border-b border-subtle flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-secondary">
              <Radio className="w-4 h-4 text-muted" />
              <span>
                Detected IP <strong className="text-primary font-mono tabular-nums">{parsedResults?.detectedIp}</strong> matches catalog target <strong className="text-primary">{autoMatchedTarget.name}</strong> ({autoMatchedTarget.platform})
              </span>
            </div>
            <CyberButton
              variant="primary"
              size="sm"
              onClick={() => setTargetMachineId(autoMatchedTarget.id)}
              iconRight={<ArrowRight className="w-3 h-3" />}
            >
              Switch to {autoMatchedTarget.name}
            </CyberButton>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex-shrink-0 border-b border-subtle bg-surface-card px-4 pt-2 min-w-0">
          <ScrollFade fadeSize="2rem" className="max-w-full">
            <div
              role="tablist"
              aria-label="Recon automation sections"
              className="flex items-center gap-2 text-xs w-max"
            >
              {(() => {
                const order = ['parser', 'privesc', 'payloads', 'rules'] as const;
                const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
                  const idx = order.indexOf(activeTab);
                  if (idx === -1) return;
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
                    e.preventDefault();
                    const next =
                      e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                        ? order.length - 1
                        : (idx + (e.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length;
                    setActiveTab(order[next]);
                    const tablist = e.currentTarget.closest('[role="tablist"]');
                    const btns = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                    btns?.[next]?.focus();
                  }
                };
                return (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'parser'}
                      tabIndex={activeTab === 'parser' ? 0 : -1}
                      onKeyDown={onTabKeyDown}
                      onClick={() => setActiveTab('parser')}
                      className={`ui-focus-tight whitespace-nowrap px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-2 [@media(pointer:coarse)]:min-h-11 ${
                        activeTab === 'parser'
                          ? 'border-accent text-primary bg-accent-muted'
                          : 'border-transparent text-muted hover:text-primary'
                      }`}
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Nmap importer</span>
                      {parsedResults && parsedResults.ports.length > 0 && (
                        <span className="text-[11px] px-1.5 py-0.2 rounded-full bg-surface-sunken text-secondary font-semibold">
                          {parsedResults.ports.length} ports
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'privesc'}
                      tabIndex={activeTab === 'privesc' ? 0 : -1}
                      onKeyDown={onTabKeyDown}
                      onClick={() => setActiveTab('privesc')}
                      className={`ui-focus-tight whitespace-nowrap px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-2 [@media(pointer:coarse)]:min-h-11 ${
                        activeTab === 'privesc'
                          ? 'border-callout-warn-border text-callout-warn-fg bg-callout-warn-bg'
                          : 'border-transparent text-muted hover:text-primary'
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>PrivEsc &amp; PEAS</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'payloads'}
                      tabIndex={activeTab === 'payloads' ? 0 : -1}
                      onKeyDown={onTabKeyDown}
                      onClick={() => setActiveTab('payloads')}
                      className={`ui-focus-tight whitespace-nowrap px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-2 [@media(pointer:coarse)]:min-h-11 ${
                        activeTab === 'payloads'
                          ? 'border-callout-success-border text-callout-success-fg bg-callout-success-bg'
                          : 'border-transparent text-muted hover:text-primary'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>Payload crafter</span>
                      <span className="text-[11px] px-1.5 py-0.2 rounded-full bg-callout-success-bg text-callout-success-fg font-semibold">
                        {tacticalPayloads.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'rules'}
                      tabIndex={activeTab === 'rules' ? 0 : -1}
                      onKeyDown={onTabKeyDown}
                      onClick={() => setActiveTab('rules')}
                      className={`ui-focus-tight whitespace-nowrap px-3 py-2 border-b-2 font-semibold transition-colors flex items-center gap-2 [@media(pointer:coarse)]:min-h-11 ${
                        activeTab === 'rules'
                          ? 'border-accent text-primary bg-surface-sunken'
                          : 'border-transparent text-muted hover:text-primary'
                      }`}
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Exploit advisor</span>
                    </button>
                  </>
                );
              })()}
            </div>
          </ScrollFade>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs scrollbar-thin">
          {/* TAB 1: SCAN & NMAP IMPORTER */}
          {activeTab === 'parser' && (
            <div className="space-y-4">
              {detectedPrivEscInScanBox && (
                <div className="p-3 rounded-xl bg-callout-warn-bg border border-callout-warn-border flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-callout-warn-fg">
                    <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                    <span>
                      Detected <strong>{formatPrivEscHintLabel(detectedPrivEscInScanBox)}</strong> — triage full-path findings, SUID/capabilities, and WinPEAS vectors in the PrivEsc tab.
                    </span>
                  </div>
                  <CyberButton
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setPrivescText(scanText);
                      setScanText('');
                      setActiveTab('privesc');
                    }}
                    iconRight={<ArrowRight className="w-3 h-3" />}
                  >
                    Open in PrivEsc &amp; PEAS
                  </CyberButton>
                </div>
              )}
              {/* Controls bar */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-muted">Load samples</span>
                  <button
                    onClick={() => setScanText(SAMPLE_LINUX_SCAN)}
                    className="px-2.5 py-1 rounded-md bg-surface-sunken border border-subtle text-secondary hover:border-strong active:scale-[0.98] text-[11px] transition-[transform,background-color,border-color,color] flex items-center gap-1 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" /> Linux Lame
                  </button>
                  <button
                    onClick={() => setScanText(SAMPLE_WINDOWS_AD_SCAN)}
                    className="px-2.5 py-1 rounded-md bg-surface-sunken border border-subtle text-secondary hover:border-strong active:scale-[0.98] text-[11px] transition-[transform,background-color,border-color,color] flex items-center gap-1 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" /> Windows AD
                  </button>
                  <button
                    onClick={() => setScanText(SAMPLE_NMAP_XML)}
                    className="px-2.5 py-1 rounded-md bg-surface-sunken border border-subtle text-callout-success-fg hover:border-callout-success-border active:scale-[0.98] text-[11px] transition-[transform,background-color,border-color,color] flex items-center gap-1 font-semibold"
                  >
                    <FileCode className="w-3 h-3" /> Nmap XML
                  </button>
                  <button
                    onClick={() => setScanText(SAMPLE_RUSTSCAN)}
                    className="px-2.5 py-1 rounded-md bg-surface-sunken border border-subtle text-callout-warn-fg hover:border-callout-warn-border active:scale-[0.98] text-[11px] transition-[transform,background-color,border-color,color] flex items-center gap-1 font-semibold"
                  >
                    <Sparkles className="w-3 h-3" /> Rustscan
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="recon-file-input"
                    name="recon-file"
                    aria-label="Upload Scan Output File"
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept=".xml,.nmap,.gnmap,.txt,.log"
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-md bg-surface-sunken border border-subtle text-primary hover:border-strong active:scale-[0.98] text-[11px] flex items-center gap-1 transition-[transform,background-color,border-color,color]"
                  >
                    <Upload className="w-3 h-3 text-muted" /> Upload Scan
                  </button>

                  {scanText && (
                    <button
                      onClick={() => setScanText('')}
                      className="text-muted hover:text-callout-danger-fg active:scale-[0.98] text-[11px] flex items-center gap-1 transition-[transform,background-color,border-color,color] ml-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Drag & Drop Zone + Textarea */}
              <div 
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`relative rounded-xl transition-colors ${
                  isDragging 
                    ? 'ring-2 ring-accent bg-accent-muted' 
                    : ''
                }`}
              >
                <textarea
                  id="recon-scan-textarea"
                  name="recon-scan-text"
                  aria-label="Paste or drag-and-drop raw scan logs"
                  value={scanText}
                  onChange={(e) => setScanText(e.target.value)}
                  placeholder="Paste or drag-and-drop raw scan logs here... Supports Nmap XML, Standard Nmap (.nmap), Grepable (.gnmap), Rustscan, and raw port lists."
                  rows={6}
                  className="control-textarea px-3.5 py-2.5 rounded-xl font-mono shadow-inner leading-relaxed"
                />

                {isDragging && (
                  <div className="absolute inset-0 bg-surface-inverse/75 backdrop-blur-sm rounded-xl flex items-center justify-center pointer-events-none">
                    <div className="text-center text-on-inverse space-y-2">
                      <div className="w-12 h-12 mx-auto rounded-full bg-white/10 border border-white/25 ring-4 ring-white/10 flex items-center justify-center scale-105">
                        <Upload className="w-5 h-5" />
                      </div>
                      <p className="font-semibold text-sm">Drop scan file (.xml, .nmap, .gnmap, .txt) to parse</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Format Badge & Metadata Bar */}
              {parsedResults && (
                <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-lg bg-surface-sunken border border-subtle text-[11px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-muted font-semibold">Detected format</span>
                    <span className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                      parsedResults.format === 'nmap-xml'
                        ? 'bg-callout-success-bg border border-callout-success-border text-callout-success-fg'
                        : parsedResults.format === 'rustscan'
                        ? 'bg-callout-warn-bg border border-callout-warn-border text-callout-warn-fg'
                        : parsedResults.format === 'gnmap'
                        ? 'bg-surface-sunken border border-subtle text-secondary'
                        : 'bg-accent-muted border border-subtle text-secondary'
                    }`}>
                      {parsedResults.format}
                    </span>

                    {parsedResults.detectedIp && (
                      <span className="px-2 py-0.5 rounded bg-surface-card border border-subtle text-primary font-mono">
                        IP: {parsedResults.detectedIp}
                      </span>
                    )}

                    {parsedResults.detectedHost && (
                      <span className="px-2 py-0.5 rounded bg-surface-card border border-subtle text-primary">
                        HOST: {parsedResults.detectedHost}
                      </span>
                    )}

                    {parsedResults.detectedOs && (
                      <span className="px-2 py-0.5 rounded bg-surface-card border border-subtle text-primary">
                        OS: {parsedResults.detectedOs}
                      </span>
                    )}
                  </div>

                  <span className="text-muted">
                    Found <strong className="text-primary font-semibold">{parsedResults.ports.length}</strong> open ports
                  </span>
                </div>
              )}

              {/* Frozen Solve Banner Warning */}
              {isTargetFrozen && parsedResults && (
                <div className="p-3 rounded-xl bg-callout-warn-bg border border-callout-warn-border flex items-start gap-3 text-xs">
                  <AlertTriangle className="w-5 h-5 text-callout-warn-fg flex-shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-callout-warn-fg">
                      Target completed. Editing is locked.
                    </div>
                    <p className="text-callout-warn-fg leading-relaxed text-[11px]">
                      Target <strong className="text-primary font-semibold">{targetMachine?.name}</strong> is already marked completed.
                      Solve statuses, flags, and checklist milestones are strictly frozen to preserve operational integrity. 
                      To apply this scan, please select an in-progress or backlog target from the dropdown above.
                    </p>
                  </div>
                </div>
              )}

              {osMismatch && !isTargetFrozen && parsedResults && (
                <div role="status" data-testid="recon-os-mismatch" className="p-3 rounded-xl bg-callout-warn-bg border border-callout-warn-border flex items-start gap-3 text-xs">
                  <AlertTriangle className="w-4 h-4 text-callout-warn-fg flex-shrink-0 mt-0.5" />
                  <p className="text-callout-warn-fg leading-relaxed text-[11px]">
                    This scan detected <strong className="font-semibold">{parsedResults.detectedOs}</strong>, but{' '}
                    <strong className="font-semibold">{targetMachine?.name}</strong> is saved as{' '}
                    <strong className="font-semibold">{targetMachine?.os}</strong>. Check that you picked the right target before applying.
                  </p>
                </div>
              )}

              {/* Parser Output / Intelligence Dashboard */}
              {parsedResults && (
                <m.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 rounded-xl border border-subtle bg-surface-sunken/70 space-y-3.5"
                >
                  <div className="flex items-center justify-between border-b border-subtle/80 pb-2.5 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary text-sm">
                        DISCOVERED OPEN SERVICES ({parsedResults.ports.length})
                      </span>
                      {parsedResults.detectedOs && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-surface-card border border-subtle text-muted">
                          OS: {parsedResults.detectedOs}
                        </span>
                      )}
                    </div>

                    {/* Apply to Target Button with Frozen Solve Guard */}
                    <button
                      type="button"
                      disabled={isTargetFrozen || parsedResults.ports.length === 0}
                      onClick={handleApplyToMachine}
                      title={isTargetFrozen ? "Target is marked completed. Select an in-progress target." : undefined}
                      className={`px-3 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-[background-color,border-color,color,opacity,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-base disabled:opacity-45 disabled:cursor-not-allowed ${
                        isTargetFrozen
                          ? 'bg-surface-elevated text-muted border border-strong'
                          : appliedSuccess
                          ? 'bg-callout-success-fg text-on-accent active:scale-[0.97]'
                          : 'bg-accent hover:bg-accent-hover active:bg-accent-active text-on-accent active:scale-[0.97]'
                      }`}
                    >
                      {isTargetFrozen ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-tertiary" />
                          <span>Solve completed</span>
                        </>
                      ) : appliedSuccess ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>AUTO-APPLIED TO TARGET!</span>
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5" />
                          <span>APPLY TO {targetMachine?.name.toUpperCase()}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Ports Grid / Table */}
                  <div className="space-y-2">
                    {parsedResults.ports.map((p) => (
                      <div
                        key={p.port}
                        className="p-2.5 rounded-lg bg-surface-card border border-subtle/70 flex items-start justify-between gap-3 hover:border-strong transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-secondary text-sm">
                              {p.port}/{p.protocol}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-surface-sunken border border-subtle font-semibold text-[11px] text-primary">
                              {p.service}
                            </span>
                            <span className="text-muted text-xs">
                              {p.version}
                            </span>
                          </div>

                          {p.cveNotes && (
                            <div className="text-[11px] text-callout-danger-fg font-semibold flex items-center gap-1.5">
                              <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                              <span>{p.cveNotes}</span>
                            </div>
                          )}
                        </div>

                        {/* Suggested Automated Commands */}
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {p.suggestedTools.map((tool) => (
                            <span
                              key={tool}
                              className="text-[11px] px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-secondary"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </m.div>
              )}
            </div>
          )}

          {/* TAB 2: PRIVESC & PEAS TRIAGE */}
          {activeTab === 'privesc' && (
            <PrivEscTriageTab
              rawText={privescText}
              onRawTextChange={setPrivescText}
              targetMachine={targetMachine}
              isTargetFrozen={isTargetFrozen}
              soundEnabled={soundEnabled}
              onAddFinding={addFinding}
              onAddCredential={addCredential}
              onUpdateMachine={updateMachine}
            />
          )}

          {/* TAB 3: TACTICAL PAYLOAD CRAFTER */}
          {activeTab === 'payloads' && (
            <ReconPayloadCrafterTab
              globalVars={globalVars}
              setGlobalVars={setGlobalVars}
              payloadTargetIp={payloadTargetIp}
              selectedEncoder={selectedEncoder}
              onSelectEncoder={setSelectedEncoder}
              payloadCategory={payloadCategory}
              onSelectCategory={setPayloadCategory}
              payloadSearch={payloadSearch}
              onPayloadSearchChange={setPayloadSearch}
              filteredPayloads={filteredPayloads}
              copiedPayloadKey={copiedPayloadKey}
              onCopyPayload={copyPayload}
              soundEnabled={soundEnabled}
            />
          )}

          {/* TAB 3: EXPLOIT RULE ADVISOR */}
          {activeTab === 'rules' && <ReconExploitRulesTab />}
        </div>

        {/* Modal Footer */}
        <div className="modal-footer-bar !justify-between text-xs">
          <span className="text-[11px] text-muted">
            Press <kbd className="px-1.5 py-0.5 rounded-md bg-surface-card border border-subtle text-primary">ESC</kbd> to close
          </span>

          <CyberButton variant="secondary" size="md" onClick={() => setReconAutomationModalOpen(false)}>
            Close
          </CyberButton>
        </div>
      </div>
    </Modal>
  );
};
