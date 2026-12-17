// One race on Broad Street Run: karts, driving, computer racers, items,
// the Liberty Bell start, laps, Stadium Court and the finish.
import * as THREE from 'three';
import { Jumpers, makeJumperMesh } from './jumpers.js';
import { buildKart, buildPigeonFlock, buildSnowball, mat, waveFlag } from './models.js';
import { Particles } from './particles.js';
import { setupArena, arenaTick, arenaBank, arenaLand, arenaTricks, arenaAI, aimTarget, ARENA_LINES } from './arena.js';
import { loadGhost, saveGhost, sampleGhost, GHOST_STEP } from './ghost.js';
import { customVoice } from './audio.js';
import { WEIGHT_CLASSES, KART_BODIES, WHEELS, HORNS, ITEMS, ITEM_ODDS, LINGO, RADIO, LAPS, DIFFICULTIES, WIPEOUT_BY, TRICKS, TRICK_CHEERS, SANTA, STEPS, DUDS } from './data.js';

// Items you can drag behind your kart as a shield.
const DRAGGABLE = new Set(['pretzel', 'balloon', 'battery', 'pothole', 'mustard', 'waterice']);

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

function weightedPick(table) {
  const entries = Object.entries(table);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return k;
  }
  return entries[0][0];
}

class Kart {
  constructor(spec, isPlayer) {
    this.spec = spec;
    this.name = spec.driver.name;
    this.isPlayer = isPlayer;
    const wc = WEIGHT_CLASSES[spec.driver.weight] || WEIGHT_CLASSES.medium;
    const kb = KART_BODIES[spec.kart] || KART_BODIES.grill;
    this.top = wc.top + kb.top;
    this.accel = wc.accel + kb.accel;
    this.turn = wc.turn + kb.turn;
    this.mass = wc.mass + kb.mass;
    // Grip: helps on cobbles, sand and ice (some bodies and wheels have it).
    this.grip = Math.min(0.7, (kb.grip || 0) + ((WHEELS[spec.wheels] || {}).grip || 0));
    this.mesh = buildKart(spec);
    this.x = 0; this.z = 0; this.y = 0; this.vy = 0;
    this.heading = 0; this.speed = 0;
    this.s = 0; this.idx = -1; this.lat = 0; this.lap = 0; this.prevS = 0;
    this.item = null; this.itemUses = 0; this.rollT = 0;
    this.tokens = 0;
    this.boostT = 0; this.spinT = 0; this.spinAngle = 0; this.slowT = 0; this.stallT = 0; this.greaseT = 0; this.towT = 0;
    this.shieldT = 0; this.invulnT = 0; this.offroadT = 0; this.courtT = 0;
    this.driftDir = 0; this.driftCharge = 0; this.driftHeld = false;
    this.lastSlopeV = 0; this.lastGoodS = 0;
    this.finished = false; this.finishTime = 0; this.lapStart = 0; this.lapTimes = [];
    this.place = 1; this.washed = false; this.hitCooldown = 0;
    this.aiTopMul = 1; this.lane = 0; this.laneT = 0; this.aiItemT = 2;
    this.lid = null;
    this.trick = null; this.tricksDone = []; this.trickTried = false;
    this.mesh.rotation.order = 'YXZ';
  }

  get progress() {
    return this.lap * 100000 + this.s;
  }
}

function ghostMesh(spec) {
  const m = buildKart(spec);
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.transparent = true;
    o.material.opacity = 0.45;
    if (o.material.emissive) o.material.emissive.set('#3fa8ff');
    o.material.depthWrite = false;
    o.castShadow = false;
  });
  if (m.userData.shadow) m.userData.shadow.visible = false;
  m.rotation.order = 'YXZ';
  return m;
}

export class Race {
  constructor({ scene, camera, track, playerSpec, opponents, difficulty, settings, hud, sound, input, voice, grid, net, trial = false, arena = null }) {
    this.trial = trial;
    this.voice = voice;
    this.net = net || null;
    this.role = net ? net.role : 'solo';
    this.nextEnt = 1;
    this.finishAt = null;
    this.scene = scene;
    this.camera = camera;
    this.track = track;
    this.hud = hud;
    this.sound = sound;
    this.input = input;
    if (input.tiltOn) input.recal = true; // the way you hold the phone now counts as straight
    this.settings = settings;
    this.diff = DIFFICULTIES[difficulty] || DIFFICULTIES.wit;
    this.difficulty = difficulty;
    this.particles = new Particles(scene);
    this.particles.heightAt = (x, z) => this.track.hAt(x, z);
    this.projectiles = [];
    this.traps = [];
    this.flocks = [];
    this.time = 0;
    this.raceTime = 0;
    this.state = 'countdown';
    this.rings = 0;
    this.finishOrder = [];
    this.radioCooldown = 0;
    this.popupCooldown = 0;
    this.hunosLap = -1;
    this.lastPlace = 8;
    this.betsyEnergy = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();

    this.karts = [];
    // Player starts at the back of the grid, like an underdog should.
    const order = trial ? [{ spec: playerSpec, role: 'local' }] : grid || [...opponents.map((o) => ({ spec: o, role: 'ai' })), { spec: playerSpec, role: 'local' }];
    order.forEach((entry, i) => {
      const k = new Kart(entry.spec, entry.role === 'local');
      k.index = i;
      k.isRemote = entry.role === 'remote';
      k.isMirror = entry.role === 'mirror';
      k.isHuman = entry.human || entry.role === 'local' || entry.role === 'remote';
      const row = Math.floor(i / 2);
      const col = i % 2 ? 1 : -1;
      const s = track.length - 8 - row * 7;
      const p = track.point(s, col * 4.5);
      k.x = p.x; k.z = p.z; k.heading = p.heading;
      k.s = s; k.prevS = s; k.lastGoodS = s; k.lap = 0;
      k.laneSide = col;
      k.lane = col * (0.36 + Math.random() * 0.34) * track.roadHalf;
      scene.add(k.mesh);
      this.karts.push(k);
    });
    this.player = this.karts.find((k) => k.isPlayer);
    this.placeKarts();
    this.snapCamera();
    this.hud.showRace(this);
    this.radio(pick(arena ? ARENA_LINES[arena] : trial ? RADIO.trial : RADIO.intro));
    this.arenaLine = arena ? ARENA_LINES[this.track.course.id] : null;
    this.jumpers = new Jumpers(this);
    if (arena) setupArena(this, arena);
    if (trial) this.setupTrial(playerSpec);
  }

  // ---------- Time Trial ----------
  setupTrial(spec) {
    const tr = this.track;
    const courseId = tr.course.id;
    this.courseId = courseId;
    for (const sl of tr.itemSlots) { sl.mesh.visible = false; sl.cooldown = 1e9; }
    // Three cheesesteaks to boost with, like a real time trial.
    this.player.item = 'cheesesteak';
    this.player.itemUses = 3;
    this.ghost = loadGhost(courseId);
    this.ghostMesh = null;
    if (this.ghost) {
      this.ghostMesh = ghostMesh(this.ghost.spec || spec);
      this.ghostMesh.visible = false;
      this.scene.add(this.ghostMesh);
    }
    this.rec = [];
    this.recT = 0;
    this.bestRun = null; // best lap recorded this session: { time, f }
  }

  updateTrial(dt) {
    const p = this.player;
    const tr = this.track;
    if (p.lap >= 1 && !p.finished) {
      this.recT += dt;
      while (this.recT >= GHOST_STEP * this.rec.length) {
        const r2 = (v) => Math.round(v * 100) / 100;
        this.rec.push([r2(p.x), r2(p.z), r2(p.y), r2(p.heading), r2(p.s)]);
      }
    }
    const gm = this.ghostMesh;
    if (gm) {
      const smp = p.lap >= 1 && p.lap <= LAPS ? sampleGhost(this.ghost, this.raceTime - p.lapStart) : null;
      gm.visible = !!smp;
      if (smp) {
        gm.position.set(smp[0], smp[2] + tr.hill(smp[4]), smp[1]);
        gm.rotation.y = smp[3];
        gm.rotation.x = smp[2] < 0.5 ? -Math.atan(tr.slope(smp[4])) : 0;
        gm.userData.wheels.forEach((w) => { w.rotation.x += 0.4; });
      }
    }
  }

  trialLap(k, lapTime) {
    const best = this.save?.bestLapMs?.[this.courseId];
    const ref = this.ghost ? this.ghost.time : best ? best / 1000 : null;
    let text = `Lap ${k.lap - 1}: ${fmtTime(lapTime)}`;
    let color = '#ffffff';
    if (ref != null) {
      const d = lapTime - ref;
      text += ` (${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)})`;
      color = d < 0 ? '#7dff7d' : '#ff8a8a';
    }
    this.popup(text, color, 'announcer');
    if (!this.bestRun || lapTime < this.bestRun.time) this.bestRun = { time: lapTime, f: this.rec };
    this.rec = [];
    this.recT = 0;
  }

  // Keep the fastest lap as the ghost for next time.
  saveTrialGhost() {
    if (!this.trial || !this.bestRun) return false;
    if (this.ghost && this.ghost.time <= this.bestRun.time) return false;
    const sp = this.player.spec;
    saveGhost(this.courseId, { time: this.bestRun.time, f: this.bestRun.f, spec: { kart: sp.kart, wheels: sp.wheels, paint: sp.paint, driver: sp.driver, plate: sp.plate } });
    return true;
  }

  dispose() {
    this.disposed = true;
    if (this.ghostMesh) this.scene.remove(this.ghostMesh);
    if (this.net) this.net.clearMirror(this.scene);
    for (const k of this.karts) this.scene.remove(k.mesh);
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const t of this.traps) this.scene.remove(t.mesh);
    for (const f of this.flocks) this.scene.remove(f.mesh);
    this.jumpers.dispose();
    this.scene.remove(this.particles.points);
    this.sound.stopEngine();
    this.voice?.stop();
  }

  addLid(k) {
    if (k.lid) return;
    k.lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16), mat('#a8adb3'));
    k.lid.rotation.x = Math.PI / 2.6;
    k.lid.position.set(0, 0.55, -1.45);
    k.mesh.add(k.lid);
  }

  // Your item got somebody (in a two-player race, told to us by the host).
  cheer(name, line) {
    this.popup(pick(LINGO.hit), '#7dff7d');
    this.hud.feed(`${name}: “${line}”`);
  }

  // The horn: your kart's own sound. Yo! and Jawn! are spoken when voices are on.
  honk(k, wait = 0.4) {
    if (this.time - (k.hornT ?? -99) < wait) return;
    k.hornT = this.time;
    const h = HORNS[k.spec.horn] || HORNS.beep;
    if (h.say && this.voice && this.voice.enabled) this.voice.say(h.say, k.spec.driver.id, 3);
    else if (k.spec.horn === 'brake') this.sound.airBrake();
    else if (h.say) { this.sound.blip(392, 0.12, 'square', 0.1); this.sound.blip(523, 0.18, 'square', 0.1); }
    else this.sound.beep();
  }

  // Send a moment to the other phone (no-op when racing solo).
  event(e) {
    if (this.role === 'host') this.net.send({ t: 'fx', ...e });
  }

  puff(pos, kind) {
    const colors = kind === 'zombie' ? ['#cfd8c8', '#8fc26a'] : kind === 'santa' ? ['#ffffff', '#d42a2a'] : ['#ff3fa4', '#ffd23f', '#3fd0ff'];
    colors.forEach((c) => this.particles.emit(pos.x, pos.y + 1, pos.z, 22, { color: c, speed: 6, up: 4, life: 0.8, gravity: 4, spread: 1.2, abs: true }));
    this.sound.poof?.();
    this.event({ fx: 'puff', x: pos.x, y: pos.y, z: pos.z, kind });
  }

  radio([who, line], broadcast = false) {
    if (broadcast) this.event({ fx: 'radio', who, line });
    this.hud.radio(who, line);
    if (/air horn/i.test(line)) this.sound.horn();
    else this.voice?.say(line, who, 2);
  }

  // Big on-screen line, also spoken. By default it's the player's own driver talking.
  popup(text, color, speaker = 'player') {
    this.hud.popup(text, color);
    this.speak(text, speaker, 3);
  }

  speak(text, speaker, priority) {
    if (!this.voice || !speaker) return;
    if (speaker === 'player') speaker = this.player.spec.driver;
    if (typeof speaker === 'object') this.voice.say(text, speaker.id, priority, customVoice(speaker));
    else this.voice.say(text, speaker, priority);
  }

  // ---------- Main update ----------
  update(dt) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    this.radioCooldown -= dt;
    this.popupCooldown -= dt;
    this.track.update(dt, this.time);
    const playerInput = this.input.read(this.settings.autoGas && this.state !== 'countdown');

    if (this.state === 'countdown') this.updateCountdown(playerInput);
    else this.raceTime += dt;

    for (const k of this.karts) {
      if (k.isMirror || k.isRemote) {
        this.net.driveKart(k, dt);
        if (k.isRemote) { this.pickups(k, 'items'); this.collideHazards(k); }
        continue;
      }
      let ctrl;
      if (this.state === 'countdown') ctrl = { steer: 0, gas: false, brake: false, drift: false, item: false };
      else if (k.isPlayer && !k.finished && !this.autopilot) ctrl = this.assist(k, playerInput);
      else ctrl = this.aiControl(k, dt);
      if (k.isPlayer && playerInput.horn) this.honk(k);
      this.updateKart(k, ctrl, dt);
    }
    this.collideKarts();
    if (this.role === 'guest') {
      this.net.mirrorWorld(dt);
      if (this.arena) arenaTick(this, dt);
    } else {
      this.updateProjectiles(dt);
      this.updateTraps(dt);
      this.updateFlocks(dt);
      if (!this.trial && !this.arena) this.jumpers.update(dt);
      if (this.arena) arenaTick(this, dt);
    }
    if (this.trial) this.updateTrial(dt);
    this.particles.update(dt);
    this.rank();
    this.updateBetsy(dt);
    this.updateCamera(dt);
    this.placeKarts();
    this.hud.updateRace(this);
    if (this.net) this.net.tick(this, dt);
    if (this.finishAt != null && this.time >= this.finishAt && this.onFinished) {
      const waiting = this.role === 'host' && this.karts.some((k) => k.isRemote && !k.finished) && !this.santaWinner;
      if (!waiting) {
        const cb = this.onFinished;
        this.onFinished = null;
        cb(this.results());
      } else if (!this.waitNote) {
        this.waitNote = true;
        this.hud.feed('Waiting for your friend to finish...');
      }
    }
    const p = this.player;
    this.sound.setEngine(clamp(Math.abs(p.speed) / 30, 0, 1.3), p.boostT > 0);
  }

  updateCountdown(inp) {
    const t = this.time;
    const p = this.player;
    // The Liberty Bell rings at 1s, 2s and 3s. The third ring is GO.
    const ringAt = [1.0, 2.0, 3.0];
    if (this.rings < 3 && t >= ringAt[this.rings]) {
      this.rings++;
      this.sound.bell(this.rings < 3);
      this.track.bell.userData.swing = 1;
      this.hud.countdown(this.rings < 3 ? `DING ${this.rings}` : 'GO!');
      if (this.rings === 3) this.go();
    }
    if (inp.gas) {
      if (p.gasSince == null) p.gasSince = t;
    } else p.gasSince = null;
    const swing = this.track.bell.userData;
    if (swing.swing) {
      swing.swing = Math.max(0, swing.swing - 0.012);
    }
  }

  go() {
    this.state = 'racing';
    this.raceTime = 0;
    this.sound.startEngine();
    for (const k of this.karts) {
      k.lapStart = 0;
      if (k.isPlayer) {
        if (k.gasSince != null && k.gasSince >= 2.55) {
          this.boost(k, 1.3);
          this.popup('ROCKET START!', '#ffb000', 'announcer');
        } else if (k.gasSince != null && k.gasSince < 2.0) {
          k.stallT = 1.0;
          this.sound.bell(true);
          this.popup('Stalled! Too early, jawn.', '#ff6060', 'announcer');
        }
      } else if (!k.isMirror && !k.isRemote && Math.random() < this.diff.aiItemSkill * 0.6) {
        this.boost(k, 1.0);
      }
    }
  }

  // Steering help keeps newer players off the walls.
  assist(k, inp) {
    if (!this.settings.steerAssist) return inp;
    const f = this.track.frame(k.s + 10);
    const want = Math.atan2(f.tx, f.tz);
    const diff = wrapAngle(want - k.heading);
    let steer = inp.steer;
    const edge = k.lat / this.track.wall;
    if (Math.abs(inp.steer) < 0.1) steer = clamp(-diff * 1.5 + edge * 0.6, -0.6, 0.6);
    else steer = clamp(inp.steer + edge * 0.3, -1, 1);
    return { ...inp, steer };
  }

  // ---------- Kart physics ----------
  boost(k, t) {
    if (k.isRemote) { this.net.send({ t: 'boost', d: t }); return; }
    if (k.isMirror) return;
    k.boostT = Math.max(k.boostT, t);
    k.speed = Math.max(k.speed, k.top + 4);
    if (k.isPlayer) this.sound.boost();
  }

  updateKart(k, c, dt) {
    const tr = this.track;
    if (k.courtT > 0) {
      k.courtT -= dt;
      if (k.courtT <= 0) this.respawn(k);
      return;
    }
    k.hitCooldown -= dt;
    k.invulnT -= dt;
    if (k.shieldT > 0) k.shieldT -= dt;

    // Item roulette
    if (k.rollT > 0) {
      k.rollT -= dt;
      if (k.rollT <= 0) {
        k.itemUses = ITEMS[k.item].uses;
        if (k.isPlayer) this.sound.pickup();
      }
    }
    if ('itemDown' in c) this.playerItem(k, c);
    else if (c.item && k.item && k.rollT <= 0 && !k.finished) this.requestItem(k, 'tap');

    let top = (k.top + k.tokens * 0.3) * k.aiTopMul;
    if (k.boostT > 0) {
      top += 9;
      k.boostT -= dt;
      if (Math.random() < 0.7) {
        const bx = k.x - Math.sin(k.heading) * 1.6;
        const bz = k.z - Math.cos(k.heading) * 1.6;
        this.particles.emit(bx, k.y + 0.6, bz, 2, { color: Math.random() > 0.5 ? '#ff8a00' : '#ffe14d', speed: 2, up: 1, life: 0.3, gravity: 0 });
      }
    }
    if (k.slowT > 0) { top *= 0.6; k.slowT -= dt; }
    if (k.strutT > 0) {
      // Mummer Strut: faster, glittering, untouchable.
      k.strutT -= dt;
      top += 7;
      if (Math.random() < 0.8) {
        this.particles.emit(k.x, k.y + 1.2, k.z, 2, { color: pick(['#ffd23f', '#ff3fa4', '#3fd0ff', '#ffffff', '#7a2bd1']), speed: 4, up: 2, life: 0.5, spread: 1.6 });
      }
      if (k.isPlayer) {
        k.strutBeat = (k.strutBeat || 0) - dt;
        if (k.strutBeat <= 0) {
          k.strutBeat = 0.16;
          const notes = [523, 659, 784, 659, 587, 698, 880, 698];
          k.strutNote = ((k.strutNote || 0) + 1) % notes.length;
          this.sound.blip(notes[k.strutNote], 0.12, 'square', 0.07);
        }
      }
      if (k.strutT <= 0 && k.isPlayer) this.popup('Strut\'s over!', '#ffffff');
    }
    // Kid Kensington's comeback: fights harder from the back half of the pack.
    if (k.spec.driver.id === 'kid' && this.state === 'racing') {
      const back = k.place > Math.ceil(this.karts.length / 2);
      if (back) top *= 1.07;
      if (back && !k.comebackOn && k.isPlayer && this.time - (k.comebackPopT || -99) > 20) {
        k.comebackPopT = this.time;
        this.popup('Comeback mode! 🥊', '#ff5a5a', 'announcer');
      }
      k.comebackOn = back;
    }
    // Hills: slower going up, faster coming down. The steps are rough going
    // unless you hit them with a boost.
    const slope = tr.slope(k.s);
    if (slope) top *= slope > 0 ? 1 - Math.min(slope, 0.3) * 0.9 : 1 + Math.min(-slope, 0.2) * 1.4;
    if (tr.onSteps(k.s) && k.boostT <= 0) top *= 0.82;
    // Cobblestones rattle you and slow you a touch; the creek ford slows you more.
    if (tr.roughZones.length && tr.roughAt(k.s) && k.boostT <= 0) {
      top *= Math.min(1, 0.93 + k.grip * 0.1);
      if (k.isPlayer && k.speed > 10) this.shakeT = 0.1;
    }
    if (tr.fords.length && tr.fordAt(k.s) && k.y < 0.3) {
      if (k.boostT <= 0) top *= Math.min(0.97, 0.8 + k.grip * 0.25);
      if (Math.abs(k.speed) > 6 && Math.random() < 0.7) this.particles.emit(k.x, 0.4 + tr.hill(k.s), k.z, 3, { color: tr.fordSand ? '#e8d6a0' : '#bfe8ff', speed: 5, up: tr.fordSand ? 2 : 4, life: 0.5, spread: 1, abs: true });
      if (k.isPlayer && !k.inFord) {
        if (tr.fordSand) this.popup('Sand on the boards!', '#e8d6a0');
        else this.sound.splash();
        k.inFord = true;
      }
    } else k.inFord = false;
    const offroad = !this.arena && !tr.course.barriers && Math.abs(k.lat) > tr.roadHalf + 0.6;
    if (offroad && k.boostT <= 0) top *= 0.62;

    let { steer, gas, brake } = c;
    if (k.greaseT > 0) {
      // Greased Pole: the wheels barely grip.
      k.greaseT -= dt;
      steer = steer * 0.3 + Math.sin(this.time * 7 + k.index) * 0.35;
      if (Math.random() < 0.3) this.particles.emit(k.x, k.y + 0.3, k.z, 1, { color: '#fff3a0', speed: 2, up: 1, life: 0.4 });
    }
    if (tr.iceZones.length && tr.iceAt(k.s) && k.y < 0.3) {
      // The ice rink: hardly any grip.
      steer = steer * (0.4 + k.grip * 0.8) + Math.sin(this.time * 3 + k.index) * 0.15 * (1 - k.grip);
      if (k.isPlayer && !k.onIce) { k.onIce = true; this.popup('Ice rink! Easy on the wheel!', '#bfe8ff'); }
    } else k.onIce = false;
    if (tr.windZones.length && tr.windAt(k.s) && this.state === 'racing') {
      // Wind gusts on the bridge: every 7 seconds, alternating sides.
      const cyc = this.time % 7;
      if (cyc < 2.2) {
        const dir = Math.floor(this.time / 7) % 2 ? 1 : -1;
        const f = tr.frame(k.s);
        const push = (6.5 / Math.max(0.8, k.mass)) * dt * Math.sin((cyc / 2.2) * Math.PI);
        k.x += f.nx * dir * push;
        k.z += f.nz * dir * push;
        if (k.isPlayer) {
          if (Math.random() < 0.6) this.particles.emit(k.x - f.nx * dir * 8, k.y + 1.5, k.z - f.nz * dir * 8, 1, { color: '#ffffff', speed: 14, up: 0, life: 0.5, gravity: 0, spread: 3 });
          if (this.gustWarned !== Math.floor(this.time / 7)) { this.gustWarned = Math.floor(this.time / 7); this.hud.warn(dir > 0 ? 'WIND GUST! Hold it left!' : 'WIND GUST! Hold it right!'); }
        }
      }
    }
    if (k.towT > 0) {
      // Hooked by the tow truck: dragged backward, no say in it.
      k.towT -= dt;
      steer = 0; gas = false; brake = false;
      k.speed = -11;
      k.driftDir = 0;
      if (k.towT <= 0) this.unhookTow(k);
    }
    if (k.spinT > 0) {
      k.spinT -= dt;
      steer = 0; gas = false; brake = false;
      k.spinAngle += dt * 13;
      k.speed *= 1 - 2.4 * dt;
      k.driftDir = 0;
    } else {
      k.spinAngle *= 1 - Math.min(1, dt * 10);
    }
    if (k.stallT > 0) { k.stallT -= dt; gas = false; }
    if (k.finished && k.isPlayer) { gas = true; }

    const grounded = k.vy <= 0 && k.y <= tr.ground(k.s, false, k.lat) + 0.05;

    // Throttle and brakes
    if (grounded) {
      if (gas) {
        if (k.speed < top) k.speed += k.accel * dt * (1 - 0.45 * Math.max(0, k.speed) / top);
        else k.speed -= (k.speed - top) * 1.6 * dt;
      } else if (brake) {
        k.speed -= (k.speed > 0 ? 28 : 10) * dt;
        k.speed = Math.max(k.speed, -8);
      } else {
        k.speed -= Math.sign(k.speed) * Math.min(Math.abs(k.speed), 7 * dt);
        if (k.speed > top) k.speed -= (k.speed - top) * 1.6 * dt;
      }
    }

    // Drift: hop into a slide, build sparks, release for a boost.
    if (c.drift && !k.driftHeld && grounded && k.speed > 10 && k.spinT <= 0) {
      k.vy = 3.2;
      if (Math.abs(steer) > 0.25) {
        k.driftDir = Math.sign(steer);
        k.driftCharge = 0;
      }
    }
    // Air tricks: tap DRIFT (or shake the phone) while flying off a jump.
    const air = k.y - tr.ground(k.s, false, k.lat);
    if (!grounded && air > 0.7 && !k.trick && k.spinT <= 0 && k.courtT <= 0) {
      const human = k.isPlayer && !this.autopilot;
      if (human && ((c.drift && !k.driftHeld) || c.shake)) this.startTrick(k, steer, brake);
      else if (!human && !k.trickTried && air > 1.2 && k.vy > 0) {
        k.trickTried = true;
        if (Math.random() < 0.55) this.startTrick(k, (Math.random() - 0.5) * 2, Math.random() < 0.25);
      }
    }
    if (k.trick) {
      k.trick.t += dt;
      if (k.trick.t >= k.trick.dur) {
        k.tricksDone.push(k.trick.type);
        k.trick = null;
      }
    }
    k.driftHeld = c.drift;
    if (k.driftDir !== 0) {
      if (!c.drift || k.speed < 8) {
        const ch = k.driftCharge;
        if (ch > 2.6) { this.boost(k, 1.3); if (k.isPlayer) this.popup(pick(LINGO.boost), '#ff8a00'); }
        else if (ch > 1.6) this.boost(k, 0.9);
        else if (ch > 0.8) this.boost(k, 0.5);
        k.driftDir = 0;
        k.driftCharge = 0;
      } else if (grounded) {
        k.driftCharge += dt * (1 + 0.6 * Math.abs(steer));
        const ch = k.driftCharge;
        const col = ch > 2.6 ? '#ff7a00' : ch > 1.6 ? '#ffe14d' : ch > 0.8 ? '#4dff6a' : '#cccccc';
        const sx = k.x - Math.sin(k.heading) * 1.2;
        const sz = k.z - Math.cos(k.heading) * 1.2;
        this.particles.emit(sx, k.y + 0.3, sz, 1, { color: col, speed: 3, up: 2, life: 0.35, spread: 1.6 });
      }
    }

    // Turning
    const speedFactor = clamp(Math.abs(k.speed) / 9, 0, 1) * (k.speed < 0 ? -1 : 1);
    let turnRate;
    if (k.driftDir !== 0) turnRate = k.turn * (k.driftDir * 0.72 + steer * 0.5) * speedFactor;
    else turnRate = k.turn * steer * speedFactor * (k.boostT > 0 ? 0.85 : 1);
    if (!grounded) turnRate *= 0.45;
    k.heading -= turnRate * dt;

    // Move
    k.x += Math.sin(k.heading) * k.speed * dt;
    k.z += Math.cos(k.heading) * k.speed * dt;

    const nr = tr.nearest(k.x, k.z, k.idx);
    k.idx = nr.i;
    k.prevS = k.s;
    k.prevLat = k.lat;
    k.s = nr.s;
    k.lat = nr.lat;

    // Vertical: ramps, jumps, the pit.
    const g = tr.ground(k.s, false, k.lat);
    if (grounded && g < k.y - 0.25) {
      // Rolled off the top of a ramp: launch with the ramp's upward speed.
      k.vy = Math.max(0, k.lastSlopeV);
      if (tr.onKicker(k.prevS) && k.speed > 8) k.vy += 2;
      if (this.arena) k.vy = Math.min(k.vy, 9);
      k.lastSlopeV = 0;
      k.vy -= 28 * dt;
      k.y += k.vy * dt;
    } else if (k.vy > 0 || k.y > g + 0.05) {
      // An open topper catches the air on the way down: a little glide.
      const gliding = k.vy < 0 && k.spec.topper && k.spec.topper !== 'none' && k.y - g > 1.0;
      k.vy -= (gliding ? 21 : 28) * dt;
      k.y += k.vy * dt;
      if (k.y <= g && g > -10) {
        if (k.vy < -6 && k.isPlayer) this.particles.emit(k.x, k.y + 0.2, k.z, 10, { color: '#bbbbbb', speed: 5, up: 1.5, life: 0.4 });
        k.y = g;
        k.vy = 0;
        this.landTricks(k);
        if (this.arena) arenaLand(this, k);
      }
    } else {
      k.lastSlopeV = (g - k.y) / dt;
      k.y = g;
    }
    if (k.y < -6) {
      this.sendToCourt(k, tr.ramp0 - 40);
      return;
    }
    if (this.arena) arenaBank(this, k, dt, g);

    // Walls
    const lim = tr.wallAt(k.s) - 0.9;
    if (Math.abs(k.lat) > lim) {
      const f = tr.frame(k.s);
      const over = k.lat - Math.sign(k.lat) * lim;
      k.x -= f.nx * over;
      k.z -= f.nz * over;
      k.lat -= over;
      const along = Math.atan2(f.tx, f.tz);
      const d = wrapAngle(along - k.heading);
      if (this.arena) {
        // Bowl lip: bounce back in instead of grinding along the top.
        const ox = f.nx * Math.sign(k.lat);
        const oz = f.nz * Math.sign(k.lat);
        const hx = Math.sin(k.heading);
        const hz = Math.cos(k.heading);
        const dot = hx * ox + hz * oz;
        if (dot > 0) k.heading = Math.atan2(hx - 2 * dot * ox, hz - 2 * dot * oz);
        k.x -= ox * 0.4;
        k.z -= oz * 0.4;
      } else if (Math.abs(d) < Math.PI / 2) k.heading += d * 0.2;
      if (Math.abs(k.speed) > 12 && k.hitCooldown <= 0) {
        k.hitCooldown = 0.5;
        if (k.isPlayer) this.sound.hit();
        if (k.isPlayer && Math.abs(d) > 0.5 && this.popupCooldown <= 0) { this.popup(pick(WIPEOUT_BY.wall), '#ffffff'); this.popupCooldown = 4; }
      }
      k.speed *= 1 - 1.5 * dt;
    }

    // Stadium Court: off the road too long.
    if (offroad && grounded) {
      k.offroadT += dt;
      if (k.offroadT > 3.2) {
        this.sendToCourt(k, k.lastGoodS);
        return;
      }
      if (k.isPlayer && k.offroadT > 1.6) this.hud.warn('Get back on the road or it’s Stadium Court!');
    } else {
      k.offroadT = 0;
      if (grounded && !tr.inPit(k.s) && (k.s < tr.ramp0 - 50 || k.s > tr.pit1 + 5)) k.lastGoodS = k.s;
    }

    this.collideObstacles(k);
    if (this.role !== 'guest') this.collideHazards(k);
    this.pickups(k, this.role === 'guest' ? 'local' : 'all');
    if (!this.arena) this.laps(k);
  }

  collideObstacles(k) {
    for (const o of this.track.obstacles) {
      const dx = k.x - o.x;
      const dz = k.z - o.z;
      const r = o.r + 1.1;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && k.y < 3) {
        const d = Math.sqrt(d2) || 0.01;
        k.x = o.x + (dx / d) * r;
        k.z = o.z + (dz / d) * r;
        const into = (Math.sin(k.heading) * -dx + Math.cos(k.heading) * -dz) / d;
        if (into > 0.3) {
          k.speed *= o.heavy ? 0.3 : 0.55;
          if (k.hitCooldown <= 0) {
            k.hitCooldown = 0.5;
            if (k.isPlayer) {
              this.sound.hit();
              if (this.popupCooldown <= 0 && WIPEOUT_BY[o.kind] && (o.heavy || k.speed > 4)) {
                this.popup(pick(WIPEOUT_BY[o.kind]), '#ffffff', o.kind === 'bus' ? 'bigdee' : 'player');
                this.popupCooldown = 3;
              }
            }
          }
        }
      }
    }
  }

  // Moving course hazards, like produce crates rolling across 9th Street.
  collideHazards(k) {
    for (const hz of this.track.hazards) {
      if (!hz.active || k.y > 2) continue;
      if ((k.x - hz.x) ** 2 + (k.z - hz.z) ** 2 < (hz.r + 1.1) ** 2 && !(k.hazardCooldown > this.time)) {
        k.hazardCooldown = this.time + 1.2;
        if (hz.kind === 'seagull') {
          // Seagulls don't hurt. They just take your stuff.
          if (k.item && k.rollT <= 0 && !k.isMirror) {
            const name = ITEMS[k.item].name;
            k.item = null;
            k.itemUses = 0;
            if (k.isPlayer) { this.popup(`A seagull stole your ${name}!`, '#ffffff', 'announcer'); this.sound.blip(900, 0.15, 'square', 0.08); }
          }
          continue;
        }
        if (this.hit(k, null, hz.hitKind || 'spin', hz.dur || 0.8, hz.kind) && !k.isRemote && !hz.hitKind) k.speed *= 0.6;
      }
    }
  }

  collideKarts() {
    const ks = this.karts;
    for (let i = 0; i < ks.length; i++) {
      for (let j = i + 1; j < ks.length; j++) {
        const a = ks[i];
        const b = ks[j];
        if (a.courtT > 0 || b.courtT > 0 || Math.abs(a.y - b.y) > 2) continue;
        // Karts driven by the other phone only push; they never get pushed here.
        const aNet = a.isMirror || a.isRemote;
        const bNet = b.isMirror || b.isRemote;
        if (aNet && bNet) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 2.5 * 2.5 && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const over = 2.5 - d;
          const tot = a.mass + b.mass;
          const nx = dx / d;
          const nz = dz / d;
          const pa = aNet ? 0 : bNet ? 1 : b.mass / tot;
          const pb = bNet ? 0 : aNet ? 1 : a.mass / tot;
          a.x -= nx * over * pa;
          a.z -= nz * over * pa;
          b.x += nx * over * pb;
          b.z += nz * over * pb;
          if (a.strutT > 0 !== b.strutT > 0 && this.role !== 'guest') {
            const [st, victim] = a.strutT > 0 ? [a, b] : [b, a];
            if (this.hit(victim, st, 'spin', 1.0, 'strut')) victim.speed *= 0.5;
          }
          if ((a.isPlayer || b.isPlayer) && a.hitCooldown <= 0) {
            this.sound.blip(160, 0.08, 'triangle', 0.15);
            a.hitCooldown = 0.3;
            // Bump somebody and you lean on the horn.
            if (this.state === 'racing') this.honk(a.isPlayer ? a : b, 6);
          }
        }
      }
    }
  }

  pickups(k, mode = 'all') {
    const tr = this.track;
    if (mode !== 'local') this.collectItems(k);
    if (mode === 'items') return;
    this.padsAndWash(k);
  }

  collectItems(k) {
    const tr = this.track;
    for (const sl of tr.itemSlots) {
      if (sl.cooldown > 0) continue;
      const pr2 = this.arena ? 3.6 * 3.6 : 2.4 * 2.4;
      if ((k.x - sl.x) ** 2 + (k.z - sl.z) ** 2 < pr2 && k.y < 3) {
        sl.cooldown = this.arena ? 1.2 : 2.5;
        sl.mesh.visible = false;
        this.particles.emit(sl.x, 1, sl.z, 12, { color: '#d9b07a', speed: 6, up: 3, life: 0.5 });
        if (!k.item) {
          const bucket = k.place <= 2 ? 'front' : k.place >= 6 ? 'back' : 'middle';
          k.item = weightedPick(ITEM_ODDS[bucket]);
          // The Snowball: very rare, humans only, once per race.
          if (k.isHuman && !k.hadSnowball && this.state === 'racing' && Math.random() < (this.santaOdds ?? 0.007)) {
            k.item = 'snowball';
            k.hadSnowball = true;
            this.radio(pick(SANTA.got), true);
          }
          k.rollT = 1.0;
          k.aiItemT = 0.8 + Math.random() * 2.5;
          if (k.isPlayer) this.sound.blip(500, 0.05);
        }
      }
    }
    for (const tk of tr.tokenSpots) {
      if (tk.cooldown > 0) continue;
      if ((k.x - tk.x) ** 2 + (k.z - tk.z) ** 2 < 2.0 * 2.0 && k.y < 3) {
        tk.cooldown = 9;
        tk.mesh.visible = false;
        if (k.tokens < 10) k.tokens++;
        k.coinsGot = (k.coinsGot || 0) + 1;
        if (k.isPlayer) this.sound.token();
      }
    }
  }

  padsAndWash(k) {
    const tr = this.track;
    const grounded = k.y < 0.3;
    if (grounded) {
      for (const pd of tr.boostPads) {
        let ds = k.s - pd.s;
        if (ds > tr.length / 2) ds -= tr.length;
        if (ds < -tr.length / 2) ds += tr.length;
        if (Math.abs(ds) < pd.halfL && Math.abs(k.lat - pd.lat) < pd.halfW) this.boost(k, 0.8);
      }
    }
    if (tr.inWash(k.s)) {
      if (!k.washed) {
        k.washed = true;
        k.slowT = 0;
        this.boost(k, 0.6);
        if (k.isPlayer) {
          this.sound.splash();
          this.popup(pick(LINGO.shiny), '#7fd6ff');
        }
      }
      if (Math.random() < 0.5) this.particles.emit(k.x, 2.5, k.z, 3, { color: '#e8f8ff', speed: 4, up: 1, life: 0.5 });
    } else k.washed = false;
  }

  laps(k) {
    const L = this.track.length;
    const st = this.track.steps;
    if (st && k.prevS < st[1] && k.s >= st[1] && k.s - k.prevS < 20) k.ranSteps = true;
    if (st && k.isPlayer && k.prevS < st[1] && k.s >= st[1] && k.s - k.prevS < 20) {
      this.popup(pick(STEPS.popup), '#ffd23f', 'announcer');
      if (this.time - (this.stepsRadioT || -99) > 40) {
        this.stepsRadioT = this.time;
        this.radio(k.spec.driver.id === 'kid' ? pick(STEPS.kid) : pick(STEPS.radio));
      }
    }
    if (k.prevS > L * 0.75 && k.s < L * 0.25) {
      k.lap++;
      if (k.lap >= 2 && !k.finished) {
        k.lapTimes.push(this.raceTime - k.lapStart);
        if (this.trial && k.isPlayer) this.trialLap(k, this.raceTime - k.lapStart);
      }
      k.lapStart = this.raceTime;
      if (k.lap > LAPS && !k.finished) this.finish(k);
      else if (k.isPlayer) {
        if (k.lap === 2) this.radio(pick(RADIO.lap2));
        if (k.lap === LAPS) {
          this.hud.countdown('FINAL LAP!');
          this.radio(pick(RADIO.final));
        }
      }
    } else if (k.prevS < L * 0.25 && k.s > L * 0.75) {
      k.lap--;
    }
  }

  finish(k) {
    if (this.santaWinner) return;
    k.finished = true;
    k.finishTime = this.raceTime;
    this.finishOrder.push(k);
    this.betsyEnergy = 1;
    if (k.isPlayer) {
      const place = this.finishOrder.length;
      this.sound.bell();
      setTimeout(() => this.sound.bell(), 450);
      if (this.trial) {
        this.radio(pick(RADIO.trialDone));
        this.popup('TIME!', '#ffd700');
      } else if (place === 1) {
        this.radio(pick(RADIO.finishWin));
        this.popup(pick(LINGO.win), '#ffd700');
      } else {
        this.radio(pick(RADIO.finishLose));
        this.popup(place <= 3 ? 'Podium, jawn!' : pick(LINGO.lose), '#ffffff');
      }
      for (let n = 0; n < 8; n++) {
        this.particles.emit(k.x, 4, k.z, 20, { color: pick(['#b22234', '#ffffff', '#3c3b6e', '#ffd700']), speed: 10, up: 6, life: 1.6, gravity: 6, spread: 8 });
      }
      this.state = 'finished';
      this.hud.countdown(this.trial ? fmtTime(k.finishTime) : place === 1 ? 'YOU WIN!' : `${ordinal(place)} PLACE`);
      this.finishAt = this.time + 3.2;
    }
  }

  results() {
    const avg = 24;
    const rows = this.karts.map((k) => {
      let time = k.finishTime;
      if (!k.finished) {
        const remain = (LAPS + 1 - k.lap) * this.track.length - k.s;
        time = this.raceTime + Math.max(0, remain) / avg;
      }
      return { name: k.name, isPlayer: k.isPlayer, isFriend: k.isHuman && !k.isPlayer, ranSteps: !!k.ranSteps, coins: k.coinsGot || 0, santa: this.santaWinner === k, time, best: k.lapTimes.length ? Math.min(...k.lapTimes) : null, laps: [...k.lapTimes], done: k.finished };
    });
    if (this.arena) {
      this.karts.forEach((k, i) => { rows[i].score = k.score || 0; rows[i].bestTrick = k.bestTrick || 0; });
      return rows.sort((a, b) => b.score - a.score);
    }
    rows.sort((a, b) => {
      if (a.done && b.done) return a.time - b.time;
      if (a.done) return -1;
      if (b.done) return 1;
      return a.time - b.time;
    });
    return rows;
  }

  rank() {
    if (this.role !== 'guest') this.computePlaces();
    this.rankPopups();
  }

  computePlaces() {
    if (this.arena) {
      [...this.karts].sort((a, b) => b.score - a.score).forEach((k, i) => { k.place = i + 1; });
      return;
    }
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => { k.place = i + 1; });
  }

  rankPopups() {
    const p = this.player;
    if (this.state === 'racing' && this.raceTime > 6 && p.place > this.lastPlace && this.popupCooldown <= 0 && Math.random() < 0.5) {
      this.popup(pick(LINGO.passed), '#ffffff');
      this.popupCooldown = 6;
    }
    this.lastPlace = p.place;
    const mph = Math.round(Math.abs(p.speed) * 2.8);
    if (mph >= 100 && this.hunosLap !== p.lap && this.state === 'racing') {
      this.hunosLap = p.lap;
      this.popup(pick(LINGO.hunos), '#ffd700');
    }
    // Rubber band the computer racers a little.
    for (const k of this.karts) {
      if (k.isPlayer) continue;
      if (this.arena) { k.aiTopMul = this.diff.aiSpeed; continue; }
      const gap = (k.lap - p.lap) * this.track.length + (k.s - p.s);
      const base = this.diff.aiSpeed;
      if (gap > 60) k.aiTopMul = base * (1 - this.diff.rubber);
      else if (gap < -60) k.aiTopMul = base * (1 + this.diff.rubber * 1.5);
      else k.aiTopMul = base;
    }
  }

  // ---------- Stadium Court ----------
  sendToCourt(k, respawnS) {
    if (k.courtT > 0) return;
    k.courtT = 2.4;
    k.respawnS = respawnS;
    k.mesh.visible = false;
    k.driftDir = 0;
    k.boostT = 0;
    k.offroadT = 0;
    this.courtCount = (this.courtCount || 0) + 1;
    if (k.isPlayer) {
      this.sound.gavel();
      const line = this.hud.court(true);
      this.speak(line, 'judge', 3);
      if (this.radioCooldown <= 0) {
        this.radio(pick(RADIO.court));
        this.radioCooldown = 10;
      }
    }
  }

  // Hit Santa with the Snowball and the race is over. Philly history.
  santaWin(k) {
    if (this.state !== 'racing' || this.santaWinner) return;
    this.santaWinner = k;
    if (this.role === 'host') this.net.send({ t: 'santa', idx: k.index });
    const santa = this.jumpers.santa;
    if (santa) {
      this.puff(santa.mesh.position, 'santa');
      this.scene.remove(santa.mesh);
      this.jumpers.list.splice(this.jumpers.list.indexOf(santa), 1);
    }
    for (const o of this.karts) {
      if (o.finished) continue;
      if (o === k) {
        o.finished = true;
        o.finishTime = this.raceTime;
        this.finishOrder.unshift(o);
      }
    }
    // Everyone else is ranked by how far they got.
    this.state = 'finished';
    this.betsyEnergy = 1;
    this.speak('Ho ho... OW! Ho ho ho!', 'santa', 3);
    this.sound.bell();
    setTimeout(() => this.sound.bell(), 450);
    const me = this.player;
    if (k === me) {
      this.radio(pick(SANTA.win));
      this.hud.countdown('YOU HIT SANTA! YOU WIN!');
    } else {
      this.radio(pick(SANTA.lose));
      this.hud.countdown(`${k.name} HIT SANTA!`);
    }
    for (let n = 0; n < 10; n++) {
      this.particles.emit(k.x, 4, k.z, 20, { color: pick(['#ffffff', '#d42a2a', '#2a8a3a', '#ffd700']), speed: 10, up: 6, life: 1.6, gravity: 6, spread: 8 });
    }
    this.finishAt = this.time + 4.5;
  }

  startTrick(k, steer, brake) {
    let type;
    if (brake) type = 'backflip';
    else if (steer > 0.3) type = 'rollR';
    else if (steer < -0.3) type = 'rollL';
    else type = k.tricksDone.length % 2 ? 'spin' : 'flip';
    k.trick = { type, t: 0, dur: 0.42 };
    if (k.isPlayer) this.sound.blip(300, 0.35, 'sine', 0.12);
  }

  landTricks(k) {
    if (this.arena) { arenaTricks(this, k); return; }
    const done = k.tricksDone;
    k.trickTried = false;
    if (k.trick) {
      // Landed mid-trick: wipeout.
      k.trick = null;
      k.tricksDone = [];
      k.spinT = Math.max(k.spinT, 0.7);
      k.speed *= 0.6;
      if (k.isPlayer) {
        this.sound.hit();
        this.popup(pick(WIPEOUT_BY.trick), '#ff6060');
      }
      return;
    }
    if (!done.length) return;
    const n = Math.min(done.length, 3);
    this.boost(k, 0.5 + n * 0.35);
    if (k.isPlayer) {
      const names = [...new Set(done.map((t) => TRICKS[t]))];
      const title = done.length > 1 ? `${done.length}x ${names.join(' + ')}!` : `${names[0]}! ${pick(TRICK_CHEERS)}`;
      this.popup(title, '#7dff7d');
      this.sound.pickup();
      this.trickCount = (this.trickCount || 0) + done.length;
    }
    k.tricksDone = [];
  }

  respawn(k) {
    k.trick = null; k.tricksDone = []; k.trickTried = false;
    const p = this.track.point(k.respawnS, 0);
    k.x = p.x; k.z = p.z; k.heading = p.heading; k.y = 0; k.vy = 0;
    k.speed = 0; k.spinT = 0; k.greaseT = 0;
    if (k.towT > 0) { k.towT = 0; this.unhookTow(k); }
    k.s = this.track.nearest(k.x, k.z, -1).s;
    k.idx = -1;
    const nr = this.track.nearest(k.x, k.z, -1);
    k.idx = nr.i;
    // Keep lap count honest if we got moved back across the line.
    const L = this.track.length;
    if (k.prevS < L * 0.25 && k.s > L * 0.75) k.lap--;
    k.prevS = k.s;
    k.invulnT = 1.6;
    k.mesh.visible = true;
    if (k.isPlayer) {
      this.hud.court(false);
      this.snapCamera();
    }
  }

  // ---------- Computer racers ----------
  aiControl(k, dt) {
    if (this.arena) return arenaAI(this, k, dt);
    const tr = this.track;
    k.laneT -= dt;
    if (k.laneT <= 0) {
      // Stay on one side of the double-parked cars; just drift within it.
      k.laneT = 2 + Math.random() * 4;
      k.lane = k.laneSide * (0.36 + Math.random() * 0.36) * tr.roadHalf;
    }
    // Unstick from walls, buses and parked cars by backing up.
    if (this.state === 'racing' && k.speed < 3 && k.spinT <= 0 && k.stallT <= 0 && k.courtT <= 0) k.stuckT = (k.stuckT || 0) + dt;
    else k.stuckT = 0;
    if (k.stuckT > 1.2) k.reverseT = 0.9;
    // Swing around buses pulling out from the curb.
    let lane = k.lane;
    for (const b of tr.buses) {
      let ds = b.s - k.s;
      if (ds < -tr.length / 2) ds += tr.length;
      if (ds > -6 && ds < 30) {
        const bl = b.lat ?? 6;
        if (Math.abs(lane - bl) < 4.2) lane = bl < 6.4 ? Math.min(9.2, bl + 4) : Math.max(3.6, bl - 4.2);
      }
    }
    // Swerve around barrel fires and other fixed in-road blockers.
    const room = tr.roadHalf - 1.2;
    for (const o of tr.roadObs) {
      let ds = o.s - k.s;
      if (ds < -tr.length / 2) ds += tr.length;
      if (ds > -4 && ds < 26) {
        const gap = o.r + 2.3;
        if (Math.abs(lane - o.lat) < gap) {
          const up = o.lat + gap, down = o.lat - gap;
          lane = up <= room && (down < -room || Math.abs(up - lane) <= Math.abs(down - lane)) ? up : down;
        }
      }
    }
    // Dodge produce crates crossing the street.
    for (const h of tr.hazards) {
      if (!h.active) continue;
      const dx = h.x - k.x, dz = h.z - k.z;
      const ahead = Math.sin(k.heading) * dx + Math.cos(k.heading) * dz;
      if (ahead > 0 && ahead < 18 && Math.abs(Math.cos(k.heading) * dx - Math.sin(k.heading) * dz) < 3.5 && this.diff.aiItemSkill > 0.5) {
        // Duck in behind it: the side it has already crossed.
        lane = h.vlat > 0 ? -room * 0.7 : room * 0.7;
      }
    }
    if (k.reverseT > 0) {
      // Back up while swinging the nose toward the open lane.
      k.reverseT -= dt;
      k.stuckT = 0;
      const pr = tr.point(k.s + 10, lane);
      const d = wrapAngle(Math.atan2(pr.x - k.x, pr.z - k.z) - k.heading);
      return { steer: clamp(d * 2, -1, 1), gas: false, brake: true, drift: false, item: false };
    }
    const look = 7 + Math.max(0, k.speed) * 0.5;
    const p = tr.point(k.s + look, lane);
    const want = Math.atan2(p.x - k.x, p.z - k.z);
    const diff = wrapAngle(want - k.heading);
    const steer = clamp(-diff * 2.6, -1, 1);
    const brake = Math.abs(diff) > 1.0 && k.speed > 12;

    // Drifting on bends for the sharper racers.
    let drift = false;
    const f1 = tr.frame(k.s + 10);
    const f2 = tr.frame(k.s + 35);
    const bend = Math.abs(wrapAngle(Math.atan2(f2.tx, f2.tz) - Math.atan2(f1.tx, f1.tz)));
    if (this.diff.aiItemSkill > 0.6 && bend > 0.35 && k.speed > 15) {
      drift = true;
      if (k.driftDir === 0 && Math.abs(steer) < 0.3) drift = false;
    }

    let item = false;
    if (k.item && k.rollT <= 0 && !k.finished) {
      k.aiItemT -= dt;
      if (k.aiItemT <= 0) {
        item = this.aiWantsItem(k);
        k.aiItemT = (0.5 + Math.random() * 1.5) / this.diff.aiItemSkill;
      }
    }
    return { steer, gas: true, brake, drift, item };
  }

  aiWantsItem(k) {
    const skill = this.diff.aiItemSkill;
    if (Math.random() > skill + 0.25) return Math.random() < 0.25;
    const ahead = this.karts.find((o) => o.place === k.place - 1);
    const behind = this.karts.find((o) => o.place === k.place + 1);
    const gapAhead = ahead ? this.gap(k, ahead) : 999;
    const gapBehind = behind ? this.gap(behind, k) : 999;
    switch (k.item) {
      case 'cheesesteak': case 'hoagie': case 'lid': case 'pigeons': case 'strut': return true;
      case 'pretzel': case 'balloon': case 'waterice': return gapAhead < 35 || Math.random() < 0.15;
      case 'bell': return this.karts.some((o) => o !== k && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 12 * 12) || Math.random() < 0.05;
      case 'tow': case 'mystery': return true;
      case 'grease': return this.karts.some((o) => o !== k && (o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 16 * 16) || Math.random() < 0.05;
      case 'battery': case 'pothole': case 'mustard': case 'cones': return gapBehind < 25 || Math.random() < 0.15;
      default: return true;
    }
  }

  gap(back, front) {
    return (front.lap - back.lap) * this.track.length + (front.s - back.s);
  }

  // ---------- Items ----------
  // Tap ITEM to use it. Hold ITEM to drag a throwable item behind you as a
  // shield, which frees the item slot to grab another one.
  playerItem(k, c) {
    const down = c.itemDown;
    if (down && !k.itemWasDown) { k.itemPressAt = this.time; k.dragDone = false; }
    if (down && !k.dragDone && this.time - k.itemPressAt > 0.35) {
      k.dragDone = true;
      this.requestItem(k, 'drag');
    }
    if (!down && k.itemWasDown && !k.dragDone) this.requestItem(k, 'tap');
    k.itemWasDown = down;
  }

  requestItem(k, action) {
    if (k.finished) return;
    if (this.role === 'guest') {
      if (!(k.itemLockT > this.time) && (k.item || k.held)) {
        this.net.send({ t: action });
        k.itemLockT = this.time + 0.3;
      }
      return;
    }
    if (action === 'drag') this.dragItem(k);
    else this.tapItem(k);
  }

  tapItem(k) {
    if (k.item && k.rollT <= 0) this.useItem(k);
    else if (k.held) this.fireHeld(k);
  }

  dragItem(k) {
    if (!k.item || k.rollT > 0) { if (k.held) this.fireHeld(k); return; }
    if (k.held || !DRAGGABLE.has(k.item)) { this.useItem(k); return; }
    k.held = k.item;
    k.itemUses--;
    if (k.itemUses <= 0) k.item = null;
    if (k.isPlayer) {
      this.sound.blip(420, 0.08, 'triangle', 0.12);
      if (!this.dragTipShown) {
        this.dragTipShown = true;
        this.hud.feed('Dragging it behind you! It blocks one hit. Tap ITEM to throw it.');
      }
    }
  }

  fireHeld(k) {
    const type = k.held;
    if (!type) return;
    k.held = null;
    const keep = [k.item, k.itemUses];
    k.item = type;
    k.itemUses = 1;
    this.useItem(k);
    [k.item, k.itemUses] = keep;
  }

  useItem(k) {
    const type = k.item;
    const tr = this.track;
    switch (type) {
      case 'cheesesteak':
        this.boost(k, 1.1);
        break;
      case 'hoagie':
        this.boost(k, 3.2);
        if (k.isPlayer) this.popup('Six feet of hoagie!', '#ffb000');
        break;
      case 'lid': {
        k.shieldT = 14;
        this.addLid(k);
        break;
      }
      case 'pretzel': {
        if (this.arena) {
          const tgt = aimTarget(this, k, 45);
          if (tgt) this.lobAt(k, tgt, 'pretzel', 3.2, 1.0);
          else this.lobAt(k, { x: k.x + Math.sin(k.heading) * 25, z: k.z + Math.cos(k.heading) * 25, heading: 0, speed: 0 }, 'pretzel', 3.2, 1.0);
          break;
        }
        const m = makeEntityMesh('p:pretzel');
        this.scene.add(m);
        this.projectiles.push({ id: this.nextEnt++, type, owner: k, mesh: m, s: k.s + 2, lat: k.lat, v: Math.max(k.speed, 10) + 24, t: 0 });
        break;
      }
      case 'balloon': {
        // Aims at the closest kart ahead, leading it a little.
        let tgt = null;
        let best = 1e9;
        for (const o of this.karts) {
          if (o === k || o.courtT > 0 || o.finished) continue;
          const g = this.gap(k, o);
          if (g > 4 && g < 75 && g < best) { best = g; tgt = o; }
        }
        if (this.arena) tgt = aimTarget(this, k);
        if (tgt && this.arena) this.lobAt(k, tgt, 'balloon', 6.5, 1.4);
        else if (tgt) this.lob(k, tgt.s + Math.max(tgt.speed, 0) * 0.85, tgt.lat, 'balloon', 6.5, 1.4);
        else this.lob(k, k.s + 30, k.lat, 'balloon', 6.5, 1.4);
        if (k.isPlayer && tgt) this.hud.feed(`Wooder balloon locked on ${tgt.name}!`);
        break;
      }
      case 'battery':
        if (this.arena) {
          [12, 18, 24].forEach((d, i) => this.lobAt(k, { x: k.x - Math.sin(k.heading) * d + (i - 1) * 3 * Math.cos(k.heading), z: k.z - Math.cos(k.heading) * d - (i - 1) * 3 * Math.sin(k.heading), heading: 0, speed: 0 }, 'battery', 2.8, 0.7));
        } else [-12, -18, -24].forEach((d, i) => this.lob(k, k.s + d, k.lat + (i - 1) * 3, 'battery', 2.8, 0.7));
        if (k.isPlayer) this.popup('Batteries away!', '#ffffff');
        break;
      case 'pothole':
        this.dropTrap(k, 'pothole');
        break;
      case 'mustard':
        this.dropTrap(k, 'mustard');
        break;
      case 'pigeons': {
        let target = this.karts.find((o) => o.place === k.place - 1);
        if (!target) target = this.karts.find((o) => o.place === k.place + 1);
        if (target) {
          const m = makeEntityMesh('f');
          m.position.set(k.x, k.y + 2 + this.track.hill(k.s), k.z);
          this.scene.add(m);
          this.flocks.push({ id: this.nextEnt++, owner: k, target, mesh: m, t: 0, landed: false });
          if (k.isPlayer) this.popup(`Pigeons on ${target.name}!`, '#cccccc', 'announcer');
        }
        break;
      }
      case 'strut':
        if (k.isRemote) this.net.send({ t: 'strut', d: 7.5 });
        if (!k.isMirror) this.startStrut(k, 7.5);
        break;
      case 'bell':
        this.ringBell(k);
        break;
      case 'waterice': {
        let tgt = null;
        let best = 1e9;
        for (const o of this.karts) {
          if (o === k || o.courtT > 0 || o.finished) continue;
          const g = this.gap(k, o);
          if (g > 4 && g < 80 && g < best) { best = g; tgt = o; }
        }
        if (this.arena) tgt = aimTarget(this, k);
        if (tgt && this.arena) this.lobAt(k, tgt, 'waterice', 3.5, 0);
        else if (tgt) this.lob(k, tgt.s + Math.max(tgt.speed, 0) * 0.85, tgt.lat, 'waterice', 3.5, 0);
        else this.lob(k, k.s + 30, k.lat, 'waterice', 3.5, 0);
        if (k.isPlayer && tgt) this.hud.feed(`Water ice headed for ${tgt.name}!`);
        break;
      }
      case 'cones':
        this.dropCones(k);
        break;
      case 'grease': {
        let n = 0;
        for (const o of this.karts) {
          if (o === k || Math.abs(o.y - k.y) > 3) continue;
          if ((o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 22 * 22 && this.hit(o, k, 'grease', 2.2, 'grease')) n++;
        }
        this.particles.emit(k.x, k.y + 1, k.z, 40, { color: '#ffe680', speed: 12, up: 3, life: 0.6, spread: 2 });
        this.sound.splash();
        if (k.isPlayer) this.popup(n ? `Greased ${n} kart${n > 1 ? 's' : ''}! Good luck steerin'!` : 'Greased the street!', '#ffe680', 'announcer');
        break;
      }
      case 'tow': {
        // Hooks whoever is winning (never yourself).
        const lead = [...this.karts].filter((o) => o !== k && !o.finished && o.courtT <= 0).sort((a, b) => a.place - b.place)[0];
        if (lead && this.hit(lead, k, 'tow', 2.4, 'tow')) {
          this.radio(['Big Sal', `Tow truck's got ${lead.name}! That's what you get for double-parkin' in first place!`]);
          if (k.isPlayer) this.popup(`Tow truck sent for ${lead.name}!`, '#ffb000', 'announcer');
        } else if (k.isPlayer) this.popup('The tow truck is on lunch. Missed.', '#cccccc');
        break;
      }
      case 'mystery': {
        // Could be any jawn.
        if (Math.random() < 0.2) {
          if (k.isPlayer) { this.popup(pick(DUDS), '#cccccc', 'announcer'); this.sound.blip(200, 0.2, 'sawtooth', 0.1); }
          break;
        }
        const pool = Object.keys(ITEMS).filter((t) => t !== 'mystery' && t !== 'snowball' && !(t === 'tow' && this.arena && this.karts.length < 3));
        const got = pick(pool);
        k.item = got;
        k.itemUses = ITEMS[got].uses;
        k.rollT = 0.5;
        if (k.isPlayer) this.popup(`It's a ${ITEMS[got].name}!`, '#ffd23f', 'announcer');
        return;
      }
      case 'snowball': {
        const m = makeEntityMesh('p:snowball');
        this.scene.add(m);
        const v = Math.max(k.speed, 0) + 42;
        this.projectiles.push({ id: this.nextEnt++, type, owner: k, mesh: m, x: k.x, y: k.y + 1.6, z: k.z, vx: Math.sin(k.heading) * v, vz: Math.cos(k.heading) * v, vy: 3, t: 0 });
        if (k.isPlayer) this.popup('Let it fly!', '#e8f8ff');
        break;
      }
      default:
    }
    k.itemUses--;
    if (k.itemUses <= 0) k.item = null;
    void tr;
  }

  startStrut(k, t) {
    k.strutT = t;
    k.spinT = 0;
    k.slowT = 0;
    k.boostT = Math.max(k.boostT, 0.6);
    if (k.isPlayer) {
      this.popup('MUMMER STRUT! 🪶', '#ffd23f', 'announcer');
      this.radio(['Big Sal', 'Here comes a one-kart string band! Get outta the way!']);
    }
  }

  // Cracked Bell: a shockwave that spins out everybody close by.
  ringBell(k) {
    this.sound.bell(true);
    this.shockwave(k.x, k.z, k.y + this.track.hill(k.s));
    this.event({ fx: 'shock', x: k.x, z: k.z, y: k.y + this.track.hill(k.s) });
    let n = 0;
    for (const o of this.karts) {
      if (o === k || Math.abs(o.y - k.y) > 3) continue;
      if ((o.x - k.x) ** 2 + (o.z - k.z) ** 2 < 15 * 15 && this.hit(o, k, 'spin', 1.1, 'bell')) n++;
    }
    if (k.isPlayer) this.popup(n ? `DING! Rang ${n} bell${n > 1 ? 's' : ''}!` : 'DING!', '#ffd23f', 'announcer');
  }

  shockwave(x, z, y) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.25, 6, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y + 0.6, z);
    this.scene.add(ring);
    this.particles.emit(x, y + 1, z, 30, { color: '#ffd23f', speed: 14, up: 2, life: 0.5, spread: 2, abs: true });
    let t = 0;
    const grow = () => {
      if (this.disposed) { this.scene.remove(ring); return; }
      t += 1 / 60;
      const r = 1 + t * 32;
      ring.scale.set(r, r, 1);
      ring.material.opacity = Math.max(0, 0.9 - t * 1.9);
      if (t < 0.5) requestAnimationFrame(grow);
      else this.scene.remove(ring);
    };
    requestAnimationFrame(grow);
  }

  // Lob at a spot in the open (arena), leading a moving kart a little.
  lobAt(k, t, type, radius, spin) {
    const m = makeEntityMesh('p:' + type);
    this.scene.add(m);
    const lead = 0.85 * Math.max(t.speed || 0, 0);
    const toX = t.x + Math.sin(t.heading || 0) * lead;
    const toZ = t.z + Math.cos(t.heading || 0) * lead;
    this.projectiles.push({ id: this.nextEnt++, type, owner: k, mesh: m, fromX: k.x, fromZ: k.z, fromY: k.y + 1.5, toX, toZ, t: 0, dur: 0.85, radius, spin, lob: true, target: t.mesh ? t : null });
  }

  lob(k, s, lat, type, radius, spin) {
    const m = makeEntityMesh('p:' + type);
    this.scene.add(m);
    const to = this.track.point(s, clamp(lat, -this.track.wall + 2, this.track.wall - 2));
    this.projectiles.push({ id: this.nextEnt++, type, owner: k, mesh: m, fromX: k.x, fromZ: k.z, fromY: k.y + 1.5, toX: to.x, toZ: to.z, t: 0, dur: 0.85, radius, spin, lob: true });
  }

  dropTrap(k, type) {
    const p = this.arena
      ? { x: k.x - Math.sin(k.heading) * 4, z: k.z - Math.cos(k.heading) * 4 }
      : this.track.point(k.s - 4, k.lat);
    const m = makeEntityMesh('t:' + type);
    m.position.set(p.x, this.track.ground(k.s - 4) + 0.06 + this.track.hill(k.s - 4), p.z);
    this.scene.add(m);
    this.traps.push({ id: this.nextEnt++, type, mesh: m, x: p.x, z: p.z, owner: k, life: type === 'pothole' ? 40 : 25, armed: 0.4 });
    if (this.traps.length > 14) {
      const old = this.traps.shift();
      this.scene.remove(old.mesh);
    }
  }

  // A short wall of cones across the road behind you.
  dropCones(k) {
    const back = 5;
    for (const off of [-3, 0, 3]) {
      let p;
      if (this.arena) {
        const bx = k.x - Math.sin(k.heading) * back;
        const bz = k.z - Math.cos(k.heading) * back;
        p = { x: bx + Math.cos(k.heading) * off, z: bz - Math.sin(k.heading) * off };
      } else p = this.track.point(k.s - back, clamp(k.lat + off, -this.track.roadHalf + 0.8, this.track.roadHalf - 0.8));
      const m = makeEntityMesh('t:cone');
      m.position.set(p.x, this.track.ground(k.s - back, true, k.lat) + this.track.hill(k.s - back), p.z);
      m.rotation.y = Math.random() * 6;
      this.scene.add(m);
      this.traps.push({ id: this.nextEnt++, type: 'cone', mesh: m, x: p.x, z: p.z, owner: k, life: 30, armed: 0.5 });
    }
    while (this.traps.length > 18) this.scene.remove(this.traps.shift().mesh);
    if (k.isPlayer) this.popup('Cones down! Lane closed!', '#ff8a00');
  }

  hookTow(k) {
    if (k.towMesh || !k.mesh) return;
    const m = makeEntityMesh('towtruck');
    m.position.set(0, 0, -2.4);
    k.mesh.add(m);
    k.towMesh = m;
    this.sound.blip(160, 0.4, 'sawtooth', 0.12);
  }

  unhookTow(k) {
    if (k.towMesh) { k.mesh.remove(k.towMesh); k.towMesh = null; }
    k.speed = 0;
  }

  hit(target, by, kind, dur, cause) {
    if (target.courtT > 0 || target.invulnT > 0 || target.finished || target.strutT > 0) return false;
    if (target.held && kind !== 'slow') {
      // The item you're dragging takes the hit instead of you.
      const name = ITEMS[target.held].name;
      target.held = null;
      target.invulnT = 0.6;
      this.particles.emit(target.x, target.y + 0.8, target.z, 16, { color: '#ffffff', speed: 5, up: 3, life: 0.5 });
      this.sound.blip(300, 0.1, 'square', 0.1);
      if (target.isPlayer) this.popup(`Your ${name} took the hit!`, '#cccccc');
      return true;
    }
    if (target.isRemote && !(target.shieldT > 0)) {
      target.invulnT = (dur || 2.8) + 0.4;
      this.net.send({ t: 'hit', kind, dur, cause, by: by ? by.index : -1 });
      if (by && by.isPlayer) {
        this.popup(pick(LINGO.hit), '#7dff7d');
        this.hud.feed(`${target.name}: “${pick(WIPEOUT_BY[cause] || LINGO.wipeout)}”`);
      }
      return true;
    }
    if (target.shieldT > 0) {
      target.shieldT = 0;
      if (target.lid) { target.mesh.remove(target.lid); target.lid = null; }
      if (target.isPlayer) this.popup('Blocked by the trash lid!', '#cccccc', 'announcer');
      this.sound.blip(300, 0.1, 'square', 0.1);
      return true;
    }
    if (kind === 'grease') {
      target.greaseT = dur;
      target.driftDir = 0;
      if (target.isPlayer) { this.sound.hit(); this.popup(pick(WIPEOUT_BY.grease), '#ffe680'); }
      return true;
    }
    if (kind === 'tow') {
      target.towT = dur;
      target.boostT = 0;
      target.invulnT = dur + 0.6;
      this.hookTow(target);
      if (target.isPlayer) { this.sound.hit(); this.popup(pick(WIPEOUT_BY.tow), '#ff6060'); }
      return true;
    }
    if (kind === 'bounce') {
      target.vy = 6;
      target.speed *= 0.4;
      target.spinT = Math.max(target.spinT, dur);
    } else {
      target.spinT = Math.max(target.spinT, dur);
    }
    target.boostT = 0;
    target.driftDir = 0;
    target.tokens = Math.max(0, target.tokens - 2);
    target.invulnT = dur + 0.4;
    if (target.isPlayer) {
      this.sound.hit();
      this.popup(pick(WIPEOUT_BY[cause] || LINGO.wipeout), '#ff6060');
      if (by && !by.isPlayer) {
        const line = pick(by.spec.driver.lines);
        this.hud.feed(`${by.name}: “${line}”`);
        setTimeout(() => this.speak(line, by.spec.driver, 1), 1400);
      }
    } else if (by && (by.isPlayer || by.isRemote)) {
      if (by.isRemote) {
        this.net.send({ t: 'gotem', name: target.name, line: pick(WIPEOUT_BY[cause] || LINGO.wipeout) });
        return true;
      }
      this.popup(pick(LINGO.hit), '#7dff7d');
      const line = pick(WIPEOUT_BY[cause] || LINGO.wipeout);
      this.hud.feed(`${target.name}: “${line}”`);
      setTimeout(() => this.speak(line, target.spec.driver, 1), 1400);
    }
    return true;
  }

  updateProjectiles(dt) {
    const tr = this.track;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt;
      let done = false;
      if (pr.lob) {
        if (pr.target) {
          // Arena throws track their target in flight.
          pr.toX += (pr.target.x - pr.toX) * Math.min(1, dt * 5);
          pr.toZ += (pr.target.z - pr.toZ) * Math.min(1, dt * 5);
        }
        const a = Math.min(1, pr.t / pr.dur);
        const x = pr.fromX + (pr.toX - pr.fromX) * a;
        const z = pr.fromZ + (pr.toZ - pr.fromZ) * a;
        const y = pr.fromY + Math.sin(a * Math.PI) * 7;
        pr.mesh.position.set(x, y + tr.hAt(x, z), z);
        pr.mesh.rotation.x += dt * 8;
        if (a >= 1) {
          done = true;
          const isB = pr.type === 'balloon';
          this.particles.emit(x, 0.5, z, isB ? 50 : 14, { color: isB ? '#7fd6ff' : '#dddddd', speed: isB ? 12 : 6, up: isB ? 5 : 3, life: 0.7, spread: isB ? 3 : 1 });
          if (isB) {
            this.sound.splash();
            this.event({ fx: 'splash', x, z });
            // Leaves a slippery puddle for a few seconds.
            const pm = makeEntityMesh('t:puddle');
            pm.position.set(x, 0.07 + tr.hAt(x, z), z);
            this.scene.add(pm);
            this.traps.push({ id: this.nextEnt++, type: 'puddle', mesh: pm, x, z, owner: pr.owner, life: 6, armed: 0.3 });
          }
          for (const k of this.karts) {
            if (k === pr.owner) continue;
            if ((k.x - x) ** 2 + (k.z - z) ** 2 < pr.radius * pr.radius && k.y < 3) {
              if (pr.type === 'waterice') {
                // Brain freeze: slowed down, no spin.
                if (this.hit(k, pr.owner, 'slow', 0, 'waterice') && !k.isRemote) {
                  k.slowT = 2.6;
                  k.spinT = 0;
                  k.invulnT = 0;
                  if (k.isPlayer) this.popup('BRAIN FREEZE! 🍧', '#ff6fb0');
                }
              } else this.hit(k, pr.owner, 'spin', pr.spin, pr.type);
            }
          }
        }
      } else if (pr.type === 'snowball') {
        // Flies straight, curving a little toward Santa if he's out there.
        const santa = this.jumpers.santa;
        if (santa) {
          const sp = santa.mesh.position;
          const dx = sp.x - pr.x, dz = sp.z - pr.z;
          const d = Math.hypot(dx, dz);
          const v = Math.hypot(pr.vx, pr.vz);
          if (d < 70 && (dx * pr.vx + dz * pr.vz) / (d * v) > 0.75) {
            pr.vx += ((dx / d) * v - pr.vx) * Math.min(1, dt * 5);
            pr.vz += ((dz / d) * v - pr.vz) * Math.min(1, dt * 5);
          }
          if (d < 2.4 && Math.abs(pr.y + tr.hAt(pr.x, pr.z) - (sp.y + 1.5)) < 2.5) {
            done = true;
            this.santaWin(pr.owner);
          }
        }
        pr.vy -= 6 * dt;
        pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
        pr.mesh.position.set(pr.x, pr.y + tr.hAt(pr.x, pr.z), pr.z);
        if (pr.t > 1.6 || pr.y < 0) {
          done = true;
          this.particles.emit(pr.x, Math.max(pr.y, 0.3), pr.z, 20, { color: '#ffffff', speed: 5, up: 3, life: 0.6 });
        }
        if (!done) {
          for (const k of this.karts) {
            if (k === pr.owner) continue;
            if ((k.x - pr.x) ** 2 + (k.z - pr.z) ** 2 < 2 * 2 && Math.abs(k.y + 0.8 - pr.y) < 2) {
              this.hit(k, pr.owner, 'spin', 1.0, 'snowball');
              done = true;
              break;
            }
          }
        }
      } else if (pr.type === 'pretzel') {
        // Flies ahead along the road, then loops back.
        if (pr.t < 1.4) pr.s += pr.v * dt;
        else pr.s -= pr.v * 0.8 * dt;
        const p = tr.point(pr.s, pr.lat);
        pr.mesh.position.set(p.x, tr.ground(pr.s) + 1 + tr.hill(pr.s), p.z);
        pr.mesh.rotation.y += dt * 15;
        if (pr.t > 3.2 || tr.inPit(pr.s)) done = true;
        for (const k of this.karts) {
          if (k === pr.owner) continue;
          if ((k.x - p.x) ** 2 + (k.z - p.z) ** 2 < 2.2 * 2.2 && Math.abs(k.y - tr.ground(pr.s)) < 2.5) {
            if (this.hit(k, pr.owner, 'spin', 1.0, 'pretzel')) { done = true; break; }
          }
        }
      }
      if (done) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  updateTraps(dt) {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tp = this.traps[i];
      tp.life -= dt;
      tp.armed -= dt;
      let gone = tp.life <= 0;
      if (tp.armed <= 0) {
        for (const k of this.karts) {
          if ((k.x - tp.x) ** 2 + (k.z - tp.z) ** 2 < 2.2 * 2.2 && k.y < 0.6 && k.hitCooldown <= 0) {
            k.hitCooldown = 0.8;
            if (tp.type === 'puddle') {
              if (tp.owner !== k) this.hit(k, tp.owner, 'spin', 0.7, 'balloon');
            } else if (tp.type === 'cone') {
              if (this.hit(k, tp.owner === k ? null : tp.owner, 'spin', 0.9, 'cone')) gone = true;
              this.particles.emit(tp.x, k.y + 0.6, tp.z, 10, { color: '#ff7a00', speed: 6, up: 4, life: 0.5 });
            } else if (tp.type === 'pothole') {
              this.hit(k, tp.owner === k ? null : tp.owner, 'bounce', 0.6, 'pothole');
            } else {
              if (this.hit(k, tp.owner === k ? null : tp.owner, 'spin', 1.2, 'mustard')) gone = true;
            }
          }
        }
      }
      if (gone) {
        this.scene.remove(tp.mesh);
        this.traps.splice(i, 1);
      }
    }
  }

  updateFlocks(dt) {
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const f = this.flocks[i];
      f.t += dt;
      const m = f.mesh;
      const tgt = f.target;
      const goal = new THREE.Vector3(tgt.x, tgt.y + 2.2 + this.track.hill(tgt.s), tgt.z);
      if (!f.landed) {
        m.position.lerp(goal, Math.min(1, dt * 3.2));
        if (m.position.distanceTo(goal) < 2 || f.t > 2.5) {
          f.landed = true;
          f.t = 0;
          if (this.hit(tgt, f.owner, 'slow', 0, 'pigeons')) {
            tgt.slowT = 2.8;
            tgt.spinT = 0;
            tgt.invulnT = 0;
            if (tgt.isPlayer) this.hud.pigeons(2.8);
          } else {
            f.t = 99;
          }
        }
      } else {
        m.position.copy(goal);
      }
      animateFlock(m, this.time);
      if (f.landed && f.t > 2.8) {
        this.scene.remove(m);
        this.flocks.splice(i, 1);
      }
    }
  }

  // ---------- Visuals ----------
  updateBetsy(dt) {
    const leaderNear = this.karts.some((k) => k.lap === LAPS && k.s > this.track.length - 80);
    const target = this.state === 'finished' || leaderNear ? 1 : 0;
    this.betsyEnergy += (target - this.betsyEnergy) * Math.min(1, dt * 2);
    waveFlag(this.track.betsy, this.time, this.betsyEnergy);
    const sw = this.track.bell.userData;
    if (sw.swing) sw.pivot.rotation.z = Math.sin(this.time * 9) * 0.35 * sw.swing;
    if (sw.swing > 0 && this.state !== 'countdown') sw.swing = Math.max(0, sw.swing - dt);
  }

  placeKarts() {
    const tr = this.track;
    for (const k of this.karts) {
      const m = k.mesh;
      let lift = tr.hill(k.s);
      // Bumpety-bump up the museum steps.
      if (tr.onSteps(k.s) && k.y < 0.2) lift += Math.abs(Math.sin(k.s * 1.8)) * 0.18;
      m.position.set(k.x, k.y + lift, k.z);
      const driftYaw = k.driftDir ? -k.driftDir * 0.38 : 0;
      m.rotation.order = 'YXZ';
      m.rotation.y = k.heading + driftYaw + k.spinAngle;
      m.rotation.x = k.y < 0.5 ? -Math.atan(tr.slope(k.s)) * Math.cos(driftYaw + k.spinAngle) : 0;
      m.rotation.z = 0;
      if (tr.bank && k.vy === 0 && Math.abs(k.lat) > tr.roadHalf) {
        // Lean with the curved wall.
        const f = tr.frame(k.s);
        const gs = tr.bankSlope(k.lat) * Math.sign(k.lat);
        const gx = f.nx * gs;
        const gz = f.nz * gs;
        const hd = m.rotation.y;
        m.rotation.x = -Math.atan(gx * Math.sin(hd) + gz * Math.cos(hd));
        m.rotation.z = Math.atan(gx * Math.cos(hd) - gz * Math.sin(hd));
      }
      if (k.trick) {
        const a = k.trick.t / k.trick.dur;
        const e = (a < 0.5 ? 2 * a * a : 1 - 2 * (1 - a) * (1 - a)) * Math.PI * 2;
        const ty = k.trick.type;
        if (ty === 'flip') m.rotation.x += e;
        else if (ty === 'backflip') m.rotation.x -= e;
        else if (ty === 'rollR') m.rotation.z = -e;
        else if (ty === 'rollL') m.rotation.z = e;
        else m.rotation.y += e;
        // Spin around the kart's middle, not its wheels.
        if (ty !== 'spin') m.position.y += Math.sin(e / 2) * 1.1;
      }
      const body = m.userData.body;
      body.rotation.z = k.driftDir ? k.driftDir * 0.08 : 0;
      body.rotation.x = k.vy > 0.5 ? -0.12 : k.vy < -2 ? 0.1 : 0;
      m.userData.wheels.forEach((w) => { w.rotation.x += k.speed * 0.016; });
      const tp = m.userData.topper;
      if (tp) {
        const open = k.y - tr.ground(k.s, false, k.lat) > 1.0 && k.courtT <= 0;
        const sc = tp.scale.x + ((open ? 1 : 0.3) - tp.scale.x) * (open ? 0.15 : 0.08);
        tp.scale.setScalar(sc);
        tp.position.y = tp.userData.foldY + (tp.userData.openY - tp.userData.foldY) * ((sc - 0.3) / 0.7);
      }
      m.userData.shadow.position.y = Math.max(0.03, tr.ground(k.s, false, k.lat) - k.y + 0.03);
      m.userData.shadow.visible = !tr.pretty && tr.ground(k.s) > -1 && !(tr.bank && Math.abs(k.lat) > tr.roadHalf);
      if (k.invulnT > 0 && k.courtT <= 0) m.visible = Math.floor(this.time * 14) % 2 === 0;
      else if (k.courtT <= 0) m.visible = true;
      if (k.lid && k.shieldT <= 0) { m.remove(k.lid); k.lid = null; }
      // Mummer Strut: a big feathered fan behind the driver.
      const strutting = k.strutT > 0 || k.strutVis;
      if (strutting && !k.fan) {
        k.fan = new THREE.Group();
        const cols = ['#ffd23f', '#ff3fa4', '#3fd0ff', '#7a2bd1', '#1e8a4c', '#ff8a1a', '#ffffff'];
        for (let i = 0; i < 7; i++) {
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.9, 5), mat(cols[i], { emissive: cols[i] }));
          const a = -1.2 + (i / 6) * 2.4;
          f.position.set(Math.sin(a) * 0.9, 1.6 + Math.cos(a) * 0.9, -1.1);
          f.rotation.z = -a;
          k.fan.add(f);
        }
        m.add(k.fan);
      } else if (!strutting && k.fan) { m.remove(k.fan); k.fan = null; }
      if (k.fan) k.fan.rotation.z = Math.sin(this.time * 12) * 0.12;
      if ((k.held || null) !== (k.heldShown || null)) {
        if (k.heldMesh) m.remove(k.heldMesh);
        k.heldMesh = k.held ? makeHeldMesh(k.held) : null;
        if (k.heldMesh) m.add(k.heldMesh);
        k.heldShown = k.held || null;
      }
      if (k.heldMesh) {
        k.heldMesh.position.set(Math.sin(this.time * 5) * 0.15, 0.55 + Math.abs(Math.sin(this.time * 9)) * 0.12, -2.1);
      }
    }
  }

  snapCamera() {
    const p = this.player;
    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    this.camPos.set(p.x - fx * 8, p.y + 3.6, p.z - fz * 8);
    this.camLook.set(p.x + fx * 5, p.y + 1.2, p.z + fz * 5);
    this.camera.position.copy(this.camPos);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      this.camera.position.y += (Math.random() - 0.5) * 0.18;
      this.camera.position.x += (Math.random() - 0.5) * 0.1;
    }
    this.camera.lookAt(this.camLook);
    if (this.track.pretty) this.track.followSun(p.x, p.z);
  }

  updateCamera(dt) {
    const p = this.player;
    if (p.courtT > 0) return;
    const fx = Math.sin(p.heading);
    const fz = Math.cos(p.heading);
    const back = p.boostT > 0 ? 9 : 8;
    const behind = this.input.lookBack;
    const dir = behind ? -1 : 1;
    const tr = this.track;
    const base = Math.max(p.y, -2);
    const camH = Math.max(tr.hill(p.s), tr.hill(p.s - back * dir));
    // Being towed: swing out to the side so the truck doesn't block the view.
    const tow = p.towT > 0 && !behind;
    const sx = tow ? Math.cos(p.heading) * 9 : 0;
    const sz = tow ? -Math.sin(p.heading) * 9 : 0;
    const want = new THREE.Vector3(p.x - fx * back * dir * (tow ? 0.5 : 1) + sx, base + camH + (tow ? 5 : 3.6), p.z - fz * back * dir * (tow ? 0.5 : 1) + sz);
    const lk = tow ? -2.2 : 5 * dir;
    const look = new THREE.Vector3(p.x + fx * lk, base + tr.hill(p.s + lk) + 1.2, p.z + fz * lk);
    if (behind !== this.wasLookingBack) {
      // Swing straight round instead of sliding through the kart.
      this.wasLookingBack = behind;
      this.camPos.copy(want);
      this.camLook.copy(look);
    }
    const a = 1 - Math.exp(-dt * 7);
    this.camPos.lerp(want, a);
    this.camLook.lerp(look, 1 - Math.exp(-dt * 10));
    this.camera.position.copy(this.camPos);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      this.camera.position.y += (Math.random() - 0.5) * 0.18;
      this.camera.position.x += (Math.random() - 0.5) * 0.1;
    }
    this.camera.lookAt(this.camLook);
    if (this.track.pretty) this.track.followSun(p.x, p.z);
    const fov = p.boostT > 0 ? 80 : 70;
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
  }
}

export function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// One place that builds the meshes for items in flight, traps, flocks and jump-outs,
// so the second phone in a two-player race can draw the same things.
export function makeEntityMesh(kind) {
  if (kind.startsWith('j:')) return makeJumperMesh(kind.slice(2));
  switch (kind) {
    case 'p:pretzel': return new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.2, 8, 16), mat('#a8642a'));
    case 'p:balloon': return new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), mat('#4fb3ff'));
    case 'p:battery': return new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 8), mat('#2b2b2b'));
    case 'p:snowball': return buildSnowball();
    case 'p:waterice': {
      const g = new THREE.Group();
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 0.7, 12), mat('#ffffff'));
      const ice = new THREE.Mesh(new THREE.SphereGeometry(0.47, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8254a'));
      ice.position.y = 0.35;
      g.add(cup, ice);
      return g;
    }
    case 't:pothole': {
      const m = new THREE.Group();
      const hole = new THREE.Mesh(new THREE.CircleGeometry(1.6, 14), new THREE.MeshBasicMaterial({ color: '#141414' }));
      hole.rotation.x = -Math.PI / 2;
      m.add(hole);
      const rim = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.0, 14), mat('#5a5a5a'));
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.01;
      m.add(rim);
      return m;
    }
    case 't:mustard': {
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.0, 16), new THREE.MeshLambertMaterial({ color: '#f2c230' }));
      m.rotation.x = -Math.PI / 2;
      return m;
    }
    case 't:puddle': {
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), new THREE.MeshLambertMaterial({ color: '#4fb3ff', transparent: true, opacity: 0.75 }));
      m.rotation.x = -Math.PI / 2;
      return m;
    }
    case 't:cone': {
      const g = new THREE.Group();
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 12), mat('#ff6a00'));
      c.position.y = 0.6;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.31, 0.18, 12), mat('#ffffff'));
      band.position.y = 0.68;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.95), mat('#222222'));
      base.position.y = 0.04;
      g.add(c, band, base);
      return g;
    }
    case 'towtruck': return buildTowTruck();
    case 'f': return buildPigeonFlock();
    default: return new THREE.Group();
  }
}

function buildTowTruck() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 2.6), mat('#f2b705'));
  body.position.set(0, 1.0, -1.6);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 1.3), mat('#f2b705'));
  cab.position.set(0, 2.0, -2.0);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.05), mat('#9fd6ff'));
  glass.position.set(0, 2.1, -1.33);
  const light = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: '#ff8a00' }));
  light.position.set(0, 2.65, -2.0);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 2.2), mat('#333333'));
  boom.position.set(0, 1.3, 0.2);
  boom.rotation.x = -0.35;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.07, 6, 12, Math.PI * 1.4), mat('#888888'));
  hook.position.set(0, 1.05, 1.1);
  g.add(body, cab, glass, light, boom, hook);
  for (const [x, z] of [[-1.1, -0.7], [1.1, -0.7], [-1.1, -2.4], [1.1, -2.4]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12), mat('#1a1a1a'));
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.45, z);
    g.add(w);
  }
  return g;
}

export function animateFlock(m, time) {
  m.children.forEach((p) => {
    p.position.y = Math.sin(time * 9 + p.userData.phase) * 0.4 + 0.5;
    p.children.forEach((w) => { if (w.userData.side) w.rotation.z = Math.sin(time * 30 + p.userData.phase) * 0.8 * w.userData.side; });
  });
}

// What an item looks like while you drag it behind your kart.
function makeHeldMesh(type) {
  if (type === 'pretzel' || type === 'balloon' || type === 'battery' || type === 'waterice') return makeEntityMesh('p:' + type);
  if (type === 'mustard') {
    const g = new THREE.Group();
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.7, 12), mat('#f2c230'));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 10), mat('#d9452b'));
    tip.position.y = 0.5;
    g.add(bottle, tip);
    return g;
  }
  // Pothole: a manhole cover on its side.
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 16), mat('#4a4a4a'));
  cover.rotation.x = Math.PI / 2;
  return cover;
}
