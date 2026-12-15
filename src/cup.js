// The Cheesesteak Cup: all four courses in a row against the same racers.
// Points by finishing place add up; top three after the last race get a cup.
import { COURSE_ORDER, COURSES } from './courses.js';

export const CUP = {
  name: 'Cheesesteak Cup',
  courses: COURSE_ORDER,
  points: [15, 12, 10, 8, 6, 4, 2, 1],
  prize: [60, 40, 25],
  radio: {
    1: ['Big Sal', 'The Cheesesteak Cup stays in the family tonight. Wit wiz, baby!'],
    2: ['Tina from Tacony', 'Second in the Cup. Respectable. Your mom would still ask why not first.'],
    3: ['Big Sal', 'Bronze! Hey, a podium\'s a podium. Go get a water ice.'],
    0: ['Big Sal', 'No cup this time. Shake it off and run it back, jawn.'],
  },
};

export class CupRun {
  constructor(spec, difficulty, opponents) {
    this.spec = spec;
    this.difficulty = difficulty;
    this.opponents = opponents;
    this.i = 0; // races finished
    this.points = new Map();
    this.gained = new Map();
    this.lastPlace = new Map();
  }

  get course() { return CUP.courses[this.i]; }
  get courseName() { return COURSES[this.course]?.name || ''; }
  get total() { return CUP.courses.length; }
  get done() { return this.i >= CUP.courses.length; }

  record(rows) {
    this.gained.clear();
    rows.forEach((r, place) => {
      const pts = CUP.points[place] || 0;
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
