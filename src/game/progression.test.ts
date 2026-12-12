import assert from 'node:assert/strict';
import test from 'node:test';
import { OrbitalEngine } from './engine';
import {
  applyQuestProgress,
  claimQuestReward,
  countClaimableQuests,
  createDefaultDailyChallenge,
  DAILY_TRIAL_REWARD_COINS,
  DAILY_TRIAL_TARGET_SCORE,
  DEFAULT_SETTINGS,
  DEFAULT_UPGRADES,
  ensureDailyRotation,
  generateDailyQuests,
  getAlchemistRank,
  getSpinSensitivityMultiplier,
  purchaseUpgrade,
  recordRunCompletion,
} from './progression';
import { PersistedProfile } from './types';

function makeTestProfile(dateKey = '2026-12-10'): PersistedProfile {
  return {
    bestScore: 0,
    coins: 300,
    xp: 0,
    activeTheme: 'cosmic_nebula',
    unlockedThemes: ['cosmic_nebula'],
    muted: false,
    settings: { ...DEFAULT_SETTINGS },
    onboardingDone: false,
    upgrades: { ...DEFAULT_UPGRADES },
    dailyQuestDate: dateKey,
    dailyQuests: generateDailyQuests(dateKey),
    dailyChallenge: createDefaultDailyChallenge(dateKey),
  };
}

test('Daily Trial seeded runs produce identical orb spawns across separate engines', () => {
  const e1 = new OrbitalEngine();
  const e2 = new OrbitalEngine();

  e1.startGame({ mode: 'daily', dailyDateKey: '2026-12-10' });
  e2.startGame({ mode: 'daily', dailyDateKey: '2026-12-10' });

  for (let i = 0; i < 120; i++) {
    e1.step(1 / 60);
    e2.step(1 / 60);
  }

  assert.equal(e1.orbs.length, e2.orbs.length);
  for (let i = 0; i < e1.orbs.length; i++) {
    assert.equal(e1.orbs[i].element, e2.orbs[i].element);
    assert.equal(e1.orbs[i].special, e2.orbs[i].special);
    assert.ok(Math.abs(e1.orbs[i].spawnAngle - e2.orbs[i].spawnAngle) < 1e-6);
  }
});

test('Daily rotation preserves streak across consecutive days and resets after a missed day', () => {
  const day1 = makeTestProfile('2026-12-10');
  const clearedDay1 = recordRunCompletion(
    day1,
    {
      mode: 'daily',
      score: DAILY_TRIAL_TARGET_SCORE + 400,
      wave: 4,
      totalMerges: 18,
      supernovasTriggered: 1,
      obsidianShatters: 1,
    },
    '2026-12-10'
  );

  assert.equal(clearedDay1.dailyJustCompleted, true);
  assert.equal(clearedDay1.dailyBonusCoins, DAILY_TRIAL_REWARD_COINS);
  assert.equal(clearedDay1.profile.dailyChallenge.streak, 1);

  // Next consecutive day preserves streak = 1 and resets today's completion flag
  const day2 = ensureDailyRotation(clearedDay1.profile, '2026-12-11');
  assert.equal(day2.dailyChallenge.dateKey, '2026-12-11');
  assert.equal(day2.dailyChallenge.completed, false);
  assert.equal(day2.dailyChallenge.streak, 1);
  assert.equal(day2.dailyQuestDate, '2026-12-11');
  assert.equal(day2.dailyQuests.length, 3);

  // Clearing day 2 increments streak to 2
  const clearedDay2 = recordRunCompletion(
    day2,
    {
      mode: 'daily',
      score: DAILY_TRIAL_TARGET_SCORE + 100,
      wave: 3,
      totalMerges: 12,
      supernovasTriggered: 0,
      obsidianShatters: 0,
    },
    '2026-12-11'
  );
  assert.equal(clearedDay2.profile.dailyChallenge.streak, 2);

  // Skipping a day resets streak back to 0
  const day4 = ensureDailyRotation(clearedDay2.profile, '2026-12-13');
  assert.equal(day4.dailyChallenge.streak, 0);
});

test('Daily Quests track progress, award Coins & XP once on claim, and trigger rank-ups', () => {
  let profile = makeTestProfile('2026-12-10');
  profile.xp = 230; // Just shy of Lv.2 Initiate (250 XP)

  // Satisfy all 3 quests via progress events
  const progressed = applyQuestProgress(profile.dailyQuests, {
    mergesDelta: 20,
    chains3PlusDelta: 5,
    supernovasDelta: 5,
    obsidianShattersDelta: 5,
    waveReached: 6,
    runScore: 4000,
  });

  profile = { ...profile, dailyQuests: progressed.quests };
  assert.equal(countClaimableQuests(profile.dailyQuests), 3);

  const firstQuest = profile.dailyQuests[0];
  const claim = claimQuestReward(profile, firstQuest.id);
  assert.equal(claim.claimed, true);
  assert.equal(claim.rankedUp, true);
  assert.equal(claim.profile.coins, 300 + firstQuest.rewardCoins);
  assert.equal(getAlchemistRank(claim.profile.xp).level, 2);

  // Double-claiming same quest must fail cleanly
  const repeat = claimQuestReward(claim.profile, firstQuest.id);
  assert.equal(repeat.claimed, false);
  assert.equal(repeat.profile.coins, claim.profile.coins);
});

test('Core Upgrades deduct coins, scale Endless Mode physics, and stay standardized in Daily Trial', () => {
  let profile = makeTestProfile('2026-12-10');
  profile.coins = 500;

  const cryoUp = purchaseUpgrade(profile, 'cryo_amplifier');
  assert.equal(cryoUp.purchased, true);
  assert.equal(cryoUp.newLevel, 1);
  assert.equal(cryoUp.profile.coins, 500 - 85);

  const greedUp = purchaseUpgrade(cryoUp.profile, 'coin_magnet');
  assert.equal(greedUp.purchased, true);
  assert.equal(greedUp.newLevel, 1);

  const comboUp = purchaseUpgrade(greedUp.profile, 'combo_resonator');
  assert.equal(comboUp.purchased, true);
  assert.equal(comboUp.newLevel, 1);

  // Endless Mode applies upgraded physics
  const engine = new OrbitalEngine();
  engine.startGame({ mode: 'endless', upgrades: comboUp.profile.upgrades });
  assert.equal(engine.cryoDuration, 9.0);
  assert.ok(Math.abs(engine.comboMaxDuration - 7.3) < 1e-6);
  assert.ok(Math.abs(engine.coinMultiplier - 1.15) < 1e-6);

  engine.activateBooster('time_freeze');
  assert.equal(engine.freezeRemaining, 9.0);

  // Daily Trial enforces standardized Lv 0 core for fair parity
  engine.startGame({ mode: 'daily', dailyDateKey: '2026-12-10', upgrades: comboUp.profile.upgrades });
  assert.equal(engine.cryoDuration, 8.0);
  assert.equal(engine.comboMaxDuration, 6.5);
  assert.equal(engine.coinMultiplier, 1.0);
});

test('Spin sensitivity multipliers scale cleanly across low, normal, and high presets', () => {
  assert.equal(DEFAULT_SETTINGS.hapticsEnabled, true);
  assert.equal(DEFAULT_SETTINGS.colorblindMode, false);
  assert.equal(getSpinSensitivityMultiplier('low'), 0.75);
  assert.equal(getSpinSensitivityMultiplier('normal'), 1.0);
  assert.equal(getSpinSensitivityMultiplier('high'), 1.35);
});
