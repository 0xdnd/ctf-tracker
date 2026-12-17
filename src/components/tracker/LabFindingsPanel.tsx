import React, { useState, useId } from 'react';
import { AlertOctagon, Plus, Edit2, Trash2, ChevronDown } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { Machine, LabFinding, NewLabFindingInput, FindingSeverity } from '../../types';
import { playCyberSound } from '../../utils/helpers';
import { CyberButton } from '../common/CyberButton';
import { CompactIconButton } from '../common/CompactIconButton';

interface LabFindingsPanelProps {
  machine: Machine;
  className?: string;
}

const SEVERITY_COLORS: Record<FindingSeverity, { bg: string; text: string; border: string }> = {
  critical: { bg: 'bg-callout-danger-bg', text: 'text-callout-danger-fg', border: 'border-callout-danger-border' },
  high: { bg: 'bg-callout-warn-bg', text: 'text-callout-warn-fg', border: 'border-callout-warn-border' },
  medium: { bg: 'bg-callout-tip-bg', text: 'text-callout-tip-fg', border: 'border-callout-tip-border' },
  low: { bg: 'bg-callout-info-bg', text: 'text-callout-info-fg', border: 'border-callout-info-border' },
  info: { bg: 'bg-surface-sunken', text: 'text-secondary', border: 'border-subtle' },
};

export const LabFindingsPanel: React.FC<LabFindingsPanelProps> = ({ machine, className = '' }) => {
  const uid = useId();
  const addFinding = useCtfStore((s) => s.addFinding);
  const updateFinding = useCtfStore((s) => s.updateFinding);
  const removeFinding = useCtfStore((s) => s.removeFinding);
  const soundEnabled = useCtfStore((s) => s.soundEnabled);

  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formSeverity, setFormSeverity] = useState<FindingSeverity>('high');
  const [formCvss, setFormCvss] = useState<string>('8.0');
  const [formCweCve, setFormCweCve] = useState('');
  const [formService, setFormService] = useState('');
  const [formRepro, setFormRepro] = useState('');
  const [formRemediation, setFormRemediation] = useState('');

  const findings = machine.findings || [];

  const resetForm = () => {
    setFormTitle('');
    setFormSeverity('high');
    setFormCvss('8.0');
    setFormCweCve('');
    setFormService('');
    setFormRepro('');
    setFormRemediation('');
    setIsAdding(false);
    setEditingId(null);
  };

  const startEdit = (finding: LabFinding) => {
    setFormTitle(finding.title);
    setFormSeverity(finding.severity);
    setFormCvss(finding.cvssScore !== undefined ? String(finding.cvssScore) : '');
    setFormCweCve(finding.cweCve || '');
    setFormService(finding.affectedService || '');
    setFormRepro(finding.repro || '');
    setFormRemediation(finding.remediation || '');
    setEditingId(finding.id);
    setIsAdding(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    const parsedCvss = formCvss.trim() ? parseFloat(formCvss) : undefined;
    const input: NewLabFindingInput = {
      title: formTitle.trim(),
      severity: formSeverity,
      cvssScore: isNaN(parsedCvss as number) ? undefined : parsedCvss,
      cweCve: formCweCve.trim() || undefined,
      affectedService: formService.trim() || undefined,
      repro: formRepro.trim() || undefined,
      remediation: formRemediation.trim() || undefined,
    };

    if (editingId) {
      updateFinding(machine.id, editingId, input);
    } else {
      addFinding(machine.id, input);
    }

    if (soundEnabled) playCyberSound('root');
    resetForm();
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className={`rounded-xl border border-subtle bg-surface-card surface-card-depth p-4 space-y-4 ${className}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-callout-warn-fg" />
          <h3 className="text-xs font-semibold text-primary">Vulnerability Findings ({findings.length})</h3>
        </div>

        {!isAdding && !editingId && (
          <CyberButton
            variant="primary"
            size="sm"
            iconLeft={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setIsAdding(true)}
          >
            Add Finding
          </CyberButton>
        )}
      </div>

      {/* Form (Add or Edit) */}
      {(isAdding || editingId) && (
        <form onSubmit={handleSubmit} className="p-3.5 rounded-lg border border-subtle bg-surface-sunken space-y-3">
          <div className="text-xs font-semibold text-primary">
            {editingId ? 'Edit Finding' : 'Record New Vulnerability Finding'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${uid}-123`} className="text-[11px] font-medium text-secondary block mb-1">Finding Title *</label>
              <input id={`${uid}-123`}
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Remote Code Execution via Log4Shell"
                className="control-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor={`${uid}-136`} className="text-[11px] font-medium text-secondary block mb-1">Severity</label>
                <select id={`${uid}-136`}
                  value={formSeverity}
                  onChange={(e) => setFormSeverity(e.target.value as FindingSeverity)}
                  className="control-input px-2 cursor-pointer"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                  <option value="info">Info</option>
                </select>
              </div>

              <div>
                <label htmlFor={`${uid}-151`} className="text-[11px] font-medium text-secondary block mb-1">CVSS Score (0-10)</label>
                <input id={`${uid}-151`}
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  value={formCvss}
                  onChange={(e) => setFormCvss(e.target.value)}
                  placeholder="8.8"
                  className="control-input font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${uid}-168`} className="text-[11px] font-medium text-secondary block mb-1">CWE / CVE identifier</label>
              <input id={`${uid}-168`}
                type="text"
                value={formCweCve}
                onChange={(e) => setFormCweCve(e.target.value)}
                placeholder="CVE-2021-44228 / CWE-78"
                className="control-input font-mono"
              />
            </div>

            <div>
              <label htmlFor={`${uid}-179`} className="text-[11px] font-medium text-secondary block mb-1">Affected Service</label>
              <input id={`${uid}-179`}
                type="text"
                value={formService}
                onChange={(e) => setFormService(e.target.value)}
                placeholder="Apache Solr (port 8983)"
                className="control-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${uid}-191`} className="text-[11px] font-medium text-secondary block mb-1">Proof of Concept / Repro Steps</label>
            <textarea id={`${uid}-191`}
              rows={2}
              value={formRepro}
              onChange={(e) => setFormRepro(e.target.value)}
              placeholder="Detailed commands, HTTP requests, or exploitation payload..."
              className="control-textarea font-mono resize-y"
            />
          </div>

          <div>
            <label htmlFor={`${uid}-202`} className="text-[11px] font-medium text-secondary block mb-1">Remediation Guidance</label>
            <textarea id={`${uid}-202`}
              rows={2}
              value={formRemediation}
              onChange={(e) => setFormRemediation(e.target.value)}
              placeholder="Recommended fix, patch, configuration change, or firewall rule..."
              className="control-textarea resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <CyberButton
              variant="ghost"
              size="sm"
              onClick={resetForm}
            >
              Cancel
            </CyberButton>
            <CyberButton
              type="submit"
              variant="primary"
              size="sm"
            >
              {editingId ? 'Update Finding' : 'Save Finding'}
            </CyberButton>
          </div>
        </form>
      )}

      {/* Findings List */}
      {findings.length === 0 && !isAdding && !editingId ? (
        <div className="text-center py-6 text-xs text-muted">
          No security findings documented for this machine yet. Click "Add Finding" to document verified exploits.
        </div>
      ) : (
        <div className="space-y-2">
          {findings.map((f) => {
            const isExpanded = Boolean(expandedIds[f.id]);
            const badge = SEVERITY_COLORS[f.severity] || SEVERITY_COLORS.info;

            return (
              <div key={f.id} className="rounded-lg border border-subtle bg-surface-sunken/40 overflow-hidden">
                <div className="p-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(f.id)}
                    className="flex items-start gap-2 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <ChevronDown
                      className={`w-4 h-4 text-muted mt-0.5 flex-shrink-0 transition-transform duration-150 ${isExpanded ? 'rotate-0' : '-rotate-90'}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-primary">{f.title}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-bold uppercase border ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {f.severity}
                        </span>
                        {f.cvssScore !== undefined && (
                          <span className="font-mono text-[11px] text-muted">CVSS {f.cvssScore.toFixed(1)}</span>
                        )}
                        {f.cweCve && <span className="font-mono text-[11px] text-accent">{f.cweCve}</span>}
                      </div>
                      {f.affectedService && (
                        <div className="text-[11px] text-muted mt-0.5">Service: {f.affectedService}</div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <CompactIconButton
                      tone="muted"
                      onClick={() => startEdit(f)}
                      title="Edit finding"
                      aria-label={`Edit finding ${f.title}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </CompactIconButton>
                    <CompactIconButton
                      tone="danger"
                      onClick={() => removeFinding(machine.id, f.id)}
                      title="Delete finding"
                      aria-label={`Delete finding ${f.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </CompactIconButton>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    if (el) el.inert = !isExpanded;
                  }}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 invisible'
                  }`}
                >
                  <div className="overflow-hidden">
                  <div className="px-3.5 pb-3.5 pt-1 space-y-2 border-t border-subtle/40 text-xs">
                    {f.repro && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-secondary">Proof of Concept:</span>
                        <pre className="p-2 rounded bg-surface-card border border-subtle text-primary font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                          {f.repro}
                        </pre>
                      </div>
                    )}
                    {f.remediation && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-semibold text-secondary">Remediation:</span>
                        <div className="p-2 rounded bg-surface-card border border-subtle text-muted text-xs">
                          {f.remediation}
                        </div>
                      </div>
                    )}
                  </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
