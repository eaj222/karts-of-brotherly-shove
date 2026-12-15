// Set pieces for the Water Ice Cup courses: Old City Cobbles, Wissahickon
// Gorge, Manayunk Wall and Reading Terminal Rush. Plus road surfaces and
// crowds that cross the road.
import * as THREE from 'three';
import { mat, box, canvasTexture, sign, buildBell, buildBetsy, flagTexture } from './models.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------- Road surfaces ----------
export function surfaceTexture(kind) {
  const t = canvasTexture(256, 256, (g, w, h) => {
    if (kind === 'cobble') {
      g.fillStyle = '#4b4540';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        for (let x = (y / 8) % 2 ? -5 : 0; x < w; x += 10) {
          const v = 95 + Math.floor(Math.random() * 45);
          g.fillStyle = `rgb(${v + 10},${v + 2},${v - 8})`;
          g.beginPath();
          g.ellipse(x + 5, y + 4, 4.3, 3.3, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.beginPath();
          g.ellipse(x + 4, y + 3, 2, 1.2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      // Faded gutters
      g.fillStyle = '#8a8070';
      g.fillRect(0, 0, 8, h);
      g.fillRect(w - 8, 0, 8, h);
    } else if (kind === 'dirt') {
      g.fillStyle = '#8a6a45';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = Math.random();
        g.fillStyle = v > 0.66 ? '#9a7a52' : v > 0.33 ? '#7a5c3a' : '#6e5235';
        g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
      // Tire ruts
      g.fillStyle = 'rgba(60,40,20,0.35)';
      g.fillRect(w * 0.28, 0, 14, h);
      g.fillRect(w * 0.66, 0, 14, h);
      g.fillStyle = '#5f7a3a';
      g.fillRect(0, 0, 10, h);
      g.fillRect(w - 10, 0, 10, h);
    } else {
      // Market hall floor tiles
      for (let y = 0; y < h; y += 16) {
        for (let x = 0; x < w; x += 16) {
          g.fillStyle = (x + y) / 16 % 2 ? '#d9ccb0' : '#a8604c';
          g.fillRect(x, y, 16, 16);
        }
      }
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
      g.fillStyle = '#f2c230';
      g.fillRect(4, 0, 6, h);
      g.fillRect(w - 10, 0, 6, h);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function brickTexture(base = '#8f3b2a', trim = '#f4f1ea', rows = 3, cols = 6) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      for (let x = (y / 8) % 2 ? -8 : 0; x < w; x += 16) {
        g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
        g.fillRect(x + 1, y + 1, 14, 6);
      }
    }
    const ww = w / cols;
    const hh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * ww + ww * 0.25;
        const y = r * hh + hh * 0.2;
        g.fillStyle = trim;
        g.fillRect(x - 3, y - 3, ww * 0.5 + 6, hh * 0.6 + 6);
        g.fillStyle = '#2c4560';
        g.fillRect(x, y, ww * 0.5, hh * 0.6);
        g.fillStyle = trim;
        g.fillRect(x + ww * 0.25 - 1, y, 2, hh * 0.6);
        g.fillRect(x, y + hh * 0.3 - 1, ww * 0.5, 2);
      }
    }
  });
}

// Place a group beside the road at a world spot, facing the road.
function faceRoad(tr, g, x, z) {
  const n = tr.nearest(x, z, -1);
  const f = tr.frame(n.s);
  const side = Math.sign(n.lat) || 1;
  g.position.set(x, 0, z);
  g.rotation.y = Math.atan2(-f.nx * side, -f.nz * side);
  return g;
}

// ---------- Old City Cobbles ----------
export function buildOldCity(tr, scene) {
  const c = tr.course;
  // Independence Hall: long brick hall with a white clock tower and steeple.
  {
    const g = new THREE.Group();
    const brick = new THREE.MeshLambertMaterial({ map: brickTexture('#9a4630', '#f4f1ea', 2, 9) });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(44, 12, 14), [mat('#9a4630'), mat('#9a4630'), mat('#5a5a5a'), mat('#5a5a5a'), brick, mat('#9a4630')]);
    hall.position.y = 6;
    g.add(hall);
    g.add(box(45, 0.8, 15, '#f4f1ea', 0, 12.3, 0));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 44, 3, 1), mat('#4a4a4a'));
    roof.rotation.z = Math.PI / 2;
    roof.scale.set(1, 0.45, 1);
    roof.position.y = 14;
    g.add(roof);
    // Tower stack
    g.add(box(9, 16, 9, '#9a4630', 0, 8, -2));
    g.add(box(9.6, 1, 9.6, '#f4f1ea', 0, 16.4, -2));
    g.add(box(7, 6, 7, '#f4f1ea', 0, 20, -2));
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), mat('#ffffff'));
    clock.position.set(0, 20.5, 1.55);
    g.add(clock);
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 6, 8), mat('#f4f1ea'));
    oct.position.set(0, 26, -2);
    g.add(oct);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.8, 7, 8), mat('#f4f1ea'));
    spire.position.set(0, 32.5, -2);
    g.add(spire);
    for (const x of [-15, -8, 8, 15]) g.add(box(2, 3.6, 0.3, '#5a3520', x, 1.8, 7.1));
    const sg = sign('INDEPENDENCE HALL', 14, 1.6, { w: 768, h: 90, bg: '#f4ecd8', fg: '#5a2a1a', font: 'bold 54px Georgia, serif' });
    sg.position.set(0, 4.6, 7.2);
    g.add(sg);
    faceRoad(tr, g, ...c.hallOfIndependence);
    scene.add(g);
    tr.obstacles.push({ x: c.hallOfIndependence[0], z: c.hallOfIndependence[1], r: 20, kind: 'wall' });
  }
  // Liberty Bell pavilion: a glass hall with the bell on show.
  {
    const g = new THREE.Group();
    g.add(box(18, 0.4, 10, '#d8d4c8', 0, 0.2, 0));
    const glass = new THREE.Mesh(new THREE.BoxGeometry(18, 6, 10), new THREE.MeshLambertMaterial({ color: '#a9d4ee', transparent: true, opacity: 0.35 }));
    glass.position.y = 3.4;
    glass.userData.noShadow = true;
    g.add(glass);
    g.add(box(18.4, 0.6, 10.4, '#6a6a6a', 0, 6.6, 0));
    const bell = buildBell();
    bell.scale.setScalar(1.5);
    bell.position.set(0, 0.4, 1);
    g.add(bell);
    const sg = sign('LIBERTY BELL', 7, 1.1, { w: 512, h: 80, bg: '#1e3a5f', fg: '#ffffff', font: 'bold 52px Georgia, serif' });
    sg.position.set(0, 7.5, 5.3);
    g.add(sg);
    faceRoad(tr, g, ...c.bellPavilion);
    scene.add(g);
  }
  // Betsy Ross's house: narrow, tall, flag out front, Betsy at the window.
  {
    const g = new THREE.Group();
    const brick = new THREE.MeshLambertMaterial({ map: brickTexture('#a8432f', '#f4f1ea', 3, 2) });
    const h = new THREE.Mesh(new THREE.BoxGeometry(6.5, 11, 8), [mat('#a8432f'), mat('#a8432f'), mat('#3a3a3a'), mat('#3a3a3a'), brick, mat('#a8432f')]);
    h.position.y = 5.5;
    g.add(h);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 6.5, 3, 1), mat('#3a3a3a'));
    roof.rotation.z = Math.PI / 2;
    roof.scale.set(1, 0.5, 1);
    roof.position.y = 12;
    g.add(roof);
    g.add(box(1.6, 2.8, 0.2, '#1e3a5f', -1.5, 1.4, 4.05));
    const betsy = buildBetsy();
    betsy.scale.setScalar(0.8);
    betsy.position.set(1.4, 3.2, 3.2);
    g.add(betsy);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), mat('#d9b44a'));
    pole.rotation.x = Math.PI / 3;
    pole.position.set(0, 7.8, 5);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
    flag.position.set(1.2, 8.4, 5.9);
    g.add(flag);
    const sg = sign("BETSY ROSS HOUSE", 5, 0.8, { w: 512, h: 80, bg: '#f4ecd8', fg: '#1e3a5f', font: 'bold 50px Georgia, serif' });
    sg.position.set(0, 3.6, 4.1);
    g.add(sg);
    faceRoad(tr, g, ...c.betsyHouse);
    scene.add(g);
  }
  // Colonial print shop with its wooden press out front.
  {
    const g = new THREE.Group();
    g.add(box(9, 7, 7, '#b5543a', 0, 3.5, 0));
    g.add(box(9.4, 0.5, 7.4, '#f4f1ea', 0, 7.2, 0));
    const press = new THREE.Group();
    press.add(box(0.3, 2.6, 0.3, '#6b4a2a', -0.9, 1.3, 0), box(0.3, 2.6, 0.3, '#6b4a2a', 0.9, 1.3, 0));
    press.add(box(2.1, 0.3, 0.6, '#6b4a2a', 0, 2.6, 0), box(1.6, 0.5, 1.2, '#4a3220', 0, 0.9, 0.2));
    press.add(box(0.1, 0.1, 1.4, '#3a3a3a', 0.4, 2.1, 0.5));
    press.position.set(2.5, 0, 4.6);
    g.add(press);
    const sg = sign('PRINT SHOP · EST. 1728', 7, 1, { w: 768, h: 100, bg: '#2b2b2b', fg: '#f2c230', font: 'bold 58px Georgia, serif' });
    sg.position.set(0, 5.6, 3.55);
    g.add(sg);
    faceRoad(tr, g, ...c.printShop);
    scene.add(g);
  }
  // Elfreth's Alley: brick planters that squeeze the street into a slalom.
  if (c.squeeze) {
    const s0 = tr.nearest(...c.squeeze[0], -1).s;
    const s1 = tr.nearest(...c.squeeze[1], -1).s;
    let side = 1;
    for (let s = s0; s < s1; s += 28) {
      const lat = side * (tr.roadHalf - 0.9);
      const p = tr.point(s, lat);
      const g = new THREE.Group();
      g.add(box(2.2, 0.9, 2.2, '#8f3b2a', 0, 0.45, 0));
      for (let i = 0; i < 5; i++) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), mat(pick(['#e8254a', '#ffd23f', '#ff8ad8', '#5aab45'])));
        fl.position.set(rnd(-0.8, 0.8), 1.1, rnd(-0.8, 0.8));
        g.add(fl);
      }
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.heading;
      scene.add(g);
      tr.obstacles.push({ x: p.x, z: p.z, r: 1.0, kind: 'planter' });
      tr.roadObs.push({ s, lat, r: 1.0 });
      side = -side;
    }
    const q = tr.frame(s0 - 8);
    const g = new THREE.Group();
    g.add(box(0.4, 6, 0.4, '#2b2b2b', -tr.wall + 1, 3, 0), box(0.4, 6, 0.4, '#2b2b2b', tr.wall - 1, 3, 0));
    const sg = sign("ELFRETH'S ALLEY", 2 * tr.wall - 3, 1.6, { w: 1024, h: 90, bg: '#1e3a5f', fg: '#ffffff', font: 'bold 60px Georgia, serif' });
    sg.position.y = 5.6;
    sg.rotation.y = Math.PI;
    g.add(sg);
    g.position.set(q.x, 0, q.z);
    g.rotation.y = Math.atan2(q.tx, q.tz);
    scene.add(g);
  }
  // Cobblestone warnings at the start of each rough patch.
  for (const [a] of tr.roughZones) {
    const p = tr.point(a - 6, tr.roadHalf + 1.5);
    const sg = sign('COBBLES! HOLD ON', 4, 1, { w: 512, h: 128, bg: '#f2c230', fg: '#111', font: 'bold 60px system-ui, sans-serif', border: '#111' });
    sg.position.set(p.x, 2.6, p.z);
    sg.rotation.y = p.heading + Math.PI;
    scene.add(sg, box(0.12, 2.2, 0.12, '#2b2b2b', p.x, 1.1, p.z));
  }
}

// ---------- Wissahickon Gorge ----------
export function buildWissahickon(tr, scene) {
  const c = tr.course;
  // Deep woods: more trees in rows back from the trail, plus pines.
  const spots = [];
  for (let s = 0; s < tr.length; s += 9) {
    for (const sd of [-1, 1]) {
      for (const lat of [tr.wall + 6, tr.wall + 14, tr.wall + 24, tr.wall + 36]) {
        const p = tr.point(s + rnd(-3, 3), sd * (lat + rnd(-2, 2)));
        if (farFromRoad(tr, p.x, p.z, tr.wall + 4)) spots.push(p);
      }
    }
  }
  const pineGeo = new THREE.ConeGeometry(2.4, 7, 7);
  pineGeo.translate(0, 5.5, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 2.5, 6);
  trunkGeo.translate(0, 1.25, 0);
  const pines = new THREE.InstancedMesh(pineGeo, mat('#ffffff'), spots.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat('#5a3a22'), spots.length);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  spots.forEach((p, i) => {
    const sc = rnd(0.8, 1.5);
    m4.makeScale(sc, sc * rnd(0.9, 1.3), sc).setPosition(p.x, 0, p.z);
    pines.setMatrixAt(i, m4);
    trunks.setMatrixAt(i, m4);
    pines.setColorAt(i, col.set(pick(['#2f6a35', '#3a7a3a', '#2a5a30', '#4a8a40', '#6a8a2a'])));
  });
  scene.add(pines, trunks);
  // Mossy boulders by the trail.
  const rockGeo = new THREE.IcosahedronGeometry(1.4, 0);
  const rocks = [];
  for (let s = 20; s < tr.length; s += 37) {
    const sd = Math.random() < 0.5 ? -1 : 1;
    rocks.push(tr.point(s, sd * rnd(tr.roadHalf + 2.5, tr.wall + 3)));
  }
  const rm = new THREE.InstancedMesh(rockGeo, mat('#8a8a80'), rocks.length);
  rocks.forEach((p, i) => {
    const sc = rnd(0.6, 1.4);
    m4.makeRotationY(rnd(0, 6)).scale(new THREE.Vector3(sc * 1.3, sc, sc)).setPosition(p.x, 0.3, p.z);
    rm.setMatrixAt(i, m4);
    rm.setColorAt(i, col.set(pick(['#8a8a80', '#7a8270', '#6a7a60'])));
  });
  scene.add(rm);
  // The creek, winding under the covered bridge and over the ford.
  const water = new THREE.MeshLambertMaterial({ color: '#4f9fc8', emissive: '#12384a', transparent: true, opacity: 0.9 });
  for (const at of [c.creekUnder, c.ford]) {
    if (!at) continue;
    const s = tr.nearest(at[0], at[1], -1).s;
    const f = tr.frame(s);
    const yaw = Math.atan2(f.tx, f.tz);
    const g = new THREE.Group();
    const under = at === c.creekUnder;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(240, under ? 14 : 10), water);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = under ? -0.6 : 0.06;
    g.add(strip);
    for (let i = 0; i < 16; i++) {
      const st = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(0.4, 0.9), 0), mat('#9a9a90'));
      st.position.set(rnd(-30, 30), 0.1, (Math.random() < 0.5 ? -1 : 1) * rnd(5, 8));
      g.add(st);
    }
    g.position.set(f.x, 0, f.z);
    g.rotation.y = yaw;
    scene.add(g);
    if (!under) {
      const p = tr.point(s - 14, tr.roadHalf + 1.5);
      const sg = sign('CREEK CROSSING', 4, 1, { w: 512, h: 128, bg: '#f2c230', fg: '#111', font: 'bold 60px system-ui, sans-serif', border: '#111' });
      sg.position.set(p.x, 2.6, p.z);
      sg.rotation.y = p.heading + Math.PI;
      scene.add(sg, box(0.12, 2.2, 0.12, '#2b2b2b', p.x, 1.1, p.z));
    }
  }
  // Red covered bridge.
  if (tr.narrows.length) {
    const [a, b, w] = tr.narrows[0];
    const planks = canvasTexture(64, 128, (g, W, H) => {
      g.fillStyle = '#9a2a1e';
      g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 8) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 1, H); }
    });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
    const pm = new THREE.MeshLambertMaterial({ map: planks, side: THREE.DoubleSide });
    const inBridge = (s) => !tr.inZone(s, a, b);
    for (const sd of [-1, 1]) {
      const wall = wallRibbon(tr, sd * (w + 0.1), 0, 5, pm, inBridge);
      scene.add(wall);
    }
    // Pitched roof: two slanted ribbons.
    scene.add(roofRibbon(tr, -w - 0.8, 0, 5, 7.2, mat('#3a3a3a'), inBridge));
    scene.add(roofRibbon(tr, w + 0.8, 0, 5, 7.2, mat('#3a3a3a'), inBridge));
    // Portal signs at each end
    for (const [s, flip] of [[a, Math.PI], [b, 0]]) {
      const f = tr.frame(s);
      const sg = sign('COVERED BRIDGE', 2 * w - 2, 1.2, { w: 768, h: 80, bg: '#f4ecd8', fg: '#7a1f2b', font: 'bold 50px Georgia, serif' });
      sg.position.set(f.x, 4.2, f.z);
      sg.rotation.y = Math.atan2(f.tx, f.tz) + flip;
      scene.add(sg);
    }
  }
  // Trail signs
  const q = tr.point(30, tr.roadHalf + 2);
  const sg = sign('FORBIDDEN DRIVE', 5, 1, { w: 640, h: 128, bg: '#5a3a22', fg: '#f4ecd8', font: 'bold 58px Georgia, serif' });
  sg.position.set(q.x, 2.6, q.z);
  sg.rotation.y = q.heading + Math.PI;
  scene.add(sg, box(0.2, 2.2, 0.2, '#5a3a22', q.x, 1.1, q.z));
}

export function farFromRoad(tr, x, z, r) {
  for (let i = 0; i < tr.px.length; i += 3) {
    if ((x - tr.px[i]) ** 2 + (z - tr.pz[i]) ** 2 < r * r) return false;
  }
  return true;
}

// A vertical wall that follows the road at a given lat.
export function wallRibbon(tr, lat, y0, y1, material, skip) {
  const pos = [];
  const uv = [];
  const idx = [];
  let vi = 0;
  const N = tr.px.length;
  for (let i = 0; i < N; i++) {
    const s0 = i * tr.seg;
    const s1 = (i + 1) * tr.seg;
    if (skip(s0) || skip(s1)) continue;
    const f0 = tr.frame(s0);
    const f1 = tr.frame(s1);
    const h0 = tr.hill(s0);
    const h1 = tr.hill(s1);
    const ax = f0.x + f0.nx * lat, az = f0.z + f0.nz * lat;
    const bx = f1.x + f1.nx * lat, bz = f1.z + f1.nz * lat;
    pos.push(ax, h0 + y0, az, ax, h0 + y1, az, bx, h1 + y0, bz, bx, h1 + y1, bz);
    uv.push(s0 / 6, 0, s0 / 6, 1, s1 / 6, 0, s1 / 6, 1);
    idx.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3);
    vi += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.userData.lifted = true;
  return m;
}

// One slope of a pitched roof: from (lat, yEdge) up to the ridge (0, yRidge).
export function roofRibbon(tr, lat, latRidge, yEdge, yRidge, material, skip) {
  const pos = [];
  const idx = [];
  let vi = 0;
  const N = tr.px.length;
  for (let i = 0; i < N; i++) {
    const s0 = i * tr.seg;
    const s1 = (i + 1) * tr.seg;
    if (skip(s0) || skip(s1)) continue;
    const f0 = tr.frame(s0);
    const f1 = tr.frame(s1);
    const h0 = tr.hill(s0);
    const h1 = tr.hill(s1);
    pos.push(
      f0.x + f0.nx * lat, h0 + yEdge, f0.z + f0.nz * lat,
      f0.x + f0.nx * latRidge, h0 + yRidge, f0.z + f0.nz * latRidge,
      f1.x + f1.nx * lat, h1 + yEdge, f1.z + f1.nz * lat,
      f1.x + f1.nx * latRidge, h1 + yRidge, f1.z + f1.nz * latRidge,
    );
    idx.push(vi, vi + 2, vi + 1, vi + 1, vi + 2, vi + 3);
    vi += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mt = material.clone();
  mt.side = THREE.DoubleSide;
  const m = new THREE.Mesh(geo, mt);
  m.userData.lifted = true;
  return m;
}

// ---------- Manayunk Wall ----------
export function buildManayunk(tr, scene) {
  const c = tr.course;
  // The canal and its towpath along Main Street.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(16, 1400), new THREE.MeshLambertMaterial({ color: '#3d6f88', emissive: '#10283a' }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(c.canal - 10, 0.03, 0);
  water.userData.lifted = true;
  scene.add(water);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 1400), mat('#a08a6a'));
  path.rotation.x = -Math.PI / 2;
  path.position.set(c.canal - 1, 0.04, 0);
  path.userData.lifted = true;
  scene.add(path);
  scene.add(Object.assign(box(0.3, 1, 1400, '#2b2b2b', c.canal - 2.2, 0.5, 0), { userData: { lifted: true } }));
  // Old mill buildings across the canal.
  for (let z = -380; z < 400; z += 60) {
    const g = new THREE.Group();
    const h = rnd(12, 20);
    const mill = new THREE.Mesh(new THREE.BoxGeometry(18, h, 40), new THREE.MeshLambertMaterial({ map: brickTexture('#8a4a32', '#d8cfc0', 4, 8) }));
    mill.position.y = h / 2;
    g.add(mill);
    if (Math.random() < 0.4) g.add(box(2, 10, 2, '#7a3a2a', 6, h + 5, 12));
    g.position.set(c.canal - 34, 0, z);
    g.userData.lifted = true;
    scene.add(g);
  }
  // THE WALL banner where the climb starts, and cheering fans up the hill.
  const s0 = tr.nearest(...c.wallSign, -1).s - 60;
  const f = tr.frame(s0);
  const arch = new THREE.Group();
  arch.add(box(0.8, 10, 0.8, '#2b2b2b', -tr.wall + 1, 5, 0), box(0.8, 10, 0.8, '#2b2b2b', tr.wall - 1, 5, 0));
  const banner = sign('THE WALL  ·  17% GRADE', 2 * tr.wall - 3, 2.2, { w: 1024, h: 110, bg: '#d9452b', fg: '#ffffff', font: 'bold 64px system-ui, sans-serif', border: '#ffffff' });
  banner.position.y = 8.8;
  banner.rotation.y = Math.PI;
  arch.add(banner);
  arch.position.set(f.x, tr.hill(s0), f.z);
  arch.rotation.y = Math.atan2(f.tx, f.tz);
  arch.userData.lifted = true;
  scene.add(arch);
  const fans = [];
  for (let s = s0 + 20; s < s0 + 240; s += 6) {
    for (const sd of [-1, 1]) {
      const p = tr.point(s, sd * (tr.roadHalf + rnd(1.2, 3.5)));
      const fan = makePerson();
      fan.position.set(p.x, tr.hill(s), p.z);
      fan.rotation.y = p.heading + (sd > 0 ? -Math.PI / 2 : Math.PI / 2);
      fan.userData.lifted = true;
      fan.userData.dynamic = true;
      scene.add(fan);
      fans.push(fan);
    }
  }
  tr.animated.push((dt, t) => {
    fans.forEach((fn, i) => {
      const arm = fn.children[3];
      if (arm) arm.rotation.z = 2.6 + Math.sin(t * 8 + i) * 0.5;
      fn.children[0].position.y = 0.9 + Math.abs(Math.sin(t * 6 + i * 1.3)) * 0.15;
    });
  });
  const ms = tr.point(40, -(tr.roadHalf + 2));
  const sg = sign('MAIN STREET', 4.4, 1, { w: 512, h: 120, bg: '#1e6a3a', fg: '#ffffff', font: 'bold 64px system-ui, sans-serif' });
  sg.position.set(ms.x, 3.4, ms.z);
  sg.rotation.y = ms.heading + Math.PI;
  scene.add(sg, box(0.15, 3, 0.15, '#2b2b2b', ms.x, 1.5, ms.z));
}

export function makePerson(shirt) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.1, 8), mat(shirt || pick(['#d9452b', '#2b6cd1', '#f2c230', '#1e8a4c', '#7a2bd1', '#ffffff', '#ff8a1a', '#111111'])));
  body.position.y = 0.9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mat(pick(['#f1c9a5', '#d9a47a', '#a8714a', '#6b4a32', '#e8b896'])));
  head.position.y = 1.72;
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.5, 8), mat(pick(['#2b3a5a', '#3a3a3a', '#5a4a3a'])));
  legs.position.y = 0.25;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 6), body.material);
  arm.position.set(0.38, 1.4, 0);
  arm.rotation.z = 2.6;
  g.add(body, head, legs, arm);
  return g;
}

// ---------- Reading Terminal Rush ----------
export function buildReading(tr, scene) {
  // Bounding box of the hall.
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < tr.px.length; i++) {
    x0 = Math.min(x0, tr.px[i]); x1 = Math.max(x1, tr.px[i]);
    z0 = Math.min(z0, tr.pz[i]); z1 = Math.max(z1, tr.pz[i]);
  }
  x0 -= 30; x1 += 30; z0 -= 30; z1 += 30;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const W = x1 - x0;
  const D = z1 - z0;
  const H = 16;
  // Ceiling with skylight strips and hanging lamps.
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('#3a2e26', { side: THREE.DoubleSide }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, H, cz);
  ceil.userData.lifted = true;
  ceil.userData.noShadow = true;
  scene.add(ceil);
  const sky = new THREE.MeshBasicMaterial({ color: '#fff4d8' });
  for (let x = x0 + 20; x < x1 - 10; x += 34) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(6, D - 20), sky);
    strip.rotation.x = Math.PI / 2;
    strip.position.set(x, H - 0.05, cz);
    strip.userData.lifted = true;
    strip.userData.noShadow = true;
    scene.add(strip);
  }
  // Steel trusses
  for (let z = z0 + 12; z < z1; z += 24) {
    const t = box(W, 0.6, 0.5, '#2a3a4a', cx, H - 1.2, z);
    t.userData.lifted = true;
    scene.add(t);
  }
  // Outer walls
  const wallMat = new THREE.MeshLambertMaterial({ map: brickTexture('#7a3a2a', '#d8cfc0', 2, 10), side: THREE.BackSide });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wallMat);
  shell.position.set(cx, H / 2, cz);
  shell.userData.lifted = true;
  shell.userData.noShadow = true;
  scene.add(shell);
  // Cast-iron columns in the open areas between the aisles.
  for (let x = x0 + 16; x < x1; x += 22) {
    for (let z = z0 + 16; z < z1; z += 22) {
      if (!farFromRoad(tr, x, z, tr.wall + 2)) continue;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, H, 8), mat('#2a3a4a'));
      col.position.set(x, H / 2, z);
      scene.add(col);
      // Seating counters and tables around some columns.
      if (Math.random() < 0.5) {
        const tbl = box(3, 1, 3, '#7a5a3a', x + 3, 0.5, z);
        scene.add(tbl);
      }
    }
  }
  // Hanging lamps over the track.
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffd89a' });
  for (let s = 10; s < tr.length; s += 24) {
    const p = tr.point(s, 0);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.8, 10, 1, true), mat('#1e5a3a', { side: THREE.DoubleSide }));
    shade.position.set(p.x, 8.4, p.z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), lampMat);
    bulb.position.set(p.x, 8.1, p.z);
    const cord = box(0.05, H - 8.8, 0.05, '#111', p.x, 8.8 + (H - 8.8) / 2, p.z);
    scene.add(shade, bulb, cord);
  }
  // Big welcome sign over the start.
  const f = tr.frame(tr.length - 30);
  const sg = sign('READING TERMINAL MARKET', 2 * tr.wall + 4, 2.4, { w: 1024, h: 110, bg: '#7a1f2b', fg: '#f2c230', font: 'bold 60px Georgia, serif', border: '#f2c230' });
  sg.position.set(f.x, 11, f.z);
  sg.rotation.y = Math.atan2(f.tx, f.tz) + Math.PI;
  scene.add(sg);
  // Neon signs above some counters.
  const neon = ['PRETZELS', 'HOAGIES', 'PIE', 'DONUTS', 'SCRAPPLE', 'WATER ICE'];
  let n = 0;
  for (let s = 40; s < tr.length - 40; s += 95) {
    const sd = n % 2 ? 1 : -1;
    const p = tr.point(s, sd * (tr.wall + 1));
    const ns = sign(neon[n % neon.length], 5, 1.2, { w: 512, h: 120, bg: '#14101a', fg: pick(['#ff3fa4', '#3fd0ff', '#ffd23f', '#7dff7d']), font: 'bold 70px system-ui, sans-serif' });
    ns.position.set(p.x, 7, p.z);
    ns.rotation.y = p.heading + (sd > 0 ? -Math.PI / 2 : Math.PI / 2);
    scene.add(ns);
    n++;
  }
}

// ---------- Things that cross the road on a timer ----------
export function makeCrowd() {
  const g = new THREE.Group();
  for (let k = 0; k < 5; k++) {
    const p = makePerson();
    p.position.set((k % 3) * 1.1 - 1.1, 0, Math.floor(k / 3) * 1.2 - 0.6);
    // A lunch tray for some of them
    if (k % 2) p.add(box(0.7, 0.06, 0.45, '#c9a06a', 0, 1.3, 0.4));
    g.add(p);
  }
  return g;
}

export function buildCrossers(tr, scene, spots, kind, make, period = 12) {
  const list = spots.map(([x, z], i) => {
    const s = tr.nearest(x, z, -1).s;
    const g = make();
    g.userData.dynamic = true;
    g.visible = false;
    scene.add(g);
    const hz = { x: 0, z: 0, r: 2.4, kind, active: false };
    tr.hazards.push(hz);
    return { s, g, hz, dir: i % 2 ? 1 : -1, phase: i * 3.7, period };
  });
  tr.animated.push((dt, t) => {
    for (const c of list) {
      const u = (t + c.phase) % c.period;
      const cross = 5.5;
      const on = t > 5 && u < cross;
      c.g.visible = on;
      c.hz.active = on;
      if (!on) continue;
      const a = u / cross;
      const lat = c.dir * (tr.wall + 1) * (1 - 2 * a);
      const f = tr.frame(c.s);
      c.hz.x = f.x + f.nx * lat;
      c.hz.z = f.z + f.nz * lat;
      c.hz.lat = lat;
      c.hz.vlat = -c.dir;
      c.g.position.set(c.hz.x, tr.hAt(c.hz.x, c.hz.z), c.hz.z);
      c.g.rotation.y = Math.atan2(-c.dir * f.nx, -c.dir * f.nz);
      c.g.children.forEach((p, k) => { p.position.y = Math.abs(Math.sin(t * 9 + k)) * 0.12; });
    }
  });
}
