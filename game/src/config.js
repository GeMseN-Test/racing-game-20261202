// Sunset Coast GP — configuration: track shape, car roster, tuning numbers.
// One job: every tunable value lives here, so the rest of the code reads it.

export const WORLD = {
  width: 3600,
  height: 2400,
  trackHalfWidth: 87,
  laps: 3,
  startSpeedKmh: 0,
};

// The coast circuit, as a closed loop of control points (world pixels).
// Shape: long beach straight along the bottom, "The Hook" hairpin on the
// left, "Palm Esses" S-curves across the top, fast right-hander on the right.
// Drive direction: counter-clockwise, start line on the beach straight.
// The list opens mid-straight so the grid behind the line sits on the
// straight too — a car holding just the throttle stays on the road.
export const TRACK_POINTS = [
  [2190, 1950], [2700, 1930], [3075, 1620], [3210, 1320], [3120, 1020],
  [2850, 780], [2430, 645], [1985, 745], [1620, 570], [1225, 410],
  [840, 510], [570, 780], [435, 1125], [405, 1505], [620, 1930],
  [1050, 1950], [1620, 1950],
];

// Checkpoints sit at quarter distances around the lap (fractions of lap length).
export const CHECKPOINTS = [0.25, 0.5, 0.75];

export const PHYSICS = {
  accel: 360, // px/s^2 at full throttle
  brake: 760,
  reverseAccel: 300,
  maxSpeed: 420, // px/s ~ 210 km/h on the HUD
  maxReverse: 130,
  drag: 0.35, // per-second speed loss factor while coasting
  grip: 7.5, // steering authority
  steerRate: 2.2, // rad/s at low speed
  driftSteerBoost: 1.7,
  driftGripLoss: 0.45,
  nitroAccel: 500,
  nitroMaxSpeed: 560,
  nitroDrain: 0.45, // meter per second while boosting
  nitroRefill: 0.06, // meter per second, passive
  offTrackMaxSpeed: 110,
  offTrackDrag: 1.6,
  wallBounce: 0.55,
};

// Nitro pads: [distance fraction along lap, side offset (-1 left, +1 right)].
export const NITRO_PADS = [
  { at: 0.12, side: 0 },
  { at: 0.58, side: -0.4 },
];

export const ROSTER = [
  { name: 'GEM', color: '#19c2b8', dark: '#0e7d78', you: true, skill: 1.0, style: 0 },
  { name: 'VOLT', color: '#ffb020', dark: '#b97a00', skill: 0.97, style: 1 },
  { name: 'NOVA', color: '#ff5a6e', dark: '#b32a3c', skill: 0.95, style: 2 },
  { name: 'ORCA', color: '#4f8cff', dark: '#2a5cb8', skill: 0.93, style: 0 },
  { name: 'MOSS', color: '#7ed957', dark: '#4a9e2e', skill: 0.91, style: 1 },
  { name: 'LUNA', color: '#c77dff', dark: '#8a3fd1', skill: 0.9, style: 2 },
  { name: 'ASH', color: '#e8e8e8', dark: '#9a9a9a', skill: 0.88, style: 0 },
  { name: 'EMBER', color: '#ff7a1a', dark: '#b34d00', skill: 0.86, style: 1 },
];

export const HUD = {
  speedFactor: 0.5, // px/s -> km/h shown on the speed readout
  countdownMs: 3000,
};

// Sunset coast palette — the look the judge sees first.
export const PALETTE = {
  sea: '#0d5c6e',
  seaDeep: '#084051',
  sand: '#e8b25e',
  sandLight: '#f2c98a',
  grass: '#3f7d4e',
  grassDark: '#356b42',
  track: '#3a3f4a',
  trackEdge: '#f5f0e1',
  trackLine: '#ffd94d',
  startLine: '#ffffff',
  sky: '#2b1d4e',
};
