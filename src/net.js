// Two-player races between two phones.
// The host's phone runs the race (computer racers, items, jump-outs) and sends
// a snapshot 20 times a second. The friend's phone drives its own kart and
// sends its position back. Phones connect directly (WebRTC); a free public
// PeerJS server only helps them find each other using the 4-letter code.
import Peer from 'peerjs';
import { ITEMS, LAPS } from './data.js';
import { makeEntityMesh, animateFlock } from './race.js';
import { animateJumper } from './jumpers.js';
import { endArena, remotePoints } from './arena.js';

const PREFIX = 'kobs-brotherly-shove-';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O, so codes are easy to read out
const SEND_EVERY = 0.05;
const TIMEOUT = 12;

const r2 = (v) => Math.round(v * 100) / 100;
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// How phones find a path to each other. STUN works on most mobile data. Wi-Fi
// routers often need a TURN relay, which passes the data through a server.
const BASE_ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];
let iceServers = BASE_ICE;

// Optional: a free Metered (Open Relay) TURN account. Put its app name and
// API key in TURN_APP / TURN_KEY and the game fetches relay logins at startup.
const TURN_APP = import.meta.env.VITE_TURN_APP || '';
const TURN_KEY = import.meta.env.VITE_TURN_KEY || '';
let iceReady = null;
function loadIce() {
  if (iceReady) return iceReady;
  iceReady = (async () => {
    if (!TURN_APP || !TURN_KEY) return;
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`https://${TURN_APP}.metered.live/api/v1/turn/credentials?apiKey=${TURN_KEY}`, { signal: ctl.signal });
      clearTimeout(t);
      const list = await r.json();
      if (Array.isArray(list) && list.length) iceServers = [...BASE_ICE.slice(0, 1), ...list, BASE_ICE[1]];
    } catch { /* fall back to the base list */ }
  })();
  return iceReady;
}

function peerOptions() {
  // For local testing: ?peer=localhost:9000 uses a local PeerJS server.
  const q = new URLSearchParams(location.search).get('peer');
  const config = { iceServers };
  if (q) {
    const [host, port] = q.split(':');
    return { host, port: Number(port), path: '/', secure: false, debug: 0, config };
  }
  return { debug: 0, config };
}

function newCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return c;
}

export class Net {
  constructor({ onMessage, onClose }) {
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.peer = null;
    this.conn = null;
    this.role = null;
    this.race = null;
    this.sendT = 0;
    this.lastRecv = performance.now();
    this.ents = new Map();
    this.closed = false;
  }

  // ---------- Connection ----------
  async host(tries = 0) {
    await loadIce();
    return this.hostNow(tries);
  }

  hostNow(tries = 0) {
    this.role = 'host';
    return new Promise((resolve, reject) => {
      const code = newCode();
      const peer = new Peer(PREFIX + code, peerOptions());
      this.peer = peer;
      peer.on('open', () => resolve(code));
      peer.on('connection', (conn) => {
        if (this.conn && this.conn.open) {
          conn.on('open', () => { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); });
          return;
        }
        this.attach(conn);
      });
      peer.on('error', (err) => {
        if (err.type === 'unavailable-id' && tries < 5) {
          peer.destroy();
          this.hostNow(tries + 1).then(resolve, reject);
        } else if (!this.conn) reject(new Error(friendlyError(err)));
      });
    });
  }

  async join(code) {
    await loadIce();
    return this.joinNow(code);
  }

  joinNow(code) {
    this.role = 'guest';
    return new Promise((resolve, reject) => {
      const peer = new Peer(peerOptions());
      this.peer = peer;
      let done = false;
      const fail = (msg) => { if (!done) { done = true; reject(new Error(msg)); } };
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
        conn.on('open', () => { if (!done) { done = true; this.attach(conn); resolve(); } });
        setTimeout(() => fail('Could not reach that race. Check the code and that the host is still waiting.'), 15000);
      });
      peer.on('error', (err) => fail(friendlyError(err)));
    });
  }

  attach(conn) {
    this.conn = conn;
    this.lastRecv = performance.now();
    conn.on('data', (m) => {
      this.lastRecv = performance.now();
      if (m && typeof m === 'object') this.handle(m);
    });
    conn.on('close', () => this.lost());
    conn.on('error', () => this.lost());
    // Keep-alive: a ping every second, even between races and on the menus,
    // so the link stays up and a dead one is noticed.
    clearInterval(this.beat);
    this.beat = setInterval(() => {
      if (this.closed) { clearInterval(this.beat); return; }
      this.send({ t: 'ping' });
      if ((performance.now() - this.lastRecv) / 1000 > TIMEOUT) this.lost();
    }, 1000);
    if (this.role === 'host') this.onMessage({ t: 'connected' });
  }

  send(m) {
    if (this.conn && this.conn.open) {
      try { this.conn.send(m); } catch { /* channel closing */ }
    }
  }

  get connected() {
    return !!(this.conn && this.conn.open) && !this.closed;
  }

  lost() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.beat);
    this.onClose();
  }

  close() {
    this.closed = true;
    clearInterval(this.beat);
    this.send({ t: 'bye' });
    setTimeout(() => {
      try { this.conn?.close(); } catch { /* already closed */ }
      try { this.peer?.destroy(); } catch { /* already gone */ }
    }, 200);
  }

  // ---------- Messages ----------
  handle(m) {
    if (m.t === 'bye') { this.lost(); return; }
    if (m.t === 'ping') return;
    const race = this.race;
    if (race && !race.disposed) {
      if (this.role === 'guest' && this.guestMessage(race, m)) return;
      if (this.role === 'host' && this.hostMessage(race, m)) return;
    }
    this.onMessage(m);
  }

  hostMessage(race, m) {
    const rk = race.karts.find((k) => k.isRemote);
    if (m.t === 'g') {
      if (!rk) return true;
      rk.net = { x: m.x, y: m.y, z: m.z, h: m.h, spd: m.spd, at: performance.now() };
      rk.spinAngle = m.spin;
      rk.driftDir = m.dd;
      rk.trick = m.tr ? { type: m.tr, t: m.tt, dur: 0.42 } : null;
      rk.courtT = m.court ? 1 : 0;
      rk.mesh.visible = !m.court;
      rk.lap = m.lap;
      if (m.fin && !rk.finished && !race.arena) {
        rk.lap = LAPS + 1;
        race.finish(rk);
        // Their phone has gone to the results; a computer racer takes the wheel for the victory lap.
        rk.isRemote = false;
      }
      return true;
    }
    if (m.t === 'use' || m.t === 'tap') {
      if (rk && !rk.finished) race.tapItem(rk);
      return true;
    }
    if (m.t === 'pts') {
      if (rk && race.arena) remotePoints(race, rk, m);
      return true;
    }
    if (m.t === 'stomp') {
      const o = race.karts[m.idx];
      if (rk && o && o !== rk && race.arena && race.state === 'racing') race.hit(o, rk, 'bounce', 1.3, 'stomp');
      return true;
    }
    if (m.t === 'drag') {
      if (rk && !rk.finished) race.dragItem(rk);
      return true;
    }
    return false;
  }

  guestMessage(race, m) {
    const me = race.player;
    switch (m.t) {
      case 's': this.applySnapshot(race, m); return true;
      case 'hit': {
        const by = m.by >= 0 ? race.karts[m.by] : null;
        const ok = race.hit(me, by, m.kind, m.dur, m.cause);
        if (ok && m.kind === 'slow') {
          me.slowT = 2.8;
          me.spinT = 0;
          me.invulnT = 0;
          race.hud.pigeons(2.8);
        }
        if (ok && m.cause && /zombie|mummer/.test(m.cause)) me.speed *= 0.55;
        return true;
      }
      case 'boost': race.boost(me, m.d); return true;
      case 'strut': race.startStrut(me, m.d); return true;
      case 'gotem': race.cheer(m.name, m.line); return true;
      case 'santa': race.santaWin(race.karts[m.idx]); return true;
      case 'fx':
        if (m.fx === 'puff') race.particles.emit(m.x, m.y + 1, m.z, 40, { color: m.kind === 'zombie' ? '#8fc26a' : m.kind === 'santa' ? '#ffffff' : '#ff3fa4', speed: 6, up: 4, life: 0.8, gravity: 4, spread: 1.2, abs: true });
        else if (m.fx === 'splash') { race.particles.emit(m.x, 0.5, m.z, 50, { color: '#7fd6ff', speed: 12, up: 5, life: 0.7, spread: 3 }); race.sound.splash(); }
        else if (m.fx === 'radio') race.radio([m.who, m.line]);
        else if (m.fx === 'shock') { race.shockwave(m.x, m.z, m.y); race.sound.bell(true); }
        else if (m.fx === 'speak') race.speak(m.text, m.who, 3);
        return true;
      default: return false;
    }
  }

  // ---------- Every frame ----------
  tick(race, dt) {
    if (!this.connected) return;
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = SEND_EVERY;
    if (this.role === 'host') this.send(this.snapshot(race));
    else {
      const p = race.player;
      this.send({
        t: 'g', x: r2(p.x), y: r2(p.y), z: r2(p.z), h: r2(p.heading), spd: r2(p.speed),
        spin: r2(p.spinAngle), dd: p.driftDir, tr: p.trick ? p.trick.type : 0, tt: p.trick ? r2(p.trick.t) : 0,
        court: p.courtT > 0 ? 1 : 0, lap: p.lap, fin: p.finished && !race.santaWinner ? 1 : 0,
      });
    }
  }

  // Ease a kart driven by the other phone toward where it should be now.
  driveKart(k, dt) {
    const race = this.race;
    if (k.isRemote) {
      // Timers the remote kart's own phone doesn't track for the host.
      k.invulnT -= dt;
      k.hitCooldown -= dt;
      if (k.shieldT > 0) k.shieldT -= dt;
      if (k.rollT > 0) {
        k.rollT -= dt;
        if (k.rollT <= 0) k.itemUses = ITEMS[k.item].uses;
      }
    }
    const n = k.net;
    if (!n) return;
    const age = Math.min(0.25, (performance.now() - n.at) / 1000);
    const tx = n.x + Math.sin(n.h) * n.spd * age;
    const tz = n.z + Math.cos(n.h) * n.spd * age;
    const a = 1 - Math.exp(-dt * 12);
    if (Math.hypot(tx - k.x, tz - k.z) > 15) {
      k.x = tx; k.z = tz; k.y = n.y; k.heading = n.h;
    } else {
      k.x += (tx - k.x) * a;
      k.z += (tz - k.z) * a;
      k.y += (n.y - k.y) * a;
      k.heading += wrapAngle(n.h - k.heading) * a;
    }
    k.speed = n.spd;
    const nr = race.track.nearest(k.x, k.z, k.idx);
    k.idx = nr.i;
    k.prevS = k.s;
    k.s = nr.s;
    k.lat = nr.lat;
  }

  // ---------- Host: what the friend's phone needs to draw ----------
  snapshot(race) {
    const k = race.karts.map((c) => [
      r2(c.x), r2(c.y), r2(c.z), r2(c.heading), r2(c.speed), r2(c.spinAngle), c.driftDir,
      c.trick ? c.trick.type : 0, c.trick ? r2(c.trick.t) : 0, c.place, c.lap,
      c.finished ? 1 : 0, r2(c.finishTime), (c.boostT > 0 ? 1 : 0) | (c.shieldT > 0 ? 2 : 0) | (c.mesh.visible ? 4 : 0) | (c.strutT > 0 ? 8 : 0) | (c.towT > 0 ? 16 : 0),
      c.item || 0, c.itemUses, c.rollT > 0 ? 1 : 0, c.tokens, c.slowT > 0 ? 1 : 0, c.held || 0,
      c.score || 0, c.bestTrick || 0,
    ]);
    const e = [];
    const p3 = (m) => [r2(m.position.x), r2(m.position.y), r2(m.position.z)];
    for (const pr of race.projectiles) e.push([pr.id, 'p:' + pr.type, ...p3(pr.mesh)]);
    for (const tp of race.traps) e.push([tp.id, 't:' + tp.type, ...p3(tp.mesh)]);
    for (const f of race.flocks) e.push([f.id, 'f', ...p3(f.mesh)]);
    for (const j of race.jumpers.list) e.push([1e6 + j.id, 'j:' + j.kind, ...p3(j.mesh), r2(j.mesh.rotation.y), r2(j.t), r2(j.phase)]);
    const tr = race.track;
    const bags = tr.itemSlots.map((s) => (s.mesh.visible ? 1 : 0)).join('');
    const toks = tr.tokenSpots.map((s) => (s.mesh.visible ? 1 : 0)).join('');
    return { t: 's', st: race.state, rt: r2(race.raceTime), k, e, bags, toks };
  }

  // ---------- Friend's phone: copy the host's world ----------
  applySnapshot(race, m) {
    const now = performance.now();
    if (race.arena && m.st === 'finished') {
      race.netFinished = true;
      // Final scores first, then call time.
      m.k.forEach((row, i) => { if (race.karts[i]) race.karts[i].score = row[20] || 0; });
      endArena(race);
    }
    m.k.forEach((row, i) => {
      const c = race.karts[i];
      if (!c) return;
      if (race.arena) {
        c.score = row[20] || 0;
        c.bestTrick = row[21] || 0;
      }
      const [x, y, z, h, spd, spin, dd, tr, tt, place, lap, fin, finT, flags, item, uses, rolling, tokens] = row;
      c.place = place;
      c.held = row[19] || null;
      if (c.isPlayer) {
        if (!(c.itemLockT > race.time)) {
          const had = c.item;
          c.item = item || null;
          c.itemUses = uses;
          c.rollT = rolling ? Math.max(c.rollT, 0.3) : 0;
          if (!had && c.item) race.sound.blip(500, 0.05);
        }
        if (tokens > c.tokens) { race.sound.token(); c.coinsGot = (c.coinsGot || 0) + (tokens - c.tokens); }
        c.tokens = tokens;
        c.shieldT = flags & 2 ? 1 : 0;
        if (c.shieldT) race.addLid(c);
        c.strutVis = !!(flags & 8);
        return;
      }
      c.net = { x, y, z, h, spd, at: now };
      c.spinAngle = spin;
      c.driftDir = dd;
      c.trick = tr ? { type: tr, t: tt, dur: 0.42 } : null;
      c.lap = lap;
      c.finished = !!fin;
      c.finishTime = finT;
      c.boostT = flags & 1 ? 0.2 : 0;
      c.shieldT = flags & 2 ? 1 : 0;
      if (c.shieldT) race.addLid(c);
      c.courtT = flags & 4 ? 0 : 1;
      c.strutVis = !!(flags & 8);
      c.mesh.visible = !!(flags & 4);
      if (flags & 16) race.hookTow(c);
      else if (c.towMesh) { c.mesh.remove(c.towMesh); c.towMesh = null; }
    });
    // Items in flight, traps, pigeons and jump-outs
    const seen = new Set();
    for (const [id, kind, x, y, z, ry, t, phase] of m.e) {
      seen.add(id);
      let ent = this.ents.get(id);
      if (!ent) {
        const mesh = makeEntityMesh(kind);
        mesh.position.set(x, y, z);
        race.scene.add(mesh);
        ent = { mesh, kind };
        this.ents.set(id, ent);
        if (kind === 'j:zombie') race.sound.groan();
        if (kind === 'j:mummer') race.sound.strut();
      }
      ent.to = [x, y, z];
      ent.ry = ry;
      ent.t = t;
      ent.phase = phase;
      ent.at = now;
    }
    for (const [id, ent] of this.ents) {
      if (!seen.has(id)) {
        race.scene.remove(ent.mesh);
        this.ents.delete(id);
      }
    }
    const tr = race.track;
    tr.itemSlots.forEach((s, i) => {
      const vis = m.bags[i] === '1';
      s.mesh.visible = vis;
      s.cooldown = vis ? 0 : 1;
    });
    tr.tokenSpots.forEach((s, i) => {
      const vis = m.toks[i] === '1';
      s.mesh.visible = vis;
      s.cooldown = vis ? 0 : 1;
    });
  }

  mirrorWorld(dt) {
    const race = this.race;
    const now = performance.now();
    const a = 1 - Math.exp(-dt * 18);
    for (const ent of this.ents.values()) {
      const p = ent.mesh.position;
      p.x += (ent.to[0] - p.x) * a;
      p.y += (ent.to[1] - p.y) * a;
      p.z += (ent.to[2] - p.z) * a;
      if (ent.kind.startsWith('j:')) {
        ent.mesh.rotation.y = ent.ry;
        animateJumper(ent.mesh, ent.kind.slice(2), ent.t + (now - ent.at) / 1000, ent.phase);
      } else if (ent.kind === 'f') animateFlock(ent.mesh, race.time);
      else if (ent.kind.startsWith('p:')) ent.mesh.rotation.x += dt * 8;
    }
  }

  clearMirror(scene) {
    for (const ent of this.ents.values()) scene.remove(ent.mesh);
    this.ents.clear();
  }
}

function friendlyError(err) {
  switch (err && err.type) {
    case 'peer-unavailable': return 'No race found with that code. Check the letters and try again.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed': return 'Could not reach the connection service. Check your internet and try again.';
    case 'browser-incompatible': return 'This browser can’t do two-player races. Try Chrome or Safari.';
    default: return 'Connection problem. Try again.';
  }
}
