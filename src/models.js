// Low-poly models built from simple shapes, so there are no art files to load.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(key);
}

// Glossy, rounded parts for karts and drivers so they look like toys, not blocks.
const kmatCache = new Map();
let kartEnv = null;
// Reflections only on kart and driver materials, so the city keeps its real shadows.
export function setKartEnv(tex) {
  kartEnv = tex;
  for (const m of kmatCache.values()) { m.envMap = tex; m.needsUpdate = true; }
}
export function kmat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!kmatCache.has(key)) kmatCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.05, envMap: kartEnv, envMapIntensity: 0.6, ...opts }));
  return kmatCache.get(key);
}
const rgeoCache = new Map();
export function rbox(w, h, d, color, x = 0, y = 0, z = 0) {
  const key = `${w},${h},${d}`;
  if (!rgeoCache.has(key)) rgeoCache.set(key, new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.22));
  const m = new THREE.Mesh(rgeoCache.get(key), typeof color === 'string' ? kmat(color) : color);
  m.position.set(x, y, z);
  return m;
}

let dotTex;
// Soft round dot so particles read as droplets and sparks, not squares.
export function dotTexture() {
  dotTex ||= canvasTexture(32, 32, (g) => {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  });
  return dotTex;
}

export function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z);
  return m;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function textTexture(text, { w = 512, h = 128, bg = '#111', fg = '#fff', font = 'bold 72px system-ui, sans-serif', border = null } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 10;
      g.strokeRect(5, 5, w - 10, h - 10);
    }
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

export function sign(text, w, h, opts) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, opts), side: THREE.DoubleSide }));
  return m;
}

// ---------- Drivers ----------
function addHat(head, d) {
  const r = 0.28;
  if (d.hair && d.hat !== 'bun') {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), kmat(d.hair));
    hair.rotation.x = -0.35;
    head.add(hair);
  }
  switch (d.hat) {
    case 'paper': {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.22, 4), kmat('#ffffff'));
      h.position.y = 0.3;
      h.rotation.y = Math.PI / 4;
      head.add(h);
      break;
    }
    case 'bun': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), kmat(d.hair));
      head.add(cap);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), kmat(d.hair));
      bun.position.set(0, 0.22, -0.2);
      head.add(bun);
      const glasses = rbox(0.36, 0.05, 0.02, '#222', 0, 0.03, 0.27);
      head.add(glasses);
      break;
    }
    case 'cap': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), kmat(d.capColor || d.shirt));
      cap.position.y = 0.04;
      head.add(cap);
      const brim = rbox(0.4, 0.04, 0.25, d.capColor || d.shirt, 0, 0.08, 0.28);
      head.add(brim);
      break;
    }
    case 'beanie': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r * 1.08, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), kmat(d.shirt));
      b.position.y = 0.04;
      head.add(b);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), kmat('#ffffff'));
      pom.position.y = 0.34;
      head.add(pom);
      break;
    }
    case 'plume': {
      const colors = ['#ff3b3b', '#ffcc22', '#2bd16b', '#2b8bff', '#d12bd1'];
      colors.forEach((c, i) => {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.9, 6), kmat(c));
        const a = (i - 2) * 0.32;
        f.position.set(Math.sin(a) * 0.25, 0.55, -0.05);
        f.rotation.z = -a * 0.8;
        head.add(f);
      });
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 6, 16), kmat('#ffd700'));
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.12;
      head.add(band);
      break;
    }
    case 'headband': {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 20), kmat(d.id === 'kid' ? '#ffffff' : '#d9452b'));
      b.rotation.x = Math.PI / 2;
      b.position.y = 0.1;
      head.add(b);
      break;
    }
    case 'hardhat': {
      const h = new THREE.Mesh(new THREE.SphereGeometry(r * 1.12, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), kmat('#f2c230'));
      h.position.y = 0.05;
      head.add(h);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 20), kmat('#f2c230'));
      brim.position.y = 0.07;
      head.add(brim);
      break;
    }
    case 'crown': {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 16, 1, true), kmat('#ffd700', { metalness: 0.7, roughness: 0.25, side: THREE.DoubleSide }));
      band.position.y = 0.3;
      head.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pt = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), kmat('#ffd700', { metalness: 0.7, roughness: 0.25 }));
        pt.position.set(Math.sin(a) * 0.24, 0.45, Math.cos(a) * 0.24);
        head.add(pt);
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), kmat(['#ff3fa4', '#3fd0ff', '#3fff9a'][i % 3]));
        gem.position.set(Math.sin(a) * 0.27, 0.3, Math.cos(a) * 0.27);
        head.add(gem);
      }
      break;
    }
    case 'santa': {
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.07, 8, 20), kmat('#ffffff'));
      brim.rotation.x = Math.PI / 2;
      brim.position.y = 0.16;
      head.add(brim);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.55, 16), kmat('#d42a2a'));
      cone.position.set(0, 0.42, -0.06);
      cone.rotation.x = -0.4;
      head.add(cone);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), kmat('#ffffff'));
      pom.position.set(0, 0.66, -0.2);
      head.add(pom);
      break;
    }
    case 'visor': {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 20), kmat('#ffffff'));
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.1;
      head.add(band);
      const bill = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16, 1, false, -Math.PI / 2, Math.PI), kmat('#ffffff'));
      bill.position.set(0, 0.1, 0.24);
      head.add(bill);
      const shades = rbox(0.38, 0.07, 0.03, '#111111', 0, 0.03, 0.27);
      head.add(shades);
      break;
    }
    case 'tricorn': {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 3), kmat('#1b1b1b'));
      t.position.y = 0.24;
      head.add(t);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.18, 10), kmat('#1b1b1b'));
      top.position.y = 0.34;
      head.add(top);
      break;
    }
    default:
  }
}

function buildPigeon() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 14), kmat('#8a8f99'));
  body.scale.set(1, 0.9, 1.25);
  body.position.y = 0.3;
  g.add(body);
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.07, 6, 14), kmat('#3c8f6e'));
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, 0.62, 0.12);
  g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), kmat('#6f7480'));
  head.position.set(0, 0.8, 0.18);
  g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.110, 8), kmat('#e8a23a'));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.78, 0.42);
  g.add(beak);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), kmat('#ff8a00'));
    eye.position.set(s * 0.12, 0.86, 0.32);
    g.add(eye);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), kmat('#9aa0aa'));
    wing.scale.set(0.35, 0.8, 1.2);
    wing.position.set(s * 0.36, 0.34, 0);
    g.add(wing);
  });
  g.userData.head = head;
  return g;
}

// Warden Wisp: a friendly sheet ghost with a little warden's cap and a key ring.
function buildGhost() {
  const g = new THREE.Group();
  const sheet = kmat('#eef3ff', { transparent: true, opacity: 0.88, emissive: '#9fb4ff', emissiveIntensity: 0.25 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), sheet);
  body.position.y = 0.72;
  g.add(body);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.55, 22, 1, true), sheet);
  skirt.position.y = 0.48;
  g.add(skirt);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), sheet);
    tuft.rotation.x = Math.PI;
    tuft.position.set(Math.sin(a) * 0.44, 0.12, Math.cos(a) * 0.44);
    g.add(tuft);
  }
  const head = new THREE.Group();
  head.position.y = 0.86;
  g.add(head);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), kmat('#151515'));
    eye.scale.set(0.8, 1.3, 0.5);
    eye.position.set(s * 0.13, 0.02, 0.36);
    head.add(eye);
    const arm = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 8), sheet);
    arm.rotation.x = -Math.PI / 2.4;
    arm.position.set(s * 0.42, 0.55, 0.25);
    g.add(arm);
  });
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), kmat('#151515'));
  mouth.scale.set(1, 0.7, 0.4);
  mouth.position.set(0, -0.14, 0.38);
  head.add(mouth);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 16), kmat('#2b3550'));
  cap.position.y = 0.36;
  head.add(cap);
  const peak = rbox(0.34, 0.03, 0.16, '#151515', 0, 0.31, 0.22);
  head.add(peak);
  const badge = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), kmat('#ffd700', { metalness: 0.7, roughness: 0.25 }));
  badge.position.set(0, 0.38, 0.25);
  head.add(badge);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 14), kmat('#c9ced6', { metalness: 0.8, roughness: 0.25 }));
  ring.position.set(0.34, 0.45, 0.3);
  g.add(ring);
  for (let i = 0; i < 3; i++) g.add(rbox(0.03, 0.12, 0.02, '#c9ced6', 0.3 + i * 0.04, 0.33, 0.3));
  for (const c of g.children) c.position.y += 0.22; // he floats a little
  g.userData.head = head;
  return g;
}

// The Jawn: a fuzzy blob nobody can describe.
function buildBlob(d) {
  const g = new THREE.Group();
  const fur = kmat(d.skin, { roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 2), fur);
  body.position.y = 0.55;
  body.scale.set(1, 0.95, 1);
  g.add(body);
  const tuftGeo = new THREE.ConeGeometry(0.07, 0.22, 5);
  const dir = new THREE.Vector3();
  for (let i = 0; i < 46; i++) {
    const y = 1 - (i / 45) * 1.6;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    dir.set(Math.cos(a) * r, y, Math.sin(a) * r).normalize();
    const t = new THREE.Mesh(tuftGeo, i % 3 ? fur : kmat('#4fb84b', { roughness: 0.9 }));
    t.position.set(dir.x * 0.5, 0.55 + dir.y * 0.48, dir.z * 0.5);
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(t);
  }
  const head = new THREE.Group();
  head.position.y = 0.7;
  g.add(head);
  [[-0.16, 0.12], [0.16, 0.1]].forEach(([x, sz]) => {
    const white = new THREE.Mesh(new THREE.SphereGeometry(sz, 14, 12), kmat('#ffffff'));
    white.position.set(x, 0.05, 0.42);
    head.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(sz * 0.45, 10, 8), kmat('#151515'));
    pupil.position.set(x + (x > 0 ? -0.02 : 0.03), 0.05, 0.42 + sz * 0.85);
    head.add(pupil);
  });
  const mouth = rbox(0.16, 0.035, 0.03, '#2a1a10', 0, -0.13, 0.46);
  head.add(mouth);
  g.userData.head = head;
  return g;
}

export function buildDriver(d) {
  if (d.special === 'pigeon') return buildPigeon();
  if (d.special === 'ghost') return buildGhost();
  if (d.special === 'blob') return buildBlob(d);
  const g = new THREE.Group();
  const torso = rbox(0.55, 0.6, 0.38, d.shirt, 0, 0.3, 0);
  g.add(torso);
  if (d.id === 'joey') g.add(rbox(0.5, 0.45, 0.02, '#ffffff', 0, 0.25, 0.2)); // apron
  if (d.id === 'marge') g.add(rbox(0.56, 0.2, 0.39, '#f2c230', 0, 0.42, 0)); // safety stripe
  if (d.id === 'kiki') {
    // Paint splats on her overalls
    [['#ff7ab8', -0.15, 0.4], ['#ffcc22', 0.12, 0.22], ['#7a2bd1', 0.05, 0.48], ['#ffffff', -0.08, 0.15]].forEach(([c, x, y]) => g.add(rbox(0.09, 0.07, 0.02, c, x, y, 0.2)));
  }
  if (d.id === 'tricorn') {
    g.add(rbox(0.16, 0.2, 0.03, '#ffffff', 0, 0.48, 0.2)); // cravat
    [0.2, 0.32].forEach((y) => g.add(rbox(0.04, 0.04, 0.02, '#ffd700', 0.12, y, 0.2)));
  }
  if (d.id === 'rowan') g.add(rbox(0.56, 0.08, 0.39, '#ffffff', 0, 0.48, 0)); // crew stripe
  if (d.id === 'bree') {
    g.add(rbox(0.3, 0.12, 0.02, '#ffffff', 0, 0.38, 0.2)); // GUARD patch
    const whistle = rbox(0.06, 0.05, 0.08, '#f2c230', 0.05, 0.52, 0.24);
    g.add(whistle);
  }
  if (d.id === 'kid') {
    // Hoodie hood and a little KK on the chest.
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.09, 8, 16), kmat(d.shirt));
    hood.position.set(0, 0.62, -0.12);
    hood.rotation.x = 1.2;
    g.add(hood);
    g.add(rbox(0.2, 0.1, 0.02, '#ffffff', 0, 0.42, 0.2));
  }
  if (d.id === 'sal') {
    [-1, 1].forEach((s) => {
      const cape = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.12, 10), kmat('#ffcc22'));
      cape.position.set(s * 0.45, 0.35, -0.1);
      cape.rotation.z = s * 0.9;
      g.add(cape);
    });
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), kmat(d.skin));
  head.position.y = 0.86;
  g.add(head);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), kmat('#151515'));
    eye.position.set(s * 0.1, 0.04, 0.25);
    head.add(eye);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6), kmat(d.shirt));
    arm.position.set(s * 0.32, 0.35, 0.25);
    arm.rotation.x = Math.PI / 2.6;
    g.add(arm);
    const hand = d.id === 'kid'
      ? new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), kmat('#d42a2a'))
      : new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), kmat(d.skin));
    hand.position.set(s * 0.25, 0.25, 0.5);
    g.add(hand);
  });
  const mouth = rbox(0.12, 0.03, 0.02, '#6b2a2a', 0, -0.1, 0.27);
  head.add(mouth);
  addHat(head, d);
  g.userData.head = head;
  return g;
}

// ---------- Karts ----------
function wheel(type) {
  if (type === 'bottlecap') {
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 21), kmat('#c9ced6', { metalness: 0.7, roughness: 0.3 }));
    cap.rotation.z = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.23, 18), kmat('#d42a2a'));
    face.rotation.z = Math.PI / 2;
    g.add(cap, face);
    return g;
  }
  if (type === 'sneaker') {
    const g = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20), kmat('#f4f4f4'));
    sole.rotation.z = Math.PI / 2;
    const tread = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 20), kmat('#ff3fa4'));
    tread.rotation.y = Math.PI / 2;
    g.add(sole, tread);
    return g;
  }
  if (type === 'hubcap') {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 24), kmat('#3a3a3a'));
    tire.rotation.z = Math.PI / 2;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), kmat('#e8eef5', { metalness: 0.9, roughness: 0.15 }));
    dome.scale.y = 0.4;
    dome.rotation.z = -Math.PI / 2;
    dome.position.x = 0.13;
    const dome2 = dome.clone();
    dome2.rotation.z = Math.PI / 2;
    dome2.position.x = -0.13;
    g.add(tire, dome, dome2);
    return g;
  }
  if (type === 'cobble') {
    const g = new THREE.Group();
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 9), kmat('#8a7f72', { roughness: 0.95 }));
    roll.rotation.z = Math.PI / 2;
    g.add(roll);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      g.add(rbox(0.32, 0.06, 0.06, '#5f574d', 0, Math.sin(a) * 0.35, Math.cos(a) * 0.35));
    }
    return g;
  }
  if (type === 'pretzel') {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.13, 12, 24), kmat('#a8642a'));
    w.rotation.y = Math.PI / 2;
    const g = new THREE.Group();
    g.add(w);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const salt = rbox(0.07, 0.07, 0.07, '#ffffff', 0, Math.sin(a) * 0.28, Math.cos(a) * 0.28);
      salt.position.x = 0.12;
      g.add(salt);
    }
    return g;
  }
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 24), kmat('#3a3a3a'));
  w.rotation.z = Math.PI / 2;
  if (type === 'whitewall') {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.27, 24), kmat('#f4f4f4'));
    wall.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.29, 16), kmat('#c9ced6', { metalness: 0.8, roughness: 0.2 }));
    hub.rotation.z = Math.PI / 2;
    const g = new THREE.Group();
    g.add(w, wall, hub);
    return g;
  }
  const gold = type === 'gold';
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.28, 8), gold ? kmat('#ffd700', { metalness: 0.8, roughness: 0.2 }) : kmat('#6b6b6b'));
  rim.rotation.z = Math.PI / 2;
  const g = new THREE.Group();
  g.add(w, rim);
  return g;
}

function stripedTexture(a, b, n = 8) {
  return canvasTexture(256, 64, (g, w, h) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect((i * w) / n, 0, w / n + 1, h);
    }
  });
}

// ---------- Toppers: fold flat on the kart, pop open on big jumps ----------
function buildTopper(type, paint) {
  const g = new THREE.Group();
  if (type === 'awning') {
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.6),
      new THREE.MeshStandardMaterial({ envMap: kartEnv, envMapIntensity: 0.6, roughness: 0.6, map: stripedTexture(paint, '#ffffff', 10), side: THREE.DoubleSide }),
    );
    cloth.rotation.x = -Math.PI / 2 + 0.15;
    g.add(cloth);
    for (const sd of [-1, 1]) g.add(rbox(0.04, 0.04, 1.6, '#c0c0c0', sd * 1.1, 0, 0));
  } else if (type === 'pizza') {
    g.add(rbox(1.8, 0.08, 1.8, '#d9b98a', 0, 0, 0));
    const lid = rbox(1.8, 0.05, 1.8, '#e8cfa3', 0, 0.05, 0);
    g.add(lid);
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.04, 20), kmat('#f2b53a'));
    pie.position.y = 0.07;
    g.add(pie);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 10), kmat('#b8322a'));
      pep.position.set(Math.sin(a) * 0.45, 0.1, Math.cos(a) * 0.45);
      g.add(pep);
    }
  } else if (type === 'fan') {
    const cols = ['#ffd23f', '#ff3fa4', '#3fd0ff', '#7a2bd1', '#1e8a4c', '#ff8a1a', '#ffffff'];
    cols.forEach((c, i) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.5, 5), kmat(c));
      const a = -1.3 + (i / 6) * 2.6;
      f.position.set(Math.sin(a) * 0.7, Math.cos(a) * 0.7, 0);
      f.rotation.z = -a;
      g.add(f);
    });
    g.rotation.x = -1.1;
  } else if (type === 'parasail') {
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.3), kmat(paint, { side: THREE.DoubleSide }));
    canopy.scale.set(1.2, 0.6, 0.8);
    canopy.position.y = -0.2;
    g.add(canopy);
    for (const sd of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), kmat('#9aa0aa'));
      wing.scale.set(1.6, 0.15, 0.6);
      wing.position.set(sd * 1.5, 0, 0);
      wing.rotation.z = sd * -0.25;
      g.add(wing);
    }
  }
  return g;
}

export function buildKart(spec) {
  // spec: { kart, wheels, paint, driver, plate }
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const paint = spec.paint || '#d9452b';
  let seatY = 0.55;
  let seatZ = -0.25;

  switch (spec.kart) {
    case 'hoagie': {
      const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.6, 10, 20), kmat('#d9a35b'));
      roll.rotation.x = Math.PI / 2;
      roll.scale.set(1.15, 1, 0.75);
      roll.position.y = 0.55;
      body.add(roll);
      const lettuce = rbox(1.5, 0.12, 2.2, '#5bbf3a', 0, 0.62, 0);
      body.add(lettuce);
      for (let i = -2; i <= 2; i++) {
        const tom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 10), kmat('#d93a2b'));
        tom.rotation.z = Math.PI / 2;
        tom.position.set(i % 2 ? 0.74 : -0.74, 0.66, i * 0.4);
        body.add(tom);
      }
      const stripe = rbox(1.45, 0.08, 0.5, paint, 0, 0.98, 0.95);
      body.add(stripe);
      seatY = 0.75;
      break;
    }
    case 'icecart': {
      const cart = rbox(1.5, 0.7, 2.2, '#f7f7f7', 0, 0.6, 0);
      body.add(cart);
      body.add(rbox(1.52, 0.18, 2.22, paint, 0, 0.75, 0));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.12, 10), kmat('#bbbbbb'));
      pole.position.set(0, 1.55, -0.9);
      body.add(pole);
      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(1.2, 0.5, 12, 1, true),
        new THREE.MeshStandardMaterial({ envMap: kartEnv, envMapIntensity: 0.6, roughness: 0.5, map: stripedTexture(paint, '#ffffff', 12), side: THREE.DoubleSide }),
      );
      umb.position.set(0, 2.45, -0.9);
      body.add(umb);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 12), kmat('#ff7ab8'));
      lid.position.set(0.45, 1.0, 0.7);
      body.add(lid);
      seatY = 0.8;
      seatZ = -0.35;
      break;
    }
    case 'ring': {
      // A boxing ring: canvas floor, corner posts, three ropes.
      body.add(rbox(1.7, 0.4, 2.5, '#2a2a2a', 0, 0.45, 0));
      body.add(rbox(1.66, 0.06, 2.46, paint, 0, 0.68, 0));
      const ropes = ['#d42a2a', '#ffffff', '#2b6cd1'];
      for (const [px, pz] of [[-0.78, -1.18], [0.78, -1.18], [-0.78, 1.18], [0.78, 1.18]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 8), kmat('#c0c0c0', { metalness: 0.7, roughness: 0.3 }));
        post.position.set(px, 1.05, pz);
        body.add(post);
        body.add(rbox(0.14, 0.2, 0.14, pz > 0 ? '#d42a2a' : '#2b6cd1', px, 1.25, pz));
      }
      ropes.forEach((c, i) => {
        const y = 0.85 + i * 0.17;
        body.add(rbox(1.56, 0.035, 0.035, c, 0, y, 1.18));
        for (const sx of [-0.78, 0.78]) body.add(rbox(0.035, 0.035, 2.36, c, sx, y, 0));
      });
      seatY = 0.72;
      break;
    }
    case 'bus': {
      const shell = rbox(1.6, 1.15, 2.7, '#f2e6c9', 0, 0.85, 0);
      body.add(shell);
      body.add(rbox(1.62, 0.22, 2.72, paint, 0, 0.6, 0));
      body.add(rbox(1.62, 0.3, 1.6, '#24333f', 0, 1.15, 0.3));
      const route = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.28), new THREE.MeshBasicMaterial({ map: textTexture('JAWN', { bg: '#111', fg: '#ffb000', w: 256, h: 64, font: 'bold 48px monospace' }) }));
      route.position.set(0, 1.27, 1.36);
      body.add(route);
      seatY = 0.95;
      seatZ = -0.45;
      break;
    }
    case 'stoop': {
      // A rowhome front: brick base, marble steps, porch light and awning.
      body.add(rbox(1.6, 0.5, 2.5, '#9c3b2a', 0, 0.5, 0));
      body.add(rbox(1.62, 0.1, 2.52, paint, 0, 0.78, 0));
      for (let i = 0; i < 3; i++) body.add(rbox(1.2, 0.16, 0.3, '#f2f0ea', 0, 0.85 + i * 0.16, 1.05 - i * 0.3));
      const door = rbox(0.9, 1.1, 0.12, '#9c3b2a', 0, 1.15, -1.15);
      body.add(door);
      body.add(rbox(0.5, 0.75, 0.04, paint, 0, 1.12, -1.08));
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), kmat('#ffe9a8', { emissive: '#ffcf5a', emissiveIntensity: 0.8 }));
      light.position.set(0.38, 1.55, -1.02);
      body.add(light);
      const awn = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 0.55),
        new THREE.MeshStandardMaterial({ envMap: kartEnv, envMapIntensity: 0.6, roughness: 0.6, map: stripedTexture(paint, '#ffffff', 8), side: THREE.DoubleSide }),
      );
      awn.position.set(0, 1.78, -0.9);
      awn.rotation.x = -1.0;
      body.add(awn);
      seatY = 0.82;
      seatZ = -0.4;
      break;
    }
    case 'shell': {
      // A long, skinny rowing shell with oars out as wings.
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 2.6, 8, 16), kmat('#f4f4f4'));
      hull.rotation.x = Math.PI / 2;
      hull.scale.set(1.2, 1, 0.55);
      hull.position.y = 0.55;
      body.add(hull);
      body.add(rbox(0.9, 0.06, 3.0, paint, 0, 0.78, 0));
      for (const sd of [-1, 1]) {
        const rig = rbox(0.8, 0.04, 0.05, '#c0c0c0', sd * 0.75, 0.85, -0.1);
        body.add(rig);
        const oar = rbox(1.4, 0.05, 0.06, '#2a2a2a', sd * 1.3, 0.75, -0.1);
        oar.rotation.z = sd * 0.25;
        body.add(oar);
        const blade = rbox(0.35, 0.04, 0.18, paint, sd * 1.95, 0.58, -0.1);
        body.add(blade);
      }
      seatY = 0.72;
      break;
    }
    case 'trolley': {
      // A little green streetcar with a trolley pole.
      body.add(rbox(1.55, 1.0, 2.7, '#2e6b3c', 0, 0.85, 0));
      body.add(rbox(1.57, 0.14, 2.72, '#f2e0a0', 0, 1.0, 0));
      body.add(rbox(1.57, 0.32, 1.7, '#24333f', 0, 1.15, 0.25));
      body.add(rbox(1.65, 0.1, 2.8, '#7a1f1f', 0, 1.4, 0));
      body.add(rbox(1.0, 0.18, 0.06, '#111111', 0, 0.62, 1.37));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), kmat('#333333'));
      pole.position.set(0, 2.0, -0.6);
      pole.rotation.x = -0.6;
      body.add(pole);
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), kmat('#bfe8ff', { emissive: '#bfe8ff', emissiveIntensity: 1.2 }));
      spark.position.set(0, 2.62, -1.05);
      body.add(spark);
      seatY = 0.95;
      seatZ = -0.45;
      break;
    }
    case 'pwagon': {
      // A wooden vendor wagon stacked with soft pretzels.
      body.add(rbox(1.5, 0.55, 2.3, '#8b5a2b', 0, 0.55, 0));
      body.add(rbox(1.52, 0.12, 2.32, paint, 0, 0.82, 0));
      body.add(rbox(1.3, 0.04, 0.9, '#5a3a1a', 0, 0.9, 0.65));
      for (let i = 0; i < 6; i++) {
        const pz = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.07, 8, 14), kmat('#a8642a'));
        pz.rotation.x = Math.PI / 2;
        pz.position.set(-0.4 + (i % 3) * 0.4, 0.98 + Math.floor(i / 3) * 0.12, 0.5 + (i % 2) * 0.25);
        body.add(pz);
      }
      const handle = rbox(0.06, 0.06, 0.9, '#5a3a1a', 0, 0.9, 1.5);
      handle.rotation.x = 0.4;
      body.add(handle);
      seatY = 0.72;
      seatZ = -0.4;
      break;
    }
    case 'float': {
      // A Mummer parade float: sequins, mirrors and a crest of feathers.
      body.add(rbox(1.7, 0.5, 2.6, paint, 0, 0.5, 0));
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.35, 20, 1, true), kmat('#ffd700', { metalness: 0.8, roughness: 0.2, side: THREE.DoubleSide }));
      skirt.scale.set(0.72, 1, 1.07);
      skirt.position.y = 0.38;
      body.add(skirt);
      for (let i = 0; i < 10; i++) {
        const m = rbox(0.12, 0.12, 0.02, '#e8f6ff', 0, 0, 0);
        const a = (i / 10) * Math.PI * 2;
        m.position.set(Math.sin(a) * 0.86, 0.6, Math.cos(a) * 1.3);
        m.rotation.y = a;
        m.material = kmat('#e8f6ff', { metalness: 1, roughness: 0.05 });
        body.add(m);
      }
      const cols = ['#ff3fa4', '#ffd23f', '#3fd0ff', '#7a2bd1', '#1e8a4c'];
      cols.forEach((c, i) => {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 1.1, 5), kmat(c));
        const a = (i - 2) * 0.35;
        f.position.set(Math.sin(a) * 0.5, 1.3, 1.0);
        f.rotation.z = -a;
        body.add(f);
      });
      seatY = 0.75;
      break;
    }
    case 'coach': {
      // A colonial carriage with a tricorn on the hood.
      body.add(rbox(1.5, 0.4, 2.5, '#1a1a1a', 0, 0.5, 0));
      body.add(rbox(1.45, 0.85, 1.3, paint, 0, 1.05, -0.5));
      body.add(rbox(1.47, 0.35, 0.9, '#24333f', 0, 1.2, -0.5));
      body.add(rbox(1.52, 0.08, 1.35, '#ffd700', 0, 1.5, -0.5));
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 8), kmat('#ffe9a8', { emissive: '#ffcf5a', emissiveIntensity: 0.7 }));
      for (const sd of [-1, 1]) { const l = lamp.clone(); l.position.set(sd * 0.8, 1.0, 0.25); body.add(l); }
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 3), kmat('#1b1b1b'));
      hat.position.set(0, 0.76, 0.85);
      body.add(hat);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 10), kmat('#1b1b1b'));
      crown.position.set(0, 0.88, 0.85);
      body.add(crown);
      seatY = 0.75;
      seatZ = 0.1;
      break;
    }
    default: {
      // Flattop grill
      const base = rbox(1.6, 0.4, 2.5, paint, 0, 0.45, 0);
      body.add(base);
      body.add(rbox(1.5, 0.08, 1.0, '#2a2a2a', 0, 0.7, 0.65));
      for (let i = 0; i < 6; i++) {
        body.add(rbox(0.18, 0.06, 0.12, i % 2 ? '#8b5a2b' : '#f2e0a0', -0.5 + i * 0.2, 0.77, 0.55 + (i % 3) * 0.15));
      }
      body.add(rbox(1.62, 0.12, 0.14, '#c0c0c0', 0, 0.62, 1.26));
      const spat = rbox(0.08, 0.04, 0.6, '#c0c0c0', 0.65, 0.95, -0.7);
      spat.rotation.x = -0.6;
      body.add(spat);
      seatY = 0.62;
    }
  }

  // Seat and steering wheel
  body.add(rbox(0.7, 0.25, 0.6, '#222', 0, seatY - 0.05, seatZ - 0.2));
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12), kmat('#111'));
  steer.position.set(0, seatY + 0.3, seatZ + 0.62);
  steer.rotation.x = -1.15;
  body.add(steer);

  // Plate
  if (spec.plate) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), new THREE.MeshBasicMaterial({ map: textTexture(spec.plate.toUpperCase(), { w: 256, h: 80, bg: '#f4f4ff', fg: '#1a2a6a', font: 'bold 44px monospace' }) }));
    plate.position.set(0, 0.45, -1.32);
    plate.rotation.y = Math.PI;
    body.add(plate);
  }

  const wheels = [];
  [[-0.8, 0.85], [0.8, 0.85], [-0.8, -0.85], [0.8, -0.85]].forEach(([x, z]) => {
    const w = wheel(spec.wheels);
    w.position.set(x, 0.35, z);
    g.add(w);
    wheels.push(w);
  });

  const driver = buildDriver(spec.driver);
  driver.position.set(0, seatY, seatZ);
  body.add(driver);

  // Topper: folded flat behind the driver until a big jump.
  let topper = null;
  if (spec.topper && spec.topper !== 'none') {
    topper = new THREE.Group();
    topper.add(buildTopper(spec.topper, paint));
    topper.position.set(0, seatY + 1.25, seatZ - 0.45);
    topper.scale.setScalar(0.3);
    topper.userData.openY = seatY + 2.0;
    topper.userData.foldY = seatY + 1.25;
    body.add(topper);
  }

  // Blob shadow
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.3, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  g.traverse((o) => { if (o.isMesh && o !== shadow) o.castShadow = true; });
  g.userData = { body, wheels, driver, shadow, seatY, topper };
  return g;
}

// ---------- Props ----------
export function buildBag() {
  const g = new THREE.Group();
  const bag = box(1.0, 1.2, 0.7, '#b88a52', 0, 0.6, 0);
  g.add(bag);
  const top = box(1.02, 0.2, 0.72, '#a07443', 0, 1.25, 0);
  top.rotation.z = 0.08;
  g.add(top);
  const q = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: textTexture('?', { w: 128, h: 128, bg: '#b88a52', fg: '#ffffff', font: 'bold 110px sans-serif' }) }));
  q.position.set(0, 0.65, 0.36);
  g.add(q);
  const q2 = q.clone();
  q2.position.z = -0.36;
  q2.rotation.y = Math.PI;
  g.add(q2);
  return g;
}

let tokenGeo;
export function buildToken() {
  tokenGeo ||= new THREE.TorusGeometry(0.35, 0.12, 6, 14);
  const m = new THREE.Mesh(tokenGeo, mat('#e8b923', { emissive: '#5a3d00' }));
  return m;
}

export function buildBell() {
  const g = new THREE.Group();
  const pts = [];
  const prof = [[0.05, 2.1], [0.5, 2.05], [0.7, 1.8], [0.75, 1.3], [0.85, 0.8], [1.05, 0.35], [1.2, 0.05], [1.12, 0]];
  prof.forEach(([r, y]) => pts.push(new THREE.Vector2(r, y)));
  const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshLambertMaterial({ color: '#8a5a2b', side: THREE.DoubleSide, emissive: '#1a0d00' }));
  bell.position.y = -2.1;
  const crack = box(0.06, 1.2, 0.05, '#1a0f05', 0.3, -0.9, 0.9);
  crack.rotation.z = 0.15;
  const pivot = new THREE.Group();
  pivot.position.y = 5;
  pivot.add(bell, crack);
  const yoke = box(2.6, 0.45, 0.6, '#4a2f1a', 0, 0.2, 0);
  pivot.add(yoke);
  g.add(pivot);
  g.add(box(0.4, 5.6, 0.4, '#3a2414', -1.6, 2.8, 0));
  g.add(box(0.4, 5.6, 0.4, '#3a2414', 1.6, 2.8, 0));
  g.add(box(3.8, 0.4, 0.6, '#3a2414', 0, 5.4, 0));
  g.add(box(4.4, 0.3, 2.4, '#999999', 0, 0.15, 0));
  g.userData.pivot = pivot;
  return g;
}

export function flagTexture() {
  return canvasTexture(390, 256, (g, w, h) => {
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#b22234';
      g.fillRect(0, (i * h) / 13, w, h / 13 + 1);
    }
    const cw = w * 0.42;
    const ch = (h * 7) / 13;
    g.fillStyle = '#3c3b6e';
    g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const x = cw / 2 + Math.cos(a) * ch * 0.34;
      const y = ch / 2 + Math.sin(a) * ch * 0.34;
      star(g, x, y, 9);
    }
  });
}

function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

// Betsy Ross, the colonial flag-maker, waves the finish flag.
export function buildBetsy() {
  const g = new THREE.Group();
  const dress = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.2, 12), mat('#3c5a8a'));
  dress.position.y = 1.1;
  g.add(dress);
  const apron = box(0.9, 1.2, 0.05, '#f5f0e6', 0, 0.9, 0.5);
  apron.rotation.x = -0.35;
  g.add(apron);
  g.add(box(0.7, 0.6, 0.45, '#3c5a8a', 0, 2.3, 0));
  const shawl = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.45, 10), mat('#f5f0e6'));
  shawl.position.y = 2.5;
  g.add(shawl);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), mat('#f1c9a5'));
  head.position.y = 2.95;
  g.add(head);
  const bonnet = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mat('#ffffff'));
  bonnet.position.y = 3.0;
  bonnet.rotation.x = -0.3;
  g.add(bonnet);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), mat('#151515'));
    eye.position.set(s * 0.11, 3.0, 0.29);
    g.add(eye);
  });
  const arm = new THREE.Group();
  arm.position.set(0.45, 2.45, 0);
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 6), mat('#3c5a8a'));
  upper.position.y = 0.35;
  arm.add(upper);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), mat('#6b4a2a'));
  pole.position.set(0, 1.6, 0);
  arm.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.3, 10, 1), new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
  flag.position.set(1.0, 2.5, 0);
  arm.add(flag);
  arm.rotation.z = -0.3;
  g.add(arm);
  g.userData = { arm, flag, base: flag.geometry.attributes.position.array.slice() };
  return g;
}

export function waveFlag(betsy, t, energy) {
  const { arm, flag, base } = betsy.userData;
  arm.rotation.z = -0.3 + Math.sin(t * (2 + energy * 6)) * (0.15 + energy * 0.5);
  const pos = flag.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3];
    pos.array[i * 3 + 2] = Math.sin(x * 3 + t * 8) * 0.12 * (x + 1);
  }
  pos.needsUpdate = true;
}

export function buildCar(color) {
  const g = new THREE.Group();
  g.add(rbox(2.0, 0.8, 4.4, color, 0, 0.7, 0));
  g.add(rbox(1.8, 0.7, 2.2, color, 0, 1.4, -0.2));
  g.add(rbox(1.82, 0.5, 2.0, '#2a3a4a', 0, 1.45, -0.2));
  [[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.4], [0.95, -1.4]].forEach(([x, z]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 10), kmat('#1a1a1a'));
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.38, z);
    g.add(w);
  });
  return g;
}

export function buildBus() {
  const g = new THREE.Group();
  g.add(rbox(3.0, 2.9, 12, '#f2e6c9', 0, 1.9, 0));
  g.add(rbox(3.02, 0.5, 12.02, '#8a1f2b', 0, 1.1, 0));
  g.add(rbox(3.04, 0.9, 10, '#24333f', 0, 2.5, -0.5));
  g.add(rbox(2.6, 0.9, 0.05, '#24333f', 0, 2.4, 6.01));
  const route = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), new THREE.MeshBasicMaterial({ map: textTexture('47 JAWN', { bg: '#111', fg: '#ffb000', w: 512, h: 96, font: 'bold 70px monospace' }) }));
  route.position.set(0, 3.15, 6.02);
  g.add(route);
  [[-1.4, 4], [1.4, 4], [-1.4, -4], [1.4, -4]].forEach(([x, z]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), kmat('#1a1a1a'));
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.55, z);
    g.add(w);
  });
  return g;
}

export function buildPigeonFlock() {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat('#8a8f99'));
    b.scale.set(1, 0.8, 1.4);
    p.add(b);
    [-1, 1].forEach((s) => {
      const w = box(0.5, 0.04, 0.25, '#9aa0aa', s * 0.3, 0.05, 0);
      w.userData.side = s;
      p.add(w);
    });
    p.position.set((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3);
    p.userData.phase = Math.random() * 6;
    g.add(p);
  }
  return g;
}

// ---------- Jump-out street characters ----------
// Cartoon zombie: green, goofy, arms out. Pure monster-movie silliness.
export function buildZombie() {
  const g = new THREE.Group();
  const shirts = ['#6b5a8a', '#8a5a3c', '#4f6f8f', '#7a7a52'];
  const shirt = shirts[Math.floor(Math.random() * shirts.length)];
  const skin = '#8fc26a';
  const legs = [];
  [-1, 1].forEach((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.17, 0.85, 0);
    const leg = rbox(0.2, 0.8, 0.22, '#3d3a4a', 0, -0.4, 0);
    hip.add(leg);
    hip.add(rbox(0.24, 0.14, 0.36, '#2a2a2a', 0, -0.8, 0.06));
    g.add(hip);
    legs.push(hip);
  });
  const body = new THREE.Group();
  body.position.y = 0.85;
  g.add(body);
  body.add(rbox(0.62, 0.72, 0.4, shirt, 0, 0.38, 0));
  // Torn shirt hem
  for (let i = 0; i < 4; i++) body.add(rbox(0.14, 0.12, 0.41, shirt, -0.22 + i * 0.15, 0.0 - (i % 2) * 0.06, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), kmat(skin));
  head.position.y = 1.0;
  head.scale.set(1, 1.08, 1);
  body.add(head);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(s < 0 ? 0.085 : 0.06, 12, 10), kmat('#ffffff'));
    eye.position.set(s * 0.11, 0.06, 0.25);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), kmat('#111111'));
    pupil.position.set(0, 0, s < 0 ? 0.075 : 0.05);
    eye.add(pupil);
  });
  head.add(rbox(0.2, 0.07, 0.03, '#3b1d1d', 0, -0.13, 0.27));
  head.add(rbox(0.05, 0.06, 0.02, '#ffffff', 0.04, -0.1, 0.285));
  head.add(rbox(0.26, 0.08, 0.26, '#3a2a1a', 0, 0.24, -0.02)); // messy hair
  const arms = [];
  [-1, 1].forEach((s) => {
    const sh = new THREE.Group();
    sh.position.set(s * 0.38, 0.65, 0);
    sh.rotation.x = -Math.PI / 2 + 0.15;
    sh.add(rbox(0.16, 0.7, 0.16, shirt, 0, -0.3, 0));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), kmat(skin));
    hand.position.y = -0.7;
    sh.add(hand);
    body.add(sh);
    arms.push(sh);
  });
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legs, arms, body, head, kind: 'zombie' };
  return g;
}

// A New Year's Day strutter: sequins, a giant feathered back-piece and a parasol.
export function buildMummer() {
  const g = new THREE.Group();
  const palettes = [['#ff3fa4', '#ffd23f', '#3fd0ff'], ['#7a3fff', '#3fff9a', '#ffd23f'], ['#ff7a1a', '#ffffff', '#1a8cff']];
  const [a, b, c] = palettes[Math.floor(Math.random() * palettes.length)];
  const shiny = (col) => kmat(col, { metalness: 0.6, roughness: 0.25 });
  const legs = [];
  [-1, 1].forEach((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.16, 0.85, 0);
    hip.add(rbox(0.2, 0.8, 0.22, shiny(b), 0, -0.4, 0));
    hip.add(rbox(0.24, 0.14, 0.36, '#ffffff', 0, -0.8, 0.06));
    g.add(hip);
    legs.push(hip);
  });
  const body = new THREE.Group();
  body.position.y = 0.85;
  g.add(body);
  // Bell-shaped sequin skirt and jacket
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.55, 0.45, 16), shiny(a));
  skirt.position.y = 0.05;
  body.add(skirt);
  body.add(rbox(0.6, 0.6, 0.4, shiny(a), 0, 0.5, 0));
  body.add(rbox(0.62, 0.1, 0.42, shiny(b), 0, 0.3, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), kmat('#f2c9a0'));
  head.position.y = 1.02;
  body.add(head);
  // Painted face and a big grin
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), kmat('#111111'));
    eye.position.set(s * 0.09, 0.05, 0.23);
    head.add(eye);
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), kmat('#ff5a7a'));
    cheek.position.set(s * 0.15, -0.04, 0.22);
    cheek.rotation.y = s * 0.5;
    head.add(cheek);
  });
  head.add(rbox(0.16, 0.05, 0.03, '#b0202a', 0, -0.1, 0.23));
  // Feathered headdress
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 8), kmat([a, b, c][i % 3]));
    const ang = (i - 3) * 0.28;
    f.position.set(Math.sin(ang) * 0.25, 0.45 + Math.cos(ang) * 0.2, -0.05);
    f.rotation.z = -ang;
    head.add(f);
  }
  // Giant fan back-piece
  const fan = new THREE.Group();
  fan.position.set(0, 0.6, -0.3);
  for (let i = 0; i < 11; i++) {
    const ang = (i - 5) * 0.27;
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.9, 8), shiny([a, b, c][i % 3]));
    plume.position.set(Math.sin(ang) * 0.95, Math.cos(ang) * 0.95, 0);
    plume.rotation.z = -ang;
    fan.add(plume);
  }
  body.add(fan);
  const arms = [];
  [-1, 1].forEach((s) => {
    const sh = new THREE.Group();
    sh.position.set(s * 0.38, 0.7, 0);
    sh.rotation.z = s * 2.3; // arms up, strutting
    sh.add(rbox(0.15, 0.6, 0.15, shiny(b), 0, -0.3, 0));
    body.add(sh);
    arms.push(sh);
  });
  // Parasol in the right hand
  const parasol = new THREE.Group();
  parasol.position.set(0, -0.62, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), kmat('#dddddd'));
  pole.position.y = -0.4;
  parasol.add(pole);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.3, 12), shiny(c));
  canopy.position.y = -0.95;
  canopy.rotation.x = Math.PI;
  parasol.add(canopy);
  arms[1].add(parasol);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legs, arms, body, head, fan, kind: 'mummer' };
  return g;
}

// A jolly guy in a red suit, out for a jog. Purely generic holiday Santa.
export function buildSanta() {
  const g = new THREE.Group();
  const red = '#d42a2a';
  const legs = [];
  [-1, 1].forEach((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.2, 0.8, 0);
    hip.add(rbox(0.24, 0.6, 0.26, red, 0, -0.3, 0));
    hip.add(rbox(0.28, 0.3, 0.4, '#151515', 0, -0.68, 0.05));
    g.add(hip);
    legs.push(hip);
  });
  const body = new THREE.Group();
  body.position.y = 0.8;
  g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 18), kmat(red));
  belly.scale.set(1, 1.05, 0.9);
  belly.position.y = 0.45;
  body.add(belly);
  body.add(rbox(1.0, 0.16, 0.95, '#151515', 0, 0.3, 0)); // belt
  body.add(rbox(0.22, 0.2, 0.05, '#ffd23f', 0, 0.3, 0.5)); // buckle
  body.add(rbox(0.16, 0.7, 0.05, '#ffffff', 0, 0.55, 0.49)); // fur trim
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), kmat('#f2c9a0'));
  head.position.y = 1.2;
  body.add(head);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), kmat('#ffffff'));
  beard.scale.set(1.05, 1.1, 0.7);
  beard.position.set(0, -0.15, 0.1);
  head.add(beard);
  head.add(rbox(0.3, 0.08, 0.06, '#ffffff', 0, 0.02, 0.27)); // mustache
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), kmat('#e88a7a'));
  nose.position.set(0, 0.08, 0.3);
  head.add(nose);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), kmat('#111111'));
    eye.position.set(s * 0.1, 0.15, 0.26);
    head.add(eye);
  });
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 20), kmat('#ffffff'));
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 0.2;
  head.add(brim);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 16), kmat(red));
  hat.position.set(0, 0.48, -0.08);
  hat.rotation.x = -0.4;
  head.add(hat);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), kmat('#ffffff'));
  pom.position.set(0, 0.74, -0.22);
  head.add(pom);
  const arms = [];
  [-1, 1].forEach((s) => {
    const sh = new THREE.Group();
    sh.position.set(s * 0.55, 0.75, 0);
    sh.add(rbox(0.2, 0.6, 0.2, red, 0, -0.28, 0));
    const mitt = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), kmat('#151515'));
    mitt.position.y = -0.62;
    sh.add(mitt);
    body.add(sh);
    arms.push(sh);
  });
  g.scale.setScalar(1.2);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legs, arms, body, head, kind: 'santa' };
  return g;
}

export function buildSnowball() {
  return new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), kmat('#f4fbff'));
}

// A wooden produce crate heaped with something colorful.
export function buildCrate(fill = '#d9452b') {
  const g = new THREE.Group();
  const wood = mat('#b5854a');
  const slatDark = mat('#8a5f30');
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0), wood);
  base.position.y = 0;
  g.add(base);
  for (const y of [-0.2, 0.2]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.02), slatDark);
    slat.position.y = y;
    g.add(slat);
  }
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mat(fill));
    p.position.set(-0.45 + (i % 3) * 0.45, 0.52, i < 3 ? -0.22 : 0.22);
    g.add(p);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
