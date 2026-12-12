import React, { useState } from 'react';
import { downloadOrShareScoreCard } from '../game/cardGenerator';
import { AlchemistRankProgress, RunCompletionSummary } from '../game/progression';
import { THEME_LIST } from '../game/themes';
import {
  GameSettings,
  HudSnapshot,
  RewardedPlacement,
  SpinSensitivity,
  ThemeId,
  ThemeSpec,
} from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  theme: ThemeSpec;
  onResume: () => void;
  onRestart: () => void;
  onOpenThemes: () => void;
  onOpenSettings: () => void;
  onOpenPrivacy: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  theme,
  onResume,
  onRestart,
  onOpenThemes,
  onOpenSettings,
  onOpenPrivacy,
  onReturnTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div
        className="w-full max-w-sm rounded-2xl border p-6 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        }}
      >
        <h2 id="pause-title" className="font-display text-2xl font-extrabold text-white text-center">
          Paused
        </h2>

        <div className="grid grid-cols-3 gap-2 my-5 text-center border-y py-3.5" style={{ borderColor: theme.surfaceBorder }}>
          <div>
            <div className="text-[11px] text-slate-400">Score</div>
            <div className="font-numeric text-base font-bold text-white">{hud.score.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Wave</div>
            <div className="font-numeric text-base font-bold" style={{ color: theme.accent }}>{hud.wave}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Max Chain</div>
            <div className="font-numeric text-base font-bold text-amber-300">x{hud.maxChain}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] rounded-xl font-bold text-slate-950 active:scale-[0.98] transition-transform cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            Resume
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] rounded-xl border text-xs font-semibold text-slate-100 hover:text-white active:scale-[0.98] transition-transform cursor-pointer"
              style={{ borderColor: theme.surfaceBorder, backgroundColor: 'rgba(255,255,255,0.04)' }}
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onOpenThemes}
              className="min-h-[44px] rounded-xl border text-xs font-semibold text-slate-100 hover:text-white active:scale-[0.98] transition-transform cursor-pointer"
              style={{ borderColor: theme.surfaceBorder, backgroundColor: 'rgba(255,255,255,0.04)' }}
            >
              Themes
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[44px] rounded-xl border text-xs font-semibold text-slate-100 hover:text-white active:scale-[0.98] transition-transform cursor-pointer"
              style={{ borderColor: theme.surfaceBorder, backgroundColor: 'rgba(255,255,255,0.04)' }}
            >
              Settings
            </button>
          </div>

          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full min-h-[42px] rounded-xl text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            Title Screen
          </button>

          <button
            type="button"
            onClick={onOpenPrivacy}
            className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-4 pt-1 cursor-pointer"
          >
            Privacy Policy
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  hud: HudSnapshot;
  theme: ThemeSpec;
  rank: AlchemistRankProgress;
  runSummary: RunCompletionSummary | null;
  claimableQuests: number;
  onRestart: () => void;
  onSecondChance: () => void;
  onDoubleCoins: () => void;
  onOpenQuests: () => void;
  onReturnTitle: () => void;
  onOpenPrivacy: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  theme,
  rank,
  runSummary,
  claimableQuests,
  onRestart,
  onSecondChance,
  onDoubleCoins,
  onOpenQuests,
  onReturnTitle,
  onOpenPrivacy,
}) => {
  const [cardStatus, setCardStatus] = useState<string | null>(null);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);

  const handleSaveCard = async () => {
    const result = await downloadOrShareScoreCard(hud, theme);
    if (result.dataUrl) {
      setCardPreviewUrl(result.dataUrl);
      setCardStatus(result.method === 'shared' ? 'Shared 720x1080 card' : 'Saved 720x1080 PNG card');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div
        className="w-full max-w-sm max-h-[92dvh] overflow-y-auto touch-pan-y rounded-2xl border p-5 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        }}
      >
        <div className="text-center">
          <div className="text-xs font-semibold text-rose-400">
            {hud.isNewBest ? 'New All-Time Best' : 'Event Horizon Breached'}
          </div>
          <h2 id="gameover-title" className="font-display text-2xl font-extrabold text-white mt-0.5">
            Game Over
          </h2>
          <div className="font-numeric text-4xl font-extrabold text-white mt-2">
            {hud.score.toLocaleString()}
          </div>
        </div>

        {/* Mastery Metrics */}
        <div
          className="grid grid-cols-3 gap-2 my-3.5 text-center border-y py-3"
          style={{ borderColor: theme.surfaceBorder }}
        >
          <div>
            <div className="text-[11px] text-slate-400">
              {hud.mode === 'daily' ? 'Daily Goal' : 'Best'}
            </div>
            <div className="font-numeric text-sm font-bold text-amber-300">
              {hud.mode === 'daily'
                ? hud.dailyTargetScore.toLocaleString()
                : hud.bestScore.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Wave</div>
            <div className="font-numeric text-sm font-bold" style={{ color: theme.accent }}>
              {hud.wave}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Max Chain</div>
            <div className="font-numeric text-sm font-bold text-white">x{hud.maxChain}</div>
          </div>
        </div>

        {/* Mastery XP & Daily Trial Summary Strip */}
        {runSummary && (
          <div
            className="rounded-xl border px-3 py-2.5 mb-3.5 space-y-1.5"
            style={{
              borderColor: runSummary.rankedUp || runSummary.dailyJustCompleted
                ? '#fbbf24'
                : theme.surfaceBorder,
              backgroundColor: 'rgba(255,255,255,0.03)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold" style={{ color: rank.accent }}>
                Lv.{rank.level} {rank.title}
                {runSummary.rankedUp ? ' · RANK UP!' : ''}
              </span>
              <span className="font-numeric font-bold text-emerald-300">
                +{runSummary.xpEarned} XP
              </span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-sm"
                style={{
                  width: `${Math.round(rank.progressRatio * 100)}%`,
                  backgroundColor: rank.accent,
                }}
              />
            </div>
            {runSummary.dailyJustCompleted && (
              <div className="text-[11px] font-bold text-amber-300 pt-0.5">
                Daily Mastery Chest: +{runSummary.dailyBonusCoins} Coins · {runSummary.dailyStreak}d Streak!
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {claimableQuests > 0 && (
            <button
              type="button"
              onClick={onOpenQuests}
              className="w-full min-h-[42px] px-4 rounded-xl border border-emerald-400/50 bg-emerald-400/15 text-emerald-200 font-bold text-xs hover:bg-emerald-400/20 active:scale-[0.98] transition-transform cursor-pointer"
            >
              Claim {claimableQuests} Completed Daily Quest{claimableQuests > 1 ? 's' : ''}
            </button>
          )}

          {/* Rewarded Ad Hook: Second Chance */}
          {!hud.secondChanceUsed && (
            <button
              type="button"
              onClick={onSecondChance}
              className="w-full min-h-[46px] px-4 rounded-xl border border-amber-400/50 bg-amber-400/15 text-amber-200 font-bold text-sm hover:bg-amber-400/20 active:scale-[0.98] transition-transform cursor-pointer"
            >
              Second Chance — Clear Outer Ring (Ad)
            </button>
          )}

          {/* Rewarded Ad Hook: Double Coins */}
          {hud.runCoins > 0 && !hud.doubleCoinsClaimed && (
            <button
              type="button"
              onClick={onDoubleCoins}
              className="w-full min-h-[42px] px-4 rounded-xl border text-xs font-bold text-amber-300 hover:text-amber-200 active:scale-[0.98] transition-transform cursor-pointer"
              style={{
                borderColor: theme.surfaceBorder,
                backgroundColor: 'rgba(255,255,255,0.04)',
              }}
            >
              Double Run Coins (+{hud.runCoins} Coins · Ad)
            </button>
          )}

          {/* Primary Play Again CTA */}
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="w-full min-h-[48px] rounded-xl font-bold text-base text-slate-950 active:scale-[0.98] transition-transform cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            Try Again
          </button>

          {/* 720x1080 High-Score Card Download / Share */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSaveCard}
              className="min-h-[42px] px-3 rounded-xl border text-xs font-bold text-slate-100 hover:text-white active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer"
              style={{
                borderColor: theme.surfaceBorder,
                backgroundColor: 'rgba(255,255,255,0.05)',
              }}
            >
              Share Score Card
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="min-h-[42px] px-3 rounded-xl border text-xs font-semibold text-slate-300 hover:text-white active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer"
              style={{
                borderColor: theme.surfaceBorder,
                backgroundColor: 'rgba(255,255,255,0.02)',
              }}
            >
              Title Screen
            </button>
          </div>

          {cardStatus && (
            <div className="flex items-center justify-between gap-2 pt-1 text-xs text-emerald-300">
              <span>{cardStatus}</span>
              {cardPreviewUrl && (
                <a
                  href={cardPreviewUrl}
                  download={`orbital-alchemy-score-${hud.score}.png`}
                  className="underline text-slate-200 hover:text-white"
                >
                  Download PNG
                </a>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPrivacy}
            className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-4 pt-1 cursor-pointer"
          >
            Privacy Policy
          </button>
        </div>
      </div>
    </div>
  );
};

interface ThemesModalProps {
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
  coins: number;
  currentThemeSpec: ThemeSpec;
  onSelectTheme: (id: ThemeId) => void;
  onUnlockTheme: (id: ThemeId) => void;
  onClose: () => void;
}

export const ThemesModal: React.FC<ThemesModalProps> = ({
  activeTheme,
  unlockedThemes,
  coins,
  currentThemeSpec,
  onSelectTheme,
  onUnlockTheme,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="themes-title"
    >
      <div
        className="w-full max-w-sm max-h-[90dvh] overflow-y-auto touch-pan-y rounded-2xl border p-5 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: currentThemeSpec.surface,
          borderColor: currentThemeSpec.surfaceBorder,
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="themes-title" className="font-display text-xl font-extrabold text-white">
              Arena Themes
            </h2>
            <p className="text-xs text-slate-400 font-numeric">
              Balance: {coins.toLocaleString()} Coins
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close themes"
            className="min-w-[40px] min-h-[40px] rounded-lg border text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            style={{ borderColor: currentThemeSpec.surfaceBorder }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {THEME_LIST.map((t) => {
            const unlocked = unlockedThemes.includes(t.id);
            const equipped = activeTheme === t.id;
            const canAfford = coins >= t.cost;

            return (
              <div
                key={t.id}
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: equipped ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)',
                  borderColor: equipped ? t.accent : currentThemeSpec.surfaceBorder,
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* Live swatch preview */}
                  <div
                    className="w-10 h-10 rounded-full shrink-0 border-2 flex items-center justify-center"
                    style={{
                      background: `radial-gradient(circle at 35% 35%, ${t.coreInner}, ${t.coreMid} 55%, ${t.bgOuter})`,
                      borderColor: t.accent,
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{t.name}</div>
                    <div className="text-[11px] text-slate-400 truncate">{t.tagline}</div>
                  </div>
                </div>

                {equipped ? (
                  <span className="text-xs font-bold shrink-0 px-2" style={{ color: t.accent }}>
                    Active
                  </span>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectTheme(t.id)}
                    className="min-h-[38px] px-3.5 rounded-lg text-xs font-bold text-slate-950 shrink-0 cursor-pointer"
                    style={{ backgroundColor: t.accent }}
                  >
                    Equip
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onUnlockTheme(t.id)}
                    className="min-h-[38px] px-3 rounded-lg border text-xs font-bold shrink-0 disabled:opacity-45 cursor-pointer"
                    style={{
                      borderColor: canAfford ? '#fbbf24' : 'rgba(255,255,255,0.18)',
                      color: canAfford ? '#fde047' : '#94a3b8',
                    }}
                  >
                    {t.cost} Coins
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PrivacyModalProps {
  theme: ThemeSpec;
  onClose: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ theme, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-title"
    >
      <div
        className="w-full max-w-md max-h-[85dvh] overflow-y-auto touch-pan-y rounded-2xl border p-5 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        }}
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <h2 id="privacy-title" className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight">
              Privacy Policy — Orbital Alchemy: Gravity Merge
            </h2>
            <p className="text-[11px] text-slate-400 mt-1">
              Effective Date: December 2026 &middot; Package:{' '}
              <code className="text-slate-200">com.housezee.orbitalalchemy</code> &middot; Contact:{' '}
              <a
                href="mailto:support@housezee.com"
                className="font-semibold underline"
                style={{ color: theme.accent }}
              >
                support@housezee.com
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy policy"
            className="min-w-[40px] min-h-[40px] rounded-lg border text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            style={{ borderColor: theme.surfaceBorder }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div
          className="space-y-3 text-xs sm:text-[13px] text-slate-300 leading-relaxed pt-3 border-t"
          style={{ borderColor: theme.surfaceBorder }}
        >
          <section>
            <h3 className="text-xs sm:text-sm font-bold text-white mb-1">
              1. Local Game Data Storage
            </h3>
            <p>
              <strong className="text-white">Orbital Alchemy: Gravity Merge</strong> stores your
              gameplay progress—including your All-Time Best scores, Gold Coins balance, tactical
              booster inventory (Black Hole Bomb, Color Transmute, Cryo Field), unlocked arena
              themes, and audio/haptic preferences—locally on your device using browser{' '}
              <code className="text-slate-200">localStorage</code>. We do not require account
              registration or upload your personal gameplay profile to external servers. Clearing
              your app data or device storage resets your saved progress.
            </p>
          </section>

          <section>
            <h3 className="text-xs sm:text-sm font-bold text-white mb-1">
              2. Advertising &amp; Google AdMob
            </h3>
            <p>
              To keep Orbital Alchemy: Gravity Merge free to play, the Android application
              integrates <strong className="text-white">Google AdMob</strong> to serve optional
              Rewarded Ads (such as Supernova Pulse second chances, booster refills, and 2&times;
              Run Coins) and periodic Interstitial Ads. Google AdMob may collect and process your
              device&apos;s Advertising ID, IP address, coarse location, app interaction events, and
              diagnostic telemetry to deliver, personalize, and measure ads in accordance with
              Google&apos;s Privacy Policy:{' '}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline inline-block break-words"
                style={{ color: theme.accent }}
              >
                policies.google.com/privacy
              </a>
              . You can opt out of personalized advertising anytime in your Android device Settings
              under Google &gt; Ads.
            </p>
          </section>

          <section>
            <h3 className="text-xs sm:text-sm font-bold text-white mb-1">
              3. Device Permissions (Haptics &amp; Share)
            </h3>
            <p>
              The app uses optional device vibration (<code className="text-slate-200">navigator.vibrate</code>)
              for tactile magnetic core feedback and the native Android Share sheet (
              <code className="text-slate-200">navigator.share</code>) only when you explicitly tap
              &ldquo;Share High Score&rdquo; to export your locally rendered PNG score card to apps
              such as WhatsApp, Instagram, or Telegram. No photos, contacts, microphone, or camera
              data are ever accessed.
            </p>
          </section>

          <section>
            <h3 className="text-xs sm:text-sm font-bold text-white mb-1">
              4. Children&apos;s Privacy
            </h3>
            <p>
              Orbital Alchemy: Gravity Merge is intended for a general audience (ages 13 and older)
              and does not knowingly collect personally identifiable information from children under
              13 (or the applicable digital consent age in your jurisdiction). If you believe a
              child has provided personal information via support correspondence, please contact us
              and we will promptly delete it.
            </p>
          </section>

          <section>
            <h3 className="text-xs sm:text-sm font-bold text-white mb-1">
              5. Changes &amp; Contact Us
            </h3>
            <p>
              We may update this Privacy Policy periodically to reflect app improvements or store
              compliance requirements. For any privacy inquiries, data deletion questions, or
              support requests, email us at{' '}
              <a
                href="mailto:support@housezee.com"
                className="font-semibold underline"
                style={{ color: theme.accent }}
              >
                support@housezee.com
              </a>
              .
            </p>
          </section>

          <div
            className="pt-2 border-t flex items-center justify-between text-[11px] text-slate-400"
            style={{ borderColor: theme.surfaceBorder }}
          >
            <span>Standalone Web Version</span>
            <a
              href="/privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
              style={{ color: theme.accent }}
            >
              Open /privacy.html
            </a>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] rounded-xl font-bold text-slate-950 cursor-pointer"
          style={{ backgroundColor: theme.accent }}
        >
          Close
        </button>
      </div>
    </div>
  );
};

interface AdOverlayProps {
  kind: 'rewarded' | 'interstitial';
  placement?: RewardedPlacement;
  theme: ThemeSpec;
  onComplete: (rewarded: boolean) => void;
}

export const AdSimulationModal: React.FC<AdOverlayProps> = ({
  kind,
  placement,
  theme,
  onComplete,
}) => {
  const placementTitle =
    placement === 'second_chance'
      ? 'Second Chance Reward'
      : placement === 'refill_boosters'
        ? 'Booster Refill Reward'
        : placement === 'double_coins'
          ? 'Double Coins Reward'
          : 'Interstitial Break';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-modal-title"
    >
      <div
        className="w-full max-w-xs rounded-2xl border p-5 text-center shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        }}
      >
        <div className="text-[11px] font-semibold text-amber-300">
          {kind === 'rewarded' ? 'Rewarded Ad Bridge' : 'Ad Bridge'}
        </div>
        <h3 id="ad-modal-title" className="font-display text-lg font-extrabold text-white mt-1">
          {placementTitle}
        </h3>
        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
          Connected via <code className="text-slate-200">window.GameBridge</code>. Claim your
          reward to continue immediately.
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onComplete(true)}
            className="w-full min-h-[44px] rounded-xl font-bold text-sm text-slate-950 cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            {kind === 'rewarded' ? 'Claim Reward' : 'Continue'}
          </button>
          {kind === 'rewarded' && (
            <button
              type="button"
              onClick={() => onComplete(false)}
              className="w-full min-h-[38px] text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  muted: boolean;
  settings: GameSettings;
  theme: ThemeSpec;
  onToggleMute: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onReplayGuide: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  muted,
  settings,
  theme,
  onToggleMute,
  onUpdateSettings,
  onReplayGuide,
  onClose,
}) => {
  const toggleRows: {
    id: string;
    label: string;
    desc: string;
    checked: boolean;
    onToggle: () => void;
  }[] = [
    {
      id: 'setting-sound',
      label: 'Sound Effects',
      desc: 'Harmonic merge synth & core audio',
      checked: !muted,
      onToggle: onToggleMute,
    },
    {
      id: 'setting-haptics',
      label: 'Haptic Feedback',
      desc: 'Tactile vibration & snap detent ticks',
      checked: settings.hapticsEnabled,
      onToggle: () => onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled }),
    },
    {
      id: 'setting-colorblind',
      label: 'High-Contrast Symbols',
      desc: 'Dark medallions & bold elemental glyphs',
      checked: settings.colorblindMode,
      onToggle: () => onUpdateSettings({ colorblindMode: !settings.colorblindMode }),
    },
    {
      id: 'setting-motion',
      label: 'Reduced Motion',
      desc: 'Disables camera shake & screen flashes',
      checked: settings.reducedMotion,
      onToggle: () => onUpdateSettings({ reducedMotion: !settings.reducedMotion }),
    },
  ];

  const sensitivities: { id: SpinSensitivity; label: string }[] = [
    { id: 'low', label: 'Low' },
    { id: 'normal', label: 'Normal' },
    { id: 'high', label: 'High' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="w-full max-w-sm max-h-[90dvh] overflow-y-auto touch-pan-y rounded-2xl border p-5 shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="settings-title" className="font-display text-xl font-extrabold text-white">
              Controls &amp; Feel
            </h2>
            <p className="text-xs text-slate-400">Saved locally on this device</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[40px] min-h-[40px] rounded-lg border text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            style={{ borderColor: theme.surfaceBorder }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="space-y-2.5">
          {toggleRows.map((row) => (
            <button
              key={row.id}
              type="button"
              role="switch"
              aria-checked={row.checked}
              data-testid={row.id}
              onClick={row.onToggle}
              className="w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform cursor-pointer"
              style={{
                backgroundColor: 'rgba(255,255,255,0.03)',
                borderColor: theme.surfaceBorder,
              }}
            >
              <div className="min-w-0">
                <div className="text-sm font-bold text-white leading-tight">{row.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{row.desc}</div>
              </div>
              <div
                className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center"
                style={{
                  backgroundColor: row.checked ? theme.accent : 'rgba(255,255,255,0.16)',
                  justifyContent: row.checked ? 'flex-end' : 'flex-start',
                }}
                aria-hidden="true"
              >
                <span className="w-5 h-5 rounded-full bg-slate-950 shadow-sm" />
              </div>
            </button>
          ))}

          {/* Spin Sensitivity Selector */}
          <div
            className="p-3 rounded-xl border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.03)',
              borderColor: theme.surfaceBorder,
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold text-white">Thumb Spin Sensitivity</span>
              <span className="text-[11px] font-numeric text-slate-400 uppercase">
                {settings.spinSensitivity}
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
              style={{
                borderColor: theme.surfaceBorder,
                backgroundColor: 'rgba(0,0,0,0.25)',
              }}
            >
              {sensitivities.map((opt) => {
                const selected = settings.spinSensitivity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`sensitivity-${opt.id}`}
                    onClick={() => onUpdateSettings({ spinSensitivity: opt.id })}
                    className="min-h-[34px] rounded-md text-xs font-bold transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected ? theme.accent : 'transparent',
                      color: selected ? '#020617' : '#cbd5e1',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onReplayGuide}
            className="w-full min-h-[42px] rounded-xl border text-xs font-bold text-slate-200 hover:text-white active:scale-[0.98] transition-transform cursor-pointer"
            style={{
              borderColor: theme.surfaceBorder,
              backgroundColor: 'rgba(255,255,255,0.04)',
            }}
          >
            Replay Interactive Touch Guide
          </button>
        </div>
      </div>
    </div>
  );
};
