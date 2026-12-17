import type { ParsedHost, ParsedPort, ScanImportResult } from './scanParserUtils';

export const MAX_MULTI_TOOL_INPUT_BYTES = 2 * 1024 * 1024;
const MAX_PARSED_ENDPOINTS = 100;
const MAX_BLOODHOUND_HOSTS = 50;
const MAX_SCAN_LINES = 10_000;

const INTERESTING_HTTP_STATUSES = new Set([200, 201, 204, 301, 302, 307, 308, 401, 403, 405, 500]);
const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const IPV4_EXACT_RE = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const FEROX_TEXT_LINE_RE =
  /^\s*([1-5]\d{2})\s+(?:GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH)\s+\d+l\s+\d+w\s+\d+c\s+(https?:\/\/\S+)(?:\s+=>\s+(\S+))?/i;

export type ServiceIntelFn = (
  port: number,
  service: string,
  version?: string,
) => { tools: string[]; cve?: string };

interface WebEndpointHit {
  url: string;
  status: number;
  redirect?: string;
}

function defaultServiceIntel(port: number, service: string): { tools: string[]; cve?: string } {
  const s = service.toLowerCase();
  if (port === 80 || port === 443 || s.startsWith('http')) {
    return { tools: ['ffuf', 'feroxbuster', 'whatweb', 'nikto'] };
  }
  if (port === 88 || s.includes('kerberos')) {
    return { tools: ['impacket-GetNPUsers', 'kerbrute', 'rubeus'] };
  }
  if (port === 389 || port === 636 || s.includes('ldap')) {
    return { tools: ['ldapsearch', 'bloodhound-python'] };
  }
  if (port === 445 || s.includes('smb') || s.includes('microsoft-ds')) {
    return { tools: ['netexec', 'smbclient', 'enum4linux-ng'] };
  }
  if (port === 5985 || port === 5986 || s.includes('wsman') || s.includes('winrm')) {
    return { tools: ['evil-winrm'] };
  }
  return { tools: ['nmap'] };
}

function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => (DANGEROUS_OBJECT_KEYS.has(key) ? undefined : value));
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function classifyHost(rawHost: string | undefined): { ip?: string; hostname?: string } {
  if (!rawHost) return {};
  const cleaned = rawHost.trim().replace(/^\[|\]$/g, '');
  if (!cleaned) return {};
  if (IPV4_EXACT_RE.test(cleaned)) {
    return { ip: cleaned };
  }
  return { hostname: cleaned };
}

function buildWebDiscoveryResult(
  hits: WebEndpointHit[],
  format: 'ffuf' | 'feroxbuster',
  toolLabel: string,
  intel: ServiceIntelFn,
): ScanImportResult | null {
  if (hits.length === 0) return null;

  const portBuckets = new Map<
    number,
    { protocol: 'tcp'; service: 'http' | 'https'; endpoints: string[]; seen: Set<string> }
  >();
  let detectedIp: string | undefined;
  let detectedHost: string | undefined;
  let totalAccepted = 0;

  for (const hit of hits) {
    if (totalAccepted >= MAX_PARSED_ENDPOINTS) break;
    if (!INTERESTING_HTTP_STATUSES.has(hit.status)) continue;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(hit.url);
    } catch {
      continue;
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') continue;

    const isHttps = parsedUrl.protocol === 'https:';
    const port = parsedUrl.port ? Number.parseInt(parsedUrl.port, 10) : isHttps ? 443 : 80;
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;

    const classified = classifyHost(parsedUrl.hostname);
    if (!detectedIp && classified.ip) detectedIp = classified.ip;
    if (!detectedHost && classified.hostname) detectedHost = classified.hostname;

    const service: 'http' | 'https' = isHttps ? 'https' : 'http';
    let bucket = portBuckets.get(port);
    if (!bucket) {
      bucket = { protocol: 'tcp', service, endpoints: [], seen: new Set<string>() };
      portBuckets.set(port, bucket);
    }

    const pathLabel = `${parsedUrl.pathname || '/'}${parsedUrl.search}`;
    const entry = `${hit.status} ${pathLabel}${hit.redirect ? ` => ${hit.redirect}` : ''}`;
    if (!bucket.seen.has(entry)) {
      bucket.seen.add(entry);
      bucket.endpoints.push(entry);
      totalAccepted++;
    }
  }

  if (portBuckets.size === 0 || totalAccepted === 0) return null;

  const ports: ParsedPort[] = Array.from(portBuckets.entries())
    .sort(([a], [b]) => a - b)
    .map(([port, bucket]) => {
      const preview = bucket.endpoints.slice(0, 3).join(', ');
      const extraCount = bucket.endpoints.length > 3 ? ` (+${bucket.endpoints.length - 3} more)` : '';
      const version = `${toolLabel}: ${preview}${extraCount}`;
      const intelResult = intel(port, bucket.service, version);
      return {
        port,
        protocol: bucket.protocol,
        state: 'open',
        service: bucket.service,
        version,
        suggestedTools: intelResult.tools,
        cveNotes: intelResult.cve,
      };
    });

  const targetLabel = detectedHost || detectedIp;
  return {
    format,
    detectedIp,
    detectedHost,
    ports,
    rawSummary: `${toolLabel}: ${totalAccepted} endpoint${totalAccepted === 1 ? '' : 's'} across ${ports.length} HTTP service port${ports.length === 1 ? '' : 's'}${targetLabel ? ` on ${targetLabel}` : ''}.`,
  };
}

/**
 * Parses `ffuf -o ... -of json` output.
 */
export function parseFfufJson(
  rawInput: string,
  intel: ServiceIntelFn = defaultServiceIntel,
): ScanImportResult | null {
  if (!rawInput || typeof rawInput !== 'string' || rawInput.length > MAX_MULTI_TOOL_INPUT_BYTES) {
    return null;
  }
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('{')) return null;

  let parsed: unknown;
  try {
    parsed = safeJsonParse(trimmed);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed) || !Array.isArray(parsed.results)) return null;

  const hits: WebEndpointHit[] = [];
  for (const item of parsed.results) {
    if (hits.length >= MAX_PARSED_ENDPOINTS * 4) break;
    if (!isPlainRecord(item)) continue;
    const url = typeof item.url === 'string' ? item.url.trim() : '';
    const status = typeof item.status === 'number' ? item.status : Number.NaN;
    if (!url || !Number.isInteger(status)) continue;
    const redirect =
      typeof item.redirectlocation === 'string' && item.redirectlocation.trim()
        ? item.redirectlocation.trim()
        : undefined;
    hits.push({ url, status, redirect });
  }

  return buildWebDiscoveryResult(hits, 'ffuf', 'ffuf', intel);
}

/**
 * Parses Feroxbuster output from either JSON lines (`--json`) or standard CLI text output.
 */
export function parseFeroxbusterOutput(
  rawInput: string,
  intel: ServiceIntelFn = defaultServiceIntel,
): ScanImportResult | null {
  if (!rawInput || typeof rawInput !== 'string' || rawInput.length > MAX_MULTI_TOOL_INPUT_BYTES) {
    return null;
  }
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const hits: WebEndpointHit[] = [];
  const lines = trimmed.split(/\r?\n/);
  const limit = Math.min(lines.length, MAX_SCAN_LINES);

  for (let i = 0; i < limit; i++) {
    if (hits.length >= MAX_PARSED_ENDPOINTS * 4) break;
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('{')) {
      try {
        const obj = safeJsonParse(line);
        if (!isPlainRecord(obj)) continue;
        // Accept Feroxbuster JSON response records (type === 'response') or url+status response lines without ffuf's results array
        if (obj.type && obj.type !== 'response') continue;
        const url = typeof obj.url === 'string' ? obj.url.trim() : '';
        const status = typeof obj.status === 'number' ? obj.status : Number.NaN;
        if (!url || !Number.isInteger(status)) continue;
        hits.push({ url, status });
      } catch {
        continue;
      }
      continue;
    }

    const match = FEROX_TEXT_LINE_RE.exec(line);
    if (match) {
      const status = Number.parseInt(match[1], 10);
      const url = match[2].trim();
      const redirect = match[3]?.trim() || undefined;
      hits.push({ url, status, redirect });
    }
  }

  return buildWebDiscoveryResult(hits, 'feroxbuster', 'Feroxbuster', intel);
}

function buildBloodHoundPorts(
  os: string | undefined,
  findings: string[],
  intel: ServiceIntelFn,
): ParsedPort[] {
  const isWindows = !os || /windows/i.test(os);
  const defs: Array<{ port: number; service: string; version: string }> = [
    { port: 88, service: 'kerberos-sec', version: 'Active Directory Kerberos' },
    { port: 389, service: 'ldap', version: 'Active Directory LDAP' },
    { port: 445, service: 'microsoft-ds', version: 'SMB' },
  ];
  if (isWindows) {
    defs.splice(1, 0, { port: 135, service: 'msrpc', version: 'MS-RPC' });
    defs.push({ port: 5985, service: 'wsman', version: 'WinRM' });
  }

  const findingText = findings.length > 0 ? findings.join('; ') : undefined;
  return defs.map(({ port, service, version }) => {
    const intelResult = intel(port, service, version);
    const notes = [intelResult.cve, port === 88 || port === 389 ? findingText : undefined]
      .filter(Boolean)
      .join(' | ');
    return {
      port,
      protocol: 'tcp',
      state: 'open',
      service,
      version: os ? `${version} (${os})` : version,
      suggestedTools: intelResult.tools,
      cveNotes: notes || undefined,
    };
  });
}

/**
 * Parses BloodHound / SharpHound `computers.json` and `domains.json` exports.
 */
export function parseBloodHoundJson(
  rawInput: string,
  intel: ServiceIntelFn = defaultServiceIntel,
): ScanImportResult | null {
  if (!rawInput || typeof rawInput !== 'string' || rawInput.length > MAX_MULTI_TOOL_INPUT_BYTES) {
    return null;
  }
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('{')) return null;

  let parsed: unknown;
  try {
    parsed = safeJsonParse(trimmed);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed) || !isPlainRecord(parsed.meta) || !Array.isArray(parsed.data)) {
    return null;
  }

  const bhType = typeof parsed.meta.type === 'string' ? parsed.meta.type.toLowerCase() : '';
  if (bhType !== 'computers' && bhType !== 'domains') return null;

  if (bhType === 'domains') {
    const domainNames: string[] = [];
    const domainSignals: string[] = [];
    for (const item of parsed.data) {
      if (domainNames.length >= MAX_BLOODHOUND_HOSTS) break;
      if (!isPlainRecord(item) || !isPlainRecord(item.Properties)) continue;
      const props = item.Properties;
      const name = typeof props.name === 'string' ? props.name.trim() : '';
      if (!name) continue;
      domainNames.push(name);
      if (typeof props.functionallevel === 'string' && props.functionallevel.trim()) {
        domainSignals.push(`Functional Level: ${props.functionallevel.trim()}`);
      }
    }
    if (domainNames.length === 0) return null;

    const ports = buildBloodHoundPorts(undefined, domainSignals, intel).filter((p) =>
      [88, 389, 445].includes(p.port),
    );
    return {
      format: 'bloodhound',
      detectedHost: domainNames[0],
      ports,
      rawSummary: `BloodHound domains intake: ${domainNames.join(', ')}.`,
    };
  }

  const hosts: ParsedHost[] = [];
  const seenNames = new Set<string>();
  for (const item of parsed.data) {
    if (hosts.length >= MAX_BLOODHOUND_HOSTS) break;
    if (!isPlainRecord(item) || !isPlainRecord(item.Properties)) continue;
    const props = item.Properties;
    const rawName =
      typeof props.name === 'string' && props.name.trim()
        ? props.name.trim()
        : typeof props.samaccountname === 'string'
          ? props.samaccountname.trim()
          : '';
    if (!rawName || seenNames.has(rawName.toLowerCase())) continue;
    seenNames.add(rawName.toLowerCase());

    const os =
      typeof props.operatingsystem === 'string' && props.operatingsystem.trim()
        ? props.operatingsystem.trim()
        : undefined;

    const findings: string[] = [];
    if (props.unconstraineddelegation === true) findings.push('Unconstrained Delegation');
    if (props.trustedtoauth === true) findings.push('Constrained Delegation (T2A4D)');
    if (props.haslaps === false) findings.push('LAPS disabled');
    if (props.enabled === false) findings.push('Account disabled');

    hosts.push({
      hostname: rawName,
      os,
      ports: buildBloodHoundPorts(os, findings, intel),
    });
  }

  if (hosts.length === 0) return null;

  const primary = hosts[0];
  return {
    format: 'bloodhound',
    detectedHost: primary.hostname,
    detectedOs: primary.os,
    ports: primary.ports,
    ...(hosts.length > 1 ? { hosts } : {}),
    rawSummary: `BloodHound computers intake: ${hosts.length} AD host${hosts.length === 1 ? '' : 's'} extracted.`,
  };
}
