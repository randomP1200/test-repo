import type { Room } from '../types';
import { flag, setFlag, give } from '../state';
import { rect } from './paint';

// ---------------------------------------------------------------------------
// Rooms are plain data: what's clickable, what it says, and what it changes.
// Adding a room means adding an entry here; the engine code doesn't change.
// ---------------------------------------------------------------------------

/** The courier's bag sits beside him, except while the player has it. */
const bagHere = (): boolean => !flag('gotJob') || flag('paid');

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
      use: '"Stop raining." It doesn\'t.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [162, 127, 28, 39], stand: [215, 180],
      look: "Overflowing. I don't think anyone has emptied it since 1989.",
      use: "Dig through it? I'm broke, not desperate.",
    },
    {
      id: 'staffDoor', name: 'staff door', area: [229, 99, 18, 50], stand: [245, 172],
      exit: { to: 'stairs', at: [560, 246] },
      look: 'A grey door with a faded sign. Staff only, and the staff went home in the nineties.',
    },
    {
      id: 'light', name: 'fluorescent light', area: [322, 0, 34, 28], stand: [330, 180],
      look: 'It flickers like it has something to say. In Morse code. Rude words, probably.',
      use: "It's well out of reach. And fixing lights isn't in my job description.",
    },
    {
      id: 'farEnd', name: 'far end', area: [308, 104, 42, 24], stand: [318, 171],
      look: () =>
        flag('gotJob') && !flag('deliveriesDone')
          ? "Down the stairs at the far end, past Malmin Nova. Makalu is right by Malmitalo. The momos won't wait."
          : 'The other end of the tube. Stairs down to the buses, and the long way home.',
      use: () =>
        flag('deliveriesDone') && !flag('paid')
          ? "I've done my rounds. Time to give the man his phone back."
          : "The long way home, on foot, in this rain? I'll find another way.",
      // With the courier's phone and bag: the delivery run, played out in the Mol7 app.
      cutscene: { key: 'deliveries', when: () => flag('gotJob') && !flag('deliveriesDone') },
    },
    {
      id: 'rightWindows', name: 'windows', area: [428, 36, 212, 97], stand: [405, 205],
      look: 'Rain hammering the glass. No way am I cycling to Kallio in that.',
      use: 'Painted shut. Or rusted shut. Both, probably.',
    },
    {
      id: 'cupMiddle', name: 'paper cup', area: [172, 196, 20, 16], stand: [185, 205],
      look: 'An empty coffee cup. Even the coffee gave up.',
      use: 'No deposit on paper cups. I checked. Mentally.',
    },
    {
      id: 'puddle', name: 'puddle', area: [16, 226, 113, 26], stand: [100, 228],
      look: 'A puddle with a cigarette butt doing slow laps in it.',
      use: 'My boots are waterproof. My patience is not.',
    },
    {
      // Behind the camera: the near end of the tube turns into the passage to Malmintori.
      id: 'toPassage', name: 'Malmintori passage', area: [0, 228, 46, 42], stand: [58, 230],
      exit: { to: 'passage', at: [40, 256] },
      look: 'Back that way: the passage to Malmintori.',
    },
    {
      id: 'cupRight', name: 'paper cup', area: [434, 223, 22, 15], stand: [440, 228],
      look: 'Another abandoned cup. There is a theme here.',
      use: 'I will not start a cup collection.',
    },
  ],
};

// The stairwell behind the staff door, painted from a photo of the real one.
// The pillar is cut out as a separate picture so the player can walk behind it.
const stairs: Room = {
  id: 'stairs',
  name: 'Stairwell',
  background: 'stairs',
  walk: { left: 8, right: 628, top: 222, bottom: 262 },
  bounds: (y) => [Math.max(8, 178 - (y - 202) * (178 / 38) + 10), 628],
  perspective: { horizon: 40, scale: 0.8 },
  spawn: [560, 246],
  obstacles: [[396, 210, 52, 29]],
  props: [
    { key: 'stairs-umbrella', x: 204, y: 90.5, visible: () => !flag('gotUmbrella') },
    { key: 'stairs-pillar', x: 388, y: 0, baseline: 239 },
  ],

  hotspots: [
    {
      id: 'leftWindows', name: 'windows', area: [0, 0, 172, 132], stand: [120, 240],
      look: 'Layers of tags on top of layers of tags. Give it a few more years and it counts as a museum.',
      use: "Somebody's already said everything there is to say on this glass.",
    },
    {
      id: 'stairWindows', name: 'windows', area: [218, 28, 113, 100], stand: [300, 226],
      look: 'Rain running down the outside, tags all over the inside.',
      use: 'I could add my own tag. I could also not.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [172, 132, 56, 70], stand: [215, 226],
      look: () =>
        flag('gotUmbrella') ? 'A bin. Just a bin again.' : 'A bin covered in stickers, with an umbrella sticking out of it.',
      use: () =>
        flag('gotUmbrella') ? 'One umbrella was all the treasure this bin had.' : "Apart from the umbrella, nothing in there I'd touch.",
    },
    {
      id: 'umbrella', name: 'umbrella', area: [210, 94, 44, 58], stand: [215, 226],
      visible: () => !flag('gotUmbrella'),
      look: 'A broken umbrella, upside down in the bin. Somebody gave up on it.',
      use: () => {
        setFlag('gotUmbrella');
        give('umbrella');
        return 'Three bent spokes and a torn panel. Beats getting soaked. Mine now.';
      },
    },
    {
      id: 'lamp', name: 'lamp', area: [402, 8, 36, 52], stand: [385, 226],
      look: 'The only warm thing in this whole station.',
      use: 'I hold my hands up to it for a second. Ahh. Okay, that\'s enough.',
    },
    {
      id: 'pillar', name: 'pillar', area: [399, 60, 46, 178], stand: [380, 246],
      look: 'Concrete, stains, and a tag that looks like a sad dog.',
      use: "It's holding up the station. I'll leave it to it.",
    },
    {
      id: 'stairsDown', name: 'stairs down', area: [331, 120, 66, 92], stand: [362, 226],
      look: 'Down to the street and the bus stop. And the rain.',
      use: () =>
        flag('gotUmbrella')
          ? "With this umbrella I'd almost dare. But that's a room nobody has built yet."
          : 'Out into that rain? Not without an umbrella.',
    },
    {
      id: 'stairsUp', name: 'tube', area: [478, 20, 162, 188], stand: [580, 240],
      exit: { to: 'tube', at: [245, 172] },
      look: 'Back up to the tube.',
    },
  ],
};

// The passage at the near end of the tube, towards Malmintori, painted from a photo.
// The courier and his bag are separate pictures so a puzzle can change them.
const passage: Room = {
  id: 'passage',
  name: 'Malmintori passage',
  background: 'passage',
  walk: { left: 8, right: 480, top: 150, bottom: 262 },
  // Floor edges run to the vanishing point at the far end (about x 370, y 118).
  bounds: (y) => [350 - (y - 120) * 2.77 + 8, 385 + (y - 120) * 0.79 - 28],
  perspective: { horizon: 115, scale: 1.18 },
  spawn: [40, 256],
  obstacles: [[72, 182, 180, 44]], // the courier's legs and his bag
  props: [
    // The bag goes with the player while they do his deliveries.
    { key: 'passage-bag', x: 68.5, y: 159, baseline: 226, visible: bagHere },
    { key: 'passage-courier', x: 133.5, y: 125, baseline: 212 },
  ],

  hotspots: [
    {
      id: 'windows', name: 'windows', area: [0, 62, 300, 72], stand: [200, 236],
      look: 'Rain. Malmi. Rain on Malmi.',
      use: "They don't open. Nothing in this station opens.",
    },
    {
      id: 'knits', name: 'knitted things', area: [4, 134, 130, 26], stand: [80, 240],
      look: 'Old ladies used to sell hand-knitted socks and mittens up here, until the authorities kicked them out for not having a permit. Malmi is finally safe from mittens.',
      use: 'A few got left behind. Contraband socks. Better not.',
    },
    {
      id: 'sign', name: 'sign', area: [14, 4, 288, 50], stand: [160, 246],
      look: 'Ylä-Malmi, straight ahead. Malmintori, the bus stops and the kebab place.',
      use: "I'd need a ladder. And a reason.",
    },
    {
      id: 'banners', name: 'old banners', area: [298, 40, 82, 42], stand: [340, 180],
      look: 'Banners faded to the colour of wet cardboard. Whatever they were selling is long gone.',
      use: 'Out of reach, and nobody wants them anyway.',
    },
    {
      id: 'clothes', name: 'clothes on hooks', area: [418, 92, 42, 62], stand: [405, 200],
      look: 'Coats and shirts on hooks. A lost-and-found that nobody runs.',
      use: 'None of it is my size, my style, or dry.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [424, 158, 48, 68], stand: [420, 236],
      look: "Another bin. This one's been kicked so often it leans.",
      use: 'Nothing in there but more rain.',
    },
    {
      id: 'farEnd', name: 'Malmintori', area: [336, 92, 62, 30], stand: [370, 152],
      exit: { to: 'malmintori', at: [24, 240] },
      look: 'Down there: Malmintori. Shops, buses, and the kebab place.',
    },
    {
      id: 'bag', name: 'delivery bag', area: [76, 166, 64, 62], stand: [150, 238],
      visible: bagHere,
      look: "A Mol7 delivery bag. Mustard yellow and black, and it smells of somebody's cold dinner.",
      use: '"Hands off the bag." He didn\'t even look up. Okay. Noted.',
    },
    {
      id: 'courier', name: 'courier', area: [138, 132, 112, 82], stand: [262, 226],
      look: 'A Mol7 courier, sitting on the wet floor like the floor owes him money.',
      talk: 'courier',
      useItem: {
        phone: () =>
          flag('deliveriesDone') ? "I'd better tell him what happened first." : "He lent me that for a reason. Makalu's waiting.",
        mol7bag: () =>
          flag('deliveriesDone') ? "I'd better tell him what happened first." : "He lent me that for a reason. Makalu's waiting.",
        cash: "He's broke too. Let him keep his own half.",
      },
    },
    {
      id: 'toTube', name: 'tube', area: [0, 232, 64, 38], stand: [24, 258],
      exit: { to: 'tube', at: [70, 226] },
      look: 'Back to the tube.',
    },
  ],
};

// The front of the Malmintori shopping centre, at the end of the passage, painted from a photo.
// The three guys by the doors are separate pictures, shrunk to match the doors.
const malmintori: Room = {
  id: 'malmintori',
  name: 'Malmintori',
  background: 'malmintori',
  walk: { left: 8, right: 632, top: 206, bottom: 262 },
  perspective: { horizon: 175, scale: 1.2 },
  spawn: [24, 240],
  obstacles: [
    [28, 206, 30, 16], // the free-standing pillar on the left
    [172, 206, 26, 6], // the entrance's white columns
    [440, 206, 26, 6],
    [222, 214, 96, 15], // the three guys
  ],
  props: [
    { key: 'tori-gopnik', x: 223.5, y: 184.5, baseline: 227 },
    { key: 'tori-bomber', x: 260.5, y: 163, baseline: 227 },
    { key: 'tori-flames', x: 292, y: 162.5, baseline: 227 },
  ],

  hotspots: [
    {
      id: 'sign', name: 'Malmintori sign', area: [206, 106, 226, 28], stand: [370, 236],
      look: "Malmintori. Malmi's beating heart. Arrhythmic, but beating.",
      use: "The letters are bigger than me. And they're bolted on. I checked once. Don't ask.",
    },
    {
      id: 'doors', name: 'entrance', area: [196, 140, 244, 64], stand: [370, 210],
      look: 'Warm, dry, and full of things I can\'t afford.',
      use: 'Not tonight. Nothing in there for a guy with zero euros.',
    },
    {
      id: 'shopList', name: 'shop sign', area: [530, 0, 44, 110], stand: [520, 230],
      look: 'The list of shops. Half of them closed years ago, and nobody has updated the sign.',
      use: 'Way up there. Not my job.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [158, 194, 12, 16], stand: [150, 232],
      look: "Overflowing with empty cans. I can guess who's been filling it.",
      use: 'No deposit cans in there. Somebody beat me to it.',
    },
    {
      id: 'gopnik', name: 'guy in a tracksuit', area: [224, 188, 34, 40], stand: [208, 232],
      look: "Full tracksuit, white sneakers, buzz cut, and a perfect squat. He's been in that squat since 2004.",
      use: '"Evening." He looks at me like I\'m the problem with this country.',
    },
    {
      id: 'bomber', name: 'guy in a bomber jacket', area: [262, 164, 26, 64], stand: [258, 248],
      look: 'Long greasy hair, green bomber jacket, ripped jeans. Smells like a Tuesday that never ended.',
      use: '"Alright?" He nods once. That\'s all I\'m getting.',
    },
    {
      id: 'flames', name: 'shirtless guy', area: [293, 162, 26, 66], stand: [334, 232],
      look: 'No shirt, no shoes, flaming beanie and sport sunglasses. In this rain.',
      use: '"Where are your shoes?" "Sold \'em." He says it like it was a great deal.',
    },
    {
      id: 'toPassage', name: 'station', area: [0, 120, 64, 100], stand: [12, 232],
      exit: { to: 'passage', at: [370, 156] },
      look: 'Back through the arcade to the station.',
    },
  ],
};

export const ROOMS: Record<string, Room> = { tube, stairs, passage, malmintori };
