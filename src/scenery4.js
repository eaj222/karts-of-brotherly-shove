// Set pieces for the Jawn Cup: Pothole Panic, Tailgate Lots, Down the Shore
// and the City Hall Tower finale.
import * as THREE from 'three';
import { mat, box, canvasTexture, sign, buildCar } from './models.js';
import { wallRibbon, makePerson, farFromRoad, buildCrossers } from './scenery2.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const BULBS = ['#ffd23f', '#ff4a4a', '#4ad0ff', '#5aff6a', '#ff7ae0', '#ffffff'];

function bulbMat(c) {
  return new THREE.MeshBasicMaterial({ color: c });
}

// ---------- Pothole Panic ----------
export function buildPotholes(tr, scene) {
  const c = tr.course;
  // Permanent potholes: bounce you every time.
  for (const [x, z, lat] of c.potholeList || []) {
    const s = tr.nearest(x, z, -1).s;
    const p = tr.point(s, lat);
    const g = new THREE.Group();
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.5, 14), new THREE.MeshBasicMaterial({ color: '#141414' }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.y = 0.04;
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.95, 14), mat('#5a5a5a'));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.05;
    g.add(hole, rim);
    for (let i = 0; i < 5; i++) g.add(box(rnd(0.2, 0.45), 0.12, rnd(0.2, 0.4), '#3a3a3a', rnd(-2.2, 2.2), 0.08, rnd(-2.2, 2.2)));
    g.position.set(p.x, 0, p.z);
    scene.add(g);
    tr.hazards.push({ x: p.x, z: p.z, r: 1.2, kind: 'pothole', active: true, hitKind: 'bounce', dur: 0.6 });
  }
  // 13th Street-style holiday lights: strings over the street and lit
  // rowhome fronts along a stretch.
  if (c.holidayLights) {
    const [a, b] = c.holidayLights.map(([x, z]) => tr.nearest(x, z, -1).s).sort((u, v) => u - v);
    for (let s = a; s < b; s += 11) tr.lightString(scene, s);
    const bulbs = [];
    for (let s = a; s < b; s += 2.2) {
      for (const sd of [-1, 1]) {
        const p = tr.point(s, sd * (tr.wall + 3.8));
        bulbs.push([p.x, rnd(3, 9), p.z]);
      }
    }
    for (const col of BULBS) {
      const mine = bulbs.filter((_, i) => i % BULBS.length === BULBS.indexOf(col));
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 5, 4), bulbMat(col), mine.length);
      const m4 = new THREE.Matrix4();
      mine.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); im.setMatrixAt(i, m4); });
      scene.add(im);
    }
    const f = tr.frame(a - 5);
    const arch = new THREE.Group();
    arch.add(box(0.4, 8, 0.4, '#2b2b2b', -tr.wall + 1, 4, 0), box(0.4, 8, 0.4, '#2b2b2b', tr.wall - 1, 4, 0));
    const sg = sign('HAPPY HOLIDAYS FROM SOUTH PHILLY', 2 * tr.wall - 3, 1.6, { w: 1024, h: 80, bg: '#a8162b', fg: '#ffffff', font: 'bold 52px Georgia, serif', border: '#1e8a4c' });
    sg.position.y = 7.2;
    sg.rotation.y = Math.PI;
    arch.add(sg);
    arch.position.set(f.x, 0, f.z);
    arch.rotation.y = Math.atan2(f.tx, f.tz);
    scene.add(arch);
    // Blow-up snowmen on the sidewalk
    for (let s = a + 20; s < b; s += 60) {
      const p = tr.point(s, (Math.random() < 0.5 ? -1 : 1) * (tr.roadHalf + 2.4));
      const g = new THREE.Group();
      const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), mat('#ffffff'));
      bottom.position.y = 0.9;
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), mat('#ffffff'));
      top.position.y = 2.2;
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.6, 10), mat('#1a1a1a'));
      hat.position.y = 2.95;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.4, 6), mat('#ff8a1a'));
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 2.2, 0.6);
      g.add(bottom, top, hat, nose);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.heading + Math.PI / 2;
      scene.add(g);
      tr.obstacles.push({ x: p.x, z: p.z, r: 1, kind: 'snowman' });
    }
  }
  const p = tr.point(40, tr.roadHalf + 2);
  const sg = sign('POTHOLES NEXT 1 MILE', 4.6, 1.2, { w: 640, h: 160, bg: '#ff8a1a', fg: '#111', font: 'bold 66px system-ui, sans-serif', border: '#111' });
  sg.position.set(p.x, 2.8, p.z);
  sg.rotation.y = p.heading + Math.PI;
  scene.add(sg, box(0.12, 2.2, 0.12, '#2b2b2b', p.x, 1.1, p.z));
}

// ---------- Tailgate Lots ----------
export function buildTailgate(tr, scene) {
  const c = tr.course;
  // Painted parking lines all over the lot.
  const lines = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#5f6064';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h * 0.42);
    for (let x = 0; x < w; x += 32) g.fillRect(x, h * 0.58, 3, h * 0.42);
  });
  lines.wrapS = lines.wrapT = THREE.RepeatWrapping;
  lines.repeat.set(18, 18);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ map: lines }));
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(125, -0.02, -45);
  lot.userData.lifted = true;
  scene.add(lot);
  // Rows of parked cars and tailgate tents with grills.
  const colors = ['#d9452b', '#2b6cd1', '#f2c230', '#e8e8e8', '#3a3a3a', '#1e8a4c', '#7a2bd1', '#a8a8a8', '#ff8a1a'];
  const tents = ['#1e8a4c', '#ffffff', '#d9452b', '#2b6cd1', '#f2c230', '#7a2bd1'];
  const smokes = [];
  let n = 0;
  for (let x = -120; x < 380; x += 15) {
    for (let z = -300; z < 230; z += 9) {
      if (Math.hypot(x - c.stadium[0], z - c.stadium[1]) < 78) continue;
      if (!farFromRoad(tr, x, z, tr.wall + 4) || farFromRoad(tr, x, z, tr.wall + 40)) continue;
      if ((n++ % 3) === 0) continue;
      const car = buildCar(pick(colors));
      car.position.set(x, 0, z);
      car.rotation.y = Math.PI / 2 + (Math.random() < 0.5 ? 0 : Math.PI);
      scene.add(car);
      if (Math.random() < 0.16) {
        const g = new THREE.Group();
        const col = pick(tents);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.2, 4), mat(col));
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 3;
        g.add(roof);
        for (const [px, pz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) g.add(box(0.1, 2.4, 0.1, '#888', px, 1.2, pz));
        const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.5, 10), mat('#1a1a1a'));
        grill.position.set(0, 1, 0);
        g.add(grill, box(0.06, 0.8, 0.06, '#1a1a1a', 0, 0.4, 0));
        for (let i = 0; i < 3; i++) {
          const fan = makePerson();
          fan.position.set(rnd(-2, 2), 0, rnd(-2, 2));
          fan.rotation.y = rnd(0, 6);
          g.add(fan);
        }
        g.position.set(x + 8, 0, z);
        scene.add(g);
        smokes.push([x + 8, z]);
      }
    }
  }
  // Grill smoke puffs
  const puffGeo = new THREE.SphereGeometry(0.5, 6, 5);
  const puffMat = new THREE.MeshLambertMaterial({ color: '#dddddd', transparent: true, opacity: 0.5, depthWrite: false });
  const puffs = smokes.slice(0, 40).map(([x, z], i) => {
    const m = new THREE.Mesh(puffGeo, puffMat);
    m.userData.dynamic = true;
    m.userData.noShadow = true;
    m.position.set(x, 1.5, z);
    scene.add(m);
    return { m, x, z, ph: i * 0.37 };
  });
  tr.animated.push((dt, t) => {
    for (const p of puffs) {
      const u = (t * 0.5 + p.ph) % 1;
      p.m.position.set(p.x + u * 1.5, 1.5 + u * 4, p.z);
      p.m.scale.setScalar(0.6 + u * 1.8);
    }
  });
  // Tall light towers
  for (const [x, z] of [[-120, -300], [-120, 200], [380, -300], [380, 200], [125, 230], [125, -330]]) {
    const pole = box(1, 30, 1, '#7a7a7a', x, 15, z);
    const lamps = box(7, 3, 1, '#ffffee', x, 30, z);
    scene.add(pole, lamps);
  }
  // Footballs tossed back and forth across the lane.
  buildCrossers(tr, scene, c.footballs || [], 'football', makeFootballToss, 4.5);
  const p = tr.point(30, tr.roadHalf + 2.5);
  const sg = sign('LOT K · GAME DAY PARKING', 6, 1.2, { w: 768, h: 150, bg: '#1e6a3a', fg: '#ffffff', font: 'bold 66px system-ui, sans-serif' });
  sg.position.set(p.x, 3.2, p.z);
  sg.rotation.y = p.heading + Math.PI;
  scene.add(sg, box(0.15, 2.6, 0.15, '#2b2b2b', p.x, 1.3, p.z));
}

// A football in flight (the crossing animation moves it over the road).
function makeFootballToss() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), mat('#7a3a1a'));
  ball.scale.set(1, 1, 1.7);
  ball.position.y = 1.6;
  const lace = box(0.05, 0.05, 0.3, '#ffffff', 0, 1.96, 0);
  g.add(ball, lace);
  return g;
}

// ---------- Down the Shore ----------
export function buildShore(tr, scene) {
  const c = tr.course;
  // Beach and ocean east of the boardwalk.
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(80, 1600), mat('#e8d6a0'));
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(c.beach + 30, 0.03, 0);
  sand.userData.lifted = true;
  scene.add(sand);
  // Waves rolling in
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(6, 1600), new THREE.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: 0.8 }));
  foam.rotation.x = -Math.PI / 2;
  foam.userData.dynamic = true;
  scene.add(foam);
  tr.animated.push((dt, t) => { foam.position.set(332 + Math.sin(t * 0.8) * 3, 0.15, 0); });
  // Boardwalk planks over the road in the boardwalk stretch, plus railings.
  if (c.boardwalk) {
    const [a, b] = c.boardwalk.map(([x, z]) => tr.nearest(x, z, -1).s).sort((u, v) => u - v);
    const planks = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#b08a5a';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        g.fillStyle = `rgba(60,40,20,${0.25 + Math.random() * 0.2})`;
        g.fillRect(0, y, w, 1.5);
        g.fillStyle = `rgba(255,230,190,${Math.random() * 0.12})`;
        g.fillRect(0, y + 2, w, 4);
      }
    });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
    const skip = (s) => !tr.inZone(s, a, b);
    scene.add(tr.ribbon(-tr.wall - 1, tr.wall + 1, 0.04, new THREE.MeshLambertMaterial({ map: planks }), 6, false, skip));
    for (const sd of [-1, 1]) scene.add(wallRibbon(tr, sd * (tr.wall + 0.8), 0.1, 1.2, mat('#f4efe4', { side: THREE.DoubleSide }), skip));
    // Shops on the land side, umbrellas on the beach side.
    const shopNames = ['SALT WATER TAFFY', 'FUDGE', 'FRIES', 'PIZZA', 'ARCADE', 'T-SHIRTS', 'CUSTARD', 'SURF SHOP'];
    let i = 0;
    for (let s = a + 10; s < b; s += 24) {
      const p = tr.point(s, -(tr.wall + 7));
      const g = new THREE.Group();
      g.add(box(12, 6, 9, pick(['#ff8ad8', '#7fd6ff', '#ffe14d', '#8aff9a', '#ffffff', '#ffb36a']), 0, 3, 0));
      const sg = sign(shopNames[i++ % shopNames.length], 10, 1.4, { w: 768, h: 110, bg: '#1e3a5f', fg: '#ffd23f', font: 'bold 64px system-ui, sans-serif' });
      sg.position.set(0, 5.3, 4.6);
      g.add(sg);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.heading + Math.PI / 2;
      scene.add(g);
    }
    for (let k = 0; k < 40; k++) {
      const x = c.beach + rnd(8, 60);
      const z = rnd(-300, 300);
      const g = new THREE.Group();
      g.add(box(0.08, 2.4, 0.08, '#ffffff', 0, 1.2, 0));
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.7, 8), mat(pick(['#d9452b', '#2b6cd1', '#f2c230', '#1e8a4c', '#ff8ad8'])));
      top.position.y = 2.5;
      g.add(top);
      g.add(box(1.6, 0.05, 0.9, pick(['#ffffff', '#ff6a6a', '#6ad0ff']), 1.2, 0.05, 0));
      g.position.set(x, 0, z);
      scene.add(g);
    }
    // Lifeguard stand
    const lg = new THREE.Group();
    for (const [px, pz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) lg.add(box(0.15, 3, 0.15, '#ffffff', px, 1.5, pz));
    lg.add(box(2, 0.2, 2, '#ffffff', 0, 3, 0), box(1.6, 1, 0.1, '#d9452b', 0, 3.6, -0.9));
    lg.position.set(c.beach + 30, 0, 20);
    scene.add(lg);
  }
  // Ferris wheel on the amusement pier.
  if (c.ferris) {
    const [fx, fz] = c.ferris;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(50, 1, 90), mat('#9a7a52'));
    pier.position.set(fx + 10, 0.5, fz);
    scene.add(pier);
    const wheel = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(16, 0.4, 6, 40), mat('#ffffff'));
    wheel.add(rim);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const spoke = box(0.2, 16, 0.2, '#ffffff', Math.cos(a) * 8, Math.sin(a) * 8, 0);
      spoke.rotation.z = a - Math.PI / 2;
      wheel.add(spoke);
      const car = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), mat(BULBS[i % BULBS.length]));
      car.position.set(Math.cos(a) * 16, Math.sin(a) * 16, 0);
      wheel.add(car);
    }
    wheel.position.set(fx, 19, fz);
    wheel.rotation.y = Math.PI / 2;
    wheel.userData.dynamic = true;
    scene.add(wheel);
    for (const sz of [-4, 4]) {
      const leg1 = box(0.6, 22, 0.6, '#cccccc', fx, 10, fz + sz);
      scene.add(leg1);
    }
    tr.animated.push((dt, t) => {
      wheel.rotation.set(0, Math.PI / 2, 0);
      wheel.rotateZ(t * 0.25);
      wheel.children.forEach((ch, i) => { if (ch.geometry && ch.geometry.type === 'BoxGeometry' && i > 0 && ch.geometry.parameters.width === 2) ch.rotation.z = -t * 0.25; });
    });
    // A roller coaster hump next to it
    const pts = [];
    for (let i = 0; i <= 40; i++) pts.push(new THREE.Vector3(fx + 20, 4 + Math.abs(Math.sin(i / 6)) * 12, fz - 40 + i * 2));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.5, 6), mat('#d9452b')));
  }
  // Sand drift humps on the road
  for (const s of tr.fords) {
    for (let i = 0; i < 6; i++) {
      const p = tr.point(s + rnd(-5, 5), rnd(-tr.roadHalf, tr.roadHalf));
      const d = new THREE.Mesh(new THREE.SphereGeometry(rnd(1, 2), 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e8d6a0'));
      d.scale.y = 0.18;
      d.position.set(p.x, 0.05, p.z);
      scene.add(d);
    }
  }
  // Seagulls swooping across the boardwalk.
  buildCrossers(tr, scene, c.seagulls || [], 'seagull', makeGulls, 8);
  const p = tr.point(30, tr.roadHalf + 2.5);
  const sg = sign('SHORE POINTS ▶ 2 MI', 5, 1.4, { w: 640, h: 180, bg: '#1e6a3a', fg: '#ffffff', font: 'bold 70px system-ui, sans-serif' });
  sg.position.set(p.x, 3.2, p.z);
  sg.rotation.y = p.heading + Math.PI;
  scene.add(sg, box(0.15, 2.6, 0.15, '#2b2b2b', p.x, 1.3, p.z));
}

function makeGulls() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), mat('#ffffff'));
    body.scale.set(0.8, 0.7, 1.5);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat('#ffffff'));
    head.position.set(0, 0.15, 0.45);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), mat('#f2c230'));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.12, 0.65);
    const wl = box(0.9, 0.04, 0.35, '#c9ced6', -0.55, 0.1, 0);
    const wr = box(0.9, 0.04, 0.35, '#c9ced6', 0.55, 0.1, 0);
    b.add(body, head, beak, wl, wr);
    b.position.set((i - 1) * 1.2, 1.3 + i * 0.3, (i % 2) * 0.8);
    g.add(b);
  }
  return g;
}

// ---------- City Hall Tower ----------
export function buildCityHallTower(tr, scene) {
  const c = tr.course;
  const [cx, cz] = c.cityHallTower;
  const g = new THREE.Group();
  const stone = canvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d8ccb0';
    ctx.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 24) for (let x = 8; x < w; x += 24) {
      ctx.fillStyle = '#4a5a6a';
      ctx.fillRect(x, y, 10, 16);
      ctx.fillStyle = '#efe6d0';
      ctx.fillRect(x - 2, y - 3, 14, 3);
    }
  });
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  const sm = (rx, ry) => { const t = stone.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshLambertMaterial({ map: t }); };
  // Main building: a square block with a courtyard look and mansard roofs.
  const base = new THREE.Mesh(new THREE.BoxGeometry(110, 30, 110), sm(6, 2));
  base.position.y = 15;
  g.add(base);
  for (const [x, z] of [[-55, -55], [55, -55], [-55, 55], [55, 55]]) {
    const pav = new THREE.Mesh(new THREE.BoxGeometry(18, 40, 18), sm(1, 3));
    pav.position.set(x, 20, z);
    g.add(pav);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(6, 12, 10, 4), mat('#3a4a4a'));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, 45, z);
    g.add(roof);
  }
  const mans = new THREE.Mesh(new THREE.CylinderGeometry(55, 78, 10, 4, 1), mat('#3a4a4a'));
  mans.rotation.y = Math.PI / 4;
  mans.position.y = 35;
  g.add(mans);
  // The tower: shaft, clock stage, octagonal stages, dome and a statue.
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(26, 80, 26), sm(2, 6));
  shaft.position.y = 70;
  g.add(shaft);
  const clockTex = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#fff8e8';
    ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#2a2a2a';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.fillRect(64 + Math.cos(a) * 50 - 3, 64 + Math.sin(a) * 50 - 3, 6, 6); }
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(94, 64); ctx.stroke();
  });
  const cm = new THREE.MeshBasicMaterial({ map: clockTex, transparent: true });
  for (let k = 0; k < 4; k++) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(8, 32), cm);
    const a = (k / 4) * Math.PI * 2;
    face.position.set(Math.sin(a) * 13.1, 100, Math.cos(a) * 13.1);
    face.rotation.y = a;
    g.add(face);
  }
  const stage = new THREE.Mesh(new THREE.BoxGeometry(27, 22, 27), sm(2, 2));
  stage.position.y = 100;
  g.add(stage);
  for (let k = 0; k < 4; k++) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(8, 32), cm);
    const a = (k / 4) * Math.PI * 2;
    face.position.set(Math.sin(a) * 13.6, 100, Math.cos(a) * 13.6);
    face.rotation.y = a;
    g.add(face);
  }
  const oct1 = new THREE.Mesh(new THREE.CylinderGeometry(10, 12, 14, 8), sm(2, 1));
  oct1.position.y = 118;
  g.add(oct1);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#5a6a5a'));
  dome.position.y = 125;
  g.add(dome);
  const oct2 = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 8, 8), mat('#5a6a5a'));
  oct2.position.y = 138;
  g.add(oct2);
  // Bronze statue in a broad hat
  const statue = new THREE.Group();
  const bronze = mat('#7a5a2a');
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2, 8, 10), bronze);
  body.position.y = 4;
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), bronze);
  head.position.y = 8.8;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.3, 12), bronze);
  brim.position.y = 9.6;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 1.2, 10), bronze);
  crown.position.y = 10.3;
  const arm = box(0.6, 0.6, 3, bronze, 1.4, 6, 1.4);
  arm.rotation.x = -0.4;
  statue.add(body, head, brim, crown, arm);
  statue.position.y = 142;
  g.add(statue);
  g.position.set(cx, 0, cz);
  scene.add(g);
  tr.obstacles.push({ x: cx, z: cz, r: 60, kind: 'wall' });
  // Elevated ramps: side rails, blue-gray girders underneath, and columns.
  const up = (s) => tr.hill(s) > 1.2;
  for (const sd of [-1, 1]) {
    scene.add(wallRibbon(tr, sd * (tr.wall - 0.2), 0, 1.2, mat('#d8ccb0', { side: THREE.DoubleSide }), (s) => !up(s)));
    scene.add(wallRibbon(tr, sd * (tr.wall + 0.3), -2.2, 0.1, mat('#5a6a7a', { side: THREE.DoubleSide }), (s) => !up(s)));
  }
  scene.add(tr.ribbon(-tr.wall - 0.3, tr.wall + 0.3, -2.2, mat('#3a4a5a', { side: THREE.DoubleSide }), 14, false, (s) => !up(s)));
  for (let s = 0; s < tr.length; s += 22) {
    const h = tr.hill(s);
    if (h < 2.5) continue;
    for (const sd of [-0.6, 0.6]) {
      const p = tr.point(s, sd * tr.wall);
      const col = box(1.4, h - 2.2, 1.4, '#9a9a8a', p.x, (h - 2.2) / 2, p.z);
      col.userData.lifted = true;
      scene.add(col);
    }
  }
  // Plaza around the base and Broad Street signs
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(150, 40), mat('#b8b0a0'));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(cx, 0.01, cz);
  plaza.userData.lifted = true;
  scene.add(plaza);
  const f = tr.frame(tr.length - 25);
  const arch = new THREE.Group();
  arch.add(box(0.6, 9, 0.6, '#2b2b2b', -tr.wall + 1, 4.5, 0), box(0.6, 9, 0.6, '#2b2b2b', tr.wall - 1, 4.5, 0));
  const sg = sign('THE FINALE: CITY HALL TOWER', 2 * tr.wall - 3, 2, { w: 1024, h: 110, bg: '#7a1f2b', fg: '#ffd23f', font: 'bold 60px Georgia, serif', border: '#ffd23f' });
  sg.position.y = 8;
  sg.rotation.y = Math.PI;
  arch.add(sg);
  arch.position.set(f.x, 0, f.z);
  arch.rotation.y = Math.atan2(f.tx, f.tz);
  scene.add(arch);
  // A city around the plaza
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = rnd(260, 360);
    const h = rnd(30, 120);
    const b = box(rnd(18, 30), h, rnd(18, 30), pick(['#6a7a8a', '#8a8a7a', '#5a6a7a', '#a89a8a', '#4a5a6a']), cx + Math.cos(a) * r, h / 2, cz + Math.sin(a) * r);
    scene.add(b);
  }
}
