// NEON TIDE — Global configuration constants for table layout, physics, scoring, and palette.

export const VIEWPORT = Object.freeze({
  width: 1280,
  height: 800,
});

export const TABLE = Object.freeze({
  width: 560,
  height: 900,
  offsetX: 404,
  offsetY: 20,
  scale: 760 / 900,
});

export const PHYSICS = Object.freeze({
  fixedDt: 1 / 120,
  substeps: 2,
  gravity: 980,
  ballRadius: 11,
  maxSpeed: 1560,
  bumperKick: 620,
  slingshotKick: 380,
  flipperUpSpeed: 24,
  flipperDownSpeed: 15,
  flipperImpulseScale: 1.0,
  plungerMinSpeed: 1235,
  plungerMaxSpeed: 1318,
  nudgeImpulseX: 115,
  nudgeImpulseY: 85,
  nudgeCooldown: 0.45,
  stuckSpeedThreshold: 14,
  stuckTimeout: 2.5,
  ballSaveDuration: 8.0,
});

export const SCORING = Object.freeze({
  bumper: 250,
  slingshot: 150,
  rollover: 500,
  tideComplete: 4000,
  skillShot: 5000,
  pearlTarget: 1000,
  coralLoop: 3500,
  abyssRamp: 5000,
  pearlJackpotBase: 25000,
  pearlJackpotStep: 15000,
  pearlJackpotMax: 100000,
  pearlJackpotDuration: 25.0,
  krakenStart: 15000,
  krakenJackpot: 20000,
  comboWindow: 5.0,
  skillShotWindow: 6.5,
  multiplierSteps: [1, 2, 3, 5],
  initialBalls: 3,
});

export const COLORS = Object.freeze({
  abyssBg: '#040916',
  abyssDeep: '#07122a',
  deckBg: '#091833',
  deckGrid: 'rgba(0, 245, 255, 0.08)',
  cyan: '#00f5ff',
  cyanSoft: 'rgba(0, 245, 255, 0.25)',
  magenta: '#ff2bd6',
  magentaSoft: 'rgba(255, 43, 214, 0.25)',
  coral: '#ff7b29',
  coralSoft: 'rgba(255, 123, 41, 0.28)',
  gold: '#ffd84d',
  goldSoft: 'rgba(255, 216, 77, 0.28)',
  emerald: '#2bffb8',
  textPrimary: '#f2fbff',
  textMuted: '#88b4d6',
  wallStroke: '#1de8ff',
  ballCore: '#ffffff',
  ballRim: '#62f5ff',
});

export const STORAGE_KEY = 'neon_tide_high_score';
