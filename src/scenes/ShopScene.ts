import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { asset } from '../assets';
import { give, save, setFlag } from '../state';
import { COLORS, FONT } from '../ui';

// The shop run (story.md, step 8): the beanie guy's heist in Spectrum, the supermarket in
// Malmintori, played as a little maze-chase game seen from above. He runs on his own; the
// player steers him with an on-screen joystick (one in each side panel, for either thumb) or
// the arrow keys, and he takes the next opening that way. First the three
// red buttons in the corners, which unlock the meat counter in the middle; then the sirloin
// off the counter; then out through the door he came in by. Three Securinator guards walk the
// aisles, slowly and not very cleverly. Three catches and the run is over: try again, or
// skip it, and he comes back with the sirloin anyway. Opened from the beanie guy's
// conversation once he has the dry cardigan (dialogues.ts).

/** The shop from above: # shelves and walls, 1-3 the buttons, M the meat counter's middle (shut until unlocked), S the sirloin on it, D the door. */
const MAZE = [
  '###############################',
  '#1...........................2#',
  '#.###.#######.###.#######.###.#',
  '#.###.#######.###.#######.###.#',
  '#.............###.............#',
  '#.#######.###.###.###.#######.#',
  '#.#######.###.###.###.#######.#',
  '#.............................#',
  '#.###.###.###.#M#.###.###.###.#',
  '#.###.###.###.#M#.###.###.###.#',
  '#.###.........#S#.........###.#',
  '#.###.###.###.#M#.###.###.###.#',
  '#.###.###.###.#M#.###.###.###.#',
  '#.............................#',
  '#.#######.###.###.###.#######.#',
  '#.#######.###.###.###.#######.#',
  '#.............###.............#',
  '#.###.#######.###.#######.###.#',
  '#.###.#######.###.#######.###.#',
  '#3...........................D#',
  '###############################',
];
const COLS = MAZE[0].length;
const ROWS = MAZE.length;
const TILE = 12;
const OX = (STAGE_W - COLS * TILE) / 2;
const OY = (STAGE_H - ROWS * TILE) / 2;
/** The meat counter: the block of shelf in the middle, rows 8-12, columns 14-16. */
const COUNTER = { c: 14, r: 8, w: 3, h: 5 };

/** Up, right, down, left. */
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/** Tiles a second. The guards are slow, and slower still until he has the meat. */
const RUN = 4.6;
const WALK = 2.4;
const WALK_HOT = 2.8;
const LIVES = 3;
/** The joystick: base and knob radius, and how far the knob must go before it counts. */
const STICK_R = 40;
const KNOB_R = 17;
const STICK_DEAD = 7;

/** Said back outside Malmintori. */
const WON = "There he is. Out the door, cardigan flapping, a whole sirloin under his arm. Nobody's even running after him.";
const SKIPPED = 'Ten minutes later he strolls out, a whole sirloin under his arm. I decide not to ask.';

const SHELF_COLORS = [0xb5523b, 0xd9a62b, 0x5b8a5a, 0x4a6fa5, 0xc7c0a8, 0x8e4f7a, 0xd27d3f, 0x3f8f8a, 0xe0d36a, 0x9c3434];
/** SPECTRUM, one colour of the spectrum a letter. */
const SIGN_COLORS = ['#e04a3f', '#f08a2c', '#f2c933', '#5fbf4f', '#3f9fe0', '#4a5fd0', '#9a5ad0', '#e04a3f'];

interface Actor {
  /** The tile it last stood in the middle of, and how far it has got towards the next one (0-1). */
  c: number;
  r: number;
  p: number;
  dir: number;
  moving: boolean;
  sprite: Phaser.GameObjects.Image;
  frames: [string, string];
  anim: number;
}

interface Guard extends Actor {
  home: [number, number];
  /** How often it heads for its target at a junction instead of wandering (0-1). */
  smart: number;
  /** 'him': straight for him. 'ahead': where he's going. 'wander': anywhere. */
  aim: 'him' | 'ahead' | 'wander';
  /** It stands still until then (scene time, ms): at the start, and now and then to scratch its head. */
  waitUntil: number;
  startDelay: number;
}

type StickDraw = (kx: number, ky: number, dir: number) => void;

type Phase = 'intro' | 'play' | 'caught' | 'over' | 'won';

export class ShopScene extends Phaser.Scene {
  private hero!: Actor;
  private guards: Guard[] = [];
  private pressed = [false, false, false];
  private unlocked = false;
  private hasMeat = false;
  private lives = LIVES;
  /** A direction (0 up, 1 right, 2 down, 3 left) waiting for the next opening, or -1. */
  private queued = -1;
  /** Where the joystick is pushed, or -1. */
  private stickDir = -1;
  private stick: { x: number; y: number; id: number; draw: StickDraw } | null = null;
  private phase: Phase = 'intro';
  private closing = false;
  private fails = 0;

  private buttonsG!: Phaser.GameObjects.Graphics;
  private counterG!: Phaser.GameObjects.Graphics;
  private hintG!: Phaser.GameObjects.Graphics;
  private sirloin!: Phaser.GameObjects.Image;
  private status!: Phaser.GameObjects.Text;
  private livesIcons: Phaser.GameObjects.Image[] = [];
  private panel: Phaser.GameObjects.GameObject[] = [];
  private banner!: Phaser.GameObjects.Text;

  constructor() {
    super('shop');
  }

  init(): void {
    this.guards = [];
    this.pressed = [false, false, false];
    this.unlocked = false;
    this.hasMeat = false;
    this.lives = LIVES;
    this.queued = -1;
    this.stickDir = -1;
    this.stick = null;
    this.phase = 'intro';
    this.closing = false;
    this.fails = 0;
    this.livesIcons = [];
    this.panel = [];
  }

  preload(): void {
    for (const key of ['shop-beanie', 'shop-beanie2', 'shop-guard-m', 'shop-guard-m2', 'shop-guard-f', 'shop-guard-f2', 'shop-sirloin', 'shop-meat']) {
      if (!this.textures.exists(key)) this.load.image(key, asset(`${key}.png`));
    }
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    cam.setBackgroundColor('#15121d');

    this.drawShop();
    this.counterG = this.add.graphics().setDepth(3);
    this.buttonsG = this.add.graphics().setDepth(3);
    this.sirloin = this.add.image(0, 0, 'shop-sirloin').setDepth(4).setDisplaySize(16, 12);
    this.hintG = this.add.graphics().setDepth(6);
    this.drawSide();

    this.hero = this.actor(29, 19, 3, ['shop-beanie', 'shop-beanie2'], 20);
    const g = (c: number, r: number, f: 'm' | 'f', aim: Guard['aim'], smart: number, startDelay: number): Guard => ({
      ...this.actor(c, r, 1, [`shop-guard-${f}`, `shop-guard-${f}2`], 21),
      home: [c, r],
      aim,
      smart,
      waitUntil: 0,
      startDelay,
    });
    this.guards = [g(13, 7, 'm', 'him', 0.55, 1200), g(17, 13, 'f', 'ahead', 0.45, 2600), g(13, 13, 'm', 'wander', 0.15, 4000)];

    const keys: [string, number][] = [
      ['UP', 0], ['W', 0], ['RIGHT', 1], ['D', 1], ['DOWN', 2], ['S', 2], ['LEFT', 3], ['A', 3],
    ];
    for (const [key, d] of keys) this.input.keyboard?.on(`keydown-${key}`, () => this.want(d));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.stick && p.id === this.stick.id) this.moveStick(p);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.releaseStick(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.releaseStick(p));

    this.resetRun();
    this.showIntro();
    cam.fadeIn(250, 0, 0, 0);
  }

  // ---------------------------------------------------------------- the shop

  private cell(c: number, r: number): string {
    return MAZE[r]?.[c] ?? '#';
  }

  /** Can he go there? The counter's middle only once it's unlocked. */
  private open(c: number, r: number): boolean {
    const t = this.cell(c, r);
    if (t === '#') return false;
    if (t === 'M' || t === 'S') return this.unlocked;
    return true;
  }

  /** Can a guard go there? Never behind the counter, and they don't leave by the door. */
  private guardOpen(c: number, r: number): boolean {
    const t = this.cell(c, r);
    return t !== '#' && t !== 'M' && t !== 'S';
  }

  private at(c: number, r: number): [number, number] {
    return [OX + (c + 0.5) * TILE, OY + (r + 0.5) * TILE];
  }

  /** The terrazzo floor, the shelves (drawn: grey units packed with groceries), the outer wall and the door. */
  private drawShop(): void {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0xd8d2c2, 1).fillRect(OX, OY, COLS * TILE, ROWS * TILE);
    g.lineStyle(0.5, 0xc4bdab, 1);
    for (let c = 1; c < COLS; c++) g.lineBetween(OX + c * TILE, OY, OX + c * TILE, OY + ROWS * TILE);
    for (let r = 1; r < ROWS; r++) g.lineBetween(OX, OY + r * TILE, OX + COLS * TILE, OY + r * TILE);

    // The outer wall.
    g.fillStyle(0x2c2836, 1);
    g.fillRect(OX, OY, COLS * TILE, TILE).fillRect(OX, OY + (ROWS - 1) * TILE, COLS * TILE, TILE);
    g.fillRect(OX, OY, TILE, ROWS * TILE).fillRect(OX + (COLS - 1) * TILE, OY, TILE, ROWS * TILE);
    g.lineStyle(1, 0x4b4366, 1).strokeRect(OX + TILE, OY + TILE, (COLS - 2) * TILE, (ROWS - 2) * TILE);

    // The door: sliding glass, bottom right, where he comes in.
    const [dx, dy] = [OX + 28 * TILE + 1, OY + (ROWS - 1) * TILE + 2];
    g.fillStyle(0x9fd3ff, 0.75).fillRect(dx, dy, TILE * 3 - 2, TILE - 4);
    g.lineStyle(1, 0xe8f6ff, 1).lineBetween(dx + TILE * 1.5 - 1, dy, dx + TILE * 1.5 - 1, dy + TILE - 4);
    this.text(OX + 29.5 * TILE, OY + ROWS * TILE + 1, 'IN / OUT', 7, '#9fd3ff').setOrigin(0.5, 0).setDepth(2);

    // The shelves: each block of shelf in one piece, products along both long sides.
    const seen = new Set<string>();
    const rnd = new Phaser.Math.RandomDataGenerator(['spectrum']);
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (this.cell(c, r) !== '#' || seen.has(`${c},${r}`)) continue;
        let w = 0;
        while (this.cell(c + w, r) === '#' && c + w < COLS - 1) w++;
        let h = 0;
        while (this.cell(c, r + h) === '#' && r + h < ROWS - 1) h++;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) seen.add(`${c + x},${r + y}`);
        if (c === COUNTER.c && r === COUNTER.r) continue; // the meat counter is a picture
        this.shelf(g, rnd, OX + c * TILE, OY + r * TILE, w * TILE, h * TILE);
      }
    }
    // The meat counter, glass-topped, in the middle.
    this.add
      .image(OX + COUNTER.c * TILE, OY + COUNTER.r * TILE, 'shop-meat')
      .setOrigin(0)
      .setDisplaySize(COUNTER.w * TILE, COUNTER.h * TILE)
      .setDepth(2);
  }

  private shelf(g: Phaser.GameObjects.Graphics, rnd: Phaser.Math.RandomDataGenerator, x: number, y: number, w: number, h: number): void {
    const inset = 1.5;
    g.fillStyle(0x3b3846, 1).fillRoundedRect(x + inset - 0.5, y + inset - 0.5, w - 2 * inset + 1, h - 2 * inset + 1, 2);
    g.fillStyle(0x8f929a, 1).fillRoundedRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, 2);
    const across = w >= h;
    const len = across ? w - 2 * inset - 2 : h - 2 * inset - 2;
    const depth = across ? h - 2 * inset : w - 2 * inset;
    // A divider down the middle, and a row of products along each side of it.
    if (across) g.fillStyle(0x5d5f68, 1).fillRect(x + inset + 1, y + h / 2 - 0.5, len, 1);
    else g.fillStyle(0x5d5f68, 1).fillRect(x + w / 2 - 0.5, y + inset + 1, 1, len);
    const rowDepth = Math.min(4, depth / 2 - 1.5);
    for (const side of [0, 1]) {
      let s = 0;
      while (s < len - 1.5) {
        const size = rnd.between(2, 4);
        if (s + size > len) break;
        g.fillStyle(rnd.pick(SHELF_COLORS), 1);
        const near = side === 0 ? inset + 1 : depth + inset - 1 - rowDepth;
        if (across) g.fillRect(x + inset + 1 + s, y + near, size - 0.6, rowDepth);
        else g.fillRect(x + near, y + inset + 1 + s, rowDepth, size - 0.6);
        s += size;
      }
    }
  }

  /** The sign, the status, the lives, and the two joysticks. */
  private drawSide(): void {
    const left = OX / 2;
    // SPECTRUM, in the colours of the spectrum.
    const word = 'SPECTRUM';
    const letterW = 13.5;
    word.split('').forEach((ch, i) => {
      this.text(left - (word.length * letterW) / 2 + i * letterW + letterW / 2, 14, ch, 17, SIGN_COLORS[i])
        .setOrigin(0.5, 0)
        .setFontStyle('bold')
        .setStroke('#000000', 3);
    });
    this.text(left, 36, 'Malmintori', 9, '#8f8aa3').setOrigin(0.5, 0);
    this.status = this.text(10, 56, '', 10, COLORS.text).setWordWrapWidth(OX - 18).setLineSpacing(2);
    for (let i = 0; i < LIVES; i++) {
      this.livesIcons.push(this.add.image(STAGE_W - OX / 2 - 22 + i * 22, 26, 'shop-beanie').setDisplaySize(18, 18));
    }
    this.text(STAGE_W - OX / 2, 40, 'tries left', 8, '#8f8aa3').setOrigin(0.5, 0);
    this.text(STAGE_W - OX / 2, 58, 'Steer him with either\nstick, or the arrow keys.\nHe takes the next\nturning that way.', 8, '#8f8aa3')
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setLineSpacing(2);
    this.banner = this.text(STAGE_W / 2, STAGE_H / 2, '', 20, COLORS.speech)
      .setOrigin(0.5)
      .setStroke('#000000', 5)
      .setDepth(20)
      .setVisible(false);

    this.joystick(OX / 2, 205);
    this.joystick(STAGE_W - OX / 2, 205);
  }

  /** A joystick: grab the knob (or anywhere near it) and push it the way he should go. */
  private joystick(x: number, y: number): void {
    const g = this.add.graphics().setDepth(5);
    const draw: StickDraw = (kx, ky, dir) => {
      const active = kx !== x || ky !== y;
      g.clear();
      g.fillStyle(0x2e2840, 0.95).fillCircle(x, y, STICK_R);
      g.lineStyle(2, active ? 0xe0a84a : 0x4b4366, 1).strokeCircle(x, y, STICK_R);
      // An arrowhead on the rim for each way, the pushed one lit.
      for (let d = 0; d < 4; d++) {
        const [ax, ay] = [x + DX[d] * (STICK_R - 8), y + DY[d] * (STICK_R - 8)];
        const [px, py] = [-DY[d], DX[d]];
        g.fillStyle(d === dir ? 0xe0a84a : 0x6a6286, 1).fillTriangle(
          ax + DX[d] * 4, ay + DY[d] * 4,
          ax + px * 5 - DX[d] * 2, ay + py * 5 - DY[d] * 2,
          ax - px * 5 - DX[d] * 2, ay - py * 5 - DY[d] * 2,
        );
      }
      g.fillStyle(0x000000, 0.3).fillCircle(kx + 1.5, ky + 2.5, KNOB_R);
      g.fillStyle(active ? 0xe0a84a : 0xe8e2d0, 1).fillCircle(kx, ky, KNOB_R);
      g.lineStyle(2, 0x1b1726, 0.5).strokeCircle(kx, ky, KNOB_R);
      g.lineStyle(1.5, 0xffffff, active ? 0.35 : 0.6).strokeCircle(kx - 1, ky - 1, KNOB_R - 5);
    };
    draw(x, y, -1);
    const zone = this.add.zone(x, y, STICK_R * 2.8, STICK_R * 2.8).setInteractive().setDepth(5);
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.stick) return;
      this.stick = { x, y, id: p.id, draw };
      this.moveStick(p);
    });
  }

  private moveStick(p: Phaser.Input.Pointer): void {
    const s = this.stick;
    if (!s) return;
    const pt = this.cameras.main.getWorldPoint(p.x, p.y);
    let [dx, dy] = [pt.x - s.x, pt.y - s.y];
    const len = Math.hypot(dx, dy);
    const max = STICK_R - KNOB_R + 4;
    if (len > max) [dx, dy] = [(dx * max) / len, (dy * max) / len];
    let dir = -1;
    if (len > STICK_DEAD) dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    // Keep the knob off dead centre while it's held, so it shows as grabbed.
    s.draw(s.x + (dx || 0.01), s.y + dy, dir);
    if (dir !== this.stickDir) {
      this.stickDir = dir;
      if (dir >= 0) this.want(dir);
    }
  }

  private releaseStick(p: Phaser.Input.Pointer): void {
    const s = this.stick;
    if (!s || p.id !== s.id) return;
    s.draw(s.x, s.y, -1);
    this.stick = null;
    this.stickDir = -1;
  }

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1));
  }

  // ---------------------------------------------------------------- people

  private actor(c: number, r: number, dir: number, frames: [string, string], size: number): Actor {
    const sprite = this.add.image(0, 0, frames[0]).setDisplaySize(size, size).setDepth(8);
    return { c, r, p: 0, dir, moving: false, sprite, frames, anim: 0 };
  }

  private place(a: Actor): void {
    const [x, y] = this.at(a.c + DX[a.dir] * a.p, a.r + DY[a.dir] * a.p);
    a.sprite.setPosition(x, y).setAngle(a.dir * 90);
    a.sprite.setTexture(a.frames[a.moving ? Math.floor(a.anim * 7) % 2 : 0]);
  }

  /** Where he is, in tiles. */
  private pos(a: Actor): [number, number] {
    return [a.c + DX[a.dir] * a.p, a.r + DY[a.dir] * a.p];
  }

  /** Back to where they started, for a fresh try or after a catch. */
  private resetPositions(): void {
    Object.assign(this.hero, { c: 29, r: 19, p: 0, dir: 3, moving: true, anim: 0 });
    this.queued = -1;
    for (const g of this.guards) {
      Object.assign(g, { c: g.home[0], r: g.home[1], p: 0, dir: 1, moving: true, waitUntil: this.time.now + g.startDelay });
    }
    if (this.hasMeat) this.hasMeat = false;
    this.place(this.hero);
    this.guards.forEach((g) => this.place(g));
    this.redraw();
  }

  private resetRun(): void {
    this.pressed = [false, false, false];
    this.unlocked = false;
    this.hasMeat = false;
    this.lives = LIVES;
    this.resetPositions();
  }

  // ---------------------------------------------------------------- input

  /** 0 up, 1 right, 2 down, 3 left. He goes that way now if he can, or at the next opening. */
  private want(d: number): void {
    if (this.phase !== 'play') return;
    const h = this.hero;
    const opens = (dir: number) => this.open(h.c + DX[dir], h.r + DY[dir]);
    if (h.moving && d === h.dir) {
      this.queued = -1;
      return;
    }
    if (h.moving && h.p > 0 && d === (h.dir + 2) % 4) {
      // Turn round between two tiles: he's now heading back to the one he came from.
      Object.assign(h, { c: h.c + DX[h.dir], r: h.r + DY[h.dir], p: 1 - h.p, dir: d });
      this.queued = -1;
      return;
    }
    // Standing still, on a tile, or only just past an opening: take it now.
    if ((!h.moving || h.p < 0.3) && opens(d)) {
      Object.assign(h, { p: 0, dir: d, moving: true });
      this.queued = -1;
      return;
    }
    this.queued = h.moving ? d : -1;
  }

  // ---------------------------------------------------------------- the game

  update(_time: number, delta: number): void {
    if (this.phase !== 'play') return;
    const dt = Math.min(delta, 50) / 1000;
    // Held against a wall, the stick takes him the moment that way is open.
    if (!this.hero.moving && this.stickDir >= 0) this.want(this.stickDir);
    this.stepHero(dt);
    for (const g of this.guards) this.stepGuard(g, dt);
    this.place(this.hero);
    this.guards.forEach((g) => this.place(g));
    this.drawHint();
    const [hx, hy] = this.pos(this.hero);
    for (const g of this.guards) {
      const [gx, gy] = this.pos(g);
      if (Math.hypot(gx - hx, gy - hy) < 0.75) {
        this.caught();
        return;
      }
    }
  }

  private stepHero(dt: number): void {
    const h = this.hero;
    if (!h.moving) return;
    h.anim += dt;
    h.p += RUN * dt;
    while (h.p >= 1 && h.moving) {
      h.p -= 1;
      h.c += DX[h.dir];
      h.r += DY[h.dir];
      this.arrive();
      if (this.phase !== 'play') return;
      if (this.queued >= 0 && this.open(h.c + DX[this.queued], h.r + DY[this.queued])) {
        h.dir = this.queued;
        this.queued = -1;
      }
      if (!this.open(h.c + DX[h.dir], h.r + DY[h.dir])) {
        h.moving = false;
        h.p = 0;
      }
    }
  }

  /** He's in the middle of a tile: buttons, the sirloin, the door. */
  private arrive(): void {
    const t = this.cell(this.hero.c, this.hero.r);
    const b = ['1', '2', '3'].indexOf(t);
    if (b >= 0 && !this.pressed[b]) {
      this.pressed[b] = true;
      this.cameras.main.flash(120, 80, 200, 80);
      if (this.pressed.every(Boolean)) {
        this.unlocked = true;
        this.say('Click. The meat counter is open!');
      } else {
        this.say(`Click. ${this.pressed.filter(Boolean).length} of 3.`);
      }
      this.redraw();
    } else if (t === 'S' && this.unlocked && !this.hasMeat) {
      this.hasMeat = true;
      this.say('Got it! Now out the door!');
      this.redraw();
    } else if (t === 'D' && this.hasMeat) {
      this.win();
    }
  }

  private stepGuard(g: Guard, dt: number): void {
    if (this.time.now < g.waitUntil) return;
    g.anim += dt;
    g.p += (this.hasMeat ? WALK_HOT : WALK) * dt;
    while (g.p >= 1) {
      g.p -= 1;
      g.c += DX[g.dir];
      g.r += DY[g.dir];
      // Now and then he stops to look around, not quite sure where he's going.
      if (Math.random() < 0.035) g.waitUntil = this.time.now + 700;
      g.dir = this.choose(g);
    }
  }

  /** Which way a guard goes from the middle of a tile: never straight back, unless it must. */
  private choose(g: Guard): number {
    const ways = [0, 1, 2, 3].filter((d) => d !== (g.dir + 2) % 4 && this.guardOpen(g.c + DX[d], g.r + DY[d]));
    if (!ways.length) return (g.dir + 2) % 4;
    if (Math.random() > g.smart || g.aim === 'wander') return Phaser.Utils.Array.GetRandom(ways);
    const h = this.hero;
    const [tx, ty] = g.aim === 'him' ? [h.c, h.r] : [h.c + DX[h.dir] * 4, h.r + DY[h.dir] * 4];
    return ways.reduce((best, d) =>
      Math.hypot(g.c + DX[d] - tx, g.r + DY[d] - ty) < Math.hypot(g.c + DX[best] - tx, g.r + DY[best] - ty) ? d : best,
    );
  }

  private caught(): void {
    this.phase = 'caught';
    this.lives--;
    this.hasMeat = false;
    this.cameras.main.shake(250, 0.01);
    this.hero.sprite.setTint(0xff6060);
    this.redraw();
    const last = this.lives <= 0;
    this.say(last ? 'Caught! Hands where we can see them.' : 'Caught! He wriggles free and legs it back to the door.', true);
    this.time.delayedCall(1500, () => {
      this.hero.sprite.clearTint();
      this.banner.setVisible(false);
      if (last) {
        this.fails++;
        this.showCaught();
        return;
      }
      this.resetPositions();
      this.phase = 'play';
    });
  }

  private win(): void {
    this.phase = 'won';
    this.hero.moving = false;
    this.say('Out! With the sirloin!', true);
    this.time.delayedCall(1600, () => this.finish(WON));
  }

  /** Done, one way or the other: he has the sirloin, and the game goes back to Malmintori. */
  private finish(line: string): void {
    if (this.closing) return;
    this.closing = true;
    setFlag('shopRunDone');
    give('sirloin');
    save();
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.events.emit('overlay-closed', line);
      this.scene.stop();
    });
  }

  // ---------------------------------------------------------------- drawing state

  private say(line: string, big = false): void {
    this.banner.setText(line).setFontSize(big ? 20 : 13).setVisible(true);
    this.banner.setY(big ? STAGE_H / 2 : OY + TILE * 4.5);
    this.time.delayedCall(big ? 1500 : 1300, () => {
      if (this.banner.text === line) this.banner.setVisible(false);
    });
  }

  private redraw(): void {
    const b = this.buttonsG.clear();
    ['1', '2', '3'].forEach((t, i) => {
      const r = MAZE.findIndex((row) => row.includes(t));
      const [x, y] = this.at(MAZE[r].indexOf(t), r);
      b.fillStyle(0xf2c933, 1).fillCircle(x, y, 5.5);
      b.lineStyle(1, 0x1b1726, 1).strokeCircle(x, y, 5.5);
      b.fillStyle(this.pressed[i] ? 0x5fbf4f : 0xd6402f, 1).fillCircle(x, y, 3.6);
      b.fillStyle(0xffffff, 0.5).fillCircle(x - 1.2, y - 1.2, 1);
    });
    // The counter: locked with three lamps (one for each button), or open down the middle.
    const k = this.counterG.clear();
    const [cx, cy] = [OX + COUNTER.c * TILE, OY + COUNTER.r * TILE];
    if (this.unlocked) {
      k.fillStyle(0xd8d2c2, 1).fillRect(cx + TILE + 1, cy, TILE - 2, COUNTER.h * TILE);
    } else {
      k.fillStyle(0x1b1726, 0.85).fillRect(cx + 4, cy + COUNTER.h * TILE - 9, COUNTER.w * TILE - 8, 6);
      this.pressed.forEach((p, i) => k.fillStyle(p ? 0x5fbf4f : 0xd6402f, 1).fillCircle(cx + 10 + i * 8, cy + COUNTER.h * TILE - 6, 1.8));
    }
    const [sx, sy] = this.at(15, 10);
    this.sirloin.setVisible(!this.hasMeat).setPosition(sx, sy).setAlpha(this.unlocked ? 1 : 0.9);

    const done = this.pressed.filter(Boolean).length;
    this.status.setText(
      [
        `Buttons: ${done} of 3`,
        this.unlocked ? 'Meat counter: open' : 'Meat counter: locked',
        this.hasMeat ? 'Sirloin: got it!\nNow out the door!' : this.unlocked ? 'Grab the sirloin!' : 'Press the red buttons\nin the corners.',
      ].join('\n'),
    );
    this.livesIcons.forEach((icon, i) => icon.setAlpha(i < this.lives ? 1 : 0.2));
  }

  /** An arrow on him for a turn he's waiting to make. */
  private drawHint(): void {
    const g = this.hintG.clear();
    if (this.queued < 0) return;
    const h = this.hero;
    const nd = this.queued;
    const [x, y] = this.at(...this.pos(h));
    const [ax, ay] = [x + DX[nd] * 10, y + DY[nd] * 10];
    g.fillStyle(0xe0a84a, 1);
    const [px, py] = [-DY[nd], DX[nd]];
    g.fillTriangle(ax + DX[nd] * 4, ay + DY[nd] * 4, ax + px * 3.5, ay + py * 3.5, ax - px * 3.5, ay - py * 3.5);
  }

  // ---------------------------------------------------------------- panels

  private clearPanel(): void {
    this.panel.forEach((o) => o.destroy());
    this.panel = [];
  }

  private showPanel(title: string, body: string, buttons: { label: string; run: () => void }[]): void {
    this.clearPanel();
    const w = 300;
    const h = 150;
    const x = STAGE_W / 2 - w / 2;
    const y = STAGE_H / 2 - h / 2;
    const bg = this.add.graphics().setDepth(30);
    bg.fillStyle(0x000000, 0.45).fillRect(0, 0, STAGE_W, STAGE_H);
    bg.fillStyle(0x1b1726, 0.97).fillRoundedRect(x, y, w, h, 8);
    bg.lineStyle(1.5, 0x4b4366, 1).strokeRoundedRect(x, y, w, h, 8);
    const t = this.text(STAGE_W / 2, y + 12, title, 16, COLORS.speech).setOrigin(0.5, 0).setDepth(31);
    const b = this.text(STAGE_W / 2, y + 36, body, 10, COLORS.text)
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setWordWrapWidth(w - 30)
      .setLineSpacing(2)
      .setDepth(31);
    this.panel.push(bg, t, b);
    const bw = 110;
    const gap = 14;
    const total = buttons.length * bw + (buttons.length - 1) * gap;
    buttons.forEach((btn, i) => {
      const bx = STAGE_W / 2 - total / 2 + i * (bw + gap);
      const by = y + h - 34;
      const rect = this.add
        .rectangle(bx, by, bw, 24, i === 0 ? 0xe0a84a : 0x2e2840)
        .setOrigin(0)
        .setStrokeStyle(1, 0x4b4366)
        .setDepth(31)
        .setInteractive({ useHandCursor: true });
      const label = this.text(bx + bw / 2, by + 12, btn.label, 11, i === 0 ? COLORS.textOn : COLORS.text)
        .setOrigin(0.5)
        .setDepth(32);
      rect.on('pointerdown', () => {
        this.clearPanel();
        btn.run();
      });
      this.panel.push(rect, label);
    });
  }

  private showIntro(): void {
    this.phase = 'intro';
    this.showPanel(
      'The shop run',
      "Spectrum's meat counter is locked. Press the three red buttons in the corners to open it, grab the sirloin from the middle, and get out the door. Mind the Securinators.",
      [{ label: 'Go!', run: () => this.start() }],
    );
  }

  private showCaught(): void {
    this.phase = 'over';
    this.showPanel(
      'Caught!',
      'The Securinators walk him to the door, and he walks straight back in when they turn round. Try again, or skip it: he gets the sirloin either way.',
      [
        { label: 'Try again', run: () => this.start() },
        { label: 'Skip it', run: () => this.finish(SKIPPED) },
      ],
    );
  }

  private start(): void {
    this.resetRun();
    this.phase = 'play';
  }
}
