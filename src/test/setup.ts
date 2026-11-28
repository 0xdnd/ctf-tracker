import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';
import './setupNode';

// One page tip per browser session: each test starts a fresh session.
beforeEach(() => {
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('zb-page-tip-shown');
});

// jsdom has no ResizeObserver; components that measure their layout (kanban, graph, notes dock) construct one.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof globalThis.ResizeObserver;
}
