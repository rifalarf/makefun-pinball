// NEON TIDE — Full-frame 1280x800 bioluminescent pinball canvas renderer.

import { COLORS, PHYSICS, TABLE, VIEWPORT } from './config.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawGlowingLine(ctx, x1, y1, x2, y2, color, width, glow = 8) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Create the NEON TIDE canvas renderer.
 */
export function createRenderer(canvas, layout) {
  const ctx = canvas.getContext('2d');

  const plankton = Array.from({ length: 56 }, (_, i) => ({
    x: ((i * 197 + 43) % 1260) + 10,
    y: ((i * 131 + 29) % 780) + 10,
    r: 1.2 + (i % 4) * 0.7,
    speed: 10 + (i % 5) * 6,
    phase: i * 0.7,
    color: i % 3 === 0 ? COLORS.cyan : i % 3 === 1 ? COLORS.magenta : COLORS.emerald,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEWPORT.width * dpr;
    canvas.height = VIEWPORT.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawBackground(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEWPORT.height);
    grad.addColorStop(0, '#030816');
    grad.addColorStop(0.5, '#06142e');
    grad.addColorStop(1, '#030919');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);

    ctx.save();
    for (let i = 0; i < 5; i++) {
      const rx = 180 + i * 230 + Math.sin(time * 0.4 + i) * 28;
      const beam = ctx.createLinearGradient(rx, 0, rx + 80, VIEWPORT.height);
      beam.addColorStop(0, 'rgba(0, 245, 255, 0.045)');
      beam.addColorStop(1, 'rgba(0, 245, 255, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(rx - 40, 0);
      ctx.lineTo(rx + 60, 0);
      ctx.lineTo(rx + 180, VIEWPORT.height);
      ctx.lineTo(rx + 20, VIEWPORT.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    for (const p of plankton) {
      const py = (p.y - time * p.speed + VIEWPORT.height * 20) % VIEWPORT.height;
      const px = p.x + Math.sin(time * 0.9 + p.phase) * 8;
      ctx.globalAlpha = 0.28 + 0.2 * Math.sin(time * 2 + p.phase);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawShotArrow(x, y, rot, color, label, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(13, 4);
    ctx.lineTo(5, 4);
    ctx.lineTo(5, 16);
    ctx.lineTo(-5, 16);
    ctx.lineTo(-5, 4);
    ctx.lineTo(-13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 32);
    ctx.restore();
  }

  function drawTableDeck(rulesState, time) {
    ctx.save();
    drawRoundRect(ctx, -8, -8, TABLE.width + 16, TABLE.height + 16, 26);
    ctx.fillStyle = '#071329';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = rulesState.krakenMultiballActive ? COLORS.magenta : COLORS.cyan;
    ctx.shadowColor = rulesState.krakenMultiballActive ? COLORS.magenta : COLORS.cyan;
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    drawRoundRect(ctx, 4, 4, TABLE.width - 8, TABLE.height - 8, 20);
    ctx.clip();

    const deckGrad = ctx.createRadialGradient(255, 420, 40, 255, 440, 540);
    deckGrad.addColorStop(0, '#0c2448');
    deckGrad.addColorStop(0.55, '#071630');
    deckGrad.addColorStop(1, '#040c1d');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, 0, TABLE.width, TABLE.height);

    ctx.strokeStyle = 'rgba(0, 245, 255, 0.09)';
    ctx.lineWidth = 1.5;
    for (const r of [75, 130, 195, 270]) {
      ctx.beginPath();
      ctx.arc(255, 495, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing Kraken Chamber centerpiece on mid-lower playfield
    const krakenColor = rulesState.krakenMultiballActive
      ? COLORS.magenta
      : rulesState.krakenLocks > 0
        ? '#c95bff'
        : COLORS.cyan;
    const auraAlpha = rulesState.krakenMultiballActive
      ? 0.32 + 0.08 * Math.sin(time * 6)
      : 0.14 + rulesState.krakenLocks * 0.05 + 0.03 * Math.sin(time * 3);

    const chamberAura = ctx.createRadialGradient(255, 535, 10, 255, 535, 118);
    chamberAura.addColorStop(0, rulesState.krakenMultiballActive ? `rgba(255, 43, 214, ${auraAlpha})` : `rgba(0, 245, 255, ${auraAlpha})`);
    chamberAura.addColorStop(0.6, 'rgba(20, 60, 120, 0.12)');
    chamberAura.addColorStop(1, 'rgba(4, 12, 29, 0)');
    ctx.fillStyle = chamberAura;
    ctx.beginPath();
    ctx.arc(255, 535, 118, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(255, 526);
    ctx.strokeStyle = krakenColor;
    ctx.shadowColor = krakenColor;
    ctx.shadowBlur = rulesState.krakenMultiballActive ? 18 : 10;

    // Outer arcane ring
    ctx.globalAlpha = 0.35 + rulesState.krakenLocks * 0.12;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 8, 72, 0, Math.PI * 2);
    ctx.stroke();

    // Kraken mantle dome
    ctx.globalAlpha = rulesState.krakenMultiballActive ? 0.92 : 0.68;
    ctx.fillStyle = rulesState.krakenMultiballActive ? 'rgba(255, 43, 214, 0.22)' : 'rgba(0, 245, 255, 0.14)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, -14, 34, Math.PI, 0);
    ctx.quadraticCurveTo(36, 10, 18, 22);
    ctx.quadraticCurveTo(0, 32, -18, 22);
    ctx.quadraticCurveTo(-36, 10, -34, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Kraken eyes
    ctx.fillStyle = rulesState.krakenMultiballActive ? COLORS.gold : '#a8fbff';
    ctx.beginPath();
    ctx.ellipse(-12, -4, 5, 3.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(12, -4, 5, 3.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // 6 animated tentacles
    ctx.lineWidth = 2.4;
    for (let t = -2.5; t <= 2.5; t += 1) {
      const sway = Math.sin(time * 2.6 + t * 0.9) * 5;
      ctx.beginPath();
      ctx.moveTo(t * 7.5, 22);
      ctx.quadraticCurveTo(t * 14 + sway, 43, t * 18 + sway * 0.6, 62);
      ctx.stroke();
    }

    // 3 embedded Kraken Lock jewels on chamber lower arc
    for (let i = 0; i < 3; i++) {
      const jx = (i - 1) * 32;
      const jy = 78 + (i === 1 ? 6 : 0);
      const lit = rulesState.krakenMultiballActive || i < rulesState.krakenLocks;
      ctx.beginPath();
      ctx.arc(jx, jy, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = lit ? COLORS.magenta : 'rgba(255, 43, 214, 0.16)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = lit ? '#ffffff' : 'rgba(255, 43, 214, 0.55)';
      ctx.stroke();
    }

    ctx.globalAlpha = 0.88;
    ctx.fillStyle = krakenColor;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KRAKEN CHAMBER', 0, 106);
    ctx.restore();

    const pulse = 0.65 + 0.35 * Math.sin(time * 5);
    drawShotArrow(118, 304, -0.22, COLORS.cyan, 'CORAL', pulse);
    drawShotArrow(396, 304, 0.22, COLORS.magenta, 'ABYSS', pulse);

    if (rulesState.ballSaveActive && Math.sin(time * 12) > -0.2) {
      ctx.save();
      ctx.fillStyle = COLORS.emerald;
      ctx.shadowColor = COLORS.emerald;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(259, 742, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#031318';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SAVE', 259, 742);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawWallsAndGate(time) {
    for (const seg of layout.wallSegments) {
      const color = seg.kind === 'fin' ? COLORS.gold : seg.kind === 'apron' ? COLORS.coral : COLORS.wallStroke;
      const width = seg.kind === 'arch' || seg.kind === 'wall' || seg.kind === 'divider' ? 5 : 4;
      drawGlowingLine(ctx, seg.a.x, seg.a.y, seg.b.x, seg.b.y, color, width, 8);
    }

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255, 216, 77, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(layout.oneWayGate.x, layout.oneWayGate.y1);
    ctx.lineTo(layout.oneWayGate.x, layout.oneWayGate.y2);
    ctx.stroke();
    ctx.restore();

    const drainGrad = ctx.createLinearGradient(170, 860, 170, 900);
    drainGrad.addColorStop(0, 'rgba(255, 43, 214, 0)');
    drainGrad.addColorStop(1, `rgba(255, 60, 90, ${0.22 + 0.08 * Math.sin(time * 3)})`);
    ctx.fillStyle = drainGrad;
    ctx.fillRect(160, 860, 200, 40);
  }

  function drawLanesAndTargets(rulesState, physicsState, time) {
    for (const lane of layout.lanes) {
      const lit = rulesState.tideLanes[lane.index];
      const isSkill =
        (rulesState.ballInShooter || rulesState.skillShotTimer > 0) &&
        rulesState.skillShotIndex === lane.index;
      const flashSkill = isSkill && Math.sin(time * 14) > 0;
      const color = flashSkill ? COLORS.gold : lit ? COLORS.cyan : 'rgba(120, 180, 220, 0.35)';

      ctx.save();
      drawRoundRect(ctx, lane.x - 16, lane.y - 18, 32, 36, 16);
      ctx.fillStyle = flashSkill ? 'rgba(255, 216, 77, 0.35)' : lit ? 'rgba(0, 245, 255, 0.32)' : 'rgba(10, 25, 50, 0.7)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = color;
      if (lit || flashSkill) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
      }
      ctx.stroke();

      ctx.fillStyle = lit || flashSkill ? '#ffffff' : '#82aecf';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lane.label, lane.x, lane.y + 1);
      ctx.restore();
    }

    for (const target of layout.pearlTargets) {
      const dropped = physicsState.pearlDropped[target.index];
      const flash = physicsState.pearlFlashes[target.index] > 0;
      ctx.save();
      ctx.translate(target.x, target.y);
      ctx.rotate(target.angle);
      drawRoundRect(ctx, -target.width * 0.5, -target.height * 0.5, target.width, target.height, 5);
      if (dropped) {
        ctx.fillStyle = 'rgba(20, 35, 65, 0.5)';
        ctx.strokeStyle = 'rgba(255, 216, 77, 0.28)';
        ctx.lineWidth = 1.5;
      } else {
        ctx.fillStyle = flash ? '#ffffff' : COLORS.gold;
        ctx.strokeStyle = '#fff5b8';
        ctx.lineWidth = 2;
        ctx.shadowColor = COLORS.gold;
        ctx.shadowBlur = 12;
      }
      ctx.fill();
      ctx.stroke();

      ctx.rotate(-target.angle);
      ctx.fillStyle = dropped ? 'rgba(255, 216, 77, 0.35)' : COLORS.gold;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(target.label, 14, 0);
      ctx.restore();
    }
  }

  function drawSlingshots(physicsState) {
    for (const sling of physicsState.slingshots) {
      const verts = sling.vertices;
      const hot = sling.flash > 0;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(verts[0].x, verts[0].y);
      ctx.lineTo(verts[1].x, verts[1].y);
      ctx.lineTo(verts[2].x, verts[2].y);
      ctx.closePath();
      ctx.fillStyle = hot ? 'rgba(255, 123, 41, 0.65)' : 'rgba(255, 123, 41, 0.18)';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = hot ? '#ffffff' : COLORS.coral;
      ctx.shadowColor = COLORS.coral;
      ctx.shadowBlur = hot ? 20 : 10;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBumpers(physicsState, time) {
    for (const b of physicsState.bumpers) {
      const hot = b.flash > 0;
      const r = b.radius * (hot ? 1.12 : 1 + 0.025 * Math.sin(time * 4 + b.x));
      ctx.save();
      ctx.translate(b.x, b.y);

      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      for (let t = -1; t <= 1; t++) {
        ctx.beginPath();
        ctx.moveTo(t * 9, r * 0.4);
        ctx.quadraticCurveTo(t * 13 + Math.sin(time * 5 + t) * 4, r * 0.9, t * 8, r * 1.25);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      ctx.shadowColor = b.color;
      ctx.shadowBlur = hot ? 26 : 14;
      ctx.fillStyle = hot ? '#ffffff' : b.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#071732';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hot ? '#ffffff' : b.color;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlunger(physicsState, rulesState, time) {
    const p = layout.plunger;
    const pullPx = physicsState.plungerPull * p.maxPull;
    const topY = p.restY + pullPx;
    const bottomY = layout.bounds.plungerBottomY;

    ctx.save();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const coils = 6;
    for (let i = 0; i <= coils; i++) {
      const t = i / coils;
      const y = topY + 8 + (bottomY - topY - 8) * t;
      const x = p.x + (i % 2 === 0 ? -9 : 9);
      if (i === 0) ctx.moveTo(p.x, topY + 8);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    drawRoundRect(ctx, p.x - p.width * 0.5, topY - 4, p.width, 12, 4);
    ctx.fillStyle = physicsState.plungerPull > 0.05 ? COLORS.coral : COLORS.cyan;
    ctx.shadowColor = physicsState.plungerPull > 0.05 ? COLORS.coral : COLORS.cyan;
    ctx.shadowBlur = 12;
    ctx.fill();

    if (rulesState.ballInShooter && rulesState.phase === 'playing') {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 6);
      ctx.fillStyle = COLORS.gold;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPACE', p.x, 760);
    }
    ctx.restore();
  }

  function drawFlippers(physicsState) {
    for (const f of physicsState.flippers) {
      const worldAngle = f.side === 'left' ? f.angle : Math.PI - f.angle;
      const tipX = f.pivot.x + Math.cos(worldAngle) * f.length;
      const tipY = f.pivot.y + Math.sin(worldAngle) * f.length;
      const color = f.id === 'upper' ? COLORS.magenta : COLORS.cyan;

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = f.pressed ? 20 : 10;

      const nx = -Math.sin(worldAngle);
      const ny = Math.cos(worldAngle);
      ctx.beginPath();
      ctx.moveTo(f.pivot.x + nx * f.baseRadius, f.pivot.y + ny * f.baseRadius);
      ctx.lineTo(tipX + nx * f.tipRadius, tipY + ny * f.tipRadius);
      ctx.arc(tipX, tipY, f.tipRadius, worldAngle + Math.PI * 0.5, worldAngle - Math.PI * 0.5, true);
      ctx.lineTo(f.pivot.x - nx * f.baseRadius, f.pivot.y - ny * f.baseRadius);
      ctx.arc(f.pivot.x, f.pivot.y, f.baseRadius, worldAngle - Math.PI * 0.5, worldAngle + Math.PI * 0.5, true);
      ctx.closePath();

      ctx.fillStyle = f.pressed ? '#ffffff' : '#d6f7ff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(f.pivot.x, f.pivot.y, f.baseRadius * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawRamps(rulesState, time) {
    for (const ramp of layout.ramps) {
      const pts = ramp.spline;
      const isLit =
        rulesState.pearlJackpotTimer > 0 ||
        (ramp.id === 'abyss_ramp' && (rulesState.krakenMultiballActive || rulesState.krakenLocks > 0));
      const color = ramp.color;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = ramp.id === 'coral_loop' ? 'rgba(0, 245, 255, 0.14)' : 'rgba(255, 43, 214, 0.14)';
      ctx.lineWidth = 26;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = isLit ? 3.5 : 2.2;
      ctx.shadowColor = color;
      ctx.shadowBlur = isLit ? 14 : 6;
      ctx.globalAlpha = isLit ? 0.92 : 0.65;
      ctx.stroke();

      const e = ramp.entry;
      ctx.globalAlpha = 0.9 + 0.1 * Math.sin(time * 6);
      ctx.strokeStyle = isLit ? COLORS.gold : color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 18, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBalls(physicsState, layerFilter) {
    for (const ball of physicsState.balls) {
      const isElevated = ball.layer > 0;
      if (layerFilter === 'ground' && isElevated) continue;
      if (layerFilter === 'elevated' && !isElevated) continue;

      for (let i = 0; i < ball.trail.length; i++) {
        const t = ball.trail[i];
        const frac = (i + 1) / ball.trail.length;
        ctx.save();
        ctx.globalAlpha = frac * 0.62;
        ctx.fillStyle = isElevated ? '#ff7ce8' : '#7ef9ff';
        ctx.beginPath();
        ctx.arc(t.x, t.y, PHYSICS.ballRadius * (0.45 + 0.55 * frac), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      const radius = isElevated ? PHYSICS.ballRadius * 1.18 : PHYSICS.ballRadius * 1.05;
      if (isElevated) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.beginPath();
        ctx.arc(ball.x + 8, ball.y + 12, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bioluminescent outer halo for thumbnail & contact-sheet legibility
      const haloRadius = radius * 2.05;
      const haloGrad = ctx.createRadialGradient(ball.x, ball.y, radius * 0.6, ball.x, ball.y, haloRadius);
      haloGrad.addColorStop(0, isElevated ? 'rgba(255, 216, 77, 0.55)' : 'rgba(0, 245, 255, 0.52)');
      haloGrad.addColorStop(1, 'rgba(0, 245, 255, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = isElevated ? COLORS.gold : COLORS.cyan;
      ctx.shadowBlur = 18;
      const ballGrad = ctx.createRadialGradient(
        ball.x - radius * 0.35,
        ball.y - radius * 0.35,
        2,
        ball.x,
        ball.y,
        radius,
      );
      ballGrad.addColorStop(0, '#ffffff');
      ballGrad.addColorStop(0.55, '#fff8dc');
      ballGrad.addColorStop(1, isElevated ? '#ff7ae6' : '#3ee7ff');
      ctx.fillStyle = ballGrad;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // High-contrast dark rim + bright specular ring
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#041024';
      ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, radius - 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticlesAndPopups(effects) {
    for (const p of effects.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pop of effects.popups) {
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 10;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  function drawHudPanel(x, y, w, h, borderColor) {
    ctx.save();
    drawRoundRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = 'rgba(5, 15, 36, 0.86)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = borderColor;
    ctx.shadowColor = borderColor;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.restore();
  }

  function drawLeftHud(rulesState) {
    drawHudPanel(24, 24, 356, 752, 'rgba(0, 245, 255, 0.45)');

    ctx.save();
    ctx.fillStyle = COLORS.cyan;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 14;
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NEON TIDE', 48, 76);

    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('BIOLUMINESCENT ABYSS PINBALL', 50, 99);

    drawRoundRect(ctx, 44, 118, 316, 128, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('SCORE', 62, 144);

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 12;
    ctx.font = '800 44px ui-monospace, monospace';
    ctx.fillText(rulesState.score.toLocaleString('en-US'), 60, 194);

    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.gold;
    ctx.font = '700 15px ui-monospace, monospace';
    ctx.fillText(`HIGH  ${rulesState.highScore.toLocaleString('en-US')}`, 62, 228);

    drawRoundRect(ctx, 44, 264, 152, 86, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.25)';
    ctx.stroke();

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('BALL', 60, 288);
    ctx.fillStyle = COLORS.cyan;
    ctx.font = '800 32px ui-monospace, monospace';
    ctx.fillText(`${rulesState.ballNumber} / 3`, 60, 328);

    drawRoundRect(ctx, 208, 264, 152, 86, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = rulesState.multiplier > 1 ? COLORS.gold : 'rgba(0, 245, 255, 0.25)';
    ctx.stroke();

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('MULTIPLIER', 224, 288);
    ctx.fillStyle = rulesState.multiplier >= 5 ? COLORS.magenta : rulesState.multiplier > 1 ? COLORS.gold : '#ffffff';
    ctx.font = '800 34px ui-monospace, monospace';
    ctx.fillText(`x${rulesState.multiplier}`, 224, 329);

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`COMBO CHAIN: ${rulesState.comboCount}`, 48, 382);
    drawRoundRect(ctx, 48, 392, 308, 10, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    if (rulesState.comboTimer > 0) {
      const frac = Math.min(1, rulesState.comboTimer / 5.0);
      drawRoundRect(ctx, 48, 392, Math.max(8, 308 * frac), 10, 5);
      ctx.fillStyle = COLORS.emerald;
      ctx.fill();
    }

    drawRoundRect(ctx, 44, 424, 316, 134, 12);
    ctx.fillStyle = rulesState.krakenMultiballActive ? 'rgba(65, 10, 62, 0.85)' : 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = COLORS.magenta;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = COLORS.magenta;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(rulesState.krakenMultiballActive ? 'KRAKEN MULTIBALL ACTIVE!' : 'KRAKEN LOCKS (ABYSS RAMP)', 60, 452);

    for (let i = 0; i < 3; i++) {
      const orbX = 96 + i * 92;
      const orbY = 502;
      const lit = rulesState.krakenMultiballActive || i < rulesState.krakenLocks;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 22, 0, Math.PI * 2);
      ctx.fillStyle = lit ? COLORS.magenta : 'rgba(255, 43, 214, 0.14)';
      if (lit) {
        ctx.shadowColor = COLORS.magenta;
        ctx.shadowBlur = 14;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.magenta;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit ? '#ffffff' : '#b775b3';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), orbX, orbY + 1);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    drawRoundRect(ctx, 44, 578, 316, 174, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = rulesState.pearlJackpotTimer > 0 ? COLORS.gold : 'rgba(255, 216, 77, 0.45)';
    ctx.stroke();

    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('PEARL TARGET BANK', 60, 608);

    const letters = ['P', 'E', 'A', 'R', 'L'];
    for (let i = 0; i < 5; i++) {
      const gx = 64 + i * 58;
      const gy = 628;
      const hit = rulesState.pearlTargets[i];
      drawRoundRect(ctx, gx, gy, 46, 46, 10);
      ctx.fillStyle = hit ? COLORS.gold : 'rgba(255, 216, 77, 0.14)';
      ctx.fill();
      ctx.strokeStyle = COLORS.gold;
      ctx.stroke();

      ctx.fillStyle = hit ? '#071426' : COLORS.gold;
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letters[i], gx + 23, gy + 24);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('PEARL JACKPOT VALUE', 60, 704);
    ctx.fillStyle = COLORS.gold;
    ctx.font = '800 26px ui-monospace, monospace';
    ctx.fillText(rulesState.pearlJackpotValue.toLocaleString('en-US'), 60, 735);
    ctx.restore();
  }

  function drawRightHud(rulesState, muted) {
    drawHudPanel(900, 24, 356, 752, 'rgba(255, 43, 214, 0.42)');
    ctx.save();

    drawRoundRect(ctx, 920, 44, 316, 126, 12);
    let modeTitle = 'DEEP DIVE';
    let modeDesc = 'HIT RAMPS, JELLY BUMPERS & PEARL';
    let modeColor = COLORS.cyan;
    if (rulesState.krakenMultiballActive) {
      modeTitle = 'KRAKEN MULTIBALL';
      modeDesc = `3 BALLS LIVE — RAMPS PAY ${(20000 * rulesState.multiplier).toLocaleString('en-US')}`;
      modeColor = COLORS.magenta;
    } else if (rulesState.pearlJackpotTimer > 0) {
      modeTitle = 'PEARL JACKPOT LIT!';
      modeDesc = `SHOOT ANY RAMP (${rulesState.pearlJackpotTimer.toFixed(1)}s)`;
      modeColor = COLORS.gold;
    } else if (rulesState.skillShotTimer > 0) {
      modeTitle = `SKILL SHOT: LANE ${['T', 'I', 'D', 'E'][rulesState.skillShotIndex]}`;
      modeDesc = `HIT FLASHING LANE (${rulesState.skillShotTimer.toFixed(1)}s)`;
      modeColor = COLORS.gold;
    } else if (rulesState.ballSaveActive) {
      modeTitle = 'BALL SAVE ACTIVE';
      modeDesc = `PROTECTED FOR ${rulesState.ballSaveTimer.toFixed(1)}s`;
      modeColor = COLORS.emerald;
    }

    ctx.fillStyle = 'rgba(10, 18, 44, 0.92)';
    ctx.fill();
    ctx.strokeStyle = modeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = modeColor;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(modeTitle, 938, 78, 282);
    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(modeDesc, 938, 106, 282);

    if (rulesState.lastCallout) {
      ctx.fillStyle = rulesState.lastCallout.color;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(rulesState.lastCallout.text, 938, 146, 282);
    }

    drawRoundRect(ctx, 920, 190, 316, 130, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = COLORS.cyan;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('T-I-D-E ROLLOVERS', 938, 220);

    const tideLetters = ['T', 'I', 'D', 'E'];
    for (let i = 0; i < 4; i++) {
      const bx = 946 + i * 70;
      const by = 240;
      const lit = rulesState.tideLanes[i];
      drawRoundRect(ctx, bx, by, 54, 48, 10);
      ctx.fillStyle = lit ? COLORS.cyan : 'rgba(0, 245, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = COLORS.cyan;
      ctx.stroke();
      ctx.fillStyle = lit ? '#031224' : COLORS.cyan;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tideLetters[i], bx + 27, by + 25);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('FLIPPERS ROTATE LANES • ALL 4 = +MULT', 938, 306);

    drawRoundRect(ctx, 920, 340, 316, 186, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 123, 41, 0.35)';
    ctx.stroke();

    ctx.fillStyle = COLORS.coral;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('TABLE SHOTS', 938, 370);

    const guide = [
      ['CORAL LOOP (LEFT)', '3,500 + COMBO', COLORS.cyan],
      ['ABYSS RAMP (RIGHT)', '5,000 + LOCK', COLORS.magenta],
      ['PEARL TARGETS (x5)', 'JACKPOT MODE', COLORS.gold],
      ['JELLY BUMPERS (x3)', '250 + CHAIN', COLORS.emerald],
    ];
    guide.forEach(([name, val, col], idx) => {
      const gy = 402 + idx * 32;
      ctx.fillStyle = col;
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText(name, 938, gy);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(val, 1218, gy);
      ctx.textAlign = 'left';
    });

    drawRoundRect(ctx, 920, 546, 316, 206, 12);
    ctx.fillStyle = 'rgba(0, 20, 46, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.28)';
    ctx.stroke();

    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('CONTROLS', 938, 574);

    const ctrls = [
      ['Z / L-SHIFT / L-CLICK', 'LEFT FLIPPER'],
      ['/ / R-SHIFT / R-CLICK', 'RIGHT + UPPER'],
      ['HOLD SPACE / DRAG', 'PLUNGER'],
      ['ARROW KEYS', 'NUDGE (NO TILT)'],
      ['P / M', `PAUSE • ${muted ? 'SOUND OFF' : 'SOUND ON'}`],
    ];
    ctrls.forEach(([key, act], idx) => {
      const cy = 606 + idx * 30;
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillText(key, 938, cy);
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(act, 1218, cy);
      ctx.textAlign = 'left';
    });

    ctx.restore();
  }

  function drawOverlay(rulesState, time) {
    if (rulesState.phase === 'playing') return;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 8, 22, 0.62)';
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);

    const cardW = 540;
    const cardH = 340;
    const cx = (VIEWPORT.width - cardW) * 0.5;
    const cy = (VIEWPORT.height - cardH) * 0.5;

    drawRoundRect(ctx, cx, cy, cardW, cardH, 24);
    ctx.fillStyle = 'rgba(7, 20, 46, 0.94)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = rulesState.phase === 'gameover' ? COLORS.coral : COLORS.cyan;
    ctx.shadowColor = rulesState.phase === 'gameover' ? COLORS.coral : COLORS.cyan;
    ctx.shadowBlur = 24;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.textAlign = 'center';

    if (rulesState.phase === 'title') {
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.fillText('NEON TIDE', VIEWPORT.width * 0.5, cy + 86);

      ctx.fillStyle = COLORS.magenta;
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillText('BIOLUMINESCENT ABYSS PINBALL', VIEWPORT.width * 0.5, cy + 120);

      ctx.fillStyle = COLORS.gold;
      ctx.font = '800 22px ui-monospace, monospace';
      ctx.fillText(`HIGH SCORE: ${rulesState.highScore.toLocaleString('en-US')}`, VIEWPORT.width * 0.5, cy + 178);

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText('3 FLIPPERS • 2 RAMPS • KRAKEN MULTIBALL • PEARL JACKPOT', VIEWPORT.width * 0.5, cy + 220);

      ctx.globalAlpha = 0.72 + 0.28 * Math.sin(time * 5);
      drawRoundRect(ctx, cx + 80, cy + 252, cardW - 160, 52, 26);
      ctx.fillStyle = COLORS.cyan;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#041224';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillText('PRESS SPACE OR CLICK TO PLAY', VIEWPORT.width * 0.5, cy + 284);
    } else if (rulesState.phase === 'paused') {
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '900 46px system-ui, sans-serif';
      ctx.fillText('PAUSED', VIEWPORT.width * 0.5, cy + 145);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText('PRESS P TO RESUME DIVE', VIEWPORT.width * 0.5, cy + 205);
    } else if (rulesState.phase === 'gameover') {
      ctx.fillStyle = COLORS.coral;
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.fillText('GAME OVER', VIEWPORT.width * 0.5, cy + 84);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 42px ui-monospace, monospace';
      ctx.fillText(rulesState.score.toLocaleString('en-US'), VIEWPORT.width * 0.5, cy + 150);

      ctx.fillStyle = COLORS.gold;
      ctx.font = '700 20px ui-monospace, monospace';
      ctx.fillText(`HIGH SCORE: ${rulesState.highScore.toLocaleString('en-US')}`, VIEWPORT.width * 0.5, cy + 196);

      drawRoundRect(ctx, cx + 90, cy + 246, cardW - 180, 52, 26);
      ctx.fillStyle = COLORS.coral;
      ctx.fill();
      ctx.fillStyle = '#071222';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillText('PRESS SPACE OR CLICK TO RESTART', VIEWPORT.width * 0.5, cy + 278);
    }

    ctx.restore();
  }

  function render(rulesState, physicsState, effects, muted, time) {
    drawBackground(time);

    ctx.save();
    const shakeX = effects.shakeX + physicsState.nudgeOffset.x;
    const shakeY = effects.shakeY + physicsState.nudgeOffset.y;
    ctx.translate(TABLE.offsetX + shakeX, TABLE.offsetY + shakeY);
    ctx.scale(TABLE.scale, TABLE.scale);

    drawTableDeck(rulesState, time);
    drawLanesAndTargets(rulesState, physicsState, time);
    drawWallsAndGate(time);
    drawSlingshots(physicsState);
    drawBumpers(physicsState, time);
    drawPlunger(physicsState, rulesState, time);
    drawFlippers(physicsState);
    drawBalls(physicsState, 'ground');
    drawRamps(rulesState, time);
    drawBalls(physicsState, 'elevated');
    drawParticlesAndPopups(effects);

    ctx.restore();

    drawLeftHud(rulesState);
    drawRightHud(rulesState, muted);
    drawOverlay(rulesState, time);
  }

  resize();

  return {
    resize,
    render,
  };
}
