// Neon Bay Circuit: a closed Catmull-Rom spline sampled into a ribbon the
// whole game reasons about — centreline points, tangents, lap progress,
// off-road distance, item-box spots and the starting grid all come from here.

export const TRACK_WIDTH = 168;
export const SAMPLES = 720;

// Hand-placed control points: a fast harbour straight, a hairpin by the
// lighthouse, an S-bend through the palms and a long final sweep home.
const CONTROL = [
  [0, -980], [520, -940], [940, -700], [1080, -300], [900, 40],
  [1080, 420], [880, 760], [420, 700], [180, 980], [-260, 1060],
  [-700, 880], [-620, 460], [-980, 300], [-1120, -120], [-860, -520],
  [-980, -900], [-520, -1120],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    const steps = Math.floor(SAMPLES / n);
    for (let s = 0; s < steps; s++) pts.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  while (pts.length > SAMPLES) pts.pop();
  while (pts.length < SAMPLES) pts.push(pts[pts.length - 1].slice());

  const track = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % SAMPLES];
    const [px, py] = pts[(i - 1 + SAMPLES) % SAMPLES];
    let tx = nx - px, ty = ny - py;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len; ty /= len;
    return { x, y, tx, ty, nx: -ty, ny: tx };
  });

  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = track[i], b = track[(i + 1) % SAMPLES];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { points: track, length };
}

export const wrapIndex = (i) => ((Math.round(i) % SAMPLES) + SAMPLES) % SAMPLES;

/** Point at fractional progress (0..1 of a lap) offset sideways by `lane`. */
export function pointAt(track, progress, lane = 0) {
  const f = ((progress % 1) + 1) % 1;
  const idx = f * SAMPLES;
  const i0 = Math.floor(idx) % SAMPLES, i1 = (i0 + 1) % SAMPLES;
  const t = idx - Math.floor(idx);
  const a = track.points[i0], b = track.points[i1];
  return {
    x: a.x + (b.x - a.x) * t + a.nx * lane,
    y: a.y + (b.y - a.y) * t + a.ny * lane,
    angle: Math.atan2(a.ty, a.tx),
    index: idx,
  };
}

/**
 * Nearest centreline sample to (x, y), searching a window around the kart's
 * last known index so progress never teleports across the infield.
 */
export function nearestOnTrack(track, x, y, hintIndex) {
  let best = hintIndex, bestDist = Infinity;
  for (let d = -46; d <= 46; d++) {
    const i = wrapIndex(hintIndex + d);
    const p = track.points[i];
    const dist = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (dist < bestDist) { bestDist = dist; best = i; }
  }
  const p = track.points[best];
  const side = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, distance: Math.sqrt(bestDist), side };
}

/** Signed shortest delta between two sample indices, in samples. */
export function indexDelta(from, to) {
  let d = wrapIndex(to) - wrapIndex(from);
  if (d > SAMPLES / 2) d -= SAMPLES;
  if (d < -SAMPLES / 2) d += SAMPLES;
  return d;
}

/** Eight grid slots behind the start line, staggered two abreast. */
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const lane = slot % 2 === 0 ? -42 : 42;
  const back = 0.012 + row * 0.011;
  const p = pointAt(track, 1 - back, lane);
  return { x: p.x, y: p.y, angle: p.angle, index: wrapIndex(p.index) };
}

/** Item-box rows and boost pads placed around the lap. */
export function itemBoxSpots(track) {
  const rows = [0.10, 0.30, 0.52, 0.74, 0.90];
  const spots = [];
  for (const progress of rows) {
    for (const lane of [-52, 0, 52]) {
      const p = pointAt(track, progress, lane);
      spots.push({ x: p.x, y: p.y, progress, lane, active: true, timer: 0, spin: Math.random() * 6 });
    }
  }
  return spots;
}

export function boostPadSpots(track) {
  return [0.205, 0.63, 0.965].map((progress) => {
    const p = pointAt(track, progress, progress === 0.63 ? -34 : 30);
    return { x: p.x, y: p.y, angle: p.angle, progress };
  });
}

/** Deterministic scenery: palms, pines, rocks and beach umbrellas off-track. */
export function scenery(track, rng) {
  const items = [];
  let guard = 0;
  while (items.length < 240 && guard++ < 6000) {
    const x = -1500 + rng() * 3000;
    const y = -1500 + rng() * 3000;
    let min = Infinity;
    for (let i = 0; i < SAMPLES; i += 6) {
      const p = track.points[i];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < min) min = d;
    }
    if (min < (TRACK_WIDTH / 2 + 70) ** 2) continue;
    const roll = rng();
    items.push({
      x, y,
      kind: roll < 0.55 ? 'palm' : roll < 0.8 ? 'pine' : roll < 0.92 ? 'rock' : 'umbrella',
      scale: 0.8 + rng() * 0.9,
      hue: rng(),
      lean: (rng() - 0.5) * 0.5,
    });
  }
  return items;
}
