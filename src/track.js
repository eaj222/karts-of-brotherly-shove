// Broad Street Run: north up Broad Street from the stadium lots, a lap around
// City Hall, then south on the return street through the car wash and over
// the subway-construction jump.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COURSES, ARENA } from './courses.js';
import { arenaFloorTexture, arenaWallTexture, buildRooftops, buildFDR, buildHarbor } from './scenery5.js';
import { buildPotholes, buildTailgate, buildShore, buildCityHallTower } from './scenery4.js';
import { buildSchuylkill, buildBridge, buildEasternState, buildPennsLanding, buildWater } from './scenery3.js';
import { surfaceTexture, buildOldCity, buildWissahickon, buildManayunk, buildReading, buildCrossers, makeCrowd } from './scenery2.js';
import { dotTexture, mat, box, canvasTexture, textTexture, sign, buildBell, buildBetsy, buildCar, buildBus, buildBag, buildToken, buildCrate } from './models.js';

export const ROAD_HALF = 10;
export const WALL = 21;
export const N = 1400;

const RAMP_LEN = 16;
const RAMP_H = 4;
const PIT_LEN = 13;
const KICK_LEN = 8;
export const KICK_H = 1.8;

export class Track {
  constructor(course = COURSES.broad) {
    this.course = course;
    this.roadHalf = course.roadHalf;
    this.wall = course.wall;
    const CTRL = course.ctrl;
    this.curve = new THREE.CatmullRomCurve3(CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    this.length = this.curve.getLength();
    this.seg = this.length / N;
    this.px = new Float32Array(N);
    this.pz = new Float32Array(N);
    this.tx = new Float32Array(N);
    this.tz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const p = this.curve.getPointAt(i / N);
      const t = this.curve.getTangentAt(i / N);
      const l = Math.hypot(t.x, t.z);
      this.px[i] = p.x;
      this.pz[i] = p.z;
      this.tx[i] = t.x / l;
      this.tz[i] = t.z / l;
    }
    // Feature positions, in meters along the track.
    // Set pieces that a course doesn't have sit far off the loop.
    const NONE = -1e5;
    this.ramp0 = course.ramp ? this.nearest(course.ramp[0], course.ramp[1], -1).s : NONE;
    this.ramp1 = this.ramp0 + RAMP_LEN;
    this.pit1 = this.ramp1 + PIT_LEN;
    this.wash0 = course.wash ? this.nearest(course.wash[0], course.wash[1], -1).s : NONE;
    this.wash1 = this.wash0 + 22;
    // Small kicker ramps, each with boost pads in front.
    this.kickers = (course.kickers || []).map((k) => {
      const k0 = Array.isArray(k) ? this.nearest(k[0], k[1], -1).s : k;
      return { s0: k0, s1: k0 + KICK_LEN };
    });
    const hc = course.hall ? CTRL.slice(4, 10) : null;
    this.hallCenter = hc
      ? new THREE.Vector2(hc.reduce((a, c) => a + c[0], 0) / 6, hc.reduce((a, c) => a + c[1], 0) / 6)
      : new THREE.Vector2(1e6, 1e6);
    this.stadiumCenter = course.stadium ? new THREE.Vector2(...course.stadium) : new THREE.Vector2(1e6, 1e6);
    this.buildHills();
    this.bank = course.bank || null;
    if (course.arena) {
      // Which way is "outside": +lat or -lat.
      this.outerSign = Math.sign(this.nearest(1000, 0, -1).lat) || 1;
      this.launchPads = (course.pads || []).map(([deg, wallSide]) => {
        const a = (deg * Math.PI) / 180;
        const R = Math.hypot(course.ctrl[0][0], course.ctrl[0][1]);
        return { s: this.nearest(Math.cos(a) * R, Math.sin(a) * R, -1).s, side: wallSide * this.outerSign };
      });
    }
    // Bumpy cobbles, the creek ford and narrow spots like the covered bridge.
    const sOf = ([x, z]) => this.nearest(x, z, -1).s;
    this.roughZones = (course.rough || []).map(([a, b]) => [sOf(a), sOf(b)]);
    this.fords = course.ford ? [sOf(course.ford)] : (course.sand || []).map(sOf);
    this.fordSand = !!course.sand;
    const zone = (pair) => pair.map(sOf).sort((a, b) => a - b);
    this.narrows = [...(course.coveredBridge ? [course.coveredBridge] : []), ...(course.tunnels || [])].map((p) => zone(p).concat(course.roadHalf + 1.5));
    this.windZones = (course.wind || []).map(zone);
    this.iceZones = course.ice ? [zone(course.ice)] : [];
    this.hazards = [];
    this.roadObs = []; // in-road blockers the AI steers around: {s, lat, r}
    this.obstacles = [];
    this.itemSlots = [];
    this.tokenSpots = [];
    this.boostPads = [];
    this.buses = [];
    this.animated = [];
  }

  // Hills. Physics heights stay relative to the road (so jumps, tricks and
  // hit checks work the same everywhere); only what's drawn gets lifted.
  buildHills() {
    const c = this.course;
    this.hs = new Float32Array(N);
    this.hmap = null;
    if (!c.hills) return;
    const keys = c.hills.map(([x, z, h, lin]) => ({ s: this.nearest(x, z, -1).s, h, lin: lin === 'lin' })).sort((a, b) => a.s - b.s);
    for (let i = 0; i < N; i++) {
      const s = i * this.seg;
      let a = keys[keys.length - 1];
      let b = keys[0];
      for (let k = 0; k < keys.length; k++) {
        if (keys[k].s <= s) { a = keys[k]; b = keys[(k + 1) % keys.length]; }
      }
      let span = b.s - a.s;
      if (span <= 0) span += this.length;
      let u = (s - a.s + this.length) % this.length / span;
      u = Math.min(1, Math.max(0, u));
      if (!a.lin) u = u * u * (3 - 2 * u);
      this.hs[i] = a.h + (b.h - a.h) * u;
    }
    this.steps = c.steps ? c.steps.map(([x, z]) => this.nearest(x, z, -1).s) : null;
    // Height map for the land around the road: hugs the road near it and
    // slopes away over ~70 m, plus round mounds (like the museum's hill).
    const CELL = 4;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < N; i++) {
      x0 = Math.min(x0, this.px[i]); x1 = Math.max(x1, this.px[i]);
      z0 = Math.min(z0, this.pz[i]); z1 = Math.max(z1, this.pz[i]);
    }
    x0 -= 120; z0 -= 120; x1 += 120; z1 += 120;
    const nx = Math.ceil((x1 - x0) / CELL) + 1;
    const nz = Math.ceil((z1 - z0) / CELL) + 1;
    const far = new Float32Array(nx * nz);
    const nearD = new Float32Array(nx * nz).fill(1e9);
    const nearH = new Float32Array(nx * nz);
    const inner = this.wall + 4;
    const R = inner + 66;
    for (let i = 0; i < N; i++) {
      const h = this.hs[i];
      const onSt = this.steps && i * this.seg > this.steps[0] - 2 && i * this.seg < this.steps[1] + 2;
      const cx = Math.round((this.px[i] - x0) / CELL);
      const cz = Math.round((this.pz[i] - z0) / CELL);
      const rc = Math.ceil(R / CELL);
      for (let gz = Math.max(0, cz - rc); gz <= Math.min(nz - 1, cz + rc); gz++) {
        for (let gx = Math.max(0, cx - rc); gx <= Math.min(nx - 1, cx + rc); gx++) {
          const d = Math.hypot(x0 + gx * CELL - this.px[i], z0 + gz * CELL - this.pz[i]);
          if (d > R) continue;
          const c2 = gz * nx + gx;
          if (d < inner) {
            // Sink the grass a little under the steps so it can't poke through.
            if (d < nearD[c2]) { nearD[c2] = d; nearH[c2] = h - (onSt ? 0.7 : 0); }
          } else if (h > 0 && !c.noTerrain) {
            let u = 1 - (d - inner) / (R - inner);
            u = u * u * (3 - 2 * u);
            far[c2] = Math.max(far[c2], h * u);
          }
        }
      }
    }
    for (const [mx, mz, mr, mh] of c.noTerrain ? [] : c.mounds || []) {
      for (let gz = 0; gz < nz; gz++) {
        for (let gx = 0; gx < nx; gx++) {
          const d = Math.hypot(x0 + gx * CELL - mx, z0 + gz * CELL - mz);
          let u = d < mr ? 1 : 1 - (d - mr) / 60;
          if (u <= 0) continue;
          u = u * u * (3 - 2 * u);
          const c2 = gz * nx + gx;
          far[c2] = Math.max(far[c2], mh * u);
        }
      }
    }
    const hm = new Float32Array(nx * nz);
    for (let c2 = 0; c2 < hm.length; c2++) hm[c2] = nearD[c2] < 1e9 ? nearH[c2] : far[c2];
    this.hmap = { x0, z0, nx, nz, CELL, h: hm };
  }

  // Road height at a distance along the track.
  hill(s) {
    if (!this.hmap) return 0;
    const f = this.wrapS(s) / this.seg;
    const i = Math.floor(f) % N;
    const a = f - Math.floor(f);
    return this.hs[i] + (this.hs[(i + 1) % N] - this.hs[i]) * a;
  }

  // Uphill (+) or downhill (-) slope, rise over run.
  slope(s) {
    if (!this.hmap) return 0;
    return (this.hill(s + 1.5) - this.hill(s - 1.5)) / 3;
  }

  onSteps(s) {
    if (!this.steps) return false;
    const ss = this.wrapS(s);
    return ss > this.steps[0] && ss < this.steps[1];
  }

  // Land height at any spot.
  hAt(x, z) {
    const m = this.hmap;
    if (!m) return 0;
    const fx = (x - m.x0) / m.CELL;
    const fz = (z - m.z0) / m.CELL;
    if (fx < 0 || fz < 0 || fx >= m.nx - 1 || fz >= m.nz - 1) return 0;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    const ax = fx - ix, az = fz - iz;
    const i = iz * m.nx + ix;
    const h = m.h;
    return (h[i] * (1 - ax) + h[i + 1] * ax) * (1 - az) + (h[i + m.nx] * (1 - ax) + h[i + m.nx + 1] * ax) * az;
  }

  // Raise everything built so far onto the hills.
  liftStatic(scene) {
    if (!this.hmap) return;
    const m4 = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (const o of scene.children) {
      if (o.userData.lifted || o.isLight) continue;
      if (o.isInstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4);
          v.setFromMatrixPosition(m4);
          m4.elements[13] += this.hAt(v.x, v.z);
          o.setMatrixAt(i, m4);
        }
        o.instanceMatrix.needsUpdate = true;
      } else {
        o.position.y += this.hAt(o.position.x, o.position.z);
      }
      o.userData.lifted = true;
    }
  }

  wrapS(s) {
    return ((s % this.length) + this.length) % this.length;
  }

  // Nearest point on the centerline. hint < 0 searches the whole loop.
  nearest(x, z, hint) {
    let best = 0;
    let bestD = Infinity;
    if (hint < 0) {
      for (let i = 0; i < N; i++) {
        const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      for (let k = -45; k <= 45; k++) {
        const i = (((hint + k) % N) + N) % N;
        const d = (x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    const dx = x - this.px[best];
    const dz = z - this.pz[best];
    const along = dx * this.tx[best] + dz * this.tz[best];
    const lat = dx * -this.tz[best] + dz * this.tx[best];
    return { i: best, s: this.wrapS(best * this.seg + along), lat };
  }

  frame(s) {
    const f = this.wrapS(s) / this.seg;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const a = f - Math.floor(f);
    const x = this.px[i] + (this.px[j] - this.px[i]) * a;
    const z = this.pz[i] + (this.pz[j] - this.pz[i]) * a;
    let tx = this.tx[i] + (this.tx[j] - this.tx[i]) * a;
    let tz = this.tz[i] + (this.tz[j] - this.tz[i]) * a;
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    return { x, z, tx, tz, nx: -tz, nz: tx };
  }

  point(s, lat) {
    const f = this.frame(s);
    return { x: f.x + f.nx * lat, z: f.z + f.nz * lat, heading: Math.atan2(f.tx, f.tz) };
  }

  // Height of the ground at a spot. The pit is a deep hole.
  ground(s, noKick = false, lat = 0) {
    if (this.bank) return this.bankH(lat);
    const ss = this.wrapS(s);
    if (!noKick) {
      for (const k of this.kickers) if (ss >= k.s0 && ss < k.s1) return (KICK_H * (ss - k.s0)) / KICK_LEN;
    }
    if (ss >= this.ramp0 && ss < this.ramp1) return (RAMP_H * (ss - this.ramp0)) / RAMP_LEN;
    if (ss >= this.ramp1 && ss < this.pit1) return -40;
    return 0;
  }

  // Arena walls: the floor curves up into a wall past the flat part.
  bankH(lat) {
    const b = this.bank;
    if (!b) return 0;
    const d = Math.abs(lat) - this.roadHalf;
    if (d <= 0) return 0;
    const u = Math.min(d / b.width, 1);
    return b.height * u * u;
  }

  bankSlope(lat) {
    const b = this.bank;
    if (!b) return 0;
    const d = Math.abs(lat) - this.roadHalf;
    if (d <= 0) return 0;
    return (2 * b.height * Math.min(d / b.width, 1)) / b.width;
  }

  // Is there an orange launch ramp on this wall here?
  padAt(s, side) {
    if (!this.launchPads) return false;
    const ss = this.wrapS(s);
    return this.launchPads.some((p) => p.side === side && Math.abs(((ss - p.s + this.length * 1.5) % this.length) - this.length / 2) < 7);
  }

  // Which kicker ramp (if any) is at this spot.
  onKicker(s) {
    const ss = this.wrapS(s);
    return this.kickers.some((k) => ss >= k.s0 && ss < k.s1);
  }

  inPit(s) {
    const ss = this.wrapS(s);
    return ss >= this.ramp1 && ss < this.pit1;
  }

  inMarket(s, pad = 0) {
    const m = this.course.market;
    if (!m) return false;
    const ss = this.wrapS(s);
    return ss > m[0] - pad && ss < m[1] + pad;
  }

  inZone(s, a, b) {
    const ss = this.wrapS(s);
    return a <= b ? ss >= a && ss < b : ss >= a || ss < b;
  }

  roughAt(s) {
    return this.roughZones.some(([a, b]) => this.inZone(s, a, b));
  }

  windAt(s) {
    return this.windZones.some(([a, b]) => this.inZone(s, a, b));
  }

  iceAt(s) {
    return this.iceZones.some(([a, b]) => this.inZone(s, a, b));
  }

  inWater(x, z) {
    return (this.course.water || []).some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
  }

  fordAt(s) {
    return this.fords.some((f) => Math.abs(this.wrapS(s - f + this.length / 2) - this.length / 2) < 6);
  }

  // How far out the walls are here.
  wallAt(s) {
    for (const [a, b, w] of this.narrows) if (this.inZone(s, a, b)) return w;
    return this.wall;
  }

  inWash(s) {
    const ss = this.wrapS(s);
    return ss >= this.wash0 && ss < this.wash1;
  }

  // ---------- Scene ----------
  build(scene, { pretty = true, touch = false } = {}) {
    this.pretty = pretty;
    const night = !!this.course.night;
    this.night = night;
    // Soft sky gradient with a hint of afternoon haze (or a deep night sky).
    scene.background = canvasTexture(4, 256, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      const stops = night
        ? [[0, '#050a1f'], [0.55, '#14204a'], [0.75, '#3a2f5e'], [1, '#3a2f5e']]
        : [[0, '#3f8fd6'], [0.55, '#9fd3f0'], [0.75, '#ffe7c4'], [1, '#ffe7c4']];
      stops.forEach(([a, col]) => grad.addColorStop(a, col));
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    });
    const indoor = !!this.course.indoor;
    const forest = !!this.course.forest;
    scene.fog = night ? new THREE.Fog('#1c1d3d', 120, 480) : indoor ? new THREE.Fog('#3a2e22', 90, 260) : forest ? new THREE.Fog('#b9d1b0', 90, 380) : new THREE.Fog('#d9e6ec', 160, 560);
    if (indoor) scene.background = new THREE.Color('#2a2119');
    scene.add(night
      ? new THREE.HemisphereLight('#8ea4ff', '#2a2433', pretty ? 0.75 : 1.05)
      : new THREE.HemisphereLight('#dff1ff', '#7a6a55', pretty ? 1.15 : 1.7));
    const sun = night
      ? new THREE.DirectionalLight('#b9c8ff', pretty ? 1.4 : 1.1)
      : new THREE.DirectionalLight('#fff0d6', pretty ? 2.6 : 2.0);
    sun.position.set(-120, 200, 80);
    if (indoor) { sun.intensity *= 0.35; scene.add(new THREE.AmbientLight('#ffe2b8', pretty ? 1.1 : 1.4)); }
    scene.add(sun, sun.target);
    this.sun = sun;
    if (pretty) {
      // Real shadows in a box that follows the player around.
      sun.castShadow = true;
      const size = touch ? 1024 : 2048;
      sun.shadow.mapSize.set(size, size);
      const c = sun.shadow.camera;
      c.left = -70; c.right = 70; c.top = 70; c.bottom = -70; c.near = 10; c.far = 400;
      c.updateProjectionMatrix();
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
    }
    if (!indoor) this.buildSky(scene);

    const c = this.course;
    this.buildGround(scene);
    this.buildRoad(scene);
    this.buildStart(scene);
    if (c.arena) this.buildBowl(scene);
    if (c.hall) this.buildCityHall(scene);
    if (c.stadium) this.buildStadium(scene);
    if (c.wash) this.buildCarWash(scene);
    if (c.ramp) this.buildPit(scene);
    if (c.market) this.buildMarket(scene);
    this.buildKickers(scene);
    if (!c.noHomes) this.buildRowhomes(scene);
    if (!c.arena && !c.indoor) {
      if (!c.forest && !c.prison) this.buildLamps(scene);
      if (!c.prison && !c.barriers && !c.lots && !c.elevated) this.buildTrees(scene);
    }
    if (c.medianCars) this.buildMedianCars(scene);
    if (c.buses) this.buildBuses(scene);
    if (c.hydrant) this.buildHydrant(scene);
    if (c.barrels) this.buildBarrels(scene);
    if (c.crates) this.buildCrates(scene);
    if (c.scenery === 'parkway') this.buildParkway(scene);
    if (c.scenery === 'boathouse') this.buildBoathouseRow(scene);
    if (c.scenery === 'oldcity') buildOldCity(this, scene);
    if (c.scenery === 'wissahickon') buildWissahickon(this, scene);
    if (c.scenery === 'manayunk') buildManayunk(this, scene);
    if (c.scenery === 'reading') buildReading(this, scene);
    if (c.water) buildWater(this, scene);
    if (c.scenery === 'schuylkill') buildSchuylkill(this, scene);
    if (c.scenery === 'bridge') buildBridge(this, scene);
    if (c.scenery === 'easternstate') buildEasternState(this, scene);
    if (c.scenery === 'pennslanding') buildPennsLanding(this, scene);
    if (c.scenery === 'potholes') buildPotholes(this, scene);
    if (c.scenery === 'tailgate') buildTailgate(this, scene);
    if (c.scenery === 'shore') buildShore(this, scene);
    if (c.scenery === 'cityhall') buildCityHallTower(this, scene);
    if (c.crowds) buildCrossers(this, scene, c.crowds, 'crowd', makeCrowd, 11);
    if (c.geese) this.buildGeese(scene);
    if (c.cones) this.buildCones(scene);
    this.buildPads(scene);
    this.placePickups(scene);
    this.liftStatic(scene);
    this.mergeStatic(scene);
    if (pretty) {
      scene.traverse((o) => {
        if (!o.isMesh || o.userData.noShadow) return;
        o.receiveShadow = true;
        if (o.isInstancedMesh || o.userData.caster) o.castShadow = true;
      });
    }
  }

  // Keep the shadow box centered on the player.
  followSun(x, z) {
    this.sun.position.set(x - 95, 110, z + 70);
    const h = this.hAt(x, z);
    this.sun.position.y = 110 + h;
    this.sun.target.position.set(x, h, z);
  }

  buildSky(scene) {
    if (this.night) { this.buildNightSky(scene); return; }
    const sunDisk = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false }));
    sunDisk.position.set(-520, 420, 300);
    sunDisk.lookAt(0, 0, 0);
    sunDisk.userData.dynamic = true;
    sunDisk.userData.noShadow = true;
    sunDisk.userData.lifted = true;
    scene.add(sunDisk);
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#c8d6e0', flatShading: true, fog: false });
    const clouds = new THREE.Group();
    clouds.userData.dynamic = true;
    clouds.userData.lifted = true;
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(12 + Math.random() * 10, 1), cloudMat);
        puff.position.set(k * 16 - n * 8, Math.random() * 6, Math.random() * 10);
        puff.scale.y = 0.6;
        puff.userData.noShadow = true;
        c.add(puff);
      }
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const r = 380 + Math.random() * 180;
      c.position.set(100 + Math.cos(a) * r, 140 + Math.random() * 70, Math.sin(a) * r);
      c.lookAt(100, c.position.y, 0);
      clouds.add(c);
    }
    scene.add(clouds);
    this.animated.push((dt) => { clouds.rotation.y += dt * 0.004; });
  }

  // Bake every non-moving mesh into one mesh per material, so phones
  // draw the city in a few dozen calls instead of hundreds.
  // Moon, stars and a lit-up city skyline down the river.
  buildNightSky(scene) {
    const moon = new THREE.Mesh(new THREE.CircleGeometry(22, 32), new THREE.MeshBasicMaterial({ color: '#f4f1dc', fog: false }));
    moon.position.set(-420, 300, 380);
    moon.lookAt(0, 0, 0);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(48, 32), new THREE.MeshBasicMaterial({ color: '#8f9ad8', transparent: true, opacity: 0.18, fog: false }));
    halo.position.copy(moon.position).multiplyScalar(1.01);
    halo.lookAt(0, 0, 0);
    const pos = [];
    for (let i = 0; i < 700; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = 0.12 + Math.random() * 1.3;
      const r = 900;
      pos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false }));
    for (const o of [moon, halo, stars]) {
      o.userData.dynamic = true;
      o.userData.lifted = true;
      o.userData.noShadow = true;
      scene.add(o);
    }
    // Skyline: towers with lit windows, far off to the south.
    const winTex = canvasTexture(64, 128, (g, w, h) => {
      g.fillStyle = '#10142a';
      g.fillRect(0, 0, w, h);
      for (let y = 4; y < h; y += 8) {
        for (let x = 4; x < w; x += 8) {
          if (Math.random() < 0.45) {
            g.fillStyle = Math.random() < 0.8 ? '#ffd88a' : '#9fd3ff';
            g.fillRect(x, y, 4, 5);
          }
        }
      }
    });
    winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
    const towerMat = new THREE.MeshBasicMaterial({ map: winTex, fog: false });
    const city = new THREE.Group();
    for (let i = 0; i < 22; i++) {
      const h = 40 + Math.random() * 120 + (i === 9 || i === 12 ? 90 : 0);
      const w = 18 + Math.random() * 22;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), towerMat);
      tower.position.set(-260 + i * 30 + Math.random() * 10, h / 2, -720 - Math.random() * 120);
      city.add(tower);
      if (h > 170) {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(4, 30, 4), new THREE.MeshBasicMaterial({ color: '#7fb4ff', fog: false }));
        spire.position.set(tower.position.x, h + 15, tower.position.z);
        city.add(spire);
      }
    }
    city.userData.dynamic = true;
    city.userData.lifted = true;
    scene.add(city);
  }

  mergeStatic(scene) {
    scene.updateMatrixWorld(true);
    const groups = new Map();
    const victims = [];
    const isDynamic = (o) => {
      for (let n = o; n; n = n.parent) if (n.userData && n.userData.dynamic) return true;
      return false;
    };
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || isDynamic(o)) return;
      const g = o.geometry;
      if (!g.attributes.uv || !g.attributes.normal) return;
      let geo = g.index ? g.toNonIndexed() : g.clone();
      geo = new THREE.BufferGeometry()
        .setAttribute('position', geo.attributes.position)
        .setAttribute('normal', geo.attributes.normal)
        .setAttribute('uv', geo.attributes.uv);
      geo.applyMatrix4(o.matrixWorld);
      if (!groups.has(o.material)) groups.set(o.material, []);
      groups.get(o.material).push(geo);
      victims.push(o);
    });
    for (const o of victims) o.parent.remove(o);
    for (const [material, geos] of groups) {
      const merged = mergeGeometries(geos, false);
      if (merged) {
        const m = new THREE.Mesh(merged, material);
        m.userData.caster = true;
        scene.add(m);
      }
    }
  }

  buildGround(scene) {
    const shape = new THREE.Shape();
    shape.moveTo(-700, -900);
    shape.lineTo(900, -900);
    shape.lineTo(900, 900);
    shape.lineTo(-700, 900);
    shape.closePath();
    // Hole over the pit so you can see down into it.
    if (this.course.ramp) this.pitHole(shape);
    const geo = new THREE.ShapeGeometry(shape);
    const groundColor = this.course.groundColor || (this.course.scenery === 'market' ? '#8a8a7a' : this.course.forest ? '#4f6b3a' : this.course.indoor ? '#5a4a3a' : '#7e8a6a');
    const ground = new THREE.Mesh(geo, mat(groundColor));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = this.course.groundY ?? -0.05;
    ground.userData.lifted = true;
    scene.add(ground);
    const m = this.hmap;
    if (m && !this.course.noTerrain) {
      // Grassy hills where the land rises.
      const pos = [];
      const idx = [];
      for (let gz = 0; gz < m.nz; gz++) {
        for (let gx = 0; gx < m.nx; gx++) pos.push(m.x0 + gx * m.CELL, m.h[gz * m.nx + gx] - 0.12, m.z0 + gz * m.CELL);
      }
      for (let gz = 0; gz < m.nz - 1; gz++) {
        for (let gx = 0; gx < m.nx - 1; gx++) {
          const i = gz * m.nx + gx;
          const hs = [m.h[i], m.h[i + 1], m.h[i + m.nx], m.h[i + m.nx + 1]];
          if (Math.max(...hs) <= 0.01) continue;
          idx.push(i, i + m.nx, i + 1, i + 1, i + m.nx, i + m.nx + 1);
        }
      }
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      tg.setIndex(idx);
      tg.computeVertexNormals();
      const terrain = new THREE.Mesh(tg, mat('#6f9a4f'));
      terrain.userData.lifted = true;
      terrain.userData.dynamic = true; // no uv, keep out of the merge
      terrain.receiveShadow = true;
      scene.add(terrain);
    }
  }

  pitHole(shape) {
    const a = this.frame(this.ramp1);
    const b = this.frame(this.pit1);
    const hole = new THREE.Path();
    const w = this.wall + 6;
    const pts = [
      [a.x + a.nx * w, a.z + a.nz * w], [b.x + b.nx * w, b.z + b.nz * w],
      [b.x - b.nx * w, b.z - b.nz * w], [a.x - a.nx * w, a.z - a.nz * w],
    ];
    // Shape coords map (x, y) -> world (x, -z) after rotation, so flip z.
    hole.moveTo(pts[0][0], -pts[0][1]);
    pts.slice(1).forEach((p) => hole.lineTo(p[0], -p[1]));
    hole.closePath();
    shape.holes.push(hole);
  }

  ribbon(latA, latB, y0, material, vScale, skipPit = true, skip = null) {
    const pos = [];
    const uv = [];
    const idx = [];
    let vi = 0;
    for (let i = 0; i < N; i++) {
      const s0 = i * this.seg;
      const s1 = (i + 1) * this.seg;
      if (skipPit && (this.inPit(s0) || this.inPit(s1) || this.inPit((s0 + s1) / 2))) continue;
      if (skip && (skip(s0) || skip(s1))) continue;
      const f0 = this.frame(s0);
      const f1 = this.frame(s1);
      const g0 = this.ground(s0, true) + y0 + this.hill(s0);
      const g1 = this.ground(s1, true) + y0 + this.hill(s1);
      const v0 = s0 / vScale;
      const v1 = s1 / vScale;
      pos.push(
        f0.x + f0.nx * latA, g0, f0.z + f0.nz * latA,
        f0.x + f0.nx * latB, g0, f0.z + f0.nz * latB,
        f1.x + f1.nx * latA, g1, f1.z + f1.nz * latA,
        f1.x + f1.nx * latB, g1, f1.z + f1.nz * latB,
      );
      uv.push(0, v0, 1, v0, 0, v1, 1, v1);
      idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      vi += 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.userData.lifted = true;
    return mesh;
  }

  buildRoad(scene) {
    const roadTex = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#4a4b4f';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        g.fillStyle = Math.random() > 0.5 ? '#55565a' : '#404145';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.fillStyle = '#f2f2f2';
      g.fillRect(w * 0.245, 0, 4, h * 0.5);
      g.fillRect(w * 0.745, 0, 4, h * 0.5);
      g.fillStyle = '#f2c230';
      g.fillRect(6, 0, 5, h);
      g.fillRect(w - 11, 0, 5, h);
    });
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    const floorTex = this.course.floor ? arenaFloorTexture(this.course.floor) : this.course.arena ? concreteTexture() : this.course.surface ? surfaceTexture(this.course.surface) : roadTex;
    const road = this.ribbon(-this.roadHalf, this.roadHalf, 0.02, new THREE.MeshLambertMaterial({ map: floorTex }), 14, true, (s) => this.onSteps(s));
    scene.add(road);

    const walkTex = canvasTexture(64, 64, (g, w, h) => {
      g.fillStyle = '#b9b4a8';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#9a958a';
      g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
    });
    walkTex.wrapS = walkTex.wrapT = THREE.RepeatWrapping;
    walkTex.repeat.set(4, 1);
    const walkMat = this.course.forest ? mat('#5f8a3f') : this.course.barriers ? mat('#4a4b4f') : this.course.prison ? mat('#6a665e') : new THREE.MeshLambertMaterial({ map: walkTex });
    if (this.course.arena) return;
    scene.add(this.ribbon(this.roadHalf, this.wall + 2, 0.12, walkMat, 4));
    scene.add(this.ribbon(-this.wall - 2, -this.roadHalf, 0.12, walkMat, 4));
    scene.add(this.ribbon(this.roadHalf, this.roadHalf + 0.4, 0.2, mat('#d8d4c8'), 4));
    scene.add(this.ribbon(-this.roadHalf - 0.4, -this.roadHalf, 0.2, mat('#d8d4c8'), 4));

    if (this.course.ramp) this.buildRampSides(scene);
  }

  // Ramp sides, so the jump reads as a solid wedge.
  buildRampSides(scene) {
    const sidePos = [];
    const steps = 8;
    for (const lat of [-this.wall - 2, this.wall + 2]) {
      for (let k = 0; k < steps; k++) {
        const sa = this.ramp0 + (RAMP_LEN * k) / steps;
        const sb = this.ramp0 + (RAMP_LEN * (k + 1)) / steps;
        const fa = this.frame(sa);
        const fb = this.frame(sb);
        const ya = this.ground(sa);
        const yb = this.ground(sb - 0.001);
        const ax = fa.x + fa.nx * lat; const az = fa.z + fa.nz * lat;
        const bx = fb.x + fb.nx * lat; const bz = fb.z + fb.nz * lat;
        sidePos.push(ax, 0, az, bx, 0, bz, ax, ya, az, bx, 0, bz, bx, yb, bz, ax, ya, az);
      }
    }
    const fEnd = this.frame(this.ramp1 - 0.01);
    const l = this.wall + 2;
    const e1 = [fEnd.x + fEnd.nx * l, fEnd.z + fEnd.nz * l];
    const e2 = [fEnd.x - fEnd.nx * l, fEnd.z - fEnd.nz * l];
    sidePos.push(e1[0], -12, e1[1], e2[0], -12, e2[1], e1[0], RAMP_H, e1[1], e2[0], -12, e2[1], e2[0], RAMP_H, e2[1], e1[0], RAMP_H, e1[1]);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
    sg.computeVertexNormals();
    scene.add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: '#c56a1a', side: THREE.DoubleSide })));
  }

  buildStart(scene) {
    const f = this.frame(0);
    const checker = canvasTexture(256, 32, (g, w, h) => {
      for (let i = 0; i < 16; i++) {
        for (let j = 0; j < 2; j++) {
          g.fillStyle = (i + j) % 2 ? '#111' : '#fff';
          g.fillRect((i * w) / 16, (j * h) / 2, w / 16, h / 2);
        }
      }
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(this.roadHalf * 2, 2), new THREE.MeshBasicMaterial({ map: checker }));
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = -Math.atan2(f.tx, f.tz) + Math.PI;
    line.position.set(f.x, 0.05, f.z);
    scene.add(line);

    const arch = new THREE.Group();
    if (this.course.arena) arch.visible = false;
    arch.add(box(1.2, 10, 1.2, '#2b2b2b', -this.wall + 2, 5, 0));
    arch.add(box(1.2, 10, 1.2, '#2b2b2b', this.wall - 2, 5, 0));
    const banner = sign('KARTS OF BROTHERLY SHOVE', 2 * this.wall - 4, 2.6, { w: 1024, h: 128, bg: '#004c54', fg: '#ffffff', font: 'bold 64px system-ui, sans-serif', border: '#f2c230' });
    banner.position.set(0, 9.2, 0);
    banner.rotation.y = Math.PI;
    arch.add(banner);
    arch.position.set(f.x, 0, f.z);
    arch.rotation.y = Math.atan2(f.tx, f.tz);
    scene.add(arch);

    // Liberty Bell on the right of the grid, Betsy Ross on the left.
    const side = this.roadHalf + (this.wall - this.roadHalf) / 2 + 0.5;
    // On narrow streets push the bell back so racers can't clip it.
    const bellLat = this.course.arena ? this.outerSign * (this.wall + 5) : Math.max(side, this.roadHalf + 4.2);
    const bp = this.point(-6, bellLat);
    this.bell = buildBell();
    this.bell.userData.dynamic = true;
    this.bell.position.set(bp.x, 0.1 + (this.bank ? this.bank.height : 0), bp.z);
    this.bell.rotation.y = bp.heading + Math.PI / 2;
    scene.add(this.bell);
    this.obstacles.push({ x: bp.x, z: bp.z, r: 2.8, kind: 'bell' });

    const rp = this.point(4, this.course.arena ? this.outerSign * (this.wall + 5) : -side);
    this.betsy = buildBetsy();
    this.betsy.userData.dynamic = true;
    this.betsy.position.set(rp.x, 0.1 + (this.bank ? this.bank.height : 0), rp.z);
    this.betsy.rotation.y = rp.heading - Math.PI / 2;
    scene.add(this.betsy);
    this.obstacles.push({ x: rp.x, z: rp.z, r: 1.4, kind: 'betsy' });
  }

  buildCityHall(scene) {
    const c = this.hallCenter;
    let minD = Infinity;
    for (let i = 0; i < N; i++) minD = Math.min(minD, Math.hypot(this.px[i] - c.x, this.pz[i] - c.y));
    const size = Math.min(56, (minD - this.wall - 6) * 1.35);
    const g = new THREE.Group();
    const stone = '#e6dcc2';
    const facade = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = stone;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#6f7d8c';
      for (let r = 0; r < 3; r++) for (let k = 0; k < 10; k++) ctx.fillRect(10 + k * 24.5, 14 + r * 38, 12, 22);
      ctx.fillStyle = '#cbbf9f';
      ctx.fillRect(0, h - 8, w, 8);
    });
    facade.wrapS = THREE.RepeatWrapping;
    const fm = new THREE.MeshLambertMaterial({ map: facade });
    const base = new THREE.Mesh(new THREE.BoxGeometry(size, 18, size), fm);
    base.position.y = 9;
    g.add(base);
    const roof = box(size * 0.96, 3, size * 0.96, '#6e7c7a', 0, 19.5, 0);
    g.add(roof);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pav = box(size * 0.22, 26, size * 0.22, stone, (sx * size) / 2.4, 13, (sz * size) / 2.4);
        g.add(pav);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(size * 0.16, 7, 4), mat('#6e7c7a'));
        cap.rotation.y = Math.PI / 4;
        cap.position.set((sx * size) / 2.4, 29.5, (sz * size) / 2.4);
        g.add(cap);
      }
    }
    const tw = 13;
    g.add(box(tw, 48, tw, stone, 0, 24 + 18, 0));
    g.add(box(tw - 2, 12, tw - 2, '#d8cba8', 0, 72, 0));
    const clockTex = canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(64, 22);
      ctx.moveTo(64, 64);
      ctx.lineTo(92, 72);
      ctx.stroke();
    });
    const clockMat = new THREE.MeshBasicMaterial({ map: clockTex, transparent: true });
    for (let k = 0; k < 4; k++) {
      const cl = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24), clockMat);
      const a = (k * Math.PI) / 2;
      cl.position.set(Math.sin(a) * (tw / 2 - 0.9), 72, Math.cos(a) * (tw / 2 - 0.9));
      cl.rotation.y = a;
      g.add(cl);
    }
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.5, 12, 8), mat('#d8cba8'));
    oct.position.y = 84;
    g.add(oct);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#8a9a8a'));
    dome.position.y = 90;
    g.add(dome);
    const figure = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 6, 8), mat('#5a6a5a'));
    figure.position.y = 97;
    g.add(figure);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), mat('#5a6a5a'));
    hat.position.y = 100.5;
    g.add(hat);
    // Plaza
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(minD - this.wall - 2, 40), mat('#cfc8b4'));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.02;
    g.add(plaza);
    g.position.set(c.x, 0, c.y);
    scene.add(g);
  }

  buildStadium(scene) {
    const c = this.stadiumCenter;
    const g = new THREE.Group();
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(58, 50, 26, 40, 1, true), new THREE.MeshLambertMaterial({ color: '#9aa3a8', side: THREE.DoubleSide }));
    bowl.position.y = 13;
    g.add(bowl);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(58, 1.5, 6, 40), mat('#004c54'));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 26;
    g.add(ring);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.6;
      const pole = box(1.2, 44, 1.2, '#777', Math.cos(a) * 64, 22, Math.sin(a) * 64);
      g.add(pole);
      const lights = box(8, 4, 1, '#ffffee', Math.cos(a) * 64, 44, Math.sin(a) * 64);
      lights.lookAt(0, 44, 0);
      g.add(lights);
    }
    const s = sign('STADIUM DISTRICT', 40, 5, { w: 1024, h: 128, bg: '#004c54', fg: '#fff', font: 'bold 76px system-ui, sans-serif' });
    s.position.set(0, 20, -59);
    s.rotation.y = Math.PI;
    g.add(s);
    g.position.set(c.x, 0, c.y);
    scene.add(g);
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(260, 120), mat('#6a6b6f'));
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(80, 0.0, 420);
    scene.add(lot);
  }

  buildCarWash(scene) {
    const mid = (this.wash0 + this.wash1) / 2;
    const f = this.frame(mid);
    const len = this.wash1 - this.wash0;
    const g = new THREE.Group();
    const w = this.wall + 1;
    g.add(box(1, 7, len, '#3f7fbf', -w, 3.5, 0));
    g.add(box(1, 7, len, '#3f7fbf', w, 3.5, 0));
    g.add(box(2 * w + 1, 1, len, '#2f5f9f', 0, 7.5, 0));
    const sg = sign('SUDS & SHINE CAR WASH', 2 * w, 2.4, { w: 1024, h: 120, bg: '#ffffff', fg: '#2f5f9f', font: 'bold 70px system-ui, sans-serif', border: '#ff7ab8' });
    sg.position.set(0, 9.2, -len / 2);
    sg.rotation.y = Math.PI;
    g.add(sg);
    const brushes = [];
    const brushTex = canvasTexture(64, 64, (ctx) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ff4fa0' : '#3fb6ff';
        ctx.fillRect(i * 8, 0, 8, 64);
      }
    });
    brushTex.wrapS = THREE.RepeatWrapping;
    brushTex.repeat.set(3, 1);
    const brushMat = new THREE.MeshLambertMaterial({ map: brushTex });
    for (const lat of [-this.roadHalf - 1.2, this.roadHalf + 1.2]) {
      for (const z of [-len / 4, len / 4]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 6, 12), brushMat);
        b.position.set(lat, 3.2, z);
        b.userData.dynamic = true;
        g.add(b);
        brushes.push({ m: b, axis: 'y' });
      }
    }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2 * this.roadHalf, 12), brushMat);
    top.rotation.z = Math.PI / 2;
    top.position.set(0, 6, 0);
    top.userData.dynamic = true;
    g.add(top);
    brushes.push({ m: top, axis: 'x' });

    // Waterfall curtain at the exit.
    const waterTex = canvasTexture(128, 128, (ctx, W, H) => {
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < 70; i++) {
        ctx.fillStyle = `rgba(200,235,255,${0.25 + Math.random() * 0.5})`;
        ctx.fillRect(Math.random() * W, Math.random() * H, 2, 10 + Math.random() * 30);
      }
    });
    waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(6, 1);
    const curtainMat = new THREE.MeshBasicMaterial({ map: waterTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    for (const z of [len / 2 - 0.5, -len / 2 + 0.5]) {
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, 7), curtainMat);
      curtain.position.set(0, 3.5, z);
      curtain.userData.dynamic = true;
      g.add(curtain);
    }
    // Falling droplets
    const count = 500;
    const dp = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      dp[i * 3] = (Math.random() - 0.5) * 2 * this.roadHalf;
      dp[i * 3 + 1] = Math.random() * 7;
      dp[i * 3 + 2] = (Math.random() - 0.5) * len;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#cfefff', size: 0.22, map: dotTexture(), transparent: true, opacity: 0.8, depthWrite: false }));
    g.add(drops);
    // Foam blobs
    for (let i = 0; i < 26; i++) {
      const foam = new THREE.Mesh(new THREE.SphereGeometry(0.4 + Math.random() * 0.6, 8, 6), mat('#ffffff'));
      foam.position.set((Math.random() - 0.5) * 2 * (this.roadHalf + 2), 0.2, (Math.random() - 0.5) * len);
      foam.scale.y = 0.5;
      g.add(foam);
    }
    g.position.set(f.x, 0, f.z);
    g.rotation.y = Math.atan2(f.tx, f.tz);
    scene.add(g);
    this.animated.push((dt, t) => {
      brushes.forEach((b) => { b.m.rotation[b.axis === 'y' ? 'y' : 'x'] += dt * 8; });
      waterTex.offset.y = (t * 1.6) % 1;
      const p = dg.attributes.position.array;
      for (let i = 0; i < count; i++) {
        p[i * 3 + 1] -= dt * 9;
        if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 7;
      }
      dg.attributes.position.needsUpdate = true;
    });
  }

  buildPit(scene) {
    const a = this.frame(this.ramp1);
    const b = this.frame(this.pit1);
    const mid = this.frame((this.ramp1 + this.pit1) / 2);
    const g = new THREE.Group();
    const w = this.wall + 6;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    g.add(box(2 * w, 0.5, len, '#2a2018', 0, -12, 0));
    g.add(box(0.5, 12, len, '#5a4030', -w, -6, 0));
    g.add(box(0.5, 12, len, '#5a4030', w, -6, 0));
    g.add(box(2 * w, 12, 0.5, '#5a4030', 0, -6, len / 2));
    g.add(box(2 * w, 12, 0.5, '#5a4030', 0, -6, -len / 2));
    // Barriers along the edges and a work sign
    const stripe = canvasTexture(128, 32, (ctx) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : '#ff6a00';
        ctx.beginPath();
        ctx.moveTo(i * 16, 0); ctx.lineTo(i * 16 + 16, 0); ctx.lineTo(i * 16, 32); ctx.lineTo(i * 16 - 16, 32);
        ctx.fill();
      }
    });
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, len), new THREE.MeshLambertMaterial({ map: stripe }));
      bar.position.set(side * (this.wall + 3), 0.6, 0);
      g.add(bar);
    }
    const s = sign('SUBWAY WORK AHEAD: JUMP IT!', 18, 2.2, { w: 1024, h: 128, bg: '#ff6a00', fg: '#111', font: 'bold 64px system-ui, sans-serif' });
    s.position.set(this.wall + 4, 4, -len / 2 - 40);
    s.rotation.y = Math.PI;
    g.add(s);
    // A crane for flavor
    g.add(box(1.2, 26, 1.2, '#f2c230', this.wall + 10, 13, 0));
    g.add(box(1, 1, 26, '#f2c230', this.wall + 10, 26, -8));
    g.position.set(mid.x, 0, mid.z);
    g.rotation.y = Math.atan2(mid.tx, mid.tz);
    scene.add(g);
  }

  buildRowhomes(scene) {
    const facade = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      // Brick courses
      for (let y = 0; y < h; y += 10) {
        for (let x = (y / 10) % 2 ? -10 : 0; x < w; x += 22) {
          const v = 228 + Math.floor(Math.random() * 20);
          g.fillStyle = `rgb(${v},${v - 6},${v - 10})`;
          g.fillRect(x + 1, y + 1, 20, 8);
        }
      }
      const win = (x, y, ww, hh) => {
        g.fillStyle = '#f7f5ef';
        g.fillRect(x - 5, y - 6, ww + 10, hh + 14);
        g.fillStyle = '#d8d2c4';
        g.fillRect(x - 7, y + hh + 2, ww + 14, 6);
        const grad = g.createLinearGradient(x, y, x + ww, y + hh);
        grad.addColorStop(0, '#5f86a8');
        grad.addColorStop(0.5, '#2c4560');
        grad.addColorStop(1, '#1d2d40');
        g.fillStyle = grad;
        g.fillRect(x, y, ww, hh);
        g.fillStyle = '#f7f5ef';
        g.fillRect(x + ww / 2 - 2, y, 4, hh);
        g.fillRect(x, y + hh / 2 - 2, ww, 4);
        if (Math.random() > 0.5) {
          g.fillStyle = Math.random() > 0.5 ? '#e9d9b0' : '#c9a0a0';
          g.fillRect(x + 2, y + 2, ww / 3, hh - 4);
        }
      };
      win(36, 44, 64, 64);
      win(150, 44, 64, 64);
      win(150, 148, 64, 64);
      // Door with transom
      g.fillStyle = '#f7f5ef';
      g.fillRect(30, 136, 80, 120);
      g.fillStyle = ['#5a3520', '#1e3a5f', '#2f5a3a', '#7a1f2b'][Math.floor(Math.random() * 4)];
      g.fillRect(40, 166, 60, 90);
      g.fillStyle = '#9fc0d8';
      g.fillRect(40, 144, 60, 16);
      g.fillStyle = '#d9b44a';
      g.beginPath();
      g.arc(90, 212, 4, 0, Math.PI * 2);
      g.fill();
      // Cornice shadow line
      g.fillStyle = '#cfc9bd';
      g.fillRect(0, 0, w, 14);
    });
    const side = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const front = new THREE.MeshLambertMaterial({ map: facade });
    const roof = new THREE.MeshLambertMaterial({ color: '#3a3a3a' });
    const mats = [side, side, roof, roof, front, side];
    const palette = ['#a8432f', '#b5543a', '#8f3b2a', '#c0694d', '#9c4a3a', '#d9c7a8', '#7a3a2a', '#b07a5a', '#e0d8c8'];

    const spots = [];
    const occupied = new Map();
    const cellKey = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
    const clear = (x, z) => {
      const clearR = this.wall + 8;
      for (let i = 0; i < N; i += 2) {
        if ((x - this.px[i]) ** 2 + (z - this.pz[i]) ** 2 < clearR * clearR) return false;
      }
      if (Math.hypot(x - this.hallCenter.x, z - this.hallCenter.y) < 110) return false;
      if (Math.hypot(x - this.stadiumCenter.x, z - this.stadiumCenter.y) < 120) return false;
      const cc = this.course;
      if (cc.river != null && x < cc.river + 40) return false;
      if (this.hmap && this.hAt(x, z) > 0.3 && !cc.homesOnHills) return false;
      if (cc.canal != null && x < cc.canal + 14) return false;
      if (this.inWater(x, z) || this.inWater(x + 8, z) || this.inWater(x - 8, z) || this.inWater(x, z + 8) || this.inWater(x, z - 8)) return false;
      if (cc.keepClear && cc.keepClear.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) return false;
      if (cc.museum && Math.hypot(x - cc.museum[0], z - cc.museum[1]) < 130) return false;
      if (cc.fountain && Math.hypot(x - cc.fountain[0], z - cc.fountain[1]) < 45) return false;
      const k = cellKey(x, z);
      if (occupied.has(k)) return false;
      return true;
    };
    for (let s = 0; s < this.length; s += 7) {
      if (this.inWash(s) || this.inWash(s + 10) || (s > this.ramp0 - 20 && s < this.pit1 + 10)) continue;
      const f = this.frame(s);
      for (const sd of [-1, 1]) {
        for (const lat of [this.wall + 10, this.wall + 24]) {
          const x = f.x + f.nx * lat * sd;
          const z = f.z + f.nz * lat * sd;
          if (!clear(x, z)) continue;
          occupied.set(cellKey(x, z), true);
          spots.push({ x, z, rot: Math.atan2(-f.nx * sd, -f.nz * sd), back: lat > this.wall + 20 });
        }
      }
    }
    const geo = new THREE.BoxGeometry(6.8, 1, 12);
    geo.translate(0, 0.5, 0);
    const inst = new THREE.InstancedMesh(geo, mats, spots.length);
    // Marble stoops and white cornices, the classic rowhome look.
    const fronts = spots.filter((sp) => !sp.back);
    const stoopGeo = new THREE.BoxGeometry(1.8, 0.3, 0.5);
    const stoops = new THREE.InstancedMesh(stoopGeo, mat('#f1efe8'), fronts.length * 3);
    const corniceGeo = new THREE.BoxGeometry(7.0, 0.6, 0.8);
    const cornices = new THREE.InstancedMesh(corniceGeo, mat('#f4f1ea'), spots.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const local = new THREE.Vector3();
    let si = 0;
    spots.forEach((sp, i) => {
      const h = 8 + Math.random() * 3 + (sp.back ? 3 : 0);
      q.setFromAxisAngle(up, sp.rot);
      m4.compose(new THREE.Vector3(sp.x, 0, sp.z), q, new THREE.Vector3(1, h, 1));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, col.set(palette[Math.floor(Math.random() * palette.length)]));
      local.set(0, h + 0.1, 6.2).applyQuaternion(q);
      m4.compose(new THREE.Vector3(sp.x + local.x, local.y, sp.z + local.z), q, one);
      cornices.setMatrixAt(i, m4);
      if (!sp.back) {
        for (let k = 0; k < 3; k++) {
          local.set(-1.7, 0.15 + k * 0.3, 6.25 + (2 - k) * 0.45).applyQuaternion(q);
          m4.compose(new THREE.Vector3(sp.x + local.x, local.y, sp.z + local.z), q, one);
          stoops.setMatrixAt(si++, m4);
        }
      }
    });
    scene.add(inst, stoops, cornices);
  }

  buildLamps(scene) {
    const spots = [];
    for (let s = 5; s < this.length; s += 32) {
      if (this.inWash(s) || (s > this.ramp0 - 4 && s < this.pit1 + 4)) continue;
      for (const sd of [-1, 1]) spots.push(this.point(s, sd * (this.wall + 0.5)));
    }
    const pole = new THREE.CylinderGeometry(0.15, 0.2, 7, 6);
    pole.translate(0, 3.5, 0);
    const poles = new THREE.InstancedMesh(pole, mat('#2b2b2b'), spots.length);
    const head = new THREE.SphereGeometry(0.45, 8, 6);
    head.translate(0, 7.2, 0);
    const heads = new THREE.InstancedMesh(head, mat('#fff6cc', { emissive: this.night ? '#ffd27a' : '#665c33' }), spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((p, i) => {
      m4.makeTranslation(p.x, 0, p.z);
      poles.setMatrixAt(i, m4);
      heads.setMatrixAt(i, m4);
    });
    scene.add(poles, heads);
    if (this.night) {
      // Soft glow around each lamp and a warm pool of light on the road.
      const glowPos = [];
      spots.forEach((p) => glowPos.push(p.x, 7.2 + this.hAt(p.x, p.z), p.z));
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
      const glow = new THREE.Points(gg, new THREE.PointsMaterial({ map: dotTexture(), color: '#ffcf7a', size: 5, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.userData.lifted = true;
      glow.userData.dynamic = true;
      scene.add(glow);
      const poolTex = dotTexture();
      const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: '#ffcf7a', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
      for (const p of spots) {
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), poolMat);
        pool.rotation.x = -Math.PI / 2;
        const s = this.nearest(p.x, p.z, -1);
        const q = this.point(s.s, s.lat * 0.55);
        pool.position.set(q.x, 0.08 + this.hill(s.s), q.z);
        pool.userData.lifted = true;
        pool.userData.dynamic = true;
        pool.userData.noShadow = true;
        scene.add(pool);
      }
    }
  }

  buildTrees(scene) {
    const spots = [];
    for (let s = 20; s < this.length - 20; s += 46) {
      if (this.inWash(s) || this.inWash(s + 8) || (s > this.ramp0 - 30 && s < this.pit1 + 10)) continue;
      if (this.inMarket(s, 20) || this.kickers.some((k) => s > k.s0 - 20 && s < k.s1 + 30)) continue;
      // No trees on sharp corners: karts that cut the corner get hung up on them.
      const fa = this.frame(s - 18), fb = this.frame(s + 18);
      if (fa.tx * fb.tx + fa.tz * fb.tz < 0.88) continue;
      for (const sd of [-1, 1]) {
        const lat = sd * (this.wall - 3);
        const p = this.point(s, lat);
        if (Math.hypot(p.x - this.hallCenter.x, p.z - this.hallCenter.y) < 75) continue;
        if (this.inWater(p.x, p.z)) continue;
        const rb = this.course.riverBand;
        if (rb && p.x > rb[0] - 8 && p.x < rb[1] + 8) continue;
        spots.push(p);
        this.obstacles.push({ x: p.x, z: p.z, r: 0.5, kind: 'tree' });
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 3.2, 8);
    trunkGeo.translate(0, 1.6, 0);
    const leafGeo = new THREE.IcosahedronGeometry(2.3, 1);
    leafGeo.translate(0, 4.6, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, mat('#6b4a2a'), spots.length);
    const leaves = new THREE.InstancedMesh(leafGeo, mat('#ffffff'), spots.length);
    const greens = ['#4f9a3a', '#5aab45', '#3f8a35', '#6bb54f'];
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    spots.forEach((p, i) => {
      const sc = 0.85 + Math.random() * 0.35;
      m4.makeScale(sc, sc, sc).setPosition(p.x, 0, p.z);
      trunks.setMatrixAt(i, m4);
      leaves.setMatrixAt(i, m4);
      leaves.setColorAt(i, col.set(greens[i % greens.length]));
    });
    scene.add(trunks, leaves);
  }

  buildMedianCars(scene) {
    const colors = ['#d9452b', '#2b6cd1', '#f4f4f4', '#222222', '#1e8a4c', '#8a8a8a', '#f2c230', '#5a2b7a'];
    const [m0, m1] = this.course.medianCars;
    const s0 = this.nearest(m0[0], m0[1], -1).s;
    const s1 = this.nearest(m1[0], m1[1], -1).s;
    const avoid = [this.nearest(0, 140, -1).s, this.nearest(0, -230, -1).s];
    for (let s = s0; s < s1; s += 6.5) {
      if (avoid.some((a) => Math.abs(a - s) < 18)) continue;
      // Gaps between clusters so racers can cut across.
      if (Math.floor((s - s0) / 26) % 2 === 1) continue;
      const f = this.frame(s);
      const car = buildCar(colors[Math.floor(Math.random() * colors.length)]);
      car.position.set(f.x, 0, f.z);
      car.rotation.y = Math.atan2(f.tx, f.tz) + (Math.random() > 0.5 ? Math.PI : 0);
      scene.add(car);
      for (const k of [-1.3, 1.3]) this.obstacles.push({ x: f.x + f.tx * k, z: f.z + f.tz * k, r: 1.25, kind: 'car' });
    }
    const sg = sign('DOUBLE PARKING: CENTER LANE ONLY', 12, 1.4, { w: 1024, h: 120, bg: '#ffffff', fg: '#111', font: 'bold 54px system-ui, sans-serif', border: '#111' });
    const p = this.point(s0 - 10, -(this.wall - 1));
    sg.position.set(p.x, 4.5, p.z);
    sg.rotation.y = p.heading + Math.PI;
    scene.add(sg);
  }

  buildBuses(scene) {
    for (const [x, z, phase] of this.course.buses) {
      const s = this.nearest(x, z, -1).s;
      const bus = buildBus();
      bus.userData.dynamic = true;
      scene.add(bus);
      const ob1 = { x: 0, z: 0, r: 1.8, heavy: true, kind: 'bus' };
      const ob2 = { x: 0, z: 0, r: 1.8, heavy: true, kind: 'bus' };
      const ob3 = { x: 0, z: 0, r: 1.8, heavy: true, kind: 'bus' };
      this.obstacles.push(ob1, ob2, ob3);
      this.buses.push({ bus, s, phase, obs: [ob1, ob2, ob3] });
    }
    this.animated.push((dt, t) => {
      for (const b of this.buses) {
        // Pulls out from the curb into the lane, then back.
        const cyc = (Math.sin((t + b.phase) * 0.45) + 1) / 2;
        const lat = 4 + cyc * 4.8;
        b.lat = lat;
        const f = this.frame(b.s);
        const x = f.x + f.nx * lat;
        const z = f.z + f.nz * lat;
        b.bus.position.set(x, 0, z);
        b.bus.rotation.y = Math.atan2(f.tx, f.tz) - Math.cos((t + b.phase) * 0.45) * 0.08;
        b.obs.forEach((o, k) => {
          const off = (k - 1) * 4;
          o.x = x + f.tx * off;
          o.z = z + f.tz * off;
        });
      }
    });
  }

  buildHydrant(scene) {
    const p = this.point(this.nearest(this.course.hydrant[0], this.course.hydrant[1], -1).s, -(this.roadHalf + 2));
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.1, 8), mat('#d9452b'));
    h.position.set(p.x, 0.6, p.z);
    scene.add(h);
    const count = 220;
    const arr = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const reset = (i) => {
      arr[i * 3] = p.x; arr[i * 3 + 1] = 1.2; arr[i * 3 + 2] = p.z;
      vel[i * 3] = (Math.random() - 0.5) * 3; vel[i * 3 + 1] = 9 + Math.random() * 4; vel[i * 3 + 2] = (Math.random() - 0.5) * 3;
    };
    for (let i = 0; i < count; i++) { reset(i); arr[i * 3 + 1] = Math.random() * 8; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#bfe6ff', size: 0.35, map: dotTexture(), transparent: true, opacity: 0.8, depthWrite: false })));
    this.animated.push((dt) => {
      for (let i = 0; i < count; i++) {
        vel[i * 3 + 1] -= 18 * dt;
        arr[i * 3] += vel[i * 3] * dt;
        arr[i * 3 + 1] += vel[i * 3 + 1] * dt;
        arr[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (arr[i * 3 + 1] < 0) reset(i);
      }
      g.attributes.position.needsUpdate = true;
    });
  }

  // ---------- Italian Market ----------
  buildMarket(scene) {
    const m0 = this.course.market[0];
    const m1 = Math.min(this.course.market[1], this.length - 12);
    const stripe = (a, b) => {
      const t = canvasTexture(64, 16, (g, w, h) => {
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect((i * w) / 8, 0, w / 8, h); }
      });
      return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
    };
    const awnings = [stripe('#1e8a4c', '#f4f4f4'), stripe('#d9452b', '#f4f4f4'), stripe('#2b6cd1', '#f4f4f4'), stripe('#f2c230', '#d9452b')];
    const produce = ['#d9452b', '#f2c230', '#5aab45', '#7a2bd1', '#ff8a1a', '#3f8a35', '#b5162b'];
    const wood = mat('#9a6a3a');
    const pole = mat('#3a3a3a');
    const shopNames = this.course.shopNames || ['PRODUCE', 'CHEESE', 'FISH', 'SPICES', 'PASTA', 'BUTCHER', 'BAKERY', 'COFFEE', 'OLIVES', 'CANNOLI'];
    let n = 0;
    const kick = (s) => this.kickers.some((k) => s > k.s0 - 26 && s < k.s1 + 14);
    for (let s = m0; s < m1; s += 9) {
      if (kick(s)) continue;
      const f = this.frame(s);
      const yaw = Math.atan2(f.tx, f.tz);
      for (const sd of [-1, 1]) {
        n++;
        const g = new THREE.Group();
        const lat = sd * (this.roadHalf + 3.4);
        g.position.set(f.x + f.nx * lat, 0, f.z + f.nz * lat);
        g.rotation.y = yaw + (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
        // Local frame: +z points at the road.
        const table = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 2.4), wood);
        table.position.y = 0.6;
        g.add(table);
        for (let i = 0; i < 6; i++) {
          const heap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.9), mat(produce[(n + i) % produce.length]));
          heap.position.set(-2.5 + i, 1.28, (i % 2) * 0.8 - 0.4);
          heap.rotation.y = 0.3 * (i % 3);
          g.add(heap);
        }
        // Striped awning reaching out over the curb
        const aw = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 4.6), awnings[n % awnings.length]);
        aw.position.set(0, 3.6, 0.6);
        aw.rotation.x = -Math.PI / 2 + 0.35;
        g.add(aw);
        for (const px of [-3.1, 3.1]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 6), pole);
          p.position.set(px, 1.7, 2.2);
          g.add(p);
        }
        if (n % 3 === 0) {
          const sg = sign(shopNames[(n / 3) % shopNames.length | 0], 6, 1.2, { w: 512, h: 100, bg: '#f4ecd8', fg: '#7a1f2b', font: 'bold 64px Georgia, serif', border: '#7a1f2b' });
          sg.position.set(0, 6.2, -this.wall + this.roadHalf - 5.5);
          g.add(sg);
        }
        scene.add(g);
        // The stall blocks the sidewalk.
        for (const off of [-2, 0, 2]) {
          const q = this.point(s + off, lat);
          this.obstacles.push({ x: q.x, z: q.z, r: 1.3, kind: 'stall' });
        }
      }
      // Strings of lights across the street
      if (Math.round((s - m0) / 9) % 5 === 0) this.lightString(scene, s);
    }
    // Market gateway banner
    const f = this.frame(m0 - 6);
    const arch = new THREE.Group();
    arch.add(box(0.8, 9, 0.8, '#3a3a3a', -this.wall + 1, 4.5, 0));
    arch.add(box(0.8, 9, 0.8, '#3a3a3a', this.wall - 1, 4.5, 0));
    const banner = sign(this.course.marketBanner || '9TH STREET ITALIAN MARKET', 2 * this.wall - 3, 2.2, { w: 1024, h: 110, bg: '#1e8a4c', fg: '#ffffff', font: 'bold 60px Georgia, serif', border: '#d9452b' });
    banner.position.set(0, 8.2, 0);
    banner.rotation.y = Math.PI;
    arch.add(banner);
    arch.position.set(f.x, 0, f.z);
    arch.rotation.y = Math.atan2(f.tx, f.tz);
    scene.add(arch);
    // Crate jump dressing: crate stacks either side of the kicker
    for (const k of this.kickers) {
      for (const sd of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const q = this.point(k.s0 + i * 2, sd * (this.roadHalf + 1.2));
          const c = buildCrate(produce[(i + (sd > 0 ? 2 : 0)) % produce.length]);
          c.position.set(q.x, 0.45, q.z);
          c.rotation.y = q.heading + i * 0.2;
          scene.add(c);
          const c2 = buildCrate(produce[(i + 3) % produce.length]);
          c2.position.set(q.x, 1.35, q.z);
          c2.rotation.y = q.heading - i * 0.25;
          scene.add(c2);
        }
      }
    }
  }

  lightString(scene, s) {
    const f = this.frame(s);
    const bulbs = new THREE.Group();
    const colors = ['#ffd23f', '#ff6a6a', '#7fd6ff', '#7dff7d'];
    for (let i = 0; i <= 16; i++) {
      const a = i / 16;
      const lat = -this.wall + a * this.wall * 2;
      const y = 7.5 - Math.sin(a * Math.PI) * 1.6;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), mat(colors[i % 4], { emissive: colors[i % 4] }));
      b.position.set(f.x + f.nx * lat, y, f.z + f.nz * lat);
      bulbs.add(b);
    }
    scene.add(bulbs);
  }

  buildBarrels(scene) {
    const fireMat = new THREE.MeshBasicMaterial({ color: '#ff8a1a', transparent: true, opacity: 0.9 });
    const fires = [];
    for (const [x, z, lat] of this.course.barrels) {
      const s = this.nearest(x, z, -1).s;
      const p = this.point(s, lat);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 12), mat('#5a3a2a'));
      barrel.position.set(p.x, 0.7, p.z);
      scene.add(barrel);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.05, 6, 16), mat('#3a2a1a'));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(p.x, 1.0, p.z);
      scene.add(ring);
      const fire = new THREE.Group();
      fire.userData.dynamic = true;
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.35 - i * 0.08, 1.1 + i * 0.3, 7), i ? new THREE.MeshBasicMaterial({ color: i === 1 ? '#ffd23f' : '#ff4a1a', transparent: true, opacity: 0.85 }) : fireMat);
        c.position.set((i - 1) * 0.18, 1.8, (i % 2) * 0.15);
        c.userData.noShadow = true;
        fire.add(c);
      }
      fire.position.set(p.x, 0, p.z);
      scene.add(fire);
      fires.push(fire);
      this.obstacles.push({ x: p.x, z: p.z, r: 0.8, kind: 'barrel' });
      this.roadObs.push({ s, lat, r: 0.8 });
    }
    this.animated.push((dt, t) => {
      fires.forEach((f, i) => f.children.forEach((c, k) => {
        c.scale.y = 0.8 + Math.abs(Math.sin(t * (9 + k * 3) + i)) * 0.5;
        c.rotation.y += dt * (2 + k);
      }));
    });
  }

  // Ben Franklin Parkway: flags, the big fountain, the museum steps and the
  // museum on its hill, the river and the old Water Works.
  buildParkway(scene) {
    const c = this.course;
    // Rows of flags on both sides of the boulevard.
    const [fa, fb] = c.flags.map(([x, z]) => this.nearest(x, z, -1).s);
    const flagMats = [
      ['#d42a2a', '#ffffff', '#2b6cd1'], ['#1e8a4c', '#ffffff', '#f2c230'], ['#f2c230', '#2b6cd1', '#f2c230'],
      ['#7a1f2b', '#ffffff'], ['#2b6cd1', '#ffffff', '#2b6cd1'], ['#ff8a1a', '#ffffff', '#1e8a4c'],
      ['#111111', '#d42a2a', '#f2c230'], ['#5ec8e5', '#ffffff'], ['#d42a2a', '#f2c230'],
    ].map((cols, i) => {
      const tex = canvasTexture(96, 64, (g, w, h) => {
        cols.forEach((col, k) => {
          g.fillStyle = col;
          if (i % 2) g.fillRect(0, (k * h) / cols.length, w, h / cols.length + 1);
          else g.fillRect((k * w) / cols.length, 0, w / cols.length + 1, h);
        });
        if (i % 3 === 0) {
          g.fillStyle = cols[cols.length - 1] === '#ffffff' ? '#f2c230' : '#ffffff';
          g.beginPath();
          g.arc(w / 2, h / 2, 9, 0, Math.PI * 2);
          g.fill();
        }
      });
      return new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
    });
    const flagGeo = new THREE.PlaneGeometry(2.4, 1.6, 6, 1);
    flagGeo.translate(1.2, 0, 0);
    const poleMat = mat('#d8d8d0');
    const flags = [];
    let n = 0;
    for (let s = fa; s < fb; s += 15) {
      for (const sd of [-1, 1]) {
        const p = this.point(s, sd * (this.wall - 1.5));
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 9, 6), poleMat);
        pole.position.set(p.x, 4.5, p.z);
        scene.add(pole);
        const fl = new THREE.Mesh(flagGeo.clone(), flagMats[n++ % flagMats.length]);
        fl.position.set(p.x, 7.9, p.z);
        fl.userData.dynamic = true;
        fl.userData.phase = n * 0.7;
        scene.add(fl);
        flags.push(fl);
      }
    }
    this.animated.push((dt, t) => {
      for (const fl of flags) {
        fl.rotation.y = 0.9 + Math.sin(t * 2.1 + fl.userData.phase) * 0.35;
        const pos = fl.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          pos.setZ(i, Math.sin(t * 7 + x * 2 + fl.userData.phase) * 0.18 * (x / 2.4));
        }
        pos.needsUpdate = true;
      }
    });

    this.buildFountain(scene);
    this.buildSteps(scene);
    this.buildMuseum(scene);
    this.buildRiver(scene);
  }

  // The big fountain at the circle. Its outer jets arc over the road on a
  // timer, and a soaking spins you out.
  buildFountain(scene) {
    const [fx, fz] = this.course.fountain;
    const stone = mat('#e7e1d2');
    const water = new THREE.MeshLambertMaterial({ color: '#58b4e8', emissive: '#1d4a66', transparent: true, opacity: 0.85 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.4, 0.9, 32), stone);
    basin.position.set(fx, 0.45, fz);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.4, 0.2, 32), water);
    pool.position.set(fx, 0.85, fz);
    pool.userData.dynamic = true;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 2.4, 12), stone);
    plinth.position.set(fx, 1.6, fz);
    scene.add(basin, pool, plinth);
    // Three bronze figures lounging around the middle, nobody in particular.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fig = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.4, 4, 8), mat('#4f6b4a'));
      body.rotation.z = 1.1;
      fig.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat('#4f6b4a'));
      head.position.set(-0.9, 0.7, 0);
      fig.add(head);
      fig.position.set(fx + Math.cos(a) * 4.2, 1.5, fz + Math.sin(a) * 4.2);
      fig.rotation.y = -a;
      scene.add(fig);
    }
    const dropMat = new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.8 });
    const center = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 7, 8, 1, true), dropMat);
    center.position.set(fx, 6, fz);
    center.userData.dynamic = true;
    center.userData.noShadow = true;
    scene.add(center);
    // Jets that arc over the road.
    const near = this.nearest(fx, fz, -1);
    const side = Math.sign(near.lat) || 1;
    const drop = new THREE.SphereGeometry(0.32, 6, 5);
    const jets = [-14, 0, 14].map((off, i) => {
      const s = near.s + off;
      const land = this.point(s, side * 4.5);
      const from = { x: fx + (land.x - fx) * (8.5 / Math.hypot(land.x - fx, land.z - fz)), z: fz + (land.z - fz) * (8.5 / Math.hypot(land.x - fx, land.z - fz)) };
      const arc = new THREE.Group();
      arc.userData.dynamic = true;
      for (let k = 0; k <= 18; k++) {
        const d = new THREE.Mesh(drop, dropMat);
        d.userData.noShadow = true;
        arc.add(d);
      }
      arc.visible = false;
      scene.add(arc);
      const hz = { x: land.x, z: land.z, r: 3.2, kind: 'fountain', active: false, lat: side * 4.5, vlat: side };
      this.hazards.push(hz);
      return { arc, hz, from, land, phase: i * 1.7 };
    });
    this.animated.push((dt, t) => {
      center.scale.y = 0.9 + Math.sin(t * 5) * 0.12;
      for (const j of jets) {
        const u = (t + j.phase) % 6;
        const on = t > 3 && u < 2.2;
        j.arc.visible = on;
        // Spray reaches the road a moment after the jet starts.
        j.hz.active = on && u > 0.35;
        if (!on) continue;
        const reach = Math.min(1, u / 0.35);
        j.arc.children.forEach((d, k) => {
          const a = (k / 18) * reach;
          d.position.set(j.from.x + (j.land.x - j.from.x) * a, 1 + Math.sin(a * Math.PI) * 9 + (Math.random() - 0.5) * 0.3, j.from.z + (j.land.z - j.from.z) * a);
        });
      }
    });
    this.fountainSpot = { x: fx, z: fz };
  }

  // The museum steps: stone stairs right up the hill.
  buildSteps(scene) {
    const [s0, s1] = this.steps;
    const count = 40;
    const run = (s1 - s0) / count;
    const shades = [mat('#ddd5c4'), mat('#cfc6b3')];
    for (let k = 0; k < count; k++) {
      const sm = s0 + (k + 0.5) * run;
      const f = this.frame(sm);
      const top = this.hill(s0 + k * run) + 0.12;
      const tread = new THREE.Mesh(new THREE.BoxGeometry(this.roadHalf * 2, top + 0.4, run + 0.05), shades[k % 2]);
      tread.position.set(f.x, (top - 0.4) / 2, f.z);
      tread.rotation.y = Math.atan2(f.tx, f.tz);
      tread.userData.lifted = true;
      scene.add(tread);
    }
    // Stone side walls with urns on top.
    for (const sd of [-1, 1]) {
      for (let k = 0; k < count; k += 4) {
        const sm = s0 + (k + 2) * run;
        const f = this.frame(sm);
        const lat = sd * (this.roadHalf + 0.6);
        const h = this.hill(sm);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, h + 1.6, run * 4 + 0.1), mat('#c9bfa9'));
        wall.position.set(f.x + f.nx * lat, (h + 1.6) / 2 - 0.2, f.z + f.nz * lat);
        wall.rotation.y = Math.atan2(f.tx, f.tz);
        wall.userData.lifted = true;
        scene.add(wall);
      }
    }
  }

  buildMuseum(scene) {
    const [mx, mz] = this.course.museum;
    const bottom = this.frame(this.steps[0] - 60);
    const g = new THREE.Group();
    const buff = '#e2c48e';
    // Local frame: +z faces down the steps toward the Parkway.
    g.add(box(60, 18, 26, buff, 0, 9, 0));
    for (const sd of [-1, 1]) {
      g.add(box(22, 18, 44, buff, sd * 40, 9, 6));
      g.add(box(23, 1.2, 45, '#cdb07a', sd * 40, 18.6, 6));
      // Small temple fronts on the wings
      for (let i = 0; i < 4; i++) g.add(cyl(0.7, 12, '#efe3c6', sd * 40 - 6 + i * 4, 6, 29));
      g.add(box(18, 1.4, 2, '#cdb07a', sd * 40, 12.7, 29));
    }
    // Big columned portico and a blue-and-gold pediment.
    for (let i = 0; i < 8; i++) g.add(cyl(0.9, 15, '#efe3c6', -14 + i * 4, 7.5, 16));
    g.add(box(34, 1.6, 6, '#cdb07a', 0, 15.8, 15));
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 34, 3, 1), mat('#3f7fa6'));
    ped.rotation.z = Math.PI / 2;
    ped.rotation.x = Math.PI / 6;
    ped.scale.set(1, 1, 0.45);
    ped.position.set(0, 18.4, 15);
    g.add(ped);
    g.add(box(36, 0.6, 7, '#f2c230', 0, 16.7, 15));
    // Broad plaza in front.
    g.add(box(110, 0.3, 30, '#d8d0bf', 0, 0.15, 40));
    g.position.set(mx, 0, mz);
    g.rotation.y = Math.atan2(bottom.x - mx, bottom.z - mz);
    scene.add(g);
    this.obstacles.push({ x: mx, z: mz, r: 30, kind: 'museum' });
  }

  buildRiver(scene) {
    const c = this.course;
    const rx = c.river;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 1400), new THREE.MeshLambertMaterial({ color: '#3d7fa8', emissive: '#14324a' }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(rx - 300, 0.02, 0);
    water.userData.lifted = true;
    scene.add(water);
    // Railing along the bank
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1, 1400), mat('#2b2b2b'));
    rail.position.set(rx + 0.5, 0.5, 0);
    rail.userData.lifted = true;
    scene.add(rail);
    // The old Water Works: little white temples on the riverbank.
    const [wx, wz] = c.waterWorks;
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const big = i === 1;
      const w = big ? 14 : 8;
      g.add(box(w, 1.2, w * 0.7, '#e9e4d8', 0, 0.6, 0));
      g.add(box(w - 2, 5, w * 0.7 - 2, '#f4f1ea', 0, 3.7, -0.5));
      const cols = big ? 6 : 4;
      for (let k = 0; k < cols; k++) g.add(cyl(0.35, 4.6, '#ffffff', -w / 2 + 1 + (k * (w - 2)) / (cols - 1), 3.5, w * 0.35 - 0.6));
      g.add(box(w, 0.8, w * 0.7, '#e9e4d8', 0, 6.4, 0));
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.36, w * 0.36, w, 3, 1), mat('#c9c3b5'));
      roof.rotation.z = Math.PI / 2;
      roof.rotation.x = Math.PI / 6;
      roof.scale.set(1, 1, 0.4);
      roof.position.y = 7.6;
      g.add(roof);
      g.position.set(wx, 0, wz - 22 + i * 22);
      g.rotation.y = Math.PI / 2;
      scene.add(g);
    }
  }

  // Boathouse Row: the river, two humped bridges, and the boathouses with
  // their roofs traced in lights.
  buildBoathouseRow(scene) {
    const c = this.course;
    const [r0, r1] = c.riverBand;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(r1 - r0 + 20, 1600), new THREE.MeshLambertMaterial({ color: '#142a4a', emissive: '#0a1530' }));
    water.rotation.x = -Math.PI / 2;
    water.position.set((r0 + r1) / 2, 0.03, 0);
    water.userData.lifted = true;
    scene.add(water);
    // Bridges: arches and piers under the deck, stone parapets on top.
    const stone = mat('#8a8070');
    for (let s = 0; s < this.length; s += 6) {
      const f = this.frame(s);
      if (f.x < r0 - 6 || f.x > r1 + 6) continue;
      const h = this.hill(s);
      const yaw = Math.atan2(f.tx, f.tz);
      const deck = new THREE.Mesh(new THREE.BoxGeometry((this.wall + 2.5) * 2, 1.4, 6.3), stone);
      deck.position.set(f.x, h - 0.8, f.z);
      deck.rotation.y = yaw;
      deck.userData.lifted = true;
      scene.add(deck);
      for (const sd of [-1, 1]) {
        const lat = sd * (this.wall + 2.2);
        const par = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 6.3), mat('#a89c88'));
        par.position.set(f.x + f.nx * lat, h + 0.6, f.z + f.nz * lat);
        par.rotation.y = yaw;
        par.userData.lifted = true;
        scene.add(par);
      }
      if (Math.round(s / 6) % 4 === 0) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry((this.wall + 2) * 2, Math.max(0.5, h), 2.2), stone);
        pier.position.set(f.x, Math.max(0.5, h) / 2 - 1, f.z);
        pier.rotation.y = yaw;
        pier.userData.lifted = true;
        scene.add(pier);
      }
    }
    // The boathouses, on the bank between Kelly Drive and the water.
    const [z0, z1] = c.boathouses;
    const lightPos = [];
    const walls = ['#e8dcc4', '#d9c9a8', '#c9b48e', '#efe6d4', '#b99a7a'];
    const roofs = ['#5a3a2a', '#3f4a5a', '#6a2a2a', '#4a4a3a'];
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
    let z = z0;
    let n = 0;
    while (z < z1) {
      const len = 16 + ((n * 7) % 3) * 5;
      const dep = 13 + (n % 3) * 2;
      const h = 6 + (n % 4) * 1.4;
      const cz = z + len / 2;
      const s = this.nearest(0, cz, -1);
      const f = this.frame(s.s);
      const cx = f.x + this.wall + 3 + dep / 2;
      const g = new THREE.Group();
      g.add(box(dep, h, len, walls[n % walls.length], 0, h / 2, 0));
      // Gable roof along the length, with a little tower on some.
      const ridge = dep * 0.45;
      const tri = new THREE.Shape();
      tri.moveTo(-dep / 2 - 0.6, 0);
      tri.lineTo(dep / 2 + 0.6, 0);
      tri.lineTo(0, ridge);
      tri.closePath();
      const rg = new THREE.ExtrudeGeometry(tri, { depth: len + 0.6, bevelEnabled: false });
      rg.translate(0, 0, -(len + 0.6) / 2);
      const roof = new THREE.Mesh(rg, mat(roofs[n % roofs.length]));
      roof.position.y = h;
      g.add(roof);
      if (n % 3 === 1) {
        g.add(box(3, 4, 3, walls[(n + 2) % walls.length], 0, h + 4, len / 4));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3, 4), mat(roofs[n % roofs.length]));
        cap.position.set(0, h + 7.5, len / 4);
        cap.rotation.y = Math.PI / 4;
        g.add(cap);
        for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) lightPos.push(cx + a, h + 6, cz + len / 4 + b);
        lightPos.push(cx, h + 9, cz + len / 4);
      }
      // Warm windows
      for (let k = 0; k < len / 4 - 1; k++) {
        const wnd = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), new THREE.MeshBasicMaterial({ color: '#ffd88a' }));
        wnd.position.set(dep / 2 + 0.05, h * 0.55, -len / 2 + 3 + k * 4);
        wnd.rotation.y = Math.PI / 2;
        g.add(wnd);
      }
      g.position.set(cx, 0, cz);
      scene.add(g);
      // Lights tracing the roof edges and corners.
      const top = h + ridge;
      for (let k = 0; k <= len; k += 1.2) {
        for (const sd of [-1, 1]) lightPos.push(cx + sd * dep / 2, h + 0.1, z + k);
        lightPos.push(cx, top, z + k);
      }
      for (const zz of [z, z + len]) {
        for (let a = 0; a <= 1; a += 0.12) {
          for (const sd of [-1, 1]) lightPos.push(cx + sd * (dep / 2) * (1 - a), h + 0.1 + (top - h) * a, zz);
        }
        for (let y = 0.3; y < h; y += 1.2) for (const sd of [-1, 1]) lightPos.push(cx + sd * dep / 2, y, zz);
      }
      // Shimmering reflections on the water.
      for (let k = 0; k < 3; k++) {
        const refl = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 18), glowMat);
        refl.rotation.x = -Math.PI / 2;
        refl.position.set(r0 + 10 + k * 3, 0.06, cz - len / 3 + k * (len / 3));
        refl.rotation.z = Math.PI / 2;
        refl.userData.dynamic = true;
        refl.userData.noShadow = true;
        refl.userData.lifted = true;
        scene.add(refl);
      }
      this.obstacles.push({ x: cx, z: cz, r: Math.min(len, dep) / 2, kind: 'boathouse' });
      z += len + 4 + (n % 2) * 3;
      n++;
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lightPos, 3));
    const lights = new THREE.Points(lg, new THREE.PointsMaterial({ map: dotTexture(), color: '#fff1c4', size: 0.9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    lights.userData.dynamic = true;
    lights.userData.lifted = true;
    scene.add(lights);
    // Rowing crews out on the water.
    const boats = [0, 1, 2].map((i) => {
      const b = new THREE.Group();
      b.add(box(0.8, 0.3, 14, i === 1 ? '#d42a2a' : '#f4f1ea', 0, 0.2, 0));
      const oars = [];
      for (let k = 0; k < 4; k++) {
        b.add(box(0.5, 0.8, 0.5, '#2b6cd1', 0, 0.7, -4.5 + k * 3));
        for (const sd of [-1, 1]) {
          const oar = box(3.4, 0.08, 0.15, '#e0d0a0', sd * 1.9, 0.5, -4.5 + k * 3);
          oar.userData.sd = sd;
          b.add(oar);
          oars.push(oar);
        }
      }
      b.position.set(r0 + 25 + i * 22, 0, -200 + i * 170);
      b.userData.dynamic = true;
      b.userData.lifted = true;
      scene.add(b);
      return { b, oars, dir: i % 2 ? 1 : -1, speed: 4 + i };
    });
    this.animated.push((dt, t) => {
      for (const bt of boats) {
        bt.b.position.z += bt.dir * bt.speed * dt;
        if (Math.abs(bt.b.position.z) > 300) bt.dir *= -1;
        bt.b.rotation.y = bt.dir > 0 ? 0 : Math.PI;
        for (const o of bt.oars) o.rotation.y = Math.sin(t * 4) * 0.5 * o.userData.sd;
      }
    });
  }

  // Canada geese waddling across the road on a timer.
  buildGeese(scene) {
    const list = this.course.geese.map(([x, z], i) => {
      const s = this.nearest(x, z, -1).s;
      const flock = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const gs = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mat('#7a6a55'));
        body.scale.set(0.8, 0.7, 1.3);
        body.position.y = 0.55;
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.8, 6), mat('#1a1a1a'));
        neck.position.set(0, 1.1, 0.4);
        neck.rotation.x = -0.3;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat('#1a1a1a'));
        head.position.set(0, 1.5, 0.55);
        const chin = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), mat('#ffffff'));
        chin.position.set(0, 1.45, 0.62);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 5), mat('#2a2a2a'));
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 1.5, 0.75);
        gs.add(body, neck, head, chin, beak);
        gs.position.set((k % 2) * 1.1 - 0.5, 0, Math.floor(k / 2) * 1.3 - 0.6);
        flock.add(gs);
      }
      flock.userData.dynamic = true;
      flock.visible = false;
      scene.add(flock);
      const hz = { x: 0, z: 0, r: 2.2, kind: 'geese', active: false };
      this.hazards.push(hz);
      return { s, flock, hz, dir: i % 2 ? 1 : -1, phase: i * 3.1, period: 13 };
    });
    this.animated.push((dt, t) => {
      for (const g of list) {
        const u = (t + g.phase) % g.period;
        const cross = 6;
        const on = t > 5 && u < cross;
        g.flock.visible = on;
        g.hz.active = on;
        if (!on) continue;
        const a = u / cross;
        const lat = g.dir * (this.wall + 1) * (1 - 2 * a);
        const f = this.frame(g.s);
        g.hz.x = f.x + f.nx * lat;
        g.hz.z = f.z + f.nz * lat;
        g.hz.lat = lat;
        g.hz.vlat = -g.dir;
        g.flock.position.set(g.hz.x, this.hAt(g.hz.x, g.hz.z), g.hz.z);
        g.flock.rotation.y = Math.atan2(-g.dir * f.nx, -g.dir * f.nz);
        g.flock.children.forEach((gs, k) => { gs.rotation.z = Math.sin(t * 10 + k) * 0.12; });
      }
    });
  }

  // The bowl: curved concrete walls, metal coping, orange launch ramps on
  // the lips, a deck around the top, the island in the middle, and I-95
  // running overhead.
  buildBowl(scene) {
    const b = this.bank;
    const H = b.height;
    const wallTex = this.course.wallStyle ? arenaWallTexture(this.course.wallStyle) : canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#c9c4b8';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() > 0.5 ? '#d3cec2' : '#bdb8ac';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Paint splashes and stripes, skatepark style.
      const cols = ['#ff3fa4', '#3fd0ff', '#ffd23f', '#7a2bd1', '#1e8a4c', '#ff6a00'];
      for (let i = 0; i < 6; i++) {
        g.fillStyle = cols[i % cols.length];
        g.globalAlpha = 0.75;
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 30, 10 + Math.random() * 18, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#9a958a';
      g.fillRect(0, 0, w, 3);
    });
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    const wallMat = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide });
    const padTex = canvasTexture(64, 128, (g, w, h) => {
      g.fillStyle = '#ff6a00';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffe14d';
      for (let k = 0; k < 3; k++) {
        const y = 100 - k * 40;
        g.beginPath();
        g.moveTo(8, y); g.lineTo(32, y - 26); g.lineTo(56, y); g.lineTo(56, y + 12); g.lineTo(32, y - 14); g.lineTo(8, y + 12);
        g.fill();
      }
    });
    const padMat = new THREE.MeshBasicMaterial({ map: padTex, side: THREE.DoubleSide });
    const steps = 10;
    const strip = (side, l0, l1, s0, s1, material, lift = 0) => {
      const pos = [];
      const uv = [];
      const idx = [];
      let vi = 0;
      const ds = 2;
      for (let s = s0; s < s1 - 0.01; s += ds) {
        const sa = s;
        const sb = Math.min(s + ds, s1);
        const fa = this.frame(sa);
        const fb = this.frame(sb);
        for (let j = 0; j < steps; j++) {
          const la = l0 + ((l1 - l0) * j) / steps;
          const lb = l0 + ((l1 - l0) * (j + 1)) / steps;
          const pts = [[fa, la, sa], [fa, lb, sa], [fb, la, sb], [fb, lb, sb]];
          for (const [f, l, ss] of pts) {
            pos.push(f.x + f.nx * l * side, this.bankH(l) + lift, f.z + f.nz * l * side);
            uv.push((l - l0) / (l1 - l0), ss / 12);
          }
          idx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
          vi += 4;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, material);
      m.userData.lifted = true;
      scene.add(m);
    };
    for (const side of [-1, 1]) strip(side, this.roadHalf, this.wall, 0, this.length, wallMat);
    for (const p of this.launchPads) strip(p.side, this.wall - 3.2, this.wall - 0.2, p.s - 7, p.s + 7, padMat, 0.04);
    // Metal coping along both lips
    for (const side of [-1, 1]) {
      const pts = [];
      for (let s = 0; s < this.length; s += 4) {
        const f = this.frame(s);
        pts.push(new THREE.Vector3(f.x + f.nx * this.wall * side, H + 0.05, f.z + f.nz * this.wall * side));
      }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.18, 6, true), mat('#c0c4c8', { emissive: '#222222' }));
      tube.userData.lifted = true;
      scene.add(tube);
    }
    // "Join, or Die": the old segmented-snake cartoon, as the battle banner.
    {
      const tex = canvasTexture(1024, 256, (g, w, h) => {
        g.fillStyle = '#f2e6c9';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#3a2a1a';
        g.lineWidth = 8;
        g.strokeRect(6, 6, w - 12, h - 12);
        const labels = ['N.E.', 'N.Y.', 'N.J.', 'P.', 'M.', 'V.', 'N.C.', 'S.C.'];
        g.fillStyle = '#2a1a10';
        for (let i = 0; i < 8; i++) {
          const x = 70 + i * 92;
          const y = 150 + Math.sin(i * 1.1) * 26;
          g.beginPath();
          g.ellipse(x, y, 40, 16, Math.cos(i * 1.1) * 0.6, 0, Math.PI * 2);
          g.fill();
          g.font = 'bold 22px Georgia, serif';
          g.fillText(labels[i], x - 16, y + 46);
        }
        g.beginPath();
        g.moveTo(70 + 7 * 92 + 30, 135); g.lineTo(70 + 7 * 92 + 80, 118); g.lineTo(70 + 7 * 92 + 52, 158); g.fill();
        g.font = 'bold italic 64px Georgia, serif';
        g.textAlign = 'center';
        g.fillText('JOIN, or DIE.', w / 2, 74);
      });
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(32, 8), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      const bs = this.length * 0.25;
      const bp = this.point(bs, this.outerSign * (this.wall + 6));
      ban.position.set(bp.x, H + 8, bp.z);
      const bc = this.point(bs, 0);
      ban.lookAt(bc.x, H + 8, bc.z);
      ban.userData.lifted = true;
      scene.add(ban);
      for (const d of [-15.5, 15.5]) {
        const q = this.point(bs + d, this.outerSign * (this.wall + 6));
        const pole = box(0.35, 12, 0.35, '#3a2a1a', q.x, H + 6, q.z);
        pole.userData.lifted = true;
        scene.add(pole);
      }
    }
    if (this.course.scenery !== 'bowl') {
      // Any oval: a flat deck strip outside, the island filled in, and a drop
      // down from the deck's outer edge.
      const innerSide = -this.outerSign;
      const deckMat = this.course.floor ? new THREE.MeshLambertMaterial({ map: arenaFloorTexture(this.course.floor) }) : mat('#b5b0a4');
      strip(this.outerSign, this.wall, this.wall + 16, 0, this.length, deckMat, 0.01);
      const shape = new THREE.Shape();
      for (let s = 0; s < this.length; s += 3) {
        const p = this.point(s, innerSide * (this.wall - 0.2));
        if (s === 0) shape.moveTo(p.x, -p.z); else shape.lineTo(p.x, -p.z);
      }
      shape.closePath();
      const island = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.course.islandColor ? mat(this.course.islandColor) : deckMat);
      island.rotation.x = -Math.PI / 2;
      island.position.y = H;
      island.userData.lifted = true;
      scene.add(island);
      const drop = [];
      const dropUv = [];
      const yLow = (this.course.groundY ?? 0) - 0.1;
      for (let s = 0; s <= this.length; s += 3) {
        const p = this.point(s, this.outerSign * (this.wall + 16));
        drop.push(p.x, H, p.z, p.x, yLow, p.z);
        dropUv.push(s / 8, 0, s / 8, (H - yLow) / 8);
      }
      const idx = [];
      for (let i = 0; i < drop.length / 6 - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(drop, 3));
      dg.setAttribute('uv', new THREE.Float32BufferAttribute(dropUv, 2));
      dg.setIndex(idx);
      dg.computeVertexNormals();
      const dropMesh = new THREE.Mesh(dg, new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide }));
      dropMesh.userData.lifted = true;
      scene.add(dropMesh);
      if (this.course.scenery === 'rooftops') buildRooftops(this, scene);
      if (this.course.scenery === 'fdr') buildFDR(this, scene);
      if (this.course.scenery === 'harbor') buildHarbor(this, scene);
      return;
    }
    // Deck around the outside, the island top, and the outer drop.
    const R = Math.hypot(this.course.ctrl[0][0], this.course.ctrl[0][1]);
    const deckMat = mat('#b5b0a4');
    const deck = new THREE.Mesh(new THREE.RingGeometry(R + this.wall, R + this.wall + 16, 64), deckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = H;
    const island = new THREE.Mesh(new THREE.CircleGeometry(R - this.wall + 0.2, 48), deckMat);
    island.rotation.x = -Math.PI / 2;
    island.position.y = H;
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(R + this.wall + 16, R + this.wall + 16, H, 64, 1, true), mat('#9a958a', { side: THREE.DoubleSide }));
    outer.position.y = H / 2;
    for (const o of [deck, island, outer]) { o.userData.lifted = true; scene.add(o); }
    // Benches and a few planters on the island.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.2, 1.2, 12), mat('#8a8578'));
      pl.position.set(Math.cos(a) * 18, H + 0.6, Math.sin(a) * 18);
      const tree = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), mat('#5aab45'));
      tree.position.set(pl.position.x, H + 4, pl.position.z);
      for (const o of [pl, tree]) { o.userData.lifted = true; scene.add(o); }
    }
    // I-95 overhead: a long deck on big pillars, right over the bowl.
    const hw = new THREE.Group();
    hw.add(box(360, 2.2, 30, '#8a8a86', 0, 26, 0));
    hw.add(box(360, 1.2, 0.6, '#6a6a66', 0, 27.6, 15));
    hw.add(box(360, 1.2, 0.6, '#6a6a66', 0, 27.6, -15));
    for (const x of [-150, -110, -12, 12, 110, 150]) {
      for (const z of [-9, 9]) hw.add(box(3, 26, 3, '#9a9a94', x, 13, z));
    }
    for (const x of [-12, 12]) hw.add(box(3, 1, 24, '#9a9a94', x, 24.5, 0));
    const hwSign = sign('THE BOWL UNDER 95', 34, 4, { w: 1024, h: 128, bg: '#1e6b3a', fg: '#ffffff', font: 'bold 70px system-ui, sans-serif', border: '#ffffff' });
    hwSign.position.set(0, 21.5, 15.4);
    hw.add(hwSign);
    const hwSign2 = hwSign.clone();
    hwSign2.position.z = -15.4;
    hwSign2.rotation.y = Math.PI;
    hw.add(hwSign2);
    hw.rotation.y = 0.5;
    hw.userData.lifted = true;
    scene.add(hw);
  }

  // Clusters of traffic cones sitting in a lane.
  buildCones(scene) {
    const coneGeo = new THREE.ConeGeometry(0.35, 0.9, 8);
    const stripeGeo = new THREE.CylinderGeometry(0.2, 0.25, 0.14, 8);
    for (const [x, z, lat] of this.course.cones) {
      const s = this.nearest(x, z, -1).s;
      for (let i = 0; i < 4; i++) {
        const p = this.point(s + (i % 2) * 1.4 - 0.7, lat + (i < 2 ? -0.7 : 0.7));
        const cone = new THREE.Mesh(coneGeo, mat('#ff6a00'));
        cone.position.set(p.x, 0.45, p.z);
        const stripe = new THREE.Mesh(stripeGeo, mat('#ffffff'));
        stripe.position.set(p.x, 0.55, p.z);
        scene.add(cone, stripe);
      }
      const p = this.point(s, lat);
      this.obstacles.push({ x: p.x, z: p.z, r: 1.4, kind: 'cone' });
      this.roadObs.push({ s, lat, r: 1.4 });
    }
  }

  // Produce crates that tumble off the stalls and across the street on a
  // fixed schedule, so both phones in a two-player race see the same thing.
  buildCrates(scene) {
    const colors = ['#d9452b', '#f2c230', '#5aab45', '#ff8a1a'];
    const list = this.course.crates.map((s, i) => {
      const mesh = buildCrate(colors[i % colors.length]);
      mesh.userData.dynamic = true;
      mesh.visible = false;
      scene.add(mesh);
      const hz = { x: 0, z: 0, r: 1.3, kind: 'crate', active: false };
      this.hazards.push(hz);
      return { s, mesh, hz, dir: i % 2 ? 1 : -1, phase: i * 1.9, period: 7 + (i % 3) };
    });
    this.animated.push((dt, t) => {
      for (const c of list) {
        const u = (t + c.phase) % c.period;
        const cross = 2.6;
        const on = t > 4 && u < cross;
        c.mesh.visible = on;
        c.hz.active = on;
        if (!on) continue;
        const a = u / cross;
        const lat = c.dir * (this.wall - 1) * (1 - 2 * a);
        const f = this.frame(c.s);
        c.hz.x = f.x + f.nx * lat;
        c.hz.z = f.z + f.nz * lat;
        c.hz.lat = lat;
        c.hz.vlat = -c.dir;
        c.mesh.position.set(c.hz.x, this.hAt(c.hz.x, c.hz.z) + 0.55 + Math.abs(Math.sin(a * Math.PI * 4)) * 0.4, c.hz.z);
        c.mesh.rotation.y = Math.atan2(f.tx, f.tz);
        c.mesh.rotation.x = a * Math.PI * 4 * c.dir;
      }
    });
  }

  buildKickers(scene) {
    const tex = canvasTexture(256, 64, (g, w, h) => {
      g.fillStyle = '#c98a4b';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a86e36';
      for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, i * 6); g.lineTo(w, i * 6 + 3); g.stroke(); }
      g.fillStyle = '#ffd23f';
      for (let i = 0; i < 8; i++) {
        const x = 16 + i * 30;
        g.beginPath(); g.moveTo(x, 50); g.lineTo(x + 10, 14); g.lineTo(x + 20, 50); g.lineTo(x + 14, 50); g.lineTo(x + 10, 34); g.lineTo(x + 6, 50); g.fill();
      }
    });
    const topMat = new THREE.MeshLambertMaterial({ map: tex });
    const sideMat = mat('#7a4a22');
    const half = this.wall + 2;
    for (const k of this.kickers) {
      const pos = [];
      const uv = [];
      const idx = [];
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const ss = k.s0 + (KICK_LEN * i) / steps;
        const f = this.frame(ss);
        const y = (KICK_H * i) / steps + 0.04;
        pos.push(f.x - f.nx * half, y, f.z - f.nz * half, f.x + f.nx * half, y, f.z + f.nz * half);
        uv.push(0, i / steps, 1, i / steps);
        if (i < steps) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const top = new THREE.Mesh(geo, topMat);
      top.material.side = THREE.DoubleSide;
      scene.add(top);
      // Back wall and support legs
      const e = this.frame(k.s1);
      const back = box(2 * half, KICK_H, 0.3, sideMat);
      back.position.set(e.x, KICK_H / 2, e.z);
      back.rotation.y = Math.atan2(e.tx, e.tz);
      scene.add(back);
      for (const lat of [-half, half]) {
        const sidePos = [];
        for (let i = 0; i < 2; i++) {
          const f = this.frame(i ? k.s1 : k.s0);
          sidePos.push(f.x + f.nx * lat, 0, f.z + f.nz * lat);
        }
        const f1 = this.frame(k.s1);
        sidePos.push(f1.x + f1.nx * lat, KICK_H, f1.z + f1.nz * lat);
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
        sg.computeVertexNormals();
        const side = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: '#7a4a22', side: THREE.DoubleSide }));
        scene.add(side);
      }
      const sgn = sign('JUMP! PRESS DRIFT IN THE AIR', 12, 1.4, { w: 1024, h: 120, bg: '#ffd23f', fg: '#111', font: 'bold 56px system-ui, sans-serif', border: '#111' });
      const sp = this.point(k.s0 - 30, -(this.wall - 1));
      sgn.position.set(sp.x, 4.5, sp.z);
      sgn.rotation.y = sp.heading + Math.PI;
      scene.add(sgn);
    }
  }

  buildPads(scene) {
    const tex = canvasTexture(64, 128, (g, w, h) => {
      g.fillStyle = '#ff8a00';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffe14d';
      for (let k = 0; k < 3; k++) {
        const y = 100 - k * 40;
        g.beginPath();
        g.moveTo(8, y); g.lineTo(32, y - 26); g.lineTo(56, y); g.lineTo(56, y + 12); g.lineTo(32, y - 14); g.lineTo(8, y + 12);
        g.fill();
      }
    });
    const padMat = new THREE.MeshBasicMaterial({ map: tex });
    const pl = Math.round(this.roadHalf * 0.6);
    const pads = [
      ...(this.course.ramp ? [-pl, 0, pl].map((lat) => ({ s: this.ramp0 - 26, lat })) : []),
      ...this.kickers.flatMap((k) => [-pl, 0, pl].map((lat) => ({ s: k.s0 - 16, lat }))),
      ...(this.course.extraPads || []).map(([x, z, lat]) => ({ s: this.nearest(x, z, -1).s, lat })),
    ];
    for (const pd of pads) {
      const f = this.frame(pd.s);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 6), padMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.atan2(f.tx, f.tz) + Math.PI;
      m.position.set(f.x + f.nx * pd.lat, 0.06, f.z + f.nz * pd.lat);
      scene.add(m);
      this.boostPads.push({ s: pd.s, lat: pd.lat, halfW: 2.2, halfL: 3.2 });
    }
  }

  placePickups(scene) {
    const rows = this.course.pickupRows.map(([x, z]) => this.nearest(x, z, -1).s);
    for (const s of rows) {
      for (const lat of [-0.75, -0.25, 0.25, 0.75].map((f) => f * this.roadHalf)) {
        const p = this.point(s, lat);
        const m = buildBag();
        m.userData.dynamic = true;
        m.position.set(p.x, 0.5, p.z);
        scene.add(m);
        this.itemSlots.push({ x: p.x, z: p.z, y0: this.hAt(p.x, p.z), mesh: m, cooldown: 0 });
      }
    }
    const lines = this.course.coinLines;
    for (const [x, z, lat] of lines) {
      const s0 = this.nearest(x, z, -1).s;
      for (let k = 0; k < 5; k++) {
        const p = this.point(s0 + k * 7, lat);
        const m = buildToken();
        m.userData.dynamic = true;
        m.position.set(p.x, 1.0, p.z);
        scene.add(m);
        this.tokenSpots.push({ x: p.x, z: p.z, mesh: m, cooldown: 0 });
      }
    }
    this.animated.push((dt, t) => {
      for (const sl of this.itemSlots) {
        sl.mesh.rotation.y += dt * 1.5;
        sl.mesh.position.y = sl.y0 + 0.5 + Math.sin(t * 3 + sl.x) * 0.2;
        if (sl.cooldown > 0) {
          sl.cooldown -= dt;
          sl.mesh.visible = sl.cooldown <= 0;
        }
      }
      for (const tk of this.tokenSpots) {
        tk.mesh.rotation.y += dt * 3;
        if (tk.cooldown > 0) {
          tk.cooldown -= dt;
          tk.mesh.visible = tk.cooldown <= 0;
        }
      }
    });
  }

  update(dt, t) {
    for (const fn of this.animated) fn(dt, t);
  }
}

function concreteTexture() {
  const t = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#cfcabe';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = Math.random() > 0.5 ? '#d8d3c7' : '#c2bdb1';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = '#a9a498';
    g.lineWidth = 2;
    g.strokeRect(0, 0, w, h);
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.lineTo(w / 2, h);
    g.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function cyl(r, h, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), mat(color));
  m.position.set(x, y, z);
  return m;
}

export { textTexture };
