export type OrbElement = 'ruby' | 'sapphire' | 'emerald' | 'topaz' | 'amethyst';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type ThemeId = 'cosmic_nebula' | 'solar_forge' | 'cyber_matrix' | 'royal_obsidian';

export type BoosterId = 'black_hole' | 'transmute' | 'time_freeze';

export type RewardedPlacement = 'second_chance' | 'refill_boosters' | 'double_coins';

export type OrbSpecialKind = 'none' | 'obsidian' | 'prism';

export type GameMode = 'endless' | 'daily';

export type UpgradeId = 'repel_capacitor' | 'combo_resonator' | 'cryo_amplifier' | 'coin_magnet';

export interface CoreUpgrades {
  repel_capacitor: number;
  combo_resonator: number;
  cryo_amplifier: number;
  coin_magnet: number;
}

export type QuestMetric =
  | 'merges'
  | 'chains_3plus'
  | 'supernovas'
  | 'obsidian_shatters'
  | 'reach_wave'
  | 'single_run_score';

export interface DailyQuest {
  id: string;
  title: string;
  description: string;
  metric: QuestMetric;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardXp: number;
  claimed: boolean;
}

export interface DailyChallengeState {
  dateKey: string;
  targetScore: number;
  bestScore: number;
  attempts: number;
  completed: boolean;
  streak: number;
  lastCompletedDate: string | null;
}

export interface Orb {
  id: number;
  element: OrbElement;
  special: OrbSpecialKind;
  state: 'incoming' | 'docked';
  /** Which gravity core owns this orb when docked (0 = Single/Core A, 1 = Core B) */
  coreIndex?: 0 | 1;
  /** World coordinates (relative to arena center 0,0) */
  x: number;
  y: number;
  /** Cluster-local coordinates when docked (rotated by core's clusterAngle) */
  lx: number;
  ly: number;
  vx: number;
  vy: number;
  radius: number;
  spawnAngle: number;
  /** True when forged from a 5+ merge */
  isSupernova: boolean;
  /** Visual squash/pulse spring (0 = rest, >0 = expanding) */
  pulse: number;
  /** Hit flash timer in seconds */
  flash: number;
  /** Age in seconds */
  age: number;
}

export interface SnapPreview {
  incomingId: number;
  targetOrbId: number;
  landingX: number;
  landingY: number;
  matchedOrbIds: number[];
  willMerge: boolean;
  willForgeSupernova: boolean;
  color: string;
}

export interface ElectricArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
  seed: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  drag: number;
  kind: 'spark' | 'shard' | 'glow';
}

export interface BoosterCounts {
  black_hole: number;
  transmute: number;
  time_freeze: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  dailyDateKey: string | null;
  dailyTargetScore: number;
  score: number;
  bestScore: number;
  wave: number;
  waveProgress: number;
  waveTarget: number;
  isBinarySurge: boolean;
  twinWarningRemaining: number;
  feverRemaining: number;
  coins: number;
  runCoins: number;
  comboMultiplier: number;
  comboRatio: number;
  maxChain: number;
  totalMerges: number;
  supernovasTriggered: number;
  obsidianShatters: number;
  repelCharge: number;
  repelActive: boolean;
  freezeRemaining: number;
  cryoDuration: number;
  dangerRatio: number;
  boosters: BoosterCounts;
  secondChanceUsed: boolean;
  doubleCoinsClaimed: boolean;
  isNewBest: boolean;
}

export type SpinSensitivity = 'low' | 'normal' | 'high';

export interface GameSettings {
  hapticsEnabled: boolean;
  colorblindMode: boolean;
  reducedMotion: boolean;
  spinSensitivity: SpinSensitivity;
}

export interface PersistedProfile {
  bestScore: number;
  coins: number;
  xp: number;
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
  muted: boolean;
  settings: GameSettings;
  onboardingDone: boolean;
  upgrades: CoreUpgrades;
  dailyQuestDate: string;
  dailyQuests: DailyQuest[];
  dailyChallenge: DailyChallengeState;
}

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  tagline: string;
  cost: number;
  bgOuter: string;
  bgInner: string;
  bgAccent: string;
  surface: string;
  surfaceBorder: string;
  accent: string;
  accentSoft: string;
  coreInner: string;
  coreMid: string;
  coreOuter: string;
  ringColor: string;
  dangerColor: string;
  gridColor: string;
  starTint: string;
}

export interface GameBridgeResult {
  rewarded?: boolean;
  shown?: boolean;
  placement?: RewardedPlacement;
}

export interface GameBridgeAPI {
  showRewardedAd: (placement: RewardedPlacement) => Promise<GameBridgeResult>;
  showInterstitialAd: () => Promise<GameBridgeResult>;
  isNativeBridge?: boolean;
}

declare global {
  interface Window {
    GameBridge?: GameBridgeAPI;
    AndroidGameBridge?: {
      showRewardedAd?: (placement: string) => void;
      showInterstitialAd?: () => void;
    };
  }
}
