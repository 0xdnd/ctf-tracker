import type { Credential, CredentialType, LootItem, Machine, Platform } from '../../types';

export type EvidenceCategory = 'all' | 'flag' | 'password' | 'hash' | 'ssh_key' | 'token' | 'service';

export interface VaultEvidenceItem {
  id: string;
  targetId: string;
  targetName: string;
  targetIp: string;
  platform: Platform;
  category: EvidenceCategory;
  typeLabel: string;
  username: string;
  secret: string;
  discoveredAt: string;
  notes: string;
  isCustom?: boolean;
}

export const EVIDENCE_CATEGORIES: readonly EvidenceCategory[] = [
  'all',
  'flag',
  'password',
  'hash',
  'ssh_key',
  'token',
  'service',
];

export const CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  all: 'All',
  flag: 'Flags',
  password: 'Passwords',
  hash: 'Hashes',
  ssh_key: 'SSH keys',
  token: 'Tokens',
  service: 'Services',
};

export const CATEGORY_CREDENTIAL_TYPE: Partial<Record<EvidenceCategory, CredentialType>> = {
  password: 'password',
  hash: 'hash',
  ssh_key: 'key',
  token: 'token',
};

const CREDENTIAL_CATEGORY: Record<CredentialType, EvidenceCategory> = {
  password: 'password',
  hash: 'hash',
  key: 'ssh_key',
  token: 'token',
  ticket: 'token',
  other: 'token',
};

const CREDENTIAL_TYPE_LABEL: Record<CredentialType, string> = {
  password: 'Password',
  hash: 'Hash',
  key: 'SSH Key',
  token: 'Access Token',
  ticket: 'Ticket',
  other: 'Credential',
};

export const formatIsoTimestamp = (dateInput: string | number | Date): string => {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 'UNKNOWN';
  return d.toISOString().replace('T', ' ').substring(0, 19) + 'Z';
};

export const getCategoryVariant = (category: EvidenceCategory): 'success' | 'neutral' | 'info' | 'warning' => {
  switch (category) {
    case 'flag':
      return 'success';
    case 'password':
      return 'warning';
    case 'ssh_key':
    case 'token':
      return 'info';
    default:
      return 'neutral';
  }
};

const resolveEvidenceTarget = (machines: Machine[], machineId?: string) => {
  const m = machineId ? machines.find((x) => x.id === machineId) : undefined;
  return {
    targetId: m ? m.id : 'global',
    targetName: m ? m.name : 'Global / Unscoped',
    targetIp: m ? m.ip || '0.0.0.0' : '0.0.0.0',
    platform: (m ? m.platform : 'HTB') as Platform,
  };
};

export const credentialToEvidenceItem = (c: Credential, machines: Machine[]): VaultEvidenceItem => ({
  id: c.id,
  ...resolveEvidenceTarget(machines, c.sourceMachineId),
  category: CREDENTIAL_CATEGORY[c.type],
  typeLabel: CREDENTIAL_TYPE_LABEL[c.type],
  username: c.domain && c.username ? `${c.domain}\\${c.username}` : c.username,
  secret: c.secret,
  discoveredAt: c.createdAt,
  notes: c.notes ?? '',
  isCustom: true,
});

export const lootItemToEvidenceItem = (l: LootItem, machines: Machine[]): VaultEvidenceItem => ({
  id: l.id,
  ...resolveEvidenceTarget(machines, l.machineId),
  category: l.category === 'service' ? 'service' : 'flag',
  typeLabel: l.title,
  username: l.username ?? '',
  secret: l.value,
  discoveredAt: l.createdAt,
  notes: l.notes ?? '',
  isCustom: true,
});

export function aggregateEvidenceItems(
  machines: Machine[],
  customLoot: VaultEvidenceItem[],
): VaultEvidenceItem[] {
  const items: VaultEvidenceItem[] = [];

  machines.forEach((m) => {
    if (m.userFlag || m.userPwnedAt) {
      items.push({
        id: `${m.id}-flag-user`,
        targetId: m.id,
        targetName: m.name,
        targetIp: m.ip,
        platform: m.platform,
        category: 'flag',
        typeLabel: 'User Flag',
        username: 'user',
        secret: m.userFlag || 'FLAG_CAPTURED',
        discoveredAt: m.userPwnedAt || m.updatedAt || new Date().toISOString(),
        notes: 'Standard user foothold proof captured on target',
      });
    }

    if (m.rootFlag || m.rootPwnedAt) {
      items.push({
        id: `${m.id}-flag-root`,
        targetId: m.id,
        targetName: m.name,
        targetIp: m.ip,
        platform: m.platform,
        category: 'flag',
        typeLabel: 'Root Flag',
        username: m.os === 'Windows' ? 'SYSTEM' : 'root',
        secret: m.rootFlag || 'FLAG_CAPTURED',
        discoveredAt: m.rootPwnedAt || m.updatedAt || new Date().toISOString(),
        notes: 'System/Root administrative proof captured on target',
      });
    }

    if (m.services && m.services.length > 0) {
      m.services.forEach((s) => {
        items.push({
          id: `${m.id}-svc-${s.port}-${s.protocol}`,
          targetId: m.id,
          targetName: m.name,
          targetIp: m.ip,
          platform: m.platform,
          category: 'service',
          typeLabel: `${s.protocol.toUpperCase()} ${s.port}`,
          username: s.service,
          secret: s.version || `${s.service} (port ${s.port})`,
          discoveredAt: m.updatedAt || new Date().toISOString(),
          notes: s.cveNotes || s.suggestedTools?.join(', ') || 'Discovered target service port',
        });
      });
    }
  });

  customLoot.forEach((cl) => items.push(cl));
  return items;
}

export function filterEvidenceItems(
  items: VaultEvidenceItem[],
  category: EvidenceCategory,
  platform: string,
  targetId: string,
  searchQuery: string,
): VaultEvidenceItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (platform !== 'all' && item.platform !== platform) return false;
    if (targetId !== 'all' && item.targetId !== targetId) return false;
    if (q) {
      return (
        item.targetName.toLowerCase().includes(q) ||
        item.targetIp.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        item.secret.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.typeLabel.toLowerCase().includes(q)
      );
    }
    return true;
  });
}

export function computeEvidenceMetrics(items: VaultEvidenceItem[]) {
  let flags = 0;
  let passwords = 0;
  let hashes = 0;
  let keys = 0;
  let tokens = 0;
  let services = 0;

  items.forEach((item) => {
    if (item.category === 'flag') flags++;
    else if (item.category === 'password') passwords++;
    else if (item.category === 'hash') hashes++;
    else if (item.category === 'ssh_key') keys++;
    else if (item.category === 'token') tokens++;
    else if (item.category === 'service') services++;
  });

  return { total: items.length, flags, passwords, hashes, keys, tokens, services };
}
