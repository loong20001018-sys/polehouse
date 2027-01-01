// Rival skip AI: uses each skip's aimBias, chargeAggression, flipRisk, and preferred coil
// to choose delivery targets, pole polarity, velocity, and mid-slide sweep charging.
import { DELIVERY, HOUSE, PHYSICS, POLE_N, POLE_S, SHEET, TEAM_RED, TEAM_YELLOW } from './config.js';
import { getCoilById } from './data.js';
import { scoreHouse } from './physics.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function planAIShot(sim, skip, rand, stonesLeftYellow) {
  const houseScore = scoreHouse(sim.stones, HOUSE);
  const redInHouse = houseScore.inHouse.filter((h) => h.team === TEAM_RED);
  const yellowInHouse = houseScore.inHouse.filter((h) => h.team === TEAM_YELLOW);

  let targetX = HOUSE.x;
  let targetY = HOUSE.y;
  let desiredPole = rand() < 0.5 ? POLE_N : POLE_S;
  let mode = 'draw';
  let extraSpeed = 1.0;

  if (redInHouse.length > 0 && (houseScore.winner === TEAM_RED || stonesLeftYellow <= 2)) {
    // Target the closest Red stone to repel or drag it off the button
    const threat = redInHouse[0].stone;
    if (rand() < 0.55) {
      // Repel approach: match pole and slide just inside/beside it
      mode = 'repel';
      desiredPole = threat.pole;
      const side = threat.x < HOUSE.x ? 34 : -34;
      targetX = clamp(threat.x + side, SHEET.left + 80, SHEET.right - 80);
      targetY = clamp(threat.y + 18, HOUSE.y - 60, HOUSE.y + 90);
      extraSpeed = 1.12;
    } else {
      // Drag approach: opposite pole and slide past it toward edge
      mode = 'drag';
      desiredPole = -threat.pole;
      const pullSide = threat.x <= HOUSE.x ? -52 : 52;
      targetX = clamp(threat.x + pullSide, SHEET.left + 75, SHEET.right - 75);
      targetY = clamp(threat.y - 36, HOUSE.y - 110, HOUSE.y + 40);
      extraSpeed = 1.08;
    }
  } else if (yellowInHouse.length === 0 && stonesLeftYellow >= 3 && rand() < 0.35) {
    // Place a tactical guard in front of the house
    mode = 'guard';
    targetX = HOUSE.x + (rand() - 0.5) * 90;
    targetY = HOUSE.y + HOUSE.r12 + 34 + rand() * 35;
    desiredPole = rand() < 0.5 ? POLE_N : POLE_S;
  } else {
    // Precision draw toward the button
    mode = 'draw';
    targetX = HOUSE.x + (rand() - 0.5) * 56;
    targetY = HOUSE.y + (rand() - 0.5) * 44;
    desiredPole = rand() < 0.5 ? POLE_N : POLE_S;
  }

  // Apply skip's aimBias and skill jitter (higher tier = tighter accuracy)
  const skillJitter = Math.max(8, 34 - skip.tier * 6);
  const biasPx = skip.aimBias * 380;
  const aimX = clamp(targetX + biasPx + (rand() - 0.5) * skillJitter, SHEET.left + 64, SHEET.right - 64);
  const aimY = clamp(targetY + (rand() - 0.5) * skillJitter, HOUSE.y - 110, SHEET.hogLineY - 24);

  const curlDir = aimX >= SHEET.centerX ? -1 : 1;
  // Pre-compensate slightly for natural curling drift
  const dx = aimX - SHEET.centerX - curlDir * 14;
  const dy = aimY - SHEET.hackY;
  const dist = Math.hypot(dx, dy);

  // Estimate initial speed needed under base friction (reduced slightly when skip plans to sweep)
  const expectedFric = PHYSICS.baseFriction - skip.chargeAggression * 12;
  const speed = clamp(Math.sqrt(2 * expectedFric * dist) * extraSpeed, DELIVERY.minSpeed + 18, DELIVERY.maxSpeed - 20);

  const vx = (dx / dist) * speed;
  const vy = (dy / dist) * speed;

  const coil = getCoilById(skip.coilId);
  const willRiskFlip = coil.canFlip && rand() < skip.flipRisk;
  const targetCharge = willRiskFlip
    ? Math.min(coil.maxCharge, coil.flipThreshold + 0.08)
    : Math.min(coil.maxCharge, Math.min(coil.flipThreshold - 0.06, 0.28 + skip.chargeAggression * 0.56));

  return {
    mode,
    pole: desiredPole,
    curlDir,
    coilId: skip.coilId,
    vx,
    vy,
    targetCharge,
    willRiskFlip,
    sweepStartY: SHEET.hogLineY + 20,
  };
}

export function computeAISweep(sim, plan, coil) {
  const active = sim.stones.find((s) => s.id === sim.activeStoneId && s.active);
  if (!active || !plan) return { sweeping: false, brushSpeed: 0 };

  const speed = Math.hypot(active.vx, active.vy);
  if (speed < PHYSICS.stopSpeed * 2) return { sweeping: false, brushSpeed: 0 };
  if (active.y > plan.sweepStartY) return { sweeping: false, brushSpeed: 0 };

  // Check if any other stone is nearby or if stone still needs carry to reach the house
  let nearOther = false;
  for (let i = 0; i < sim.stones.length; i += 1) {
    const o = sim.stones[i];
    if (!o.active || o.id === active.id) continue;
    if (Math.hypot(o.x - active.x, o.y - active.y) < coil.range * 1.05) {
      nearOther = true;
      break;
    }
  }

  const shouldCharge = (nearOther || plan.mode !== 'guard') && active.charge < plan.targetCharge;
  if (!plan.willRiskFlip && coil.canFlip && active.charge >= coil.flipThreshold - 0.04) {
    return { sweeping: false, brushSpeed: 0 };
  }

  return {
    sweeping: shouldCharge,
    brushSpeed: shouldCharge ? 240 : 0,
  };
}
