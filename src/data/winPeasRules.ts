/**
 * Original Windows privilege-audit detection rules for WinPEAS and `whoami /all` / `whoami /priv` logs.
 * Covers token privileges, service misconfigurations, registry elevation settings, and sensitive paths
 * with full-path resolution explanations and remediation guidance.
 */

export type WinRuleSeverity = 'critical' | 'high' | 'medium' | 'info';

export interface WinCommandHint {
  label: string;
  command: string;
  howItWorks: string;
  fullPathWhy: string;
}

export interface WinPrivEscRule {
  id: string;
  title: string;
  severity: WinRuleSeverity;
  category: 'token-privilege' | 'windows-service' | 'registry-policy' | 'windows-group' | 'credential-artifact';
  matchRegex: RegExp;
  /** When true, only fires as high/critical if the line does NOT mark the privilege Disabled. */
  requireEnabled?: boolean;
  technique: string;
  explanation: string;
  remediation: string;
  commands: WinCommandHint[];
}

export const WINDOWS_PRIVESC_RULES: readonly WinPrivEscRule[] = [
  {
    id: 'win-se-impersonate',
    title: 'SeImpersonatePrivilege Enabled',
    severity: 'critical',
    category: 'token-privilege',
    matchRegex: /\bSeImpersonatePrivilege\b/i,
    requireEnabled: true,
    technique: 'Windows Token Impersonation (T1134.001)',
    explanation:
      'Service accounts holding an active SeImpersonatePrivilege token can impersonate higher-privileged client tokens obtained via named pipes or local COM/RPC endpoints.',
    remediation:
      'Remove SeImpersonatePrivilege from non-essential accounts via Local Security Policy (secpol.msc -> User Rights Assignment) and isolate web/app pool identities.',
    commands: [
      {
        label: 'Verify Token & Service Context',
        command: 'whoami /priv && whoami /groups',
        howItWorks: 'Confirms SeImpersonatePrivilege state is Enabled in the current process token before lab validation.',
        fullPathWhy:
          'When staging authorized lab verification binaries on Windows, invoke them by explicit writable path (for example C:\\Windows\\Tasks\\<tool>.exe) so current-directory PATH lookup and AppLocker directory rules are unambiguous.',
      },
      {
        label: 'Check Writable Staging Directory Permissions',
        command: 'icacls C:\\Windows\\Tasks',
        howItWorks: 'Inspects ACLs on standard Windows writable lab staging paths without relying on relative working directories.',
        fullPathWhy:
          'Explicit absolute paths prevent accidental execution from restricted directories or unintended PATH precedence.',
      },
    ],
  },
  {
    id: 'win-se-assign-primary',
    title: 'SeAssignPrimaryTokenPrivilege Enabled',
    severity: 'critical',
    category: 'token-privilege',
    matchRegex: /\bSeAssignPrimaryTokenPrivilege\b/i,
    requireEnabled: true,
    technique: 'Primary Token Assignment (T1134.002)',
    explanation:
      'Allows replacing the primary access token of a newly created child process, creating the same high-impact local elevation surface as SeImpersonatePrivilege.',
    remediation:
      'Restrict SeAssignPrimaryTokenPrivilege strictly to required Windows system services.',
    commands: [
      {
        label: 'Inspect Process Privilege State',
        command: 'whoami /priv | findstr /i "AssignPrimary Impersonate"',
        howItWorks: 'Verifies whether the token privilege is actively Enabled rather than merely present in Disabled state.',
        fullPathWhy:
          'Reference system utilities or test binaries using explicit paths (C:\\Windows\\System32\\...) to avoid DLL/binary search-order confusion.',
      },
    ],
  },
  {
    id: 'win-se-backup',
    title: 'SeBackupPrivilege Enabled',
    severity: 'critical',
    category: 'token-privilege',
    matchRegex: /\bSeBackupPrivilege\b/i,
    requireEnabled: true,
    technique: 'Backup Read Bypass (T1003.002)',
    explanation:
      'Grants read access to any file or registry hive on the host regardless of its ACL, enabling offline inspection of protected files or SAM/SYSTEM/NTDS hives in lab assessments.',
    remediation:
      'Remove non-admin accounts from Backup Operators and revoke SeBackupPrivilege unless explicitly required for backup software.',
    commands: [
      {
        label: 'Audit Local Registry Hive Access (Authorized Lab)',
        command: 'reg save HKLM\\SAM C:\\Windows\\Temp\\sam.bak && reg save HKLM\\SYSTEM C:\\Windows\\Temp\\sys.bak',
        howItWorks: 'Tests whether the backup right allows exporting protected registry hives to an explicit destination file.',
        fullPathWhy:
          'Writing to an explicit full path (C:\\Windows\\Temp\\...) guarantees the destination is writable and avoids failing in read-only System32 working directories.',
      },
    ],
  },
  {
    id: 'win-se-restore',
    title: 'SeRestorePrivilege Enabled',
    severity: 'high',
    category: 'token-privilege',
    matchRegex: /\bSeRestorePrivilege\b/i,
    requireEnabled: true,
    technique: 'Arbitrary Write via Backup Semantics (T1543)',
    explanation:
      'Allows writing files and registry keys while bypassing standard DACL checks when opened with backup semantics.',
    remediation: 'Restrict SeRestorePrivilege strictly to dedicated backup service accounts.',
    commands: [
      {
        label: 'Verify Token Group & Restore Rights',
        command: 'whoami /priv | findstr /i "SeRestorePrivilege"',
        howItWorks: 'Confirms SeRestorePrivilege is Enabled and determines whether SeBackupPrivilege is paired with it.',
        fullPathWhy:
          'Windows restore operations target exact NTFS file paths or full registry paths (HKLM\\SYSTEM\\CurrentControlSet\\Services\\...) to avoid modifying unintended entries.',
      },
    ],
  },
  {
    id: 'win-se-debug',
    title: 'SeDebugPrivilege Enabled',
    severity: 'critical',
    category: 'token-privilege',
    matchRegex: /\bSeDebugPrivilege\b/i,
    requireEnabled: true,
    technique: 'Process Memory & Handle Access (T1055)',
    explanation:
      'Allows opening handles to any process on the system, including SYSTEM processes, permitting inspection or parent-process handle abuse.',
    remediation: 'Remove SeDebugPrivilege from all non-administrator accounts and developer workstations.',
    commands: [
      {
        label: 'Enumerate SYSTEM Processes',
        command: 'tasklist /v | findstr /i "SYSTEM"',
        howItWorks: 'Lists active SYSTEM-owned processes to verify scope of SeDebugPrivilege exposure.',
        fullPathWhy:
          'Inspect executable full paths via WMIC/PowerShell (`Get-Process | Select Name,Path`) before auditing process boundaries.',
      },
    ],
  },
  {
    id: 'win-se-take-ownership',
    title: 'SeTakeOwnershipPrivilege Enabled',
    severity: 'high',
    category: 'token-privilege',
    matchRegex: /\bSeTakeOwnershipPrivilege\b/i,
    requireEnabled: true,
    technique: 'Object Ownership Takeover (T1222.001)',
    explanation:
      'Permits taking ownership of any securable file, folder, or registry key and subsequently updating its ACL.',
    remediation: 'Restrict SeTakeOwnershipPrivilege exclusively to the built-in Administrators group.',
    commands: [
      {
        label: 'Inspect Target File Ownership & ACL',
        command: 'icacls "C:\\Path\\To\\ProtectedTarget"',
        howItWorks: 'Reviews current owner and ACEs on a sensitive full path before testing ownership controls.',
        fullPathWhy:
          'Both `takeown /f` and `icacls` operate on exact filesystem paths; quoting the full path prevents space splitting.',
      },
    ],
  },
  {
    id: 'win-se-load-driver',
    title: 'SeLoadDriverPrivilege Enabled',
    severity: 'high',
    category: 'token-privilege',
    matchRegex: /\bSeLoadDriverPrivilege\b/i,
    requireEnabled: true,
    technique: 'Kernel Driver Loading (T1068)',
    explanation:
      'Allows loading and unloading kernel-mode device drivers, which can elevate privileges to kernel/SYSTEM if vulnerable signed drivers are permitted.',
    remediation: 'Remove SeLoadDriverPrivilege from non-admin users and enable Microsoft Vulnerable Driver Blocklist / HVCI.',
    commands: [
      {
        label: 'Check Loaded Drivers & Code Integrity',
        command: 'driverquery /v && reg query HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Config',
        howItWorks: 'Checks loaded driver paths and verifies whether driver blocklist / code integrity enforcement is active.',
        fullPathWhy:
          'Kernel driver registration references an absolute NT image path (`\\??\\C:\\...`); verifying exact paths confirms driver provenance.',
      },
    ],
  },
  {
    id: 'win-se-manage-volume',
    title: 'SeManageVolumePrivilege Enabled',
    severity: 'high',
    category: 'token-privilege',
    matchRegex: /\bSeManageVolumePrivilege\b/i,
    requireEnabled: true,
    technique: 'Volume Management Arbitrary Write',
    explanation:
      'Allows opening raw volume handles and modifying arbitrary files on the system volume, creating a well-documented local elevation risk.',
    remediation: 'Revoke SeManageVolumePrivilege from non-administrative accounts.',
    commands: [
      {
        label: 'Verify Volume Privilege State',
        command: 'whoami /priv | findstr /i "SeManageVolumePrivilege"',
        howItWorks: 'Confirms whether the privilege is Enabled in the current session token.',
        fullPathWhy:
          'Volume-level operations target explicit device paths (`\\\\.\\C:`) and absolute file paths on the NTFS partition.',
      },
    ],
  },
  {
    id: 'win-always-install-elevated',
    title: 'AlwaysInstallElevated Registry Policy Enabled',
    severity: 'critical',
    category: 'registry-policy',
    matchRegex: /AlwaysInstallElevated.*(?:0x1|[:=]\s*1\b|\bset to 1\b|Enabled|True)/i,
    technique: 'Elevated Windows Installer Policy (T1548.002)',
    explanation:
      'When both HKCU and HKLM AlwaysInstallElevated registry values are set to 1, Windows Installer runs any `.msi` package with NT AUTHORITY\\SYSTEM privileges.',
    remediation:
      'Disable AlwaysInstallElevated in both HKLM and HKCU Group Policy (`Computer/User Configuration -> Administrative Templates -> Windows Components -> Windows Installer`).',
    commands: [
      {
        label: 'Verify Both HKLM and HKCU Keys',
        command:
          'reg query HKCU\\SOFTWARE\\Policies\\Microsoft\\Windows\\Installer /v AlwaysInstallElevated && reg query HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Installer /v AlwaysInstallElevated',
        howItWorks: 'Confirms both policy hives are set to 0x1; elevation only applies when BOTH keys are enabled.',
        fullPathWhy:
          'Always reference both full registry hive paths (`HKCU\\...` and `HKLM\\...`) and pass an absolute `.msi` path to `msiexec` during authorized lab verification.',
      },
    ],
  },
  {
    id: 'win-unquoted-service-path',
    title: 'Unquoted Windows Service Path Detected',
    severity: 'high',
    category: 'windows-service',
    matchRegex: /Unquoted Service Path|No quotes and Space detected/i,
    technique: 'Service Path Interception (T1574.009)',
    explanation:
      'An unquoted service binary path containing spaces causes Windows CreateProcess to probe intermediate executable names along each space boundary (e.g., `C:\\Program.exe`, `C:\\Program Files\\My.exe`).',
    remediation:
      'Wrap the service `ImagePath` registry value in double quotes and verify non-admin users lack write access to intermediate parent folders.',
    commands: [
      {
        label: 'Audit Parent Directory ACLs Along Path',
        command: 'icacls "C:\\Program Files\\<ServiceFolder>" && sc qc <ServiceName>',
        howItWorks: 'Checks whether the current user can write to any intermediate folder before the service binary and confirms the service runs as SYSTEM.',
        fullPathWhy:
          'Windows splits an unquoted full path at every space from left to right—inspecting the exact full path reveals which parent directory ACL actually makes the issue exploitable.',
      },
    ],
  },
  {
    id: 'win-modifiable-service',
    title: 'Modifiable Windows Service or Service Binary',
    severity: 'critical',
    category: 'windows-service',
    matchRegex:
      /Modifiable Service|SERVICE_ALL_ACCESS|SERVICE_CHANGE_CONFIG|You can modify this service|Modifiable File.*(?:Service|\.exe)/i,
    technique: 'Weak Service Permissions (T1574.010)',
    explanation:
      'Weak DACLs on a service object or its target executable allow a low-privileged user to alter the service configuration or replace the executable run by a privileged account.',
    remediation:
      'Tighten service SDDL permissions (`sc sdset`) and NTFS ACLs on the service binary directory so only Administrators and SYSTEM have write/config rights.',
    commands: [
      {
        label: 'Inspect Service Config & Binary ACL',
        command: 'sc qc <ServiceName> && icacls "<FullBinaryPath>"',
        howItWorks: 'Verifies the `SERVICE_START_NAME` account (e.g., LocalSystem), start type, and exact NTFS permissions on the binary.',
        fullPathWhy:
          'Always inspect the exact `BINARY_PATH_NAME` full path returned by `sc qc`—a service binary inside a non-standard folder (`C:\\Apps\\...`) often inherits weak folder ACLs.',
      },
    ],
  },
  {
    id: 'win-autologon-creds',
    title: 'Windows AutoLogon / Saved Credential Configuration',
    severity: 'high',
    category: 'credential-artifact',
    matchRegex: /DefaultPassword|AutoAdminLogon|Checking AutoLogon|cmdkey \/list|Saved Credentials/i,
    technique: 'Cleartext Registry / Vault Credentials (T1552.002)',
    explanation:
      'Winlogon AutoLogon keys or Credential Manager entries may expose reusable cleartext credentials or stored admin tokens.',
    remediation:
      'Remove cleartext `DefaultPassword` from Winlogon registry keys (use Sysinternals Autologon LSA secrets if needed) and clear stale Credential Manager entries.',
    commands: [
      {
        label: 'Verify Winlogon Keys & Stored Credentials',
        command: 'reg query "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" && cmdkey /list',
        howItWorks: 'Displays configured Winlogon values and any stored Credential Manager targets available to the current user.',
        fullPathWhy:
          'Querying the full HKLM Winlogon registry path ensures 64-bit/32-bit registry redirection does not hide stored values.',
      },
    ],
  },
  {
    id: 'win-ps-history',
    title: 'PowerShell Console History File Found',
    severity: 'medium',
    category: 'credential-artifact',
    matchRegex: /ConsoleHost_history\.txt/i,
    technique: 'Command History Disclosure (T1552.003)',
    explanation:
      'PSReadLine persists interactive PowerShell commands—frequently including inline credentials, API keys, or internal service paths—in `ConsoleHost_history.txt`.',
    remediation:
      'Scrub sensitive command history files and configure PSReadLine `HistorySaveStyle SaveNothing` on sensitive administrative hosts.',
    commands: [
      {
        label: 'Inspect PowerShell History File',
        command: 'type "%APPDATA%\\Microsoft\\Windows\\PowerShell\\PSReadLine\\ConsoleHost_history.txt"',
        howItWorks: 'Reads the exact PSReadLine history file for exposed credentials, tokens, or internal admin commands.',
        fullPathWhy:
          'Each Windows profile stores history under its own full path (`C:\\Users\\<user>\\AppData\\Roaming\\...`); check other readable user profile paths too.',
      },
    ],
  },
  {
    id: 'win-sam-backup',
    title: 'Readable SAM / SYSTEM / Unattend Backup Files',
    severity: 'critical',
    category: 'credential-artifact',
    matchRegex:
      /(?:Windows\\Repair\\SAM|config\\RegBack\\SAM|Unattend\.xml|sysprep\.inf|sysprep\.xml|web\.config.*password)/i,
    technique: 'Unattended Install / Hive Backup Exposure (T1552.001)',
    explanation:
      'Leftover registry backups or deployment answer files can contain local administrator hashes or base64-encoded setup passwords.',
    remediation:
      'Delete legacy Unattend/sysprep deployment files and ensure `RegBack` / `Repair` hive files are restricted exclusively to SYSTEM and Administrators.',
    commands: [
      {
        label: 'Verify File ACL on Discovered Backup Path',
        command: 'icacls "<FullBackupFilePath>"',
        howItWorks: 'Confirms whether the current non-admin user actually has read access to the flagged backup or config file.',
        fullPathWhy:
          'Using the exact full file path from WinPEAS prevents missing duplicate deployment files across `C:\\Windows\\Panther` vs `C:\\Windows\\System32\\Sysprep`.',
      },
    ],
  },
  {
    id: 'win-dangerous-groups',
    title: 'Privileged Windows Group Membership',
    severity: 'high',
    category: 'windows-group',
    matchRegex: /\b(?:Backup Operators|Server Operators|DnsAdmins|Print Operators|Hyper-V Administrators|Account Operators)\b/i,
    technique: 'Privileged Group Abuse (T1078)',
    explanation:
      'Built-in operator groups (Backup Operators, Server Operators, DnsAdmins, Hyper-V Admins) carry indirect SYSTEM or Domain Admin paths through service control, backup rights, or DNS plugin loading.',
    remediation:
      'Apply least-privilege delegation instead of assigning users to legacy built-in operator groups.',
    commands: [
      {
        label: 'Verify Group Token Attributes',
        command: 'whoami /groups | findstr /i "Operators DnsAdmins Hyper-V"',
        howItWorks: 'Confirms the group is Enabled (not `use for deny only`) in the current session token.',
        fullPathWhy:
          'When auditing service or DNS plugin paths available to these groups, always verify full UNC/local paths and NTFS write ACLs.',
      },
    ],
  },
];
