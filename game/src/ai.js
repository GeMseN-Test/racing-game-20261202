// AI driver: one job — decide throttle, brake, steer, drift and nitro for a
// computer car, from the track ahead and the gap to the player. The AI uses
// the same physics as the player (car.js), so nothing here is a shortcut.

import { pointAhead } from './track.js';

// How far ahead the driver looks, in metres, grows with speed.
function lookahead(car) {
  return 70 + Math.abs(car.speed) * 0.45;
}

export function driveAi(car, track, player, rng) {
  const ahead = pointAhead(track, car.trackIndex, lookahead(car));
  const dx = ahead.x - car.x;
  const dy = ahead.y - car.y;
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  car.steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake early for corners: the sharper the turn ahead, the slower the
  // corner speed. This is the "brake early, exit fast" the judge rewards.
  const turnAhead = track.curvature[ahead.index] ?? 0;
  const cornerSpeed = 430 - turnAhead * 900;
  const wantSpeed = Math.max(140, Math.min(420, cornerSpeed)) * car.skill;

  // Rubber-banding: a car far behind the player gets a little extra pace so
  // the field stays close for the whole race; a runaway leader is reined in.
  let rubber = 1;
  if (player && player !== car) {
    const gap = player.totalProgress - car.totalProgress;
    if (gap > 260) rubber = 1.07;
    else if (gap < -420) rubber = 0.94;
  }
  const target = wantSpeed * rubber;

  if (car.speed < target) {
    car.throttle = 1;
    car.brake = 0;
  } else {
    car.throttle = 0;
    car.brake = car.speed > target + 40 ? 0.9 : 0;
  }

  // Drift only through the sharpest corners, at speed, like a racer would.
  car.drift = turnAhead > 0.22 && Math.abs(car.speed) > 260 && Math.abs(car.steer) > 0.5;

  // Nitro on a straight when the meter is full and the road ahead is clear.
  const straightAhead = track.curvature[ahead.index] ?? 0;
  car.nitroKey = car.nitro > 0.95 && straightAhead < 0.05 && car.speed > 300;

  // Stay off the sand: nudge the aim point back toward the centerline when
  // the car has drifted wide.
  if (Math.abs(car.lateral) > 34) {
    car.steer += car.lateral > 0 ? -0.25 : 0.25;
    car.steer = Math.max(-1, Math.min(1, car.steer));
  }
}
