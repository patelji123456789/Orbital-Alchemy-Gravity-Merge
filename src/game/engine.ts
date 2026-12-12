import {
  createSeededRng,
  DAILY_TRIAL_TARGET_SCORE,
  DEFAULT_UPGRADES,
  getLocalDateKey,
  getUpgradeModifiers,
} from './progression';
import { ORB_VISUALS } from './themes';
import {
  BoosterCounts,
  BoosterId,
  CoreUpgrades,
  ElectricArc,
  FloatingPopup,
  GameMode,
  GamePhase,
  HudSnapshot,
  Orb,
  OrbElement,
  OrbSpecialKind,
  Particle,
  Shockwave,
  SnapPreview,
} from './types';

export interface StartGameOptions {
  mode?: GameMode;
  dailyDateKey?: string;
  dailyTargetScore?: number;
  upgrades?: CoreUpgrades;
}

export const CORE_RADIUS = 30;
export const TWIN_CORE_RADIUS = 23;
export const TWIN_ANCHOR_X = 38;
export const TWIN_ANCHOR_Y = 48;
export const ORB_RADIUS = 17;
export const DANGER_RADIUS = 136;
export const TWIN_STADIUM_RADIUS = 104;
export const SPAWN_RADIUS = 188;
export const DANGER_GRACE_SECONDS = 2.4;
export const TIME_FREEZE_DURATION = 8.0;
export const TWIN_WARNING_DURATION = 2.6;
export const FEVER_DURATION = 10.0;
export const BOSS_CLEAR_SCORE_BONUS = 5000;
export const BOSS_CLEAR_COIN_BONUS = 50;
export const MAX_PARTICLES = 260;

export function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.0001) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  return Math.hypot(px - projX, py - projY);
}

export interface EngineCallbacks {
  onDock?: () => void;
  onMerge?: (count: number, chain: number, forgedSupernova: boolean) => void;
  onSupernova?: (clearedCount: number) => void;
  onObsidianShatter?: (shatteredCount: number) => void;
  onWaveClear?: (newWave: number, playChime?: boolean) => void;
  onBinarySurge?: (wave: number) => void;
  onTwinWarning?: (wave: number) => void;
  onBinaryBridge?: () => void;
  onBossVictory?: (clearedWave: number) => void;
  onBooster?: (booster: BoosterId) => void;
  onRepelToggle?: (active: boolean) => void;
  onDangerPulse?: () => void;
  onGameOver?: (snapshot: HudSnapshot) => void;
}

const BASE_ELEMENTS: OrbElement[] = ['ruby', 'sapphire', 'emerald', 'topaz'];
const ALL_ELEMENTS: OrbElement[] = ['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst'];

export class OrbitalEngine {
  phase: GamePhase = 'title';
  orbs: Orb[] = [];
  arcs: ElectricArc[] = [];
  shockwaves: Shockwave[] = [];
  popups: FloatingPopup[] = [];
  particles: Particle[] = [];
  private particleCursor = 0;

  nextOrbId = 1;
  elapsed = 0;
  clusterAngle = 0;
  clusterAngleB = 0;
  clusterAngularVel = 0;

  // Phase-2 Twin Gravity Core Boss Wave state
  twinSplit = 0; // 0 = unified single core, 1 = full Binary Twin Cores
  twinWarningTimer = 0;
  feverRemaining = 0;
  twinImplosionTimer = 0;
  bridgeFlashTimer = 0;

  // Score & progression
  mode: GameMode = 'endless';
  dailyDateKey: string | null = null;
  dailyTargetScore = DAILY_TRIAL_TARGET_SCORE;
  score = 0;
  bestScore = 0;
  coins = 60;
  runCoins = 0;
  wave = 1;
  waveProgress = 0;
  waveTarget = 14;
  comboMultiplier = 1;
  comboTimer = 0;
  comboMaxDuration = 6.5;
  activeChain = 0;
  chainResetTimer = 0;
  maxChain = 1;
  totalMerges = 0;
  supernovasTriggered = 0;
  obsidianShatters = 0;
  isNewBest = false;

  // Core Upgrade physics modifiers (active in Endless; standardized in Daily Trial)
  repelDrainRate = 0.42;
  repelRechargeRate = 0.24;
  cryoDuration = TIME_FREEZE_DURATION;
  coinMultiplier = 1.0;

  // Polarity Repel Pulse
  repelCharge = 1.0;
  repelRequested = false;
  repelActive = false;
  private repelWaveTimer = 0;

  // Boosters & Cryo Freeze
  boosters: BoosterCounts = {
    black_hole: 1,
    transmute: 1,
    time_freeze: 1,
  };
  freezeRemaining = 0;
  secondChanceUsed = false;
  doubleCoinsClaimed = false;

  // Spawning & Physics Timers
  spawnTimer = 1.1;
  private repackMergeTimer = -1;
  dangerTimer = 0;
  private dangerPulseAccum = 0;
  defeatBeatTimer = -1;
  hitstop = 0;
  trauma = 0;
  corePulse = 0;
  transmuteFlash = 0;

  // Title centerpiece parallax tilt
  titleCursorAngle = 0;

  // Deterministic RNG support for tests & seeded Daily Trial
  private baseRng: () => number;
  private rng: () => number;
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks = {}, rng: () => number = Math.random) {
    this.callbacks = callbacks;
    this.baseRng = rng;
    this.rng = rng;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#ffffff',
        life: 0,
        maxLife: 0.5,
        drag: 0.94,
        kind: 'spark',
      });
    }
    this.seedTitleShowcase();
  }

  setCallbacks(callbacks: EngineCallbacks): void {
    this.callbacks = callbacks;
  }

  hydrateProfile(bestScore: number, coins: number): void {
    this.bestScore = Math.max(0, Math.floor(bestScore));
    this.coins = Math.max(0, Math.floor(coins));
  }

  /** Populates a decorative orbiting crystal crown behind the Title screen */
  seedTitleShowcase(): void {
    this.orbs = [];
    this.arcs = [];
    this.shockwaves = [];
    this.popups = [];
    this.clusterAngle = 0;
    this.clusterAngleB = 0;
    this.clusterAngularVel = 0.32;
    this.twinSplit = 0;
    this.twinWarningTimer = 0;
    this.feverRemaining = 0;
    this.twinImplosionTimer = 0;
    this.bridgeFlashTimer = 0;
    this.dangerTimer = 0;
    this.freezeRemaining = 0;

    const ringCount = 8;
    const elements: OrbElement[] = [
      'ruby',
      'sapphire',
      'emerald',
      'topaz',
      'amethyst',
      'ruby',
      'sapphire',
      'emerald',
    ];
    const r = CORE_RADIUS + ORB_RADIUS + 4;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const lx = Math.cos(a) * r;
      const ly = Math.sin(a) * r;
      this.orbs.push({
        id: this.nextOrbId++,
        element: elements[i],
        special: i === 0 ? 'prism' : 'none',
        state: 'docked',
        x: lx,
        y: ly,
        lx,
        ly,
        vx: 0,
        vy: 0,
        radius: ORB_RADIUS,
        spawnAngle: a,
        isSupernova: i === 4,
        pulse: 0,
        flash: 0,
        age: i * 0.25,
      });
    }
  }

  startGame(options: StartGameOptions = {}): void {
    this.phase = 'playing';
    this.mode = options.mode ?? 'endless';
    this.dailyDateKey =
      this.mode === 'daily' ? (options.dailyDateKey ?? getLocalDateKey()) : null;
    this.dailyTargetScore = options.dailyTargetScore ?? DAILY_TRIAL_TARGET_SCORE;

    // Seeded Daily Trial uses a deterministic daily PRNG & standardized Lv 0 core for fair parity
    if (this.mode === 'daily' && this.dailyDateKey) {
      this.rng = createSeededRng(`orbital-daily-trial-${this.dailyDateKey}`);
      const stdMods = getUpgradeModifiers(DEFAULT_UPGRADES);
      this.repelDrainRate = stdMods.repelDrainRate;
      this.repelRechargeRate = stdMods.repelRechargeRate;
      this.comboMaxDuration = stdMods.comboMaxDuration;
      this.cryoDuration = stdMods.cryoDuration;
      this.coinMultiplier = stdMods.coinMultiplier;
    } else {
      this.rng = this.baseRng;
      const mods = getUpgradeModifiers(options.upgrades ?? DEFAULT_UPGRADES);
      this.repelDrainRate = mods.repelDrainRate;
      this.repelRechargeRate = mods.repelRechargeRate;
      this.comboMaxDuration = mods.comboMaxDuration;
      this.cryoDuration = mods.cryoDuration;
      this.coinMultiplier = mods.coinMultiplier;
    }

    this.orbs = [];
    this.arcs = [];
    this.shockwaves = [];
    this.popups = [];
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }

    this.elapsed = 0;
    this.clusterAngle = 0;
    this.clusterAngleB = 0;
    this.clusterAngularVel = 0;
    this.twinSplit = 0;
    this.twinWarningTimer = 0;
    this.feverRemaining = 0;
    this.twinImplosionTimer = 0;
    this.bridgeFlashTimer = 0;

    this.score = 0;
    this.runCoins = 0;
    this.wave = 1;
    this.waveProgress = 0;
    this.waveTarget = this.computeWaveTarget(1);
    this.comboMultiplier = 1;
    this.comboTimer = 0;
    this.activeChain = 0;
    this.chainResetTimer = 0;
    this.maxChain = 1;
    this.totalMerges = 0;
    this.supernovasTriggered = 0;
    this.obsidianShatters = 0;
    this.isNewBest = false;

    this.repelCharge = 1.0;
    this.repelRequested = false;
    this.repelActive = false;
    this.repelWaveTimer = 0;

    this.boosters = {
      black_hole: 1,
      transmute: 1,
      time_freeze: 1,
    };
    this.freezeRemaining = 0;
    this.secondChanceUsed = false;
    this.doubleCoinsClaimed = false;

    this.spawnTimer = 0.85;
    this.repackMergeTimer = -1;
    this.dangerTimer = 0;
    this.dangerPulseAccum = 0;
    this.defeatBeatTimer = -1;
    this.hitstop = 0;
    this.trauma = 0;
    this.corePulse = 0.6;
    this.transmuteFlash = 0;

    // Seed 6 starter docked orbs arranged in 2 touching pairs + 2 singles (no auto-merge; Transmute fuses cleanly)
    const starterElements: OrbElement[] = ['ruby', 'ruby', 'sapphire', 'sapphire', 'emerald', 'topaz'];
    const starterAngles = [-1.92, -1.16, -0.4, 0.36, 1.55, 2.65];
    const baseDist = CORE_RADIUS + ORB_RADIUS + 0.5;
    for (let i = 0; i < starterElements.length; i++) {
      const angle = starterAngles[i];
      const lx = Math.cos(angle) * baseDist;
      const ly = Math.sin(angle) * baseDist;
      this.orbs.push({
        id: this.nextOrbId++,
        element: starterElements[i],
        special: 'none',
        state: 'docked',
        x: lx,
        y: ly,
        lx,
        ly,
        vx: 0,
        vy: 0,
        radius: ORB_RADIUS,
        spawnAngle: angle,
        isSupernova: false,
        pulse: 0.4,
        flash: 0,
        age: 0,
      });
    }

    this.addShockwave(0, 0, CORE_RADIUS, 165, '#72c2ff', 0.55, 3);
  }

  pause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.setRepel(false);
    }
  }

  resume(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  returnToTitle(): void {
    this.phase = 'title';
    this.setRepel(false);
    this.seedTitleShowcase();
  }

  rotateClusterBy(deltaRadians: number): void {
    if (this.phase !== 'playing' || this.defeatBeatTimer >= 0) return;
    this.clusterAngle += deltaRadians;
    if (this.isBinarySurgeWave() || this.twinSplit > 0.02) {
      this.clusterAngleB -= deltaRadians;
    } else {
      this.clusterAngleB = this.clusterAngle;
    }
    this.clusterAngularVel = deltaRadians * 22;
    this.syncDockedWorldPositions();

    // Counter-rotating clusters can immediately touch across the plasma bridge
    if (this.isBinarySurgeWave() && this.twinSplit > 0.35 && Math.abs(deltaRadians) > 0.001) {
      this.resolveMerges();
    }
  }

  setAngularVelocity(radPerSec: number): void {
    if (this.phase !== 'playing' || this.defeatBeatTimer >= 0) return;
    this.clusterAngularVel = radPerSec;
  }

  getCorePositions(): [{ x: number; y: number }, { x: number; y: number }] {
    const s = this.twinSplit;
    return [
      { x: -TWIN_ANCHOR_X * s, y: -TWIN_ANCHOR_Y * s },
      { x: TWIN_ANCHOR_X * s, y: TWIN_ANCHOR_Y * s },
    ];
  }

  getCoreRadius(): number {
    return CORE_RADIUS + (TWIN_CORE_RADIUS - CORE_RADIUS) * this.twinSplit;
  }

  getDangerRadius(): number {
    return DANGER_RADIUS + (TWIN_STADIUM_RADIUS - DANGER_RADIUS) * this.twinSplit;
  }

  getNearestCoreIndex(x: number, y: number): 0 | 1 {
    if (this.twinSplit < 0.05 && !this.isBinarySurgeWave()) return 0;
    const [cA, cB] = this.getCorePositions();
    const dA = (x - cA.x) * (x - cA.x) + (y - cA.y) * (y - cA.y);
    const dB = (x - cB.x) * (x - cB.x) + (y - cB.y) * (y - cB.y);
    return dA <= dB ? 0 : 1;
  }

  isPointInAnyCore(wx: number, wy: number, padFactor = 1.45): boolean {
    const r = this.getCoreRadius() * padFactor;
    if (this.twinSplit < 0.05) {
      return Math.hypot(wx, wy) <= r;
    }
    const [cA, cB] = this.getCorePositions();
    return (
      Math.hypot(wx - cA.x, wy - cA.y) <= r ||
      Math.hypot(wx - cB.x, wy - cB.y) <= r
    );
  }

  /** Transitions directly into a specific wave (used for Boss Wave previews & tests) */
  jumpToWave(waveNum: number): void {
    if (this.phase !== 'playing') return;
    this.wave = Math.max(1, Math.floor(waveNum));
    this.waveProgress = 0;
    this.waveTarget = this.computeWaveTarget(this.wave);
    this.dangerTimer = 0;
    if (this.isBinarySurgeWave(this.wave)) {
      this.enterTwinBossWave(false);
    } else {
      this.twinSplit = 0;
      this.twinWarningTimer = 0;
      for (const orb of this.orbs) {
        orb.coreIndex = 0;
      }
      this.syncDockedWorldPositions();
    }
  }

  /** Triggers the Twin Gravity Core boss entry transition, warning banner, and dual-cluster split */
  private enterTwinBossWave(instantSplit = false): void {
    this.twinWarningTimer = TWIN_WARNING_DURATION;
    this.twinImplosionTimer = 0;
    if (instantSplit) {
      this.twinSplit = 1;
    }

    const docked = this.orbs.filter((o) => o.state === 'docked');
    const targetCoreR = TWIN_CORE_RADIUS + ORB_RADIUS + 0.5;
    let countA = 0;
    let countB = 0;

    for (const orb of docked) {
      // Split existing docked orbs cleanly along the diagonal separator between Core A and Core B
      const proj = orb.x * TWIN_ANCHOR_X + orb.y * TWIN_ANCHOR_Y;
      const idx: 0 | 1 = proj < 0 ? 0 : 1;
      orb.coreIndex = idx;
      if (idx === 0) countA++;
      else countB++;
    }

    // Ensure both counter-rotating cores have starter docked crystals so the Boss arena immediately comes alive
    if (countA < 3) {
      const needed = 3 - countA;
      const seedEls: OrbElement[] = ['ruby', 'sapphire', 'emerald'];
      for (let i = 0; i < needed; i++) {
        const a = -Math.PI * 0.75 + (i - 1) * 1.15;
        const lx = Math.cos(a) * targetCoreR;
        const ly = Math.sin(a) * targetCoreR;
        this.orbs.push({
          id: this.nextOrbId++,
          element: seedEls[(i + this.wave) % seedEls.length],
          special: 'none',
          state: 'docked',
          coreIndex: 0,
          x: -TWIN_ANCHOR_X * this.twinSplit + lx,
          y: -TWIN_ANCHOR_Y * this.twinSplit + ly,
          lx,
          ly,
          vx: 0,
          vy: 0,
          radius: ORB_RADIUS,
          spawnAngle: a,
          isSupernova: false,
          pulse: 0.7,
          flash: 0.4,
          age: 0,
        });
      }
    }
    if (countB < 3) {
      const needed = 3 - countB;
      const seedEls: OrbElement[] = ['topaz', 'ruby', 'amethyst'];
      for (let i = 0; i < needed; i++) {
        const a = Math.PI * 0.25 + (i - 1) * 1.15;
        const lx = Math.cos(a) * targetCoreR;
        const ly = Math.sin(a) * targetCoreR;
        this.orbs.push({
          id: this.nextOrbId++,
          element: seedEls[(i + this.wave) % seedEls.length],
          special: 'none',
          state: 'docked',
          coreIndex: 1,
          x: TWIN_ANCHOR_X * this.twinSplit + lx,
          y: TWIN_ANCHOR_Y * this.twinSplit + ly,
          lx,
          ly,
          vx: 0,
          vy: 0,
          radius: ORB_RADIUS,
          spawnAngle: a,
          isSupernova: false,
          pulse: 0.7,
          flash: 0.4,
          age: 0,
        });
      }
    }

    this.syncDockedWorldPositions();
    this.addShockwave(0, 0, CORE_RADIUS, SPAWN_RADIUS * 1.12, '#f59e0b', 0.85, 5.5);
    this.addShockwave(0, 0, DANGER_RADIUS, CORE_RADIUS, '#ff5266', 0.65, 3.5);
    this.addPopup(0, -56, `WAVE ${this.wave} TWIN CORES`, `CLEAR ${this.waveTarget} ORBS · BRIDGE x2`, '#fbbf24', 1.32);
    this.corePulse = 1.0;
    this.trauma = Math.min(1, Math.max(this.trauma, 0.48));
    this.callbacks.onTwinWarning?.(this.wave);
    this.callbacks.onBinarySurge?.(this.wave);
  }

  setRepel(requested: boolean): void {
    if (this.phase !== 'playing' || this.defeatBeatTimer >= 0) {
      if (this.repelActive) {
        this.repelActive = false;
        this.callbacks.onRepelToggle?.(false);
      }
      this.repelRequested = false;
      return;
    }
    this.repelRequested = requested;
    if (requested && this.repelCharge > 0.08 && !this.repelActive) {
      this.repelActive = true;
      this.repelWaveTimer = 0;
      this.callbacks.onRepelToggle?.(true);
      if (this.twinSplit > 0.15) {
        const [cA, cB] = this.getCorePositions();
        const r = this.getCoreRadius();
        this.addShockwave(cA.x, cA.y, r, TWIN_STADIUM_RADIUS * 0.96, '#7ce8ff', 0.44, 3);
        this.addShockwave(cB.x, cB.y, r, TWIN_STADIUM_RADIUS * 0.96, '#7ce8ff', 0.44, 3);
      } else {
        this.addShockwave(0, 0, CORE_RADIUS, DANGER_RADIUS * 0.92, '#7ce8ff', 0.42, 3);
      }
    } else if (!requested && this.repelActive) {
      this.repelActive = false;
      this.callbacks.onRepelToggle?.(false);
    }
  }

  isBinarySurgeWave(waveNum = this.wave): boolean {
    return waveNum > 0 && waveNum % 5 === 0;
  }

  getActiveElements(): OrbElement[] {
    return this.wave >= 3 ? ALL_ELEMENTS : BASE_ELEMENTS;
  }

  computeWaveTarget(waveNum: number): number {
    if (this.isBinarySurgeWave(waveNum)) {
      const bossIndex = Math.max(0, Math.floor(waveNum / 5) - 1);
      return 25 + bossIndex * 5;
    }
    return 14 + (waveNum - 1) * 5;
  }

  getGravitySpeed(): number {
    const base = Math.min(136, 56 + (this.wave - 1) * 7.5);
    return this.isBinarySurgeWave() ? base * 1.06 : base;
  }

  getSpawnInterval(): number {
    const base = Math.max(0.9, 2.02 - (this.wave - 1) * 0.11);
    return this.isBinarySurgeWave() ? base * 1.28 : base;
  }

  /**
   * Advances the entire simulation by rawDt seconds (clamped to <= 0.05s).
   */
  step(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (dt === 0) return;

    if (this.phase === 'title') {
      this.elapsed += dt;
      this.clusterAngle += (0.28 + this.titleCursorAngle * 0.4) * dt;
      this.syncDockedWorldPositions();
      for (const orb of this.orbs) {
        orb.age += dt;
      }
      this.updateVisualEffects(dt);
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    // Visual effects always tick in real dt even during hitstop
    this.updateVisualEffects(dt);

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    // Defeat beat countdown before switching to Game Over modal
    if (this.defeatBeatTimer >= 0) {
      this.defeatBeatTimer -= dt;
      this.trauma = Math.max(this.trauma, 0.35);
      if (this.defeatBeatTimer <= 0) {
        this.finalizeGameOver();
      }
      return;
    }

    this.elapsed += dt;

    // Smoothly morph between unified Single Core (0) and counter-rotating Twin Cores (1)
    const targetSplit = this.isBinarySurgeWave() ? 1 : 0;
    if (this.twinSplit < targetSplit) {
      this.twinSplit = Math.min(targetSplit, this.twinSplit + dt * 1.55);
    } else if (this.twinSplit > targetSplit) {
      this.twinSplit = Math.max(targetSplit, this.twinSplit - dt * 4.2);
    }

    if (this.twinWarningTimer > 0) {
      this.twinWarningTimer = Math.max(0, this.twinWarningTimer - dt);
    }
    if (this.feverRemaining > 0) {
      this.feverRemaining = Math.max(0, this.feverRemaining - dt);
    }
    if (this.twinImplosionTimer > 0) {
      this.twinImplosionTimer = Math.max(0, this.twinImplosionTimer - dt);
    }
    if (this.bridgeFlashTimer > 0) {
      this.bridgeFlashTimer = Math.max(0, this.bridgeFlashTimer - dt);
    }

    // Smooth angular velocity inertia & damping (counter-rotates Core B during Twin Core waves)
    let rotatedThisFrame = false;
    if (Math.abs(this.clusterAngularVel) > 0.001) {
      const dAngle = this.clusterAngularVel * dt;
      this.clusterAngle += dAngle;
      if (this.isBinarySurgeWave() || this.twinSplit > 0.02) {
        this.clusterAngleB -= dAngle;
      } else {
        this.clusterAngleB = this.clusterAngle;
      }
      rotatedThisFrame = true;
      const damp = Math.exp(-9.5 * dt);
      this.clusterAngularVel *= damp;
      if (Math.abs(this.clusterAngularVel) < 0.002) {
        this.clusterAngularVel = 0;
      }
    }

    // Repel pulse energy & synchronized Dual-Core polarity waves
    if (this.repelActive) {
      this.repelCharge = Math.max(0, this.repelCharge - this.repelDrainRate * dt);
      this.repelWaveTimer -= dt;
      if (this.repelWaveTimer <= 0) {
        this.repelWaveTimer = 0.28;
        if (this.twinSplit > 0.15) {
          const [cA, cB] = this.getCorePositions();
          const cr = this.getCoreRadius();
          this.addShockwave(cA.x, cA.y, cr + 3, TWIN_STADIUM_RADIUS * 0.98, '#7ce8ff', 0.44, 2.5);
          this.addShockwave(cB.x, cB.y, cr + 3, TWIN_STADIUM_RADIUS * 0.98, '#7ce8ff', 0.44, 2.5);
        } else {
          this.addShockwave(0, 0, CORE_RADIUS + 4, DANGER_RADIUS * 0.96, '#7ce8ff', 0.44, 2.5);
        }
      }
      if (this.repelCharge <= 0.001) {
        this.repelActive = false;
        this.repelRequested = false;
        this.callbacks.onRepelToggle?.(false);
      }
    } else {
      this.repelCharge = Math.min(1, this.repelCharge + this.repelRechargeRate * dt);
      if (this.repelRequested && this.repelCharge > 0.14) {
        this.repelActive = true;
        this.callbacks.onRepelToggle?.(true);
      }
    }

    // Cryo Time Freeze timer
    if (this.freezeRemaining > 0) {
      this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);
    }

    // Combo multiplier bar decay (held full while Fever Multiplier is active)
    if (this.feverRemaining > 0) {
      this.comboTimer = this.comboMaxDuration;
    } else if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboMultiplier = 1;
      }
    }

    // Active cascade chain decay
    if (this.chainResetTimer > 0) {
      this.chainResetTimer = Math.max(0, this.chainResetTimer - dt);
      if (this.chainResetTimer === 0) {
        this.activeChain = 0;
      }
    }

    // Spawning incoming orbs (paused during Time Freeze)
    if (this.freezeRemaining <= 0) {
      this.spawnTimer -= dt;
      const incomingCount = this.orbs.filter((o) => o.state === 'incoming').length;
      if (this.spawnTimer <= 0 && incomingCount < 7) {
        if (this.isBinarySurgeWave()) {
          this.spawnBinaryPair();
        } else {
          this.spawnIncomingOrb();
        }
        this.spawnTimer = this.getSpawnInterval();
      }
    }

    // Update incoming orb physics (dynamic nearest-core radial gravity or Dual Repel push)
    let dockedAnyThisFrame = false;
    const gravitySpeed = this.getGravitySpeed();
    const [coreA, coreB] = this.getCorePositions();
    const coreRadius = this.getCoreRadius();

    for (const orb of this.orbs) {
      orb.age += dt;
      if (orb.pulse > 0) orb.pulse = Math.max(0, orb.pulse - dt * 2.8);
      if (orb.flash > 0) orb.flash = Math.max(0, orb.flash - dt * 5.0);

      if (orb.state !== 'incoming') continue;
      if (this.freezeRemaining > 0) continue;

      const nearestIdx = this.getNearestCoreIndex(orb.x, orb.y);
      const targetCore = nearestIdx === 0 ? coreA : coreB;
      const rx = orb.x - targetCore.x;
      const ry = orb.y - targetCore.y;
      const dist = Math.hypot(rx, ry) || 0.001;
      const nx = rx / dist;
      const ny = ry / dist;

      if (this.repelActive) {
        // Push incoming orbs outward from whichever singularity exerts stronger pull
        const pushSpeed = 115;
        orb.vx += (nx * pushSpeed - orb.vx) * Math.min(1, dt * 8);
        orb.vy += (ny * pushSpeed - orb.vy) * Math.min(1, dt * 8);
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;

        // Soft cap at spawn perimeter so orbs remain visible on screen
        const worldDist = Math.hypot(orb.x, orb.y);
        if (worldDist > SPAWN_RADIUS + 8) {
          const clampScale = (SPAWN_RADIUS + 8) / worldDist;
          orb.x *= clampScale;
          orb.y *= clampScale;
          orb.vx *= 0.2;
          orb.vy *= 0.2;
        }
      } else {
        // Pull radially toward nearest core with smooth acceleration
        const targetVx = -nx * gravitySpeed;
        const targetVy = -ny * gravitySpeed;
        orb.vx += (targetVx - orb.vx) * Math.min(1, dt * 6.5);
        orb.vy += (targetVy - orb.vy) * Math.min(1, dt * 6.5);
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;
      }
    }

    // Relax docked clusters in core-local coordinates and sync world coordinates
    this.relaxDockedCluster(dt);
    this.syncDockedWorldPositions();

    // Check incoming collisions with either Core or any Docked orb
    if (this.freezeRemaining <= 0) {
      const dockedOrbs = this.orbs.filter((o) => o.state === 'docked');
      for (const orb of this.orbs) {
        if (orb.state !== 'incoming') continue;

        let collided = false;
        let targetCoreIdx: 0 | 1 = this.getNearestCoreIndex(orb.x, orb.y);

        const distA = Math.hypot(orb.x - coreA.x, orb.y - coreA.y);
        if (distA <= coreRadius + orb.radius + 0.8) {
          collided = true;
          targetCoreIdx = 0;
        } else if (this.twinSplit > 0.05) {
          const distB = Math.hypot(orb.x - coreB.x, orb.y - coreB.y);
          if (distB <= coreRadius + orb.radius + 0.8) {
            collided = true;
            targetCoreIdx = 1;
          }
        }

        if (!collided) {
          for (const d of dockedOrbs) {
            const dx = orb.x - d.x;
            const dy = orb.y - d.y;
            const minD = orb.radius + d.radius + 1.2;
            if (dx * dx + dy * dy <= minD * minD) {
              collided = true;
              targetCoreIdx = this.twinSplit > 0.05 ? (d.coreIndex ?? 0) : 0;
              break;
            }
          }
        }

        if (collided) {
          this.dockOrb(orb, targetCoreIdx);
          dockedOrbs.push(orb);
          dockedAnyThisFrame = true;
        }
      }
    }

    // Immediate merge check on dock, counter-rotation bridge sweep, or delayed cascade repack
    if (dockedAnyThisFrame) {
      this.relaxDockedCluster(dt * 1.5);
      this.syncDockedWorldPositions();
      this.resolveMerges();
    } else if (rotatedThisFrame && this.isBinarySurgeWave() && this.twinSplit > 0.35) {
      this.resolveMerges();
    } else if (this.repackMergeTimer >= 0) {
      this.repackMergeTimer -= dt;
      if (this.repackMergeTimer <= 0) {
        this.repackMergeTimer = -1;
        this.resolveMerges();
      }
    }

    // Check Event Horizon Danger Boundary breach
    this.updateDangerCheck(dt);
  }

  private updateVisualEffects(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.corePulse = Math.max(0, this.corePulse - dt * 2.2);
    this.transmuteFlash = Math.max(0, this.transmuteFlash - dt * 2.6);

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].life -= dt;
      if (this.arcs[i].life <= 0) this.arcs.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = sw.maxRadius * (1 - Math.pow(1 - t, 2.2));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y += p.vy * dt;
      p.vy *= Math.exp(-2.8 * dt);
      if (p.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const factor = Math.pow(pt.drag, dt * 60);
      pt.vx *= factor;
      pt.vy *= factor;
    }
  }

  spawnIncomingOrb(
    forcedElement?: OrbElement,
    forcedAngle?: number,
    forcedSpecial?: OrbSpecialKind
  ): Orb {
    const angle = forcedAngle !== undefined ? forcedAngle : this.rng() * Math.PI * 2;
    const special = forcedSpecial ?? this.pickSpecialKind();
    const element = forcedElement ?? this.pickSmartElement();
    const x = Math.cos(angle) * SPAWN_RADIUS;
    const y = Math.sin(angle) * SPAWN_RADIUS;
    const speed = this.getGravitySpeed() * 0.72;

    const orb: Orb = {
      id: this.nextOrbId++,
      element,
      special,
      state: 'incoming',
      x,
      y,
      lx: 0,
      ly: 0,
      vx: -Math.cos(angle) * speed,
      vy: -Math.sin(angle) * speed,
      radius: ORB_RADIUS,
      spawnAngle: angle,
      isSupernova: false,
      pulse: special === 'prism' ? 0.65 : 0.3,
      flash: 0,
      age: 0,
    };
    this.orbs.push(orb);
    return orb;
  }

  /** Spawns a synchronized 180-degree opposite twin pair during Binary Surge waves */
  spawnBinaryPair(forcedAngle?: number): [Orb, Orb] {
    const angle = forcedAngle !== undefined ? forcedAngle : this.rng() * Math.PI * 2;
    const baseElement = this.pickSmartElement();
    const secondIsPrism = this.rng() < 0.18;
    const a = this.spawnIncomingOrb(baseElement, angle, 'none');
    const b = this.spawnIncomingOrb(baseElement, angle + Math.PI, secondIsPrism ? 'prism' : 'none');
    this.addShockwave(0, 0, DANGER_RADIUS - 8, DANGER_RADIUS + 14, '#f59e0b', 0.36, 2.5);
    return [a, b];
  }

  private pickSpecialKind(): OrbSpecialKind {
    // Prismatic Wild Orb: rare iridescent bridge crystal from Wave 2+
    if (this.wave >= 2 && this.rng() < 0.085) {
      return 'prism';
    }
    // Obsidian Lock Orb: volcanic stone obstacle from Wave 4+ (capped at 4 active)
    if (this.wave >= 4) {
      const obsidianCount = this.orbs.filter((o) => o.special === 'obsidian').length;
      if (obsidianCount < 4 && this.rng() < 0.11) {
        return 'obsidian';
      }
    }
    return 'none';
  }

  private pickSmartElement(): OrbElement {
    const pool = this.getActiveElements();
    const docked = this.orbs.filter(
      (o) => o.state === 'docked' && !o.isSupernova && o.special === 'none'
    );
    // 55% chance to pick an element currently present in the cluster for satisfying combo setups
    if (docked.length > 0 && this.rng() < 0.55) {
      const pick = docked[Math.floor(this.rng() * docked.length)];
      if (pool.includes(pick.element)) {
        return pick.element;
      }
    }
    return pool[Math.floor(this.rng() * pool.length)];
  }

  private dockOrb(orb: Orb, coreIndex: 0 | 1 = 0): void {
    const [coreA, coreB] = this.getCorePositions();
    const core = coreIndex === 1 && this.twinSplit > 0.05 ? coreB : coreA;
    const angle = coreIndex === 1 && this.twinSplit > 0.05 ? this.clusterAngleB : this.clusterAngle;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const rx = orb.x - core.x;
    const ry = orb.y - core.y;
    orb.coreIndex = coreIndex;
    orb.lx = rx * cos - ry * sin;
    orb.ly = rx * sin + ry * cos;
    orb.vx = 0;
    orb.vy = 0;
    orb.state = 'docked';
    orb.pulse = 0.75;
    orb.flash = 0.45;

    const burstColor =
      orb.special === 'prism'
        ? '#f5d0fe'
        : orb.special === 'obsidian'
          ? '#a8a29e'
          : ORB_VISUALS[orb.element].arcColor;
    this.spawnParticleBurst(orb.x, orb.y, burstColor, 6, 65, 'spark');
    this.callbacks.onDock?.();
  }

  private relaxDockedCluster(dt: number): void {
    const docked = this.orbs.filter((o) => o.state === 'docked');
    if (docked.length === 0) return;

    const coreRadius = this.getCoreRadius();
    const groups: Orb[][] =
      this.twinSplit > 0.05
        ? [
            docked.filter((o) => (o.coreIndex ?? 0) === 0),
            docked.filter((o) => (o.coreIndex ?? 0) === 1),
          ]
        : [docked];

    const iterations = 4;
    const pullRate = 175 * dt;

    for (const cluster of groups) {
      if (cluster.length === 0) continue;

      for (let iter = 0; iter < iterations; iter++) {
        // 1. Radial magnetic attraction toward assigned core
        for (const orb of cluster) {
          const dist = Math.hypot(orb.lx, orb.ly) || 0.001;
          const minCoreDist = coreRadius + orb.radius;
          if (dist > minCoreDist) {
            const stepPull = Math.min(dist - minCoreDist, pullRate / iterations);
            const ratio = (dist - stepPull) / dist;
            orb.lx *= ratio;
            orb.ly *= ratio;
          } else if (dist < minCoreDist) {
            const ratio = minCoreDist / dist;
            orb.lx *= ratio;
            orb.ly *= ratio;
          }
        }

        // 2. Pairwise soft collision separation within each core's cluster
        for (let i = 0; i < cluster.length; i++) {
          const a = cluster[i];
          for (let j = i + 1; j < cluster.length; j++) {
            const b = cluster[j];
            const dx = b.lx - a.lx;
            const dy = b.ly - a.ly;
            const minDist = a.radius + b.radius + 0.4;
            const distSq = dx * dx + dy * dy;

            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq) || 0.001;
              const overlap = (minDist - dist) * 0.52;
              const nx = dx / dist;
              const ny = dy / dist;

              const distA = Math.hypot(a.lx, a.ly);
              const distB = Math.hypot(b.lx, b.ly);
              const weightA = distA < distB ? 0.35 : 0.65;
              const weightB = 1 - weightA;

              a.lx -= nx * overlap * weightA;
              a.ly -= ny * overlap * weightA;
              b.lx += nx * overlap * weightB;
              b.ly += ny * overlap * weightB;
            } else if (
              !a.isSupernova &&
              !b.isSupernova &&
              a.special !== 'obsidian' &&
              b.special !== 'obsidian' &&
              (a.element === b.element || a.special === 'prism' || b.special === 'prism')
            ) {
              // Subtle magnetic cohesion draws near-touching matching neighbors flush
              const cohesionLimit = (a.radius + b.radius) * 1.48;
              if (distSq < cohesionLimit * cohesionLimit) {
                const dist = Math.sqrt(distSq) || 0.001;
                const gap = dist - minDist;
                const pull = Math.min(gap * 0.35, (28 * dt) / iterations);
                const nx = dx / dist;
                const ny = dy / dist;
                a.lx += nx * pull * 0.5;
                a.ly += ny * pull * 0.5;
                b.lx -= nx * pull * 0.5;
                b.ly -= ny * pull * 0.5;
              }
            }
          }
        }

        // 3. Re-enforce core boundary
        for (const orb of cluster) {
          const dist = Math.hypot(orb.lx, orb.ly) || 0.001;
          const minCoreDist = coreRadius + orb.radius;
          if (dist < minCoreDist) {
            const ratio = minCoreDist / dist;
            orb.lx *= ratio;
            orb.ly *= ratio;
          }
        }
      }
    }
  }

  syncDockedWorldPositions(): void {
    const [coreA, coreB] = this.getCorePositions();
    const cosA = Math.cos(this.clusterAngle);
    const sinA = Math.sin(this.clusterAngle);
    const cosB = Math.cos(this.clusterAngleB);
    const sinB = Math.sin(this.clusterAngleB);
    const isDual = this.twinSplit > 0.02;

    for (const orb of this.orbs) {
      if (orb.state === 'docked') {
        if (isDual && (orb.coreIndex ?? 0) === 1) {
          orb.x = coreB.x + (orb.lx * cosB - orb.ly * sinB);
          orb.y = coreB.y + (orb.lx * sinB + orb.ly * cosB);
        } else {
          orb.x = coreA.x + (orb.lx * cosA - orb.ly * sinA);
          orb.y = coreA.y + (orb.lx * sinA + orb.ly * cosA);
        }
      }
    }
  }

  /**
   * Computes magnetic snap previews for incoming orbs approaching either cluster.
   * Projects each incoming orb along its radial gravity lane toward its nearest core.
   */
  getSnapPreviews(): SnapPreview[] {
    if (this.phase !== 'playing') return [];

    const docked = this.orbs.filter((o) => o.state === 'docked');
    if (docked.length === 0) return [];

    const [coreA, coreB] = this.getCorePositions();
    const coreRadius = this.getCoreRadius();
    const previews: SnapPreview[] = [];

    for (const incoming of this.orbs) {
      if (incoming.state !== 'incoming' || incoming.special === 'obsidian') continue;

      const worldDist = Math.hypot(incoming.x, incoming.y);
      if (worldDist > SPAWN_RADIUS + 18) continue;

      const nearestIdx = this.getNearestCoreIndex(incoming.x, incoming.y);
      const targetCore = nearestIdx === 0 ? coreA : coreB;
      const toCoreX = targetCore.x - incoming.x;
      const toCoreY = targetCore.y - incoming.y;
      const dist = Math.hypot(toCoreX, toCoreY);
      if (dist <= coreRadius + incoming.radius) continue;

      const dx = toCoreX / dist;
      const dy = toCoreY / dist;

      // Find earliest collision along inward ray against docked orbs
      let bestHit: Orb | null = null;
      let bestT = dist - (coreRadius + incoming.radius);

      for (const d of docked) {
        const vx = d.x - incoming.x;
        const vy = d.y - incoming.y;
        const tProj = vx * dx + vy * dy;
        if (tProj <= 0) continue;

        const rSum = incoming.radius + d.radius + 1.4;
        const perpSq = vx * vx + vy * vy - tProj * tProj;
        if (perpSq > rSum * rSum) continue;

        const tHit = tProj - Math.sqrt(Math.max(0, rSum * rSum - perpSq));
        if (tHit > 0 && tHit < bestT) {
          bestT = tHit;
          bestHit = d;
        }
      }

      if (!bestHit || bestHit.isSupernova || bestHit.special === 'obsidian') continue;

      const isCompatible =
        incoming.special === 'prism' ||
        bestHit.special === 'prism' ||
        bestHit.element === incoming.element;

      if (!isCompatible) continue;

      const landingX = incoming.x + dx * bestT;
      const landingY = incoming.y + dy * bestT;
      const matchElement: OrbElement =
        incoming.special !== 'prism'
          ? incoming.element
          : bestHit.special !== 'prism'
            ? bestHit.element
            : incoming.element;

      // BFS all docked orbs of matching color (or prism) connected to bestHit
      const mergeable = docked.filter(
        (o) =>
          !o.isSupernova &&
          o.special !== 'obsidian' &&
          (o.special === 'prism' || o.element === matchElement)
      );

      const visited = new Set<number>([bestHit.id]);
      const queue: Orb[] = [bestHit];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const cand of mergeable) {
          if (visited.has(cand.id)) continue;
          const ox = cand.x - curr.x;
          const oy = cand.y - curr.y;
          const crossCore =
            this.twinSplit > 0.15 && (curr.coreIndex ?? 0) !== (cand.coreIndex ?? 0);
          const limit = (curr.radius + cand.radius) * (crossCore ? 1.32 : 1.24);
          if (ox * ox + oy * oy <= limit * limit) {
            visited.add(cand.id);
            queue.push(cand);
          }
        }
      }

      const matchedOrbIds = [...visited];
      const projectedSize = matchedOrbIds.length + 1;
      const color =
        incoming.special === 'prism' ? '#f0abfc' : ORB_VISUALS[matchElement].arcColor;

      previews.push({
        incomingId: incoming.id,
        targetOrbId: bestHit.id,
        landingX,
        landingY,
        matchedOrbIds,
        willMerge: projectedSize >= 3,
        willForgeSupernova: projectedSize >= 5,
        color,
      });
    }

    return previews;
  }

  /**
   * Finds connected components of >=3 matching docked orbs (with Prismatic Wild
   * bridging), fuses them, and shatters any adjacent Obsidian Lock Orbs.
   */
  resolveMerges(): number {
    const mergeable = this.orbs.filter(
      (o) => o.state === 'docked' && !o.isSupernova && o.special !== 'obsidian'
    );
    if (mergeable.length < 3) return 0;

    interface MergeGroup {
      element: OrbElement;
      orbs: Orb[];
      hasPrism: boolean;
    }

    const groupsToMerge: MergeGroup[] = [];
    const seenGroupKeys = new Set<string>();

    // Evaluate each elemental subgraph allowing Prismatic Wild Orbs to bridge colors
    for (const color of ALL_ELEMENTS) {
      const candidates = mergeable.filter((o) => o.element === color || o.special === 'prism');
      if (candidates.length < 3) continue;

      const visited = new Set<number>();
      for (const startOrb of candidates) {
        if (visited.has(startOrb.id)) continue;

        const component: Orb[] = [];
        const queue: Orb[] = [startOrb];
        visited.add(startOrb.id);

        while (queue.length > 0) {
          const curr = queue.shift()!;
          component.push(curr);

          for (const cand of candidates) {
            if (visited.has(cand.id)) continue;
            const dx = cand.x - curr.x;
            const dy = cand.y - curr.y;
            const crossCore =
              this.twinSplit > 0.15 && (curr.coreIndex ?? 0) !== (cand.coreIndex ?? 0);
            const touchLimit = (curr.radius + cand.radius) * (crossCore ? 1.32 : 1.2);
            if (dx * dx + dy * dy <= touchLimit * touchLimit) {
              visited.add(cand.id);
              queue.push(cand);
            }
          }
        }

        const hasColorOrb = component.some((o) => o.special !== 'prism' && o.element === color);
        if (component.length >= 3 && hasColorOrb) {
          const key = component
            .map((o) => o.id)
            .sort((a, b) => a - b)
            .join(',');
          if (!seenGroupKeys.has(key)) {
            seenGroupKeys.add(key);
            groupsToMerge.push({
              element: color,
              orbs: component,
              hasPrism: component.some((o) => o.special === 'prism'),
            });
          }
        }
      }
    }

    // Edge case: 3+ pure Prismatic Wild Orbs touching with no elemental neighbors
    if (groupsToMerge.length === 0) {
      const prisms = mergeable.filter((o) => o.special === 'prism');
      if (prisms.length >= 3) {
        const visited = new Set<number>();
        for (const startOrb of prisms) {
          if (visited.has(startOrb.id)) continue;
          const comp: Orb[] = [];
          const q: Orb[] = [startOrb];
          visited.add(startOrb.id);
          while (q.length > 0) {
            const curr = q.shift()!;
            comp.push(curr);
            for (const cand of prisms) {
              if (visited.has(cand.id)) continue;
              const dx = cand.x - curr.x;
              const dy = cand.y - curr.y;
              const crossCore =
                this.twinSplit > 0.15 && (curr.coreIndex ?? 0) !== (cand.coreIndex ?? 0);
              const touchLimit = (curr.radius + cand.radius) * (crossCore ? 1.32 : 1.2);
              if (dx * dx + dy * dy <= touchLimit * touchLimit) {
                visited.add(cand.id);
                q.push(cand);
              }
            }
          }
          if (comp.length >= 3) {
            groupsToMerge.push({ element: comp[0].element, orbs: comp, hasPrism: true });
          }
        }
      }
    }

    if (groupsToMerge.length === 0) return 0;

    const idsToRemove = new Set<number>();
    const mergedOrbsAll: Orb[] = [];
    const surgeMultiplier = this.isBinarySurgeWave() ? 2 : 1;
    const feverMultiplier = this.feverRemaining > 0 ? 2 : 1;
    const [coreA, coreB] = this.getCorePositions();
    const coreRadius = this.getCoreRadius();

    for (const { element, orbs: group, hasPrism } of groupsToMerge) {
      const count = group.length;
      const hasCoreA = group.some((o) => (o.coreIndex ?? 0) === 0);
      const hasCoreB = group.some((o) => (o.coreIndex ?? 0) === 1);
      const isBinaryBridge = this.isBinarySurgeWave() && hasCoreA && hasCoreB;
      const bridgeMultiplier = isBinaryBridge ? 2 : 1;

      this.totalMerges += 1;
      this.activeChain += 1;
      this.chainResetTimer = 1.15;
      if (this.activeChain > this.maxChain) {
        this.maxChain = this.activeChain;
      }

      // Refresh and boost combo multiplier bar
      this.comboTimer = this.comboMaxDuration;
      if (this.activeChain >= 2 || count >= 4 || hasPrism || isBinaryBridge) {
        this.comboMultiplier = Math.min(5, this.comboMultiplier + 1);
      }

      const vis = ORB_VISUALS[element];

      let cx = 0;
      let cy = 0;
      let coreACount = 0;
      let coreBCount = 0;
      for (const orb of group) {
        cx += orb.x;
        cy += orb.y;
        if ((orb.coreIndex ?? 0) === 1) coreBCount++;
        else coreACount++;
        if (!idsToRemove.has(orb.id)) {
          idsToRemove.add(orb.id);
          mergedOrbsAll.push(orb);
        }
      }
      cx /= count;
      cy /= count;

      for (let i = 0; i < group.length; i++) {
        const a = group[i];
        const b = group[(i + 1) % group.length];
        this.arcs.push({
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          color: isBinaryBridge ? '#fde047' : hasPrism ? '#f0abfc' : vis.arcColor,
          life: isBinaryBridge ? 0.52 : 0.36,
          maxLife: isBinaryBridge ? 0.52 : 0.36,
          seed: this.rng() * 1000,
        });
        this.spawnParticleBurst(
          a.x,
          a.y,
          isBinaryBridge ? '#fde047' : a.special === 'prism' ? '#f5d0fe' : vis.core,
          isBinaryBridge ? 9 : 7,
          isBinaryBridge ? 160 : 135,
          'shard'
        );
        this.spawnParticleBurst(a.x, a.y, vis.highlight, 4, 95, 'spark');
      }

      if (isBinaryBridge) {
        this.bridgeFlashTimer = 0.7;
        this.arcs.push(
          {
            x1: coreA.x,
            y1: coreA.y,
            x2: coreB.x,
            y2: coreB.y,
            color: '#38bdf8',
            life: 0.55,
            maxLife: 0.55,
            seed: this.rng() * 1000,
          },
          {
            x1: coreA.x,
            y1: coreA.y,
            x2: coreB.x,
            y2: coreB.y,
            color: '#fde047',
            life: 0.5,
            maxLife: 0.5,
            seed: this.rng() * 1000 + 77,
          }
        );
        this.addShockwave(0, 0, 14, 140, '#fde047', 0.48, 4.2);
        this.callbacks.onBinaryBridge?.();
      }

      this.addShockwave(
        cx,
        cy,
        10,
        62 + count * 12,
        isBinaryBridge ? '#fde047' : hasPrism ? '#f0abfc' : vis.arcColor,
        0.38,
        3.2
      );

      const sizeBonus = count >= 5 ? 2.0 : count === 4 ? 1.5 : 1.0;
      const prismBonus = hasPrism ? 1.25 : 1.0;
      const gainedScore = Math.round(
        count *
          100 *
          sizeBonus *
          prismBonus *
          this.comboMultiplier *
          this.activeChain *
          surgeMultiplier *
          bridgeMultiplier *
          feverMultiplier
      );
      const gainedCoins =
        Math.max(1, Math.floor(count * 0.8) + (this.activeChain > 1 ? this.activeChain : 0)) *
        surgeMultiplier *
        bridgeMultiplier;

      this.addScore(gainedScore);
      this.addCoins(gainedCoins);
      this.waveProgress += count;

      const forgedSupernova = count >= 5;
      if (forgedSupernova) {
        const starCoreIdx: 0 | 1 = this.twinSplit > 0.05 && coreBCount > coreACount ? 1 : 0;
        const starCore = starCoreIdx === 1 ? coreB : coreA;
        const starAngle = starCoreIdx === 1 ? this.clusterAngleB : this.clusterAngle;
        const cos = Math.cos(-starAngle);
        const sin = Math.sin(-starAngle);
        const rx = cx - starCore.x;
        const ry = cy - starCore.y;
        const localX = rx * cos - ry * sin;
        const localY = rx * sin + ry * cos;
        const cDist = Math.hypot(localX, localY) || 1;
        const clampedDist = Math.max(coreRadius + ORB_RADIUS + 2, cDist);
        const nlx = (localX / cDist) * clampedDist;
        const nly = (localY / cDist) * clampedDist;

        const starOrb: Orb = {
          id: this.nextOrbId++,
          element,
          special: 'none',
          state: 'docked',
          coreIndex: starCoreIdx,
          x: cx,
          y: cy,
          lx: nlx,
          ly: nly,
          vx: 0,
          vy: 0,
          radius: ORB_RADIUS * 1.12,
          spawnAngle: Math.atan2(nly, nlx),
          isSupernova: true,
          pulse: 1.0,
          flash: 1.0,
          age: 0,
        };
        this.orbs.push(starOrb);
        this.addShockwave(cx, cy, 14, 150, '#fff2a6', 0.55, 4);
        this.addPopup(
          cx,
          cy - 14,
          `+${gainedScore}`,
          isBinaryBridge ? 'BINARY BRIDGE SUPERNOVA!' : 'SUPERNOVA FORGED!',
          '#ffe37a',
          1.28
        );
        this.trauma = Math.min(1, this.trauma + 0.52);
        this.hitstop = Math.max(this.hitstop, 0.055);
      } else {
        const chainLabel = isBinaryBridge
          ? 'BINARY BRIDGE x2!'
          : this.activeChain >= 2
            ? `CHAIN x${this.activeChain}!`
            : hasPrism
              ? 'PRISM BRIDGE!'
              : count >= 4
                ? 'MEGA MERGE!'
                : this.feverRemaining > 0
                  ? 'FEVER x2!'
                  : undefined;
        this.addPopup(
          cx,
          cy,
          `+${gainedScore}`,
          chainLabel,
          isBinaryBridge
            ? '#fde047'
            : hasPrism
              ? '#f5d0fe'
              : this.activeChain >= 2
                ? '#ffe078'
                : vis.highlight,
          isBinaryBridge ? 1.3 : this.activeChain >= 2 || hasPrism ? 1.18 : 1.0
        );
        this.trauma = Math.min(
          1,
          this.trauma + (isBinaryBridge ? 0.38 : 0.18) + count * 0.05 + this.activeChain * 0.06
        );
        this.hitstop = Math.max(
          this.hitstop,
          isBinaryBridge || count >= 4 || this.activeChain >= 2 ? 0.042 : 0.018
        );
      }

      this.corePulse = isBinaryBridge ? 1.0 : 0.7;
      this.callbacks.onMerge?.(count, this.activeChain, forgedSupernova);
    }

    // Shatter any docked Obsidian Lock Orbs adjacent to merged orbs (using world coordinates)
    const shatteredObsidian: Orb[] = [];
    for (const candidate of this.orbs) {
      if (candidate.state !== 'docked' || candidate.special !== 'obsidian') continue;
      const touchingMerge = mergedOrbsAll.some((m) => {
        const dx = candidate.x - m.x;
        const dy = candidate.y - m.y;
        const shatterDist = (candidate.radius + m.radius) * 1.38;
        return dx * dx + dy * dy <= shatterDist * shatterDist;
      });
      if (touchingMerge) {
        shatteredObsidian.push(candidate);
        idsToRemove.add(candidate.id);
      }
    }

    if (shatteredObsidian.length > 0) {
      for (const lock of shatteredObsidian) {
        const bonus = 250 * this.comboMultiplier * surgeMultiplier * feverMultiplier;
        this.addScore(bonus);
        this.addCoins(4 * surgeMultiplier);
        this.waveProgress += 1;
        this.spawnParticleBurst(lock.x, lock.y, '#d6d3d1', 10, 150, 'shard');
        this.spawnParticleBurst(lock.x, lock.y, '#f59e0b', 6, 120, 'spark');
        this.addShockwave(lock.x, lock.y, 10, 68, '#f59e0b', 0.36, 3);
        this.addPopup(lock.x, lock.y - 8, `+${bonus}`, 'LOCK SHATTERED!', '#fbbf24', 1.14);
      }
      this.obsidianShatters += shatteredObsidian.length;
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.callbacks.onObsidianShatter?.(shatteredObsidian.length);
    }

    const totalCleared = idsToRemove.size;

    // Remove merged and shattered orbs
    this.orbs = this.orbs.filter((o) => !idsToRemove.has(o.id));
    this.syncDockedWorldPositions();

    // Schedule repack cascade merge check
    this.repackMergeTimer = 0.24;

    // Check Orbital Surge wave completion
    this.checkWaveEscalation();

    return totalCleared;
  }

  /**
   * Attempts to detonate a Supernova Star at arena world coordinates (wx, wy).
   * Returns true if a Supernova was tapped and detonated.
   */
  triggerSupernovaAt(wx: number, wy: number): boolean {
    if (this.phase !== 'playing' || this.defeatBeatTimer >= 0) return false;
    const hitStar = this.orbs.find((o) => {
      if (!o.isSupernova) return false;
      const dx = o.x - wx;
      const dy = o.y - wy;
      const hitRadius = o.radius * 2.2;
      return dx * dx + dy * dy <= hitRadius * hitRadius;
    });
    if (!hitStar) return false;
    return this.detonateSupernova(hitStar);
  }

  /** Detonates the first available Supernova Star (used by keyboard shortcut 'E') */
  triggerAnySupernova(): boolean {
    if (this.phase !== 'playing' || this.defeatBeatTimer >= 0) return false;
    const star = this.orbs.find((o) => o.isSupernova);
    if (!star) return false;
    return this.detonateSupernova(star);
  }

  detonateSupernova(star: Orb): boolean {
    const targetElement = star.element;
    const vis = ORB_VISUALS[targetElement];

    const baseVictims = this.orbs.filter(
      (o) =>
        o.id === star.id ||
        (o.special !== 'obsidian' && (o.element === targetElement || o.special === 'prism'))
    );
    const victimIds = new Set(baseVictims.map((v) => v.id));

    // Also shatter any Obsidian Lock Orbs caught near the Supernova shockwave
    for (const lock of this.orbs) {
      if (lock.special !== 'obsidian' || victimIds.has(lock.id)) continue;
      const nearVictim = baseVictims.some((v) => {
        const dx = lock.x - v.x;
        const dy = lock.y - v.y;
        return dx * dx + dy * dy <= Math.pow((lock.radius + v.radius) * 1.6, 2);
      });
      if (nearVictim) {
        victimIds.add(lock.id);
      }
    }

    const victims = this.orbs.filter((o) => victimIds.has(o.id));

    for (const v of victims) {
      this.arcs.push({
        x1: star.x,
        y1: star.y,
        x2: v.x,
        y2: v.y,
        color: '#fff4b8',
        life: 0.45,
        maxLife: 0.45,
        seed: this.rng() * 1000,
      });
      this.spawnParticleBurst(v.x, v.y, v.special === 'obsidian' ? '#d6d3d1' : vis.core, 10, 175, 'shard');
      this.spawnParticleBurst(v.x, v.y, '#fff7cc', 5, 130, 'spark');
    }

    this.orbs = this.orbs.filter((o) => !victimIds.has(o.id));
    this.supernovasTriggered += 1;
    this.comboTimer = this.comboMaxDuration;
    this.comboMultiplier = Math.min(5, this.comboMultiplier + 1);

    const surgeMultiplier = this.isBinarySurgeWave() ? 2 : 1;
    const cleared = victims.length;
    const gainedScore = Math.round((cleared * 160 + 250) * this.comboMultiplier * surgeMultiplier);
    const gainedCoins = Math.max(4, cleared * 2) * surgeMultiplier;

    this.addScore(gainedScore);
    this.addCoins(gainedCoins);
    this.waveProgress += cleared;

    this.addShockwave(star.x, star.y, 12, SPAWN_RADIUS * 1.15, '#fff0a6', 0.62, 5.5);
    this.addShockwave(0, 0, CORE_RADIUS, SPAWN_RADIUS, vis.arcColor, 0.5, 3.5);
    this.addPopup(star.x, star.y, `+${gainedScore}`, `SUPERNOVA RING x${cleared}!`, '#ffe680', 1.32);

    this.trauma = 0.85;
    this.hitstop = 0.065;
    this.corePulse = 1.0;
    this.repackMergeTimer = 0.25;

    const shatteredInBlast = victims.filter((v) => v.special === 'obsidian').length;
    if (shatteredInBlast > 0) {
      this.obsidianShatters += shatteredInBlast;
      this.callbacks.onObsidianShatter?.(shatteredInBlast);
    }

    this.callbacks.onSupernova?.(cleared);
    this.checkWaveEscalation();
    return true;
  }

  /**
   * Triggers one of the 3 tactical boosters if charge > 0.
   * Returns true if activated.
   */
  activateBooster(id: BoosterId): boolean {
    if (this.phase !== 'playing' || this.defeatBeatTimer >= 0) return false;
    if (this.boosters[id] <= 0) return false;

    this.boosters[id] -= 1;

    if (id === 'black_hole') {
      // Vaporize all orbs near or beyond the Danger Boundary (or outermost 5 if arena is quiet)
      const [cA, cB] = this.getCorePositions();
      const dangerThreshold = this.getDangerRadius() * 0.56;
      const orbDist = (o: Orb) => distPointToSegment(o.x, o.y, cA.x, cA.y, cB.x, cB.y);
      let targets = this.orbs.filter((o) => orbDist(o) >= dangerThreshold);
      if (targets.length === 0 && this.orbs.length > 0) {
        targets = [...this.orbs].sort((a, b) => orbDist(b) - orbDist(a)).slice(0, 5);
      }

      const targetIds = new Set(targets.map((o) => o.id));
      for (const t of targets) {
        const vis = ORB_VISUALS[t.element];
        this.spawnParticleBurst(t.x, t.y, '#c77dff', 9, 160, 'shard');
        this.spawnParticleBurst(t.x, t.y, vis.highlight, 4, 110, 'spark');
      }

      this.orbs = this.orbs.filter((o) => !targetIds.has(o.id));
      this.dangerTimer = 0;

      const gained = targets.length * 120 + 200;
      this.addScore(gained);
      this.waveProgress += targets.length;
      this.addShockwave(0, 0, DANGER_RADIUS, SPAWN_RADIUS + 20, '#c77dff', 0.65, 6);
      this.addShockwave(0, 0, CORE_RADIUS, DANGER_RADIUS, '#ffe28a', 0.5, 3);
      this.addPopup(0, -48, `+${gained}`, 'BLACK HOLE PURGE!', '#d9a1ff', 1.24);
      this.trauma = 0.78;
      this.hitstop = 0.055;
      this.repackMergeTimer = 0.22;
      this.checkWaveEscalation();
    } else if (id === 'transmute') {
      // Convert all orbs of one present color into the most plentiful color for an instant mega-chain
      const counts = new Map<OrbElement, number>();
      for (const orb of this.orbs) {
        if (orb.isSupernova || orb.special !== 'none') continue;
        counts.set(orb.element, (counts.get(orb.element) ?? 0) + 1);
      }
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);

      if (sorted.length >= 2) {
        const targetColor = sorted[0][0];
        const sourceColor = sorted[1][0];
        const targetVis = ORB_VISUALS[targetColor];

        const [cA, cB] = this.getCorePositions();
        let converted = 0;
        for (const orb of this.orbs) {
          if (!orb.isSupernova && orb.special === 'none' && orb.element === sourceColor) {
            orb.element = targetColor;
            orb.flash = 1.0;
            orb.pulse = 0.9;
            converted += 1;
            const origin =
              this.twinSplit > 0.05 && (orb.coreIndex ?? 0) === 1 ? cB : cA;
            this.arcs.push({
              x1: origin.x,
              y1: origin.y,
              x2: orb.x,
              y2: orb.y,
              color: targetVis.arcColor,
              life: 0.45,
              maxLife: 0.45,
              seed: this.rng() * 1000,
            });
            this.spawnParticleBurst(orb.x, orb.y, targetVis.highlight, 8, 110, 'spark');
          }
        }

        this.transmuteFlash = 0.85;
        this.addShockwave(0, 0, CORE_RADIUS, DANGER_RADIUS, targetVis.arcColor, 0.52, 4);
        this.addPopup(0, -44, 'TRANSMUTED!', `${converted} ORBS ALIGNED`, targetVis.highlight, 1.22);
        this.trauma = 0.4;
        this.resolveMerges();
      } else {
        // Even if only 1 color exists, trigger a bonus surge & resolve
        this.addScore(250);
        this.addPopup(0, -44, '+250', 'PURE RESONANCE!', '#ffe078', 1.15);
        this.resolveMerges();
      }
    } else if (id === 'time_freeze') {
      this.freezeRemaining = this.cryoDuration;
      this.addShockwave(0, 0, CORE_RADIUS, SPAWN_RADIUS, '#7ce8ff', 0.65, 4.5);
      this.addPopup(0, -44, 'CRYO FIELD', `${Math.round(this.cryoDuration)}s TIME FREEZE`, '#9ef0ff', 1.2);
      this.corePulse = 0.9;
    }

    this.callbacks.onBooster?.(id);
    return true;
  }

  addBoosterCharge(id: BoosterId, amount = 1): void {
    this.boosters[id] = Math.min(9, this.boosters[id] + amount);
  }

  refillAllBoosters(): void {
    this.boosters.black_hole = Math.min(9, this.boosters.black_hole + 1);
    this.boosters.transmute = Math.min(9, this.boosters.transmute + 1);
    this.boosters.time_freeze = Math.min(9, this.boosters.time_freeze + 1);
  }

  spendCoins(amount: number): boolean {
    if (this.coins < amount) return false;
    this.coins -= amount;
    return true;
  }

  addCoins(amount: number): void {
    const scaled = Math.max(1, Math.round(amount * this.coinMultiplier));
    this.coins += scaled;
    this.runCoins += scaled;
  }

  applyDoubleCoinsReward(): number {
    if (this.doubleCoinsClaimed || this.runCoins <= 0) return 0;
    this.doubleCoinsClaimed = true;
    const bonus = this.runCoins;
    this.coins += bonus;
    this.runCoins += bonus;
    return bonus;
  }

  applySecondChance(): void {
    if (this.phase !== 'gameover' || this.secondChanceUsed) return;
    this.secondChanceUsed = true;
    this.phase = 'playing';
    this.defeatBeatTimer = -1;
    this.dangerTimer = 0;

    // Purge outer half of the arena to give clear breathing room
    const [cA, cB] = this.getCorePositions();
    const purgeDist = this.getDangerRadius() * 0.62;
    this.orbs = this.orbs.filter(
      (o) => distPointToSegment(o.x, o.y, cA.x, cA.y, cB.x, cB.y) < purgeDist
    );
    this.freezeRemaining = 4.5;
    this.repelCharge = 1.0;
    this.addShockwave(0, 0, CORE_RADIUS, SPAWN_RADIUS, '#ffe27a', 0.7, 5);
    this.addPopup(0, -40, 'SECOND CHANCE!', '4.5s CRYO SHIELD', '#ffe27a', 1.25);
  }

  private checkWaveEscalation(): void {
    while (this.waveProgress >= this.waveTarget) {
      const clearedWave = this.wave;
      const clearedWasBinarySurge = this.isBinarySurgeWave(clearedWave);

      if (clearedWasBinarySurge) {
        // Boss Wave Victory: Twin Supernova Implosion!
        this.wave += 1;
        this.waveProgress = 0;
        this.waveTarget = this.computeWaveTarget(this.wave);

        const [cA, cB] = this.getCorePositions();
        // Vaporize ALL remaining orbs on screen into the imploding singularity
        for (const orb of this.orbs) {
          const vis = ORB_VISUALS[orb.element];
          this.arcs.push({
            x1: orb.x,
            y1: orb.y,
            x2: 0,
            y2: 0,
            color: '#fde047',
            life: 0.55,
            maxLife: 0.55,
            seed: this.rng() * 1000,
          });
          this.spawnParticleBurst(orb.x, orb.y, vis.core, 8, 175, 'shard');
          this.spawnParticleBurst(orb.x, orb.y, '#fff7cc', 5, 130, 'spark');
        }
        this.orbs = [];

        // Slam the two cores back into a single unified core
        this.twinImplosionTimer = 0.85;
        this.twinWarningTimer = 0;
        this.dangerTimer = 0;
        this.repelCharge = 1.0;

        // Exact Boss Clear Rewards: +5,000 Score, +50 Gold Coins, 10s Fever Multiplier
        this.addScore(BOSS_CLEAR_SCORE_BONUS);
        this.addCoins(BOSS_CLEAR_COIN_BONUS);
        this.feverRemaining = FEVER_DURATION;
        this.comboMultiplier = 5;
        this.comboTimer = this.comboMaxDuration;

        this.addShockwave(cA.x, cA.y, TWIN_CORE_RADIUS, 120, '#38bdf8', 0.55, 4);
        this.addShockwave(cB.x, cB.y, TWIN_CORE_RADIUS, 120, '#f59e0b', 0.55, 4);
        this.addShockwave(0, 0, CORE_RADIUS * 0.6, SPAWN_RADIUS * 1.25, '#fde047', 0.85, 6.5);
        this.addShockwave(0, 0, DANGER_RADIUS, CORE_RADIUS, '#ffffff', 0.5, 4.5);
        this.addPopup(
          0,
          -54,
          `+${BOSS_CLEAR_SCORE_BONUS.toLocaleString()} BOSS CLEAR!`,
          `TWIN SUPERNOVA · +${BOSS_CLEAR_COIN_BONUS}c · 10s FEVER`,
          '#fde047',
          1.34
        );

        // Drop a guaranteed Prismatic Wild Orb reward & prime immediate Fever orb flow
        this.spawnIncomingOrb(undefined, undefined, 'prism');
        this.spawnTimer = 0.35;

        this.corePulse = 1.0;
        this.trauma = 0.95;
        this.hitstop = Math.max(this.hitstop, 0.07);
        this.callbacks.onBossVictory?.(clearedWave);
        this.callbacks.onWaveClear?.(this.wave, false);
        break;
      }

      this.waveProgress -= this.waveTarget;
      this.wave += 1;
      this.waveTarget = this.computeWaveTarget(this.wave);

      // Standard Orbital Surge Reward: Gravity Bonus + Coins + Combo Refill
      const gravityBonus = 250 * this.wave;
      const waveCoins = 12 + this.wave * 4;
      this.addScore(gravityBonus);
      this.addCoins(waveCoins);
      this.comboTimer = this.comboMaxDuration;
      this.comboMultiplier = Math.min(5, this.comboMultiplier + 1);
      this.repelCharge = 1.0;

      const enteringBinarySurge = this.isBinarySurgeWave(this.wave);
      if (enteringBinarySurge) {
        this.enterTwinBossWave(false);
        this.callbacks.onWaveClear?.(this.wave, false);
        break;
      } else {
        this.addShockwave(0, 0, CORE_RADIUS, SPAWN_RADIUS * 1.1, '#7cf2c8', 0.75, 5);
        const unlockNote =
          this.wave === 2
            ? 'PRISM WILD ORBS UNLOCKED!'
            : this.wave === 3
              ? 'AMETHYST VOID UNLOCKED!'
              : this.wave === 4
                ? 'OBSIDIAN LOCKS DETECTED!'
                : `GRAVITY BONUS +${gravityBonus}`;
        this.addPopup(0, -56, `WAVE ${this.wave} SURGE`, unlockNote, '#7cf2c8', 1.3);
      }

      this.corePulse = 1.0;
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.callbacks.onWaveClear?.(this.wave);
    }
  }

  private updateDangerCheck(dt: number): void {
    const [coreA, coreB] = this.getCorePositions();
    const dangerLimit = this.getDangerRadius();
    let maxExtent = 0;

    for (const orb of this.orbs) {
      if (orb.state === 'docked') {
        const ext = distPointToSegment(orb.x, orb.y, coreA.x, coreA.y, coreB.x, coreB.y) + orb.radius;
        if (ext > maxExtent) maxExtent = ext;
      }
    }

    if (maxExtent > dangerLimit) {
      this.dangerTimer = Math.min(DANGER_GRACE_SECONDS, this.dangerTimer + dt);
      this.dangerPulseAccum += dt;
      if (this.dangerPulseAccum >= 0.45) {
        this.dangerPulseAccum = 0;
        this.callbacks.onDangerPulse?.();
      }
      if (this.dangerTimer >= DANGER_GRACE_SECONDS) {
        this.triggerDefeatBeat();
      }
    } else {
      this.dangerTimer = Math.max(0, this.dangerTimer - dt * 1.65);
      this.dangerPulseAccum = 0;
    }
  }

  private triggerDefeatBeat(): void {
    this.defeatBeatTimer = 0.48;
    this.setRepel(false);
    this.trauma = 0.95;
    this.addShockwave(0, 0, DANGER_RADIUS, 16, '#ff4d63', 0.48, 5);
    this.addPopup(0, -28, 'EVENT HORIZON', 'CORE BREACHED', '#ff6b7d', 1.25);
    for (const orb of this.orbs) {
      const vis = ORB_VISUALS[orb.element];
      this.spawnParticleBurst(orb.x, orb.y, vis.core, 4, 140, 'spark');
    }
  }

  private finalizeGameOver(): void {
    this.defeatBeatTimer = -1;
    this.phase = 'gameover';
    this.callbacks.onGameOver?.(this.getHudSnapshot());
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
    }
  }

  private addShockwave(
    x: number,
    y: number,
    radius: number,
    maxRadius: number,
    color: string,
    maxLife: number,
    lineWidth: number
  ): void {
    this.shockwaves.push({
      x,
      y,
      radius,
      maxRadius,
      color,
      life: maxLife,
      maxLife,
      lineWidth,
    });
  }

  private addPopup(
    x: number,
    y: number,
    text: string,
    subtext: string | undefined,
    color: string,
    scale: number
  ): void {
    // Stack simultaneous nearby callouts vertically so two-line popups never overlap
    const minSep = 44;
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const existing = this.popups[i];
      if (Math.abs(existing.x - x) < 96 && Math.abs(existing.y - y) < minSep) {
        existing.y = y - minSep;
      }
    }
    for (let i = this.popups.length - 2; i >= 0; i--) {
      const upper = this.popups[i];
      const lower = this.popups[i + 1];
      if (Math.abs(upper.x - lower.x) < 96 && lower.y - upper.y < minSep && upper.y <= lower.y + minSep) {
        upper.y = lower.y - minSep;
      }
    }

    this.popups.push({
      x,
      y,
      vy: -42,
      text,
      subtext,
      color,
      scale,
      life: 1.05,
      maxLife: 1.05,
    });
    if (this.popups.length > 14) {
      this.popups.shift();
    }
  }

  private spawnParticleBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const angle = this.rng() * Math.PI * 2;
      const mag = speed * (0.4 + this.rng() * 0.85);
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * mag;
      pt.vy = Math.sin(angle) * mag;
      pt.size = kind === 'shard' ? 2.6 + this.rng() * 3.2 : 1.8 + this.rng() * 2.4;
      pt.color = color;
      pt.maxLife = 0.32 + this.rng() * 0.34;
      pt.life = pt.maxLife;
      pt.drag = kind === 'shard' ? 0.93 : 0.9;
      pt.kind = kind;
    }
  }

  getHudSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      mode: this.mode,
      dailyDateKey: this.dailyDateKey,
      dailyTargetScore: this.dailyTargetScore,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      wave: this.wave,
      waveProgress: this.waveProgress,
      waveTarget: this.waveTarget,
      isBinarySurge: this.isBinarySurgeWave(),
      twinWarningRemaining: this.twinWarningTimer,
      feverRemaining: this.feverRemaining,
      coins: Math.round(this.coins),
      runCoins: Math.round(this.runCoins),
      comboMultiplier: this.comboMultiplier,
      comboRatio: this.comboTimer / this.comboMaxDuration,
      maxChain: this.maxChain,
      totalMerges: this.totalMerges,
      supernovasTriggered: this.supernovasTriggered,
      obsidianShatters: this.obsidianShatters,
      repelCharge: this.repelCharge,
      repelActive: this.repelActive,
      freezeRemaining: this.freezeRemaining,
      cryoDuration: this.cryoDuration,
      dangerRatio: Math.min(1, this.dangerTimer / DANGER_GRACE_SECONDS),
      boosters: { ...this.boosters },
      secondChanceUsed: this.secondChanceUsed,
      doubleCoinsClaimed: this.doubleCoinsClaimed,
      isNewBest: this.isNewBest,
    };
  }
}
