import { describe, it, expect } from 'vitest';
import { MASTER_METHODOLOGY_FRAMEWORK, SERVICE_BRANCHES } from '../../data/methodologyFramework';

/**
 * Every snippet should read as a command, not as a sentence of instructions.
 * Heuristic: a value is "prose" when it starts with a capitalized word, contains
 * none of the punctuation/characters a real shell command almost always has
 * (placeholders, flags, paths, pipes, redirects, backticks), and does not start
 * with a bare tool/binary name followed by a space (e.g. "nmap ...", "sudo ...").
 */
function looksLikeProse(snippet: string): boolean {
  const startsCapitalized = /^[A-Z][a-z]/.test(snippet);
  const hasCommandPunctuation = /[{}/\\$`|;<>]/.test(snippet);
  const startsWithBareToolName = /^[A-Za-z0-9._-]+\s/.test(snippet);
  return startsCapitalized && !hasCommandPunctuation && !startsWithBareToolName;
}

function allItems() {
  return MASTER_METHODOLOGY_FRAMEWORK.flatMap((phase) =>
    phase.subcategories.flatMap((sub) => sub.items.map((item) => ({ phase, item })))
  );
}

/** Item ids that existed before snippets became lists. Saved progress is keyed by these: never drop one. */
const PRE_EXISTING_ITEM_IDS = [
  'p01-fast-syn',
  'p01-full-tcp',
  'p01-udp-top',
  'p01-os-fingerprint',
  'p02-banner-grab',
  'p02-nse-scripts',
  'p02-web-tech-stack',
  'p02-web-metadata-source',
  'p02-web-vhosts',
  'p02-web-dir-fuzz',
  'p02-web-api-routes',
  'p02-ftp-anonymous',
  'p02-smb-shares',
  'p02-nfs-exports',
  'p02-rpc-enum',
  'p02-ssh-banner',
  'p02-rdp-winrm-status',
  'p02-db-default-accounts',
  'p02-redis-unauth',
  'p02-dns-zone-transfer',
  'p02-snmp-walk',
  'p02-ldap-anonymous',
  'p03-cve-search',
  'p03-default-creds',
  'p03-web-auth-session',
  'p03-smb-protocol-cves',
  'p04-web-injection',
  'p04-web-upload-bypass',
  'p04-db-oob-exec',
  'p04-cred-access-remote',
  'p04-catch-revshell',
  'p05-tty-upgrade',
  'p05-identity-privs',
  'p05-container-check',
  'p05-network-routing',
  'p06-automated-script',
  'p06-internal-ports',
  'p06-scheduled-tasks',
  'p06-credential-scavenge',
  'p07-linux-sudo',
  'p07-linux-suid',
  'p07-linux-capabilities',
  'p07-linux-cron-abuse',
  'p07-linux-sensitive-files',
  'p07-linux-kernel',
  'p07-win-tokens',
  'p07-win-stored-creds',
  'p07-win-services',
  'p07-ad-kerberoasting',
  'p07-ad-bloodhound',
  'p08-extract-flags',
  'p08-dump-hashes',
  'p08-clean-artifacts',
  'p08-writeup-sync',
];

describe('methodology framework integrity', () => {
  it('has no snippet that reads as a prose sentence', () => {
    const offenders = allItems().flatMap(({ item }) =>
      item.commandSnippets.filter(looksLikeProse).map((snippet) => `${item.id}: ${snippet}`)
    );
    expect(offenders).toEqual([]);
  });

  it('gives every item a snippet list (empty when it has no command) with no blank entries', () => {
    for (const { item } of allItems()) {
      expect(Array.isArray(item.commandSnippets), item.id).toBe(true);
      for (const snippet of item.commandSnippets) expect(snippet.trim(), item.id).not.toBe('');
    }
  });

  it('keeps every pre-existing item id so saved checklist progress stays attached', () => {
    const current = new Set(allItems().map(({ item }) => item.id));
    expect(PRE_EXISTING_ITEM_IDS.filter((id) => !current.has(id))).toEqual([]);
  });

  it('uses unique item and subcategory ids', () => {
    const itemIds = allItems().map(({ item }) => item.id);
    expect(new Set(itemIds).size).toBe(itemIds.length);
    const subIds = MASTER_METHODOLOGY_FRAMEWORK.flatMap((p) => p.subcategories.map((s) => s.id));
    expect(new Set(subIds).size).toBe(subIds.length);
  });

  it('keeps a "Branch <letter>:" label in a subcategory title in step with its service branch', () => {
    const letterOf = (name: string) => name.match(/^Branch ([A-Z]):/)?.[1];
    for (const phase of MASTER_METHODOLOGY_FRAMEWORK) {
      for (const sub of phase.subcategories) {
        const letter = letterOf(sub.title);
        if (!letter) continue;
        const branch = SERVICE_BRANCHES.find((b) => b.type === sub.serviceBranch);
        expect(branch, `${sub.id} has a Branch letter but no matching service branch`).toBeDefined();
        expect(letter, sub.id).toBe(letterOf(branch!.name));
      }
    }
  });

  it('does not put a "Branch <letter>:" prefix on item titles', () => {
    const offenders = allItems()
      .filter(({ item }) => /^Branch [A-Z]:/.test(item.title))
      .map(({ item }) => item.id);
    expect(offenders).toEqual([]);
  });
});
