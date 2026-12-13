import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { asset } from '../assets';
import { FONT } from '../ui';
import { makeFxTextures } from './weather';

// The bus from Malmi to Kallio, at the end of the Malmintori act (story.md): a short interlude
// instead of a bus stop scene. First Hämeentie from above in the rain, Paavalinkirkko's brick
// tower on the right, with the bus driving up it and the camera following; then inside, the
// player at the window with his cheek in his palm while the street goes past. About ten
// seconds. Skip › (or Esc) skips it. Opened from the Malmintori ending (rooms.ts); when it
// closes, the game goes on at Piritori, and the player says LINE there.

const LINE = "Kallio. Iltakoulu's up on Vaasankatu.";

/** Hämeentie from above is 640 wide on the stage and this tall: the camera pans up it. */
const AERIAL_H = 1147;
/** Where the camera looks first and last (the middle of the screen, on the painting). */
const PAN: [number, number] = [AERIAL_H - STAGE_H / 2, 385];
/** The bus's way up the right-hand lanes, from below the picture to the junction by the church. */
const ROUTE: [number, number][] = [
  [334, 1240],
  [318, 1150],
  [292, 1000],
  [262, 850],
  [226, 700],
  [176, 580],
  [142, 505],
  [120, 462],
];
/** How tall the bus is on the stage near the bottom of the painting and up at the junction. */
const BUS_H: [number, number] = [100, 44];
/** The bus picture already leans this way (degrees): the road's own lean is added to it. */
const BUS_LEAN = -15;

const AERIAL_MS = 5600;
const INSIDE_MS = 4800;

/** Inside: the window's opening on the stage, and how far the street slides past it. */
const WINDOW = { x: 0, y: 0, w: 576, h: 214 };

export class BusScene extends Phaser.Scene {
  private closing = false;
  /** Rain drops, kept in screen coordinates and placed on the camera's view each frame. */
  private rain: { img: Phaser.GameObjects.Image; sx: number; sy: number; speed: number }[] = [];
  /** The top of the camera's view on the stage (the camera pans; the rain and Skip › stay put). */
  private viewTop = 0;
  private skipBtn: Phaser.GameObjects.Text | null = null;
  /** Everything in the first shot, cleared away when the scene cuts inside. */
  private aerial: Phaser.GameObjects.GameObject[] = [];
  private drops: { x: number; y: number; r: number; v: number }[] = [];
  private dropsG: Phaser.GameObjects.Graphics | null = null;
  private interior: Phaser.GameObjects.Image | null = null;
  private street: Phaser.GameObjects.Image | null = null;
  private t0 = 0;

  constructor() {
    super('bus');
  }

  init(): void {
    this.closing = false;
    this.rain = [];
    this.viewTop = 0;
    this.skipBtn = null;
    this.aerial = [];
    this.drops = [];
    this.dropsG = null;
    this.interior = null;
    this.street = null;
  }

  preload(): void {
    const files: [string, string][] = [
      ['bus-hameentie', 'bus-hameentie.jpg'],
      ['bus-bus', 'bus-bus.png'],
      ['bus-inside', 'bus-inside.png'],
      ['bus-window', 'bus-window.jpg'],
    ];
    for (const [key, file] of files) if (!this.textures.exists(key)) this.load.image(key, asset(file));
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.setBackgroundColor('#000000');
    makeFxTextures(this);
    this.makeGlow();

    // ---- Hämeentie from above, the camera following the bus up it.
    const street = this.add.image(0, 0, 'bus-hameentie').setOrigin(0).setDisplaySize(STAGE_W, AERIAL_H);
    const bus = this.add.image(ROUTE[0][0], ROUTE[0][1], 'bus-bus').setDepth(2);
    this.aerial.push(street, bus);
    const xs = ROUTE.map((p) => p[0]);
    const ys = ROUTE.map((p) => p[1]);
    const placeBus = (u: number) => {
      const x = Phaser.Math.Interpolation.CatmullRom(xs, u);
      const y = Phaser.Math.Interpolation.CatmullRom(ys, u);
      const ahead = Math.min(1, u + 0.02);
      const ax = Phaser.Math.Interpolation.CatmullRom(xs, ahead) - x;
      const ay = Phaser.Math.Interpolation.CatmullRom(ys, ahead) - y;
      const far = Phaser.Math.Clamp((ROUTE[0][1] - y) / (ROUTE[0][1] - ROUTE[ROUTE.length - 1][1]), 0, 1);
      const h = Phaser.Math.Linear(BUS_H[0], BUS_H[1], far);
      bus.setPosition(x, y).setScale(h / bus.height);
      if (ax || ay) bus.setAngle(Phaser.Math.RadToDeg(Math.atan2(ax, -ay)) - BUS_LEAN);
    };
    placeBus(0);
    const look = { y: PAN[0] };
    cam.centerOn(STAGE_W / 2, look.y);
    this.viewTop = look.y - STAGE_H / 2;
    this.tweens.add({
      targets: look,
      y: PAN[1],
      duration: AERIAL_MS,
      ease: 'Sine.InOut',
      onUpdate: () => {
        cam.centerOn(STAGE_W / 2, look.y);
        this.viewTop = look.y - STAGE_H / 2;
      },
    });
    const drive = { u: 0 };
    this.tweens.add({ targets: drive, u: 1, duration: AERIAL_MS + 300, ease: 'Sine.Out', onUpdate: () => placeBus(drive.u) });
    this.makeRain();

    // Skip ›, as in the intro.
    const skip = this.add
      .text(STAGE_W - 12, 10, 'Skip  ›', { fontFamily: FONT, fontSize: '12px', color: '#e8e2d0' })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1))
      .setOrigin(1, 0)
      .setDepth(100)
      .setAlpha(0.55)
      .setInteractive({ useHandCursor: true });
    this.skipBtn = skip;
    skip.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.close(250));
    skip.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => skip.setAlpha(1));
    skip.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => skip.setAlpha(0.55));
    this.input.keyboard?.on('keydown-ESC', () => this.close(250));

    cam.fadeIn(600, 0, 0, 0);
    this.time.delayedCall(AERIAL_MS - 400, () => {
      if (this.closing) return;
      cam.fadeOut(400, 0, 0, 0);
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        if (this.closing) return;
        this.goInside();
        cam.fadeIn(400, 0, 0, 0);
        this.time.delayedCall(INSIDE_MS, () => this.close(700));
      });
    });
  }

  /** A soft round light, for the street lamps sweeping through the bus. */
  private makeGlow(): void {
    if (this.textures.exists('fx-glow')) return;
    const t = this.textures.createCanvas('fx-glow', 128, 128);
    if (!t) return;
    const c = t.getContext();
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,214,150,1)');
    g.addColorStop(1, 'rgba(255,214,150,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    t.refresh();
  }

  /** Rain over the whole screen, falling a little to the left, whatever the camera does. */
  private makeRain(): void {
    for (let i = 0; i < 80; i++) {
      const [sx, sy] = [Math.random() * STAGE_W, Math.random() * STAGE_H];
      const img = this.add
        .image(sx, this.viewTop + sy, 'fx-streak')
        .setDepth(50)
        .setAngle(6)
        .setAlpha(0.18 + Math.random() * 0.25)
        .setDisplaySize(1, 10 + Math.random() * 10);
      this.rain.push({ img, sx, sy, speed: 380 + Math.random() * 220 });
      this.aerial.push(img);
    }
  }

  // ---------------------------------------------------------------- inside

  private goInside(): void {
    const cam = this.cameras.main;
    this.tweens.killAll();
    this.aerial.forEach((o) => o.destroy());
    this.aerial = [];
    this.rain = [];
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    this.viewTop = 0;
    this.t0 = this.time.now;

    // The street behind the window, sliding past (the bus goes left, so the street goes right).
    this.street = this.add.image(0, 0, 'bus-window').setOrigin(0, 0).setDepth(0);
    const sw = this.street.width / RENDER_SCALE;
    const sh = this.street.height / RENDER_SCALE;
    this.street.setDisplaySize(sw, sh).setPosition(WINDOW.w - sw, -8);
    this.tweens.add({ targets: this.street, x: 0, duration: INSIDE_MS + 800, ease: 'Linear' });

    // Raindrops on the glass, creeping down, and a lamp's glow sweeping past now and then.
    this.dropsG = this.add.graphics().setDepth(1);
    for (let i = 0; i < 70; i++) this.drops.push(this.newDrop(true));
    const sweep = () => {
      if (this.closing) return;
      const glow = this.add
        .image(-80, 60 + Math.random() * 60, 'fx-glow')
        .setDepth(3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.22)
        .setDisplaySize(260, 200);
      this.tweens.add({ targets: glow, x: STAGE_W + 120, duration: 1300, ease: 'Linear', onComplete: () => glow.destroy() });
    };
    sweep();
    this.time.addEvent({ delay: 1500, loop: true, callback: sweep });

    this.interior = this.add.image(0, 0, 'bus-inside').setOrigin(0).setDisplaySize(STAGE_W, STAGE_H).setDepth(2);
  }

  private newDrop(anywhere: boolean): { x: number; y: number; r: number; v: number } {
    return {
      x: WINDOW.x + Math.random() * WINDOW.w,
      y: anywhere ? WINDOW.y + Math.random() * WINDOW.h : WINDOW.y - 4,
      r: 0.5 + Math.random() * 1.1,
      v: Math.random() < 0.25 ? 18 + Math.random() * 40 : 0,
    };
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.skipBtn?.setY(this.viewTop + 10);
    for (const d of this.rain) {
      d.sy += d.speed * dt;
      d.sx -= d.speed * dt * 0.1;
      if (d.sy > STAGE_H + 20) [d.sx, d.sy] = [Math.random() * (STAGE_W + 40), -20];
      d.img.setPosition(d.sx, this.viewTop + d.sy);
    }
    if (this.dropsG) {
      // The bus judders a little on the cobbles and rails.
      const t = (time - this.t0) / 1000;
      const jy = Math.sin(t * 23) * 0.35 + Math.sin(t * 7.3) * 0.25;
      this.interior?.setY(jy);
      if (this.street) this.street.y = -8 + jy * 0.5;
      const g = this.dropsG.clear();
      for (let i = 0; i < this.drops.length; i++) {
        const d = this.drops[i];
        if (d.v) {
          d.y += d.v * dt;
          d.x -= d.v * dt * 0.15;
          g.lineStyle(d.r, 0xdce8f2, 0.35).lineBetween(d.x, d.y - 6, d.x, d.y);
        }
        g.fillStyle(0xdce8f2, 0.45).fillCircle(d.x, d.y + jy, d.r);
        if (d.y > WINDOW.y + WINDOW.h) this.drops[i] = this.newDrop(false);
      }
    }
  }

  private close(ms: number): void {
    if (this.closing) return;
    this.closing = true;
    const cam = this.cameras.main;
    cam.off(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE);
    cam.fade(ms, 0, 0, 0, true);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.events.emit('overlay-closed', LINE);
      this.scene.stop();
    });
  }
}
