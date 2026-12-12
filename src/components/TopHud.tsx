import React from 'react';
import { HudSnapshot, ThemeSpec } from '../game/types';

interface TopHudProps {
  hud: HudSnapshot;
  theme: ThemeSpec;
  muted: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  hud,
  theme,
  muted,
  onTogglePause,
  onToggleMute,
}) => {
  return (
    <header
      className="shrink-0 w-full z-20 px-3 py-1.5 [@media(max-height:460px)]:py-1 border-b select-none"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.surfaceBorder,
      }}
      aria-label="Game status bar"
    >
      <div className="max-w-xl mx-auto flex items-center justify-between gap-2">
        {/* Left: Score & All-Time Best */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Score
            </span>
            <span
              className="font-numeric text-xl sm:text-2xl font-extrabold text-white leading-tight hud-text-stroke"
              data-testid="hud-score"
            >
              {hud.score.toLocaleString()}
            </span>
          </div>

          <div
            className="h-7 w-px shrink-0"
            style={{ backgroundColor: theme.surfaceBorder }}
            aria-hidden="true"
          />

          <div className="flex flex-col leading-none">
            {hud.mode === 'daily' ? (
              <>
                <span className="text-[10px] font-semibold tracking-wider text-amber-300/90 uppercase">
                  Daily Goal
                </span>
                <span
                  className={`font-numeric text-sm sm:text-base font-bold leading-tight ${
                    hud.score >= hud.dailyTargetScore ? 'text-emerald-300' : 'text-amber-200'
                  }`}
                  data-testid="hud-daily-goal"
                >
                  {hud.score >= hud.dailyTargetScore
                    ? 'Cleared ✓'
                    : hud.dailyTargetScore.toLocaleString()}
                </span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-amber-300/90 uppercase">
                  <svg
                    viewBox="0 0 20 20"
                    className="w-3 h-3 shrink-0"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M2.5 14.5h15l1-8-4.5 3.2L10 4 6 9.7 1.5 6.5l1 8zm1 2h13v-1.2h-13v1.2z" />
                  </svg>
                  Best
                </span>
                <span
                  className="font-numeric text-sm sm:text-base font-bold text-amber-200 leading-tight"
                  data-testid="hud-best"
                >
                  {hud.bestScore.toLocaleString()}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Wave & Coins */}
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <div className="flex flex-col items-center leading-none">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Wave
            </span>
            <span
              className="font-numeric text-base sm:text-lg font-extrabold leading-tight"
              style={{ color: theme.accent }}
              data-testid="hud-wave"
            >
              {hud.wave}
            </span>
          </div>

          <div className="flex flex-col items-end leading-none">
            <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              <svg
                viewBox="0 0 20 20"
                className="w-3 h-3 text-amber-400 shrink-0"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="8" fill="#f59e0b" stroke="#78350f" strokeWidth="1.5" />
                <circle cx="10" cy="10" r="4.5" fill="none" stroke="#fef3c7" strokeWidth="1.4" />
              </svg>
              Coins
            </span>
            <span
              className="font-numeric text-sm sm:text-base font-bold text-amber-300 leading-tight"
              data-testid="hud-coins"
            >
              {hud.coins.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Right: Utility Controls (Mute & Pause) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border text-slate-200 hover:text-white active:scale-95 transition-transform cursor-pointer"
            style={{
              backgroundColor: 'rgba(255,255,255,0.04)',
              borderColor: theme.surfaceBorder,
            }}
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H3v6h3l5 4V5z" />
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H3v6h3l5 4V5z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.8 5.5a9.5 9.5 0 0 1 0 13" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label={hud.phase === 'paused' ? 'Resume game' : 'Pause game'}
            title="Pause (P)"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border text-slate-200 hover:text-white active:scale-95 transition-transform cursor-pointer"
            style={{
              backgroundColor: 'rgba(255,255,255,0.06)',
              borderColor: theme.surfaceBorder,
            }}
          >
            {hud.phase === 'paused' ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <path d="M7 5.5v13l11-6.5-11-6.5z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
