// Poster-first Canvas 2D renderer for POLEHOUSE.
// Bright full-bleed luminous ice, warm sunlit amber arena perimeter (zero dark margins),
// huge upper-center house, chunky glossy stones with clear N/S pole rings, and dynamic
// magnetic field arcs that visibly bend toward attracted stones and flatten against repelled stones.
import {
  FONT_DISPLAY,
  FONT_MONO,
  HOUSE,
  PALETTE,
  POLE_N,
  POLE_S,
  SHEET,
  STONE_R,
  STONES_PER_TEAM,
  TEAM_RED,
  TEAM_YELLOW,
  VIEW,
} from './config.js';
import {
  ENDS_TOTAL,
  MAGNET_PUZZLES,
  POLE_COILS,
  RIVAL_SKIPS,
  getCoilById,
  getSkipById,
} from './data.js';
import {
  MODE_MATCH,
  MODE_PUZZLE,
  PHASE_AIM,
  SCREEN_COVER,
  SCREEN_END,
  SCREEN_GAMEOVER,
  SCREEN_MENU,
  SCREEN_PLAY,
} from './world.js';

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function buildPebblePattern() {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const tctx = tile.getContext('2d');
  // Deterministic subtle ice pebble specks
  let seed = 1337;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 210; i += 1) {
    const x = next() * 160;
    const y = next() * 160;
    const r = 0.7 + next() * 1.4;
    tctx.fillStyle = next() > 0.45 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(155, 198, 228, 0.24)';
    tctx.beginPath();
    tctx.arc(x, y, r, 0, Math.PI * 2);
    tctx.fill();
  }
  return tile;
}

const PUZZLE_SHORT_NAMES = [
  'Guard Shove',
  'Button Yank',
  'Twin Guards',
  'South Pull',
  'Flip Save',
  'Latch Lane',
  'Pulse Clear',
  'Back Magnet',
  'Pin Steal',
  'Repel+Drag',
  'Wing Sweep',
  'Flip Trap',
  'Ring Wall',
  'Latch Tow',
  'Triple Crown',
  'Grand House',
];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, width: VIEW.width, height: VIEW.height };
  const pebbleTile = buildPebblePattern();
  let pebblePattern = null;
  const hitRegions = [];

  function resize() {
    const ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const cssW = (typeof window !== 'undefined' && window.innerWidth) || VIEW.width;
    const cssH = (typeof window !== 'undefined' && window.innerHeight) || VIEW.height;
    const width = Math.max(1, Math.round(cssW * ratio));
    const height = Math.max(1, Math.round(cssH * ratio));
    canvas.width = width;
    canvas.height = height;
    view.width = width;
    view.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) * 0.5;
    view.y = (height - VIEW.height * view.scale) * 0.5;
    if (pebbleTile) pebblePattern = ctx.createPattern(pebbleTile, 'repeat');
  }

  function screenToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = canvas.width / Math.max(1, rect.width);
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return {
      x: (px - view.x) / view.scale,
      y: (py - view.y) / view.scale,
    };
  }

  function addHit(id, x, y, w, h, payload = null) {
    hitRegions.push({ id, x, y, w, h, payload });
  }

  function hitTest(lx, ly) {
    for (let i = hitRegions.length - 1; i >= 0; i -= 1) {
      const r = hitRegions[i];
      if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) return r;
    }
    return null;
  }

  // ---- FULL-BLEED BRIGHT ICE & WARM ARENA PERIMETER ----
  function drawFullBleedBackdrop() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const w = view.width;
    const h = view.height;
    const cx = w * 0.5;
    const cy = h * 0.44;
    const rad = Math.max(w, h) * 0.78;

    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    grad.addColorStop(0, PALETTE.iceCenter);
    grad.addColorStop(0.58, PALETTE.iceMid);
    grad.addColorStop(0.86, PALETTE.iceOuter);
    grad.addColorStop(1, '#f4dfc1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (pebblePattern) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = pebblePattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Soft warm sunlit arena glow at left/right/bottom perimeter (never dark navy!)
    const warmEdge = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.36, cx, cy, Math.max(w, h) * 0.72);
    warmEdge.addColorStop(0, 'rgba(255, 224, 172, 0)');
    warmEdge.addColorStop(0.75, 'rgba(255, 210, 146, 0.14)');
    warmEdge.addColorStop(1, 'rgba(244, 186, 110, 0.36)');
    ctx.fillStyle = warmEdge;
    ctx.fillRect(0, 0, w, h);
  }

  // ---- CURLING SHEET & LARGE HOUSE BULLSEYE ----
  function drawSheet() {
    // Luminous central lane highlight
    const laneGrad = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
    laneGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    laneGrad.addColorStop(0.15, 'rgba(255, 255, 255, 0.42)');
    laneGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.58)');
    laneGrad.addColorStop(0.85, 'rgba(255, 255, 255, 0.42)');
    laneGrad.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
    ctx.fillStyle = laneGrad;
    ctx.fillRect(SHEET.left, 42, SHEET.right - SHEET.left, VIEW.height - 42);

    // Subtle longitudinal ice sheen streaks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(SHEET.centerX - 165, 42, 46, VIEW.height - 42);
    ctx.fillRect(SHEET.centerX + 115, 42, 34, VIEW.height - 42);

    // Clean warm side lane boards
    const drawRail = (rx) => {
      const rg = ctx.createLinearGradient(rx, 0, rx + 8, 0);
      rg.addColorStop(0, PALETTE.railWood);
      rg.addColorStop(0.45, PALETTE.railHighlight);
      rg.addColorStop(1, PALETTE.railWood);
      ctx.fillStyle = rg;
      ctx.fillRect(rx, 42, 8, VIEW.height - 42);
    };
    drawRail(SHEET.left - 8);
    drawRail(SHEET.right);

    // Large House Bullseye (upper-center)
    const drawRing = (r, fill, stroke, lw = 2) => {
      ctx.beginPath();
      ctx.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.lineWidth = lw;
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
    };

    // Subtle soft ice halo around outer 12-foot ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r12 + 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(47, 125, 225, 0.08)';
    ctx.fill();
    ctx.restore();

    drawRing(HOUSE.r12, PALETTE.houseBlue, PALETTE.houseBlueEdge, 2.5);
    drawRing(HOUSE.r8, PALETTE.houseWhite, 'rgba(30, 99, 191, 0.25)', 1.5);
    drawRing(HOUSE.r4, PALETTE.houseRed, PALETTE.houseRedEdge, 2);
    drawRing(HOUSE.rButton, PALETTE.houseWhite, 'rgba(198, 50, 50, 0.35)', 1.5);

    // Golden center pin dot
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.housePin;
    ctx.fill();

    // Sheet regulation lines (drawn cleanly over house rings just like real curling ice)
    // Back line
    ctx.strokeStyle = PALETTE.lineBlue;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHEET.left, SHEET.backLineY);
    ctx.lineTo(SHEET.right, SHEET.backLineY);
    ctx.stroke();

    // Tee line
    ctx.strokeStyle = PALETTE.lineCenter;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHEET.left, SHEET.teeLineY);
    ctx.lineTo(SHEET.right, SHEET.teeLineY);
    ctx.stroke();

    // Center line
    ctx.strokeStyle = PALETTE.lineCenter;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(SHEET.centerX, SHEET.backLineY);
    ctx.lineTo(SHEET.centerX, SHEET.hackY + 34);
    ctx.stroke();

    // Hog line (bold warm red curling stripe)
    ctx.strokeStyle = PALETTE.lineRed;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(SHEET.left, SHEET.hogLineY);
    ctx.lineTo(SHEET.right, SHEET.hogLineY);
    ctx.stroke();

    // Subtle crisp line label for HOG
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(186, 52, 48, 0.65)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('HOG LINE', SHEET.right - 12, SHEET.hogLineY - 5);

    // Delivery hack marker
    ctx.fillStyle = 'rgba(42, 74, 110, 0.22)';
    roundRectPath(ctx, SHEET.centerX - 30, SHEET.hackY + 32, 60, 10, 4);
    ctx.fill();
  }

  // ---- BRUSH SWEEP TRAIL & STONE MOTION TRAILS ----
  function drawTrails(sim) {
    // Frost sweep trail on ice
    if (sim.sweepTrail.length > 1) {
      ctx.save();
      for (let i = 0; i < sim.sweepTrail.length; i += 1) {
        const pt = sim.sweepTrail[i];
        const alpha = Math.max(0, Math.min(0.68, pt.life * 0.65));
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, pt.r * 1.4, pt.r * 0.55, 0.15, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(116, 194, 245, ${(alpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pt.x - pt.r * 1.25, pt.y);
        ctx.lineTo(pt.x + pt.r * 1.25, pt.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Stone motion streaks & drag trails
    for (let i = 0; i < sim.stones.length; i += 1) {
      const s = sim.stones[i];
      if (!s.active || s.trail.length < 2) continue;
      ctx.save();
      const isRepel = s.lastMagMode === 'repel';
      const isAttract = s.lastMagMode === 'attract';
      ctx.lineCap = 'round';
      for (let t = 1; t < s.trail.length; t += 1) {
        const p0 = s.trail[t - 1];
        const p1 = s.trail[t];
        const frac = t / s.trail.length;
        const alpha = Math.max(0, Math.min(0.9, p1.life * frac * 0.85));
        if (isAttract || p1.mode === 'attract') {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
          ctx.lineWidth = 10 + frac * 12;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(20, 122, 255, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 6 + frac * 9;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        } else if (isRepel || p1.mode === 'repel') {
          // Thick bold orange-red skid trail with bright white-gold hot core
          ctx.strokeStyle = `rgba(255, 92, 18, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 10 + frac * 18;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 246, 224, ${(alpha * 0.92).toFixed(3)})`;
          ctx.lineWidth = 4 + frac * 7.5;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        } else {
          ctx.strokeStyle = `rgba(120, 178, 224, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 4 + frac * 8;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      // Bold speed motion lines flanking repelled/dragged stone
      const spd = Math.hypot(s.vx, s.vy);
      if (spd > 24 && (isRepel || isAttract)) {
        const nx = s.vx / spd;
        const ny = s.vy / spd;
        const px = -ny;
        const py = nx;
        ctx.lineCap = 'round';
        for (const side of [-1, 0, 1]) {
          const ox = px * side * 17 - nx * (STONE_R + 7);
          const oy = py * side * 17 - ny * (STONE_R + 7);
          const len = isRepel ? (side === 0 ? 52 : 38) : (side === 0 ? 44 : 32);

          ctx.strokeStyle = isRepel ? 'rgba(255, 86, 20, 0.92)' : 'rgba(255, 255, 255, 0.92)';
          ctx.lineWidth = isRepel ? 6.2 : 5.2;
          ctx.beginPath();
          ctx.moveTo(s.x + ox, s.y + oy);
          ctx.lineTo(s.x + ox - nx * len, s.y + oy - ny * len);
          ctx.stroke();

          ctx.strokeStyle = isRepel ? 'rgba(255, 255, 255, 0.96)' : 'rgba(20, 122, 255, 0.92)';
          ctx.lineWidth = isRepel ? 2.5 : 2.8;
          ctx.beginPath();
          ctx.moveTo(s.x + ox, s.y + oy);
          ctx.lineTo(s.x + ox - nx * (len * 0.88), s.y + oy - ny * (len * 0.88));
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // ---- HERO MAGNETIC FIELD ARCS (BENDING TOWARD ATTRACTED, FLATTENING AGAINST REPELLED) ----
  function drawMagneticField(state) {
    const sim = state.sim;
    const isEndFade = state.screen === SCREEN_END || state.screen === SCREEN_GAMEOVER;

    // Find charged stones (or last active stone when fading on end screen)
    const sources = [];
    for (let i = 0; i < sim.stones.length; i += 1) {
      const s = sim.stones[i];
      if (!s.active) continue;
      if (s.charge > 0.04) {
        sources.push({ stone: s, charge: s.charge, alphaScale: 1 });
      } else if (isEndFade && s.id === sim.activeStoneId && state.endFadeCharge > 0.04) {
        sources.push({ stone: s, charge: state.endFadeCharge, alphaScale: 0.55 });
      }
    }

    for (let si = 0; si < sources.length; si += 1) {
      const { stone: src, charge, alphaScale } = sources[si];
      const coil = getCoilById(src.coilId || state.selectedCoilId);
      const isN = src.pole === POLE_N;
      const baseColor = isN ? coil.colorN : coil.colorS;
      const glowColor = isN ? PALETTE.poleNGlow : PALETTE.poleSGlow;
      const glyph = isN ? '+' : '−';

      // Gather nearby stones for field deformation
      const neighbors = [];
      for (let j = 0; j < sim.stones.length; j += 1) {
        const o = sim.stones[j];
        if (!o.active || o.id === src.id) continue;
        const dx = o.x - src.x;
        const dy = o.y - src.y;
        const dist = Math.hypot(dx, dy);
        if (dist < coil.range * 1.15) {
          neighbors.push({
            stone: o,
            dx,
            dy,
            dist,
            angle: Math.atan2(dy, dx),
            attract: src.pole * o.pole < 0,
            weight: Math.max(0, 1 - dist / (coil.range * 1.12)),
          });
        }
      }

      const maxR = Math.min(coil.range, STONE_R + 46 + charge * (coil.range - STONE_R - 36));
      const ringCount = coil.pattern === 'double' ? 4 : 5;

      ctx.save();

      // Soft warm/cool radial glow backdrop on the ice
      const aura = ctx.createRadialGradient(src.x, src.y, STONE_R * 0.6, src.x, src.y, maxR * 1.05);
      if (isN) {
        aura.addColorStop(0, `rgba(255, 58, 68, ${(0.30 * charge * alphaScale).toFixed(3)})`);
        aura.addColorStop(0.55, `rgba(255, 118, 84, ${(0.14 * charge * alphaScale).toFixed(3)})`);
        aura.addColorStop(1, 'rgba(255, 90, 80, 0)');
      } else {
        aura.addColorStop(0, `rgba(20, 126, 255, ${(0.30 * charge * alphaScale).toFixed(3)})`);
        aura.addColorStop(0.55, `rgba(56, 192, 255, ${(0.15 * charge * alphaScale).toFixed(3)})`);
        aura.addColorStop(1, 'rgba(30, 130, 255, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(src.x, src.y, maxR * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // Smooth C2-continuous lobe-weighted field radius evaluator (zero jump at cosD=0)
      const evalFieldRadius = (baseR, frac, theta) => {
        let rMod = baseR;
        for (let ni = 0; ni < neighbors.length; ni += 1) {
          const nb = neighbors[ni];
          const cosD = Math.cos(theta - nb.angle);
          if (cosD <= 0) continue;
          if (nb.attract) {
            // Smooth outward pull toward attracted stone
            const maxReach = Math.max(0, nb.dist - STONE_R - baseR + 14);
            const pull = Math.min(maxReach, (32 + charge * 44) * frac * nb.weight);
            rMod += pull * Math.pow(cosD, 2.8);
          } else {
            // Smooth lobe-weighted inward compression against repelled stone (continuous at cosD=0)
            const wallLimit = Math.max(STONE_R + 10, nb.dist * 0.56 + 4);
            const desiredR = Math.max(STONE_R + 10, Math.min(rMod - (24 + charge * 42) * frac * nb.weight, wallLimit));
            const blend = Math.pow(cosD, 2.6) * Math.min(1, nb.weight * 1.45);
            rMod += (desiredR - rMod) * blend;
          }
        }
        if (coil.pattern === 'spiked') {
          rMod += Math.sin(theta * 14 + sim.time * 10) * 3.5 * charge;
        }
        return rMod;
      };

      // Draw smoothly deformed concentric field arcs
      const steps = 120;
      for (let rIdx = 1; rIdx <= ringCount; rIdx += 1) {
        let frac = rIdx / ringCount;
        if (coil.pattern === 'pulse') {
          frac = ((rIdx / ringCount) + (sim.time * 0.72) % 1) % 1;
          if (frac < 0.14) continue;
        }
        const baseR = STONE_R + 14 + frac * (maxR - STONE_R - 14);
        const ringAlpha = (0.86 - frac * 0.42) * Math.min(1, charge * 1.35) * alphaScale;

        ctx.beginPath();
        for (let k = 0; k <= steps; k += 1) {
          const theta = (k / steps) * Math.PI * 2;
          const rMod = evalFieldRadius(baseR, frac, theta);
          const px = src.x + Math.cos(theta) * rMod;
          const py = src.y + Math.sin(theta) * rMod;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();

        // Outer soft glow stroke
        ctx.strokeStyle = glowColor;
        ctx.globalAlpha = ringAlpha * 0.45;
        ctx.lineWidth = coil.pattern === 'double' ? 9 : 7.5;
        ctx.setLineDash(coil.pattern === 'dashed' ? [18, 12] : []);
        ctx.stroke();

        // Crisp core arc stroke
        ctx.strokeStyle = baseColor;
        ctx.globalAlpha = ringAlpha;
        ctx.lineWidth = coil.pattern === 'spiked' ? 3.8 : coil.pattern === 'double' ? 4.2 : 3.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw directional flux lines & interaction arcs to affected neighbors
      for (let ni = 0; ni < neighbors.length; ni += 1) {
        const nb = neighbors[ni];
        if (nb.dist > coil.range * 1.02) continue;
        const intensity = Math.min(1, nb.weight * charge * 1.45) * alphaScale;
        if (intensity < 0.16) continue;

        const ux = nb.dx / nb.dist;
        const uy = nb.dy / nb.dist;
        const px = -uy;
        const py = ux;

        if (nb.attract) {
          // Thicker flowing magnetic drag curves with crisp white outer stroke
          ctx.lineCap = 'round';
          for (const bend of [-26, 0, 26]) {
            const mx = (src.x + nb.stone.x) * 0.5 + px * bend;
            const my = (src.y + nb.stone.y) * 0.5 + py * bend;
            const x0 = src.x + ux * (STONE_R + 5);
            const y0 = src.y + uy * (STONE_R + 5);
            const x1 = nb.stone.x - ux * (STONE_R + 5);
            const y1 = nb.stone.y - uy * (STONE_R + 5);

            ctx.globalAlpha = Math.min(0.95, intensity * 1.05);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 8.5;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(mx, my, x1, y1);
            ctx.stroke();

            ctx.globalAlpha = Math.min(0.96, intensity * 1.08);
            ctx.strokeStyle = PALETTE.poleS;
            ctx.lineWidth = 4.6;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(mx, my, x1, y1);
            ctx.stroke();
          }
          // Bold pull chevron pointing back toward source
          const cx = src.x + ux * (nb.dist * 0.55);
          const cy = src.y + uy * (nb.dist * 0.55);
          drawChevron(ctx, cx, cy, -ux, -uy, 12.5, '#ffffff', PALETTE.poleS);
        } else {
          // Bold orange-white push shockwave + outward double chevron
          const gapStart = STONE_R + 8;
          const gapEnd = Math.max(gapStart + 26, nb.dist - STONE_R - 8);
          const gapLen = gapEnd - gapStart;
          const waveD = gapStart + gapLen * 0.34;
          const wx = src.x + ux * waveD;
          const wy = src.y + uy * waveD;
          ctx.lineCap = 'round';

          const drawWaveArc = (cx, cy, span, bulge, color, width, alpha) => {
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(cx - px * span - ux * 8, cy - py * span - uy * 8);
            ctx.quadraticCurveTo(cx + ux * bulge, cy + uy * bulge, cx + px * span - ux * 8, cy + py * span - uy * 8);
            ctx.stroke();
          };

          // Primary bold orange-white push shockwave
          const waveAlpha = Math.min(0.98, intensity * 1.12);
          drawWaveArc(wx, wy, 40, 14, 'rgba(255, 108, 24, 0.55)', 15, waveAlpha);
          drawWaveArc(wx, wy, 38, 13, '#ff5412', 8.5, waveAlpha);
          drawWaveArc(wx, wy, 34, 12, '#ffffff', 3.6, waveAlpha);

          // Secondary leading shockwave crest when gap is wide enough
          if (gapLen > 48) {
            const w2x = src.x + ux * (waveD + 12);
            const w2y = src.y + uy * (waveD + 12);
            drawWaveArc(w2x, w2y, 26, 9, '#ffffff', 5.2, waveAlpha * 0.85);
            drawWaveArc(w2x, w2y, 26, 9, '#ff7b24', 2.4, waveAlpha * 0.9);
          }

          // Outward double chevron pointing toward repelled stone
          const chev1D = Math.min(gapEnd - 18, gapStart + gapLen * 0.58);
          const chev2D = Math.min(gapEnd - 4, chev1D + 15);
          ctx.globalAlpha = waveAlpha;
          drawChevron(ctx, src.x + ux * chev1D, src.y + uy * chev1D, ux, uy, 12, '#ffffff', '#ff4514');
          drawChevron(ctx, src.x + ux * chev2D, src.y + uy * chev2D, ux, uy, 12, '#ffffff', '#ff4514');
        }
      }

      // Crisp + / − charge glyphs floating along unobstructed outer arcs (skip pinched/repelled zones)
      if (charge > 0.2 && alphaScale > 0.4) {
        const glyphCount = 6;
        const glyphR = Math.min(maxR * 0.82, maxR - 14);
        ctx.globalAlpha = Math.min(0.94, charge * 1.15) * alphaScale;
        ctx.font = `900 18px ${FONT_DISPLAY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let g = 0; g < glyphCount; g += 1) {
          const ang = (g / glyphCount) * Math.PI * 2 + sim.time * 0.45;
          const deformedR = evalFieldRadius(glyphR, 0.86, ang);
          // Skip glyphs in pinched zones where ring is compressed inward
          if (deformedR < glyphR - 10) continue;

          const gx = src.x + Math.cos(ang) * deformedR;
          const gy = src.y + Math.sin(ang) * deformedR;

          let blocked = false;
          for (let ni = 0; ni < neighbors.length; ni += 1) {
            const nb = neighbors[ni];
            const cosD = Math.cos(ang - nb.angle);
            // Skip repelled pinch sectors and glyphs crowding any neighbor stone
            if (!nb.attract && cosD > 0.35 && nb.weight > 0.1) {
              blocked = true;
              break;
            }
            if (Math.hypot(gx - nb.stone.x, gy - nb.stone.y) < STONE_R + 34) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(gx, gy, 10.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = baseColor;
          ctx.stroke();
          ctx.fillStyle = baseColor;
          ctx.fillText(glyph, gx, gy + 0.5);
        }
      }

      ctx.restore();
    }

    // Pole-flip shockwave rings
    for (let i = 0; i < sim.shockwaves.length; i += 1) {
      const sw = sim.shockwaves[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life);
      ctx.strokeStyle = sw.pole === POLE_N ? PALETTE.poleN : PALETTE.poleS;
      ctx.lineWidth = 6 * sw.life + 2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawChevron(context, x, y, dx, dy, size, fill, stroke) {
    const px = -dy;
    const py = dx;
    context.save();
    context.beginPath();
    context.moveTo(x + dx * size, y + dy * size);
    context.lineTo(x - dx * size * 0.7 + px * size * 0.85, y - dy * size * 0.7 + py * size * 0.85);
    context.lineTo(x - dx * size * 0.25, y - dy * size * 0.25);
    context.lineTo(x - dx * size * 0.7 - px * size * 0.85, y - dy * size * 0.7 - py * size * 0.85);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.lineWidth = 2.5;
    context.strokeStyle = stroke;
    context.stroke();
    context.restore();
  }

  // ---- CHUNKY GLOSSY STONES WITH CLEAR N / S POLE RINGS ----
  function drawStone(s, isGhost = false) {
    ctx.save();
    if (isGhost) ctx.globalAlpha = 0.88;

    const isRed = s.team === TEAM_RED;
    const isN = s.pole === POLE_N;
    const poleColor = isN ? PALETTE.poleN : PALETTE.poleS;
    const poleGlow = isN ? PALETTE.poleNGlow : PALETTE.poleSGlow;

    // Warm contact drop shadow on bright ice
    ctx.beginPath();
    ctx.arc(s.x + 3.5, s.y + 5.5, STONE_R + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 52, 82, 0.24)';
    ctx.fill();

    // Active charge halo right around stone edge
    if (s.charge > 0.06 || s.flipFlash > 0) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, STONE_R + 7.5 + s.flipFlash * 8, 0, Math.PI * 2);
      ctx.strokeStyle = poleGlow;
      ctx.lineWidth = 4.5 + s.charge * 3;
      ctx.globalAlpha = Math.min(0.95, 0.35 + s.charge * 0.65);
      ctx.stroke();
      ctx.globalAlpha = isGhost ? 0.88 : 1;
    }

    // Crisp 3px white outer halo on every stone (ensures pop for red-on-red house rings)
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Outer polished granite rim
    const rimGrad = ctx.createLinearGradient(s.x - STONE_R, s.y - STONE_R, s.x + STONE_R, s.y + STONE_R);
    rimGrad.addColorStop(0, PALETTE.graniteRimLight);
    rimGrad.addColorStop(1, PALETTE.graniteRim);
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Thick high-visibility N (red) / S (blue) Magnet Pole Ring!
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R - 2.6, 0, Math.PI * 2);
    ctx.strokeStyle = poleColor;
    ctx.lineWidth = 5.6;
    ctx.stroke();

    // Glossy inner team disc (Red or Yellow granite)
    const innerR = STONE_R - 5.8;
    const bodyGrad = ctx.createRadialGradient(
      s.x - innerR * 0.32,
      s.y - innerR * 0.35,
      innerR * 0.12,
      s.x,
      s.y,
      innerR,
    );
    if (isRed) {
      bodyGrad.addColorStop(0, PALETTE.redBodyLight);
      bodyGrad.addColorStop(0.62, PALETTE.redBodyMid);
      bodyGrad.addColorStop(1, PALETTE.redBodyDark);
    } else {
      bodyGrad.addColorStop(0, PALETTE.yellowBodyLight);
      bodyGrad.addColorStop(0.62, PALETTE.yellowBodyMid);
      bodyGrad.addColorStop(1, PALETTE.yellowBodyDark);
    }
    ctx.beginPath();
    ctx.arc(s.x, s.y, innerR, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Crisp white inner separator ring
    ctx.beginPath();
    ctx.arc(s.x, s.y, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Sculptural curling handle bar (rotated by stone angle)
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle || 0);
    ctx.fillStyle = 'rgba(18, 28, 42, 0.28)';
    roundRectPath(ctx, -5, -17, 12, 31, 5);
    ctx.fill();
    ctx.fillStyle = isRed ? '#fff0f0' : '#fffbe6';
    roundRectPath(ctx, -5.5, -18.5, 11, 29, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(25, 35, 50, 0.35)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    // Gloss specular highlight arc on top-left
    ctx.beginPath();
    ctx.ellipse(s.x - 8.5, s.y - 11, 11, 5.2, -0.55, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.40)';
    ctx.fill();

    // Bigger bold readable N / S Pole Badge centered on top cap
    ctx.beginPath();
    ctx.arc(s.x, s.y, 14.5, 0, Math.PI * 2);
    ctx.fillStyle = poleColor;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.font = `900 19px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isN ? 'N' : 'S', s.x, s.y + 1);

    ctx.restore();
  }

  // ---- ACTIVE SWEEPING BROOM VISUAL ----
  function drawBroom(sweepVisual, sim) {
    if (!sweepVisual || !sweepVisual.active) return;
    const active = sim.stones.find((s) => s.id === sim.activeStoneId && s.active);
    if (!active) return;

    const spd = Math.hypot(active.vx, active.vy);
    const dirX = spd > 1 ? active.vx / spd : 0;
    const dirY = spd > 1 ? active.vy / spd : -1;
    const px = -dirY;
    const py = dirX;
    const sway = Math.sin(sweepVisual.phase) * 9;

    // Offset broom closely ahead of active stone and steer clear of any neighboring stone
    let fwdOffset = STONE_R + 11;
    let bx = active.x + dirX * fwdOffset + px * sway;
    let by = active.y + dirY * fwdOffset + py * sway;

    for (let i = 0; i < sim.stones.length; i += 1) {
      const o = sim.stones[i];
      if (!o.active || o.id === active.id) continue;
      const d = Math.hypot(bx - o.x, by - o.y);
      if (d < STONE_R + 24) {
        // Pull broom tightly beside leading edge away from obstructing stone
        const awayX = bx - o.x;
        const awayY = by - o.y;
        const sideSign = awayX * px + awayY * py >= 0 ? 1 : -1;
        fwdOffset = STONE_R + 9;
        bx = active.x + dirX * fwdOffset + px * sideSign * 14;
        by = active.y + dirY * fwdOffset + py * sideSign * 14;
        break;
      }
    }

    const angle = Math.atan2(py, px);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Choose handle side (+1 right or -1 left) with maximum clearance from all other stones
    const scoreHandleSide = (side) => {
      const lx = side * 36;
      const ly = -28;
      const hx = bx + lx * cosA - ly * sinA;
      const hy = by + lx * sinA + ly * cosA;
      const mx = (bx + hx) * 0.5;
      const my = (by + hy) * 0.5;
      let minD = Infinity;
      for (let i = 0; i < sim.stones.length; i += 1) {
        const o = sim.stones[i];
        if (!o.active || o.id === active.id) continue;
        minD = Math.min(minD, Math.hypot(hx - o.x, hy - o.y), Math.hypot(mx - o.x, my - o.y));
      }
      return minD;
    };
    const handleSide = scoreHandleSide(1) >= scoreHandleSide(-1) ? 1 : -1;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);

    // Broom head shadow
    ctx.fillStyle = 'rgba(24, 42, 68, 0.22)';
    roundRectPath(ctx, -18, -3, 38, 12, 5);
    ctx.fill();

    // Broom handle shaft angled cleanly away from nearby stones
    ctx.strokeStyle = '#334862';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(handleSide * 36, -28);
    ctx.stroke();

    // Bright gold/coral broom pad
    ctx.fillStyle = '#f59e0b';
    roundRectPath(ctx, -20, -6.5, 40, 13, 5.5);
    ctx.fill();
    ctx.strokeStyle = '#1d2d42';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Energy glow on broom pad while charging
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    roundRectPath(ctx, -12, -2.5, 24, 5, 2.5);
    ctx.fill();

    ctx.restore();
  }

  // ---- AIM DELIVERY PREVIEW & READY STONE ----
  function drawAimAndReadyStone(state) {
    if (state.screen !== SCREEN_PLAY || state.phase !== PHASE_AIM) return;

    const readyStone = {
      x: SHEET.centerX,
      y: SHEET.hackY,
      team: TEAM_RED,
      pole: state.playerPole,
      angle: 0,
      charge: 0,
      flipFlash: 0,
    };

    // Subtle pulsing ready ring around hack stone
    const pulse = 0.5 + 0.5 * Math.sin(state.sim.time * 5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(readyStone.x, readyStone.y, STONE_R + 7 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = state.playerPole === POLE_N ? 'rgba(255, 43, 58, 0.45)' : 'rgba(20, 118, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    if (state.aim.dragging && state.aim.valid) {
      // Draw bold dotted delivery trajectory with curl hint
      ctx.save();
      const vx = state.aim.vx;
      const vy = state.aim.vy;
      const speed = Math.hypot(vx, vy);
      const nx = vx / speed;
      const ny = vy / speed;
      const previewLen = 110 + state.aim.power * 270;

      ctx.strokeStyle = state.playerPole === POLE_N ? PALETTE.poleN : PALETTE.poleS;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(readyStone.x, readyStone.y);
      const endX = readyStone.x + nx * previewLen + state.playerCurl * 18 * state.aim.power;
      const endY = readyStone.y + ny * previewLen;
      const midX = readyStone.x + nx * previewLen * 0.55;
      const midY = readyStone.y + ny * previewLen * 0.55;
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target ring at tip
      ctx.beginPath();
      ctx.arc(endX, endY, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();

      // Crisp Power Pill beside hack stone
      const pct = Math.round(state.aim.power * 100);
      const label = `WEIGHT ${pct}%`;
      ctx.font = `800 14px ${FONT_MONO}`;
      const tw = ctx.measureText(label).width + 20;
      roundRectPath(ctx, readyStone.x + 38, readyStone.y - 16, tw, 28, 14);
      ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.inkDark;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkDark;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, readyStone.x + 38 + tw * 0.5, readyStone.y - 2);
      ctx.restore();
    } else {
      // Gentle prompt right above hack stone
      ctx.save();
      const label = 'DRAG TO DELIVER';
      ctx.font = `800 13px ${FONT_DISPLAY}`;
      const tw = ctx.measureText(label).width + 20;
      roundRectPath(ctx, readyStone.x - tw * 0.5, readyStone.y - STONE_R - 34, tw, 24, 12);
      ctx.fillStyle = 'rgba(255, 253, 248, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(23, 36, 54, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkDark;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, readyStone.x, readyStone.y - STONE_R - 22);
      ctx.restore();
    }

    drawStone(readyStone, false);
  }

  // ---- CALLOUT PILL TAGS ("REPEL", "DRAG") ----
  function drawCalloutTag(x, y, text, bgColor) {
    ctx.save();
    ctx.font = `900 17px ${FONT_DISPLAY}`;
    const w = ctx.measureText(text).width + 26;
    const h = 30;
    const rx = Math.max(20, Math.min(VIEW.width - w - 20, x - w * 0.5));
    const ry = Math.max(52, Math.min(VIEW.height - h - 20, y - h * 0.5));

    // Soft drop shadow
    ctx.fillStyle = 'rgba(20, 32, 48, 0.25)';
    roundRectPath(ctx, rx + 2, ry + 3, w, h, 15);
    ctx.fill();

    // Bold colored pill with crisp white border
    ctx.fillStyle = bgColor;
    roundRectPath(ctx, rx, ry, w, h, 15);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rx + w * 0.5, ry + h * 0.5 + 0.5);
    ctx.restore();
  }

  function drawInteractionTags(state) {
    if (state.coverMeta && Array.isArray(state.coverMeta.tags)) {
      for (let i = 0; i < state.coverMeta.tags.length; i += 1) {
        const tag = state.coverMeta.tags[i];
        drawCalloutTag(tag.x, tag.y, tag.text, tag.color);
      }
      return;
    }

    if (state.screen !== SCREEN_PLAY) return;
    const sim = state.sim;
    let shownRepel = false;
    let shownDrag = false;
    for (let i = 0; i < sim.interactions.length; i += 1) {
      const it = sim.interactions[i];
      if (it.strength < 0.26) continue;
      const dst = sim.stones.find((s) => s.id === it.targetId && s.active);
      if (!dst) continue;
      if (it.mode === 'repel' && !shownRepel) {
        drawCalloutTag(dst.x, dst.y - STONE_R - 22, 'REPEL', '#e84118');
        shownRepel = true;
      } else if (it.mode === 'attract' && !shownDrag) {
        drawCalloutTag(dst.x, dst.y - STONE_R - 22, 'DRAG', '#1476ff');
        shownDrag = true;
      }
    }
  }

  // ---- RIGHT-SIDE BIG VERTICAL CHARGE GAUGE ----
  function drawChargeGauge(state) {
    const active = state.sim.stones.find((s) => s.id === state.sim.activeStoneId && s.active);
    const coilId = active ? active.coilId : state.selectedCoilId;
    const coil = getCoilById(coilId);
    const isEndFade = state.screen === SCREEN_END || state.screen === SCREEN_GAMEOVER;
    const charge = isEndFade
      ? Math.max(active ? active.charge : 0, state.endFadeCharge)
      : (active ? active.charge : 0);
    const pole = active ? active.pole : state.playerPole;
    const isN = pole === POLE_N;

    const gx = 1118;
    const gw = 118;
    const gy = 114;
    const gh = 426;

    ctx.save();
    // Clean frosted card container
    roundRectPath(ctx, gx, gy, gw, gh, 18);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bold CHARGE title
    ctx.font = `900 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHARGE', gx + gw * 0.5, gy + 24);

    // Inner vertical meter bar
    const bx = gx + 33;
    const by = gy + 46;
    const bw = 52;
    const bh = 296;

    roundRectPath(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = '#e7f0f7';
    ctx.fill();
    ctx.strokeStyle = 'rgba(23, 36, 54, 0.20)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Clip to meter track for zones & fill
    ctx.save();
    roundRectPath(ctx, bx + 2, by + 2, bw - 4, bh - 4, 10);
    ctx.clip();

    if (coil.canFlip) {
      const flipY = by + bh * (1 - coil.flipThreshold);
      // Red danger FLIP ZONE above threshold
      ctx.fillStyle = 'rgba(255, 59, 48, 0.22)';
      ctx.fillRect(bx, by, bw, flipY - by);

      // Diagonal hazard stripes in FLIP zone
      ctx.strokeStyle = 'rgba(255, 59, 48, 0.26)';
      ctx.lineWidth = 4;
      for (let sy = by - bw; sy < flipY; sy += 14) {
        ctx.beginPath();
        ctx.moveTo(bx, sy);
        ctx.lineTo(bx + bw, sy + bw);
        ctx.stroke();
      }
    } else {
      // Latch coil: safe green cap
      ctx.fillStyle = 'rgba(30, 158, 90, 0.16)';
      ctx.fillRect(bx, by, bw, 28);
    }

    // Active charge fill bar
    const clampedCharge = Math.max(0, Math.min(1, charge));
    const fillH = bh * clampedCharge;
    if (fillH > 1) {
      const fillTop = by + bh - fillH;
      const fg = ctx.createLinearGradient(0, by + bh, 0, by);
      if (isN) {
        fg.addColorStop(0, '#ff8559');
        fg.addColorStop(0.65, '#ff2b3a');
        fg.addColorStop(1, '#d90429');
      } else {
        fg.addColorStop(0, '#3cc7ff');
        fg.addColorStop(0.65, '#1476ff');
        fg.addColorStop(1, '#0047cc');
      }
      ctx.fillStyle = fg;
      ctx.fillRect(bx, fillTop, bw, fillH);

      // Gloss highlight stripe down left side of bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(bx + 6, fillTop, 10, fillH);
    }

    ctx.restore();

    // Crisp FLIP threshold line & badge
    if (coil.canFlip) {
      const flipY = by + bh * (1 - coil.flipThreshold);
      const nearFlip = charge >= coil.flipThreshold - 0.14;
      ctx.strokeStyle = PALETTE.flipAlert;
      ctx.lineWidth = nearFlip ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(bx - 10, flipY);
      ctx.lineTo(bx + bw + 10, flipY);
      ctx.stroke();

      // Red FLIP pill badge directly above the line
      roundRectPath(ctx, gx + 18, flipY - 25, gw - 36, 20, 10);
      ctx.fillStyle = PALETTE.flipAlert;
      ctx.fill();
      ctx.font = `900 12px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FLIP', gx + gw * 0.5, flipY - 14.5);
    } else {
      roundRectPath(ctx, gx + 12, by + 6, gw - 24, 20, 10);
      ctx.fillStyle = PALETTE.accentGreen;
      ctx.fill();
      ctx.font = `800 11px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NO FLIP', gx + gw * 0.5, by + 16.5);
    }

    // Readout percentage & current pole badge below meter
    ctx.font = `800 19px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(clampedCharge * 100)}%`, gx + gw * 0.5, by + bh + 22);

    roundRectPath(ctx, gx + 14, by + bh + 40, gw - 28, 30, 15);
    ctx.fillStyle = isN ? PALETTE.poleN : PALETTE.poleS;
    ctx.fill();
    ctx.font = `900 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(isN ? 'POLE N (+)' : 'POLE S (−)', gx + gw * 0.5, by + bh + 55.5);

    ctx.restore();
  }

  // ---- SLIM TOP HUD BAR (END X/10 | HAMMER RED | RED X-Y YEL) ----
  function drawTopHud(state) {
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, VIEW.width, 44);
    ctx.fillStyle = PALETTE.hudBorder;
    ctx.fillRect(0, 43, VIEW.width, 1.5);

    const isCover = state.screen === SCREEN_COVER;
    const midY = 22;

    if (state.mode === MODE_PUZZLE && !isCover) {
      const puzzle = MAGNET_PUZZLES.find((p) => p.id === state.selectedPuzzleId) || MAGNET_PUZZLES[0];
      ctx.font = `900 16px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkDark;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const starCount = state.puzzleStars[puzzle.id] || 0;
      const starText = '★'.repeat(starCount) + '☆'.repeat(3 - starCount);
      ctx.fillText(
        `PUZZLE ${puzzle.id}/16  |  ${puzzle.name.toUpperCase()}  |  ${puzzle.category.toUpperCase()}  |  ${starText}`,
        VIEW.width * 0.5,
        midY,
      );
    } else {
      // Exact slim match HUD: END X/10 | HAMMER RED | RED X-Y YEL
      const hammerLabel = state.hammer === TEAM_RED ? 'RED' : 'YEL';
      const hammerColor = state.hammer === TEAM_RED ? PALETTE.redBodyMid : '#c2810a';

      ctx.textBaseline = 'middle';
      ctx.font = `900 17px ${FONT_DISPLAY}`;
      const centerX = VIEW.width * 0.5;

      // Left segment: END X/10
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillText(`END ${state.endNumber}/${ENDS_TOTAL}`, centerX - 118, midY);

      // Divider 1
      ctx.fillStyle = 'rgba(23, 36, 54, 0.25)';
      ctx.fillText('|', centerX - 96, midY);

      // Center segment: HAMMER RED/YEL
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.inkMuted;
      ctx.font = `800 15px ${FONT_DISPLAY}`;
      ctx.fillText('HAMMER', centerX - 38, midY);

      roundRectPath(ctx, centerX + 4, 9, 54, 26, 13);
      ctx.fillStyle = hammerColor;
      ctx.fill();
      ctx.font = `900 14px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(hammerLabel, centerX + 31, midY + 0.5);

      // Divider 2
      ctx.fillStyle = 'rgba(23, 36, 54, 0.25)';
      ctx.font = `900 17px ${FONT_DISPLAY}`;
      ctx.fillText('|', centerX + 76, midY);

      // Right segment: RED 5-4 YEL
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.redBodyMid;
      ctx.fillText(`RED ${state.scores.red}`, centerX + 94, midY);
      const redW = ctx.measureText(`RED ${state.scores.red}`).width;
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillText('-', centerX + 94 + redW + 8, midY);
      ctx.fillStyle = '#b97806';
      ctx.fillText(`${state.scores.yellow} YEL`, centerX + 94 + redW + 22, midY);
    }

    // Left / right utility badges (NEVER shown on cover shot!)
    if (!isCover) {
      // Menu toggle pill on top-left
      const mx = 18;
      const my = 7;
      const mw = 98;
      const mh = 30;
      roundRectPath(ctx, mx, my, mw, mh, 15);
      ctx.fillStyle = state.screen === SCREEN_MENU ? PALETTE.inkDark : 'rgba(23, 36, 54, 0.09)';
      ctx.fill();
      ctx.font = `800 13px ${FONT_DISPLAY}`;
      ctx.fillStyle = state.screen === SCREEN_MENU ? '#ffffff' : PALETTE.inkDark;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.screen === SCREEN_MENU ? 'CLOSE [M]' : 'MENU [M]', mx + mw * 0.5, my + mh * 0.5 + 0.5);
      addHit('toggle_menu', mx, my, mw, mh);

      // Remaining stones indicator on top-right (match mode)
      if (state.mode === MODE_MATCH) {
        const skip = getSkipById(state.selectedSkipId);
        ctx.font = `700 13px ${FONT_DISPLAY}`;
        ctx.fillStyle = PALETTE.inkMuted;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`vs ${skip.name}`, VIEW.width - 140, midY);

        // Red & Yellow stone pip counters
        for (let i = 0; i < STONES_PER_TEAM; i += 1) {
          ctx.beginPath();
          ctx.arc(VIEW.width - 118 + i * 13, midY - 6, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = i < state.redLeft ? PALETTE.redBodyMid : 'rgba(23, 36, 54, 0.14)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(VIEW.width - 118 + i * 13, midY + 7, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = i < state.yellowLeft ? PALETTE.yellowBodyMid : 'rgba(23, 36, 54, 0.14)';
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  // ---- COVER TITLE TOP-LEFT ON ICE (CONSTRAINED STRICTLY LEFT OF WOOD RAIL) ----
  function drawCoverTitle() {
    ctx.save();
    const tx = 28;
    const ty = 104;
    const railLeft = SHEET.left - 8;
    const maxW = Math.max(180, railLeft - tx - 20);

    // Crisp bright white outer halo for poster readability, constrained clear of left wood rail
    ctx.font = `900 48px ${FONT_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeText('POLEHOUSE', tx, ty, maxW);

    // Bold dark slate title with subtle warm depth
    ctx.fillStyle = '#122238';
    ctx.fillText('POLEHOUSE', tx, ty, maxW);

    // Split magnetic accent rule (N Red -> S Blue)
    const barW = Math.min(286, maxW);
    const barGrad = ctx.createLinearGradient(tx, 0, tx + barW, 0);
    barGrad.addColorStop(0, PALETTE.poleN);
    barGrad.addColorStop(0.5, '#ff8e47');
    barGrad.addColorStop(1, PALETTE.poleS);
    roundRectPath(ctx, tx, ty + 10, barW, 6, 3);
    ctx.fillStyle = barGrad;
    ctx.fill();

    // Clean mechanism lines strictly wrapped within maxW so they never cross the wood rail
    ctx.font = `800 17px ${FONT_DISPLAY}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    const nextY = drawStrokedWrappedText(
      ctx,
      'Sweep to charge your magnet pole.',
      tx,
      ty + 42,
      maxW,
      24,
      '#1d324d',
    );
    drawStrokedWrappedText(
      ctx,
      'Repel guards, drag rivals — risk the FLIP.',
      tx,
      nextY + 4,
      maxW,
      24,
      '#2c4666',
    );

    ctx.restore();
  }

  // ---- LEFT FLANK COIL SELECTOR + LEGEND DURING LIVE PLAY ----
  function drawPlayCoilSidebar(state) {
    if (state.screen !== SCREEN_PLAY) return;

    ctx.save();
    let topY = 60;
    const sx = 24;
    const sw = 246;

    // In Puzzle mode, show compact goal brief above coil selector
    if (state.mode === MODE_PUZZLE) {
      const puzzle = MAGNET_PUZZLES.find((p) => p.id === state.selectedPuzzleId) || MAGNET_PUZZLES[0];
      roundRectPath(ctx, sx, topY, sw, 86, 14);
      ctx.fillStyle = PALETTE.panelBg;
      ctx.fill();
      ctx.strokeStyle = PALETTE.hudBorder;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.font = `900 13px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.accentWarm;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`PUZZLE ${puzzle.id}/16 · ${puzzle.name.toUpperCase()}`, sx + 12, topY + 10, sw - 24);

      ctx.font = `600 12px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkDark;
      drawWrappedText(ctx, puzzle.brief, sx + 12, topY + 29, sw - 24, 15.5);
      topY += 96;
    }

    // 5 Pole Coils Selector Card
    const cardH = 304;
    roundRectPath(ctx, sx, topY, sw, cardH, 16);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = `900 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLE COILS  [KEYS 1-5]', sx + 12, topY + 20);

    for (let i = 0; i < POLE_COILS.length; i += 1) {
      const coil = POLE_COILS[i];
      const cy = topY + 38 + i * 51;
      const selected = coil.id === state.selectedCoilId;

      roundRectPath(ctx, sx + 8, cy, sw - 16, 44, 11);
      ctx.fillStyle = selected ? '#172436' : 'rgba(232, 242, 250, 0.85)';
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = coil.accent;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      addHit('select_coil', sx + 8, cy, sw - 16, 44, { coilId: coil.id });

      // Key badge
      roundRectPath(ctx, sx + 15, cy + 9, 24, 26, 7);
      ctx.fillStyle = coil.accent;
      ctx.fill();
      ctx.font = `900 13px ${FONT_MONO}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(coil.key, sx + 27, cy + 22.5);

      // Coil name & short trait
      ctx.textAlign = 'left';
      ctx.font = `800 14px ${FONT_DISPLAY}`;
      ctx.fillStyle = selected ? '#ffffff' : PALETTE.inkDark;
      ctx.fillText(coil.name, sx + 47, cy + 16);

      ctx.font = `600 11.5px ${FONT_DISPLAY}`;
      ctx.fillStyle = selected ? 'rgba(255,255,255,0.82)' : PALETTE.inkMuted;
      ctx.fillText(coil.shortTag, sx + 47, cy + 32);

      // Mini field pattern swatch on right edge of pill
      ctx.save();
      ctx.strokeStyle = selected ? '#ffffff' : coil.colorN;
      ctx.lineWidth = 2;
      if (coil.pattern === 'dashed') ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(sx + sw - 26, cy + 22, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (coil.pattern === 'double' || coil.pattern === 'pulse') {
        ctx.beginPath();
        ctx.arc(sx + sw - 26, cy + 22, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Compact Pole & Legend Box below coils
    const legY = topY + cardH + 10;
    roundRectPath(ctx, sx, legY, sw, 128, 16);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Quick clickable Pole & Curl toggles
    const btnW = (sw - 22) * 0.5;
    const poleIsN = state.playerPole === POLE_N;
    roundRectPath(ctx, sx + 8, legY + 10, btnW, 30, 10);
    ctx.fillStyle = poleIsN ? PALETTE.poleN : PALETTE.poleS;
    ctx.fill();
    ctx.font = `800 12.5px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`POLE [F]: ${poleIsN ? 'N' : 'S'}`, sx + 8 + btnW * 0.5, legY + 25.5);
    addHit('toggle_pole', sx + 8, legY + 10, btnW, 30);

    roundRectPath(ctx, sx + 14 + btnW, legY + 10, btnW, 30, 10);
    ctx.fillStyle = '#2c415c';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`CURL [C]: ${state.playerCurl > 0 ? 'IN' : 'OUT'}`, sx + 14 + btnW * 1.5, legY + 25.5);
    addHit('toggle_curl', sx + 14 + btnW, legY + 10, btnW, 30);

    // Clear 2-line Magnet Rule Legend
    ctx.textAlign = 'left';
    ctx.font = `800 12.5px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.poleN;
    ctx.fillText('● SAME POLE (N+N / S+S)', sx + 12, legY + 60);
    ctx.font = `700 12px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fillText('   REPELS guards & rivals outward', sx + 12, legY + 76);

    ctx.font = `800 12.5px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.poleS;
    ctx.fillText('● OPPOSITE (N+S)', sx + 12, legY + 98);
    ctx.font = `700 12px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fillText('   DRAGS rivals off or pulls in', sx + 12, legY + 114);

    ctx.restore();
  }

  function formatDistanceFromPin(distPx) {
    // 12-foot ring radius (HOUSE.r12) equals 6 feet (72 inches) from pin
    const totalInches = Math.max(1, Math.round((distPx / HOUSE.r12) * 72));
    const feet = Math.floor(totalInches / 12);
    const inches = totalInches % 12;
    if (feet === 0) return `${inches} in from pin`;
    if (inches === 0) return `${feet} ft from pin`;
    return `${feet} ft ${inches} in from pin`;
  }

  // ---- DISTANCE MEASUREMENT RINGS & END-OF-END SCORING OVERLAY ----
  function drawEndOverlay(state) {
    if (state.screen !== SCREEN_END && state.screen !== SCREEN_GAMEOVER) return;
    const res = state.lastEndResult;
    if (!res) return;

    // 1. Crisp dashed distance measurement rings around the house button!
    ctx.save();
    for (let i = 0; i < res.scoringStones.length; i += 1) {
      const entry = res.scoringStones[i];
      const color = entry.team === TEAM_RED ? PALETTE.redBodyMid : '#d99306';
      ctx.beginPath();
      ctx.arc(HOUSE.x, HOUSE.y, entry.dist, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small rank badge beside counting stone
      const bx = entry.stone.x + 28;
      const by = entry.stone.y - 28;
      ctx.beginPath();
      ctx.arc(bx, by, 13, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.font = `900 12px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${i + 1}`, bx, by + 0.5);
    }

    if (res.stopper) {
      ctx.beginPath();
      ctx.arc(HOUSE.x, HOUSE.y, res.stopper.dist, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(23, 36, 54, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // 2. Clean scoring summary card strictly left of the left wood rail (x=22..356, rail at 376!)
    const px = 22;
    const py = 128;
    const pw = 334;
    const ph = state.screen === SCREEN_GAMEOVER ? 356 : 316;

    ctx.save();
    // Soft shadow
    roundRectPath(ctx, px + 4, py + 6, pw, ph, 20);
    ctx.fillStyle = 'rgba(24, 40, 62, 0.16)';
    ctx.fill();

    roundRectPath(ctx, px, py, pw, ph, 20);
    ctx.fillStyle = 'rgba(255, 253, 248, 0.95)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = px + pw * 0.5;

    if (state.mode === MODE_PUZZLE) {
      ctx.font = `800 13px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.inkMuted;
      ctx.fillText(`PUZZLE ${res.puzzleId}/16 · ${res.puzzleName.toUpperCase()}`, cx, py + 32, pw - 28);

      roundRectPath(ctx, px + 24, py + 54, pw - 48, 54, 16);
      ctx.fillStyle = res.puzzlePassed ? PALETTE.accentGreen : PALETTE.redBodyMid;
      ctx.fill();
      ctx.font = `900 24px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(res.puzzlePassed ? 'PUZZLE CLEARED!' : 'TRY AGAIN', cx, py + 82);

      // Stars row
      ctx.font = `900 32px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#f2b11a';
      const starStr = '★'.repeat(res.puzzleStars) + '☆'.repeat(3 - res.puzzleStars);
      ctx.fillText(starStr, cx, py + 140);

      ctx.font = `700 14.5px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkDark;
      drawWrappedText(ctx, res.puzzleReason, px + 22, py + 172, pw - 44, 19, 'center');
    } else if (state.screen === SCREEN_GAMEOVER) {
      const redWon = state.scores.red > state.scores.yellow;
      const tied = state.scores.red === state.scores.yellow;
      ctx.font = `800 13px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.inkMuted;
      ctx.fillText(`10-END MATCH · vs ${getSkipById(state.selectedSkipId).name.toUpperCase()}`, cx, py + 32, pw - 24);

      roundRectPath(ctx, px + 22, py + 54, pw - 44, 58, 16);
      ctx.fillStyle = redWon ? PALETTE.redBodyMid : tied ? PALETTE.accentWarm : '#c48208';
      ctx.fill();
      ctx.font = `900 24px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(redWon ? 'RED WINS MATCH!' : tied ? 'MATCH DRAWN!' : 'YELLOW WINS MATCH', cx, py + 84, pw - 56);

      ctx.font = `900 32px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillText(`RED ${state.scores.red}  –  ${state.scores.yellow} YEL`, cx, py + 150);

      ctx.font = `700 14px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkMuted;
      ctx.fillText(`Last End: ${res.winner ? `${res.winner.toUpperCase()} +${res.points}` : 'Blank End (0)'}`, cx, py + 194);
    } else {
      ctx.font = `800 13.5px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.inkMuted;
      ctx.fillText(`END ${state.endNumber} OF ${ENDS_TOTAL} COMPLETE`, cx, py + 32);

      const bannerBg = res.winner === TEAM_RED
        ? PALETTE.redBodyMid
        : res.winner === TEAM_YELLOW
          ? '#c48208'
          : '#4c5f76';
      const bannerText = res.winner === TEAM_RED
        ? `RED SCORES +${res.points}`
        : res.winner === TEAM_YELLOW
          ? `YELLOW SCORES +${res.points}`
          : 'BLANK END · 0 PTS';

      roundRectPath(ctx, px + 22, py + 54, pw - 44, 58, 16);
      ctx.fillStyle = bannerBg;
      ctx.fill();
      ctx.font = `900 25px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(bannerText, cx, py + 84);

      ctx.font = `900 26px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillText(`RED ${state.scores.red}  –  ${state.scores.yellow} YEL`, cx, py + 146);

      ctx.font = `700 14.5px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.inkMuted;
      const nh = res.nextHammer === TEAM_RED ? 'RED' : 'YELLOW';
      ctx.fillText(`End ${state.endNumber + 1} Hammer: ${nh}`, cx, py + 182);

      if (res.scoringStones.length > 0) {
        const distLabel = formatDistanceFromPin(res.scoringStones[0].dist);
        ctx.font = `600 13.5px ${FONT_DISPLAY}`;
        ctx.fillText(`Shot rock: ${distLabel}`, cx, py + 206);
      }
    }

    // Action buttons at bottom of End card
    const btnY = py + ph - 64;
    roundRectPath(ctx, px + 20, btnY, 174, 42, 12);
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fill();
    ctx.font = `800 13.5px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    const nextLabel = state.screen === SCREEN_GAMEOVER
      ? 'PLAY AGAIN [SPACE]'
      : state.mode === MODE_PUZZLE
        ? (res.puzzlePassed ? 'NEXT PUZZLE [SPACE]' : 'RETRY [SPACE]')
        : `END ${state.endNumber + 1} [SPACE]`;
    ctx.fillText(nextLabel, px + 20 + 87, btnY + 21.5);
    addHit('next_action', px + 20, btnY, 174, 42);

    roundRectPath(ctx, px + 204, btnY, 110, 42, 12);
    ctx.fillStyle = 'rgba(23, 36, 54, 0.10)';
    ctx.fill();
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fillText('MENU [M]', px + 204 + 55, btnY + 21.5);
    addHit('toggle_menu', px + 204, btnY, 110, 42);

    ctx.restore();
  }

  // ---- COMPACT TRANSLUCENT MENU PANEL STRICTLY LEFT OF WOOD RAIL ----
  function drawMenuPanel(state) {
    if (state.screen !== SCREEN_MENU) return;

    const px = 16;
    const py = 52;
    const pw = 346;
    const ph = 612;

    ctx.save();
    // Soft translucent frosted glass panel on left flank (ends at x=362, clear of rail at x=376!)
    roundRectPath(ctx, px, py, pw, ph, 18);
    ctx.fillStyle = 'rgba(255, 253, 249, 0.93)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(176, 152, 118, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `900 20px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fillText('POLEHOUSE', px + 14, py + 23);

    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.fillText('10 ENDS · 12 SKIPS · 5 COILS · 16 PUZZLES', px + 14, py + 41);

    // Quick Start Match & Resume buttons on top-right of panel
    roundRectPath(ctx, px + 206, py + 11, 68, 26, 9);
    ctx.fillStyle = PALETTE.redBodyMid;
    ctx.fill();
    ctx.font = `800 11px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('10-END', px + 240, py + 24.5);
    addHit('start_match', px + 206, py + 11, 68, 26);

    roundRectPath(ctx, px + 280, py + 11, 52, 26, 9);
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PLAY', px + 306, py + 24.5);
    addHit('toggle_menu', px + 280, py + 11, 52, 26);

    // Section 1: 12 RIVAL SKIPS (2 cols x 6 rows = all 12 visible cleanly!)
    let sy = py + 62;
    ctx.textAlign = 'left';
    ctx.font = `900 11px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.fillText('12 RIVAL SKIPS (CLICK FOR 10-END MATCH)', px + 14, sy);
    sy += 12;

    const colW = 156;
    const rowH = 27;
    for (let i = 0; i < RIVAL_SKIPS.length; i += 1) {
      const sk = RIVAL_SKIPS[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = px + 13 + col * (colW + 8);
      const by = sy + row * (rowH + 4);
      const sel = state.mode === MODE_MATCH && state.selectedSkipId === sk.id;
      const skCoil = getCoilById(sk.coilId);

      roundRectPath(ctx, bx, by, colW, rowH, 8);
      ctx.fillStyle = sel ? '#172436' : 'rgba(232, 243, 251, 0.88)';
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = PALETTE.redBodyMid;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      addHit('select_skip', bx, by, colW, rowH, { skipId: sk.id });

      ctx.font = `800 10.8px ${FONT_DISPLAY}`;
      ctx.fillStyle = sel ? '#ffffff' : PALETTE.inkDark;
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}. ${sk.name}`, bx + 7, by + 14, 96);

      // Coil initial + difficulty tier dots on right
      ctx.font = `700 9px ${FONT_MONO}`;
      ctx.fillStyle = sel ? '#ffd269' : skCoil.accent;
      ctx.textAlign = 'right';
      ctx.fillText(`${skCoil.name.slice(0, 3).toUpperCase()} ${'●'.repeat(sk.tier)}`, bx + colW - 6, by + 14);
    }

    // Section 2: 5 POLE COILS (5 sleek chips in one row + active trait line)
    sy += 6 * (rowH + 4) + 14;
    ctx.textAlign = 'left';
    ctx.font = `900 11px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.fillText('5 POLE COILS (KEYS 1-5)', px + 14, sy);
    sy += 12;

    const chipW = 61;
    for (let i = 0; i < POLE_COILS.length; i += 1) {
      const coil = POLE_COILS[i];
      const cx = px + 12.5 + i * (chipW + 4);
      const sel = state.selectedCoilId === coil.id;

      roundRectPath(ctx, cx, sy, chipW, 38, 9);
      ctx.fillStyle = sel ? coil.accent : 'rgba(232, 243, 251, 0.90)';
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = PALETTE.inkDark;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      addHit('select_coil', cx, sy, chipW, 38, { coilId: coil.id });

      ctx.textAlign = 'center';
      ctx.font = `900 10.5px ${FONT_MONO}`;
      ctx.fillStyle = sel ? 'rgba(255,255,255,0.9)' : coil.accent;
      ctx.fillText(`[${coil.key}]`, cx + chipW * 0.5, sy + 12);

      ctx.font = `800 9.8px ${FONT_DISPLAY}`;
      ctx.fillStyle = sel ? '#ffffff' : PALETTE.inkDark;
      ctx.fillText(coil.name, cx + chipW * 0.5, sy + 27, chipW - 6);
    }

    const activeCoil = getCoilById(state.selectedCoilId);
    ctx.textAlign = 'left';
    ctx.font = `700 10.8px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkDark;
    ctx.fillText(`${activeCoil.name}: ${activeCoil.summary}`, px + 14, sy + 52, pw - 28);

    // Section 3: 16 MAGNET PUZZLES (4 cols x 4 rows = all 16 visible!)
    sy += 70;
    ctx.font = `900 11px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.inkMuted;
    ctx.fillText('16 MAGNET PUZZLES (SINGLE-SHOT · 1-3 STARS)', px + 14, sy);
    sy += 12;

    const pColW = 76.5;
    const pRowH = 42;
    for (let i = 0; i < MAGNET_PUZZLES.length; i += 1) {
      const pz = MAGNET_PUZZLES[i];
      const col = i % 4;
      const row = Math.floor(i / 4);
      const bx = px + 12.5 + col * (pColW + 5);
      const by = sy + row * (pRowH + 5);
      const sel = state.mode === MODE_PUZZLE && state.selectedPuzzleId === pz.id;
      const stars = state.puzzleStars[pz.id] || 0;

      roundRectPath(ctx, bx, by, pColW, pRowH, 8);
      ctx.fillStyle = sel ? '#172436' : 'rgba(232, 243, 251, 0.90)';
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = PALETTE.accentWarm;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      addHit('select_puzzle', bx, by, pColW, pRowH, { puzzleId: pz.id });

      ctx.textAlign = 'left';
      ctx.font = `900 10px ${FONT_MONO}`;
      ctx.fillStyle = sel ? '#ffd269' : PALETTE.accentWarm;
      ctx.fillText(`#${pz.id}`, bx + 5, by + 11);

      ctx.textAlign = 'right';
      ctx.font = `800 10px ${FONT_DISPLAY}`;
      ctx.fillStyle = stars > 0 ? '#eab308' : (sel ? 'rgba(255,255,255,0.35)' : 'rgba(23,36,54,0.22)');
      ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), bx + pColW - 4, by + 11);

      ctx.textAlign = 'left';
      ctx.font = `700 9.8px ${FONT_DISPLAY}`;
      ctx.fillStyle = sel ? '#ffffff' : PALETTE.inkDark;
      ctx.fillText(PUZZLE_SHORT_NAMES[i] || pz.name.slice(0, 11), bx + 5, by + 29, pColW - 9);
    }

    ctx.restore();
  }

  // ---- BOTTOM HELP LINE & TRANSIENT EVENT BANNER ----
  function drawHelpAndBanner(state) {
    if (state.screen === SCREEN_COVER) return;

    // Slim bottom help line
    ctx.save();
    const helpText = 'Drag stone to aim & throw  ·  Hold mouse to sweep & charge  ·  1-5 Coil  ·  F Pole  ·  C Curl  ·  R Restart  ·  Space Next  ·  M Menu';
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    const tw = ctx.measureText(helpText).width + 32;
    const hx = (VIEW.width - tw) * 0.5;
    const hy = VIEW.height - 32;
    roundRectPath(ctx, hx, hy, tw, 24, 12);
    ctx.fillStyle = 'rgba(255, 252, 246, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.inkDark;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(helpText, VIEW.width * 0.5, hy + 12.5);

    // Transient event banner (e.g. POLE FLIPPED!) centered below top HUD
    if (state.bannerText && state.bannerTimer > 0 && state.screen === SCREEN_PLAY) {
      ctx.font = `900 15px ${FONT_DISPLAY}`;
      const bw = ctx.measureText(state.bannerText).width + 34;
      const bx = (VIEW.width - bw) * 0.5;
      const by = 52;
      const isFlip = state.bannerText.includes('FLIP');
      roundRectPath(ctx, bx, by, bw, 30, 15);
      ctx.fillStyle = isFlip ? PALETTE.flipAlert : 'rgba(23, 36, 54, 0.90)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.bannerText, VIEW.width * 0.5, by + 15.5);
    }

    ctx.restore();
  }

  function drawStrokedWrappedText(context, text, x, y, maxW, lineH, fillStyle) {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    context.textAlign = 'left';
    context.fillStyle = fillStyle;
    for (let i = 0; i < words.length; i += 1) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (context.measureText(test).width > maxW && line) {
        context.strokeText(line, x, cy, maxW);
        context.fillText(line, x, cy, maxW);
        line = words[i];
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) {
      context.strokeText(line, x, cy, maxW);
      context.fillText(line, x, cy, maxW);
      cy += lineH;
    }
    return cy;
  }

  function drawWrappedText(context, text, x, y, maxW, lineH, align = 'left') {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    context.textAlign = align;
    const drawX = align === 'center' ? x + maxW * 0.5 : x;
    for (let i = 0; i < words.length; i += 1) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (context.measureText(test).width > maxW && line) {
        context.fillText(line, drawX, cy);
        line = words[i];
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) context.fillText(line, drawX, cy);
  }

  // ---- MAIN FRAME DRAW ----
  function draw(state) {
    hitRegions.length = 0;

    // 1. Full-bleed bright luminous ice fills 100% viewport (zero dark margins!)
    drawFullBleedBackdrop();

    // 2. Transform into logical 1280x720 coordinate space
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    // 3. Sheet lines + large upper-center house
    drawSheet();

    // 4. Ice sweep trail & stone motion streaks
    drawTrails(state.sim);

    // 5. Magnetic field arcs (deforming around repelled & attracted stones)
    drawMagneticField(state);

    // 6. All active stones on the sheet
    for (let i = 0; i < state.sim.stones.length; i += 1) {
      const s = state.sim.stones[i];
      if (s.active) drawStone(s, false);
    }

    // 7. Ready stone & drag aim preview
    drawAimAndReadyStone(state);

    // 8. Active sweeping broom
    drawBroom(state.sweepVisual, state.sim);

    // 9. REPEL / DRAG callout tags
    drawInteractionTags(state);

    // 10. Right-side big vertical CHARGE gauge
    drawChargeGauge(state);

    // 11. Cover title (top-left on ice) OR Play coil sidebar OR End overlay OR Menu panel
    if (state.screen === SCREEN_COVER) {
      drawCoverTitle();
    } else if (state.screen === SCREEN_PLAY) {
      drawPlayCoilSidebar(state);
    } else if (state.screen === SCREEN_END || state.screen === SCREEN_GAMEOVER) {
      drawEndOverlay(state);
    } else if (state.screen === SCREEN_MENU) {
      drawMenuPanel(state);
    }

    // 12. Slim Top HUD + Bottom Help Line
    drawTopHud(state);
    drawHelpAndBanner(state);
  }

  resize();
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', resize);
  }

  return {
    draw,
    resize,
    screenToLogical,
    hitTest,
  };
}
