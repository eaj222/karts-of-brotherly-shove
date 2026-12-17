// Keyboard, touch buttons and gamepad all feed one input state.
export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false, look: false };
    this.itemPressed = false;
    this.lookBack = false;
    this.pausePressed = false;
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!this.keys.has(e.code)) {
        if (['KeyE', 'ShiftLeft', 'ShiftRight', 'KeyF'].includes(e.code)) this.itemPressed = true;
        if (['Escape', 'KeyP'].includes(e.code)) this.pausePressed = true;
      }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  // Builds the on-screen controls. "split" puts steer-left under the left
  // thumb and steer-right under the right thumb; "joystick" gives the left
  // thumb a floating stick.
  bindTouch(root, layout = 'split') {
    this.layout = layout;
    this.joy = 0;
    this.counts = {};
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false, look: false };
    if (layout === 'joystick') {
      root.innerHTML = `
        <div id="joy-zone"><div id="joy-base"><div id="joy-knob"></div></div></div>
        <div class="tcol tr">
          <button data-touch="gas" class="tsmall tgas">GAS</button>
          <button data-touch="item" class="titem">ITEM</button>
          <div class="trow"><button data-touch="brake" class="tsmall">BRAKE</button><button data-touch="drift" class="tdrift">DRIFT</button></div>
        </div>`;
      this.bindJoystick(root.querySelector('#joy-zone'));
    } else {
      // Both thumbs get DRIFT, BRAKE and ITEM, so the thumb that isn't steering can use them.
      root.innerHTML = `
        <div class="tcol tl">
          <button data-touch="item" class="titem">ITEM</button>
          <div class="trow"><button data-touch="brake" class="tsmall tb">BRAKE</button><button data-touch="drift" class="tdrift">DRIFT</button></div>
          <button data-touch="left" class="tsteer">◀</button>
        </div>
        <div class="tcol tr">
          <div class="trow"><button data-touch="gas" class="tsmall tgas">GAS</button><button data-touch="item" class="titem">ITEM</button></div>
          <div class="trow"><button data-touch="drift" class="tdrift">DRIFT</button><button data-touch="brake" class="tsmall tb">BRAKE</button></div>
          <button data-touch="right" class="tsteer">▶</button>
        </div>`;
    }
    root.insertAdjacentHTML('beforeend', '<button data-touch="look" class="tlook" aria-label="Look behind">👀</button><button data-touch="horn" class="thorn" aria-label="Horn">📯</button>');
    root.className = `layout-${layout}`;
    root.querySelectorAll('[data-touch]').forEach((el) => {
      const name = el.dataset.touch;
      // Count presses per control, since the same control can be on both sides.
      const on = (e) => {
        e.preventDefault();
        if (el.dataset.held) return;
        el.dataset.held = '1';
        if (name === 'item' && !this.touch.item) this.itemPressed = true;
        if (name === 'horn') this.hornPressed = true;
        this.counts[name] = (this.counts[name] || 0) + 1;
        this.touch[name] = true;
        el.classList.add('down');
        if (navigator.vibrate && (name === 'item' || name === 'drift')) navigator.vibrate(12);
      };
      const off = (e) => {
        e.preventDefault();
        if (!el.dataset.held) return;
        delete el.dataset.held;
        this.counts[name] = Math.max(0, (this.counts[name] || 0) - 1);
        this.touch[name] = this.counts[name] > 0;
        el.classList.remove('down');
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    });
  }

  bindJoystick(zone) {
    const base = zone.querySelector('#joy-base');
    const knob = zone.querySelector('#joy-knob');
    const R = 56;
    let id = null;
    let cx = 0;
    let cy = 0;
    const move = (e) => {
      const dx = Math.max(-R, Math.min(R, e.clientX - cx));
      const dy = Math.max(-R, Math.min(R, e.clientY - cy));
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const v = dx / R;
      this.joy = Math.abs(v) < 0.1 ? 0 : v;
      this.touch.brake = dy > R * 0.75;
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      id = e.pointerId;
      zone.setPointerCapture(id);
      const r = zone.getBoundingClientRect();
      cx = Math.max(r.left + R, Math.min(r.right - R, e.clientX));
      cy = Math.max(r.top + R, Math.min(r.bottom - R, e.clientY));
      base.style.left = `${cx - r.left}px`;
      base.style.top = `${cy - r.top}px`;
      base.classList.add('active');
      move(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.joy = 0;
      this.touch.brake = false;
      knob.style.transform = '';
      base.classList.remove('active');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  // Tilt to steer: hold the phone sideways and turn it like a steering wheel.
  setTilt(on) {
    this.tiltOn = on;
    this.tilt = 0;
    this.recal = true;
    if (on && !this._tiltBound) {
      this._tiltBound = true;
      addEventListener('deviceorientation', (e) => {
        if (e.beta == null) return;
        const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 90;
        const raw = ang === 90 ? e.beta : ang === 270 || ang === -90 ? -e.beta : e.gamma;
        if (this.recal || this.neutral == null) { this.neutral = raw; this.recal = false; }
        let v = (raw - this.neutral) / 24;
        if (Math.abs(v) < 0.1) v = 0;
        this.tilt = Math.max(-1, Math.min(1, v));
      });
    }
  }

  // Shake for tricks: a quick shake of the phone in the air does a trick.
  setShake(on) {
    this.shakeOn = on;
    if (on && !this._shakeBound) {
      this._shakeBound = true;
      this.shakeAt = -1e9;
      addEventListener('devicemotion', (e) => {
        if (!this.shakeOn) return;
        const a = e.acceleration;
        let mag;
        if (a && a.x != null) mag = Math.hypot(a.x, a.y, a.z);
        else {
          const g = e.accelerationIncludingGravity;
          if (!g || g.x == null) return;
          mag = Math.abs(Math.hypot(g.x, g.y, g.z) - 9.8);
        }
        if (mag > 13 && performance.now() - this.shakeAt > 600) this.shakeAt = performance.now();
      });
    }
  }

  read(autoGas) {
    const k = this.keys;
    let steer = 0;
    if (this.tiltOn) steer = this.tilt || 0;
    const left = k.has('ArrowLeft') || k.has('KeyA') || this.touch.left;
    const right = k.has('ArrowRight') || k.has('KeyD') || this.touch.right;
    if (left || right) steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (this.joy) steer = this.joy;
    let gas = k.has('ArrowUp') || k.has('KeyW') || this.touch.gas;
    const brake = k.has('ArrowDown') || k.has('KeyS') || k.has('KeyX') || this.touch.brake;
    let drift = k.has('Space') || this.touch.drift;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.2) steer = Math.max(-1, Math.min(1, ax));
      if (p.buttons[0]?.pressed || p.buttons[7]?.pressed) gas = true;
      if (p.buttons[5]?.pressed || p.buttons[4]?.pressed) drift = true;
      const itemBtn = p.buttons[2]?.pressed || p.buttons[1]?.pressed;
      if (itemBtn && !this._padItem) this.itemPressed = true;
      this._padItem = itemBtn;
      this._padLook = p.buttons[3]?.pressed;
      if (p.buttons[9]?.pressed && !this._padPause) this.pausePressed = true;
      this._padPause = p.buttons[9]?.pressed;
    }

    if (autoGas && !brake) gas = true;
    const item = this.itemPressed;
    this.itemPressed = false;
    // Held state too, so a long press can drag an item behind the kart.
    let itemDown = k.has('KeyE') || k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyF') || this.touch.item || !!this._padItem;
    if (item) itemDown = true;
    this.lookBack = k.has('KeyC') || k.has('KeyR') || this.touch.look || !!this._padLook;
    const hKey = k.has('KeyH');
    const horn = this.hornPressed || (hKey && !this._hKey);
    this._hKey = hKey;
    this.hornPressed = false;
    const shake = !!this.shakeOn && performance.now() - (this.shakeAt ?? -1e9) < 350;
    return { steer, gas, brake, drift, item, itemDown, horn, shake };
  }

  consumePause() {
    const p = this.pausePressed;
    this.pausePressed = false;
    return p;
  }
}
