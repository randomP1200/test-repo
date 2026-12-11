import Phaser from 'phaser';
import { STAGE_W, STAGE_H, ROOM_H, RENDER_SCALE } from '../config';
import { ROOMS } from '../data/rooms';
import { ITEMS } from '../data/items';
import { state, save, resetState, hadSave, flag } from '../state';
import type { Hotspot, Point, Reaction, Room } from '../types';

const DEFAULT_LOOK = ['Nothing special about it.', "It's exactly what it looks like."];
const DEFAULT_USE = ["I can't think of anything to do with that.", 'Nothing happens.', "I'd rather not."];
const HINT = 'Tap to walk or look  ·  double-tap to use  ·  drag items onto things';

const COLORS = {
  panel: 0x1b1726,
  button: 0x2e2840,
  buttonOn: 0xe0a84a,
  edge: 0x4b4366,
  text: '#e8e2d0',
  textOn: '#1b1726',
  sentence: '#9fd3ff',
  speech: '#ffd37a',
};

const FONT = 'Georgia, "Times New Roman", serif';
const HERO_FIGURE_H = 300; // figure height inside a hero.png frame
const HERO_FOOT_PAD = 3; // empty pixels under the feet in each frame
const HERO_IDLE = 8;
const STRIDE = 1.15; // body heights walked per second
const INV_SLOTS = 8;
const DOUBLE_TAP_MS = 320;
const HINT_MS = 3000;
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
  message?: string;
  fresh?: boolean;
}

export class RoomScene extends Phaser.Scene {
  private room!: Room;
  private bg!: Phaser.GameObjects.Graphics;
  private hero!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Ellipse;
  private debugG: Phaser.GameObjects.Graphics | null = null;

  private pos = { x: 0, y: 0 };
  private target = { x: 0, y: 0 };
  private facing = 1;
  private moving = false;
  private pending: Pending | null = null;
  private leaving = false;

  private hovered: Hotspot | null = null;
  private lastTap: { hotspot: Hotspot; at: number } | null = null;
  private dragItem: string | null = null;
  private ghost: Phaser.GameObjects.Text | null = null;
  private hintUntil = 0;
  private hintG!: Phaser.GameObjects.Graphics;
  private hintLabels: Phaser.GameObjects.Text[] = [];

  private sentence!: Phaser.GameObjects.Text;
  private speech!: Phaser.GameObjects.Text;
  private speechUntil = 0;
  private invObjects: Phaser.GameObjects.GameObject[] = [];
  private restartLabel!: Phaser.GameObjects.Text;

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
  }

  preload(): void {
    this.load.spritesheet('hero', 'assets/hero.png', { frameWidth: 146, frameHeight: 306 });
    for (const r of Object.values(ROOMS)) {
      if (r.background) this.load.image(`bg-${r.background}`, `assets/${r.background}.jpg`);
    }
  }

  create(): void {
    this.room = ROOMS[state.room] ?? ROOMS.tube;

    // Draw everything on a 640x360 stage; the 2x camera keeps it sharp.
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    cam.setBackgroundColor('#000000');

    if (this.room.background) {
      this.add.image(0, 0, `bg-${this.room.background}`).setOrigin(0).setDisplaySize(STAGE_W, ROOM_H).setDepth(0);
    }
    this.bg = this.add.graphics().setDepth(1);

    if (!this.anims.exists('walk')) {
      this.anims.create({
        key: 'walk',
        frames: this.anims.generateFrameNumbers('hero', { start: 0, end: 7 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    this.shadow = this.add.ellipse(0, 0, 10, 3, 0x000000, 0.35);
    this.hero = this.add.sprite(0, 0, 'hero', HERO_IDLE).setOrigin(0.5, 1 - HERO_FOOT_PAD / 306);
    if (new URLSearchParams(location.search).has('debug')) this.debugG = this.add.graphics().setDepth(50);

    const [sx, sy] = this.initData.spawn ?? this.room.spawn;
    this.pos = { x: sx, y: sy };
    this.target = { x: sx, y: sy };
    this.facing = sx > STAGE_W / 2 ? -1 : 1;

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
      this.hovered = p.worldY < ROOM_H ? this.hit(p.worldX, p.worldY) : null;
      this.updateSentence();
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.showHints());
    this.input.on('gameout', () => {
      this.hovered = null;
      this.updateSentence();
    });

    cam.fadeIn(250, 0, 0, 0);

    if (this.initData.message) this.say(this.initData.message);
    else if (this.room.intro && (this.initData.fresh || (!hadSave && !this.initData.spawn))) {
      this.say(this.room.intro);
    }
  }

  // ---------------------------------------------------------------- input

  private onRoomTap(p: Phaser.Input.Pointer): void {
    if (this.leaving || p.worldY >= ROOM_H) return;
    if (Math.hypot(p.worldX - HELP.x, p.worldY - HELP.y) <= HELP.r + 4) return; // the "?" button
    const h = this.hit(p.worldX, p.worldY);
    const now = this.time.now;
    this.hovered = h;
    if (!h) {
      this.pending = null;
      this.lastTap = null;
      this.walkTo(p.worldX, p.worldY);
    } else if (h.exit) {
      // Exits work on a single tap: it's just walking somewhere.
      this.pending = { hotspot: h, action: 'use', readyAt: 0 };
      this.walkTo(h.stand[0], h.stand[1]);
    } else {
      const double = this.lastTap?.hotspot === h && now - this.lastTap.at < DOUBLE_TAP_MS;
      this.pending = double
        ? { hotspot: h, action: 'use', readyAt: 0 }
        : { hotspot: h, action: 'look', readyAt: now + DOUBLE_TAP_MS };
      this.lastTap = double ? null : { hotspot: h, at: now };
      this.walkTo(h.stand[0], h.stand[1]);
    }
    this.updateSentence();
  }

  private hit(x: number, y: number): Hotspot | null {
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
    this.target.x = Phaser.Math.Clamp(x, lo, hi);
    this.target.y = ty;
  }

  // ---------------------------------------------------------------- actions

  private perform({ hotspot: h, action, item }: Pending): void {
    this.facing = h.area[0] + h.area[2] / 2 >= this.pos.x ? 1 : -1;
    let reaction: Reaction | undefined;

    if (action === 'item' && item) {
      reaction = h.useItem?.[item] ?? `I don't think the ${ITEMS[item].name} works on the ${h.name}.`;
    } else if (h.exit) {
      this.goToRoom(h.exit.to, h.exit.at);
      return;
    } else if (action === 'look') {
      reaction = h.look ?? Phaser.Utils.Array.GetRandom(DEFAULT_LOOK);
    } else {
      reaction = h.use ?? Phaser.Utils.Array.GetRandom(DEFAULT_USE);
    }

    const line = typeof reaction === 'function' ? reaction() : reaction;
    save();
    this.refreshPanel();
    this.updateSentence();
    this.say(line);
  }

  private goToRoom(to: string, at: Point): void {
    this.leaving = true;
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      state.room = to;
      save();
      this.scene.restart({ spawn: at } satisfies SceneData);
    });
  }

  private say(line: string): void {
    this.speech.setText(line);
    this.speechUntil = this.time.now + 1800 + line.length * 55;
  }

  // ---------------------------------------------------------------- panel

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1));
  }

  private buildPanel(): void {
    this.add.rectangle(0, ROOM_H, STAGE_W, STAGE_H - ROOM_H, COLORS.panel).setOrigin(0).setDepth(90);
    this.add.rectangle(0, ROOM_H, STAGE_W, 2, COLORS.edge).setOrigin(0).setDepth(90);

    this.sentence = this.text(10, ROOM_H + 7, '', 14, COLORS.sentence).setDepth(91);

    this.restartLabel = this.text(STAGE_W - 10, ROOM_H + 7, 'Restart', 13, COLORS.text)
      .setOrigin(1, 0)
      .setAlpha(0.6)
      .setDepth(91)
      .setInteractive({ useHandCursor: true });
    this.restartLabel.on('pointerdown', () => {
      resetState();
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () =>
        this.scene.restart({ fresh: true } satisfies SceneData),
      );
    });

    this.refreshPanel();
    this.updateSentence();
  }

  private slotRect(i: number): [number, number, number, number] {
    return [8 + i * 78.5, ROOM_H + 30, 74, 52];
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
        .setStrokeStyle(1.5, COLORS.edge, id ? 1 : 0.4)
        .setDepth(91);
      this.invObjects.push(box);
      if (!id) continue;
      const label = this.text(x + w / 2, y + h / 2, ITEMS[id].name, 13, COLORS.text)
        .setOrigin(0.5)
        .setAlign('center')
        .setWordWrapWidth(w - 8)
        .setDepth(92);
      this.invObjects.push(label);
      this.makeDraggable(box, id);
    }

    this.restartLabel.setAlpha(flag('won') ? 1 : 0.6).setColor(flag('won') ? COLORS.speech : COLORS.text);
  }

  /** Tap an item to look at it; drag it onto something to use it there. */
  private makeDraggable(box: Phaser.GameObjects.Rectangle, id: string): void {
    box.setInteractive({ useHandCursor: true, draggable: true });
    box.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragItem || Math.hypot(p.upX - p.downX, p.upY - p.downY) > 12) return;
      this.say(ITEMS[id].look);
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
      this.hovered = p.worldY < ROOM_H ? this.hit(p.worldX, p.worldY) : null;
      this.updateSentence();
    });
    box.on('dragend', (p: Phaser.Input.Pointer) => {
      this.ghost?.destroy();
      this.ghost = null;
      this.dragItem = null;
      box.setFillStyle(COLORS.button, 1);
      if (this.leaving) return;
      if (p.worldY < ROOM_H) {
        const h = this.hit(p.worldX, p.worldY);
        if (h) {
          this.pending = { hotspot: h, action: 'item', item: id, readyAt: 0 };
          this.lastTap = null;
          this.walkTo(h.stand[0], h.stand[1]);
        }
      } else {
        const other = state.inventory.find((_, i) => {
          const [x, y, w, h] = this.slotRect(i);
          return p.worldX >= x && p.worldX <= x + w && p.worldY >= y && p.worldY <= y + h;
        });
        if (other && other !== id) this.say("Those two don't go together.");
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
    this.text(HELP.x, HELP.y + 0.5, '?', 15, COLORS.speech).setOrigin(0.5).setDepth(96);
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

  private visibleHotspots(): Hotspot[] {
    return this.room.hotspots.filter((h) => !h.visible || h.visible());
  }

  private hotspotCenter(h: Hotspot): [number, number] {
    const [x, y, w, hh] = h.area;
    return [Phaser.Math.Clamp(x + w / 2, 10, STAGE_W - 10), Phaser.Math.Clamp(y + hh / 2, 10, ROOM_H - 10)];
  }

  private updateSentence(): void {
    const target = this.hovered ?? this.pending?.hotspot ?? null;
    let s: string;
    if (this.dragItem) {
      s = `Use ${ITEMS[this.dragItem].name} on ${target ? target.name : '…'}`;
    } else if (target) {
      s = target.exit ? `Go to ${target.name}` : target.name[0].toUpperCase() + target.name.slice(1);
    } else {
      s = HINT;
    }
    this.sentence.setText(s).setAlpha(target || this.dragItem ? 1 : 0.55);
  }

  // ---------------------------------------------------------------- frame

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const dx = this.target.x - this.pos.x;
    const dy = this.target.y - this.pos.y;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      const step = Math.min(this.heroHeight() * STRIDE * dt, d);
      this.pos.x += (dx / d) * step;
      this.pos.y += (dy / d) * step;
      if (Math.abs(dx) > 1) this.facing = dx > 0 ? 1 : -1;
      this.moving = true;
    } else {
      this.moving = false;
      if (this.pending && !this.leaving && this.time.now >= this.pending.readyAt) {
        const p = this.pending;
        this.pending = null;
        this.perform(p);
      }
    }

    this.bg.clear();
    this.room.draw?.(this.bg, time);
    this.drawPlayer();
    this.drawHints(time);

    // Speech floats above the player's head and stays on screen.
    const headY = this.pos.y - this.heroHeight();
    this.speech.setVisible(this.time.now < this.speechUntil);
    this.speech.setPosition(
      Phaser.Math.Clamp(this.pos.x, 160, STAGE_W - 160),
      Math.max(this.speech.height + 4, headY - 6),
    );

    if (this.debugG) {
      this.debugG.clear();
      this.debugG.lineStyle(1, 0x00ff88, 0.9);
      for (const h of this.room.hotspots) {
        if (h.visible && !h.visible()) continue;
        this.debugG.strokeRect(...h.area);
      }
      const w = this.room.walk;
      this.debugG.lineStyle(1, 0xff4488, 0.9).strokeRect(w.left, w.top, w.right - w.left, w.bottom - w.top);
      if (this.room.bounds) {
        const [tl, tr] = this.room.bounds(w.top);
        const [bl, br] = this.room.bounds(w.bottom);
        this.debugG
          .lineStyle(1, 0xffdd00, 0.9)
          .lineBetween(tl, w.top, bl, w.bottom)
          .lineBetween(tr, w.top, br, w.bottom);
      }
    }
  }

  /** How tall the hero is drawn where he stands: further away (higher up the floor) is smaller. */
  private heroHeight(): number {
    const p = this.room.perspective;
    if (p) return Math.max(20, p.scale * (this.pos.y - p.horizon));
    const w = this.room.walk;
    return 62 * (1.05 + ((this.pos.y - w.top) / (w.bottom - w.top)) * 0.4);
  }

  private drawPlayer(): void {
    const h = this.heroHeight();
    const { x, y } = this.pos;
    const depth = 10 + y / 1000;
    this.hero.setPosition(x, y).setScale(h / HERO_FIGURE_H).setFlipX(this.facing < 0).setDepth(depth);
    this.shadow.setPosition(x, y).setSize(h * 0.42, h * 0.07).setDepth(depth - 0.0001);
    if (this.moving) {
      if (!this.hero.anims.isPlaying) this.hero.play('walk');
    } else if (this.hero.anims.isPlaying || String(this.hero.frame.name) !== String(HERO_IDLE)) {
      this.hero.stop();
      this.hero.setFrame(HERO_IDLE);
    }
  }
}
