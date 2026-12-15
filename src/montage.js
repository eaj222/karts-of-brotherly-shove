// The training montage: unlocked by finishing a cup on Whiz Wit. Your driver
// trains around the city in a few quick scenes, with a drum-and-brass beat.
import * as THREE from 'three';
import { mat, box, buildDriver, buildBus, buildKart, buildPigeonFlock } from './models.js';

const SCENE_LEN = 2.6;

function stoop() {
  const g = new THREE.Group();
  g.add(box(8, 7, 1, '#8f3b2a', 0, 3.5, -2));
  g.add(box(1.6, 2.6, 0.1, '#2b5a3a', 0, 1.9, -1.45));
  for (let i = 0; i < 4; i++) g.add(box(2.6, 0.3, 0.6, '#f2f0ea', 0, 0.15 + i * 0.3, 0.3 - i * 0.45));
  return g;
}

function grill() {
  const g = new THREE.Group();
  g.add(box(3, 1.1, 1.6, '#c0c0c0', 0, 0.55, 0), box(3, 0.08, 1.6, '#2a2a2a', 0, 1.14, 0));
  const steaks = [];
  for (let i = 0; i < 5; i++) {
    const s = box(0.35, 0.08, 0.25, i % 2 ? '#8b5a2b' : '#f2e0a0', -1 + i * 0.5, 1.25, 0);
    s.userData.phase = i * 0.7;
    steaks.push(s);
    g.add(s);
  }
  g.userData.steaks = steaks;
  return g;
}

export class Montage {
  constructor(spec, sound) {
    this.sound = sound;
    this.t = 0;
    this.beat = 0;
    this.done = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#ffb36b');
    this.scene.fog = new THREE.Fog('#ffb36b', 30, 90);
    this.scene.add(new THREE.HemisphereLight('#fff4e0', '#664433', 2));
    const sun = new THREE.DirectionalLight('#ffd7a0', 1.4);
    sun.position.set(-6, 10, 8);
    this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
    const street = box(200, 0.2, 200, '#6f6f6f', 0, -0.1, 0);
    this.scene.add(street);

    // Each scene sits in its own spot along x.
    const mk = () => buildDriver(spec.driver);
    // 1. Sit-ups on the stoop
    const s1 = stoop();
    s1.position.set(0, 0, 0);
    this.sitter = mk();
    this.sitter.position.set(0, 1.25, 0.1);
    s1.add(this.sitter);
    this.scene.add(s1);
    // 2. Pushing a stalled bus
    this.bus = buildBus();
    this.bus.position.set(40, 0, 0);
    this.pusher = mk();
    this.pusher.position.set(40, 0.2, -6.9);
    this.pusher.rotation.x = 0.5;
    this.scene.add(this.bus, this.pusher);
    // 3. Dodging pigeons down Broad Street
    this.runner = mk();
    this.runner.position.set(80, 0.3, 0);
    this.flock = buildPigeonFlock();
    this.flock.position.set(80, 2.2, 3);
    this.scene.add(this.runner, this.flock);
    for (let i = -3; i <= 3; i++) this.scene.add(box(5, 8 + (i % 2) * 2, 5, i % 2 ? '#a8432f' : '#b5543a', 80 + i * 6, 4, -10));
    // 4. Flipping cheesesteaks
    this.grill = grill();
    this.grill.position.set(120, 0, 0);
    this.cook = mk();
    this.cook.position.set(122.3, 0.3, 0.2);
    this.cook.rotation.y = -Math.PI / 2;
    this.scene.add(this.grill, this.cook);
    // 5. Ready: back in the kart
    this.kart = buildKart(spec);
    this.kart.position.set(160, 0, 0);
    this.kart.scale.setScalar(1.3);
    this.scene.add(this.kart);

    this.captions = [
      'Sit-ups on the stoop.',
      'Pushing a stalled bus up Broad.',
      'Outrunning the pigeons.',
      'Flipping cheesesteaks. For strength.',
      `${spec.driver.name}: trained, ready, and shovin'.`,
    ];
    this.el = document.getElementById('montage');
    this.capEl = document.getElementById('montage-cap');
    this.el.classList.remove('hidden');
    this.shown = -1;
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  music(dt) {
    // 120 bpm: kick on the beat, snare on 2 and 4, a brass line on top.
    const step = 0.25;
    const tune = [392, 0, 523, 0, 587, 523, 659, 0, 784, 0, 659, 587, 523, 0, 587, 659];
    while (this.beat * step < this.t) {
      const b = this.beat;
      if (b % 2 === 0) this.sound.blip(70, 0.12, 'sine', 0.35);
      if (b % 4 === 2) this.sound.noise(0.1, 0.18, 2600);
      const n = tune[b % tune.length];
      if (n && b >= 8) { this.sound.blip(n, 0.18, 'sawtooth', 0.06); this.sound.blip(n / 2, 0.18, 'square', 0.04); }
      this.beat++;
    }
  }

  update(dt) {
    this.t += dt;
    this.music(dt);
    const i = Math.min(4, Math.floor(this.t / SCENE_LEN));
    const u = (this.t % SCENE_LEN) / SCENE_LEN;
    if (i !== this.shown) {
      this.shown = i;
      this.capEl.textContent = this.captions[i];
      this.capEl.classList.remove('pop');
      void this.capEl.offsetWidth;
      this.capEl.classList.add('pop');
    }
    const cam = this.camera;
    const tt = this.t * 6;
    if (i === 0) {
      this.sitter.rotation.x = -0.9 + Math.abs(Math.sin(tt)) * 0.9;
      cam.position.set(4.5, 3, 6 - u);
      cam.lookAt(0, 1.4, 0);
    } else if (i === 1) {
      const z = u * 3;
      this.bus.position.z = z;
      this.pusher.position.z = -6.9 + z;
      this.pusher.position.y = 0.2 + Math.abs(Math.sin(tt)) * 0.1;
      cam.position.set(46, 3, -10 + u * 2);
      cam.lookAt(40, 1.4, -5 + z);
    } else if (i === 2) {
      const x = 80 + (u - 0.5) * 12;
      this.runner.position.x = x;
      this.runner.position.y = 0.3 + Math.abs(Math.sin(tt * 1.4)) * 0.4;
      this.runner.rotation.y = Math.PI / 2;
      this.flock.position.set(x - 2 + Math.sin(tt) * 0.5, 2.2 + Math.sin(tt * 0.7) * 0.4, 1.5);
      this.flock.children.forEach((p) => p.children.forEach((w) => { if (w.userData.side) w.rotation.z = Math.sin(tt * 3 + p.userData.phase) * 0.8 * w.userData.side; }));
      cam.position.set(x, 2.5, 9);
      cam.lookAt(x, 1.2, 0);
    } else if (i === 3) {
      for (const s of this.grill.userData.steaks) {
        const h = Math.max(0, Math.sin(tt + s.userData.phase));
        s.position.y = 1.25 + h * 0.9;
        s.rotation.x = h * Math.PI;
      }
      this.cook.rotation.x = Math.sin(tt) * 0.15;
      cam.position.set(120.5, 2.8, 5.5 - u);
      cam.lookAt(120, 1.2, 0);
    } else {
      this.kart.rotation.y = this.t * 0.8;
      cam.position.set(160, 3.2, 9 - u * 2);
      cam.lookAt(160, 1.2, 0);
      this.scene.background.set('#ffcf7a');
    }
    if (this.t > SCENE_LEN * 5 + 0.4) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.el.classList.add('hidden');
    this.sound.bell();
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
}
