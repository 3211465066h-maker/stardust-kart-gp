// Canvas renderer: harbour-side circuit, chunky karts with drivers, item
// boxes, particles and the full HUD (position, lap, item slot, minimap).

import { SAMPLES, TRACK_WIDTH } from './track.js';
import { ITEMS } from './karts.js';

const TAU = Math.PI * 2;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Pre-render the whole circuit once to an offscreen canvas. */
export function buildTrackCanvas(track, sceneryItems) {
  const size = 3400;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const c = canvas.getContext('2d');
  const ox = size / 2, oy = size / 2;
  const X = (x) => x + ox, Y = (y) => y + oy;

  // Sea on the west edge, sand, then grass with mow stripes.
  const sea = c.createLinearGradient(0, 0, size * 0.42, 0);
  sea.addColorStop(0, '#0e7fb8'); sea.addColorStop(1, '#35c4e8');
  c.fillStyle = sea; c.fillRect(0, 0, size, size);
  const rng = seededRandom(1234);
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3;
  for (let i = 0; i < 90; i++) {
    const x = rng() * size * 0.30, y = rng() * size;
    c.beginPath(); c.arc(x, y, 14 + rng() * 30, 0.2, 2.4); c.stroke();
  }
  c.fillStyle = '#f6dfa8';
  c.beginPath(); c.ellipse(ox - 60, oy, 1560, 1560, 0, 0, TAU); c.fill();
  for (let i = 0; i < 26; i++) {
    c.fillStyle = i % 2 ? '#58b368' : '#4da75e';
    c.fillRect(0, i * (size / 26), size, size / 26);
  }
  c.globalCompositeOperation = 'destination-in';
  c.beginPath(); c.ellipse(ox - 60, oy, 1460, 1460, 0, 0, TAU); c.fill();
  c.globalCompositeOperation = 'source-over';

  const ribbon = (width, style) => {
    c.strokeStyle = style; c.lineWidth = width;
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    track.points.forEach((p, i) => i === 0 ? c.moveTo(X(p.x), Y(p.y)) : c.lineTo(X(p.x), Y(p.y)));
    c.closePath(); c.stroke();
  };

  ribbon(TRACK_WIDTH + 64, 'rgba(0,0,0,0.18)');       // soft shadow
  ribbon(TRACK_WIDTH + 34, '#e8e3d5');                 // apron
  // Red/white kerbs as alternating dashes along both edges.
  for (const side of [-1, 1]) {
    for (let i = 0; i < SAMPLES; i += 4) {
      const a = track.points[i], b = track.points[(i + 4) % SAMPLES];
      c.strokeStyle = (i / 4) % 2 ? '#e63946' : '#ffffff';
      c.lineWidth = 15;
      c.beginPath();
      c.moveTo(X(a.x + a.nx * side * (TRACK_WIDTH / 2 + 4)), Y(a.y + a.ny * side * (TRACK_WIDTH / 2 + 4)));
      c.lineTo(X(b.x + b.nx * side * (TRACK_WIDTH / 2 + 4)), Y(b.y + b.ny * side * (TRACK_WIDTH / 2 + 4)));
      c.stroke();
    }
  }
  ribbon(TRACK_WIDTH, '#3d4451');                      // asphalt
  ribbon(TRACK_WIDTH - 26, '#454e5e');
  // Centre dashes.
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 5;
  c.setLineDash([26, 34]);
  c.beginPath();
  track.points.forEach((p, i) => i === 0 ? c.moveTo(X(p.x), Y(p.y)) : c.lineTo(X(p.x), Y(p.y)));
  c.closePath(); c.stroke();
  c.setLineDash([]);

  // Start/finish checker band.
  const s = track.points[0];
  c.save();
  c.translate(X(s.x), Y(s.y));
  c.rotate(Math.atan2(s.ty, s.tx));
  const cell = TRACK_WIDTH / 8;
  for (let r = 0; r < 3; r++) for (let col = 0; col < 8; col++) {
    c.fillStyle = (r + col) % 2 ? '#14181f' : '#ffffff';
    c.fillRect(-cell * 1.5 + r * cell, -TRACK_WIDTH / 2 + col * cell, cell, cell);
  }
  c.restore();

  for (const item of sceneryItems) drawScenery(c, item, X(item.x), Y(item.y));
  drawGrandstand(c, X(240), Y(-1230));
  drawLighthouse(c, X(-1330), Y(560));
  return { canvas, offset: ox };
}

function drawScenery(c, item, x, y) {
  const s = item.scale;
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,0.16)';
  c.beginPath(); c.ellipse(6 * s, 10 * s, 26 * s, 10 * s, 0, 0, TAU); c.fill();
  if (item.kind === 'palm') {
    c.strokeStyle = '#8a5a33'; c.lineWidth = 7 * s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(item.lean * 40 * s, -34 * s, item.lean * 62 * s, -58 * s); c.stroke();
    const tx = item.lean * 62 * s, ty = -58 * s;
    c.strokeStyle = '#1e9e57'; c.lineWidth = 6 * s;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + item.hue * 3;
      c.beginPath(); c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + Math.cos(a) * 34 * s, ty + Math.sin(a) * 20 * s - 14 * s,
        tx + Math.cos(a) * 54 * s, ty + Math.sin(a) * 30 * s + 8 * s);
      c.stroke();
    }
    c.fillStyle = '#6d4c2f';
    c.beginPath(); c.arc(tx - 6 * s, ty + 6 * s, 6 * s, 0, TAU); c.fill();
    c.beginPath(); c.arc(tx + 7 * s, ty + 7 * s, 6 * s, 0, TAU); c.fill();
  } else if (item.kind === 'pine') {
    c.fillStyle = '#6d4c2f'; c.fillRect(-4 * s, -8 * s, 8 * s, 14 * s);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ['#177245', '#1e9e57', '#27b364'][i];
      const w = (44 - i * 11) * s, top = (-66 + i * 20) * s;
      c.beginPath();
      c.moveTo(0, top); c.lineTo(-w / 2, top + 34 * s); c.lineTo(w / 2, top + 34 * s);
      c.closePath(); c.fill();
    }
  } else if (item.kind === 'rock') {
    c.fillStyle = '#9aa3ad';
    c.beginPath();
    c.moveTo(-24 * s, 8 * s); c.lineTo(-12 * s, -16 * s); c.lineTo(8 * s, -22 * s);
    c.lineTo(26 * s, -4 * s); c.lineTo(20 * s, 10 * s); c.closePath(); c.fill();
    c.fillStyle = '#b7bfc7';
    c.beginPath();
    c.moveTo(-12 * s, -16 * s); c.lineTo(8 * s, -22 * s); c.lineTo(12 * s, -4 * s); c.lineTo(-4 * s, -2 * s);
    c.closePath(); c.fill();
  } else {
    const colors = ['#ff6b81', '#ffa502', '#2ed573', '#1e90ff'];
    c.strokeStyle = '#8a5a33'; c.lineWidth = 4 * s;
    c.beginPath(); c.moveTo(0, 8 * s); c.lineTo(0, -26 * s); c.stroke();
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? '#ffffff' : colors[Math.floor(item.hue * 4) % 4];
      c.beginPath(); c.moveTo(0, -30 * s);
      c.arc(0, -26 * s, 36 * s, Math.PI + i * Math.PI / 6, Math.PI + (i + 1) * Math.PI / 6);
      c.closePath(); c.fill();
    }
  }
  c.restore();
}

function drawGrandstand(c, x, y) {
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(-238, 26, 500, 26);
  c.fillStyle = '#f4f6f8'; c.fillRect(-250, -70, 500, 110);
  const rng = seededRandom(77);
  const palette = ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#eccc68', '#ff6b81', '#ffffff'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 42; i++) {
      c.fillStyle = palette[Math.floor(rng() * palette.length)];
      c.beginPath();
      c.arc(-238 + i * 11.5 + rng() * 4, -52 + row * 17, 4.6, 0, TAU);
      c.fill();
    }
  }
  c.fillStyle = '#e63946'; c.fillRect(-262, -104, 524, 26);
  c.fillStyle = '#ffffff';
  c.font = '900 19px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('★ NEON BAY GRAND PRIX ★', 0, -85);
  c.restore();
}

function drawLighthouse(c, x, y) {
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath(); c.ellipse(10, 66, 58, 16, 0, 0, TAU); c.fill();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i % 2 ? '#ffffff' : '#e63946';
    const w = 54 - i * 6;
    c.fillRect(-w / 2, 58 - (i + 1) * 30, w, 30);
  }
  c.fillStyle = '#2f3542'; c.fillRect(-20, -108, 40, 24);
  c.fillStyle = '#ffe66d';
  c.beginPath(); c.arc(0, -96, 10, 0, TAU); c.fill();
  c.fillStyle = '#2f3542';
  c.beginPath(); c.moveTo(-26, -108); c.lineTo(0, -136); c.lineTo(26, -108); c.closePath(); c.fill();
  c.restore();
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** One kart, drawn nose-up in local space then rotated to its heading. */
export function drawKart(c, kart, time) {
  const { body, accent, helmet } = kart.style;
  c.save();
  c.translate(kart.x, kart.y);
  // Shadow stays put while the kart hops a little at speed.
  c.fillStyle = 'rgba(0,0,0,0.30)';
  c.beginPath(); c.ellipse(4, 10, 30, 20, kart.angle, 0, TAU); c.fill();
  c.rotate(kart.angle + Math.PI / 2);
  const squash = 1 - kart.squash * 0.12;
  c.scale(2 - squash > 1 ? 1 : 1, squash);

  if (kart.shieldTimer > 0) {
    c.strokeStyle = `rgba(84,200,255,${0.65 + Math.sin(time * 9) * 0.25})`;
    c.lineWidth = 4;
    c.fillStyle = 'rgba(84,200,255,0.16)';
    c.beginPath(); c.arc(0, 0, 42, 0, TAU); c.fill(); c.stroke();
  }
  if (kart.boostTimer > 0) {
    const flame = 26 + Math.sin(time * 42 + kart.slot) * 9;
    const grad = c.createLinearGradient(0, 26, 0, 26 + flame + 26);
    grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff9f1a'); grad.addColorStop(1, 'rgba(255,71,87,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(-13, 26); c.lineTo(0, 30 + flame + 22); c.lineTo(13, 26);
    c.closePath(); c.fill();
  }

  // Wheels.
  c.fillStyle = '#191d24';
  for (const [wx, wy] of [[-21, -17], [21, -17], [-22, 15], [22, 15]]) {
    roundRect(c, wx - 7, wy - 10, 14, 20, 5); c.fill();
    c.fillStyle = '#cfd6de';
    c.beginPath(); c.arc(wx, wy, 3.6, 0, TAU); c.fill();
    c.fillStyle = '#191d24';
  }
  // Body shell with nose cone and side pods.
  c.fillStyle = body;
  roundRect(c, -19, -30, 38, 58, 13); c.fill();
  c.beginPath();
  c.moveTo(-15, -26); c.quadraticCurveTo(0, -46, 15, -26); c.closePath(); c.fill();
  c.fillStyle = accent;
  roundRect(c, -7, -42, 14, 34, 6); c.fill();
  roundRect(c, -24, 2, 9, 24, 4); c.fill();
  roundRect(c, 15, 2, 9, 24, 4); c.fill();
  // Rear wing.
  c.fillStyle = body;
  roundRect(c, -26, 24, 52, 9, 4); c.fill();
  c.fillStyle = accent;
  roundRect(c, -26, 24, 52, 3.5, 2); c.fill();
  // Seat and driver.
  c.fillStyle = '#2f3542';
  roundRect(c, -13, -4, 26, 24, 8); c.fill();
  c.fillStyle = body;
  roundRect(c, -11, 0, 22, 17, 7); c.fill();
  c.strokeStyle = body; c.lineWidth = 7; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-10, 3); c.lineTo(-7, -13); c.stroke();
  c.beginPath(); c.moveTo(10, 3); c.lineTo(7, -13); c.stroke();
  // Steering wheel.
  c.strokeStyle = '#191d24'; c.lineWidth = 3.5;
  c.beginPath(); c.arc(0, -15, 8, 0, TAU); c.stroke();
  // Helmet with visor and stripe.
  c.fillStyle = helmet;
  c.beginPath(); c.arc(0, 4, 11.5, 0, TAU); c.fill();
  c.fillStyle = '#22304a';
  roundRect(c, -9, -3, 18, 7, 3.5); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.75)';
  roundRect(c, -2.5, -7.5, 5, 15, 2.5); c.fill();
  c.restore();

  // Name plate and player marker.
  c.save();
  c.translate(kart.x, kart.y);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 4;
    c.fillStyle = '#ffd32a';
    c.strokeStyle = '#8a5a00'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -58 + bob); c.lineTo(-11, -76 + bob); c.lineTo(11, -76 + bob);
    c.closePath(); c.fill(); c.stroke();
  }
  c.font = '800 13px system-ui, sans-serif';
  c.textAlign = 'center';
  const label = kart.name;
  const w = c.measureText(label).width + 14;
  c.fillStyle = kart.isPlayer ? 'rgba(255,211,42,0.92)' : 'rgba(15,20,28,0.66)';
  roundRect(c, -w / 2, 34, w, 19, 9); c.fill();
  c.fillStyle = kart.isPlayer ? '#4a3200' : '#ffffff';
  c.fillText(label, 0, 48);
  c.restore();
}

export function drawItemBox(c, box, time) {
  if (!box.active) return;
  const bob = Math.sin(time * 3.4 + box.spin) * 5;
  c.save();
  c.translate(box.x, box.y + bob);
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.ellipse(0, 20 - bob, 20, 7, 0, 0, TAU); c.fill();
  const hue = (time * 90 + box.spin * 60) % 360;
  const grad = c.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, `hsl(${hue},95%,68%)`);
  grad.addColorStop(1, `hsl(${(hue + 90) % 360},95%,55%)`);
  c.fillStyle = grad;
  c.strokeStyle = '#ffffff'; c.lineWidth = 3.5;
  roundRect(c, -20, -20, 40, 40, 9); c.fill(); c.stroke();
  c.fillStyle = '#ffffff';
  c.font = '900 27px system-ui, sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('?', 0, 2);
  c.restore();
}

export function drawBanana(c, banana) {
  c.save();
  c.translate(banana.x, banana.y);
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.ellipse(2, 8, 17, 6, 0, 0, TAU); c.fill();
  c.rotate(0.6);
  c.strokeStyle = '#ffd32a'; c.lineWidth = 9; c.lineCap = 'round';
  c.beginPath(); c.arc(0, -4, 15, 0.25, Math.PI - 0.25); c.stroke();
  c.strokeStyle = '#f5b301'; c.lineWidth = 4;
  c.beginPath(); c.arc(0, -4, 15, 0.5, Math.PI - 0.5); c.stroke();
  c.strokeStyle = '#7a4d00'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(14, -8); c.lineTo(19, -15); c.stroke();
  c.restore();
}

export function drawBoostPad(c, pad, time) {
  c.save();
  c.translate(pad.x, pad.y);
  c.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 7) * 0.25;
  for (let i = 0; i < 3; i++) {
    c.fillStyle = `rgba(255,${150 + i * 30},26,${pulse - i * 0.18})`;
    c.beginPath();
    const x = -34 + i * 30;
    c.moveTo(x, -34); c.lineTo(x + 24, 0); c.lineTo(x, 34); c.lineTo(x + 12, 0);
    c.closePath(); c.fill();
  }
  c.restore();
}

export function drawParticles(c, particles) {
  for (const p of particles) {
    c.globalAlpha = Math.max(0, p.life / p.maxLife);
    c.fillStyle = p.color;
    c.beginPath(); c.arc(p.x, p.y, p.size, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;
}

const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]}`;
const formatTime = (t) => {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};

/** Full HUD drawn in screen space after the world. */
export function drawHud(c, view, state) {
  const { width, height } = view;
  const player = state.karts[0];
  const place = state.standings.indexOf(player) + 1;

  // Position badge, top-left.
  c.save();
  c.fillStyle = 'rgba(13,18,28,0.78)';
  roundRect(c, 18, 16, 158, 86, 16); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#ffd32a';
  c.font = '900 52px system-ui, sans-serif';
  c.textAlign = 'left';
  c.fillText(ordinal(place), 34, 74);
  c.fillStyle = '#ffffff';
  c.font = '700 15px system-ui, sans-serif';
  c.fillText(`of ${state.karts.length}`, 112, 74);
  c.fillStyle = '#9fb4c8';
  c.font = '700 13px system-ui, sans-serif';
  c.fillText('POSITION', 36, 38);

  // Lap + race clock, top-centre.
  c.fillStyle = 'rgba(13,18,28,0.78)';
  roundRect(c, width / 2 - 128, 16, 256, 62, 16); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.stroke();
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = '900 27px system-ui, sans-serif';
  c.fillText(`LAP ${Math.min(player.lap, 3)}/3`, width / 2 - 52, 57);
  c.fillStyle = '#ffd32a';
  c.font = '800 23px ui-monospace, monospace';
  c.fillText(formatTime(state.raceTime), width / 2 + 66, 57);

  // Item slot, top-right.
  c.fillStyle = 'rgba(13,18,28,0.78)';
  roundRect(c, width - 176, 16, 158, 86, 16); c.fill();
  c.strokeStyle = player.item ? ITEMS[player.item].color : 'rgba(255,255,255,0.25)';
  c.lineWidth = player.item ? 3.5 : 2; c.stroke();
  c.fillStyle = '#9fb4c8';
  c.font = '700 13px system-ui, sans-serif';
  c.fillText('ITEM · SPACE', width - 97, 38);
  if (player.item) {
    c.font = '40px system-ui, sans-serif';
    c.fillText(ITEMS[player.item].icon, width - 97, 82);
  } else {
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.font = '900 30px system-ui, sans-serif';
    c.fillText('—', width - 97, 80);
  }

  // Live standings strip, left.
  c.fillStyle = 'rgba(13,18,28,0.62)';
  roundRect(c, 18, 116, 158, 8 * 27 + 14, 14); c.fill();
  state.standings.forEach((kart, i) => {
    const y = 116 + 24 + i * 27;
    if (kart.isPlayer) {
      c.fillStyle = 'rgba(255,211,42,0.30)';
      roundRect(c, 24, y - 16, 146, 23, 7); c.fill();
    }
    c.fillStyle = kart.style.body;
    c.beginPath(); c.arc(42, y - 5, 8, 0, TAU); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#ffffff';
    c.font = '800 14px system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillText(`${i + 1}. ${kart.name}`, 58, y);
    c.textAlign = 'right';
    c.fillStyle = '#9fb4c8';
    c.font = '700 12px system-ui, sans-serif';
    c.fillText(kart.finished ? 'FIN' : `L${Math.min(kart.lap, 3)}`, 166, y);
    c.textAlign = 'center';
  });

  drawMinimap(c, view, state);

  // Speedo, bottom-right.
  const speed = Math.round(Math.hypot(player.vx, player.vy) * 0.36);
  c.fillStyle = 'rgba(13,18,28,0.78)';
  roundRect(c, width - 176, height - 92, 158, 76, 16); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = player.boostTimer > 0 ? '#ff9f1a' : '#ffffff';
  c.font = '900 40px system-ui, sans-serif';
  c.fillText(`${speed}`, width - 112, height - 40);
  c.fillStyle = '#9fb4c8';
  c.font = '700 14px system-ui, sans-serif';
  c.fillText('km/h', width - 52, height - 40);
  if (player.drifting || player.driftCharge > 0) {
    c.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(c, width - 160, height - 30, 126, 8, 4); c.fill();
    c.fillStyle = player.driftCharge > 0.55 ? '#ff9f1a' : '#54c8ff';
    roundRect(c, width - 160, height - 30, 126 * Math.min(1, player.driftCharge / 1.1), 8, 4); c.fill();
  }
  c.restore();
}

function drawMinimap(c, view, state) {
  const w = 196, h = 196;
  const x = view.width - w - 18, y = view.height - h - 108;
  c.save();
  c.fillStyle = 'rgba(13,18,28,0.62)';
  roundRect(c, x, y, w, h, 16); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2; c.stroke();
  const scale = (w - 28) / 2700;
  const mx = (wx) => x + w / 2 + wx * scale;
  const my = (wy) => y + h / 2 + wy * scale;
  c.strokeStyle = '#e8eef4'; c.lineWidth = 9; c.lineJoin = 'round';
  c.beginPath();
  state.track.points.forEach((p, i) => i === 0 ? c.moveTo(mx(p.x), my(p.y)) : c.lineTo(mx(p.x), my(p.y)));
  c.closePath(); c.stroke();
  c.strokeStyle = '#3d4451'; c.lineWidth = 5;
  c.beginPath();
  state.track.points.forEach((p, i) => i === 0 ? c.moveTo(mx(p.x), my(p.y)) : c.lineTo(mx(p.x), my(p.y)));
  c.closePath(); c.stroke();
  for (const kart of state.karts) {
    c.fillStyle = kart.style.body;
    c.beginPath(); c.arc(mx(kart.x), my(kart.y), kart.isPlayer ? 7 : 5, 0, TAU); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
  }
  c.restore();
}

/** Title, countdown, pause and results overlays. */
export function drawOverlay(c, view, state) {
  const { width, height } = view;
  c.save();
  c.textAlign = 'center';

  if (state.phase === 'title') {
    const grad = c.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, 'rgba(8,20,44,0.55)');
    grad.addColorStop(1, 'rgba(8,20,44,0.82)');
    c.fillStyle = grad; c.fillRect(0, 0, width, height);
    c.fillStyle = '#ffd32a';
    c.font = '900 74px system-ui, sans-serif';
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 0; c.shadowOffsetY = 6;
    c.fillText('NEON BAY', width / 2, height * 0.30);
    c.fillStyle = '#ffffff';
    c.fillText('KART GP', width / 2, height * 0.30 + 78);
    c.shadowOffsetY = 0;
    c.font = '700 21px system-ui, sans-serif';
    c.fillStyle = '#cfe8ff';
    c.fillText('8 karts · 3 laps · turbo, bananas & shields', width / 2, height * 0.30 + 128);
    c.fillStyle = '#ff4757';
    roundRect(c, width / 2 - 150, height * 0.62, 300, 64, 32); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#ffffff';
    c.font = '900 28px system-ui, sans-serif';
    c.fillText('▶  START RACE', width / 2, height * 0.62 + 42);
    c.font = '600 17px system-ui, sans-serif';
    c.fillStyle = '#e8f2fb';
    c.fillText('↑ / W drive · ← → steer · SHIFT drift for boost · SPACE use item', width / 2, height * 0.80);
    c.fillText('Hit the rainbow boxes, dodge the bananas, cross the line first!', width / 2, height * 0.80 + 30);
  }

  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown);
    c.fillStyle = 'rgba(8,20,44,0.22)';
    c.fillRect(0, 0, width, height);
    c.fillStyle = n > 0 ? '#ffffff' : '#2ed573';
    c.font = '900 104px system-ui, sans-serif';
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowOffsetY = 8;
    c.fillText(n > 0 ? `${n}` : 'GO!', width / 2, height * 0.30);
    c.shadowOffsetY = 0;
    // Start lights.
    for (let i = 0; i < 3; i++) {
      c.fillStyle = state.countdown <= 3 - i ? '#ff4757' : 'rgba(255,255,255,0.25)';
      c.beginPath(); c.arc(width / 2 - 56 + i * 56, height * 0.72, 21, 0, TAU); c.fill();
      c.strokeStyle = '#14181f'; c.lineWidth = 4; c.stroke();
    }
    c.fillStyle = '#ffffff';
    c.font = '800 22px system-ui, sans-serif';
    c.fillText('NEON BAY CIRCUIT — 3 LAPS', width / 2, height * 0.72 + 64);
  }

  if (state.phase === 'racing' && state.banner) {
    c.fillStyle = 'rgba(13,18,28,0.72)';
    roundRect(c, width / 2 - 210, height * 0.16, 420, 58, 16); c.fill();
    c.fillStyle = '#ffd32a';
    c.font = '900 30px system-ui, sans-serif';
    c.fillText(state.banner, width / 2, height * 0.16 + 40);
  }

  if (state.phase === 'paused') {
    c.fillStyle = 'rgba(8,20,44,0.66)';
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#ffffff';
    c.font = '900 56px system-ui, sans-serif';
    c.fillText('PAUSED', width / 2, height * 0.46);
    c.font = '700 20px system-ui, sans-serif';
    c.fillText('P resume · R restart · M mute', width / 2, height * 0.46 + 46);
  }

  if (state.phase === 'finished') {
    c.fillStyle = 'rgba(8,20,44,0.62)';
    c.fillRect(0, 0, width, height);
    const playerPlace = state.standings.indexOf(state.karts[0]) + 1;
    c.fillStyle = '#ffd32a';
    c.font = '900 62px system-ui, sans-serif';
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowOffsetY = 5;
    c.fillText(playerPlace === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(playerPlace)}`, width / 2, height * 0.20);
    c.shadowOffsetY = 0;
    const panelW = 460, panelX = width / 2 - panelW / 2, panelY = height * 0.26;
    c.fillStyle = 'rgba(13,18,28,0.88)';
    roundRect(c, panelX, panelY, panelW, 8 * 40 + 24, 18); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 2; c.stroke();
    state.standings.forEach((kart, i) => {
      const y = panelY + 42 + i * 40;
      if (kart.isPlayer) {
        c.fillStyle = 'rgba(255,211,42,0.28)';
        roundRect(c, panelX + 12, y - 27, panelW - 24, 36, 10); c.fill();
      }
      c.fillStyle = i === 0 ? '#ffd32a' : '#ffffff';
      c.font = '900 22px system-ui, sans-serif';
      c.textAlign = 'left';
      c.fillText(`${i + 1}`, panelX + 30, y);
      c.fillStyle = kart.style.body;
      c.beginPath(); c.arc(panelX + 76, y - 7, 11, 0, TAU); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = '#ffffff';
      c.font = '800 21px system-ui, sans-serif';
      c.fillText(kart.name, panelX + 100, y);
      c.textAlign = 'right';
      c.fillStyle = '#9fb4c8';
      c.font = '700 18px ui-monospace, monospace';
      c.fillText(kart.finished ? formatTime(kart.finishTime) : 'DNF', panelX + panelW - 30, y);
      c.textAlign = 'center';
    });
    c.fillStyle = '#ff4757';
    roundRect(c, width / 2 - 150, height * 0.84, 300, 58, 29); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#ffffff';
    c.font = '900 25px system-ui, sans-serif';
    c.fillText('↻  RACE AGAIN', width / 2, height * 0.84 + 39);
  }
  c.restore();
}
