// Karts: arcade physics with drift-boost, seven AI rivals that follow a
// racing line with rubber-banding, and the item system (boost, banana, shield).

import { SAMPLES, TRACK_WIDTH, indexDelta, nearestOnTrack, pointAt, wrapIndex } from './track.js';

export const RACERS = [
  { name: 'YOU', body: '#ff4757', accent: '#ffffff', helmet: '#ffd32a' },
  { name: 'MILO', body: '#2e86ff', accent: '#bfe3ff', helmet: '#ffffff' },
  { name: 'PIPPA', body: '#ff9f1a', accent: '#fff3d6', helmet: '#7c4dff' },
  { name: 'JUNIPER', body: '#20bf6b', accent: '#d8ffe9', helmet: '#ff6b81' },
  { name: 'ORSON', body: '#8854d0', accent: '#e9dcff', helmet: '#ffd32a' },
  { name: 'TILDA', body: '#00b8d4', accent: '#d9fbff', helmet: '#ff4757' },
  { name: 'BRUNO', body: '#5d4037', accent: '#ffe0b2', helmet: '#20bf6b' },
  { name: 'WREN', body: '#ec407a', accent: '#ffe3ef', helmet: '#2e86ff' },
];

const BASE_TOP_SPEED = 430;
const BOOST_TOP_SPEED = 640;

export function makeKart(track, slot, grid) {
  const style = RACERS[slot];
  return {
    slot,
    name: style.name,
    style,
    isPlayer: slot === 0,
    x: grid.x, y: grid.y, angle: grid.angle,
    vx: 0, vy: 0,
    trackIndex: grid.index,
    raceProgress: -slot * 2, // samples of race distance, unwrapped
    lap: 1,
    finished: false,
    finishTime: 0,
    item: null,
    itemTimer: 0,
    boostTimer: 0,
    shieldTimer: 0,
    spinTimer: 0,
    driftCharge: 0,
    drifting: false,
    offroad: false,
    skill: slot === 0 ? 1 : 0.90 + ((slot * 37) % 10) * 0.014,
    laneBias: slot === 0 ? 0 : ((slot * 53) % 64) - 32,
    wobble: slot * 1.7,
    squash: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const angleLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/**
 * Advance one kart. `input` is { throttle, brake, steer (-1..1), drift }.
 * Returns events the caller turns into sound and particles.
 */
export function driveKart(kart, input, dt, track, raceTime) {
  const events = [];
  const speed = Math.hypot(kart.vx, kart.vy);
  const forwardX = Math.cos(kart.angle), forwardY = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * forwardX + kart.vy * forwardY;

  kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  kart.squash = Math.max(0, kart.squash - dt * 3);

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.angle += dt * 14;
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
  } else {
    const boosting = kart.boostTimer > 0;
    let topSpeed = (boosting ? BOOST_TOP_SPEED : BASE_TOP_SPEED) * kart.skill;
    if (kart.offroad && !boosting) topSpeed *= 0.46;

    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forwardSpeed > 190;
    if (wantDrift) {
      kart.drifting = true;
      kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
    } else {
      if (kart.drifting && kart.driftCharge > 0.55) {
        kart.boostTimer = Math.max(kart.boostTimer, 0.55 + kart.driftCharge * 0.55);
        events.push('driftBoost');
      }
      kart.drifting = false;
      kart.driftCharge = 0;
    }

    const steerAuthority = clamp(Math.abs(forwardSpeed) / 150, 0, 1);
    const turnRate = (kart.drifting ? 3.35 : 2.45) * steerAuthority;
    kart.angle += input.steer * turnRate * dt * (forwardSpeed < 0 ? -1 : 1);

    const accel = boosting ? 560 : 380;
    if (input.throttle) {
      kart.vx += Math.cos(kart.angle) * accel * dt;
      kart.vy += Math.sin(kart.angle) * accel * dt;
    }
    if (input.brake) {
      const brakeForce = forwardSpeed > 24 ? 520 : 230;
      kart.vx -= Math.cos(kart.angle) * brakeForce * dt;
      kart.vy -= Math.sin(kart.angle) * brakeForce * dt;
    }

    // Grip: kill sideways velocity, less of it while drifting so karts slide.
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    const along = kart.vx * fx + kart.vy * fy;
    const sideX = kart.vx - fx * along, sideY = kart.vy - fy * along;
    const grip = Math.pow(kart.drifting ? 0.045 : 0.0004, dt);
    kart.vx = fx * along + sideX * grip;
    kart.vy = fy * along + sideY * grip;

    const drag = Math.pow(kart.offroad ? 0.32 : 0.72, dt);
    kart.vx *= drag; kart.vy *= drag;

    const nowSpeed = Math.hypot(kart.vx, kart.vy);
    const cap = Math.max(topSpeed, nowSpeed - 260 * dt);
    if (nowSpeed > cap) {
      kart.vx *= cap / nowSpeed;
      kart.vy *= cap / nowSpeed;
    }
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  const near = nearestOnTrack(track, kart.x, kart.y, kart.trackIndex);
  const delta = indexDelta(kart.trackIndex, near.index);
  if (Math.abs(delta) < 60) kart.raceProgress += delta;
  kart.trackIndex = near.index;
  kart.offroad = near.distance > TRACK_WIDTH / 2 - 6;

  // Soft wall far off the ribbon so nobody gets lost in the scenery.
  if (near.distance > TRACK_WIDTH / 2 + 150) {
    const p = track.points[near.index];
    const pull = (near.distance - (TRACK_WIDTH / 2 + 150)) / near.distance;
    kart.x -= (kart.x - p.x) * pull;
    kart.y -= (kart.y - p.y) * pull;
    kart.vx *= 0.7; kart.vy *= 0.7;
  }

  const lapFloat = kart.raceProgress / SAMPLES;
  kart.lap = clamp(Math.floor(lapFloat) + 1, 1, 3);
  if (!kart.finished && lapFloat >= 3) {
    kart.finished = true;
    kart.finishTime = raceTime;
    events.push('finished');
  }
  return events;
}

/** AI steering: chase a point ahead on the racing line, dodge bananas. */
export function aiInput(kart, track, bananas, playerProgress, dt, rng) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookAhead = 20 + speed * 0.042;
  kart.wobble += dt * 0.35;
  const lane = kart.laneBias + Math.sin(kart.wobble) * 15;
  const target = pointAt(track, (kart.trackIndex + lookAhead) / SAMPLES, lane);

  let tx = target.x, ty = target.y;
  for (const banana of bananas) {
    const dx = banana.x - kart.x, dy = banana.y - kart.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 120 && dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle) > 30) {
      tx += -dy / (dist || 1) * 90;
      ty += dx / (dist || 1) * 90;
    }
  }

  const desired = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = Math.atan2(Math.sin(desired - kart.angle), Math.cos(desired - kart.angle));

  // Unstick routine: a kart barely moving for a while reverses out with
  // opposite lock, then rejoins the racing line.
  kart.stuckTimer = speed < 42 && kart.spinTimer <= 0 ? (kart.stuckTimer || 0) + dt : 0;
  if (kart.stuckTimer > 1.1) kart.recoverTimer = 0.85;
  if (kart.recoverTimer > 0) {
    kart.recoverTimer -= dt;
    kart.stuckTimer = 0;
    return { throttle: false, brake: true, steer: diff > 0 ? -1 : 1, drift: false };
  }

  // Rubber-banding keeps the pack honest but beatable.
  const gap = (playerProgress - kart.raceProgress) / SAMPLES;
  kart.skill = clamp(kart.skill + clamp(gap, -0.06, 0.06) * dt * 0.10, 0.86, 1.02);

  if (kart.item) {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) kart.wantItem = true;
  }

  return {
    throttle: Math.abs(diff) < 1.25,
    brake: Math.abs(diff) > 0.95 && speed > 330,
    steer: clamp(diff * 2.1, -1, 1),
    drift: Math.abs(diff) > 0.52 && speed > 300,
  };
}

/** Kart-to-kart bumps: gentle positional separation plus a shared shove. */
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01 && dist < 46) {
        const push = (46 - dist) / 2;
        const ux = dx / dist, uy = dy / dist;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const shove = 60;
        a.vx -= ux * shove; a.vy -= uy * shove;
        b.vx += ux * shove; b.vy += uy * shove;
        a.squash = b.squash = 0.5;
      }
    }
  }
}

export const ITEMS = {
  boost: { label: 'TURBO', icon: '🚀', color: '#ff9f1a' },
  banana: { label: 'BANANA', icon: '🍌', color: '#ffd32a' },
  shield: { label: 'SHIELD', icon: '🛡️', color: '#54c8ff' },
};

/** Weighted item roll: leaders get defence, trailers get comebacks. */
export function rollItem(place, rng) {
  const roll = rng();
  if (place <= 2) return roll < 0.45 ? 'banana' : roll < 0.8 ? 'shield' : 'boost';
  if (place >= 6) return roll < 0.62 ? 'boost' : roll < 0.85 ? 'shield' : 'banana';
  return roll < 0.4 ? 'boost' : roll < 0.72 ? 'banana' : 'shield';
}

/** Use a held item. Returns an event name for sound/particles, or null. */
export function useItem(kart, bananas) {
  if (!kart.item || kart.spinTimer > 0) return null;
  const item = kart.item;
  kart.item = null;
  kart.wantItem = false;
  if (item === 'boost') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.35);
    return 'boost';
  }
  if (item === 'shield') {
    kart.shieldTimer = 6;
    return 'shield';
  }
  bananas.push({
    x: kart.x - Math.cos(kart.angle) * 44,
    y: kart.y - Math.sin(kart.angle) * 44,
    owner: kart.slot,
    age: 0,
  });
  return 'banana';
}

/** Banana hazards: spin whoever touches one, unless their shield eats it. */
export function checkBananas(karts, bananas, dt) {
  const events = [];
  for (let i = bananas.length - 1; i >= 0; i--) {
    const banana = bananas[i];
    banana.age += dt;
    if (banana.age > 45) { bananas.splice(i, 1); continue; }
    for (const kart of karts) {
      if (banana.age < 0.8 && kart.slot === banana.owner) continue;
      if (Math.hypot(kart.x - banana.x, kart.y - banana.y) < 30) {
        bananas.splice(i, 1);
        if (kart.shieldTimer > 0) {
          kart.shieldTimer = 0;
          events.push({ type: 'shieldBlock', kart });
        } else if (kart.spinTimer <= 0) {
          kart.spinTimer = 1.15;
          kart.boostTimer = 0;
          events.push({ type: 'spin', kart });
        }
        break;
      }
    }
  }
  return events;
}

export { angleLerp, clamp, wrapIndex };
