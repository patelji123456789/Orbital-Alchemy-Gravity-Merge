import {
  clampUpgradeLevel,
  createDefaultDailyChallenge,
  DAILY_TRIAL_TARGET_SCORE,
  DEFAULT_SETTINGS,
  DEFAULT_UPGRADES,
  ensureDailyRotation,
  generateDailyQuests,
  getLocalDateKey,
} from './progression';
import {
  CoreUpgrades,
  DailyChallengeState,
  DailyQuest,
  GameBridgeAPI,
  GameBridgeResult,
  GameSettings,
  PersistedProfile,
  RewardedPlacement,
  SpinSensitivity,
  ThemeId,
} from './types';

const STORAGE_KEY = 'orbital_alchemy_profile_v1';

function createFreshProfile(todayKey: string = getLocalDateKey()): PersistedProfile {
  return {
    bestScore: 0,
    coins: 60,
    xp: 0,
    activeTheme: 'cosmic_nebula',
    unlockedThemes: ['cosmic_nebula'],
    muted: false,
    settings: { ...DEFAULT_SETTINGS },
    onboardingDone: false,
    upgrades: { ...DEFAULT_UPGRADES },
    dailyQuestDate: todayKey,
    dailyQuests: generateDailyQuests(todayKey),
    dailyChallenge: createDefaultDailyChallenge(todayKey),
  };
}

function sanitizeSettings(raw: unknown): GameSettings {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<GameSettings>;
  const sens: SpinSensitivity =
    obj.spinSensitivity === 'low' || obj.spinSensitivity === 'high' ? obj.spinSensitivity : 'normal';
  return {
    hapticsEnabled: obj.hapticsEnabled !== undefined ? Boolean(obj.hapticsEnabled) : true,
    colorblindMode: Boolean(obj.colorblindMode),
    reducedMotion: Boolean(obj.reducedMotion),
    spinSensitivity: sens,
  };
}

const VALID_THEMES: Set<string> = new Set([
  'cosmic_nebula',
  'solar_forge',
  'cyber_matrix',
  'royal_obsidian',
]);

function sanitizeUpgrades(raw: unknown): CoreUpgrades {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<CoreUpgrades>;
  return {
    repel_capacitor: clampUpgradeLevel(obj.repel_capacitor),
    combo_resonator: clampUpgradeLevel(obj.combo_resonator),
    cryo_amplifier: clampUpgradeLevel(obj.cryo_amplifier),
    coin_magnet: clampUpgradeLevel(obj.coin_magnet),
  };
}

function sanitizeQuests(raw: unknown, todayKey: string): DailyQuest[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return generateDailyQuests(todayKey);
  }
  const valid = raw.filter(
    (q): q is DailyQuest =>
      Boolean(q) &&
      typeof q === 'object' &&
      typeof (q as DailyQuest).id === 'string' &&
      typeof (q as DailyQuest).title === 'string' &&
      typeof (q as DailyQuest).target === 'number' &&
      (q as DailyQuest).target > 0
  );
  if (valid.length === 0) {
    return generateDailyQuests(todayKey);
  }
  return valid.map((q) => ({
    ...q,
    progress: Math.max(0, Math.min(q.target, Math.floor(Number(q.progress) || 0))),
    claimed: Boolean(q.claimed),
  }));
}

function sanitizeDailyChallenge(raw: unknown, todayKey: string): DailyChallengeState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultDailyChallenge(todayKey);
  }
  const dc = raw as Partial<DailyChallengeState>;
  return {
    dateKey: typeof dc.dateKey === 'string' && dc.dateKey.length >= 8 ? dc.dateKey : todayKey,
    targetScore:
      typeof dc.targetScore === 'number' && dc.targetScore > 0
        ? Math.floor(dc.targetScore)
        : DAILY_TRIAL_TARGET_SCORE,
    bestScore:
      typeof dc.bestScore === 'number' && Number.isFinite(dc.bestScore) && dc.bestScore >= 0
        ? Math.floor(dc.bestScore)
        : 0,
    attempts:
      typeof dc.attempts === 'number' && Number.isFinite(dc.attempts) && dc.attempts >= 0
        ? Math.floor(dc.attempts)
        : 0,
    completed: Boolean(dc.completed),
    streak:
      typeof dc.streak === 'number' && Number.isFinite(dc.streak) && dc.streak >= 0
        ? Math.floor(dc.streak)
        : 0,
    lastCompletedDate: typeof dc.lastCompletedDate === 'string' ? dc.lastCompletedDate : null,
  };
}

export function loadProfile(todayKey: string = getLocalDateKey()): PersistedProfile {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createFreshProfile(todayKey);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createFreshProfile(todayKey);
    }
    const parsed = JSON.parse(raw) as Partial<PersistedProfile>;
    const unlocked: ThemeId[] = Array.isArray(parsed.unlockedThemes)
      ? parsed.unlockedThemes.filter((t): t is ThemeId => typeof t === 'string' && VALID_THEMES.has(t))
      : ['cosmic_nebula'];
    if (!unlocked.includes('cosmic_nebula')) {
      unlocked.unshift('cosmic_nebula');
    }
    const activeTheme: ThemeId =
      typeof parsed.activeTheme === 'string' && unlocked.includes(parsed.activeTheme as ThemeId)
        ? (parsed.activeTheme as ThemeId)
        : 'cosmic_nebula';

    const hydrated: PersistedProfile = {
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) && parsed.bestScore >= 0
          ? Math.floor(parsed.bestScore)
          : 0,
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
          ? Math.floor(parsed.coins)
          : 60,
      xp:
        typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) && parsed.xp >= 0
          ? Math.floor(parsed.xp)
          : 0,
      activeTheme,
      unlockedThemes: unlocked,
      muted: Boolean(parsed.muted),
      settings: sanitizeSettings(parsed.settings),
      onboardingDone: Boolean(parsed.onboardingDone),
      upgrades: sanitizeUpgrades(parsed.upgrades),
      dailyQuestDate:
        typeof parsed.dailyQuestDate === 'string' ? parsed.dailyQuestDate : todayKey,
      dailyQuests: sanitizeQuests(parsed.dailyQuests, todayKey),
      dailyChallenge: sanitizeDailyChallenge(parsed.dailyChallenge, todayKey),
    };

    const rotated = ensureDailyRotation(hydrated, todayKey);
    if (rotated !== hydrated) {
      saveProfile(rotated);
    }
    return rotated;
  } catch {
    return createFreshProfile(todayKey);
  }
}

export function saveProfile(profile: PersistedProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export type AdOverlayHandler = (
  kind: 'rewarded' | 'interstitial',
  placement?: RewardedPlacement
) => Promise<GameBridgeResult>;

/**
 * Installs window.GameBridge for Android WebView / store SDK hooks,
 * falling back cleanly to an in-app preview overlay in web browsers.
 */
export function installGameBridge(overlayHandler: AdOverlayHandler): GameBridgeAPI {
  const api: GameBridgeAPI = {
    isNativeBridge: Boolean(typeof window !== 'undefined' && window.AndroidGameBridge),
    showRewardedAd: async (placement: RewardedPlacement): Promise<GameBridgeResult> => {
      if (typeof window !== 'undefined' && window.AndroidGameBridge?.showRewardedAd) {
        try {
          window.AndroidGameBridge.showRewardedAd(placement);
          return { rewarded: true, placement };
        } catch {
          // Fall through to browser handler
        }
      }
      return overlayHandler('rewarded', placement);
    },
    showInterstitialAd: async (): Promise<GameBridgeResult> => {
      if (typeof window !== 'undefined' && window.AndroidGameBridge?.showInterstitialAd) {
        try {
          window.AndroidGameBridge.showInterstitialAd();
          return { shown: true };
        } catch {
          // Fall through to browser handler
        }
      }
      return overlayHandler('interstitial');
    },
  };

  if (typeof window !== 'undefined') {
    window.GameBridge = api;
  }
  return api;
}
