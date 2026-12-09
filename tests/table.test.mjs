import test from 'node:test';
import assert from 'node:assert/strict';
import { PHYSICS, SCORING, TABLE, VIEWPORT } from '../game/src/config.js';
import { createTableLayout } from '../game/src/table.js';

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

test('config defines NEON TIDE viewport, table dimensions, physics, and scoring constants', () => {
  assert.equal(VIEWPORT.width, 1280);
  assert.equal(VIEWPORT.height, 800);
  assert.equal(TABLE.width, 560);
  assert.equal(TABLE.height, 900);
  assert.equal(PHYSICS.ballRadius, 11);
  assert.equal(PHYSICS.fixedDt, 1 / 120);
  assert.deepEqual(SCORING.multiplierSteps, [1, 2, 3, 5]);
});

test('table layout includes 3 flippers with playable lower rest gap', () => {
  const layout = createTableLayout();
  assert.equal(layout.flippers.length, 3);
  const left = layout.flippers.find((f) => f.id === 'left');
  const right = layout.flippers.find((f) => f.id === 'right');
  const upper = layout.flippers.find((f) => f.id === 'upper');
  assert.ok(left && right && upper);
  assert.equal(left.side, 'left');
  assert.equal(right.side, 'right');
  assert.equal(upper.side, 'right');

  const leftTipX = left.pivot.x + Math.cos(left.restAngle) * left.length;
  const rightTipX = right.pivot.x - Math.cos(right.restAngle) * right.length;
  const clearGap = rightTipX - leftTipX - left.tipRadius - right.tipRadius;
  assert.ok(clearGap > 2 * PHYSICS.ballRadius, `expected gap > ${2 * PHYSICS.ballRadius}, got ${clearGap}`);
  assert.ok(clearGap < 3.5 * PHYSICS.ballRadius, `expected gap < ${3.5 * PHYSICS.ballRadius}, got ${clearGap}`);
});

test('table layout defines 3 bumpers, 2 slingshots, 4 T-I-D-E lanes, 5 PEARL targets, and 2 elevated ramps', () => {
  const layout = createTableLayout();
  assert.equal(layout.bumpers.length, 3);
  assert.equal(layout.slingshots.length, 2);
  assert.equal(layout.lanes.length, 4);
  assert.deepEqual(layout.lanes.map((l) => l.label), ['T', 'I', 'D', 'E']);
  assert.equal(layout.pearlTargets.length, 5);
  assert.deepEqual(layout.pearlTargets.map((t) => t.label), ['P', 'E', 'A', 'R', 'L']);
  assert.equal(layout.ramps.length, 2);
  assert.deepEqual(layout.ramps.map((r) => r.id), ['coral_loop', 'abyss_ramp']);

  for (const ramp of layout.ramps) {
    assert.ok(ramp.spline.length >= 5, `ramp ${ramp.id} needs >= 5 spline points`);
    for (const pt of ramp.spline) {
      assert.ok(pt.x > 10 && pt.x < layout.bounds.shooterDividerX, `ramp point x out of bounds: ${pt.x}`);
      assert.ok(pt.y > 20 && pt.y < layout.bounds.drainY, `ramp point y out of bounds: ${pt.y}`);
    }
  }
});

test('bumpers and targets are separated by more than ball diameter and inside playable walls', () => {
  const layout = createTableLayout();
  const minClearance = 2 * PHYSICS.ballRadius;

  for (let i = 0; i < layout.bumpers.length; i++) {
    const a = layout.bumpers[i];
    assert.ok(a.x - a.radius > layout.bounds.leftWallX + minClearance);
    assert.ok(a.x + a.radius < layout.bounds.shooterDividerX - minClearance);
    for (let j = i + 1; j < layout.bumpers.length; j++) {
      const b = layout.bumpers[j];
      const gap = dist(a, b) - a.radius - b.radius;
      assert.ok(gap >= minClearance, `bumpers ${i} & ${j} gap ${gap} < ${minClearance}`);
    }
  }

  for (const target of layout.pearlTargets) {
    assert.ok(target.x > layout.bounds.leftWallX);
    assert.ok(target.x < layout.bounds.shooterDividerX);
    for (const bumper of layout.bumpers) {
      const gap = dist(target, bumper) - bumper.radius;
      assert.ok(gap > minClearance * 2, `target ${target.label} too close to bumper ${bumper.id}`);
    }
  }
});
