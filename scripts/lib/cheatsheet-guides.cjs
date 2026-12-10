// Build-time prose for the /cheatsheets/<topic>/ pages: an intro per topic and the groups its commands are shown under.
// Each command id from src/data/cheatsheetsData.ts must sit in exactly one group of its topic; gen-content-pages.cjs
// throws otherwise. Prose is plain text (escaped at render time), general explanation only: no first-hand claims,
// no counts or years. Never bundled into the client app.

const CHEATSHEET_GUIDES = {
  network: {
    intro: [
      'Reconnaissance decides everything that follows in a test. A service you never find is a service you never attack, so the goal here is a complete picture of what each host exposes before you spend time on any single port.',
    ],
    groups: [
      {
        heading: 'Finding open ports',
        prose: [
          'Start with a quick scan of the common TCP ports so you have something to look at within a minute or two, then run a full-range scan in the background. Services on unusual high ports are a frequent reason people get stuck on a lab box, and only the full scan finds them.',
          'RustScan and Masscan trade accuracy for speed. They are useful for finding which ports are open across a range, but hand the results to Nmap for version detection and default scripts before drawing conclusions. Very high packet rates can also drop responses on slow or filtered networks, so a port missing from a fast scan is not proof that it is closed.',
        ],
        items: ['nmap-quick', 'nmap-full', 'rustscan-turbo', 'masscan-rapid'],
      },
      {
        heading: 'UDP and SNMP',
        prose: [
          'UDP is slow to scan because closed and filtered ports often look the same, which is why it is usually limited to the most common ports. It is still worth the time: SNMP, TFTP and DNS over UDP regularly leak usernames, running processes, installed software or configuration files.',
          'If UDP port 161 answers, try the default community strings first, then a wordlist. A readable SNMP tree can list running processes with their command-line arguments, which sometimes include credentials.',
        ],
        items: ['nmap-udp', 'snmpwalk-public', 'onesixtyone-brute'],
      },
      {
        heading: 'Anonymous access to SMB, RPC and DNS',
        prose: [
          'Before looking for credentials, check what a service gives away without them. A null or guest session against SMB or RPC can list users, groups, shares and the password policy, and the policy tells you how many failed logins are safe before an account locks.',
          'A DNS zone transfer is a configuration mistake rather than an exploit. When a nameserver allows it, you get every record in the zone, including internal hostnames and virtual hosts you would otherwise have to guess.',
        ],
        items: ['rpcclient-null', 'smbmap-guest', 'dig-axfr'],
      },
      {
        heading: 'Checking for known vulnerabilities',
        prose: [
          'The vuln script category matches service banners and behaviour against known issues. Treat its output as leads to verify by hand, not as findings: it misses anything it has no script for, and some scripts report a host as vulnerable based on a version string alone. Run it against the ports you already found rather than the whole range, since several scripts send heavy traffic.',
        ],
        items: ['nmap-vuln'],
      },
    ],
  },

  web: {
    intro: [
      'Web applications are the most common way into a lab machine, and most of the work is finding what the application does not link to: hidden directories, other virtual hosts, unused parameters and leftover files. These commands cover that discovery, then a few checks for specific flaws once you know what the application is.',
    ],
    groups: [
      {
        heading: 'Content discovery',
        prose: [
          'Directory brute forcing requests paths from a wordlist and reports the ones that do not return the server’s usual "not found" answer. Results depend far more on the wordlist and file extensions than on the tool, so match both to the technology you see: a PHP site needs .php, an IIS server may need .aspx.',
          'ffuf and Gobuster are fast single-level fuzzers. Feroxbuster recurses into every directory it finds, which saves time on deep sites but multiplies the number of requests. Many applications return 200 for everything, so filter by response size or word count rather than status code alone.',
        ],
        items: ['ffuf-dir', 'gobuster-dir', 'feroxbuster-recurse'],
      },
      {
        heading: 'Virtual hosts and hidden parameters',
        prose: [
          'One IP address can serve several sites, chosen by the Host header. If a scan shows a hostname, or the site redirects to one, fuzz the Host header for other names under that domain. The default site usually returns the same response size for every wrong name, so filtering out that size leaves the real ones.',
          'Parameter fuzzing finds inputs the page accepts but never shows in a form, such as a debug flag or a file name. Any parameter it turns up becomes a candidate for injection, file inclusion or access control testing.',
        ],
        items: ['ffuf-vhost', 'ffuf-param'],
      },
      {
        heading: 'Server and CMS checks',
        prose: [
          'Once you know what is running, a targeted scanner is faster than manual review. Nikto checks the web server for outdated software, default files and risky configuration. WPScan does the same for WordPress, listing plugins, themes and users, and plugins are where most WordPress issues come from.',
          'Both tools are noisy and both report a lot of low-value findings. Read the output for version numbers and exposed files, then look those versions up yourself.',
        ],
        items: ['nikto-scan', 'wpscan-full'],
      },
      {
        heading: 'Testing for specific flaws',
        prose: [
          'These commands each assume you have already spotted a particular weakness. An exposed .git directory means the source code, and often secrets in the commit history, can be rebuilt locally. A JSON Web Token signed with a weak shared secret can be cracked offline and then forged. A GraphQL endpoint with introspection enabled will describe its whole schema, including fields the interface never uses.',
          'The sqlmap command here runs at the highest risk and level settings, which tests far more injection points but sends heavier and sometimes state-changing payloads. Use it after lighter tests, on a lab target, and not against data you need to keep intact. Log poisoning only works when you already have a file inclusion that can read the web server’s access log.',
        ],
        items: ['sqlmap-risk', 'jwt-crack', 'graphql-introspection', 'git-dump', 'lfi-log-poison'],
      },
    ],
  },

  exploitation: {
    intro: [
      'Exploitation turns something you found during enumeration into access: a database dump, a file read, a shell or a password. Each group below starts from a different kind of weakness, so pick the group that matches what your enumeration actually showed.',
    ],
    groups: [
      {
        heading: 'SQL injection with sqlmap',
        prose: [
          'Confirm an injection point by hand first, usually with a quote or a boolean condition that changes the response, then let sqlmap do the slow work of extracting data. Saving the full request from a proxy and passing it as a file keeps cookies, headers and the POST body exactly as the application expects them, which avoids many false negatives.',
        ],
        items: ['sqlmap-auto', 'sqlmap-post'],
      },
      {
        heading: 'File inclusion',
        prose: [
          'Local file inclusion lets you read files the web server can read. On PHP applications the base64 filter wrapper is the standard way to read source code, because it stops the server from executing the file you include. Source code often reveals database passwords, other include paths or a second vulnerability.',
          'Turning an inclusion into code execution needs a file you can write to and then include. The /proc/self/environ technique works only on older or unusual configurations where that file is readable by the web server. When it is not, log files or uploaded files are the usual alternatives.',
        ],
        items: ['lfi-filter-wrapper', 'lfi-proc-self-environ'],
      },
      {
        heading: 'Payloads and command execution',
        prose: [
          'msfvenom builds a reverse shell for the target’s operating system and architecture; check both before generating one, because a payload built for the wrong architecture will not run on the target. A staged payload needs a matching handler to send the second stage, so a plain netcat listener will not catch it.',
          'A one-line PHP web shell is useful when you can upload or write a file into the web root, and a command injection filter bypass helps when the application strips spaces from your input. In both cases, move to a proper reverse shell as soon as you can, since a web shell runs each command in isolation.',
        ],
        items: ['msfvenom-elf-rev', 'msfvenom-windows-exe', 'php-mini-webshell', 'cmd-injection-space-bypass'],
      },
      {
        heading: 'Cracking hashes',
        prose: [
          'Hashcat needs the correct mode number for the hash type. With the wrong mode it usually refuses to load the hash, and when two formats look alike, such as NTLM and MD5, it runs but cracks nothing. NTLM hashes are fast to crack, while sha512crypt from /etc/shadow is deliberately slow, so a long wordlist that finishes in seconds for NTLM can take hours there. The Kerberos modes crack tickets collected with the roasting commands on the Active Directory cheatsheet.',
          'An NTLM hash can often be used directly without cracking it, through pass-the-hash. Cracking is still worth trying, because the plaintext may be reused on other services or accounts.',
        ],
        items: ['hashcat-ntlm', 'hashcat-sha512', 'hashcat-kerberoast', 'hashcat-asrep'],
      },
      {
        heading: 'Online password attacks',
        prose: [
          'Hydra tries credentials against a live service, which is slow, noisy and can lock accounts. Use it when you have a short list of likely usernames and a reason to expect a weak password, and check the lockout policy first where you can. For web login forms, the failure string must match text that appears only on a failed login, or every attempt will look like a success.',
        ],
        items: ['hydra-ssh', 'hydra-http-post'],
      },
    ],
  },

  'linux-privesc': {
    intro: [
      'Privilege escalation on Linux is mostly careful enumeration: something on the system runs with more privilege than it should, and your job is to find it. Work through a stable shell, gather what the system tells you, then focus on the one or two misconfigurations that stand out.',
    ],
    groups: [
      {
        heading: 'A usable shell first',
        prose: [
          'A raw reverse shell breaks on Ctrl+C, has no tab completion and cannot run programs that need a terminal, such as sudo password prompts or text editors. Upgrading it to a full pseudo-terminal takes a few seconds and prevents losing your access by accident.',
        ],
        items: ['tty-upgrade-python'],
      },
      {
        heading: 'Enumerating the system',
        prose: [
          'LinPEAS checks a long list of known misconfigurations and highlights the likely ones, which makes it a good first pass. Still learn the manual checks behind it, because its output is long and the important line is easy to miss.',
          'The manual checks here cover the most common paths: commands you may run with sudo, binaries with the SUID bit or with file capabilities, and services that listen only on the loopback interface. Any SUID binary or sudo entry you do not recognise is worth looking up in GTFOBins, which lists how ordinary programs can be abused when they run with extra privilege. Internal-only services, such as a database or an admin panel, are often less hardened than the ones exposed to the network.',
        ],
        items: ['linpeas-fast', 'sudo-check', 'suid-find', 'linux-capabilities', 'internal-ports-ss'],
      },
      {
        heading: 'Scheduled jobs',
        prose: [
          'Jobs that run as root on a timer are a classic escalation path when they touch files you can write. Crontab files show the jobs that are configured, but not every job is listed there, so watch running processes over a few minutes with pspy, which needs no root access.',
          'The tar wildcard technique applies when a root job runs tar with a wildcard in a directory you can write to. File names that look like command-line options are then passed to tar as real options.',
        ],
        items: ['crontab-discovery', 'pspy-process-sniff', 'tar-wildcard-privesc'],
      },
      {
        heading: 'Misconfigured shares, containers and files',
        prose: [
          'These paths depend on a specific setting, so confirm it before trying the exploit. An NFS export with no_root_squash lets a root user on your machine create root-owned files on the share. Membership of the docker group is equivalent to root on the host, because you can start a container that mounts the host’s filesystem. A writable /etc/passwd lets you add a user with user ID 0.',
        ],
        items: ['nfs-no-root-squash', 'docker-container-escape', 'writable-passwd-root'],
      },
    ],
  },

  'active-directory': {
    intro: [
      'Active Directory attacks usually start from one low-privilege domain account and work outward: map the domain, find accounts or settings that can be abused, then reuse what you collect to move between hosts. Local Windows privilege escalation sits alongside this, because administrator rights on one machine often expose credentials for the next.',
    ],
    groups: [
      {
        heading: 'Mapping the domain',
        prose: [
          'BloodHound, fed by the SharpHound collector, draws the relationships between users, groups, computers and permissions, and can show a path from your account to Domain Admins that would be hard to spot by hand. PowerView answers the same kind of questions from a PowerShell session.',
          'NetExec checks a set of credentials against many hosts at once and marks where they give local administrator rights. Run it every time you obtain a new password or hash.',
        ],
        items: ['bloodhound-sharphound', 'powerview-enum', 'netexec-smb'],
      },
      {
        heading: 'Kerberos roasting',
        prose: [
          'Kerberoasting requests service tickets for accounts that have a service principal name. Any domain user can request them, and part of each ticket is encrypted with the service account’s password hash, so it can be cracked offline. AS-REP roasting targets accounts that do not require Kerberos pre-authentication and needs only a list of usernames, not a password.',
          'Both attacks only pay off when the account has a weak password. Crack the results with the matching Hashcat modes listed on the exploitation cheatsheet.',
        ],
        items: ['impacket-getuserspns', 'impacket-getnpusers'],
      },
      {
        heading: 'Certificate services',
        prose: [
          'When a domain runs Active Directory Certificate Services, misconfigured certificate templates are a common escalation path. Certipy lists templates and flags the vulnerable ones. ESC1 is the case where a low-privilege user may enroll in a template that allows client authentication and lets the requester set the subject name, so the user can request a certificate for an administrator and authenticate as them.',
        ],
        items: ['certipy-find', 'certipy-req-esc1'],
      },
      {
        heading: 'Remote access with passwords or hashes',
        prose: [
          'Windows authentication accepts an NTLM hash in place of the password, so a hash is as good as a password for these tools. Evil-WinRM gives a PowerShell session when WinRM is open and the account is allowed to use it. WMIExec runs commands as the user you authenticate as. PSExec creates a service and returns a SYSTEM shell, but it needs local administrator rights and writes to the disk, which makes it more likely to be noticed.',
        ],
        items: ['evil-winrm-connect', 'impacket-wmiexec-pth', 'impacket-psexec-pth'],
      },
      {
        heading: 'Dumping credentials',
        prose: [
          'With administrator rights on a host, Mimikatz reads the credentials of users logged on to it from LSASS memory, which may include domain accounts. With replication rights in the domain, which Domain Admins have, secretsdump can perform a DCSync and pull every account’s hash from a domain controller.',
        ],
        items: ['mimikatz-sekurlsa', 'impacket-secretsdump'],
      },
      {
        heading: 'Local Windows privilege escalation',
        prose: [
          'WinPEAS is the broad first check. The commands after it test specific, common misconfigurations. AlwaysInstallElevated means any MSI package installs as SYSTEM. An unquoted service path with spaces lets you place an executable earlier in the path if you can write to that folder and restart the service.',
          'Service accounts, such as those running a web server or database, often hold SeImpersonatePrivilege. Check with whoami /priv. When it is present, the potato family of exploits and PrintSpoofer can usually turn it into SYSTEM; which one works depends on the Windows version.',
        ],
        items: ['winpeas-powershell', 'always-install-elevated', 'unquoted-service-paths', 'godpotato-privesc', 'printspoofer-privesc'],
      },
    ],
  },

  pivoting: {
    intro: [
      'Pivoting is how you reach networks that only a compromised host can see. The choice of tool depends on what that host gives you: SSH access, the ability to run a binary you upload, or only built-in commands.',
    ],
    groups: [
      {
        heading: 'SSH forwarding',
        prose: [
          'When you have SSH credentials for the pivot host, SSH needs nothing extra. A local forward (-L) makes one internal port reachable on your machine, which suits a single web panel or database. A dynamic forward (-D) opens a SOCKS proxy for reaching many hosts and ports through the pivot. A remote forward (-R) works the other way: run from the pivot, it publishes one of the pivot’s local-only ports on your machine, which needs an SSH server on your side.',
        ],
        items: ['ssh-local-forward', 'ssh-dynamic-socks', 'ssh-reverse-forward'],
      },
      {
        heading: 'Tunnels without SSH',
        prose: [
          'Chisel runs as a server on your machine and a client on the pivot. The client connects out to you, which helps when the pivot can make outbound connections but you cannot connect in, and the result is a SOCKS proxy like the SSH dynamic forward.',
          'Ligolo-ng creates a network interface on your machine instead of a proxy. Once you add a route for the internal range, ordinary tools, including full Nmap scans, work without proxychains. To catch a reverse shell from a deeper host, add a listener in the ligolo console so the pivot forwards that port to your own listener.',
        ],
        items: ['chisel-server', 'chisel-client', 'ligolo-ng-setup'],
      },
      {
        heading: 'Simple port relays',
        prose: [
          'Sometimes you only need one port forwarded, such as passing a reverse shell from a deeper host back to your listener. Socat does this on Linux. On Windows, netsh portproxy does it with built-in tooling, but it needs administrator rights.',
        ],
        items: ['socat-port-relay', 'netsh-portproxy'],
      },
      {
        heading: 'Scanning through a proxy',
        prose: [
          'Proxychains sends a tool’s TCP connections through a SOCKS proxy. A SOCKS proxy carries only full TCP connections, so Nmap must use a connect scan with host discovery turned off, and SYN, UDP and ping scans will not work. Expect it to be slow, and scan a short list of likely ports rather than the full range.',
        ],
        items: ['proxychains-nmap'],
      },
    ],
  },

  'file-transfer': {
    intro: [
      'Moving files is a small step that comes up constantly: uploading enumeration scripts and exploits to a target, and bringing loot back. The right method depends on the target’s operating system and on which outbound connections it is allowed to make.',
    ],
    groups: [
      {
        heading: 'Serving files from your machine',
        prose: [
          'Most transfers start with your machine offering files. A Python HTTP server is the quickest option and works with any download tool on the target. An SMB share from Impacket suits Windows targets, which can copy from it, or run files directly from it, without a separate download step.',
        ],
        items: ['python-http-server', 'impacket-smbserver'],
      },
      {
        heading: 'Downloading to a Windows target',
        prose: [
          'PowerShell can download a file to disk or load a script straight into memory. certutil is a built-in alternative when PowerShell is restricted, but security software commonly flags it. Mapping your SMB share as a drive avoids HTTP altogether.',
          'When no outbound connection works, encode the file as base64, paste the text through your shell, and decode it on the target. This is practical only for small files.',
        ],
        items: ['powershell-webrequest', 'certutil-download', 'smb-netuse', 'base64-decode-windows'],
      },
      {
        heading: 'Downloading to a Linux target',
        prose: [
          'Piping a script from curl straight into bash runs it without saving a copy, which is convenient for enumeration scripts. Base64 encoding is the fallback when the target cannot reach you; check the file hash on both ends, because a pasted string that loses a character produces a broken binary without any error.',
        ],
        items: ['curl-bash-oneliner', 'base64-transfer-linux'],
      },
      {
        heading: 'Getting files back',
        prose: [
          'To bring files such as databases, configuration files or password hashes back to your machine, SCP works whenever you have SSH access. Netcat works almost anywhere and can stream a whole directory as a tar archive, but it has no encryption and no integrity check, so compare hashes afterwards.',
        ],
        items: ['scp-download', 'netcat-file-send'],
      },
    ],
  },
};

module.exports = { CHEATSHEET_GUIDES };
