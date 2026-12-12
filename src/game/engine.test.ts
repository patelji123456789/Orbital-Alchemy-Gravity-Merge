import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_RADIUS,
  DANGER_GRACE_SECONDS,
  DANGER_RADIUS,
  ORB_RADIUS,
  OrbitalEngine,
  TIME_FREEZE_DURATION,
} from './engine';

function makeSeededRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('starts with balanced 6-orb ring and survives first 5 seconds without input', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(101));
  engine.startGame();

  assert.equal(engine.phase, 'playing');
  assert.equal(engine.orbs.filter((o) => o.state === 'docked').length, 6);

  // Advance 5 seconds at 60Hz with zero player input
  for (let i = 0; i < 300; i++) {
    engine.step(1 / 60);
  }
  assert.equal(engine.phase, 'playing');
  assert.equal(engine.defeatBeatTimer, -1);
});

test('360-degree rotation updates docked orb world positions around the core', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(7));
  engine.startGame();

  const orb = engine.orbs[0];
  const initialX = orb.x;
  const initialY = orb.y;

  engine.rotateClusterBy(Math.PI / 2);
  assert.ok(Math.hypot(orb.x - initialX, orb.y - initialY) > 20);
  // Radial distance from center remains constant under pure rotation
  const rBefore = Math.hypot(initialX, initialY);
  const rAfter = Math.hypot(orb.x, orb.y);
  assert.ok(Math.abs(rBefore - rAfter) < 0.01);
});

test('Repel Pulse pushes incoming orbs outward and consumes repel charge', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(12));
  engine.startGame();

  const incoming = engine.spawnIncomingOrb('ruby', 0);
  incoming.x = 120;
  incoming.y = 0;
  incoming.vx = -60;
  incoming.vy = 0;

  const startDist = Math.hypot(incoming.x, incoming.y);
  engine.setRepel(true);
  for (let i = 0; i < 30; i++) {
    engine.step(1 / 60);
  }

  const afterDist = Math.hypot(incoming.x, incoming.y);
  assert.ok(afterDist > startDist, `Expected incoming orb to move outward (${afterDist} > ${startDist})`);
  assert.ok(engine.repelCharge < 1.0);
});

test('merging 3 matching docked orbs awards score, coins, and clears the group', () => {
  let mergeCallbackCount = 0;
  const engine = new OrbitalEngine(
    {
      onMerge: (count) => {
        mergeCallbackCount = count;
      },
    },
    makeSeededRng(21)
  );
  engine.startGame();
  engine.orbs = [];

  const r = CORE_RADIUS + ORB_RADIUS;
  for (let i = 0; i < 3; i++) {
    const a = i * 0.62;
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'ruby',
      special: 'none',
      state: 'docked',
      x: lx,
      y: ly,
      lx,
      ly,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }

  const cleared = engine.resolveMerges();
  assert.equal(cleared, 3);
  assert.equal(mergeCallbackCount, 3);
  assert.equal(engine.orbs.length, 0);
  assert.ok(engine.score >= 300);
  assert.ok(engine.runCoins > 0);
});

test('merging 5+ orbs forges a Supernova Star that vaporizes an entire color ring when tapped', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(33));
  engine.startGame();
  engine.orbs = [];

  // Place 5 touching emerald orbs around the core
  const r = CORE_RADIUS + ORB_RADIUS;
  for (let i = 0; i < 5; i++) {
    const a = i * 0.62;
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'emerald',
      special: 'none',
      state: 'docked',
      x: lx,
      y: ly,
      lx,
      ly,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }

  // Also add an incoming emerald orb and a docked sapphire orb
  engine.spawnIncomingOrb('emerald', Math.PI);
  engine.orbs.push({
    id: engine.nextOrbId++,
    element: 'sapphire',
    special: 'none',
    state: 'docked',
    x: -r,
    y: 0,
    lx: -r,
    ly: 0,
    vx: 0,
    vy: 0,
    radius: ORB_RADIUS,
    spawnAngle: Math.PI,
    isSupernova: false,
    pulse: 0,
    flash: 0,
    age: 0,
  });

  const cleared = engine.resolveMerges();
  assert.equal(cleared, 5);

  const star = engine.orbs.find((o) => o.isSupernova);
  assert.ok(star, 'Expected a Supernova Star to be forged from a 5-orb merge');
  assert.equal(star.element, 'emerald');

  // Tap directly on the Supernova Star
  const detonated = engine.triggerSupernovaAt(star.x, star.y);
  assert.equal(detonated, true);
  assert.equal(engine.supernovasTriggered, 1);
  // All emerald orbs (including the incoming one and the star) must be gone, sapphire remains
  assert.equal(engine.orbs.filter((o) => o.element === 'emerald').length, 0);
  assert.equal(engine.orbs.filter((o) => o.element === 'sapphire').length, 1);
});

test('boosters work: Time Freeze halts incoming orbs for 8s, Black Hole purges danger zone, Transmute aligns colors', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(55));
  engine.startGame();

  // 1. Time Freeze
  const incoming = engine.spawnIncomingOrb('topaz', 0.5);
  const frozenStartX = incoming.x;
  assert.equal(engine.activateBooster('time_freeze'), true);
  assert.equal(engine.boosters.time_freeze, 0);
  assert.equal(engine.freezeRemaining, TIME_FREEZE_DURATION);

  for (let i = 0; i < 30; i++) {
    engine.step(1 / 60);
  }
  assert.equal(incoming.x, frozenStartX, 'Incoming orb must stay frozen during Cryo Field');

  // 2. Black Hole Bomb purges outer orbs
  engine.freezeRemaining = 0;
  const outerOrb = engine.spawnIncomingOrb('ruby', 0);
  outerOrb.x = DANGER_RADIUS + 5;
  outerOrb.y = 0;
  assert.equal(engine.activateBooster('black_hole'), true);
  assert.equal(engine.boosters.black_hole, 0);
  assert.equal(engine.orbs.some((o) => o.id === outerOrb.id), false);

  // 3. Color Transmute converts secondary color to primary color
  assert.equal(engine.activateBooster('transmute'), true);
  assert.equal(engine.boosters.transmute, 0);
});

test('Event Horizon breach triggers Game Over and Second Chance restores safe play', () => {
  let gameOverCalled = false;
  const engine = new OrbitalEngine(
    {
      onGameOver: () => {
        gameOverCalled = true;
      },
    },
    makeSeededRng(88)
  );
  engine.startGame();

  // Pack concentric rings around the 360-degree core so the cluster breaches DANGER_RADIUS
  engine.orbs = [];
  const elements = ['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst'] as const;
  const rings = [
    { r: CORE_RADIUS + ORB_RADIUS, count: 9 },
    { r: CORE_RADIUS + ORB_RADIUS * 3, count: 15 },
    { r: CORE_RADIUS + ORB_RADIUS * 5, count: 21 },
    { r: DANGER_RADIUS + 4, count: 8 },
  ];
  let colorIdx = 0;
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2;
      const lx = Math.cos(a) * ring.r;
      const ly = Math.sin(a) * ring.r;
      engine.orbs.push({
        id: engine.nextOrbId++,
        element: elements[colorIdx++ % elements.length],
        special: 'none',
        state: 'docked',
        x: lx,
        y: ly,
        lx,
        ly,
        vx: 0,
        vy: 0,
        radius: ORB_RADIUS,
        spawnAngle: a,
        isSupernova: false,
        pulse: 0,
        flash: 0,
        age: 0,
      });
    }
  }

  // Prevent random incoming orbs from auto-merging the seeded breach cluster during the timer test
  engine.spawnTimer = 99;

  // Step past DANGER_GRACE_SECONDS + defeat beat
  const totalSteps = Math.ceil((DANGER_GRACE_SECONDS + 1.2) * 60);
  for (let i = 0; i < totalSteps; i++) {
    engine.step(1 / 60);
  }

  assert.equal(engine.phase, 'gameover');
  assert.equal(gameOverCalled, true);

  // Trigger Second Chance rewarded recovery
  engine.applySecondChance();
  assert.equal(engine.phase, 'playing');
  assert.equal(engine.secondChanceUsed, true);
  assert.ok(engine.freezeRemaining >= 4.0);
});

test('Obsidian Lock Orbs do not merge on their own but shatter when adjacent to a 3+ merge', () => {
  let shatteredCount = 0;
  const engine = new OrbitalEngine(
    {
      onObsidianShatter: (n) => {
        shatteredCount += n;
      },
    },
    makeSeededRng(104)
  );
  engine.startGame();
  engine.orbs = [];

  const r = CORE_RADIUS + ORB_RADIUS;
  // 3 touching obsidian locks should NOT self-merge
  for (let i = 0; i < 3; i++) {
    const a = i * 0.72;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'ruby',
      special: 'obsidian',
      state: 'docked',
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      lx: Math.cos(a) * r,
      ly: Math.sin(a) * r,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }
  assert.equal(engine.resolveMerges(), 0);
  assert.equal(engine.orbs.length, 3);

  // Now place 3 ruby orbs touching the first obsidian lock -> adjacent lock shatters
  engine.orbs = [engine.orbs[0]];
  for (let i = 1; i <= 3; i++) {
    const a = i * 0.72;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'ruby',
      special: 'none',
      state: 'docked',
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      lx: Math.cos(a) * r,
      ly: Math.sin(a) * r,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }

  const cleared = engine.resolveMerges();
  assert.equal(cleared, 4);
  assert.equal(shatteredCount, 1);
  assert.equal(engine.orbs.length, 0);
});

test('Prismatic Wild Orb bridges multiple adjacent colors into a simultaneous multi-color chain', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(208));
  engine.startGame();
  engine.orbs = [];

  const r = CORE_RADIUS + ORB_RADIUS;
  // Sequence around core: ruby, ruby, PRISM, sapphire, sapphire -> prism bridges both!
  const layout: Array<{ element: 'ruby' | 'sapphire'; special: 'none' | 'prism' }> = [
    { element: 'ruby', special: 'none' },
    { element: 'ruby', special: 'none' },
    { element: 'ruby', special: 'prism' },
    { element: 'sapphire', special: 'none' },
    { element: 'sapphire', special: 'none' },
  ];

  layout.forEach((spec, idx) => {
    const a = idx * 0.72;
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: spec.element,
      special: spec.special,
      state: 'docked',
      x: lx,
      y: ly,
      lx,
      ly,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  });

  const cleared = engine.resolveMerges();
  assert.equal(cleared, 5);
  assert.equal(engine.orbs.length, 0);
  assert.ok(engine.maxChain >= 2, 'Expected simultaneous multi-color prism bridge to trigger a chain');
});

test('Magnetic Snap Preview predicts matching pocket and 3+ merge completion', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(309));
  engine.startGame();
  engine.orbs = [];

  const r = CORE_RADIUS + ORB_RADIUS;
  // Place 2 touching topaz orbs at angles 0 and 0.72
  [0, 0.72].forEach((a) => {
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'topaz',
      special: 'none',
      state: 'docked',
      x: lx,
      y: ly,
      lx,
      ly,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  });

  // Incoming topaz orb aimed directly at angle 0
  const incoming = engine.spawnIncomingOrb('topaz', 0, 'none');
  incoming.x = 150;
  incoming.y = 0;

  const previews = engine.getSnapPreviews();
  assert.equal(previews.length, 1);
  assert.equal(previews[0].incomingId, incoming.id);
  assert.equal(previews[0].matchedOrbIds.length, 2);
  assert.equal(previews[0].willMerge, true);
  assert.equal(previews[0].willForgeSupernova, false);
});

test('Binary Surge activates on every 5th wave, spawns 180-degree twin pairs, and drops a Prism orb when cleared', () => {
  let binarySurgeWave = 0;
  const engine = new OrbitalEngine(
    {
      onBinarySurge: (w) => {
        binarySurgeWave = w;
      },
    },
    makeSeededRng(411)
  );
  engine.startGame();

  // Advance cleanly from Wave 4 into Wave 5 Binary Surge
  engine.wave = 4;
  engine.waveTarget = engine.computeWaveTarget(4);
  engine.waveProgress = engine.waveTarget - 3;

  // Trigger a 3-merge to push into Wave 5
  engine.orbs = [];
  const r = CORE_RADIUS + ORB_RADIUS;
  for (let i = 0; i < 3; i++) {
    const a = i * 0.72;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'sapphire',
      special: 'none',
      state: 'docked',
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      lx: Math.cos(a) * r,
      ly: Math.sin(a) * r,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }

  engine.resolveMerges();
  assert.equal(engine.wave, 5);
  assert.equal(engine.isBinarySurgeWave(), true);
  assert.equal(binarySurgeWave, 5);
  assert.equal(engine.getHudSnapshot().isBinarySurge, true);

  // Twin pair spawn should create 2 orbs 180 degrees opposite
  const [orbA, orbB] = engine.spawnBinaryPair(0);
  assert.ok(Math.abs(orbA.x + orbB.x) < 0.01);
  assert.ok(Math.abs(orbA.y + orbB.y) < 0.01);

  // Clearing Wave 5 -> Wave 6 should drop a guaranteed Prismatic Wild Orb
  engine.waveProgress = engine.waveTarget - 3;
  engine.orbs = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 0.72;
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'emerald',
      special: 'none',
      state: 'docked',
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      lx: Math.cos(a) * r,
      ly: Math.sin(a) * r,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: a,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }
  engine.resolveMerges();
  assert.equal(engine.wave, 6);
  assert.equal(engine.isBinarySurgeWave(), false);
  assert.ok(
    engine.orbs.some((o) => o.special === 'prism'),
    'Expected clearing Binary Surge Wave 5 to drop a Prismatic Wild Orb'
  );
});

test('Twin Gravity Core Boss Wave scales quota (25/30/35), counter-rotates cores, attracts by proximity, and fires Dual Repel', () => {
  let twinWarningWave = 0;
  const engine = new OrbitalEngine(
    {
      onTwinWarning: (w) => {
        twinWarningWave = w;
      },
    },
    makeSeededRng(505)
  );
  engine.startGame();

  // Verify boss wave quota scaling: Wave 5 = 25, Wave 10 = 30, Wave 15 = 35
  assert.equal(engine.computeWaveTarget(5), 25);
  assert.equal(engine.computeWaveTarget(10), 30);
  assert.equal(engine.computeWaveTarget(15), 35);

  engine.jumpToWave(5);
  assert.equal(engine.wave, 5);
  assert.equal(engine.waveTarget, 25);
  assert.equal(twinWarningWave, 5);
  assert.ok(engine.twinWarningTimer > 1.5);

  // Step 1 second so cores smoothly finish splitting to twinSplit = 1
  for (let i = 0; i < 60; i++) {
    engine.step(1 / 60);
  }
  assert.ok(engine.twinSplit > 0.95);
  const [cA, cB] = engine.getCorePositions();
  assert.ok(cA.x < -30 && cA.y < -40, 'Core A should anchor Left-Upper');
  assert.ok(cB.x > 30 && cB.y > 40, 'Core B should anchor Right-Lower');

  // Counter-rotation swipe: Core A rotates clockwise (+), Core B rotates counter-clockwise (-)
  const angleABefore = engine.clusterAngle;
  const angleBBefore = engine.clusterAngleB;
  engine.rotateClusterBy(0.5);
  assert.ok(engine.clusterAngle > angleABefore);
  assert.ok(engine.clusterAngleB < angleBBefore);

  // Nearest-core gravity lock check
  assert.equal(engine.getNearestCoreIndex(-120, -120), 0);
  assert.equal(engine.getNearestCoreIndex(120, 120), 1);

  // Tapping either Core A or Core B registers as core hit for Dual Repel
  assert.equal(engine.isPointInAnyCore(cA.x, cA.y), true);
  assert.equal(engine.isPointInAnyCore(cB.x, cB.y), true);

  // Dual Repel pushes incoming orbs outward from BOTH cores simultaneously
  const orbNearA = engine.spawnIncomingOrb('ruby', -Math.PI * 0.75, 'none');
  orbNearA.x = cA.x - 60;
  orbNearA.y = cA.y - 60;
  orbNearA.vx = 40;
  orbNearA.vy = 40;

  const orbNearB = engine.spawnIncomingOrb('sapphire', Math.PI * 0.25, 'none');
  orbNearB.x = cB.x + 60;
  orbNearB.y = cB.y + 60;
  orbNearB.vx = -40;
  orbNearB.vy = -40;

  const dABefore = Math.hypot(orbNearA.x - cA.x, orbNearA.y - cA.y);
  const dBBefore = Math.hypot(orbNearB.x - cB.x, orbNearB.y - cB.y);
  engine.setRepel(true);
  for (let i = 0; i < 20; i++) {
    engine.step(1 / 60);
  }
  assert.ok(Math.hypot(orbNearA.x - cA.x, orbNearA.y - cA.y) > dABefore);
  assert.ok(Math.hypot(orbNearB.x - cB.x, orbNearB.y - cB.y) > dBBefore);
});

test('Cross-Core Binary Bridge x2 fusion and Boss Wave Victory Twin Supernova Implosion award +5,000 score, +50 coins, and 10s Fever', () => {
  let bridgeCalls = 0;
  let bossVictoryWave = 0;
  const engine = new OrbitalEngine(
    {
      onBinaryBridge: () => {
        bridgeCalls += 1;
      },
      onBossVictory: (w) => {
        bossVictoryWave = w;
      },
    },
    makeSeededRng(707)
  );
  engine.startGame();
  engine.jumpToWave(5);
  engine.twinSplit = 1;
  engine.clusterAngle = 0;
  engine.clusterAngleB = 0;

  // Place 3 matching ruby orbs spanning Core A (coreIndex 0) and Core B (coreIndex 1) across the plasma bridge
  engine.orbs = [
    {
      id: engine.nextOrbId++,
      element: 'ruby',
      special: 'none',
      state: 'docked',
      coreIndex: 0,
      x: -22,
      y: -26,
      lx: 16,
      ly: 22,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: 0,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    },
    {
      id: engine.nextOrbId++,
      element: 'ruby',
      special: 'none',
      state: 'docked',
      coreIndex: 0,
      x: -10,
      y: -12,
      lx: 28,
      ly: 36,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: 0,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    },
    {
      id: engine.nextOrbId++,
      element: 'ruby',
      special: 'none',
      state: 'docked',
      coreIndex: 1,
      x: 12,
      y: 14,
      lx: -26,
      ly: -34,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: 0,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    },
  ];

  const clearedBridge = engine.resolveMerges();
  assert.equal(clearedBridge, 3);
  assert.equal(bridgeCalls, 1, 'Expected cross-core matching orbs to trigger BINARY BRIDGE x2!');
  assert.ok(
    engine.popups.some((p) => p.subtext === 'BINARY BRIDGE x2!'),
    'Expected BINARY BRIDGE x2! floating popup'
  );

  // Now push Wave 5 progress to 22 / 25 and clear 3 more orbs while extra orbs exist on screen
  engine.waveProgress = 22;
  const scoreBeforeBossClear = engine.score;
  const coinsBeforeBossClear = engine.coins;

  // Add a bystander docked orb that must be vaporized by the Twin Supernova Implosion
  engine.orbs = [
    {
      id: engine.nextOrbId++,
      element: 'topaz',
      special: 'none',
      state: 'docked',
      coreIndex: 1,
      x: 80,
      y: 80,
      lx: 42,
      ly: 32,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: 0,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    },
  ];
  for (let i = 0; i < 3; i++) {
    engine.orbs.push({
      id: engine.nextOrbId++,
      element: 'sapphire',
      special: 'none',
      state: 'docked',
      coreIndex: 0,
      x: -38 + i * 24,
      y: -85,
      lx: i * 24,
      ly: -37,
      vx: 0,
      vy: 0,
      radius: ORB_RADIUS,
      spawnAngle: 0,
      isSupernova: false,
      pulse: 0,
      flash: 0,
      age: 0,
    });
  }

  engine.resolveMerges();
  assert.equal(bossVictoryWave, 5);
  assert.equal(engine.wave, 6);
  assert.ok(engine.score - scoreBeforeBossClear >= 5000, 'Expected +5,000 Boss Clear Bonus');
  assert.ok(engine.coins - coinsBeforeBossClear >= 50, 'Expected +50 Gold Coins Boss Clear Bonus');
  assert.equal(engine.feverRemaining, 10.0, 'Expected automatic 10-second Fever Multiplier');
  // Bystander topaz orb must have been vaporized by Twin Supernova Implosion
  assert.equal(engine.orbs.some((o) => o.element === 'topaz' && o.state === 'docked'), false);

  // Stepping forward slams the two cores back into unified single core (twinSplit -> 0)
  for (let i = 0; i < 30; i++) {
    engine.step(1 / 60);
  }
  assert.equal(engine.twinSplit, 0);
});

test('Wave 1 starter ring fuses immediately on Transmute and stacks simultaneous popups without overlap', () => {
  const engine = new OrbitalEngine({}, makeSeededRng(909));
  engine.startGame({
    mode: 'endless',
    upgrades: {
      repel_capacitor: 0,
      combo_resonator: 0,
      cryo_amplifier: 3, // 8 + 3 = 11s Cryo duration
      coin_magnet: 0,
    },
  });

  // Upgraded cryoDuration should be reflected in HudSnapshot
  assert.equal(engine.getHudSnapshot().cryoDuration, 11);

  // Fire Cryo Field and Transmute back-to-back on Wave 1 starter ring
  assert.equal(engine.activateBooster('time_freeze'), true);
  assert.equal(engine.activateBooster('transmute'), true);

  // Aligning sapphire -> ruby on Wave 1 must immediately trigger a 4-orb mega-merge
  assert.ok(engine.totalMerges >= 1, 'Expected Transmute on Wave 1 starter ring to immediately merge');
  assert.ok(engine.score >= 400, `Expected mega-merge score >= 400, got ${engine.score}`);
  assert.equal(engine.orbs.filter((o) => o.state === 'docked').length, 2);

  // All simultaneous popups around center must be vertically separated (no overlapping text)
  const centerPopups = engine.popups.filter((p) => Math.abs(p.x) < 92);
  assert.ok(centerPopups.length >= 2);
  for (let i = 0; i < centerPopups.length; i++) {
    for (let j = i + 1; j < centerPopups.length; j++) {
      const dy = Math.abs(centerPopups[i].y - centerPopups[j].y);
      assert.ok(
        dy >= 28,
        `Expected simultaneous popups to separate vertically (>= 28px), got ${dy.toFixed(1)}px`
      );
    }
  }
});


