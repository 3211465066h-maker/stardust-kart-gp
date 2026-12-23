// Neon Bay Kart GP — race director: state machine, input, camera, particles
// and the fixed-step simulation that ties track, karts and items together.

import {
  boostPadSpots, buildTrack, gridSlot, itemBoxSpots, pointAt, scenery,
} from './track.js';
import {
  aiInput, checkBananas, collideKarts, driveKart, makeKart, rollItem, useItem,
} from './karts.js';
import {
  buildTrackCanvas, drawBanana, drawBoostPad, drawHud, drawItemBox,
  drawKart, drawOverlay, drawParticles,
} from './render.js';
import { initAudio, isMuted, setMuted, sfx, updateEngine } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rng = seededRandom(Number(params.get('seed') || 20261223));

const track = buildTrack();
const sceneryItems = scenery(track, seededRandom(4242));
const trackArt = buildTrackCanvas(track, sceneryItems);

const state = {
  phase: 'title', // title | countdown | racing | paused | finished
  countdown: 3.6,
  raceTime: 0,
  time: 0,
  banner: '',
  bannerTimer: 0,
  track,
  karts: [],
  standings: [],
  boxes: [],
  pads: boostPadSpots(track),
  bananas: [],
  particles: [],
  camera: { x: 0, y: 0, zoom: 1 },
  lastLapSeen: 1,
  countdownBeep: 4,
};

function resetRace() {
  state.karts = Array.from({ length: 8 }, (_, slot) =>
    makeKart(track, slot, gridSlot(track, slot)));
  // Player starts mid-grid so there is a pack to fight through.
  const player = state.karts[0];
  const slotFive = gridSlot(track, 5);
  const slotZero = gridSlot(track, 0);
  const rival = state.karts[5];
  Object.assign(player, { x: slotFive.x, y: slotFive.y, angle: slotFive.angle, trackIndex: slotFive.index, raceProgress: -10 });
  Object.assign(rival, { x: slotZero.x, y: slotZero.y, angle: slotZero.angle, trackIndex: slotZero.index, raceProgress: 0 });
  state.boxes = itemBoxSpots(track);
  state.bananas = [];
  state.particles = [];
  state.raceTime = 0;
  state.lastLapSeen = 1;
  state.banner = '';
  updateStandings();
  snapCamera();
}

function updateStandings() {
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceProgress - a.raceProgress;
  });
}

const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  initAudio();
  if (e.code === 'Enter' && (state.phase === 'title' || state.phase === 'finished')) startCountdown();
  if (e.code === 'KeyR' && state.phase !== 'title') startCountdown();
  if (e.code === 'KeyP') {
    if (state.phase === 'racing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'racing';
  }
  if (e.code === 'KeyM') setMuted(!isMuted());
  if ((e.code === 'Space' || e.code === 'KeyE') && state.phase === 'racing') playerUseItem();
});
addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (canvas.width / rect.width);
  const y = (e.clientY - rect.top) * (canvas.height / rect.height);
  const inButton = Math.abs(x - canvas.width / 2) < 160 &&
    y > canvas.height * 0.58 && y < canvas.height * 0.95;
  if ((state.phase === 'title' || state.phase === 'finished') && inButton) startCountdown();
  else if (state.phase === 'racing') playerUseItem();
});

function playerInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    throttle: keys.has('ArrowUp') || keys.has('KeyW'),
    brake: keys.has('ArrowDown') || keys.has('KeyS'),
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyX'),
  };
}

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.countdownBeep = 4;
}

function playerUseItem() {
  const event = useItem(state.karts[0], state.bananas);
  if (event) {
    sfx[event === 'banana' ? 'banana' : event]();
    burst(state.karts[0].x, state.karts[0].y, '#ffd32a', 14);
  }
}

function burst(x, y, color, count, speed = 160) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.3 + rng() * 0.9);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + rng() * 0.5, maxLife: 1, size: 3 + rng() * 5, color,
    });
  }
}

function showBanner(text) {
  state.banner = text;
  state.bannerTimer = 2.2;
}

function stepRace(dt) {
  state.raceTime += dt;
  const player = state.karts[0];

  for (const kart of state.karts) {
    let input;
    if (kart.finished) {
      input = aiInput(kart, track, state.bananas, player.raceProgress, dt, rng);
      input.throttle = Math.hypot(kart.vx, kart.vy) > 60;
    } else if (kart.isPlayer) {
      input = playerInput();
    } else {
      input = aiInput(kart, track, state.bananas, player.raceProgress, dt, rng);
    }
    const events = driveKart(kart, input, dt, track, state.raceTime);
    for (const event of events) {
      if (event === 'driftBoost' && kart.isPlayer) {
        sfx.boost();
        burst(kart.x, kart.y, '#54c8ff', 12);
      }
      if (event === 'finished' && kart.isPlayer) {
        state.phase = 'finished';
        sfx.fanfare();
        burst(kart.x, kart.y, '#ffd32a', 60, 300);
        burst(kart.x, kart.y, '#ff4757', 40, 240);
      }
    }
    if (kart.wantItem) {
      const event = useItem(kart, state.bananas);
      if (event === 'boost') burst(kart.x, kart.y, '#ff9f1a', 10);
    }
    // Drift smoke and boost sparks.
    if (kart.drifting && rng() < 0.7) {
      state.particles.push({
        x: kart.x - Math.cos(kart.angle) * 24, y: kart.y - Math.sin(kart.angle) * 24,
        vx: -kart.vx * 0.15, vy: -kart.vy * 0.15,
        life: 0.55, maxLife: 0.55, size: 6 + rng() * 6,
        color: kart.driftCharge > 0.55 ? '#ffb84d' : '#e8eef4',
      });
    }
    if (kart.boostTimer > 0 && rng() < 0.85) {
      state.particles.push({
        x: kart.x - Math.cos(kart.angle) * 34, y: kart.y - Math.sin(kart.angle) * 34,
        vx: -Math.cos(kart.angle) * 220, vy: -Math.sin(kart.angle) * 220,
        life: 0.32, maxLife: 0.32, size: 5 + rng() * 5, color: '#ff9f1a',
      });
    }
  }

  collideKarts(state.karts);

  for (const event of checkBananas(state.karts, state.bananas, dt)) {
    burst(event.kart.x, event.kart.y, event.type === 'spin' ? '#ffd32a' : '#54c8ff', 18);
    if (event.kart.isPlayer) sfx[event.type === 'spin' ? 'spin' : 'block']();
    if (event.type === 'spin' && event.kart.isPlayer) showBanner('🍌 BANANA! YOU SPUN OUT');
  }

  // Item boxes.
  for (const box of state.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
      continue;
    }
    for (const kart of state.karts) {
      if (!kart.item && Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.active = false;
        box.timer = 6;
        const place = state.standings.indexOf(kart) + 1;
        kart.item = rollItem(place, rng);
        kart.itemTimer = 1.2 + rng() * 3.2;
        burst(box.x, box.y, '#ffffff', 16);
        if (kart.isPlayer) {
          sfx.pickup();
          showBanner(`${kart.item === 'boost' ? '🚀 TURBO' : kart.item === 'banana' ? '🍌 BANANA' : '🛡️ SHIELD'} — SPACE TO USE`);
        }
        break;
      }
    }
  }

  // Boost pads.
  for (const pad of state.pads) {
    for (const kart of state.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52 && kart.boostTimer < 0.4) {
        kart.boostTimer = 0.9;
        if (kart.isPlayer) sfx.boost();
      }
    }
  }

  updateStandings();

  if (player.lap > state.lastLapSeen && !player.finished) {
    state.lastLapSeen = player.lap;
    sfx.lap();
    showBanner(player.lap === 3 ? '🏁 FINAL LAP!' : `LAP ${player.lap}`);
  }
  if (state.bannerTimer > 0) {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) state.banner = '';
  }
}

function snapCamera() {
  const player = state.karts[0];
  if (!player) return;
  state.camera.x = player.x;
  state.camera.y = player.y;
}

function updateCamera(dt) {
  const player = state.karts[0];
  const lookX = player.x + player.vx * 0.42;
  const lookY = player.y + player.vy * 0.42;
  const t = 1 - Math.pow(0.0018, dt);
  state.camera.x += (lookX - state.camera.x) * t;
  state.camera.y += (lookY - state.camera.y) * t;
  const speed = Math.hypot(player.vx, player.vy);
  const targetZoom = 1.06 - Math.min(0.20, speed / 3200);
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.2);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
}
addEventListener('resize', resize);
resize();

function render() {
  const view = { width: canvas.width, height: canvas.height };
  const scale = Math.min(view.width / 1280, view.height / 800) * state.camera.zoom;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0e7fb8';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.translate(view.width / 2, view.height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-state.camera.x, -state.camera.y);

  ctx.drawImage(trackArt.canvas, -trackArt.offset, -trackArt.offset);
  for (const pad of state.pads) drawBoostPad(ctx, pad, state.time);
  for (const banana of state.bananas) drawBanana(ctx, banana);
  for (const box of state.boxes) drawItemBox(ctx, box, state.time);
  drawParticles(ctx, state.particles);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, state.time);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const hudScale = Math.min(view.width / 1280, view.height / 800);
  ctx.scale(hudScale, hudScale);
  const hudView = { width: view.width / hudScale, height: view.height / hudScale };
  if (state.phase !== 'title') drawHud(ctx, hudView, state);
  drawOverlay(ctx, hudView, state);
}

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  state.time += dt;

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown);
    if (beep !== state.countdownBeep && beep >= 0) {
      state.countdownBeep = beep;
      sfx.countdown(beep === 0);
    }
    if (state.countdown <= -0.55) {
      state.phase = 'racing';
      showBanner('GO! GO! GO!');
    }
    updateCamera(dt);
  } else if (state.phase === 'racing' || state.phase === 'finished') {
    accumulator += dt;
    const step = 1 / 120;
    let guard = 0;
    while (accumulator >= step && guard++ < 30) {
      stepRace(step);
      accumulator -= step;
      if (state.phase === 'finished' && guard > 4) break;
    }
    updateCamera(dt);
  } else if (state.phase === 'title') {
    // Slow orbit over the grid behind the title.
    const p = pointAt(track, 0.995, 0);
    state.camera.x = p.x + Math.sin(state.time * 0.12) * 130;
    state.camera.y = p.y + Math.cos(state.time * 0.09) * 90;
    state.camera.zoom = 0.92;
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.pow(0.2, dt); p.vy *= Math.pow(0.2, dt);
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  const player = state.karts[0];
  updateEngine(
    player ? Math.min(1, Math.hypot(player.vx, player.vy) / 640) : 0,
    state.phase === 'racing',
  );
  render();
}

resetRace();

/** Deterministic screenshot staging: ?shot=grid|race|item|finish */
function stageShot(kind) {
  resetRace();
  const player = state.karts[0];
  const placeKart = (kart, progress, lane, speed) => {
    const p = pointAt(track, progress, lane);
    kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
    kart.vx = Math.cos(p.angle) * speed;
    kart.vy = Math.sin(p.angle) * speed;
    kart.trackIndex = Math.round(p.index) % 720;
    kart.raceProgress = progress * 720;
    kart.lap = 1;
  };

  if (kind === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.camera.zoom = 0.98;
    snapCamera();
    state.camera.x -= 60;
  } else if (kind === 'race') {
    state.phase = 'racing';
    state.raceTime = 74.6;
    const spots = [
      [0.318, -30, 430], [0.326, 38, 445], [0.312, 52, 420], [0.334, -48, 455],
      [0.304, -8, 405], [0.342, 12, 460], [0.296, 40, 395], [0.289, -44, 385],
    ];
    state.karts.forEach((kart, i) => {
      placeKart(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.lap = 2; kart.raceProgress += 720;
    });
    player.item = 'boost';
    state.banner = 'LAP 2';
    state.bannerTimer = 9;
    snapCamera();
  } else if (kind === 'item') {
    state.phase = 'racing';
    state.raceTime = 121.3;
    const spots = [
      [0.608, 0, 610], [0.622, -46, 450], [0.596, 48, 430], [0.634, 20, 465],
      [0.584, -30, 415], [0.646, -14, 470], [0.574, 34, 400], [0.564, -52, 390],
    ];
    state.karts.forEach((kart, i) => {
      placeKart(kart, spots[i][0], spots[i][1], spots[i][2]);
      kart.lap = 3; kart.raceProgress += 1440;
    });
    player.boostTimer = 1.1;
    player.shieldTimer = 5;
    player.item = 'banana';
    state.karts[2].spinTimer = 0.8;
    const behind = pointAt(track, 0.600, 8);
    state.bananas.push({ x: behind.x, y: behind.y, owner: 0, age: 2 });
    const ahead = pointAt(track, 0.616, -18);
    state.bananas.push({ x: ahead.x, y: ahead.y, owner: 3, age: 2 });
    state.banner = '🏁 FINAL LAP!';
    state.bannerTimer = 9;
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: player.x - Math.cos(player.angle) * (30 + rng() * 90),
        y: player.y - Math.sin(player.angle) * (30 + rng() * 90) + (rng() - 0.5) * 36,
        vx: -Math.cos(player.angle) * 200, vy: -Math.sin(player.angle) * 200,
        life: 0.3 + rng() * 0.3, maxLife: 0.6, size: 4 + rng() * 6,
        color: i % 3 ? '#ff9f1a' : '#54c8ff',
      });
    }
    snapCamera();
  } else if (kind === 'finish') {
    state.phase = 'finished';
    state.raceTime = 168.4;
    const order = [0, 3, 1, 5, 2, 7, 4, 6];
    order.forEach((slot, i) => {
      const kart = state.karts[slot];
      placeKart(kart, 0.012 - i * 0.004, (i % 2 ? 40 : -40), 380 - i * 16);
      kart.raceProgress = 2160 - i * 26;
      kart.lap = 3;
      kart.finished = i < 5;
      kart.finishTime = 168.4 + i * 2.7;
    });
    burst(player.x, player.y - 40, '#ffd32a', 46, 280);
    burst(player.x, player.y - 40, '#ff4757', 34, 220);
    snapCamera();
  }
  updateStandings();
  render();
}

if (shotMode) {
  stageShot(shotMode);
  document.title = `shot:${shotMode}:ready`;
} else {
  requestAnimationFrame(frame);
}
