// NEON TIDE — Fixed-timestep Matter.js physics world with swept capsule flippers and elevated ramp splines.

const MATTER_VEL_SCALE = 1 / 60; // Matter.js 0.20 reference tick is 16.6667ms (60 Hz)

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function buildSplineCache(points) {
  const lengths = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    total += Math.hypot(dx, dy);
    lengths.push(total);
  }
  return { points, lengths, total: Math.max(1, total) };
}

function sampleSpline(cache, dist) {
  const clamped = clamp(dist, 0, cache.total);
  const { points, lengths } = cache;
  for (let i = 1; i < lengths.length; i++) {
    if (clamped <= lengths[i] || i === lengths.length - 1) {
      const segLen = Math.max(0.0001, lengths[i] - lengths[i - 1]);
      const t = (clamped - lengths[i - 1]) / segLen;
      const a = points[i - 1];
      const b = points[i];
      const tx = (b.x - a.x) / segLen;
      const ty = (b.y - a.y) / segLen;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        tx,
        ty,
      };
    }
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y, tx: 0, ty: 1 };
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  const t = lenSq > 0 ? clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1) : 0;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { dist: Math.hypot(dx, dy), cx, cy, t, dx, dy };
}

/**
 * Create the NEON TIDE physics simulation wrapping vendored Matter.js.
 */
export function createPhysicsWorld(Matter, layout, config) {
  const { Engine, Bodies, Body, Composite, Events } = Matter;

  const CAT_BALL = 0x0001;
  const CAT_WALL = 0x0002;
  const CAT_TARGET = 0x0004;
  const PLAYFIELD_MASK = CAT_BALL | CAT_WALL | CAT_TARGET;

  const engine = Engine.create({
    enableSleeping: false,
    positionIterations: 8,
    velocityIterations: 6,
  });
  engine.gravity.x = 0;
  engine.gravity.y = config.gravity / 1000;
  engine.gravity.scale = 0.001;

  const staticBodies = [];

  // Build static wall segments
  for (const seg of layout.wallSegments) {
    const mx = (seg.a.x + seg.b.x) * 0.5;
    const my = (seg.a.y + seg.b.y) * 0.5;
    const dx = seg.b.x - seg.a.x;
    const dy = seg.b.y - seg.a.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) continue;
    const angle = Math.atan2(dy, dx);
    const body = Bodies.rectangle(mx, my, length + 4, 8, {
      isStatic: true,
      angle,
      restitution: seg.kind === 'arch' ? 0.55 : 0.45,
      friction: 0.004,
      frictionStatic: 0.01,
      slop: 0.01,
      label: `wall:${seg.kind}`,
      collisionFilter: { category: CAT_WALL, mask: CAT_BALL },
    });
    staticBodies.push(body);
  }

  // Build bumpers
  const bumperState = new Map();
  for (const bumper of layout.bumpers) {
    const body = Bodies.circle(bumper.x, bumper.y, bumper.radius, {
      isStatic: true,
      restitution: 0.9,
      friction: 0,
      label: `bumper:${bumper.id}`,
      collisionFilter: { category: CAT_WALL, mask: CAT_BALL },
    });
    staticBodies.push(body);
    bumperState.set(bumper.id, { def: bumper, flash: 0 });
  }

  // Build slingshot triangles via 3 wall segments each
  const slingState = new Map();
  for (const sling of layout.slingshots) {
    const verts = sling.vertices;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const isActive = i === 2; // hypotenuse (verts[2] -> verts[0])
      const body = Bodies.rectangle(mx, my, len + 2, 8, {
        isStatic: true,
        angle: Math.atan2(dy, dx),
        restitution: isActive ? 0.95 : 0.45,
        friction: 0.005,
        label: isActive ? `sling:${sling.id}` : `wall:sling_back`,
        collisionFilter: { category: CAT_WALL, mask: CAT_BALL },
      });
      staticBodies.push(body);
    }
    slingState.set(sling.id, { def: sling, flash: 0 });
  }

  // Build PEARL drop targets
  const pearlBodies = layout.pearlTargets.map((target) => {
    const body = Bodies.rectangle(target.x, target.y, target.width, target.height, {
      isStatic: true,
      angle: target.angle,
      restitution: 0.7,
      friction: 0.01,
      label: `pearl:${target.index}`,
      collisionFilter: { category: CAT_TARGET, mask: CAT_BALL },
    });
    staticBodies.push(body);
    return { def: target, body, dropped: false, flash: 0 };
  });

  // Plunger blocker body at rest position inside shooter lane
  const plungerBody = Bodies.rectangle(
    layout.plunger.x,
    layout.plunger.restY + 10,
    layout.plunger.width,
    18,
    {
      isStatic: true,
      restitution: 0.1,
      friction: 0.02,
      label: 'plunger_floor',
      collisionFilter: { category: CAT_WALL, mask: CAT_BALL },
    },
  );
  staticBodies.push(plungerBody);

  Composite.add(engine.world, staticBodies);

  // Flipper runtime state (kinematic swept capsule solver)
  const flippers = layout.flippers.map((def) => ({
    def,
    angle: def.restAngle,
    prevAngle: def.restAngle,
    omega: 0,
    pressed: false,
  }));

  // Ramp caches
  const rampCaches = new Map(layout.ramps.map((r) => [r.id, { def: r, cache: buildSplineCache(r.spline) }]));

  // Active balls
  let nextBallId = 1;
  const balls = [];
  const pendingEvents = [];
  let plungerPull = 0;
  let nudgeCooldown = 0;
  let nudgeVisual = { x: 0, y: 0, timer: 0 };

  function setBallVelocityPx(ball, vx, vy) {
    const speed = Math.hypot(vx, vy);
    if (speed > config.maxSpeed) {
      const s = config.maxSpeed / speed;
      vx *= s;
      vy *= s;
    }
    Body.setVelocity(ball.body, { x: vx * MATTER_VEL_SCALE, y: vy * MATTER_VEL_SCALE });
  }

  function getBallVelocityPx(ball) {
    return {
      vx: ball.body.velocity.x / MATTER_VEL_SCALE,
      vy: ball.body.velocity.y / MATTER_VEL_SCALE,
    };
  }

  function createBallEntity(x, y, vx = 0, vy = 0, enteredPlayfield = false) {
    const id = nextBallId++;
    const body = Bodies.circle(x, y, config.ballRadius, {
      restitution: 0.45,
      friction: 0.002,
      frictionAir: 0.0008,
      frictionStatic: 0.005,
      density: 0.004,
      slop: 0.01,
      label: `ball:${id}`,
      collisionFilter: {
        category: CAT_BALL,
        mask: PLAYFIELD_MASK,
      },
    });
    Body.setVelocity(body, { x: vx * MATTER_VEL_SCALE, y: vy * MATTER_VEL_SCALE });
    Composite.add(engine.world, body);
    const entity = {
      id,
      body,
      layer: 0,
      rampId: null,
      rampDist: 0,
      rampSpeed: 0,
      enteredPlayfield,
      shooterWasLaunched: false,
      shooterSettleTimer: 0,
      activeLane: -1,
      bumperCooldown: 0,
      stuckTimer: 0,
      trail: [],
    };
    balls.push(entity);
    return entity;
  }

  function removeBallEntity(ball) {
    Composite.remove(engine.world, ball.body);
    const idx = balls.indexOf(ball);
    if (idx !== -1) balls.splice(idx, 1);
  }

  // Handle Matter collisionStart events for bumpers, slingshots, and PEARL drop targets
  const queuedKicks = [];
  Events.on(engine, 'collisionStart', (event) => {
    for (const pair of event.pairs) {
      const aLabel = pair.bodyA.label || '';
      const bLabel = pair.bodyB.label || '';
      let ballBody = null;
      let otherLabel = '';
      if (aLabel.startsWith('ball:')) {
        ballBody = pair.bodyA;
        otherLabel = bLabel;
      } else if (bLabel.startsWith('ball:')) {
        ballBody = pair.bodyB;
        otherLabel = aLabel;
      }
      if (!ballBody) continue;
      const ball = balls.find((b) => b.body === ballBody);
      if (!ball || ball.layer !== 0) continue;

      if (otherLabel.startsWith('bumper:')) {
        const id = otherLabel.slice(7);
        const entry = bumperState.get(id);
        if (entry && ball.bumperCooldown <= 0) {
          const dx = ball.body.position.x - entry.def.x;
          const dy = ball.body.position.y - entry.def.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          queuedKicks.push({
            ball,
            vx: (dx / dist) * config.bumperKick,
            vy: (dy / dist) * config.bumperKick,
          });
          ball.bumperCooldown = 0.05;
          entry.flash = 0.25;
          pendingEvents.push({ type: 'bumper', id, x: entry.def.x, y: entry.def.y });
        }
      } else if (otherLabel.startsWith('sling:')) {
        const id = otherLabel.slice(6);
        const entry = slingState.get(id);
        if (entry) {
          queuedKicks.push({
            ball,
            vx: entry.def.normal.x * config.slingshotKick,
            vy: entry.def.normal.y * config.slingshotKick,
          });
          entry.flash = 0.2;
          const midX = (entry.def.activeEdge.a.x + entry.def.activeEdge.b.x) * 0.5;
          const midY = (entry.def.activeEdge.a.y + entry.def.activeEdge.b.y) * 0.5;
          pendingEvents.push({ type: 'slingshot', id, x: midX, y: midY });
        }
      } else if (otherLabel.startsWith('pearl:')) {
        const index = Number(otherLabel.slice(6));
        const target = pearlBodies[index];
        if (target && !target.dropped) {
          target.dropped = true;
          target.flash = 0.3;
          target.body.collisionFilter.mask = 0;
          pendingEvents.push({ type: 'pearl', index, x: target.def.x, y: target.def.y });
        }
      }
    }
  });

  function resolveFlipperContacts(subDt) {
    for (const f of flippers) {
      const worldAngle = f.def.side === 'left' ? f.angle : Math.PI - f.angle;
      const cos = Math.cos(worldAngle);
      const sin = Math.sin(worldAngle);
      const tipX = f.def.pivot.x + cos * f.def.length;
      const tipY = f.def.pivot.y + sin * f.def.length;

      // Signed angular velocity in world XY plane
      const worldOmega = f.def.side === 'left' ? f.omega : -f.omega;

      for (const ball of balls) {
        if (ball.layer !== 0) continue;
        const px = ball.body.position.x;
        const py = ball.body.position.y;
        const seg = pointToSegmentDist(px, py, f.def.pivot.x, f.def.pivot.y, tipX, tipY);
        const flipRadius = f.def.baseRadius + (f.def.tipRadius - f.def.baseRadius) * seg.t;
        const minDist = flipRadius + config.ballRadius;

        if (f.pressed && seg.dist < minDist + 3) {
          ball.stuckTimer = 0;
        }

        if (seg.dist < minDist) {
          let nx = seg.dist > 0.0001 ? seg.dx / seg.dist : 0;
          let ny = seg.dist > 0.0001 ? seg.dy / seg.dist : -1;
          // Push ball outside flipper capsule
          const overlap = minDist - seg.dist + 0.35;
          Body.setPosition(ball.body, {
            x: px + nx * overlap,
            y: py + ny * overlap,
          });

          // Flipper surface velocity at contact point (r x omega in 2D)
          const rx = seg.cx - f.def.pivot.x;
          const ry = seg.cy - f.def.pivot.y;
          const fvx = -worldOmega * ry;
          const fvy = worldOmega * rx;

          const { vx, vy } = getBallVelocityPx(ball);
          const relVx = vx - fvx;
          const relVy = vy - fvy;
          const relNormal = relVx * nx + relVy * ny;

          if (relNormal < 0) {
            const isSwingingUp = Math.abs(worldOmega) > 2;
            const restitution = isSwingingUp ? 0.82 : 0.42;
            const impulse = -(1 + restitution) * relNormal;
            let newVx = vx + impulse * nx;
            let newVy = vy + impulse * ny;

            if (isSwingingUp) {
              // Add crisp upward/tangential boost proportional to lever arm
              const lever = 0.45 + 0.65 * seg.t;
              newVx += fvx * 0.28 * lever;
              newVy += fvy * 0.32 * lever;
              if (newVy > -380 && ny < -0.2) {
                newVy = Math.min(newVy, -440 * lever);
              }
            }
            setBallVelocityPx(ball, newVx, newVy);
          } else if (Math.abs(worldOmega) > 2 && Math.hypot(fvx, fvy) > 100) {
            // Fast sweep catching up from behind
            setBallVelocityPx(ball, vx + fvx * 0.45, vy + fvy * 0.45);
          }

          // Extra guard so ball never lingers inside flipper swing arc
          if (subDt > 0 && Math.abs(worldOmega) > 2) {
            ball.stuckTimer = 0;
          }
        }
      }
    }
  }

  function stepSubstep(subDt) {
    // 1. Update flippers smoothly
    for (const f of flippers) {
      f.prevAngle = f.angle;
      const target = f.pressed ? f.def.activeAngle : f.def.restAngle;
      const diff = target - f.angle;
      const maxStep = (f.pressed ? config.flipperUpSpeed : config.flipperDownSpeed) * subDt;
      if (Math.abs(diff) <= maxStep) {
        f.angle = target;
      } else {
        f.angle += Math.sign(diff) * maxStep;
      }
      f.omega = (f.angle - f.prevAngle) / subDt;
    }

    // 2. Update Matter.js engine at fixed 240 Hz step (4.1667ms)
    Engine.update(engine, subDt * 1000);

    // Apply queued bumper/slingshot kicks after Matter solver so impulse isn't damped
    while (queuedKicks.length > 0) {
      const k = queuedKicks.pop();
      setBallVelocityPx(k.ball, k.vx, k.vy);
    }

    // 3. Swept capsule flipper contacts
    resolveFlipperContacts(subDt);

    // 4. Process ball triggers, one-way shooter gate, elevated ramps, lanes, anti-stuck, drains
    const drained = [];
    for (const ball of balls) {
      if (ball.bumperCooldown > 0) ball.bumperCooldown = Math.max(0, ball.bumperCooldown - subDt);

      // Handle elevated ramp travel
      if (ball.layer > 0) {
        const entry = rampCaches.get(ball.rampId);
        if (!entry) {
          ball.layer = 0;
          ball.body.collisionFilter.mask = PLAYFIELD_MASK;
          continue;
        }
        ball.rampDist += ball.rampSpeed * subDt;
        const sample = sampleSpline(entry.cache, ball.rampDist);
        Body.setPosition(ball.body, { x: sample.x, y: sample.y });
        setBallVelocityPx(ball, sample.tx * ball.rampSpeed, sample.ty * ball.rampSpeed);

        if (ball.rampDist >= entry.cache.total) {
          ball.layer = 0;
          ball.rampId = null;
          ball.body.collisionFilter.mask = PLAYFIELD_MASK;
          setBallVelocityPx(ball, entry.def.exitVelocity.x, entry.def.exitVelocity.y);
          pendingEvents.push({ type: 'ramp', id: entry.def.id, x: sample.x, y: sample.y });
        }
        continue;
      }

      const pos = ball.body.position;
      const { vx, vy } = getBallVelocityPx(ball);

      // Clamp runaway speeds
      const spd = Math.hypot(vx, vy);
      if (spd > config.maxSpeed) {
        setBallVelocityPx(ball, vx, vy);
      }

      // One-way shooter gate
      if (!ball.enteredPlayfield && pos.x < layout.oneWayGate.x - config.ballRadius - 4) {
        ball.enteredPlayfield = true;
      }
      if (
        ball.enteredPlayfield &&
        pos.x + config.ballRadius > layout.oneWayGate.x &&
        pos.y >= layout.oneWayGate.y1 - config.ballRadius &&
        pos.y <= layout.oneWayGate.y2 + config.ballRadius &&
        vx > 0
      ) {
        Body.setPosition(ball.body, { x: layout.oneWayGate.x - config.ballRadius - 0.5, y: pos.y });
        setBallVelocityPx(ball, -Math.abs(vx) * 0.45, vy);
      }

      // Check elevated ramp entry sensors (must be moving upward fast enough)
      for (const ramp of layout.ramps) {
        const dx = pos.x - ramp.entry.x;
        const dy = pos.y - ramp.entry.y;
        if (Math.hypot(dx, dy) <= ramp.entry.radius && vy < -ramp.entry.minUpwardSpeed) {
          ball.layer = ramp.layer;
          ball.rampId = ramp.id;
          ball.rampDist = 0;
          ball.rampSpeed = clamp(spd * 1.08, 640, 920);
          ball.body.collisionFilter.mask = 0;
          pendingEvents.push({ type: 'ramp_enter', id: ramp.id, x: pos.x, y: pos.y });
          break;
        }
      }
      if (ball.layer > 0) continue;

      // Check T-I-D-E lane sensors
      let hitLane = -1;
      for (const lane of layout.lanes) {
        if (
          Math.abs(pos.x - lane.x) <= lane.width * 0.5 &&
          Math.abs(pos.y - lane.y) <= lane.height * 0.5
        ) {
          hitLane = lane.index;
          break;
        }
      }
      if (hitLane !== -1 && hitLane !== ball.activeLane) {
        ball.activeLane = hitLane;
        pendingEvents.push({ type: 'lane', index: hitLane, x: pos.x, y: pos.y });
      } else if (hitLane === -1) {
        ball.activeLane = -1;
      }

      // Anti-stuck watchdog outside shooter lane, plus shooter re-ready fallback
      if (ball.enteredPlayfield && spd < config.stuckSpeedThreshold) {
        ball.stuckTimer += subDt;
        if (ball.stuckTimer >= config.stuckTimeout) {
          ball.stuckTimer = 0;
          const kickX = pos.x < 255 ? 160 : -160;
          setBallVelocityPx(ball, kickX, -180);
        }
      } else {
        ball.stuckTimer = 0;
      }

      if (
        !ball.enteredPlayfield &&
        ball.shooterWasLaunched &&
        pos.x > layout.bounds.shooterDividerX &&
        pos.y > layout.plunger.restY - 35 &&
        spd < 12
      ) {
        ball.shooterSettleTimer += subDt;
        if (ball.shooterSettleTimer >= 0.35) {
          ball.shooterSettleTimer = 0;
          ball.shooterWasLaunched = false;
          pendingEvents.push({ type: 'shooter_ready', ballId: ball.id });
        }
      } else {
        ball.shooterSettleTimer = 0;
      }

      // Drain check
      if (pos.y > layout.bounds.drainY) {
        drained.push(ball);
      }
    }

    for (const ball of drained) {
      pendingEvents.push({ type: 'drain', ballId: ball.id, x: ball.body.position.x, y: ball.body.position.y });
      removeBallEntity(ball);
    }
  }

  function step(dt) {
    const substeps = config.substeps || 2;
    const subDt = dt / substeps;

    for (const entry of bumperState.values()) {
      if (entry.flash > 0) entry.flash = Math.max(0, entry.flash - dt);
    }
    for (const entry of slingState.values()) {
      if (entry.flash > 0) entry.flash = Math.max(0, entry.flash - dt);
    }
    for (const target of pearlBodies) {
      if (target.flash > 0) target.flash = Math.max(0, target.flash - dt);
    }
    if (nudgeCooldown > 0) nudgeCooldown = Math.max(0, nudgeCooldown - dt);
    if (nudgeVisual.timer > 0) {
      nudgeVisual.timer = Math.max(0, nudgeVisual.timer - dt);
      if (nudgeVisual.timer === 0) {
        nudgeVisual.x = 0;
        nudgeVisual.y = 0;
      }
    }

    for (let i = 0; i < substeps; i++) {
      stepSubstep(subDt);
    }

    for (const ball of balls) {
      ball.trail.push({ x: ball.body.position.x, y: ball.body.position.y, layer: ball.layer });
      if (ball.trail.length > 10) ball.trail.shift();
    }

    return pendingEvents.splice(0, pendingEvents.length);
  }

  function spawnShooterBall() {
    clearBalls();
    return createBallEntity(layout.plunger.ballSpawn.x, layout.plunger.ballSpawn.y, 0, 0, false);
  }

  function spawnBallAt(x, y, vx = 0, vy = 0) {
    const entered = x < layout.oneWayGate.x - config.ballRadius;
    return createBallEntity(x, y, vx, vy, entered);
  }

  function spawnMultiball(extraCount = 2) {
    const spawns = [
      { x: 230, y: 112, vx: -170, vy: 120 },
      { x: 310, y: 112, vx: 170, vy: 120 },
      { x: 270, y: 136, vx: 40, vy: 160 },
    ];
    for (let i = 0; i < extraCount; i++) {
      const s = spawns[i % spawns.length];
      createBallEntity(s.x, s.y, s.vx, s.vy, true);
    }
  }

  function clearBalls() {
    while (balls.length > 0) removeBallEntity(balls[0]);
  }

  function launchBall(power = 0.85) {
    const p = clamp(power, 0.2, 1.0);
    const speed = config.plungerMinSpeed + (config.plungerMaxSpeed - config.plungerMinSpeed) * p;
    setPlungerPull(0);
    const launchY = layout.plunger.restY - config.ballRadius - 4;
    for (const ball of balls) {
      if (!ball.enteredPlayfield && ball.body.position.x > layout.bounds.shooterDividerX) {
        if (ball.body.position.y > launchY) {
          Body.setPosition(ball.body, { x: ball.body.position.x, y: launchY });
        }
        ball.shooterWasLaunched = true;
        ball.shooterSettleTimer = 0;
        setBallVelocityPx(ball, -8, -speed);
        return true;
      }
    }
    return false;
  }

  function setFlippers(leftPressed, rightPressed) {
    for (const f of flippers) {
      f.pressed = f.def.side === 'left' ? Boolean(leftPressed) : Boolean(rightPressed);
    }
  }

  function setPlungerPull(pull) {
    plungerPull = clamp(pull, 0, 1);
    Body.setPosition(plungerBody, {
      x: layout.plunger.x,
      y: layout.plunger.restY + 10 + plungerPull * layout.plunger.maxPull,
    });
  }

  function nudge(dx, dy) {
    if (nudgeCooldown > 0) return false;
    nudgeCooldown = config.nudgeCooldown;
    nudgeVisual = { x: dx * 5, y: dy * 4, timer: 0.14 };
    for (const ball of balls) {
      if (ball.layer !== 0 || !ball.enteredPlayfield) continue;
      const { vx, vy } = getBallVelocityPx(ball);
      setBallVelocityPx(ball, vx + dx * config.nudgeImpulseX, vy + dy * config.nudgeImpulseY);
    }
    return true;
  }

  function resetPearlTargets() {
    for (const target of pearlBodies) {
      target.dropped = false;
      target.flash = 0.25;
      target.body.collisionFilter.mask = CAT_BALL;
    }
  }

  function getState() {
    return {
      balls: balls.map((b) => {
        const { vx, vy } = getBallVelocityPx(b);
        return {
          id: b.id,
          x: b.body.position.x,
          y: b.body.position.y,
          vx,
          vy,
          layer: b.layer,
          enteredPlayfield: b.enteredPlayfield,
          trail: b.trail,
        };
      }),
      flippers: flippers.map((f) => ({
        id: f.def.id,
        side: f.def.side,
        pivot: f.def.pivot,
        length: f.def.length,
        baseRadius: f.def.baseRadius,
        tipRadius: f.def.tipRadius,
        angle: f.angle,
        pressed: f.pressed,
      })),
      bumpers: Array.from(bumperState.values()).map((b) => ({ ...b.def, flash: b.flash })),
      slingshots: Array.from(slingState.values()).map((s) => ({ ...s.def, flash: s.flash })),
      pearlDropped: pearlBodies.map((p) => p.dropped),
      pearlFlashes: pearlBodies.map((p) => p.flash),
      plungerPull,
      nudgeOffset: nudgeVisual.timer > 0 ? { x: nudgeVisual.x, y: nudgeVisual.y } : { x: 0, y: 0 },
    };
  }

  return {
    step,
    spawnShooterBall,
    spawnBallAt,
    spawnMultiball,
    clearBalls,
    launchBall,
    setFlippers,
    setPlungerPull,
    nudge,
    resetPearlTargets,
    getState,
  };
}
