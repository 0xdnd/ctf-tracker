import React from 'react';
import { m } from 'framer-motion';
import { Crosshair, Database } from 'lucide-react';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import { AnalyticsMonitorIcon } from '../common/icons/AnalyticsMonitorIcon';
import { CyberButton } from '../common/CyberButton';

interface AnalyticsEmptyStateProps {
  onOpenTracker: () => void;
  /** Provided only when a demo-data loader exists. */
  onLoadDemo?: () => void;
}

export const AnalyticsEmptyState: React.FC<AnalyticsEmptyStateProps> = ({ onOpenTracker, onLoadDemo }) => (
  <m.section
    aria-labelledby="analytics-empty-title"
    data-tour="analytics-empty"
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={TACTICAL_SPRING}
    className="relative overflow-hidden rounded-2xl border border-subtle bg-surface-card dashboard-float px-4 py-10 sm:px-8 sm:py-14"
  >
    {/* Subtle ghost dashboard wireframe silhouette behind the CTA card */}
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-4 sm:inset-6 flex flex-col gap-4 opacity-[0.22]"
    >
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[72, 58, 44, 64, 52].map((w, i) => (
          <div key={i} className={`rounded-xl border border-subtle bg-surface-sunken/70 p-3 space-y-2 ${i === 4 ? 'hidden lg:block' : ''}`}>
            <div className="h-2 w-16 rounded bg-surface-hover" />
            <div className="h-5 rounded bg-surface-hover" style={{ width: `${w}%` }} />
            <div className="h-1.5 w-20 rounded bg-surface-hover/70" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0">
        <div className="rounded-xl border border-subtle bg-surface-sunken/60 p-4 flex items-center justify-center">
          <svg width="160" height="140" viewBox="0 0 160 140" className="text-accent/50">
            <polygon points="80,14 134,44 134,100 80,128 26,100 26,44" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <polygon points="80,36 112,54 112,88 80,106 48,88 48,54" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
            <polygon points="80,26 120,58 104,96 80,112 42,84 52,48" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </div>
        <div className="hidden lg:flex flex-col justify-center gap-3 rounded-xl border border-subtle bg-surface-sunken/60 p-5">
          {[82, 66, 48, 34, 20].map((pct, i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-2 w-24 rounded bg-surface-hover" />
              <div className="h-2 w-full rounded-full bg-surface-card overflow-hidden">
                <div className="h-full rounded-full bg-accent/50" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* Centered floating frosted CTA card */}
    <div className="relative z-10 mx-auto max-w-md flex flex-col items-center text-center gap-4 rounded-2xl border border-subtle bg-surface-elevated/95 surface-elevated-depth backdrop-blur-md px-6 py-8 shadow-xl">
      <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-accent/15 border border-accent/30 text-accent">
        <AnalyticsMonitorIcon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h2 id="analytics-empty-title" className="text-base font-semibold text-primary">No activity yet</h2>
        <p className="text-sm text-muted leading-relaxed">
          Your streak, skill radar and time benchmarks appear after you log a session or capture a flag.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <CyberButton variant="primary" size="lg" iconLeft={<Crosshair className="w-4 h-4" aria-hidden="true" />} onClick={onOpenTracker}>
          Open tracker
        </CyberButton>
        {onLoadDemo && (
          <CyberButton variant="secondary" size="lg" iconLeft={<Database className="w-4 h-4" aria-hidden="true" />} onClick={onLoadDemo}>
            Load demo data
          </CyberButton>
        )}
      </div>
    </div>
  </m.section>
);
