import { describe, it, expect } from 'vitest';
import {
  detectPrivEscHint,
  isSafeBarePosixPath,
  quotePosixPath,
} from '../../utils/privescDetect';
import {
  TOTAL_INDEXED_UNIX_BINARIES,
  buildFullPathAuditCommands,
  isNonStandardBinaryPath,
  normalizeBinaryName,
  resolveUnixBinary,
} from '../../data/privescBinaries';
import {
  MAX_PRIVESC_INPUT_BYTES,
  detectAnsiConfidence,
  parsePrivEscArtifact,
} from '../../utils/privescParser';
import {
  SAMPLE_LINPEAS_ANSI,
  SAMPLE_SUDO_SUID_QUICK,
  SAMPLE_WINPEAS_WHOAMI,
} from '../../components/automation/privescSamples';

describe('privescDetect & POSIX path safety', () => {
  it('auto-detects LinPEAS, WinPEAS, sudo -l, SUID, capabilities, and whoami /all', () => {
    expect(detectPrivEscHint(SAMPLE_LINPEAS_ANSI)).toBe('linpeas');
    expect(detectPrivEscHint(SAMPLE_WINPEAS_WHOAMI)).toBe('winpeas');
    expect(detectPrivEscHint('User bob may run the following commands on box:\n  (root) NOPASSWD: /usr/bin/find')).toBe('sudo-l');
    expect(detectPrivEscHint('/usr/bin/python3.11 = cap_setuid+ep')).toBe('capabilities');
    expect(detectPrivEscHint('-rwsr-xr-x 1 root root 12345 Jan 1 /usr/bin/find')).toBe('suid-list');
    expect(detectPrivEscHint('PRIVILEGES INFORMATION\nSeImpersonatePrivilege Enabled')).toBe('whoami-priv');
    expect(detectPrivEscHint('PORT STATE SERVICE\n22/tcp open ssh\n80/tcp open http')).toBeNull();
  });

  it('validates clean POSIX paths and safely quotes paths with shell metacharacters', () => {
    expect(isSafeBarePosixPath('/usr/local/bin/python3.11')).toBe(true);
    expect(isSafeBarePosixPath('/tmp/evil;id')).toBe(false);
    expect(isSafeBarePosixPath('/usr/../etc/passwd')).toBe(false);

    const clean = quotePosixPath('/usr/bin/find');
    expect(clean).toEqual({ quoted: '/usr/bin/find', needsWarning: false });

    const hostile = quotePosixPath("/tmp/a'b;$(id)");
    expect(hostile.needsWarning).toBe(true);
    expect(hostile.quoted).toBe("'/tmp/a'\\''b;$(id)'");
  });
});

describe('privescBinaries catalog & full-path normalization', () => {
  it('indexes 300+ unique Unix binaries and normalizes versioned / distro-suffixed names', () => {
    expect(TOTAL_INDEXED_UNIX_BINARIES).toBeGreaterThanOrEqual(300);

    expect(normalizeBinaryName('/usr/local/bin/python3.11')).toBe('python3');
    expect(normalizeBinaryName('/usr/bin/vim.basic')).toBe('vim');
    expect(normalizeBinaryName('/usr/bin/perl5.34.0')).toBe('perl');
    expect(normalizeBinaryName('/usr/bin/php8.2')).toBe('php');
    expect(normalizeBinaryName('/usr/bin/gcc-12')).toBe('gcc');

    const resolved = resolveUnixBinary('/usr/local/bin/python3.11');
    expect(resolved?.name).toBe('python3');
    expect(resolved?.normalizedFrom).toBe('python3.11');
  });

  it('identifies custom paths outside standard system bin directories', () => {
    expect(isNonStandardBinaryPath('/usr/bin/find')).toBe(false);
    expect(isNonStandardBinaryPath('/bin/bash')).toBe(false);
    expect(isNonStandardBinaryPath('/usr/local/bin/python3.11')).toBe(true);
    expect(isNonStandardBinaryPath('/opt/backup/custom-sync')).toBe(true);
  });

  it('builds full-path verification and remediation commands using the exact path', () => {
    const profile = resolveUnixBinary('/usr/local/bin/python3.11');
    const cmds = buildFullPathAuditCommands(profile, '/usr/local/bin/python3.11', 'cap', {
      capability: 'cap_setuid+ep',
    });
    expect(cmds.length).toBeGreaterThanOrEqual(2);
    expect(cmds[0].command).toContain('/usr/local/bin/python3.11');
    expect(cmds[0].fullPathWhy).toContain('/usr/local/bin/python3.11');
    expect(cmds[1].command).toContain('setcap -r /usr/local/bin/python3.11');
  });
});

describe('parsePrivEscArtifact', () => {
  it('detects ANSI Red-on-Yellow 95% confidence before stripping escape codes', () => {
    expect(detectAnsiConfidence('\x1b[1;31;103m/usr/bin/python3\x1b[0m')).toBe('95-pe');
    expect(detectAnsiConfidence('\x1b[1;31mHigh warning\x1b[0m')).toBe('high');
    expect(detectAnsiConfidence('plain line')).toBeUndefined();
  });

  it('parses LinPEAS ANSI output: sudo, SUID, capabilities, groups, writable files, ports, and creds', () => {
    const result = parsePrivEscArtifact(SAMPLE_LINPEAS_ANSI);
    expect(result).not.toBeNull();
    expect(result!.format).toBe('linpeas');
    expect(result!.os).toBe('linux');
    expect(result!.truncated).toBe(false);

    // Boring OS SUIDs filtered out
    expect(result!.findings.some((f) => f.fullPath === '/usr/bin/passwd')).toBe(false);
    expect(result!.findings.some((f) => f.fullPath === '/usr/bin/umount')).toBe(false);

    // High-signal ANSI SUID & custom path preserved with exact full path
    const pySuid = result!.findings.find((f) => f.fullPath === '/usr/local/bin/python3.11');
    expect(pySuid).toBeDefined();
    expect(pySuid!.severity).toBe('critical');
    expect(pySuid!.ansiConfidence).toBe('95-pe');
    expect(pySuid!.isCustomPath).toBe(true);
    expect(pySuid!.binaryName).toBe('python3');
    expect(pySuid!.normalizedFrom).toBe('python3.11');

    const customSuid = result!.findings.find((f) => f.fullPath === '/opt/backup/custom-sync');
    expect(customSuid).toBeDefined();
    expect(customSuid!.isCustomPath).toBe(true);

    // sudo -l LD_PRELOAD + find + vim wildcard
    expect(result!.findings.some((f) => f.id.includes('ld-preload'))).toBe(true);
    expect(result!.findings.some((f) => f.category === 'sudo' && f.fullPath === '/usr/bin/find')).toBe(true);
    expect(result!.findings.some((f) => f.category === 'sudo' && f.fullPath === '/usr/bin/vim')).toBe(true);

    // Capabilities (both = and space-separated syntax)
    const perlCap = result!.findings.find((f) => f.category === 'capabilities' && f.fullPath === '/usr/bin/perl5.34.0');
    expect(perlCap).toBeDefined();
    expect(perlCap!.severity).toBe('critical');
    expect(result!.findings.some((f) => f.category === 'capabilities' && f.fullPath === '/usr/bin/tar')).toBe(true);

    // Groups & writable /etc/passwd
    expect(result!.findings.some((f) => f.category === 'linux-group' && f.title.includes('docker'))).toBe(true);
    expect(result!.findings.some((f) => f.category === 'writable-cron' && f.fullPath === '/etc/passwd')).toBe(true);

    // Internal ports & extracted creds
    expect(result!.internalPorts.map((p) => p.port)).toEqual([3306, 8080]);
    expect(result!.extractedCreds.some((c) => c.username === 'DB_PASSWORD' && c.secret === 'LabDemoPassword2026!')).toBe(true);
  });

  it('parses quick sudo -l + find SUID + getcap output including pkexec patch check', () => {
    const result = parsePrivEscArtifact(SAMPLE_SUDO_SUID_QUICK);
    expect(result).not.toBeNull();
    expect(result!.findings.some((f) => f.category === 'sudo' && f.fullPath === '/usr/bin/env')).toBe(true);
    expect(result!.findings.some((f) => f.category === 'sudo' && f.fullPath === '/usr/bin/tar')).toBe(true);
    expect(result!.findings.some((f) => f.fullPath === '/usr/bin/pkexec')).toBe(true);
    expect(result!.findings.some((f) => f.fullPath === '/usr/bin/vim.basic' && f.binaryName === 'vim')).toBe(true);
    expect(result!.findings.some((f) => f.category === 'capabilities' && f.fullPath === '/usr/bin/gdb')).toBe(true);
  });

  it('parses WinPEAS and whoami /all while ignoring Disabled privileges', () => {
    const result = parsePrivEscArtifact(SAMPLE_WINPEAS_WHOAMI);
    expect(result).not.toBeNull();
    expect(result!.format).toBe('winpeas');
    expect(result!.os).toBe('windows');

    expect(result!.findings.some((f) => f.title.includes('SeImpersonatePrivilege'))).toBe(true);
    expect(result!.findings.some((f) => f.title.includes('SeBackupPrivilege'))).toBe(true);
    expect(result!.findings.some((f) => f.title.includes('SeShutdownPrivilege'))).toBe(false);
    expect(result!.findings.some((f) => f.title.includes('AlwaysInstallElevated'))).toBe(true);
    expect(result!.findings.some((f) => f.fullPath === 'C:\\Program Files\\Custom App\\Updater\\svc.exe')).toBe(true);
    expect(result!.findings.some((f) => f.fullPath === 'C:\\Apps\\Backup\\backup-agent.exe')).toBe(true);
    expect(result!.findings.some((f) => f.category === 'windows-group')).toBe(true);

    expect(result!.extractedCreds.some((c) => c.username === 'DefaultPassword' && c.secret === 'WinterLab2026!')).toBe(true);
    expect(result!.internalPorts.some((p) => p.port === 5985)).toBe(true);
  });

  it('safely quotes hostile extracted binary paths and enforces 3 MB input cap', () => {
    const hostileInput = 'User test may run the following commands on box:\n  (root) NOPASSWD: /tmp/bad;id/python3';
    const hostile = parsePrivEscArtifact(hostileInput);
    expect(hostile).not.toBeNull();
    // Semicolon stops bare path match or gets quoted when present; verify no unquoted shell injection
    const safePathCmd = buildFullPathAuditCommands(null, '/tmp/evil $(id)/python3', 'suid');
    expect(safePathCmd[0].needsPathWarning).toBe(true);
    expect(safePathCmd[0].command).toContain("'/tmp/evil $(id)/python3'");

    const oversized = `${SAMPLE_SUDO_SUID_QUICK}\n${'A'.repeat(MAX_PRIVESC_INPUT_BYTES + 100)}`;
    const bounded = parsePrivEscArtifact(oversized);
    expect(bounded).not.toBeNull();
    expect(bounded!.truncated).toBe(true);
  });

  it('handles real-world linpeas.sh annotations and multi-line winPEASx64 bracketed service blocks', () => {
    const realLinpeasBlock = [
      '╔══════════╣ SUID - Check easy privesc, exploits and write perms',
      '-rwsr-xr-x 1 root root 54K Jan 10 2025 /usr/local/bin/python3.11 (Unknown SUID binary!)',
      '-rwsr-xr-x 1 root root 18K Feb 01 2025 /opt/tools/helper ---> Check custom binary',
      '╔══════════╣ Capabilities',
      '/usr/bin/perl5.34.0 = cap_setuid+ep (cap_setuid)',
    ].join('\n');

    const linRes = parsePrivEscArtifact(realLinpeasBlock);
    expect(linRes).not.toBeNull();
    expect(linRes!.findings.some((f) => f.fullPath === '/usr/local/bin/python3.11')).toBe(true);
    expect(linRes!.findings.some((f) => f.fullPath === '/opt/tools/helper' && f.isCustomPath)).toBe(true);
    expect(linRes!.findings.some((f) => f.category === 'capabilities' && f.fullPath === '/usr/bin/perl5.34.0')).toBe(true);

    const realWinpeasBlock = [
      '══════════╣ Modifiable Services',
      'BackupSvc(Backup Service)[C:\\Apps\\Backup\\backup-agent.exe] - Auto - Running',
      '    YOU CAN MODIFY THIS SERVICE: AllAccess',
      'UpdaterSvc(Updater)[C:\\Program Files\\Custom App\\Updater\\svc.exe] - Auto - Running - No quotes and Space detected',
    ].join('\n');

    const winRes = parsePrivEscArtifact(realWinpeasBlock);
    expect(winRes).not.toBeNull();
    expect(
      winRes!.findings.some(
        (f) => f.category === 'windows-service' && f.fullPath === 'C:\\Apps\\Backup\\backup-agent.exe'
      )
    ).toBe(true);
    expect(
      winRes!.findings.some(
        (f) => f.category === 'windows-service' && f.fullPath === 'C:\\Program Files\\Custom App\\Updater\\svc.exe'
      )
    ).toBe(true);

    // Unsafe Windows path with shell metacharacters & JS replace `$&` sequence must flag needsPathWarning and not expand `$&`
    const hostileWin = parsePrivEscArtifact(
      'You can modify this service: EvilSvc (SERVICE_ALL_ACCESS) [C:\\Apps\\$&$(calc)%TEMP%\\svc.exe]'
    );
    expect(hostileWin).not.toBeNull();
    const evilFinding = hostileWin!.findings.find((f) => f.category === 'windows-service');
    expect(evilFinding).toBeDefined();
    expect(evilFinding!.needsPathWarning).toBe(true);
    expect(evilFinding!.commands[0].needsPathWarning).toBe(true);
    expect(evilFinding!.commands[0].command).toContain('C:\\Apps\\$&$(calc)%TEMP%\\svc.exe');
    expect(evilFinding!.commands[0].command).not.toContain('<FullBinaryPath>');
  });
});
