import Phaser from 'phaser';
import { STAGE_W, STAGE_H, ROOM_H, RENDER_SCALE } from '../config';
import { ROOMS } from '../data/rooms';
import { ITEMS, COMBINE } from '../data/items';
import { state, save, resetState, hadSave } from '../state';
import type { Act, Exit, Fade, Hotspot, Point, Prop, Reaction, Rect, Ride, Room } from '../types';
import { COLORS, FONT } from '../ui';
import { asset } from '../assets';
import { Weather } from './weather';
import { bringToLife, lifePictures, type Tick } from './life';
import { Wanderer, loadWalker, walkersIn } from './walkers';
import type { TitleScene } from './TitleScene';

const DEFAULT_LOOK = ['Nothing special about it.', "It's exactly what it looks like."];
const DEFAULT_USE = ["I can't think of anything to do with that.", 'Nothing happens.', "I'd rather not."];
const HINT = 'Tap to walk or look  ·  double-tap to use  ·  drag items onto things';

const HERO_FIGURE_H = 300; // figure height inside a hero.png frame
const HERO_FOOT_PAD = 3; // empty pixels under the feet in each frame
const HERO_IDLE = 8;
// hero.png also walks towards the camera (frames 9-16, standing 17) and away from it (18-25, standing 26).
const HERO_VIEWS = {
  side: { walk: 'walk', idle: HERO_IDLE },
  front: { walk: 'walk-front', idle: 17 },
  back: { walk: 'walk-back', idle: 26 },
} as const;
type HeroView = keyof typeof HERO_VIEWS;
// Walking more up or down the screen than across it shows him from the front or the back. The
// margin keeps him from flipping between views on a diagonal.
const VIEW_SWITCH = 1.25;
const STRIDE = 1.15; // body heights walked per second
// The e-bike pictures (hero-ebike.png, 8 frames of pedalling, and ebike.png, parked) are
// 302x302 in the same units as hero.png, so they scale with the room like the hero does.
// Their bottom edge is just under the tyres, and they're centred between the wheels.
const BIKE_SIZE = 302;
const BIKE_FOOT = 300.9 / BIKE_SIZE;
const BIKE_LENGTH = 0.95; // the bike's length, in the hero's heights
const RIDE_STRIDE = 2.5; // body heights ridden per second, at full speed
const INV_SLOTS = 8;
const PANEL_H = 74; // the inventory drawer
const TAB = { w: 96, h: 18 }; // the "Inventory" tab at the bottom centre
const DOUBLE_TAP_MS = 320;
const HINT_MS = 3000;
/** A way out's shadow arrow on the floor: its middle, direction (radians, on the floor) and length. */
interface ExitArrow {
  h: Hotspot;
  g: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  a: number;
  len: number;
}
/** The arrows lie flat on the floor: seen from eye level, they're squashed to about half their height. */
const ARROW_SQUASH = 0.55;
/** The arrow's outline, `grow` times its size, laid on the floor. */
const arrowPoints = (a: ExitArrow, grow: number): Phaser.Math.Vector2[] => {
  const l = a.len * grow;
  const shaft = l * 0.16;
  const head = l * 0.42;
  const neck = l / 2 - l * 0.46;
  const shape: [number, number][] = [
    [-l / 2, -shaft], [neck, -shaft], [neck, -head], [l / 2, 0], [neck, head], [neck, shaft], [-l / 2, shaft],
  ];
  const [c, s] = [Math.cos(a.a), Math.sin(a.a)];
  return shape.map(([u, v]) => new Phaser.Math.Vector2(a.x + u * c - v * s, a.y + (u * s + v * c) * ARROW_SQUASH));
};
/** Whether a tap is on the arrow: anywhere in the box round it, and a few pixels more, for thumbs. */
const onArrow = (a: ExitArrow, x: number, y: number): boolean => {
  const dx = x - a.x;
  const dy = (y - a.y) / ARROW_SQUASH;
  const [c, s] = [Math.cos(a.a), Math.sin(a.a)];
  const u = dx * c + dy * s;
  const v = -dx * s + dy * c;
  return Math.abs(u) <= a.len * 0.5 + 6 && Math.abs(v) <= a.len * 0.42 + 6;
};

const HELP = { x: STAGE_W - 17, y: 17, r: 12 }; // the "?" button in the room's top-right corner

interface Pending {
  hotspot: Hotspot;
  action: 'look' | 'use' | 'item';
  item?: string;
  /** A single tap waits this long in case a second tap turns it into a double tap. */
  readyAt: number;
}

interface SceneData {
  spawn?: Point;
  /** Which way the player faces on arrival; by default, towards the middle of the room. */
  face?: -1 | 1;
  message?: string;
  fresh?: boolean;
  /** Arrived by a triple tap: fade in quickly too. */
  quick?: boolean;
  /** Arriving on the bike: ride in from `spawn` along `path`, then get off at `getOff`. */
  ride?: { path: Point[]; getOff: Point; arrived?: string };
  /** Straight from the intro (IntroScene): down from the roof, and the phone buzzes. */
  intro?: boolean;
  /** Out of a close-up of this part of the room: start zoomed in on it, then zoom out. */
  zoomOut?: Rect;
  /** After something done off screen (a hotspot's `fade`): fade in slowly, as if time has passed. */
  slow?: boolean;
}

/** Everything the rooms show. The intro queues it too, so it loads while the intro plays. */
export function queueGameAssets(load: Phaser.Loader.LoaderPlugin): void {
  load.spritesheet('hero', asset('hero.png'), { frameWidth: 166, frameHeight: 306 });
  load.spritesheet('hero-ebike', asset('hero-ebike.png'), { frameWidth: BIKE_SIZE, frameHeight: BIKE_SIZE });
  load.image('ebike', asset('ebike.png'));
  // Looking at his phone: one picture at twice hero.png's resolution, for the close-up.
  load.image('hero-phone', asset('hero-phone.png'));
  load.image('hero-shrug', asset('hero-shrug.png'));
  load.image('hero-face', asset('hero-face.jpg')); // the selfie in the Mol7 app (DeliveryScene)
  for (const r of Object.values(ROOMS)) {
    if (r.background) load.image(`bg-${r.background}`, asset(`${r.background}.jpg`));
    for (const p of r.props ?? []) {
      for (const key of [p.key, ...lifePictures(p.life)]) load.image(`prop-${key}`, asset(`${key}.png`));
    }
    for (const w of r.walkers ?? []) loadWalker(load, w, asset);
  }
}

/** Whether walking straight from a to b goes through the box (touching its edge counts). */
function crosses(a: Point, b: Point, box: Phaser.Geom.Rectangle): boolean {
  return Phaser.Geom.Intersects.LineToRectangle(new Phaser.Geom.Line(a[0], a[1], b[0], b[1]), box);
}

/** On the bike, on the way somewhere. Nothing else can happen until it gets there. */
interface Riding {
  /** Points still to ride through. */
  path: Point[];
  /** When it set off: the bike picks up speed. */
  since: number;
  /** Brake into the last point, instead of riding on out of the room at full speed. */
  stop: boolean;
  done: () => void;
}

export class RoomScene extends Phaser.Scene {
  private room!: Room;
  private bg!: Phaser.GameObjects.Graphics;
  private hero!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Ellipse;
  /** The player on the courier's e-bike, and the bike when it's parked here. */
  private rider!: Phaser.GameObjects.Sprite;
  private parked: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse } | null = null;
  private mounted = false;
  private riding: Riding | null = null;
  /** Unlocking or riding the bike: taps and drags are ignored. */
  private busy = false;
  /** Playing a hotspot's `act`: the player walks, but taps and drags are ignored. */
  private acting = false;
  private nextSpray = 0;
  private debugG: Phaser.GameObjects.Graphics | null = null;

  private pos = { x: 0, y: 0 };
  private target = { x: 0, y: 0 };
  /** Waypoints still to walk after `target`, e.g. around a pillar. */
  private route: Point[] = [];
  /** `shown`: whether it was shown last frame (undefined before the first one). */
  private props: { prop: Prop; img: Phaser.GameObjects.Image; shown?: boolean }[] = [];
  private wanderers: Wanderer[] = [];
  /** Props that move, run every frame. */
  private lives: Tick[] = [];
  private weather: Weather | null = null;
  private facing = 1;
  /** Seen from the side, or walking (or standing, after walking) towards the camera or away from it. */
  private view: HeroView = 'side';
  private moving = false;
  private pending: Pending | null = null;
  private leaving = false;

  private hovered: Hotspot | null = null;
  /** The last tapped hotspot, and how many quick taps in a row it has had. */
  private lastTap: { hotspot: Hotspot; at: number; count: number } | null = null;
  private dragItem: string | null = null;
  private ghost: Phaser.GameObjects.Text | null = null;
  private hintUntil = 0;
  /** The shadow arrows on the floor at the ways out (see `Exit.arrow`). */
  private exitArrows: ExitArrow[] = [];
  private hintG!: Phaser.GameObjects.Graphics;
  private hintLabels: Phaser.GameObjects.Text[] = [];

  private sentence!: Phaser.GameObjects.Text;
  private speech!: Phaser.GameObjects.Text;
  private speechUntil = 0;
  /** Who's talking, if not the player: a prop's key, or a point for someone out of sight. */
  private speaker: string | Point | null = null;
  private invObjects: Phaser.GameObjects.GameObject[] = [];
  private restartLabel!: Phaser.GameObjects.Text;
  private panel!: Phaser.GameObjects.Container;
  private tab!: Phaser.GameObjects.Rectangle;
  private tabLabel!: Phaser.GameObjects.Text;
  private invOpen = false;
  private static tappedOnce = false; // hide the controls hint after the first tap
  private helpUi: Phaser.GameObjects.GameObject[] = [];
  /** The hero with his phone out, in place of the usual picture (the intro). */
  private pose: Phaser.GameObjects.Image | null = null;
  private buzzing = false;

  private initData: SceneData = {};

  constructor() {
    super('room');
  }

  init(data: SceneData): void {
    this.initData = data ?? {};
    this.pending = null;
    this.leaving = false;
    this.hovered = null;
    this.lastTap = null;
    this.dragItem = null;
    this.ghost = null;
    this.hintUntil = 0;
    this.hintLabels = [];
    this.invObjects = [];
    this.invOpen = false;
    this.parked = null;
    this.mounted = false;
    this.riding = null;
    this.busy = false;
    this.acting = false;
    this.nextSpray = 0;
    this.pose = null;
    this.buzzing = false;
  }

  preload(): void {
    queueGameAssets(this.load); // skips whatever the intro already loaded
  }

  create(): void {
    this.room = ROOMS[state.room] ?? ROOMS.tube;

    // Draw everything on a 640x270 stage; the 2x camera keeps it sharp.
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    cam.setBackgroundColor('#000000');

    if (this.room.background) {
      this.add.image(0, 0, `bg-${this.room.background}`).setOrigin(0).setDisplaySize(STAGE_W, ROOM_H).setDepth(0);
    }
    this.bg = this.add.graphics().setDepth(1);
    this.props = (this.room.props ?? []).map((prop) => {
      const img = this.add
        .image(prop.x, prop.y, `prop-${prop.key}`)
        .setOrigin(0)
        .setScale((prop.scale ?? 1) / RENDER_SCALE)
        .setDepth(prop.baseline !== undefined ? 10 + prop.baseline / 1000 : 2);
      // A spinning picture turns round its middle.
      if (prop.spin) img.setOrigin(0.5).setPosition(prop.x + img.displayWidth / 2, prop.y + img.displayHeight / 2);
      return { prop, img };
    });

    for (const [key, start] of [['walk', 0], ['walk-front', 9], ['walk-back', 18]] as const) {
      if (this.anims.exists(key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('hero', { start, end: start + 7 }), frameRate: 10, repeat: -1 });
    }
    if (!this.anims.exists('pedal')) {
      this.anims.create({
        key: 'pedal',
        frames: this.anims.generateFrameNumbers('hero-ebike', { start: 0, end: 7 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    const bike = this.room.bike;
    if (bike) {
      const [bx, by] = bike.at;
      const h = this.heightAt(by);
      this.parked = {
        img: this.add
          .image(bx, by, 'ebike')
          .setOrigin(0.5, BIKE_FOOT)
          .setScale(h / HERO_FIGURE_H)
          .setFlipX(bike.facing < 0)
          .setDepth(10 + by / 1000),
        shadow: this.add.ellipse(bx, by, h * BIKE_LENGTH, h * 0.06, 0x000000, 0.3).setDepth(10 + by / 1000 - 0.0001),
      };
    }
    this.shadow = this.add.ellipse(0, 0, 10, 3, 0x000000, 0.35);
    this.hero = this.add.sprite(0, 0, 'hero', HERO_IDLE).setOrigin(0.5, 1 - HERO_FOOT_PAD / 306);
    this.rider = this.add.sprite(0, 0, 'hero-ebike', 0).setOrigin(0.5, BIKE_FOOT).setVisible(false);
    if (new URLSearchParams(location.search).has('debug')) this.debugG = this.add.graphics().setDepth(50);

    const [sx, sy] = this.initData.spawn ?? this.room.spawn;
    this.pos = { x: sx, y: sy };
    this.target = { x: sx, y: sy };
    this.route = [];
    this.facing = this.initData.face ?? (sx > STAGE_W / 2 ? -1 : 1);
    this.view = 'side';

    this.lives = this.props.flatMap(({ prop, img }) => bringToLife(this, img, prop) ?? []);
    this.weather = this.room.rain ? new Weather(this, this.room.rain, this.room.perspective) : null;
    this.wanderers = walkersIn(this.room, Object.values(ROOMS)).map(
      (w) => new Wanderer(this, w, (y) => this.heightAt(y), this.weather, (x, y) => this.canStand(x, y)),
    );
    // Every other frame of the walk, a boot comes down: splash, out in the rain.
    this.hero.on(
      Phaser.Animations.Events.ANIMATION_UPDATE,
      (_a: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
        if (!this.weather || Number(frame.textureFrame) % 2 !== 0) return;
        const h = this.heroHeight();
        this.weather.step(this.pos.x + this.facing * h * 0.14, this.pos.y, h, this.facing, this.hero.depth);
      },
    );

    this.buildExitArrows();
    this.buildPanel();
    this.buildHelpButton();
    this.speech = this.text(0, 0, '', 15, COLORS.speech)
      .setOrigin(0.5, 1)
      .setAlign('center')
      .setWordWrapWidth(300)
      .setStroke('#000000', 4)
      .setDepth(100);

    this.input.dragDistanceThreshold = 6;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onRoomTap(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.hovered = this.busy || this.acting || this.overUi(p) ? null : this.hit(p.worldX, p.worldY);
      this.updateSentence();
    });
    this.input.keyboard?.on('keydown-I', () => this.setInventory(!this.invOpen));
    this.input.keyboard?.on('keydown-SPACE', () => this.showHints());
    this.input.on('gameout', () => {
      this.hovered = null;
      this.updateSentence();
    });

    cam.fadeIn(this.initData.intro || this.initData.slow ? 600 : this.initData.quick ? 120 : 250, 0, 0, 0);
    const zoomOut = this.initData.zoomOut;
    if (zoomOut) {
      // Back out of a close-up: from that part of the room out to the whole of it.
      this.busy = true;
      this.ui.forEach((o) => o.setAlpha(0));
      this.moveCamera(zoomOut, undefined, 800, 'Sine.InOut', () => {
        this.busy = false;
        this.tweens.add({ targets: this.ui, alpha: 1, duration: 300 });
      });
    }

    const ride = this.initData.ride;
    if (ride) {
      // Riding in from the edge of the room.
      this.busy = true;
      this.mount([sx, sy], ride.path[0][0] < sx ? -1 : 1);
      this.riding = { path: [...ride.path], since: this.time.now, stop: true, done: () => this.getOff(ride.getOff, ride.arrived) };
    }

    const happening = this.room.onEnter;
    if (happening?.when() && !this.initData.intro) this.time.delayedCall(700, () => this.play(happening));
    if (this.initData.intro) this.playIntro();
    else if (this.initData.message) this.say(this.initData.message);
    else if (this.room.intro && (this.initData.fresh || (!hadSave && !this.initData.spawn))) {
      this.say(this.room.intro);
    }
  }

  // ---------------------------------------------------------------- input

  private onRoomTap(p: Phaser.Input.Pointer): void {
    if (this.leaving || this.busy || this.acting || this.overUi(p)) return;
    RoomScene.tappedOnce = true;
    if (this.invOpen) this.setInventory(false);
    const h = this.hit(p.worldX, p.worldY);
    const now = this.time.now;
    this.hovered = h;
    if (!h) {
      this.pending = null;
      this.lastTap = null;
      this.walkTo(p.worldX, p.worldY);
    } else {
      const quick = this.lastTap?.hotspot === h && now - this.lastTap.at < DOUBLE_TAP_MS;
      const count = quick ? this.lastTap!.count + 1 : 1;
      this.lastTap = { hotspot: h, at: now, count };
      if (h.exit && count >= 3) {
        // Triple tap on a way out: skip the walk and cut straight to the next room.
        this.pending = null;
        this.goToRoom(h.exit.to, h.exit.at, true);
        return;
      }
      if (h.exit) {
        // A single tap on a way out walks there and leaves: it's just walking somewhere.
        this.pending = { hotspot: h, action: 'use', readyAt: 0 };
      } else {
        this.pending =
          count >= 2
            ? { hotspot: h, action: 'use', readyAt: 0 }
            : { hotspot: h, action: 'look', readyAt: now + DOUBLE_TAP_MS };
      }
      this.walkTo(h.stand[0], h.stand[1]);
    }
    this.updateSentence();
  }

  /** Is the pointer on a button, the inventory tab or the open drawer? */
  private overUi(p: Phaser.Input.Pointer): boolean {
    return this.input.hitTestPointer(p).length > 0;
  }

  private hit(x: number, y: number): Hotspot | null {
    // People walking about are in front of the room's things; the nearest one first.
    const people = this.wanderers.map((w) => w.hotspot).sort((a, b) => b.stand[1] - a.stand[1]);
    for (const h of people) {
      const [hx, hy, hw, hh] = h.area;
      if (x >= hx && x <= hx + hw && y >= hy && y <= hy + hh) return h;
    }
    // The arrows at the ways out are on top of everything else in the room.
    for (const a of this.exitArrows) {
      if (a.g.visible && onArrow(a, x, y)) return a.h;
    }
    // Later hotspots sit on top of earlier ones.
    for (let i = this.room.hotspots.length - 1; i >= 0; i--) {
      const h = this.room.hotspots[i];
      if (h.visible && !h.visible()) continue;
      const [hx, hy, hw, hh] = h.area;
      if (x >= hx && x <= hx + hw && y >= hy && y <= hy + hh) return h;
    }
    return null;
  }

  private walkTo(x: number, y: number): void {
    const w = this.room.walk;
    const ty = Phaser.Math.Clamp(y, w.top, w.bottom);
    let [lo, hi] = [w.left, w.right];
    if (this.room.bounds) {
      const [bl, br] = this.room.bounds(ty);
      lo = Math.max(lo, bl);
      hi = Math.min(hi, br);
    }
    const goal: Point = [Phaser.Math.Clamp(x, lo, hi), ty];
    this.route = this.routeAround(goal);
    const [fx, fy] = this.route.shift()!;
    this.target = { x: fx, y: fy };
  }

  /**
   * Walks around obstacles by the shortest way past their corners that stays on the
   * floor, usually round the front. Several obstacles in a row are handled one after
   * another, nearest first.
   */
  private routeAround(goal: Point): Point[] {
    // A goal inside an obstacle moves to just in front of it.
    for (const o of this.obstacles()) {
      const b = this.obstacleBox(o);
      if (Phaser.Geom.Rectangle.Contains(b, goal[0], goal[1])) goal = [goal[0], b.bottom + 1];
    }
    return this.planPath([this.pos.x, this.pos.y], goal, 0);
  }

  /** On the walkable floor, and not inside an obstacle (with a little room to spare). */
  private canStand(x: number, y: number): boolean {
    const w = this.room.walk;
    if (y < w.top || y > w.bottom || x < w.left || x > w.right) return false;
    if (this.room.bounds) {
      const [lo, hi] = this.room.bounds(y);
      if (x < lo || x > hi) return false;
    }
    return !this.obstacles().some(([ox, oy, ow, oh]) => x > ox - 4 && x < ox + ow + 4 && y > oy - 2 && y < oy + oh + 2);
  }

  /** The room's obstacles, the shown props' ones, and the bike while it's parked here: walk round the front of it. */
  private obstacles(): Rect[] {
    const fixed = [
      ...(this.room.obstacles ?? []),
      ...(this.room.props ?? []).filter((p) => p.obstacle && (!p.visible || p.visible())).map((p) => p.obstacle!),
    ];
    const bike = this.room.bike;
    if (!bike || !bike.here() || this.mounted) return fixed;
    const [bx, by] = bike.at;
    const len = this.heightAt(by) * BIKE_LENGTH;
    return [...fixed, [bx - len / 2, by - 3, len, 5]];
  }

  /** An obstacle with a little margin around it. */
  private obstacleBox([ox, oy, ow, oh]: Rect): Phaser.Geom.Rectangle {
    const m = 5;
    return new Phaser.Geom.Rectangle(ox - m, oy - m, ow + 2 * m, oh + 2 * m);
  }

  private planPath(from: Point, goal: Point, depth: number): Point[] {
    if (depth > 6) return [goal];
    // The first obstacle in the way: the nearest one the straight line crosses.
    let hit: Phaser.Geom.Rectangle | null = null;
    let best = Infinity;
    for (const o of this.obstacles()) {
      const b = this.obstacleBox(o);
      if (Phaser.Geom.Rectangle.Contains(b, from[0], from[1])) continue;
      if (!crosses(from, goal, b)) continue;
      const d = Phaser.Math.Distance.Between(from[0], from[1], b.centerX, b.centerY);
      if (d < best) [best, hit] = [d, b];
    }
    if (!hit) return [goal];
    const way = this.detour(from, goal, hit);
    // Each leg of the detour may cross another obstacle in turn.
    const out: Point[] = [];
    let a = from;
    for (const p of [...way, goal]) {
      out.push(...this.planPath(a, p, depth + 1));
      a = p;
    }
    return out;
  }

  /**
   * The shortest way past an obstacle by its corners: round the front, round the back,
   * or up one side to a spot behind it, like the gap between a trolley and the wall.
   * Corners off the floor don't count.
   */
  private detour(from: Point, goal: Point, b: Phaser.Geom.Rectangle): Point[] {
    const FL: Point = [b.left - 1, b.bottom + 1];
    const FR: Point = [b.right + 1, b.bottom + 1];
    const BL: Point = [b.left - 1, b.top - 1];
    const BR: Point = [b.right + 1, b.top - 1];
    const ways: Point[][] = [
      [FL], [FR], [BL], [BR],
      [FL, FR], [FR, FL], [BL, BR], [BR, BL],
      [FL, BL], [BL, FL], [FR, BR], [BR, FR],
    ];
    let shortest: Point[] | null = null;
    let shortestLength = Infinity;
    for (const way of ways) {
      if (!way.every(([x, y]) => this.canStand(x, y))) continue;
      const points = [from, ...way, goal];
      let length = 0;
      let clear = true;
      for (let i = 1; i < points.length && clear; i++) {
        clear = !crosses(points[i - 1], points[i], b);
        length += Phaser.Math.Distance.Between(...points[i - 1], ...points[i]);
      }
      if (clear && length < shortestLength) [shortest, shortestLength] = [way, length];
    }
    if (shortest) return shortest;
    // No corner to use on the floor: round the front anyway, as obstacles stand on the floor.
    const L: Point = [b.left, b.bottom + 1];
    const R: Point = [b.right, b.bottom + 1];
    if (from[0] < b.left && goal[0] > b.right) return [L, R];
    if (from[0] > b.right && goal[0] < b.left) return [R, L];
    return [goal[0] < b.centerX ? L : R];
  }

  // ---------------------------------------------------------------- actions

  private perform({ hotspot: h, action, item }: Pending): void {
    this.facing = h.area[0] + h.area[2] / 2 >= this.pos.x ? 1 : -1;
    // Turned to the thing, side on; out through a door he keeps walking the way he was.
    if (!h.exit) this.view = 'side';
    let reaction: Reaction | undefined;

    if (h.ride?.when() && (action === 'use' || (action === 'item' && item === h.ride.key))) {
      this.setOff(h.ride);
      return;
    }

    if (h.act?.when() && ((action === 'use' && !h.act.dragOnly) || (action === 'item' && item === h.act.item))) {
      this.play(h.act);
      return;
    }

    const fadeItems = [h.fade?.item ?? []].flat();
    if (h.fade?.when() && ((action === 'use' && !h.fade.dragOnly) || (action === 'item' && !!item && fadeItems.includes(item)))) {
      this.fadeTo(h.fade, action === 'item' ? item : undefined);
      return;
    }

    if (action === 'item' && item && h.talk && h.itemTalk?.[item] && (!h.talkWhen || h.talkWhen())) {
      const node = h.itemTalk[item];
      this.openOverlay('dialogue', { id: h.talk, node: typeof node === 'function' ? node() : node });
      return;
    }

    if (action === 'item' && item) {
      reaction = h.useItem?.[item] ?? `I don't think the ${ITEMS[item].name} works on the ${h.name}.`;
    } else if (h.exit) {
      this.goToRoom(h.exit.to, h.exit.at, false, undefined, h.exit);
      return;
    } else if (action === 'look') {
      reaction = h.look ?? Phaser.Utils.Array.GetRandom(DEFAULT_LOOK);
    } else if (h.cutscene?.when()) {
      this.openOverlay(h.cutscene.key, {}, h.cutscene.then);
      return;
    } else if (h.talk && (!h.talkWhen || h.talkWhen())) {
      this.openOverlay('dialogue', { id: h.talk });
      return;
    } else {
      reaction = h.use ?? Phaser.Utils.Array.GetRandom(DEFAULT_USE);
    }

    const before = state.inventory.length;
    const line = typeof reaction === 'function' ? reaction() : reaction;
    if (state.inventory.length > before && !this.invOpen) this.flashTab();
    save();
    this.refreshPanel();
    this.updateSentence();
    this.say(line);
  }

  /**
   * Pause the room and open a full-screen scene on top of it: the conversation
   * screen, or a cutscene. When it closes, the room carries on, and the player
   * says the line the scene left, if any. With `then`, the game cuts straight to
   * another room instead, and the player says the line there.
   */
  private openOverlay(key: string, data: object = {}, then?: { to: string; at: Point; face: -1 | 1 }): void {
    this.speechUntil = 0;
    this.hideHints();
    this.setInventory(false);
    const had = [...state.inventory];
    this.scene.pause();
    this.scene.launch(key, data);
    this.scene.get(key).events.once('overlay-closed', (line?: string, next?: string) => {
      if (then) {
        // The scene has faded to black; this room never comes back, the next one fades in.
        state.room = then.to;
        save();
        this.scene.restart({ spawn: then.at, face: then.face, message: line } satisfies SceneData);
        return;
      }
      this.scene.resume();
      this.refreshPanel();
      if (state.inventory.some((i) => !had.includes(i))) this.flashTab();
      this.updateSentence();
      // The room's clock stood still while it was paused; wait one tick so the
      // line's timer counts from now rather than from when the overlay opened.
      if (next) this.time.delayedCall(30, () => this.openOverlay(next));
      else if (line) this.time.delayedCall(30, () => this.say(line));
    });
  }

  /** A few steps in a row: walk, do, say, wait (see `Act`). Taps are ignored meanwhile. */
  private play(act: Act): void {
    this.acting = true;
    this.hideHints();
    this.setInventory(false);
    const steps = [...act.steps];
    const next = (): void => {
      const step = steps.shift();
      if (this.pose) {
        this.pose.destroy();
        this.pose = null;
      }
      if (!step) {
        this.acting = false;
        save();
        this.updateSentence();
        return;
      }
      if (step.walk) this.walkTo(step.walk[0], step.walk[1]);
      if (step.offTo) {
        this.route = [];
        this.target = { x: step.offTo[0], y: step.offTo[1] };
      }
      const arrived = (): void => {
        if (this.route.length || Math.hypot(this.target.x - this.pos.x, this.target.y - this.pos.y) > 1) {
          this.time.delayedCall(80, arrived);
          return;
        }
        if (step.face) {
          this.facing = step.face;
          this.view = 'side';
        }
        const before = state.inventory.length;
        step.then?.();
        if (state.inventory.length !== before) this.refreshPanel();
        save();
        if (step.pose) {
          this.pose = this.add.image(0, 0, step.pose).setOrigin(0.5, 1 - (HERO_FOOT_PAD * 2) / 612);
          this.drawPlayer();
        }
        if (step.fade) {
          this.acting = false;
          this.fadeTo(step.fade);
          return;
        }
        if (step.cutscene) {
          this.acting = false;
          this.leaving = true;
          this.openOverlay(step.cutscene.key, {}, step.cutscene.then);
          return;
        }
        if (step.line) this.say(step.line, step.by);
        if (step.shake) this.cameras.main.shake(step.shake, 0.006);
        for (const m of step.move ?? []) {
          const img = this.props.find((p) => p.prop.key === m.key)?.img;
          if (!img) continue;
          const to: Record<string, number> = {};
          if (m.to) [to.x, to.y] = m.to;
          if (m.alpha !== undefined) to.alpha = m.alpha;
          if (m.scale !== undefined) to.scale = m.scale / RENDER_SCALE;
          this.tweens.add({ targets: img, ...to, duration: m.ms });
        }
        const moving = Math.max(0, ...(step.move ?? []).map((m) => m.ms));
        const wait = step.wait ?? Math.max(moving, step.line ? 1800 + step.line.length * 55 : 0);
        this.time.delayedCall(wait, next);
      };
      arrived();
    };
    next();
  }

  /** Fade to black, do something off screen, and fade back in (see `Fade`). */
  private fadeTo(f: Fade, item?: string): void {
    this.leaving = true;
    this.hideHints();
    this.setInventory(false);
    this.speechUntil = 0;
    f.start?.(item);
    this.refreshPanel();
    this.updateSentence();
    const startLine = typeof f.startLine === 'function' ? f.startLine(item) : f.startLine;
    if (startLine) this.say(startLine);
    const done = () => {
      f.then?.();
      state.room = f.to ?? this.room.id;
      save();
      this.scene.restart({ spawn: f.at, face: f.face, message: f.line, slow: true } satisfies SceneData);
    };
    this.time.delayedCall(f.wait ?? 0, () => {
      if (!f.card) {
        const cam = this.cameras.main;
        cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, done);
        cam.fadeOut(500, 0, 0, 0);
        return;
      }
      // To black, with a card on it ("Five minutes later"), then on.
      this.speechUntil = 0;
      const black = this.add.rectangle(0, 0, STAGE_W, STAGE_H, 0x000000).setOrigin(0).setDepth(2000).setAlpha(0);
      const card = this.text(STAGE_W / 2, STAGE_H / 2, f.card, 16, COLORS.speech).setOrigin(0.5).setDepth(2001).setAlpha(0);
      this.tweens.chain({
        tweens: [
          { targets: black, alpha: 1, duration: 600 },
          { targets: card, alpha: 1, duration: 400 },
          { targets: card, alpha: 1, duration: 1400 },
          { targets: card, alpha: 0, duration: 400 },
        ],
        onComplete: done,
      });
    });
  }

  /** A prop that has just appeared flies to its place from `flyFrom`, tumbling (e.g. blown off a fan). */
  private flyIn({ prop, img }: { prop: Prop; img: Phaser.GameObjects.Image }): void {
    const [fx, fy] = prop.flyFrom!;
    const w = img.width / RENDER_SCALE;
    const h = img.height / RENDER_SCALE;
    img.setOrigin(0.5).setPosition(fx, fy).setAngle(0).setScale(1.6 / RENDER_SCALE);
    const t = { u: 0 };
    this.tweens.add({
      targets: t,
      u: 1,
      duration: 700,
      ease: 'Quad.In',
      onUpdate: () => {
        const u = t.u;
        img.setPosition(fx + (prop.x + w / 2 - fx) * u, fy + (prop.y + h / 2 - fy) * u - Math.sin(u * Math.PI) * 18);
        img.setAngle(u * 400).setScale((1.6 - 0.6 * u) / RENDER_SCALE);
      },
      onComplete: () => img.setOrigin(0).setPosition(prop.x, prop.y).setAngle(0).setScale(1 / RENDER_SCALE),
    });
  }

  private goToRoom(to: string, at: Point, quick = false, ride?: SceneData['ride'], zoom?: Pick<Exit, 'zoomIn' | 'zoomOut'>): void {
    this.leaving = true;
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      state.room = to;
      save();
      this.scene.restart({ spawn: at, quick, ride, zoomOut: quick ? undefined : zoom?.zoomOut } satisfies SceneData);
    });
    if (zoom?.zoomIn && !quick) {
      // Into a close-up of part of this room: the camera goes in on it, and fades on the way.
      this.speechUntil = 0;
      this.hideHints();
      this.setInventory(false);
      this.tweens.add({ targets: this.ui, alpha: 0, duration: 200 });
      this.moveCamera(undefined, zoom.zoomIn, 750, 'Sine.In');
      this.time.delayedCall(500, () => cam.fadeOut(250, 0, 0, 0));
    } else {
      cam.fadeOut(quick ? 100 : 250, 0, 0, 0);
    }
  }

  /** The panel, the sentence line and the "?" button: hidden while the camera is in close. */
  private get ui(): Phaser.GameObjects.Components.Alpha[] {
    return [this.panel, this.sentence, ...this.helpUi] as unknown as Phaser.GameObjects.Components.Alpha[];
  }

  /** The camera's zoom and centre to fill the screen with `r`, a part of the room; the whole room if left out. */
  private framing(r?: Rect): { zoom: number; x: number; y: number } {
    if (!r) return { zoom: RENDER_SCALE, x: STAGE_W / 2, y: STAGE_H / 2 };
    return { zoom: RENDER_SCALE * Math.min(STAGE_W / r[2], ROOM_H / r[3]), x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 };
  }

  /**
   * Swings the camera from filling the screen with one part of the room to another (the whole room
   * if left out). The zoom changes at a steady rate while the middle of the closer of the two views
   * slides steadily across the screen, so the camera seems to go straight in, or straight out.
   */
  private moveCamera(from: Rect | undefined, to: Rect | undefined, duration: number, ease: string, done?: () => void): void {
    const cam = this.cameras.main;
    const a = this.framing(from);
    const b = this.framing(to);
    const p = a.zoom > b.zoom ? a : b;
    const t = { u: 0 };
    const apply = () => {
      const zoom = a.zoom * Math.pow(b.zoom / a.zoom, t.u);
      // Where p is on the screen, from the middle: from where it is in one view to where it is in the other.
      const ox = (p.x - a.x) * a.zoom * (1 - t.u) + (p.x - b.x) * b.zoom * t.u;
      const oy = (p.y - a.y) * a.zoom * (1 - t.u) + (p.y - b.y) * b.zoom * t.u;
      cam.setZoom(zoom).centerOn(p.x - ox / zoom, p.y - oy / zoom);
    };
    apply();
    this.tweens.add({ targets: t, u: 1, duration, ease, onUpdate: apply, onComplete: () => done?.() });
  }

  // ---------------------------------------------------------------- the bike

  /** Unlock the bike, get on and ride out of the room along the ride's path, into the next room. */
  private setOff(ride: Ride): void {
    const bike = this.room.bike;
    if (!bike) return;
    this.busy = true;
    this.hideHints();
    this.setInventory(false);
    this.facing = bike.at[0] < this.pos.x ? -1 : 1;
    if (ride.line) this.say(ride.line);
    this.time.delayedCall(ride.line ? 1300 : 300, () => {
      ride.then?.();
      save();
      this.refreshPanel();
      this.updateSentence();
      this.mount(bike.at, bike.facing);
      this.riding = {
        path: [...ride.path],
        since: this.time.now,
        stop: false,
        done: () => this.goToRoom(ride.to, ride.arrive[0], false, { path: ride.arrive.slice(1), getOff: ride.getOff, arrived: ride.arrived }),
      };
    });
  }

  private mount([x, y]: Point, facing: number): void {
    this.mounted = true;
    this.pos = { x, y };
    this.target = { x, y };
    this.route = [];
    this.facing = facing;
    this.view = 'side';
  }

  /** The bike has stopped: park it (the room's `bike` shows it) and step off beside it. */
  private getOff([x, y]: Point, line?: string): void {
    this.mounted = false;
    this.busy = false;
    this.pos = { x, y };
    this.target = { x, y };
    save();
    if (line) this.say(line);
  }

  private rideOn(time: number, dt: number): void {
    const r = this.riding!;
    const [tx, ty] = r.path[0];
    const dx = tx - this.pos.x;
    const dy = ty - this.pos.y;
    const d = Math.hypot(dx, dy);
    const h = this.heroHeight();
    // Pushes off slowly, picks up speed, and brakes into the last stretch when stopping.
    let speed = h * RIDE_STRIDE * Math.min(1, 0.3 + (time - r.since) / 1200);
    if (r.stop && r.path.length === 1) speed *= Phaser.Math.Clamp(d / (h * 1.4), 0.15, 1);
    const step = Math.min(speed * dt, d);
    if (d > 0) {
      this.pos.x += (dx / d) * step;
      this.pos.y += (dy / d) * step;
      if (Math.abs(dx) > 0.5) this.facing = dx > 0 ? 1 : -1;
    }
    this.moving = true;
    if (d - step < 0.5) {
      r.path.shift();
      if (!r.path.length) {
        this.riding = null;
        this.moving = false;
        r.done();
        return;
      }
    }
    // Spray off the back wheel on wet ground.
    if (this.weather && time >= this.nextSpray) {
      this.nextSpray = time + 80;
      this.weather.step(this.pos.x - this.facing * h * 0.34, this.pos.y, h * 0.8, -this.facing, this.rider.depth);
    }
  }

  private say(line: string, by: string | Point | null = null): void {
    this.speaker = by;
    this.speech.setText(line).setColor(by ? COLORS.voice : COLORS.speech);
    // The game loop's time, not the scene clock: after a pause (an overlay) the clock only
    // catches up on the next frame, and a line said straight after would be gone at once.
    this.speechUntil = this.game.loop.time + 1800 + line.length * 55;
  }

  // ---------------------------------------------------------------- the intro

  /**
   * In from the intro, through the roof: the camera comes down from under the ceiling, the
   * phone buzzes, he takes it out, and the camera goes in on it: Frank's message (ChatScene).
   * Then back out, and he says the room's intro line.
   */
  private playIntro(): void {
    this.busy = true;
    const ui = this.ui;
    ui.forEach((o) => o.setAlpha(0));
    const cam = this.cameras.main;
    const view = { zoom: RENDER_SCALE * 3, x: 205, y: 36 };
    const apply = () => cam.setZoom(view.zoom).centerOn(view.x, view.y);
    apply();
    const s = this.heroHeight() / HERO_FIGURE_H;
    // Where the phone is in hero-phone.png, in hero.png's units: (96, 79.5), feet at (52, 303).
    const phone = { x: this.pos.x + (96 - 52) * s * this.facing, y: this.pos.y - (303 - 79.5) * s };

    this.tweens.add({ targets: view, zoom: RENDER_SCALE, x: STAGE_W / 2, y: STAGE_H / 2, duration: 2600, ease: 'Sine.InOut', onUpdate: apply });
    const bzz = this.text(this.pos.x + 12 * this.facing, this.pos.y - this.heroHeight() * 0.5, 'bzzz', 10, '#cfd6e6')
      .setOrigin(0.5)
      .setFontStyle('italic')
      .setStroke('#000000', 3)
      .setDepth(60)
      .setAlpha(0);
    const buzz = (at: number) =>
      this.time.delayedCall(at, () => {
        this.buzzing = true;
        bzz.setAlpha(1);
        this.time.delayedCall(450, () => {
          this.buzzing = false;
          bzz.setAlpha(0);
        });
      });
    buzz(2900);
    buzz(3700);
    this.time.delayedCall(4500, () => {
      bzz.destroy();
      // Phone out: the place and time at the bottom of the screen (TitleScene) can go.
      if (this.scene.isActive('title')) (this.scene.get('title') as TitleScene).hide();
      this.pose = this.add.image(0, 0, 'hero-phone').setOrigin(0.5, 1 - (HERO_FOOT_PAD * 2) / 612);
      this.drawPlayer();
    });
    this.time.delayedCall(5000, () =>
      this.tweens.add({
        targets: view,
        zoom: RENDER_SCALE * 3.2,
        x: phone.x,
        y: phone.y,
        duration: 1100,
        ease: 'Sine.InOut',
        onUpdate: apply,
        onComplete: () => {
          this.openOverlay('chat', { chat: 'frank' });
          this.scene.get('chat').events.once('overlay-closed', () => {
            this.time.delayedCall(200, () => {
              this.pose?.destroy();
              this.pose = null;
            });
            this.tweens.add({
              targets: view,
              zoom: RENDER_SCALE,
              x: STAGE_W / 2,
              y: STAGE_H / 2,
              duration: 900,
              ease: 'Sine.InOut',
              onUpdate: apply,
              onComplete: () => {
                this.busy = false;
                this.tweens.add({ targets: ui, alpha: 1, duration: 400 });
                if (this.room.intro) this.say(this.room.intro);
                save();
              },
            });
          });
        },
      }),
    );
  }

  // ---------------------------------------------------------------- panel

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1));
  }

  /**
   * The inventory is a drawer: closed, only its tab shows at the bottom centre;
   * open, it slides up over the bottom of the room.
   */
  private buildPanel(): void {
    this.panel = this.add.container(0, ROOM_H).setDepth(90);

    this.tab = this.add
      .rectangle(STAGE_W / 2, -TAB.h / 2, TAB.w, TAB.h, COLORS.panel, 0.85)
      .setStrokeStyle(1.5, COLORS.edge)
      .setInteractive({ useHandCursor: true });
    this.tabLabel = this.text(STAGE_W / 2, -TAB.h / 2, 'Inventory ▲', 12, COLORS.text).setOrigin(0.5);
    this.tab.on('pointerdown', () => this.setInventory(!this.invOpen));

    const bg = this.add
      .rectangle(0, 0, STAGE_W, PANEL_H, COLORS.panel, 0.94)
      .setOrigin(0)
      .setInteractive(); // swallows taps so they don't walk the player
    const edge = this.add.rectangle(0, 0, STAGE_W, 1.5, COLORS.edge).setOrigin(0);

    this.restartLabel = this.text(STAGE_W - 10, 4, 'Restart', 12, COLORS.text)
      .setOrigin(1, 0)
      .setAlpha(0.6)
      .setInteractive({ useHandCursor: true });
    this.restartLabel.on('pointerdown', () => {
      resetState();
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('intro'));
    });

    this.panel.add([bg, edge, this.tab, this.tabLabel, this.restartLabel]);

    this.sentence = this.text(STAGE_W / 2, 0, '', 13, COLORS.sentence)
      .setOrigin(0.5, 1)
      .setStroke('#000000', 3)
      .setDepth(91);

    this.refreshPanel();
    this.updateSentence();
  }

  private setInventory(open: boolean): void {
    if (open === this.invOpen) return;
    this.invOpen = open;
    this.tabLabel.setText(open ? 'Inventory ▼' : 'Inventory ▲');
    this.tweens.killTweensOf(this.panel);
    this.tweens.add({ targets: this.panel, y: open ? ROOM_H - PANEL_H : ROOM_H, duration: 180, ease: 'Cubic.Out' });
  }

  /** Slot position inside the drawer. */
  private slotRect(i: number): [number, number, number, number] {
    return [8 + i * 78.5, 20, 74, 48];
  }

  private refreshPanel(): void {
    this.invObjects.forEach((o) => o.destroy());
    this.invObjects = [];
    for (let i = 0; i < INV_SLOTS; i++) {
      const [x, y, w, h] = this.slotRect(i);
      const id = state.inventory[i];
      const box = this.add
        .rectangle(x, y, w, h, COLORS.button, id ? 1 : 0.4)
        .setOrigin(0)
        .setStrokeStyle(1.5, COLORS.edge, id ? 1 : 0.4);
      this.panel.add(box);
      this.invObjects.push(box);
      if (!id) continue;
      const label = this.text(x + w / 2, y + h / 2, ITEMS[id].name, 13, COLORS.text)
        .setOrigin(0.5)
        .setAlign('center')
        .setWordWrapWidth(w - 8);
      this.panel.add(label);
      this.invObjects.push(label);
      this.makeDraggable(box, id);
    }

  }

  /** A little bounce on the tab when something new goes into the inventory. */
  private flashTab(): void {
    this.tab.setFillStyle(COLORS.buttonOn, 1);
    this.tabLabel.setColor(COLORS.textOn);
    this.tweens.add({ targets: [this.tab, this.tabLabel], scale: 1.18, duration: 160, yoyo: true, repeat: 2 });
    this.time.delayedCall(1100, () => {
      this.tab.setFillStyle(COLORS.panel, 0.85);
      this.tabLabel.setColor(COLORS.text);
    });
  }

  /** Tap an item to look at it; drag it onto something to use it there. */
  private makeDraggable(box: Phaser.GameObjects.Rectangle, id: string): void {
    box.setInteractive({ useHandCursor: true, draggable: true });
    box.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragItem || Math.hypot(p.upX - p.downX, p.upY - p.downY) > 12) return;
      const look = ITEMS[id].look;
      this.say(typeof look === 'function' ? look() : look);
    });
    box.on('dragstart', (p: Phaser.Input.Pointer) => {
      this.dragItem = id;
      box.setFillStyle(COLORS.button, 0.4);
      this.ghost = this.text(p.worldX, p.worldY, ITEMS[id].name, 13, COLORS.textOn)
        .setBackgroundColor('#e0a84a')
        .setPadding(5, 3, 5, 3)
        .setOrigin(0.5, 1.2)
        .setDepth(120);
      this.updateSentence();
    });
    box.on('drag', (p: Phaser.Input.Pointer) => {
      this.ghost?.setPosition(p.worldX, p.worldY);
      // Dragged up out of the drawer: slide it away so the whole room is free.
      if (this.invOpen && p.worldY < ROOM_H - PANEL_H - 4) this.setInventory(false);
      this.hovered = this.invOpen ? null : this.hit(p.worldX, p.worldY);
      this.updateSentence();
    });
    box.on('dragend', (p: Phaser.Input.Pointer) => {
      this.ghost?.destroy();
      this.ghost = null;
      this.dragItem = null;
      box.setFillStyle(COLORS.button, 1);
      if (this.leaving || this.busy || this.acting) return;
      if (!this.invOpen) {
        const h = this.hit(p.worldX, p.worldY);
        if (h) {
          this.pending = { hotspot: h, action: 'item', item: id, readyAt: 0 };
          this.lastTap = null;
          this.walkTo(h.stand[0], h.stand[1]);
        }
      } else {
        const other = state.inventory.find((_, i) => {
          const [x, sy, w, h] = this.slotRect(i);
          const y = sy + this.panel.y;
          return p.worldX >= x && p.worldX <= x + w && p.worldY >= y && p.worldY <= y + h;
        });
        if (!other) {
          // Dropped on the open drawer but not on another item: it's meant for what's
          // underneath, in the room.
          const h = this.hit(p.worldX, p.worldY);
          if (h) {
            this.setInventory(false);
            this.pending = { hotspot: h, action: 'item', item: id, readyAt: 0 };
            this.lastTap = null;
            this.walkTo(h.stand[0], h.stand[1]);
          }
        } else if (other !== id) {
          const c = COMBINE.find((c) => c.items.includes(id) && c.items.includes(other));
          if (!c) this.say("Those two don't go together.");
          else {
            // After the drag is done with this box: refreshing the panel destroys it.
            this.time.delayedCall(0, () => {
              const line = c.use();
              save();
              this.refreshPanel();
              this.say(line);
            });
          }
        }
      }
      this.updateSentence();
    });
  }

  // ---------------------------------------------------------------- hints

  private buildHelpButton(): void {
    const btn = this.add
      .circle(HELP.x, HELP.y, HELP.r, COLORS.panel, 0.75)
      .setStrokeStyle(1.5, COLORS.buttonOn, 0.9)
      .setDepth(95)
      .setInteractive({ useHandCursor: true });
    const label = this.text(HELP.x, HELP.y + 0.5, '?', 15, COLORS.speech).setOrigin(0.5).setDepth(96);
    this.helpUi = [btn, label];
    btn.on('pointerdown', () => (this.time.now < this.hintUntil ? this.hideHints() : this.showHints()));
    this.hintG = this.add.graphics().setDepth(94);
  }

  /** Light up everything that can be clicked right now, with its name. */
  private showHints(): void {
    this.hideHints();
    this.hintUntil = this.time.now + HINT_MS;
    for (const h of this.visibleHotspots()) {
      const [cx, cy] = this.hotspotCenter(h);
      const label = this.text(cx, cy + 10, h.name, 11, COLORS.speech)
        .setOrigin(0.5, 0)
        .setStroke('#000000', 3)
        .setDepth(94);
      label.setX(Phaser.Math.Clamp(cx, label.width / 2 + 2, STAGE_W - label.width / 2 - 2));
      if (label.y + label.height > ROOM_H - 2) label.setOrigin(0.5, 1).setY(cy - 10);
      this.hintLabels.push(label);
    }
  }

  private hideHints(): void {
    this.hintUntil = 0;
    this.hintLabels.forEach((l) => l.destroy());
    this.hintLabels = [];
    this.hintG?.clear();
  }

  private drawHints(time: number): void {
    if (this.hintUntil === 0) return;
    if (time >= this.hintUntil) {
      this.hideHints();
      return;
    }
    const left = this.hintUntil - time;
    const fade = Math.min(1, left / 400);
    const pulse = 0.5 + 0.5 * Math.sin(time / 140);
    this.hintG.clear();
    for (const h of this.visibleHotspots()) {
      const [cx, cy] = this.hotspotCenter(h);
      this.hintG.fillStyle(0xffd37a, (0.25 + 0.2 * pulse) * fade).fillCircle(cx, cy, 6 + 2 * pulse);
      this.hintG.lineStyle(1.5, 0xffd37a, 0.9 * fade).strokeCircle(cx, cy, 6 + 2 * pulse);
    }
    this.hintLabels.forEach((l) => l.setAlpha(fade));
  }

  // ---------------------------------------------------------------- exit arrows

  /**
   * A faint arrow on the floor at every way out, like a shadow, so the exits can be found
   * without the "?" (and hit with a thumb): the whole arrow is part of the exit.
   */
  private buildExitArrows(): void {
    this.exitArrows = [];
    const walk = this.room.walk;
    for (const h of this.room.hotspots) {
      const opts = h.exit?.arrow;
      if (!h.exit || opts === false) continue;
      const [x, y, w, hh] = h.area;
      // Out through the left or right edge, down off the bottom, or else away into the picture.
      const dir = opts?.dir ?? (x <= 6 ? 180 : x + w >= STAGE_W - 6 ? 0 : y + hh >= ROOM_H - 10 ? 90 : 270);
      let [ax, ay] = opts?.at ?? [h.stand[0], Phaser.Math.Clamp(h.stand[1], walk.top, walk.bottom)];
      const len = (opts?.size ?? 1) * Phaser.Math.Clamp(0.36 * this.heightAt(ay), 30, 44);
      if (!opts?.at) {
        // Keep the whole arrow on the screen.
        ax = Phaser.Math.Clamp(ax, len * 0.6 + 4, STAGE_W - len * 0.6 - 4);
        ay = Math.min(ay, ROOM_H - len * ARROW_SQUASH * 0.6 - 3);
      }
      const a: ExitArrow = { h, g: this.add.graphics().setDepth(9.9), x: ax, y: ay, a: Phaser.Math.DegToRad(dir), len };
      // A soft edge: a couple of fainter, slightly bigger copies under the arrow itself.
      for (const [grow, alpha] of [[1.3, 0.1], [1.15, 0.14], [1, 0.4]]) {
        a.g.fillStyle(0x000000, alpha).fillPoints(arrowPoints(a, grow), true);
      }
      this.exitArrows.push(a);
    }
    this.showExitArrows();
  }

  private showExitArrows(): void {
    for (const a of this.exitArrows) a.g.setVisible(!a.h.visible || a.h.visible());
  }

  private visibleHotspots(): Hotspot[] {
    return [...this.room.hotspots.filter((h) => !h.visible || h.visible()), ...this.wanderers.map((w) => w.hotspot)];
  }

  private hotspotCenter(h: Hotspot): [number, number] {
    const arrow = this.exitArrows.find((a) => a.h === h);
    if (arrow) return [arrow.x, arrow.y];
    const [x, y, w, hh] = h.area;
    return [Phaser.Math.Clamp(x + w / 2, 10, STAGE_W - 10), Phaser.Math.Clamp(y + hh / 2, 10, ROOM_H - 10)];
  }

  private updateSentence(): void {
    const shown = (h: Hotspot | null | undefined) => (h && (!h.visible || h.visible()) ? h : null);
    const target = shown(this.hovered) ?? shown(this.pending?.hotspot);
    let s = '';
    if (this.dragItem) {
      s = `Use ${ITEMS[this.dragItem].name} on ${target ? target.name : '…'}`;
    } else if (target) {
      // "Go to Malmintori", but "Go towards Malmin Nova".
      const go = target.name.startsWith('towards ') ? 'Go' : 'Go to';
      s = target.exit ? `${go} ${target.name}` : target.name[0].toUpperCase() + target.name.slice(1);
    } else if (!RoomScene.tappedOnce) {
      s = HINT;
    }
    this.sentence.setText(s).setAlpha(target || this.dragItem ? 1 : 0.75);
  }

  // ---------------------------------------------------------------- frame

  update(time: number, delta: number): void {
    this.showExitArrows();
    const dt = Math.min(delta, 50) / 1000;
    // Reached a waypoint: head for the next one.
    while (this.route.length && Math.hypot(this.target.x - this.pos.x, this.target.y - this.pos.y) <= 1) {
      const [nx, ny] = this.route.shift()!;
      this.target = { x: nx, y: ny };
    }
    const dx = this.target.x - this.pos.x;
    const dy = this.target.y - this.pos.y;
    const d = Math.hypot(dx, dy);
    if (this.riding) {
      this.rideOn(time, dt);
    } else if (this.mounted || this.busy) {
      this.moving = false;
    } else if (d > 1) {
      const step = Math.min(this.heroHeight() * STRIDE * dt, d);
      this.pos.x += (dx / d) * step;
      this.pos.y += (dy / d) * step;
      if (Math.abs(dx) > 1) this.facing = dx > 0 ? 1 : -1;
      if (this.view === 'side' ? Math.abs(dy) > Math.abs(dx) * VIEW_SWITCH : Math.abs(dx) > Math.abs(dy) * VIEW_SWITCH) {
        this.view = this.view === 'side' ? (dy > 0 ? 'front' : 'back') : 'side';
      } else if (this.view !== 'side') {
        this.view = dy > 0 ? 'front' : 'back';
      }
      this.moving = true;
    } else {
      this.moving = false;
      if (this.pending && !this.leaving && this.time.now >= this.pending.readyAt) {
        const p = this.pending;
        this.pending = null;
        this.perform(p);
      }
    }

    for (const p of this.props) {
      const { prop, img } = p;
      const shown = !prop.visible || prop.visible();
      if (shown && p.shown === false && prop.flyFrom) this.flyIn(p);
      p.shown = shown;
      img.setVisible(shown);
      if (prop.spin) img.rotation = ((time / 1000) * prop.spin * Math.PI * 2) % (Math.PI * 2);
    }
    const parkedHere = !!this.room.bike?.here() && !this.mounted;
    this.parked?.img.setVisible(parkedHere);
    this.parked?.shadow.setVisible(parkedHere);
    for (const tick of this.lives) tick(time, this.pos);
    for (const w of this.wanderers) w.update(time, dt, this.pending?.hotspot === w.hotspot, this.pos);
    this.bg.clear();
    this.room.draw?.(this.bg, time);
    this.drawPlayer();
    this.drawHints(time);
    // The sentence line sits just above the inventory tab, wherever the drawer is.
    this.sentence.setY(this.panel.y - TAB.h - 3);

    // Speech floats above the head of whoever's talking and stays on screen.
    let [sx, sy] = [this.pos.x, this.pos.y - this.heroHeight()];
    if (Array.isArray(this.speaker)) [sx, sy] = this.speaker;
    else if (this.speaker) {
      const img = this.props.find((p) => p.prop.key === this.speaker)?.img;
      if (img) [sx, sy] = [img.x + img.displayWidth / 2, img.y];
    }
    this.speech.setVisible(this.time.now < this.speechUntil);
    this.speech.setPosition(Phaser.Math.Clamp(sx, 160, STAGE_W - 160), Math.max(this.speech.height + 4, sy - 6));

    if (this.debugG) {
      this.debugG.clear();
      this.debugG.lineStyle(1, 0x00ff88, 0.9);
      for (const h of this.visibleHotspots()) {
        this.debugG.strokeRect(...h.area);
      }
      const w = this.room.walk;
      this.debugG.lineStyle(1, 0xff4488, 0.9).strokeRect(w.left, w.top, w.right - w.left, w.bottom - w.top);
      for (const o of this.room.obstacles ?? []) this.debugG.lineStyle(1, 0xff8800, 0.9).strokeRect(...o);
      const bounds = this.room.bounds;
      if (bounds) {
        // Both edges, followed down the floor a few pixels at a time: they can bend.
        const ys: number[] = [];
        for (let y = w.top; y < w.bottom; y += 3) ys.push(y);
        ys.push(w.bottom);
        const edge = (side: 0 | 1) => ys.map((y) => new Phaser.Math.Vector2(bounds(y)[side], y));
        this.debugG.lineStyle(1, 0xffdd00, 0.9).strokePoints(edge(0)).strokePoints(edge(1));
      }
    }
  }

  /** How tall the hero is drawn where he stands: further away (higher up the floor) is smaller. */
  private heroHeight(): number {
    return this.heightAt(this.pos.y);
  }

  private heightAt(y: number): number {
    const p = this.room.perspective;
    if (p) return Math.max(20, p.scale * (y - p.horizon));
    const w = this.room.walk;
    return 62 * (1.05 + ((y - w.top) / (w.bottom - w.top)) * 0.4);
  }

  private drawPlayer(): void {
    const h = this.heroHeight();
    const { x, y } = this.pos;
    const depth = 10 + y / 1000;
    this.hero.setVisible(!this.mounted && !this.pose);
    this.rider.setVisible(this.mounted);
    if (this.mounted) {
      this.rider.setPosition(x, y).setScale(h / HERO_FIGURE_H).setFlipX(this.facing < 0).setDepth(depth);
      this.shadow.setPosition(x, y).setSize(h * BIKE_LENGTH, h * 0.06).setDepth(depth - 0.0001);
      if (this.moving) {
        if (!this.rider.anims.isPlaying) this.rider.play('pedal');
      } else if (this.rider.anims.isPlaying) {
        this.rider.stop();
      }
      return;
    }
    // A buzzing phone in his pocket shakes him a little.
    const jx = this.buzzing ? (Math.random() - 0.5) * 1.2 : 0;
    this.hero.setPosition(x + jx, y).setScale(h / HERO_FIGURE_H).setFlipX(this.view === 'side' && this.facing < 0).setDepth(depth);
    this.pose?.setPosition(x, y).setScale(h / HERO_FIGURE_H / 2).setFlipX(this.facing < 0).setDepth(depth);
    this.shadow.setPosition(x, y).setSize(h * 0.42, h * 0.07).setDepth(depth - 0.0001);
    const v = HERO_VIEWS[this.view];
    if (this.moving) {
      if (!this.hero.anims.isPlaying || this.hero.anims.currentAnim?.key !== v.walk) this.hero.play(v.walk);
    } else if (this.hero.anims.isPlaying || String(this.hero.frame.name) !== String(v.idle)) {
      this.hero.stop();
      this.hero.setFrame(v.idle);
    }
  }
}
