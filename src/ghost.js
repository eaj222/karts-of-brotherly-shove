// Time Trial ghosts: your best lap on each course, saved in this browser.
const KEY = 'kobs-ghosts-v1';
export const GHOST_STEP = 0.1; // seconds between samples

function all() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}

export function loadGhost(courseId) {
  const g = all()[courseId];
  return g && Array.isArray(g.f) && g.f.length > 10 ? g : null;
}

export function saveGhost(courseId, ghost) {
  const data = all();
  data[courseId] = ghost;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full: skip */ }
}

// Sample at time t (seconds into the lap): [x, z, y, heading, s].
export function sampleGhost(g, t) {
  const f = t / GHOST_STEP;
  const i = Math.floor(f);
  if (i < 0 || i >= g.f.length - 1) return null;
  const a = g.f[i];
  const b = g.f[i + 1];
  const u = f - i;
  let dh = b[3] - a[3];
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + dh * u, a[4] + (b[4] - a[4]) * u];
}
