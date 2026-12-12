import React from 'react';
import { ThemeSpec } from '../game/types';

interface TitleOverlayProps {
  bestScore: number;
  coins: number;
  rankLevel: number;
  rankTitle: string;
  rankAccent: string;
  dailyCompleted: boolean;
  dailyStreak: number;
  claimableQuests: number;
  theme: ThemeSpec;
  muted: boolean;
  onStart: () => void;
  onStartDaily: () => void;
  onOpenHub: () => void;
  onOpenThemes: () => void;
  onOpenSettings: () => void;
  onOpenPrivacy: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  coins,
  rankLevel,
  rankTitle,
  rankAccent,
  dailyCompleted,
  dailyStreak,
  claimableQuests,
  theme,
  muted,
  onStart,
  onStartDaily,
  onOpenHub,
  onOpenThemes,
  onOpenSettings,
  onOpenPrivacy,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-between items-center px-4 py-3.5 sm:py-5 pointer-events-none select-none">
      {/* Top quiet utility bar on title */}
      <div className="w-full max-w-2xl flex items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-2 sm:gap-3 text-xs text-slate-300 font-medium min-w-0 truncate">
          <span className="font-bold whitespace-nowrap" style={{ color: rankAccent }}>
            Lv.{rankLevel} {rankTitle}
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          {bestScore > 0 && (
            <>
              <span className="font-numeric text-amber-300 font-bold whitespace-nowrap">
                Best {bestScore.toLocaleString()}
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
            </>
          )}
          <span className="font-numeric text-slate-200 font-semibold whitespace-nowrap">
            {coins.toLocaleString()} Coins
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="title-settings-btn"
            onClick={onOpenSettings}
            aria-label="Open controls and settings"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border text-slate-200 hover:text-white active:scale-95 transition-transform shrink-0 cursor-pointer"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.surfaceBorder,
            }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border text-slate-200 hover:text-white active:scale-95 transition-transform shrink-0 cursor-pointer"
            style={{
              backgroundColor: theme.surface,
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
        </div>
      </div>

      {/* Upper-center bespoke SVG Title Emblem with clear separation above centerpiece */}
      <div className="flex flex-col items-center text-center -mt-1">
        <svg
          viewBox="0 0 380 96"
          className="w-[285px] sm:w-[340px] h-auto drop-shadow-[0_4px_16px_rgba(0,0,0,0.7)]"
          role="img"
          aria-label="Orbital Alchemy: Gravity Merge"
        >
          <path
            d="M 56 18 Q 190 2 324 18"
            fill="none"
            stroke={theme.accent}
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />
          <circle cx="190" cy="10" r="3" fill={theme.accent} />
          <circle cx="56" cy="18" r="2" fill={theme.accent} fillOpacity="0.7" />
          <circle cx="324" cy="18" r="2" fill={theme.accent} fillOpacity="0.7" />

          <text
            x="190"
            y="52"
            textAnchor="middle"
            fill="#f8fafc"
            stroke="rgba(5, 8, 18, 0.85)"
            strokeWidth="5"
            paintOrder="stroke fill"
            fontFamily="Avenir Next, Segoe UI, system-ui, sans-serif"
            fontWeight="800"
            fontSize="34"
            letterSpacing="3.2"
          >
            ORBITAL ALCHEMY
          </text>

          <text
            x="190"
            y="78"
            textAnchor="middle"
            fill={theme.accent}
            stroke="rgba(5, 8, 18, 0.85)"
            strokeWidth="3.5"
            paintOrder="stroke fill"
            fontFamily="Avenir Next, Segoe UI, system-ui, sans-serif"
            fontWeight="700"
            fontSize="14"
            letterSpacing="6"
          >
            GRAVITY MERGE
          </text>

          <line
            x1="112"
            y1="90"
            x2="268"
            y2="90"
            stroke={theme.accent}
            strokeWidth="1"
            strokeOpacity="0.4"
          />
        </svg>
      </div>

      {/* Center Negative Space reveals the live orbiting Alchemist Core */}
      <div className="flex-1 min-h-[150px]" aria-hidden="true" />

      {/* Bottom Action Cluster (Play + Daily, Quests & Lab + Themes, Hint, Privacy) */}
      <div className="w-full max-w-md flex flex-col items-center gap-2 pointer-events-auto">
        <div className="w-full max-w-xs flex items-center gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl font-display text-base font-extrabold tracking-wide text-slate-950 shadow-lg active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: theme.accent,
            }}
          >
            Play
          </button>

          <button
            type="button"
            data-testid="title-daily-btn"
            onClick={onStartDaily}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl border text-sm font-bold active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer flex items-center gap-1.5"
            style={{
              backgroundColor: theme.surface,
              borderColor: dailyCompleted ? '#34d399' : '#f59e0b',
              color: dailyCompleted ? '#6ee7b7' : '#fde047',
            }}
          >
            <span>Daily</span>
            {dailyCompleted ? (
              <span className="text-xs font-numeric">✓</span>
            ) : dailyStreak > 0 ? (
              <span className="text-xs font-numeric text-amber-300">{dailyStreak}d</span>
            ) : null}
          </button>
        </div>

        <div className="w-full max-w-xs grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="title-hub-btn"
            onClick={onOpenHub}
            className="min-h-[42px] px-3 rounded-xl border text-xs font-bold text-slate-100 hover:text-white active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: theme.surface,
              borderColor: claimableQuests > 0 ? '#fbbf24' : theme.surfaceBorder,
            }}
          >
            <span>Quests &amp; Lab</span>
            {claimableQuests > 0 && (
              <span className="font-numeric text-amber-300 font-extrabold">
                ({claimableQuests})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenThemes}
            className="min-h-[42px] px-3 rounded-xl border text-xs font-bold text-slate-100 hover:text-white active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.surfaceBorder,
            }}
          >
            Themes
          </button>
        </div>

        {/* Single flat borderless control hint line */}
        <p className="text-[11px] sm:text-xs text-slate-300/90 text-center whitespace-nowrap pt-0.5">
          Drag to spin · Hold core to repel · Tap Star to clear
        </p>

        {/* Quiet Privacy Policy footer link */}
        <button
          type="button"
          onClick={onOpenPrivacy}
          className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-4 py-0.5 cursor-pointer"
        >
          Privacy Policy
        </button>
      </div>
    </div>
  );
};
