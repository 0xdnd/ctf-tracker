import { describe, it, expect } from 'vitest';
import { getTacticalPayloads } from './payloadCrafterUtils';
import { generateFileTransferMethods } from './offensiveTransferUtils';

const vars = { lhost: '10.10.14.5', lport: '4444', targetIp: '10.129.1.20', domain: 'corp.local', user: 'alice', password: 'Passw0rd!' };
const byId = (id: string) => {
  const p = getTacticalPayloads(vars).find((x) => x.id === id);
  if (!p) throw new Error(`missing payload ${id}`);
  return p;
};

describe('getTacticalPayloads', () => {
  it('gives every payload a unique id and a command', () => {
    const all = getTacticalPayloads(vars);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const p of all) expect(p.commandTemplate.trim()).not.toBe('');
  });

  it('uses the given LHOST and LPORT and never a fallback address', () => {
    for (const p of getTacticalPayloads(vars)) {
      expect(p.commandTemplate).not.toMatch(/10\.10\.14\.X|10\.10\.10\.X/);
    }
    for (const id of ['bash-i', 'nc-mkfifo', 'msfvenom-linux-elf', 'msfvenom-windows-aspx']) {
      expect(byId(id).commandTemplate).toContain('10.14.5');
      expect(byId(id).commandTemplate).toContain('4444');
    }
  });

  it('pairs each msfvenom payload with a listener that can catch it', () => {
    // Stageless shells: a plain nc listener works.
    expect(byId('msfvenom-windows-aspx').commandTemplate).toContain('-p windows/shell_reverse_tcp ');
    expect(byId('msfvenom-linux-elf').commandTemplate).toContain('-p linux/x64/shell_reverse_tcp ');
    // Staged Meterpreter needs the Metasploit handler, named with the same payload.
    const exe = byId('msfvenom-windows-exe');
    expect(exe.commandTemplate).toContain('windows/x64/meterpreter/reverse_tcp');
    expect(exe.description).toContain('exploit/multi/handler');
    expect(exe.description).toContain('set payload windows/x64/meterpreter/reverse_tcp');
  });

  it('uses the impacket- command names that Kali installs', () => {
    for (const p of getTacticalPayloads(vars)) {
      expect(p.commandTemplate).not.toMatch(/\b(GetNPUsers|GetUserSPNs|secretsdump|psexec|wmiexec)\.py\b/);
    }
  });
});

describe('generateFileTransferMethods fixes', () => {
  const methods = generateFileTransferMethods({ lhost: '10.10.14.5', lport: 8000, filename: 'linpeas.sh' });
  const cmd = (id: string) => methods.find((m) => m.id === id)?.commandTemplate ?? '';

  it('skips the HTTP headers in the bash /dev/tcp download', () => {
    const c = cmd('lin-dev-tcp');
    expect(c).toContain('while IFS= read -r l <&3');
    expect(c.indexOf('read -r l')).toBeLessThan(c.indexOf('cat <&3'));
  });

  it('runs the upload server next to the web server instead of on the same port', () => {
    expect(cmd('srv-upload-py')).toBe('python3 -m uploadserver 8008');
    expect(cmd('srv-http-py3')).toBe('python3 -m http.server 8000');
  });

  it('writes Windows copies to a folder that always exists and runs the SMB server as root', () => {
    expect(cmd('win-smb-copy')).toContain('C:\\Windows\\Temp\\linpeas.sh');
    expect(cmd('win-bitsadmin')).toContain('C:\\Windows\\Temp\\linpeas.sh');
    expect(cmd('srv-smb-impacket').startsWith('sudo impacket-smbserver ')).toBe(true);
  });
});
