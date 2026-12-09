import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PHYSICS } from '../game/src/config.js';
import { createTableLayout } from '../game/src/table.js';
import { createPhysicsWorld } from '../game/src/physics.js';

const require = createRequire(import.meta.url);
const Matter = require('../game/vendor/matter.min.js');

function stepSeconds(world, seconds, onEvents) {
  const steps = Math.round(seconds / PHYSICS.fixedDt);
  for (let i = 0; i < steps; i++) {
    const events = world.step(PHYSICS.fixedDt);
    if (onEvents && events.length) onEvents(events);
  }
}

test('ball spawns in shooter lane, launches cleanly over top arch after plunger pull, and cannot re-enter shooter lane', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  world.spawnShooterBall();
  const initial = world.getState().balls[0];
  assert.ok(initial.x > layout.bounds.shooterDividerX);

  // Pull plunger down for 0.6s before releasing
  for (let i = 0; i < 72; i++) {
    world.setPlungerPull(Math.min(1, (i / 120) * 1.45));
    world.step(PHYSICS.fixedDt);
  }
  world.setPlungerPull(0);
  world.launchBall(0.85);
  stepSeconds(world, 1.4);

  const balls = world.getState().balls;
  assert.equal(balls.length, 1);
  assert.ok(balls[0].x < layout.bounds.shooterDividerX, `ball stayed in shooter lane: x=${balls[0].x}`);
});

test('even minimum-power launch (0.2) clears top arch cleanly into playfield', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  world.spawnShooterBall();
  world.launchBall(0.2);
  stepSeconds(world, 1.4);
  const balls = world.getState().balls;
  assert.equal(balls.length, 1);
  assert.ok(balls[0].x < layout.bounds.shooterDividerX, `weak launch stayed in shooter lane: x=${balls[0].x}`);
});

test('left lower flipper snaps upward, strikes falling ball without tunneling', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  const ball = world.spawnBallAt(195, 735, 0, 420);

  let maxVyUp = 0;
  let maxY = 0;
  for (let i = 0; i < 60; i++) {
    if (i === 4) world.setFlippers(true, false);
    world.step(PHYSICS.fixedDt);
    const b = world.getState().balls.find((item) => item.id === ball.id);
    if (b) {
      if (b.vy < maxVyUp) maxVyUp = b.vy;
      if (b.y > maxY) maxY = b.y;
    }
  }
  assert.ok(maxVyUp < -350, `expected strong upward flipper strike, got maxVyUp=${maxVyUp}`);
  assert.ok(maxY < 825, `ball tunneled below flipper: maxY=${maxY}`);
});

test('ball hitting Jellyfish bumper receives strong radial kick and emits bumper event', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  const bumper = layout.bumpers[0];
  world.spawnBallAt(bumper.x, bumper.y - bumper.radius - PHYSICS.ballRadius - 24, 0, 260);

  const collected = [];
  stepSeconds(world, 0.35, (evts) => collected.push(...evts));

  const hit = collected.find((e) => e.type === 'bumper' && e.id === bumper.id);
  assert.ok(hit, 'expected bumper hit event');
  const b = world.getState().balls[0];
  const speed = Math.hypot(b.vx, b.vy);
  assert.ok(speed > 380, `expected post-bumper kick speed > 380, got ${speed}`);
});

test('ball entering Coral Loop upward boards elevated ramp, emits ramp event, and exits to right inlane', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  const ramp = layout.ramps[0];
  world.spawnBallAt(ramp.entry.x, ramp.entry.y + 30, 0, -650);

  const collected = [];
  let sawElevated = false;
  for (let i = 0; i < 180; i++) {
    const evts = world.step(PHYSICS.fixedDt);
    collected.push(...evts);
    const b = world.getState().balls[0];
    if (b && b.layer === ramp.layer) sawElevated = true;
  }

  assert.ok(sawElevated, 'expected ball to enter elevated ramp layer');
  assert.ok(collected.some((e) => e.type === 'ramp' && e.id === 'coral_loop'), 'expected coral_loop ramp event');
  const finalBall = world.getState().balls[0];
  assert.equal(finalBall.layer, 0);
  assert.ok(finalBall.x > 360, `expected ball near right inlane exit, got x=${finalBall.x}`);
});

test('PEARL drop targets emit pearl events, drop down, and reset when requested', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  const target = layout.pearlTargets[2];
  world.spawnBallAt(target.x + 48, target.y, -550, 0);

  const collected = [];
  stepSeconds(world, 0.3, (evts) => collected.push(...evts));
  assert.ok(collected.some((e) => e.type === 'pearl' && e.index === 2), 'expected pearl target 2 event');
  assert.equal(world.getState().pearlDropped[2], true);

  world.resetPearlTargets();
  assert.equal(world.getState().pearlDropped[2], false);
});

test('T-I-D-E lane sensor emits lane event, drain removes ball, multiball spawns 3 active balls, and nudge kicks gently', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);
  const lane = layout.lanes[1];
  world.spawnBallAt(lane.x, lane.y - 25, 0, 180);

  const collected = [];
  stepSeconds(world, 0.35, (evts) => collected.push(...evts));
  assert.ok(collected.some((e) => e.type === 'lane' && e.index === 1), 'expected lane 1 event');

  // Nudge kicks ball and respects cooldown
  const bBefore = world.getState().balls[0];
  assert.equal(world.nudge(1, 0), true);
  assert.equal(world.nudge(1, 0), false); // cooldown active
  const bAfter = world.getState().balls[0];
  assert.ok(bAfter.vx > bBefore.vx);

  // Multiball adds 2 extra balls cleanly
  world.spawnMultiball(2);
  assert.equal(world.getState().balls.length, 3);
  stepSeconds(world, 0.2);
  for (const ball of world.getState().balls) {
    assert.ok(Number.isFinite(ball.x) && Number.isFinite(ball.y));
  }

  // Drain removes ball past drainY and emits drain event
  world.clearBalls();
  world.spawnBallAt(255, layout.bounds.drainY - 12, 0, 350);
  const drainEvents = [];
  stepSeconds(world, 0.25, (evts) => drainEvents.push(...evts));
  assert.ok(drainEvents.some((e) => e.type === 'drain'));
  assert.equal(world.getState().balls.length, 0);
});

test('plunger powers across gameplay range drop into T-I-D-E rollover lanes', () => {
  const layout = createTableLayout();
  for (const power of [0.45, 0.70, 0.90]) {
    const world = createPhysicsWorld(Matter, layout, PHYSICS);
    world.spawnShooterBall();
    world.launchBall(power);
    const hitLanes = [];
    stepSeconds(world, 2.5, (evts) => {
      for (const e of evts) if (e.type === 'lane') hitLanes.push(e.index);
    });
    assert.ok(hitLanes.length > 0, `expected launch power ${power} to hit a T-I-D-E lane`);
  }
});

test('cradled ball on held flipper is not kicked by anti-stuck watchdog and coral loop exits cleanly in right inlane', () => {
  const layout = createTableLayout();
  const world = createPhysicsWorld(Matter, layout, PHYSICS);

  // 1. Cradle ball in pocket above held-up left flipper & left guide for 3.2s (> stuckTimeout 2.5s)
  world.setFlippers(true, false);
  stepSeconds(world, 0.2);
  const leftFlipper = layout.flippers.find((f) => f.id === 'left');
  world.spawnBallAt(leftFlipper.pivot.x + 12, leftFlipper.pivot.y - 26, 0, 0);
  stepSeconds(world, 3.2);
  const cradled = world.getState().balls[0];
  assert.ok(cradled, 'cradled ball should not drain');
  assert.ok(cradled.x < 245 && cradled.y < 810, `cradled ball was kicked away: (${cradled.x}, ${cradled.y})`);

  // 2. Coral Loop ramp exit stays inside right inlane (left of x=450 rail)
  world.clearBalls();
  world.setFlippers(false, false);
  const ramp = layout.ramps[0];
  world.spawnBallAt(ramp.entry.x, ramp.entry.y + 12, 0, -750);
  let exitPos = null;
  for (let i = 0; i < 200; i++) {
    const evts = world.step(PHYSICS.fixedDt);
    const rampDone = evts.find((e) => e.type === 'ramp' && e.id === 'coral_loop');
    if (rampDone) {
      exitPos = { x: rampDone.x, y: rampDone.y };
      break;
    }
  }
  assert.ok(exitPos, 'expected coral_loop ramp exit event');
  assert.ok(exitPos.x >= 416 && exitPos.x <= 440, `coral_loop exit ${exitPos.x} risks outlane rail overlap`);
});
