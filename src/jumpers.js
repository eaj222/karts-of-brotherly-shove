// Surprise characters that jump off the sidewalk into the road:
// cartoon zombies and Mummers strutters. Hit one and you spin out; they vanish in a puff.
// Santa only shows up while a human racer is holding the Snowball.
import { buildZombie, buildMummer, buildSanta } from './models.js';
import { JUMPER_LINES, SANTA } from './data.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LUNGE = 1.1; // seconds to jump from the curb into the road
const LIFE = 7.5;
const SANTA_LIFE = 13;

export function makeJumperMesh(kind) {
  if (kind === 'santa') return buildSanta();
  return kind === 'zombie' ? buildZombie() : buildMummer();
}

export function animateJumper(mesh, kind, time, phase) {
  const u = mesh.userData;
  const t = time * (kind === 'zombie' ? 5 : kind === 'santa' ? 10 : 8) + phase;
  u.legs[0].rotation.x = Math.sin(t) * 0.5;
  u.legs[1].rotation.x = -Math.sin(t) * 0.5;
  if (kind === 'zombie') {
    u.body.rotation.z = Math.sin(t * 0.5) * 0.15;
    u.head.rotation.z = Math.sin(t * 0.7) * 0.3;
    u.arms.forEach((a, k) => { a.rotation.x = -Math.PI / 2 + 0.15 + Math.sin(t + k) * 0.15; });
  } else if (kind === 'santa') {
    u.body.position.y = 0.8 + Math.abs(Math.sin(t)) * 0.1;
    u.arms.forEach((a, k) => { a.rotation.x = Math.sin(t + k * Math.PI) * 0.8; });
    u.head.rotation.y = Math.sin(time * 1.5) * 0.4;
  } else {
    u.body.position.y = 0.85 + Math.abs(Math.sin(t)) * 0.12;
    u.body.rotation.y = Math.sin(t * 0.5) * 0.35;
    u.fan.rotation.z = Math.sin(t) * 0.12;
    u.arms.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * (2.3 + Math.sin(t + k * 3) * 0.3); });
  }
}

export class Jumpers {
  constructor(race) {
    this.race = race;
    this.list = [];
    this.nextId = 1;
    this.cooldown = 9 + Math.random() * 5; // a quiet first stretch
    this.santaCooldown = 3;
    this.radioDone = { zombie: false, mummer: false, santa: false };
    const d = race.difficulty;
    this.gap = d === 'plain' ? [11, 18] : d === 'whiz' ? [6, 11] : [8, 14];
  }

  // Keep them away from the start line, the jump, and the car wash.
  okSpot(s) {
    const tr = this.race.track;
    const ss = tr.wrapS(s);
    if (ss < 40 || ss > tr.length - 40) return false;
    if (ss > tr.ramp0 - 35 && ss < tr.pit1 + 25) return false;
    if (ss > tr.wash0 - 15 && ss < tr.wash1 + 15) return false;
    if (tr.kickers.some((k) => ss > k.s0 - 30 && ss < k.s1 + 20)) return false;
    return true;
  }

  get santa() {
    return this.list.find((j) => j.kind === 'santa');
  }

  spawn(forceKind, forceDist, near) {
    const r = this.race;
    const p = near || r.player;
    const s = p.s + (forceDist ?? 48 + Math.random() * 22);
    if (!forceKind && !this.okSpot(s)) return false;
    const kind = forceKind || (Math.random() < 0.6 ? 'zombie' : 'mummer');
    const side = Math.random() < 0.5 ? -1 : 1;
    const WALL = r.track.wall;
    const mesh = makeJumperMesh(kind);
    const santa = kind === 'santa';
    const j = {
      id: this.nextId++, kind, mesh, s, side, t: 0,
      fromLat: side * (WALL + 1.5),
      // Lands in a driving lane, then keeps wandering across.
      toLat: santa ? side * (WALL - 2) : side * (1.5 + Math.random() * (r.track.roadHalf - 3)),
      drift: -side * (kind === 'zombie' ? 1.1 : santa ? 3.4 : 1.8),
      phase: Math.random() * 6,
    };
    j.lat = j.fromLat;
    r.scene.add(mesh);
    this.list.push(j);
    this.place(j, 0);
    if (santa) {
      r.speak(pick(SANTA.santa), 'santa', 3);
      r.event({ fx: 'speak', text: 'Ho ho ho!', who: 'santa' });
      if (!this.radioDone.santa) {
        this.radioDone.santa = true;
        r.radio(pick(SANTA.appear), true);
      }
      return true;
    }
    r.sound[kind === 'zombie' ? 'groan' : 'strut']?.();
    if (!this.radioDone[kind] && r.radioCooldown <= 0) {
      this.radioDone[kind] = true;
      r.radio(pick(JUMPER_LINES[kind].radio), true);
      r.radioCooldown = 8;
    } else if (Math.random() < 0.5) {
      r.hud.feed(`${kind === 'zombie' ? 'Zombie' : 'Strutter'}: “${pick(JUMPER_LINES[kind].spawn)}”`);
    }
    return true;
  }

  place(j, hop) {
    const tr = this.race.track;
    const f = tr.frame(j.s);
    j.mesh.position.set(f.x + f.nx * j.lat, Math.max(0, tr.ground(j.s)) + hop + tr.hill(j.s), f.z + f.nz * j.lat);
    // Face across the road, toward where they're heading.
    j.mesh.rotation.y = Math.atan2(-j.side * f.nx, -j.side * f.nz);
  }

  update(dt) {
    const r = this.race;
    if (r.state === 'racing' && !r.player.finished) {
      this.cooldown -= dt;
      if (this.cooldown <= 0 && this.list.length < 2) {
        this.cooldown = this.spawn() ? this.gap[0] + Math.random() * (this.gap[1] - this.gap[0]) : 1;
      }
    }
    // Santa jogs out while a human racer is holding the Snowball.
    if (r.state === 'racing') {
      const holders = r.karts.filter((k) => (k.isPlayer || k.isRemote) && k.item === 'snowball' && k.rollT <= 0 && !k.finished && k.courtT <= 0);
      if (holders.length && !this.santa) {
        this.santaCooldown -= dt;
        if (this.santaCooldown <= 0) {
          const h = pick(holders);
          this.spawn('santa', 42 + Math.random() * 14, h);
          this.santaCooldown = 12;
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const j = this.list[i];
      j.t += dt;
      let hop = 0;
      if (j.kind !== 'santa' && j.t < LUNGE) {
        const a = j.t / LUNGE;
        const e = 1 - (1 - a) * (1 - a);
        j.lat = j.fromLat + (j.toLat - j.fromLat) * e;
        hop = Math.sin(a * Math.PI) * 1.6;
      } else {
        j.lat += j.drift * dt;
      }
      this.place(j, hop);
      animateJumper(j.mesh, j.kind, j.t, j.phase);
      const life = j.kind === 'santa' ? SANTA_LIFE : LIFE;
      if (Math.abs(j.lat) > this.race.track.wall + 2 && j.t > 1) this.remove(i, false);
      else if (j.t > life || (j.kind !== 'santa' && this.checkHits(j))) this.remove(i, true);
    }
  }

  checkHits(j) {
    const r = this.race;
    const x = j.mesh.position.x, z = j.mesh.position.z;
    for (const k of r.karts) {
      if ((k.x - x) ** 2 + (k.z - z) ** 2 > 1.9 * 1.9 || k.y > j.mesh.position.y + 2) continue;
      if (k.jumperCooldown > r.time) continue;
      k.jumperCooldown = r.time + 1;
      this.hits = (this.hits || 0) + 1;
      const hitIt = r.hit(k, null, 'spin', 0.85, j.kind);
      if (k.isPlayer) {
        r.hud.feed(pick(JUMPER_LINES[j.kind].hit));
        r.jumperHits = (r.jumperHits || 0) + 1;
      }
      if (hitIt && !k.isRemote) k.speed *= 0.55;
      return true;
    }
    return false;
  }

  remove(i, poof) {
    const r = this.race;
    const j = this.list[i];
    if (poof) r.puff(j.mesh.position, j.kind);
    r.scene.remove(j.mesh);
    this.list.splice(i, 1);
  }

  dispose() {
    for (const j of this.list) this.race.scene.remove(j.mesh);
    this.list = [];
  }
}
