import type { Room } from '../types';
import { flag, setFlag, clearFlag, give, remove } from '../state';
import { rect, circle, ellipse, tri, line, keyShape } from './paint';

// ---------------------------------------------------------------------------
// Rooms are plain data: what's clickable, what it says, and what it changes.
// Adding a room means adding an entry here; the engine code doesn't change.
// ---------------------------------------------------------------------------

const FLOOR_Y = 200;

const STARS: [number, number][] = [
  [272, 52], [292, 64], [284, 98], [306, 112], [322, 58], [350, 110], [356, 84], [268, 118], [300, 88], [340, 50],
];

// The Malmi station overpass, painted from a photo (concept-art/malmi-station-walkway-rain.jpg).
// Floor edges and the vanishing point were measured from the painting.
const tube: Room = {
  id: 'tube',
  name: 'Malmi station',
  background: 'tube',
  intro: 'Wednesday evening at Malmi station. Pouring rain, two days to payday, and not a cent for the bus.',
  walk: { left: 41, right: 463, top: 170, bottom: 228 },
  bounds: (y) => [(242 - y) * (319 / 119) + 14, 343 + (y - 123) * (182 / 148) - 14],
  perspective: { horizon: 121, scale: 1.46 },
  spawn: [120, 222],

  // One fluorescent tube flickers on and off.
  draw(g, t) {
    const phase = t % 4200;
    const off = (phase > 3000 && phase < 3080) || (phase > 3200 && phase < 3260) || (phase > 3500 && phase < 3900);
    if (off) rect(g, 0x05080a, 326, 0, 26, 26, 0.75);
  },

  hotspots: [
    {
      id: 'leftWindows', name: 'windows', area: [8, 57, 85, 97], stand: [110, 222],
      look: 'Rain, dark, and the lights of Malmi. Mostly rain.',
      use: "They don't open. Probably for the best.",
      talk: '"Stop raining." It doesn\'t.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [162, 127, 28, 39], stand: [215, 180],
      look: "Overflowing. I don't think anyone has emptied it since 1989.",
      take: "I'm broke, not desperate.",
      use: 'I could add to the pile, but I have nothing to throw away. I have nothing, full stop.',
      talk: 'It smells like it would answer back.',
    },
    {
      id: 'staffDoor', name: 'staff door', area: [229, 99, 18, 50], stand: [245, 172],
      look: 'A grey door with a faded sign. Staff only, and the staff went home in the nineties.',
      use: 'Locked.',
      talk: '"Hello?" Not even an echo.',
    },
    {
      id: 'light', name: 'fluorescent light', area: [322, 0, 34, 28], stand: [330, 180],
      look: 'It flickers like it has something to say. In Morse code. Rude words, probably.',
      use: "It's well out of reach. And fixing lights isn't in my job description.",
      take: 'Out of reach.',
    },
    {
      id: 'farEnd', name: 'far end', area: [308, 104, 42, 24], stand: [318, 171],
      exit: { to: 'study', at: [200, 236] },
      look: "The other end of the tube. Stairs down to the buses, and the long way home.",
    },
    {
      id: 'rightWindows', name: 'windows', area: [428, 36, 212, 97], stand: [405, 205],
      look: 'Rain hammering the glass. No way am I cycling to Kallio in that.',
      use: 'Painted shut. Or rusted shut. Both, probably.',
      talk: '"Stop raining." Still raining.',
    },
    {
      id: 'cupMiddle', name: 'paper cup', area: [172, 196, 20, 16], stand: [185, 205],
      look: 'An empty coffee cup. Even the coffee gave up.',
      take: "No deposit on paper cups. I checked. Mentally.",
    },
    {
      id: 'puddle', name: 'puddle', area: [16, 226, 113, 26], stand: [100, 228],
      look: 'A puddle with a cigarette butt doing slow laps in it.',
      use: 'My boots are waterproof. My patience is not.',
      talk: 'The puddle keeps its thoughts to itself.',
    },
    {
      id: 'cupRight', name: 'paper cup', area: [434, 223, 22, 15], stand: [440, 228],
      look: 'Another abandoned cup. There is a theme here.',
      take: 'I will not start a cup collection.',
    },
  ],
};

const study: Room = {
  id: 'study',
  name: 'Study',
  walk: { left: 20, right: 620, top: 206, bottom: 262 },
  spawn: [200, 236],

  draw(g, t) {
    // Wall and floor
    rect(g, 0x4a3a5c, 0, 0, 640, FLOOR_Y);
    for (let x = 0; x < 640; x += 48) rect(g, 0x43344f, x, 0, 24, FLOOR_Y);
    rect(g, 0x2c2236, 0, FLOOR_Y - 6, 640, 6);
    rect(g, 0x7a5a3c, 0, FLOOR_Y, 640, 70);
    for (let y = FLOOR_Y + 12; y < 270; y += 14) rect(g, 0x6a4c31, 0, y, 640, 2);
    ellipse(g, 0x7d2f3a, 300, 236, 260, 40);
    ellipse(g, 0x9a3c48, 300, 236, 230, 30);

    // Lamp light on the wall
    if (!flag('lampOff')) tri(g, 0xffe9a8, 430, 116, 370, 200, 490, 200, 0.12);
    const dark = flag('lampOff');

    // Bookshelf
    rect(g, 0x4a2e1a, 24, 44, 116, 156);
    rect(g, 0x6a4428, 30, 50, 104, 146);
    const books = [0xbb3333, 0x33aa66, 0x3366bb, 0xccbb33, 0xaa55aa, 0xee8833];
    for (let s = 0; s < 4; s++) {
      const y = 50 + s * 36;
      rect(g, 0x3a2414, 30, y + 32, 104, 5);
      for (let b = 0; b < 9; b++) {
        const h = 26 - (b % 3) * 3;
        rect(g, books[(b * 3 + s * 2) % 6], 33 + b * 11, y + 32 - h, 9, h);
      }
    }

    // Window with night sky
    rect(g, 0x2c2236, 260, 40, 112, 90);
    rect(g, 0x0e1330, 266, 46, 100, 78);
    circle(g, 0xf4efd0, 340, 70, 11);
    circle(g, 0x0e1330, 346, 66, 10);
    STARS.forEach(([x, y], i) => rect(g, 0xffffff, x, y, 2, 2, 0.5 + 0.5 * Math.sin(t / 500 + i * 2)));
    rect(g, 0x2c2236, 314, 46, 4, 78);
    rect(g, 0x2c2236, 266, 84, 100, 4);

    // Desk
    rect(g, 0x6b4326, 400, 150, 150, 10);
    rect(g, 0x58361d, 406, 160, 138, 40);
    if (flag('drawerOpen')) {
      rect(g, 0x2a1a0e, 462, 166, 64, 16);
      rect(g, 0x6b4326, 458, 180, 72, 10);
      if (!flag('gotWinder')) keyShape(g, 0xd9b44a, 486, 174);
    } else {
      rect(g, 0x4a2c16, 466, 168, 56, 16);
      circle(g, 0xd9b44a, 494, 176, 2.5);
    }

    // Lamp
    rect(g, 0x333344, 418, 144, 24, 6);
    rect(g, 0x333344, 428, 120, 4, 24);
    tri(g, dark ? 0x55606e : 0x3d8a6a, 414, 132, 446, 132, 430, 110);
    if (!dark) ellipse(g, 0xfff2b0, 430, 133, 24, 5);

    // Doorway to the hallway
    rect(g, 0x2c2236, 572, 66, 62, 134);
    rect(g, 0x5b6b80, 578, 72, 50, 128);
    rect(g, 0x7b4a2a, 578, 72, 14, 128);
    circle(g, 0xd9b44a, 588, 140, 2.5);

    if (dark) rect(g, 0x000018, 0, 0, 640, 270, 0.35);
  },

  hotspots: [
    {
      id: 'bookshelf', name: 'bookshelf', area: [24, 44, 116, 156], stand: [90, 216],
      look: 'Adventure novels, a big book on clock repair, and one suspiciously thin cookbook.',
      take: "I'll borrow one later. When I'm not locked in.",
      use: 'I flip through the clock book. "Rule one: a stopped clock needs winding." Deep stuff.',
      talk: 'So many stories, so little shelf.',
    },
    {
      id: 'window', name: 'window', area: [260, 40, 112, 90], stand: [316, 214],
      look: 'A clear night. Much too high up to climb out.',
      use: 'Painted shut. Who paints a window shut?',
      talk: '"Hello, moon." The moon is busy.',
      take: 'The window stays.',
    },
    {
      id: 'desk', name: 'desk', area: [400, 150, 150, 50], stand: [480, 216],
      look: () => (flag('drawerOpen') ? 'A cluttered desk with its drawer hanging open.' : 'A cluttered desk. The drawer is closed.'),
      use: () => {
        if (flag('drawerOpen')) return "It's already open.";
        setFlag('drawerOpen');
        return 'The drawer sticks, then slides open with a squeak.';
      },
      take: 'Desks are not pocket-sized.',
      talk: 'The desk keeps its secrets. Well, it did.',
    },
    {
      id: 'winder', name: 'winding key', area: [478, 166, 30, 16], stand: [480, 216],
      visible: () => flag('drawerOpen') && !flag('gotWinder'),
      look: 'A small brass key with a T-shaped handle.',
      take: () => {
        setFlag('gotWinder');
        give('winder');
        return 'A winding key. Now, what around here needs winding?';
      },
      use: 'I should pick it up first.',
    },
    {
      id: 'lamp', name: 'desk lamp', area: [412, 108, 36, 42], stand: [440, 216],
      look: () => (flag('lampOff') ? 'The lamp is off. Moody.' : 'A trusty green desk lamp.'),
      use: () => {
        if (flag('lampOff')) {
          clearFlag('lampOff');
          return 'Click. Much better.';
        }
        setFlag('lampOff');
        return 'Click. Very atmospheric. Not very useful.';
      },
      take: "It's plugged in, and I'd trip on the cord.",
      talk: '"You light up my life." Too much?',
    },
    {
      id: 'toHall', name: 'hallway', area: [572, 66, 62, 134], stand: [600, 218],
      exit: { to: 'hallway', at: [60, 232] },
      look: 'The door to the hallway. At least that one is open.',
    },
  ],
};

const hallway: Room = {
  id: 'hallway',
  name: 'Hallway',
  walk: { left: 20, right: 620, top: 206, bottom: 262 },
  spawn: [320, 236],

  draw(g, t) {
    // Wall, wainscot and tiled floor
    rect(g, 0x3d4a5c, 0, 0, 640, FLOOR_Y);
    rect(g, 0x2f3a49, 0, 140, 640, 60);
    rect(g, 0x55657a, 0, 136, 640, 5);
    for (let x = 0; x < 640; x += 40) rect(g, 0x283240, x, 146, 2, 50);
    rect(g, 0x1e2530, 0, FLOOR_Y - 6, 640, 6);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 17; col++) {
        rect(g, (row + col) % 2 ? 0x8a7a66 : 0x6e604f, col * 40 - (row % 2) * 20, FLOOR_Y + row * 14, 40, 14);
      }
    }

    // Doorway back to the study (warm light)
    rect(g, 0x1e2530, 8, 66, 62, 134);
    rect(g, 0xb48a5a, 14, 72, 50, 128);
    rect(g, 0x7b4a2a, 50, 72, 14, 128);

    // Coat rack
    rect(g, 0x4a2e1a, 143, 70, 6, 128);
    rect(g, 0x4a2e1a, 130, 194, 32, 5);
    rect(g, 0x4a2e1a, 134, 74, 24, 4);
    rect(g, 0x6b2e2e, 126, 80, 22, 92);
    tri(g, 0x6b2e2e, 126, 80, 148, 80, 137, 70);
    rect(g, 0x5a2626, 136, 90, 2, 80);

    // Potted plant
    rect(g, 0xa0522d, 222, 172, 28, 26);
    rect(g, 0x8a4524, 219, 168, 34, 6);
    for (const [x, y, r] of [[236, 150, 14], [224, 140, 10], [250, 138, 11], [238, 126, 10]] as const) {
      circle(g, 0x2f7a3e, x, y, r);
    }
    circle(g, 0x3d9a50, 232, 146, 6);

    // Grandfather clock
    const wound = flag('clockWound');
    rect(g, 0x4a2a18, 328, 38, 64, 162);
    rect(g, 0x5a3220, 334, 44, 52, 150);
    tri(g, 0x4a2a18, 324, 40, 396, 40, 360, 24);
    circle(g, 0xf3ead2, 360, 72, 20);
    circle(g, 0x222222, 360, 72, 2);
    const minuteAngle = wound ? (t / 4000) % (Math.PI * 2) : (12 / 60) * Math.PI * 2;
    const hourAngle = wound ? minuteAngle / 12 + 1.7 : (3.2 / 12) * Math.PI * 2;
    line(g, 0x222222, 2, 360, 72, 360 + Math.sin(minuteAngle) * 16, 72 - Math.cos(minuteAngle) * 16);
    line(g, 0x222222, 3, 360, 72, 360 + Math.sin(hourAngle) * 10, 72 - Math.cos(hourAngle) * 10);
    circle(g, 0x111111, 368, 80, 2); // winding hole
    // Pendulum window
    rect(g, 0x1c120a, 346, 104, 28, 66);
    const swing = wound ? Math.sin(t / 500) * 0.35 : 0;
    line(g, 0xd9b44a, 2, 360, 106, 360 + Math.sin(swing) * 48, 106 + Math.cos(swing) * 48);
    circle(g, 0xd9b44a, 360 + Math.sin(swing) * 52, 106 + Math.cos(swing) * 52, 7);
    // Little compartment at the base
    if (flag('compartmentOpen')) {
      rect(g, 0x140c06, 344, 178, 32, 16);
      rect(g, 0x5a3220, 336, 192, 40, 4);
      if (!flag('gotDoorKey')) keyShape(g, 0x9aa3ad, 352, 186);
    } else {
      rect(g, 0x4a2a18, 344, 178, 32, 16);
      circle(g, 0xd9b44a, 370, 186, 2);
    }

    // Front door
    const open = flag('won');
    rect(g, 0x1e2530, 512, 42, 96, 158);
    if (open) {
      rect(g, 0x0e1330, 518, 48, 84, 152);
      for (let i = 0; i < 8; i++) rect(g, 0xffffff, 524 + ((i * 37) % 76), 56 + ((i * 53) % 70), 2, 2, 0.5 + 0.5 * Math.sin(t / 400 + i));
      rect(g, 0x24402a, 518, 170, 84, 30);
      rect(g, 0x6b3a20, 600, 48, 14, 152);
    } else {
      rect(g, 0x6b3a20, 518, 48, 84, 152);
      rect(g, 0x5a2f18, 526, 58, 30, 50);
      rect(g, 0x5a2f18, 564, 58, 30, 50);
      rect(g, 0x5a2f18, 526, 118, 30, 72);
      rect(g, 0x5a2f18, 564, 118, 30, 72);
      rect(g, 0xd9b44a, 586, 118, 8, 14);
      rect(g, 0x222222, 589, 124, 2, 5);
    }
    rect(g, 0x5a4a2a, 516, 206, 88, 10);
  },

  hotspots: [
    {
      id: 'toStudy', name: 'study', area: [8, 66, 62, 134], stand: [40, 222],
      exit: { to: 'study', at: [590, 228] },
      look: 'Back to the study.',
    },
    {
      id: 'coat', name: 'coat rack', area: [124, 66, 40, 134], stand: [145, 218],
      look: 'A coat rack with one very long red coat.',
      take: "I'll need a coat outside. First I need an outside.",
      use: "I check the pockets. A bus ticket from 1998. Fascinating, but useless.",
      talk: '"Nice coat." Thanks, it says. No, it doesn\'t.',
    },
    {
      id: 'plant', name: 'rubber plant', area: [210, 120, 50, 80], stand: [236, 218],
      look: 'A rubber plant. It seems to be judging me.',
      talk: '"You\'re doing great." The plant looks a little perkier.',
      take: "It's happy where it is.",
      use: "I'd water it, but I have nothing to water it with.",
    },
    {
      id: 'clock', name: 'grandfather clock', area: [326, 24, 68, 176], stand: [360, 214],
      look: () =>
        flag('clockWound')
          ? 'Tick, tock. Much better.'
          : 'A grandfather clock, stopped at twelve past three. There\'s a small winding hole in its face.',
      use: () => (flag('clockWound') ? "It's running fine now." : 'It needs winding. With what, though?'),
      take: 'It weighs more than I do.',
      talk: '"What time is it?" It doesn\'t know either.',
      useItem: {
        winder: () => {
          remove('winder');
          setFlag('clockWound');
          setFlag('compartmentOpen');
          return 'Crrk, crrk, crrk... The clock starts ticking. It chimes three times, and a little door at its base pops open!';
        },
      },
    },
    {
      id: 'doorkey', name: 'door key', area: [344, 176, 32, 18], stand: [360, 214],
      visible: () => flag('compartmentOpen') && !flag('gotDoorKey'),
      look: 'A heavy iron key, hidden inside the clock.',
      take: () => {
        setFlag('gotDoorKey');
        give('doorkey');
        return 'A heavy iron key. This looks promising.';
      },
    },
    {
      id: 'frontdoor', name: 'front door', area: [512, 42, 96, 158], stand: [560, 222],
      look: () => (flag('won') ? 'Fresh air at last.' : 'The front door. Locked, of course.'),
      use: () => (flag('won') ? "I made it! That's all for this test." : 'Locked tight.'),
      take: "Doors don't come off that easily.",
      talk: '"Knock knock." Nobody\'s there.',
      useItem: {
        doorkey: () => {
          remove('doorkey');
          setFlag('won');
          return 'The key turns with a satisfying clunk, and the door swings open to the cool night air. You made it out! That\'s the end of this little test.';
        },
      },
    },
  ],
};

export const ROOMS: Record<string, Room> = { tube, study, hallway };
