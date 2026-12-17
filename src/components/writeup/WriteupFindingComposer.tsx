import React, { useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { ShieldAlert, X } from 'lucide-react';
import type { FindingSeverityOption, StructuredFindingInput } from '../../utils/writeupTemplates';
import { CyberButton } from '../common/CyberButton';

const SEVERITIES: readonly { value: FindingSeverityOption; activeClass: string }[] = [
  { value: 'Critical', activeClass: 'bg-callout-danger-bg border-callout-danger-border text-callout-danger-fg' },
  { value: 'High', activeClass: 'bg-callout-warn-bg border-callout-warn-border text-callout-warn-fg' },
  { value: 'Medium', activeClass: 'bg-accent-muted border-accent text-accent' },
  { value: 'Low', activeClass: 'bg-callout-success-bg border-callout-success-border text-callout-success-fg' },
  { value: 'Info', activeClass: 'bg-surface-hover border-strong text-primary' },
];

const POC_LANGS = ['bash', 'python', 'powershell', 'http', 'sql', 'text'] as const;

const INPUT_CLS = 'control-input !h-8 !bg-surface-sunken text-xs';

interface WriteupFindingComposerProps {
  defaultAsset?: string;
  onInsert: (values: StructuredFindingInput) => void;
  onCancel: () => void;
}

export const WriteupFindingComposer: React.FC<WriteupFindingComposerProps> = ({
  defaultAsset = '',
  onInsert,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<FindingSeverityOption>('High');
  const [cweCve, setCweCve] = useState('');
  const [cvss, setCvss] = useState('');
  const [affectedAsset, setAffectedAsset] = useState(defaultAsset);
  const [impact, setImpact] = useState('');
  const [pocLang, setPocLang] = useState<string>('bash');
  const [pocCommand, setPocCommand] = useState('');
  const [remediation, setRemediation] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onInsert({
      title,
      severity,
      cweCve,
      cvss,
      affectedAsset,
      impact,
      pocLang,
      pocCommand,
      remediation,
    });
  };

  const trapRef = useFocusTrap<HTMLFormElement>({
    isActive: true,
    onClose: onCancel,
    autoFocusFirst: false,
  });

  return (
    <form
      ref={trapRef}
      role="dialog"
      aria-modal="true"
      onSubmit={handleSubmit}
      data-testid="finding-composer-form"
      aria-label="Add structured finding"
      className="popover-enter rounded-xl border border-strong bg-surface-elevated p-3 shadow-xl space-y-2.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
          <ShieldAlert className="w-3.5 h-3.5 text-callout-danger-fg" aria-hidden="true" />
          New Structured Finding
        </span>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close finding composer"
          className="p-1 rounded text-muted hover:text-primary hover:bg-surface-hover cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Finding title (e.g. IDOR on /api/reports)"
          aria-label="Finding title"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- opened explicitly by user click
          autoFocus
          className={INPUT_CLS}
        />

        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Finding severity">
          {SEVERITIES.map((sev) => {
            const active = severity === sev.value;
            return (
              <button
                key={sev.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSeverity(sev.value)}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? sev.activeClass : 'border-subtle bg-surface-sunken text-secondary hover:text-primary'
                }`}
              >
                {sev.value}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <input
            type="text"
            value={affectedAsset}
            onChange={(e) => setAffectedAsset(e.target.value)}
            placeholder="Affected asset (e.g. http://10.10.10.1/login)"
            aria-label="Affected asset"
            className={`${INPUT_CLS} font-mono`}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={cweCve}
              onChange={(e) => setCweCve(e.target.value)}
              placeholder="CWE / CVE"
              aria-label="CWE or CVE"
              className={`${INPUT_CLS} font-mono`}
            />
            <input
              type="text"
              value={cvss}
              onChange={(e) => setCvss(e.target.value)}
              placeholder="CVSS (opt.)"
              aria-label="CVSS score (optional)"
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>

        <input
          type="text"
          value={impact}
          onChange={(e) => setImpact(e.target.value)}
          placeholder="Impact (what an attacker can achieve)"
          aria-label="Finding impact"
          className={INPUT_CLS}
        />

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted">PoC command / payload</span>
            <select
              value={pocLang}
              onChange={(e) => setPocLang(e.target.value)}
              aria-label="PoC language"
              className="control-input !h-7 !w-auto !px-1.5 !bg-surface-sunken text-[11px] font-mono text-secondary"
            >
              {POC_LANGS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
          <textarea
            value={pocCommand}
            onChange={(e) => setPocCommand(e.target.value)}
            rows={2}
            placeholder="curl -s http://10.10.10.1/api/reports/1"
            aria-label="PoC command"
            className="control-textarea !bg-surface-sunken text-xs font-mono resize-y"
            spellCheck={false}
          />
        </div>

        <input
          type="text"
          value={remediation}
          onChange={(e) => setRemediation(e.target.value)}
          placeholder="Recommended remediation"
          aria-label="Finding remediation"
          className={INPUT_CLS}
        />
      </div>

      <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-subtle">
        <CyberButton type="button" variant="secondary" size="xs" onClick={onCancel}>
          Cancel
        </CyberButton>
        <CyberButton type="submit" variant="primary" size="xs" data-testid="finding-composer-submit">
          Insert Finding
        </CyberButton>
      </div>
    </form>
  );
};
