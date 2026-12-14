import type { Act, Fade, Hotspot, Point, Rect, Room, Walker } from '../types';
import { flag, setFlag, clearFlag, give, has, remove } from '../state';
import { rect, rainThrough } from './paint';

// ---------------------------------------------------------------------------
// Rooms are plain data: what's clickable, what it says, and what it changes.
// Adding a room means adding an entry here; the engine code doesn't change.
// ---------------------------------------------------------------------------

/** The courier's bag sits beside him, except while the player has it. */
const bagHere = (): boolean => (!flag('gotJob') || flag('paid')) && !flag('courierLoaded');
// Helping the courier home: the trolley from the station hall, the courier in it in the
// passage, and the trolley broken down outside Malmintori with him still in it.
const trolleyInHall = (): boolean => !flag('gotTrolley');
const courierSits = (): boolean => !flag('courierLoaded');
const courierInPassageTrolley = (): boolean => flag('courierLoaded') && !flag('trolleyBroke');
const courierAtTori = (): boolean => flag('trolleyBroke') && !flag('courierGone');
// The ankle (story.md, step 9), and the end of Malmi: zip-tied, the courier stands up by the
// empty trolley, says his thanks and hobbles off home; the beanie guy decides they're after
// him and climbs the wall to the roof like a gecko; the player shrugs and heads off for the
// bus to Kallio. `ending` is where that's got to: 0 the courier standing, 1 the courier on
// his way, 2 the beanie guy climbing.
let ending = 0;
/** Where the bus drops him: Piritori, by the metro. */
const busToKallio = { to: 'piritori', at: [505, 212] as Point, face: -1 as const };
const courierUp = (): boolean => flag('ankleTied') && !flag('courierGone');
const beanie = (): boolean => !flag('beanieGone') && ending < 2;

const ankleAct = {
  when: () => flag('ankleTied') && !flag('beanieGone'),
  steps: [
    { then: () => (ending = 0), by: 'tori-courier-hobble', line: "It's cold. That's actually... good." },
    { by: 'tori-courier-hobble', line: 'My mum used to put frozen peas on things like this.' },
    { line: 'Peas. Say that to him, I dare you.', face: -1 as const },
    { by: 'tori-flames-c', line: "You don't put peas on a man." },
    { by: 'tori-courier-hobble', line: 'Better. I can make it home from here. Slowly.' },
    { by: 'tori-courier-hobble', line: "The bike can wait till tomorrow. If it's still there." },
    { by: 'tori-courier-hobble', line: "Thanks. Really. And tomorrow I eat the sirloin. Best dinner I'll have had all month." },
    // Off home, out through the bottom left corner.
    {
      then: () => (ending = 1),
      move: [{ key: 'tori-courier-go', to: [44, 182] as Point, scale: 1.08, ms: 3800 }],
      by: 'tori-flames-c',
      line: 'Enjoy it, man. Vegetarian, me.',
    },
    { move: [{ key: 'tori-courier-go', to: [-70, 222] as Point, scale: 1.2, ms: 3000 }], wait: 3100 },
    { by: 'tori-flames-c', line: "They're after me...", face: 1 as const },
    { by: 'tori-flames-c', line: 'They want my PRECIOUS!', shake: 250 },
    // Up the wall like a gecko, past the sign, and over the edge onto the roof.
    { then: () => (ending = 2), move: [{ key: 'tori-climb', to: [282, -80] as Point, ms: 5200 }], wait: 5300 },
    {
      then: () => {
        ending = 0;
        setFlag('courierGone');
        setFlag('beanieGone');
      },
      pose: 'hero-shrug',
      line: "Right. The bus to Kallio. Frank's buying.",
    },
    // Off to the bus stop, out through the bottom right corner, and the bus to Kallio (BusScene).
    { offTo: [700, 300] as Point, cutscene: { key: 'bus', then: busToKallio } },
  ],
};

/**
 * The courier's e-bike stands outside Malmin Nova until the player rides it to Makalu,
 * and is back there once the deliveries are done.
 */
/** The roadie stands outside Malmintori until he storms off to Nova's liquor store: after that he's in a cell. */
const roadieHere = (): boolean => !flag('roadieStorms');
const bikeAtNova = (): boolean => !flag('bikeOut') || flag('deliveriesDone');
const bikeAtMakalu = (): boolean => flag('bikeOut') && !flag('deliveriesDone');

// The Malmi station overpass, painted from a photo (concept-art/malmi-station-walkway-rain.jpg).
// Floor edges and the vanishing point were measured from the painting.
const tube: Room = {
  id: 'tube',
  name: 'Malmi station',
  background: 'tube',
  intro: "I need to get to Kallio, but where am I supposed to get the bus fare? Can't ride my bike in this weather.",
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
      id: 'farEnd', name: 'towards Malmin Nova', area: [308, 104, 42, 24], stand: [318, 171],
      exit: { to: 'novaLobby', at: [70, 200] },
      look: 'The other end of the tube: down the stairs into Malmin Nova.',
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
      // Behind the camera: the near end of the tube opens into the station hall.
      id: 'toHall', name: 'station hall', area: [0, 228, 46, 42], stand: [58, 230],
      exit: { to: 'asema', at: [34, 205] },
      look: 'Back that way: the station hall, and the passage to Malmintori past it.',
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
      exit: { to: 'tube', at: [245, 172], arrow: { at: [575, 236], dir: 315 } }, // up the stairs
      look: 'Back up to the tube.',
    },
  ],
};

// The station hall between the two tubes, painted from a photo (concept-art/malmi-station-hall.jpg)
// with the photo's own framing. It's a T: the player comes in up the stem, and the walkway along
// the back goes left past the kiosk, behind the end of the white wall, to the tube towards Malmin
// Nova, and right between King Kong and the corner of the fruit stall to the passage towards
// Malmintori. The end of the white wall and the pillar are cut out so the player can walk behind
// them; the trolley is a separate picture so a puzzle can move or break it.
const asema: Room = {
  id: 'asema',
  name: 'Malmi station hall',
  background: 'asema',
  walk: { left: 2, right: 636, top: 168, bottom: 266 },
  bounds: (y) => [
    // Behind the end of the white wall, then along its foot.
    y < 235 ? 24 : 42 - (y - 235) / 0.38,
    // King Kong's door, the corner of the stall, the stool in front of it, then the counter.
    y < 174 ? 320 : y < 182 ? 458 : y < 230 ? 442 : 475 + (y - 228) / 0.444,
  ],
  perspective: { horizon: 120, scale: 1.03 },
  spawn: [240, 230],
  obstacles: [
    [114, 172, 17, 4], // the pillar
    [146, 163, 25, 6], // the kiosk's board
    [446, 200, 33, 27], // the stool with the crate
  ],
  props: [
    { key: 'asema-wall', x: 13, y: 105, baseline: 235 },
    { key: 'asema-pillar', x: 113, y: 94, baseline: 176 },
    // The trolley stays here until the player takes it for the courier.
    { key: 'asema-trolley-shadow', x: 3, y: 223, visible: trolleyInHall },
    { key: 'asema-trolley', x: 12, y: 176.5, baseline: 245, visible: trolleyInHall, obstacle: [20, 235, 72, 17] },
  ],

  hotspots: [
    {
      id: 'paintings', name: 'paintings', area: [362, 0, 200, 50], stand: [400, 182],
      look: 'Big paintings hung up in the rafters, to brighten up the commute.',
      use: "Out of reach. And it isn't working.",
    },
    {
      id: 'notices', name: 'notices', area: [2, 66, 34, 76], stand: [44, 228],
      look: "Notices glued on top of notices. A lost cat, a sofa going cheap, and a band I've never heard of.",
      use: 'Nobody up there is giving away bus fare.',
    },
    {
      id: 'kiosk', name: 'kiosk', area: [60, 74, 202, 94], stand: [200, 178],
      look: "The kiosk. Sweets, smokes, scratch cards, and coffee that's been stewing since lunch.",
      use: () => (flag('paid') ? "That's bus fare. Not one cent of it goes on liquorice." : "With what? I couldn't buy a single liquorice pipe."),
    },
    {
      id: 'pubWindows', name: 'pub windows', area: [322, 104, 126, 66], stand: [390, 178],
      look: 'Little lamps in the windows. Behind them, the same faces on the same stools as always.',
      use: "If I tap on the glass, someone will wave me in. And then I'm buying.",
    },
    {
      id: 'kingKong', name: 'Ravintola King Kong', area: [269, 89, 50, 75], stand: [302, 170],
      look: "Ravintola King Kong. The name's older than I am, and so are most of the regulars.",
      use: () => (flag('paid') ? "That's bus fare. Frank's buying in Kallio." : "Not a cent on me. And King Kong doesn't run tabs."),
    },
    {
      id: 'camera', name: 'security camera', area: [284, 68, 18, 18], stand: [300, 176],
      look: "A camera dome, keeping an eye on King Kong's door.",
      use: 'I wave. Nobody waves back.',
    },
    {
      id: 'siltatori', name: 'Malmin Siltatori', area: [470, 62, 170, 168], stand: [500, 250],
      look: 'Malmin Siltatori: fruit and veg, sold on a bridge over the railway.',
      use: "Nobody's minding the stall. Which in Malmi means everybody is.",
    },
    {
      id: 'crate', name: 'crate of apples', area: [446, 182, 34, 46], stand: [436, 236],
      look: 'A crate of bruised apples on a stool. The discount corner.',
      use: 'Even I have standards. Low ones, but still.',
    },
    {
      id: 'slush', name: 'slush', area: [344, 190, 78, 16], stand: [380, 214],
      look: "Slush, and it's only October. Somebody's tracked winter in early.",
      use: () => (flag('needCold') ? "Cold, yes. But you can't wrap slush round an ankle, and it's half cigarette ends." : "I'm not touching that."),
      useItem: { cardigan: "Wash it in slush? It'd come out greyer, colder, and still smelling of the tube." },
    },
    {
      id: 'trolley', name: 'shopping trolley', area: [14, 178, 84, 76], stand: [108, 250],
      visible: trolleyInHall,
      look: () =>
        flag('helpHome')
          ? 'A shopping trolley. Room for a grown man, if he folds up.'
          : 'A shopping trolley, a long way from its shop. Somebody pushed it up here and lost interest.',
      use: () => {
        if (!flag('helpHome')) return 'It rolls. Mostly. One wheel has ideas of its own.';
        give('trolley');
        setFlag('gotTrolley');
        return "Come on, you. You've got a passenger.";
      },
    },
    {
      // Behind the end of the white wall, the walkway goes left past the kiosk.
      id: 'toTube', name: 'towards Malmin Nova', area: [36, 88, 24, 88], stand: [26, 205],
      exit: { to: 'tube', at: [70, 226], arrow: { at: [152, 184], dir: 185 } }, // clear of the trolley and the pillar
      look: 'That way: the tube, and Malmin Nova at the far end.',
    },
    {
      // Between King Kong and the corner of the stall.
      id: 'toPassage', name: 'towards Malmintori', area: [440, 100, 26, 76], stand: [456, 178],
      exit: { to: 'passage', at: [40, 256], arrow: { at: [432, 180], dir: 280 } }, // beside the crate
      look: 'Round the corner: the passage down to Malmintori.',
    },
  ],
};

// The passage from the station hall towards Malmintori, painted from a photo.
// The courier and his bag are separate pictures so a puzzle can change them. The courier
// rocks back and forth holding his ankle; his shadow is its own picture and keeps still.
const passage: Room = {
  id: 'passage',
  name: 'Malmintori passage',
  background: 'passage',
  walk: { left: 8, right: 480, top: 150, bottom: 262 },
  // Floor edges run to the vanishing point at the far end (about x 370, y 118).
  bounds: (y) => [350 - (y - 120) * 2.77 + 8, 385 + (y - 120) * 0.79 - 28],
  perspective: { horizon: 115, scale: 1.18 },
  spawn: [40, 256],
  props: [
    // The bag goes with the player while they do his deliveries.
    { key: 'passage-bag', x: 68.5, y: 159, baseline: 226, visible: bagHere },
    { key: 'passage-courier-shadow', x: 127.5, y: 144.1, visible: courierSits },
    {
      // His legs and his bag are in the way.
      key: 'passage-courier', x: 127.5, y: 144.1, baseline: 211, visible: courierSits, obstacle: [72, 182, 168, 44],
      life: {
        kind: 'rock',
        lean: ['passage-courier-pain-b1', 'passage-courier-pain', 'passage-courier-pain-f1', 'passage-courier-pain-f2', 'passage-courier-pain-f3'],
      },
    },
    // The hooks without the cardigan, once the player has taken it.
    { key: 'passage-hooks', x: 423, y: 88, visible: () => flag('gotCardigan') },
    // In the trolley, hugging his bag, ready to be pushed down to Malmintori.
    { key: 'passage-trolley', x: 133, y: 109.5, baseline: 223, visible: courierInPassageTrolley, obstacle: [134, 196, 112, 26] },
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
      look: () =>
        flag('beanieCold') && !flag('gotCardigan')
          ? "Coats and shirts on hooks. That cardigan: not my size. Might be his. It's got buttons."
          : 'Coats and shirts on hooks. A lost-and-found that nobody runs.',
      use: () => {
        if (flag('gotCardigan')) return 'The rest is worse. The cardigan was the pick of the bunch.';
        if (!flag('beanieCold')) return 'None of it is my size, my style, or dry.';
        give('cardigan');
        setFlag('gotCardigan');
        return "A lost-and-found that nobody runs. So it's found. One cardigan, with buttons. Respectable.";
      },
    },
    {
      id: 'bin', name: 'rubbish bin', area: [424, 158, 48, 68], stand: [420, 236],
      look: "Another bin. This one's been kicked so often it leans.",
      use: 'Nothing in there but more rain.',
    },
    {
      id: 'farEnd', name: 'Malmintori', area: [336, 92, 62, 30], stand: [370, 152],
      visible: () => !courierInPassageTrolley(),
      // Down the escalator inside (toriAtrium), and out the front.
      exit: { to: 'toriAtrium', at: [384, 206] },
      look: 'Down there: Malmintori. Shops, buses, and the kebab place.',
    },
    {
      // With the courier in the trolley, the way down to Malmintori is a push. No escalator for the
      // trolley: it goes down in the lift, off screen, and breaks down out the front.
      id: 'pushOn', name: 'Malmintori', area: [336, 92, 62, 30], stand: [126, 232],
      visible: courierInPassageTrolley,
      look: "Down there: Malmintori, and the way to his place. It's a push.",
      fade: {
        when: () => true,
        then: () => setFlag('trolleyBroke'),
        to: 'malmintori',
        at: [166, 250],
        face: -1,
        line: 'Clunk. One of the wheels just... left. That trolley has done its last shift.',
      },
    },
    {
      id: 'bag', name: 'delivery bag', area: [76, 166, 64, 62], stand: [150, 238],
      visible: bagHere,
      look: "A Mol7 delivery bag. Mustard yellow and black, and it smells of somebody's cold dinner.",
      use: '"Hands off the bag." He didn\'t even look up. Okay. Noted.',
    },
    {
      id: 'courier', name: 'courier', area: [138, 150, 98, 70], stand: [252, 226],
      visible: courierSits,
      // With the trolley from the station hall: in he goes (off screen).
      fade: {
        when: () => has('trolley'),
        item: 'trolley',
        then: () => {
          remove('trolley');
          setFlag('courierLoaded');
        },
        at: [126, 232],
        face: 1,
        line: 'In he goes, bag and all. He weighs a ton, and the bag weighs another. Now, down to Malmintori.',
      },
      look: 'A Mol7 courier on the wet floor, holding his ankle and rocking. Whatever he did to it, it hurts.',
      talk: 'courier',
      useItem: {
        phone: () =>
          flag('deliveriesDone') ? "I'd better tell him what happened first." : "He lent me that for a reason. Makalu's waiting.",
        mol7bag: () =>
          flag('deliveriesDone') ? "I'd better tell him what happened first." : "He lent me that for a reason. Makalu's waiting.",
        bikekeys: () =>
          flag('deliveriesDone') ? "I'd better tell him what happened first." : "He lent me those for a reason. Makalu's waiting.",
        cash: "He's broke too. Let him keep his own half.",
      },
    },
    {
      id: 'courierTrolley', name: 'courier', area: [140, 112, 106, 108], stand: [126, 232],
      visible: courierInPassageTrolley,
      look: 'The courier, folded into a shopping trolley, hugging his bag. He has never looked less like an independent entrepreneur.',
      talk: 'courier',
      useItem: { cash: "He's broke too. Let him keep his own half." },
    },
    {
      id: 'toHall', name: 'station hall', area: [0, 232, 64, 38], stand: [24, 258],
      exit: { to: 'asema', at: [452, 178] },
      look: 'Back to the station hall.',
    },
  ],
};

// Inside Malmintori, at the end of the passage: the shopping centre's two-storey atrium seen from the
// top of the down escalator (on the right of the atrium; the up one is on the left, past the lift:
// toriUp), painted from a photo (concept-art/malmintori-atrium.jpg): the café on the far balcony, the
// flower stall, the main doors at the far end, and in the middle of the floor, mostly seen through the
// escalator's glass side, the fountain that hasn't had water in years, with the clock on its pole and
// people sitting round it (painted in). A short cutscene, not a room to walk about in: the player is
// already down on the ground floor, right of the escalator, walks to the main doors, and the game cuts
// to the front of Malmintori, outside them. Measured on the painting: the doors (about 2.3 m) are about
// 42 px high at y 92, and someone sitting on the fountain at y 172 would stand about 65 px tall.
const toriAtrium: Room = {
  id: 'toriAtrium',
  name: 'Malmintori',
  background: 'tori-atrium',
  walk: { left: 340, right: 420, top: 92, bottom: 210 },
  perspective: { horizon: -1, scale: 0.375 },
  spawn: [384, 206],
  onEnter: {
    when: () => true,
    steps: [
      { offTo: [354, 97] }, // the right-hand doors
      { fade: { when: () => true, to: 'malmintori', at: [370, 210] } },
    ],
  },
  hotspots: [],
};

// The same atrium from the top of the up escalator, painted from a photo
// (concept-art/malmintori-atrium-up.jpg). The two escalators are well apart: the down one on the
// right (toriAtrium), the lift in the middle (its glass shaft at the right edge here), and the up one
// on the left, with the stairs beside it. The fountain is in clear view from here, under its clock in
// front of the doors, right of the middle. The cutscene the other way: coming in through the main
// doors from the front, the player walks to the foot of the escalator, just left of the fountain,
// and the game cuts to the passage. Measured on the painting: the doors (about 2.3 m) are 48 px high
// at y 92, and the people sitting on the fountain agree.
const toriUp: Room = {
  id: 'toriUp',
  name: 'Malmintori',
  background: 'tori-up',
  walk: { left: 270, right: 340, top: 90, bottom: 130 },
  perspective: { horizon: -46, scale: 0.27 },
  spawn: [288, 94],
  onEnter: {
    when: () => true,
    steps: [
      { offTo: [318, 124] }, // the foot of the escalator
      { fade: { when: () => true, to: 'passage', at: [370, 156] } },
    ],
  },
  hotspots: [],
};

// The front of the Malmintori shopping centre, painted from a photo. The way back to the
// station is through the entrance. The three guys by the doors are separate pictures, shrunk
// to match the doors: one smokes, one drinks, one can't keep still.
const malmintori: Room = {
  id: 'malmintori',
  name: 'Malmintori',
  background: 'malmintori',
  walk: { left: 8, right: 632, top: 206, bottom: 262 },
  perspective: { horizon: 175, scale: 1.2 },
  spawn: [370, 210],
  obstacles: [
    [28, 206, 30, 16], // the free-standing pillar on the left
    [172, 206, 26, 6], // the entrance's white columns
    [440, 206, 26, 6],
    [222, 214, 96, 15], // the three guys
  ],
  props: [
    {
      // Gone by the time the shop run's over: nobody saw him go.
      key: 'tori-gopnik', x: 224.1, y: 185.7, baseline: 230.5, visible: () => !flag('shopRunDone'),
      life: { kind: 'smoke', drag: 'tori-gopnik-smoke', tip: [241.9, 214.5], mouth: [242.6, 196.6] },
    },
    // The broken-down trolley with the courier in it, at the far left.
    {
      key: 'tori-trolley', x: 40, y: 163.5, baseline: 248,
      visible: () => courierAtTori() && !flag('ankleTied'),
      obstacle: [8, 206, 136, 42], // and the corner behind it
    },
    // Once he's out of it: the empty trolley, and him with the sirloin zip-tied to his ankle.
    { key: 'tori-trolley-empty', x: 44, y: 172, baseline: 247, visible: () => flag('ankleTied'), obstacle: [8, 206, 136, 42] },
    { key: 'tori-courier-hobble', x: 118, y: 167, baseline: 253, visible: () => courierUp() && ending === 0 },
    {
      key: 'tori-courier-go', x: 118, y: 167, baseline: 253,
      visible: () => courierUp() && ending === 1,
      life: { kind: 'loop', frames: ['tori-courier-hobble2'], fps: 2.5, bob: 1 },
    },
    { key: 'tori-bomber', x: 259.4, y: 164.9, baseline: 230.5, visible: () => roadieHere(), life: { kind: 'sip', sip: 'tori-bomber-sip' } },
    {
      key: 'tori-flames', x: 292.7, y: 165.4, baseline: 230.5,
      visible: () => !flag('cardiganGiven'),
      life: { kind: 'fidget', glances: ['tori-flames-l', 'tori-flames-r'] },
    },
    // In the cardigan, once he has it.
    {
      key: 'tori-flames-c', x: 292.7, y: 165.4, baseline: 230.5,
      visible: () => flag('cardiganGiven') && beanie(),
      life: { kind: 'fidget', glances: ['tori-flames-l-c', 'tori-flames-r-c'] },
    },
    { key: 'tori-climb', x: 282, y: 168, baseline: 230.5, visible: () => ending === 2, life: { kind: 'loop', frames: ['tori-climb2'], fps: 4 } },
  ],
  rain: { ground: [[0, 205, 640, 65]] },
  onEnter: ankleAct,

  hotspots: [
    {
      id: 'sign', name: 'Malmintori sign', area: [206, 106, 226, 28], stand: [370, 236],
      look: "Malmintori. Malmi's beating heart. Arrhythmic, but beating.",
      use: "The letters are bigger than me. And they're bolted on. I checked once. Don't ask.",
    },
    {
      // Through the shopping centre (toriUp: up the escalator) and up the passage: the way back to the station.
      id: 'doors', name: 'Malmintori entrance', area: [196, 140, 244, 64], stand: [370, 210],
      exit: { to: 'toriUp', at: [288, 94] },
      look: 'Through Malmintori and up the passage to the station.',
    },
    {
      id: 'courier', name: 'courier', area: [42, 163, 78, 86], stand: [166, 250],
      visible: courierAtTori,
      look: "The courier, in a shopping trolley with three wheels, outside Malmintori, in the rain. Not his finest hour.",
      talk: 'courier',
      // The sirloin goes on his ankle (story.md, step 9): showing it to him, then the zip ties.
      itemTalk: { sirloin: () => (flag('sirloinShown') ? 'sirloinAgain' : 'sirloin') },
      fade: {
        when: () => has('sirloin') && !flag('ankleTied'),
        item: 'zipties',
        dragOnly: true,
        startLine: 'Sirloin on the ankle, zip ties round it. Pull tight.',
        card: 'Zip. Zip. Zip. Zip.',
        then: () => {
          remove('sirloin');
          setFlag('ankleTied');
        },
        at: [204, 246],
        face: -1,
      },
      useItem: {
        cash: "He's broke too. Let him keep his own half.",
        zipties: "Zip-tie him into the trolley? He isn't going anywhere anyway.",
        tape: () =>
          has('sirloin')
            ? "Tape round a wet, frozen sirloin, in the rain? It won't stick. Something that pulls tight and never lets go, then."
            : "Tape him up? He's held together badly enough as it is.",
      },
    },
    {
      // Only needed if the game was left between the shrug and the bus: the walk out again.
      id: 'busStop', name: 'way to the bus stop', area: [560, 236, 80, 34], stand: [610, 258],
      visible: () => flag('beanieGone'),
      look: 'The bus stop is round the corner. Next stop, Kallio.',
      cutscene: { key: 'bus', when: () => true, then: busToKallio },
    },
    {
      id: 'emptyTrolley', name: 'shopping trolley', area: [48, 176, 96, 70], stand: [166, 250],
      visible: () => flag('courierGone'),
      look: "Three wheels and no courier. Somebody from the station hall will come looking for it. Not me.",
      use: "It's got three wheels, and I've got two legs. I'll walk.",
    },
    {
      id: 'shopList', name: 'shop sign', area: [530, 0, 44, 110], stand: [520, 230],
      look: 'The list of shops. Half of them closed years ago, and nobody has updated the sign.',
      use: 'Way up there. Not my job.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [158, 194, 12, 16], stand: [166, 232],
      look: "Overflowing with empty cans. I can guess who's been filling it.",
      use: 'No deposit cans in there. Somebody beat me to it.',
    },
    {
      id: 'gopnik', name: 'guy in a tracksuit', area: [224, 188, 34, 40], stand: [208, 232],
      visible: () => !flag('shopRunDone'),
      look: "Full tracksuit, white sneakers, buzz cut, a cigarette cupped against the rain, and a perfect squat. A face like a quarry wall, and eyes like ice. Whatever he's seen, he isn't telling.",
      use: '"Добрий вечір." He nods, polite as anything, and looks straight through me.',
      talk: 'gopnik',
    },
    {
      id: 'bomber', name: 'guy in a bomber jacket', area: [262, 164, 26, 64], stand: [258, 248],
      visible: () => roadieHere(),
      look: () =>
        flag('heardBand')
          ? "Fränk 16 & Ratapäälliköt's old roadie. Visibly drunk. No shop's allowed to serve him like that; I'd refuse him myself."
          : 'Long greasy hair, green bomber jacket, ripped jeans, and a can of the cheapest stuff there is. Smells like a Tuesday that never ended.',
      use: '"Alright?" He nods once. That\'s all I\'m getting.',
      // Talkable from the start for now; story.md has them unlock with the broken trolley.
      talk: 'roadie',
    },
    {
      id: 'flames', name: 'guy in a flaming beanie', area: [293, 162, 26, 66], stand: [334, 232],
      visible: () => !flag('beanieGone'),
      look: () =>
        flag('cardiganGiven')
          ? 'Skin and bones in a beige cardigan, buttoned up to the neck. Flaming beanie, sport sunglasses, bare feet. Still checking over his shoulder.'
          : "Skin and bones, and pale as a ghost. No shirt, no shoes, flaming beanie and sport sunglasses. In this rain. And he keeps checking over his shoulder, like someone's after him.",
      use: '"Where are your shoes?" "Sold \'em." He says it like it was a great deal.',
      // Talkable from the start, like the other two. His ankle topic waits for the broken trolley.
      talk: 'beanie',
      itemTalk: {
        cardigan: () =>
          flag('cardiganDry') ? 'dryCardigan' : flag('cardiganWet') ? 'dripping' : flag('cardiganStinks') ? 'washIt' : 'cardigan',
        cardiganTied: 'dripping',
      },
    },
  ],
};

// Ala-Malmintori, looking from the corner of Makalu's building towards Malmin Nova.
// Painted from a photo (concept-art/ala-malmintori.jpg). The way back to the station is
// through Malmin Nova. One of the square's ghosts, a hooded junkie, sits on a granite bench
// and follows the player with his eyes, and CIN-CIN, a dive bar, has its regulars out on the
// terrace: scenery with a line each, not people to talk to. The hooded guy is his own
// layer, so the player can pass behind him.
const square: Room = {
  id: 'square',
  name: 'Ala-Malmintori',
  background: 'square',
  walk: { left: 4, right: 540, top: 160, bottom: 262 },
  // Keep out of the arcade behind its pillars, and of the big planter in the left corner.
  bounds: (y) => [y < 190 ? 105 + (190 - y) * 2.6 : y > 232 ? 176 : 4, 540],
  perspective: { horizon: 134, scale: 1.125 },
  spawn: [258, 164],
  obstacles: [
    [316, 178, 229, 58], // the granite benches, and the hooded guy on one
    [160, 215, 67, 36], // the smaller planter (round, so its front reaches lower)
    [390, 150, 175, 30], // CIN-CIN's terrace
  ],
  props: [
    { key: 'square-pillar1', x: 54.5, y: 88, baseline: 190 },
    { key: 'square-pillar2', x: 143, y: 110.5, baseline: 166 },
    { key: 'square-pillar3', x: 173.5, y: 118.5, baseline: 157 },
    {
      key: 'square-hood', x: 425.5, y: 158, baseline: 236.5, // sits on the long bench, in front of it
      life: {
        kind: 'watch',
        turn: ['square-hood-l', 'square-hood', 'square-hood-c', 'square-hood-r', 'square-hood-rr'],
        // The player can't get round behind him, so the head turns hard right sooner.
        angles: [-80, -40, 0, 30, 60],
        at: [442, 222],
      },
    },
    { key: 'square-longbench', x: 408.5, y: 183.5, baseline: 236 },
    { key: 'square-planter2', x: 158, y: 198, baseline: 245 },
    { key: 'square-planter1', x: 88.5, y: 219.5, baseline: 275 },
    { key: 'square-right', x: 540, y: 0, baseline: 275 },
  ],
  // Not under the arcade on the left: that's dry.
  rain: { ground: [[205, 150, 335, 30], [100, 180, 540, 90], [0, 190, 100, 80]] },
  // The courier's e-bike, on its kickstand right outside the Nova doors, pointing the way to Makalu.
  bike: { at: [225, 170], facing: -1, here: bikeAtNova },

  hotspots: [
    {
      id: 'novaSign', name: 'Malmin Nova', area: [232, 106, 57, 16], stand: [250, 164],
      look: 'Malmin Nova. "New Malmi". It was new once.',
      use: "I could go and stand inside where it's dry. Then the guard would come and stand next to me.",
    },
    {
      // Into Malmin Nova: the corridor with the liquor store, and the stairs up to the station.
      id: 'novaDoors', name: 'Malmin Nova entrance', area: [234, 122, 49, 24], stand: [258, 164],
      exit: { to: 'novaLobby', at: [540, 182] },
      look: 'Into Malmin Nova, up the escalator, and through it up the stairs to the station.',
    },
    {
      id: 'supermarket', name: 'supermarket', area: [315, 82, 75, 42], stand: [300, 168],
      look: 'The supermarket. Fluorescent lights and three kinds of rye bread.',
      use: "With zero euros I'd just be window shopping. With a basket.",
    },
    {
      id: 'arcade', name: 'arcade', area: [0, 96, 160, 86], stand: [70, 200],
      look: "The arcade under Makalu's building. Dry, at least. It smells like it's been dry since 1985.",
      use: 'Shelter from the rain, and nothing else. Every shop under here is closed.',
    },
    {
      id: 'flatsLeft', name: 'block of flats', area: [0, 0, 202, 92], stand: [120, 200],
      look: "Makalu's building, from the square side. Red brick bands and streaks of rust. Somebody up there is frying onions.",
      use: "I don't know anyone up there. And nobody's buzzing in a wet stranger at this hour.",
    },
    {
      id: 'flatsRight', name: 'block of flats', area: [408, 0, 132, 100], stand: [380, 172],
      look: 'Brown brick below, white balconies above. Half of them are storage, the other half are smoking rooms.',
      use: 'Not my building. Not my problem.',
    },
    {
      id: 'pub', name: 'CIN-CIN', area: [404, 112, 150, 38], stand: [382, 172],
      look: "CIN-CIN. It's been here forever, and it looks it: Karhu bears in the windows, one window taped up, one boarded over.",
      use: () =>
        flag('paid')
          ? "Seven fifty buys one pint in there. Or a bus to Kallio and back, and a friend who's buying. Easy maths."
          : "With zero euros? They'd sell me a glass of tap water and a lecture.",
    },
    {
      id: 'karhu', name: 'Karhu poster', area: [434, 132, 22, 17], stand: [382, 172],
      look: 'The Karhu bear. He looks exactly how the regulars are going to feel tomorrow.',
      use: "It's a poster. Even the bear looks like he'd rather be somewhere else.",
    },
    {
      id: 'brokenWindow', name: 'broken window', area: [482, 131, 32, 16], stand: [382, 172],
      look: "A spider-web crack and a cross of duct tape. Somebody's head, or somebody's bar stool. Possibly both.",
      use: "I'm not touching that. The tape is holding the window and the whole place together.",
    },
    {
      id: 'terrace', name: 'terrace crowd', area: [478, 140, 52, 22], stand: [382, 172],
      look: "CIN-CIN's regulars, out on the terrace in the rain. Pints up, singing something that's either a football song or a love song. Possibly both.",
      use: '"Come on in, first round\'s on—" "On you?" "On YOU!" They laugh until one of them chokes on a peanut.',
    },
    // The square's ghost. Not someone to talk to: a line or two.
    {
      id: 'hood', name: 'hooded guy', area: [426, 158, 30, 60], stand: [398, 244],
      look: "Thin as a rake, hood up. Nothing on him moves but his eyes, and they follow me wherever I go. One of the ghosts of this square: always here, never quite here.",
      use: "I'll leave him be. Whatever he's on, it's taking him somewhere warmer than this.",
    },
    {
      id: 'bench', name: 'granite bench', area: [462, 196, 80, 42], stand: [500, 243],
      look: 'A granite block. The city calls it a bench. Cold, wet, and decorated with cigarette butts.',
      use: 'Sit on wet granite in this weather? I want to get to Kallio, not to the doctor.',
    },
    {
      id: 'planter', name: 'planter', area: [89, 181, 138, 90], stand: [200, 258],
      look: 'The flowers gave up sometime in October. The cans keep coming.',
      use: 'Nothing in there but dead stalks and an empty can. Not even a deposit one.',
    },
    {
      id: 'bin', name: 'rubbish bin', area: [543, 189, 43, 65], stand: [530, 250],
      look: 'A bin with forty years of stickers on it. Overflowing, like everything else here.',
      use: 'Nothing in there I want. Nothing in there anyone wants.',
    },
    {
      id: 'toMakalu', name: 'Pekanraitti', area: [0, 190, 40, 80], stand: [14, 224],
      exit: { to: 'makalu', at: [622, 228] },
      look: "Round the corner of Makalu's building, to Pekanraitti.",
    },
    // With his keys, a double tap gets on and rides round the corner to Makalu.
    {
      id: 'ebike', name: 'e-bike', area: [204, 143, 42, 28], stand: [252, 171],
      visible: bikeAtNova,
      look: () =>
        flag('paid')
          ? "His bike, back where he left it. He'll have to hop over and get it on that ankle."
          : flag('deliveriesDone')
            ? 'Back outside Nova, locked, and not a scratch on it. Which is more than I can say for my legs.'
            : flag('gotJob')
              ? "The courier's e-bike: matte black, heavy, and a battery the size of a brick. I've got the keys."
              : "A black e-bike on its kickstand, with a ring lock through the back wheel and a phone holder on the handlebar. Somebody's work bike.",
      use: () =>
        flag('paid')
          ? "Not my bike. And I've done my shift."
          : flag('deliveriesDone')
            ? "I'm done riding for today. He needs his keys back."
            : 'Locked, with a ring lock through the back wheel. And not mine to ride.',
      useItem: { bikekeys: "I'm done riding for today. He needs his keys back." },
      ride: {
        when: () => has('bikekeys') && !flag('bikeOut'),
        key: 'bikekeys',
        line: 'Small key for the ring lock, big one for the battery. Click, click. Right: Makalu.',
        then: () => setFlag('bikeOut'),
        // Across the square and round the corner of Makalu's building...
        path: [[160, 186], [100, 204], [30, 222], [-50, 228]],
        to: 'makalu',
        // ...and in along Pekanraitti, to the door.
        arrive: [[690, 236], [380, 232], [262, 228]],
        getOff: [208, 231],
        arrived: "Makalu. Bike's parked, and somewhere in there a bag of momos is waiting.",
      },
    },
  ],
};

// Pekanraitti, by Malmitalo: Ravintola Makalu, a decent little Nepalese place on
// the ground floor of a grimy block. Painted from a photo (concept-art/makalu.jpg).
// The courier's pickup: with his phone, and his e-bike parked outside, the door starts the delivery run.
const makalu: Room = {
  id: 'makalu',
  name: 'Ravintola Makalu',
  background: 'makalu',
  walk: { left: 4, right: 636, top: 224, bottom: 262 },
  // Measured on the painting: the 2.1 m doorway is about 59.5 px tall and the wall meets the
  // sidewalk at y = 211.5, so eye level (the horizon) is about 1.6 m up the wall. The scale makes
  // the hero, about 1.92 m in his boots and beanie, 192/210 of the doorway at the wall.
  perspective: { horizon: 165, scale: 1.17 },
  spawn: [600, 240],
  obstacles: [[16, 222, 18, 10]], // the sign pole
  props: [{ key: 'makalu-pole', x: 16.5, y: 58.5, baseline: 231 }],
  // Where the player parks the courier's e-bike, by the door.
  bike: { at: [262, 228], facing: -1, here: bikeAtMakalu },
  rain: {
    ground: [[0, 212, 640, 58]],
    drips: [{ x1: 94, x2: 251, y: 145, floor: 220 }], // off the front of the awning
  },

  hotspots: [
    {
      id: 'door', name: 'Makalu', area: [131, 143, 45, 61], stand: [152, 230],
      look: () =>
        flag('gotJob') && !flag('deliveriesDone')
          ? 'Makalu. Somewhere in there a bag of momos is waiting for a courier. Me, apparently.'
          : flag('paid')
            ? "Makalu. Next payday I'm coming back and ordering the whole menu."
            : 'Ravintola Makalu. Best momos in Malmi. Warm light, white tablecloths. And me out here, broke.',
      use: () =>
        flag('gotJob') && !flag('deliveriesDone')
          ? "Four deliveries on foot, in this rain? His bike's outside Nova. That's what the keys are for."
          : flag('deliveriesDone') && !flag('paid')
            ? "I've done my rounds. Time to give the man his phone back."
            : flag('paid')
              ? 'Seven fifty gets me a bus to Kallio and back, or half a plate of momos. Kallio it is.'
              : "Not with zero euros. I'd just stand there breathing in the garlic naan.",
      // With the courier's phone, bag and bike: pick up the order and do the run, in the Mol7 app.
      // Afterwards the bike goes back to Nova, and the game cuts straight to the courier.
      cutscene: {
        key: 'deliveries',
        when: () => flag('gotJob') && flag('bikeOut') && !flag('deliveriesDone'),
        then: { to: 'passage', at: [252, 226], face: -1 },
      },
    },
    {
      id: 'awning', name: 'awning', area: [92, 100, 160, 42], stand: [170, 232],
      look: 'Ravintola Makalu. Named after a Himalayan mountain. The building has been going downhill instead.',
      use: "It keeps the rain off the doorstep. Not off me, I'm standing in the wrong place.",
    },
    {
      id: 'windowL', name: 'window', area: [92, 143, 38, 51], stand: [110, 232],
      look: 'A painting of snowy peaks, and an empty table with a white tablecloth. Somebody irons those.',
      use: 'I could press my face to the glass. I have some dignity left. Some.',
    },
    {
      id: 'windowR', name: 'window', area: [183, 141, 63, 46], stand: [215, 232],
      look: 'Prayer flags, mountain pictures, white tablecloths. The only thing on this street that anybody looks after.',
      use: 'The tables are empty. Everyone orders in, in this weather. Through Mol7, probably.',
    },
    {
      id: 'menu', name: 'menu board', area: [188, 186, 26, 30], stand: [204, 232],
      look: 'Momos, thali, chicken tikka, mango lassi. My stomach just growled at a blackboard.',
      use: "Reading the menu doesn't fill you up. I've tried.",
    },
    {
      id: 'emptyShop', name: 'empty shop', area: [331, 123, 229, 75], stand: [440, 232],
      look: 'An empty shop, to let since forever. Somebody\'s tag on the glass is the newest thing on this street.',
      use: 'Locked. Nothing inside but dust and a pile of junk mail.',
    },
    {
      id: 'building', name: 'block of flats', area: [141, 0, 400, 98], stand: [340, 232],
      look: 'Rust-red tiles, streaks of grime, cracks in the concrete. Built to last, and it is lasting. Barely.',
      use: 'Up there someone is having a warm dinner. Probably momos.',
    },
    {
      id: 'sign', name: 'sign', area: [12, 26, 79, 53], stand: [50, 240],
      look: 'A parking sign with its own solar panel. In Helsinki. In winter.',
      use: "Out of reach. And it's not doing anything anyway.",
    },
    {
      id: 'toSquare', name: 'Ala-Malmintori', area: [598, 96, 42, 120], stand: [624, 228],
      exit: { to: 'square', at: [20, 224] },
      look: 'The passage back to Ala-Malmintori.',
    },
    {
      id: 'ebike', name: 'e-bike', area: [225, 179, 74, 50], stand: [306, 232],
      visible: bikeAtMakalu,
      look: "His e-bike, parked by Makalu's door. Momos first, then the rounds.",
      use: 'The bike can wait. The momos are inside.',
    },
  ],
};

// The people of Piritori and Vaasankatu: they wander between the two (src/scenes/walkers.ts),
// each room giving them their own route. Zombie-like, with a line each.
const KALLIO = {
  shambler: {
    id: 'shambler', name: 'man in a hood', speed: 0.3,
    walk: { sheet: 'piri-hood-walk', frames: 8, size: [220, 306], stride: 0.5, idle: 0 },
    look: "Grey face, mouth hanging open, arms dangling. He doesn't know where he is. Or what year it is.",
    use: '"Hey, you okay?" He keeps shuffling. I\'m not sure he heard me. I\'m not sure he hears anything.',
  },
  puffer: {
    id: 'puffer', name: 'woman in a pink jacket', speed: 0.35,
    walk: { sheet: 'piri-puffer-walk', frames: 8, size: [134, 284], stride: 0.5, idle: 2 },
    look: "Clutching a plastic bag like it's the last thing she owns. Maybe it is.",
    use: '"Excuse me..." She flinches, hugs the bag tighter and shuffles on.',
  },
  oldman: {
    id: 'oldman', name: 'old man with a bottle', speed: 0.27, rest: [1500, 5000],
    walk: { sheet: 'piri-coat-walk', frames: 8, size: [208, 299], stride: 0.58, idle: 0 },
    look: "A long coat, a bottle in a paper bag, and a nose like a stop light. He's been walking in circles since before I got here.",
    use: '"Evening." He raises the bottle to me, solemn as a priest, and staggers on.',
  },
  kid: {
    id: 'kid', name: 'kid with a backpack', speed: 0.5, rest: [0, 1200],
    walk: { sheet: 'piri-cap-walk', frames: 8, size: [138, 288], stride: 0.55, idle: 2 },
    look: "Twitchy kid with a backpack, eyes on the ground. He's looking for something. Or someone.",
    use: '"Hey." "Not buying, not selling," he mutters, without looking up.',
  },
  // The flaming beanie, like the shirtless guy's in Malmi, and a bike that isn't his. He only
  // ever crosses from left to right, so the bike's name never reads backwards.
  bikeguy: {
    id: 'bikeguy', name: 'guy with a time trial bike', width: 1.15, speed: 0.5, oneWay: true,
    rest: [3000, 10000],
    walk: { sheet: 'piri-bike-walk', frames: 8, size: [360, 306], stride: 0.66, idle: 2 },
    pushes: { picture: 'piri-bike-frame', wheel: { picture: 'piri-bike-wheel', hub: [283.8, 233.8], radius: 69.3 } },
    look: "A flaming beanie, like the guy's back in Malmi. And a time trial bike worth more than everything I own: a Denaturello, disc wheel, aero bars, the lot. I'm guessing it isn't his.",
    use: () => {
      if (flag('denaturelloOffer')) return '"I\'ve got seven fifty." He looks at me like I just insulted his mother.';
      setFlag('denaturelloOffer');
      return '"Nice bike." "Two hundred. Cash. Today only." He doesn\'t slow down.';
    },
  },
} satisfies Record<string, Omit<Walker, 'route'>>;

// Piritori (Vaasanaukio), the square by Sörnäinen metro in Kallio, painted from a photo:
// Vaasanhalli on the left, the metro's round air vent in the middle, the metro entrance on the
// right, and an old person's rollator abandoned in the foreground. Bleaker and dirtier than
// Malmi. People shuffle round it like zombies: scenery with a line each (story.md, act 1).
// The bus from Malmi gets off here (the end of the Malmintori act); ?room=piritori also starts here.
const piritori: Room = {
  id: 'piritori',
  name: 'Piritori',
  background: 'piritori',
  walk: { left: 2, right: 636, top: 166, bottom: 266 },
  // The market hall's shop fronts slant away on the left; the metro pavilion stands at the back right.
  bounds: (y) => [y < 200 ? ((200 - y) / 35) * 235 : 2, y < 183 ? 460 : 636],
  perspective: { horizon: 128, scale: 0.6 },
  spawn: [505, 212],
  obstacles: [
    [224, 168, 86, 38], // the planters
    [310, 158, 66, 12], // the air vent
    [368, 214, 74, 50], // the rollator: nobody gets behind it
    [113, 225, 8, 5], // the cycle lane sign's pole
    [532, 231, 10, 6], // the ticket post
    // The Saab, cut off by the corner of the picture: its side runs off up to the right.
    [500, 255, 140, 15],
    [530, 238, 110, 17],
    [565, 218, 75, 20],
    [600, 198, 40, 20],
    [466, 258, 16, 5], // the parking wardens
    [446, 240, 14, 5],
  ],
  props: [
    { key: 'piri-bikesign', x: 115, y: 111, baseline: 229 },
    { key: 'piri-crossing', x: 405, y: 118, baseline: 270 },
    { key: 'piri-paypost', x: 528, y: 164, baseline: 235 },
    { key: 'piri-warden2', x: 436.2, y: 176, baseline: 244 },
    // Away on Vaasankatu, ticketing the BMW, from when she's told about it until it's done.
    { key: 'piri-warden', x: 457.2, y: 188, baseline: 262, visible: () => wardenOnPiritori() },
    // Closer than anything else in the room, so always in front.
    { key: 'piri-saab', x: 496.5, y: 193.5, baseline: 272 },
  ],
  walkers: [
    { ...KALLIO.shambler, route: [[30, 232], [180, 218], [330, 214], [350, 190], [455, 188]], back: true },
    { ...KALLIO.puffer, route: [[610, 196], [480, 195], [380, 178], [330, 175], [470, 190], [520, 226]] },
    { ...KALLIO.oldman, route: [[20, 248], [110, 236], [190, 252], [250, 240], [200, 226]], back: true },
    { ...KALLIO.kid, route: [[625, 192], [520, 232], [455, 205], [340, 212], [250, 222], [150, 214]], back: true },
    // Across the square in front of the planters, behind the signs and the rollator.
    { ...KALLIO.bikeguy, route: [[-40, 212], [680, 212]] },
  ],
  rain: { ground: [[0, 160, 640, 110]] },

  hotspots: [
    {
      id: 'hall', name: 'Vaasanhalli', area: [150, 82, 100, 82], stand: [210, 214],
      look: 'Vaasanhalli. A market hall, supposedly. A kebab place, a shop where everything costs a euro, and a lot of shutters.',
      use: "Nothing in there I can afford that I'd want to eat.",
    },
    {
      id: 'pawn', name: 'pawnshop', area: [0, 112, 72, 88], stand: [60, 222],
      look: "A pawnshop. Loans, buying, selling. If I owned anything worth pawning, I wouldn't be out on seven fifty.",
      use: "Closed. Thankfully. I'd only be tempted to pawn my phone.",
    },
    {
      id: 'sleepingBag', name: 'sleeping bag', area: [82, 182, 36, 16], stand: [110, 212],
      look: "A soggy sleeping bag against the wall. Somebody's bed tonight, rain or not.",
      use: "Not mine. And whoever's it is, they're coming back for it.",
    },
    {
      id: 'litter', name: 'cardboard', area: [100, 222, 72, 42], stand: [180, 250],
      look: "Flattened cardboard, broken glass, cans, a syringe cap. Piritori's welcome mat.",
      use: 'No deposit cans. And I\'m not putting my hand anywhere near the rest of it.',
    },
    {
      id: 'planters', name: 'planters', area: [228, 170, 78, 34], stand: [268, 214],
      look: 'Planters. The flowers died months ago. Now they\'re bins.',
      use: "I'm not digging through that.",
    },
    {
      id: 'vent', name: 'air vent', area: [314, 128, 60, 38], stand: [344, 174],
      look: "A big concrete drum covered in tags, breathing warm air out of the metro. Smells like the underground.",
      use: "Warm. For a second I get why people sleep next to it.",
    },
    {
      id: 'street', name: 'Vaasankatu', area: [262, 122, 48, 44], stand: [290, 172],
      exit: { to: 'vaasankatu', at: [40, 255] },
      look: 'Vaasankatu. Iltakoulu is just up there, and Frank with it.',
    },
    {
      id: 'metro', name: 'Sörnäinen metro', area: [465, 128, 175, 52], stand: [500, 192],
      look: 'Sörnäinen metro. Warm, bright, and nobody in there waiting for a train.',
      use: "I came on the bus. Seven fifty doesn't stretch to the metro as well.",
    },
    {
      id: 'rollator', name: 'rollator', area: [386, 215, 38, 50], stand: [404, 268],
      look: "Somebody's rollator, standing in the rain with nobody anywhere near it. I don't want to know.",
      use: "Not mine to take. Whoever it belongs to needs it more than I do. Hopefully they're coming back for it.",
    },
    // The parking wardens and the car they're ticketing (story.md, act 1). They only sigh about the
    // cars until the player has asked the bouncer about his BMW; then telling her about it is the
    // second way into Iltakoulu (src/data/dialogues.ts, and the ticket scene on Vaasankatu).
    {
      id: 'saab', name: 'red Saab', area: [498, 194, 142, 76], stand: [512, 228],
      look: "A cherry-red Saab 900 Turbo convertible, black soft top up against the rain, and a bonnet that goes on forever. My dream car. Somebody's left it half on the pavement, and the wardens are all over it.",
      use: "I put a hand on the wet bonnet. One day. One day I'll have one of these, and I'll park it properly.",
    },
    {
      id: 'warden2', name: 'warden in a cap', area: [439, 176, 28, 68], stand: [500, 238],
      look: "Her colleague, typing the Saab's number plate into his phone with one finger. Slowly. The car isn't going anywhere, and neither is he.",
      use: () =>
        flag('bouncerTicketed')
          ? '"She got your BMW," he says, still typing. It might be a smile. It might be the cold.'
          : flag('wardensTipped')
            ? '"A BMW on the crossing," he says, still typing. "We heard. She\'ll get there."'
            : '"Busy night?" A long sigh. "Too many cars. Too many bad drivers..." He doesn\'t look up.',
    },
    {
      id: 'warden', name: 'parking warden', area: [460, 188, 28, 74], stand: [500, 238],
      visible: () => wardenOnPiritori(),
      look: "A parking warden in navy blue and reflective stripes, photographing the Saab from every angle like it's a crime scene. To her, it is. A ticket's already curling out of the printer on her hip.",
      talk: 'warden',
    },
  ],
};

// Vaasankatu, looking up the street from the corner of Piritori, painted from a photo: the
// balcony block and the bollards on the left, the cobbled crossing, and Ravintola Iltakoulu on the
// right. From the corner inwards: the bar's big window, its second window with the terrace
// tables, the door, then two more windows. The bouncer stands in the doorway in the rain, trying to
// smoke. His tuned car is parked along the kerb in front of the bar, its front wheels on the
// crossing. The people from Piritori wander up here too.
/** Iltakoulu's door on Vaasankatu, as much of it as the close-up of it (the bouncer room) shows. */
const DOORWAY: Rect = [361, 108, 160, 67.5];
/** The warden on Piritori leaves for the BMW as soon as she's told about it, and is back once it's ticketed. */
const wardenOnPiritori = (): boolean => !flag('wardensTipped') || flag('bouncerTicketed') || flag('bouncerUmbrella');

// The BMW on the crossing (story.md, act 1), once the player has told the warden on Piritori about
// it: she's gone from Piritori, and here she is already, by the car, when the player comes up the
// street. She photographs it, the bouncer storms down from the door to argue, gets his ticket all
// the same, and cries. Nobody's minding the door. `ticket` is where that's got to: 0 not started,
// 2 she's photographing the car, 3 he's storming down, 4 yelling at her, 5 she hands him the ticket,
// 6 he cries by his car (from then on), with her still standing there until the player goes in.
// The bouncer's pictures are painted at their size by the car; storming down, he starts smaller
// (`scale`), further off.
let ticket = 0;
const ticketAct = {
  when: () => flag('wardensTipped') && !flag('bouncerTicketed') && !flag('bouncerUmbrella'),
  steps: [
    { walk: [300, 252] as Point, face: 1 as const, then: () => (ticket = 2), line: 'She beat me to it.' },
    { by: 'vaasa-warden', line: 'Front wheels on the crossing.' },
    { by: 'vaasa-warden', line: 'Tsk. Tsk. Tsk.' },
    { by: 'vaasa-bouncer', line: 'HEY!', shake: 150 },
    {
      then: () => (ticket = 3),
      move: [{ key: 'vaasa-bouncer-storm', to: [376.25, 121] as Point, scale: 1, ms: 3400 }],
      by: 'vaasa-bouncer-storm',
      line: "HEY! That's MY car! I'm WORKING!",
    },
    { then: () => (ticket = 4), by: 'vaasa-bouncer-yell', line: 'I was right THERE! I could SEE it!' },
    { by: 'vaasa-warden', line: 'Then you could see the crossing too.' },
    { by: 'vaasa-bouncer-yell', line: 'You bike-riding communists!', shake: 250 },
    {
      by: 'vaasa-bouncer-yell',
      line: "I'm a Vantaa citizen! I have the right to keep my car here like I want to. And for FREE!",
      shake: 300,
    },
    { then: () => (ticket = 5), by: 'vaasa-warden-ticket', line: "Here's your ticket, sir. Eighty euros." },
    { by: 'vaasa-warden-ticket', line: 'Have a nice evening.' },
    {
      then: () => {
        ticket = 6;
        setFlag('bouncerTicketed');
      },
      by: 'vaasa-bouncer-cry',
      line: 'Eighty... euros...',
    },
    { by: 'vaasa-bouncer-cry', line: "In Vantaa it's FREE..." },
    { by: 'vaasa-bouncer-cry', line: 'Hhh... hhhuuu... huuuuu...' },
    { line: "And nobody's minding the door." },
    {
      walk: [424, 161] as Point,
      fade: { when: () => true, then: () => (ticket = 0), to: 'iltakoulu', at: [565, 222] as Point, face: -1 as const, line: "In. Now, where's Frank?" },
    },
  ],
};

const vaasankatu: Room = {
  id: 'vaasankatu',
  name: 'Vaasankatu',
  background: 'vaasankatu',
  walk: { left: 2, right: 636, top: 150, bottom: 266 },
  // The shops' wall on the left; the bar's building on the right.
  bounds: (y) => [Math.max(2, 280 - (y - 150) * 12), y < 186 ? 400 + (y - 150) * 6.7 : 636],
  perspective: { horizon: 136, scale: 1 },
  spawn: [40, 255],
  obstacles: [
    [496, 204, 144, 14], // the car
    [452, 150, 40, 13], // the terrace tables and chairs
    [296, 148, 16, 5], // the planters
    [350, 148, 16, 5],
    [434, 156, 15, 5], // the bouncer, on the doorstep
    [214, 222, 16, 4], // the bollard the bike guy passes behind
    [168, 157, 22, 7], // the gopnik
  ],
  onEnter: ticketAct,
  props: [
    { key: 'vaasa-car', x: 494, y: 154, baseline: 216 },
    {
      key: 'vaasa-bouncer', x: 432, y: 131, baseline: 160,
      visible: () => ticket < 3 && !flag('bouncerTicketed') && !flag('bouncerUmbrella'),
    },
    // Under the fixed umbrella, smoking at last.
    { key: 'vaasa-bouncer-umbrella', x: 430.8, y: 129.5, baseline: 160, visible: () => flag('bouncerUmbrella') },
    // The ticket scene (ticketAct): the warden, there by the car from the moment the player arrives,
    // and the bouncer by his car.
    { key: 'vaasa-warden', x: 456.25, y: 144, baseline: 233, visible: () => (ticketAct.when() || ticket === 6) && ticket !== 5 },
    { key: 'vaasa-warden-ticket', x: 452, y: 144, baseline: 233, visible: () => ticket === 5 },
    {
      key: 'vaasa-bouncer-storm', x: 431, y: 131.8, baseline: 234, scale: 0.258, visible: () => ticket === 3,
      life: { kind: 'loop', frames: ['vaasa-bouncer-storm2'], fps: 4, bob: 1.5 },
    },
    {
      key: 'vaasa-bouncer-yell', x: 383, y: 121, baseline: 234, visible: () => ticket === 4 || ticket === 5,
      life: { kind: 'loop', frames: [], fps: 1, jitter: 0.5 },
    },
    {
      key: 'vaasa-bouncer-cry', x: 384, y: 121, baseline: 234, visible: () => flag('bouncerTicketed'),
      obstacle: [400, 230, 28, 6],
      life: { kind: 'loop', frames: ['vaasa-bouncer-cry2'], fps: 1.6 },
    },
    { key: 'vaasa-bollard', x: 213, y: 182, baseline: 225 },
    // The gopnik from Malmintori, or somebody who squats just like him, in a red tracksuit this time:
    // out of the rain under the arcade across the street, in front of a lit shop window. The same
    // pictures as at Malmintori, recoloured and shrunk to the distance, so his smoke is smaller too.
    {
      key: 'vaasa-gopnik', x: 169.5, y: 145, baseline: 162,
      life: { kind: 'smoke', drag: 'vaasa-gopnik-smoke', tip: [178.2, 155.9], mouth: [178.5, 149.1], size: 0.38 },
    },
  ],
  walkers: [
    { ...KALLIO.shambler, route: [[60, 250], [200, 215], [280, 175], [320, 155]], back: true },
    { ...KALLIO.puffer, route: [[330, 160], [360, 180], [440, 190], [460, 240], [600, 250]], back: true },
    { ...KALLIO.oldman, route: [[40, 182], [130, 176], [220, 170]], back: true },
    { ...KALLIO.kid, route: [[440, 255], [330, 240], [150, 262]], back: true },
    // Across the street between the bollards, and on behind the bouncer's car.
    { ...KALLIO.bikeguy, route: [[-50, 200], [690, 200]] },
  ],
  rain: { ground: [[0, 145, 640, 125]] },

  hotspots: [
    {
      id: 'toPiritori', name: 'Piritori', area: [0, 215, 40, 55], stand: [20, 258],
      exit: { to: 'piritori', at: [290, 172] },
      look: 'Back down to Piritori.',
    },
    {
      id: 'upStreet', name: 'Vaasankatu', area: [270, 110, 70, 38], stand: [305, 156],
      look: 'Vaasankatu goes on up the hill. A bar on every corner, and none of them will let me in without ID either.',
      use: "Frank's in Iltakoulu. Not up there.",
    },
    {
      id: 'bollards', name: 'bollards', area: [165, 185, 85, 85], stand: [260, 250],
      look: 'Granite bollards, so nobody parks on the pavement. So they park on the crossing instead.',
      use: "They're not going anywhere. Neither am I, apparently.",
    },
    {
      id: 'gopnik', name: 'guy in a red tracksuit', area: [169, 144, 18, 19], stand: [196, 170],
      look: "That guy looks familiar. Haven't I seen him somewhere before? Not many people can squat like that.",
      use: '"Добрий вечір." Same nod, same stare straight through me. Different tracksuit.',
    },
    {
      id: 'oldDoor', name: 'wooden door', area: [596, 126, 44, 50], stand: [560, 232],
      look: "Somebody's front door. Not the bar's. Nobody's getting in that way either.",
    },
    {
      id: 'sign', name: 'Iltakoulu sign', area: [510, 92, 54, 26], stand: [470, 190],
      look: "Ravintola Iltakoulu. Night school. Frank's in there somewhere, buying beers I can't get to.",
    },
    {
      id: 'window', name: "Iltakoulu's window", area: [462, 100, 102, 46], stand: [470, 190],
      look: 'Steamed-up windows, warm light, people in there laughing at something. Frank could be any of them.',
      use: 'I knock on the glass. Nobody looks up.',
    },
    {
      id: 'terrace', name: 'terrace', area: [470, 148, 24, 18], stand: [480, 180],
      look: "The terrace. Chairs tipped against the tables, nobody's drinking outside tonight.",
      use: 'Sitting out here in this? I came for the inside.',
    },
    {
      // The door and the bouncer in it: walking up to them zooms in on the close-up (the bouncer room).
      id: 'door', name: "Iltakoulu's door", area: [430, 122, 24, 40], stand: [424, 161],
      exit: { to: 'bouncer', at: [215, 246], zoomIn: DOORWAY },
      look: () =>
        flag('bouncerTicketed')
          ? "Iltakoulu's door, and nobody in it."
          : flag('bouncerUmbrella')
            ? "Iltakoulu's door, and the bouncer in it, under my umbrella, looking at the street."
            : "Iltakoulu's door, and the bouncer in it.",
    },
    {
      id: 'cryingBouncer', name: 'bouncer', area: [392, 124, 44, 110], stand: [360, 250],
      visible: () => flag('bouncerTicketed'),
      look: 'All two hundred and ten centimetres of him, crying over an eighty-euro ticket in the rain. His cigarette\'s gone out again.',
      use: '"You okay?" "Eighty euros," he sobs. "In Vantaa it\'s free."',
    },
    {
      id: 'car', name: 'black car', area: [494, 156, 146, 62], stand: [480, 234],
      // Seeing it is what lets the player tell the wardens on Piritori about it.
      look: () => {
        setFlag('sawBmw');
        return "A tuned BMW, parked on the corner with its front wheels right on the crossing. That's a ticket waiting to happen. Lowered, black rims, freshly waxed. The rain beads up on it like it's too good to get wet.";
      },
      use: "I'm not touching that. Somebody would come out of nowhere and break my arm.",
    },
  ],
};

/** The x where a line through [y, x] points (sorted by y) is at height y; level beyond its ends. */
function along(line: [y: number, x: number][], y: number): number {
  if (y <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [y0, x0] = line[i - 1];
    const [y1, x1] = line[i];
    if (y <= y1) return x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
  }
  return line[line.length - 1][1];
}

// Iltakoulu's door up close, painted from a Street View capture: the bouncer room. Walking up to the
// door on Vaasankatu zooms in on it, and walking off either side zooms back out. The bouncer stands on
// the top step in front of the door, the same painting of him as on Vaasankatu. He's a prop, so he can
// leave his post later on. Measured on the painting: eye level is about 1.2 m up, so the hero is
// 1.63 times as tall as the floor is below the horizon.
const bouncer: Room = {
  id: 'bouncer',
  name: "Iltakoulu's door",
  background: 'iltakoulu-door',
  walk: { left: 4, right: 636, top: 226, bottom: 266 },
  perspective: { horizon: 156, scale: 1.63 },
  spawn: [215, 246],
  obstacles: [
    [256, 200, 118, 29], // the steps up to the door
    [396, 200, 244, 49], // the terrace tables and chairs
  ],
  props: [
    { key: 'door-bouncer', x: 287, y: 74, baseline: 204, visible: () => !flag('bouncerUmbrella') && !flag('bouncerTicketed') },
    { key: 'door-bouncer-umbrella', x: 278.15, y: 67, baseline: 204, visible: () => flag('bouncerUmbrella') },
  ],
  rain: {
    ground: [[0, 222, 640, 48]],
    // Off the front of the stone cornice: onto the pavement, and onto the steps in front of the door.
    drips: [
      { x1: 222, x2: 256, y: 57, floor: 224 },
      { x1: 258, x2: 372, y: 57, floor: 216 },
      { x1: 374, x2: 408, y: 57, floor: 224 },
    ],
  },

  hotspots: [
    {
      id: 'windowL', name: "Iltakoulu's window", area: [0, 28, 62, 122], stand: [40, 240],
      look: 'Steamed-up glass, warm light, people in there laughing at something. Frank could be any of them.',
      use: 'I knock on the glass. Nobody looks up.',
    },
    {
      id: 'windowR', name: "Iltakoulu's window", area: [566, 28, 74, 126], stand: [600, 260],
      look: 'The big window, all steamed up. Somewhere behind it there\'s a beer with my name on it.',
      use: 'I wave. Nobody waves back.',
    },
    {
      id: 'drainpipe', name: 'drainpipe', area: [88, 0, 13, 206], stand: [100, 236],
      look: "A drainpipe, gurgling away like it's had a few.",
      use: "I'm not climbing in through a window. Not yet, anyway.",
    },
    {
      id: 'terrace', name: 'terrace', area: [398, 170, 210, 80], stand: [500, 258],
      look: "The terrace. Tables and chairs soaked through, nobody's drinking out here tonight.",
      use: 'Sitting out here in this? I came for the inside.',
    },
    {
      id: 'doorway', name: 'granite doorway', area: [218, 40, 194, 160], stand: [230, 240],
      look: 'A heavy granite doorway, with a stone cornice that keeps the rain off the door and drips it straight down the back of his neck.',
      use: "It's been holding up this building for a hundred years. It can manage without me.",
    },
    {
      id: 'door', name: "Iltakoulu's door", area: [272, 70, 88, 130], stand: [262, 240],
      look: 'Brown metal, with a big window in a fancy orange-and-white frame, and warm light and noise behind it. And him in front of it.',
      use: 'I try to squeeze past him. There\'s no squeezing past him. "ID."',
    },
    {
      // In, once he's looking at the street under his umbrella, or crying by his car.
      id: 'doorIn', name: "Iltakoulu's door", area: [272, 70, 88, 130], stand: [262, 240],
      visible: () => flag('bouncerUmbrella') || flag('bouncerTicketed'),
      exit: { to: 'iltakoulu', at: [565, 222] },
      look: () =>
        flag('bouncerTicketed')
          ? 'Brown metal, a big window, warm light and noise. And nobody minding it.'
          : 'Brown metal, a big window, warm light and noise. And him, not seeing me.',
    },
    {
      id: 'notices', name: 'notices', area: [276, 78, 21, 78], stand: [258, 240],
      look: 'Notices taped inside the side window: gig posters and opening hours, gone wavy in the damp.',
      use: "He's standing right next to them. I can read them some other time.",
    },
    {
      id: 'bouncer', name: 'bouncer', area: [294, 74, 54, 130], stand: [266, 240],
      visible: () => !flag('bouncerTicketed'),
      look: () =>
        flag('bouncerUmbrella')
          ? "Under my umbrella, smoking at last, watching the street. For a long minute."
          : "Built like a fridge, soaked like a sponge, and as tall as the doorway he's filling. A dead cigarette droops off his lip: he's been trying to smoke out here all night. A car key hangs off his belt, its fob facing out. He wants people to see that.",
      talk: 'bouncer',
      talkWhen: () => !flag('bouncerUmbrella'),
      use: "He doesn't look at me. He's looking at the street. A long minute, he said.",
      useItem: {
        umbrella: "Three bent spokes and a torn panel? He'd laugh. Then he'd snap it over his knee. It needs fixing first.",
        zipties: "Zip-tie the bouncer? I'd need a lot more zip ties. And a death wish.",
        cash: "Seven fifty doesn't buy a bouncer. It doesn't even rent one.",
      },
      // The fixed umbrella (story.md, act 1): he can finally smoke, and doesn't see me walk in.
      act: {
        when: () => !flag('bouncerUmbrella'),
        item: 'umbrellaFixed',
        dragOnly: true,
        steps: [
          { line: 'Here. For you.' },
          {
            then: () => {
              remove('umbrellaFixed');
              setFlag('bouncerUmbrella');
            },
            by: 'door-bouncer-umbrella',
            line: '...Cable ties?',
          },
          { line: 'Engineering.' },
          { by: 'door-bouncer-umbrella', line: "First smoke all night that's stayed lit." },
          { by: 'door-bouncer-umbrella', line: "I'm going to look at the street for a minute. A long minute." },
          {
            walk: [262, 240] as Point,
            fade: { when: () => true, to: 'iltakoulu', at: [565, 222] as Point, face: -1 as const, line: "In. Now, where's Frank?" },
          },
        ],
      },
    },
    {
      id: 'backLeft', name: 'Vaasankatu', area: [0, 150, 24, 120], stand: [8, 250],
      exit: { to: 'vaasankatu', at: [412, 172], zoomOut: DOORWAY },
      look: 'Back to the street.',
    },
    {
      id: 'backRight', name: 'Vaasankatu', area: [616, 200, 24, 70], stand: [632, 262],
      exit: { to: 'vaasankatu', at: [412, 172], zoomOut: DOORWAY },
      look: 'Back to the street.',
    },
  ],
};

// Inside Iltakoulu, painted from a photo of the bar, at night: the bar counter with its chunky stools
// on the left, the orange walls with stuffed animals and old portraits, the benches at the back, and
// the front door standing open on the right. No people yet. The stools are cut out of the painting so
// the player can step in between them up to the counter. The doorway and the stools agree on the
// hero's size; the tables at the back are painted a little big, so the perspective is a touch flatter
// than the painting's to keep him from looking small next to them. The player gets in past the bouncer,
// with the fixed umbrella or the BMW's ticket; ?room=iltakoulu also starts here.
const iltakoulu: Room = {
  id: 'iltakoulu',
  name: 'Iltakoulu',
  background: 'iltakoulu',
  walk: { left: 0, right: 636, top: 166, bottom: 250 },
  // On the left, the foot of the bar counter, which turns away towards the back of the room; on the
  // right, the booths and the open door, then the doorway itself, then the floor in front of the door.
  bounds: (y) => [
    along([[166, 295], [194, 257], [202, 232], [210, 212], [217, 182], [222, 141], [228, 101], [232, 40], [236, 0]], y),
    y < 207 ? 428 : y < 226 ? 600 : 636,
  ],
  perspective: { horizon: 80, scale: 1.25 },
  spawn: [565, 222],
  obstacles: [
    [0, 243, 53, 15], // the bar stools, front to back
    [98, 229, 52, 15],
    [179, 217, 44, 14],
    [226, 189, 37, 11],
    [255, 170, 25, 9],
    [274, 161, 20, 8],
    [428, 150, 212, 57], // the booths and the open door
  ],
  props: [
    { key: 'ilta-stool1', x: 0, y: 154, baseline: 253.8 },
    { key: 'ilta-stool2', x: 97.5, y: 148.5, baseline: 239.7 },
    { key: 'ilta-stool3', x: 175.5, y: 143, baseline: 225.6 },
    { key: 'ilta-stool4', x: 223.5, y: 126, baseline: 195.7 },
    { key: 'ilta-stool5', x: 249, y: 116, baseline: 175.3 },
    { key: 'ilta-stool6', x: 264.5, y: 106, baseline: 166.4 },
  ],

  // The rain outside, through the open door.
  draw(g, t) {
    rainThrough(g, t, 549, 14, 46, 198, 14);
  },

  hotspots: [
    {
      id: 'counter', name: 'bar', area: [0, 92, 258, 118], stand: [168, 226],
      look: 'The bar. Dark wood, worn smooth by a hundred years of elbows, and nobody behind it.',
      use: "I lean on it like a regular. It's sticky. Like a regular.",
    },
    {
      id: 'blackboard', name: 'blackboard', area: [12, 20, 143, 76], stand: [75, 238],
      look: 'The menu, in chalk. A blackboard, in a bar called Night School. Somebody was very pleased with that.',
      use: "I could add a line at the bottom. 'Frank owes me a beer.'",
    },
    {
      id: 'tapLeft', name: 'beer tap', area: [104, 72, 18, 40], stand: [75, 238],
      look: 'Brass beer taps, polished to a shine. The only things in here that get cleaned every day.',
      use: "Pouring my own is a good way to get thrown out. I've only just got in.",
    },
    {
      id: 'tapRight', name: 'beer tap', area: [183, 52, 24, 52], stand: [168, 226],
      look: 'Brass beer taps, polished to a shine. The only things in here that get cleaned every day.',
      use: "Pouring my own is a good way to get thrown out. I've only just got in.",
    },
    {
      id: 'chimney', name: 'stone chimney', area: [155, 0, 57, 70], stand: [168, 226],
      look: 'A rough stone chimney, right through the middle of the bar. This place was here long before the bar was.',
      use: "Solid. More solid than I'll be after a few of these beers.",
    },
    {
      id: 'benches', name: 'benches', area: [248, 76, 172, 58], stand: [340, 170],
      look: 'High-backed benches with purple upholstery, rubbed shiny by a thousand backsides.',
      use: 'Not yet. First I need to find Frank.',
    },
    {
      id: 'tables', name: 'tables and chairs', area: [268, 96, 160, 66], stand: [350, 170],
      look: 'Long wooden tables and red chairs. Every table ringed with old beer.',
      use: 'Sitting down with no beer is just waiting.',
    },
    {
      id: 'portraits', name: 'old portraits', area: [224, 40, 182, 34], stand: [360, 170],
      look: 'Stern old men in old frames, with moustaches you could hang a coat on. Founders, or regulars who never left.',
      use: 'Their eyes follow me round the room. Probably checking my ID.',
    },
    {
      id: 'games', name: 'board games', area: [210, 24, 46, 74], stand: [300, 176],
      look: 'A stack of old board games and books. Half the pieces are missing, and the other half are under the benches.',
      use: 'Board games are for when the conversation runs out. In here it never does.',
    },
    {
      id: 'animals', name: 'stuffed animals', area: [268, 22, 148, 26], stand: [360, 170],
      look: "Stuffed birds and a squirrel on the shelves, all staring at the door. Kallio's wildlife, the quiet kind.",
      use: "Out of reach. And they're not going anywhere.",
    },
    {
      id: 'fox', name: 'stuffed fox', area: [316, 28, 37, 48], stand: [340, 170],
      look: 'A stuffed fox crouching on a slab of bark, glaring across the room. Somebody\'s idea of a regular.',
      use: "I'm not petting a dead fox. Not sober, anyway.",
    },
    {
      id: 'chandelier', name: 'chandelier', area: [362, 0, 56, 30], stand: [390, 172],
      look: 'A brass chandelier with little flame-shaped bulbs. Candlelight, without the fire risk.',
      use: "Out of reach. Good. I'd only swing on it.",
    },
    {
      id: 'booths', name: 'booths', area: [428, 92, 20, 100], stand: [420, 200],
      look: "Tall wooden booths, for people who don't want to be seen. In Kallio, that's half the customers.",
      use: 'Empty. For now.',
    },
    {
      id: 'frontDoor', name: 'front door', area: [448, 16, 92, 190], stand: [500, 214],
      look: 'The front door: brown metal, with a big window in a fancy orange-and-white frame. Propped wide open, letting the cold in.',
      use: 'Somebody propped it open for a reason. It gets hot in here.',
    },
    {
      id: 'notices', name: 'notices', area: [598, 12, 36, 214], stand: [590, 232],
      look: "The backs of the notices taped to the door's side window. From in here, it's all white paper and sticky tape.",
      use: "Reading them backwards through the glass? I'll take their word for it.",
    },
    {
      id: 'out', name: 'Vaasankatu', area: [544, 12, 54, 208], stand: [568, 214],
      exit: { to: 'bouncer', at: [240, 242] },
      look: 'Out into the rain.',
    },
  ],
};

// The far end of the hallway off Nova's lobby, looking back the way you came, painted from a
// photo: Holi Market, the liquor store, close on the left, with a poster for Fränk 16 &
// Ratapäälliköt's reunion lager by its door (painted into the background); the hallway back to
// the lobby in the middle; the wooden wall with the restroom doorway, an estate agent's window,
// and the steel door to the back stairwell up to the roof on the right. Two Securinator guards
// keep watch: the man by the stairwell door, who won't let anyone up, and the woman by the
// liquor store. Once the player tells the roadie about the poster (dialogues.ts), he storms the
// liquor store for his "royalties" (flag roadieStorms): there's a scuffle, and the two guards
// carry him off hogtied, across to the bottom right where their room is, which leaves the stairwell door free (flag guardsGone).
// The guards' pictures were painted for an earlier stand-in of this room, so they're scaled to
// this one's perspective (Prop.scale), and the running ones mirrored to run left.
/** How far the scuffle has got: 0 before it, then each guard running, the fight cloud, it clearing, him hogtied, the carry-off. */
let scuffle = 0;
/** The man at the stairwell door holding his hand up to stop the player. */
let stopping = false;
const guardsHere = (): boolean => !flag('guardsGone');
// The Fränk 16 reunion lager ad in Holi Market, on the poster and the screen.
const readFrankAd = (lead = ''): string => {
  setFlag('sawPoster');
  return flag('heardBand')
    ? `${lead}"Fränk 16 & Ratapäälliköt, 30: reunion lager." That's the bomber guy's band! Four old rockers and a can, and no roadie in sight.`
    : `${lead}"Fränk 16 & Ratapäälliköt, 30: reunion lager." Four grey metalheads with their arms folded, and a beer can. Never heard of them.`;
};
// The woman guard, double-tapped, in either hallway: grumbling about the rush for the band's beer
// tells the player about it as well as the ad does (sawPoster), for the roadie's beer run. Once.
const guardGrumble: Act = {
  when: () => guardsHere() && !flag('guardGrumbled'),
  steps: [
    { by: 'nova-guard-f', line: 'A damn rush hour. Some never-heard-of band just released a beer.' },
    {
      then: () => {
        setFlag('guardGrumbled');
        setFlag('sawPoster');
      },
      by: 'nova-guard-f',
      line: 'Fränk-something. Looks like ZZ Bottoms Up to me...',
    },
  ],
};
const guardAfter = '"Shop\'s open till nine," she says, without taking her eyes off the door. "Behave, and we\'ll get along fine."';
const store: Point = [70, 110];
const scuffleAct = {
  when: () => flag('roadieStorms') && guardsHere(),
  steps: [
    { then: () => (scuffle = 0), by: store, line: 'I want my crate! I was in the band!' },
    { by: store, line: "Sir, I can't serve you. You've had enough." },
    { by: store, line: "I've had enough? I'll tell you who's had enough!", shake: 350 },
    { by: 'nova-guard-f', line: 'Not again.' },
    { then: () => (scuffle = 1), move: [{ key: 'nova-guard-f-runl', to: [54, 117] as Point, scale: 0.857, ms: 750 }] },
    { then: () => (scuffle = 2), by: 'nova-guard-m', line: 'Two here. On my way.', shake: 250 },
    { then: () => (scuffle = 3), move: [{ key: 'nova-guard-m-runl', to: [77, 106] as Point, scale: 0.814, ms: 1500 }] },
    {
      then: () => (scuffle = 4),
      move: [{ key: 'nova-cloud', to: [66, 95] as Point, ms: 1500 }],
      by: 'nova-cloud',
      line: 'Get off me! I was in the BAND!',
      shake: 300,
    },
    { by: 'nova-cloud', line: 'Hands behind your back, sir!' },
    { by: 'nova-cloud', line: 'Zip ties! The long ones!', shake: 200 },
    // The dust clears: hogtied on the floor.
    { then: () => (scuffle = 5), move: [{ key: 'nova-cloud', to: [52, 70] as Point, alpha: 0, scale: 0.97, ms: 700 }], wait: 900 },
    { then: () => (scuffle = 6), by: 'nova-tie', line: 'ROYALTIES!' },
    { by: 'nova-tie', line: "That's the third time this month." },
    // Off across the floor to the bottom right, where the guards' room is, still yelling. Each stop
    // keeps the carry's feet on the floor at the size the perspective gives there.
    {
      then: () => (scuffle = 7),
      move: [{ key: 'nova-carry', to: [176, 101] as Point, scale: 1.016, ms: 2600 }],
      by: 'nova-carry',
      line: 'This is police brutality!',
    },
    { move: [{ key: 'nova-carry', to: [330, 98] as Point, scale: 1.14, ms: 2200 }], by: 'nova-carry', line: "We're not the police, sir. They're waiting outside." },
    {
      move: [{ key: 'nova-carry', to: [680, 94] as Point, scale: 1.4, ms: 2600 }],
      by: [590, 190] as Point,
      line: 'You communists! You fascists! I thought this was a free country!',
      shake: 200,
    },
    { by: [600, 200] as Point, line: 'I want my CRATE!' },
    {
      then: () => {
        scuffle = 8;
        setFlag('guardsGone');
      },
      line: "And nobody's minding the stairwell door.",
    },
  ],
};
// Malmin Nova's lobby on the first floor up, painted from a photo: the glass doors on the left go
// up to the station (the tube), the escalator at the bottom right goes down to the main doors on
// Ala-Malmintori, and the hallway straight ahead leads on to the liquor store, the restrooms and
// the back stairwell (novaHall). The café on the right is the Amsterdam Coffee Shop (our name;
// just coffee). Measured on the painting: the far end of the hallway is about 1.8 m tall people
// 30 px high at y 121, and the left doors (about 2.1 m) 123 px high at y 185.
const novaLobby: Room = {
  id: 'novaLobby',
  name: 'Malmin Nova',
  background: 'nova-lobby',
  walk: { left: 2, right: 636, top: 150, bottom: 266 },
  // The shop windows' base runs off towards the hallway on the left; the café's front, then the glass
  // round the escalator well, on the right.
  bounds: (y) => [
    y < 168 ? 112 + (168 - y) * 2.8 : y < 182 ? 112 - (y - 168) * 7.9 : 2,
    y < 200 ? Math.min(636, 540 + (y - 150) * 1.7) : 636,
  ],
  perspective: { horizon: 95, scale: 1.17 },
  spawn: [320, 162],
  obstacles: [[494, 164, 12, 6]], // the pillar by the escalator
  hotspots: [
    {
      id: 'shops', name: 'empty shops', area: [112, 64, 140, 104], stand: [200, 190],
      look: 'Shops. Were shops. Dark glass, bare shelves, and a "coming soon" that went a long time ago.',
      use: 'Locked. Nothing in there anyway, except the dark.',
    },
    {
      id: 'stationSign', name: 'sign', area: [95, 0, 62, 28], stand: [140, 200],
      look: 'Ylä-Malmi, Övre Malm: up to the station. In two languages, so nobody gets lost going up one flight of stairs.',
    },
    {
      id: 'screen', name: 'advert screen', area: [306, 84, 24, 38], stand: [320, 156],
      look: 'A screen glowing red at the end of the hallway, selling something to nobody.',
      use: "It's not a touch screen. I checked. It's a red rectangle and it's winning.",
    },
    {
      id: 'pictograms', name: 'signs', area: [528, 24, 112, 32], stand: [520, 200],
      look: 'Toilets, parking, information. And then just colours, in case you need a colour.',
    },
    {
      id: 'camera', name: 'security camera', area: [502, 0, 16, 12], stand: [480, 200],
      look: 'A security camera. Somewhere a Securinator is watching me look at it.',
      use: 'I wave. Somewhere a Securinator does not wave back.',
    },
    {
      id: 'mats', name: 'doormats', area: [0, 186, 200, 84], stand: [120, 240],
      look: 'Doormats, soaked through. Everyone from the station wipes their feet here, and then on the rest of the floor.',
      use: 'I wipe my feet. Manners cost nothing. Nothing is what I can afford.',
    },
    {
      id: 'floor', name: 'footprints', area: [220, 205, 200, 65], stand: [320, 250],
      look: 'Wet footprints everywhere, in from the rain and out again. None of them stopped at the café.',
    },
    {
      id: 'cafe', name: 'Amsterdam Coffee Shop', area: [398, 56, 242, 92], stand: [470, 168],
      look: 'The Amsterdam Coffee Shop. Edison bulbs, plants, and a cinnamon bun the size of my head. Just coffee, despite the name. Everybody asks once.',
      use: "A latte is five euros. That's two thirds of the bus fare to Kallio. I can smell it for free.",
      useItem: {
        cash: "Coffee or the bus to Kallio. The bus wins. Frank's buying the beers, not the coffee.",
      },
    },
    {
      id: 'toStation', name: 'doors to the station', area: [0, 56, 96, 128], stand: [70, 200],
      exit: { to: 'tube', at: [318, 171] },
      look: 'Glass doors, and the stairs up to the station on the other side: the tube, and the trains.',
    },
    {
      id: 'hallway', name: 'hallway', area: [258, 74, 126, 70], stand: [320, 152],
      exit: { to: 'novaHallway', at: [300, 262] },
      look: 'The hallway into the back of Nova: the liquor store, the restrooms and the back stairwell.',
    },
    {
      id: 'escalator', name: 'escalator', area: [520, 120, 120, 92], stand: [530, 170],
      exit: { to: 'square', at: [258, 164] },
      look: 'The escalator down to the main doors, and out onto Ala-Malmintori.',
    },
  ],
};

// The hallway off Malmin Nova's lobby, painted from a photo: Average (our name for a clothes shop)
// on the left, then the doorway to the restrooms in the wooden wall; a discount shop's long green
// window on the right, an advert screen, and behind it the liquor store, Holi Market (our name), lit
// up and open. At the far end the hallway turns left, past the back stairwell door, which can't be
// seen from here: the view from that end, looking back this way, is novaHall. Measured on the painting: the advert screen (about 2 m) is
// 111 px high at y 213, and the Holi Market doorway (about 2.3 m) 70 px high at y 165.
const novaHallway: Room = {
  id: 'novaHallway',
  name: 'Malmin Nova',
  background: 'nova-hallway',
  walk: { left: 2, right: 636, top: 152, bottom: 266 },
  // Average's glass front, then the wooden wall with the restroom doorway, on the left; the
  // discount shop's window, then Holi Market's front, on the right.
  bounds: (y) => [
    y >= 232 ? 60 + (270 - y) * 1.53 : y >= 204 ? 118 + (232 - y) * 1.21 : 152 + (204 - y) * 0.9,
    y < 203 ? 430 - (203 - y) * 2.6 : Math.min(636, 430 + (y - 203) * 3.56),
  ],
  perspective: { horizon: 115, scale: 1.05 },
  spawn: [300, 262],
  obstacles: [[376, 205, 56, 9]], // the advert screen
  // The two security guards from the back hallway (novaHall), seen from here until the scuffle takes
  // them away: she's by Holi Market's door, watching it, and he's far off at the end, where the
  // hallway turns towards the stairwell door. Sized to the perspective (1.05 x (y - 115) high).
  props: [
    {
      key: 'nova-guard-f', x: 319.9, y: 112.3, baseline: 170, scale: 0.477,
      visible: guardsHere,
      obstacle: [328, 167, 20, 5],
      life: { kind: 'sip', sip: 'nova-guard-f-watch' },
    },
    { key: 'nova-guard-m', x: 213.7, y: 113.3, baseline: 149, scale: 0.235, visible: guardsHere },
  ],
  hotspots: [
    {
      id: 'average', name: 'Average', area: [0, 70, 118, 190], stand: [130, 250],
      look: 'Average. Clothes for people who want to look like everybody else. Closed for the night, and nobody misses it.',
      use: "Closed. And I'd look average in anything they sell. I already do.",
    },
    {
      id: 'averageSign', name: 'sign', area: [98, 18, 128, 48], stand: [150, 240],
      look: '"Average." At least they\'re honest.',
    },
    {
      id: 'wcSign', name: 'restroom sign', area: [172, 74, 18, 18], stand: [175, 200],
      look: 'Toilets, in there. Even I can follow that.',
    },
    {
      id: 'signs', name: 'signs', area: [208, 80, 80, 26], stand: [250, 170],
      look: "Arrows and pictograms. Up, down, left, right, and a wheelchair. Everything's somewhere else.",
    },
    {
      // The Fränk 16 ad, as in the back hallway (readFrankAd: it counts as seeing it).
      id: 'screen', name: 'advert screen', area: [378, 100, 52, 112], stand: [360, 225],
      look: () => readFrankAd(),
      use: () => readFrankAd("Not a touch screen. I'm getting a feeling about Nova's screens. "),
    },
    {
      id: 'discount', name: 'discount shop', area: [432, 40, 208, 205], stand: [440, 240],
      look: 'A discount shop. Biscuits, batteries, shampoo, everything with a yellow price tag. Closed now.',
      use: "Seven fifty would go a long way in there. But it's the bus to Kallio, and they're shut.",
    },
    {
      id: 'toilets', name: 'restrooms', area: [150, 88, 18, 100], stand: [170, 198],
      exit: { to: 'novaToilet', at: [140, 250] },
      look: 'The doorway to the restrooms.',
    },
    {
      // Up to its door, which is close up in the view from the far end (novaHall).
      id: 'holi', name: 'Holi Market', area: [328, 62, 92, 108], stand: [345, 172],
      exit: { to: 'novaHall', at: [140, 230], arrow: { at: [362, 182] } }, // clear of the guard's feet
      look: 'Holi Market, the liquor store. Open till nine, lit up like a church. Holy, holy, holy.',
    },
    {
      id: 'farEnd', name: 'end of the hallway', area: [205, 106, 120, 44], stand: [262, 156],
      exit: { to: 'novaHall', at: [330, 262] },
      look: 'The hallway turns left at the end: the back stairwell door is round there. Straight on, an escalator down.',
    },
    {
      id: 'toLobby', name: 'lobby', area: [160, 256, 300, 14], stand: [300, 266],
      exit: { to: 'novaLobby', at: [320, 162], arrow: { at: [300, 244] } }, // above the inventory tab
      look: 'Back to the lobby, behind me.',
    },
    {
      id: 'guardF', name: 'security guard', area: [326, 112, 24, 58], stand: [310, 186],
      visible: guardsHere,
      look: 'A security guard by Holi Market\'s door. SECURINATOR, it says on her jacket. She watches everyone who goes in like they owe her money.',
      act: guardGrumble,
      use: guardAfter,
    },
    {
      id: 'guardM', name: 'security guard', area: [220, 113, 16, 36], stand: [262, 156],
      visible: guardsHere,
      look: 'Another guard, right down at the end where the hallway turns. Arms folded. Guarding something round that corner.',
      use: "He's a long way off. I'd have to go down there.",
    },
  ],
};

const novaHall: Room = {
  id: 'novaHall',
  name: 'Malmin Nova',
  background: 'nova-back',
  walk: { left: 2, right: 636, top: 150, bottom: 266 },
  // Holi Market's front on the left; the estate agent's window, then the wall by the stairwell door,
  // on the right. Measured on the painting: the stairwell door (about 2.1 m) is 150 px high at
  // y 232, the bin far off (about 1 m) 27 px high at y 167.
  bounds: (y) => [Math.max(2, 48 + (232 - y) * 1.6), y < 172 ? 240 + (y - 150) * 3.9 : y < 228 ? 325 + (y - 172) * 3.45 : 636],
  perspective: { horizon: 119, scale: 1.14 },
  spawn: [250, 180],
  onEnter: scuffleAct,
  obstacles: [
    [112, 164, 32, 6], // the advert screen
    [260, 163, 16, 5], // the bin
  ],
  props: [
    // The man stands in front of the estate agent's window, keeping an eye on the stairwell door
    // beside it: he lets the player try it, then stops him, turned towards the door (the stop picture
    // faces right).
    {
      key: 'nova-guard-m', x: 423.5, y: 102.8, baseline: 236, scale: 0.876,
      visible: () => guardsHere() && scuffle < 3 && !stopping,
      obstacle: [458, 232, 44, 8],
      life: { kind: 'sip', sip: 'nova-guard-m-radio' },
    },
    {
      key: 'nova-guard-m-stop', x: 424.4, y: 102.8, baseline: 236, scale: 0.876,
      visible: () => guardsHere() && stopping,
      obstacle: [458, 232, 44, 8],
    },
    { key: 'nova-guard-m-runl', x: 441, y: 113.8, baseline: 236, scale: 0.876, visible: () => guardsHere() && scuffle === 3 },
    {
      key: 'nova-guard-f', x: 133.3, y: 109.7, baseline: 200, scale: 0.746,
      visible: () => guardsHere() && scuffle < 1,
      obstacle: [150, 197, 30, 6],
      life: { kind: 'sip', sip: 'nova-guard-f-watch' },
    },
    { key: 'nova-guard-f-runl', x: 142.4, y: 117.6, baseline: 212, scale: 0.746, visible: () => guardsHere() && scuffle === 1 },
    {
      key: 'nova-cloud', x: 51.6, y: 91.8, baseline: 222, scale: 0.775,
      visible: () => scuffle === 4 || scuffle === 5,
      life: { kind: 'loop', frames: ['nova-cloud2', 'nova-cloud3', 'nova-cloud4'], fps: 6, jitter: 1.5 },
    },
    // Under the cloud as it clears: the roadie hogtied on the floor, the guards over him.
    { key: 'nova-tie', x: 21.8, y: 94, baseline: 228, scale: 0.822, visible: () => scuffle === 5 || scuffle === 6 },
    {
      // Drawn in front of the player: it comes across the foreground.
      key: 'nova-carry', x: 16.1, y: 103, baseline: 270, scale: 0.85,
      visible: () => scuffle === 7,
      life: { kind: 'loop', frames: ['nova-carry2'], fps: 3, bob: 1.5 },
    },
  ],
  hotspots: [
    {
      id: 'liquor', name: 'Holi Market', area: [40, 40, 74, 190], stand: [130, 228],
      look: () =>
        flag('guardsGone')
          ? 'Holi Market. The cashier is sweeping up a broken bottle. Somebody else is buying the next one.'
          : 'Holi Market, the liquor store. Wine on the left, the hard stuff further in, and a cashier who has seen it all.',
      use: "I've got 7,50 and it's bus fare. Not tonight.",
    },
    // The Fränk 16 ad, on the poster and the screen. Looking or double-tapping both count as
    // having seen it (sawPoster), for the roadie's beer run.
    {
      id: 'poster', name: 'poster', area: [8, 72, 26, 100], stand: [110, 238],
      look: () => readFrankAd(),
      use: () => readFrankAd("It's behind glass. "),
    },
    {
      id: 'screen', name: 'advert screen', area: [112, 100, 32, 66], stand: [160, 180],
      look: () => readFrankAd(),
      use: () => readFrankAd("Not a touch screen. "),
    },
    {
      id: 'sign', name: 'sign', area: [135, 0, 350, 52], stand: [300, 200],
      look: 'Bottle return to the left. Trains, buses and taxis straight on, down at Ala-Malmintori. Everything with a pictogram.',
    },
    {
      id: 'bin', name: 'bin', area: [258, 138, 20, 30], stand: [270, 176],
      look: 'A bin. Receipts, a scratch card, a sandwich wrapper.',
      use: 'The scratch card is scratched. Nothing on it, obviously.',
    },
    {
      id: 'wood', name: 'wooden wall', area: [262, 78, 64, 90], stand: [300, 180],
      look: 'Wooden panels in a zigzag. Somebody was paid to design that.',
    },
    {
      id: 'agent', name: 'estate agent', area: [326, 52, 194, 178], stand: [420, 230],
      look: "An estate agent's window. Two-room flats in Malmi for more than I'll earn in ten years. And a little café table, so you can imagine yourself not affording one.",
      use: 'Closed. And even the café table is out of my price range.',
    },
    {
      id: 'exitSign', name: 'exit sign', area: [562, 48, 26, 22], stand: [560, 245],
      look: 'Emergency exit: the little green man running down the stairs. He gets to go up there. I don\'t.',
    },
    {
      id: 'toilet', name: 'restroom doorway', area: [240, 88, 20, 78], stand: [252, 170],
      exit: { to: 'novaToilet', at: [140, 250] },
      look: 'The doorway to the restrooms. Free, which says a lot.',
    },
    {
      // While the guard is there, the stairwell door is his: trying it, he stops the player.
      id: 'stairsGuarded', name: 'stairwell door', area: [538, 76, 92, 164], stand: [580, 248],
      visible: guardsHere,
      look: '"IV-konehuone. Air conditioning machine room. No entry." Big fans up there, then. A card reader beside the door, and a guard keeping an eye on it.',
      act: {
        when: guardsHere,
        steps: [
          {
            then: () => (stopping = true),
            face: -1 as const,
            by: 'nova-guard-m',
            line: "No entrance. There's nothing up there but the roof and the air-conditioning machinery room.",
          },
          {
            then: () => {
              stopping = false;
              setFlag('guardStopped');
            },
            face: 1 as const,
            line: 'The roof and the air conditioning. Big fans, then.',
          },
        ],
      },
    },
    {
      id: 'stairs', name: 'stairwell door', area: [538, 76, 92, 164], stand: [580, 248],
      visible: () => !guardsHere(),
      exit: { to: 'novaStairs', at: [200, 256], arrow: { dir: 330 } }, // into the door on the right wall
      look: 'The door up to the air conditioning machine room. Nobody minding it now, and somebody left it on the latch.',
    },
    {
      id: 'guardM', name: 'security guard', area: [440, 104, 84, 132], stand: [540, 246],
      visible: () => guardsHere() && scuffle < 3,
      look: 'SECURINATOR, it says on his chest. Arms folded, feet apart, by the estate agent\'s window, with one eye on the stairwell door.',
      act: { when: guardsHere, steps: [{ by: 'nova-guard-m', line: 'Evening. Keep it moving, please.' }] },
    },
    {
      id: 'guardF', name: 'security guard', area: [137, 110, 56, 90], stand: [200, 210],
      visible: () => guardsHere() && scuffle < 1,
      look: "SECURINATOR too. She watches the liquor store like it owes her money.",
      act: guardGrumble,
      use: guardAfter,
    },
    {
      id: 'toHallway', name: 'hallway', area: [146, 96, 92, 66], stand: [200, 160],
      exit: { to: 'novaHallway', at: [262, 158] },
      look: 'Back down the hallway, past the restrooms, to the lobby.',
    },
  ],
};

// The public restroom in Malmin Nova. Not painted from a photo: yellowish tiles, two sinks,
// soap dispensers and a hand dryer somebody has beaten up and taped over. Washing the
// cardigan (story.md, step 4): drag it onto a sink, and the player washes it and tries the
// dryer by himself. The door goes out to the hallway (novaHallway).
const washable = (): boolean => !flag('cardiganWet') && !flag('cardiganDry');
const washCardigan = {
  when: washable,
  item: 'cardigan',
  dragOnly: true,
  steps: [
    {
      line: 'Hot water, a few squirts of soap, and a good scrub. The water goes grey. Then brown. Then grey again.',
      then: () => setFlag('cardiganWet'),
    },
    { line: 'Clean. It smells of hand soap now instead of the tube. Soaking wet, though.' },
    { walk: [382, 212] as Point, face: 1 as const, line: 'The hand dryer. I hold it under. Nothing. I press the button. Nothing. I give it a thump.' },
    { line: "Dead. I need a fan. A big one. And there aren't too many public fans around." },
  ],
};
const sinkCardigan = (): string =>
  flag('cardiganDry') ? "It's clean and dry. Let's keep it that way." : "It's clean. It's just wet.";
const novaToilet: Room = {
  id: 'novaToilet',
  name: 'Restroom',
  background: 'nova-toilet',
  walk: { left: 80, right: 520, top: 210, bottom: 266 },
  // The left wall and the cubicles on the right close in towards the back.
  bounds: (y) => [167.5 - (y - 205) * 1.45 + 6, 440 + (y - 210) * 1.33 - 6],
  perspective: { horizon: 92, scale: 1.12 },
  spawn: [150, 250],

  hotspots: [
    {
      id: 'light', name: 'light', area: [250, 5, 148, 18], stand: [300, 230],
      look: 'A fluorescent tube that flickers just enough to give you a headache.',
      use: 'Out of reach. Thankfully, for the tube.',
    },
    {
      id: 'mirror1', name: 'mirror', area: [195, 58, 50, 72], stand: [215, 212],
      look: 'A spotty mirror. A spotty, tired me.',
      use: 'I fix my beanie. No difference.',
    },
    {
      id: 'mirror2', name: 'mirror', area: [270, 58, 50, 72], stand: [292, 212],
      look: "The other mirror's no kinder.",
      use: "I'd rather not look.",
    },
    {
      id: 'soap1', name: 'soap dispenser', area: [249, 104, 13, 26], stand: [215, 212],
      look: 'Pink soap. The kind that smells of bubblegum and hospitals.',
      use: 'A squirt of pink soap. My hands smell of bubblegum now.',
    },
    {
      id: 'soap2', name: 'soap dispenser', area: [323, 104, 12, 26], stand: [292, 212],
      look: 'The other dispenser. Also pink. Also nearly empty.',
      use: 'One squirt left in it. I leave it for the next person. I am a good person.',
    },
    {
      id: 'sink1', name: 'sink', area: [181, 140, 68, 26], stand: [215, 212],
      look: () => (washable() && has('cardigan') ? 'A sink. Hot water, cold water, and soap right there.' : 'A sink with a crack in it. Hot water, though.'),
      use: 'I wash my hands. Old habit from work.',
      useItem: { cardigan: sinkCardigan, cardiganTied: sinkCardigan },
      act: washCardigan,
    },
    {
      id: 'sink2', name: 'sink', area: [262, 140, 61, 26], stand: [292, 212],
      look: 'A sink. Somebody has left a ring of something round the plughole.',
      use: 'Cold water on the face. Better. Slightly.',
      useItem: { cardigan: sinkCardigan, cardiganTied: sinkCardigan },
      act: washCardigan,
    },
    {
      id: 'dryer', name: 'hand dryer', area: [356, 100, 50, 92], stand: [382, 212],
      look: 'A hand dryer, dented, cracked, and taped up in a big X. Somebody had a very bad day with it.',
      use: 'I press the button. Nothing. Not even a wheeze.',
      useItem: { cardigan: "It's dead. It doesn't even do hands." },
    },
    {
      id: 'bin', name: 'paper towel bin', area: [235, 175, 58, 45], stand: [264, 228],
      look: 'The paper towel bin, overflowing. And not one paper towel left in the dispenser. There is no dispenser.',
      use: "I'm not digging in there.",
    },
    {
      id: 'drain', name: 'floor drain', area: [318, 231, 30, 14], stand: [334, 250],
      look: 'A floor drain. Everything in this room ends up here, eventually.',
      use: 'No.',
    },
    {
      id: 'cubicles', name: 'cubicles', area: [440, 30, 200, 240], stand: [440, 240],
      look: 'Two cubicles. One shut, one open. The open one is the reason the other one is shut.',
      use: "I don't need to go that badly.",
    },
    {
      id: 'door', name: 'door', area: [80, 8, 65, 250], stand: [140, 250],
      exit: { to: 'novaHallway', at: [172, 200], arrow: { at: [172, 252], dir: 180 } }, // into the door on the left wall
      look: 'The way out, to the hallway.',
    },
  ],
};

// The top landing of the back stairwell in Malmin Nova, just below the roof. Not painted
// from a photo: white block walls, a grey concrete floor, the stairs going down on the left,
// an electrical cabinet hanging open above a tool box somebody left behind, and the door out to
// the roof. The zip ties, the wire cutters and the tape are separate pictures, so they can
// be taken one at a time. The stairs come down to the end of the hallway by the liquor store (novaHall).
const toolsLeft = (): string[] =>
  [['gotZipties', 'zip ties'], ['gotCutters', 'wire cutters'], ['gotTape', 'tape']].filter(([f]) => !flag(f)).map(([, n]) => n);
const take = (item: string, got: string, line: string) => (): string => {
  give(item);
  setFlag(got);
  return line;
};
const novaStairs: Room = {
  id: 'novaStairs',
  name: 'Top of the stairwell',
  background: 'nova-stairs',
  walk: { left: 70, right: 632, top: 210, bottom: 266 },
  // The stair opening and its railing on the left, and the right-hand wall closing in at the back.
  bounds: (y) => [y < 250 ? 306 : 65 + (270 - y) * 2.3 + 8, Math.min(632, 525 + (y - 206) * 2.13 - 8)],
  perspective: { horizon: 98, scale: 1.12 },
  spawn: [200, 258],
  props: [
    { key: 'nova-zipties', x: 345, y: 181, visible: () => !flag('gotZipties') },
    { key: 'nova-cutters', x: 355, y: 220, visible: () => !flag('gotCutters') },
    { key: 'nova-tape', x: 383, y: 195, visible: () => !flag('gotTape') },
  ],
  obstacles: [[350, 204, 62, 8]], // the tool box

  hotspots: [
    {
      id: 'light', name: 'light', area: [282, 5, 165, 30], stand: [360, 224],
      look: 'A caged fluorescent tube, humming to itself.',
      use: "It's on. That's all it does.",
    },
    {
      id: 'cabinet', name: 'electrical cabinet', area: [318, 74, 68, 68], stand: [352, 222],
      look: 'An electrical cabinet, hanging open. Fuses, switches and a nest of wires. Somebody was halfway through something and went for a coffee.',
      use: 'I know just enough about electricity to leave that alone.',
    },
    {
      id: 'cigs', name: 'cigarette ends', area: [108, 243, 52, 14], stand: [150, 260],
      look: 'Cigarette ends. Somebody comes up here for a smoke and a think. Mostly the smoke.',
      use: "I'm not that desperate. Yet.",
    },
    {
      id: 'puddle', name: 'puddle', area: [420, 252, 120, 16], stand: [470, 262],
      look: 'A puddle. Indoors. So the roof leaks.',
      use: 'My boots are wet enough already.',
    },
    {
      id: 'cable', name: 'coiled cable', area: [318, 205, 32, 22], stand: [336, 236],
      look: 'An extension cable, coiled up neatly. Plugged into nothing.',
      use: "Too heavy to carry around for no reason. I'll leave it.",
    },
    {
      id: 'toolbox', name: 'tool box', area: [350, 172, 62, 40], stand: [396, 232],
      look: () => {
        const left = toolsLeft();
        return left.length
          ? `A red tool box, lid open. Somebody left their kit up here: ${left.join(', ')}.`
          : "An empty red tool box. I left them the cable. I'm not greedy.";
      },
      use: () => {
        const left = toolsLeft();
        if (!left.length) return 'Nothing left in it but rust.';
        for (const [item, got] of [['zipties', 'gotZipties'], ['cutters', 'gotCutters'], ['tape', 'gotTape']]) {
          give(item);
          setFlag(got);
        }
        return "Nobody's coming back for these tonight. Zip ties, wire cutters, tape. You never know.";
      },
    },
    {
      id: 'zipties', name: 'zip ties', area: [345, 180, 30, 24], stand: [380, 222],
      visible: () => !flag('gotZipties'),
      look: 'A bundle of black zip ties in the tool box.',
      use: take('zipties', 'gotZipties', 'Zip ties. You can never have too many zip ties.'),
    },
    {
      id: 'cutters', name: 'wire cutters', area: [355, 220, 32, 16], stand: [396, 236],
      visible: () => !flag('gotCutters'),
      look: 'Wire cutters on the floor, red handles. Dropped, or put down in a hurry.',
      use: take('cutters', 'gotCutters', 'Wire cutters. Sharp. Mine now.'),
    },
    {
      id: 'tape', name: 'electrical tape', area: [399, 219, 26, 17], stand: [432, 238],
      visible: () => !flag('gotTape'),
      look: "A roll of electrical tape, and there's another one in the tool box.",
      use: take('tape', 'gotTape', 'Electrical tape. A roll and a half. It fixes everything, for a while.'),
    },
    {
      id: 'down', name: 'stairs down', area: [140, 196, 165, 52], stand: [200, 256],
      exit: { to: 'novaHall', at: [585, 252], arrow: { at: [252, 244], dir: 180 } }, // down the stairs, to the left
      look: 'The stairs back down, to the hallway by the liquor store.',
    },
    {
      id: 'toRoof', name: 'door to the roof', area: [420, 62, 80, 146], stand: [460, 214],
      exit: { to: 'roof', at: [100, 202] },
      look: "The door out to the roof. Rain on its little window. Somebody's taped the latch so it doesn't lock.",
    },
  ],
};

// Drying the cardigan on the roof (story.md, step 7): held up to a fan, it blows off across
// the roof. Tied on with zip ties, it goes round with the fan for five minutes. Two ways to tie
// it: zip ties through the fan's guard first, then the cardigan onto them; or zip ties through
// the cardigan's buttonholes in the inventory, then that onto the fan (bare or zip-tied). The
// zip ties stay in the inventory: it's a big bundle.
const FAN_SPIN: Record<number, number> = { 1: 0.6, 2: 0.55 };
const cardiganOnFan = (n: number): string => {
  if (flag('cardiganDry')) return "It's dry already. Any drier and it'd be toast.";
  if (!flag('cardiganWet')) return 'It would dry, but it would still stink. Wash first, then dry.';
  if (flag('cardiganBlown')) return 'Not again. It needs tying on properly, or the fan just throws it across the roof.';
  remove('cardigan');
  setFlag('cardiganBlown');
  setFlag(`cardiganOnRoof${n}`);
  return 'I hold it up to the fan and... whoosh. Off it goes.';
};
const zipTheFan = (n: number): string => {
  setFlag(`zipFan${n}`);
  return "A couple of zip ties through the guard's rings, loops ready. Plenty more where those came from.";
};
// The wet cardigan, tied on, goes round with the fan, and five minutes later it's dry. On the
// bare fan only the tied cardigan holds; on the zip-tied fan either does.
const dryOnFan = (n: number, stand: Point, items: string[]): Fade => {
  // Whether the fan had zip ties on it before this, for the line (`start` runs first and adds them).
  let zippedBefore = false;
  return {
    when: () => flag('cardiganWet') && !flag('cardiganDry'),
    item: items,
    dragOnly: true,
    start: () => {
      zippedBefore = flag(`zipFan${n}`);
      remove('cardigan');
      remove('cardiganTied');
      // Whichever way it was tied, the zip ties end up on the guard.
      setFlag(`zipFan${n}`);
      setFlag(`cardiganOnFan${n}`);
    },
    startLine: (item) =>
      item === 'cardiganTied'
        ? zippedBefore
          ? "Its zip ties through the ones on the guard, pulled tight. It isn't going anywhere. Well, round and round."
          : "The loops round the fan guard, pulled tight. It isn't going anywhere. Well, round and round."
        : "Zip ties through the buttonholes, pulled tight. It isn't going anywhere. Well, round and round.",
    wait: 3500,
    card: 'Five minutes later',
    then: () => {
      clearFlag(`cardiganOnFan${n}`);
      clearFlag('cardiganWet');
      setFlag('cardiganDry');
      give('cardigan');
    },
    at: stand,
    face: 1,
    line: 'Off the fan it comes. Warm, dry, and it smells of doughnuts instead of the tube.',
  };
};
// The player stands beside a fan, not in front of it, so the cardigan can be seen going round.
const zipTiesOnFan = (n: number, area: Rect, stand: Point): Hotspot => ({
  id: `zipFan${n}`, name: 'zip ties on the fan', area, stand,
  visible: () => flag(`zipFan${n}`),
  look: () =>
    flag('cardiganDry')
      ? 'The zip ties are still on the guard. The fan can keep them.'
      : 'Zip ties looped through the fan guard, ready to hold something.',
  use: 'Warm air through the zip ties. They hold. Now they need something to hold.',
  useItem: {
    zipties: 'There are zip ties on it already.',
    cardigan: () => (flag('cardiganDry') ? "It's dry already. Any drier and it'd be toast." : 'It would dry, but it would still stink. Wash first, then dry.'),
  },
  fade: dryOnFan(n, stand, ['cardigan', 'cardiganTied']),
});
const blownCardigan = (n: number, area: Rect, stand: Point): Hotspot => ({
  id: `cardigan${n}`, name: 'cardigan', area, stand,
  visible: () => flag(`cardiganOnRoof${n}`),
  look: 'The cardigan, in a heap on the roof, where the fan threw it.',
  use: () => {
    clearFlag(`cardiganOnRoof${n}`);
    give('cardigan');
    return 'Got it. Still clean. Mostly.';
  },
});

// The roof of Malmin Nova, at night in the rain. Not painted from a photo, only the general
// look of the real one: black roofing felt, white walls, and beyond the parapet the lower
// roof with its solar panels. Two big exhaust fans blow warm air out of a plant room, under
// an awning that keeps the rain off them: where the cardigan will dry. The fans' blades and
// ring guards are round pictures that spin.
const roof: Room = {
  id: 'roof',
  name: 'Roof of Malmin Nova',
  background: 'roof',
  walk: { left: 8, right: 632, top: 186, bottom: 266 },
  // Behind the stair housing on the left, and the parapet on the right, running towards us.
  bounds: (y) => [y < 199 ? 176 : 8, Math.min(632, 470 + (y - 190) / 0.375 - 10)],
  perspective: { horizon: 125, scale: 1.11 },
  spawn: [240, 230],
  obstacles: [[50, 182, 120, 13]], // the stair housing
  props: [
    { key: 'roof-fan1', x: 221.375, y: 89.625, spin: FAN_SPIN[1] },
    { key: 'roof-fan2', x: 344.25, y: 89.625, spin: FAN_SPIN[2] },
    // The cardigan zip-tied onto a fan, going round with it (the same speed, the same hub).
    { key: 'roof-cardigan-fan', x: 211.375, y: 79.625, spin: FAN_SPIN[1], visible: () => flag('cardiganOnFan1') },
    { key: 'roof-cardigan-fan', x: 334.25, y: 79.625, spin: FAN_SPIN[2], visible: () => flag('cardiganOnFan2') },
    // Blown off a fan that it wasn't tied to: it lands on the roof a couple of metres out.
    { key: 'roof-cardigan', x: 228, y: 220, flyFrom: [261.4, 129.6], visible: () => flag('cardiganOnRoof1') },
    { key: 'roof-cardigan', x: 395, y: 222, flyFrom: [384.3, 129.6], visible: () => flag('cardiganOnRoof2') },
  ],
  rain: {
    ground: [[0, 180, 640, 90]],
    drips: [{ x1: 186, x2: 462, y: 82, floor: 186 }],
  },

  hotspots: [
    {
      id: 'sky', name: 'sky', area: [0, 0, 640, 40], stand: [300, 230],
      look: 'Clouds lit orange from underneath by the whole of Helsinki. No stars. There never are.',
      use: "I'd need a much taller roof.",
    },
    {
      id: 'city', name: 'Malmi', area: [470, 80, 170, 60], stand: [440, 200],
      look: 'Malmi at night: blocks of flats, the railway, wet streets. From up here it almost looks nice.',
      use: "It's not going anywhere. Neither am I, apparently.",
    },
    {
      id: 'solar', name: 'solar panels', area: [520, 140, 120, 32], stand: [452, 204],
      look: 'Solar panels on the lower roof, collecting rain.',
      use: "They're down there, and I'm up here. Let's keep it that way.",
    },
    {
      id: 'parapet', name: 'parapet', area: [462, 172, 178, 76], stand: [470, 214],
      look: "The edge of the roof. A low wall and a long drop. I'll stay this side of it.",
      use: 'I lean over, look down, and lean back. Nope.',
    },
    {
      id: 'vents', name: 'vents', area: [155, 26, 60, 26], stand: [240, 196],
      look: 'Two mushroom vents on top of the plant room, rusting in the rain.',
      use: "Out of reach, and they don't do anything interesting anyway.",
    },
    {
      id: 'ac', name: 'air conditioner', area: [333, 12, 50, 28], stand: [380, 196],
      look: 'An air conditioner on a roof in Finland. Somebody here is an optimist.',
      use: 'Out of reach. And it would only make things colder.',
    },
    {
      id: 'awning', name: 'awning', area: [184, 60, 280, 30], stand: [330, 200],
      look: 'A tin awning over the fans. Somebody thought about the rain, once. Under it, the fans stay dry.',
      use: "It's up there, keeping the rain off the fans. Good awning.",
    },
    {
      id: 'fan1', name: 'exhaust fan', area: [221, 90, 80, 80], stand: [206, 198],
      look: "A huge exhaust fan, blowing the shopping centre's stale air out into the rain. It smells of doughnuts and floor polish.",
      use: 'I hold my hands up to it. Warm. Properly warm. First time all day.',
      useItem: { cardigan: () => cardiganOnFan(1), zipties: () => zipTheFan(1) },
      fade: dryOnFan(1, [206, 198], ['cardiganTied']),
    },
    {
      id: 'fan2', name: 'exhaust fan', area: [344, 90, 80, 80], stand: [330, 198],
      look: 'The other fan. Same warm air, same smell of doughnuts. Kept dry under the awning.',
      use: 'Warm air, straight in the face. I could stand here all night.',
      useItem: { cardigan: () => cardiganOnFan(2), zipties: () => zipTheFan(2) },
      fade: dryOnFan(2, [330, 198], ['cardiganTied']),
    },
    zipTiesOnFan(1, [221, 90, 80, 80], [206, 198]),
    zipTiesOnFan(2, [344, 90, 80, 80], [330, 198]),
    blownCardigan(1, [224, 216, 46, 24], [248, 246]),
    blownCardigan(2, [391, 218, 46, 24], [414, 248]),
    {
      id: 'door', name: 'door to the stairwell', area: [76, 102, 46, 92], stand: [100, 202],
      exit: { to: 'novaStairs', at: [460, 214] },
      look: 'The door back into the stairwell.',
    },
  ],
};

export const ROOMS: Record<string, Room> = {
  tube, stairs, asema, passage, toriAtrium, toriUp, malmintori, square, novaLobby, novaHallway, novaHall, novaToilet, novaStairs, roof, makalu, piritori, vaasankatu, bouncer, iltakoulu,
};
