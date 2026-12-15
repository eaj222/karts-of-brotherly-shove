// Course layouts. Each course is a closed loop of control points (x, z in
// meters) plus the set pieces that sit on it.
export const COURSES = {
  broad: {
    id: 'broad',
    name: 'Broad Street Run',
    blurb: 'Up Broad to City Hall and back. Buses, a car wash and the subway jump.',
    ctrl: [
      [0, 260], [0, 120], [0, -40], [0, -200], [-10, -300],
      [-60, -360], [-50, -440], [10, -480], [80, -450], [100, -380],
      [150, -320], [190, -230], [200, -120], [200, 0], [200, 120], [190, 230],
      [150, 320], [80, 360], [20, 330],
    ],
    roadHalf: 10,
    wall: 21,
    ramp: [200, 8],
    wash: [200, -72],
    kickers: [520, 1015],
    hall: [-6, 5], // indices into ctrl for City Hall's center
    stadium: [95, 480],
    pickupRows: [[0, 140], [0, -230], [200, -175], [195, 185]],
    coinLines: [[0, 60, 5], [0, -60, -5], [40, -478, 0], [200, 95, -5], [120, 345, 0], [175, -275, 4]],
    extraPads: [[0, 40, -6]],
    buses: [[0, -110, 0], [200, 170, 3]],
    medianCars: [[0, 185], [0, -185]],
    hydrant: [0, -150],
    scenery: 'broad',
  },
  market: {
    id: 'market',
    name: 'Italian Market Mayhem',
    blurb: 'Tight 9th Street between the stalls. Rolling crates, barrel fires and the crate jump.',
    ctrl: [
      [0, 300], [0, 150], [2, 0], [-3, -150], [0, -270],
      [35, -325], [105, -335], [160, -300], [176, -220], [168, -120],
      [182, -20], [172, 80], [178, 190], [160, 285], [110, 330], [45, 332],
    ],
    roadHalf: 7,
    wall: 13,
    ramp: null,
    wash: null,
    kickers: [300],
    market: [30, 560], // the stalls run along this stretch (meters along the track)
    pickupRows: [[0, 200], [0, -60], [170, -150], [176, 140]],
    coinLines: [[0, 100, 3], [-2, -200, -3], [140, -320, 0], [180, 40, 3], [130, 318, 0]],
    extraPads: [[176, -60, 0]],
    barrels: [[172, -250, -4], [172, -100, 4], [181, 0, -3], [176, 230, 4]],
    crates: [90, 190, 420, 500],
    scenery: 'market',
  },
};

export const COURSE_ORDER = ['broad', 'market'];
