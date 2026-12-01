const MAX_TIMER_SECONDS = 86400 * 99;

/**
 * Parses human-friendly elapsed time strings into seconds:
 * - Bare number -> minutes (`"70"` -> 4200, `"0"` -> 0, `"1.5"` -> 90)
 * - `H:MM:SS` (`"1:10:00"` -> 4200)
 * - Unit notation (`"1h 10m"`, `"45m"`, `"1.5h"`, `"90s"`, `"1h 5m 30s"`)
 * Returns `null` when empty or unparseable.
 */
export function parseTimerInput(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  // Bare number -> minutes
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const mins = Number(s);
    return Number.isFinite(mins) ? Math.min(MAX_TIMER_SECONDS, Math.round(mins * 60)) : null;
  }

  // H:MM:SS
  const hms = /^(\d+):([0-5]?\d):([0-5]?\d)$/.exec(s);
  if (hms) {
    const total = Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
    return Math.min(MAX_TIMER_SECONDS, total);
  }

  // Unit tokens: e.g. "1h 10m", "1h10m", "45m", "1.5h", "30s"
  const unitRe = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)(?![a-z])/g;
  let matched = false;
  let total = 0;
  let consumed = '';
  let m: RegExpExecArray | null;
  while ((m = unitRe.exec(s)) !== null) {
    matched = true;
    consumed += m[0];
    const val = Number(m[1]);
    const u = m[2][0];
    total += u === 'h' ? val * 3600 : u === 'm' ? val * 60 : val;
  }
  if (!matched || s.replace(/\s+/g, '') !== consumed.replace(/\s+/g, '')) return null;
  return Number.isFinite(total) ? Math.min(MAX_TIMER_SECONDS, Math.round(total)) : null;
}
