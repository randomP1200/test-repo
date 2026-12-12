import Phaser from 'phaser';
import type { Hotspot, Room, Walker } from '../types';
import type { Weather } from './weather';

// People who walk around a room on their own, like the shamblers on Piritori. They're scenery
// with a line or two: each one carries a hotspot that follows them around, and stops while the
// player comes over to look at them or talk to them.

/** Height of a full-grown figure inside a walker's pictures, as in hero.png. */
const FIGURE_H = 300;
/** Body heights walked per second at speed 1, as the player walks. */
const STRIDE = 1.15;

const sheetKey = (w: Walker) => `walk-${w.walk.sheet}`;
const pictureKey = (key: string) => `prop-${key}`;

/** Queues a walker's pictures: the walk, and the bike they push, if any. */
export function loadWalker(load: Phaser.Loader.LoaderPlugin, w: Walker, asset: (file: string) => string): void {
  const [frameWidth, frameHeight] = w.walk.size;
  load.spritesheet(sheetKey(w), asset(`${w.walk.sheet}.png`), { frameWidth, frameHeight });
  for (const key of [w.pushes?.picture, w.pushes?.wheel?.picture]) {
    if (key) load.image(pictureKey(key), asset(`${key}.png`));
  }
}

/** Which room each person who walks in more than one room is in at the moment. */
const whereabouts = new Map<string, string>();

/**
 * The walkers in `room` right now. Someone listed in several rooms (by the same id) is only
 * ever in one of them: each time the player comes into a room, some of them have wandered
 * over to another.
 */
export function walkersIn(room: Room, rooms: Room[]): Walker[] {
  return (room.walkers ?? []).filter((w) => {
    const places = rooms.filter((r) => r.walkers?.some((o) => o.id === w.id)).map((r) => r.id);
    if (places.length < 2) return true;
    const now = whereabouts.get(w.id);
    if (!now || !places.includes(now) || Math.random() < 0.35) {
      whereabouts.set(w.id, Phaser.Utils.Array.GetRandom(places));
    }
    return whereabouts.get(w.id) === room.id;
  });
}

export class Wanderer {
  readonly hotspot: Hotspot;
  private body: Phaser.GameObjects.Sprite;
  private bike: Phaser.GameObjects.Image | null = null;
  private wheel: Phaser.GameObjects.Image | null = null;
  private shadow: Phaser.GameObjects.Ellipse;
  private x: number;
  private y: number;
  private next = 1;
  private dir = 1; // along the route, for `back`
  private facing = 1;
  private gone: number; // body heights walked so far: where they are in their walk
  private frame = 0;
  private spin = 0; // how far the wheel they push has rolled, in picture pixels
  private restUntil = 0;
  private seed = Math.random() * 1000;

  constructor(
    scene: Phaser.Scene,
    private w: Walker,
    private heightAt: (y: number) => number,
    private weather: Weather | null,
    /** Can the player stand here? */
    private free: (x: number, y: number) => boolean,
  ) {
    const { route } = w;
    // Start somewhere along the route, so they don't all set off from their first corner.
    if (w.oneWay) {
      const i = Phaser.Math.Between(0, route.length - 2);
      const f = Math.random();
      this.x = route[i][0] + (route[i + 1][0] - route[i][0]) * f;
      this.y = route[i][1] + (route[i + 1][1] - route[i][1]) * f;
      this.next = i + 1;
    } else {
      const start = Phaser.Math.Between(0, route.length - 1);
      [this.x, this.y] = route[start];
      this.next = (start + 1) % route.length;
      if (w.back && start === route.length - 1) [this.next, this.dir] = [start - 1, -1];
    }
    const [tx] = route[this.next];
    if (Math.abs(tx - this.x) > 0.5) this.facing = tx > this.x ? 1 : -1;
    this.gone = Math.random() * w.walk.stride;
    this.body = scene.add.sprite(this.x, this.y, sheetKey(w), w.walk.idle).setOrigin(0.5, 1);
    if (w.pushes) {
      if (w.pushes.wheel) this.wheel = scene.add.image(0, 0, pictureKey(w.pushes.wheel.picture));
      this.bike = scene.add.image(0, 0, pictureKey(w.pushes.picture)).setOrigin(0.5, 1);
    }
    this.shadow = scene.add.ellipse(this.x, this.y, 10, 3, 0x000000, 0.3);
    this.hotspot = { id: w.id, name: w.name, area: [0, 0, 0, 0], stand: [0, 0], look: w.look, use: w.use };
  }

  /** `held`: the player is on the way over to this one, so they wait. */
  update(time: number, dt: number, held: boolean, hero: { x: number; y: number }): void {
    const h = this.heightAt(this.y);
    const s = h / FIGURE_H;
    const { walk } = this.w;
    let moving = false;
    if (held) {
      // They turn to see who's coming. Not with a bike in their hands, though.
      if (!this.w.pushes) this.facing = hero.x >= this.x ? 1 : -1;
    } else if (time >= this.restUntil) {
      const [tx, ty] = this.w.route[this.next];
      const dx = tx - this.x;
      const dy = ty - this.y;
      const d = Math.hypot(dx, dy);
      const move = Math.min(h * STRIDE * (this.w.speed ?? 0.4) * dt, d);
      if (d > 0.5) {
        this.x += (dx / d) * move;
        this.y += (dy / d) * move;
        if (Math.abs(dx) > 0.5) this.facing = dx > 0 ? 1 : -1;
        moving = true;
        // The walk goes on as far as they've gone, so the foot on the ground stays put.
        this.gone += move / h;
        this.spin += move / s;
      } else {
        this.arrive(time);
      }
    }

    const n = walk.frames;
    const frame = moving ? Math.floor((this.gone / walk.stride) * n) % n : walk.idle;
    // A foot comes down at the start of each half of the walk: splash, out in the rain.
    if (moving && frame !== this.frame && frame % (n / 2) === 0) {
      this.weather?.step(this.x + this.facing * h * 0.12, this.y, h, this.facing, this.body.depth);
    }
    this.frame = frame;

    // Standing about, a slow drunken sway. Holding a bike, they keep still.
    const t = (time + this.seed) / 1000;
    const sway = moving || this.w.pushes ? 0 : Math.sin(t * 0.9) * 0.015;
    const depth = 10 + this.y / 1000;
    const flip = this.facing < 0;
    this.body
      .setFrame(frame)
      .setPosition(this.x, this.y)
      .setScale(s)
      .setFlipX(flip)
      .setRotation(sway * this.facing)
      .setDepth(depth);
    // The bike's in front of them; its front wheel turns as it rolls.
    this.bike?.setPosition(this.x, this.y).setScale(s).setFlipX(flip).setDepth(depth + 0.00002);
    const wheel = this.w.pushes?.wheel;
    if (this.wheel && wheel) {
      const [hx, hy] = wheel.hub;
      this.wheel
        .setPosition(this.x + this.facing * (hx - walk.size[0] / 2) * s, this.y + (hy - walk.size[1]) * s)
        .setScale(s)
        .setFlipX(flip)
        .setRotation((this.facing * this.spin) / wheel.radius)
        .setDepth(depth + 0.00001);
    }
    const width = h * (this.w.width ?? 0.4);
    this.shadow.setPosition(this.x, this.y).setSize(width * 0.9, h * 0.06).setDepth(depth - 0.0001);

    this.hotspot.area = [this.x - width / 2, this.y - h * 0.95, width, h * 0.95];
    // Stand beside them, on the player's side if there's room, else on the other side or in front.
    const side = hero.x < this.x ? -1 : 1;
    const off = width / 2 + h * 0.25;
    const spots: [number, number][] = [
      [this.x + side * off, this.y + 1],
      [this.x - side * off, this.y + 1],
      [this.x, this.y + h * 0.2],
      [this.x + side * off, this.y - h * 0.1],
    ];
    this.hotspot.stand = spots.find(([x, y]) => this.free(x, y)) ?? spots[0];
  }

  private arrive(time: number): void {
    const n = this.w.route.length;
    const [lo, hi] = this.w.rest ?? [0, 2500];
    if (this.w.oneWay) {
      if (this.next < n - 1) {
        this.next++;
        return;
      }
      // Off the far end. After a while they come round again from the start.
      [this.x, this.y] = this.w.route[0];
      this.next = 1;
      this.restUntil = time + Phaser.Math.Between(lo, hi);
      return;
    }
    if (this.w.back) {
      if (this.next + this.dir >= n || this.next + this.dir < 0) this.dir = -this.dir;
      this.next += this.dir;
    } else {
      this.next = (this.next + 1) % n;
    }
    // Now and then they stop and stand there, swaying, for a while.
    this.restUntil = Math.random() < 0.5 ? time + Phaser.Math.Between(lo, hi) : 0;
  }
}
