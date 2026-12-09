// NEON TIDE — Scoring engine, T-I-D-E rollover lanes, PEARL Jackpot, Kraken Multiball, Skill Shot, and Ball Save.

import { COLORS, PHYSICS, SCORING } from './config.js';

function createDefaultStorage() {
  return {
    getHighScore() {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('neon_tide_high_score') : null;
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
      } catch {
        return 0;
      }
    },
    setHighScore(value) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('neon_tide_high_score', String(Math.floor(value)));
        }
      } catch {
        // Ignore storage errors in restricted environments
      }
    },
  };
}

/**
 * Create the pinball game rules and scoring state machine.
 */
export function createRulesEngine({ storage = createDefaultStorage() } = {}) {
  const state = {
    phase: 'title',
    score: 0,
    highScore: storage.getHighScore(),
    ballsRemaining: SCORING.initialBalls,
    activeBalls: 1,
    ballInShooter: true,
    multiplierIndex: 0,
    comboCount: 0,
    comboTimer: 0,
    tideLanes: [false, false, false, false],
    skillShotIndex: 1,
    skillShotTimer: 0,
    pearlTargets: [false, false, false, false, false],
    pearlJackpotLevel: 0,
    pearlJackpotTimer: 0,
    krakenLocks: 0,
    krakenMultiballActive: false,
    ballSaveTimer: 0,
    ballSaveUsed: false,
    lastCallout: null,
    totalHits: 0,
  };

  function getMultiplier() {
    return SCORING.multiplierSteps[Math.min(state.multiplierIndex, SCORING.multiplierSteps.length - 1)];
  }

  function setCallout(text, color = COLORS.cyan, duration = 2.0) {
    state.lastCallout = { text, color, timer: duration };
  }

  function bumpMultiplier(minSteps = 1) {
    state.multiplierIndex = Math.min(SCORING.multiplierSteps.length - 1, state.multiplierIndex + minSteps);
  }

  function addComboHit() {
    state.comboCount += 1;
    state.comboTimer = SCORING.comboWindow;
    if (state.comboCount >= 6) state.multiplierIndex = Math.max(state.multiplierIndex, 3);
    else if (state.comboCount >= 4) state.multiplierIndex = Math.max(state.multiplierIndex, 2);
    else if (state.comboCount >= 2) state.multiplierIndex = Math.max(state.multiplierIndex, 1);
  }

  function addScore(basePoints) {
    const earned = Math.round(basePoints * getMultiplier());
    state.score += earned;
    if (state.score > state.highScore) {
      state.highScore = state.score;
      storage.setHighScore(state.highScore);
    }
    return earned;
  }

  function resetBallState() {
    state.multiplierIndex = 0;
    state.comboCount = 0;
    state.comboTimer = 0;
    state.skillShotTimer = 0;
    state.pearlJackpotTimer = 0;
    state.krakenMultiballActive = false;
    state.ballSaveTimer = 0;
    state.ballSaveUsed = false;
  }

  function startGame() {
    state.phase = 'playing';
    state.score = 0;
    state.ballsRemaining = SCORING.initialBalls;
    state.activeBalls = 1;
    state.ballInShooter = true;
    state.tideLanes = [false, false, false, false];
    state.pearlTargets = [false, false, false, false, false];
    state.pearlJackpotLevel = 0;
    state.krakenLocks = 0;
    state.totalHits = 0;
    state.skillShotIndex = 1;
    resetBallState();
    setCallout('AIM FOR FLASHING LANE I!', COLORS.gold, 2.8);
  }

  function togglePause() {
    if (state.phase === 'playing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'playing';
  }

  function onPlunge(power = 0.8) {
    if (state.phase !== 'playing' || !state.ballInShooter) return;
    state.ballInShooter = false;
    state.skillShotTimer = SCORING.skillShotWindow;
    if (!state.ballSaveUsed) {
      state.ballSaveTimer = PHYSICS.ballSaveDuration;
    }
    setCallout(`SKILL SHOT: LANE ${['T', 'I', 'D', 'E'][state.skillShotIndex]}`, COLORS.gold, 2.4);
  }

  function onShooterReady() {
    if (state.phase === 'playing') {
      state.ballInShooter = true;
    }
  }

  function onFlipper(side) {
    if (state.phase !== 'playing') return;
    const lanes = state.tideLanes;
    if (side === 'left') {
      state.tideLanes = [lanes[1], lanes[2], lanes[3], lanes[0]];
    } else if (side === 'right') {
      state.tideLanes = [lanes[3], lanes[0], lanes[1], lanes[2]];
    }
  }

  function onEvent(event) {
    const out = { points: 0, resetPearlTargets: false, spawnExtraBalls: 0, sound: event.type };
    if (state.phase !== 'playing') return out;
    state.totalHits += 1;

    if (event.type === 'bumper') {
      out.points = addScore(SCORING.bumper);
      addComboHit();
      setCallout(`JELLY +${out.points}`, COLORS.cyan, 1.1);
    } else if (event.type === 'slingshot') {
      out.points = addScore(SCORING.slingshot);
    } else if (event.type === 'lane') {
      const idx = event.index;
      let earned = 0;
      if (state.skillShotTimer > 0 && idx === state.skillShotIndex) {
        bumpMultiplier(1);
        earned += addScore(SCORING.skillShot);
        state.skillShotTimer = 0;
        addComboHit();
        setCallout(`SKILL SHOT! +${earned}`, COLORS.gold, 2.2);
        out.sound = 'skillshot';
      }
      state.tideLanes[idx] = true;
      earned += addScore(SCORING.rollover);
      if (state.tideLanes.every(Boolean)) {
        state.tideLanes = [false, false, false, false];
        bumpMultiplier(1);
        earned += addScore(SCORING.tideComplete);
        addComboHit();
        setCallout(`TIDE SURGE x${getMultiplier()}!`, COLORS.emerald, 2.2);
        out.sound = 'tide_complete';
      }
      out.points = earned;
    } else if (event.type === 'pearl') {
      const idx = event.index;
      if (!state.pearlTargets[idx]) {
        state.pearlTargets[idx] = true;
        addComboHit();
        out.points = addScore(SCORING.pearlTarget);
        setCallout(`PEARL ${['P', 'E', 'A', 'R', 'L'][idx]} +${out.points}`, COLORS.gold, 1.4);
        if (state.pearlTargets.every(Boolean)) {
          state.pearlTargets = [false, false, false, false, false];
          state.pearlJackpotTimer = SCORING.pearlJackpotDuration;
          out.resetPearlTargets = true;
          out.sound = 'jackpot_lit';
          setCallout('PEARL JACKPOT LIT — SHOOT RAMPS!', COLORS.gold, 2.8);
        }
      }
    } else if (event.type === 'ramp') {
      addComboHit();
      const base = event.id === 'coral_loop' ? SCORING.coralLoop : SCORING.abyssRamp;
      let earned = addScore(base);
      let calloutText = event.id === 'coral_loop' ? `CORAL LOOP +${earned}` : `ABYSS RAMP +${earned}`;
      let calloutColor = event.id === 'coral_loop' ? COLORS.cyan : COLORS.magenta;

      if (state.pearlJackpotTimer > 0) {
        const jackpotBase = Math.min(
          SCORING.pearlJackpotMax,
          SCORING.pearlJackpotBase + state.pearlJackpotLevel * SCORING.pearlJackpotStep,
        );
        const jp = addScore(jackpotBase);
        earned += jp;
        state.pearlJackpotLevel += 1;
        state.pearlJackpotTimer = 0;
        calloutText = `PEARL JACKPOT! +${jp}`;
        calloutColor = COLORS.gold;
        out.sound = 'jackpot';
      }

      if (state.krakenMultiballActive) {
        const kjp = addScore(SCORING.krakenJackpot);
        earned += kjp;
        calloutText = `KRAKEN JACKPOT! +${kjp}`;
        calloutColor = COLORS.magenta;
        out.sound = 'jackpot';
      } else if (event.id === 'abyss_ramp') {
        state.krakenLocks += 1;
        if (state.krakenLocks >= 3) {
          state.krakenLocks = 0;
          state.krakenMultiballActive = true;
          state.activeBalls += 2;
          if (!state.ballSaveUsed) {
            state.ballSaveTimer = Math.max(state.ballSaveTimer, 10.0);
          }
          const mb = addScore(SCORING.krakenStart);
          earned += mb;
          out.spawnExtraBalls = 2;
          out.sound = 'multiball';
          calloutText = 'KRAKEN MULTIBALL!!';
          calloutColor = COLORS.magenta;
        } else {
          calloutText = `KRAKEN LOCK ${state.krakenLocks}/3`;
          calloutColor = COLORS.magenta;
        }
      }

      setCallout(calloutText, calloutColor, 2.4);
      out.points = earned;
    }

    return out;
  }

  function onDrain() {
    if (state.phase !== 'playing') return { action: 'none' };
    state.activeBalls = Math.max(0, state.activeBalls - 1);

    if (state.activeBalls >= 1) {
      if (state.krakenMultiballActive && state.activeBalls === 1) {
        state.krakenMultiballActive = false;
        setCallout('SINGLE BALL PLAY', COLORS.cyan, 1.8);
      }
      return { action: 'continue' };
    }

    if (state.ballSaveTimer > 0 && !state.ballSaveUsed) {
      state.activeBalls = 1;
      state.ballInShooter = true;
      state.ballSaveTimer = 0;
      state.ballSaveUsed = true;
      setCallout('BALL SAVED!', COLORS.emerald, 2.2);
      return { action: 'ball_save' };
    }

    state.ballsRemaining -= 1;
    resetBallState();
    if (state.ballsRemaining <= 0) {
      state.phase = 'gameover';
      storage.setHighScore(state.highScore);
      setCallout('GAME OVER', COLORS.coral, 4.0);
      return { action: 'gameover' };
    }

    state.activeBalls = 1;
    state.ballInShooter = true;
    const ballNum = SCORING.initialBalls - state.ballsRemaining + 1;
    state.skillShotIndex = [1, 2, 0][(ballNum - 1) % 3];
    setCallout(`BALL ${ballNum} — AIM LANE ${['T', 'I', 'D', 'E'][state.skillShotIndex]}`, COLORS.gold, 2.2);
    return { action: 'next_ball' };
  }

  function update(dt) {
    if (state.phase !== 'playing') return;
    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer === 0) state.comboCount = 0;
    }
    if (state.skillShotTimer > 0) {
      state.skillShotTimer = Math.max(0, state.skillShotTimer - dt);
    }
    if (state.pearlJackpotTimer > 0) {
      state.pearlJackpotTimer = Math.max(0, state.pearlJackpotTimer - dt);
    }
    if (state.ballSaveTimer > 0) {
      state.ballSaveTimer = Math.max(0, state.ballSaveTimer - dt);
    }
    if (state.lastCallout && state.lastCallout.timer > 0) {
      state.lastCallout.timer = Math.max(0, state.lastCallout.timer - dt);
      if (state.lastCallout.timer === 0) state.lastCallout = null;
    }
  }

  function getSnapshot() {
    const ballNumber =
      state.phase === 'gameover'
        ? SCORING.initialBalls
        : Math.min(SCORING.initialBalls, SCORING.initialBalls - state.ballsRemaining + 1);
    const pearlJackpotValue = Math.min(
      SCORING.pearlJackpotMax,
      SCORING.pearlJackpotBase + state.pearlJackpotLevel * SCORING.pearlJackpotStep,
    );
    return {
      phase: state.phase,
      score: state.score,
      highScore: state.highScore,
      ballsRemaining: state.ballsRemaining,
      ballNumber,
      activeBalls: state.activeBalls,
      ballInShooter: state.ballInShooter,
      multiplier: getMultiplier(),
      comboCount: state.comboCount,
      comboTimer: state.comboTimer,
      tideLanes: [...state.tideLanes],
      skillShotIndex: state.skillShotIndex,
      skillShotTimer: state.skillShotTimer,
      pearlTargets: [...state.pearlTargets],
      pearlJackpotLevel: state.pearlJackpotLevel,
      pearlJackpotValue,
      pearlJackpotTimer: state.pearlJackpotTimer,
      krakenLocks: state.krakenLocks,
      krakenMultiballActive: state.krakenMultiballActive,
      ballSaveTimer: state.ballSaveTimer,
      ballSaveActive: state.ballSaveTimer > 0 && !state.ballSaveUsed,
      lastCallout: state.lastCallout ? { ...state.lastCallout } : null,
      totalHits: state.totalHits,
    };
  }

  return {
    startGame,
    togglePause,
    onPlunge,
    onShooterReady,
    onFlipper,
    onEvent,
    onDrain,
    update,
    getSnapshot,
  };
}
