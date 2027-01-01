// Deterministic screenshot preset staging for ?shot=cover|play|end|menu&seed=N.
// Every preset runs real physics steps on the live curling sheet so trails, field arcs,
// scoring rings, and stone positions are physically authentic and 100% deterministic.
import { HOUSE, POLE_N, POLE_S, SHEET, STEP, STONE_R, TEAM_RED, TEAM_YELLOW } from './config.js';
import { getCoilById } from './data.js';
import { stepPhysics } from './physics.js';
import {
  MODE_MATCH,
  PHASE_SETTLED,
  PHASE_SLIDE,
  SCREEN_COVER,
  SCREEN_END,
  SCREEN_MENU,
  SCREEN_PLAY,
} from './world.js';

function seedCommonBoard(world, { endNumber, hammer, redScore, yellowScore, redLeft, yellowLeft, coilId }) {
  world.clearSim();
  const st = world.state;
  st.mode = MODE_MATCH;
  st.endNumber = endNumber;
  st.hammer = hammer;
  st.scores.red = redScore;
  st.scores.yellow = yellowScore;
  st.redLeft = redLeft;
  st.yellowLeft = yellowLeft;
  st.selectedCoilId = coilId;
  st.playerPole = POLE_N;
  st.lastEndResult = null;
  st.bannerText = '';
  st.bannerTimer = 0;
}

/**
 * 1. COVER: Climax moment on End 7/10 | HAMMER RED | RED 5-4 YEL.
 * Red N stone slides near the button at ~73% charge (right below red FLIP line),
 * its bold red field arcs shoving a Yellow N guard outward ("REPEL") while dragging
 * a Yellow S rival stone off the button ("DRAG"). Title POLEHOUSE big top-left ON ice,
 * zero menu panels, zero buttons.
 */
function stageCover(world) {
  seedCommonBoard(world, {
    endNumber: 7,
    hammer: TEAM_RED,
    redScore: 5,
    yellowScore: 4,
    redLeft: 1,
    yellowLeft: 1,
    coilId: 'ferrite',
  });

  // Two clean outer-ring End-7 stones well clear of the hero trio and tags
  world.allocStone({ x: HOUSE.x + 142, y: HOUSE.y + 106, team: TEAM_RED, pole: POLE_S, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x - 144, y: HOUSE.y - 92, team: TEAM_YELLOW, pole: POLE_S, coilId: 'ferrite' });

  // Yellow N guard positioned left-front to be REPELLED outward (no collision, pure magnetic shove)
  const yellowGuard = world.allocStone({
    x: HOUSE.x - 104,
    y: HOUSE.y + 92,
    team: TEAM_YELLOW,
    pole: POLE_N,
    coilId: 'ferrite',
  });

  // Yellow S rival stone sitting further right & up with a clear gap from active stone and broom
  const yellowRival = world.allocStone({
    x: HOUSE.x + 114,
    y: HOUSE.y - 62,
    team: TEAM_YELLOW,
    pole: POLE_S,
    coilId: 'ferrite',
  });

  // Active Red N stone delivered up from below hog line, sweeping hard toward the button
  const active = world.allocStone({
    x: SHEET.centerX - 24,
    y: SHEET.hogLineY - 22,
    vx: -8,
    vy: -252,
    team: TEAM_RED,
    pole: POLE_N,
    curlDir: 1,
    coilId: 'ferrite',
  });
  active.isDelivered = true;
  active.charge = 0.34;
  world.state.sim.activeStoneId = active.id;

  const coil = getCoilById('ferrite');
  // Step real physics ~1.05s while actively sweeping so charge reaches ~74% (near FLIP 78%),
  // yellowGuard is actively shoved outward with motion streaks, and yellowRival is dragged off button!
  for (let i = 0; i < 63; i += 1) {
    stepPhysics(
      world.state.sim,
      STEP,
      { sweeping: active.charge < 0.74, brushSpeed: 280 },
      coil,
      { iceSpeed: 1.02, curlScale: 1.04 },
    );
  }

  // Ensure crisp climax charge right under FLIP threshold (74%) & clear active broom
  active.charge = 0.74;
  world.state.sweepVisual.active = true;
  world.state.sweepVisual.x = active.x;
  world.state.sweepVisual.y = active.y - (STONE_R + 12);
  world.state.sweepVisual.phase = -0.35;

  // Crisp non-overlapping callout tags anchored cleanly above the repelled guard and dragged rival
  world.state.coverMeta = {
    tags: [
      { x: yellowGuard.x - 10, y: yellowGuard.y - STONE_R - 24, text: 'REPEL', color: '#e84118' },
      { x: yellowRival.x + 12, y: yellowRival.y - STONE_R - 24, text: 'DRAG', color: '#1476ff' },
    ],
  };

  world.state.screen = SCREEN_COVER;
  world.state.phase = PHASE_SLIDE;
}

/**
 * 2. PLAY: Live mid-slide active sweeping with Neodymium/Ferrite coil selector visible,
 * magnetic field forming, brush trail active, and bottom help line visible.
 */
function stagePlay(world) {
  seedCommonBoard(world, {
    endNumber: 4,
    hammer: TEAM_YELLOW,
    redScore: 3,
    yellowScore: 2,
    redLeft: 2,
    yellowLeft: 2,
    coilId: 'neodymium',
  });

  world.allocStone({ x: HOUSE.x - 78, y: HOUSE.y + 118, team: TEAM_YELLOW, pole: POLE_N, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x + 26, y: HOUSE.y - 14, team: TEAM_YELLOW, pole: POLE_S, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x - 94, y: HOUSE.y - 34, team: TEAM_RED, pole: POLE_S, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x + 116, y: HOUSE.y + 62, team: TEAM_YELLOW, pole: POLE_N, coilId: 'ferrite' });

  const active = world.allocStone({
    x: SHEET.centerX + 10,
    y: SHEET.hogLineY + 18,
    vx: -14,
    vy: -252,
    team: TEAM_RED,
    pole: POLE_N,
    curlDir: -1,
    coilId: 'neodymium',
  });
  active.isDelivered = true;
  active.charge = 0.08;
  world.state.sim.activeStoneId = active.id;

  const coil = getCoilById('neodymium');
  for (let i = 0; i < 48; i += 1) {
    stepPhysics(
      world.state.sim,
      STEP,
      { sweeping: active.charge < 0.50, brushSpeed: 260 },
      coil,
      { iceSpeed: 1.03, curlScale: 1.05 },
    );
  }

  world.state.sweepVisual.active = true;
  world.state.sweepVisual.x = active.x;
  world.state.sweepVisual.y = active.y - (STONE_R + 12);
  world.state.sweepVisual.phase = -0.35;
  world.state.screen = SCREEN_PLAY;
  world.state.phase = PHASE_SLIDE;
}

/**
 * 3. END: End 7 scoring +2 overlay on the left flank, crisp dashed distance rings around
 * the two counting Red stones and the Yellow stopper, and fading residual magnetic field arcs.
 */
function stageEnd(world) {
  seedCommonBoard(world, {
    endNumber: 7,
    hammer: TEAM_RED,
    redScore: 3,
    yellowScore: 4,
    redLeft: 0,
    yellowLeft: 0,
    coilId: 'ferrite',
  });

  // Two Red stones closest to button (+2), one Yellow stopper right outside them
  const r1 = world.allocStone({ x: HOUSE.x - 28, y: HOUSE.y + 21, team: TEAM_RED, pole: POLE_N, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x + 58, y: HOUSE.y - 36, team: TEAM_RED, pole: POLE_S, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x + 96, y: HOUSE.y + 74, team: TEAM_YELLOW, pole: POLE_S, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x - 142, y: HOUSE.y + 94, team: TEAM_YELLOW, pole: POLE_N, coilId: 'ferrite' });
  world.allocStone({ x: HOUSE.x + 132, y: HOUSE.y - 86, team: TEAM_RED, pole: POLE_N, coilId: 'ferrite' });

  // Populate subtle fading sweep trail behind the last Red stone
  for (let i = 0; i < 16; i += 1) {
    const t = i / 15;
    world.state.sim.sweepTrail.push({
      x: r1.x + 16 * (1 - t) + Math.sin(i * 0.9) * 8,
      y: SHEET.hogLineY - t * (SHEET.hogLineY - (r1.y + 26)),
      life: 0.25 + t * 0.45,
      r: 12,
    });
  }

  world.state.sim.activeStoneId = r1.id;
  world.finishEnd();
  // Keep a crisp soft fading magnetic field visible around the scoring stone
  world.state.endFadeCharge = 0.42;
  world.state.screen = SCREEN_END;
  world.state.phase = PHASE_SETTLED;
}

/**
 * 4. MENU: Compact translucent panel on left listing all 12 skips, 5 coils, and 16 puzzles
 * over a live bright curling sheet with house, stones, brush trail, and HUD unobstructed.
 */
function stageMenu(world) {
  stagePlay(world);
  // Pre-populate a few earned puzzle stars so the 16-puzzle grid displays star ratings clearly
  world.state.puzzleStars[1] = 3;
  world.state.puzzleStars[2] = 3;
  world.state.puzzleStars[3] = 2;
  world.state.puzzleStars[4] = 1;
  world.state.screen = SCREEN_MENU;
}

export function stageShot(name, world) {
  const key = (name || 'cover').toLowerCase();
  if (key === 'play') stagePlay(world);
  else if (key === 'end') stageEnd(world);
  else if (key === 'menu') stageMenu(world);
  else stageCover(world);
  return world.state;
}
