// Track geometry: the coast circuit as a closed Catmull-Rom spline.
// One job: turn control points into a dense centerline and answer every
// "where on the track is this?" question (progress, lateral offset, curvature).

import { TRACK_POINTS, CHECKPOINTS, WORLD, NITRO_PADS } from './config.js';

// Number of samples around the closed loop; dense enough that the polyline
// reads as a smooth curve and nearest-point lookups stay cheap.
const SAMPLES = 900;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const steps = Math.ceil(SAMPLES / n);
    for (let s = 0; s < steps; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Cumulative distance along the loop, plus a tangent per sample.
  const dist = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const lapLength = dist[samples.length];
  const tangents = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  });
  // Curvature ahead: how sharply the track turns a given distance on.
  const curvature = samples.map((_, i) => {
    const ahead = tangents[(i + 26) % samples.length];
    const here = tangents[i];
    const dot = Math.max(-1, Math.min(1, here[0] * ahead[0] + here[1] * ahead[1]));
    return Math.acos(dot);
  });
  return {
    samples,
    dist,
    tangents,
    curvature,
    lapLength,
    count: samples.length,
    checkpoints: CHECKPOINTS.map((f) => Math.floor(f * samples.length)),
    pads: NITRO_PADS.map((p) => {
      const idx = Math.floor(p.at * samples.length) % samples.length;
      const [cx, cy] = samples[idx];
      const [tx, ty] = tangents[idx];
      // Pad sits across the road, offset to one side.
      const nx = -ty;
      const ny = tx;
      return { x: cx + nx * p.side * WORLD.trackHalfWidth * 0.5, y: cy + ny * p.side * WORLD.trackHalfWidth * 0.5, index: idx, taken: false };
    }),
  };
}

// Nearest centerline sample to (x, y), searching a window around `hint` so a
// car that just crossed the line never snaps to the far side of the loop.
// Returns { index, lateral, along } where lateral is signed distance from the
// centerline (positive = left of driving direction) and along is metres.
export function nearestOnTrack(track, x, y, hint) {
  const n = track.count;
  const window = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % n) + n) % n;
    const dx = track.samples[i][0] - x;
    const dy = track.samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const [cx, cy] = track.samples[best];
  const [tx, ty] = track.tangents[best];
  const lateral = (x - cx) * -ty + (y - cy) * tx;
  return { index: best, lateral, along: track.dist[best], dist: Math.sqrt(bestD) };
}

// Point on the centerline a given distance ahead of sample `index`.
export function pointAhead(track, index, metres) {
  const n = track.count;
  const step = track.lapLength / n;
  const i = (index + Math.round(metres / step)) % n;
  return { x: track.samples[i][0], y: track.samples[i][1], index: i };
}

// Signed progress delta between two sample indices (handles the wrap).
export function indexDelta(track, from, to) {
  const n = track.count;
  let d = (to - from) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}
