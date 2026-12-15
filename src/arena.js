// Battle and Big Air in the bowl. Launch ramps, scoring, and arena AI.
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export const ARENA_MODES = {
  battle: { name: 'Battle', time: 150 },
  bigair: { name: 'Big Air', time: 120 },
};

const TRICK_POINTS = { flip: 15, backflip: 15, rollL: 12, rollR: 12, spin: 10 };

export const ARENA_LINES = {
  battle: [
    ['Big Sal', 'Battle time! Points for every hit. Land on somebody for a bonus.'],
    ['Tina from Tacony', 'Live from the arena, where the karts are angry and the walls are hard.'],
    ['Big Sal', 'Join, or Die! That\'s what the snake said, and that\'s what this battle is about.'],
  ],
  bigair: [
    ['Big Sal', 'Big Air contest! Hit the orange ramps, do tricks, land clean. Style points, baby!'],
    ['Tina from Tacony', 'The judges are here. The judges are me. Impress me.'],
  ],
  bowl: ['Tina from Tacony', 'Live from under I-95, where the concrete is hard and the karts are harder.'],
  rooftops: ['Tina from Tacony', 'We\'re up on the roofs tonight. Mind the alleys, and somebody turn down that grill.'],
  fdr: ['Big Sal', 'FDR Skatepark! Built by skaters, now wrecked by karts. Respect the concrete.'],
  harbor: ['Tina from Tacony', 'Down at the harbor, where folks are napping in hammocks. Not for long.'],
  stomp: ['Landed right on ya!', 'Special delivery from the sky!', 'Air mail, jawn!'],
};

export function setupArena(race, mode) {
  race.arena = mode;
  race.arenaTime = ARENA_MODES[mode].time;
  for (const k of race.karts) { k.score = 0; k.airT = 0; k.bestTrick = 0; }
  if (mode === 'bigair') {
    for (const sl of race.track.itemSlots) { sl.mesh.visible = false; sl.cooldown = 1e9; }
  }
  // Points for landing hits in Battle.
  const baseHit = race.hit.bind(race);
  race.hit = (target, by, kind, dur, cause) => {
    if (race.arena === 'bigair' && cause !== 'stomp') return false;
    const shielded = target.shieldT > 0 || target.held;
    const ok = baseHit(target, by, kind, dur, cause);
    if (ok && by && by !== target && !shielded && race.state === 'racing' && race.role !== 'guest') {
      addScore(race, by, cause === 'stomp' ? 5 : 3, cause === 'stomp' ? 'STOMP!' : 'HIT!');
    }
    return ok;
  };
}

export function addScore(race, k, pts, why, best = 0) {
  // On the friend's phone the host keeps score; just tell the host.
  if (race.role === 'guest') {
    if (k.isPlayer) race.net.send({ t: 'pts', n: pts, best });
  } else {
    k.score = (k.score || 0) + pts;
    if (best) k.bestTrick = Math.max(k.bestTrick || 0, best);
  }
  if (k.isPlayer) race.popup(`${why} +${pts}`, '#7dff7d', 'announcer');
}

export function arenaTick(race, dt) {
  if (race.state !== 'racing') return;
  const left = race.arenaTime - race.raceTime;
  if (race.arenaLine && race.raceTime > 9) { race.radio(race.arenaLine); race.arenaLine = null; }
  if (left <= 10 && !race.tenWarned) { race.tenWarned = true; race.hud.countdown('10 SECONDS!'); }
  // The friend's phone waits for the host to call time (with a fallback).
  if (left <= 0 && (race.role !== 'guest' || race.netFinished || left < -5)) endArena(race);
}

export function endArena(race) {
  if (race.state !== 'racing') return;
  race.state = 'finished';
  for (const k of race.karts) { k.finished = true; k.finishTime = race.raceTime; }
  race.sound.bell();
  setTimeout(() => race.sound.bell(), 450);
  const top = [...race.karts].sort((a, b) => b.score - a.score)[0];
  race.hud.countdown(top.isPlayer ? 'YOU WIN!' : 'TIME!');
  race.radio(['Big Sal', `That's time! ${top.name} takes it with ${top.score} points!`]);
  race.finishAt = race.time + 3.2;
}

// Host: points the friend's phone earned on its own (tricks).
export function remotePoints(race, k, m) {
  if (race.state !== 'racing') return;
  k.score = (k.score || 0) + Math.max(0, Math.min(2000, Number(m.n) || 0));
  k.bestTrick = Math.max(k.bestTrick || 0, Number(m.best) || 0);
}

// Called every frame for each kart after it moves. Handles walls, launch
// ramps and the slide back down.
export function arenaBank(race, k, dt, g) {
  const tr = race.track;
  const b = tr.bank;
  const onGround = k.vy === 0 && k.y - g < 0.12;
  if (!onGround) {
    k.airT += dt;
    // Home in a little on whoever you launched at.
    const t = k.launchTarget;
    if (t && !t.finished) {
      const want = Math.atan2(t.x - k.x, t.z - k.z);
      k.heading += clamp(wrapAngle(want - k.heading), -2.2 * dt, 2.2 * dt);
    }
    return;
  }
  const side = Math.sign(k.lat) || 1;
  const d = Math.abs(k.lat) - tr.roadHalf;
  if (d <= 0) return;
  const outV = ((k.lat - k.prevLat) / dt) * side;
  const f = tr.frame(k.s);
  if (d > b.width - 1.3 && outV > 4) {
    launch(race, k, side, tr.padAt(k.s, side), outV, f);
    return;
  }
  // Gravity pulls you back down the wall.
  const slope = tr.bankSlope(k.lat);
  const push = slope * 7 * dt;
  k.x -= f.nx * side * push;
  k.z -= f.nz * side * push;
  if (outV > 0) k.speed -= slope * 9 * dt;
}

function launch(race, k, side, pad, outV, f) {
  const tr = race.track;
  const out = { x: f.nx * side, z: f.nz * side };
  const H = tr.bank.height;
  k.vy = pad ? 17 : 8 + Math.min(outV, 20) * 0.25;
  k.y += 0.1;
  k.airT = 0;
  k.launchPad = pad;
  k.launchTarget = null;
  let target = null;
  if (pad && race.arena === 'battle') {
    let best = -1;
    for (const o of race.karts) {
      if (o === k || o.courtT > 0) continue;
      const dx = o.x - k.x;
      const dz = o.z - k.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 75 || dist < 6) continue;
      const facing = -(dx * out.x + dz * out.z) / dist; // toward the inside
      const score = facing - dist / 150;
      if (facing > 0.15 && score > best) { best = score; target = o; }
    }
  }
  if (target) {
    const T = (k.vy + Math.sqrt(k.vy * k.vy + 2 * 28 * (H + 0.5))) / 28;
    const tx = target.x + Math.sin(target.heading) * target.speed * T * 0.6;
    const tz = target.z + Math.cos(target.heading) * target.speed * T * 0.6;
    k.heading = Math.atan2(tx - k.x, tz - k.z);
    k.speed = clamp(Math.hypot(tx - k.x, tz - k.z) / T, 12, 38);
    k.launchTarget = target;
    k.stompArmed = true;
  } else {
    // Halfpipe: bounce back toward the inside of the bowl.
    const hx = Math.sin(k.heading);
    const hz = Math.cos(k.heading);
    const dot = hx * out.x + hz * out.z;
    const rx = hx - 2 * dot * out.x;
    const rz = hz - 2 * dot * out.z;
    k.heading = Math.atan2(rx, rz);
    k.speed = Math.max(k.speed, pad ? 24 : 14) * (pad ? 1.1 : 0.9);
    k.stompArmed = pad;
  }
  if (pad) {
    race.particles.emit(k.x, k.y + 0.5, k.z, 24, { color: pick(['#ff6a00', '#ffe14d']), speed: 8, up: 6, life: 0.6, spread: 2 });
    if (k.isPlayer) {
      race.sound.boost();
      race.popup(target ? `LAUNCH! Incoming on ${target.name}!` : 'LAUNCH!', '#ff8a00', 'announcer');
    }
  }
}

// Landing: stomps on whoever is underneath.
export function arenaLand(race, k) {
  if (!k.stompArmed) return;
  k.stompArmed = false;
  k.launchTarget = null;
  for (const o of race.karts) {
    if (o === k) continue;
    if ((o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 3.8 * 3.8 && Math.abs(o.y - k.y) < 2.5) {
      if (race.role === 'guest') {
        if (o.courtT > 0 || o.finished) continue;
        race.net.send({ t: 'stomp', idx: o.index });
        race.popup('STOMP! +5', '#7dff7d', 'announcer');
        race.hud.feed(`${o.name}: “${pick(ARENA_LINES.stomp)}”`);
        continue;
      }
      if (race.hit(o, k, 'bounce', 1.3, 'stomp') && k.isPlayer) race.hud.feed(`${o.name}: “${pick(ARENA_LINES.stomp)}”`);
    }
  }
}

// Trick scoring when you land.
export function arenaTricks(race, k) {
  const done = k.tricksDone;
  const air = k.airT;
  k.airT = 0;
  k.trickTried = false;
  if (k.trick) {
    k.trick = null;
    k.tricksDone = [];
    k.spinT = Math.max(k.spinT, 0.7);
    k.speed *= 0.6;
    if (k.isPlayer) {
      race.sound.hit();
      race.popup('Bailed it! No points.', '#ff6060');
    }
    return;
  }
  if (race.arena === 'battle') {
    if (done.length) {
      race.boost(k, 0.5 + Math.min(done.length, 3) * 0.35);
      addScore(race, k, done.length, done.length > 1 ? `${done.length}x combo` : 'Trick');
    }
    k.tricksDone = [];
    return;
  }
  // Big Air: trick points x combo, plus air time and the launch ramp.
  let pts = 0;
  for (const t of done) pts += TRICK_POINTS[t] || 10;
  const combo = new Set(done).size;
  pts *= Math.max(1, combo);
  const airPts = air > 0.8 ? Math.round(air * 8) : 0;
  const total = done.length ? pts + airPts + (k.launchPad ? 5 : 0) : airPts > 6 ? airPts : 0;
  k.launchPad = false;
  if (total > 0) {
    if (race.role === 'guest') race.net.send({ t: 'pts', n: total, best: total });
    else {
      k.score += total;
      k.bestTrick = Math.max(k.bestTrick || 0, total);
    }
    if (done.length) race.boost(k, 0.6);
    if (k.isPlayer) {
      const label = done.length ? `${combo > 1 ? `${combo}-TRICK COMBO! ` : ''}+${total}` : `Big air +${total}`;
      race.popup(label, combo > 1 ? '#ffd23f' : '#7dff7d', 'announcer');
      if (done.length) race.sound.pickup();
    }
  }
  k.tricksDone = [];
}

// Computer karts in the bowl: hunt people, grab items, use the ramps.
export function arenaAI(race, k, dt) {
  const tr = race.track;
  k.goalT = (k.goalT || 0) - dt;
  if (k.goalT <= 0 || !k.goal) {
    k.goalT = 1.2 + Math.random() * 1.5;
    k.goal = pickGoal(race, k);
  }
  // Unstick
  if (race.state === 'racing' && Math.abs(k.speed) < 3 && k.spinT <= 0) k.stuckT = (k.stuckT || 0) + dt;
  else k.stuckT = 0;
  if (k.stuckT > 1.2) { k.reverseT = 0.8; k.stuckT = 0; k.goal = null; }
  if (k.reverseT > 0) {
    k.reverseT -= dt;
    return { steer: 1, gas: false, brake: true, drift: false, item: false };
  }
  if (k.goal && k.goal.slot && (k.goal.slot.cooldown > 0 || k.item)) k.goal = pickGoal(race, k);
  const g = k.goal;
  let tx;
  let tz;
  if (g && g.kart) {
    tx = g.kart.x + Math.sin(g.kart.heading) * g.kart.speed * 0.4;
    tz = g.kart.z + Math.cos(g.kart.heading) * g.kart.speed * 0.4;
  } else if (g) {
    tx = g.x;
    tz = g.z;
  } else {
    const p = tr.point(k.s + 20, 0);
    tx = p.x;
    tz = p.z;
  }
  const want = Math.atan2(tx - k.x, tz - k.z);
  const diff = wrapAngle(want - k.heading);
  const steer = clamp(-diff * 2.4, -1, 1);
  const dist = Math.hypot(tx - k.x, tz - k.z);
  const lining = g && g.slot && dist < 18 && Math.abs(diff) > 0.6 && k.speed > 6;
  const brake = (Math.abs(diff) > 1.9 && k.speed > 10) || (lining && k.speed > 14);
  const item = race.arena === 'battle' && k.item && k.rollT <= 0 && wantsItem(race, k);
  if (g && !g.kart && !k.item && dist < 3) k.goalT = 0;
  return { steer, gas: !lining || k.speed < 12, brake, drift: false, item };
}

function pickGoal(race, k) {
  const tr = race.track;
  const rampGoal = () => {
    let best = null;
    let bd = 1e9;
    for (const p of tr.launchPads) {
      const q = tr.point(p.s, p.side * (tr.wall + 3));
      const d = Math.hypot(q.x - k.x, q.z - k.z);
      if (d < bd && d > 12) { bd = d; best = q; }
    }
    return best ? { x: best.x, z: best.z } : null;
  };
  if (race.arena === 'bigair') return rampGoal();
  const r = Math.random();
  if (!k.item && r < 0.8) {
    let best = null;
    let bd = 1e9;
    for (const sl of tr.itemSlots) {
      if (sl.cooldown > 0) continue;
      const d = Math.hypot(sl.x - k.x, sl.z - k.z);
      if (d < bd) { bd = d; best = sl; }
    }
    if (best) return { x: best.x, z: best.z, slot: best };
  }
  if (k.item ? r > 0.7 : r >= 0.8) return rampGoal();
  const others = race.karts.filter((o) => o !== k && o.courtT <= 0);
  others.sort((a, b) => Math.hypot(a.x - k.x, a.z - k.z) - Math.hypot(b.x - k.x, b.z - k.z));
  const pickOne = Math.random() < 0.35 ? race.player : others[0];
  return pickOne ? { kart: pickOne } : null;
}

function wantsItem(race, k) {
  // Don't sit on an item forever.
  k.holdT = (k.holdT || 0) + 1 / 60;
  if (k.holdT > 5) { k.holdT = 0; return true; }
  if (Math.random() > race.diff.aiItemSkill + 0.3) return false;
  switch (k.item) {
    case 'cheesesteak': case 'hoagie': case 'lid': case 'strut': case 'pigeons': return true;
    case 'bell': return race.karts.some((o) => o !== k && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 12 * 12);
    default: {
      const t = aimTarget(race, k);
      return !!t;
    }
  }
}

// Closest kart roughly in front of you, for thrown items.
export function aimTarget(race, k, range = 60) {
  let best = null;
  let bd = 1e9;
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  for (const o of race.karts) {
    if (o === k || o.courtT > 0) continue;
    const dx = o.x - k.x;
    const dz = o.z - k.z;
    const d = Math.hypot(dx, dz);
    if (d < 3 || d > range) continue;
    if ((dx * fx + dz * fz) / d < 0.45) continue;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
