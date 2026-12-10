import { describe, it, expect } from 'vitest';
import { listAllUnixBinaryProfiles } from '../../data/privescBinaries';
import { binaryReferenceUrl, buildEscalationSteps } from '../../data/privescNextSteps';
import { buildBinaryReferenceUrl } from '../../data/privescBinaries';
import { parsePrivEscArtifact } from '../../utils/privescParser';
import { SAMPLE_LINPEAS_ANSI } from '../../components/automation/privescSamples';

const parseOne = (text: string, pathPart: string) => {
  const parsed = parsePrivEscArtifact(text);
  expect(parsed).not.toBeNull();
  const finding = parsed!.findings.find((f) => f.fullPath === pathPart);
  expect(finding).toBeDefined();
  return finding!;
};

describe('privesc next steps', () => {
  it('gives every catalog binary x context at least one escalate card', () => {
    for (const profile of listAllUnixBinaryProfiles()) {
      for (const ctx of profile.contexts) {
        const cards = buildEscalationSteps(profile, profile.defaultPath, ctx, {});
        expect(cards.length, `${profile.name}/${ctx}`).toBeGreaterThanOrEqual(1);
        expect(cards[0].kind).toBe('escalate');
        expect(cards[0].command.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('puts an escalate card first for sudo/suid/capability/docker/cron findings in the LinPEAS sample', () => {
    const parsed = parsePrivEscArtifact(SAMPLE_LINPEAS_ANSI)!;
    const checked = parsed.findings.filter((f) =>
      ['sudo', 'suid', 'capabilities', 'linux-group', 'writable-cron'].includes(f.category)
    );
    expect(checked.length).toBeGreaterThan(0);
    for (const f of checked) {
      if (f.category === 'linux-group' && !/docker/.test(f.title)) continue;
      expect(f.commands[0].kind, f.title).toBe('escalate');
    }
    expect(parsed.findings.some((f) => f.category === 'linux-group' && /docker/.test(f.title))).toBe(true);
  });

  it('keeps fixed sudo arguments and skips -c injection when there is no wildcard variant', () => {
    const f = parseOne('User a may run the following commands on h:\n    (root) NOPASSWD: /usr/bin/vim /var/log/app/*.log', '/usr/bin/vim');
    expect(f.commands[0].command.startsWith('sudo /usr/bin/vim /var/log/app/x.log')).toBe(true);
    expect(f.commands[0].command).not.toContain(' -c ');
    expect(f.commands[1].kind).toBe('escalate');
  });

  it('builds the plain vim sudo escape', () => {
    const f = parseOne('User a may run the following commands on h:\n    (root) NOPASSWD: /usr/bin/vim', '/usr/bin/vim');
    expect(f.commands[0].command).toBe("sudo /usr/bin/vim -c ':!/bin/sh'");
  });

  it('mentions the password when the rule has no NOPASSWD', () => {
    const f = parseOne('User a may run the following commands on h:\n    (root) /usr/bin/vim', '/usr/bin/vim');
    expect(f.commands[0].howItWorks.toLowerCase()).toContain('password');
  });

  it('uses sudo -u for a non-root run-as user', () => {
    const f = parseOne('User a may run the following commands on h:\n    (user2) NOPASSWD: /usr/bin/find', '/usr/bin/find');
    expect(f.commands[0].command.startsWith('sudo -u user2 /usr/bin/find')).toBe(true);
  });

  it('reads a file for cap_dac_read_search on tar', () => {
    const f = parseOne('/usr/bin/tar cap_dac_read_search+ep', '/usr/bin/tar');
    expect(f.commands[0].kind).toBe('escalate');
    expect(f.commands[0].command).toContain('/etc/shadow');
  });

  it('marks verify and fix cards and shares one reference URL implementation', () => {
    const f = parseOne('/usr/bin/tar cap_dac_read_search+ep', '/usr/bin/tar');
    expect(f.commands.slice(1).every((c) => c.kind === 'verify' || c.kind === 'fix')).toBe(true);
    expect(f.commands.some((c) => c.kind === 'fix')).toBe(true);
    expect(buildBinaryReferenceUrl('vim', 'sudo')).toBe(binaryReferenceUrl('vim', 'sudo'));
    expect(binaryReferenceUrl('vim', 'sudo')).toMatch(/#sudo$/);
  });
});
