export const SAMPLE_LINUX_SCAN = `# Nmap 7.94 scan initiated Wed Sep 2 22:00:00 2026 as: nmap -sC -sV -p- -oN scan.log 10.10.10.3
Nmap scan report for 10.10.10.3
Host is up (0.045s latency).
Not shown: 65530 filtered tcp ports (no-response)
PORT     STATE SERVICE     VERSION
21/tcp   open  ftp         vsftpd 2.3.4
|_ftp-anon: Anonymous FTP login allowed (FTP code 230)
22/tcp   open  ssh         OpenSSH 4.7p1 Debian 8ubuntu1 (protocol 2.0)
| ssh-hostkey: 
|   1024 60:0f:cf:e1:c0:5f:6a:74:d6:90:24:fa:91:b9:fb:0f (DSA)
80/tcp   open  http        Apache httpd 2.4.49 ((Unix))
|_http-server-header: Apache/2.4.49
|_http-title: Tactical Vulnerability Assessment Portal
139/tcp  open  netbios-ssn Samba smbd 3.X - 4.X (workgroup: WORKGROUP)
445/tcp  open  netbios-ssn Samba smbd 3.0.20-Debian (workgroup: WORKGROUP)
3306/tcp open  mysql       MySQL 5.0.51a-3ubuntu5
|_mysql-info: Protocol: 10, Version: 5.0.51a-3ubuntu5
Service Info: OSs: Unix, Linux; CPE: cpe:/o:linux:linux_kernel

Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .
# Nmap done at Wed Sep 2 22:01:15 2026 -- 1 IP address (1 host up) scanned in 75.00 seconds`;

export const SAMPLE_WINDOWS_AD_SCAN = `# Nmap 7.94 scan initiated Wed Sep 2 22:00:00 2026 as: nmap -sC -sV 10.10.11.175
Nmap scan report for DC01.CORP.LOCAL (10.10.11.175)
Host is up (0.052s latency).
PORT     STATE SERVICE       VERSION
53/tcp   open  domain        Simple DNS Plus
88/tcp   open  kerberos-sec  Microsoft Windows Kerberos (server time: 2026-09-02 20:00:00Z)
135/tcp  open  msrpc         Microsoft Windows RPC
389/tcp  open  ldap          Microsoft Windows Active Directory LDAP (Domain: CORP.LOCAL)
445/tcp  open  microsoft-ds  Windows Server 2019 Standard 17763 microsoft-ds (workgroup: CORP)
464/tcp  open  kpasswd5?
593/tcp  open  ncacn_http    Microsoft Windows RPC over HTTP 1.0
636/tcp  open  tcpwrapped
3268/tcp open  ldap          Microsoft Windows Active Directory LDAP (Domain: CORP.LOCAL)
3389/tcp open  ms-wbt-server Microsoft Terminal Services
5985/tcp open  http          Microsoft HTTPAPI httpd 2.0 (SSDP/UPnP)
|_http-server-header: Microsoft-HTTPAPI/2.0
|_http-title: Not Found
Service Info: Host: DC01; OS: Windows; CPE: cpe:/o:microsoft:windows`;

export const SAMPLE_RUSTSCAN = `[~] Starting Script(s)
[>] Host script(s) running
.----. .-. .-. .----..---.  .----. .---.   .--.  .-. .-.
| {}  }| { } |{ {__ -} }}_}{ {__  /  ___} / {}  |  | |
| .-. | {_} |.-}_} }| }  .-}_} }     }/  /  |   | |
\`-' \`-' \`-----'\`----' \`-'-'\`----'  \`---'  \`-'  \`-'\`-' \`-'
The Modern Day Port Scanner.
________________________________________
: https://discord.gg/GFrHRGy
: https://rustscan.github.io/Rustscan/
________________________________________
Open 10.129.228.10:22
Open 10.129.228.10:80
Open 10.129.228.10:443
Open 10.129.228.10:3306
[PORT] 22
[PORT] 80
[PORT] 443
[PORT] 3306
Starting Nmap 7.94 ( https://nmap.org ) at 2026-09-02 22:00 UTC
PORT     STATE SERVICE VERSION
22/tcp   open  ssh     OpenSSH 8.2p1 Ubuntu 4ubuntu0.5 (Ubuntu Linux; protocol 2.0)
80/tcp   open  http    nginx 1.18.0 (Ubuntu)
443/tcp  open  ssl/http nginx 1.18.0 (Ubuntu)
3306/tcp open  mysql   MySQL 8.0.30`;

export const SAMPLE_NMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE nmaprun>
<nmaprun scanner="nmap" args="nmap -sV -sC 10.10.10.27" start="1725300000" version="7.94">
<host>
<status state="up" reason="syn-ack"/>
<address addr="10.10.10.27" addrtype="ipv4"/>
<hostnames><hostname name="sniper.htb" type="user"/></hostnames>
<ports>
<port protocol="tcp" portid="80"><state state="open" reason="syn-ack"/><service name="http" product="Microsoft IIS httpd" version="10.0"/></port>
<port protocol="tcp" portid="135"><state state="open" reason="syn-ack"/><service name="msrpc" product="Microsoft Windows RPC"/></port>
<port protocol="tcp" portid="445"><state state="open" reason="syn-ack"/><service name="microsoft-ds" product="Microsoft Windows Server 2019"/></port>
<port protocol="tcp" portid="49667"><state state="open" reason="syn-ack"/><service name="msrpc" product="Microsoft Windows RPC"/></port>
</ports>
</host>
</nmaprun>`;

export const EXPLOIT_HEURISTIC_RULES: readonly { title: string; port: string; description: string }[] = [
  {
    title: 'FTP Anonymous / Backdoor',
    port: 'PORT 21',
    description: 'Attempts anonymous:anonymous login. Flags vsftpd 2.3.4 smiley trigger.',
  },
  {
    title: 'Apache Path Traversal',
    port: 'PORT 80/443',
    description: 'Flags Apache 2.4.49 / 2.4.50 for CVE-2021-41773 traversal tests with curl.',
  },
  {
    title: 'SMB EternalBlue / Null Session',
    port: 'PORT 445',
    description: 'Executes SMB anonymous IPC$ checks and flags MS17-010 on Windows Server 2008/2012.',
  },
  {
    title: 'Kerberoasting / AS-REP Roasting',
    port: 'PORT 88',
    description: 'Automates kerbrute user enumeration and Impacket GetNPUsers hash dumping.',
  },
  {
    title: 'WinRM Remote Shell',
    port: 'PORT 5985/5986',
    description: 'Instant evil-winrm interactive PowerShell session using captured credentials or hashes.',
  },
  {
    title: 'MSSQL xp_cmdshell',
    port: 'PORT 1433',
    description: 'Tests mssqlclient.py connection, linked database servers, and xp_cmdshell command execution.',
  },
];
