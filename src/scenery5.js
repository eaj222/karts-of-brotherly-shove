// Set pieces for the extra Battle and Big Air arenas: Rowhome Rooftops,
// FDR Skatepark and Harbor Park Hammocks.
import * as THREE from 'three';
import { mat, box, canvasTexture, sign } from './models.js';
import { brickTexture, makePerson } from './scenery2.js';
import { skyline } from './scenery3.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const BULBS = ['#ffd23f', '#ff4a4a', '#4ad0ff', '#5aff6a', '#ff7ae0', '#ffffff'];

// ---------- Textures ----------
export function arenaFloorTexture(kind) {
  let t;
  if (kind === 'tar') {
    t = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#3c3c40';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = Math.random() > 0.5 ? '#46464b' : '#333336';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Silver roof-coating patches and seams
      g.fillStyle = 'rgba(200,205,210,0.35)';
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 30 + Math.random() * 40, 15 + Math.random() * 25, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = '#2a2a2c';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
    });
  } else {
    // Boardwalk planks
    t = canvasTexture(256, 256, (g, w, h) => {
      const cols = ['#a87a4a', '#9a6e40', '#b48552', '#8f6438'];
      for (let x = 0; x < w; x += 32) {
        g.fillStyle = pick(cols);
        g.fillRect(x, 0, 32, h);
        g.fillStyle = '#5a3d22';
        g.fillRect(x, 0, 3, h);
        for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(60,40,20,0.35)'; g.fillRect(x + 6 + Math.random() * 20, Math.random() * h, 2, 10 + Math.random() * 20); }
      }
    });
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function arenaWallTexture(style) {
  let t;
  if (style === 'brick') {
    t = brickTexture('#8f3b2a', '#f4f1ea', 0, 1);
  } else if (style === 'harbor') {
    t = canvasTexture(128, 128, (g, w, h) => {
      for (let y = 0; y < h; y += 16) {
        g.fillStyle = (y / 16) % 2 ? '#f4f4f4' : '#2b6cd1';
        g.fillRect(0, y, w, 16);
        g.fillStyle = 'rgba(0,0,0,0.15)';
        g.fillRect(0, y + 14, w, 2);
      }
    });
  } else {
    // Graffiti on concrete: big blobs, outlines and made-up tags.
    t = canvasTexture(512, 256, (g, w, h) => {
      g.fillStyle = '#c4bfb3';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = Math.random() > 0.5 ? '#cdc8bc' : '#b4afa3';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      const cols = ['#ff3fa4', '#3fd0ff', '#ffd23f', '#7a2bd1', '#1e8a4c', '#ff6a00', '#111111', '#ffffff'];
      for (let i = 0; i < 14; i++) {
        g.fillStyle = pick(cols);
        g.globalAlpha = 0.85;
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 18 + Math.random() * 40, 10 + Math.random() * 24, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      const tags = ['JAWN', 'YO', 'WOODER', 'HUNOS', 'BUL', 'SHOVE', 'DRIP', '215'];
      for (let i = 0; i < 6; i++) {
        g.save();
        g.translate(Math.random() * w, 40 + Math.random() * (h - 60));
        g.rotate(rnd(-0.25, 0.25));
        g.font = `bold ${Math.floor(rnd(28, 54))}px Impact, sans-serif`;
        g.lineWidth = 6;
        g.strokeStyle = '#111111';
        const tag = pick(tags);
        g.strokeText(tag, 0, 0);
        g.fillStyle = pick(cols.slice(0, 6));
        g.fillText(tag, 0, 0);
        g.restore();
      }
      g.fillStyle = '#9a958a';
      g.fillRect(0, 0, w, 4);
    });
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Helpers ----------
function bulbStrings(scene, pts) {
  // pts: [x, y, z]. One instanced mesh per color.
  BULBS.forEach((c, ci) => {
    const mine = pts.filter((_, i) => i % BULBS.length === ci);
    if (!mine.length) return;
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: c }), mine.length);
    const m4 = new THREE.Matrix4();
    mine.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); im.setMatrixAt(i, m4); });
    im.userData.lifted = true;
    scene.add(im);
  });
}

// Bulbs sagging between two points.
function sag(a, b, n, drop) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * drop, a[2] + (b[2] - a[2]) * u]);
  }
  return out;
}

function lawnChair(color) {
  const g = new THREE.Group();
  g.add(box(0.8, 0.08, 0.9, color, 0, 0.45, 0));
  const back = box(0.8, 0.9, 0.08, color, 0, 0.85, -0.45);
  back.rotation.x = -0.3;
  g.add(back);
  for (const [x, z] of [[-0.35, 0.4], [0.35, 0.4], [-0.35, -0.4], [0.35, -0.4]]) g.add(box(0.05, 0.45, 0.05, '#c0c0c0', x, 0.22, z));
  return g;
}

function place(scene, obj, x, y, z, rotY = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = rotY;
  obj.userData.lifted = true;
  scene.add(obj);
  return obj;
}

// ---------- Rowhome Rooftops ----------
export function buildRooftops(tr, scene) {
  const H = tr.bank.height;
  const out = tr.outerSign;
  const gy = tr.course.groundY ?? 0;
  const brick = ['#8f3b2a', '#7a3426', '#9c4a33', '#6e2f22', '#a35a3c'];
  // Neighboring roofs all around, with alleys between them that drop away.
  for (const [lat0, step, hj] of [[tr.wall + 22, 8, 1.6], [tr.wall + 44, 10, 3]]) {
    for (let s = 0; s < tr.length; s += step) {
      const p = tr.point(s, out * lat0);
      const top = H + rnd(-hj, hj);
      const w = step - rnd(1.6, 2.6);
      const d = 18;
      const b = place(scene, box(w, top - gy, d, pick(brick)), p.x, (top + gy) / 2, p.z, p.heading);
      b.castShadow = false;
      // Roof stuff
      const r = Math.random();
      const g = new THREE.Group();
      if (r < 0.55) g.add(box(0.9, 1.6, 0.9, '#7a3426', rnd(-w / 3, w / 3), 0.8, rnd(-6, 6)));
      if (r > 0.35 && r < 0.75) g.add(box(1.4, 0.9, 1.0, '#b8bcc0', rnd(-w / 3, w / 3), 0.45, rnd(-6, 6)));
      if (r > 0.8) {
        const dish = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 3), mat('#e8e8e8', { side: THREE.DoubleSide }));
        dish.rotation.x = 2.2;
        dish.position.set(0, 1.0, rnd(-5, 5));
        g.add(dish, box(0.08, 0.8, 0.08, '#888888', 0, 0.4, dish.position.z));
      }
      place(scene, g, p.x, top, p.z, p.heading);
    }
  }
  // The roof deck in the middle: lawn chairs, a grill, a pigeon coop.
  const c = tr.point(0, 0);
  const mid = { x: 0, z: 0 };
  void c;
  const chairs = ['#2b8bff', '#ff3fa4', '#ffd23f', '#1e8a4c'];
  chairs.forEach((col, i) => place(scene, lawnChair(col), mid.x - 6 + i * 3, H, mid.z + 6, Math.PI + rnd(-0.3, 0.3)));
  const grill = new THREE.Group();
  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#1a1a1a'));
  kettle.rotation.x = Math.PI;
  kettle.position.y = 1.1;
  grill.add(kettle, box(0.05, 0.9, 0.05, '#555', -0.3, 0.45, 0), box(0.05, 0.9, 0.05, '#555', 0.3, 0.45, 0));
  place(scene, grill, mid.x + 8, H, mid.z + 3);
  const coop = new THREE.Group();
  coop.add(box(5, 2.4, 3, '#8b5a2b', 0, 1.2, 0), box(5.4, 0.2, 3.4, '#5a3a1a', 0, 2.5, 0));
  for (let i = 0; i < 5; i++) coop.add(box(0.6, 0.6, 0.05, '#222', -2 + i, 1.5, 1.52));
  place(scene, coop, mid.x - 4, H, mid.z - 8);
  const flag = new THREE.Group();
  flag.add(box(0.12, 7, 0.12, '#c0c0c0', 0, 3.5, 0));
  const fl = sign('', 2.6, 1.6, { w: 128, h: 80, bg: '#b22234', fg: '#fff', border: '#3c3b6e' });
  fl.position.set(1.35, 6.1, 0);
  flag.add(fl);
  place(scene, flag, mid.x + 10, H, mid.z - 6);
  // String lights: criss-crossing the deck and all along the parapet.
  const bulbs = [];
  const posts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pp = [Math.cos(a) * 16, H + 4.2, Math.sin(a) * 12];
    posts.push(pp);
    place(scene, box(0.15, 4.2, 0.15, '#444'), pp[0], H + 2.1, pp[2]);
  }
  for (let i = 0; i < 6; i++) bulbs.push(...sag(posts[i], posts[(i + 3) % 6], 22, 1.2), ...sag(posts[i], posts[(i + 1) % 6], 12, 0.8));
  for (let s = 0; s < tr.length; s += 2.4) {
    for (const sd of [out, -out]) {
      const p = tr.point(s, sd * (tr.wall + 0.6));
      bulbs.push([p.x, H + 0.5 + Math.sin(s * 0.8) * 0.15, p.z]);
    }
  }
  bulbStrings(scene, bulbs);
  // The skyline and the moon
  skyline(scene, 0, -360, 22, 220);
  skyline(scene, 300, 200, 8, 80);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff6d8' }));
  moon.position.set(-260, 160, -380);
  moon.userData.lifted = true;
  scene.add(moon);
}

// ---------- FDR Skatepark ----------
export function buildFDR(tr, scene) {
  const H = tr.bank.height;
  const out = tr.outerSign;
  const gTex = arenaWallTexture('graffiti');
  const pillarMat = new THREE.MeshLambertMaterial({ map: gTex });
  // Pillar forest in the middle holding up the highway.
  const spots = [[-22, -14], [0, -18], [22, -14], [-26, 10], [0, 14], [26, 10], [-10, 0], [12, -2]];
  for (const [x, z] of spots) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 34, 14), pillarMat);
    place(scene, p, x, H + 17 - 7.5, z);
  }
  const hw = new THREE.Group();
  hw.add(box(300, 2.2, 34, '#8a8a86', 0, 26, 0));
  hw.add(box(300, 1.2, 0.6, '#6a6a66', 0, 27.6, 17));
  hw.add(box(300, 1.2, 0.6, '#6a6a66', 0, 27.6, -17));
  place(scene, hw, 0, 0, 0, -0.25);
  // A concrete spine and funbox on the island
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 16, 16, 1, false, 0, Math.PI), pillarMat);
  spine.rotation.z = Math.PI / 2;
  place(scene, spine, 0, H, -6);
  place(scene, box(8, 1.4, 5, pillarMat, 0, 0, 0), 14, H + 0.7, 18);
  place(scene, box(8, 1.4, 5, pillarMat, 0, 0, 0), -14, H + 0.7, 18);
  // Chain-link fence along the outside of the deck
  const fenceTex = canvasTexture(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#9aa0a6';
    g.lineWidth = 2;
    for (let i = -w; i < w * 2; i += 12) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
    }
  });
  fenceTex.wrapS = fenceTex.wrapT = THREE.RepeatWrapping;
  const fenceMat = new THREE.MeshLambertMaterial({ map: fenceTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 });
  const pos = [];
  const uv = [];
  for (let s = 0; s <= tr.length; s += 3) {
    const p = tr.point(s, out * (tr.wall + 14));
    pos.push(p.x, H, p.z, p.x, H + 3.2, p.z);
    uv.push(s / 2, 0, s / 2, 1.6);
  }
  const idx = [];
  for (let i = 0; i < pos.length / 6 - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fg.setIndex(idx);
  const fence = new THREE.Mesh(fg, fenceMat);
  fence.userData.lifted = true;
  scene.add(fence);
  // Folks watching from the deck, trash cans, and a pallet pile.
  for (let s = 0; s < tr.length; s += 18) {
    const p = tr.point(s + rnd(-4, 4), out * (tr.wall + rnd(3, 10)));
    if (Math.random() < 0.6) place(scene, makePerson(pick(['#ff3fa4', '#2b8bff', '#ffd23f', '#111111', '#1e8a4c', '#f4f4f4'])), p.x, H, p.z, p.heading + (out > 0 ? -Math.PI / 2 : Math.PI / 2));
    else place(scene, new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 1.1, 10), mat('#3a5a3a')), p.x, H + 0.55, p.z);
  }
  const pal = tr.point(tr.length * 0.6, out * (tr.wall + 8));
  for (let i = 0; i < 5; i++) place(scene, box(2.2, 0.25, 1.6, '#b48a5a'), pal.x, H + 0.15 + i * 0.27, pal.z, rnd(-0.3, 0.3));
  const sg = sign('FDR SKATEPARK · BUILT BY SKATERS', 22, 2.4, { w: 1024, h: 112, bg: '#111111', fg: '#ffd23f', font: 'bold 64px Impact, sans-serif', border: '#ff3fa4' });
  const sp = tr.point(0, out * (tr.wall + 14.2));
  place(scene, sg, sp.x, H + 4.6, sp.z, sp.heading + Math.PI / 2);
  skyline(scene, 0, -420, 14, 200);
}

// ---------- Harbor Park Hammocks ----------
function hammock(color) {
  const g = new THREE.Group();
  g.add(box(0.18, 2.4, 0.18, '#6b4a2a', -1.8, 1.2, 0), box(0.18, 2.4, 0.18, '#6b4a2a', 1.8, 1.2, 0));
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 3.2, 14, 1, true, Math.PI / 2, Math.PI), mat(color, { side: THREE.DoubleSide }));
  cloth.rotation.z = Math.PI / 2;
  cloth.position.y = 1.55;
  g.add(cloth);
  return g;
}

function lightTree() {
  const g = new THREE.Group();
  g.add(box(0.35, 3.2, 0.35, '#6b4a2a', 0, 1.6, 0));
  const top = new THREE.Mesh(new THREE.IcosahedronGeometry(2.0, 1), mat('#4f9a3a'));
  top.position.y = 4;
  g.add(top);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const c = BULBS[i % BULBS.length];
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: c }));
    l.position.set(Math.cos(a) * 1.9, 3.1 + (i % 3) * 0.3, Math.sin(a) * 1.9);
    g.add(l);
  }
  return g;
}

function tallShip() {
  const g = new THREE.Group();
  g.add(box(6, 3, 30, '#3a2a1a', 0, 1.5, 0), box(6.2, 0.5, 30.2, '#f2e6c9', 0, 2.8, 0));
  for (const z of [-9, 0, 9]) {
    g.add(box(0.4, 20, 0.4, '#5a3d22', 0, 13, z));
    for (const y of [9, 14, 19]) g.add(box(8 - (y - 9) * 0.3, 3.6, 0.1, '#f4f1ea', 0, y, z + 0.3));
  }
  return g;
}

export function buildHarbor(tr, scene) {
  const H = tr.bank.height;
  const out = tr.outerSign;
  // Floating barges in the middle, bobbing a little.
  const barges = [];
  const turf = ['#5aab45', '#4f9a3a'];
  const hcols = ['#ff3fa4', '#ffd23f', '#3fd0ff', '#ff6a00', '#7a2bd1', '#1e8a4c'];
  [[-14, -8, 0.2], [12, -10, -0.3], [0, 12, 0.1]].forEach(([x, z, r], bi) => {
    const g = new THREE.Group();
    g.add(box(18, 1.2, 9, '#4a4f55', 0, -0.2, 0), box(17.6, 0.2, 8.6, turf[bi % 2], 0, 0.5, 0));
    for (let i = 0; i < 3; i++) {
      const hm = hammock(hcols[(bi * 3 + i) % hcols.length]);
      hm.position.set(-5.5 + i * 5.5, 0.6, -1.5);
      g.add(hm);
    }
    const t1 = lightTree();
    t1.position.set(-7, 0.6, 2.6);
    const t2 = lightTree();
    t2.position.set(7, 0.6, 2.6);
    g.add(t1, t2);
    place(scene, g, x, H + 0.2, z, r);
    barges.push({ g, phase: bi * 1.7, y: H + 0.2 });
  });
  tr.animated.push((dt, t) => {
    for (const b of barges) {
      b.g.position.y = b.y + Math.sin(t * 0.9 + b.phase) * 0.15;
      b.g.rotation.z = Math.sin(t * 0.7 + b.phase) * 0.02;
    }
  });
  // Café umbrellas and string lights around the outer boardwalk
  const ucols = ['#ff3fa4', '#ffd23f', '#3fd0ff', '#ff6a00'];
  for (let s = 0; s < tr.length; s += 26) {
    const p = tr.point(s, out * (tr.wall + 9));
    const g = new THREE.Group();
    g.add(box(0.1, 2.6, 0.1, '#ddd', 0, 1.3, 0), box(1.2, 0.08, 1.2, '#ffffff', 0, 0.8, 0));
    const um = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.7, 10), mat(pick(ucols)));
    um.position.y = 2.8;
    g.add(um);
    place(scene, g, p.x, H, p.z);
    if (Math.random() < 0.6) {
      const q = tr.point(s + 4, out * (tr.wall + rnd(4, 12)));
      place(scene, makePerson(pick(['#ff3fa4', '#2b8bff', '#ffd23f', '#f4f4f4', '#1e8a4c'])), q.x, H, q.z, rnd(0, 6));
    }
  }
  const bulbs = [];
  const posts = [];
  for (let s = 0; s < tr.length; s += 12) {
    const p = tr.point(s, out * (tr.wall + 1.2));
    posts.push([p.x, H + 3.6, p.z]);
    place(scene, box(0.15, 3.6, 0.15, '#444'), p.x, H + 1.8, p.z);
  }
  for (let i = 0; i < posts.length; i++) bulbs.push(...sag(posts[i], posts[(i + 1) % posts.length], 8, 0.7));
  bulbStrings(scene, bulbs);
  // Out on the river: a tall ship, the bridge in the distance, the skyline behind.
  place(scene, tallShip(), 150, -0.2, 40, 0.3);
  const br = new THREE.Group();
  br.add(box(4, 50, 4, '#3a5a8a', -60, 25, 0), box(4, 50, 4, '#3a5a8a', 60, 25, 0), box(400, 2, 10, '#3a5a8a', 0, 18, 0));
  place(scene, br, 260, 0, -220, 1.2);
  skyline(scene, -320, 0, 20, 140);
}
