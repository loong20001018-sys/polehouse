// Mouse, touch, and keyboard input controller for POLEHOUSE.
// - Drag anywhere on sheet during aim phase to set aim & weight, release to deliver
// - Hold & move mouse while stone slides to SWEEP & CHARGE its magnetic field (release to hold charge)
// - Keys: 1-5 Pole Coil, F Pole N/S, C Curl, R Restart, Space Next, M Menu
import { PHASE_AIM, PHASE_SLIDE, SCREEN_COVER, SCREEN_PLAY } from './world.js';

export function createInput(canvas, world, renderer, audio) {
  let pointerDown = false;
  let draggingAim = false;
  let lastX = 0;
  let lastY = 0;
  let brushSpeed = 0;
  let pointerId = null;

  function onPointerDown(event) {
    if (audio) audio.unlock();
    if (event.button === 2) {
      world.toggleCurl();
      return;
    }

    const pt = renderer.screenToLogical(event.clientX, event.clientY);
    lastX = pt.x;
    lastY = pt.y;

    // Check clickable HUD/Menu/End buttons first
    const hit = renderer.hitTest(pt.x, pt.y);
    if (hit) {
      handleHit(hit);
      return;
    }

    if (world.state.screen === SCREEN_COVER) {
      world.nextAction();
      return;
    }

    pointerDown = true;
    pointerId = event.pointerId;
    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(pointerId);
      } catch {
        // Ignore capture failure on synthetic events.
      }
    }

    if (world.state.screen === SCREEN_PLAY && world.state.phase === PHASE_AIM) {
      draggingAim = true;
      world.updateAimDrag(pt.x, pt.y, true);
    }
  }

  function onPointerMove(event) {
    const pt = renderer.screenToLogical(event.clientX, event.clientY);
    const dist = Math.hypot(pt.x - lastX, pt.y - lastY);
    brushSpeed = Math.min(900, brushSpeed * 0.65 + dist * 22);
    lastX = pt.x;
    lastY = pt.y;

    if (draggingAim && pointerDown) {
      world.updateAimDrag(pt.x, pt.y, true);
    }
  }

  function onPointerUp(event) {
    if (pointerId !== null && event.pointerId === pointerId && canvas.releasePointerCapture) {
      try {
        canvas.releasePointerCapture(pointerId);
      } catch {
        // Ignore if not captured.
      }
    }
    if (draggingAim) {
      world.releaseAimDrag();
      draggingAim = false;
    }
    pointerDown = false;
    pointerId = null;
    brushSpeed = 0;
  }

  function handleHit(hit) {
    if (hit.id === 'toggle_menu') world.toggleMenu();
    else if (hit.id === 'select_coil' && hit.payload) world.selectCoilById(hit.payload.coilId);
    else if (hit.id === 'toggle_pole') world.togglePole();
    else if (hit.id === 'toggle_curl') world.toggleCurl();
    else if (hit.id === 'next_action') world.nextAction();
    else if (hit.id === 'start_match') world.startMatch(world.state.selectedSkipId);
    else if (hit.id === 'select_skip' && hit.payload) world.startMatch(hit.payload.skipId);
    else if (hit.id === 'select_puzzle' && hit.payload) world.startPuzzle(hit.payload.puzzleId);
  }

  function onKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (audio) audio.unlock();

    const key = event.key;
    if (key >= '1' && key <= '5') {
      event.preventDefault();
      world.selectCoilByIndex(Number(key) - 1);
      return;
    }
    const lower = key.toLowerCase();
    if (lower === 'm' || key === 'Escape') {
      event.preventDefault();
      world.toggleMenu();
    } else if (lower === 'r') {
      event.preventDefault();
      world.restartAction();
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      world.nextAction();
    } else if (lower === 'f') {
      event.preventDefault();
      world.togglePole();
    } else if (lower === 'c') {
      event.preventDefault();
      world.toggleCurl();
    }
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    getSweepInput() {
      const activeSweep = pointerDown && !draggingAim && world.state.screen === SCREEN_PLAY && world.state.phase === PHASE_SLIDE;
      const out = {
        sweeping: activeSweep,
        brushSpeed: activeSweep ? brushSpeed : 0,
        x: lastX,
        y: lastY,
      };
      brushSpeed *= 0.85;
      return out;
    },
  };
}
