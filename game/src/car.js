// Car physics: one car, one job — throttle, brake, steering, drift, nitro,
// sand and wall scrape. No rendering here, no input here, just motion.

import { PHYSICS, WORLD } from './config.js';
import { nearestOnTrack, indexDelta } from './track.js';

export function makeCar(rosterEntry, x, y, angle, trackIndex) {
  return {
    name: rosterEntry.name,
    color: rosterEntry.color,
    dark: rosterEntry.dark,
    style: rosterEntry.style ?? 0,
    you: !!rosterEntry.you,
    skill: rosterEntry.skill,
    x,
    y,
    angle,
    speed: 0,
    trackIndex,
    lateral: 0,
    lap: 1,
    checkpoints: 0,
    totalProgress: 0,
    nitro: 1,
    boosting: false,
    drifting: false,
    offTrack: false,
    scraping: false,
    wrongWay: false,
    finished: false,
    finishTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    lapStartTime: 0,
    steerVisual: 0,
    // per-frame input, set by the driver (player or AI) before step()
    throttle: 0,
    brake: 0,
    steer: 0,
    drift: false,
    nitroKey: false,
  };
}

// One fixed step (dt seconds). Pure motion + track contact.
export function stepCar(car, track, dt) {
  const P = PHYSICS;
  const boosting = car.nitroKey && car.nitro > 0.05 && car.speed > 60;
  car.boosting = boosting;
  if (boosting) car.nitro = Math.max(0, car.nitro - P.nitroDrain * dt);
  else car.nitro = Math.min(1, car.nitro + P.nitroRefill * dt);

  const maxSpeed = boosting ? P.nitroMaxSpeed : P.maxSpeed;
  if (car.throttle > 0) {
    car.speed += (boosting ? P.nitroAccel : P.accel) * car.throttle * dt;
  }
  if (car.brake > 0) {
    car.speed -= P.brake * car.brake * dt;
    if (car.speed < 0) car.speed = Math.max(car.speed, -P.maxReverse);
  }
  if (car.throttle <= 0 && car.brake <= 0) {
    car.speed -= car.speed * P.drag * dt;
  }
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 900 * dt);
  if (car.speed < -P.maxReverse) car.speed = -P.maxReverse;

  // Steering fades at speed so the car stays controllable on the straight.
  const speedFactor = 1 / (1 + Math.abs(car.speed) / 260);
  const steerRate = P.steerRate * speedFactor * (car.drifting ? P.driftSteerBoost : 1);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += car.steer * steerRate * dir * dt;
  car.steerVisual += (car.steer - car.steerVisual) * Math.min(1, dt * 10);

  const drifting = car.drift && Math.abs(car.speed) > 180 && Math.abs(car.steer) > 0.3;
  car.drifting = drifting;

  // Velocity follows the heading, with a sideways slide while drifting.
  const slide = drifting ? P.driftGripLoss : 0;
  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  const px = -Math.sin(car.angle);
  const py = Math.cos(car.angle);
  const lateralSpeed = (car.slideV ?? 0) + (drifting ? car.steer * 90 * dt : 0);
  car.slideV = lateralSpeed * (1 - Math.min(1, dt * (drifting ? 1.2 : 6)));
  car.x += (vx + px * car.slideV * slide) * dt;
  car.y += (vy + py * car.slideV * slide) * dt;

  // Where are we on the track?
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  const half = WORLD.trackHalfWidth;
  car.offTrack = Math.abs(near.lateral) > half;
  car.scraping = Math.abs(near.lateral) > half + 16;
  if (car.offTrack) {
    const drag = car.scraping ? P.offTrackDrag * 1.6 : P.offTrackDrag;
    car.speed -= car.speed * drag * dt;
    if (Math.abs(car.speed) > P.offTrackMaxSpeed && car.speed > 0) {
      car.speed = Math.max(P.offTrackMaxSpeed, car.speed - 500 * dt);
    }
  }
  if (car.scraping) {
    // Push the car back onto the road and bleed speed: a scrape, not a wall.
    const [tx, ty] = track.tangents[near.index];
    const nx = -ty;
    const ny = tx;
    const over = Math.abs(near.lateral) - (half + 16);
    const sign = near.lateral > 0 ? 1 : -1;
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    car.speed *= 1 - Math.min(0.5, P.wallBounce * dt * 4);
  }
  return near;
}

// Lap + checkpoint bookkeeping. `now` is race time in seconds.
// Returns 'lap' when a lap completes, 'checkpoint' when one is passed.
export function updateLap(car, track, now) {
  const n = track.count;
  const idx = car.trackIndex;
  // Unwrapped progress: total samples travelled since the start line.
  let delta = indexDelta(track, car.prevIndex ?? idx, idx);
  car.prevIndex = idx;
  if (Math.abs(delta) > n / 4) delta = 0; // teleport guard (grid placement)
  car.totalProgress += delta;

  // Wrong way: progress over the last half second is clearly backwards.
  if (car.markTime === undefined || now - car.markTime > 0.5) {
    if (car.markProgress !== undefined && car.totalProgress < car.markProgress - 4) {
      car.wrongWay = true;
    } else if (car.totalProgress > (car.markProgress ?? -Infinity)) {
      car.wrongWay = false;
    }
    car.markProgress = car.totalProgress;
    car.markTime = now;
  }

  const lapBase = (car.lap - 1) * n;
  const cp = track.checkpoints[car.checkpoints];
  if (cp !== undefined && car.totalProgress >= lapBase + cp) {
    car.checkpoints += 1;
    return 'checkpoint';
  }
  if (car.totalProgress >= car.lap * n && car.checkpoints >= track.checkpoints.length) {
    const lapTime = now - car.lapStartTime;
    car.lastLapTime = lapTime;
    if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
    car.lap += 1;
    car.checkpoints = 0;
    car.lapStartTime = now;
    return 'lap';
  }
  return null;
}

// Simple circle push-apart between two cars so the field cannot overlap.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    const avg = (a.speed + b.speed) / 2;
    a.speed = avg * 0.995;
    b.speed = avg * 0.995;
  }
}
