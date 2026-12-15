// Cups: four courses in a row against the same racers. Points by finishing
// place add up; top three after the last race get a cup.
import { COURSES } from './courses.js';

const LOSE = ['Big Sal', 'No cup this time. Shake it off and run it back, jawn.'];

export const CUPS = {
  cheesesteak: {
    id: 'cheesesteak',
    name: 'Cheesesteak Cup',
    icon: '🥩',
    trophy: '🏆',
    courses: ['broad', 'market', 'parkway', 'boathouse'],
    radio: {
      1: ['Big Sal', 'The Cheesesteak Cup stays in the family tonight. Wit wiz, baby!'],
      2: ['Tina from Tacony', 'Second in the Cup. Respectable. Your mom would still ask why not first.'],
      3: ['Big Sal', 'Bronze! Hey, a podium\'s a podium. Go get a water ice.'],
      0: LOSE,
    },
  },
  waterice: {
    id: 'waterice',
    name: 'Water Ice Cup',
    icon: '🍧',
    trophy: '🪡',
    trophyName: 'golden needle and thread',
    courses: ['oldcity', 'wissahickon', 'manayunk', 'reading'],
    radio: {
      1: ['Tina from Tacony', 'The golden needle and thread! Betsy herself would sew you a flag for that.'],
      2: ['Big Sal', 'Second in the Water Ice Cup. Cherry, not lemon. Still sweet.'],
      3: ['Tina from Tacony', 'Bronze! You climbed the Wall and lived. That counts.'],
      0: LOSE,
    },
  },
  pretzel: {
    id: 'pretzel',
    name: 'Soft Pretzel Cup',
    icon: '🥨',
    trophy: '🥨',
    courses: ['schuylkill', 'bridge', 'easternstate', 'pennslanding'],
    radio: {
      1: ['Big Sal', 'A golden soft pretzel! Twisted, salted, and all yours. Mustard\'s on the house!'],
      2: ['Tina from Tacony', 'Second in the Pretzel Cup. You beat the traffic AND the ghosts. Almost.'],
      3: ['Big Sal', 'Bronze pretzel! Still warm. Still delicious.'],
      0: LOSE,
    },
  },
  jawn: {
    id: 'jawn',
    name: 'Jawn Cup',
    icon: '✨',
    trophy: '🔔',
    courses: ['potholes', 'tailgate', 'shore', 'cityhall'],
    radio: {
      1: ['Big Sal', 'THE JAWN CUP! Top of City Hall! Proclaim liberty throughout all the land, baby!'],
      2: ['Tina from Tacony', 'Second in the Jawn Cup. You climbed City Hall. Most people just take the elevator.'],
      3: ['Big Sal', 'Bronze in the big one. Philly\'s proud of you. Philly\'s just bad at showing it.'],
      0: LOSE,
    },
  },
};

export const CUP_ORDER = ['cheesesteak', 'waterice', 'pretzel', 'jawn'];
export const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
export const CUP_PRIZE = [60, 40, 25];
// Older saves just said 'cup'.
export const cupOf = (choice) => (choice === 'cup' ? CUPS.cheesesteak : choice && choice.startsWith('cup:') ? CUPS[choice.slice(4)] : null);
// Kept for older code paths: the first cup.
export const CUP = { ...CUPS.cheesesteak, points: CUP_POINTS, prize: CUP_PRIZE };

export class CupRun {
  constructor(spec, difficulty, opponents, def = CUPS.cheesesteak) {
    this.def = def;
    this.spec = spec;
    this.difficulty = difficulty;
    this.opponents = opponents;
    this.i = 0; // races finished
    this.points = new Map();
    this.gained = new Map();
    this.lastPlace = new Map();
  }

  get course() { return this.def.courses[this.i]; }
  get courseName() { return COURSES[this.course]?.name || ''; }
  get total() { return this.def.courses.length; }
  get done() { return this.i >= this.def.courses.length; }

  record(rows) {
    this.gained.clear();
    rows.forEach((r, place) => {
      const pts = CUP_POINTS[place] || 0;
      this.points.set(r.name, (this.points.get(r.name) || 0) + pts);
      this.gained.set(r.name, pts);
      this.lastPlace.set(r.name, place);
    });
    this.isPlayer = new Set(rows.filter((r) => r.isPlayer).map((r) => r.name));
    this.i++;
  }

  // Ties go to whoever did better in the latest race.
  standings() {
    return [...this.points.entries()]
      .map(([name, pts]) => ({ name, pts, gained: this.gained.get(name) || 0, isPlayer: this.isPlayer.has(name), last: this.lastPlace.get(name) ?? 99 }))
      .sort((a, b) => b.pts - a.pts || a.last - b.last);
  }

  playerRank() {
    return this.standings().findIndex((r) => r.isPlayer) + 1;
  }
}
