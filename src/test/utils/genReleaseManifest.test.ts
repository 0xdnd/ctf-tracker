import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { parseChangelogHighlights } = require('../../../scripts/gen-release-manifest.cjs') as {
  parseChangelogHighlights: (
    markdown: string,
    targetVersion?: string | null,
  ) => { releasedAt: string | null; highlights: string[] };
};

const SAMPLE = `# Changelog

## [Unreleased]

### Added
- Unreleased feature that must not leak into the shipped manifest.

## [2.6.1] - 2026-11-24

### Fixed
- Unified target IP resolution across all surfaces.
- Hardened floating payload bar behavior.

## [2.6.0] - 2026-11-20

### Added
- Earlier release item.
`;

describe('parseChangelogHighlights', () => {
  it('skips [Unreleased] and returns the matching targetVersion release', () => {
    const res = parseChangelogHighlights(SAMPLE, '2.6.1');
    expect(res.releasedAt).toBe('2026-11-24');
    expect(res.highlights).toEqual([
      'Unified target IP resolution across all surfaces.',
      'Hardened floating payload bar behavior.',
    ]);
  });

  it('skips [Unreleased] even when targetVersion is omitted', () => {
    const res = parseChangelogHighlights(SAMPLE);
    expect(res.releasedAt).toBe('2026-11-24');
    expect(res.highlights[0]).toBe('Unified target IP resolution across all surfaces.');
  });

  it('prefers an explicit older targetVersion when requested', () => {
    const res = parseChangelogHighlights(SAMPLE, '2.6.0');
    expect(res.releasedAt).toBe('2026-11-20');
    expect(res.highlights).toEqual(['Earlier release item.']);
  });
});
