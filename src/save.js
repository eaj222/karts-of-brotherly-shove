// Progress saves automatically in this browser (localStorage).
const KEY = 'kobs-save-v1';

const DEFAULTS = {
  customRacers: [],
  bestLapMs: {},
  bestRaceMs: {},
  trophies: {},
  cups: {},
  coins: 0,
  unlocked: [],
  settings: { difficulty: 'wit', autoGas: null, steerAssist: false, sound: true },
};

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return clone(DEFAULTS);
    const data = JSON.parse(raw);
    return {
      ...clone(DEFAULTS),
      ...data,
      settings: { ...DEFAULTS.settings, ...(data.settings || {}) },
    };
  } catch {
    return clone(DEFAULTS);
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage full or blocked: keep playing without saving */
  }
}

// A save code lets players move progress to another device by hand.
export function exportCode(save) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

export function importCode(code) {
  const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (typeof data !== 'object' || !data) throw new Error('bad code');
  return { ...clone(DEFAULTS), ...data, settings: { ...DEFAULTS.settings, ...(data.settings || {}) } };
}

const BAD_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'fag', 'nigg', 'slut', 'whore', 'rape', 'nazi'];

// Keeps typed names and plates friendly, since the game is shared online.
export function cleanText(text, max = 16) {
  let t = String(text || '').replace(/[<>]/g, '').slice(0, max).trim();
  const lower = t.toLowerCase().replace(/[^a-z]/g, '');
  if (BAD_WORDS.some((w) => lower.includes(w))) t = 'Jawn';
  return t;
}
