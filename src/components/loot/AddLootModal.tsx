import React, { useState, useEffect, useId } from 'react';
import { Database, X, Sparkles, Terminal, Check } from 'lucide-react';
import { Machine } from '../../types';
import { VaultEvidenceItem, EvidenceCategory } from '../../pages/EvidenceVaultPage';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { identifyHash, getCrackingCommands } from '../../utils/hashIdentifier';
import { toast } from '../../store/useToastStore';
import { CyberSelect } from '../common/CyberSelect';
import { Modal } from '../common/Modal';
import { CyberButton } from '../common/CyberButton';
import { IconButton } from '../common/IconButton';

// A real catalog can list over a thousand machines; render a page of matches and ask for more typing.
const TARGET_OPTIONS_MAX_RENDERED = 50;

export interface AddLootModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (lootItem: VaultEvidenceItem) => void;
  machines: Machine[];
  defaultTargetId?: string;
  soundEnabled?: boolean;
}

export const AddLootModal: React.FC<AddLootModalProps> = ({
  isOpen,
  onClose,
  onSave,
  machines,
  defaultTargetId = '',
  soundEnabled = false,
}) => {
  const uid = useId();
  const targetFieldId = useId();
  const categoryFieldId = useId();
  const [targetId, setTargetId] = useState<string>(defaultTargetId);
  const [category, setCategory] = useState<EvidenceCategory>('password');
  const [username, setUsername] = useState<string>('');
  const [secret, setSecret] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const hashCandidates = React.useMemo(() => {
    return secret.trim() ? identifyHash(secret.trim()) : [];
  }, [secret]);

  const crackingCmds = React.useMemo(() => {
    return secret.trim() ? getCrackingCommands(secret.trim(), hashCandidates[0]) : {};
  }, [secret, hashCandidates]);

  const targetOptions = React.useMemo(
    () => [
      { value: '', label: 'Global (no target)' },
      ...machines.map((m) => ({
        value: m.id,
        label: `${m.name} (${m.ip || 'No IP'}) — ${m.platform}`,
      })),
    ],
    [machines]
  );

  const handleCopyCmd = async (cmd: string, type: string) => {
    await safeCopyToClipboard(cmd);
    setCopiedCmd(type);
    toast.success(`${type === 'hashcat' ? 'Hashcat' : 'John'} cracking command copied`);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  useEffect(() => {
    if (isOpen) {
      setTargetId(defaultTargetId);
      setCategory('password');
      setUsername('');
      setSecret('');
      setNotes('');
    }
  }, [isOpen, defaultTargetId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!secret.trim()) return;

    const target = machines.find((m) => m.id === targetId);

    const typeLabelMap: Record<EvidenceCategory, string> = {
      password: 'Password',
      hash: 'Hash',
      ssh_key: 'SSH Key',
      token: 'Access Token',
      flag: 'Custom Flag',
      service: 'Service Endpoint',
      all: 'Loot',
    };

    const newItem: VaultEvidenceItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      targetId: target ? target.id : 'global',
      targetName: target ? target.name : 'Global / Unscoped',
      targetIp: target ? (target.ip || '0.0.0.0') : '0.0.0.0',
      platform: target ? target.platform : 'HTB',
      category,
      typeLabel: typeLabelMap[category] || 'Custom Loot',
      username: username.trim(),
      secret: secret.trim(),
      discoveredAt: new Date().toISOString(),
      notes: notes.trim(),
      isCustom: true,
    };

    onSave(newItem);
    if (soundEnabled) playCyberSound('root');
    onClose();
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      labelledBy="add-loot-title"
      size="lg"
      panelClassName="bg-surface-elevated surface-elevated-depth"
    >
      <div className="flex flex-col">
        {/* Header */}
        <div className="modal-header-bar">
          <div className="flex items-center gap-2 font-semibold text-primary text-base tracking-[-0.01em]" id="add-loot-title">
            <Database className="w-4 h-4 text-accent" />
            <span>Log new evidence</span>
          </div>
          <IconButton
            variant="ghost"
            size="md"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="text-sm">
          <div className="p-5 space-y-4">
              {/* Target Selector */}
              <div>
                <label htmlFor={targetFieldId} className="block text-xs font-medium text-secondary mb-1">
                  Target machine
                </label>
                <CyberSelect
                  id={targetFieldId}
                  aria-label="Target machine"
                  value={targetId}
                  onChange={setTargetId}
                  options={targetOptions}
                  searchable
                  searchPlaceholder="Search machines..."
                  maxRendered={TARGET_OPTIONS_MAX_RENDERED}
                  size="md"
                  variant="default"
                  className="block w-full"
                  triggerClassName="h-auto py-2 rounded-lg"
                  menuClassName="!w-full !max-w-none"
                  soundEnabled={soundEnabled}
                />
              </div>

              {/* Category & Username Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={categoryFieldId} className="block text-xs font-medium text-secondary mb-1">
                    Category
                  </label>
                  <select
                    id={categoryFieldId}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as EvidenceCategory)}
                    className="control-input font-sans"
                  >
                    <option value="password">Password (plaintext)</option>
                    <option value="hash">Hash (NTLM, SHA, bcrypt)</option>
                    <option value="ssh_key">SSH private key</option>
                    <option value="token">Token, API key or secret</option>
                    <option value="flag">CTF flag proof</option>
                    <option value="service">Discovered service endpoint</option>
                  </select>
                </div>

                <div>
                  <label htmlFor={`${uid}-201`} className="block text-xs font-medium text-secondary mb-1">
                    Username or identity
                  </label>
                  <input id={`${uid}-201`}
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. Administrator, root"
                    className="control-input font-sans"
                  />
                </div>
              </div>

              {/* Secret Textarea */}
              <div>
                <label htmlFor={`${uid}-216`} className="block text-xs font-medium text-secondary mb-1">
                  Secret value or key <span className="text-callout-danger-fg">*</span>
                </label>
                <textarea id={`${uid}-216`}
                  required
                  rows={3}
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder="Paste password, hash string, or SSH private key..."
                  className="control-textarea font-mono tabular-nums resize-none"
                />
                {hashCandidates.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-lg bg-surface-base border border-subtle space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 font-medium text-primary">
                        <Sparkles className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                        <span>Format: <strong className="text-accent">{hashCandidates[0].name}</strong></span>
                        <span className="text-[11px] px-1.5 py-0.2 rounded bg-surface-sunken text-muted border border-subtle uppercase">
                          {hashCandidates[0].confidence} confidence
                        </span>
                      </div>
                    </div>
                    {(crackingCmds.hashcat || crackingCmds.john) && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-subtle/50">
                        {crackingCmds.hashcat && (
                          <button
                            type="button"
                            onClick={() => handleCopyCmd(crackingCmds.hashcat!, 'hashcat')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-sunken hover:bg-surface-hover border border-subtle text-[11px] font-mono text-secondary hover:text-accent cursor-pointer transition-colors active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
                            title={crackingCmds.hashcat}
                          >
                            {copiedCmd === 'hashcat' ? <Check className="w-3 h-3 text-callout-success-fg copy-pop" /> : <Terminal className="w-3 h-3" />}
                            <span>{copiedCmd === 'hashcat' ? 'Copied Hashcat' : 'Copy Hashcat'}</span>
                          </button>
                        )}
                        {crackingCmds.john && (
                          <button
                            type="button"
                            onClick={() => handleCopyCmd(crackingCmds.john!, 'john')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-sunken hover:bg-surface-hover border border-subtle text-[11px] font-mono text-secondary hover:text-accent cursor-pointer transition-colors active:scale-[0.97] [@media(pointer:coarse)]:min-h-11"
                            title={crackingCmds.john}
                          >
                            {copiedCmd === 'john' ? <Check className="w-3 h-3 text-callout-success-fg copy-pop" /> : <Terminal className="w-3 h-3" />}
                            <span>{copiedCmd === 'john' ? 'Copied John' : 'Copy John'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Tactical Notes */}
              <div>
                <label htmlFor={`${uid}-270`} className="block text-xs font-medium text-secondary mb-1">
                  Notes and context
                </label>
                <input id={`${uid}-270`}
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Dumped via Mimikatz sekurlsa::logonpasswords"
                  className="control-input font-sans"
                />
              </div>
          </div>

          {/* Actions */}
          <div className="modal-footer-bar">
            <CyberButton variant="secondary" size="md" onClick={onClose}>
              Cancel
            </CyberButton>
            <CyberButton type="submit" variant="primary" size="md">
              Save to Vault
            </CyberButton>
          </div>
        </form>
      </div>
    </Modal>
  );
};
