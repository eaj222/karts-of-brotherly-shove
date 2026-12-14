// Keyboard, touch buttons and gamepad all feed one input state.
export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
    this.itemPressed = false;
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

  bindTouch(root) {
    root.querySelectorAll('[data-touch]').forEach((el) => {
      const name = el.dataset.touch;
      const on = (e) => {
        e.preventDefault();
        if (name === 'item' && !this.touch.item) this.itemPressed = true;
        this.touch[name] = true;
        el.classList.add('down');
      };
      const off = (e) => {
        e.preventDefault();
        this.touch[name] = false;
        el.classList.remove('down');
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    });
  }

  read(autoGas) {
    const k = this.keys;
    let steer = 0;
    if (k.has('ArrowLeft') || k.has('KeyA') || this.touch.left) steer -= 1;
    if (k.has('ArrowRight') || k.has('KeyD') || this.touch.right) steer += 1;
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
      if (p.buttons[9]?.pressed && !this._padPause) this.pausePressed = true;
      this._padPause = p.buttons[9]?.pressed;
    }

    if (autoGas && !brake) gas = true;
    const item = this.itemPressed;
    this.itemPressed = false;
    return { steer, gas, brake, drift, item };
  }

  consumePause() {
    const p = this.pausePressed;
    this.pausePressed = false;
    return p;
  }
}
