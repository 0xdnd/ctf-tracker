import React, { useState } from 'react';
import { Award, Check, Lock, Trophy } from 'lucide-react';
import type { evaluateOperatorGamification } from '../../utils/gamificationEngine';
import type { TrophyCategory } from '../../types/gamification';

type GamificationReport = ReturnType<typeof evaluateOperatorGamification>;

const RARITY_COLORS: Record<string, string> = {
  common: 'text-secondary border-strong bg-surface-hover',
  rare: 'text-secondary border-subtle bg-surface-sunken',
  epic: 'text-secondary border-subtle bg-surface-sunken',
  legendary: 'text-callout-warn-fg border-callout-warn-border bg-callout-warn-bg',
};

export const OperatorTrophiesTab: React.FC<{ gamification: GamificationReport }> = ({ gamification }) => {
  const [trophyCategoryFilter, setTrophyCategoryFilter] = useState<'all' | TrophyCategory>('all');

  return (
    <div className="space-y-4">
      {/* Rank Progression Card */}
      <div className="p-4 rounded-2xl border border-inverse bg-surface-inverse text-on-inverse relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-surface-inverse-elevated border border-inverse flex items-center justify-center text-on-inverse">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-on-inverse-muted font-medium">Operator status</span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${gamification.currentRank.inverseBadgeColor} bg-surface-inverse border border-current`}
                >
                  {gamification.currentRank.tier}
                </span>
              </div>
              <h3 className="text-base font-semibold text-on-inverse">{gamification.currentRank.title}</h3>
              <p className="text-[11px] text-on-inverse-muted">{gamification.currentRank.description}</p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs text-on-inverse-muted">Total experience</div>
            <div className="text-xl font-semibold text-on-inverse font-mono tabular-nums">
              {gamification.totalXp.toLocaleString()}{' '}
              <span className="text-xs text-on-inverse-muted font-medium">XP</span>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-inverse">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-on-inverse-muted">
              {gamification.nextRank
                ? `Next: ${gamification.nextRank.tier} ${gamification.nextRank.title}`
                : 'Top rank reached'}
            </span>
            <span className="text-on-inverse font-medium font-mono tabular-nums">
              {gamification.nextRank ? `${gamification.rankProgressPct}%` : '100%'}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-inverse-elevated overflow-hidden border border-inverse">
            <div
              className="h-full w-full origin-left bg-accent transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${gamification.rankProgressPct / 100})` }}
            />
          </div>
          {gamification.nextRank && (
            <div className="text-[11px] text-on-inverse-muted mt-1 flex justify-between font-mono tabular-nums">
              <span>{gamification.currentRank.minXp.toLocaleString()} XP</span>
              <span>{gamification.nextRank.minXp.toLocaleString()} XP</span>
            </div>
          )}
        </div>
      </div>

      {/* Tactical Stats Quick Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 rounded-xl bg-surface-base border border-subtle text-center">
          <div className="text-xs text-muted">Rooted targets</div>
          <div className="text-base font-semibold text-primary font-mono tabular-nums">
            {gamification.stats.rootedMachines}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-surface-base border border-subtle text-center">
          <div className="text-xs text-muted">Flags captured</div>
          <div className="text-base font-semibold text-primary font-mono tabular-nums">
            {gamification.stats.totalFlags}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-surface-base border border-subtle text-center">
          <div className="text-xs text-muted">Nmap scans</div>
          <div className="text-base font-semibold text-primary font-mono tabular-nums">
            {gamification.stats.nmapScansCount}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-surface-base border border-subtle text-center">
          <div className="text-xs text-muted">Trophies unlocked</div>
          <div className="text-base font-semibold text-primary font-mono tabular-nums">
            {gamification.unlockedCount} / 16
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        {(['all', 'combat', 'recon', 'ad', 'exam', 'mastery', 'lore'] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setTrophyCategoryFilter(cat)}
            className={`px-2.5 py-1 max-sm:py-2.5 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer flex-shrink-0 ${
              trophyCategoryFilter === cat
                ? 'bg-accent text-on-accent '
                : 'bg-surface-sunken text-muted hover:text-primary border border-subtle '
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 16-Trophy Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
        {gamification.trophies
          .filter((t) => trophyCategoryFilter === 'all' || t.definition.category === trophyCategoryFilter)
          .map((trophy) => {
            const isUnlocked = trophy.unlocked;
            const badgeClass = RARITY_COLORS[trophy.definition.rarity] || RARITY_COLORS.common;

            return (
              <div
                key={trophy.definition.id}
                className={`p-3 rounded-xl border transition-colors flex flex-col justify-between ${
                  isUnlocked ? 'bg-surface-card border-subtle' : 'bg-surface-sunken border-subtle opacity-70'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 border ${
                      isUnlocked
                        ? 'bg-surface-sunken border-subtle'
                        : 'bg-surface-hover border-strong grayscale opacity-60'
                    }`}
                  >
                    <Award className="w-5 h-5 text-secondary" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-xs font-semibold ${isUnlocked ? 'text-primary ' : 'text-tertiary'}`}>
                        {trophy.definition.title}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium capitalize border ${badgeClass}`}>
                        {trophy.definition.rarity}
                      </span>
                    </div>
                    <p className="text-[11px] text-tertiary mt-0.5 line-clamp-2">{trophy.definition.description}</p>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-subtle flex items-center justify-between text-xs">
                  <div className="text-[11px]">
                    {isUnlocked ? (
                      <span className="text-callout-success-fg font-semibold flex items-center gap-1">
                        <Check className="w-3 h-3 stroke-[2.5]" />
                        <span>Unlocked {trophy.unlockedAt ? new Date(trophy.unlockedAt).toLocaleDateString() : ''}</span>
                      </span>
                    ) : (
                      <span className="text-tertiary flex items-center gap-1">
                        <Lock className="w-3 h-3 text-tertiary" />
                        <span>
                          {trophy.currentCount} / {trophy.targetCount}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="font-mono tabular-nums font-medium text-[11px] text-secondary">
                    +{trophy.definition.xpReward} XP
                  </div>
                </div>

                {!isUnlocked && trophy.targetCount > 1 && (
                  <div className="w-full h-1 rounded-full bg-surface-hover overflow-hidden mt-1.5">
                    <div className="h-full bg-accent" style={{ width: `${trophy.progress}%` }} />
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
};
