// Pure deterministic curling + inverse-square-ish magnetic field physics engine.
import { HOUSE, PHYSICS, POLE_N, SHEET, STONE_R, TEAM_RED, TEAM_YELLOW } from './config.js';

export function createStone({ id, x, y, vx = 0, vy = 0, team = TEAM_RED, pole = POLE_N, curlDir = 1, coilId = 'ferrite' }) {
  return {
    id,
    x,
    y,
    vx,
    vy,
    team,
    pole,
    startPole: pole,
    curlDir,
    coilId,
    charge: 0,
    flipped: false,
    flipFlash: 0,
    active: true,
    isDelivered: false,
    crossedHog: y <= SHEET.hogLineY,
    angle: 0,
    spin: curlDir * 1.4,
    lastMagMode: null,
    lastMagStrength: 0,
    trail: [],
  };
}

/**
 * Compute inverse-square-ish magnetic acceleration exerted by `source` onto `target`.
 * Same pole => REPEL (force along +dir from source to target).
 * Opposite pole => ATTRACT (force along -dir from source to target).
 */
export function computeMagneticForce(source, target, coil, time = 0) {
  if (!source.active || !target.active || source.id === target.id) {
    return { ax: 0, ay: 0, mode: null, strength: 0, dist: Infinity };
  }
  if (source.charge <= 0.02) {
    return { ax: 0, ay: 0, mode: null, strength: 0, dist: Infinity };
  }
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001 || dist >= coil.range) {
    return { ax: 0, ay: 0, mode: null, strength: 0, dist };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const ratio = dist / coil.range;
  const edge = Math.max(0, 1 - ratio * ratio);
  const invSq = 1 / ((dist / PHYSICS.magRefDist) ** 2 + PHYSICS.magSoftSq);
  const pulseMod = coil.pulseHz > 0
    ? 0.52 + 0.78 * Math.max(0, Math.sin(time * coil.pulseHz * Math.PI * 2))
    : 1;

  const rawAccel = coil.force * source.charge * invSq * edge * pulseMod;
  const accel = Math.min(PHYSICS.maxMagAccel, rawAccel);

  // Same pole (+1 * +1 = +1 or -1 * -1 = +1) => REPEL (+nx, +ny)
  // Opposite pole (+1 * -1 = -1) => ATTRACT (-nx, -ny)
  const sign = source.pole * target.pole > 0 ? 1 : -1;
  const mode = sign > 0 ? 'repel' : 'attract';

  return {
    ax: nx * accel * sign,
    ay: ny * accel * sign,
    mode,
    strength: Math.min(1, accel / 340),
    dist,
  };
}

/**
 * Advance all stones, magnetic field forces, sweep charging, pole flips, collisions, and boundaries.
 * Returns events object: { flipped, collided, settled, interactions }.
 */
export function stepPhysics(sim, dt, sweepInput, coil, endIce = { iceSpeed: 1, curlScale: 1 }) {
  const events = {
    flipped: false,
    collided: false,
    settled: false,
    interactions: [],
  };

  sim.time += dt;
  const stones = sim.stones;
  const activeStone = sim.activeStoneId != null
    ? stones.find((s) => s.id === sim.activeStoneId && s.active)
    : null;

  // 1. Update sweep charging & pole flip on the currently delivered active stone
  if (activeStone) {
    const speed = Math.hypot(activeStone.vx, activeStone.vy);
    const isMoving = speed > PHYSICS.stopSpeed;
    if (sweepInput && sweepInput.sweeping && isMoving) {
      const motionBoost = 1 + Math.min(0.45, (sweepInput.brushSpeed || 0) * 0.0012);
      const prevCharge = activeStone.charge;
      activeStone.charge = Math.min(coil.maxCharge, activeStone.charge + coil.chargeRate * motionBoost * dt);

      // Record frost sweep trail slightly ahead of the stone
      const dirX = speed > 1 ? activeStone.vx / speed : 0;
      const dirY = speed > 1 ? activeStone.vy / speed : -1;
      const bx = activeStone.x + dirX * (STONE_R + 14) + Math.sin(sim.time * 28) * 10;
      const by = activeStone.y + dirY * (STONE_R + 14);
      sim.sweepTrail.push({ x: bx, y: by, life: 1.0, r: 13 + Math.sin(sim.time * 20) * 2 });
      if (sim.sweepTrail.length > 70) sim.sweepTrail.shift();

      // Check pole flip crossing
      if (coil.canFlip && !activeStone.flipped && prevCharge < coil.flipThreshold && activeStone.charge >= coil.flipThreshold) {
        activeStone.pole = -activeStone.pole;
        activeStone.flipped = true;
        activeStone.flipFlash = 1.0;
        events.flipped = true;
        sim.shockwaves.push({
          x: activeStone.x,
          y: activeStone.y,
          r: STONE_R + 8,
          maxR: coil.range * 0.92,
          pole: activeStone.pole,
          life: 1.0,
        });
      }
    } else if (!isMoving) {
      // Once stone has stopped, residual field fades out smoothly
      activeStone.charge = Math.max(0, activeStone.charge - PHYSICS.stoppedChargeDecay * dt);
    } else if (PHYSICS.idleChargeDecay > 0) {
      activeStone.charge = Math.max(0, activeStone.charge - PHYSICS.idleChargeDecay * dt);
    }
  }

  // Decay visual timers
  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (s.flipFlash > 0) s.flipFlash = Math.max(0, s.flipFlash - dt * 2.2);
    s.lastMagMode = null;
    s.lastMagStrength = 0;
  }

  for (let i = sim.sweepTrail.length - 1; i >= 0; i -= 1) {
    sim.sweepTrail[i].life -= dt * 0.28;
    if (sim.sweepTrail[i].life <= 0) sim.sweepTrail.splice(i, 1);
  }
  for (let i = sim.shockwaves.length - 1; i >= 0; i -= 1) {
    const sw = sim.shockwaves[i];
    sw.life -= dt * 1.9;
    sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 7);
    if (sw.life <= 0) sim.shockwaves.splice(i, 1);
  }

  // 2. Apply magnetic field forces from any charged stone onto all other active stones
  const accX = new Float64Array(stones.length);
  const accY = new Float64Array(stones.length);

  for (let i = 0; i < stones.length; i += 1) {
    const src = stones[i];
    if (!src.active || src.charge <= 0.02) continue;
    for (let j = 0; j < stones.length; j += 1) {
      if (i === j) continue;
      const dst = stones[j];
      if (!dst.active) continue;
      const f = computeMagneticForce(src, dst, coil, sim.time);
      if (f.strength > 0) {
        accX[j] += f.ax;
        accY[j] += f.ay;
        // Equal-and-opposite reaction on source stone (scaled for curling feel)
        accX[i] -= f.ax * PHYSICS.sourceRecoil;
        accY[i] -= f.ay * PHYSICS.sourceRecoil;

        if (f.strength > dst.lastMagStrength) {
          dst.lastMagMode = f.mode;
          dst.lastMagStrength = f.strength;
        }
        events.interactions.push({
          sourceId: src.id,
          targetId: dst.id,
          mode: f.mode,
          strength: f.strength,
          dist: f.dist,
        });
      }
    }
  }

  // 3. Integrate velocity, friction, curl, and position
  const frictionScale = 1 / (endIce.iceSpeed || 1);
  let anyMoving = false;

  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (!s.active) continue;

    // Apply magnetic acceleration
    s.vx += accX[i] * dt;
    s.vy += accY[i] * dt;

    let speed = Math.hypot(s.vx, s.vy);
    const isSwept = activeStone && s.id === activeStone.id && sweepInput && sweepInput.sweeping;
    const baseFric = (isSwept ? PHYSICS.sweepFriction : PHYSICS.baseFriction) * frictionScale;

    if (speed > 0.001) {
      // Subtle curling perpendicular to travel direction (stronger as stone slows)
      if (speed > PHYSICS.stopSpeed * 1.6) {
        const curlBase = (isSwept ? PHYSICS.sweepCurl : PHYSICS.baseCurl) * (endIce.curlScale || 1);
        const slowFactor = Math.min(1.5, 160 / Math.max(85, speed));
        const nx = s.vx / speed;
        const ny = s.vy / speed;
        // Perpendicular right vector (-ny, nx) scaled by curlDir
        const perpX = -ny * s.curlDir;
        const perpY = nx * s.curlDir;
        s.vx += perpX * curlBase * slowFactor * dt;
        s.vy += perpY * curlBase * slowFactor * dt;
      }

      // Ice friction deceleration
      speed = Math.hypot(s.vx, s.vy);
      const magPull = Math.hypot(accX[i], accY[i]);
      const extraStatic = speed < 18 && magPull < baseFric ? PHYSICS.staticFrictionBoost : 0;
      const decel = (baseFric + extraStatic) * dt;
      if (speed <= decel && magPull < baseFric) {
        s.vx = 0;
        s.vy = 0;
        speed = 0;
      } else if (speed > 0) {
        const nextSpeed = Math.max(0, speed - decel);
        const ratio = nextSpeed / speed;
        s.vx *= ratio;
        s.vy *= ratio;
        speed = nextSpeed;
      }
    }

    if (speed < PHYSICS.stopSpeed && Math.hypot(accX[i], accY[i]) < baseFric * 0.9) {
      s.vx = 0;
      s.vy = 0;
      speed = 0;
    }

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * (speed / 220) * dt;

    if (s.y <= SHEET.hogLineY) s.crossedHog = true;

    // Motion trail for moving stones
    if (speed > 26) {
      anyMoving = true;
      if (s.trail.length === 0 || Math.hypot(s.x - s.trail[s.trail.length - 1].x, s.y - s.trail[s.trail.length - 1].y) > 9) {
        s.trail.push({ x: s.x, y: s.y, life: 1.0, mode: s.lastMagMode });
        if (s.trail.length > 22) s.trail.shift();
      }
    } else if (speed > 0) {
      anyMoving = true;
    }

    for (let t = s.trail.length - 1; t >= 0; t -= 1) {
      s.trail[t].life -= dt * 1.1;
      if (s.trail[t].life <= 0) s.trail.splice(t, 1);
    }

    // Simplified sane out-of-bounds: past side boards or past back line removes stone
    if (
      s.x < SHEET.left + STONE_R * 0.4 ||
      s.x > SHEET.right - STONE_R * 0.4 ||
      s.y < SHEET.backLineY - STONE_R * 0.85 ||
      s.y > SHEET.bottomY + STONE_R
    ) {
      s.active = false;
      s.vx = 0;
      s.vy = 0;
    }
  }

  // 4. Elastic stone-stone collisions
  const minDist = STONE_R * 2;
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (!b.active) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.0001 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = -(1 + PHYSICS.restitution) * velAlongNormal * 0.5;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          events.collided = true;
          anyMoving = true;
        }
      }
    }
  }

  // 5. Check hog line once settled
  if (!anyMoving && activeStone) {
    if (!activeStone.crossedHog && activeStone.y > SHEET.hogLineY) {
      activeStone.active = false;
    }
  }

  sim.interactions = events.interactions;
  if (!anyMoving) events.settled = true;
  return events;
}

/**
 * Score an end by distance to the button.
 * Only active stones biting the 12-foot ring (dist <= r12 + STONE_R) can score.
 */
export function scoreHouse(stones, house = HOUSE) {
  const maxDist = house.r12 + STONE_R;
  const inHouse = [];
  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (!s.active) continue;
    const dist = Math.hypot(s.x - house.x, s.y - house.y);
    if (dist <= maxDist) {
      inHouse.push({ stone: s, team: s.team, dist });
    }
  }
  inHouse.sort((a, b) => a.dist - b.dist);

  if (inHouse.length === 0) {
    return {
      winner: null,
      points: 0,
      scoringStones: [],
      stopper: null,
      inHouse,
    };
  }

  const winner = inHouse[0].team;
  const scoringStones = [];
  let stopper = null;

  for (let i = 0; i < inHouse.length; i += 1) {
    if (inHouse[i].team === winner) {
      scoringStones.push(inHouse[i]);
    } else {
      stopper = inHouse[i];
      break;
    }
  }

  return {
    winner,
    points: scoringStones.length,
    scoringStones,
    stopper,
    inHouse,
  };
}
