import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import {
  AdSimulationModal,
  GameOverModal,
  PauseModal,
  PrivacyModal,
  SettingsModal,
  ThemesModal,
} from './components/Modals';
import { ProgressionModal, ProgressionTab } from './components/ProgressionModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TopHud } from './components/TopHud';
import { AlchemyAudio } from './game/audio';
import { installGameBridge, loadProfile, saveProfile } from './game/bridge';
import { CORE_RADIUS, OrbitalEngine } from './game/engine';
import {
  applyQuestProgress,
  claimQuestReward,
  countClaimableQuests,
  ensureDailyRotation,
  getAlchemistRank,
  getLocalDateKey,
  getSpinSensitivityMultiplier,
  purchaseUpgrade,
  QuestProgressEvent,
  recordRunCompletion,
  RunCompletionSummary,
} from './game/progression';
import {
  ArenaTransform,
  computeArenaTransform,
  renderArena,
  TouchFeedbackState,
} from './game/renderer';
import { BOOSTER_COSTS, THEMES } from './game/themes';
import {
  BoosterId,
  GameBridgeResult,
  GameSettings,
  HudSnapshot,
  PersistedProfile,
  RewardedPlacement,
  ThemeId,
  UpgradeId,
} from './game/types';

interface ActiveAdPrompt {
  kind: 'rewarded' | 'interstitial';
  placement?: RewardedPlacement;
  resolve: (result: GameBridgeResult) => void;
}

export default function App() {
  const [profile, setProfile] = useState<PersistedProfile>(() => loadProfile());
  const [themesOpen, setThemesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hubTab, setHubTab] = useState<ProgressionTab | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [adPrompt, setAdPrompt] = useState<ActiveAdPrompt | null>(null);
  const [lastRunSummary, setLastRunSummary] = useState<RunCompletionSummary | null>(null);
  // Interactive 3-step live touch onboarding coach (0: spin, 1: merge, 2: repel, 3: done)
  const [coachStep, setCoachStep] = useState<number>(() => (loadProfile().onboardingDone ? 3 : 0));

  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<OrbitalEngine | null>(null);
  const audioRef = useRef<AlchemyAudio | null>(null);
  const transformRef = useRef<ArenaTransform>({ cx: 200, cy: 200, scale: 1, width: 400, height: 400 });
  const themeRef = useRef(THEMES[profile.activeTheme]);
  const profileRef = useRef(profile);
  const coachStepRef = useRef(coachStep);
  const spinAccumRef = useRef(0);
  const lastSnapKeyRef = useRef('');
  const keysHeldRef = useRef<Set<string>>(new Set());
  const runsSinceInterstitialRef = useRef(0);

  // Pointer drag / core repel state & live canvas touch indicator
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number;
    mode: 'none' | 'rotate' | 'repel';
    lastAngle: number;
    lastX: number;
    lastY: number;
  }>({
    active: false,
    pointerId: -1,
    mode: 'none',
    lastAngle: 0,
    lastX: 0,
    lastY: 0,
  });

  const touchFeedbackRef = useRef<TouchFeedbackState>({
    active: false,
    mode: 'none',
    wx: 0,
    wy: 0,
    spinDir: 0,
  });

  // Lazily initialize engine & audio once
  if (!engineRef.current) {
    const engine = new OrbitalEngine();
    engine.hydrateProfile(profile.bestScore, profile.coins);
    engineRef.current = engine;
  }
  if (!audioRef.current) {
    const audio = new AlchemyAudio();
    audio.setMuted(profile.muted);
    audio.setHapticsEnabled(profile.settings.hapticsEnabled);
    audioRef.current = audio;
  }

  const [hud, setHud] = useState<HudSnapshot>(() => engineRef.current!.getHudSnapshot());

  // Keep refs in sync without recreating canvas loop
  themeRef.current = THEMES[profile.activeTheme];
  profileRef.current = profile;
  coachStepRef.current = coachStep;

  // Sync Android Chrome/WebView status-bar theme-color meta tag to equipped Arena Theme
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEMES[profile.activeTheme].bgOuter);
    }
  }, [profile.activeTheme]);

  // Keep Audio haptics toggle synced
  useEffect(() => {
    audioRef.current?.setHapticsEnabled(profile.settings.hapticsEnabled);
  }, [profile.settings.hapticsEnabled]);

  const syncProfileFromEngine = useCallback((questEvent?: QuestProgressEvent) => {
    const engine = engineRef.current;
    if (!engine) return;
    setProfile((prev) => {
      const rotated = ensureDailyRotation(prev, getLocalDateKey());
      const nextBest = Math.max(rotated.bestScore, Math.round(engine.bestScore));
      const nextCoins = Math.round(engine.coins);
      const questResult = questEvent
        ? applyQuestProgress(rotated.dailyQuests, {
            ...questEvent,
            runScore: engine.score,
            waveReached: engine.wave,
          })
        : { quests: rotated.dailyQuests };

      if (
        rotated === prev &&
        nextBest === prev.bestScore &&
        nextCoins === prev.coins &&
        questResult.quests === prev.dailyQuests
      ) {
        return prev;
      }
      const updated: PersistedProfile = {
        ...rotated,
        bestScore: nextBest,
        coins: nextCoins,
        dailyQuests: questResult.quests,
      };
      saveProfile(updated);
      return updated;
    });
  }, []);

  const syncHud = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const snap = engine.getHudSnapshot();
    setHud(snap);
    document.body.dataset.state = snap.phase;
  }, []);

  // Wire engine audio & game-over callbacks
  useEffect(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine || !audio) return;

    engine.setCallbacks({
      onDock: () => audio.playDock(),
      onMerge: (count, chain, forged) => {
        audio.playMerge(count, chain, forged);
        if (coachStepRef.current === 1) {
          setCoachStep(2);
        }
        syncProfileFromEngine({
          mergesDelta: 1,
          chains3PlusDelta: chain >= 3 ? 1 : 0,
        });
      },
      onSupernova: () => {
        audio.playSupernova();
        syncProfileFromEngine({ supernovasDelta: 1 });
      },
      onObsidianShatter: (shatteredCount) => {
        audio.playObsidianShatter();
        syncProfileFromEngine({ obsidianShattersDelta: shatteredCount });
      },
      onWaveClear: (newWave, playChime = true) => {
        if (playChime) {
          audio.playWaveClear();
        }
        syncProfileFromEngine({ waveReached: newWave });
      },
      onBinarySurge: () => {
        // Audio handled cleanly by onTwinWarning alarm sweep without double-triggering
      },
      onTwinWarning: () => {
        audio.playTwinWarning();
      },
      onBinaryBridge: () => {
        audio.playBinaryBridge();
      },
      onBossVictory: () => {
        audio.playBossVictory();
        syncProfileFromEngine();
      },
      onBooster: (b) => audio.playBooster(b),
      onRepelToggle: (active) => {
        audio.setRepelHum(active);
        if (active && coachStepRef.current === 2) {
          setCoachStep(3);
          setProfile((prev) => {
            if (prev.onboardingDone) return prev;
            const updated: PersistedProfile = { ...prev, onboardingDone: true };
            saveProfile(updated);
            return updated;
          });
        }
      },
      onDangerPulse: () => audio.playDangerPulse(),
      onGameOver: (snap) => {
        audio.playGameOver();
        // Record XP, Daily Mastery Chest, streak, and final quest progress
        const todayKey = getLocalDateKey();
        const syncedBase: PersistedProfile = {
          ...profileRef.current,
          bestScore: Math.max(profileRef.current.bestScore, Math.round(engine.bestScore)),
          coins: Math.round(engine.coins),
        };
        const summary = recordRunCompletion(
          syncedBase,
          {
            mode: snap.mode,
            score: snap.score,
            wave: snap.wave,
            totalMerges: snap.totalMerges,
            supernovasTriggered: snap.supernovasTriggered,
            obsidianShatters: snap.obsidianShatters,
          },
          todayKey
        );
        if (summary.dailyBonusCoins > 0) {
          engine.hydrateProfile(summary.profile.bestScore, summary.profile.coins);
        }
        saveProfile(summary.profile);
        setProfile(summary.profile);
        setLastRunSummary(summary);
        syncHud();

        runsSinceInterstitialRef.current += 1;
        if (runsSinceInterstitialRef.current % 3 === 0) {
          window.GameBridge?.showInterstitialAd().catch(() => {});
        }
      },
    });
  }, [syncHud, syncProfileFromEngine]);

  // Install window.GameBridge once
  useEffect(() => {
    installGameBridge((kind, placement) => {
      return new Promise<GameBridgeResult>((resolve) => {
        setAdPrompt({ kind, placement, resolve });
      });
    });
  }, []);

  // Drive procedural dual-oscillator bass hum smoothly during active Twin Core boss waves
  useEffect(() => {
    const active = hud.phase === 'playing' && hud.isBinarySurge && !profile.muted;
    audioRef.current?.setTwinBassHum(active);
    return () => {
      audioRef.current?.stopTwinBassHum();
    };
  }, [hud.phase, hud.isBinarySurge, profile.muted]);

  // Support ?autostart=1 (and optional ?wave=5 for Twin Core Boss inspection)
  useEffect(() => {
    document.body.dataset.state = engineRef.current?.phase ?? 'title';
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && engineRef.current?.phase === 'title') {
      engineRef.current.startGame({
        mode: 'endless',
        upgrades: profileRef.current.upgrades,
      });
      const waveParam = Number(params.get('wave'));
      if (Number.isFinite(waveParam) && waveParam >= 2) {
        engineRef.current.jumpToWave(waveParam);
      }
      syncHud();
    }
  }, [syncHud]);

  const handleStartEndless = useCallback(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine) return;
    audio?.unlock();
    keysHeldRef.current.clear();
    pointerStateRef.current.active = false;
    touchFeedbackRef.current.active = false;
    spinAccumRef.current = 0;
    setThemesOpen(false);
    setSettingsOpen(false);
    setHubTab(null);
    setPrivacyOpen(false);
    setLastRunSummary(null);
    engine.hydrateProfile(profileRef.current.bestScore, profileRef.current.coins);
    engine.startGame({
      mode: 'endless',
      upgrades: profileRef.current.upgrades,
    });
    document.body.dataset.state = 'playing';
    setHud(engine.getHudSnapshot());
    canvasRef.current?.focus();
  }, []);

  const handleStartDaily = useCallback(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine) return;
    audio?.unlock();
    keysHeldRef.current.clear();
    pointerStateRef.current.active = false;
    touchFeedbackRef.current.active = false;
    spinAccumRef.current = 0;
    setThemesOpen(false);
    setSettingsOpen(false);
    setHubTab(null);
    setPrivacyOpen(false);
    setLastRunSummary(null);

    const todayKey = getLocalDateKey();
    const rotated = ensureDailyRotation(profileRef.current, todayKey);
    if (rotated !== profileRef.current) {
      saveProfile(rotated);
      setProfile(rotated);
    }

    engine.hydrateProfile(rotated.bestScore, rotated.coins);
    engine.startGame({
      mode: 'daily',
      dailyDateKey: rotated.dailyChallenge.dateKey,
      dailyTargetScore: rotated.dailyChallenge.targetScore,
    });
    document.body.dataset.state = 'playing';
    setHud(engine.getHudSnapshot());
    canvasRef.current?.focus();
  }, []);

  const handleRestartCurrentMode = useCallback(() => {
    const mode = engineRef.current?.mode ?? 'endless';
    if (mode === 'daily') {
      handleStartDaily();
    } else {
      handleStartEndless();
    }
  }, [handleStartDaily, handleStartEndless]);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine) return;
    if (engine.phase === 'playing') {
      engine.pause();
      audio?.stopRepelHum();
      audio?.stopTwinBassHum();
      keysHeldRef.current.clear();
    } else if (engine.phase === 'paused') {
      engine.resume();
    }
    syncHud();
  }, [syncHud]);

  const handleReturnTitle = useCallback(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine) return;
    audio?.stopRepelHum();
    audio?.stopTwinBassHum();
    keysHeldRef.current.clear();
    touchFeedbackRef.current.active = false;
    setThemesOpen(false);
    setSettingsOpen(false);
    setHubTab(null);
    setPrivacyOpen(false);
    setLastRunSummary(null);
    engine.returnToTitle();
    syncHud();
  }, [syncHud]);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    const nextMuted = !profileRef.current.muted;
    if (!nextMuted) {
      audio?.unlock();
    }
    audio?.setMuted(nextMuted);
    const updated: PersistedProfile = { ...profileRef.current, muted: nextMuted };
    saveProfile(updated);
    setProfile(updated);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    audioRef.current?.unlock();
    audioRef.current?.playUiTap();
    setProfile((prev) => {
      const updated: PersistedProfile = {
        ...prev,
        settings: { ...prev.settings, ...patch },
      };
      saveProfile(updated);
      return updated;
    });
  }, []);

  const handleSkipOnboarding = useCallback(() => {
    setCoachStep(3);
    setProfile((prev) => {
      if (prev.onboardingDone) return prev;
      const updated: PersistedProfile = { ...prev, onboardingDone: true };
      saveProfile(updated);
      return updated;
    });
  }, []);

  const handleReplayGuide = useCallback(() => {
    audioRef.current?.playUiTap();
    spinAccumRef.current = 0;
    setCoachStep(0);
    setProfile((prev) => {
      const updated: PersistedProfile = { ...prev, onboardingDone: false };
      saveProfile(updated);
      return updated;
    });
    setSettingsOpen(false);
  }, []);

  const handleUseBooster = useCallback(
    (id: BoosterId) => {
      const engine = engineRef.current;
      if (!engine) return;
      audioRef.current?.unlock();
      if (engine.activateBooster(id)) {
        syncProfileFromEngine();
        syncHud();
      }
    },
    [syncHud, syncProfileFromEngine]
  );

  const handleBuyBooster = useCallback(
    (id: BoosterId) => {
      const engine = engineRef.current;
      if (!engine) return;
      audioRef.current?.unlock();
      const cost = BOOSTER_COSTS[id];
      if (engine.spendCoins(cost)) {
        engine.addBoosterCharge(id, 1);
        engine.activateBooster(id);
        syncProfileFromEngine();
        syncHud();
      }
    },
    [syncHud, syncProfileFromEngine]
  );

  const handleRefillBoostersAd = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !window.GameBridge) return;
    const wasPlaying = engine.phase === 'playing';
    if (wasPlaying) {
      engine.pause();
      syncHud();
    }
    const res = await window.GameBridge.showRewardedAd('refill_boosters');
    if (res.rewarded) {
      engine.refillAllBoosters();
    }
    if (wasPlaying) {
      engine.resume();
    }
    syncHud();
  }, [syncHud]);

  const handleSecondChance = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !window.GameBridge) return;
    const res = await window.GameBridge.showRewardedAd('second_chance');
    if (res.rewarded) {
      setLastRunSummary(null);
      engine.applySecondChance();
      syncHud();
    }
  }, [syncHud]);

  const handleDoubleCoins = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine || !window.GameBridge) return;
    const res = await window.GameBridge.showRewardedAd('double_coins');
    if (res.rewarded) {
      engine.applyDoubleCoinsReward();
      syncProfileFromEngine();
      syncHud();
    }
  }, [syncHud, syncProfileFromEngine]);

  const handleClaimQuest = useCallback(
    (questId: string) => {
      audioRef.current?.unlock();
      const res = claimQuestReward(profileRef.current, questId);
      if (!res.claimed) return;
      saveProfile(res.profile);
      engineRef.current?.hydrateProfile(res.profile.bestScore, res.profile.coins);
      setProfile(res.profile);
      audioRef.current?.playQuestClaim();
      syncHud();
    },
    [syncHud]
  );

  const handlePurchaseUpgrade = useCallback(
    (upgradeId: UpgradeId) => {
      audioRef.current?.unlock();
      const res = purchaseUpgrade(profileRef.current, upgradeId);
      if (!res.purchased) return;
      saveProfile(res.profile);
      engineRef.current?.hydrateProfile(res.profile.bestScore, res.profile.coins);
      setProfile(res.profile);
      audioRef.current?.playUpgrade();
      syncHud();
    },
    [syncHud]
  );

  const handleSelectTheme = useCallback((id: ThemeId) => {
    setProfile((prev) => {
      if (!prev.unlockedThemes.includes(id)) return prev;
      const updated: PersistedProfile = { ...prev, activeTheme: id };
      saveProfile(updated);
      return updated;
    });
  }, []);

  const handleUnlockTheme = useCallback((id: ThemeId) => {
    const cost = THEMES[id].cost;
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.spendCoins(cost)) {
      setProfile((prev) => {
        const unlockedThemes = prev.unlockedThemes.includes(id)
          ? prev.unlockedThemes
          : [...prev.unlockedThemes, id];
        const updated: PersistedProfile = {
          ...prev,
          coins: Math.round(engine.coins),
          activeTheme: id,
          unlockedThemes,
        };
        saveProfile(updated);
        return updated;
      });
      syncHud();
    }
  }, [syncHud]);

  // Keyboard shortcuts & focus-loss hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (adPrompt) return;

      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      if (engine.phase === 'title') {
        if (
          (e.code === 'Enter' || e.code === 'Space') &&
          !themesOpen &&
          !settingsOpen &&
          !privacyOpen &&
          !hubTab
        ) {
          e.preventDefault();
          handleStartEndless();
        } else if (e.code === 'Escape') {
          if (settingsOpen) setSettingsOpen(false);
          else if (hubTab) setHubTab(null);
          else if (themesOpen) setThemesOpen(false);
          else if (privacyOpen) setPrivacyOpen(false);
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (hubTab) {
          setHubTab(null);
          return;
        }
        if (themesOpen) {
          setThemesOpen(false);
          return;
        }
        if (privacyOpen) {
          setPrivacyOpen(false);
          return;
        }
        if (engine.phase === 'playing' || engine.phase === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (engine.phase !== 'playing') return;

      keysHeldRef.current.add(e.code);

      if (e.code === 'Space') {
        e.preventDefault();
        engine.setRepel(true);
      } else if (e.code === 'Digit1') {
        handleUseBooster('black_hole');
      } else if (e.code === 'Digit2') {
        handleUseBooster('transmute');
      } else if (e.code === 'Digit3') {
        handleUseBooster('time_freeze');
      } else if (e.code === 'KeyE') {
        engine.triggerAnySupernova();
        syncHud();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
      if (e.code === 'Space') {
        engineRef.current?.setRepel(false);
      }
    };

    const clearInputs = () => {
      keysHeldRef.current.clear();
      pointerStateRef.current.active = false;
      touchFeedbackRef.current.active = false;
      engineRef.current?.setRepel(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, [
    adPrompt,
    handleStartEndless,
    handleToggleMute,
    handleTogglePause,
    handleUseBooster,
    hubTab,
    privacyOpen,
    settingsOpen,
    syncHud,
    themesOpen,
  ]);

  // Mount High-DPI ResizeObserver Canvas and 60fps decoupled simulation loop ONCE
  useEffect(() => {
    const container = canvasContainerRef.current;
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!container || !canvas || !engine) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let cssW = Math.max(1, container.clientWidth);
    let cssH = Math.max(1, container.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let lastDrawnThemeId = '';
    let lastDrawnPhase = '';
    let lastDrawnColorblind = false;
    let needsStaticRedraw = true;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      cssW = Math.max(1, Math.floor(rect.width));
      cssH = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(cssW * dpr));
      canvas.height = Math.max(1, Math.floor(cssH * dpr));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      transformRef.current = computeArenaTransform(cssW, cssH);
      needsStaticRedraw = true;
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      const isActiveSim = engine.phase === 'playing' || engine.phase === 'title';

      if (engine.phase === 'playing') {
        const left = keysHeldRef.current.has('ArrowLeft') || keysHeldRef.current.has('KeyA');
        const right = keysHeldRef.current.has('ArrowRight') || keysHeldRef.current.has('KeyD');
        const sens = getSpinSensitivityMultiplier(profileRef.current.settings.spinSensitivity);
        if (left && !right) {
          engine.setAngularVelocity(-2.95 * sens);
          spinAccumRef.current += 2.95 * dt;
          if (coachStepRef.current === 0 && spinAccumRef.current >= 0.45) {
            setCoachStep(1);
          }
        } else if (right && !left) {
          engine.setAngularVelocity(2.95 * sens);
          spinAccumRef.current += 2.95 * dt;
          if (coachStepRef.current === 0 && spinAccumRef.current >= 0.45) {
            setCoachStep(1);
          }
        }
      }

      if (isActiveSim) {
        engine.step(dt);
      }

      const curSettings = profileRef.current.settings;
      const themeChanged = lastDrawnThemeId !== themeRef.current.id;
      const phaseChanged = lastDrawnPhase !== engine.phase;
      const cbChanged = lastDrawnColorblind !== curSettings.colorblindMode;
      if (isActiveSim || needsStaticRedraw || themeChanged || phaseChanged || cbChanged) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        transformRef.current = renderArena(ctx, engine, themeRef.current, cssW, cssH, {
          colorblindMode: curSettings.colorblindMode,
          reducedMotion: curSettings.reducedMotion,
          touchFeedback: touchFeedbackRef.current,
        });
        ctx.restore();
        lastDrawnThemeId = themeRef.current.id;
        lastDrawnPhase = engine.phase;
        lastDrawnColorblind = curSettings.colorblindMode;
        needsStaticRedraw = false;
      }

      // Throttle React HUD updates to ~10Hz (or immediately on phase transitions)
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.1) {
        hudSyncAccum = 0;
        const snap = engine.getHudSnapshot();
        setHud((prev) => {
          if (
            prev.phase === snap.phase &&
            prev.mode === snap.mode &&
            prev.score === snap.score &&
            prev.wave === snap.wave &&
            prev.waveProgress === snap.waveProgress &&
            prev.isBinarySurge === snap.isBinarySurge &&
            Math.abs(prev.twinWarningRemaining - snap.twinWarningRemaining) < 0.08 &&
            Math.abs(prev.feverRemaining - snap.feverRemaining) < 0.08 &&
            prev.coins === snap.coins &&
            prev.comboMultiplier === snap.comboMultiplier &&
            Math.abs(prev.comboRatio - snap.comboRatio) < 0.02 &&
            Math.abs(prev.freezeRemaining - snap.freezeRemaining) < 0.08 &&
            prev.boosters.black_hole === snap.boosters.black_hole &&
            prev.boosters.transmute === snap.boosters.transmute &&
            prev.boosters.time_freeze === snap.boosters.time_freeze &&
            prev.repelActive === snap.repelActive
          ) {
            return prev;
          }
          return snap;
        });
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Coordinate helper: screen pointer -> logical arena world coordinates
  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const t = transformRef.current;
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      wx: (lx - t.cx) / t.scale,
      wy: (ly - t.cy) / t.scale,
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const engine = engineRef.current;
      if (!engine || engine.phase !== 'playing') return;

      audioRef.current?.unlock();
      e.currentTarget.setPointerCapture(e.pointerId);

      const { wx, wy } = screenToWorld(e.clientX, e.clientY);

      // 1. Check if tapping an Orbiting Supernova Star first
      if (engine.triggerSupernovaAt(wx, wy)) {
        syncHud();
        return;
      }

      // 2. Check if tapping/holding either Singularity Core (Single or Twin Core A/B)
      const isCoreTap = engine.isPointInAnyCore(wx, wy, 1.5);

      pointerStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        mode: isCoreTap ? 'repel' : 'rotate',
        lastAngle: Math.atan2(wy, wx),
        lastX: e.clientX,
        lastY: e.clientY,
      };
      touchFeedbackRef.current = {
        active: true,
        mode: isCoreTap ? 'repel' : 'rotate',
        wx,
        wy,
        spinDir: 0,
      };

      if (isCoreTap) {
        engine.setRepel(true);
      }
    },
    [screenToWorld, syncHud]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const engine = engineRef.current;
      if (!engine) return;

      const { wx, wy } = screenToWorld(e.clientX, e.clientY);

      if (engine.phase === 'title') {
        engine.titleCursorAngle = Math.max(-1, Math.min(1, wx / 160));
        return;
      }

      const ps = pointerStateRef.current;
      if (!ps.active || ps.pointerId !== e.pointerId || engine.phase !== 'playing') return;

      if (ps.mode === 'repel') {
        touchFeedbackRef.current.wx = wx;
        touchFeedbackRef.current.wy = wy;
        // Allow seamlessly transitioning into rotation if user drags far outside the active core(s)
        if (!engine.isPointInAnyCore(wx, wy, 2.05)) {
          ps.mode = 'rotate';
          ps.lastAngle = Math.atan2(wy, wx);
          touchFeedbackRef.current.mode = 'rotate';
          engine.setRepel(false);
        }
        return;
      }

      const angle = Math.atan2(wy, wx);
      let delta = angle - ps.lastAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;

      // Also blend subtle horizontal drag near outer perimeter for effortless one-thumb swiping
      const dist = Math.hypot(wx, wy);
      if (dist < CORE_RADIUS * 1.15) {
        const dx = e.clientX - ps.lastX;
        delta = dx * 0.012;
      }

      const sens = getSpinSensitivityMultiplier(profileRef.current.settings.spinSensitivity);
      const scaledDelta = delta * sens;

      engine.rotateClusterBy(scaledDelta);
      ps.lastAngle = angle;
      ps.lastX = e.clientX;
      ps.lastY = e.clientY;
      touchFeedbackRef.current = {
        active: true,
        mode: 'rotate',
        wx,
        wy,
        spinDir: Math.abs(scaledDelta) > 0.004 ? Math.sign(scaledDelta) : touchFeedbackRef.current.spinDir * 0.85,
      };

      // Advance step 0 of live onboarding coach once player spins smoothly
      if (coachStepRef.current === 0) {
        spinAccumRef.current += Math.abs(scaledDelta);
        if (spinAccumRef.current >= 0.45) {
          setCoachStep(1);
        }
      }

      // Magnetic detent micro-haptic tick when rotating into a fresh 3+ merge snap preview
      const mergeSnaps = engine.getSnapPreviews().filter((p) => p.willMerge);
      const snapKey = mergeSnaps.map((p) => `${p.incomingId}:${p.targetOrbId}`).join('|');
      if (snapKey && snapKey !== lastSnapKeyRef.current) {
        const hasSupernova = mergeSnaps.some((p) => p.willForgeSupernova);
        audioRef.current?.playSnapTick(hasSupernova);
      }
      lastSnapKeyRef.current = snapKey;
    },
    [screenToWorld]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const ps = pointerStateRef.current;
    if (ps.active && ps.pointerId === e.pointerId) {
      if (ps.mode === 'repel') {
        engineRef.current?.setRepel(false);
      }
      ps.active = false;
      ps.mode = 'none';
      touchFeedbackRef.current.active = false;
      touchFeedbackRef.current.mode = 'none';
    }
  }, []);

  const activeTheme = THEMES[profile.activeTheme];
  const isTitle = hud.phase === 'title';
  const rank = getAlchemistRank(profile.xp);
  const claimableQuests = countClaimableQuests(profile.dailyQuests);

  return (
    <main
      className="safe-area-shell flex flex-col relative"
      style={{ backgroundColor: activeTheme.bgOuter }}
    >
      {/* Zone 1: Compact Top HUD (shown during active gameplay & status modals) */}
      {!isTitle && (
        <TopHud
          hud={hud}
          theme={activeTheme}
          muted={profile.muted}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Boss Wave Stability / Quota Bar (compact shrink-0 strip below Top HUD on every 5th wave) */}
      {!isTitle && hud.isBinarySurge && (
        <div
          className="shrink-0 w-full z-20 px-3 py-1.5 [@media(max-height:460px)]:py-0.5 border-b select-none"
          style={{
            backgroundColor: 'rgba(18, 12, 34, 0.96)',
            borderColor: 'rgba(251, 191, 36, 0.42)',
          }}
          data-testid="boss-quota-bar"
          aria-label="Twin Gravity Core Boss Quota"
        >
          <div className="max-w-xl mx-auto flex flex-col gap-1 [@media(max-height:460px)]:gap-0.5">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] leading-none">
              <span className="font-extrabold tracking-[0.14em] uppercase text-amber-300 flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
                TWIN CORES · BOSS WAVE {hud.wave}
              </span>
              <span className="font-numeric font-extrabold text-sky-300 whitespace-nowrap">
                {hud.waveProgress} / {hud.waveTarget} ORBS · BRIDGE 2×
              </span>
            </div>
            <div className="h-2 [@media(max-height:460px)]:h-1.5 w-full rounded-full bg-slate-900 border border-amber-400/35 overflow-hidden">
              <div
                className="h-full rounded-full origin-left transition-transform duration-150"
                style={{
                  background: 'linear-gradient(90deg, #38bdf8 0%, #fbbf24 55%, #f97316 100%)',
                  transform: `scaleX(${Math.min(1, hud.waveProgress / Math.max(1, hud.waveTarget))})`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Zone 2: Auto-fitting ResizeObserver HTML5 Canvas */}
      <div
        ref={canvasContainerRef}
        className="flex-1 min-h-0 relative w-full overflow-hidden"
        data-testid="arena-container"
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onContextMenu={(e) => e.preventDefault()}
          className="block w-full h-full outline-none touch-none"
          aria-label="Orbital Alchemy 360-degree magnetic core game arena"
        />

        {/* Sleek, non-blocking Binary Boss Warning Banner */}
        {hud.phase === 'playing' && hud.twinWarningRemaining > 0 && (
          <div
            className="pointer-events-none absolute top-2.5 [@media(max-height:460px)]:top-1 left-0 right-0 flex justify-center px-3 z-20"
            data-testid="twin-warning-banner"
          >
            <div
              className="px-3.5 py-1.5 [@media(max-height:460px)]:py-1 rounded-lg border-2 text-center shadow-lg max-w-sm"
              style={{
                backgroundColor: 'rgba(28, 10, 26, 0.94)',
                borderColor: '#f59e0b',
              }}
            >
              <div className="text-[11px] sm:text-xs font-black tracking-[0.15em] uppercase text-amber-300 leading-tight">
                WARNING: TWIN SINGULARITY DETECTED
              </div>
              <div className="text-[10px] font-semibold text-sky-200 mt-0.5 leading-tight [@media(max-height:460px)]:hidden">
                Counter-rotate cores · Bridge matching colors for 2× fusion
              </div>
            </div>
          </div>
        )}

        {/* Interactive 3-step live touch coach (first run) or quiet Wave 1 Daily cue */}
        {hud.phase === 'playing' && !profile.onboardingDone && coachStep < 3 ? (
          <div className="pointer-events-none absolute bottom-2 left-0 right-0 flex justify-center px-3">
            <div
              className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-[11px] font-semibold text-slate-100 shadow-lg max-w-sm"
              style={{
                backgroundColor: activeTheme.surface,
                borderColor: activeTheme.accent,
              }}
              data-testid="live-coach-banner"
            >
              <span className="font-numeric font-bold shrink-0" style={{ color: activeTheme.accent }}>
                {coachStep + 1}/3
              </span>
              <span className="leading-snug">
                {coachStep === 0
                  ? 'Drag anywhere to spin the crystal ring'
                  : coachStep === 1
                    ? 'Line up 3 matching orbs to Gravity Merge'
                    : 'Hold the center core for Repel Pulse'}
              </span>
              <button
                type="button"
                onClick={handleSkipOnboarding}
                className="text-[10px] text-slate-400 hover:text-white underline underline-offset-2 shrink-0 cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>
        ) : hud.phase === 'playing' && hud.wave === 1 && hud.totalMerges === 0 ? (
          <div className="pointer-events-none absolute bottom-2 left-0 right-0 flex justify-center px-4">
            <span className="text-[11px] font-medium text-slate-300/85 hud-text-stroke text-center">
              {hud.mode === 'daily'
                ? `Daily Seed #${hud.dailyDateKey} · Reach ${hud.dailyTargetScore.toLocaleString()} to claim Mastery Chest`
                : 'Drag to spin cluster · Hold center core to repel incoming orbs'}
            </span>
          </div>
        ) : null}

        {/* Title Screen Overlay */}
        {isTitle && (
          <TitleOverlay
            bestScore={profile.bestScore}
            coins={profile.coins}
            rankLevel={rank.level}
            rankTitle={rank.title}
            rankAccent={rank.accent}
            dailyCompleted={profile.dailyChallenge.completed}
            dailyStreak={profile.dailyChallenge.streak}
            claimableQuests={claimableQuests}
            theme={activeTheme}
            muted={profile.muted}
            onStart={handleStartEndless}
            onStartDaily={() => setHubTab('daily')}
            onOpenHub={() => setHubTab('quests')}
            onOpenThemes={() => setThemesOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenPrivacy={() => setPrivacyOpen(true)}
            onToggleMute={handleToggleMute}
          />
        )}
      </div>

      {/* Zone 3: Bottom Tactical Dock */}
      {!isTitle && (
        <BottomDock
          hud={hud}
          theme={activeTheme}
          onUseBooster={handleUseBooster}
          onBuyBooster={handleBuyBooster}
          onRefillBoostersAd={handleRefillBoostersAd}
        />
      )}

      {/* Status & Settings Modals */}
      {hud.phase === 'paused' && !themesOpen && !settingsOpen && !privacyOpen && !hubTab && !adPrompt && (
        <PauseModal
          hud={hud}
          theme={activeTheme}
          onResume={handleTogglePause}
          onRestart={handleRestartCurrentMode}
          onOpenThemes={() => setThemesOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenPrivacy={() => setPrivacyOpen(true)}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {hud.phase === 'gameover' && !privacyOpen && !hubTab && !settingsOpen && !adPrompt && (
        <GameOverModal
          hud={hud}
          theme={activeTheme}
          rank={rank}
          runSummary={lastRunSummary}
          claimableQuests={claimableQuests}
          onRestart={handleRestartCurrentMode}
          onSecondChance={handleSecondChance}
          onDoubleCoins={handleDoubleCoins}
          onOpenQuests={() => setHubTab('quests')}
          onReturnTitle={handleReturnTitle}
          onOpenPrivacy={() => setPrivacyOpen(true)}
        />
      )}

      {hubTab && (
        <ProgressionModal
          profile={profile}
          theme={activeTheme}
          activeTab={hubTab}
          onChangeTab={setHubTab}
          onClaimQuest={handleClaimQuest}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onStartDaily={handleStartDaily}
          onClose={() => setHubTab(null)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          muted={profile.muted}
          settings={profile.settings}
          theme={activeTheme}
          onToggleMute={handleToggleMute}
          onUpdateSettings={handleUpdateSettings}
          onReplayGuide={handleReplayGuide}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {themesOpen && (
        <ThemesModal
          activeTheme={profile.activeTheme}
          unlockedThemes={profile.unlockedThemes}
          coins={profile.coins}
          currentThemeSpec={activeTheme}
          onSelectTheme={handleSelectTheme}
          onUnlockTheme={handleUnlockTheme}
          onClose={() => setThemesOpen(false)}
        />
      )}

      {privacyOpen && (
        <PrivacyModal theme={activeTheme} onClose={() => setPrivacyOpen(false)} />
      )}

      {adPrompt && (
        <AdSimulationModal
          kind={adPrompt.kind}
          placement={adPrompt.placement}
          theme={activeTheme}
          onComplete={(rewarded) => {
            const { resolve, kind, placement } = adPrompt;
            setAdPrompt(null);
            resolve(
              kind === 'rewarded'
                ? { rewarded, placement }
                : { shown: true }
            );
          }}
        />
      )}
    </main>
  );
}
