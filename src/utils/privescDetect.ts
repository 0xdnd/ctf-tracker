/**
 * Lightweight, zero-dependency PrivEsc / PEAS output detector and POSIX path quoting helpers.
 * Kept deliberately tiny so TargetReconDropzone can detect pasted PEAS/audit artifacts
 * without pulling the full binary catalog or parser into TargetDetailPage's chunk.
 */

export type DetectedPrivEscHint =
  | 'linpeas'
  | 'winpeas'
  | 'sudo-l'
  | 'suid-list'
  | 'capabilities'
  | 'whoami-priv'
  | null;

const HINT_SCAN_SLICE = 16_384;

/** Strips ANSI CSI/OSC sequences from a small sample prefix for format detection. */
export function stripAnsiQuick(text: string): string {
  // Linear character-class match without nested quantifiers (ReDoS-safe)
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');
}

/**
 * Fast prefix check that identifies whether pasted/dropped text looks like
 * LinPEAS, WinPEAS, sudo -l, SUID listings, getcap output, or whoami /all output.
 */
export function detectPrivEscHint(raw: string): DetectedPrivEscHint {
  if (!raw || raw.trim().length < 8) return null;
  const sample = stripAnsiQuick(raw.slice(0, HINT_SCAN_SLICE));

  // 1. LinPEAS banners / markers
  if (
    /LINPEAS|Linux Privilege Escalation Awesome Script|peass-ng\/linpeas|╔══════════╣/i.test(sample) ||
    (/Suid binaries|Interesting Files|Analyzing .* Files/i.test(sample) && /\/usr\/bin\/|\/bin\//.test(sample))
  ) {
    // Disambiguate WinPEAS if Windows markers dominate
    if (/WINPEAS|Windows Privilege Escalation|AlwaysInstallElevated|Modifiable Services/i.test(sample)) {
      return 'winpeas';
    }
    return 'linpeas';
  }

  // 2. WinPEAS banners / markers
  if (
    /WINPEAS|Windows Privilege Escalation|AlwaysInstallElevated|Unquoted Service Paths?|Modifiable Services|Checking AutoLogon|ConsoleHost_history\.txt/i.test(
      sample
    )
  ) {
    return 'winpeas';
  }

  // 3. sudo -l output
  if (
    /may run the following commands on|Matching Defaults entries for|\([A-Za-z0-9_.-]+(?::[A-Za-z0-9_.-]+)?\)\s+(?:NOPASSWD:|PASSWD:|SETENV:)?\s*(?:\/|ALL)/i.test(
      sample
    )
  ) {
    return 'sudo-l';
  }

  // 4. Windows whoami /all or whoami /priv
  if (
    /PRIVILEGES INFORMATION|SeImpersonatePrivilege|SeAssignPrimaryTokenPrivilege|SeBackupPrivilege|SeRestorePrivilege|SeDebugPrivilege|SeTakeOwnershipPrivilege|SeLoadDriverPrivilege/i.test(
      sample
    )
  ) {
    return 'whoami-priv';
  }

  // 5. Linux getcap output
  if (/\/[A-Za-z0-9._+/-]+\s*(?:=|\s)\s*cap_[a-z_]+[=+][eip]+/i.test(sample)) {
    return 'capabilities';
  }

  // 6. SUID / SGID list (find / -perm -4000 or ls -la SUID lines)
  const lines = sample.split(/\r?\n/);
  let suidHits = 0;
  let pathOnlyLines = 0;
  for (let i = 0; i < lines.length && i < 120; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (/^-[r-][w-][sS][r-][w-][xst-][r-][w-][xst-]\s+/.test(line)) {
      suidHits++;
    } else if (/^\/(?:usr\/(?:local\/)?|s?bin\/|opt\/)[A-Za-z0-9._+/-]+$/.test(line)) {
      pathOnlyLines++;
    }
  }
  if (suidHits >= 1 || pathOnlyLines >= 3) {
    return 'suid-list';
  }

  return null;
}

/** True when a POSIX path consists solely of safe unquoted path characters and no parent-dir traversal. */
export function isSafeBarePosixPath(path: string): boolean {
  if (!path || path.length > 512) return false;
  if (path.includes('..')) return false;
  return /^\/[A-Za-z0-9._+/-]+$/.test(path);
}

/**
 * Safely prepares an extracted POSIX path for shell command display/copy.
 * Standard clean paths pass through untouched; paths with whitespace or shell
 * metacharacters are POSIX-single-quoted and flagged for operator review.
 */
export function quotePosixPath(path: string): { quoted: string; needsWarning: boolean } {
  const trimmed = path.trim();
  if (isSafeBarePosixPath(trimmed)) {
    return { quoted: trimmed, needsWarning: false };
  }
  const escaped = trimmed.replace(/'/g, "'\\''");
  return { quoted: `'${escaped}'`, needsWarning: true };
}

/** Human-readable label for a detected PrivEsc hint. */
export function formatPrivEscHintLabel(hint: DetectedPrivEscHint): string {
  switch (hint) {
    case 'linpeas':
      return 'LinPEAS Audit Output';
    case 'winpeas':
      return 'WinPEAS Audit Output';
    case 'sudo-l':
      return 'sudo -l Policy Output';
    case 'suid-list':
      return 'SUID / SGID Binary List';
    case 'capabilities':
      return 'Linux Capabilities (getcap)';
    case 'whoami-priv':
      return 'Windows Token Privileges (whoami)';
    default:
      return 'Privilege Audit Output';
  }
}
