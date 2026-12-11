import Phaser from 'phaser';
import type { Hotspot, Room, Walker } from '../types';
import type { Weather } from './weather';

// People who walk around a room on their own, like the shamblers on Piritori. They're scenery
// with a line or two: each one carries a hotspot that follows them around, and stops while the
// player comes over to look at them or talk to them.

/** Height of a full-grown figure inside a walker's picture, as in hero.png. */
const FIGURE_H = 300;
/** Body heights walked per second at speed 1, as the player walks. */
const STRIDE = 1.15;
/** Body heights covered by one step. */
const STEP = 0.3;

export function walkerPictures(w: Walker): string[] {
  return w.steps;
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
  private img: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Ellipse;
  private x: number;
  private y: number;
  private next = 1;
  private dir = 1; // along the route, for `back`
  private facing = 1;
  private walked = 0; // distance since the last footfall
  private step = 0; // footfalls so far: which picture, which way it sways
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
    // Start somewhere along the route, so they don't all set off from their first corner.
    const start = Phaser.Math.Between(0, w.route.length - 1);
    [this.x, this.y] = w.route[start];
    this.next = (start + 1) % w.route.length;
    if (w.back && start === w.route.length - 1) [this.next, this.dir] = [start - 1, -1];
    this.img = scene.add.image(this.x, this.y, `prop-${w.steps[0]}`).setOrigin(0.5, 1);
    this.shadow = scene.add.ellipse(this.x, this.y, 10, 3, 0x000000, 0.3);
    this.hotspot = { id: w.id, name: w.name, area: [0, 0, 0, 0], stand: [0, 0], look: w.look, use: w.use };
  }

  /** `held`: the player is on the way over to this one, so they wait. */
  update(time: number, dt: number, held: boolean, hero: { x: number; y: number }): void {
    const h = this.heightAt(this.y);
    let moving = false;
    if (held) {
      this.facing = hero.x >= this.x ? 1 : -1;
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
        this.walked += move;
        if (this.walked >= h * STEP) {
          this.walked = 0;
          this.step++;
          this.weather?.step(this.x + this.facing * h * 0.1, this.y, h, this.facing, this.img.depth);
        }
      } else {
        this.arrive(time);
      }
    }

    // A stiff, lurching shuffle: down onto each foot in turn, swaying from side to side
    // around the feet. Standing still, a slow drunken sway.
    // Wheeling a bike, it all rolls along level.
    const t = (time + this.seed) / 1000;
    const phase = moving ? this.walked / (h * STEP) : 0;
    const push = this.w.gait === 'push';
    const dip = moving && !push ? Math.sin(phase * Math.PI) * h * 0.012 : 0;
    const sway = push
      ? 0
      : moving
        ? (this.step % 2 ? 1 : -1) * Math.sin(phase * Math.PI) * 0.035
        : Math.sin(t * 0.9) * 0.015;
    const pic = this.w.steps[moving ? this.step % this.w.steps.length : 0];
    const depth = 10 + this.y / 1000;
    this.img
      .setTexture(`prop-${pic}`)
      .setPosition(this.x, this.y + dip)
      .setScale(h / FIGURE_H)
      .setFlipX(this.facing < 0)
      .setRotation(sway * this.facing)
      .setDepth(depth);
    this.shadow.setPosition(this.x, this.y).setSize(h * 0.36, h * 0.06).setDepth(depth - 0.0001);

    const width = h * (this.w.width ?? 0.4);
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
    if (this.w.back) {
      if (this.next + this.dir >= n || this.next + this.dir < 0) this.dir = -this.dir;
      this.next += this.dir;
    } else {
      this.next = (this.next + 1) % n;
    }
    // Now and then they stop and stand there, swaying, for a while.
    const [lo, hi] = this.w.rest ?? [0, 2500];
    this.restUntil = Math.random() < 0.5 ? time + Phaser.Math.Between(lo, hi) : 0;
  }
}
