import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORING } from '../game/src/config.js';
import { createRulesEngine } from '../game/src/rules.js';

function createMemoryStorage(initial = 0) {
  let saved = initial;
  return {
    getHighScore: () => saved,
    setHighScore: (val) => {
      saved = val;
    },
  };
}

test('starts in title phase and transitions to playing with 3 balls and x1 multiplier', () => {
  const rules = createRulesEngine({ storage: createMemoryStorage(12000) });
  assert.equal(rules.getSnapshot().phase, 'title');
  assert.equal(rules.getSnapshot().highScore, 12000);

  rules.startGame();
  const snap = rules.getSnapshot();
  assert.equal(snap.phase, 'playing');
  assert.equal(snap.score, 0);
  assert.equal(snap.ballsRemaining, 3);
  assert.equal(snap.ballNumber, 1);
  assert.equal(snap.multiplier, 1);
  assert.equal(snap.ballInShooter, true);
});

test('bumper, slingshot, and combo multiplier scoring increase score and step multiplier x2/x3/x5', () => {
  const rules = createRulesEngine({ storage: createMemoryStorage(0) });
  rules.startGame();
  rules.onPlunge(0.8);

  rules.onEvent({ type: 'bumper', id: 'jelly_left' });
  assert.equal(rules.getSnapshot().score, SCORING.bumper);

  rules.onEvent({ type: 'slingshot', id: 'sling_left' });
  assert.equal(rules.getSnapshot().score, SCORING.bumper + SCORING.slingshot);

  // Consecutive ramp/target combos step multiplier x1 -> x2 -> x3 -> x5
  rules.onEvent({ type: 'ramp', id: 'coral_loop' });
  rules.onEvent({ type: 'ramp', id: 'coral_loop' });
  assert.equal(rules.getSnapshot().multiplier, 2);

  rules.onEvent({ type: 'pearl', index: 0 });
  rules.onEvent({ type: 'pearl', index: 1 });
  assert.equal(rules.getSnapshot().multiplier, 3);

  rules.onEvent({ type: 'pearl', index: 2 });
  rules.onEvent({ type: 'pearl', index: 3 });
  assert.equal(rules.getSnapshot().multiplier, 5);

  // Combo timer expires after comboWindow
  rules.update(SCORING.comboWindow + 0.1);
  assert.equal(rules.getSnapshot().comboCount, 0);
});

test('T-I-D-E rollover lanes rotate on flipper press and award multiplier + Tide Surge on completion', () => {
  const rules = createRulesEngine({ storage: createMemoryStorage(0) });
  rules.startGame();
  rules.onPlunge(0.9);
  rules.update(SCORING.skillShotWindow + 0.1);

  rules.onEvent({ type: 'lane', index: 0 }); // T lit
  assert.deepEqual(rules.getSnapshot().tideLanes, [true, false, false, false]);

  rules.onFlipper('right');
  assert.deepEqual(rules.getSnapshot().tideLanes, [false, true, false, false]);

  rules.onFlipper('left');
  assert.deepEqual(rules.getSnapshot().tideLanes, [true, false, false, false]);

  rules.onEvent({ type: 'lane', index: 1 });
  rules.onEvent({ type: 'lane', index: 2 });
  const beforeComplete = rules.getSnapshot().score;
  rules.onEvent({ type: 'lane', index: 3 });
  const snap = rules.getSnapshot();
  assert.deepEqual(snap.tideLanes, [false, false, false, false]);
  assert.equal(snap.multiplier, 2);
  assert.ok(snap.score >= beforeComplete + SCORING.rollover + SCORING.tideComplete);
});

test('plunge skill shot is pre-lit before launch, awards bonus inside window, and expires after window', () => {
  const rules = createRulesEngine({ storage: createMemoryStorage(0) });
  rules.startGame();
  const preLitLane = rules.getSnapshot().skillShotIndex;
  assert.ok(preLitLane >= 0 && preLitLane <= 3);

  rules.onPlunge(0.75);
  assert.equal(rules.getSnapshot().skillShotIndex, preLitLane);

  rules.onEvent({ type: 'lane', index: preLitLane });
  const snap = rules.getSnapshot();
  assert.ok(snap.score >= SCORING.skillShot + SCORING.rollover);
  assert.equal(snap.skillShotTimer, 0);
  assert.equal(snap.multiplier, 2);
});

test('PEARL drop targets trigger escalating Pearl Jackpot mode collected via ramps', () => {
  const rules = createRulesEngine({ storage: createMemoryStorage(0) });
  rules.startGame();
  rules.onPlunge(0.8);

  for (let i = 0; i < 4; i++) {
    const res = rules.onEvent({ type: 'pearl', index: i });
    assert.equal(res.resetPearlTargets, false);
  }
  const fifth = rules.onEvent({ type: 'pearl', index: 4 });
  assert.equal(fifth.resetPearlTargets, true);
  assert.ok(rules.getSnapshot().pearlJackpotTimer > 0);
  assert.deepEqual(rules.getSnapshot().pearlTargets, [false, false, false, false, false]);

  const beforeJackpot = rules.getSnapshot().score;
  rules.onEvent({ type: 'ramp', id: 'coral_loop' });
  const afterJackpot = rules.getSnapshot().score;
  assert.ok(afterJackpot - beforeJackpot >= SCORING.pearlJackpotBase);
  assert.equal(rules.getSnapshot().pearlJackpotTimer, 0);
  assert.equal(rules.getSnapshot().pearlJackpotLevel, 1);
});

test('Abyss Ramp locks 3 balls and triggers Kraken Multiball with 2 extra balls and Kraken Jackpot', () => {
  const rules = createRulesEngine({ storage: createMemoryStorage(0) });
  rules.startGame();
  rules.onPlunge(0.9);

  assert.equal(rules.onEvent({ type: 'ramp', id: 'abyss_ramp' }).spawnExtraBalls, 0);
  assert.equal(rules.getSnapshot().krakenLocks, 1);
  assert.equal(rules.onEvent({ type: 'ramp', id: 'abyss_ramp' }).spawnExtraBalls, 0);
  assert.equal(rules.getSnapshot().krakenLocks, 2);

  const lock3 = rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
  assert.equal(lock3.spawnExtraBalls, 2);
  assert.equal(rules.getSnapshot().krakenLocks, 0);
  assert.equal(rules.getSnapshot().krakenMultiballActive, true);
  assert.equal(rules.getSnapshot().activeBalls, 3);

  // Draining 1 ball keeps multiball alive; draining a 2nd exits multiball cleanly to 1 ball
  assert.equal(rules.onDrain().action, 'continue');
  assert.equal(rules.getSnapshot().activeBalls, 2);
  assert.equal(rules.getSnapshot().krakenMultiballActive, true);

  assert.equal(rules.onDrain().action, 'continue');
  assert.equal(rules.getSnapshot().activeBalls, 1);
  assert.equal(rules.getSnapshot().krakenMultiballActive, false);
});

test('ball save relaunches early drain, normal drains advance balls to gameover, and pause toggles cleanly', () => {
  const storage = createMemoryStorage(0);
  const rules = createRulesEngine({ storage });
  rules.startGame();
  rules.onPlunge(0.8);
  rules.onEvent({ type: 'bumper', id: 'jelly_left' });

  // Drain inside ballSaveDuration -> ball saved ONCE per ball!
  const saved = rules.onDrain();
  assert.equal(saved.action, 'ball_save');
  assert.equal(rules.getSnapshot().ballsRemaining, 3);
  assert.equal(rules.getSnapshot().ballInShooter, true);

  // Re-plunge of the saved ball must NOT grant another ball save on the same ball,
  // and ballSaveActive remains false even if Kraken Multiball triggers on that ball
  rules.onPlunge(0.8);
  assert.equal(rules.getSnapshot().ballSaveTimer, 0);
  assert.equal(rules.getSnapshot().ballSaveActive, false);
  rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
  rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
  rules.onEvent({ type: 'ramp', id: 'abyss_ramp' });
  assert.equal(rules.getSnapshot().krakenMultiballActive, true);
  assert.equal(rules.getSnapshot().ballSaveActive, false);
  assert.equal(rules.onDrain().action, 'continue');
  assert.equal(rules.onDrain().action, 'continue');
  const realDrain = rules.onDrain();
  assert.equal(realDrain.action, 'next_ball');
  assert.equal(rules.getSnapshot().ballsRemaining, 2);

  // Pause & resume
  rules.togglePause();
  assert.equal(rules.getSnapshot().phase, 'paused');
  rules.togglePause();
  assert.equal(rules.getSnapshot().phase, 'playing');

  // Drain remaining 2 balls after ball save expires -> gameover + high score persisted
  for (let b = 0; b < 2; b++) {
    rules.onPlunge(0.8);
    rules.update(10);
    const res = rules.onDrain();
    if (b < 1) {
      assert.equal(res.action, 'next_ball');
    } else {
      assert.equal(res.action, 'gameover');
    }
  }
  assert.equal(rules.getSnapshot().phase, 'gameover');
  assert.equal(storage.getHighScore(), rules.getSnapshot().score);
});
