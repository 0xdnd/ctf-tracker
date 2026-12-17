import React, { useMemo } from 'react';
import { m } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Target } from 'lucide-react';
import { useCtfStore } from '../../store/useCtfStore';
import { computeReadiness } from '../../utils/readiness';
import { playCyberSound } from '../../utils/helpers';
import { TACTICAL_SPRING } from '../../utils/motionTokens';
import { CyberButton } from '../common/CyberButton';

const CARD = 'p-5 rounded-2xl border border-subtle bg-surface-card dashboard-float';
const GAUGE_R = 20;
const GAUGE_CIRC = 2 * Math.PI * GAUGE_R;

/** Readiness score, weakest tags, suggested next machines and the spaced-repetition review queue. */
export const ReadinessSection: React.FC = () => {
  const machines = useCtfStore((s) => s.machines);
  const soundEnabled = useCtfStore((s) => s.soundEnabled);
  const setFilters = useCtfStore((s) => s.setFilters);
  const setSelectedMachineId = useCtfStore((s) => s.setSelectedMachineId);
  const navigate = useNavigate();
  const readiness = useMemo(() => computeReadiness(machines, Date.now()), [machines]);
  const due = readiness.dueItems.length;

  const showDueInTracker = () => {
    const rest = useCtfStore
      .getState()
      .filters.searchQuery.replace(/(^|\s)review:due(?=\s|$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    setFilters({ searchQuery: `${rest} review:due`.trim() });
    if (soundEnabled) playCyberSound('click');
    navigate('/tracker');
  };

  const clampedScore = Math.max(0, Math.min(100, readiness.score));
  const dashOffset = GAUGE_CIRC * (1 - clampedScore / 100);

  return (
    <m.section
      aria-labelledby="readiness-heading"
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={TACTICAL_SPRING}
      className={`${CARD} space-y-3 h-full flex flex-col justify-between`}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg border bg-accent/15 border-accent/30 text-accent shrink-0" aria-hidden="true">
              <Target className="w-3.5 h-3.5" />
            </span>
            <h2 id="readiness-heading" className="font-semibold text-primary text-sm">Readiness</h2>
          </div>
          <span className="text-xs text-muted">Solve rate, reduced by overdue reviews</span>
        </div>

        <div className="flex items-center gap-4">
          {/* Circular arc gauge */}
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" className="shrink-0">
            <circle
              cx="26"
              cy="26"
              r={GAUGE_R}
              fill="none"
              stroke="rgb(var(--border-subtle))"
              strokeWidth="4.5"
            />
            <circle
              cx="26"
              cy="26"
              r={GAUGE_R}
              fill="none"
              stroke="rgb(var(--border-accent))"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={GAUGE_CIRC}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 26 26)"
              className="transition-[stroke-dashoffset] duration-300"
            />
            <text
              x="26"
              y="26"
              textAnchor="middle"
              dominantBaseline="central"
              style={{ fill: 'rgb(var(--text-primary))' }}
              className="font-mono text-[11px] font-semibold"
            >
              {clampedScore}%
            </text>
          </svg>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-xl font-semibold font-mono text-primary tabular-nums tracking-tight" data-testid="readiness-score">
              {readiness.score}%
              <span className="ml-2 text-xs font-sans font-normal text-muted">
                {readiness.solved} of {readiness.attempted} boxes you started
              </span>
            </div>
            {readiness.weakestTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-secondary">
                <span className="text-muted">Weakest:</span>
                {readiness.weakestTags.map((t) => (
                  <span
                    key={t.tag}
                    className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-surface-sunken border border-subtle text-[11px] font-mono text-primary"
                  >
                    {t.tag} ({t.solved}/{t.attempted})
                  </span>
                ))}
              </div>
            )}
            {readiness.nextSuggested.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-secondary">
                <span className="text-muted">Next:</span>
                {readiness.nextSuggested.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMachineId(m.id)}
                    className="tap-target-sm inline-flex items-center px-2 py-0.5 rounded-md border border-accent/30 bg-accent/10 text-accent hover:bg-accent/20 text-[11px] font-medium transition-colors cursor-pointer max-md:min-h-7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Review queue */}
      {due > 0 && (
      <div id="review" className="scroll-mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-sunken border border-subtle px-3 py-2">
        <div className="text-xs text-secondary">
          <h3 className="inline font-semibold text-primary">Review queue:</h3>{' '}
          <span className="tabular-nums font-mono text-primary">{due}</span>{' '}
          {due === 1 ? 'machine is' : 'machines are'} due for review
        </div>
        {due > 0 && (
        <CyberButton
          variant="secondary"
          size="md"
          onClick={showDueInTracker}
        >
          Show due in tracker
        </CyberButton>
        )}
      </div>
      )}
    </m.section>
  );
};
