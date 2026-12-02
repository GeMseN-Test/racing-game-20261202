// Screenshot staging: one job — build a fixed, deterministic race state for
// each screenshot (?shot=start|play|battle|end&seed=N), from the seed alone.
// The game renders these states through the same code path as live play, so
// every screenshot is a real render of the game's own code.

import { makeRng } from './random.js';

// A car placement: progress fraction around the lap, lateral offset in px,
// speed in px/s, current lap, checkpoints already passed.
function place(rosterIndex, progress, lateral, speed, lap, checkpoints) {
  return { rosterIndex, progress, lateral, speed, lap, checkpoints };
}

export function stageShot(name, seed) {
  const rng = makeRng(seed * 7919 + 13);
  // Small deterministic jitter so the field never looks copy-pasted.
  const j = () => (rng() - 0.5) * 14;
  if (name === 'start') {
    // The grid on the beach straight, countdown lights on, whole track in view.
    // This is the cover: track shape + 8 cars + LAP 1/3 + SPEED 0 + finish line.
    // Grid spots match the real race: the player (GEM) starts at the back.
    const cars = [
      place(1, 0.971, -26, 0, 1, 0),
      place(2, 0.958, 26, 0, 1, 0),
      place(3, 0.933, -26, 0, 1, 0),
      place(4, 0.920, 26, 0, 1, 0),
      place(5, 0.896, -26, 0, 1, 0),
      place(6, 0.882, 26, 0, 1, 0),
      place(7, 0.858, -26, 0, 1, 0),
      place(0, 0.845, 26, 0, 1, 0),
    ];
    return {
      name, state: 'countdown', countdownStep: 1, camera: 'overview',
      time: 0, raceTime: 0, cars, particles: [], skids: [],
      playerLapTime: 31.53, playerBest: 31.53,
    };
  }
  if (name === 'play') {
    // The Hook hairpin, lap 2: the player drifts through with smoke and a
    // skid trail, two rivals right behind, speed high on the exit. Staged
    // mid-hairpin (progress 0.68) so the corner fills the frame.
    const cars = [
      place(0, 0.68, 6 + j(), 305, 2, 2),
      place(1, 0.658, -18 + j(), 290, 2, 2),
      place(2, 0.638, 22 + j(), 285, 2, 2),
      place(3, 0.616, -8 + j(), 295, 2, 2),
      place(4, 0.592, 14 + j(), 280, 2, 2),
      place(5, 0.568, -22 + j(), 275, 2, 2),
      place(6, 0.544, 4 + j(), 270, 2, 2),
      place(7, 0.520, -12 + j(), 265, 2, 2),
    ];
    const smoke = [];
    for (let i = 0; i < 12; i++) {
      smoke.push({ kind: 'smoke', dx: -30 - i * 9, dy: (rng() - 0.5) * 46, size: 9 + rng() * 8, life: 0.6 + rng() * 0.4, maxLife: 1 });
    }
    const skids = [];
    for (let i = 0; i < 10; i++) {
      skids.push({ back: 18 + i * 11, side: 12, life: 0.9 });
    }
    return {
      name, state: 'racing', countdownStep: 0, camera: 'follow',
      time: 12.4, raceTime: 54.60, cars, particles: smoke, skids,
      playerLapTime: 31.53, playerBest: 31.53,
    };
  }
  if (name === 'battle') {
    // Beach straight, lap 2: the player hits the nitro pad, flames out the
    // back, the pack bunched at 200+ km/h.
    const cars = [
      place(0, 0.90, -6 + j(), 540, 2, 3),
      place(1, 0.884, 20 + j(), 510, 2, 3),
      place(2, 0.876, -26 + j(), 505, 2, 3),
      place(3, 0.864, 8 + j(), 500, 2, 3),
      place(4, 0.852, -14 + j(), 495, 2, 3),
      place(5, 0.840, 24 + j(), 490, 2, 3),
      place(6, 0.828, -4 + j(), 485, 2, 3),
      place(7, 0.816, 16 + j(), 480, 2, 3),
    ];
    const flames = [];
    for (let i = 0; i < 8; i++) {
      // Tight cluster right on the player's bumper, so the flame reads as
      // GEM's exhaust — not the nose of the car behind.
      flames.push({ kind: 'flame', dx: -24 - i * 5, dy: (rng() - 0.5) * 12, size: 6 + rng() * 4, life: 0.8, maxLife: 1 });
    }
    return {
      name, state: 'racing', countdownStep: 0, camera: 'follow',
      time: 24.8, raceTime: 60.30, cars, particles: flames, skids: [],
      playerLapTime: 31.53, playerBest: 31.53, boosting: true,
    };
  }
  // 'end': the finish. Player takes the flag in P1, results table on screen.
  // Positions trail the winner by their time gaps (gap seconds x ~230 px/s).
  const cars = [
    place(0, 0.004, -10, 420, 3, 3),
    place(1, 0.91, 18, 380, 3, 3),
    place(2, 0.85, -20, 375, 3, 3),
    place(3, 0.78, 10, 370, 3, 3),
    place(4, 0.73, -14, 365, 3, 3),
    place(5, 0.70, 22, 360, 3, 3),
    place(6, 0.66, -8, 355, 3, 3),
    place(7, 0.61, 16, 350, 3, 3),
  ];
  return {
    name, state: 'finished', countdownStep: 0, camera: 'follow',
    time: 40.0, raceTime: 94.82, cars, particles: [], skids: [],
    playerLapTime: 31.53, playerBest: 31.53,
    results: [
      { name: 'GEM', time: 94.82, best: 31.53 }, { name: 'VOLT', time: 97.72, best: 32.45 },
      { name: 'NOVA', time: 99.53, best: 33.13 }, { name: 'ORCA', time: 101.87, best: 33.78 },
      { name: 'MOSS', time: 103.43, best: 33.92 }, { name: 'LUNA', time: 104.40, best: 34.00 },
      { name: 'ASH', time: 105.65, best: 34.33 }, { name: 'EMBER', time: 107.25, best: 34.52 },
    ],
  };
}
