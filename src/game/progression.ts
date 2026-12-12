import {
  CoreUpgrades,
  DailyChallengeState,
  DailyQuest,
  GameSettings,
  PersistedProfile,
  QuestMetric,
  SpinSensitivity,
  UpgradeId,
} from './types';

export const DEFAULT_SETTINGS: GameSettings = {
  hapticsEnabled: true,
  colorblindMode: false,
  reducedMotion: false,
  spinSensitivity: 'normal',
};

export function getSpinSensitivityMultiplier(sensitivity: SpinSensitivity): number {
  if (sensitivity === 'low') return 0.75;
  if (sensitivity === 'high') return 1.35;
  return 1.0;
}

export const MAX_UPGRADE_LEVEL = 5;
export const DAILY_TRIAL_TARGET_SCORE = 2500;
export const DAILY_TRIAL_REWARD_COINS = 150;
export const DAILY_TRIAL_REWARD_XP = 110;

export interface AlchemistRankSpec {
  level: number;
  title: string;
  minXp: number;
  accent: string;
}

export const ALCHEMIST_RANKS: AlchemistRankSpec[] = [
  { level: 1, title: 'Novice', minXp: 0, accent: '#94a3b8' },
  { level: 2, title: 'Initiate', minXp: 250, accent: '#60a5fa' },
  { level: 3, title: 'Adept', minXp: 750, accent: '#34d399' },
  { level: 4, title: 'Arcanist', minXp: 1650, accent: '#c084fc' },
  { level: 5, title: 'Starweaver', minXp: 3100, accent: '#fbbf24' },
  { level: 6, title: 'Voidmaster', minXp: 5200, accent: '#fb7185' },
  { level: 7, title: 'Grand Alchemist', minXp: 8200, accent: '#fde047' },
];

export interface AlchemistRankProgress {
  level: number;
  title: string;
  accent: string;
  xp: number;
  currentMinXp: number;
  nextMinXp: number | null;
  progressRatio: number;
  xpToNext: number;
}

export function getAlchemistRank(xpInput: number): AlchemistRankProgress {
  const xp = Math.max(0, Math.floor(xpInput));
  let idx = 0;
  for (let i = ALCHEMIST_RANKS.length - 1; i >= 0; i--) {
    if (xp >= ALCHEMIST_RANKS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = ALCHEMIST_RANKS[idx];
  const next = ALCHEMIST_RANKS[idx + 1] ?? null;
  if (!next) {
    return {
      level: current.level,
      title: current.title,
      accent: current.accent,
      xp,
      currentMinXp: current.minXp,
      nextMinXp: null,
      progressRatio: 1,
      xpToNext: 0,
    };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  return {
    level: current.level,
    title: current.title,
    accent: current.accent,
    xp,
    currentMinXp: current.minXp,
    nextMinXp: next.minXp,
    progressRatio: Math.min(1, Math.max(0, (xp - current.minXp) / span)),
    xpToNext: Math.max(0, next.minXp - xp),
  };
}

export interface UpgradeSpec {
  id: UpgradeId;
  name: string;
  tagline: string;
  statLabel: (level: number) => string;
  nextDeltaLabel: string;
  costs: [number, number, number, number, number];
}

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    id: 'repel_capacitor',
    name: 'Repel Capacitor',
    tagline: 'Longer core repel pulse & faster recharge',
    statLabel: (lvl) => `+${lvl * 12}% pulse power`,
    nextDeltaLabel: '+12% pulse',
    costs: [80, 150, 250, 400, 620],
  },
  {
    id: 'combo_resonator',
    name: 'Combo Resonator',
    tagline: 'Extends Combo Multiplier window',
    statLabel: (lvl) => `${(6.5 + lvl * 0.8).toFixed(1)}s combo bar`,
    nextDeltaLabel: '+0.8s window',
    costs: [90, 165, 270, 430, 660],
  },
  {
    id: 'cryo_amplifier',
    name: 'Cryo Amplifier',
    tagline: 'Extends Cryo Time Freeze duration',
    statLabel: (lvl) => `${(8 + lvl).toFixed(0)}s cryo freeze`,
    nextDeltaLabel: '+1.0s freeze',
    costs: [85, 160, 265, 420, 640],
  },
  {
    id: 'coin_magnet',
    name: 'Alchemist Greed',
    tagline: 'Boosts Coins earned from merges & waves',
    statLabel: (lvl) => `+${lvl * 15}% run coins`,
    nextDeltaLabel: '+15% coins',
    costs: [100, 190, 310, 480, 720],
  },
];

export const DEFAULT_UPGRADES: CoreUpgrades = {
  repel_capacitor: 0,
  combo_resonator: 0,
  cryo_amplifier: 0,
  coin_magnet: 0,
};

export interface UpgradePhysicsModifiers {
  repelDrainRate: number;
  repelRechargeRate: number;
  comboMaxDuration: number;
  cryoDuration: number;
  coinMultiplier: number;
}

export function getUpgradeModifiers(upgrades: CoreUpgrades): UpgradePhysicsModifiers {
  const repelLvl = clampUpgradeLevel(upgrades.repel_capacitor);
  const comboLvl = clampUpgradeLevel(upgrades.combo_resonator);
  const cryoLvl = clampUpgradeLevel(upgrades.cryo_amplifier);
  const coinLvl = clampUpgradeLevel(upgrades.coin_magnet);

  return {
    repelDrainRate: 0.42 / (1 + repelLvl * 0.12),
    repelRechargeRate: 0.24 * (1 + repelLvl * 0.12),
    comboMaxDuration: 6.5 + comboLvl * 0.8,
    cryoDuration: 8.0 + cryoLvl * 1.0,
    coinMultiplier: 1 + coinLvl * 0.15,
  };
}

export function clampUpgradeLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(value)));
}

export function getUpgradeNextCost(id: UpgradeId, currentLevel: number): number | null {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
  const spec = UPGRADE_SPECS.find((u) => u.id === id);
  if (!spec) return null;
  return spec.costs[Math.max(0, Math.min(MAX_UPGRADE_LEVEL - 1, currentLevel))];
}

/** Formats a Date into local YYYY-MM-DD calendar key */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns the previous calendar day's YYYY-MM-DD key */
export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

/** Deterministic 32-bit FNV-1a string hash */
export function hashSeedString(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG for seeded Daily Trial runs & daily quests */
export function createSeededRng(seedStr: string): () => number {
  let state = hashSeedString(seedStr) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface QuestTemplate {
  key: string;
  title: string;
  description: string;
  metric: QuestMetric;
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

const QUEST_POOL: QuestTemplate[] = [
  {
    key: 'merges_14',
    title: 'Crystal Harvester',
    description: 'Complete 14 crystal merges',
    metric: 'merges',
    target: 14,
    rewardCoins: 60,
    rewardXp: 45,
  },
  {
    key: 'chains_2',
    title: 'Chain Reaction',
    description: 'Trigger 2 cascades of Chain x3+',
    metric: 'chains_3plus',
    target: 2,
    rewardCoins: 75,
    rewardXp: 60,
  },
  {
    key: 'supernova_2',
    title: 'Starforger',
    description: 'Detonate 2 Supernova Stars',
    metric: 'supernovas',
    target: 2,
    rewardCoins: 90,
    rewardXp: 70,
  },
  {
    key: 'wave_4',
    title: 'Surge Survivor',
    description: 'Reach Wave 4 in any run',
    metric: 'reach_wave',
    target: 4,
    rewardCoins: 75,
    rewardXp: 55,
  },
  {
    key: 'obsidian_3',
    title: 'Obsidian Breaker',
    description: 'Shatter 3 Obsidian Lock Orbs',
    metric: 'obsidian_shatters',
    target: 3,
    rewardCoins: 95,
    rewardXp: 75,
  },
  {
    key: 'score_2500',
    title: 'Score Alchemist',
    description: 'Score 2,500+ in a single run',
    metric: 'single_run_score',
    target: 2500,
    rewardCoins: 80,
    rewardXp: 65,
  },
];

export function generateDailyQuests(dateKey: string): DailyQuest[] {
  const rng = createSeededRng(`orbital-quests-${dateKey}`);
  const pool = [...QUEST_POOL];
  const selected: DailyQuest[] = [];

  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const tpl = pool.splice(idx, 1)[0];
    selected.push({
      id: `${dateKey}_${tpl.key}`,
      title: tpl.title,
      description: tpl.description,
      metric: tpl.metric,
      target: tpl.target,
      progress: 0,
      rewardCoins: tpl.rewardCoins,
      rewardXp: tpl.rewardXp,
      claimed: false,
    });
  }

  return selected;
}

export function createDefaultDailyChallenge(dateKey: string): DailyChallengeState {
  return {
    dateKey,
    targetScore: DAILY_TRIAL_TARGET_SCORE,
    bestScore: 0,
    attempts: 0,
    completed: false,
    streak: 0,
    lastCompletedDate: null,
  };
}

/**
 * Ensures daily quests and Daily Trial state match today's calendar key.
 * Preserves streak if yesterday was completed; resets streak if a day was skipped.
 */
export function ensureDailyRotation(
  profile: PersistedProfile,
  todayKey: string = getLocalDateKey()
): PersistedProfile {
  const needsQuestRefresh =
    profile.dailyQuestDate !== todayKey ||
    !Array.isArray(profile.dailyQuests) ||
    profile.dailyQuests.length === 0;

  const prevDayKey = getPreviousDateKey(todayKey);
  const dc = profile.dailyChallenge;
  const needsDailyRefresh = !dc || dc.dateKey !== todayKey;

  if (!needsQuestRefresh && !needsDailyRefresh) {
    return profile;
  }

  let nextDaily: DailyChallengeState = dc
    ? { ...dc }
    : createDefaultDailyChallenge(todayKey);

  if (needsDailyRefresh) {
    const streakStillAlive =
      nextDaily.lastCompletedDate === prevDayKey ||
      nextDaily.lastCompletedDate === todayKey;
    nextDaily = {
      dateKey: todayKey,
      targetScore: DAILY_TRIAL_TARGET_SCORE,
      bestScore: 0,
      attempts: 0,
      completed: nextDaily.lastCompletedDate === todayKey,
      streak: streakStillAlive ? nextDaily.streak : 0,
      lastCompletedDate: nextDaily.lastCompletedDate,
    };
  }

  return {
    ...profile,
    dailyQuestDate: todayKey,
    dailyQuests: needsQuestRefresh ? generateDailyQuests(todayKey) : profile.dailyQuests,
    dailyChallenge: nextDaily,
  };
}

export interface QuestProgressEvent {
  mergesDelta?: number;
  chains3PlusDelta?: number;
  supernovasDelta?: number;
  obsidianShattersDelta?: number;
  waveReached?: number;
  runScore?: number;
}

export function applyQuestProgress(
  quests: DailyQuest[],
  event: QuestProgressEvent
): { quests: DailyQuest[]; newlyCompleted: DailyQuest[] } {
  let changed = false;
  const newlyCompleted: DailyQuest[] = [];

  const next = quests.map((q) => {
    if (q.claimed) return q;
    let nextProgress = q.progress;

    if (q.metric === 'merges' && event.mergesDelta) {
      nextProgress = Math.min(q.target, q.progress + event.mergesDelta);
    } else if (q.metric === 'chains_3plus' && event.chains3PlusDelta) {
      nextProgress = Math.min(q.target, q.progress + event.chains3PlusDelta);
    } else if (q.metric === 'supernovas' && event.supernovasDelta) {
      nextProgress = Math.min(q.target, q.progress + event.supernovasDelta);
    } else if (q.metric === 'obsidian_shatters' && event.obsidianShattersDelta) {
      nextProgress = Math.min(q.target, q.progress + event.obsidianShattersDelta);
    } else if (q.metric === 'reach_wave' && event.waveReached !== undefined) {
      nextProgress = Math.min(q.target, Math.max(q.progress, event.waveReached));
    } else if (q.metric === 'single_run_score' && event.runScore !== undefined) {
      nextProgress = Math.min(q.target, Math.max(q.progress, Math.floor(event.runScore)));
    }

    if (nextProgress !== q.progress) {
      changed = true;
      const updated = { ...q, progress: nextProgress };
      if (q.progress < q.target && nextProgress >= q.target) {
        newlyCompleted.push(updated);
      }
      return updated;
    }
    return q;
  });

  return { quests: changed ? next : quests, newlyCompleted };
}

export function countClaimableQuests(quests: DailyQuest[]): number {
  let count = 0;
  for (const q of quests) {
    if (!q.claimed && q.progress >= q.target) count++;
  }
  return count;
}

export function claimQuestReward(
  profile: PersistedProfile,
  questId: string
): {
  profile: PersistedProfile;
  claimed: boolean;
  rewardCoins: number;
  rewardXp: number;
  rankedUp: boolean;
} {
  const target = profile.dailyQuests.find((q) => q.id === questId);
  if (!target || target.claimed || target.progress < target.target) {
    return { profile, claimed: false, rewardCoins: 0, rewardXp: 0, rankedUp: false };
  }

  const prevRank = getAlchemistRank(profile.xp).level;
  const nextXp = profile.xp + target.rewardXp;
  const nextRank = getAlchemistRank(nextXp).level;

  const updatedQuests = profile.dailyQuests.map((q) =>
    q.id === questId ? { ...q, claimed: true } : q
  );

  return {
    profile: {
      ...profile,
      coins: profile.coins + target.rewardCoins,
      xp: nextXp,
      dailyQuests: updatedQuests,
    },
    claimed: true,
    rewardCoins: target.rewardCoins,
    rewardXp: target.rewardXp,
    rankedUp: nextRank > prevRank,
  };
}

export function purchaseUpgrade(
  profile: PersistedProfile,
  upgradeId: UpgradeId
): { profile: PersistedProfile; purchased: boolean; cost: number; newLevel: number } {
  const currentLevel = clampUpgradeLevel(profile.upgrades[upgradeId]);
  const cost = getUpgradeNextCost(upgradeId, currentLevel);
  if (cost === null || profile.coins < cost) {
    return { profile, purchased: false, cost: cost ?? 0, newLevel: currentLevel };
  }
  const newLevel = currentLevel + 1;
  return {
    profile: {
      ...profile,
      coins: profile.coins - cost,
      upgrades: {
        ...profile.upgrades,
        [upgradeId]: newLevel,
      },
    },
    purchased: true,
    cost,
    newLevel,
  };
}

export interface RunCompletionInput {
  mode: 'endless' | 'daily';
  score: number;
  wave: number;
  totalMerges: number;
  supernovasTriggered: number;
  obsidianShatters: number;
}

export interface RunCompletionSummary {
  profile: PersistedProfile;
  xpEarned: number;
  rankedUp: boolean;
  newRankTitle: string;
  dailyJustCompleted: boolean;
  dailyBonusCoins: number;
  dailyBonusXp: number;
  dailyStreak: number;
}

export function computeRunXp(input: RunCompletionInput): number {
  const scoreXp = Math.floor(input.score / 95);
  const waveXp = Math.max(0, input.wave - 1) * 18;
  const mergeXp = input.totalMerges * 2;
  const supernovaXp = input.supernovasTriggered * 14;
  const obsidianXp = input.obsidianShatters * 8;
  return Math.max(10, scoreXp + waveXp + mergeXp + supernovaXp + obsidianXp);
}

export function recordRunCompletion(
  rawProfile: PersistedProfile,
  input: RunCompletionInput,
  todayKey: string = getLocalDateKey()
): RunCompletionSummary {
  const rotated = ensureDailyRotation(rawProfile, todayKey);
  const prevRank = getAlchemistRank(rotated.xp).level;

  let xpEarned = computeRunXp(input);
  let coinsBonus = 0;
  let dailyJustCompleted = false;
  let dailyBonusCoins = 0;
  let dailyBonusXp = 0;

  let nextDaily = rotated.dailyChallenge;
  if (input.mode === 'daily') {
    const prevDayKey = getPreviousDateKey(todayKey);
    const alreadyCompleted = nextDaily.completed;
    const hitTarget = input.score >= nextDaily.targetScore;
    let nextStreak = nextDaily.streak;
    let nextLastCompleted = nextDaily.lastCompletedDate;

    if (!alreadyCompleted && hitTarget) {
      dailyJustCompleted = true;
      dailyBonusCoins = DAILY_TRIAL_REWARD_COINS;
      dailyBonusXp = DAILY_TRIAL_REWARD_XP;
      coinsBonus += dailyBonusCoins;
      xpEarned += dailyBonusXp;
      nextStreak = nextDaily.lastCompletedDate === prevDayKey ? nextDaily.streak + 1 : 1;
      nextLastCompleted = todayKey;
    }

    nextDaily = {
      ...nextDaily,
      attempts: nextDaily.attempts + 1,
      bestScore: Math.max(nextDaily.bestScore, Math.floor(input.score)),
      completed: alreadyCompleted || hitTarget,
      streak: nextStreak,
      lastCompletedDate: nextLastCompleted,
    };
  }

  // Final pass on quests for score & wave thresholds
  const { quests: updatedQuests } = applyQuestProgress(rotated.dailyQuests, {
    waveReached: input.wave,
    runScore: input.score,
  });

  const nextXp = rotated.xp + xpEarned;
  const nextRankInfo = getAlchemistRank(nextXp);

  const updatedProfile: PersistedProfile = {
    ...rotated,
    bestScore: Math.max(rotated.bestScore, Math.floor(input.score)),
    coins: rotated.coins + coinsBonus,
    xp: nextXp,
    dailyQuests: updatedQuests,
    dailyChallenge: nextDaily,
  };

  return {
    profile: updatedProfile,
    xpEarned,
    rankedUp: nextRankInfo.level > prevRank,
    newRankTitle: nextRankInfo.title,
    dailyJustCompleted,
    dailyBonusCoins,
    dailyBonusXp,
    dailyStreak: nextDaily.streak,
  };
}
