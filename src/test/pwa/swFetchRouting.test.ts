import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SW_PATH = path.resolve(__dirname, '../../../public/sw.js');

interface MockFetchEvent {
  request: { url: string; method: string; mode: string };
  respondWith: ReturnType<typeof vi.fn>;
  waitUntil: ReturnType<typeof vi.fn>;
}

function loadSw(options: {
  cachedEntries?: Record<string, { ok: boolean; body: string }>;
  fetchImpl?: (req: unknown) => Promise<{ ok: boolean; body: string; clone: () => { ok: boolean; body: string } }>;
}) {
  const listeners = new Map<string, (event: MockFetchEvent) => void>();
  const putMock = vi.fn().mockResolvedValue(undefined);
  const store = new Map<string, { ok: boolean; body: string }>(Object.entries(options.cachedEntries ?? {}));
  const matchMock = vi.fn(async (req: string | { url: string }) => {
    const key = typeof req === 'string' ? req : req.url;
    const pathname = key.startsWith('http') ? new URL(key).pathname : key;
    return store.get(key) ?? store.get(pathname);
  });
  const openMock = vi.fn(async () => ({
    put: putMock,
    addAll: vi.fn().mockResolvedValue(undefined),
  }));
  const fetchMock = vi.fn(
    options.fetchImpl ??
      (async () => {
        const res = { ok: true, body: 'network', clone: () => ({ ok: true, body: 'network' }) };
        return res;
      })
  );

  const sandbox = {
    self: {
      addEventListener: (name: string, fn: (event: MockFetchEvent) => void) => listeners.set(name, fn),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn().mockResolvedValue(undefined) },
    },
    location: { origin: 'https://ctftracker.com' },
    URL,
    caches: {
      match: matchMock,
      open: openMock,
      keys: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(true),
    },
    fetch: fetchMock,
    Response: { error: () => ({ ok: false, body: 'error' }) },
  };

  const code = fs.readFileSync(SW_PATH, 'utf8');
  vm.runInNewContext(code, sandbox);

  return {
    fetchListener: listeners.get('fetch')!,
    fetchMock,
    matchMock,
    putMock,
  };
}

describe('public/sw.js fetch routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ignores non-GET requests without calling respondWith or fetch', () => {
    const { fetchListener, fetchMock } = loadSw({});
    const event: MockFetchEvent = {
      request: { url: 'https://ctftracker.com/assets/index-123.js', method: 'POST', mode: 'cors' },
      respondWith: vi.fn(),
      waitUntil: vi.fn(),
    };
    fetchListener(event);
    expect(event.respondWith).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores cross-origin requests (strict zero-egress)', () => {
    const { fetchListener, fetchMock } = loadSw({});
    const event: MockFetchEvent = {
      request: { url: 'https://example.com/script.js', method: 'GET', mode: 'cors' },
      respondWith: vi.fn(),
      waitUntil: vi.fn(),
    };
    fetchListener(event);
    expect(event.respondWith).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns cached /assets/* immediately without firing a redundant network fetch', async () => {
    const cached = { ok: true, body: 'cached-bundle' };
    const { fetchListener, fetchMock } = loadSw({
      cachedEntries: { '/assets/index-abc123.js': cached },
    });
    let responsePromise: Promise<unknown> | undefined;
    const event: MockFetchEvent = {
      request: { url: 'https://ctftracker.com/assets/index-abc123.js', method: 'GET', mode: 'cors' },
      respondWith: vi.fn((p: Promise<unknown>) => {
        responsePromise = p;
      }),
      waitUntil: vi.fn(),
    };

    fetchListener(event);
    expect(event.respondWith).toHaveBeenCalledTimes(1);
    const res = await responsePromise;
    expect(res).toBe(cached);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches and caches /assets/* via event.waitUntil on cache miss', async () => {
    const { fetchListener, fetchMock, putMock } = loadSw({});
    let responsePromise: Promise<unknown> | undefined;
    const waitPromises: Promise<unknown>[] = [];
    const event: MockFetchEvent = {
      request: { url: 'https://ctftracker.com/assets/chunk-xyz.js', method: 'GET', mode: 'cors' },
      respondWith: vi.fn((p: Promise<unknown>) => {
        responsePromise = p;
      }),
      waitUntil: vi.fn((p: Promise<unknown>) => {
        waitPromises.push(p);
      }),
    };

    fetchListener(event);
    await responsePromise;
    await Promise.all(waitPromises);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(event.waitUntil).toHaveBeenCalled();
    expect(putMock).toHaveBeenCalledTimes(1);
  });

  it('wraps navigate cache.put in event.waitUntil and falls back to /app-shell.html offline', async () => {
    const appShell = { ok: true, body: 'spa-shell' };
    const { fetchListener, putMock } = loadSw({ cachedEntries: { '/app-shell.html': appShell } });
    let responsePromise: Promise<unknown> | undefined;
    const waitPromises: Promise<unknown>[] = [];
    const onlineEvent: MockFetchEvent = {
      request: { url: 'https://ctftracker.com/tracker', method: 'GET', mode: 'navigate' },
      respondWith: vi.fn((p: Promise<unknown>) => {
        responsePromise = p;
      }),
      waitUntil: vi.fn((p: Promise<unknown>) => {
        waitPromises.push(p);
      }),
    };

    fetchListener(onlineEvent);
    await responsePromise;
    await Promise.all(waitPromises);
    expect(onlineEvent.waitUntil).toHaveBeenCalled();
    expect(putMock).toHaveBeenCalledTimes(1);

    const offline = loadSw({
      cachedEntries: { '/app-shell.html': appShell },
      fetchImpl: async () => Promise.reject(new Error('offline')),
    });
    let offlinePromise: Promise<unknown> | undefined;
    const offlineEvent: MockFetchEvent = {
      request: { url: 'https://ctftracker.com/tracker', method: 'GET', mode: 'navigate' },
      respondWith: vi.fn((p: Promise<unknown>) => {
        offlinePromise = p;
      }),
      waitUntil: vi.fn(),
    };
    offline.fetchListener(offlineEvent);
    expect(await offlinePromise).toBe(appShell);
  });
});
