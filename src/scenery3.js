// Set pieces for the Soft Pretzel Cup: Schuylkill Crawl, Bridge to Jersey,
// Eastern State Spook and Penn's Landing Pier.
import * as THREE from 'three';
import { mat, box, canvasTexture, sign, buildCar } from './models.js';
import { wallRibbon, roofRibbon, makePerson, farFromRoad, buildCrossers, brickTexture } from './scenery2.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------- Shared ----------
export function buildWater(tr, scene) {
  const water = new THREE.MeshLambertMaterial({ color: '#3d7fa8', emissive: tr.night ? '#0a1a2a' : '#14324a' });
  for (const [x0, z0, x1, z1] of tr.course.water) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), water);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, 0.1, (z0 + z1) / 2);
    m.userData.lifted = true;
    m.userData.noShadow = true;
    scene.add(m);
  }
}

// Low concrete barriers along both edges of an expressway or bridge.
function jerseyBarriers(tr, scene, skip = () => false) {
  for (const sd of [-1, 1]) {
    const lat = sd * (tr.wall - 0.4);
    scene.add(wallRibbon(tr, lat, 0, 1.1, mat('#c9c6bd', { side: THREE.DoubleSide }), skip));
    scene.add(wallRibbon(tr, lat + sd * 0.5, 0, 1.1, mat('#b5b2a9', { side: THREE.DoubleSide }), skip));
  }
}

export function skyline(scene, cx, cz, n = 14, spread = 120) {
  for (let i = 0; i < n; i++) {
    const h = rnd(40, 140);
    const w = rnd(14, 26);
    const tex = canvasTexture(64, 128, (g, W, H) => {
      g.fillStyle = pick(['#5a6a7a', '#6a7a8a', '#4a5a6a', '#8a8a7a', '#3a4a5a']);
      g.fillRect(0, 0, W, H);
      for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) { g.fillStyle = Math.random() < 0.35 ? '#ffe9a8' : '#2a3a4a'; g.fillRect(x, y, 5, 5); }
    });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshLambertMaterial({ map: tex }));
    b.position.set(cx + rnd(-spread, spread), h / 2, cz + rnd(-spread * 0.4, spread * 0.4));
    b.userData.lifted = true;
    scene.add(b);
  }
}

function overheadSign(tr, scene, s, text, bg = '#1e6a3a') {
  const f = tr.frame(s);
  const g = new THREE.Group();
  g.add(box(0.5, 8, 0.5, '#7a7a7a', -tr.wall + 0.5, 4, 0), box(0.5, 8, 0.5, '#7a7a7a', tr.wall - 0.5, 4, 0));
  g.add(box(2 * tr.wall, 0.4, 0.4, '#7a7a7a', 0, 7.6, 0));
  const sg = sign(text, Math.min(16, 2 * tr.wall - 4), 2.6, { w: 1024, h: 170, bg, fg: '#ffffff', font: 'bold 80px system-ui, sans-serif', border: '#ffffff' });
  sg.position.set(0, 6.4, 0);
  sg.rotation.y = Math.PI;
  g.add(sg);
  g.position.set(f.x, tr.hill(s), f.z);
  g.rotation.y = Math.atan2(f.tx, f.tz);
  g.userData.lifted = true;
  scene.add(g);
}

// Cars and trucks that crawl along the road in their lanes. Positions come
// from the race clock, so both phones in a two-player race agree.
function buildTraffic(tr, scene, n) {
  const lanes = [-0.7, -0.25, 0.25, 0.7].map((u) => u * tr.roadHalf);
  const list = [];
  for (let i = 0; i < n; i++) {
    const truck = i % 5 === 4;
    const g = truck ? buildTruck() : buildCar(pick(['#d9452b', '#2b6cd1', '#f2c230', '#e8e8e8', '#3a3a3a', '#1e8a4c', '#7a2bd1', '#a8a8a8']));
    g.userData.dynamic = true;
    scene.add(g);
    const lat = lanes[i % lanes.length];
    const hz = { x: 0, z: 0, r: truck ? 3 : 2.3, kind: 'traffic', active: true };
    tr.hazards.push(hz);
    const ob = { s: 0, lat, r: truck ? 3 : 2.3 };
    tr.roadObs.push(ob);
    list.push({ g, s0: (i / n) * tr.length + rnd(-20, 20), v: rnd(8, 14), lat, hz, ob, brake: rnd(0, 6) });
  }
  tr.animated.push((dt, t) => {
    for (const c of list) {
      // Stop-and-go: everybody crawls, then brakes for no reason.
      const crawl = c.v * (t + 4 * Math.sin((t + c.brake) * 0.4));
      const s = (((c.s0 + crawl) % tr.length) + tr.length) % tr.length;
      const p = tr.point(s, c.lat);
      c.g.position.set(p.x, tr.hill(s), p.z);
      c.g.rotation.y = p.heading;
      c.hz.x = p.x;
      c.hz.z = p.z;
      c.ob.s = s;
    }
  });
}

function buildTruck() {
  const g = new THREE.Group();
  g.add(box(2.4, 2.6, 6, '#e8e4d8', 0, 1.9, -1));
  g.add(box(2.3, 1.8, 2, pick(['#d9452b', '#2b6cd1', '#1e8a4c']), 0, 1.4, 3));
  g.add(box(2.1, 0.7, 0.1, '#2a3a4a', 0, 1.9, 4.02));
  for (const [x, z] of [[-1.1, 3], [1.1, 3], [-1.1, -2.5], [1.1, -2.5]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10), mat('#1a1a1a'));
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.5, z);
    g.add(w);
  }
  return g;
}

// ---------- Schuylkill Crawl ----------
export function buildSchuylkill(tr, scene) {
  const c = tr.course;
  jerseyBarriers(tr, scene);
  buildTraffic(tr, scene, c.traffic || 12);
  overheadSign(tr, scene, 40, 'I-76  SCHUYLKILL EXPY');
  overheadSign(tr, scene, tr.length * 0.55, 'CENTER CITY  ·  NEXT EXIT');
  for (const [x, z] of c.mergeSigns || []) {
    const s = tr.nearest(x, z, -1).s;
    const p = tr.point(s, tr.wall + 1.5);
    const sg = sign('MERGE ▶', 3.4, 1.4, { w: 384, h: 160, bg: '#f2c230', fg: '#111', font: 'bold 80px system-ui, sans-serif', border: '#111' });
    sg.position.set(p.x, 2.8, p.z);
    sg.rotation.y = p.heading + Math.PI;
    scene.add(sg, box(0.12, 2.2, 0.12, '#2b2b2b', p.x, 1.1, p.z));
    for (let i = 0; i < 6; i++) {
      const q = tr.point(s + 10 + i * 6, tr.roadHalf - 1 - i * 0.6);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 8), mat('#ff6a00'));
      cone.position.set(q.x, 0.45, q.z);
      scene.add(cone);
    }
  }
  // Rocky hillside on the land side, the river on the other.
  const rocks = [];
  for (let s = 0; s < tr.length; s += 14) {
    const f = tr.frame(s);
    for (const sd of [-1, 1]) {
      const p = { x: f.x + f.nx * sd * (tr.wall + rnd(6, 20)), z: f.z + f.nz * sd * (tr.wall + rnd(6, 20)) };
      if (tr.inWater(p.x, p.z) || !farFromRoad(tr, p.x, p.z, tr.wall + 3)) continue;
      rocks.push(p);
    }
  }
  const rg = new THREE.IcosahedronGeometry(3, 0);
  const rm = new THREE.InstancedMesh(rg, mat('#8a7a6a'), rocks.length);
  const m4 = new THREE.Matrix4();
  rocks.forEach((p, i) => {
    const sc = rnd(0.8, 2.2);
    m4.makeRotationY(rnd(0, 6)).scale(new THREE.Vector3(sc, sc * rnd(0.8, 1.6), sc)).setPosition(p.x, sc, p.z);
    rm.setMatrixAt(i, m4);
  });
  scene.add(rm);
  skyline(scene, 420, -120, 16, 140);
}

// ---------- Bridge to Jersey ----------
export function buildBridge(tr, scene) {
  const c = tr.course;
  const onSpan = (s) => tr.hill(s) > 1.5;
  jerseyBarriers(tr, scene);
  // Deck: blue steel sides and a dark underside wherever the road is up high.
  const blue = mat('#2b5aa8', { side: THREE.DoubleSide });
  for (const sd of [-1, 1]) scene.add(wallRibbon(tr, sd * (tr.wall + 0.2), -2.2, 0.2, blue, (s) => !onSpan(s)));
  scene.add(tr.ribbon(-tr.wall - 0.2, tr.wall + 0.2, -2.2, mat('#2a2f3a', { side: THREE.DoubleSide }), 14, false, (s) => !onSpan(s)));
  // Towers: legs outside each deck and between them, joined at the top.
  const zs = [16, -32, -58, -106];
  const deckH = 20;
  for (const tx of c.bridgeTowers) {
    for (const z of zs) {
      const leg = box(3.2, 62, 3.2, '#2b5aa8', tx, 31, z);
      leg.userData.lifted = true;
      scene.add(leg);
      tr.obstacles.push({ x: tx, z, r: 2 });
    }
    for (const y of [deckH + 10, 58, 61]) {
      const beam = box(2.4, 2.2, 125, '#2b5aa8', tx, y, -45);
      beam.userData.lifted = true;
      scene.add(beam);
    }
  }
  // Main cables, hanging between anchors and tower tops, with suspenders.
  const [t0, t1] = c.bridgeTowers;
  const cablePts = (z) => {
    const pts = [];
    const ax0 = t0 - 120;
    const ax1 = t1 + 120;
    for (let x = ax0; x <= ax1; x += 5) {
      let y;
      if (x < t0) y = deckH + 2 + ((x - ax0) / (t0 - ax0)) ** 1.3 * (60 - deckH - 2);
      else if (x > t1) y = deckH + 2 + ((ax1 - x) / (ax1 - t1)) ** 1.3 * (60 - deckH - 2);
      else { const u = (x - (t0 + t1) / 2) / ((t1 - t0) / 2); y = deckH + 5 + u * u * (60 - deckH - 5); }
      pts.push(new THREE.Vector3(x, y, z));
    }
    return pts;
  };
  const cableMat = mat('#2b5aa8');
  for (const z of zs) {
    const pts = cablePts(z);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.45, 6), cableMat);
    tube.userData.lifted = true;
    scene.add(tube);
    const n = pts.length;
    const sus = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 4), mat('#3a6ab8'), n);
    const m4 = new THREE.Matrix4();
    pts.forEach((p, i) => {
      const len = Math.max(0.1, p.y - deckH);
      m4.makeScale(1, len, 1).setPosition(p.x, deckH + len / 2, p.z);
      sus.setMatrixAt(i, m4);
    });
    sus.userData.lifted = true;
    scene.add(sus);
  }
  // The train between the decks.
  const railY = (x) => tr.hill(tr.nearest(x, 0, -1).s);
  for (let x = -60; x < 560; x += 12) {
    const b = box(12.2, 0.8, 5, '#5a5a5a', x + 6, railY(x + 6) - 0.4, c.train);
    b.userData.lifted = true;
    scene.add(b);
  }
  const train = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const car = new THREE.Group();
    car.add(box(15, 3.6, 3.2, '#c9ced6', 0, 2.2, 0));
    car.add(box(15.1, 0.5, 3.3, '#2b5aa8', 0, 1.2, 0));
    car.add(box(13, 0.9, 3.25, '#1a2a3a', 0, 2.8, 0));
    car.position.x = i * 16;
    train.add(car);
  }
  train.userData.dynamic = true;
  train.userData.lifted = true;
  scene.add(train);
  tr.trainMesh = train;
  tr.animated.push((dt, t) => {
    // Back and forth across the river.
    const period = 50;
    const u = (t % period) / period;
    const x = u < 0.5 ? -60 + u * 2 * 560 : 500 - (u - 0.5) * 2 * 560;
    train.position.set(x, railY(x + 24), c.train);
    tr.trainX = x + 24;
  });
  // City on both banks.
  skyline(scene, -260, -45, 18, 120);
  skyline(scene, 760, -45, 10, 100);
  const banner = sign('WELCOME TO NEW JERSEY', 14, 2, { w: 1024, h: 140, bg: '#1e3a5f', fg: '#ffffff', font: 'bold 72px system-ui, sans-serif' });
  const p = tr.point(tr.nearest(470, 0, -1).s, tr.wall + 3);
  banner.position.set(p.x, 5, p.z);
  banner.rotation.y = p.heading + Math.PI;
  scene.add(banner);
  overheadSign(tr, scene, tr.nearest(70, -90, -1).s, 'PHILADELPHIA  ·  KEEP RIGHT', '#1e6a3a');
}

// ---------- Eastern State Spook ----------
export function buildEasternState(tr, scene) {
  const c = tr.course;
  // Outer wall: tall stone with a crenellated top and corner towers.
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < tr.px.length; i++) {
    x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]);
    z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]);
  }
  x0 -= 40; x1 += 40; z0 -= 40; z1 += 40;
  const stone = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#8a8478';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -12 : 0; x < w; x += 24) {
      const v = 110 + Math.floor(Math.random() * 40);
      g.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
      g.fillRect(x + 1, y + 1, 22, 14);
    }
  });
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  const stoneMat = new THREE.MeshLambertMaterial({ map: stone });
  const H = 10;
  const walls = [
    [(x0 + x1) / 2, z0, x1 - x0, 0],
    [(x0 + x1) / 2, z1, x1 - x0, 0],
    [x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
    [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
  ];
  for (const [x, z, len, rot] of walls) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(len, H, 2.5), stoneMat);
    w.position.set(x, H / 2, z);
    w.rotation.y = rot;
    scene.add(w);
    for (let i = -len / 2; i < len / 2; i += 4) {
      const m = box(2, 1.2, 2.6, '#8a8478', 0, 0, 0);
      const ox = Math.cos(rot) * i;
      const oz = -Math.sin(rot) * i;
      m.position.set(x + ox, H + 0.6, z + oz);
      m.rotation.y = rot;
      scene.add(m);
    }
  }
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.5, 16, 10), stoneMat);
    t.position.set(x, 8, z);
    scene.add(t);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6, 6, 10), mat('#3a3440'));
    roof.position.set(x, 19, z);
    scene.add(roof);
  }
  // Gatehouse facade on the south wall: two towers and a big dark arch.
  {
    const gx = (x0 + x1) / 2 - 60;
    const g = new THREE.Group();
    g.add(box(40, 18, 6, '#7a7468', 0, 9, 0));
    for (const sx of [-16, 16]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(9, 26, 9), stoneMat);
      t.position.set(sx, 13, 0);
      g.add(t);
      for (let k = -1; k <= 1; k++) g.add(box(2.4, 1.6, 9.2, '#7a7468', sx + k * 3.2, 26.8, 0));
    }
    const arch = new THREE.Mesh(new THREE.CircleGeometry(6, 20, 0, Math.PI), mat('#14101a'));
    arch.position.set(0, 7, 3.05);
    g.add(arch, box(12, 7, 0.1, '#14101a', 0, 3.5, 3.05));
    const sg = sign('EASTERN STATE PENITENTIARY', 30, 2.2, { w: 1024, h: 80, bg: '#2a2630', fg: '#e8e0c8', font: 'bold 50px Georgia, serif' });
    sg.position.set(0, 15.5, 3.1);
    g.add(sg);
    g.position.set(gx, 0, z0 + 2);
    scene.add(g);
  }
  // The round hub where the cellblocks meet.
  if (c.hub) {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 12, 16), stoneMat);
    hub.position.set(c.hub[0], 6, c.hub[1]);
    scene.add(hub);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(17, 8, 16), mat('#3a3440'));
    cap.position.set(c.hub[0], 16, c.hub[1]);
    scene.add(cap);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd89a' }));
    lamp.position.set(c.hub[0], 21, c.hub[1]);
    scene.add(lamp);
    tr.obstacles.push({ x: c.hub[0], z: c.hub[1], r: 16, kind: 'wall' });
  }
  // Cellblocks: long vaulted corridors lined with cell doors.
  const cells = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#9a9488';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    g.fillStyle = '#4a3a2a';
    g.fillRect(40, 30, 48, 98);
    g.fillStyle = '#2a2018';
    g.fillRect(56, 46, 16, 10);
    g.strokeStyle = '#6a5a4a';
    g.lineWidth = 3;
    g.strokeRect(40, 30, 48, 98);
  });
  cells.wrapS = cells.wrapT = THREE.RepeatWrapping;
  const cellMat = new THREE.MeshLambertMaterial({ map: cells, side: THREE.DoubleSide });
  for (const [a, b, w] of tr.narrows) {
    const skip = (s) => !tr.inZone(s, a, b);
    for (const sd of [-1, 1]) scene.add(wallRibbon(tr, sd * (w + 0.1), 0, 5.5, cellMat, skip));
    scene.add(roofRibbon(tr, -w - 0.3, 0, 5.5, 8.5, mat('#6a665e'), skip));
    scene.add(roofRibbon(tr, w + 0.3, 0, 5.5, 8.5, mat('#6a665e'), skip));
    // Dim bulbs along the ceiling
    for (let s = a + 6; s < b; s += 14) {
      const p = tr.point(s, 0);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe0a0' }));
      bulb.position.set(p.x, 7.6, p.z);
      scene.add(bulb);
    }
    const f = tr.frame(a);
    const sg = sign(`CELLBLOCK ${['ONE', 'SEVEN', 'TWELVE'][tr.narrows.indexOf(tr.narrows.find((n) => n[0] === a))] || 'NINE'}`, 2 * w - 2, 1, { w: 768, h: 80, bg: '#2a2630', fg: '#e8e0c8', font: 'bold 50px Georgia, serif' });
    sg.position.set(f.x, 6.2, f.z);
    sg.rotation.y = Math.atan2(f.tx, f.tz) + Math.PI;
    scene.add(sg);
  }
  // Crumbled walls in the road.
  for (const [x, z, lat] of c.rubble || []) {
    const s = tr.nearest(x, z, -1).s;
    const p = tr.point(s, lat);
    for (let i = 0; i < 6; i++) {
      const r = box(rnd(0.6, 1.4), rnd(0.4, 1), rnd(0.6, 1.4), '#8a8478', p.x + rnd(-1.2, 1.2), rnd(0.2, 0.6), p.z + rnd(-1.2, 1.2));
      r.rotation.set(rnd(0, 1), rnd(0, 3), rnd(0, 1));
      scene.add(r);
    }
    tr.obstacles.push({ x: p.x, z: p.z, r: 1.6, kind: 'rubble' });
    tr.roadObs.push({ s, lat, r: 1.6 });
  }
  // Lanterns around the yard
  const lantern = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
  for (let s = 10; s < tr.length; s += 40) {
    if (tr.narrows.some(([a, b]) => tr.inZone(s, a - 6, b + 6))) continue;
    for (const sd of [-1, 1]) {
      const p = tr.point(s + (sd > 0 ? 20 : 0), sd * (tr.wall + 0.5));
      scene.add(box(0.2, 4, 0.2, '#2b2b2b', p.x, 2, p.z));
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), lantern);
      l.position.set(p.x, 4.2, p.z);
      scene.add(l);
    }
  }
  // Ghosts drifting across the road, flickering in and out.
  buildCrossers(tr, scene, c.ghosts || [], 'ghost', makeGhost, 9);
  tr.animated.push((dt, t) => {
    for (const g of ghostMeshes) {
      const flick = 0.35 + 0.35 * (Math.sin(t * 13 + g.userData.ph) > 0.2 ? 1 : 0.3) + 0.15 * Math.sin(t * 3 + g.userData.ph);
      g.userData.body.material.opacity = flick;
      g.position.y = 0.6 + Math.sin(t * 2 + g.userData.ph) * 0.4;
    }
  });
}

const ghostMeshes = [];
function makeGhost() {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color: '#eef4ff', emissive: '#6a7aa8', transparent: true, opacity: 0.7, depthWrite: false });
  const inner = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 2.6, 12, 1, true), m);
  body.position.y = 1.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), m);
  head.position.y = 2.8;
  const eyeM = mat('#14101a');
  const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), eyeM);
  e1.position.set(-0.3, 2.95, 0.8);
  const e2 = e1.clone();
  e2.position.x = 0.3;
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), eyeM);
  mouth.scale.set(1, 1.4, 0.5);
  mouth.position.set(0, 2.5, 0.85);
  inner.add(body, head, e1, e2, mouth);
  inner.userData.body = body;
  inner.userData.ph = Math.random() * 10;
  ghostMeshes.push(inner);
  g.add(inner);
  return g;
}

// ---------- Penn's Landing Pier ----------
export function buildPennsLanding(tr, scene) {
  const c = tr.course;
  // Tall ships moored in the river.
  for (const [x, z] of c.tallShips || []) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 42), mat('#2a1e18'));
    hull.position.y = 1.5;
    g.add(hull);
    g.add(box(9.2, 0.6, 42.2, '#e8d8a8', 0, 3.2, 0));
    const bow = new THREE.Mesh(new THREE.ConeGeometry(4.5, 9, 4), mat('#2a1e18'));
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 1, 0.9);
    bow.position.set(0, 1.5, 25);
    g.add(bow);
    g.add(box(0.2, 0.2, 12, '#6b4a2a', 0, 6, 31).rotateX(-0.4));
    const sail = new THREE.MeshLambertMaterial({ color: '#f4efe0', side: THREE.DoubleSide });
    for (const [mz, mh] of [[-12, 30], [2, 36], [15, 28]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, mh, 8), mat('#6b4a2a'));
      mast.position.set(0, 3 + mh / 2, mz);
      g.add(mast);
      for (let k = 0; k < 3; k++) {
        const y = 9 + k * (mh / 3.6);
        const w = 14 - k * 3;
        g.add(box(w, 0.25, 0.25, '#6b4a2a', 0, y + 4.6, mz));
        const sl = new THREE.Mesh(new THREE.PlaneGeometry(w - 1, 4.4), sail);
        sl.position.set(0, y + 2.3, mz + 0.4);
        sl.rotation.x = 0.08;
        g.add(sl);
      }
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), mat(pick(['#d9452b', '#1e3a5f', '#f2c230']), { side: THREE.DoubleSide }));
      flag.position.set(0, 3 + mh + 0.6, mz + 1);
      g.add(flag);
    }
    g.position.set(x, 0, z);
    g.rotation.y = 0.05;
    scene.add(g);
  }
  // The ice rink on the pier: shiny ice, white boards, skaters.
  if (tr.iceZones.length) {
    const [a, b] = tr.iceZones[0];
    const ice = new THREE.MeshLambertMaterial({ color: '#dff4ff', emissive: '#4a6a8a' });
    scene.add(tr.ribbon(-tr.roadHalf, tr.roadHalf, 0.05, ice, 14, false, (s) => !tr.inZone(s, a, b)));
    for (const sd of [-1, 1]) scene.add(wallRibbon(tr, sd * (tr.roadHalf + 2.5), 0, 1.1, mat('#ffffff', { side: THREE.DoubleSide }), (s) => !tr.inZone(s, a, b)));
    const f = tr.frame(a);
    const arch = new THREE.Group();
    arch.add(box(0.5, 7, 0.5, '#2b2b2b', -tr.wall + 1, 3.5, 0), box(0.5, 7, 0.5, '#2b2b2b', tr.wall - 1, 3.5, 0));
    const sg = sign('RIVERFRONT ICE RINK', 2 * tr.wall - 3, 1.8, { w: 1024, h: 110, bg: '#1e3a5f', fg: '#ffffff', font: 'bold 64px system-ui, sans-serif', border: '#bfe8ff' });
    sg.position.y = 6.4;
    sg.rotation.y = Math.PI;
    arch.add(sg);
    arch.position.set(f.x, 0, f.z);
    arch.rotation.y = Math.atan2(f.tx, f.tz);
    scene.add(arch);
    const skaters = [];
    for (let i = 0; i < 10; i++) {
      const p = makePerson(pick(['#d9452b', '#2b6cd1', '#ffffff', '#1e8a4c', '#ff8ad8']));
      p.userData.dynamic = true;
      scene.add(p);
      skaters.push({ p, s: a + ((b - a) * i) / 10, side: i % 2 ? 1 : -1, ph: i });
    }
    tr.animated.push((dt, t) => {
      for (const k of skaters) {
        const s = a + (((k.s - a + t * 4 * k.side) % (b - a)) + (b - a)) % (b - a);
        const q = tr.point(s, k.side * (tr.roadHalf + 1.3));
        k.p.position.set(q.x, 0.05, q.z);
        k.p.rotation.y = q.heading + (k.side > 0 ? 0 : Math.PI) + Math.sin(t * 3 + k.ph) * 0.3;
      }
    });
    // String lights over the rink
    for (let s = a + 8; s < b; s += 18) tr.lightString(scene, s);
  }
  // The Ben Franklin Bridge in the distance.
  if (c.farBridge) {
    const [bx, bz] = c.farBridge;
    const g = new THREE.Group();
    g.add(box(900, 3, 22, '#2b5aa8', 0, 40, 0));
    for (const tx of [-170, 170]) {
      for (const z of [-11, 11]) g.add(box(5, 110, 5, '#2b5aa8', tx, 55, z));
      g.add(box(5, 5, 27, '#2b5aa8', tx, 105, 0));
    }
    for (const z of [-11, 11]) {
      const pts = [];
      for (let x = -450; x <= 450; x += 15) {
        const ax = Math.abs(x);
        const y = ax > 170 ? 42 + ((450 - ax) / 280) * 63 : 45 + (x / 170) ** 2 * 60;
        pts.push(new THREE.Vector3(x, y, z));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 1, 5), mat('#2b5aa8')));
    }
    g.position.set(bx, 0, bz);
    g.userData.lifted = true;
    scene.add(g);
  }
  // Waterfront promenade railing and benches
  const rail = [];
  for (let s = 0; s < tr.length; s += 4) {
    const f = tr.frame(s);
    for (const sd of [-1, 1]) {
      const x = f.x + f.nx * sd * (tr.wall + 1.5);
      const z = f.z + f.nz * sd * (tr.wall + 1.5);
      if (tr.inWater(x + f.nx * sd * 3, z + f.nz * sd * 3)) rail.push([x, z]);
    }
  }
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 5), mat('#2b2b2b'), rail.length);
  const m4 = new THREE.Matrix4();
  rail.forEach(([x, z], i) => { m4.makeTranslation(x, 0.6, z); posts.setMatrixAt(i, m4); });
  scene.add(posts);
  void brickTexture;
}
