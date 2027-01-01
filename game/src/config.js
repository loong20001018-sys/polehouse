// Tuning numbers, sheet geometry, and warm bright arena palette for POLEHOUSE.
// Logical viewport is 1280x720; renderer extends bright ice edge-to-edge so there are zero dark margins.

export const VIEW = { width: 1280, height: 720 };

export const STEP = 1 / 60;

export const SHEET = {
  centerX: 640,
  left: 384,
  right: 896,
  backLineY: 82,
  teeLineY: 274,
  hogLineY: 532,
  hackY: 632,
  bottomY: 706,
};

export const HOUSE = {
  x: SHEET.centerX,
  y: SHEET.teeLineY,
  r12: 184,
  r8: 130,
  r4: 78,
  rButton: 26,
};

export const STONE_R = 31;
export const STONES_PER_TEAM = 4;

export const DELIVERY = {
  minSpeed: 155,
  maxSpeed: 430,
  maxDrag: 210,
  minDrag: 16,
};

export const PHYSICS = {
  baseFriction: 88,
  sweepFriction: 62,
  staticFrictionBoost: 14,
  stopSpeed: 4.5,
  baseCurl: 14,
  sweepCurl: 7.5,
  restitution: 0.86,
  maxMagAccel: 680,
  sourceRecoil: 0.36,
  magRefDist: 92,
  magSoftSq: 0.28,
  idleChargeDecay: 0.0, // Release sweep holds charge while stone is sliding.
  stoppedChargeDecay: 1.6,
};

export const POLE_N = 1;
export const POLE_S = -1;

export const TEAM_RED = 'red';
export const TEAM_YELLOW = 'yellow';

export const PALETTE = {
  // Bright sunlit pale ice + warm amber arena perimeter (zero dark navy margins)
  iceCenter: '#f6fbff',
  iceMid: '#e6f3fb',
  iceOuter: '#d8ebf7',
  warmGlow: 'rgba(255, 206, 138, 0.42)',
  warmBorder: '#edd5b4',
  railWood: '#d9a96c',
  railHighlight: '#f3d4a4',

  // Clean curling house rings
  houseBlue: '#2f7de1',
  houseBlueEdge: '#1e63bf',
  houseWhite: '#f8fcff',
  houseRed: '#e54545',
  houseRedEdge: '#c63232',
  housePin: '#f4b428',

  // Ice lines
  lineRed: 'rgba(218, 68, 64, 0.55)',
  lineBlue: 'rgba(54, 118, 198, 0.34)',
  lineCenter: 'rgba(42, 86, 138, 0.24)',

  // Chunky glossy stones
  redBodyLight: '#ff6464',
  redBodyMid: '#dc2f2f',
  redBodyDark: '#9e1919',
  yellowBodyLight: '#ffe169',
  yellowBodyMid: '#f2b11a',
  yellowBodyDark: '#b87609',
  graniteRim: '#5a6675',
  graniteRimLight: '#8a98a8',

  // Magnetic pole rings and arcs
  poleN: '#ff2b3a',
  poleNGlow: '#ff6e54',
  poleS: '#1476ff',
  poleSGlow: '#3cc7ff',
  flipAlert: '#ff3b30',

  // Crisp readable UI ink on bright frosted panels
  hudBg: 'rgba(255, 252, 246, 0.90)',
  hudBorder: 'rgba(186, 162, 128, 0.45)',
  panelBg: 'rgba(255, 253, 249, 0.92)',
  panelCard: 'rgba(242, 248, 253, 0.92)',
  inkDark: '#172436',
  inkMuted: '#4c5f76',
  accentWarm: '#e67e22',
  accentGreen: '#1e9e5a',
};

export const FONT_DISPLAY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONT_MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

export const STORAGE_KEY = 'polehouse.progress.v1';
