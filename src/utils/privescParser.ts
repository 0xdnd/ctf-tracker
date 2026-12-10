/**
 * Linear, ReDoS-safe, offline privilege-escalation audit parser for ZeroBox.
 * Supports LinPEAS (ANSI + plain), WinPEAS (ANSI + plain), `sudo -l`, SUID/SGID listings,
 * `getcap -r /` capabilities, `whoami /all` / `whoami /priv`, `id` groups, cron/writable files,
 * internal listening ports, and exposed credential artifacts.
 *
 * Security & Performance Guardrails:
 * - Enforces MAX_PRIVESC_INPUT_BYTES (3 MB) and MAX_PRIVESC_LINE_LENGTH (2,048 chars).
 * - Strictly linear line-by-line scanning with non-backtracking patterns.
 * - Extracts ANSI Red-on-Yellow / Red PEAS confidence BEFORE stripping escape codes.
 * - POSIX-quotes non-standard extracted paths to prevent clipboard command injection.
 */

import {
  BinaryAuditProfile,
  BinaryCommandAudit,
  BinaryContext,
  STANDARD_OS_SUID_BINARIES,
  buildBinaryReferenceUrl,
  buildFullPathAuditCommands,
  extractBinaryBasename,
  isNonStandardBinaryPath,
  resolveUnixBinary,
} from '../data/privescBinaries';
import { allowedSudoCommandLine, buildEscalationSteps, buildSpecialEscalation } from '../data/privescNextSteps';
import type { SpecialEscalationKind } from '../data/privescNextSteps';
import { WINDOWS_PRIVESC_RULES } from '../data/winPeasRules';
import { detectPrivEscHint, quotePosixPath, stripAnsiQuick } from './privescDetect';
import type { FindingSeverity } from '../types/findings';

export const MAX_PRIVESC_INPUT_BYTES = 3 * 1024 * 1024;
export const MAX_PRIVESC_LINE_LENGTH = 2048;
export const MAX_FINDINGS_OUTPUT = 120;

export type PrivEscFormat =
  | 'linpeas'
  | 'winpeas'
  | 'sudo-l'
  | 'suid-list'
  | 'capabilities'
  | 'whoami-priv'
  | 'mixed-privesc';

export type PrivEscOs = 'linux' | 'windows' | 'unknown';

export type AnsiConfidence = '95-pe' | 'high' | 'medium';

export type PrivEscCategory =
  | 'sudo'
  | 'suid'
  | 'capabilities'
  | 'linux-group'
  | 'writable-cron'
  | 'token-privilege'
  | 'windows-service'
  | 'registry-policy'
  | 'windows-group'
  | 'credential-artifact'
  | 'peas-highlight';

export interface PrivEscFinding {
  id: string;
  title: string;
  severity: FindingSeverity;
  category: PrivEscCategory;
  binaryName?: string;
  normalizedFrom?: string;
  fullPath?: string;
  isCustomPath?: boolean;
  needsPathWarning?: boolean;
  context?: BinaryContext;
  /** Fixed arguments from the sudo rule, when the finding is a sudo rule. */
  sudoArgs?: string;
  evidenceLine: string;
  ansiConfidence?: AnsiConfidence;
  explanation: string;
  fullPathSummary: string;
  remediation: string;
  referenceUrl?: string;
  technique?: string;
  commands: BinaryCommandAudit[];
}

export interface InternalPortFinding {
  port: number;
  protocol: 'tcp' | 'udp';
  address: string;
  process?: string;
  evidenceLine: string;
}

export interface ExtractedCredArtifact {
  id: string;
  type: 'password' | 'hash' | 'key';
  username: string;
  secret: string;
  label: string;
  sourceLine: string;
}

export interface PrivEscParseResult {
  format: PrivEscFormat;
  os: PrivEscOs;
  truncated: boolean;
  totalLines: number;
  findings: PrivEscFinding[];
  internalPorts: InternalPortFinding[];
  extractedCreds: ExtractedCredArtifact[];
  counts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
  };
}

type ParserSection =
  | 'general'
  | 'suid'
  | 'capabilities'
  | 'sudo'
  | 'cron'
  | 'writable'
  | 'ports'
  | 'users'
  | 'windows-services'
  | 'windows-tokens'
  | 'windows-creds';

const SEVERITY_RANK: Record<FindingSeverity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

const DANGEROUS_LINUX_GROUPS: Record<string, { severity: FindingSeverity; explanation: string; remediation: string }> = {
  docker: {
    severity: 'critical',
    explanation: 'Members of the `docker` group hold root-equivalent control over the Docker daemon and host filesystem mounts.',
    remediation: 'Remove non-admin users from the `docker` group or migrate to rootless Docker.',
  },
  lxd: {
    severity: 'critical',
    explanation: 'Members of the `lxd` group can create privileged containers with host root filesystem mounts.',
    remediation: 'Restrict `lxd` group membership exclusively to trusted system administrators.',
  },
  lxc: {
    severity: 'critical',
    explanation: 'Members of the `lxc` group can manage privileged host containers with root-level host access.',
    remediation: 'Restrict `lxc` group membership exclusively to trusted system administrators.',
  },
  disk: {
    severity: 'critical',
    explanation: 'The `disk` group grants direct read/write access to raw block devices (e.g., `/dev/sda1`), bypassing filesystem permissions.',
    remediation: 'Remove standard users from the `disk` group immediately.',
  },
  shadow: {
    severity: 'high',
    explanation: 'The `shadow` group grants read access to `/etc/shadow`, exposing salted password hashes for offline auditing.',
    remediation: 'Remove non-essential accounts from the `shadow` group.',
  },
  adm: {
    severity: 'medium',
    explanation: 'The `adm` group grants read access to system logs under `/var/log`, which frequently reveal credentials or internal paths.',
    remediation: 'Limit `adm` membership to dedicated log-monitoring accounts.',
  },
  staff: {
    severity: 'medium',
    explanation: 'On Debian/Ubuntu hosts, `staff` members can write to `/usr/local/bin` and `/usr/local/lib`, creating `$PATH` and library hijack risks.',
    remediation: 'Remove unprivileged users from `staff` and verify `/usr/local/bin` ownership.',
  },
  wheel: {
    severity: 'medium',
    explanation: 'Members of `wheel` are commonly authorized to elevate via `sudo` or `su`.',
    remediation: 'Review `/etc/sudoers` rules granting privileges to `%wheel`.',
  },
  sudo: {
    severity: 'medium',
    explanation: 'Members of `sudo` are authorized to run privileged commands; verify exact policies via `sudo -l`.',
    remediation: 'Enforce least-privilege per-command rules rather than broad `%sudo` grants.',
  },
};

const GROUP_ESCALATION: Record<string, SpecialEscalationKind> = {
  docker: 'docker-group',
  lxd: 'lxd-group',
  lxc: 'lxd-group',
  disk: 'disk-group',
};

function writableFileEscalation(filePath: string): SpecialEscalationKind {
  if (filePath === '/etc/passwd') return 'writable-passwd';
  if (filePath === '/etc/shadow') return 'writable-shadow';
  if (filePath.startsWith('/etc/sudoers')) return 'writable-sudoers';
  return 'writable-cron';
}

const HIGH_RISK_CAPABILITIES: Record<string, { severity: FindingSeverity; reason: string }> = {
  cap_setuid: { severity: 'critical', reason: 'Permits calling setuid(0) to transition process UID directly to root.' },
  cap_setgid: { severity: 'high', reason: 'Permits transitioning GID to privileged groups such as root or shadow.' },
  cap_dac_override: { severity: 'critical', reason: 'Bypasses file read, write, and execute permission checks across the filesystem.' },
  cap_dac_read_search: { severity: 'high', reason: 'Bypasses file read and directory search permissions, exposing /etc/shadow and root keys.' },
  cap_sys_admin: { severity: 'critical', reason: 'Broad administrative kernel capability (equivalent to near-root across mounts/namespaces).' },
  cap_sys_ptrace: { severity: 'high', reason: 'Allows inspecting and attaching to privileged processes via ptrace.' },
  cap_chown: { severity: 'high', reason: 'Allows changing ownership of arbitrary system files (e.g., /etc/shadow or /etc/passwd).' },
  cap_fowner: { severity: 'high', reason: 'Bypasses file-owner checks for permission changes (chmod/utime) on arbitrary files.' },
  cap_sys_module: { severity: 'critical', reason: 'Allows loading and unloading arbitrary Linux kernel modules.' },
  cap_net_raw: { severity: 'medium', reason: 'Permits raw packet capture/injection on local network interfaces.' },
};

/** Detects LinPEAS/WinPEAS ANSI severity tags BEFORE ANSI escape sequences are stripped. */
export function detectAnsiConfidence(rawLine: string): AnsiConfidence | undefined {
  // Check escape SGR params linearly
  // eslint-disable-next-line no-control-regex
  const re = /\x1b\[([0-9;]+)m/g;
  let match: RegExpExecArray | null;
  let best: AnsiConfidence | undefined;

  while ((match = re.exec(rawLine)) !== null) {
    const codes = match[1].split(';');
    const hasRed = codes.includes('31') || codes.includes('91');
    const hasYellowBg = codes.includes('103') || codes.includes('43');
    const hasYellowFg = codes.includes('33') || codes.includes('93');

    if (hasRed && hasYellowBg) return '95-pe';
    if (hasRed && !best) best = 'high';
    else if (hasYellowFg && !best) best = 'medium';
  }
  return best;
}

function detectSectionChange(cleanLine: string, current: ParserSection): ParserSection {
  if (!cleanLine) return current;
  const isBanner =
    cleanLine.includes('════') ||
    cleanLine.startsWith('╔') ||
    cleanLine.startsWith('===') ||
    cleanLine.startsWith('#') ||
    cleanLine.startsWith('$');
  const lower = cleanLine.toLowerCase();

  if (isBanner || lower.startsWith('╚') || lower.startsWith('[')) {
    if (lower.includes('suid') || lower.includes('sgid') || (lower.includes('find ') && lower.includes('-perm'))) {
      return 'suid';
    }
    if (lower.includes('capabilit') || lower.includes('getcap')) return 'capabilities';
    if (lower.includes('checking sudo') || lower.includes('sudo -l') || lower.includes('sudoers')) return 'sudo';
    if (lower.includes('cron') || lower.includes('timer')) return 'cron';
    if (lower.includes('writable') || lower.includes('interesting files')) return 'writable';
    if (lower.includes('active ports') || lower.includes('listening') || lower.includes('open ports')) return 'ports';
    if (lower.includes('user info') || lower.includes('users with console') || lower.includes('basic information')) return 'users';
    if (lower.includes('services information') || lower.includes('modifiable services') || lower.includes('unquoted')) return 'windows-services';
    if (lower.includes('token privileges') || lower.includes('privileges information')) return 'windows-tokens';
    if (lower.includes('autologon') || lower.includes('credential') || lower.includes('passwords')) return 'windows-creds';
  }
  return current;
}

function makeFindingId(prefix: string, key: string): string {
  const slug = key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${prefix}-${slug || 'item'}`;
}

function upsertFinding(map: Map<string, PrivEscFinding>, dedupeKey: string, next: PrivEscFinding): void {
  const existing = map.get(dedupeKey);
  if (!existing) {
    if (map.size < MAX_FINDINGS_OUTPUT) {
      map.set(dedupeKey, next);
    }
    return;
  }
  // Keep higher severity or richer command set
  const betterSeverity =
    SEVERITY_RANK[next.severity] > SEVERITY_RANK[existing.severity] ? next.severity : existing.severity;
  const betterConfidence =
    next.ansiConfidence === '95-pe' || !existing.ansiConfidence ? next.ansiConfidence : existing.ansiConfidence;
  const mergedCommands = next.commands.length > existing.commands.length ? next.commands : existing.commands;
  map.set(dedupeKey, {
    ...existing,
    severity: betterSeverity,
    ansiConfidence: betterConfidence,
    commands: mergedCommands,
  });
}

function buildBinaryFinding(params: {
  profile: BinaryAuditProfile | null;
  fullPath: string;
  context: BinaryContext;
  category: PrivEscCategory;
  severity: FindingSeverity;
  title: string;
  evidenceLine: string;
  ansiConfidence?: AnsiConfidence;
  explanation: string;
  remediation: string;
  technique: string;
  capability?: string;
  sudoArgs?: string;
  hasNoPasswd?: boolean;
  runAs?: string;
}): PrivEscFinding {
  const { quoted, needsWarning } = quotePosixPath(params.fullPath);
  const customPath = isNonStandardBinaryPath(params.fullPath);
  const commands = [
    ...buildEscalationSteps(params.profile, params.fullPath, params.context, {
      sudoArgs: params.sudoArgs,
      hasNoPasswd: params.hasNoPasswd,
      runAs: params.runAs,
      capability: params.capability,
    }),
    ...buildFullPathAuditCommands(params.profile, params.fullPath, params.context, {
      capability: params.capability,
      sudoArgs: params.sudoArgs,
    }),
  ];
  const binName = params.profile?.name ?? extractBinaryBasename(params.fullPath);

  const fullPathSummary = customPath
    ? `Non-standard custom path (${params.fullPath}) outside /usr/bin and /bin — invoke or inspect via exact path ${quoted} to avoid $PATH shadowing and verify whether this is a custom build or local wrapper.`
    : `Exact path ${params.fullPath} — ${params.context === 'sudo' ? 'sudoers matches canonical paths strictly' : params.context === 'cap' ? 'Linux capabilities bind to this specific file inode' : 'the SUID/SGID mode bit lives on this specific file inode'}. Always reference ${quoted} directly.`;

  return {
    id: makeFindingId(params.category, `${binName}-${params.fullPath}`),
    title: params.title,
    severity: params.severity,
    category: params.category,
    binaryName: binName,
    normalizedFrom: params.profile?.normalizedFrom,
    fullPath: params.fullPath,
    isCustomPath: customPath,
    needsPathWarning: needsWarning,
    context: params.context,
    sudoArgs: params.sudoArgs,
    evidenceLine: params.evidenceLine,
    ansiConfidence: params.ansiConfidence,
    explanation: params.explanation,
    fullPathSummary,
    remediation: params.remediation,
    referenceUrl: params.profile ? buildBinaryReferenceUrl(params.profile.name, params.context) : undefined,
    technique: params.technique,
    commands,
  };
}

function parseSudoLine(cleanLine: string, ansi: AnsiConfidence | undefined, findings: Map<string, PrivEscFinding>): boolean {
  // env_keep+=LD_PRELOAD / LD_LIBRARY_PATH
  if (/env_keep\s*\+?=\s*.*(?:LD_PRELOAD|LD_LIBRARY_PATH)/i.test(cleanLine)) {
    const isPreload = /LD_PRELOAD/i.test(cleanLine);
    upsertFinding(findings, `sudo-env-${isPreload ? 'ld-preload' : 'ld-lib'}`, {
      id: makeFindingId('sudo', isPreload ? 'ld-preload' : 'ld-library-path'),
      title: `sudo env_keep preserves ${isPreload ? 'LD_PRELOAD' : 'LD_LIBRARY_PATH'}`,
      severity: 'critical',
      category: 'sudo',
      evidenceLine: cleanLine,
      ansiConfidence: ansi,
      explanation: `sudoers explicitly preserves ${isPreload ? 'LD_PRELOAD' : 'LD_LIBRARY_PATH'} across privileged execution, allowing dynamic linker injection into any allowed sudo binary.`,
      fullPathSummary: 'Any full-path command permitted in `sudo -l` can inherit the preserved linker variable unless statically linked.',
      remediation: 'Remove `LD_PRELOAD` and `LD_LIBRARY_PATH` from `Defaults env_keep` in `/etc/sudoers` and keep `Defaults env_reset` enabled.',
      technique: 'Dynamic Linker Hijacking (T1574.006)',
      commands: [
        ...buildSpecialEscalation(isPreload ? 'ld-preload' : 'ld-library-path'),
        {
          context: 'lib-load',
          kind: 'verify',
          label: 'Audit sudoers Defaults & Linked Libraries',
          command: 'sudo -l && ldd /path/to/allowed-binary',
          howItWorks: 'Verifies `env_keep` is active and confirms the permitted sudo binary is dynamically linked.',
          fullPathWhy: 'Run `ldd` against the exact full path listed in `sudo -l` to confirm dynamic linking rather than checking an unrelated copy in `$PATH`.',
          needsPathWarning: false,
        },
      ],
    });
    return true;
  }

  // Standard sudo -l rule: (root) NOPASSWD: /usr/bin/find, /usr/bin/vim
  const ruleMatch = /^\s*\(([^)]+)\)\s+(?:(NOPASSWD|PASSWD|SETENV|NOSETENV):\s*)*(.+)$/.exec(cleanLine);
  if (!ruleMatch) return false;

  const runAs = ruleMatch[1].trim();
  const hasNoPasswd = /\bNOPASSWD\s*:/i.test(cleanLine);
  const hasSetEnv = /\bSETENV\s*:/i.test(cleanLine);
  const targetPart = ruleMatch[3].trim();

  // Check blanket ALL grant
  if (/^(?:ALL|\/bin\/sh|\/bin\/bash)$/i.test(targetPart) || /\bALL\b/.test(targetPart) && !targetPart.includes('/')) {
    upsertFinding(findings, `sudo-all-${runAs}`, {
      id: makeFindingId('sudo', `all-${runAs}`),
      title: `Unrestricted sudo (${runAs}) ${hasNoPasswd ? 'NOPASSWD: ' : ''}${targetPart}`,
      severity: 'critical',
      category: 'sudo',
      evidenceLine: cleanLine,
      ansiConfidence: ansi,
      explanation: `Account is authorized to run ALL commands as \`${runAs}\`${hasNoPasswd ? ' without entering a password' : ''}.`,
      fullPathSummary: 'Blanket `ALL` removes all path restrictions—any full path or shell binary can be executed directly under `sudo`.',
      remediation: 'Replace `ALL` in `/etc/sudoers` with explicit, non-interactive full-path commands and remove `NOPASSWD`.',
      technique: 'Sudo Unrestricted Privilege Grant (T1548.003)',
      commands: [
        ...buildSpecialEscalation('sudo-all', { runAs, allowedCommand: targetPart }),
        {
          context: 'sudo',
          kind: 'verify',
          label: 'Audit Current sudo Policy',
          command: 'sudo -l',
          howItWorks: 'Confirms whether password prompts, `runas` target, or `Defaults` restrictions apply.',
          fullPathWhy: 'Even with `ALL`, specifying `/bin/sh` or `/usr/bin/id` by full path guarantees deterministic verification.',
          needsPathWarning: false,
        },
      ],
    });
    return true;
  }

  // Split comma-separated command specs in a single sudo -l line
  const specs = targetPart.split(',').map((s) => s.trim()).filter(Boolean);
  let matchedAny = false;

  for (const spec of specs) {
    // Strip optional tags like NOPASSWD: or SETENV: repeated per item
    const cleanedSpec = spec.replace(/^(?:(?:NOPASSWD|PASSWD|SETENV|NOSETENV):\s*)+/i, '').trim();
    const pathMatch = /^(\/[^\s,;]+)(?:\s+(.*))?$/.exec(cleanedSpec);
    if (!pathMatch) continue;

    const fullPath = pathMatch[1];
    const sudoArgs = pathMatch[2]?.trim();
    const hasWildcard = Boolean(sudoArgs && sudoArgs.includes('*'));
    const profile = resolveUnixBinary(fullPath);
    const isDirectSudoAbuse = Boolean(profile && profile.contexts.includes('sudo'));
    const customPath = isNonStandardBinaryPath(fullPath);

    let severity: FindingSeverity = 'medium';
    if (hasNoPasswd && (isDirectSudoAbuse || hasSetEnv || customPath || hasWildcard)) {
      severity = 'critical';
    } else if (isDirectSudoAbuse || hasSetEnv || customPath || hasWildcard) {
      severity = 'high';
    }

    const tags: string[] = [];
    if (hasNoPasswd) tags.push('NOPASSWD');
    if (hasSetEnv) tags.push('SETENV');
    if (hasWildcard) tags.push('WILDCARD');
    if (customPath) tags.push('CUSTOM PATH');

    const title = `sudo (${runAs}) ${tags.length ? `[${tags.join(' · ')}] ` : ''}${fullPath}`;
    const explanation = profile
      ? `${profile.riskSummary}${hasWildcard ? ' Wildcard arguments (`*`) further widen option/argument injection risk.' : ''}${hasSetEnv ? ' `SETENV` allows passing attacker-controlled environment variables.' : ''}`
      : `Non-catalog binary permitted via sudo (${fullPath}). Inspect script contents, file write permissions, relative command calls ($PATH), and library imports.`;

    const finding = buildBinaryFinding({
      profile,
      fullPath,
      context: 'sudo',
      category: 'sudo',
      severity,
      title,
      evidenceLine: cleanLine,
      ansiConfidence: ansi,
      explanation,
      remediation: profile?.remediation ?? `Verify ownership/permissions on ${fullPath} and remove unnecessary sudoers grants via visudo.`,
      technique: 'Sudo Policy Misconfiguration (T1548.003)',
      sudoArgs,
      hasNoPasswd,
      runAs,
    });

    upsertFinding(findings, `sudo:${fullPath}`, finding);
    matchedAny = true;
  }

  return matchedAny;
}

function parseCapabilitiesLine(cleanLine: string, ansi: AnsiConfidence | undefined, findings: Map<string, PrivEscFinding>): boolean {
  // Matches both `getcap` formats (including optional trailing LinPEAS comments/notes):
  //   /usr/bin/python3.11 = cap_setuid+ep
  //   /usr/bin/python3.11 cap_setuid=ep  (note...)
  const capMatch = /^\s*(\/[^\s]+)\s+(?:=\s*)?((?:cap_[a-z_]+(?:,cap_[a-z_]+)*[=+][eip]+(?:\s+|$))+)/i.exec(
    cleanLine.replace(/\s+(?:#|--->|\().*$/, '')
  );
  if (!capMatch) return false;

  const fullPath = capMatch[1];
  const capExpr = capMatch[2].trim();
  const capTokens = capExpr.toLowerCase().match(/cap_[a-z_]+/g) || [];
  if (capTokens.length === 0) return false;

  let highestSev: FindingSeverity = 'medium';
  const capReasons: string[] = [];
  for (const cap of capTokens) {
    const info = HIGH_RISK_CAPABILITIES[cap];
    if (info) {
      capReasons.push(`${cap}: ${info.reason}`);
      if (SEVERITY_RANK[info.severity] > SEVERITY_RANK[highestSev]) {
        highestSev = info.severity;
      }
    }
  }

  const profile = resolveUnixBinary(fullPath);
  const explanation =
    capReasons.length > 0
      ? `${capReasons.join(' ')}${profile ? ` ${profile.riskSummary}` : ''}`
      : `File capabilities (${capExpr}) assigned directly to ${fullPath}. Audit whether the binary needs elevated kernel rights.`;

  const finding = buildBinaryFinding({
    profile,
    fullPath,
    context: 'cap',
    category: 'capabilities',
    severity: ansi === '95-pe' ? 'critical' : highestSev,
    title: `Capability ${capExpr} on ${fullPath}`,
    evidenceLine: cleanLine,
    ansiConfidence: ansi,
    explanation,
    remediation: `Clear unnecessary file capabilities with \`sudo setcap -r ${quotePosixPath(fullPath).quoted}\` and audit why the binary required them.`,
    technique: 'Linux File Capabilities Abuse (T1548)',
    capability: capExpr,
  });

  upsertFinding(findings, `cap:${fullPath}`, finding);
  return true;
}

function parseSuidLine(
  cleanLine: string,
  section: ParserSection,
  isStandaloneSuidList: boolean,
  ansi: AnsiConfidence | undefined,
  findings: Map<string, PrivEscFinding>
): boolean {
  let fullPath: string | null = null;
  let isSgidOnly = false;

  // Match `ls -la` SUID/SGID line, including trailing LinPEAS annotations like `(Unknown SUID binary!)` or `---> ...`:
  //   -rwsr-xr-x 1 root root 54K Jan 10 2025 /usr/local/bin/python3.11 (Unknown SUID binary!)
  const lsMatch =
    /^(-[r-][w-][sS][r-][w-][xst-][r-][w-][xst-]|-[r-][w-][x-][r-][w-][sS][r-][w-][xst-])\s+\d+\s+\S+\s+\S+.*?\s(\/\S+)(?:\s+->\s+\S+)?(?:\s+(?:\(.*|--->.*))?$/.exec(
      cleanLine
    );
  if (lsMatch) {
    isSgidOnly = !/[sS]/.test(lsMatch[1].charAt(3));
    fullPath = lsMatch[2];
  } else if (section === 'suid' || isStandaloneSuidList) {
    // Match bare path line from `find / -perm -4000 2>/dev/null` or LinPEAS SUID list
    const bareMatch = /^\s*(?:[-*+]\s+)?(\/(?:[A-Za-z0-9._@+-]+\/)+[A-Za-z0-9._@+-]+)(?:\s+(?:\(.*|--->.*))?$/.exec(cleanLine);
    if (bareMatch) {
      fullPath = bareMatch[1];
    }
  }

  if (!fullPath) return false;
  // Ignore obvious non-binary paths like /proc, /sys, /dev
  if (/^\/(?:proc|sys|dev|run)\//.test(fullPath)) return false;

  const base = extractBinaryBasename(fullPath);
  const customPath = isNonStandardBinaryPath(fullPath);

  // Special case: pkexec CVE-2021-4034 audit check
  if (base === 'pkexec' && !customPath) {
    upsertFinding(
      findings,
      `suid:${fullPath}`,
      buildBinaryFinding({
        profile: resolveUnixBinary(fullPath),
        fullPath,
        context: 'suid',
        category: 'suid',
        severity: ansi === '95-pe' ? 'high' : 'medium',
        title: `SUID pkexec (${fullPath}) — Verify Polkit Patch Level`,
        evidenceLine: cleanLine,
        ansiConfidence: ansi,
        explanation:
          'Standard Polkit SUID binary; check Polkit package version (`pkexec --version` / `dpkg -l policykit-1`) to verify CVE-2021-4034 (PwnKit) remediation on older hosts.',
        remediation: 'Keep PolicyKit/Polkit patched to a non-vulnerable build or strip SUID if unneeded (`chmod 0755 /usr/bin/pkexec`).',
        technique: 'Polkit SUID Patch Audit (CVE-2021-4034)',
      })
    );
    return true;
  }

  // Filter boring standard OS SUIDs unless in a non-standard custom path or explicitly marked 95% PEAS
  if (STANDARD_OS_SUID_BINARIES.has(base) && !customPath && ansi !== '95-pe') {
    return true;
  }

  const profile = resolveUnixBinary(fullPath);
  const hasSuidSurface = Boolean(profile && (profile.contexts.includes('suid') || profile.contexts.includes('file-read') || profile.contexts.includes('file-write')));

  if (!hasSuidSurface && !customPath && ansi !== '95-pe' && ansi !== 'high') {
    return false;
  }

  const bitLabel = isSgidOnly ? 'SGID' : 'SUID';
  let severity: FindingSeverity = 'medium';
  if (ansi === '95-pe' || (profile && profile.contexts.includes('suid') && !isSgidOnly)) {
    severity = 'critical';
  } else if (customPath || hasSuidSurface) {
    severity = 'high';
  }

  const title = profile
    ? `${bitLabel} ${profile.name} (${fullPath})${customPath ? ' [CUSTOM PATH]' : ''}`
    : `Custom ${bitLabel} Binary (${fullPath})`;

  const explanation = profile
    ? `${profile.riskSummary}${customPath ? ' Located outside standard /usr/bin paths — verify whether this is a custom-compiled or copied binary.' : ''}`
    : `Non-standard ${bitLabel} binary outside default OS allowlist. Audit with \`strings\`, \`file\`, and \`ldd\` for relative $PATH calls, hardcoded secrets, or writable shared libraries.`;

  const finding = buildBinaryFinding({
    profile,
    fullPath,
    context: 'suid',
    category: 'suid',
    severity,
    title,
    evidenceLine: cleanLine,
    ansiConfidence: ansi,
    explanation,
    remediation: profile?.remediation ?? `Verify necessity of ${bitLabel} bit on ${fullPath}; remove via \`sudo chmod u-s ${quotePosixPath(fullPath).quoted}\` if unneeded.`,
    technique: 'Setuid/Setgid Binary Misconfiguration (T1548.001)',
  });

  upsertFinding(findings, `suid:${fullPath}`, finding);
  return true;
}

function parseLinuxEnvAndFiles(
  cleanLine: string,
  ansi: AnsiConfidence | undefined,
  findings: Map<string, PrivEscFinding>
): void {
  // Dangerous Linux group memberships in `id` or LinPEAS user info
  if (/uid=\d+\(|groups=/.test(cleanLine)) {
    const groupNames = Array.from(cleanLine.matchAll(/\d+\(([a-zA-Z0-9_.-]+)\)/g)).map((m) => m[1].toLowerCase());
    for (const grp of groupNames) {
      const rule = DANGEROUS_LINUX_GROUPS[grp];
      if (!rule) continue;
      upsertFinding(findings, `linux-group:${grp}`, {
        id: makeFindingId('group', grp),
        title: `Privileged Linux Group Membership: ${grp}`,
        severity: rule.severity,
        category: 'linux-group',
        evidenceLine: cleanLine,
        ansiConfidence: ansi,
        explanation: rule.explanation,
        fullPathSummary: `Verify effective permissions granted by group \`${grp}\` using \`find / -group ${grp} 2>/dev/null\` to locate exact writable paths.`,
        remediation: rule.remediation,
        technique: 'Privileged Local Group (T1078)',
        commands: [
          ...(GROUP_ESCALATION[grp] ? buildSpecialEscalation(GROUP_ESCALATION[grp]) : []),
          {
            context: 'shell',
            kind: 'verify',
            label: `Find Files Owned by Group ${grp}`,
            command: `id && find / -group ${grp} -ls 2>/dev/null | head -n 40`,
            howItWorks: `Lists exact filesystem paths accessible through membership in \`${grp}\`.`,
            fullPathWhy: 'Full paths reveal writable binaries, sockets (`/var/run/docker.sock`), or restricted logs owned by the group.',
            needsPathWarning: false,
          },
        ],
      });
    }
  }

  // Writable /etc/passwd, /etc/shadow, /etc/sudoers
  const critFileMatch = /(\/etc\/(?:passwd|shadow|sudoers(?:\.d\/\S+)?|crontab|cron\.\w+\/\S+))/.exec(cleanLine);
  if (critFileMatch) {
    const filePath = critFileMatch[1];
    const looksWritable =
      /^-[r-][w-][x-][r-][w-][x-][r-]w/.test(cleanLine) ||
      /\bwritable\b/i.test(cleanLine) ||
      (ansi === '95-pe' && /passwd|shadow|sudoers|cron/i.test(filePath));
    if (looksWritable) {
      const { quoted, needsWarning } = quotePosixPath(filePath);
      upsertFinding(findings, `writable:${filePath}`, {
        id: makeFindingId('writable', filePath),
        title: `Writable Sensitive System File: ${filePath}`,
        severity: 'critical',
        category: 'writable-cron',
        fullPath: filePath,
        needsPathWarning: needsWarning,
        evidenceLine: cleanLine,
        ansiConfidence: ansi,
        explanation: `Unprivileged write access to ${filePath} allows direct privilege escalation by altering account definitions, sudo rules, or root-scheduled tasks.`,
        fullPathSummary: `Audit exact permissions and ACLs on ${filePath} using \`ls -la ${quoted} && getfacl ${quoted}\`.`,
        remediation: `Restore strict root-only write permissions (e.g., \`chmod 644 /etc/passwd\`, \`chmod 640 /etc/shadow\`, \`chmod 440 /etc/sudoers\`).`,
        technique: 'Writable System Configuration / Cron (T1053 / T1098)',
        commands: [
          ...buildSpecialEscalation(writableFileEscalation(filePath), { filePath }),
          {
            context: 'file-write',
            kind: 'verify',
            label: 'Verify Exact File Permissions & ACLs',
            command: `ls -la ${quoted} && getfacl ${quoted} 2>/dev/null`,
            howItWorks: `Confirms DAC permissions and extended POSIX ACLs on ${filePath}.`,
            fullPathWhy: `Targeting exact path ${filePath} confirms whether the live system configuration (rather than a backup copy) is writable.`,
            needsPathWarning: needsWarning,
          },
        ],
      });
    }
  }

  // NFS no_root_squash
  if (/no_root_squash/i.test(cleanLine)) {
    upsertFinding(findings, 'nfs-no-root-squash', {
      id: 'nfs-no-root-squash',
      title: 'NFS Export with no_root_squash Enabled',
      severity: 'critical',
      category: 'writable-cron',
      fullPath: '/etc/exports',
      evidenceLine: cleanLine,
      ansiConfidence: ansi,
      explanation: 'NFS exports configured with `no_root_squash` preserve remote UID 0 ownership, allowing a remote root client to write SUID binaries onto the shared path.',
      fullPathSummary: 'Check the exact exported filesystem path in `/etc/exports` and verify mount options on the target host.',
      remediation: 'Replace `no_root_squash` with `root_squash` (or `all_squash`) in `/etc/exports` and reload with `exportfs -ra`.',
      technique: 'NFS no_root_squash Misconfiguration',
      commands: [
        ...buildSpecialEscalation('nfs-no-root-squash'),
        {
          context: 'file-write',
          kind: 'verify',
          label: 'Inspect Active NFS Exports',
          command: 'cat /etc/exports && showmount -e 127.0.0.1 2>/dev/null',
          howItWorks: 'Lists active NFS export paths and their squashing/access flags.',
          fullPathWhy: 'Knowing the exact exported directory path tells you where mounted files appear on the target filesystem.',
          needsPathWarning: false,
        },
      ],
    });
  }
}

function parseInternalPort(cleanLine: string, portMap: Map<string, InternalPortFinding>): void {
  // Matches Linux `ss -tulpn`, `netstat -ano`, LinPEAS & WinPEAS internal listeners
  const match = /\b(tcp|udp|tcp6|udp6)?\s*.*?\b(127\.0\.0\.1|\[::1\]|::1):(\d{1,5})\b/i.exec(cleanLine);
  if (!match) return;
  if (!/LISTEN|LISTENING|0\.0\.0\.0:\*|:::\*|\busers:\(/i.test(cleanLine)) return;

  const port = Number(match[3]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return;
  // Skip systemd-resolved local DNS stub 127.0.0.53:53 if matched accidentally
  if (cleanLine.includes('127.0.0.53:53')) return;

  const protoRaw = (match[1] || 'tcp').toLowerCase();
  const protocol: 'tcp' | 'udp' = protoRaw.startsWith('udp') ? 'udp' : 'tcp';
  const address = match[2];
  const procMatch = /users:\(\("([^"]+)"/.exec(cleanLine);
  const key = `${protocol}:${address}:${port}`;

  if (!portMap.has(key)) {
    portMap.set(key, {
      port,
      protocol,
      address,
      process: procMatch?.[1],
      evidenceLine: cleanLine,
    });
  }
}

function parseCredentialArtifact(cleanLine: string, credsMap: Map<string, ExtractedCredArtifact>): void {
  // 1. Private SSH/PEM keys
  if (/-----BEGIN (?:OPENSSH|RSA|EC|DSA|ENCRYPTED) PRIVATE KEY-----/.test(cleanLine)) {
    const key = `pem:${cleanLine.slice(0, 60)}`;
    if (!credsMap.has(key)) {
      credsMap.set(key, {
        id: makeFindingId('cred', key),
        type: 'key',
        username: 'unknown',
        secret: cleanLine.trim(),
        label: 'Private Key Header Detected',
        sourceLine: cleanLine,
      });
    }
    return;
  }

  // 2. Kerberos TGS / AS-REP hashes
  const krbMatch = /(\$krb5(?:tgs|asrep)\$\d+\$[^\s]+)/i.exec(cleanLine);
  if (krbMatch) {
    const hash = krbMatch[1];
    const userMatch = /\$krb5(?:tgs|asrep)\$\d+\$(?:\*?)([^$*@:]+)/i.exec(hash);
    const key = `krb:${hash.slice(0, 64)}`;
    if (!credsMap.has(key)) {
      credsMap.set(key, {
        id: makeFindingId('cred', key),
        type: 'hash',
        username: userMatch?.[1] || 'kerberos-user',
        secret: hash,
        label: hash.toLowerCase().includes('asrep') ? 'Kerberos AS-REP Hash' : 'Kerberos TGS Hash',
        sourceLine: cleanLine,
      });
    }
    return;
  }

  // 3. NTLM secretsdump lines: user:rid:lmhash:nthash:::
  const ntlmMatch = /^([A-Za-z0-9_.$-]+):(\d+):([a-fA-F0-9]{32}):([a-fA-F0-9]{32}):::/.exec(cleanLine.trim());
  if (ntlmMatch) {
    const [, username, , lm, nt] = ntlmMatch;
    const key = `ntlm:${username.toLowerCase()}:${nt.toLowerCase()}`;
    if (!credsMap.has(key)) {
      credsMap.set(key, {
        id: makeFindingId('cred', key),
        type: 'hash',
        username,
        secret: `${lm}:${nt}`,
        label: 'NTLM Hash Dump',
        sourceLine: cleanLine,
      });
    }
    return;
  }

  // 4. Linux /etc/shadow hashes ($1$, $5$, $6$, $y$)
  const shadowMatch = /^([a-zA-Z0-9_.-]+):(\$(?:1|5|6|2a|2b|y)\$[^:\s]{16,}):/.exec(cleanLine.trim());
  if (shadowMatch) {
    const [, username, hash] = shadowMatch;
    const key = `shadow:${username}:${hash.slice(0, 32)}`;
    if (!credsMap.has(key)) {
      credsMap.set(key, {
        id: makeFindingId('cred', key),
        type: 'hash',
        username,
        secret: hash,
        label: 'Linux Shadow Password Hash',
        sourceLine: cleanLine,
      });
    }
    return;
  }

  // 5. Explicit password/token env or Winlogon AutoLogon pairs
  const kvMatch =
    /\b(DefaultPassword|DB_PASSWORD|MYSQL_PWD|POSTGRES_PASSWORD|API_SECRET|ADMIN_PASS(?:WORD)?)\s*(?:=|:|REG_SZ)\s*['"]?([^\s'"]{3,80})['"]?/i.exec(
      cleanLine
    );
  if (kvMatch) {
    const [, fieldName, value] = kvMatch;
    if (/^(?:null|none|false|true|undefined|<.*>|\*+)$/i.test(value)) return;
    const key = `kv:${fieldName.toLowerCase()}:${value}`;
    if (!credsMap.has(key)) {
      credsMap.set(key, {
        id: makeFindingId('cred', key),
        type: 'password',
        username: fieldName,
        secret: value,
        label: `Config Secret (${fieldName})`,
        sourceLine: cleanLine,
      });
    }
  }
}

function isSafeWindowsPath(winPath: string): boolean {
  if (!winPath || winPath.length > 260) return false;
  if (winPath.includes('..')) return false;
  return /^[A-Za-z]:\\[A-Za-z0-9 ._()+\\-]+$/.test(winPath);
}

function extractWindowsFullPath(line: string): string | undefined {
  // Prefer bracketed WinPEAS service path `[C:\Program Files\App\svc.exe]` cleanly without trailing `]`
  const bracketMatch = /\[([A-Za-z]:\\[^\]\r\n"'<>|*?\t]{3,200})\]/.exec(line);
  if (bracketMatch) return bracketMatch[1].trim();
  const bareMatch = /([A-Za-z]:\\[^\]\r\n"'<>|*?\t]{3,200})/.exec(line);
  return bareMatch?.[1]?.replace(/\s+-\s+(?:Auto|Manual|Disabled|Running|Stopped|No quotes).*$/i, '').trim();
}

function parseWindowsRulesLine(
  cleanLine: string,
  ansi: AnsiConfidence | undefined,
  findings: Map<string, PrivEscFinding>,
  recentWinServicePath?: string
): boolean {
  let matched = false;
  for (const rule of WINDOWS_PRIVESC_RULES) {
    if (!rule.matchRegex.test(cleanLine)) continue;
    if (rule.requireEnabled && /\bDisabled\b/i.test(cleanLine) && !/\bEnabled\b/i.test(cleanLine)) {
      continue;
    }

    const extractedPath =
      extractWindowsFullPath(cleanLine) ||
      (rule.category === 'windows-service' ? recentWinServicePath : undefined);
    const unsafeWinPath = Boolean(extractedPath && !isSafeWindowsPath(extractedPath));

    upsertFinding(findings, `win:${rule.id}:${extractedPath || 'host'}`, {
      id: makeFindingId('win', `${rule.id}-${extractedPath || 'host'}`),
      title: extractedPath ? `${rule.title} — ${extractedPath}` : rule.title,
      severity: ansi === '95-pe' ? 'critical' : rule.severity,
      category: rule.category,
      fullPath: extractedPath,
      needsPathWarning: unsafeWinPath,
      evidenceLine: cleanLine,
      ansiConfidence: ansi,
      explanation: rule.explanation,
      fullPathSummary: extractedPath
        ? `Exact Windows path detected (${extractedPath}) — inspect NTFS ACLs with \`icacls "${extractedPath}"\` and check parent folder write rights along every space segment.`
        : 'Verify exact full Windows paths (`sc qc`, `icacls`, or full HKLM/HKCU registry paths) before documenting findings.',
      remediation: rule.remediation,
      technique: rule.technique,
      commands: rule.commands.map((c) => {
        const usesExtractedPath = Boolean(
          extractedPath &&
            (c.command.includes('<FullBinaryPath>') || c.command.includes('<FullBackupFilePath>'))
        );
        return {
          context: 'shell',
          kind: 'verify',
          label: c.label,
          command: extractedPath
            ? c.command
                .replace('<FullBinaryPath>', () => extractedPath)
                .replace('<FullBackupFilePath>', () => extractedPath)
            : c.command,
          howItWorks: c.howItWorks,
          fullPathWhy: c.fullPathWhy,
          needsPathWarning: usesExtractedPath && unsafeWinPath,
        };
      }),
    });
    matched = true;
  }
  return matched;
}

/**
 * Auto-detects and parses privilege-escalation audit logs (LinPEAS, WinPEAS, `sudo -l`,
 * SUID/SGID scans, `getcap -r /`, `whoami /all`, and internal listening ports).
 */
export function parsePrivEscArtifact(rawInput: string): PrivEscParseResult | null {
  if (!rawInput || rawInput.trim().length < 6) return null;

  const truncated = rawInput.length > MAX_PRIVESC_INPUT_BYTES;
  const boundedInput = truncated ? rawInput.slice(0, MAX_PRIVESC_INPUT_BYTES) : rawInput;
  const hint = detectPrivEscHint(boundedInput);

  const rawLines = boundedInput.split(/\r?\n/);
  const findingsMap = new Map<string, PrivEscFinding>();
  const portsMap = new Map<string, InternalPortFinding>();
  const credsMap = new Map<string, ExtractedCredArtifact>();

  let section: ParserSection = 'general';
  let linuxSignals = 0;
  let windowsSignals = 0;
  let recentWinServicePath: string | undefined;
  let recentWinServiceLineAge = 0;
  const isStandaloneSuid = hint === 'suid-list';

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine =
      rawLines[i].length > MAX_PRIVESC_LINE_LENGTH
        ? rawLines[i].slice(0, MAX_PRIVESC_LINE_LENGTH)
        : rawLines[i];
    if (!rawLine.trim()) continue;

    const ansi = detectAnsiConfidence(rawLine);
    const cleanLine = stripAnsiQuick(rawLine).trim();
    if (!cleanLine) continue;

    section = detectSectionChange(cleanLine, section);

    // Track real winPEASx64 service lines (`SvcName(Display)[C:\Path\svc.exe] - Auto - Running`)
    // so a following `YOU CAN MODIFY THIS SERVICE` line inherits the exact full path.
    const bracketSvcPath = /\[([A-Za-z]:\\[^\]\r\n"'<>|*?\t]{3,200})\]/.exec(cleanLine)?.[1]?.trim();
    if (bracketSvcPath) {
      recentWinServicePath = bracketSvcPath;
      recentWinServiceLineAge = 0;
    } else if (recentWinServicePath) {
      recentWinServiceLineAge++;
      if (recentWinServiceLineAge > 3) recentWinServicePath = undefined;
    }

    // 1. Parse internal listening ports & credential artifacts on every line
    parseInternalPort(cleanLine, portsMap);
    parseCredentialArtifact(cleanLine, credsMap);

    // 2. Linux detectors
    let matchedSpecific = false;
    if (parseSudoLine(cleanLine, ansi, findingsMap)) {
      linuxSignals += 2;
      matchedSpecific = true;
    }
    if (parseCapabilitiesLine(cleanLine, ansi, findingsMap)) {
      linuxSignals += 2;
      matchedSpecific = true;
    }
    if (parseSuidLine(cleanLine, section, isStandaloneSuid, ansi, findingsMap)) {
      linuxSignals += 1;
      matchedSpecific = true;
    }
    parseLinuxEnvAndFiles(cleanLine, ansi, findingsMap);

    // 3. Windows detectors (WinPEAS & whoami /all)
    if (parseWindowsRulesLine(cleanLine, ansi, findingsMap, recentWinServicePath)) {
      windowsSignals += 2;
      matchedSpecific = true;
    }

    // 4. Catch-all for LinPEAS/WinPEAS 95% Red-on-Yellow highlights not already classified above
    if (!matchedSpecific && ansi === '95-pe' && cleanLine.length >= 6 && !/^[═╔╚║─\s]+$/.test(cleanLine)) {
      const pathInLine = /(\/(?:[A-Za-z0-9._@+-]+\/)+[A-Za-z0-9._@+-]+|[A-Za-z]:\\[^\s"']+)/.exec(cleanLine)?.[1];
      upsertFinding(findingsMap, `peas95:${cleanLine.slice(0, 72)}`, {
        id: makeFindingId('peas95', cleanLine.slice(0, 40)),
        title: `PEAS 95% Highlight: ${cleanLine.slice(0, 88)}`,
        severity: 'critical',
        category: 'peas-highlight',
        fullPath: pathInLine,
        evidenceLine: cleanLine,
        ansiConfidence: '95-pe',
        explanation:
          'Flagged by PEAS ANSI Red-on-Yellow highlighting as a high-confidence privilege escalation vector. Review the matched evidence line and verify permissions manually.',
        fullPathSummary: pathInLine
          ? `Exact path referenced (${pathInLine}) — inspect ownership, mode bits/ACLs, and configuration directly on this path.`
          : 'Inspect the exact file, service, or policy named in the highlighted line.',
        remediation: 'Verify whether this configuration violates least privilege and tighten permissions or patch the affected component.',
        commands: pathInLine && pathInLine.startsWith('/')
          ? buildFullPathAuditCommands(resolveUnixBinary(pathInLine), pathInLine, 'shell')
          : [],
      });
    }
  }

  // LD_PRELOAD / LD_LIBRARY_PATH steps name the first allowed sudo command found in the same paste.
  const firstAllowedFinding = Array.from(findingsMap.values()).find(
    (f) => f.category === 'sudo' && f.context === 'sudo' && f.fullPath && !f.needsPathWarning
  );
  const firstAllowed = firstAllowedFinding?.fullPath
    ? allowedSudoCommandLine(firstAllowedFinding.fullPath, firstAllowedFinding.sudoArgs)
    : undefined;
  if (firstAllowed) {
    for (const [key, f] of findingsMap) {
      if (key !== 'sudo-env-ld-preload' && key !== 'sudo-env-ld-lib') continue;
      const kind: SpecialEscalationKind = key === 'sudo-env-ld-preload' ? 'ld-preload' : 'ld-library-path';
      findingsMap.set(key, {
        ...f,
        commands: [...buildSpecialEscalation(kind, { allowedCommand: firstAllowed }), ...f.commands.filter((c) => c.kind !== 'escalate')],
      });
    }
  }

  const findings = Array.from(findingsMap.values()).sort(
    (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.title.localeCompare(b.title)
  );
  const internalPorts = Array.from(portsMap.values()).sort((a, b) => a.port - b.port);
  const extractedCreds = Array.from(credsMap.values());

  if (!hint && findings.length === 0 && internalPorts.length === 0 && extractedCreds.length === 0) {
    return null;
  }

  let os: PrivEscOs = 'unknown';
  if (hint === 'winpeas' || hint === 'whoami-priv' || windowsSignals > linuxSignals) {
    os = 'windows';
  } else if (hint === 'linpeas' || hint === 'sudo-l' || hint === 'suid-list' || hint === 'capabilities' || linuxSignals > 0) {
    os = 'linux';
  }

  const format: PrivEscFormat = hint ?? 'mixed-privesc';
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) {
    counts[f.severity]++;
  }

  return {
    format,
    os,
    truncated,
    totalLines: rawLines.length,
    findings,
    internalPorts,
    extractedCreds,
    counts,
  };
}
