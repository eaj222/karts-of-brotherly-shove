// Menus, racer creator and the in-race HUD (all plain HTML over the 3D canvas).
import { DRIVERS, KART_BODIES, WHEELS, TOPPERS, HORNS, DIFFICULTIES, ITEMS, CUSTOM_OPTIONS, WEIGHT_CLASSES, LAPS, SHOP, PLACE_BONUS, UNLOCKS } from './data.js';
import { COURSES, COURSE_ORDER, ARENAS, ARENA_ORDER } from './courses.js';
import { cleanText, exportCode, importCode, writeSave } from './save.js';
import { ordinal } from './race.js';
import { CUPS, CUP_ORDER, CUP_PRIZE, cupOf } from './cup.js';

const $ = (sel) => document.querySelector(sel);

function fmt(t) {
  if (t == null) return '-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export class Hud {
  constructor(track) {
    this.track = track;
    this.root = $('#hud');
    this.popupEl = $('#hud-popup');
    this.countEl = $('#hud-countdown');
    this.warnT = 0;
    this.radioT = 0;
    this.pigeonT = 0;
    this.map = $('#hud-map').getContext('2d');
    this.buildMap();
  }

  buildMap() {
    const tr = this.track;
    let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (let i = 0; i < tr.px.length; i++) {
      minX = Math.min(minX, tr.px[i]); maxX = Math.max(maxX, tr.px[i]);
      minZ = Math.min(minZ, tr.pz[i]); maxZ = Math.max(maxZ, tr.pz[i]);
    }
    const span = Math.max(maxX - minX, maxZ - minZ);
    const sc = 130 / span;
    const ox = 75 - ((minX + maxX) / 2) * sc;
    const oz = 75 - ((minZ + maxZ) / 2) * sc;
    this.mapXY = (x, z) => [ox + x * sc, oz + z * sc];
    const path = new Path2D();
    for (let i = 0; i <= tr.px.length; i++) {
      const j = i % tr.px.length;
      const [x, y] = this.mapXY(tr.px[j], tr.pz[j]);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    this.mapPath = path;
  }

  showRace(race) {
    this.race = race;
    this.root.classList.remove('hidden');
    $('#hud-feed').innerHTML = '';
    this.lastTokens = 0;
    $('#hud-coinbar').innerHTML = '<i></i>'.repeat(10);
  }

  hide() {
    this.root.classList.add('hidden');
    $('#court').classList.add('hidden');
    $('#pigeons').classList.add('hidden');
    $('#hud-radio').classList.add('hidden');
  }

  radio(who, line) {
    $('#hud-radio-who').textContent = `${who}:`;
    $('#hud-radio-line').textContent = line;
    $('#hud-radio').classList.remove('hidden');
    this.radioT = 5;
  }

  popup(text, color = '#fff') {
    const el = this.popupEl;
    el.textContent = text;
    el.style.color = color;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  countdown(text) {
    const el = this.countEl;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  warn(text) {
    $('#hud-warn').textContent = text;
    $('#hud-warn').classList.add('show');
    this.warnT = 0.3;
  }

  feed(text) {
    const d = document.createElement('div');
    d.textContent = text;
    const f = $('#hud-feed');
    f.appendChild(d);
    while (f.children.length > 2) f.removeChild(f.firstChild);
    setTimeout(() => d.remove(), 4000);
  }

  court(on) {
    $('#court').classList.toggle('hidden', !on);
    if (on) {
      const lines = ['Two seconds, crumbum!', 'Off the road? Two seconds in the slammer.', 'Do the time, jawn.', 'Order in the court! ORDER!'];
      const line = lines[Math.floor(Math.random() * lines.length)];
      $('#court-line').textContent = line;
      return line;
    }
    return null;
  }

  pigeons(t) {
    const el = $('#pigeons');
    el.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.textContent = '🐦';
      s.style.left = `${Math.random() * 90}%`;
      s.style.top = `${10 + Math.random() * 60}%`;
      s.style.animationDelay = `${Math.random() * 0.3}s`;
      el.appendChild(s);
    }
    el.classList.remove('hidden');
    this.pigeonT = t;
  }

  updateRace(race) {
    const p = race.player;
    const dt = 1 / 60;
    $('#hud-pos').innerHTML = race.trial ? '⏱️' : `${p.place}<sup>${ordinal(p.place).replace(/\d+/, '')}</sup>`;
    if (race.arena) {
      $('#hud-lap').textContent = `⭐ ${p.score || 0} PTS`;
      $('#hud-time').textContent = fmt(Math.max(0, race.arenaTime - race.raceTime));
    } else {
      $('#hud-lap').textContent = `LAP ${Math.max(1, Math.min(LAPS, p.lap))}/${LAPS}`;
      $('#hud-time').textContent = fmt(race.raceTime);
    }
    const mph = Math.round(Math.abs(p.speed) * 2.8);
    $('#hud-mph').textContent = mph;
    $('#hud-speed').classList.toggle('hunos', mph >= 100);
    $('#hud-tokens').textContent = `🪙 ${p.tokens}`;
    const held = p.held ? `Behind: ${ITEMS[p.held].icon}` : '';
    if (this.heldText !== held) { this.heldText = held; $('#hud-held').textContent = held; }
    if (this.lastTokens == null) this.lastTokens = p.tokens;
    if (p.tokens !== this.lastTokens) {
      const up = p.tokens > this.lastTokens;
      const pop = $('#hud-coinpop');
      pop.textContent = up ? '+1 speed' : `−${this.lastTokens - p.tokens} 🪙`;
      pop.style.color = up ? '#7dff7d' : '#ff6060';
      pop.classList.remove('show');
      void pop.offsetWidth;
      pop.classList.add('show');
      $('#hud-coinbar').innerHTML = Array.from({ length: 10 }, (_, i) => `<i class="${i < p.tokens ? 'on' : ''}"></i>`).join('');
      this.lastTokens = p.tokens;
    }
    const itemEl = $('#hud-item');
    if (p.item) {
      if (p.rollT > 0) {
        const keys = Object.keys(ITEMS);
        $('#hud-item-icon').textContent = ITEMS[keys[Math.floor(race.time * 14) % keys.length]].icon;
        itemEl.classList.add('rolling');
        $('#hud-item-uses').textContent = '';
      } else {
        $('#hud-item-icon').textContent = ITEMS[p.item].icon;
        itemEl.classList.remove('rolling');
        $('#hud-item-uses').textContent = p.itemUses > 1 ? `x${p.itemUses}` : '';
      }
    } else {
      $('#hud-item-icon').textContent = '';
      $('#hud-item-uses').textContent = '';
      itemEl.classList.remove('rolling');
    }
    if (this.radioT > 0) {
      this.radioT -= dt;
      if (this.radioT <= 0) $('#hud-radio').classList.add('hidden');
    }
    if (this.warnT > 0) {
      this.warnT -= dt;
      if (this.warnT <= 0) $('#hud-warn').classList.remove('show');
    }
    if (this.pigeonT > 0) {
      this.pigeonT -= dt;
      if (this.pigeonT <= 0) $('#pigeons').classList.add('hidden');
    }
    this.drawMap(race);
  }

  drawMap(race) {
    const g = this.map;
    g.clearRect(0, 0, 150, 150);
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.stroke(this.mapPath);
    g.lineWidth = 4;
    g.strokeStyle = '#ddd';
    g.stroke(this.mapPath);
    for (const k of race.karts) {
      const [x, y] = this.mapXY(k.x, k.z);
      g.fillStyle = k.isPlayer ? '#f2c230' : k.spec.paint;
      g.strokeStyle = '#000';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, y, k.isPlayer ? 5.5 : 4, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
}

// ---------- Menus ----------
export class Menus {
  constructor({ save, onPreview, onStart, sound, voice, onLayout }) {
    this.voice = voice;
    this.onLayout = onLayout;
    this.save = save;
    this.onPreview = onPreview;
    this.onStart = onStart;
    this.sound = sound;
    this.choice = { driverId: 'joey', kart: 'grill', wheels: 'manhole', paint: DRIVERS[0].paint, difficulty: save.settings.difficulty || 'wit', course: save.settings.course || 'broad', mode: save.settings.mode || 'race' };
    this.editing = null;
    document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => this.show(b.dataset.go)));
    $('#to-kart').addEventListener('click', () => this.show('kart'));
    $('#start-race').addEventListener('click', () => this.start());
    $('#r-again').addEventListener('click', () => (this.onAgain ? this.onAgain() : this.start()));
    $('#to-montage').addEventListener('click', () => this.onMontage && this.onMontage('title'));
    $('#r-montage').addEventListener('click', () => this.onMontage && this.onMontage('results'));
    this.bindCreator();
    this.bindSettings();
  }

  persist() {
    writeSave(this.save);
  }

  // ---------- Coin shop ----------
  owned(type) {
    return SHOP.filter((it) => it.type === type && this.save.unlocked.includes(it.id)).map((it) => it.value);
  }

  paints() {
    return [...CUSTOM_OPTIONS.paint, ...this.owned('paint')];
  }

  wheelsList() {
    return Object.entries(WHEELS).filter(([id, w]) => !w.shop || this.owned('wheels').includes(id));
  }

  hatsList() {
    return CUSTOM_OPTIONS.hat.filter((h) => !h.shop || this.owned('hat').includes(h.id));
  }

  linesList() {
    return [...CUSTOM_OPTIONS.lines, ...this.owned('line')];
  }

  renderShop() {
    $('#shop-balance').textContent = `🪙 ${this.save.coins || 0}`;
    const list = $('#shop-list');
    list.innerHTML = '';
    const groups = [['kart', 'Karts'], ['topper', 'Toppers (open on big jumps)'], ['paint', 'Paint jobs'], ['hat', 'Hats'], ['wheels', 'Wheels'], ['line', 'Catchphrases']];
    for (const [type, title] of groups) {
      const h = document.createElement('h3');
      h.textContent = title;
      list.appendChild(h);
      for (const it of SHOP.filter((x) => x.type === type)) {
        const own = this.save.unlocked.includes(it.id);
        const row = document.createElement('div');
        row.className = 'shop-item' + (own ? ' owned' : '');
        if (type === 'paint') {
          const sw = document.createElement('span');
          sw.className = 'sw';
          sw.style.background = it.value;
          row.appendChild(sw);
        }
        const nm = document.createElement('span');
        nm.className = 'nm';
        nm.textContent = it.name;
        row.appendChild(nm);
        const b = document.createElement('button');
        if (own) {
          b.textContent = 'Owned';
          b.disabled = true;
        } else {
          b.textContent = `🪙 ${it.price}`;
          b.disabled = (this.save.coins || 0) < it.price;
          b.addEventListener('click', () => {
            if ((this.save.coins || 0) < it.price) return;
            this.save.coins -= it.price;
            this.save.unlocked.push(it.id);
            this.persist();
            this.sound.pickup();
            this.renderShop();
          });
        }
        row.appendChild(b);
        list.appendChild(row);
      }
    }
    const tip = document.createElement('p');
    tip.className = 'note';
    tip.textContent = 'Paint and wheels show up when you pick your kart. Hats and catchphrases show up in Create your racer.';
    list.appendChild(tip);
  }

  show(name) {
    // Changing your racer from the friend lobby: Back from the driver screen returns to the lobby.
    if (this.lobby && name === 'title' && this.current === 'select') name = 'friend';
    this.sound.unlock();
    this.voice.unlock();
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    const el = $(`#screen-${name}`);
    if (el) el.classList.add('active');
    this.current = name;
    if (name === 'select') this.renderSelect();
    if (name === 'kart') {
      this.renderKart();
      $('#kart-game').classList.toggle('hidden', !!this.lobby);
      $('#start-race').textContent = this.lobby ? 'Done: back to lobby' : 'Race!';
    }
    if (name === 'creator') this.renderCreator();
    if (name === 'settings') this.renderSettings();
    if (name === 'shop') this.renderShop();
    if (name === 'title' || name === 'select' || name === 'kart') this.preview();
    if (name === 'title') $('#to-montage').classList.toggle('hidden', !this.isUnlocked('montage'));
  }

  hideAll() {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    this.current = null;
  }

  allDrivers() {
    return [...DRIVERS.filter((d) => this.isUnlocked(d.unlock)), ...this.save.customRacers.map((c) => ({ ...c, custom: true }))];
  }

  isUnlocked(key) {
    return !key || this.save.unlocked.includes('earn:' + key);
  }

  kartBodies() {
    return Object.entries(KART_BODIES).filter(([id, k]) => this.isUnlocked(k.unlock) && (!k.shop || this.owned('kart').includes(id)));
  }

  arenaId() {
    const id = this.save.settings.arena;
    return ARENAS[id] ? id : 'bowl';
  }

  toppersList() {
    return Object.entries(TOPPERS).filter(([id, t]) => !t.shop || this.owned('topper').includes(id));
  }

  driver() {
    return this.allDrivers().find((d) => d.id === this.choice.driverId) || DRIVERS[0];
  }

  spec() {
    const d = this.driver();
    return { driver: d, kart: this.choice.kart, wheels: this.choice.wheels, paint: this.choice.paint, plate: d.plate || '', topper: this.save.settings.topper || 'none', horn: this.save.settings.horn || 'beep' };
  }

  preview() {
    this.onPreview(this.spec());
  }

  renderSelect() {
    const grid = $('#driver-grid');
    grid.innerHTML = '';
    for (const d of this.allDrivers()) {
      const b = document.createElement('button');
      b.className = 'card' + (d.id === this.choice.driverId ? ' selected' : '');
      b.innerHTML = `${escapeHtml(d.name)}<small>${WEIGHT_CLASSES[d.weight].label}${d.custom ? ' · yours' : ''}</small>`;
      b.addEventListener('click', () => {
        this.choice.driverId = d.id;
        this.choice.kart = d.kart;
        this.choice.wheels = d.wheels;
        this.choice.paint = d.paint;
        this.renderSelect();
        this.preview();
      });
      grid.appendChild(b);
    }
    for (const d of DRIVERS.filter((x) => !this.isUnlocked(x.unlock))) {
      const b = document.createElement('button');
      b.className = 'card locked';
      b.disabled = true;
      b.innerHTML = `🔒 ${escapeHtml(d.name)}<small>${escapeHtml(UNLOCKS[d.unlock].how)}</small>`;
      grid.appendChild(b);
    }
    const add = document.createElement('button');
    add.className = 'card';
    add.innerHTML = '+ New racer<small>Make your own</small>';
    add.addEventListener('click', () => { this.editing = null; this.draft = null; this.show('creator'); });
    grid.appendChild(add);
    const d = this.driver();
    $('#driver-info').innerHTML = `<b>${escapeHtml(d.name)}</b> · ${WEIGHT_CLASSES[d.weight].label}<br>${escapeHtml(d.bio || '')}<br><i>“${escapeHtml((d.lines || [])[0] || '')}”</i>`;
  }

  renderKart() {
    const kg = $('#kart-grid');
    kg.innerHTML = '';
    for (const [id, k] of this.kartBodies()) {
      kg.appendChild(this.card(k.name, k.blurb, id === this.choice.kart, () => { this.choice.kart = id; this.renderKart(); this.preview(); }));
    }
    const wg = $('#wheel-grid');
    wg.innerHTML = '';
    for (const [id, w] of this.wheelsList()) {
      wg.appendChild(this.card(w.name, '', id === this.choice.wheels, () => { this.choice.wheels = id; this.renderKart(); this.preview(); }));
    }
    this.swatches($('#paint-grid'), this.paints(), this.choice.paint, (c) => { this.choice.paint = c; this.renderKart(); this.preview(); });
    const st = this.save.settings;
    const tg = $('#topper-grid');
    tg.innerHTML = '';
    for (const [id, t] of this.toppersList()) {
      tg.appendChild(this.card(t.name, '', (st.topper || 'none') === id, () => { st.topper = id; this.persist(); this.renderKart(); this.preview(); }));
    }
    const hg = $('#horn-grid');
    hg.innerHTML = '';
    for (const [id, h] of Object.entries(HORNS)) {
      hg.appendChild(this.card(h.name, '', (st.horn || 'beep') === id, () => {
        st.horn = id;
        this.persist();
        this.renderKart();
        if (h.say && this.voice.enabled) this.voice.say(h.say, this.choice.driverId, 3);
        else if (id === 'brake') this.sound.airBrake();
        else this.sound.beep();
      }));
    }
    const mg = $('#mode-grid');
    mg.innerHTML = '';
    for (const [id, name, sub] of [
      ['race', 'Race', '8 racers, items, jump-outs'],
      ['trial', 'Time Trial ⏱️', 'Just you vs the clock and your ghost'],
      ['battle', 'Battle 🥊', 'Arena brawl: points for hits and stomps'],
      ['bigair', 'Big Air 🛹', 'Trick contest: launch, flip, land clean'],
    ]) {
      mg.appendChild(this.card(name, sub, this.choice.mode === id, () => {
        this.choice.mode = id;
        this.save.settings.mode = id;
        if (id === 'trial' && cupOf(this.choice.course)) { this.choice.course = 'broad'; this.save.settings.course = 'broad'; }
        this.persist();
        this.renderKart();
      }));
    }
    const cg = $('#course-grid');
    cg.innerHTML = '';
    if (this.choice.mode === 'battle' || this.choice.mode === 'bigair') {
      $('#cup-tabs').innerHTML = '';
      const best = (this.save.bestScore || {})[this.choice.mode];
      const cur = this.arenaId();
      for (const id of ARENA_ORDER) {
        const A = ARENAS[id];
        cg.appendChild(this.card(`${A.icon} ${A.name}`, A.blurb, id === cur, () => { this.save.settings.arena = id; this.persist(); this.renderKart(); }));
      }
      if (best) cg.appendChild(this.card(`Your best ${this.choice.mode === 'battle' ? 'Battle' : 'Big Air'} score`, `${best} points`, false, () => {}));
      this.renderDiff();
      return;
    }
    // Cup tabs, then the chosen cup's Grand Prix and its four courses.
    const medal = (r) => (r ? ` ${r === 1 ? '🥇' : r === 2 ? '🥈' : '🥉'}` : '');
    const cupTab = this.cupTab();
    const tabs = $('#cup-tabs');
    tabs.innerHTML = '';
    for (const cid of CUP_ORDER) {
      const d = CUPS[cid];
      tabs.appendChild(this.card(`${d.icon} ${d.name}${medal(this.cupBest(cid))}`, '', cid === cupTab, () => {
        this.choice.cupTab = cid;
        this.renderKart();
      }));
    }
    const def = CUPS[cupTab];
    if (this.choice.mode !== 'trial') cg.appendChild(this.card(`🏆 ${def.name} Grand Prix${medal(this.cupBest(cupTab))}`, 'All four courses in a row. Points add up, top three take home a cup.', this.choice.course === `cup:${cupTab}` || (this.choice.course === 'cup' && cupTab === 'cheesesteak'), () => {
      this.choice.course = `cup:${cupTab}`;
      this.save.settings.course = this.choice.course;
      this.persist();
      this.renderKart();
    }));
    for (const id of def.courses) {
      const c = COURSES[id];
      const best = this.save.bestLapMs[id];
      cg.appendChild(this.card(c.name, best ? `Best lap ${fmt(best / 1000)}` : c.blurb, id === this.choice.course, () => {
        this.choice.course = id;
        this.save.settings.course = id;
        this.persist();
        this.renderKart();
      }));
    }
    this.renderDiff();
  }

  // Which cup's courses the course picker is showing.
  cupTab() {
    if (this.choice.cupTab && CUPS[this.choice.cupTab]) return this.choice.cupTab;
    const c = cupOf(this.choice.course);
    if (c) return c.id;
    return CUP_ORDER.find((cid) => CUPS[cid].courses.includes(this.choice.course)) || 'cheesesteak';
  }

  cupBest(cid) {
    const all = this.save.cupResults || {};
    const byDiff = all[cid] || (cid === 'cheesesteak' ? this.save.cups : null) || {};
    return byDiff[this.choice.difficulty];
  }

  renderDiff() {
    const dg = $('#diff-grid');
    dg.innerHTML = '';
    for (const [id, d] of Object.entries(DIFFICULTIES)) {
      const trophy = this.save.trophies[id];
      const t = trophy ? ` ${trophy === 1 ? '🥇' : trophy === 2 ? '🥈' : '🥉'}` : '';
      dg.appendChild(this.card(d.name + t, d.blurb, id === this.choice.difficulty, () => {
        this.choice.difficulty = id;
        this.save.settings.difficulty = id;
        this.persist();
        this.renderKart();
      }));
    }
  }

  card(title, sub, selected, onClick) {
    const b = document.createElement('button');
    b.className = 'card' + (selected ? ' selected' : '');
    b.innerHTML = `${escapeHtml(title)}${sub ? `<small>${escapeHtml(sub)}</small>` : ''}`;
    b.addEventListener('click', onClick);
    return b;
  }

  swatches(el, colors, current, onPick) {
    el.innerHTML = '';
    for (const c of colors) {
      const b = document.createElement('button');
      b.className = 'swatch' + (c === current ? ' selected' : '');
      b.style.background = c;
      b.setAttribute('aria-label', c);
      b.addEventListener('click', () => onPick(c));
      el.appendChild(b);
    }
  }

  // ---------- Creator ----------
  blankRacer() {
    return {
      id: `custom-${Date.now()}`, name: '', weight: 'medium', kart: 'grill', wheels: 'manhole',
      skin: CUSTOM_OPTIONS.skin[1], shirt: CUSTOM_OPTIONS.shirt[0], pants: CUSTOM_OPTIONS.pants[0], hair: CUSTOM_OPTIONS.hair[0],
      hat: 'cap', capColor: null, paint: CUSTOM_OPTIONS.paint[0], plate: 'JAWN', lines: [CUSTOM_OPTIONS.lines[0]], bio: 'Your very own Philly racer.',
    };
  }

  bindCreator() {
    const sel = $('#c-line');
    CUSTOM_OPTIONS.lines.forEach((l) => {
      const o = document.createElement('option');
      o.value = l;
      o.textContent = l;
      sel.appendChild(o);
    });
    $('#c-name').addEventListener('input', (e) => { this.draft.name = e.target.value; });
    $('#c-plate').addEventListener('input', (e) => { this.draft.plate = e.target.value; this.creatorPreview(); });
    sel.addEventListener('change', (e) => { this.draft.lines = [e.target.value]; });
    $('#c-save').addEventListener('click', () => {
      const d = this.draft;
      d.name = cleanText(d.name) || 'Rookie';
      d.plate = cleanText(d.plate, 8).toUpperCase();
      const list = this.save.customRacers;
      const i = list.findIndex((r) => r.id === d.id);
      if (i >= 0) list[i] = { ...d };
      else {
        if (list.length >= 6) list.shift();
        list.push({ ...d });
      }
      this.persist();
      this.choice = { ...this.choice, driverId: d.id, kart: d.kart, wheels: d.wheels, paint: d.paint };
      this.editing = d.id;
      this.show('select');
    });
    $('#c-delete').addEventListener('click', () => {
      this.save.customRacers = this.save.customRacers.filter((r) => r.id !== this.draft.id);
      this.persist();
      if (this.choice.driverId === this.draft.id) this.choice.driverId = 'joey';
      this.editing = null;
      this.draft = null;
      this.renderCreator();
    });
  }

  renderCreator() {
    const existing = this.save.customRacers.find((r) => r.id === this.editing);
    // Keep the racer you're working on between taps; only start fresh when switching racers.
    if (existing) {
      if (!this.draft || this.draft.id !== existing.id) this.draft = { ...existing, lines: [...existing.lines] };
    } else if (!this.draft || this.save.customRacers.some((r) => r.id === this.draft.id)) {
      this.draft = this.blankRacer();
    }
    const d = this.draft;
    const mine = $('#my-racers');
    mine.innerHTML = '';
    this.save.customRacers.forEach((r) => {
      mine.appendChild(this.card(r.name, 'Edit', r.id === d.id, () => { this.editing = r.id; this.draft = { ...r }; this.renderCreator(); }));
    });
    if (this.save.customRacers.length) {
      mine.appendChild(this.card('+ New', '', !existing, () => { this.editing = null; this.draft = this.blankRacer(); this.renderCreator(); }));
    }
    $('#c-delete').classList.toggle('hidden', !existing);
    $('#c-name').value = d.name;
    $('#c-plate').value = d.plate || '';
    const sel = $('#c-line');
    const lines = this.linesList();
    sel.innerHTML = '';
    for (const l of lines) {
      const o = document.createElement('option');
      o.value = l;
      o.textContent = l;
      sel.appendChild(o);
    }
    sel.value = lines.includes(d.lines[0]) ? d.lines[0] : lines[0];
    const re = () => { this.renderCreator(); };
    const wg = $('#c-weight');
    wg.innerHTML = '';
    for (const [id, w] of Object.entries(WEIGHT_CLASSES)) wg.appendChild(this.card(w.label, '', d.weight === id, () => { d.weight = id; re(); }));
    for (const key of ['skin', 'shirt', 'pants', 'hair']) {
      this.swatches($(`#c-${key}`), CUSTOM_OPTIONS[key], d[key], (c) => { d[key] = c; re(); });
    }
    const hg = $('#c-hat');
    hg.innerHTML = '';
    for (const h of this.hatsList()) hg.appendChild(this.card(h.name, '', d.hat === h.id, () => { d.hat = h.id; re(); }));
    const kg = $('#c-kart');
    kg.innerHTML = '';
    for (const [id, k] of this.kartBodies()) kg.appendChild(this.card(k.name, '', d.kart === id, () => { d.kart = id; re(); }));
    const whg = $('#c-wheels');
    whg.innerHTML = '';
    for (const [id, w] of this.wheelsList()) whg.appendChild(this.card(w.name, '', d.wheels === id, () => { d.wheels = id; re(); }));
    this.swatches($('#c-paint'), this.paints(), d.paint, (c) => { d.paint = c; re(); });
    this.creatorPreview();
  }

  creatorPreview() {
    const d = this.draft;
    this.onPreview({ driver: d, kart: d.kart, wheels: d.wheels, paint: d.paint, plate: cleanText(d.plate, 8) });
  }

  // ---------- Settings ----------
  bindSettings() {
    const s = this.save.settings;
    $('#s-autogas').addEventListener('change', (e) => { s.autoGas = e.target.checked; this.persist(); this.applySettings(); });
    $('#s-assist').addEventListener('change', (e) => { s.steerAssist = e.target.checked; this.persist(); });
    $('#s-shake').addEventListener('change', async (e) => {
      let on = e.target.checked;
      if (on && window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') {
        try { on = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch { on = false; }
        e.target.checked = on;
      }
      s.shake = on;
      this.persist();
      this.applySettings();
    });
    $('#s-tilt').addEventListener('change', async (e) => {
      let on = e.target.checked;
      // iPhones ask permission for motion first.
      if (on && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try { on = (await DeviceOrientationEvent.requestPermission()) === 'granted'; } catch { on = false; }
        e.target.checked = on;
      }
      s.tilt = on;
      this.persist();
      this.applySettings();
    });
    $('#s-sound').addEventListener('change', (e) => { s.sound = e.target.checked; this.sound.setEnabled(s.sound); this.persist(); });
    $('#s-voices').addEventListener('change', (e) => {
      s.voices = e.target.checked;
      this.voice.enabled = s.voices;
      this.persist();
      if (s.voices) this.voice.say('Yo! Welcome to Broad Street.', 'joey', 3);
    });
    $('#s-export').addEventListener('click', async () => {
      const code = exportCode(this.save);
      $('#s-code').value = code;
      try { await navigator.clipboard.writeText(code); $('#s-export').textContent = 'Copied!'; } catch { /* shown in the box */ }
    });
    $('#s-import').addEventListener('click', () => {
      try {
        const data = importCode($('#s-code').value);
        Object.keys(this.save).forEach((k) => delete this.save[k]);
        Object.assign(this.save, data);
        this.persist();
        $('#s-import').textContent = 'Loaded!';
        this.renderSettings();
      } catch {
        $('#s-import').textContent = 'That code didn’t work';
      }
    });
  }

  renderSettings() {
    const s = this.save.settings;
    $('#s-autogas').checked = !!s.autoGas;
    $('#s-assist').checked = !!s.steerAssist;
    $('#s-tilt').checked = !!s.tilt;
    $('#s-shake').checked = s.shake !== false;
    $('#s-sound').checked = s.sound !== false;
    $('#s-voices').checked = s.voices !== false;
    const gg = $('#s-graphics');
    gg.innerHTML = '';
    for (const [id, name, sub] of [['pretty', 'Pretty', 'Shadows and sharper detail'], ['fast', 'Fast', 'Smoother on older phones']]) {
      gg.appendChild(this.card(name, sub, (s.graphics || 'pretty') === id, () => {
        if ((s.graphics || 'pretty') === id) return;
        s.graphics = id;
        this.persist();
        location.reload();
      }));
    }
    const lg = $('#s-layout');
    lg.innerHTML = '';
    const layouts = [['split', 'Split thumbs', '◀ left thumb, ▶ right, drift on both'], ['joystick', 'Joystick', 'Steer with a stick on the left']];
    for (const [id, name, sub] of layouts) {
      lg.appendChild(this.card(name, sub, (s.touchLayout || 'split') === id, () => {
        s.touchLayout = id;
        this.persist();
        this.onLayout(id);
        this.renderSettings();
      }));
    }
  }

  applySettings() {
    document.body.classList.toggle('autogas', !!this.save.settings.autoGas);
    if (this.onTilt) this.onTilt(!!this.save.settings.tilt);
    if (this.onShake) this.onShake(this.save.settings.shake !== false);
  }

  start() {
    if (this.lobby) {
      this.lobby = false;
      this.persist();
      if (this.onLobbyDone) this.onLobbyDone();
      return;
    }
    this.save.settings.difficulty = this.choice.difficulty;
    this.persist();
    this.hideAll();
    this.onStart(this.spec(), this.choice.difficulty, this.choice.course, this.choice.mode);
  }

  showArenaResults(rows, mode) {
    const me = rows.findIndex((r) => r.isPlayer) + 1;
    const mine = rows[me - 1];
    const name = mode === 'bigair' ? 'Big Air' : 'Battle';
    $('#r-title').textContent = me === 1 ? `${name}: you won with ${mine.score} points!` : `${name}: ${ordinal(me)} with ${mine.score} points`;
    $('#r-again').textContent = 'Run it back';
    $('#r-cup').classList.add('hidden');
    $('#r-trophy').className = 'hidden';
    $('#r-montage').classList.add('hidden');
    $('#r-table').innerHTML = rows.map((r, i) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${ordinal(i + 1)}</td><td>${escapeHtml(r.name)}</td><td>${r.score} pts${mode === 'bigair' && r.bestTrick ? ` · best ${r.bestTrick}` : ''}</td></tr>`).join('');
    this.save.bestScore = this.save.bestScore || {};
    let msg = '';
    const prev = this.save.bestScore[mode] || 0;
    if (mine.score > prev) {
      this.save.bestScore[mode] = mine.score;
      msg += prev ? `New personal best! Old one was ${prev}. ` : 'First score on the board! ';
    } else msg += `Your best: ${prev} points. `;
    const earned = (mine.coins || 0) + (PLACE_BONUS[me - 1] || 4);
    this.save.coins = (this.save.coins || 0) + earned;
    msg += `+${earned} coins. You have 🪙 ${this.save.coins}.`;
    $('#r-best').textContent = msg;
    this.persist();
    this.show('results');
  }

  showTrialResults(rows, courseId, ghostSaved) {
    const mine = rows.find((r) => r.isPlayer);
    $('#r-title').textContent = `Time Trial: ${fmt(mine.time)}`;
    $('#r-again').textContent = 'Try again';
    $('#r-cup').classList.add('hidden');
    $('#r-trophy').className = 'hidden';
    $('#r-table').innerHTML = (mine.laps || []).map((t, i) => `<tr class="${t === mine.best ? 'me' : ''}"><td>Lap ${i + 1}</td><td>${fmt(t)}</td><td>${t === mine.best ? 'best' : ''}</td></tr>`).join('');
    let msg = '';
    const ms = Math.round(mine.time * 1000);
    const prevRace = this.save.bestRaceMs[courseId];
    if (!prevRace || ms < prevRace) {
      this.save.bestRaceMs[courseId] = ms;
      msg += prevRace ? `New course record! Old one was ${fmt(prevRace / 1000)}. ` : 'First course record set! ';
    } else msg += `Course record: ${fmt(prevRace / 1000)}. `;
    if (mine.best != null) {
      const lms = Math.round(mine.best * 1000);
      const prevLap = this.save.bestLapMs[courseId];
      if (!prevLap || lms < prevLap) {
        this.save.bestLapMs[courseId] = lms;
        msg += `New best lap: ${fmt(mine.best)}! `;
      }
    }
    if (ghostSaved) msg += 'Your ghost now runs your fastest lap. ';
    const earned = mine.coins || 0;
    this.save.coins = (this.save.coins || 0) + earned;
    if (earned) msg += `+${earned} coins grabbed.`;
    $('#r-best').textContent = msg.trim();
    this.persist();
    this.show('results');
  }

  // Friend cups: the host keeps the points and both phones show them.
  showFriendCup(st) {
    $('#r-cup').classList.remove('hidden');
    $('#r-table').before($('#r-cup'));
    $('#r-cup-title').textContent = st.done ? `${st.name}: final standings` : `${st.name} after race ${st.i} of ${st.total}`;
    $('#r-cup-table').innerHTML = st.rows.map((r, i) => `<tr class="${r.name === st.me ? 'me' : r.friend ? 'friend' : ''}"><td>${ordinal(i + 1)}</td><td>${escapeHtml(r.name)}</td><td class="gain">+${r.gained}</td><td class="pts">${r.pts}</td></tr>`).join('');
  }

  friendMode(on) {
    document.querySelectorAll('#screen-results .solo-only').forEach((b) => b.classList.toggle('hidden', on));
    $('#r-lobby').classList.toggle('hidden', !on);
  }

  showResults(rows, difficulty, friendly = false, courseId = 'broad', cup = null) {
    const me = rows.findIndex((r) => r.isPlayer) + 1;
    $('#r-title').textContent = me === 1 ? 'You won! Ring the bell!' : `You finished ${ordinal(me)}`;
    $('#r-again').textContent = 'Race again';
    $('#r-cup').classList.add('hidden');
    $('#r-table').after($('#r-cup'));
    $('#r-trophy').className = 'hidden';
    let cupMsg = '';
    if (cup) {
      $('#r-title').textContent = `Race ${cup.i} of ${cup.total}: ${me === 1 ? 'you won!' : `you finished ${ordinal(me)}`}`;
      $('#r-cup').classList.remove('hidden');
      $('#r-table').before($('#r-cup'));
      const CUP = cup.def;
      $('#r-cup-title').textContent = cup.done ? `${CUP.name}: final standings` : `${CUP.name} standings`;
      $('#r-cup-table').innerHTML = cup.standings().map((r, i) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${ordinal(i + 1)}</td><td>${escapeHtml(r.name)}</td><td class="gain">+${r.gained}</td><td class="pts">${r.pts}</td></tr>`).join('');
      if (!cup.done) {
        $('#r-again').textContent = `Next: ${cup.courseName} ▶`;
      } else {
        const rank = cup.playerRank();
        const tier = ['none', 'gold', 'silver', 'bronze'][rank] || 'none';
        const tr = $('#r-trophy');
        tr.className = tier;
        const confetti = rank === 1
          ? '<div class="confetti">' + Array.from({ length: 18 }, (_, i) => `<i style="left:${5 + i * 5.2}%;background:${['#f2c230', '#d42a2a', '#2b6cd1', '#1e8a4c'][i % 4]};animation-delay:${(i % 6) * 0.35}s"></i>`).join('') + '</div>'
          : '';
        tr.innerHTML = `${confetti}<div class="cup">${CUP.trophy || '🏆'}</div><div class="label">${rank <= 3 ? `${tier[0].toUpperCase()}${tier.slice(1)} cup: ${ordinal(rank)} overall!` : `${ordinal(rank)} overall. No cup this time.`}</div>`;
        $('#r-title').textContent = `${CUP.name} is over!`;
        const [who, line] = CUP.radio[rank <= 3 ? rank : 0];
        cupMsg += ` Jawn FM, ${who}: “${line}”`;
        $('#r-again').textContent = 'Race the Cup again';
        if (rank <= 3) {
          const prize = CUP_PRIZE[rank - 1];
          this.save.coins = (this.save.coins || 0) + prize;
          cupMsg = ` Cup prize: +${prize} coins.`;
          this.save.cupResults = this.save.cupResults || {};
          if (!this.save.cupResults.cheesesteak && this.save.cups) this.save.cupResults.cheesesteak = { ...this.save.cups };
          const mine = (this.save.cupResults[CUP.id] = this.save.cupResults[CUP.id] || {});
          const prev = mine[difficulty];
          if (!prev || rank < prev) {
            mine[difficulty] = rank;
            if (CUP.id === 'cheesesteak') { this.save.cups = this.save.cups || {}; this.save.cups[difficulty] = rank; }
            cupMsg += ` New best Cup on ${DIFFICULTIES[difficulty].name}!`;
          }
          // Finishing a cup on Whiz Wit unlocks the training montage.
          if (difficulty === 'whiz') {
            if (!this.isUnlocked('montage')) {
              this.save.unlocked.push('earn:montage');
              cupMsg += ' 🎬 UNLOCKED: your training montage! Watch it below, or any time from the main menu.';
            }
            $('#r-montage').classList.remove('hidden');
          }
          // The Jawn: gold in every cup on Whiz Wit.
          const allGold = CUP_ORDER.every((id) => (this.save.cupResults[id] || {}).whiz === 1);
          if (allGold && !this.isUnlocked('jawn')) {
            this.save.unlocked.push('earn:jawn');
            cupMsg += ` ✨ UNLOCKED: ${UNLOCKS.jawn.label}! Nobody knows what it is. Pick it on the racer screen.`;
          }
        }
      }
    }
    const t = $('#r-table');
    t.innerHTML = rows.map((r, i) => `<tr class="${r.isPlayer ? 'me' : r.isFriend ? 'friend' : ''}"><td>${ordinal(i + 1)}</td><td>${escapeHtml(r.name)}</td><td>${fmt(r.time)}</td></tr>`).join('');
    const mine = rows.find((r) => r.isPlayer);
    const prevBest = this.save.bestLapMs[courseId];
    let msg = '';
    if (mine.best != null) {
      const ms = Math.round(mine.best * 1000);
      if (!prevBest || ms < prevBest) {
        this.save.bestLapMs[courseId] = ms;
        msg = `New best lap: ${fmt(mine.best)}!`;
      } else msg = `Best lap this race: ${fmt(mine.best)}. Your record: ${fmt(prevBest / 1000)}.`;
    }
    if (me <= 3 && !friendly) {
      const prev = this.save.trophies[difficulty];
      if (!prev || me < prev) {
        this.save.trophies[difficulty] = me;
        msg += ` Trophy earned on ${DIFFICULTIES[difficulty].name}: ${me === 1 ? 'gold' : me === 2 ? 'silver' : 'bronze'}.`;
      }
    }
    let earned = mine.coins + (PLACE_BONUS[me - 1] || 4) + (mine.santa ? 25 : 0);
    if (!Number.isFinite(earned)) earned = 0;
    this.save.coins = (this.save.coins || 0) + earned;
    msg += ` +${earned} coins (${mine.coins} grabbed, ${PLACE_BONUS[me - 1] || 4} for ${ordinal(me)}${mine.santa ? ', 25 for hitting Santa' : ''}). You have 🪙 ${this.save.coins} to spend in the Coin shop.`;
    // Unlock Kid Kensington: run the steps and podium on Parkway Climb.
    if (courseId === 'parkway' && me <= 3 && mine.ranSteps && !this.isUnlocked('kid')) {
      this.save.unlocked.push('earn:kid');
      cupMsg += ` 🥊 UNLOCKED: ${UNLOCKS.kid.label}! Pick him on the racer screen.`;
    }
    $('#r-best').textContent = (msg + cupMsg).trim();
    this.persist();
    this.show('results');
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
