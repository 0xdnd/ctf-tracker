import { describe, expect, it } from 'vitest';
import {
  MAX_MULTI_TOOL_INPUT_BYTES,
  parseBloodHoundJson,
  parseFeroxbusterOutput,
  parseFfufJson,
} from './scanParserMultiTool';
import { detectAndParseScan } from './scanParserUtils';

describe('scanParserMultiTool', () => {
  describe('parseFfufJson', () => {
    it('extracts host/IP, ports, and discovered endpoints from ffuf JSON output', () => {
      const payload = JSON.stringify({
        commandline: 'ffuf -u http://10.10.11.42:8080/FUZZ -w common.txt -of json',
        results: [
          { url: 'http://10.10.11.42:8080/admin', status: 200, length: 1420 },
          { url: 'http://10.10.11.42:8080/api', status: 403, length: 312 },
          { url: 'http://10.10.11.42:8080/login', status: 302, redirectlocation: '/auth/login' },
          { url: 'http://10.10.11.42:8080/noise', status: 404, length: 10 },
        ],
      });

      const res = detectAndParseScan(payload);
      expect(res).not.toBeNull();
      expect(res?.format).toBe('ffuf');
      expect(res?.detectedIp).toBe('10.10.11.42');
      expect(res?.ports).toHaveLength(1);
      expect(res?.ports[0]).toMatchObject({
        port: 8080,
        protocol: 'tcp',
        service: 'http',
      });
      expect(res?.ports[0].version).toContain('200 /admin');
      expect(res?.ports[0].version).toContain('403 /api');
      expect(res?.ports[0].version).toContain('302 /login => /auth/login');
      expect(res?.ports[0].version).not.toContain('404');
    });

    it('supports HTTPS default port 443 and returns null when results are empty', () => {
      const httpsPayload = JSON.stringify({
        results: [{ url: 'https://app.corp.local/health', status: 200 }],
      });
      const res = parseFfufJson(httpsPayload);
      expect(res?.detectedHost).toBe('app.corp.local');
      expect(res?.ports[0]).toMatchObject({ port: 443, service: 'https' });

      expect(parseFfufJson(JSON.stringify({ results: [] }))).toBeNull();
      expect(parseFfufJson('{"results": [{"url":"http://10.0.0.1/x","status":404}]}')).toBeNull();
    });
  });

  describe('parseFeroxbusterOutput', () => {
    it('parses Feroxbuster --json lines', () => {
      const jsonl = [
        JSON.stringify({ type: 'configuration', target: 'http://10.10.10.20' }),
        JSON.stringify({ type: 'response', url: 'http://10.10.10.20/backup.zip', status: 200 }),
        JSON.stringify({ type: 'response', url: 'http://10.10.10.20/secret', status: 401 }),
        JSON.stringify({ type: 'response', url: 'http://10.10.10.20/miss', status: 404 }),
      ].join('\n');

      const res = detectAndParseScan(jsonl);
      expect(res?.format).toBe('feroxbuster');
      expect(res?.detectedIp).toBe('10.10.10.20');
      expect(res?.ports).toHaveLength(1);
      expect(res?.ports[0].port).toBe(80);
      expect(res?.ports[0].version).toContain('200 /backup.zip');
      expect(res?.ports[0].version).toContain('401 /secret');
    });

    it('parses Feroxbuster CLI text output with redirects without falling back to raw-ports', () => {
      const cli = [
        '200      GET       42l      120w     1450c http://10.10.10.55:8443/console',
        '301      GET        7l       12w      184c https://10.10.10.55:8443/assets => https://10.10.10.55:8443/assets/',
      ].join('\n');

      const res = detectAndParseScan(cli);
      expect(res?.format).toBe('feroxbuster');
      expect(res?.detectedIp).toBe('10.10.10.55');
      expect(res?.ports.map((p) => p.port)).toEqual([8443]);
      expect(res?.ports[0].version).toContain('200 /console');
    });

    it('returns null for empty or non-matching text', () => {
      expect(parseFeroxbusterOutput('')).toBeNull();
      expect(parseFeroxbusterOutput('just random notes')).toBeNull();
    });
  });

  describe('parseBloodHoundJson', () => {
    it('extracts multi-host AD computers and security flags from BloodHound computers.json', () => {
      const computersJson = JSON.stringify({
        meta: { type: 'computers', count: 2, version: 5 },
        data: [
          {
            Properties: {
              name: 'DC01.CORP.LOCAL',
              operatingsystem: 'Windows Server 2022 Standard',
              unconstraineddelegation: true,
              haslaps: false,
            },
          },
          {
            Properties: {
              name: 'WS01.CORP.LOCAL',
              operatingsystem: 'Windows 11 Enterprise',
              unconstraineddelegation: false,
              haslaps: true,
            },
          },
        ],
      });

      const res = detectAndParseScan(computersJson);
      expect(res?.format).toBe('bloodhound');
      expect(res?.detectedHost).toBe('DC01.CORP.LOCAL');
      expect(res?.detectedOs).toBe('Windows Server 2022 Standard');
      expect(res?.hosts).toHaveLength(2);
      expect(res?.ports.map((p) => p.port)).toEqual([88, 135, 389, 445, 5985]);
      expect(res?.ports.find((p) => p.port === 88)?.cveNotes).toContain('Unconstrained Delegation');
      expect(res?.ports.find((p) => p.port === 88)?.cveNotes).toContain('LAPS disabled');
    });

    it('extracts AD domains from BloodHound domains.json', () => {
      const domainsJson = JSON.stringify({
        meta: { type: 'domains', count: 1, version: 5 },
        data: [
          {
            Properties: {
              name: 'CORP.LOCAL',
              functionallevel: '2016',
            },
          },
        ],
      });

      const res = parseBloodHoundJson(domainsJson);
      expect(res?.format).toBe('bloodhound');
      expect(res?.detectedHost).toBe('CORP.LOCAL');
      expect(res?.hosts).toBeUndefined();
      expect(res?.ports.map((p) => p.port)).toEqual([88, 389, 445]);
      expect(res?.ports.find((p) => p.port === 389)?.cveNotes).toContain('Functional Level: 2016');
    });
  });

  describe('safety bounds and resilience', () => {
    it('rejects oversized inputs exceeding MAX_MULTI_TOOL_INPUT_BYTES cleanly', () => {
      const huge = 'x'.repeat(MAX_MULTI_TOOL_INPUT_BYTES + 1);
      expect(parseFfufJson(huge)).toBeNull();
      expect(parseFeroxbusterOutput(huge)).toBeNull();
      expect(parseBloodHoundJson(huge)).toBeNull();
    });

    it('strips __proto__ / constructor keys safely and never pollutes Object.prototype', () => {
      const poisonFfuf = '{"__proto__":{"polluted":true},"results":[{"url":"http://10.10.10.10/ok","status":200,"constructor":{"prototype":{"bad":1}}}]}';
      const res = detectAndParseScan(poisonFfuf);
      expect(res?.format).toBe('ffuf');
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(({} as Record<string, unknown>).bad).toBeUndefined();
    });
  });
});
