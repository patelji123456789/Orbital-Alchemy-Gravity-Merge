import React from 'react';
import { BOOSTER_COSTS } from '../game/themes';
import { BoosterId, HudSnapshot, ThemeSpec } from '../game/types';

interface BottomDockProps {
  hud: HudSnapshot;
  theme: ThemeSpec;
  onUseBooster: (id: BoosterId) => void;
  onBuyBooster: (id: BoosterId) => void;
  onRefillBoostersAd: () => void;
}

const BOOSTER_META: {
  id: BoosterId;
  name: string;
  keyHint: string;
  effect: string;
  accent: string;
}[] = [
  {
    id: 'black_hole',
    name: 'Black Hole',
    keyHint: '1',
    effect: 'Clear Outer Ring',
    accent: '#c084fc',
  },
  {
    id: 'transmute',
    name: 'Transmute',
    keyHint: '2',
    effect: 'Align 1 Color',
    accent: '#fbbf24',
  },
  {
    id: 'time_freeze',
    name: 'Cryo Freeze',
    keyHint: '3',
    effect: '8s Pause Spawns',
    accent: '#38bdf8',
  },
];

export const BottomDock: React.FC<BottomDockProps> = ({
  hud,
  theme,
  onUseBooster,
  onBuyBooster,
  onRefillBoostersAd,
}) => {
  const wavePct = Math.min(100, Math.round((hud.waveProgress / Math.max(1, hud.waveTarget)) * 100));
  const comboPct = Math.min(100, Math.round(hud.comboRatio * 100));
  const allEmpty =
    hud.boosters.black_hole === 0 &&
    hud.boosters.transmute === 0 &&
    hud.boosters.time_freeze === 0;

  return (
    <section
      className="shrink-0 w-full z-20 px-3 pt-1.5 pb-2 [@media(max-height:460px)]:py-1 border-t select-none"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.surfaceBorder,
      }}
      aria-label="Tactical booster dock"
    >
      <div className="max-w-xl mx-auto flex flex-col gap-1.5 [@media(max-height:460px)]:gap-1">
        {/* Compact Surge & Combo Status Line */}
        <div className="flex items-center justify-between gap-3 text-[11px] text-slate-300">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              className="font-semibold whitespace-nowrap shrink-0"
              style={{ color: hud.isBinarySurge ? '#fbbf24' : '#94a3b8' }}
            >
              {hud.isBinarySurge
                ? `Binary 2× · ${hud.waveProgress}/${hud.waveTarget}`
                : `Surge ${hud.waveProgress}/${hud.waveTarget}`}
            </span>
            <div className="h-1.5 flex-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-transform duration-150 origin-left"
                style={{
                  backgroundColor: hud.isBinarySurge ? '#f59e0b' : theme.accent,
                  transform: `scaleX(${wavePct / 100})`,
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hud.feverRemaining > 0 ? (
              <span
                className="font-numeric font-extrabold text-amber-300 whitespace-nowrap"
                data-testid="fever-indicator"
              >
                FEVER 2× · {hud.feverRemaining.toFixed(1)}s
              </span>
            ) : hud.freezeRemaining > 0 ? (
              <span className="font-numeric font-bold text-sky-300 whitespace-nowrap">
                Cryo {hud.freezeRemaining.toFixed(1)}s
              </span>
            ) : (
              <span
                className="font-numeric font-bold whitespace-nowrap"
                style={{ color: hud.comboMultiplier > 1 ? '#fde047' : '#cbd5e1' }}
              >
                Combo x{hud.comboMultiplier}
              </span>
            )}
            <div className="w-12 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full origin-left"
                style={{
                  backgroundColor:
                    hud.feverRemaining > 0
                      ? '#fde047'
                      : hud.freezeRemaining > 0
                        ? '#38bdf8'
                        : '#facc15',
                  transform: `scaleX(${
                    hud.feverRemaining > 0
                      ? Math.min(1, hud.feverRemaining / 10)
                      : hud.freezeRemaining > 0
                        ? Math.min(1, hud.freezeRemaining / Math.max(1, hud.cryoDuration))
                        : comboPct / 100
                  })`,
                }}
              />
            </div>
          </div>
        </div>

        {/* 3 Tactical Booster Controls */}
        <div className="grid grid-cols-3 gap-2">
          {BOOSTER_META.map((item) => {
            const count = hud.boosters[item.id];
            const cost = BOOSTER_COSTS[item.id];
            const canBuy = hud.coins >= cost;
            const isActiveFreeze = item.id === 'time_freeze' && hud.freezeRemaining > 0;

            const handlePress = (e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.blur();
              if (hud.phase !== 'playing' || isActiveFreeze) return;
              if (count > 0) {
                onUseBooster(item.id);
              } else if (canBuy) {
                onBuyBooster(item.id);
              } else {
                onRefillBoostersAd();
              }
            };

            return (
              <button
                key={item.id}
                type="button"
                tabIndex={-1}
                onClick={handlePress}
                disabled={hud.phase !== 'playing' || isActiveFreeze}
                aria-label={
                  isActiveFreeze
                    ? `${item.name} active (${hud.freezeRemaining.toFixed(0)}s remaining)`
                    : count > 0
                      ? `Use ${item.name} (${count} left)`
                      : canBuy
                        ? `Buy ${item.name} for ${cost} coins`
                        : `Watch ad to refill ${item.name}`
                }
                className="relative min-h-[58px] [@media(max-height:460px)]:min-h-[42px] px-2.5 py-1.5 [@media(max-height:460px)]:py-1 rounded-xl border flex flex-col justify-between gap-1 [@media(max-height:460px)]:gap-0.5 text-left active:scale-[0.97] transition-transform disabled:opacity-60 cursor-pointer"
                style={{
                  backgroundColor: isActiveFreeze
                    ? 'rgba(56, 189, 248, 0.2)'
                    : count > 0
                      ? 'rgba(255, 255, 255, 0.055)'
                      : 'rgba(255, 255, 255, 0.02)',
                  borderColor: isActiveFreeze
                    ? '#38bdf8'
                    : count > 0
                      ? theme.surfaceBorder
                      : 'rgba(255, 255, 255, 0.1)',
                }}
              >
                <div className="w-full flex items-center justify-between gap-1.5">
                  <div
                    className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: `${item.accent}22`,
                      color: item.accent,
                    }}
                  >
                    <BoosterIcon id={item.id} />
                  </div>

                  <span
                    className="font-numeric text-xs font-extrabold whitespace-nowrap shrink-0"
                    style={{
                      color: isActiveFreeze ? '#38bdf8' : count > 0 ? item.accent : '#fbbf24',
                    }}
                  >
                    {isActiveFreeze
                      ? `${hud.freezeRemaining.toFixed(0)}s`
                      : count > 0
                        ? `x${count}`
                        : canBuy
                          ? `${cost}c`
                          : 'Free Ad'}
                  </span>
                </div>

                <div className="min-w-0 leading-tight">
                  <div className="text-[11px] sm:text-xs font-bold text-slate-100 whitespace-nowrap truncate">
                    {item.name}
                  </div>
                  <div className="text-[10px] text-slate-400 whitespace-nowrap truncate [@media(max-height:460px)]:hidden">
                    {isActiveFreeze
                      ? 'Field Active'
                      : count > 0
                        ? item.id === 'time_freeze'
                          ? `${Math.round(hud.cryoDuration)}s Pause Spawns`
                          : item.effect
                        : canBuy
                          ? 'Tap to Buy'
                          : 'Refill +1 All'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {allEmpty && hud.phase === 'playing' && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRefillBoostersAd();
            }}
            className="w-full py-1 text-center text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
          >
            Out of boosters — Watch short reward to refill all 3
          </button>
        )}
      </div>
    </section>
  );
};

function BoosterIcon({ id }: { id: BoosterId }) {
  if (id === 'black_hole') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        <path d="M12 3a9 9 0 0 1 8.5 6" strokeLinecap="round" />
        <path d="M12 21a9 9 0 0 1-8.5-6" strokeLinecap="round" />
        <path d="M21 12a9 9 0 0 1-6 8.5" strokeLinecap="round" />
        <path d="M3 12a9 9 0 0 1 6-8.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'transmute') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <polygon points="12 3 21 19 3 19" />
        <circle cx="12" cy="14" r="2.2" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="12" y1="3" x2="12" y2="21" />
      <line x1="4.2" y1="7.5" x2="19.8" y2="16.5" />
      <line x1="19.8" y1="7.5" x2="4.2" y2="16.5" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}
