// Node verification suite for POLEHOUSE (Node 22+, stdlib + game ES modules only).
// Verifies: physics step, repel direction, attract direction, pole flip reversal,
// Latch no-flip, collisions, distance scoring, data counts (10/12/5/16), AI skips,
// deterministic shot presets, ban-word hygiene, and zero Chinese characters.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOUSE, POLE_N, POLE_S, SHEET, STEP, STONE_R, TEAM_RED, TEAM_YELLOW } from '../game/src/config.js';
import {
  END_CONFIGS,
  ENDS_TOTAL,
  MAGNET_PUZZLES,
  POLE_COILS,
  RIVAL_SKIPS,
  getCoilById,
} from '../game/src/data.js';
import { computeMagneticForce, createStone, scoreHouse, stepPhysics } from '../game/src/physics.js';
import { createRandom } from '../game/src/random.js';
import { createWorld, SCREEN_COVER, SCREEN_END, SCREEN_MENU, SCREEN_PLAY } from '../game/src/world.js';
import { planAIShot } from '../game/src/ai.js';
import { stageShot } from '../game/src/shots.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

// 1. Data counts match title exact numbers: 10 ends, 12 rival skips, 5 pole coils, 16 magnet puzzles
check('Data counts match title exactly (10 ends, 12 skips, 5 coils, 16 puzzles)', () => {
  assert.equal(ENDS_TOTAL, 10);
  assert.equal(END_CONFIGS.length, 10);
  assert.equal(RIVAL_SKIPS.length, 12);
  assert.equal(POLE_COILS.length, 5);
  assert.equal(MAGNET_PUZZLES.length, 16);

  const coilNames = POLE_COILS.map((c) => c.name);
  assert.deepEqual(coilNames, ['Ferrite', 'Neodymium', 'Dipole', 'Latch', 'Pulse']);

  const coilIds = new Set(POLE_COILS.map((c) => c.id));
  for (const skip of RIVAL_SKIPS) {
    assert.ok(skip.name && skip.name.length > 2, 'skip name present');
    assert.ok(typeof skip.aimBias === 'number', 'skip aimBias numeric');
    assert.ok(typeof skip.chargeAggression === 'number', 'skip chargeAggression numeric');
    assert.ok(typeof skip.flipRisk === 'number', 'skip flipRisk numeric');
    assert.ok(coilIds.has(skip.coilId), `skip ${skip.name} references valid coil ${skip.coilId}`);
  }
  for (const pz of MAGNET_PUZZLES) {
    assert.ok(pz.stones.length >= 2, `puzzle ${pz.id} has stones`);
    assert.ok(coilIds.has(pz.suggestedCoil), `puzzle ${pz.id} references valid coil`);
  }
});

// 2. Physics step: stone advances, decelerates via friction, curls laterally, and holds charge on release
check('Physics step advances stone with friction, curl, and release-to-hold charge', () => {
  const coil = getCoilById('ferrite');
  const s = createStone({
    id: 1,
    x: SHEET.centerX,
    y: SHEET.hackY,
    vx: 0,
    vy: -240,
    team: TEAM_RED,
    pole: POLE_N,
    curlDir: 1,
    coilId: 'ferrite',
  });
  const sim = { time: 0, stones: [s], activeStoneId: 1, sweepTrail: [], shockwaves: [], interactions: [] };

  // Sweep for 0.5s
  for (let i = 0; i < 30; i += 1) {
    stepPhysics(sim, STEP, { sweeping: true, brushSpeed: 200 }, coil);
  }
  const chargeAfterSweep = s.charge;
  assert.ok(s.y < SHEET.hackY - 90, 'stone moved up the sheet');
  assert.ok(s.x > SHEET.centerX + 0.5, 'stone curled right with positive curlDir');
  assert.ok(Math.hypot(s.vx, s.vy) < 240, 'friction slowed stone');
  assert.ok(chargeAfterSweep > 0.15, 'sweeping charged magnetic field');

  // Release sweep for 0.4s -> charge holds steady while stone is still moving
  for (let i = 0; i < 24; i += 1) {
    stepPhysics(sim, STEP, { sweeping: false, brushSpeed: 0 }, coil);
  }
  assert.ok(Math.abs(s.charge - chargeAfterSweep) < 1e-6, 'releasing sweep holds charge while sliding');
});

// 3. Magnetic REPEL direction (same pole pushes target away)
check('Same-pole charged stone repels target outward', () => {
  const coil = getCoilById('ferrite');
  const src = createStone({ id: 1, x: 640, y: 340, vx: 0, vy: -120, team: TEAM_RED, pole: POLE_N });
  src.charge = 0.7;
  const tgt = createStone({ id: 2, x: 540, y: 340, vx: 0, vy: 0, team: TEAM_YELLOW, pole: POLE_N });

  const f = computeMagneticForce(src, tgt, coil, 0);
  assert.equal(f.mode, 'repel');
  assert.ok(f.ax < -80, `expected leftward repel accel, got ${f.ax}`);

  const sim = { time: 0, stones: [src, tgt], activeStoneId: 1, sweepTrail: [], shockwaves: [], interactions: [] };
  const startX = tgt.x;
  for (let i = 0; i < 20; i += 1) {
    stepPhysics(sim, STEP, { sweeping: false, brushSpeed: 0 }, coil);
  }
  assert.ok(tgt.x < startX - 4, `repelled target should move left away from source (${tgt.x} vs ${startX})`);
});

// 4. Magnetic ATTRACT direction (opposite pole pulls target toward source)
check('Opposite-pole charged stone attracts target inward', () => {
  const coil = getCoilById('ferrite');
  const src = createStone({ id: 1, x: 640, y: 340, vx: 0, vy: -120, team: TEAM_RED, pole: POLE_N });
  src.charge = 0.7;
  const tgt = createStone({ id: 2, x: 740, y: 340, vx: 0, vy: 0, team: TEAM_YELLOW, pole: POLE_S });

  const f = computeMagneticForce(src, tgt, coil, 0);
  assert.equal(f.mode, 'attract');
  assert.ok(f.ax < -80, `expected leftward attract accel toward source, got ${f.ax}`);

  const sim = { time: 0, stones: [src, tgt], activeStoneId: 1, sweepTrail: [], shockwaves: [], interactions: [] };
  const startX = tgt.x;
  for (let i = 0; i < 20; i += 1) {
    stepPhysics(sim, STEP, { sweeping: false, brushSpeed: 0 }, coil);
  }
  assert.ok(tgt.x < startX - 4, `attracted target should move left toward source (${tgt.x} vs ${startX})`);
});

// 5. Pole FLIP reverses magnetic force sign; Latch coil never flips
check('Overcharging past FLIP reverses pole and force direction; Latch coil never flips', () => {
  const neo = getCoilById('neodymium');
  const src = createStone({ id: 1, x: 640, y: 420, vx: 0, vy: -180, team: TEAM_RED, pole: POLE_N, coilId: 'neodymium' });
  src.charge = 0.55;
  const tgt = createStone({ id: 2, x: 740, y: 420, vx: 0, vy: 0, team: TEAM_YELLOW, pole: POLE_S });

  const before = computeMagneticForce(src, tgt, neo, 0);
  assert.equal(before.mode, 'attract');
  assert.ok(before.ax < 0, 'before flip: N attracts S (negative ax)');

  const sim = { time: 0, stones: [src, tgt], activeStoneId: 1, sweepTrail: [], shockwaves: [], interactions: [] };
  let didFlip = false;
  for (let i = 0; i < 30; i += 1) {
    const ev = stepPhysics(sim, STEP, { sweeping: true, brushSpeed: 280 }, neo);
    if (ev.flipped) didFlip = true;
  }
  assert.ok(didFlip, 'Neodymium should flip pole when swept past threshold');
  assert.equal(src.pole, POLE_S, 'pole flipped from N to S');

  // Re-evaluate force on an S stone at right (+x) after flip
  const probe = createStone({ id: 3, x: src.x + 100, y: src.y, team: TEAM_YELLOW, pole: POLE_S });
  const after = computeMagneticForce(src, probe, neo, sim.time);
  assert.equal(after.mode, 'repel');
  assert.ok(after.ax > 0, 'after flip: S now repels S (positive ax, opposite sign!)');

  // Verify Latch coil never flips even with heavy sweeping
  const latch = getCoilById('latch');
  const ls = createStone({ id: 10, x: 640, y: 500, vx: 0, vy: -220, team: TEAM_RED, pole: POLE_N, coilId: 'latch' });
  const lsim = { time: 0, stones: [ls], activeStoneId: 10, sweepTrail: [], shockwaves: [], interactions: [] };
  for (let i = 0; i < 240; i += 1) {
    const ev = stepPhysics(lsim, STEP, { sweeping: true, brushSpeed: 400 }, latch);
    assert.equal(ev.flipped, false, 'Latch coil must never flip');
  }
  assert.equal(ls.pole, POLE_N, 'Latch coil retains original pole');
  assert.ok(ls.charge <= latch.maxCharge + 1e-6, 'Latch coil respects maxCharge cap');
});

// 6. Stone-stone collision transfers momentum
check('Stone-stone collision resolves overlap and transfers velocity', () => {
  assert.equal(STONE_R, 31, 'STONE_R updated to 31');
  const coil = getCoilById('ferrite');
  const a = createStone({ id: 1, x: 640, y: 360, vx: 0, vy: -200, team: TEAM_RED, pole: POLE_N });
  const b = createStone({ id: 2, x: 640, y: 290, vx: 0, vy: 0, team: TEAM_YELLOW, pole: POLE_S });
  const sim = { time: 0, stones: [a, b], activeStoneId: 1, sweepTrail: [], shockwaves: [], interactions: [] };
  let hit = false;
  for (let i = 0; i < 15; i += 1) {
    const ev = stepPhysics(sim, STEP, { sweeping: false, brushSpeed: 0 }, coil);
    if (ev.collided) hit = true;
  }
  assert.ok(hit, 'stones collided');
  assert.ok(b.vy < -100, `stationary stone gained upward velocity (${b.vy})`);
});

// 7. End scoring by distance to button + hammer transfer
check('End scoring counts closest stones inside house and updates hammer properly', () => {
  const stones = [
    createStone({ id: 1, x: HOUSE.x + 15, y: HOUSE.y, team: TEAM_RED, pole: POLE_N }),
    createStone({ id: 2, x: HOUSE.x - 45, y: HOUSE.y + 10, team: TEAM_RED, pole: POLE_S }),
    createStone({ id: 3, x: HOUSE.x + 80, y: HOUSE.y, team: TEAM_YELLOW, pole: POLE_S }),
    createStone({ id: 4, x: HOUSE.x + 120, y: HOUSE.y, team: TEAM_RED, pole: POLE_N }),
    // Outside 12-foot house (should not score)
    createStone({ id: 5, x: HOUSE.x, y: HOUSE.y + HOUSE.r12 + 80, team: TEAM_YELLOW, pole: POLE_N }),
  ];
  const res = scoreHouse(stones, HOUSE);
  assert.equal(res.winner, TEAM_RED);
  assert.equal(res.points, 2, 'two Red stones closer than closest Yellow stone');
  assert.equal(res.stopper.stone.id, 3);

  // Blank end check
  const blank = scoreHouse([createStone({ id: 9, x: HOUSE.x, y: HOUSE.y + 260, team: TEAM_RED, pole: POLE_N })], HOUSE);
  assert.equal(blank.winner, null);
  assert.equal(blank.points, 0);
});

// 8. All 12 rival skips plan valid shots & all 16 puzzles initialize cleanly
check('All 12 rival skips plan valid AI shots and all 16 puzzles load cleanly', () => {
  const rand = createRandom(42);
  const world = createWorld(rand, null);
  for (const skip of RIVAL_SKIPS) {
    const plan = planAIShot(world.state.sim, skip, rand, 3);
    assert.ok(Number.isFinite(plan.vx) && Number.isFinite(plan.vy) && plan.vy < -80, `skip ${skip.name} produces valid upward velocity`);
    assert.ok(plan.pole === POLE_N || plan.pole === POLE_S);
  }
  for (const pz of MAGNET_PUZZLES) {
    world.startPuzzle(pz.id);
    assert.equal(world.state.sim.stones.length, pz.stones.length, `puzzle ${pz.id} stone count matches`);
    for (let i = 0; i < pz.stones.length; i += 1) {
      for (let j = i + 1; j < pz.stones.length; j += 1) {
        const d = Math.hypot(pz.stones[i].x - pz.stones[j].x, pz.stones[i].y - pz.stones[j].y);
        assert.ok(d >= STONE_R * 2, `puzzle ${pz.id} stones ${i}&${j} must not overlap (${d.toFixed(1)} < ${STONE_R * 2})`);
      }
    }
  }
});

// 9. Shot presets (cover, play, end, menu) stage deterministically and match expected screens
check('Shot presets cover/play/end/menu stage deterministically and distinctly', () => {
  const expectedScreens = {
    cover: SCREEN_COVER,
    play: SCREEN_PLAY,
    end: SCREEN_END,
    menu: SCREEN_MENU,
  };
  for (const [name, expectedScreen] of Object.entries(expectedScreens)) {
    const w1 = createWorld(createRandom(1), null);
    const w2 = createWorld(createRandom(1), null);
    stageShot(name, w1);
    stageShot(name, w2);
    assert.equal(w1.state.screen, expectedScreen, `shot=${name} screen matches`);
    assert.equal(w1.state.sim.stones.length, w2.state.sim.stones.length, `shot=${name} stone count deterministic`);
    for (let i = 0; i < w1.state.sim.stones.length; i += 1) {
      assert.equal(w1.state.sim.stones[i].x, w2.state.sim.stones[i].x, `shot=${name} stone ${i} x deterministic`);
      assert.equal(w1.state.sim.stones[i].y, w2.state.sim.stones[i].y, `shot=${name} stone ${i} y deterministic`);
    }
    assert.ok(w1.state.sim.sweepTrail.length > 0, `shot=${name} includes brush sweep trail`);
  }

  // Specific climax checks on cover and +2 check on end
  const coverW = createWorld(createRandom(1), null);
  stageShot('cover', coverW);
  assert.equal(coverW.state.endNumber, 7);
  assert.equal(coverW.state.scores.red, 5);
  assert.equal(coverW.state.scores.yellow, 4);
  assert.equal(coverW.state.hammer, TEAM_RED);
  assert.ok(coverW.state.coverMeta.tags.some((t) => t.text === 'REPEL'));
  assert.ok(coverW.state.coverMeta.tags.some((t) => t.text === 'DRAG'));
  const coverActive = coverW.state.sim.stones.find((s) => s.id === coverW.state.sim.activeStoneId);
  const coverSpd = Math.hypot(coverActive.vx, coverActive.vy);
  const broomX = coverActive.x + (coverActive.vx / coverSpd) * (STONE_R + 11);
  const broomY = coverActive.y + (coverActive.vy / coverSpd) * (STONE_R + 11);
  for (const st of coverW.state.sim.stones) {
    if (st.id === coverActive.id) continue;
    assert.ok(Math.hypot(broomX - st.x, broomY - st.y) > STONE_R + 24, `cover broom clear of stone ${st.id}`);
  }

  const endW = createWorld(createRandom(1), null);
  stageShot('end', endW);
  assert.equal(endW.state.lastEndResult.winner, TEAM_RED);
  assert.equal(endW.state.lastEndResult.points, 2);
  assert.ok(endW.state.endFadeCharge > 0.2, 'end screen retains fading charge for gauge & field parity');
});

// 10. Zero Chinese characters and zero banned words across all authored files
check('Zero Chinese characters and zero banned words across game/, tools/, README.md, shots.json', () => {
  const banned = [
    'fa' + 'ult',
    'cr' + 'ack',
    'me' + 'lt',
    'th' + 'aw',
    'gl' + 'aze',
    'au' + 'rora',
    'cl' + 'ub',
    'lan' + 'tern',
    'champ' + 'ionship',
    'te' + 'ther',
    'sl' + 'ing',
  ];
  const cjkRegex = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const targets = [join(root, 'README.md'), join(root, 'shots.json')];

  function collectDir(dir) {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) collectDir(full);
      else if (/\.(js|mjs|html|json|md|css)$/i.test(entry)) targets.push(full);
    }
  }
  collectDir(join(root, 'game'));
  collectDir(join(root, 'tools'));

  for (const file of targets) {
    const content = readFileSync(file, 'utf8');
    assert.ok(!cjkRegex.test(content), `Chinese characters found in ${file}`);
    for (const word of banned) {
      const rx = new RegExp(`\\b${word}[a-z]*\\b`, 'i');
      assert.ok(!rx.test(content), `Banned word "${word}" found in ${file}`);
    }
  }
});

console.log(`\nALL ${passed} CHECKS PASSED.`);
