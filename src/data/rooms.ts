import type { Room } from '../types';
import { flag, setFlag, give } from '../state';
import { rect } from './paint';

// ---------------------------------------------------------------------------
// Rooms are plain data: what's clickable, what it says, and what it changes.
// Adding a room means adding an entry here; the engine code doesn't change.
// ---------------------------------------------------------------------------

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
      look: "The other end of the tube. Stairs down to the buses, and the long way home.",
      use: "The long way home, on foot, in this rain? I'll find another way.",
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

export const ROOMS: Record<string, Room> = { tube, stairs };
