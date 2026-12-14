import type Phaser from 'phaser';

/** What a hotspot says or does. A function can change the game state and return the line to say. */
export type Reaction = string | (() => string);

export type Rect = [x: number, y: number, w: number, h: number];
export type Point = [x: number, y: number];

export interface Hotspot {
  id: string;
  /** Shown in the sentence line and by the "?" hint button. */
  name: string;
  /** Clickable area on the 640x270 room. */
  area: Rect;
  /** Where the player walks to before acting. */
  stand: Point;
  /** Hide the hotspot until something has happened (e.g. an item appears). */
  visible?: () => boolean;
  /** Single tap: walk over and comment on it. */
  look?: Reaction;
  /** Double tap: walk over and do the obvious thing (pick up, open, talk, press...). */
  use?: Reaction;
  /** Double tap opens this conversation (an id in src/data/dialogues.ts) instead of `use`. */
  talk?: string;
  /** With `talk`: only talk while this returns true; otherwise double tap gives `use`. */
  talkWhen?: () => boolean;
  /** Dragging an inventory item onto this hotspot, keyed by item id. */
  useItem?: Record<string, Reaction>;
  /**
   * With `talk`: dragging one of these items onto them opens the conversation at this node
   * instead (keyed by item id), e.g. handing someone the thing they asked for.
   */
  itemTalk?: Record<string, string | (() => string)>;
  /** Tapping this hotspot walks the player out to another room. */
  exit?: Exit;
  /**
   * Double tap plays a full-screen scene instead of `use` while `when` is true,
   * e.g. the delivery run on the courier's phone. `key` is the Phaser scene key.
   * With `then`, the player doesn't come back here afterwards: the game cuts
   * straight to that room, with the player standing at `at` facing `face`.
   */
  cutscene?: { key: string; when: () => boolean; then?: { to: string; at: Point; face: -1 | 1 } };
  /** Double tap, or dragging `ride.key` onto it, gets on the bike and rides off (while `ride.when()`). */
  ride?: Ride;
  /** Double tap, or dragging `fade.item` onto it, does something off screen (while `fade.when()`). */
  fade?: Fade;
  /** Double tap, or dragging `act.item` onto it, plays a few steps in the room (while `act.when()`). */
  act?: Act;
}

/**
 * The player does a few things in a row by himself, e.g. washes the cardigan in the sink and
 * then tries the hand dryer: walking, saying things and waiting, one step after another.
 * Taps are ignored until it's over.
 */
export interface Act {
  when: () => boolean;
  item?: string;
  /** Only by dragging `item` onto it, not by a double tap. */
  dragOnly?: boolean;
  steps: Step[];
}

export interface Step {
  /** Walk here first. */
  walk?: Point;
  face?: -1 | 1;
  /** Runs at this step, e.g. sets a flag. */
  then?: () => void;
  /** Said at this step; the next step waits until it's been read. */
  line?: string;
  /** How long to wait before the next step, in ms (instead of the line's reading time). */
  wait?: number;
  /**
   * Who says the line, if not the player: a prop (by its picture's key), which it floats above,
   * or a point in the room, for someone out of sight.
   */
  by?: string | Point;
  /** Props that slide somewhere at this step (their pictures' top-left corners), all at once. */
  move?: Move[];
  /** Shakes the screen for this many ms, e.g. at a crash. */
  shake?: number;
  /** The player strikes this pose for the step: a picture the size of hero-phone.png, e.g. a shrug. */
  pose?: string;
  /** Walks straight here first, even off the floor and out of the picture. */
  offTo?: Point;
  /**
   * Then stands still and glides here over `ms`, like riding an escalator: no walking, and he
   * grows or shrinks with the room's perspective on the way, or, with `height`, to that height
   * (for a slope that isn't the room's floor, like the escalator itself). `ease` is a Phaser ease,
   * 'Quad.easeOut' by default: slowing down as he goes away; 'Quad.easeIn' speeds up coming closer.
   */
  glide?: { to: Point; ms: number; height?: number; ease?: string };
  /** Then fades out and on, like a hotspot's `fade`; the act ends here. */
  fade?: Fade;
  /** Then plays a full-screen scene and cuts to another room, like a hotspot's `cutscene`; the act ends here. */
  cutscene?: { key: string; then: { to: string; at: Point; face: -1 | 1 } };
}

/** A prop sliding to a new place, fading or growing, in a step of an `Act`. */
export interface Move {
  key: string;
  to?: Point;
  /** How see-through it ends up: 0 is gone. */
  alpha?: number;
  /** How big it ends up against its picture's size. It grows from its top-left corner. */
  scale?: number;
  ms: number;
}

/**
 * Something the player does off screen, like loading the courier into a shopping trolley:
 * the room fades to black, `then` runs, and the game fades back in, here or in another room,
 * with the player standing at `at` and saying `line`.
 */
export interface Fade {
  when: () => boolean;
  /** Dragging this item onto the hotspot also does it. */
  item?: string;
  /** Only by dragging `item` onto it, not by a double tap. */
  dragOnly?: boolean;
  /** Runs straight away, before the fade, e.g. something appears that the player watches for a moment. */
  start?: () => void;
  /** Said straight away, before the fade. */
  startLine?: string;
  /** How long to watch before the fade, in ms. */
  wait?: number;
  /** Shown on the black screen, e.g. "Five minutes later". */
  card?: string;
  then?: () => void;
  /** The room to fade back in to; this one if left out. */
  to?: string;
  at: Point;
  face?: -1 | 1;
  line?: string;
}

/** A way out of a room, and where the player stands in the next one. */
export interface Exit {
  to: string;
  at: Point;
  /**
   * The next room is a close-up of this part of this one, on the 640x270 room: on the way
   * out, the camera zooms in on it.
   */
  zoomIn?: Rect;
  /** This room is a close-up of this part of the next one: that one starts zoomed in on it and zooms out. */
  zoomOut?: Rect;
  /**
   * The faint shadow arrow on the floor that marks this way out; a tap anywhere on it takes the
   * exit. Placed and pointed from where the exit is, unless `at` (its middle, on the floor) or
   * `dir` (degrees on the floor: 0 right, 90 towards the viewer, 180 left, 270 away) say
   * otherwise. `size` scales it; `false` leaves it out.
   */
  arrow?: { at?: Point; dir?: number; size?: number } | false;
}

/**
 * Riding the courier's e-bike out of one room and into another. The player can't
 * steer: the bike follows `path` out of the room, and `arrive` into the next one.
 */
export interface Ride {
  when: () => boolean;
  /** Dragging this item onto the bike also sets off, e.g. its keys. */
  key?: string;
  /** Said while unlocking it. */
  line?: string;
  /** Runs on getting on, e.g. a flag that moves the parked bike to the other room. */
  then?: () => void;
  /** From the bike's spot through this room; the last point is off the edge. */
  path: Point[];
  /** The next room, and the way in there: from off the edge to where the bike stops (its `bike.at`). */
  to: string;
  arrive: Point[];
  /** Where the player stands after getting off, next to the bike. */
  getOff: Point;
  /** Said after getting off. */
  arrived?: string;
}

/** The courier's e-bike standing in a room, on its kickstand. */
export interface ParkedBike {
  /** On the floor, halfway between the wheels. */
  at: Point;
  /** 1: the front wheel is on the right; -1: on the left. */
  facing: -1 | 1;
  here: () => boolean;
}

export interface Room {
  id: string;
  name: string;
  /** The floor area the player can walk on: its top and bottom edge, and its widest left/right. */
  walk: { left: number; right: number; top: number; bottom: number };
  /**
   * Optional narrower floor, e.g. a corridor that shrinks towards the back.
   * Returns the walkable [minX, maxX] at a given y.
   */
  bounds?: (y: number) => [number, number];
  /**
   * Real perspective: the player's height in stage pixels is `scale * (y - horizon)`.
   * Without it, the player is drawn at a fixed size that grows a little towards the front.
   */
  perspective?: { horizon: number; scale: number };
  /** Where the player starts if they don't come through a door. */
  spawn: Point;
  /** Painted background: an image in public/assets/, drawn to fill the 640x270 room. */
  background?: string;
  /**
   * Placeholder art drawn with code every frame, or extra effects on top of a
   * painted background (flickering lights, rain).
   */
  draw?: (g: Phaser.GameObjects.Graphics, time: number) => void;
  /** People walking around the room on their own (src/scenes/walkers.ts). */
  walkers?: Walker[];
  /** Pictures on top of the background: things that can disappear, or that the player walks behind. */
  props?: Prop[];
  /** Floor areas the player walks around instead of through, e.g. the foot of a pillar. */
  obstacles?: Rect[];
  /** Said when the game starts in this room. */
  intro?: string;
  /** Plays when the player comes into the room, if `when` holds, e.g. something happening there. */
  onEnter?: Act;
  /** Outdoors: animated rain over the room, and splashes on its wet ground. */
  rain?: Rain;
  /** Where the courier's e-bike stands in this room, while it's here. */
  bike?: ParkedBike;
  hotspots: Hotspot[];
}

export interface Rain {
  /** Open, wet ground where raindrops and the player's steps splash. */
  ground: Rect[];
  /** Edges that drip, like an awning: drops fall from x1..x2 at height y down to the floor. */
  drips?: { x1: number; x2: number; y: number; floor: number }[];
}

export interface Prop {
  /** Image file in public/assets/ (without .png), painted at 2x like the backgrounds. */
  key: string;
  /** Top-left corner on the 640x270 room. */
  x: number;
  y: number;
  /**
   * Where the thing meets the floor. The player is hidden behind it while standing
   * further back than this. Leave it out for things that are always behind the player.
   */
  baseline?: number;
  visible?: () => boolean;
  /** Floor the player walks around while the picture is shown, like the room's `obstacles`. */
  obstacle?: Rect;
  /** Turns round its middle this many times a second, e.g. a fan: a square picture, centred on the hub. */
  spin?: number;
  /** When it appears while the player is in the room, it flies here from this point (its middle), tumbling. */
  flyFrom?: Point;
  /** Brings the picture to life by switching between more pictures of the same size (src/scenes/life.ts). */
  life?: Life;
  /** How big it starts out against its picture's size, from its top-left corner, e.g. far off before it walks up. */
  scale?: number;
}

/**
 * A walker's walk: a sprite sheet in public/assets/ (without .png), one row of frames facing
 * right with the feet on the bottom edge. A full-grown figure is 300 pixels tall in it, as in
 * hero.png. The frames play as far as the walker has walked, not as time passes, so the foot
 * on the ground stays where it is.
 */
export interface WalkCycle {
  sheet: string;
  frames: number;
  size: [width: number, height: number];
  /** How far one round of the frames carries them, in body heights. */
  stride: number;
  /** The frame they stand still in. */
  idle: number;
}

/**
 * A bike pushed along by a walker: a picture the size of the walker's frames, laid over them,
 * and its front wheel, which turns as it rolls.
 */
export interface PushedBike {
  picture: string;
  /** The wheel's picture, centred on its hub; `hub` is where that goes in the walker's frame. */
  wheel?: { picture: string; hub: Point; radius: number };
}

/** Ways a prop moves. The other pictures are image files in public/assets/ like the prop's own. */
/**
 * Someone walking around a room on their own: scenery with a line or two. Tapping them works
 * like a hotspot that goes where they go.
 */
export interface Walker {
  id: string;
  name: string;
  walk: WalkCycle;
  /** A bike they wheel along beside them, on the near side. */
  pushes?: PushedBike;
  /** The points they walk between, round and round. */
  route: Point[];
  /** Walk the route there and back instead of round in a loop. */
  back?: boolean;
  /**
   * Only ever walk the route from its first point to its last, which are off the room's edges,
   * then come round again from the first after a rest. For someone who must never turn round.
   */
  oneWay?: boolean;
  /** Walking speed against the player's. Default 0.4: a shuffle. */
  speed?: number;
  /** How wide their picture's tappable area is, in body heights. Default 0.4; wider with a bike. */
  width?: number;
  /** How long they sometimes stand still at a corner, in ms. */
  rest?: [min: number, max: number];
  look?: Reaction;
  use?: Reaction;
}

export type Life =
  /**
   * Follows the player with his eyes, turning his head like an owl. `turn` lists the head
   * pictures from looking left to looking right (the prop's own picture is one of them), and
   * `angles` which way each one looks: 0 is straight at the camera, -90 and 90 hard left and
   * right of the picture. `at` is where he is, on the floor.
   */
  | { kind: 'watch'; turn: string[]; angles: number[]; at: Point }
  /**
   * Smokes: now and then takes a drag (`drag`), then breathes out at `mouth`. `tip` is the cigarette's end in his hand.
   * `size` scales the smoke and the glow for someone further away or closer (1 suits a smoker about 45 px tall).
   */
  | { kind: 'smoke'; drag: string; tip: Point; mouth: Point; size?: number }
  /** Takes a sip (`sip`) now and then. */
  | { kind: 'sip'; sip: string }
  /** Can't keep still: bounces on his toes and keeps glancing over his shoulders. */
  | { kind: 'fidget'; glances: [left: string, right: string] }
  /**
   * Rocks back and forth holding his ankle, with `lean` going from leaning back to leaning forward,
   * and every now and then leans back on the wall (the prop's own picture) for a breather.
   */
  | { kind: 'rock'; lean: string[] }
  /**
   * Plays the prop's picture and `frames` round and round, `fps` a second, e.g. a fight cloud
   * or two guards carrying someone. With `jitter`, the picture also shakes by up to that many
   * pixels of the room; with `bob`, it bobs up by that many with each picture, like walking.
   */
  | { kind: 'loop'; frames: string[]; fps: number; jitter?: number; bob?: number };

/**
 * A conversation. The other person's lines are shown under their portrait;
 * the player picks what to say from a list on the right.
 */
export interface Dialogue {
  /** Name shown above their lines, e.g. "Courier". */
  name: string;
  /** Portrait image in public/assets/ (without .jpg), 800x400. */
  portrait: string;
  /** The node to start from. A function can pick a different one on later visits. */
  start: string | (() => string);
  nodes: Record<string, DialogueNode>;
}

export interface DialogueNode {
  /** What they say, one line after another. */
  say: string[];
  /** What the player can answer. If empty, the conversation ends after `say`. */
  choices: DialogueChoice[];
}

export interface DialogueChoice {
  /** What the player says. Also the choice's id for `once`, so keep it unique within the dialogue. */
  text: string;
  /** Node to go to next. Leave out to end the conversation. */
  next?: string;
  /** Hide this choice once it has been picked. */
  once?: boolean;
  /** Only offer this choice when this returns true. */
  show?: () => boolean;
  /** Runs when the choice is picked, e.g. to set a flag or give an item. */
  then?: () => void;
  /** What the player says back in the room once the conversation is over. */
  after?: string;
  /** A full-screen scene to play once the conversation is over, e.g. a minigame (its key). */
  scene?: string;
}

export interface Item {
  name: string;
  look: Reaction;
}

/** Two items put together in the inventory, by dropping one on the other (either way round). */
export interface Combine {
  items: [string, string];
  /** What happens: swap items, set flags. Returns what the player says. */
  use: () => string;
}
