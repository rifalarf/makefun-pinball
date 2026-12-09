// NEON TIDE — Playfield geometry, flippers, Jellyfish bumpers, slingshots, ramps, lanes, and drop targets.

import { PHYSICS, TABLE } from './config.js';

function buildArchPoints(cx, cy, rx, ry, segments, startAngle, endAngle) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = startAngle + (endAngle - startAngle) * t;
    pts.push({
      x: Number((cx + Math.cos(angle) * rx).toFixed(2)),
      y: Number((cy + Math.sin(angle) * ry).toFixed(2)),
    });
  }
  return pts;
}

function pointsToSegments(pts) {
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    segs.push({ a: pts[i], b: pts[i + 1] });
  }
  return segs;
}

/**
 * Create the complete NEON TIDE playfield layout in table coordinates (560 x 900).
 */
export function createTableLayout() {
  const bounds = {
    width: TABLE.width,
    height: TABLE.height,
    leftWallX: 24,
    shooterDividerX: 486,
    rightWallX: 536,
    shooterCenterX: 511,
    plungerRestY: 822,
    plungerBottomY: 876,
    drainY: 892,
  };

  // Top elliptical arch from left wall (24, 215) over top (280, 25) to right shooter outer wall (536, 215)
  const archPoints = buildArchPoints(280, 215, 256, 190, 24, Math.PI, Math.PI * 2);

  // Outer perimeter & guide walls (each segment is { a: {x,y}, b: {x,y}, kind })
  const wallSegments = [
    ...pointsToSegments(archPoints).map((s) => ({ ...s, kind: 'arch' })),
    // Left outer wall down to outlane apron
    { a: { x: 24, y: 215 }, b: { x: 24, y: 735 }, kind: 'wall' },
    { a: { x: 24, y: 735 }, b: { x: 170, y: 868 }, kind: 'apron' },
    // Right outer shooter wall
    { a: { x: 536, y: 215 }, b: { x: 536, y: 876 }, kind: 'wall' },
    { a: { x: 486, y: 876 }, b: { x: 536, y: 876 }, kind: 'shooterFloor' },
    // Shooter lane divider wall (open above y=188 for launch exit)
    { a: { x: 486, y: 188 }, b: { x: 486, y: 876 }, kind: 'divider' },
    // Right playfield drain apron
    { a: { x: 486, y: 735 }, b: { x: 348, y: 868 }, kind: 'apron' },
    // Left inlane rail feeding left lower flipper
    { a: { x: 62, y: 598 }, b: { x: 62, y: 722 }, kind: 'guide' },
    { a: { x: 62, y: 722 }, b: { x: 149, y: 782 }, kind: 'guide' },
    // Right inlane rail feeding right lower flipper
    { a: { x: 450, y: 598 }, b: { x: 450, y: 722 }, kind: 'guide' },
    { a: { x: 450, y: 722 }, b: { x: 369, y: 782 }, kind: 'guide' },
    // Upper-right guide funnel toward upper flipper
    { a: { x: 486, y: 360 }, b: { x: 452, y: 468 }, kind: 'guide' },
    // T-I-D-E rollover lane separator fins
    { a: { x: 135, y: 128 }, b: { x: 135, y: 182 }, kind: 'fin' },
    { a: { x: 195, y: 128 }, b: { x: 195, y: 182 }, kind: 'fin' },
    { a: { x: 255, y: 128 }, b: { x: 255, y: 182 }, kind: 'fin' },
    { a: { x: 315, y: 128 }, b: { x: 315, y: 182 }, kind: 'fin' },
    { a: { x: 375, y: 128 }, b: { x: 375, y: 182 }, kind: 'fin' },
    // Gentle coral deflectors at side mid-table to keep balls flowing
    { a: { x: 24, y: 300 }, b: { x: 46, y: 340 }, kind: 'guide' },
    { a: { x: 24, y: 530 }, b: { x: 62, y: 575 }, kind: 'guide' },
  ];

  // One-way gate at top of shooter lane: blocks ball from re-entering x >= 486 once in playfield
  const oneWayGate = {
    x: 486,
    y1: 42,
    y2: 188,
  };

  // 3 Flippers: 2 lower + 1 upper right
  const flippers = [
    {
      id: 'left',
      side: 'left',
      pivot: { x: 149, y: 782 },
      length: 96,
      baseRadius: 13,
      tipRadius: 8,
      restAngle: (27 * Math.PI) / 180,
      activeAngle: (-30 * Math.PI) / 180,
    },
    {
      id: 'right',
      side: 'right',
      pivot: { x: 369, y: 782 },
      length: 96,
      baseRadius: 13,
      tipRadius: 8,
      restAngle: (27 * Math.PI) / 180,
      activeAngle: (-30 * Math.PI) / 180,
    },
    {
      id: 'upper',
      side: 'right',
      pivot: { x: 452, y: 468 },
      length: 72,
      baseRadius: 11,
      tipRadius: 7,
      restAngle: (28 * Math.PI) / 180,
      activeAngle: (-32 * Math.PI) / 180,
    },
  ];

  // 3 Bioluminescent Jellyfish Pop Bumpers
  const bumpers = [
    { id: 'jelly_left', x: 195, y: 285, radius: 28, color: '#00f5ff', label: 'JELLY' },
    { id: 'jelly_right', x: 325, y: 285, radius: 28, color: '#ff2bd6', label: 'JELLY' },
    { id: 'jelly_abyss', x: 260, y: 365, radius: 30, color: '#ff7b29', label: 'PULSE' },
  ];

  // 2 Slingshots above the lower inlanes
  const slingshots = [
    {
      id: 'sling_left',
      side: 'left',
      vertices: [
        { x: 96, y: 608 },
        { x: 96, y: 704 },
        { x: 156, y: 726 },
      ],
      activeEdge: { a: { x: 96, y: 608 }, b: { x: 156, y: 726 } },
      normal: { x: 0.92, y: -0.38 },
    },
    {
      id: 'sling_right',
      side: 'right',
      vertices: [
        { x: 416, y: 608 },
        { x: 416, y: 704 },
        { x: 356, y: 726 },
      ],
      activeEdge: { a: { x: 416, y: 608 }, b: { x: 356, y: 726 } },
      normal: { x: -0.92, y: -0.38 },
    },
  ];

  // 4 T-I-D-E Rollover Lanes
  const lanes = [
    { id: 'lane_t', index: 0, label: 'T', x: 165, y: 155, width: 42, height: 40 },
    { id: 'lane_i', index: 1, label: 'I', x: 225, y: 155, width: 42, height: 40 },
    { id: 'lane_d', index: 2, label: 'D', x: 285, y: 155, width: 42, height: 40 },
    { id: 'lane_e', index: 3, label: 'E', x: 345, y: 155, width: 42, height: 40 },
  ];

  // 5 PEARL Drop Targets along the upper-left wall
  const pearlLetters = ['P', 'E', 'A', 'R', 'L'];
  const pearlTargets = pearlLetters.map((label, index) => ({
    id: `pearl_${index}`,
    index,
    label,
    x: 56,
    y: 360 + index * 34,
    width: 14,
    height: 26,
    angle: 0.08,
  }));

  // 2 Elevated Ramps (layer 1 = Coral Loop, layer 2 = Abyss Ramp)
  const ramps = [
    {
      id: 'coral_loop',
      name: 'CORAL LOOP',
      layer: 1,
      color: '#00f5ff',
      entry: { x: 96, y: 235, radius: 26, minUpwardSpeed: 190 },
      exitVelocity: { x: -10, y: 310 },
      spline: [
        { x: 96, y: 235 },
        { x: 74, y: 145 },
        { x: 142, y: 76 },
        { x: 280, y: 66 },
        { x: 412, y: 98 },
        { x: 462, y: 220 },
        { x: 462, y: 420 },
        { x: 433, y: 618 },
      ],
    },
    {
      id: 'abyss_ramp',
      name: 'ABYSS RAMP',
      layer: 2,
      color: '#ff2bd6',
      entry: { x: 416, y: 235, radius: 26, minUpwardSpeed: 190 },
      exitVelocity: { x: -40, y: 310 },
      spline: [
        { x: 416, y: 235 },
        { x: 432, y: 140 },
        { x: 356, y: 76 },
        { x: 220, y: 76 },
        { x: 98, y: 120 },
        { x: 54, y: 245 },
        { x: 54, y: 445 },
        { x: 74, y: 618 },
      ],
    },
  ];

  // Plunger position in shooter lane
  const plunger = {
    x: bounds.shooterCenterX,
    restY: bounds.plungerRestY,
    maxPull: 50,
    width: 34,
    ballSpawn: {
      x: bounds.shooterCenterX,
      y: bounds.plungerRestY - PHYSICS.ballRadius - 4,
    },
  };

  return {
    bounds,
    archPoints,
    wallSegments,
    oneWayGate,
    flippers,
    bumpers,
    slingshots,
    lanes,
    pearlTargets,
    ramps,
    plunger,
  };
}
