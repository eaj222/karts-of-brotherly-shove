// Game content: drivers, karts, items, difficulty, lingo and radio lines.
// Every character here is original. No real people, mascots or brands.

export const WEIGHT_CLASSES = {
  light: { label: 'Light', top: 29.5, accel: 16, turn: 2.45, mass: 1.0 },
  medium: { label: 'Medium', top: 30.5, accel: 14, turn: 2.2, mass: 1.4 },
  heavy: { label: 'Heavy', top: 31.5, accel: 12.5, turn: 2.0, mass: 2.0 },
};

export const KART_BODIES = {
  grill: { name: 'Flattop Grill', blurb: 'A sizzling cheesesteak griddle on wheels', top: 0, accel: 0, turn: 0, mass: 0 },
  hoagie: { name: 'Hoagie Roll', blurb: 'A long sesame roll, toppings spilling out', top: 0.8, accel: -1, turn: 0, mass: 0 },
  icecart: { name: 'Water Ice Cart', blurb: 'A street pushcart with a striped umbrella', top: -0.5, accel: 1.5, turn: 0.05, mass: -0.2 },
  bus: { name: 'Mini Bus', blurb: 'A stubby city bus. Route sign reads JAWN', top: 0.3, accel: -0.5, turn: -0.15, mass: 0.6 },
  ring: { name: 'Ring Rider', blurb: 'A boxing ring on wheels, ropes and all', top: 0.3, accel: 0.8, turn: 0.03, mass: 0, unlock: 'kid' },
  stoop: { name: 'Rowhome Stoop', blurb: 'Marble front steps with a porch light and awning. Heavy and grippy', top: -0.3, accel: -0.8, turn: -0.1, mass: 0.5, grip: 0.3 },
  shell: { name: 'Racing Shell', blurb: 'A rowing shell with the oars out as side wings. Turns sharp', top: 0, accel: 0.4, turn: 0.14, mass: -0.2 },
  trolley: { name: 'Vintage Trolley', blurb: 'A little green streetcar, pole sparking overhead. Fast once it gets going', top: 0.9, accel: -1.2, turn: -0.05, mass: 0.3 },
  pwagon: { name: 'Pretzel Wagon', blurb: 'A vendor wagon stacked with pretzels. Quick off the line', top: -0.6, accel: 1.8, turn: 0, mass: -0.1 },
  float: { name: 'Parade Float', blurb: 'Feathers, sequins and mirrors, Mummer style. Turns sharp', top: -0.2, accel: 0.3, turn: 0.12, mass: 0, shop: true },
  coach: { name: 'Colonial Coach', blurb: 'A horseless carriage with a tricorn on the hood. Grips the cobbles, ice and sand', top: 0, accel: 0, turn: 0.02, mass: 0.2, grip: 0.5 },
};

// Toppers pop open on big jumps and let you glide a little farther.
export const TOPPERS = {
  none: { name: 'None' },
  awning: { name: 'Striped Awning' },
  pizza: { name: 'Pizza Box' },
  fan: { name: 'Mummer Fan', shop: true },
  parasail: { name: 'Pigeon-Wing Parasail', shop: true },
};

// Horns: tap the horn button (or H). You also honk when you bump someone.
export const HORNS = {
  beep: { name: 'Beep beep' },
  yo: { name: '"Yo!"', say: 'Yo!' },
  jawn: { name: '"Jawn!"', say: 'Jawn!' },
  brake: { name: 'Bus air brake' },
};

export const WHEELS = {
  pretzel: { name: 'Soft Pretzels' },
  manhole: { name: 'Manhole Covers' },
  gold: { name: 'Gold Rims', shop: true },
  whitewall: { name: 'Whitewalls', shop: true },
  bottlecap: { name: 'Bottle Caps' },
  sneaker: { name: 'Sneaker Soles', grip: 0.15 },
  hubcap: { name: 'Vintage Hubcaps', shop: true },
  cobble: { name: 'Cobblestone Rollers', grip: 0.25, shop: true },
};

export const DRIVERS = [
  {
    id: 'joey', name: 'Joey Flattop', weight: 'medium', kart: 'grill', wheels: 'manhole',
    skin: '#e0ac69', shirt: '#f4f4f4', pants: '#2b2b2b', hat: 'paper', hair: '#2a1a10', paint: '#d9452b',
    bio: 'South Philly cheesesteak cook, spatula in his back pocket.',
    lines: ['Wit or witout?', 'Order up, crumbum!', 'You just got chopped!'],
  },
  {
    id: 'nonna', name: 'Nonna Rosa', weight: 'light', kart: 'icecart', wheels: 'pretzel',
    skin: '#f1c27d', shirt: '#7a3366', pants: '#3b2a3a', hat: 'bun', hair: '#cfcfcf', paint: '#3aa0d8',
    bio: 'Italian Market grandma who drives like she shops: elbows out.',
    lines: ['Mangia, slowpoke!', 'Eh, you call that driving?', 'I got sauce on the stove!'],
  },
  {
    id: 'bigdee', name: 'Big Dee', weight: 'heavy', kart: 'bus', wheels: 'manhole',
    skin: '#8d5524', shirt: '#1f3f7a', pants: '#1a2030', hat: 'cap', capColor: '#1f3f7a', hair: '#111111', paint: '#f2e6c9',
    bio: 'Retired city bus driver. Thirty years on the route, never late.',
    lines: ['Step to the rear!', 'Next stop: last place!', 'Exact change only!'],
  },
  {
    id: 'sal', name: 'Strutter Sal', weight: 'medium', kart: 'hoagie', wheels: 'pretzel',
    skin: '#c68642', shirt: '#ffcc22', pants: '#7a2bd1', hat: 'plume', hair: '#3a2a1a', paint: '#7a2bd1',
    bio: 'Mummer in a giant sequined, feathered suit that is still getting finished.',
    lines: ['Golden slippers, baby!', 'Strut it out!', 'Feathers in your face!'],
  },
  {
    id: 'pidge', name: 'Pidge', weight: 'light', kart: 'hoagie', wheels: 'pretzel', special: 'pigeon',
    skin: '#8a8f99', shirt: '#8a8f99', pants: '#8a8f99', hat: 'none', hair: '#8a8f99', paint: '#e8b04a',
    bio: 'A street-smart pigeon who rides on a stack of soft pretzels.',
    lines: ['Coo coo, youse!', 'Crumbs for days!', 'Bird is the word!'],
  },
  {
    id: 'marge', name: 'Meter Marge', weight: 'heavy', kart: 'grill', wheels: 'manhole',
    skin: '#ffdbac', shirt: '#2f3a2f', pants: '#2b2b2b', hat: 'cap', capColor: '#222222', hair: '#b5651d', paint: '#f2c230',
    bio: 'Parking enforcer with a ticket book and zero mercy. The rival.',
    lines: ["You're double-parked.", 'Ticket for you, hon.', 'Meter just ran out!'],
  },
  {
    id: 'kiki', name: 'Kiki Fishtown', weight: 'light', kart: 'pwagon', wheels: 'pretzel',
    skin: '#c68642', shirt: '#1fa3a3', pants: '#2b2b2b', hat: 'beanie', hair: '#ff7ab8', paint: '#ff7ab8',
    bio: 'Fishtown muralist and barista. Paint on her overalls, coffee in the cupholder.',
    lines: ['That\'s a vibe, jawn.', 'You just got muraled!', 'Fresh paint, don\'t touch!'],
  },
  {
    id: 'tricorn', name: 'Professor Tricorn', weight: 'medium', kart: 'coach', wheels: 'whitewall',
    skin: '#ffdbac', shirt: '#1b3a7a', pants: '#d8c9a0', hat: 'tricorn', hair: '#e8e8e8', paint: '#1b3a7a',
    bio: 'Old City tour guide who has not broken character since 1987.',
    lines: ['Huzzah, citizens!', 'Give me liberty or give me the lead!', 'Taxation without acceleration!'],
  },
  {
    id: 'rowan', name: 'Rowan Rowe', weight: 'light', kart: 'shell', wheels: 'manhole',
    skin: '#8d5524', shirt: '#2b8bff', pants: '#2b8bff', hat: 'cap', capColor: '#ffffff', hair: '#111111', paint: '#2b8bff',
    bio: 'Schuylkill rower who is up at 5 AM and shouts strokes at everyone.',
    lines: ['Power ten!', 'Catch, drive, finish!', 'Eyes in the boat, youse!'],
  },
  {
    id: 'bree', name: 'Bree Down-the-Shore', weight: 'medium', kart: 'stoop', wheels: 'sneaker',
    skin: '#f1c27d', shirt: '#d42a2a', pants: '#d42a2a', hat: 'visor', hair: '#f2d27a', paint: '#ffcc22',
    bio: 'Lifeguard who counts the days until summer weekends at the shore.',
    lines: ['Wooder\'s warm!', 'No running on the boardwalk!', 'Everything\'s better down the shore!'],
  },
  {
    id: 'wisp', name: 'Warden Wisp', weight: 'heavy', kart: 'trolley', wheels: 'manhole', special: 'ghost',
    skin: '#eef3ff', shirt: '#eef3ff', pants: '#eef3ff', hat: 'none', hair: '#eef3ff', paint: '#5d6470',
    bio: 'A friendly ghost from the old prison on Fairmount Avenue. He just wants to get out.',
    lines: ['Boooo-ahd Street!', 'I just wanna get ouuut!', 'Rattle rattle, youse!'],
  },
  {
    id: 'kid', name: 'Kid Kensington', weight: 'medium', kart: 'ring', wheels: 'manhole', unlock: 'kid',
    skin: '#d8a27a', shirt: '#b5162b', pants: '#2b2b2b', hat: 'headband', hair: '#3a2416', paint: '#2b6cd1',
    bio: 'Scrappy underdog from a corner boxing gym. Trains on the museum steps. Fights harder the further back he is.',
    lines: ['One more round!', 'Kensington don\'t quit!', 'I been knocked down before, jawn!'],
  },
  {
    id: 'jawn', name: 'The Jawn', weight: 'medium', kart: 'hoagie', wheels: 'gold', special: 'blob', unlock: 'jawn',
    skin: '#6fd16b', shirt: '#6fd16b', pants: '#6fd16b', hat: 'none', hair: '#6fd16b', paint: '#ffd700',
    bio: 'A fuzzy blob nobody can describe. Is it a jawn? It is the Jawn.',
    lines: ['...jawn.', 'Jawn.', 'JAWN!'],
  },
];

// Locked racers and karts, and how to earn them.
export const UNLOCKS = {
  kid: { label: 'Kid Kensington and the Ring Rider kart', how: 'Run the museum steps and finish top 3 on Parkway Climb' },
  jawn: { label: 'The Jawn', how: 'Win the gold in every cup on Whiz Wit' },
};

export const DIFFICULTIES = {
  plain: { name: 'Plain', blurb: 'Chill computer racers, gentle items', aiSpeed: 0.84, aiItemSkill: 0.35, rubber: 0.12 },
  wit: { name: 'Wit', blurb: 'The normal game', aiSpeed: 0.95, aiItemSkill: 0.65, rubber: 0.07 },
  whiz: { name: 'Whiz Wit', blurb: 'Fast, aggressive racers who use items smart', aiSpeed: 1.01, aiItemSkill: 1.0, rubber: 0.04 },
};

export const ITEMS = {
  cheesesteak: { name: 'Cheesesteak', icon: '🥖', uses: 3 },
  hoagie: { name: 'Six-Foot Hoagie', icon: '🥪', uses: 1 },
  lid: { name: 'Trash Can Lid', icon: '🗑️', uses: 1 },
  pretzel: { name: 'Pretzel Boomerang', icon: '🥨', uses: 1 },
  balloon: { name: 'Wooder Balloon', icon: '💧', uses: 1 },
  battery: { name: 'Battery Barrage', icon: '🔋', uses: 1 },
  pothole: { name: 'Pothole', icon: '🕳️', uses: 1 },
  mustard: { name: 'Mustard Slick', icon: '🟡', uses: 1 },
  pigeons: { name: 'Pigeon Flock', icon: '🐦', uses: 1 },
  snowball: { name: 'The Snowball', icon: '❄️', uses: 1 },
  strut: { name: 'Mummer Strut', icon: '🪶', uses: 1 },
  bell: { name: 'Cracked Bell', icon: '🔔', uses: 1 },
  waterice: { name: 'Water Ice', icon: '🍧', uses: 1 },
  cones: { name: 'Construction Cones', icon: '🚧', uses: 1 },
  grease: { name: 'Greased Pole', icon: '🧈', uses: 1 },
  tow: { name: 'The Tow Truck', icon: '🛻', uses: 1 },
  mystery: { name: 'Mystery Jawn', icon: '❓', uses: 1 },
};

// What a Mystery Jawn can turn out to be when it's a dud.
export const DUDS = [
  'A lost parking ticket. Jawn.',
  'Half a soft pretzel. Somebody bit it.',
  'A SEPTA token from 1987.',
  'One flip-flop from down the shore.',
  'A coupon for a pothole repair that never shows up.',
  'A rubber band. That\'s it. That\'s the jawn.',
];

// Item odds by race position bucket (front, middle, back).
export const ITEM_ODDS = {
  front: { lid: 3, pothole: 3, mustard: 3, pretzel: 2, battery: 2, cheesesteak: 1, balloon: 1, waterice: 1, cones: 3, mystery: 1 },
  middle: { pretzel: 3, balloon: 3, battery: 2, cheesesteak: 2, pothole: 1, mustard: 1, lid: 1, pigeons: 1, hoagie: 1, waterice: 2, bell: 2, cones: 1, grease: 2, mystery: 2 },
  back: { cheesesteak: 4, hoagie: 3, pigeons: 3, balloon: 2, pretzel: 1, bell: 2, strut: 2, waterice: 1, grease: 1, tow: 2, mystery: 2 },
};

export const LINGO = {
  hunos: ["We doin' hunos!", 'Hunnid on Broad, jawn!', 'Catch me down the shore!'],
  boost: ['Jeet yet? Eat my dust!', 'Wit extra!', "Ard, I'm out!"],
  hit: ['Get outta here, crumbum!', 'Youse got cooked!', "That's a jawn for you!"],
  wipeout: ["Ah, c'mon!", "Yo, what was that?!", "I didn't even see it, jawn!"],
  passed: ["Yo, that's dirty!", "Sike, I'm comin' back!"],
  win: ['Wooder ice for everybody!', 'Ring the bell!'],
  lose: ['I was double-parked.', 'Next year, bul.'],
  shiny: ['Fresh from the suds!', 'Shiny like a new hubcap!'],
};

// Making it to the top of the museum steps.
export const STEPS = {
  popup: ['YOU RAN THE STEPS!', 'TOP OF THE STEPS!', 'STEPS: CONQUERED!'],
  radio: [
    ['Big Sal', 'Somebody cue the trumpets! They ran the steps!'],
    ['Tina from Tacony', 'Up the steps in a go-kart. Don\'t try that at home. Or at the museum.'],
    ['Big Sal', 'Who needs a training montage? Just floor it!'],
  ],
  kid: [
    ['Big Sal', 'Kid Kensington takes the steps like he owns \'em! The whole gym is screamin\'!'],
    ['Tina from Tacony', 'That kid runs these steps every morning. Today he did it in a boxing ring on wheels.'],
  ],
};

export const RADIO = {
  trial: [
    ['Tina from Tacony', 'Time Trial! Just you, the clock, and a see-through version of yourself. Spooky.'],
    ['Big Sal', 'No traffic, no zombies, no excuses. Go beat your ghost, jawn.'],
  ],
  trialDone: [
    ['Big Sal', 'Clock\'s stopped! Let\'s see if you beat that ghost.'],
    ['Tina from Tacony', 'That\'s the run. Your ghost is shakin\'.'],
  ],
  intro: [
    ["Big Sal", "Good mornin', Philly! You're on Jawn FM and the karts are on Broad."],
    ['Tina from Tacony', "Traffic report: Broad Street's a parking lot again. Perfect racing weather."],
    ['Big Sal', "I'm callin' it now: this race is fixed. They're all fixed."],
  ],
  lap2: [
    ['Tina from Tacony', 'Lap two. Somebody already got sent to Stadium Court. Classic.'],
    ['Dougie the Producer', '*air horn*'],
    ['Big Sal', 'Caller on line two says the pothole by City Hall is "load-bearing."'],
  ],
  final: [
    ['Big Sal', "FINAL LAP! If you're not shovin', you're not tryin'!"],
    ['Tina from Tacony', 'Final lap, folks. Grab a soft pretzel, this is gonna be ugly.'],
  ],
  court: [
    ['Tina from Tacony', 'And that is a trip to Stadium Court. The judge is NOT happy.'],
    ['Big Sal', 'Two seconds in the slammer. Do the time, crumbum.'],
  ],
  finishWin: [
    ['Big Sal', "Unbelievable! Ring the bell, we got a champ!"],
    ['Tina from Tacony', 'A winner on Broad Street. Somebody call the shore, the party is ON.'],
  ],
  finishLose: [
    ['Tina from Tacony', "Tough break. There's always next year. There's ALWAYS next year."],
    ['Big Sal', 'I told youse it was fixed!'],
  ],
};

export const LAPS = 3;

export const CUSTOM_OPTIONS = {
  skin: ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e'],
  shirt: ['#2b6cd1', '#d9452b', '#1e8a4c', '#f2c230', '#7a2bd1', '#111111', '#f4f4f4', '#ff7ab8'],
  pants: ['#2b2b2b', '#1a2a4a', '#6b5440', '#3a3a3a', '#7a2bd1'],
  hair: ['#111111', '#3a2a1a', '#b5651d', '#e8c26a', '#cfcfcf', '#d9452b'],
  paint: ['#d9452b', '#2b6cd1', '#1e8a4c', '#f2c230', '#7a2bd1', '#111111', '#f4f4f4', '#ff7ab8', '#004c54'],
  hat: [
    { id: 'none', name: 'No hat' },
    { id: 'cap', name: 'Ball cap' },
    { id: 'beanie', name: 'Winter beanie' },
    { id: 'paper', name: 'Paper cook hat' },
    { id: 'plume', name: 'Mummer plume' },
    { id: 'tricorn', name: 'Tricorn' },
    { id: 'headband', name: "Boxer's Headband", shop: true },
    { id: 'hardhat', name: 'Hard Hat', shop: true },
    { id: 'crown', name: 'Mummer King Crown', shop: true },
    { id: 'santa', name: 'Santa Hat', shop: true },
  ],
  lines: ['Yo!', 'Jawn!', 'Get outta here, crumbum!', "We doin' hunos!", 'Wooder ice for everybody!', 'Youse got cooked!'],
};

// Surprise street characters that jump out from the sidewalk.
export const JUMPER_LINES = {
  zombie: {
    spawn: ['Braaaains... and a hoagie...', 'Is this the line for cheesesteaks?', 'Uhhhhh... jawn...'],
    hit: ['Zombie down! He just wanted directions!', 'You spooked the zombie!', 'Zombie said "Wooder ice" and vanished!'],
    radio: [
      ['Tina from Tacony', "Heads up: we got reports of zombies on Broad. Must be a Tuesday."],
      ['Big Sal', "Caller says the zombies are only out 'cause the hoagie shop opened early."],
    ],
  },
  mummer: {
    spawn: ["Oh dem golden slippers!", 'Strut, strut, strut!', 'New Year\'s came early, hon!'],
    hit: ['Feathers everywhere!', 'You broke up the strut!', 'Sequins in your teeth!'],
    radio: [
      ['Tina from Tacony', 'A Mummers brigade is struttin\' across Broad. In December. Nobody\'s surprised.'],
      ['Big Sal', "Those strutters practice all year. Don't you dare hit 'em. Unless you have to."],
    ],
  },
};

// What you say depends on what got you.
export const WIPEOUT_BY = {
  pothole: ['Who put that pothole there?!', 'That pothole been there since the Bicentennial!', 'Streets Department, fix this jawn!'],
  grease: ['Somebody greased me like a pole on parade day!', 'I can\'t steer, jawn!', 'Slippery like Broad Street after a big win!'],
  tow: ['I was only double-parked for a minute!', 'Yo, put me down! I got a cheesesteak in here!', 'The tow guy got me AGAIN?!'],
  mustard: ['Mustard slick! I\'m slidin\' like a soft pretzel!', 'Who spilled the mustard?!', 'Yo, that\'s a whole jar of mustard!'],
  balloon: ['My drawls are soaked!', 'Wooder balloon to the face!', 'Who threw wooder at me?!'],
  battery: ['Batteries?! I\'m not Santa!', 'Ow! Double-A\'s!', 'Who\'s throwin\' batteries?!'],
  pretzel: ['Got hit by a pretzel, man!', 'Pretzel to the dome!', 'That pretzel came back around!'],
  pigeons: ['Get these pigeons off me!', 'Pigeons! I can\'t see!', 'Shoo! Shoo, birds!'],
  zombie: ['Ahh! Zombie!', 'That zombie came outta nowhere!', 'Yo, zombie, watch where you\'re walkin\'!'],
  mummer: ['I got Mummer feathers everywhere!', 'Ran right into the strut!', 'Golden slippers in my grill!'],
  car: ['Who parked in the median?!', 'Double-parked again!', 'Move your car, bul!'],
  bus: ['Step to the rear!', 'That bus don\'t stop for nobody!', 'Got clipped by the bus!'],
  tree: ['Hugged a tree. Not on purpose.', 'Where\'d that tree come from?!'],
  wall: ['Scraped the curb!', 'Kissed the curb, jawn!'],
  bell: ['Bonked the Liberty Bell!', 'Don\'t crack it worse!'],
  betsy: ['Sorry, Betsy!', 'Watch the flag lady!'],
  crate: ['Cabbage to the face!', 'Who rolls produce into the street?!', 'I got tomatoes in my grill!'],
  barrel: ['Hot! Hot barrel!', 'Watch the barrel fire, jawn!'],
  stall: ['Sorry about the peppers!', 'Knocked over the lemons!'],
  fountain: ['Fountain got me! I\'m drippin\'!', 'Who turned the fountain on the street?!', 'Free car wash, I guess!'],
  strut: ['Run over by a string band!', 'Sequins! Everywhere! I\'m blind!', 'Got strutted on!'],
  bell: ['That bell rang my bell!', 'Ding dong, I\'m wrong!', 'My ears are still ringin\'!'],
  waterice: ['BRAIN FREEZE!', 'Cherry water ice to the face!', 'Ow, my head! Too cold!'],
  geese: ['Geese! Why is it always geese?!', 'That goose looked me dead in the eye!', 'Honk if you hate geese!'],
  boathouse: ['Who parked a boathouse there?!'],
  cone: ['Cones! On a race day?!', 'PennDOT strikes again!', 'Who leaves cones in the lane?!'],
  football: ['Football to the helmet! I don\'t even have a helmet!', 'Who threw that?! Nice spiral though.', 'Incomplete pass! Off my kart!'],
  grill: ['I got burger grease on my wheels!'],
  traffic: ['Schuylkill\'s a parking lot again!', 'Who taught you to merge?!', 'Rear-ended on the expressway. Classic.'],
  ghost: ['A GHOST! I saw a ghost!', 'Something cold just went through me!', 'Boooo yourself, jawn!'],
  rubble: ['Who left a wall in the road?!', 'That brick\'s older than my grandpop!'],
  skater: ['Sorry! Didn\'t see you on the ice!'],
  crowd: ['Sorry! Sorry! Enjoy your lunch!', 'I got somebody\'s roast pork on my windshield!', 'Yo, it\'s the lunch rush, watch it!'],
  planter: ['Who put flowers in the street?!', 'I hit the planter. The flowers are fine.'],
  snowball: ['Snowball to the face!', 'Who\'s throwin\' snowballs in this town?!'],
  trick: ['Landed it on my head!', 'Too much sauce on that trick!', 'Stuck the landing... with my face!'],
};

// Air tricks: press DRIFT while you're flying off a jump.
export const TRICKS = {
  flip: 'Front Flip',
  backflip: 'Backflip',
  rollL: 'Barrel Roll',
  rollR: 'Barrel Roll',
  spin: 'Three-Sixty',
};
export const TRICK_CHEERS = ['Wit it!', 'Jawn-tastic!', 'Clean, bul!', 'Philly special!', 'Hunos in the air!'];

// The rarest item in the game. A nod to the day Philly fans pelted Santa with snowballs.
export const SANTA = {
  got: [
    ['Big Sal', "Is that... a SNOWBALL? This city has history with Santa. Don't do it. ...Do it."],
    ['Tina from Tacony', 'Somebody just pulled THE snowball. Santa, if you\'re listening, stay off Broad Street.'],
  ],
  appear: [
    ['Tina from Tacony', "SANTA SIGHTING on Broad! Whoever's got that snowball, this is your moment!"],
    ['Big Sal', "There he is! The big guy's joggin' across Broad! Let it fly!"],
  ],
  win: [
    ['Big Sal', 'THEY HIT SANTA! Race over! Somebody give that kid a trophy and a lawyer!'],
    ['Tina from Tacony', 'Direct hit on Santa! Just like the old days! That is an automatic WIN!'],
  ],
  lose: [
    ['Big Sal', 'Somebody beaned Santa and the race is OVER. Only in Philly.'],
  ],
  santa: ['Ho ho ho!', 'Ho ho... hey!', 'You\'re on the list now, jawn!'],
};

// Coins you bank after each race buy these in the Coin Shop.
export const SHOP = [
  { id: 'paint-gold', type: 'paint', name: 'Gold Paint', value: '#d4af37', price: 60 },
  { id: 'paint-chrome', type: 'paint', name: 'Chrome Paint', value: '#c9ced6', price: 60 },
  { id: 'paint-neon', type: 'paint', name: 'Neon Green', value: '#39ff14', price: 40 },
  { id: 'paint-orange', type: 'paint', name: 'Traffic Cone Orange', value: '#ff6a00', price: 30 },
  { id: 'paint-sky', type: 'paint', name: 'Water Ice Blue', value: '#7fd6ff', price: 30 },
  { id: 'paint-night', type: 'paint', name: 'Midnight', value: '#1a1a40', price: 30 },
  { id: 'hat-headband', type: 'hat', name: "Boxer's Headband", value: 'headband', price: 30 },
  { id: 'hat-hardhat', type: 'hat', name: 'Hard Hat', value: 'hardhat', price: 50 },
  { id: 'hat-crown', type: 'hat', name: 'Mummer King Crown', value: 'crown', price: 90 },
  { id: 'hat-santa', type: 'hat', name: 'Santa Hat', value: 'santa', price: 100 },
  { id: 'wheels-gold', type: 'wheels', name: 'Gold Rims', value: 'gold', price: 80 },
  { id: 'wheels-whitewall', type: 'wheels', name: 'Whitewalls', value: 'whitewall', price: 50 },
  { id: 'wheels-hubcap', type: 'wheels', name: 'Vintage Hubcaps', value: 'hubcap', price: 40 },
  { id: 'wheels-cobble', type: 'wheels', name: 'Cobblestone Rollers (extra grip)', value: 'cobble', price: 70 },
  { id: 'kart-float', type: 'kart', name: 'Parade Float kart', value: 'float', price: 120 },
  { id: 'topper-fan', type: 'topper', name: 'Mummer Fan topper', value: 'fan', price: 60 },
  { id: 'topper-parasail', type: 'topper', name: 'Pigeon-Wing Parasail topper', value: 'parasail', price: 80 },
  { id: 'line-ard', type: 'line', name: '"Ard, let\'s go!"', value: "Ard, let's go!", price: 20 },
  { id: 'line-myjawn', type: 'line', name: '"That\'s my jawn!"', value: "That's my jawn!", price: 20 },
  { id: 'line-hoagie', type: 'line', name: '"Hoagies, not subs!"', value: 'Hoagies, not subs!', price: 20 },
  { id: 'line-shore', type: 'line', name: '"Down the shore, everything\'s better!"', value: "Down the shore, everything's better!", price: 20 },
  { id: 'line-wit', type: 'line', name: '"Wit or witout?"', value: 'Wit or witout?', price: 20 },
  { id: 'line-crumbums', type: 'line', name: '"Youse are all crumbums!"', value: 'Youse are all crumbums!', price: 20 },
];
// Coins for where you finish, on top of every coin you grabbed.
export const PLACE_BONUS = [20, 12, 8, 4, 4, 4, 4, 4];
