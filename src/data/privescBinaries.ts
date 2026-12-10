/**
 * Original offline Unix Binary Privilege Audit Reference (standard Unix binaries).
 *
 * Classifies binaries commonly flagged in `sudo -l`, SUID/SGID scans (`find / -perm -4000`),
 * and Linux file capability scans (`getcap -r /`), with full-path normalization,
 * custom-path anomaly detection, "Why Full Path Matters" explanations, safe verification
 * commands, and remediation guidance.
 */

import { quotePosixPath } from '../utils/privescDetect';
import { binaryReferenceUrl } from './privescNextSteps';

export type BinaryContext = 'sudo' | 'suid' | 'cap' | 'file-read' | 'file-write' | 'shell' | 'lib-load';

export type BinaryArchetype =
  | 'interpreter'
  | 'shell'
  | 'editor'
  | 'pager'
  | 'archiver'
  | 'file-reader'
  | 'file-writer'
  | 'exec-wrapper'
  | 'network'
  | 'compiler'
  | 'system-ctl'
  | 'package-mgr'
  | 'database'
  | 'debugger'
  | 'misc';

export interface BinaryCommandAudit {
  /** 'escalate' = next-step card, 'verify' / 'fix' = audit and remediation cards. */
  kind?: 'escalate' | 'verify' | 'fix';
  context: BinaryContext;
  label: string;
  command: string;
  howItWorks: string;
  fullPathWhy: string;
  needsPathWarning: boolean;
}

export interface BinaryAuditProfile {
  name: string;
  normalizedFrom?: string;
  defaultPath: string;
  archetype: BinaryArchetype;
  contexts: BinaryContext[];
  riskSummary: string;
  remediation: string;
  /** Optional external reference URL for authorized lab study (never fetched automatically). */
  referenceUrl: string;
}

const CONTEXT_FLAG_MAP: Record<string, BinaryContext> = {
  S: 'sudo',
  U: 'suid',
  C: 'cap',
  R: 'file-read',
  W: 'file-write',
  H: 'shell',
  L: 'lib-load',
};

const ARCHETYPE_CODE_MAP: Record<string, BinaryArchetype> = {
  I: 'interpreter',
  H: 'shell',
  E: 'editor',
  P: 'pager',
  A: 'archiver',
  R: 'file-reader',
  W: 'file-writer',
  X: 'exec-wrapper',
  N: 'network',
  C: 'compiler',
  Y: 'system-ctl',
  K: 'package-mgr',
  D: 'database',
  G: 'debugger',
  M: 'misc',
};

const ARCHETYPE_DESCRIPTIONS: Record<BinaryArchetype, string> = {
  interpreter:
    'Script runtime capable of arbitrary OS command invocation, file I/O, and UID/capability transitions when run with elevated privileges.',
  shell:
    'Interactive command interpreter that can preserve elevated effective UIDs (e.g., via `-p`) or inherit privileged parent tokens.',
  editor:
    'Text editor supporting embedded subshell escapes, command execution macros, or privileged read/write access to arbitrary system files.',
  pager:
    'Terminal pager or documentation viewer that supports interactive `!` subcommand escapes and arbitrary privileged file viewing.',
  archiver:
    'Archive/sync utility capable of reading restricted files, overwriting protected targets, or invoking checkpoint/filter commands.',
  'file-reader':
    'File inspection utility that can expose restricted files such as `/etc/shadow`, private SSH keys, or root flags when privileged.',
  'file-writer':
    'File copy/write utility capable of overwriting sensitive configuration files (`/etc/passwd`, `/etc/sudoers`, cron jobs, SSH keys).',
  'exec-wrapper':
    'Process launcher or scheduling wrapper designed to invoke child commands directly under its own elevated execution context.',
  network:
    'Network transfer or socket utility able to exfiltrate protected local files, write remote content to disk, or spawn command handlers.',
  compiler:
    'Build/compiler toolchain capable of executing arbitrary build hooks, preprocessors, or compiling privileged helper code.',
  'system-ctl':
    'System administration or container control binary capable of managing root services, privileged mounts, or host namespaces.',
  'package-mgr':
    'Package manager able to execute maintainer scripts or install privileged payloads when granted root/sudo execution.',
  database:
    'Database client supporting OS shell escapes, local file reads, or writing output to arbitrary filesystem locations.',
  debugger:
    'Tracing/debugging utility that can spawn child processes or attach to target execution contexts under elevated privileges.',
  misc:
    'System utility with documented privilege-boundary bypass surfaces (subcommand execution, privileged file I/O, or library loading).',
};

/**
 * Standard Linux SUID binaries commonly present on hardened base installs.
 * Filtered out of SUID critical noise unless installed in a non-standard custom path
 * (note: `pkexec` is surfaced separately for CVE-2021-4034 patch verification).
 */
export const STANDARD_OS_SUID_BINARIES = new Set<string>([
  'passwd',
  'chfn',
  'chsh',
  'gpasswd',
  'newgrp',
  'su',
  'sudo',
  'mount',
  'umount',
  'ping',
  'ping6',
  'fusermount',
  'fusermount3',
  'ntfs-3g',
  'unix_chkpwd',
  'dbus-daemon-launch-helper',
  'ssh-keysign',
  'polkit-agent-helper-1',
  'pppd',
  'xorg.wrap',
  'pt_chown',
  'wall',
  'write',
  'chage',
  'expiry',
  'mtr-packet',
  'pam_timestamp_check',
  'ksu',
]);

/**
 * Compact catalog of Unix binaries.
 * Format: `name:FLAGS:ARCHETYPE`
 * Flags: S=sudo, U=suid, C=capabilities, R=file-read, W=file-write, H=shell, L=lib-load
 */
const PACKED_UNIX_BINARIES: readonly string[] = [
  // Interpreters & runtimes
  'python:SUCRWHL:I', 'python2:SUCRWHL:I', 'python3:SUCRWHL:I', 'perl:SUCRWH:I', 'ruby:SUCRWHL:I',
  'php:SUCRWH:I', 'node:SUCRWH:I', 'lua:SUCRWH:I', 'awk:SURWH:I', 'gawk:SURWH:I',
  'mawk:SURWH:I', 'nawk:SURWH:I', 'tclsh:SUH:I', 'wish:SH:I', 'expect:SUH:I',
  'julia:SUCRWH:I', 'octave:SH:I', 'irb:SH:I', 'pry:SH:I', 'pwsh:SH:I',
  'jjs:SURWH:I', 'jrunscript:SURWH:I', 'ksshell:SR:I', 'a2p:SH:I', 'byebug:SH:I',
  'pdb:SH:I', 'rake:SRH:I', 'bundler:SH:I', 'composer:SH:I', 'dotnet:SRH:I',
  'facter:SH:I', 'puppet:SRWH:I', 'ansible-playbook:SH:I', 'ansible-test:SH:I', 'bpftrace:SH:I',
  'slsh:SH:I', 'elvish:SURWH:I', 'ginsh:SH:I', 'ghc:SH:I', 'ghci:SH:I',
  'gimp:SUCRWHL:I', 'guile:SH:I', 'js:SH:I', 'perlbug:SH:I', 'r:SH:I',
  // Shells
  'bash:SURWH:H', 'sh:SUH:H', 'dash:SUH:H', 'zsh:SURWH:H', 'ksh:SURWH:H',
  'csh:SUH:H', 'tcsh:SUH:H', 'fish:SUH:H', 'ash:SUH:H', 'yash:SUH:H',
  'sash:SUH:H', 'posh:SUH:H', 'rc:SUH:H', 'busybox:SURWH:H', 'rbash:SH:H',
  // Editors
  'vim:SUCRWHL:E', 'vi:SRWH:E', 'nvim:SUCRWHL:E', 'vimdiff:SUCRWHL:E', 'rvim:SUCRWHL:E',
  'view:SUCRWHL:E', 'rview:SUCRWHL:E', 'nano:SRWH:E', 'pico:SRWH:E', 'ed:SURWH:E',
  'ex:SRWH:E', 'red:SRW:E', 'emacs:SURWH:E', 'joe:SH:E', 'ne:SH:E',
  'vipw:SH:E', 'vigr:SH:E', 'visudo:SH:E', 'xpad:SR:E', 'gedit:SRW:E',
  // Pagers & docs
  'less:SURWH:P', 'more:SUH:P', 'man:SRH:P', 'pg:SURH:P', 'most:SURH:P',
  'xmore:SUR:P', 'info:SRH:P', 'journalctl:SH:P', 'dmesg:SRH:P', 'git:SRH:P',
  'yelp:SR:P', 'zathura:SH:P', 'ispell:SUH:P', 'aspell:SUR:P', 'nroff:SR:P',
  'troff:SR:P', 'soelim:SUR:P', 'zsoelim:SUR:P', 'tbl:SUR:P', 'eqn:SUR:P',
  'pic:SRH:P', 'ul:SUR:P', 'groff:SH:P',
  // Execution wrappers & launchers
  'find:SUH:X', 'env:SUH:X', 'nice:SUH:X', 'ionice:SUH:X', 'timeout:SUH:X',
  'stdbuf:SUH:X', 'time:SUH:X', 'watch:SUH:X', 'xargs:SURH:X', 'nohup:SUH:X',
  'script:SH:X', 'rlwrap:SURWH:X', 'setarch:SUH:X', 'unshare:SUH:X', 'nsenter:SH:X',
  'chroot:SUH:X', 'capsh:SUH:X', 'flock:SUH:X', 'taskset:SUH:X', 'choom:SUH:X',
  'cpulimit:SUH:X', 'logsave:SUH:X', 'multitime:SUH:X', 'pexec:SUH:X', 'run-parts:SUH:X',
  'run-mailcap:SRWH:X', 'runscript:SH:X', 'setlock:SUH:X', 'softlimit:SUH:X', 'start-stop-daemon:SUH:X',
  'sudo:SH:X', 'su:SH:X', 'sg:SH:X', 'pkexec:SH:X', 'at:SH:X',
  'batch:SH:X', 'crontab:SH:X', 'screen:SWH:X', 'tmux:SRH:X', 'tmate:SH:X',
  'openvt:SH:X', 'ssh-agent:SUH:X', 'sshpass:SUH:X', 'torify:SH:X', 'torsocks:SH:X',
  'fakeroot:SH:X', 'doas:SH:X', 'dc:SH:X', 'gtester:SUWH:X', 'task:SH:X',
  'tasksh:SH:X', 'iftop:SH:X', 'top:SH:X', 'htop:SH:X', 'ncdu:SH:X',
  'mc:SH:X', 'ranger:SH:X', 'lf:SH:X', 'dialog:SUR:X', 'whiptail:SUR:X',
  'xdotool:SUH:X', 'xmodmap:SUR:X', 'dosbox:SURW:X', 'minicom:SH:X', 'eb:SH:X',
  'cowsay:SH:X', 'cowthink:SH:X', 'neofetch:SRH:X', 'pdftex:SH:X', 'pdflatex:SRH:X',
  'latex:SRH:X', 'latexmk:SRH:X', 'lualatex:SH:X', 'luatex:SH:X', 'tex:SH:X',
  'xelatex:SRH:X', 'xetex:SRH:X', 'dvips:SH:X', 'cobc:SH:X', 'split:SRWH:X',
  // Archivers & sync
  'tar:SURWH:A', 'zip:SURH:A', 'unzip:SU:A', 'gzip:SUR:A', 'bzip2:SUR:A',
  'xz:SUR:A', 'zcat:SUR:A', 'bzcat:SUR:A', 'xzcat:SUR:A', 'cpio:SURWH:A',
  'rsync:SUH:A', 'ar:SUR:A', '7z:SR:A', 'unsquashfs:SU:A', 'genisoimage:SUR:A',
  'restic:SU:A', 'cabextract:SR:A', 'pax:SRW:A', 'rar:SR:A', 'unrar:SR:A',
  // File readers & text processors
  'cat:SUR:R', 'head:SUR:R', 'tail:SUR:R', 'tac:SUR:R', 'nl:SUR:R',
  'od:SUR:R', 'xxd:SURW:R', 'hexdump:SUR:R', 'hd:SUR:R', 'base64:SUR:R',
  'base32:SUR:R', 'basenc:SUR:R', 'strings:SUR:R', 'grep:SUR:R',
  'egrep:SUR:R', 'fgrep:SUR:R', 'rg:SUR:R', 'ag:SUR:R', 'sort:SUR:R',
  'uniq:SUR:R', 'cut:SUR:R', 'tr:SR:R', 'paste:SUR:R', 'diff:SUR:R',
  'comm:SUR:R', 'fold:SUR:R', 'fmt:SUR:R', 'column:SUR:R', 'rev:SUR:R',
  'shuf:SURW:R', 'csplit:SURW:R', 'iconv:SURW:R', 'file:SUR:R', 'expand:SUR:R',
  'unexpand:SUR:R', 'join:SUR:R', 'look:SUR:R', 'pr:SR:R', 'ptx:SUR:R',
  'wc:SUR:R', 'date:SUR:R', 'readelf:SUR:R', 'nm:SUR:R', 'objdump:SUR:R',
  'jq:SUR:R', 'yq:SUR:R', 'csvtool:SURWH:R', 'sed:SURWH:R', 'highlight:SUR:R',
  'bat:SRH:R', 'batcat:SRH:R', 'uuencode:SUR:R', 'uudecode:SUR:R', 'atobm:SUR:R',
  'bridge:SUR:R', 'clamscan:SU:R', 'cupsfilter:SUR:R', 'dmidecode:S:R', 'efax:SU:R',
  'espeak:SR:R', 'exiftool:SRW:R', 'gcore:SUR:R', 'msgattrib:SUR:R', 'msgcat:SUR:R',
  'msgconv:SUR:R', 'msgfilter:SURH:R', 'msgmerge:SUR:R', 'msguniq:SUR:R', 'redcarpet:SR:R',
  'tic:SUR:R', 'varnishncsa:SUW:R', 'wall:SR:R', 'ss:SUR:R', 'nft:SUR:R',
  'ip:SUR:R', 'sysctl:SUR:R', 'ab:SU:R', 'scanmem:SUH:R',
  // File writers & permission tools
  'cp:SURW:W', 'mv:SUW:W', 'dd:SURW:W', 'tee:SURW:W', 'install:SU:W',
  'chmod:SU:W', 'chown:SU:W', 'setfacl:SU:W', 'ln:SW:W', 'truncate:SW:W',
  'shred:SW:W', 'sponge:SW:W', 'patch:SRW:W',
  // Network & transfer tools
  'curl:SURW:N', 'wget:SURWH:N', 'nc:SH:N', 'ncat:SH:N', 'netcat:SH:N',
  'socat:SH:N', 'openssl:SUCRWL:N', 'ssh:SRH:N', 'scp:SH:N', 'sftp:SH:N',
  'ftp:SH:N', 'tftp:SU:N', 'telnet:SH:N', 'nmap:SURWH:N', 'tcpdump:S:N',
  'tshark:SH:N', 'wireshark:SR:N', 'hping3:SUH:N', 'fping:SR:N', 'whois:SR:N',
  'dig:SR:N', 'lftp:SH:N', 'ncftp:SH:N', 'psftp:SH:N', 'aria2c:S:N',
  'smbclient:SH:N', 'ssh-keygen:SUL:N', 'ssh-keyscan:SUR:N', 'w3m:SUR:N', 'links:SUR:N',
  'lynx:SRH:N', 'alpine:SUR:N', 'mail:SH:N', 'lwp-download:SRW:N', 'lwp-request:SR:N',
  'mosquitto:SR:N', 'mtr:SR:N', 'ntpdate:SR:N', 'openvpn:SURH:N', 'rtorrent:SH:N',
  'socket:SH:N', 'finger:S:N', 'fetch:SRW:N',
  // Compilers & build systems
  'make:SUH:C', 'gcc:SRWH:C', 'cc:SRWH:C', 'clang:SRWH:C', 'c++:SRWH:C',
  'g++:SRWH:C', 'nasm:SUR:C', 'as:SUR:C', 'ld:SH:C', 'ld.so:SUH:C',
  'ldconfig:SL:C', 'cmake:SH:C', 'meson:SH:C', 'ninja:SH:C', 'ant:SH:C',
  'mvn:SH:C', 'gradle:SH:C', 'cargo:SH:C', 'go:SH:C',
  // System control & containers
  'systemctl:SH:Y', 'service:SH:Y', 'busctl:SH:Y', 'loginctl:SH:Y', 'timedatectl:SH:Y',
  'systemd-resolve:SH:Y', 'docker:SURWH:Y', 'podman:SURWH:Y', 'lxc:SH:Y', 'lxd:SH:Y',
  'kubectl:SH:Y', 'virsh:SWH:Y', 'vagrant:SH:Y', 'mount:S:Y', 'debugfs:SUH:Y',
  'dmsetup:SU:Y', 'update-alternatives:S:Y', 'gcloud:SH:Y', 'aws:SH:Y', 'az:SH:Y',
  'check_by_ssh:SH:Y', 'check_cups:SR:Y', 'check_log:SRW:Y', 'check_memory:SR:Y', 'check_raid:SR:Y',
  'check_ssl_cert:SH:Y', 'check_statusfile:SR:Y', 'crash:SH:Y', 'distcc:SUH:Y',
  // Package managers
  'apt-get:SH:K', 'apt:SH:K', 'dpkg:SH:K', 'rpm:SH:K', 'rpmdb:SH:K',
  'rpmquery:SH:K', 'rpmverify:SH:K', 'yum:SH:K', 'dnf:SH:K', 'zypper:SH:K',
  'pacman:SH:K', 'apk:SH:K', 'opkg:SH:K', 'pkg:SH:K', 'snap:SH:K',
  'pip:SRWH:K', 'pip3:SRWH:K', 'easy_install:SRWH:K', 'gem:SH:K', 'npm:SH:K',
  'yarn:SH:K', 'cpan:SH:K', 'luarocks:SH:K',
  // Databases
  'sqlite3:SURWH:D', 'mysql:SH:D', 'psql:SH:D', 'redis-cli:SW:D', 'tdbtool:SH:D',
  'mongo:SH:D', 'mongosh:SH:D',
  // Debuggers & tracers
  'gdb:SUCRWHL:G', 'strace:SUWH:G', 'ltrace:SRWH:G', 'perf:SUH:G', 'pidstat:SUH:G',
  'valgrind:SH:G', 'lldb:SH:G',
  // Misc specialized utilities
  'scrot:SH:M', 'svn:SH:M', 'hg:SH:M', 'cvs:SH:M', 'pdftoppm:SR:M',
  'pdftotext:SR:M', 'pandoc:SRW:M', 'convert:SRW:M', 'ffmpeg:SRW:M', 'sox:SR:M',
  'gpg:SR:M', 'keytool:SR:M',
];

const BINARY_MAP = new Map<string, BinaryAuditProfile>();

function parseContexts(flagStr: string): BinaryContext[] {
  const out: BinaryContext[] = [];
  for (const ch of flagStr) {
    const mapped = CONTEXT_FLAG_MAP[ch];
    if (mapped && !out.includes(mapped)) out.push(mapped);
  }
  return out;
}

function buildRemediation(name: string, contexts: BinaryContext[]): string {
  const steps: string[] = [];
  if (contexts.includes('suid')) {
    steps.push(`remove unnecessary SUID/SGID bit (chmod u-s /path/to/${name})`);
  }
  if (contexts.includes('cap')) {
    steps.push(`clear excess file capabilities (setcap -r /path/to/${name})`);
  }
  if (contexts.includes('sudo')) {
    steps.push(`restrict or remove ${name} from sudoers (avoid NOPASSWD/wildcards and enforce exact full-path arguments)`);
  }
  if (steps.length === 0) {
    steps.push(`enforce least-privilege execution policies around ${name}`);
  }
  return `Harden via least privilege: ${steps.join('; ')}.`;
}

for (const row of PACKED_UNIX_BINARIES) {
  const [name, flags, archCode] = row.split(':');
  if (!name || !flags || !archCode) continue;
  const archetype = ARCHETYPE_CODE_MAP[archCode] ?? 'misc';
  const contexts = parseContexts(flags);
  const defaultPath = `/usr/bin/${name}`;
  BINARY_MAP.set(name, {
    name,
    defaultPath,
    archetype,
    contexts,
    riskSummary: ARCHETYPE_DESCRIPTIONS[archetype],
    remediation: buildRemediation(name, contexts),
    referenceUrl: `https://gtfobins.github.io/gtfobins/${encodeURIComponent(name)}/`,
  });
}

/** Builds an optional external reference URL anchored to a specific privilege context (never fetched at runtime). */
export function buildBinaryReferenceUrl(name: string, context?: BinaryContext): string {
  return binaryReferenceUrl(name, context);
}

/** Total unique Unix binaries indexed in the offline audit catalog. */
export const TOTAL_INDEXED_UNIX_BINARIES = BINARY_MAP.size;

/** Returns all indexed binary profiles sorted alphabetically (for the searchable reference browser). */
export function listAllUnixBinaryProfiles(): BinaryAuditProfile[] {
  return Array.from(BINARY_MAP.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filters (by context) and ranks binary profiles for a search query.
 * Tiers (stable within a tier): 0 exact name, 1 resolved alias/full path,
 * 2 name prefix, 3 name substring, 4 archetype/riskSummary text only.
 */
export function rankBinaryProfiles(
  profiles: BinaryAuditProfile[],
  query: string,
  contextFilter: BinaryContext | 'all' = 'all'
): BinaryAuditProfile[] {
  const q = query.trim().toLowerCase();
  const pool =
    contextFilter === 'all' ? profiles : profiles.filter((p) => p.contexts.includes(contextFilter));
  if (!q) return pool;

  const resolvedName = resolveUnixBinary(q)?.name;
  const tiered: { profile: BinaryAuditProfile; tier: number }[] = [];
  for (const profile of pool) {
    const name = profile.name.toLowerCase();
    let tier = -1;
    if (name === q) tier = 0;
    else if (resolvedName && profile.name === resolvedName) tier = 1;
    else if (name.startsWith(q)) tier = 2;
    else if (name.includes(q)) tier = 3;
    else if (profile.archetype.toLowerCase().includes(q) || profile.riskSummary.toLowerCase().includes(q)) tier = 4;
    if (tier >= 0) tiered.push({ profile, tier });
  }
  // Array.prototype.sort is stable, so original order is kept within a tier.
  return tiered.sort((a, b) => a.tier - b.tier).map((t) => t.profile);
}

/** Returns the profile that exactly matches the query by name or resolved alias/full path, if any. */
export function findExactBinaryMatch(
  ranked: BinaryAuditProfile[],
  query: string
): BinaryAuditProfile | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const resolvedName = resolveUnixBinary(q)?.name;
  return (
    ranked.find((p) => p.name.toLowerCase() === q) ??
    (resolvedName ? ranked.find((p) => p.name === resolvedName) ?? null : null)
  );
}

/** Extracts the basename from a POSIX path or bare binary name. */
export function extractBinaryBasename(rawPathOrName: string): string {
  const trimmed = rawPathOrName.trim();
  const slashIdx = trimmed.lastIndexOf('/');
  const base = slashIdx >= 0 ? trimmed.slice(slashIdx + 1) : trimmed;
  return base.toLowerCase();
}

/**
 * Normalizes versioned or distribution-suffixed binary names to their canonical family
 * (e.g., `python3.11` -> `python3`, `vim.basic` -> `vim`, `perl5.34.0` -> `perl`, `gcc-12` -> `gcc`).
 */
export function normalizeBinaryName(rawPathOrName: string): string {
  const base = extractBinaryBasename(rawPathOrName);
  if (BINARY_MAP.has(base)) return base;

  // Strip distribution alternatives suffixes: vim.basic, vim.tiny, nc.traditional, tar.gnu
  const dotVariant = base.replace(/\.(?:basic|tiny|nox|gtk3|traditional|openbsd|gnu|orig|real|bin|static)$/, '');
  if (BINARY_MAP.has(dotVariant)) return dotVariant;

  // Versioned interpreters/compilers: python3.11 -> python3, php8.2 -> php, perl5.36.0 -> perl, lua5.4 -> lua, gcc-12 -> gcc
  const py3Match = /^python3(?:\.\d+)+$/.exec(dotVariant);
  if (py3Match) return 'python3';
  const py2Match = /^python2(?:\.\d+)+$/.exec(dotVariant);
  if (py2Match) return 'python2';

  const verStripped = dotVariant
    .replace(/[-_.]\d+(?:\.\d+)*$/, '')
    .replace(/(perl|php|ruby|lua|node|bash|zsh|ksh|gcc|clang|g\+\+|sqlite)\d+(?:\.\d+)*$/, '$1');
  if (BINARY_MAP.has(verStripped)) return verStripped;

  return base;
}

/** Looks up a binary by exact name, full path, or versioned alias. */
export function resolveUnixBinary(rawPathOrName: string): BinaryAuditProfile | null {
  const base = extractBinaryBasename(rawPathOrName);
  const normalized = normalizeBinaryName(rawPathOrName);
  const profile = BINARY_MAP.get(normalized);
  if (!profile) return null;
  if (normalized !== base) {
    return { ...profile, normalizedFrom: base };
  }
  return profile;
}

/** True when a POSIX path resides outside standard system binary directories. */
export function isNonStandardBinaryPath(fullPath: string): boolean {
  const clean = fullPath.trim();
  if (!clean.startsWith('/')) return false;
  return !/^\/(?:usr\/)?s?bin\/[^/]+$/.test(clean);
}

/**
 * Generates context-specific full-path verification & hardening guidance for any indexed binary
 * (or custom binary) using the EXACT full path extracted from the audit output.
 */
export function buildFullPathAuditCommands(
  profile: BinaryAuditProfile | null,
  fullPath: string,
  context: BinaryContext,
  extra?: { capability?: string; sudoArgs?: string; targetFile?: string }
): BinaryCommandAudit[] {
  const { quoted, needsWarning } = quotePosixPath(fullPath);
  const binName = profile?.name ?? extractBinaryBasename(fullPath);
  const targetFile = extra?.targetFile?.trim() || '/etc/shadow';
  const { quoted: quotedFile } = quotePosixPath(targetFile);
  const out: BinaryCommandAudit[] = [];

  if (context === 'sudo') {
    const argsSuffix = extra?.sudoArgs ? ` ${extra.sudoArgs}` : '';
    out.push({
      context: 'sudo',
      kind: 'verify',
      label: 'Verify Exact sudoers Full-Path Policy',
      command: `sudo -l && ls -la ${quoted}`,
      howItWorks: `Confirms the exact sudoers rule${argsSuffix ? ` (${argsSuffix.trim()})` : ''}, file ownership, and whether ${binName} is a symlink or writable wrapper.`,
      fullPathWhy: `sudo evaluates rules strictly against the canonical full path (${fullPath}). Invoking bare \`${binName}\` can fail policy matching or resolve to a different binary in $PATH; inspecting \`ls -la ${fullPath}\` also catches symlinked targets.`,
      needsPathWarning: needsWarning,
    });
    out.push({
      context: 'sudo',
      kind: 'verify',
      label: 'Check Binary Version & Hardening Fix',
      command: `timeout 3 ${quoted} --version </dev/null 2>&1 | head -n 2; file -L ${quoted}`,
      howItWorks: `Shows the version of ${binName} (some escapes only exist in certain versions) and what the file really is. \`timeout\` and \`</dev/null\` stop tools that ignore --version from waiting for input. Remediation: remove unnecessary NOPASSWD/wildcard grants in \`visudo\`.`,
      fullPathWhy: `Checking the exact path (${fullPath}) prevents version mismatches when multiple builds (e.g., /usr/bin vs /usr/local/bin) coexist on the same host.`,
      needsPathWarning: needsWarning,
    });
  } else if (context === 'suid') {
    out.push({
      context: 'suid',
      kind: 'verify',
      label: 'Inspect SUID Inode, Owner & Dynamic Libraries',
      command: `ls -la ${quoted} && file ${quoted} && ldd ${quoted} 2>/dev/null`,
      howItWorks: `Verifies owner is root, confirms the \`s\` SUID bit on the real binary (not a broken symlink), and inspects shared libraries or custom ELF metadata.`,
      fullPathWhy: `The SUID bit lives on the exact filesystem inode at ${fullPath}. Running bare \`${binName}\` may execute a non-SUID copy earlier in $PATH—always target ${fullPath} directly when auditing or testing in authorized labs.`,
      needsPathWarning: needsWarning,
    });
    out.push({
      context: 'suid',
      kind: 'fix',
      label: 'Remediation: Strip SUID Bit',
      command: `sudo chmod u-s ${quoted}`,
      howItWorks: `Removes the setuid bit from ${fullPath} so invocations run with the caller's normal UID rather than root's effective UID.`,
      fullPathWhy: `Applying \`chmod u-s\` to the exact path (${fullPath}) ensures the privileged copy (especially in /usr/local/bin or /opt) is actually remediated.`,
      needsPathWarning: needsWarning,
    });
  } else if (context === 'cap') {
    const capLabel = extra?.capability || 'cap_setuid+ep';
    out.push({
      context: 'cap',
      kind: 'verify',
      label: `Verify Capability (${capLabel}) on Exact Path`,
      command: `getcap ${quoted} && ls -la ${quoted}`,
      howItWorks: `Confirms ${capLabel} is active in the Permitted/Effective (+ep) sets on ${fullPath} and checks who can execute it.`,
      fullPathWhy: `Linux file capabilities are stored as \`security.capability\` xattrs on a specific file inode (${fullPath}). Only invoking that exact path grants ${capLabel}; another copy elsewhere in $PATH will not carry the capability.`,
      needsPathWarning: needsWarning,
    });
    out.push({
      context: 'cap',
      kind: 'fix',
      label: 'Remediation: Clear Excess Capabilities',
      command: `sudo setcap -r ${quoted}`,
      howItWorks: `Removes the \`security.capability\` extended attribute from ${fullPath} to eliminate the privilege boundary bypass.`,
      fullPathWhy: `Must target the exact inode path (${fullPath}) returned by \`getcap -r /\`.`,
      needsPathWarning: needsWarning,
    });
  } else if (context === 'file-read') {
    out.push({
      context: 'file-read',
      kind: 'verify',
      label: 'Verify Privileged File-Read Scope',
      command: `ls -la ${quoted} && ls -la ${quotedFile}`,
      howItWorks: `Confirms ${binName} holds elevated privileges (SUID, capability, or sudo) capable of reading restricted files such as ${targetFile}.`,
      fullPathWhy: `Always specify both the privileged binary full path (${fullPath}) and the target file full path (${targetFile}) so relative working directories and $PATH precedence never skew verification.`,
      needsPathWarning: needsWarning,
    });
  } else if (context === 'file-write') {
    out.push({
      context: 'file-write',
      kind: 'verify',
      label: 'Verify Privileged File-Write Exposure',
      command: `ls -la ${quoted} && stat ${quoted}`,
      howItWorks: `Confirms whether elevated invocation of ${binName} can overwrite sensitive system files (such as /etc/passwd, /etc/sudoers, or cron jobs).`,
      fullPathWhy: `Operating on the exact full path (${fullPath}) confirms which binary holds the privileged write vector and ensures remediation targets the right file.`,
      needsPathWarning: needsWarning,
    });
  } else {
    out.push({
      context,
      kind: 'verify',
      label: 'Inspect Binary Permissions & Full Path',
      command: `ls -la ${quoted} && file ${quoted}`,
      howItWorks: `Audits ownership, mode bits, and binary type for ${fullPath} before documenting authorized lab findings.`,
      fullPathWhy: `Explicit full paths (${fullPath}) eliminate $PATH ambiguity and match exact sudoers, SUID, and capability records.`,
      needsPathWarning: needsWarning,
    });
  }

  return out;
}
