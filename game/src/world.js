// Complete game state machine for POLEHOUSE:
// 10-End Match mode (with hammer tracking & 12 selectable rival skips)
// + 16 Magnet Puzzles (single-shot tactical goals, 1-3 stars)
// + 5 Pole Coils selectable anytime.
import {
  DELIVERY,
  HOUSE,
  POLE_N,
  POLE_S,
  SHEET,
  STONES_PER_TEAM,
  STORAGE_KEY,
  TEAM_RED,
  TEAM_YELLOW,
} from './config.js';
import {
  ENDS_TOTAL,
  MAGNET_PUZZLES,
  POLE_COILS,
  RIVAL_SKIPS,
  getCoilById,
  getEndConfig,
  getSkipById,
} from './data.js';
import { createStone, scoreHouse, stepPhysics } from './physics.js';
import { computeAISweep, planAIShot } from './ai.js';

export const SCREEN_COVER = 'cover';
export const SCREEN_PLAY = 'play';
export const SCREEN_END = 'end';
export const SCREEN_GAMEOVER = 'gameover';
export const SCREEN_MENU = 'menu';

export const MODE_MATCH = 'match';
export const MODE_PUZZLE = 'puzzle';

export const PHASE_AIM = 'aim';
export const PHASE_SLIDE = 'slide';
export const PHASE_AI_THINK = 'ai_think';
export const PHASE_AI_SLIDE = 'ai_slide';
export const PHASE_SETTLED = 'settled';

function loadProgress() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { puzzleStars: {}, bestDiff: 0 };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { puzzleStars: {}, bestDiff: 0 };
    const parsed = JSON.parse(raw);
    return {
      puzzleStars: parsed && typeof parsed.puzzleStars === 'object' ? parsed.puzzleStars : {},
      bestDiff: typeof parsed?.bestDiff === 'number' ? parsed.bestDiff : 0,
    };
  } catch {
    return { puzzleStars: {}, bestDiff: 0 };
  }
}

function saveProgress(progress) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage failures in restricted environments.
  }
}

export function evaluatePuzzleGoal(puzzle, sim, activeStone) {
  const score = scoreHouse(sim.stones, HOUSE);
  const redStones = score.inHouse.filter((h) => h.team === TEAM_RED);
  const yellowStones = score.inHouse.filter((h) => h.team === TEAM_YELLOW);
  const closestRed = redStones.length > 0 ? redStones[0].dist : Infinity;

  let passed = false;
  let reason = '';

  if (puzzle.goalType === 'red_scores') {
    passed = score.winner === TEAM_RED && score.points >= puzzle.minScore;
    reason = passed
      ? `Red scores +${score.points}!`
      : `Need Red to score at least +${puzzle.minScore} (got ${score.winner === TEAM_RED ? '+' + score.points : '0'}).`;
  } else if (puzzle.goalType === 'flip_and_score') {
    const flipped = Boolean(activeStone && activeStone.flipped);
    passed = flipped && score.winner === TEAM_RED && score.points >= puzzle.minScore;
    if (!flipped) reason = 'Must overcharge past FLIP during the slide!';
    else if (score.winner !== TEAM_RED) reason = 'Flipped pole, but Red did not claim shot rock.';
    else reason = `Flip save complete! Red +${score.points}.`;
  } else if (puzzle.goalType === 'clear_yellow') {
    passed = yellowStones.length === 0 && redStones.length >= 1;
    reason = passed
      ? `House swept clear of Yellow! Red +${score.points}.`
      : `Yellow still has ${yellowStones.length} stone(s) in the house.`;
  } else if (puzzle.goalType === 'button_hold') {
    passed = score.winner === TEAM_RED && closestRed <= HOUSE.r4;
    reason = passed
      ? 'Button claimed inside the 4-foot!'
      : 'Red must hold shot rock inside the red 4-foot ring.';
  }

  let stars = 0;
  if (passed) {
    stars = 1;
    if (closestRed <= HOUSE.r8 || score.points > puzzle.minScore) stars = 2;
    if (closestRed <= HOUSE.r4 || score.points >= puzzle.minScore + 1) stars = 3;
  }

  return { passed, stars, reason, score };
}

export function createWorld(rand, audio = null) {
  const progress = loadProgress();
  let nextStoneId = 1;

  const state = {
    mode: MODE_MATCH,
    screen: SCREEN_PLAY,
    prevScreen: SCREEN_PLAY,
    phase: PHASE_AIM,

    // Match state
    endNumber: 1,
    endsTotal: ENDS_TOTAL,
    hammer: TEAM_RED,
    scores: { red: 0, yellow: 0 },
    redLeft: STONES_PER_TEAM,
    yellowLeft: STONES_PER_TEAM,
    turnTeam: TEAM_YELLOW,
    endHistory: [],

    // Selections
    selectedSkipId: RIVAL_SKIPS[0].id,
    selectedCoilId: POLE_COILS[0].id,
    selectedPuzzleId: MAGNET_PUZZLES[0].id,
    playerPole: POLE_N,
    playerCurl: 1,

    // Puzzle state
    puzzleStars: progress.puzzleStars,
    bestDiff: progress.bestDiff,
    puzzleShotUsed: false,

    // Physics simulation state
    sim: {
      time: 0,
      stones: [],
      activeStoneId: null,
      sweepTrail: [],
      shockwaves: [],
      interactions: [],
    },

    // Active drag aim preview
    aim: {
      dragging: false,
      startX: SHEET.centerX,
      startY: SHEET.hackY,
      curX: SHEET.centerX,
      curY: SHEET.hackY - 110,
      vx: 0,
      vy: -250,
      power: 0.45,
      valid: false,
    },

    // Active sweep visual state
    sweepVisual: {
      active: false,
      x: SHEET.centerX,
      y: SHEET.hackY - 40,
      phase: 0,
    },

    // AI state
    aiTimer: 0,
    aiPlan: null,

    // Overlays & callouts
    lastEndResult: null,
    bannerText: '',
    bannerTimer: 0,
    coverMeta: null, // Optional staging callouts for ?shot=cover
    endFadeCharge: 0, // Subtle fading field arc alpha on end screen
  };

  function allocStone(opts) {
    const s = createStone({ id: nextStoneId++, ...opts });
    state.sim.stones.push(s);
    return s;
  }

  function clearSim() {
    state.sim.stones = [];
    state.sim.activeStoneId = null;
    state.sim.sweepTrail = [];
    state.sim.shockwaves = [];
    state.sim.interactions = [];
    state.sweepVisual.active = false;
    state.coverMeta = null;
    state.endFadeCharge = 0;
  }

  function setBanner(text, duration = 2.2) {
    state.bannerText = text;
    state.bannerTimer = duration;
  }

  function setupNextTurn() {
    state.aim.dragging = false;
    state.aim.valid = false;
    state.sweepVisual.active = false;
    state.aiPlan = null;

    if (state.mode === MODE_PUZZLE) {
      if (state.puzzleShotUsed) {
        finishPuzzleAttempt();
        return;
      }
      state.turnTeam = TEAM_RED;
      state.phase = PHASE_AIM;
      return;
    }

    // Match mode: check if both teams are out of stones
    if (state.redLeft <= 0 && state.yellowLeft <= 0) {
      finishEnd();
      return;
    }

    // Determine next team: alternate, with hammer team throwing last
    if (state.redLeft > state.yellowLeft) {
      state.turnTeam = TEAM_RED;
    } else if (state.yellowLeft > state.redLeft) {
      state.turnTeam = TEAM_YELLOW;
    } else {
      // Equal stones left -> non-hammer throws first
      state.turnTeam = state.hammer === TEAM_RED ? TEAM_YELLOW : TEAM_RED;
    }

    if (state.turnTeam === TEAM_RED) {
      state.phase = PHASE_AIM;
    } else {
      state.phase = PHASE_AI_THINK;
      state.aiTimer = 0.72;
    }
  }

  function startEnd(endNum, hammerTeam) {
    clearSim();
    state.endNumber = endNum;
    state.hammer = hammerTeam;
    state.redLeft = STONES_PER_TEAM;
    state.yellowLeft = STONES_PER_TEAM;
    state.lastEndResult = null;
    state.screen = SCREEN_PLAY;
    setupNextTurn();
  }

  function startMatch(skipId = state.selectedSkipId) {
    state.mode = MODE_MATCH;
    state.selectedSkipId = getSkipById(skipId).id;
    state.scores = { red: 0, yellow: 0 };
    state.endHistory = [];
    state.playerPole = POLE_N;
    state.playerCurl = 1;
    // Player begins with Hammer in End 1 (Yellow leads off, or let Red lead End 1 for immediate action!)
    // Giving Yellow hammer in End 1 means Red (the player) throws the very first stone immediately on click/drag!
    startEnd(1, TEAM_YELLOW);
    setBanner(`End 1/${ENDS_TOTAL} · vs ${getSkipById(state.selectedSkipId).name}`, 2.4);
  }

  function startPuzzle(puzzleId = state.selectedPuzzleId) {
    const puzzle = MAGNET_PUZZLES.find((p) => p.id === puzzleId) || MAGNET_PUZZLES[0];
    state.mode = MODE_PUZZLE;
    state.selectedPuzzleId = puzzle.id;
    state.selectedCoilId = puzzle.suggestedCoil;
    state.playerPole = puzzle.startPole;
    state.playerCurl = 1;
    state.puzzleShotUsed = false;
    state.lastEndResult = null;
    state.screen = SCREEN_PLAY;
    clearSim();

    for (let i = 0; i < puzzle.stones.length; i += 1) {
      const ps = puzzle.stones[i];
      allocStone({
        x: ps.x,
        y: ps.y,
        team: ps.team,
        pole: ps.pole,
        curlDir: 1,
        coilId: puzzle.suggestedCoil,
      });
    }
    state.turnTeam = TEAM_RED;
    state.phase = PHASE_AIM;
    setBanner(`Puzzle ${puzzle.id}/16: ${puzzle.name}`, 2.6);
  }

  function deliverStone(team, vx, vy, pole, curlDir, coilId) {
    const stone = allocStone({
      x: SHEET.centerX,
      y: SHEET.hackY,
      vx,
      vy,
      team,
      pole,
      curlDir,
      coilId,
    });
    stone.isDelivered = true;
    stone.crossedHog = false;
    state.sim.activeStoneId = stone.id;
    if (team === TEAM_RED) {
      if (state.mode === MODE_MATCH) state.redLeft = Math.max(0, state.redLeft - 1);
      else state.puzzleShotUsed = true;
      state.phase = PHASE_SLIDE;
    } else {
      state.yellowLeft = Math.max(0, state.yellowLeft - 1);
      state.phase = PHASE_AI_SLIDE;
    }
    if (audio) audio.playLaunch();
    return stone;
  }

  function finishEnd() {
    const result = scoreHouse(state.sim.stones, HOUSE);
    let nextHammer = state.hammer;
    if (result.winner === TEAM_RED) {
      state.scores.red += result.points;
      nextHammer = TEAM_YELLOW;
      if (audio) audio.playScore(true);
    } else if (result.winner === TEAM_YELLOW) {
      state.scores.yellow += result.points;
      nextHammer = TEAM_RED;
      if (audio) audio.playScore(false);
    }

    state.endHistory.push({
      end: state.endNumber,
      winner: result.winner,
      points: result.points,
    });

    state.lastEndResult = {
      ...result,
      nextHammer,
      isMatchOver: state.endNumber >= ENDS_TOTAL,
    };
    state.endFadeCharge = 0.34;
    state.phase = PHASE_SETTLED;

    if (state.endNumber >= ENDS_TOTAL) {
      const diff = state.scores.red - state.scores.yellow;
      if (diff > state.bestDiff) {
        state.bestDiff = diff;
        saveProgress({ puzzleStars: state.puzzleStars, bestDiff: state.bestDiff });
      }
      state.screen = SCREEN_GAMEOVER;
    } else {
      state.screen = SCREEN_END;
    }
  }

  function finishPuzzleAttempt() {
    const puzzle = MAGNET_PUZZLES.find((p) => p.id === state.selectedPuzzleId) || MAGNET_PUZZLES[0];
    const activeStone = state.sim.stones.find((s) => s.id === state.sim.activeStoneId) || null;
    const evalRes = evaluatePuzzleGoal(puzzle, state.sim, activeStone);

    if (evalRes.passed) {
      const prev = state.puzzleStars[puzzle.id] || 0;
      if (evalRes.stars > prev) {
        state.puzzleStars[puzzle.id] = evalRes.stars;
        saveProgress({ puzzleStars: state.puzzleStars, bestDiff: state.bestDiff });
      }
      if (audio) audio.playScore(true);
    } else if (audio) {
      audio.playScore(false);
    }

    state.lastEndResult = {
      ...evalRes.score,
      puzzleId: puzzle.id,
      puzzleName: puzzle.name,
      puzzlePassed: evalRes.passed,
      puzzleStars: evalRes.stars,
      puzzleReason: evalRes.reason,
    };
    state.endFadeCharge = 0.3;
    state.phase = PHASE_SETTLED;
    state.screen = SCREEN_END;
  }

  function nextAction() {
    if (state.screen === SCREEN_COVER) {
      startMatch(state.selectedSkipId);
      return;
    }
    if (state.screen === SCREEN_MENU) {
      state.screen = state.prevScreen === SCREEN_MENU ? SCREEN_PLAY : state.prevScreen;
      return;
    }
    if (state.screen === SCREEN_GAMEOVER) {
      startMatch(state.selectedSkipId);
      return;
    }
    if (state.screen === SCREEN_END) {
      if (state.mode === MODE_PUZZLE) {
        if (state.lastEndResult && state.lastEndResult.puzzlePassed) {
          const nextId = state.selectedPuzzleId < MAGNET_PUZZLES.length ? state.selectedPuzzleId + 1 : 1;
          startPuzzle(nextId);
        } else {
          startPuzzle(state.selectedPuzzleId);
        }
      } else {
        const nextHammer = state.lastEndResult ? state.lastEndResult.nextHammer : state.hammer;
        startEnd(state.endNumber + 1, nextHammer);
      }
    }
  }

  function restartAction() {
    if (state.mode === MODE_PUZZLE) {
      startPuzzle(state.selectedPuzzleId);
    } else {
      startMatch(state.selectedSkipId);
    }
  }

  function toggleMenu() {
    if (state.screen === SCREEN_MENU) {
      state.screen = state.prevScreen === SCREEN_MENU ? SCREEN_PLAY : state.prevScreen;
    } else {
      state.prevScreen = state.screen === SCREEN_COVER ? SCREEN_PLAY : state.screen;
      state.screen = SCREEN_MENU;
    }
    if (audio) audio.playClick();
  }

  function selectCoilByIndex(index) {
    if (index < 0 || index >= POLE_COILS.length) return;
    state.selectedCoilId = POLE_COILS[index].id;
    const active = state.sim.stones.find((s) => s.id === state.sim.activeStoneId && s.active);
    if (active && active.team === TEAM_RED && state.phase === PHASE_AIM) {
      active.coilId = state.selectedCoilId;
    }
    setBanner(`Coil: ${POLE_COILS[index].name} (${POLE_COILS[index].shortTag})`, 1.6);
    if (audio) audio.playClick();
  }

  function selectCoilById(id) {
    const idx = POLE_COILS.findIndex((c) => c.id === id);
    if (idx >= 0) selectCoilByIndex(idx);
  }

  function togglePole() {
    if (state.phase !== PHASE_AIM && state.screen !== SCREEN_MENU) return;
    state.playerPole = state.playerPole === POLE_N ? POLE_S : POLE_N;
    setBanner(`Stone Pole: ${state.playerPole === POLE_N ? 'NORTH (N · Red)' : 'SOUTH (S · Blue)'}`, 1.4);
    if (audio) audio.playClick();
  }

  function toggleCurl() {
    state.playerCurl = -state.playerCurl;
    setBanner(`Turn: ${state.playerCurl > 0 ? 'In-Turn (Right Curl)' : 'Out-Turn (Left Curl)'}`, 1.3);
    if (audio) audio.playClick();
  }

  function updateAimDrag(pointerX, pointerY, isDragging) {
    if (state.screen !== SCREEN_PLAY || state.phase !== PHASE_AIM) {
      state.aim.dragging = false;
      return;
    }
    state.aim.dragging = isDragging;
    state.aim.curX = pointerX;
    state.aim.curY = pointerY;

    // Support both intuitive drag-toward-house (dy < 0) AND pull-back behind hack (dy > 0)
    const rawDx = pointerX - SHEET.centerX;
    const rawDy = pointerY - SHEET.hackY;
    let aimDx = rawDx;
    let aimDy = rawDy;
    if (rawDy > 14) {
      aimDx = -rawDx;
      aimDy = -rawDy;
    }

    // Clamp upward cone so stone always travels up the sheet toward the house
    if (aimDy > -18) aimDy = -18;
    const dragDist = Math.hypot(aimDx, aimDy);
    state.aim.valid = dragDist >= DELIVERY.minDrag;

    const clampedDist = Math.min(DELIVERY.maxDrag, dragDist);
    const power = Math.max(0, Math.min(1, (clampedDist - DELIVERY.minDrag) / (DELIVERY.maxDrag - DELIVERY.minDrag)));
    const speed = DELIVERY.minSpeed + power * (DELIVERY.maxSpeed - DELIVERY.minSpeed);
    const nx = dragDist > 0.001 ? aimDx / dragDist : 0;
    const ny = dragDist > 0.001 ? aimDy / dragDist : -1;

    // Clamp horizontal angle so player doesn't throw sideways into rails immediately
    const clampedNx = Math.max(-0.50, Math.min(0.50, nx));
    const clampedNy = -Math.sqrt(Math.max(0.1, 1 - clampedNx * clampedNx));

    state.aim.power = power;
    state.aim.vx = clampedNx * speed;
    state.aim.vy = clampedNy * speed;
  }

  function releaseAimDrag() {
    if (!state.aim.dragging) return false;
    const valid = state.aim.valid && state.screen === SCREEN_PLAY && state.phase === PHASE_AIM;
    state.aim.dragging = false;
    if (!valid) return false;
    deliverStone(
      TEAM_RED,
      state.aim.vx,
      state.aim.vy,
      state.playerPole,
      state.playerCurl,
      state.selectedCoilId,
    );
    return true;
  }

  function step(dt, sweepInput = { sweeping: false, brushSpeed: 0, x: SHEET.centerX, y: SHEET.hackY }) {
    if (state.bannerTimer > 0) {
      state.bannerTimer = Math.max(0, state.bannerTimer - dt);
      if (state.bannerTimer === 0) state.bannerText = '';
    }

    if (state.screen === SCREEN_END || state.screen === SCREEN_GAMEOVER) {
      state.sim.time += dt;
      if (state.endFadeCharge > 0) {
        state.endFadeCharge = Math.max(0.08, state.endFadeCharge - dt * 0.08);
      }
      return;
    }

    if (state.screen !== SCREEN_PLAY) {
      return;
    }

    const endIce = state.mode === MODE_MATCH ? getEndConfig(state.endNumber) : { iceSpeed: 1, curlScale: 1 };

    if (state.phase === PHASE_AI_THINK) {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0) {
        const skip = getSkipById(state.selectedSkipId);
        state.aiPlan = planAIShot(state.sim, skip, rand, state.yellowLeft);
        deliverStone(
          TEAM_YELLOW,
          state.aiPlan.vx,
          state.aiPlan.vy,
          state.aiPlan.pole,
          state.aiPlan.curlDir,
          state.aiPlan.coilId,
        );
      }
      return;
    }

    if (state.phase === PHASE_SLIDE || state.phase === PHASE_AI_SLIDE) {
      const active = state.sim.stones.find((s) => s.id === state.sim.activeStoneId && s.active);
      const coilId = active ? active.coilId : state.selectedCoilId;
      const coil = getCoilById(coilId);

      let effectiveSweep = { sweeping: false, brushSpeed: 0 };
      if (state.phase === PHASE_SLIDE) {
        effectiveSweep = sweepInput;
      } else if (state.phase === PHASE_AI_SLIDE) {
        effectiveSweep = computeAISweep(state.sim, state.aiPlan, coil);
      }

      if (active && effectiveSweep.sweeping) {
        state.sweepVisual.active = true;
        state.sweepVisual.x = active.x;
        state.sweepVisual.y = active.y - 36;
        state.sweepVisual.phase += dt * 26;
      } else {
        state.sweepVisual.active = false;
      }

      const events = stepPhysics(state.sim, dt, effectiveSweep, coil, endIce);
      if (events.collided && audio) audio.playHit();
      if (events.flipped) {
        setBanner('POLE FLIPPED! FIELD REVERSED!', 1.8);
        if (audio) audio.playFlip();
      }
      if (events.settled) {
        // Alternate player's next stone pole automatically in Match mode for natural N/S variety
        if (state.mode === MODE_MATCH && state.phase === PHASE_SLIDE) {
          state.playerPole = -state.playerPole;
        }
        setupNextTurn();
      }
    }
  }

  // Initialize into a fresh Match ready to play
  startMatch(RIVAL_SKIPS[0].id);

  return {
    state,
    allocStone,
    clearSim,
    startMatch,
    startPuzzle,
    startEnd,
    deliverStone,
    finishEnd,
    nextAction,
    restartAction,
    toggleMenu,
    selectCoilByIndex,
    selectCoilById,
    togglePole,
    toggleCurl,
    updateAimDrag,
    releaseAimDrag,
    setBanner,
    step,
  };
}
