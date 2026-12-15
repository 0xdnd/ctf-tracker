import React from 'react';
import { Check, Copy, Search, Sliders, Zap } from 'lucide-react';
import { OsBadge } from '../common/OsBadge';
import {
  applyBypassEncoder,
  BypassEncoderType,
  ENCODER_OPTIONS,
  TacticalPayload,
} from '../../utils/payloadCrafterUtils';
import { playCyberSound } from '../../utils/helpers';
import type { GlobalVariables } from '../../types';
import { CyberButton } from '../common/CyberButton';
import { FilterChip } from '../common/FilterChip';

export type PayloadCategoryFilter = 'all' | 'revshell' | 'web' | 'msfvenom' | 'ad' | 'privesc';

const PAYLOAD_CATEGORIES: readonly { id: PayloadCategoryFilter; label: string }[] = [
  { id: 'all', label: 'ALL PAYLOADS' },
  { id: 'revshell', label: 'Reverse shells' },
  { id: 'web', label: 'WEB INJECTION' },
  { id: 'msfvenom', label: 'MSFVenom' },
  { id: 'ad', label: 'Active Directory' },
  { id: 'privesc', label: 'PrivEsc' },
];

interface ReconPayloadCrafterTabProps {
  globalVars: GlobalVariables;
  setGlobalVars: (patch: Partial<GlobalVariables>) => void;
  payloadTargetIp: string;
  selectedEncoder: BypassEncoderType;
  onSelectEncoder: (enc: BypassEncoderType) => void;
  payloadCategory: PayloadCategoryFilter;
  onSelectCategory: (cat: PayloadCategoryFilter) => void;
  payloadSearch: string;
  onPayloadSearchChange: (q: string) => void;
  filteredPayloads: TacticalPayload[];
  copiedPayloadKey: string | null;
  onCopyPayload: (text: string, key: string) => void;
  soundEnabled: boolean;
}

export const ReconPayloadCrafterTab: React.FC<ReconPayloadCrafterTabProps> = ({
  globalVars,
  setGlobalVars,
  payloadTargetIp,
  selectedEncoder,
  onSelectEncoder,
  payloadCategory,
  onSelectCategory,
  payloadSearch,
  onPayloadSearchChange,
  filteredPayloads,
  copiedPayloadKey,
  onCopyPayload,
  soundEnabled,
}) => (
  <div className="space-y-4">
    {/* Listener & Target HUD Bar */}
    <div className="p-3 rounded-xl bg-surface-sunken border border-subtle flex items-center justify-between flex-wrap gap-3 text-xs">
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-muted text-[11px] font-semibold">LHOST (TUN0):</span>
          <input
            id="recon-lhost-input"
            name="recon-lhost"
            aria-label="Attacker Host LHOST"
            type="text"
            value={globalVars.lhost}
            onChange={(e) => setGlobalVars({ lhost: e.target.value })}
            placeholder="10.10.14.X"
            className="control-input !h-7 !w-28 !bg-surface-card font-mono tabular-nums font-medium"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-tertiary text-[11px] font-semibold">LPORT:</span>
          <input
            id="recon-lport-input"
            name="recon-lport"
            aria-label="Attacker Port LPORT"
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={globalVars.lport}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '');
              if (!digits) {
                setGlobalVars({ lport: '' });
              } else {
                const num = parseInt(digits, 10);
                if (num <= 65535) {
                  setGlobalVars({ lport: String(num) });
                }
              }
            }}
            placeholder="4444"
            className="control-input !h-7 !w-16 !bg-surface-card font-mono tabular-nums font-medium"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-tertiary text-[11px] font-semibold">Target IP</span>
          <span className="px-2 py-1 rounded bg-surface-card border border-strong text-secondary font-mono tabular-nums font-medium text-xs">
            {payloadTargetIp}
          </span>
        </div>
      </div>

      <span className="text-[11px] text-muted">
        Parameters automatically interpolated in real time
      </span>
    </div>

    {/* Bypass Encoder Matrix Pills */}
    <div className="p-3 rounded-xl bg-surface-card border border-subtle space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-muted flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-muted" />
          REAL-TIME BYPASS ENCODER MATRIX:
        </span>
        <span className="text-[11px] text-secondary font-semibold">
          Active: {ENCODER_OPTIONS.find((e) => e.id === selectedEncoder)?.label}
        </span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {ENCODER_OPTIONS.map((enc) => {
          const isSelected = selectedEncoder === enc.id;
          return (
            <FilterChip
              key={enc.id}
              selected={isSelected}
              title={enc.description}
              label={
                <span className="inline-flex items-center gap-1">
                  <span>{enc.badge}</span>
                  <span className="text-[11px] opacity-80 hidden sm:inline">({enc.label})</span>
                </span>
              }
              onToggle={() => {
                onSelectEncoder(enc.id);
                if (soundEnabled) playCyberSound('click');
              }}
            />
          );
        })}
      </div>
    </div>

    {/* Category Filter & Search Bar */}
    <div className="flex items-center justify-between gap-3 flex-wrap text-xs">
      <div className="flex items-center gap-1.5 flex-wrap">
        {PAYLOAD_CATEGORIES.map((cat) => (
          <FilterChip
            key={cat.id}
            label={cat.label}
            selected={payloadCategory === cat.id}
            onToggle={() => onSelectCategory(cat.id)}
          />
        ))}
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
        <input
          id="recon-payload-search-input"
          name="recon-payload-search"
          aria-label="Search payloads"
          type="text"
          value={payloadSearch}
          onChange={(e) => onPayloadSearchChange(e.target.value)}
          placeholder="Search payloads..."
          className="control-input pl-8 w-44 sm:w-56"
        />
      </div>
    </div>

    {/* Payload Cards List */}
    <div className="space-y-3">
      {filteredPayloads.map((item) => {
        const rawCmd = item.commandTemplate;
        const encodedCmd = applyBypassEncoder(rawCmd, selectedEncoder);
        const isRawMode = selectedEncoder === 'raw';

        return (
          <div
            key={item.id}
            className="p-3.5 rounded-xl border border-subtle bg-surface-card space-y-2.5 hover:border-strong transition-colors"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-primary text-xs">{item.title}</span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-surface-sunken border border-subtle text-secondary font-semibold">
                  {item.subCategory}
                </span>
                {item.os && <OsBadge os={item.os} size="xs" />}
              </div>

              <div className="flex items-center gap-2">
                <CyberButton
                  variant="secondary"
                  size="sm"
                  onClick={() => onCopyPayload(rawCmd, item.id + '-raw')}
                  iconLeft={
                    copiedPayloadKey === item.id + '-raw' ? (
                      <Check className="w-3 h-3 text-callout-success-fg" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )
                  }
                >
                  {copiedPayloadKey === item.id + '-raw' ? 'COPIED RAW' : 'COPY RAW'}
                </CyberButton>

                <CyberButton
                  variant={copiedPayloadKey === item.id + '-enc' ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => onCopyPayload(encodedCmd, item.id + '-enc')}
                  className={
                    copiedPayloadKey === item.id + '-enc'
                      ? '!bg-callout-success-bg !border-callout-success-border !text-callout-success-fg'
                      : ''
                  }
                  iconLeft={copiedPayloadKey === item.id + '-enc' ? <Check className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                >
                  {copiedPayloadKey === item.id + '-enc'
                    ? 'COPIED!'
                    : isRawMode
                    ? 'COPY'
                    : `COPY [${selectedEncoder.toUpperCase()}]`}
                </CyberButton>
              </div>
            </div>

            <p className="text-[11px] text-muted leading-relaxed">{item.description}</p>

            <div className="p-2.5 rounded-lg bg-surface-inverse text-on-inverse font-mono tabular-nums text-[11px] overflow-x-auto whitespace-pre-wrap break-all">
              {encodedCmd}
            </div>
          </div>
        );
      })}

      {filteredPayloads.length === 0 && (
        <div className="p-8 text-center text-muted rounded-xl bg-surface-sunken border border-subtle">
          No tactical payloads match your query "{payloadSearch}".
        </div>
      )}
    </div>
  </div>
);
