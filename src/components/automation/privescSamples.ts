/**
 * Offline synthetic sample artifacts for testing and demonstrating the PrivEsc & PEAS Triage tab.
 * All paths, IPs, and sample credentials are purely synthetic lab placeholders.
 */

const ESC = '\x1b';

export const SAMPLE_LINPEAS_ANSI = `════════════════════════════════════╣ Basic information ╠════════════════════════════════════
Linux lab-target 5.15.0-76-generic #83-Ubuntu SMP x86_64 GNU/Linux
uid=1000(operator) gid=1000(operator) groups=1000(operator),24(cdrom),999(docker),4(adm)

╔══════════╣ Checking 'sudo -l', /etc/sudoers, and /etc/sudoers.d
Matching Defaults entries for operator on lab-target:
    env_reset, env_keep+=LD_PRELOAD, mail_badpass
User operator may run the following commands on lab-target:
    (root) NOPASSWD: /usr/bin/find, /usr/bin/vim /var/log/app/*.log

╔══════════╣ SUID - Check easy privesc, exploits and write perms
-rwsr-xr-x 1 root root 59976 Mar 14 2024 /usr/bin/passwd
-rwsr-xr-x 1 root root 39144 Mar 14 2024 /usr/bin/umount
${ESC}[1;31;103m-rwsr-xr-x 1 root root 548120 Jan 10 2025 /usr/local/bin/python3.11${ESC}[0m
-rwsr-xr-x 1 root root 18420 Feb 01 2025 /opt/backup/custom-sync

╔══════════╣ Capabilities
${ESC}[1;31;103m/usr/bin/perl5.34.0 = cap_setuid+ep${ESC}[0m
/usr/bin/tar cap_dac_read_search+ep

╔══════════╣ Active Ports
tcp   LISTEN 0      128    127.0.0.1:8080     0.0.0.0:*    users:(("gunicorn",pid=912,fd=5))
tcp   LISTEN 0      128    127.0.0.1:3306     0.0.0.0:*    users:(("mysqld",pid=1044,fd=21))

╔══════════╣ Interesting Files & Environment
-rw-rw-rw- 1 root root 1940 Jan 12 2025 /etc/passwd
DB_PASSWORD=LabDemoPassword2026!
`;

export const SAMPLE_SUDO_SUID_QUICK = `Matching Defaults entries for dev on box-linux:
    env_reset, secure_path=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

User dev may run the following commands on box-linux:
    (root) NOPASSWD: /usr/bin/env
    (root) SETENV: /usr/bin/tar -cf /tmp/backup.tar *

# find / -perm -4000 2>/dev/null
/usr/bin/mount
/usr/bin/passwd
/usr/bin/pkexec
/usr/bin/vim.basic
/usr/local/bin/node

# getcap -r / 2>/dev/null
/usr/bin/python3.10 cap_setuid+ep
/usr/bin/gdb = cap_setuid+ep
`;

export const SAMPLE_WINPEAS_WHOAMI = `════════════════════════════════════╣ WINPEAS - Windows Privilege Escalation ╠════════════════════════════════════
PRIVILEGES INFORMATION
----------------------
Privilege Name                Description                               State
============================= ========================================= ========
SeShutdownPrivilege           Shut down the system                      Disabled
SeChangeNotifyPrivilege       Bypass traverse checking                  Enabled
${ESC}[1;31;103mSeImpersonatePrivilege        Impersonate a client after authentication Enabled${ESC}[0m
SeBackupPrivilege             Back up files and directories             Enabled

GROUP INFORMATION
-----------------
BUILTIN\\Backup Operators      Alias            S-1-5-32-551   Mandatory group, Enabled by default

══════════╣ Checking AlwaysInstallElevated
    AlwaysInstallElevated set to 1 in HKLM!
    AlwaysInstallElevated set to 1 in HKCU!

══════════╣ Unquoted Service Paths
    Service: CustomUpdater - No quotes and Space detected: C:\\Program Files\\Custom App\\Updater\\svc.exe

══════════╣ Modifiable Services
    You can modify this service: BackupSvc (SERVICE_ALL_ACCESS) -> C:\\Apps\\Backup\\backup-agent.exe

══════════╣ Checking AutoLogon
    DefaultUserName: svc_lab
    DefaultPassword: WinterLab2026!

══════════╣ PowerShell History
    C:\\Users\\svc_lab\\AppData\\Roaming\\Microsoft\\Windows\\PowerShell\\PSReadLine\\ConsoleHost_history.txt

TCP    127.0.0.1:5985         0.0.0.0:0              LISTENING       4
`;
