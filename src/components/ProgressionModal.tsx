import React from 'react';
import {
  DAILY_TRIAL_REWARD_COINS,
  DAILY_TRIAL_REWARD_XP,
  getAlchemistRank,
  getUpgradeNextCost,
  MAX_UPGRADE_LEVEL,
  UPGRADE_SPECS,
} from '../game/progression';
import { PersistedProfile, ThemeSpec, UpgradeId } from '../game/types';

export type ProgressionTab = 'quests' | 'daily' | 'lab';

interface ProgressionModalProps {
  profile: PersistedProfile;
  theme: ThemeSpec;
  activeTab: ProgressionTab;
  onChangeTab: (tab: ProgressionTab) => void;
  onClaimQuest: (questId: string) => void;
  onPurchaseUpgrade: (upgradeId: UpgradeId) => void;
  onStartDaily: () => void;
  onClose: () => void;
}

export const ProgressionModal: React.FC<ProgressionModalProps> = ({
  profile,
  theme,
  activeTab,
  onChangeTab,
  onClaimQuest,
  onPurchaseUpgrade,
  onStartDaily,
  onClose,
}) => {
  const rank = getAlchemistRank(profile.xp);
  const claimableCount = profile.dailyQuests.filter(
    (q) => !q.claimed && q.progress >= q.target
  ).length;
  const daily = profile.dailyChallenge;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hub-title"
    >
      <div
        className="w-full max-w-sm max-h-[90dvh] flex flex-col rounded-2xl border p-4 sm:p-5 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        }}
      >
        {/* Header: Alchemist Rank & Coin Balance */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="hub-title" className="font-display text-lg sm:text-xl font-extrabold text-white">
                Alchemist Hub
              </h2>
              <span
                className="text-[11px] font-bold font-numeric"
                style={{ color: rank.accent }}
              >
                Lv.{rank.level} {rank.title}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-numeric mt-0.5">
              {profile.coins.toLocaleString()} Coins · {daily.streak}d Streak
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Alchemist Hub"
            className="min-w-[40px] min-h-[40px] rounded-lg border text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            style={{ borderColor: theme.surfaceBorder }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Rank XP Progress Strip */}
        <div
          className="rounded-xl border px-3 py-2 mb-3"
          style={{
            borderColor: theme.surfaceBorder,
            backgroundColor: 'rgba(255,255,255,0.03)',
          }}
        >
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-semibold text-slate-300">Mastery XP</span>
            <span className="font-numeric text-slate-300">
              {rank.nextMinXp !== null
                ? `${rank.xp.toLocaleString()} / ${rank.nextMinXp.toLocaleString()} XP`
                : `${rank.xp.toLocaleString()} XP (MAX)`}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-sm transition-[width] duration-200"
              style={{
                width: `${Math.round(rank.progressRatio * 100)}%`,
                backgroundColor: rank.accent,
              }}
            />
          </div>
        </div>

        {/* Segmented Tab Bar */}
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl border mb-3 shrink-0"
          style={{
            borderColor: theme.surfaceBorder,
            backgroundColor: 'rgba(0,0,0,0.22)',
          }}
          role="tablist"
        >
          {(
            [
              { id: 'quests', label: claimableCount > 0 ? `Quests (${claimableCount})` : 'Quests' },
              { id: 'daily', label: 'Daily Trial' },
              { id: 'lab', label: 'Core Lab' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(tab.id)}
                className="min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? theme.accent : 'transparent',
                  color: active ? '#020617' : '#cbd5e1',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body (Scrollable inside modal if screen is short) */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y pr-0.5 space-y-2.5">
          {activeTab === 'quests' && (
            <>
              <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
                <span>Daily Quests · {profile.dailyQuestDate}</span>
                <span>Resets midnight</span>
              </div>

              {profile.dailyQuests.map((q) => {
                const ratio = Math.min(1, q.progress / Math.max(1, q.target));
                const ready = !q.claimed && q.progress >= q.target;

                return (
                  <div
                    key={q.id}
                    className="rounded-xl border p-3"
                    style={{
                      borderColor: ready ? '#fbbf24' : theme.surfaceBorder,
                      backgroundColor: ready ? 'rgba(251, 191, 36, 0.08)' : 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white leading-tight">{q.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{q.description}</div>
                      </div>
                      <div className="text-right shrink-0 font-numeric">
                        <div className="text-xs font-bold text-amber-300">+{q.rewardCoins}c</div>
                        <div className="text-[10px] text-slate-400">+{q.rewardXp} XP</div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center gap-2.5">
                      <div className="flex-1">
                        <div className="flex justify-between text-[10px] font-numeric text-slate-300 mb-1">
                          <span>Progress</span>
                          <span>
                            {q.progress.toLocaleString()} / {q.target.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-sm transition-[width] duration-200"
                            style={{
                              width: `${Math.round(ratio * 100)}%`,
                              backgroundColor: q.claimed
                                ? '#34d399'
                                : ready
                                  ? '#fbbf24'
                                  : theme.accent,
                            }}
                          />
                        </div>
                      </div>

                      {q.claimed ? (
                        <span className="text-[11px] font-bold text-emerald-400 shrink-0 px-1.5">
                          Claimed
                        </span>
                      ) : ready ? (
                        <button
                          type="button"
                          onClick={() => onClaimQuest(q.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold shrink-0 active:scale-95 transition-transform cursor-pointer"
                        >
                          Claim
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {activeTab === 'daily' && (
            <div className="space-y-3">
              <div
                className="rounded-xl border p-3.5"
                style={{
                  borderColor: daily.completed ? '#34d399' : '#f59e0b',
                  backgroundColor: daily.completed
                    ? 'rgba(52, 211, 153, 0.08)'
                    : 'rgba(245, 158, 11, 0.08)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Seeded Gravity Trial
                    </div>
                    <div className="font-display text-base font-extrabold text-white mt-0.5">
                      Seed #{daily.dateKey}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400 uppercase">Streak</div>
                    <div className="font-numeric text-lg font-extrabold text-amber-300">
                      {daily.streak}d
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  Same deterministic orb sequence and standard core physics for every attempt today.
                  Score <strong className="text-white font-numeric">{daily.targetScore.toLocaleString()}+</strong> to
                  claim today&apos;s Mastery Chest and extend your streak.
                </p>

                <div
                  className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t text-center"
                  style={{ borderColor: theme.surfaceBorder }}
                >
                  <div>
                    <div className="text-[10px] text-slate-400">Target</div>
                    <div className="font-numeric text-xs font-bold text-amber-300">
                      {daily.targetScore.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Today Best</div>
                    <div className="font-numeric text-xs font-bold text-white">
                      {daily.bestScore.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Reward</div>
                    <div className="font-numeric text-xs font-bold text-emerald-300">
                      +{DAILY_TRIAL_REWARD_COINS}c / +{DAILY_TRIAL_REWARD_XP}XP
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-slate-400">Status</span>
                <span className={daily.completed ? 'font-bold text-emerald-400' : 'font-semibold text-amber-300'}>
                  {daily.completed ? 'Mastery Chest Claimed Today' : 'Ready to Challenge'}
                </span>
              </div>

              <button
                type="button"
                data-testid="start-daily-trial"
                onClick={onStartDaily}
                className="w-full min-h-[48px] rounded-xl font-bold text-sm text-slate-950 active:scale-[0.98] transition-transform cursor-pointer"
                style={{ backgroundColor: daily.completed ? theme.accent : '#fbbf24' }}
              >
                {daily.completed ? 'Replay Daily Seed' : 'Launch Daily Trial'}
              </button>
            </div>
          )}

          {activeTab === 'lab' && (
            <>
              <div className="text-[11px] text-slate-400 px-0.5">
                Permanent Endless Mode upgrades. Spend Coins to empower your Alchemist Core.
              </div>

              {UPGRADE_SPECS.map((spec) => {
                const level = profile.upgrades[spec.id] ?? 0;
                const nextCost = getUpgradeNextCost(spec.id, level);
                const maxed = nextCost === null;
                const canAfford = nextCost !== null && profile.coins >= nextCost;

                return (
                  <div
                    key={spec.id}
                    className="rounded-xl border p-3 flex items-center justify-between gap-3"
                    style={{
                      borderColor: maxed ? '#34d399' : theme.surfaceBorder,
                      backgroundColor: 'rgba(255,255,255,0.03)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{spec.name}</span>
                        <span className="text-[10px] font-numeric font-bold text-slate-400 shrink-0">
                          Lv.{level}/{MAX_UPGRADE_LEVEL}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {spec.statLabel(level)}
                        {!maxed && (
                          <span className="text-emerald-300"> · next {spec.nextDeltaLabel}</span>
                        )}
                      </div>

                      {/* 5-pip upgrade bar */}
                      <div className="flex items-center gap-1 mt-2">
                        {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, idx) => (
                          <span
                            key={idx}
                            className="h-1.5 flex-1 rounded-xs"
                            style={{
                              backgroundColor:
                                idx < level ? theme.accent : 'rgba(255,255,255,0.12)',
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {maxed ? (
                      <span className="text-xs font-bold text-emerald-400 shrink-0 px-2">
                        MAX
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onPurchaseUpgrade(spec.id)}
                        className="min-h-[38px] px-3 rounded-lg border text-xs font-bold font-numeric shrink-0 disabled:opacity-40 active:scale-95 transition-transform cursor-pointer"
                        style={{
                          borderColor: canAfford ? '#fbbf24' : 'rgba(255,255,255,0.18)',
                          backgroundColor: canAfford ? 'rgba(251,191,36,0.14)' : 'transparent',
                          color: canAfford ? '#fde047' : '#94a3b8',
                        }}
                      >
                        {nextCost}c
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
