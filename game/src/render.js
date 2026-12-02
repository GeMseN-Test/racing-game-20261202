// Rendering: one job — draw the whole race on the canvas from the world
// state, and the minimap on its own small canvas. No game logic here.

import { WORLD, PALETTE } from './config.js';

// Draw the race world. `view` is { x, y, zoom } (camera centre, world px).
export function drawWorld(ctx, world, view) {
  const { track, cars, particles, skids } = world;
  ctx.clearRect(0, 0, 1280, 720);
  ctx.save();
  ctx.translate(640 - view.x * view.zoom, 360 - view.y * view.zoom);
  ctx.scale(view.zoom, view.zoom);

  drawGround(ctx, track);
  drawTrack(ctx, track);
  drawPads(ctx, track, world.time);
  drawStartLine(ctx, track);
  drawSkids(ctx, skids);
  for (const car of cars) drawCar(ctx, car);
  drawParticles(ctx, particles);
  ctx.restore();

  drawSpeedLines(ctx, world);
  if (world.state === 'countdown') drawCountdownLights(ctx, world.countdownStep);
}

// --- ground: sea along the bottom, sand beach, grass everywhere else ---
function drawGround(ctx, track) {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(-300, -300, WORLD.width + 600, WORLD.height + 600);
  // Sea: everything below the beach straight.
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(-300, 2030, WORLD.width + 600, 670);
  ctx.fillStyle = PALETTE.seaDeep;
  for (let i = 0; i < 26; i++) {
    const x = ((i * 259) % (WORLD.width + 300)) - 150;
    const y = 2070 + ((i * 91) % 540);
    ctx.beginPath();
    ctx.ellipse(x, y, 90 + (i % 3) * 33, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sand beach hugging the straight.
  ctx.fillStyle = PALETTE.sand;
  ctx.fillRect(-300, 1900, WORLD.width + 600, 130);
  ctx.fillStyle = PALETTE.sandLight;
  for (let i = 0; i < 40; i++) {
    const x = ((i * 317) % (WORLD.width + 300)) - 150;
    ctx.beginPath();
    ctx.arc(x, 1912 + (i % 4) * 21, 4 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  // Infield lake, top-left inside the loop.
  ctx.fillStyle = '#2f7ea8';
  ctx.beginPath();
  ctx.ellipse(1150, 950, 260, 150, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f96bd';
  ctx.beginPath();
  ctx.ellipse(1120, 930, 200, 110, -0.25, 0, Math.PI * 2);
  ctx.fill();
  // Grandstands beside the beach straight, just above the sand — sunset
  // roofs with a crowd dotted in, so they read as people, not blocks.
  const crowd = ['#ffd94d', '#ff5a6e', '#4f8cff', '#f2f2f2', '#19c2b8', '#ff7a1a'];
  for (let i = 0; i < 4; i++) {
    const gx = 1500 + i * 260;
    ctx.fillStyle = i % 2 === 0 ? '#e4572e' : '#f2f2f2';
    ctx.fillRect(gx, 1760, 210, 46);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let r = 0; r < 3; r++) ctx.fillRect(gx + 8, 1768 + r * 14, 194, 5);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 16; c++) {
        ctx.fillStyle = crowd[(i * 7 + r * 13 + c * 5) % crowd.length];
        ctx.beginPath();
        ctx.arc(gx + 14 + c * 12, 1772 + r * 14, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Palm clusters: a trunk dot and a light-green canopy, kept off the road.
  for (let i = 0; i < 16; i++) {
    const bx = ((i * 911) % (WORLD.width - 400)) + 200;
    const by = ((i * 577) % 1500) + 120;
    if (Math.abs(by - 1950) < 260) continue;
    if (by > 800 && by < 1150 && bx > 800 && bx < 1500) continue; // keep the lake clear
    for (let k = 0; k < 3; k++) {
      const x = bx + (k - 1) * 34;
      const y = by + (k % 2) * 26;
      ctx.fillStyle = '#8a6b3d';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = k === 1 ? '#57a05e' : '#4a8f52';
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6cba72';
      ctx.beginPath();
      ctx.arc(x - 7, y - 7, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function pathOf(ctx, samples) {
  ctx.beginPath();
  ctx.moveTo(samples[0][0], samples[0][1]);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i][0], samples[i][1]);
  ctx.closePath();
}

function drawTrack(ctx, track) {
  const s = track.samples;
  // Asphalt with a pale edge, then a dashed centre line.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathOf(ctx, s);
  ctx.strokeStyle = PALETTE.trackEdge;
  ctx.lineWidth = WORLD.trackHalfWidth * 2 + 10;
  ctx.stroke();
  pathOf(ctx, s);
  ctx.strokeStyle = PALETTE.track;
  ctx.lineWidth = WORLD.trackHalfWidth * 2;
  ctx.stroke();
  ctx.setLineDash([26, 34]);
  pathOf(ctx, s);
  ctx.strokeStyle = PALETTE.trackLine;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function drawPads(ctx, track, time) {
  for (const pad of track.pads) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 4);
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(Math.atan2(track.tangents[pad.index][1], track.tangents[pad.index][0]));
    ctx.fillStyle = `rgba(0, 229, 255, ${0.35 + pulse * 0.4})`;
    ctx.beginPath();
    ctx.moveTo(-16, -26);
    ctx.lineTo(10, 0);
    ctx.lineTo(-16, 26);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawStartLine(ctx, track) {
  const [cx, cy] = track.samples[0];
  const [tx, ty] = track.tangents[0];
  const nx = -ty;
  const ny = tx;
  const half = WORLD.trackHalfWidth;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(ty, tx));
  for (let r = -2; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(r * 9, -half + c * (half * 2 / 8), 9, half * 2 / 8);
    }
  }
  ctx.restore();
}

function drawSkids(ctx, skids) {
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.strokeStyle = `rgba(20, 20, 24, ${0.5 * s.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
}

// One car: body, cabin, spoiler, wheels, name tag. Three body styles so
// drivers read apart at a glance: 0 standard coupe, 1 long-nose open
// wheeler, 2 wide touring car. Colour differs by driver.
function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Style 0: 40x20 coupe. Style 1: 44x18 long nose, no roof. Style 2:
  // 36x23 wide touring car with a big wing.
  const w = car.style === 1 ? 44 : car.style === 2 ? 36 : 40;
  const h = car.style === 1 ? 18 : car.style === 2 ? 23 : 20;
  // Wheels.
  ctx.fillStyle = '#14141a';
  ctx.fillRect(-13, -h / 2 - 3, 10, 5);
  ctx.fillRect(7, -h / 2 - 3, 10, 5);
  ctx.fillRect(-13, h / 2 - 2, 10, 5);
  ctx.fillRect(7, h / 2 - 2, 10, 5);
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();
  // Nose stripe + cabin (style 1 has a stripe only, no roof).
  ctx.fillStyle = car.dark;
  ctx.fillRect(6, -h / 2 + 3, 12, h - 6);
  if (car.style !== 1) {
    ctx.fillStyle = 'rgba(20, 28, 40, 0.85)';
    roundRect(ctx, -6, -h / 2 + 4, 13, h - 8, 3);
    ctx.fill();
  }
  // Spoiler: style 0 full bar, style 1 twin end plates, style 2 big wing.
  ctx.fillStyle = car.dark;
  if (car.style === 0) ctx.fillRect(-w / 2 - 3, -h / 2 - 2, 4, h + 4);
  else if (car.style === 1) {
    ctx.fillRect(-w / 2 - 3, -h / 2 - 2, 4, 8);
    ctx.fillRect(-w / 2 - 3, h / 2 - 6, 4, 8);
  } else {
    ctx.fillRect(-w / 2 - 5, -h / 2 - 4, 5, h + 8);
  }
  // Player outline.
  if (car.you) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    roundRect(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 8);
    ctx.stroke();
  }
  ctx.restore();
  // Name tag above the car.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = car.you ? '#ffffff' : 'rgba(255,255,255,0.85)';
  ctx.fillText(car.you ? 'YOU · ' + car.name : car.name, car.x, car.y - 24);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220, 220, 225, ${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 200, 60, ${a})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (p.kind === 'flame') {
      ctx.fillStyle = `rgba(255, ${120 + Math.floor(100 * a)}, 20, ${0.75 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a * 0.7 + 1, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(232, 178, 94, ${0.45 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.8 - a), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Speed streaks at the screen edges when the player is flat out — short,
// faint, and only at the very edge, so they read as motion, not scratches.
function drawSpeedLines(ctx, world) {
  const player = world.cars[0];
  if (!player || world.state !== 'racing' || Math.abs(player.speed) < 320) return;
  const strength = (Math.abs(player.speed) - 320) / 240;
  ctx.strokeStyle = `rgba(255,255,255,${0.13 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = ((i * 229 + Math.floor(world.time * 900)) % 720);
    const len = 22 + (i % 3) * 14;
    ctx.beginPath();
    ctx.moveTo(1280 - len - 8, y);
    ctx.lineTo(1280 - 8, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, (y + 360) % 720);
    ctx.lineTo(8 + len, (y + 360) % 720);
    ctx.stroke();
  }
}

function drawCountdownLights(ctx, step) {
  // step: 3, 2, 1, then 0 = GO (green). Lights switch on one by one.
  ctx.save();
  ctx.translate(640, 92);
  for (let i = 0; i < 3; i++) {
    const lit = step === 0 ? false : i < 4 - step;
    ctx.fillStyle = step === 0 ? '#37d67a' : lit ? '#ff3b30' : '#3a3f4a';
    ctx.beginPath();
    ctx.arc(-52 + i * 52, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (step === 0) {
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#37d67a';
    ctx.fillText('GO!', 0, 78);
  }
  ctx.restore();
}

// Minimap: track outline + a dot per car, player dot bigger and white-ringed.
export function drawMinimap(mctx, track, cars, width, height) {
  mctx.clearRect(0, 0, width, height);
  const pad = 8;
  const sx = (width - pad * 2) / WORLD.width;
  const sy = (height - pad * 2) / WORLD.height;
  const s = Math.min(sx, sy);
  const ox = pad + (width - pad * 2 - WORLD.width * s) / 2;
  const oy = pad + (height - pad * 2 - WORLD.height * s) / 2;
  mctx.beginPath();
  track.samples.forEach(([x, y], i) => {
    if (i === 0) mctx.moveTo(ox + x * s, oy + y * s);
    else mctx.lineTo(ox + x * s, oy + y * s);
  });
  mctx.closePath();
  mctx.strokeStyle = 'rgba(255,255,255,0.85)';
  mctx.lineWidth = 5;
  mctx.stroke();
  mctx.strokeStyle = '#3a3f4a';
  mctx.lineWidth = 3;
  mctx.stroke();
  for (const car of cars) {
    mctx.fillStyle = car.color;
    mctx.beginPath();
    mctx.arc(ox + car.x * s, oy + car.y * s, car.you ? 5 : 3.5, 0, Math.PI * 2);
    mctx.fill();
    if (car.you) {
      mctx.strokeStyle = '#ffffff';
      mctx.lineWidth = 2;
      mctx.stroke();
    }
  }
}
