// Sunset Coast GP — game loop and race state. One job: own the world, run it
// at a fixed timestep, and keep the HUD honest. Physics lives in car.js,
// drawing in render.js, driving in ai.js.

import { WORLD, ROSTER, HUD } from './config.js';
import { makeRng } from './random.js';
import { buildTrack, pointAhead, indexDelta } from './track.js';
import { makeCar, stepCar, updateLap, separateCars } from './car.js';
import { driveAi } from './ai.js';
import { makeAudio } from './audio.js';
import { makeInput, readDriveInput } from './input.js';
import { drawWorld, drawMinimap } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const mctx = minimap.getContext('2d');

const el = (id) => document.getElementById(id);
const hudLap = el('hud-lap');
const hudPos = el('hud-pos');
const hudTime = el('hud-time');
const hudBest = el('hud-best');
const hudSpeed = el('hud-speed');
const hudNitro = el('hud-nitro-fill');
const hudMessage = el('message');
const titleScreen = el('title');
const resultsScreen = el('results');
const resultsBody = el('results-body');
const pauseScreen = el('pause');

const input = makeInput();
input.attach();
const audio = makeAudio();

let world = null;

function fmtTime(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

// Race clock: 0 reads as 0:00.00, not a blank.
function fmtClock(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function gridSpot(track, row, col) {
  // Two columns behind the start line, staggered by row and column so no two
  // cars share a progress value (the back row reads P8, not a tie).
  const back = 26 + row * 34 + col * 12;
  const idx = (track.count - back + track.count) % track.count;
  const [x, y] = track.samples[idx];
  const [tx, ty] = track.tangents[idx];
  const nx = -ty;
  const ny = tx;
  const lateral = col === 0 ? -26 : 26;
  // Point where the road goes ~400 px ahead, not the local tangent: the grid
  // sits on the approach curve, and a car holding just the throttle must
  // run down the straight, not off the road's edge.
  const ahead = track.samples[(idx + 50) % track.count];
  return {
    x: x + nx * lateral,
    y: y + ny * lateral,
    angle: Math.atan2(ahead[1] - y, ahead[0] - x),
    index: idx,
  };
}

function newWorld(seed) {
  const rng = makeRng(seed);
  const track = buildTrack();
  const cars = ROSTER.map((entry, i) => {
    // The player starts at the back of the grid (spot 7) and fights up;
    // the AI fills spots 0-6 in roster order.
    const spotIdx = entry.you ? ROSTER.length - 1 : i - 1;
    const spot = gridSpot(track, Math.floor(spotIdx / 2), spotIdx % 2);
    const car = makeCar(entry, spot.x, spot.y, spot.angle, spot.index);
    car.prevIndex = spot.index;
    // Progress is measured FROM the start line: a car on the grid sits
    // 26-140 samples behind it, so its score starts negative. Without this
    // the lap would end at the grid spot instead of the finish line, and
    // every car would read P1 at GO.
    car.totalProgress = spot.index - track.count;
    car.lapStartTime = 0;
    return car;
  });
  return {
    track,
    cars,
    rng,
    particles: [],
    skids: [],
    state: 'title',
    time: 0,
    raceTime: 0,
    countdownT: 0,
    countdownStep: 3,
    camera: { x: 1800, y: 1200, zoom: 0.3 },
    shake: 0,
    message: '',
    messageUntil: 0,
    results: null,
    staged: null,
  };
}

function showMessage(text, seconds) {
  world.message = text;
  world.messageUntil = world.time + seconds;
  hudMessage.textContent = text;
  hudMessage.classList.remove('hidden');
}

function hideMessage() {
  hudMessage.classList.add('hidden');
}

function startCountdown() {
  world.state = 'countdown';
  world.countdownT = 0;
  world.countdownStep = 3;
  titleScreen.classList.add('hidden');
  resultsScreen.classList.add('hidden');
  audio.unlock();
  audio.countdown();
}

function startRace() {
  world.state = 'racing';
  world.raceTime = 0;
  for (const car of world.cars) {
    car.lapStartTime = 0;
    // totalProgress is NOT reset here: it already holds the negative grid
    // offset (distance behind the start line), which lap counting needs.
    car.prevIndex = car.trackIndex;
  }
}

function finishRace() {
  const player = world.cars[0];
  player.finished = true;
  player.finishTime = world.raceTime;
  world.state = 'finished';
  audio.fanfare();
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  // A projected finish for cars still out on track when the player takes
  // the flag: remaining distance at the car's average pace so far. The
  // table never shows a wall of DNFs for cars only seconds behind.
  const projectedTime = (car) => {
    const done = (car.lap - 1) * world.track.count + car.totalProgress;
    const avg = done > 0 ? done / Math.max(world.raceTime, 1) : 200;
    const remaining = WORLD.laps * world.track.count - done;
    return world.raceTime + remaining / Math.max(avg, 1);
  };
  world.results = order.map((car, i) => ({
    pos: i + 1,
    name: car.name,
    time: car.finished ? car.finishTime : projectedTime(car),
    projected: !car.finished,
    best: car.bestLapTime,
    you: car.you,
  }));
  resultsBody.innerHTML = world.results.map((r) => (
    `<tr class="${r.you ? 'you' : ''}"><td>${r.pos}</td><td>${r.name}</td>` +
    `<td>${r.projected ? '~' + fmtTime(r.time) : fmtTime(r.time)}</td><td>${fmtTime(r.best)}</td></tr>`
  )).join('');
  el('results-title').textContent = world.results[0].you
    ? 'YOU WIN — SUNSET COAST GP!'
    : `${world.results[0].name} WINS — YOU FINISH P${world.results.find((r) => r.you).pos}`;
  resultsScreen.classList.remove('hidden');
  showMessage('FINISH!', 3);
}

function restartRace() {
  const seed = SEED;
  world = newWorld(seed);
  bindWorld();
  startCountdown();
}

function bindWorld() {
  titleScreen.classList.remove('hidden');
  resultsScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  hudMessage.classList.add('hidden');
}

// --- particles ---
function spawnParticle(kind, x, y, vx, vy, size, life) {
  if (world.particles.length > 320) world.particles.shift();
  world.particles.push({ kind, x, y, vx, vy, size, life, maxLife: life });
}

function emitCarParticles(car, dt) {
  const bx = car.x - Math.cos(car.angle) * 20;
  const by = car.y - Math.sin(car.angle) * 20;
  if (car.drifting) {
    spawnParticle('smoke', bx, by, -Math.cos(car.angle) * 30, -Math.sin(car.angle) * 30, 9, 0.7);
    const rearX = car.x - Math.cos(car.angle) * 16;
    const rearY = car.y - Math.sin(car.angle) * 16;
    const px = -Math.sin(car.angle);
    const py = Math.cos(car.angle);
    for (const side of [-1, 1]) {
      const sx = rearX + px * side * 11;
      const sy = rearY + py * side * 11;
      const last = world.skids[world.skids.length - 1];
      if (last && last.side === side) {
        world.skids.push({ x1: last.x2, y1: last.y2, x2: sx, y2: sy, side, life: 1 });
      } else {
        world.skids.push({ x1: sx, y1: sy, x2: sx, y2: sy, side, life: 1 });
      }
    }
    if (world.skids.length > 500) world.skids.splice(0, world.skids.length - 500);
  }
  if (car.boosting) {
    spawnParticle('flame', bx, by, -Math.cos(car.angle) * 120, -Math.sin(car.angle) * 120, 7, 0.25);
  }
  if (car.offTrack && Math.abs(car.speed) > 80) {
    spawnParticle('dust', bx, by, 0, 0, 8, 0.6);
  }
  if (car.scraping && Math.abs(car.speed) > 100) {
    spawnParticle('spark', car.x + (Math.random() - 0.5) * 30, car.y + (Math.random() - 0.5) * 30, 0, 0, 3, 0.3);
    world.shake = 0.35;
  }
}

function updateParticles(dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const s of world.skids) s.life -= dt * 0.12;
  world.skids = world.skids.filter((s) => s.life > 0);
}

// --- positions ---
function racePosition(car) {
  const score = (c) => (c.finished ? 1e9 - c.finishTime : (c.lap - 1) * world.track.count + c.totalProgress);
  const mine = score(car);
  let pos = 1;
  for (const other of world.cars) {
    if (other !== car && score(other) > mine) pos++;
  }
  return pos;
}

// --- one fixed step ---
function step(dt) {
  const player = world.cars[0];
  if (world.state === 'countdown') {
    world.countdownT += dt;
    const step = world.countdownT >= 3 ? 0 : 3 - Math.floor(world.countdownT);
    if (step !== world.countdownStep) world.countdownStep = step;
    // Hold the green GO! light for 0.7 s before the race starts, so the
    // countdown actually ends on GO instead of jumping straight to racing.
    if (world.countdownT >= 3.7) startRace();
    return;
  }
  if (world.state !== 'racing') return;
  world.raceTime += dt;

  const drive = readDriveInput(input);
  Object.assign(player, drive);
  for (let i = 1; i < world.cars.length; i++) {
    driveAi(world.cars[i], world.track, player, world.rng);
  }
  for (const car of world.cars) {
    stepCar(car, world.track, dt);
    emitCarParticles(car, dt);
    const event = updateLap(car, world.track, world.raceTime);
    if (car.you && event === 'lap') {
      if (car.lap > WORLD.laps) finishRace();
      else if (car.lap === WORLD.laps) showMessage('FINAL LAP', 2);
      else showMessage(`LAP ${car.lap}/${WORLD.laps}`, 2);
    }
    if (!car.you && event === 'lap' && car.lap > WORLD.laps && !car.finished) {
      car.finished = true;
      car.finishTime = world.raceTime;
    }
  }
  // Car-to-car contact.
  for (let i = 0; i < world.cars.length; i++) {
    for (let j = i + 1; j < world.cars.length; j++) {
      separateCars(world.cars[i], world.cars[j]);
    }
  }
  // Nitro pads: crossing one refills the meter.
  for (const pad of world.track.pads) {
    if (pad.cooldownUntil && world.raceTime < pad.cooldownUntil) continue;
    for (const car of world.cars) {
      const nearPad = Math.abs(indexDelta(world.track, car.trackIndex, pad.index)) < 8;
      const onPad = Math.abs(car.lateral - padLateral(pad)) < 42;
      if (nearPad && onPad) {
        car.nitro = 1;
        pad.cooldownUntil = world.raceTime + 8;
        if (car.you) showMessage('NITRO REFILL', 1.2);
      }
    }
  }
  updateParticles(dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);
  if (player.wrongWay) showMessage('WRONG WAY!', 0.5);
  else if (world.message && world.time > world.messageUntil) hideMessage();
  audio.engine(player.speed, player.drifting, true);
}

function padLateral(pad) {
  // Pads were placed with a side offset; recover it from their position.
  const [cx, cy] = world.track.samples[pad.index];
  const [tx, ty] = world.track.tangents[pad.index];
  return (pad.x - cx) * -ty + (pad.y - cy) * tx;
}

// --- camera ---
function updateCamera(dt) {
  const player = world.cars[0];
  const cam = world.camera;
  if (world.state === 'title' || world.state === 'countdown' || world.staged?.camera === 'overview') {
    const target = { x: 1800, y: 1200, zoom: 0.3 };
    cam.x += (target.x - cam.x) * Math.min(1, dt * 2);
    cam.y += (target.y - cam.y) * Math.min(1, dt * 2);
    cam.zoom += (target.zoom - cam.zoom) * Math.min(1, dt * 2);
    return;
  }
  const zoom = 1.15 - Math.min(0.26, Math.abs(player.speed) / 420 * 0.26);
  cam.x += (player.x - cam.x) * Math.min(1, dt * 5);
  cam.y += (player.y - cam.y) * Math.min(1, dt * 5);
  cam.zoom += (zoom - cam.zoom) * Math.min(1, dt * 3);
}

// --- HUD ---
function updateHud() {
  const player = world.cars[0];
  hudLap.textContent = `LAP ${Math.min(player.lap, WORLD.laps)}/${WORLD.laps}`;
  hudPos.textContent = `P${racePosition(player)}/8`;
  hudTime.textContent = fmtClock(world.raceTime);
  hudBest.textContent = `BEST ${fmtTime(player.bestLapTime)}`;
  hudSpeed.textContent = String(Math.round(Math.abs(player.speed) * HUD.speedFactor));
  hudNitro.style.width = `${Math.round(player.nitro * 100)}%`;
  drawMinimap(mctx, world.track, world.cars, 190, 132);
}

// --- screenshot staging ---
function applyShot(staged) {
  const track = world.track;
  const n = track.count;
  for (const p of staged.cars) {
    const car = world.cars[p.rosterIndex];
    const idx = Math.floor(p.progress * n) % n;
    const [x, y] = track.samples[idx];
    const [tx, ty] = track.tangents[idx];
    const nx = -ty;
    const ny = tx;
    car.x = x + nx * p.lateral;
    car.y = y + ny * p.lateral;
    car.angle = Math.atan2(ty, tx);
    car.speed = p.speed;
    car.trackIndex = idx;
    car.prevIndex = idx;
    car.lateral = p.lateral;
    car.lap = p.lap;
    car.checkpoints = p.checkpoints;
    car.totalProgress = (p.lap - 1) * n + p.progress * n;
    // On the grid (lap 1, behind the line) progress is measured from the
    // line backwards, so the score is negative — same as live play.
    if (staged.state === 'countdown') car.totalProgress -= n;
    car.nitro = staged.boosting && p.rosterIndex === 0 ? 0.4 : 0.85;
    car.boosting = !!staged.boosting && p.rosterIndex === 0;
    car.drifting = staged.name === 'play' && p.rosterIndex === 0;
    car.lapStartTime = 0;
    car.bestLapTime = staged.playerBest || 0;
    car.lastLapTime = staged.playerLapTime || 0;
  }
  world.state = staged.state;
  world.countdownStep = staged.countdownStep;
  world.time = staged.time;
  world.raceTime = staged.raceTime;
  world.staged = staged;
  // Particles/skids are placed relative to the player car.
  const player = world.cars[0];
  const ca = Math.cos(player.angle);
  const sa = Math.sin(player.angle);
  world.particles = (staged.particles || []).map((q) => ({
    kind: q.kind,
    x: player.x - ca * 20 + (q.dx ?? 0) * ca - (q.dy ?? 0) * sa,
    y: player.y - sa * 20 + (q.dx ?? 0) * sa + (q.dy ?? 0) * ca,
    vx: 0, vy: 0, size: q.size, life: q.life, maxLife: q.maxLife,
  }));
  world.skids = (staged.skids || []).map((q) => {
    const bx = player.x - ca * (16 + q.back);
    const by = player.y - sa * (16 + q.back);
    const px = -sa;
    const py = ca;
    return {
      x1: bx + px * q.side, y1: by + py * q.side,
      x2: bx - ca * 10 + px * q.side, y2: by - sa * 10 + py * q.side,
      side: q.side > 0 ? 1 : -1, life: q.life,
    };
  });
  if (staged.state === 'finished' && staged.results) {
    // Mark every car finished with its staged time, so the HUD position and
    // the results table agree with each other.
    for (const car of world.cars) {
      const row = staged.results.find((r) => r.name === car.name);
      if (row) {
        car.finished = true;
        car.finishTime = row.time;
        car.totalProgress = WORLD.laps * track.count;
        car.bestLapTime = row.best;
      }
    }
    world.results = staged.results.map((r, i) => ({
      pos: i + 1, name: r.name, time: r.time, best: r.best, you: r.name === 'GEM',
    }));
    resultsBody.innerHTML = world.results.map((r) => (
      `<tr class="${r.you ? 'you' : ''}"><td>${r.pos}</td><td>${r.name}</td>` +
      `<td>${fmtTime(r.time)}</td><td>${fmtTime(r.best)}</td></tr>`
    )).join('');
    el('results-title').textContent = 'YOU WIN — SUNSET COAST GP!';
    resultsScreen.classList.remove('hidden');
    titleScreen.classList.add('hidden');
  } else {
    titleScreen.classList.add('hidden');
  }
  if (staged.state === 'countdown') titleScreen.classList.add('hidden');
  updateCamera(1);
  updateHud();
  drawWorld(ctx, world, world.camera);
}

// --- main loop: fixed 1/60 steps, render every frame ---
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!world.staged) {
    world.time += dt;
    acc += dt;
    while (acc >= 1 / 60) {
      step(1 / 60);
      acc -= 1 / 60;
    }
    updateCamera(dt);
    updateHud();
    const cam = { ...world.camera };
    if (world.shake > 0) {
      cam.x += (Math.random() - 0.5) * world.shake * 22;
      cam.y += (Math.random() - 0.5) * world.shake * 22;
    }
    drawWorld(ctx, world, cam);
  }
  requestAnimationFrame(frame);
}

// --- buttons ---
el('btn-start').addEventListener('click', () => {
  audio.unlock();
  startCountdown();
});
el('btn-restart').addEventListener('click', () => restartRace());
el('btn-again').addEventListener('click', () => restartRace());
el('btn-mute').addEventListener('click', (e) => {
  audio.unlock();
  e.target.textContent = audio.toggleMute() ? 'UNMUTE (M)' : 'MUTE (M)';
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'enter' && world.state === 'title') startCountdown();
  if (k === 'r' && (world.state === 'racing' || world.state === 'finished')) restartRace();
  if (k === 'm') el('btn-mute').click();
  if (k === 'p' && world.state === 'racing') {
    world.state = 'paused';
    pauseScreen.classList.remove('hidden');
  } else if (k === 'p' && world.state === 'paused') {
    world.state = 'racing';
    pauseScreen.classList.add('hidden');
  }
});

// --- boot ---
world = newWorld(SEED);
if (params.get('debug')) window.__getWorld = () => world;
bindWorld();
if (SHOT) {
  const staged = stageShot(SHOT, SEED);
  applyShot(staged);
  // Frozen frame: render once more after fonts settle, then stay still.
  setTimeout(() => drawWorld(ctx, world, world.camera), 350);
} else {
  updateCamera(1);
  updateHud();
  drawWorld(ctx, world, world.camera);
}
requestAnimationFrame(frame);
