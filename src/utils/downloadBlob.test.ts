// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BLOB_REVOKE_DELAY_MS, downloadBlob } from './downloadBlob';

describe('downloadBlob', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('creates an object URL, clicks a temporary anchor, cleans up DOM, and defers revokeObjectURL', () => {
    const createSpy = vi.fn().mockReturnValue('blob:mock-download');
    const revokeSpy = vi.fn();
    URL.createObjectURL = createSpy;
    URL.revokeObjectURL = revokeSpy;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const blob = new Blob(['hello'], { type: 'text/plain' });
    downloadBlob(blob, 'report.txt');

    expect(createSpy).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('a[download="report.txt"]').length).toBe(0);
    expect(revokeSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DEFAULT_BLOB_REVOKE_DELAY_MS - 1);
    expect(revokeSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-download');
  });

  it('still schedules URL revocation if anchor click throws', () => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-throw');
    const revokeSpy = vi.fn();
    URL.revokeObjectURL = revokeSpy;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('click blocked');
    });

    expect(() => downloadBlob(new Blob(['x']), 'fail.txt', 250)).toThrow('click blocked');
    expect(document.querySelectorAll('a[download="fail.txt"]').length).toBe(0);

    vi.advanceTimersByTime(250);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-throw');
  });
});
