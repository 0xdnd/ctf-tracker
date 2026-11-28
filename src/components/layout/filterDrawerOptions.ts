import type { HtbTargetStatus } from '../../store/useCtfStore';
import type { Difficulty, OperatingSystem, Platform } from '../../types';
import { AVAILABILITY_LABELS, type AvailabilityValue } from '../../utils/availabilityFilter';
import type { CyberSelectOption } from '../common/CyberSelect';

export const STATUS_OPTIONS: { value: HtbTargetStatus; label: string }[] = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'UNCOMPLETED', label: 'Uncompleted' },
  { value: 'FOOTHOLD', label: 'Foothold' },
  { value: 'COMPLETED', label: 'Completed' },
];

export const CERT_OPTIONS: ('ALL' | 'OSCP' | 'CPTS' | 'CRTO')[] = ['ALL', 'OSCP', 'CPTS', 'CRTO'];

export const LANGUAGE_OPTIONS: CyberSelectOption<string>[] = [
  { value: 'ALL', label: 'All Languages' },
  { value: 'Python', label: 'Python (Django, Flask)' },
  { value: 'PHP', label: 'PHP (Laravel, WordPress)' },
  { value: 'NodeJS', label: 'Node.js / JavaScript' },
  { value: 'Java', label: 'Java (Spring, Tomcat)' },
  { value: 'C#', label: 'C# / .NET / IIS' },
  { value: 'C/C++', label: 'C / C++ (Binaries / BOF)' },
  { value: 'Go', label: 'Go (Golang)' },
  { value: 'Ruby', label: 'Ruby on Rails' },
  { value: 'Bash', label: 'Bash / Shell Scripting' },
  { value: 'PowerShell', label: 'PowerShell (.ps1)' },
];

export const AREA_OF_INTEREST_OPTIONS: CyberSelectOption<string>[] = [
  { value: 'ALL', label: 'All Areas of Interest' },
  { value: 'Web Application', label: 'Web Application Exploitation' },
  { value: 'Active Directory', label: 'Active Directory & Domain Trusts' },
  { value: 'Cloud Security', label: 'Cloud Security (AWS / Azure)' },
  { value: 'Binary Exploitation', label: 'Binary Exploitation (Pwn / ROP)' },
  { value: 'Cryptography', label: 'Cryptography & Ciphers' },
  { value: 'Reverse Engineering', label: 'Reverse Engineering (Ghidra)' },
  { value: 'Forensics', label: 'Digital Forensics & PCAP' },
  { value: 'Network Security', label: 'Network & Protocol Security' },
];

export const VULNERABILITY_OPTIONS: CyberSelectOption<string>[] = [
  { value: 'ALL', label: 'All Vulnerabilities' },
  { value: 'SQL Injection', label: 'SQL Injection (SQLi)' },
  { value: 'RCE / Command Injection', label: 'Remote Code Execution (RCE)' },
  { value: 'LFI / Path Traversal', label: 'LFI / Path Traversal' },
  { value: 'SSRF', label: 'Server-Side Request Forgery (SSRF)' },
  { value: 'Insecure Deserialization', label: 'Insecure Deserialization' },
  { value: 'Authentication Bypass', label: 'Authentication Bypass' },
  { value: 'Privilege Escalation', label: 'Privilege Escalation' },
  { value: 'Buffer Overflow', label: 'Buffer Overflow (BOF)' },
  { value: 'File Upload Bypass', label: 'Arbitrary File Upload Bypass' },
  { value: 'IDOR', label: 'IDOR / Broken Object Level Auth' },
  { value: 'XXE', label: 'XML External Entity (XXE)' },
  { value: 'CSRF', label: 'Cross-Site Request Forgery (CSRF)' },
  { value: 'Misconfiguration', label: 'Security Misconfiguration' },
];

export const PLATFORM_FILTER_OPTIONS: { value: Platform | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'HTB', label: 'HTB' },
  { value: 'THM', label: 'THM' },
  { value: 'PG', label: 'PG' },
  { value: 'VulnHub', label: 'VulnHub' },
  { value: 'Custom', label: 'Custom' },
];

export const OS_FILTER_OPTIONS: { value: 'ALL' | OperatingSystem; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'Linux', label: 'Linux' },
  { value: 'Windows', label: 'Windows' },
  { value: 'BSD', label: 'BSD' },
  { value: 'Android', label: 'Android' },
  { value: 'macOS', label: 'macOS' },
  { value: 'Other', label: 'Other' },
];

export const AVAILABILITY_FILTER_OPTIONS: { value: AvailabilityValue; label: string }[] = (
  ['ALL', 'ACTIVE', 'RETIRED'] as const
).map((value) => ({ value, label: AVAILABILITY_LABELS[value] }));

export const DIFFICULTY_FILTER_OPTIONS: { value: Difficulty | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'Very Easy', label: 'Very Easy' },
  { value: 'Easy', label: 'Easy' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Hard', label: 'Hard' },
  { value: 'Insane', label: 'Insane' },
];

export function getTechniqueOptions(os?: OperatingSystem | 'ALL'): CyberSelectOption<string>[] {
  if (os === 'Linux') {
    return [
      { value: 'ALL', label: 'All Techniques' },
      { value: 'SUID / SGID Exploitation', label: 'SUID / SGID Exploitation' },
      { value: 'Sudo Rights (sudo -l)', label: 'Sudo Rights (sudo -l)' },
      { value: 'Cron Jobs / Wildcard Injection', label: 'Cron Jobs / Wildcards' },
      { value: 'Kernel Exploits / Dirty COW', label: 'Kernel Exploits (Dirty COW)' },
      { value: 'Docker Breakout / Socket', label: 'Docker Breakout / Socket' },
    ];
  }
  if (os === 'Windows') {
    return [
      { value: 'ALL', label: 'All Techniques' },
      { value: 'Kerberoasting (TGS Request)', label: 'Kerberoasting (TGS Request)' },
      { value: 'AS-REP Roasting', label: 'AS-REP Roasting' },
      { value: 'DCSync / NTDS.dit', label: 'DCSync / NTDS.dit Extraction' },
      { value: 'SeImpersonate (JuicyPotato / PrintSpoofer)', label: 'SeImpersonate (Juicy / Print)' },
      { value: 'BloodHound Attack Paths', label: 'BloodHound Attack Paths' },
    ];
  }
  return [
    { value: 'ALL', label: 'All Techniques' },
    { value: 'SUID / SGID Exploitation', label: 'Linux: SUID / SGID' },
    { value: 'Sudo Rights (sudo -l)', label: 'Linux: Sudo Rights' },
    { value: 'Kerberoasting (TGS Request)', label: 'Win: Kerberoasting' },
    { value: 'SeImpersonate (JuicyPotato / PrintSpoofer)', label: 'Win: SeImpersonate' },
    { value: 'BloodHound Attack Paths', label: 'Win: BloodHound Paths' },
  ];
}
