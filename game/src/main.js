// NEON TIDE — Entry loop, audio/physics/rules wiring, and deterministic screenshot scene staging.

import { COLORS, PHYSICS } from './config.js';
import { createTableLayout } from './table.js';
import { createRulesEngine } from './rules.js';
import { createPhysicsWorld } from './physics.js';
import { createAudioEngine } from './audio.js';
import { createInputController } from './input.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const MatterLib = window.Matter;
const layout = createTableLayout();
const rules = createRulesEngine();
const physics = createPhysicsWorld(MatterLib, layout, PHYSICS);
const audio = createAudioEngine();
const renderer = createRenderer(canvas, layout);

const effects = {
  particles: [],
  popups: [],
  shakeTimer: 0,
  shakeX: 0,
  shakeY: 0,
};

function spawnBurst(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (i % 3) * 0.15;
    const spd = 90 + (i % 5) * 45;
    effects.particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 4 + (i % 3),
      color,
      life: 0.45,
      maxLife: 0.45,
    });
  }
}

function addPopup(x, y, text, color) {
  effects.popups.push({
    x,
    y,
    vy: -42,
    text,
    color,
    life: 0.95,
    maxLife: 0.95,
  });
}

function triggerShake(duration = 0.14) {
  effects.shakeTimer = Math.max(effects.shakeTimer, duration);
}

function updateEffects(dt) {
  for (let i = effects.particles.length - 1; i >= 0; i--) {
    const p = effects.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) effects.particles.splice(i, 1);
  }
  for (let i = effects.popups.length - 1; i >= 0; i--) {
    const pop = effects.popups[i];
    pop.y += pop.vy * dt;
    pop.life -= dt;
    if (pop.life <= 0) effects.popups.splice(i, 1);
  }
  if (effects.shakeTimer > 0) {
    effects.shakeTimer = Math.max(0, effects.shakeTimer - dt);
    const amp = (effects.shakeTimer / 0.14) * 4;
    effects.shakeX = Math.sin(effects.shakeTimer * 95) * amp;
    effects.shakeY = Math.cos(effects.shakeTimer * 110) * amp;
  } else {
    effects.shakeX = 0;
    effects.shakeY = 0;
  }
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startNewGame() {
  effects.particles.length = 0;
  effects.popups.length = 0;
  rules.startGame();
  physics.resetPearlTargets();
  physics.setFlippers(false, false);
  physics.spawnShooterBall();
  input.reset();
  announce('NEON TIDE started. Ball 1 of 3 ready in shooter lane.');
}

const input = createInputController(canvas, {
  getPhase: () => rules.getSnapshot().phase,
  canPlunge: () => rules.getSnapshot().ballInShooter,
  onUserGesture: () => audio.unlock(),
  onStart: startNewGame,
  onPause: () => {
    rules.togglePause();
    const phase = rules.getSnapshot().phase;
    if (phase === 'paused') {
      input.reset();
      physics.setFlippers(false, false);
      physics.setPlungerPull(0);
    }
    announce(`Game ${phase}`);
  },
  onMute: () => {
    const m = audio.toggleMute();
    announce(m ? 'Sound muted' : 'Sound unmuted');
  },
  onFlipperChange: (left, right, edges) => {
    physics.setFlippers(left, right);
    if (edges.leftTriggered) {
      rules.onFlipper('left');
      audio.playEvent('flipper');
    }
    if (edges.rightTriggered) {
      rules.onFlipper('right');
      audio.playEvent('flipper');
    }
  },
  onPlungeRelease: (power) => {
    const snap = rules.getSnapshot();
    if (snap.phase !== 'playing' || !snap.ballInShooter) return;
    physics.setPlungerPull(0);
    if (physics.launchBall(power)) {
      rules.onPlunge(power);
      audio.playEvent('launch');
    }
  },
  onNudge: (dx, dy) => {
    if (physics.nudge(dx, dy)) {
      triggerShake(0.1);
    }
  },
});

function handlePhysicsEvents(events) {
  for (const ev of events) {
    if (ev.type === 'shooter_ready') {
      rules.onShooterReady();
      continue;
    }
    if (ev.type === 'ramp_enter') {
      audio.playEvent('ramp_enter');
      spawnBurst(ev.x, ev.y, ev.id === 'coral_loop' ? COLORS.cyan : COLORS.magenta, 10);
      continue;
    }
    if (ev.type === 'drain') {
      audio.playEvent('drain');
      const res = rules.onDrain();
      if (res.action === 'ball_save' || res.action === 'next_ball') {
        physics.spawnShooterBall();
        physics.resetPearlTargets();
      } else if (res.action === 'gameover') {
        physics.clearBalls();
        announce(`Game over. Final score ${rules.getSnapshot().score}`);
      }
      continue;
    }

    const res = rules.onEvent(ev);
    const col =
      ev.type === 'pearl' || ev.type === 'lane'
        ? COLORS.gold
        : ev.type === 'ramp'
          ? COLORS.magenta
          : COLORS.cyan;
    if (ev.x !== undefined && ev.y !== undefined) {
      spawnBurst(ev.x, ev.y, col, ev.type === 'ramp' ? 18 : 10);
      if (res.points > 0) addPopup(ev.x, ev.y - 12, `+${res.points}`, col);
    }
    if (ev.type === 'bumper') triggerShake(0.08);
    if (res.resetPearlTargets) physics.resetPearlTargets();
    if (res.spawnExtraBalls > 0) {
      physics.spawnMultiball(res.spawnExtraBalls);
      triggerShake(0.22);
    }
    const detail = ev.type === 'bumper' ? (ev.id === 'jelly_left' ? 0 : ev.id === 'jelly_right' ? 1 : 2) : 0;
    audio.playEvent(res.sound, detail);
  }
}

function stepSimulation(dt) {
  if (rules.getSnapshot().phase === 'playing') {
    const pull = input.update(dt);
    physics.setPlungerPull(pull);
    rules.update(dt);
    const events = physics.step(dt);
    handlePhysicsEvents(events);
  }
  updateEffects(dt);
}

/**
 * Stage deterministic gameplay scenes for ?shot=cover|ramp|multiball|title using real engine calls.
 */
function stageShotScene(shotName) {
  if (shotName === 'title') {
    physics.spawnShooterBall();
    renderer.render(rules.getSnapshot(), physics.getState(), effects, false, 1.4);
    return true;
  }

  rules.startGame();
  physics.clearBalls();

  if (shotName === 'cover') {
    rules.onPlunge(0.9);
    rules.onEvent({ type: 'lane', index: 1 });
    rules.onEvent({ type: 'lane', index: 0 });
    rules.onEvent({ type: 'pearl', index: 0 });
    rules.onEvent({ type: 'pearl', index: 1 });
    rules.onEvent({ type: 'pearl', index: 2 });
    rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
    rules.onEvent({ type: 'ramp', id: 'coral_loop' });
    rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
    rules.onEvent({ type: 'bumper', id: 'jelly_left' });

    physics.spawnBallAt(62, 360, -200, 0);
    physics.spawnBallAt(62, 394, -200, 0);
    physics.spawnBallAt(62, 428, -200, 0);
    physics.step(PHYSICS.fixedDt);
    physics.clearBalls();

    physics.spawnBallAt(218, 342, 320, -360);
    physics.setFlippers(true, false);
    for (let i = 0; i < 12; i++) {
      physics.step(PHYSICS.fixedDt);
      updateEffects(PHYSICS.fixedDt);
    }
    spawnBurst(195, 285, COLORS.cyan, 16);
    addPopup(215, 250, '+7,500', COLORS.gold);
    renderer.render(rules.getSnapshot(), physics.getState(), effects, false, 2.5);
    return true;
  }

  if (shotName === 'ramp') {
    rules.onPlunge(0.85);
    rules.onEvent({ type: 'lane', index: 2 });
    rules.onEvent({ type: 'pearl', index: 0 });
    rules.onEvent({ type: 'pearl', index: 1 });
    rules.onEvent({ type: 'ramp', id: 'coral_loop' });
    const ramp = layout.ramps[0];
    physics.spawnBallAt(ramp.entry.x, ramp.entry.y + 12, 0, -760);
    for (let i = 0; i < 54; i++) {
      physics.step(PHYSICS.fixedDt);
      updateEffects(PHYSICS.fixedDt);
    }
    spawnBurst(96, 235, COLORS.cyan, 14);
    addPopup(245, 115, 'CORAL LOOP!', COLORS.cyan);
    renderer.render(rules.getSnapshot(), physics.getState(), effects, false, 3.1);
    return true;
  }

  if (shotName === 'multiball') {
    rules.onPlunge(0.92);
    for (let i = 0; i < 5; i++) rules.onEvent({ type: 'pearl', index: i });
    rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
    rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
    const mb = rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
    physics.spawnBallAt(175, 455, -180, -240);
    physics.spawnBallAt(315, 225, 160, 120);
    physics.spawnBallAt(340, 560, -140, 260);
    if (mb.spawnExtraBalls > 0) {
      // Keep the 3 staged balls cleanly separated in open view
    }
    physics.setFlippers(false, true);
    for (let i = 0; i < 12; i++) {
      const evts = physics.step(PHYSICS.fixedDt);
      for (const e of evts) {
        if (e.x !== undefined) spawnBurst(e.x, e.y, COLORS.magenta, 10);
      }
      updateEffects(PHYSICS.fixedDt);
    }
    spawnBurst(260, 365, COLORS.coral, 16);
    spawnBurst(325, 285, COLORS.magenta, 16);
    addPopup(260, 320, 'KRAKEN MULTIBALL!', COLORS.magenta);
    renderer.render(rules.getSnapshot(), physics.getState(), effects, false, 4.2);
    return true;
  }

  return false;
}

window.__NEON_TIDE__ = {
  get snapshot() {
    return rules.getSnapshot();
  },
  get physics() {
    return physics.getState();
  },
  get muted() {
    return audio.isMuted();
  },
};

window.addEventListener('resize', () => renderer.resize());

const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam && stageShotScene(shotParam)) {
  announce(`NEON TIDE staged shot: ${shotParam}`);
} else {
  physics.spawnShooterBall();
  let lastTs = performance.now();
  let acc = 0;
  let elapsed = 0;

  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    elapsed += dt;
    acc += dt;
    while (acc >= PHYSICS.fixedDt) {
      stepSimulation(PHYSICS.fixedDt);
      acc -= PHYSICS.fixedDt;
    }
    renderer.render(rules.getSnapshot(), physics.getState(), effects, audio.isMuted(), elapsed);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
