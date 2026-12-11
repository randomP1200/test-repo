import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { COLORS, FONT } from '../ui';
import { asset } from '../assets';
import { queueGameAssets } from './RoomScene';

// The opening: the Earth in space, then a dive down through Europe, the Nordics, southern
// Finland, Helsinki and Malmi, through the rain clouds to Malmi station, and in through the
// roof of the tube on the right of the station building. RoomScene takes over inside the
// tube, where the player's phone buzzes.
//
// Every picture is the same view at a different width: looking straight down at the middle
// of the tube's roof, north up (an orthographic projection centred there). So one number,
// how many kilometres the screen is across, drives the whole dive. The globe is a shader
// (WebGL only; with the Canvas renderer the dive starts at the Nordics). The levels are
// paintings, each fading in over the one before as it grows.
//
// ?intro plays the intro even with a saved game. ?intro=7.5 stops it 7.5 seconds in.

const DEG = Math.PI / 180;
/** The middle of the tube's roof. */
const TARGET = { lat: 60.25053, lon: 25.01147 };
/** Where the sun is overhead: mid-October, 18:47 in Helsinki, just after sunset in Malmi. */
const SUN = { lat: -8.5, lon: -56.75 };
/** Where the globe faces at first, before it turns to Malmi. */
const START = { lat: 34, lon: -14 };
const EARTH_R = 6371;
/** The tube runs this far below the horizontal on a north-up view; the last painting has it level. */
const TUBE_TURN = 41 * DEG;

/** How wide the view is (km) at each moment (s). Smoothly joined in between. */
const ZOOM: [number, number][] = [
  [0, 36000],
  [2.6, 9000], // Europe; the globe has turned to face Malmi
  [3.8, 2600], // the Nordics
  [4.9, 640], // southern Finland
  [5.8, 150],
  [6.8, 34], // Helsinki
  [7.9, 6], // Malmi
  [9.3, 0.2], // through the clouds: Malmi station
  [10.4, 0.055], // the tube's roof
  [11.2, 0.016], // through it
];
const SPIN_END = ZOOM[1][0];
const END = ZOOM[ZOOM.length - 1][0];

interface Level {
  key: string;
  file: string;
  /** How many km the painting is across. */
  w: number;
  /** Fades in while it grows from this much of the screen's width to that much. */
  fade: [number, number];
  /** Covers the whole screen, edges and all, once it is this many screen widths across. */
  covers: number;
  /** Painted turned by this much (the tube level), so it's turned back on screen. */
  turn?: number;
}

const LEVELS: Level[] = [
  { key: 'intro-l2', file: 'intro-l2.webp', w: 3000, fade: [0.3, 0.8], covers: 1.25 },
  { key: 'intro-l3', file: 'intro-l3.webp', w: 750, fade: [0.35, 0.8], covers: 1.25 },
  { key: 'intro-l4', file: 'intro-l4.webp', w: 180, fade: [0.35, 0.8], covers: 1.25 },
  { key: 'intro-l5', file: 'intro-l5.webp', w: 40, fade: [0.35, 0.8], covers: 1.25 },
  { key: 'intro-l6', file: 'intro-l6.webp', w: 7, fade: [0.35, 0.8], covers: 1.25 },
  // Swapped in while the clouds hide everything, so it needs no soft edges.
  { key: 'intro-l7', file: 'intro-l7.jpg', w: 0.22, fade: [0.22, 0.23], covers: 1.0 },
  { key: 'intro-l8', file: 'intro-l8.webp', w: 0.06, fade: [0.4, 0.85], covers: 1.25, turn: TUBE_TURN },
];
const PAINT_W = 2048; // the paintings' width in pixels

/** Captions, shown while the view is between `from` and `to` km across. */
const CAPTIONS = [
  { text: 'Europe', from: 20000, to: 4200 },
  { text: 'The Nordics', from: 4200, to: 1000 },
  { text: 'Southern Finland', from: 1000, to: 230 },
  { text: 'Helsinki', from: 70, to: 14 },
  { text: 'Malmi', from: 11, to: 2.6 },
  { text: 'Malmi station', sub: 'Wednesday, 18:47', from: 0.24, to: 0.07 },
];

const FOG = 0x262a31;
/** The camera's height, in view widths: sets how fast the clouds come up at it. */
const CAM_H = 0.9;

const GLOBE_FRAG = `
#pragma phaserTemplate(shaderName)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uDay;
uniform sampler2D uLights;
uniform vec2 uHalf;   // half the view's width and height, in Earth radii
uniform vec3 uE;      // the view's right, up and towards-the-viewer directions, in Earth coordinates
uniform vec3 uN;
uniform vec3 uU;
uniform vec3 uSun;
uniform float uFade;
varying vec2 outTexCoord;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 q = (outTexCoord * 2.0 - 1.0) * uHalf;
  float r2 = dot(q, q);
  vec3 col;
  if (r2 < 1.0) {
    float z = sqrt(1.0 - r2);
    vec3 p = q.x * uE + q.y * uN + z * uU;
    float lat = asin(clamp(p.z, -1.0, 1.0));
    float lon = atan(p.y, p.x);
    vec2 tc = vec2(lon / 6.2831853 + 0.5, lat / 3.1415927 + 0.5);
    vec3 day = texture2D(uDay, tc).rgb;
    float lights = texture2D(uLights, tc).r;
    // The same light as the references the paintings were made from: dusk at Malmi.
    float d = dot(p, uSun);
    float lit = smoothstep(-0.10, 0.14, d);
    col = day * vec3(0.10, 0.12, 0.20) * 0.55 * (1.0 - lit) + day * (0.10 + 0.95 * lit);
    float g = (d + 0.015) / 0.055;
    col += exp(-g * g) * vec3(0.55, 0.26, 0.10) * 0.235 * (0.6 + 0.4 * lit);
    col += (1.0 - smoothstep(-0.16, 0.04, d)) * pow(lights, 1.4) * vec3(1.0, 0.77, 0.47) * 1.1;
    float rim = pow(1.0 - z, 3.0);
    col = mix(col, vec3(0.32, 0.5, 0.9) * (0.08 + 0.7 * lit), 0.55 * rim);
  } else {
    float r = sqrt(r2);
    vec2 dir = q / r;
    float limb = dot(dir.x * uE + dir.y * uN, uSun);
    float glow = exp(-(r - 1.0) * 40.0) * smoothstep(-0.35, 0.4, limb);
    vec2 px = floor(outTexCoord * vec2(${STAGE_W * RENDER_SCALE}.0, ${STAGE_H * RENDER_SCALE}.0));
    float star = step(0.9965, hash(px)) * (0.35 + 0.65 * hash(px + 7.0));
    col = vec3(star) * 0.8 + vec3(0.30, 0.50, 1.0) * glow * 0.9;
  }
  gl_FragColor = vec4(col * uFade, 1.0);
}
`;

type Vec3 = [number, number, number];

const unit = (lat: number, lon: number): Vec3 => [
  Math.cos(lat * DEG) * Math.cos(lon * DEG),
  Math.cos(lat * DEG) * Math.sin(lon * DEG),
  Math.sin(lat * DEG),
];

function slerp(a: Vec3, b: Vec3, s: number): Vec3 {
  const om = Math.acos(Phaser.Math.Clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  if (om < 1e-6) return b;
  const k1 = Math.sin((1 - s) * om) / Math.sin(om);
  const k2 = Math.sin(s * om) / Math.sin(om);
  return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Phaser.Math.Clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 0 while the view is wider than `a` km, 1 once it's narrower than `b`, smooth on a log scale. */
const below = (v: number, a: number, b: number): number => smooth(Math.log(a), Math.log(b), Math.log(v));

/**
 * A smooth curve through the points that never overshoots (Fritsch-Carlson), so the dive
 * never backs up. Flat at the start (it eases in), steady at the end (straight through the roof).
 */
function monotone(points: [number, number][]): (x: number) => number {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const n = xs.length;
  const d = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
  const m = [0, ...d.slice(1).map((di, i) => (d[i] * di <= 0 ? 0 : (2 * d[i] * di) / (d[i] + di))), d[n - 2]];
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const s = (x - xs[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * ys[i + 1] + (s3 - s2) * h * m[i + 1]
    );
  };
}

const logWidth = monotone(ZOOM.map(([t, v]) => [t, Math.log(v)]));

interface Cloud {
  img: Phaser.GameObjects.Image;
  /** Height above the ground, offset from the middle of the view, and size, all in km. */
  h: number;
  x: number;
  y: number;
  s: number;
}

interface Drop {
  a: number;
  r: number;
  v: number;
  len: number;
}

export class IntroScene extends Phaser.Scene {
  private t = 0;
  private hold: number | null = null;
  private done = false;
  private globe: Phaser.GameObjects.Shader | null = null;
  private view = { half: [1, 1], e: [0, 1, 0] as Vec3, n: [0, 0, 1] as Vec3, u: [1, 0, 0] as Vec3, fade: 0 };
  private levels: (Phaser.GameObjects.Image | null)[] = [];
  private clouds: Cloud[] = [];
  private fog!: Phaser.GameObjects.Rectangle;
  private hole!: Phaser.GameObjects.Image;
  private holeFrame!: Phaser.GameObjects.Graphics;
  private rain!: Phaser.GameObjects.Graphics;
  private drops: Drop[] = [];
  private black!: Phaser.GameObjects.Rectangle;
  private caption!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;

  constructor() {
    super('intro');
  }

  init(): void {
    this.t = 0;
    this.done = false;
    this.globe = null;
    this.levels = LEVELS.map(() => null);
    this.clouds = [];
    this.drops = [];
    const at = Number(new URLSearchParams(location.search).get('intro'));
    this.hold = at > 0 ? at : null;
  }

  preload(): void {
    // Just enough to start; the rest loads while the globe turns.
    this.load.image('intro-earth', asset('intro-earth.jpg'));
    this.load.image('intro-lights', asset('intro-lights.jpg'));
    this.load.image(LEVELS[0].key, asset(LEVELS[0].file));
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    cam.setBackgroundColor('#000000');

    if (this.renderer.type === Phaser.WEBGL) {
      this.globe = this.add
        .shader(
          {
            name: 'IntroGlobe',
            fragmentSource: GLOBE_FRAG,
            initialUniforms: { uDay: 0, uLights: 1 },
            setupUniforms: (set: (name: string, value: unknown) => void) => {
              const v = this.view;
              set('uHalf', v.half);
              set('uE', v.e);
              set('uN', v.n);
              set('uU', v.u);
              set('uSun', unit(SUN.lat, SUN.lon));
              set('uFade', v.fade);
            },
          },
          STAGE_W / 2,
          STAGE_H / 2,
          STAGE_W,
          STAGE_H,
          ['intro-earth', 'intro-lights'],
        )
        .setDepth(0);
    } else {
      this.t = 3.4; // no globe: start the dive at the Nordics
    }

    this.makeTextures();
    const rnd = new Phaser.Math.RandomDataGenerator(['malmi']);
    for (let i = 0; i < 28; i++) {
      const h = rnd.realInRange(0.45, 2.0);
      const reach = (h / CAM_H) * 0.55;
      // Some lit orange from the streets below.
      const tint = rnd.frac() < 0.3 ? 0x8a7568 : rnd.pick([0x6a6e7a, 0x7d818c, 0x5c606b]);
      this.clouds.push({
        img: this.add.image(0, 0, 'intro-cloud').setDepth(9).setTint(tint).setVisible(false),
        h,
        x: rnd.realInRange(-reach, reach),
        y: rnd.realInRange(-reach, reach) * 0.5,
        s: h * rnd.realInRange(0.5, 0.9),
      });
    }
    this.fog = this.add.rectangle(0, 0, STAGE_W, STAGE_H, FOG).setOrigin(0).setDepth(8).setAlpha(0);
    this.hole = this.add.image(STAGE_W / 2, STAGE_H / 2, 'intro-hole').setDepth(8.5).setVisible(false);
    this.holeFrame = this.add.graphics().setDepth(8.5);
    this.rain = this.add.graphics().setDepth(11);
    this.drops = Array.from({ length: 110 }, () => this.newDrop(true));
    this.black = this.add.rectangle(0, 0, STAGE_W, STAGE_H, 0x000000).setOrigin(0).setDepth(12).setAlpha(0);

    const style = { fontFamily: FONT, color: COLORS.text };
    const res = RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1);
    this.caption = this.add
      .text(20, STAGE_H - 34, '', { ...style, fontSize: '20px' })
      .setResolution(res)
      .setShadow(0, 1, '#000000', 6, false, true)
      .setOrigin(0, 1)
      .setDepth(20);
    this.sub = this.add
      .text(21, STAGE_H - 16, '', { ...style, fontSize: '11px', color: COLORS.label })
      .setResolution(res)
      .setShadow(0, 1, '#000000', 4, false, true)
      .setOrigin(0, 1)
      .setDepth(20);
    const skip = this.add
      .text(STAGE_W - 12, 10, 'Skip  ›', { ...style, fontSize: '12px' })
      .setResolution(res)
      .setOrigin(1, 0)
      .setAlpha(0.55)
      .setDepth(21)
      .setInteractive({ useHandCursor: true });
    skip.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.skip());
    skip.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => skip.setAlpha(1));
    skip.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, () => skip.setAlpha(0.55));
    this.input.keyboard?.on('keydown-ESC', () => this.skip());
    this.input.keyboard?.on('keydown-ENTER', () => this.skip());

    // Everything else, the game's pictures included, loads while the intro plays.
    for (const l of LEVELS.slice(1)) this.load.image(l.key, asset(l.file));
    queueGameAssets(this.load);
    this.load.start();

    cam.fadeIn(600, 0, 0, 0);
    this.frame();
  }

  update(_time: number, delta: number): void {
    if (this.done) return;
    const ready = LEVELS.every((l) => this.textures.exists(l.key));
    this.t += Math.min(delta, 50) / 1000;
    // Wait for the paintings (the globe can hold still facing Malmi), or stop where ?intro= says.
    if (!ready) this.t = Math.min(this.t, SPIN_END);
    else if (this.hold !== null) this.t = this.hold;
    this.frame(delta / 1000);
    if (this.t >= END) this.finish();
  }

  private frame(dt = 0): void {
    const t = this.t;
    const v = Math.exp(logWidth(t)); // the view's width, km
    const cx = STAGE_W / 2;
    const cy = STAGE_H / 2;

    // The globe turns from the Atlantic to Malmi.
    const u = slerp(unit(START.lat, START.lon), unit(TARGET.lat, TARGET.lon), smooth(0, SPIN_END, t));
    const el = Math.hypot(u[0], u[1]);
    const e: Vec3 = [-u[1] / el, u[0] / el, 0];
    const n: Vec3 = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
    const half = v / EARTH_R / 2;
    this.view = { half: [half, half / (STAGE_W / STAGE_H)], e, n, u, fade: smooth(0, 0.8, t) };

    // On the way down the view turns, so that the tube ends up lying across the screen.
    const turn = -TUBE_TURN * below(v, 0.11, 0.025);

    // The paintings: each one fades in as it grows, and hides the one under it once it covers the screen.
    const alphas = LEVELS.map((l) => smooth(l.fade[0], l.fade[1], l.w / v));
    LEVELS.forEach((l, i) => {
      const next = LEVELS[i + 1];
      const covered = !!next && !next.turn && alphas[i + 1] >= 1 && next.w / v >= next.covers;
      let img = this.levels[i];
      if (alphas[i] <= 0.001 || covered) {
        img?.setVisible(false);
        return;
      }
      if (!img) {
        if (!this.textures.exists(l.key)) return;
        img = this.levels[i] = this.add.image(cx, cy, l.key).setDepth(1 + i);
      }
      img
        .setVisible(true)
        .setAlpha(alphas[i])
        .setScale((STAGE_W * l.w) / v / PAINT_W)
        .setRotation(turn + (l.turn ?? 0));
    });
    this.globe?.setVisible(!(alphas[0] >= 1 && LEVELS[0].w / v >= LEVELS[0].covers));

    // Rain clouds: thick from 1.3 km down to 0.7 km, while Malmi gives way to the station.
    // Then a hole opens in the middle and grows until the station fills the screen.
    this.fog.setAlpha(below(v, 2.4, 1.3) * (1 - below(v, 0.7, 0.45)));
    const holeA = v < 1.3 ? 1 - below(v, 0.24, 0.15) : 0;
    const station = (STAGE_W * LEVELS[5].w) / v;
    const hw = station * 1.16;
    const hh = (hw * 878) / PAINT_W;
    this.hole.setVisible(holeA > 0).setAlpha(holeA).setDisplaySize(hw, hh);
    this.holeFrame.clear();
    if (holeA > 0) {
      // The hole picture is only so big: fog all round it.
      const x0 = cx - hw / 2;
      const y0 = cy - hh / 2;
      this.holeFrame.fillStyle(FOG, holeA);
      if (x0 > 0) this.holeFrame.fillRect(0, 0, x0 + 1, STAGE_H).fillRect(STAGE_W - x0 - 1, 0, x0 + 1, STAGE_H);
      if (y0 > 0) this.holeFrame.fillRect(0, 0, STAGE_W, y0 + 1).fillRect(0, STAGE_H - y0 - 1, STAGE_W, y0 + 1);
    }
    const cloudsOn = below(v, 3.4, 2.2);
    for (const c of this.clouds) {
      const vh = v - c.h / CAM_H; // how wide the view is down at the cloud's height
      const q = c.s / vh;
      const a = vh > 0.01 ? cloudsOn * smooth(0.12, 0.4, q) * (1 - smooth(1.6, 3.4, q)) : 0;
      c.img.setVisible(a > 0.01);
      if (a <= 0.01) continue;
      const k = STAGE_W / vh;
      c.img
        .setAlpha(a * 0.85)
        .setPosition(cx + c.x * k, cy + c.y * k)
        .setDisplaySize(c.s * k, c.s * k * 0.75);
    }

    // Rain, streaming past from the clouds down.
    const rainA = below(v, 3, 1.6) * (1 - below(v, 0.03, 0.018));
    this.rain.clear();
    if (rainA > 0) {
      this.rain.lineStyle(1, 0xc6d2e2, 0.45 * rainA);
      for (const d of this.drops) {
        d.r += dt * 240 * d.v * (0.3 + d.r / 150);
        if (d.r > 380) Object.assign(d, this.newDrop(false));
        const len = d.len * (0.4 + d.r / 140);
        const ca = Math.cos(d.a);
        const sa = Math.sin(d.a);
        this.rain.lineBetween(cx + ca * d.r, cy + sa * d.r, cx + ca * (d.r + len), cy + sa * (d.r + len));
      }
    }

    // Through the roof.
    this.black.setAlpha(below(v, 0.028, 0.017));

    // Where we are.
    let shown = false;
    for (const c of CAPTIONS) {
      const a = below(v, c.from, c.from * 0.75) * (1 - below(v, c.to * 1.35, c.to));
      if (a <= 0) continue;
      this.caption.setText(c.text).setAlpha(a);
      this.sub.setText(c.sub ?? '').setAlpha(a);
      shown = true;
    }
    if (!shown) {
      this.caption.setAlpha(0);
      this.sub.setAlpha(0);
    }
  }

  private newDrop(anywhere: boolean): Drop {
    return {
      a: Math.random() * Math.PI * 2,
      r: anywhere ? Math.random() * 360 : 8 + Math.random() * 40,
      v: 0.6 + Math.random() * 0.8,
      len: 5 + Math.random() * 9,
    };
  }

  /** A puff of cloud, and the cloud with a hole in it that the station shows through. */
  private makeTextures(): void {
    if (!this.textures.exists('intro-cloud')) {
      const size = 256;
      const tex = this.textures.createCanvas('intro-cloud', size, size)!;
      const ctx = tex.getContext();
      const rnd = new Phaser.Math.RandomDataGenerator(['cloud']);
      for (let i = 0; i < 46; i++) {
        const ang = rnd.angle() * DEG;
        const dist = rnd.frac() * size * 0.26;
        const r = size * rnd.realInRange(0.07, 0.2);
        const x = size / 2 + Math.cos(ang) * dist * 1.2;
        const y = size / 2 + Math.sin(ang) * dist * 0.8;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.32)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      tex.refresh();
    }
    if (!this.textures.exists('intro-hole')) {
      const size = 256;
      const tex = this.textures.createCanvas('intro-hole', size, size)!;
      const ctx = tex.getContext();
      const img = ctx.createImageData(size, size);
      const rnd = new Phaser.Math.RandomDataGenerator(['hole']);
      // A ragged edge: a few slow wobbles round the rim.
      const waves = Array.from({ length: 6 }, (_, i) => ({ k: i + 2, p: rnd.angle() * DEG, a: rnd.realInRange(0.03, 0.07) }));
      const [r, g, b] = [(FOG >> 16) & 255, (FOG >> 8) & 255, FOG & 255];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = (x + 0.5) / (size / 2) - 1;
          const dy = (y + 0.5) / (size / 2) - 1;
          const ang = Math.atan2(dy, dx);
          const wob = waves.reduce((s, w) => s + w.a * Math.sin(w.k * ang + w.p), 0);
          const a = smooth(0.55, 0.97, Math.hypot(dx, dy) + wob);
          const o = (y * size + x) * 4;
          img.data[o] = r;
          img.data[o + 1] = g;
          img.data[o + 2] = b;
          img.data[o + 3] = Math.round(a * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      tex.refresh();
    }
  }

  private skip(): void {
    if (this.done) return;
    this.done = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.handOver());
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.handOver();
  }

  /** Into the tube, once the game's pictures have all arrived. */
  private handOver(): void {
    const go = () => this.scene.start('room', { fresh: true, intro: true });
    if (this.load.isLoading()) this.load.once(Phaser.Loader.Events.COMPLETE, go);
    else go();
  }
}
