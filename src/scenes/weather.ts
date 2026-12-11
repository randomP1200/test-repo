import Phaser from 'phaser';
import { STAGE_W, ROOM_H } from '../config';
import type { Rain, Rect, Room } from '../types';

/** Rain falls a little to the left: 90 would be straight down. */
const RAIN_ANGLE = 96;
const RAIN_TINT = 0xd2dde8;
const SPLASH_TINT = 0xd5dfe9;

/** Depths: the far rain and the splashes are behind everything standing on the floor; the near rain is in front. */
const DEPTH = { ripples: 1.5, farRain: 1.6, nearRain: 30 };

/**
 * Small soft textures for rain, splashes and smoke. They are drawn once on a canvas
 * at the canvas' 2x resolution, so they're shown at half scale like the painted props.
 */
export function makeFxTextures(scene: Phaser.Scene): void {
  const make = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, w, h);
    if (!t) return;
    draw(t.getContext());
    t.refresh();
  };
  // A falling drop, blurred into a streak: a faint tail on top, the drop itself at the bottom.
  make('fx-streak', 4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g;
    c.globalAlpha = 0.3;
    c.fillRect(0, 0, 4, 64);
    c.globalAlpha = 1;
    c.fillRect(1, 0, 2, 64);
  });
  // A ripple on wet ground, flattened by the perspective.
  make('fx-ring', 48, 16, (c) => {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(24, 8, 22, 6.5, 0, 0, Math.PI * 2);
    c.stroke();
  });
  // A droplet, or the glow of a cigarette.
  make('fx-dot', 8, 8, (c) => {
    const g = c.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 8);
  });
  // A puff of smoke.
  make('fx-puff', 32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,0.8)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });
}

const inside = (rects: Rect[], x: number, y: number) =>
  rects.some(([rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh);

/** Random points on the wet ground, spread evenly over its area. */
function groundZone(rects: Rect[]): Phaser.Types.GameObjects.Particles.RandomZoneSource {
  const total = rects.reduce((sum, r) => sum + r[2] * r[3], 0);
  return {
    getRandomPoint(p) {
      let pick = Math.random() * total;
      for (const [x, y, w, h] of rects) {
        pick -= w * h;
        if (pick <= 0) {
          p.x = x + Math.random() * w;
          p.y = y + Math.random() * h;
          return;
        }
      }
    },
  };
}

/**
 * Rain for an outdoor room: two layers of falling streaks (far ones behind the people,
 * near ones in front of everything), ripples popping up all over the wet ground, drips
 * from awnings, and splashes under the player's boots.
 */
export class Weather {
  private kick: Phaser.GameObjects.Particles.ParticleEmitter;
  private stepRings: Phaser.GameObjects.Particles.ParticleEmitter;
  /** The player's height and walking direction at the last step, for the splash it kicks up. */
  private stepH = 100;
  private stepDir = 1;

  constructor(
    scene: Phaser.Scene,
    private rain: Rain,
    private perspective: Room['perspective'],
  ) {
    makeFxTextures(scene);

    const streaks = (o: { speed: [number, number]; len: [number, number]; width: number; alpha: [number, number]; every: number; reach: [number, number] }) =>
      scene.add.particles(0, 0, 'fx-streak', {
        // Start above the room; they drift left as they fall, so start a little to the right too.
        x: { min: -10, max: STAGE_W + 50 },
        y: { min: -70, max: -10 },
        angle: RAIN_ANGLE,
        speed: { min: o.speed[0], max: o.speed[1] },
        rotate: RAIN_ANGLE - 90,
        scaleX: o.width / 4,
        scaleY: { min: o.len[0] / 64, max: o.len[1] / 64 },
        alpha: { min: o.alpha[0], max: o.alpha[1] },
        // How far down a drop gets before it hits something.
        lifespan: { min: (o.reach[0] / o.speed[1]) * 1000, max: (o.reach[1] / o.speed[0]) * 1000 },
        frequency: o.every,
        tint: RAIN_TINT,
        advance: 2000,
      });

    // Far away: thin, slow, and stopping all over the ground in the distance.
    streaks({ speed: [300, 360], len: [8, 13], width: 0.6, alpha: [0.3, 0.5], every: 4, reach: [240, ROOM_H + 70] }).setDepth(DEPTH.farRain);
    // Close to the camera: longer, faster, fewer, and straight through the whole picture.
    streaks({ speed: [620, 760], len: [18, 30], width: 1.1, alpha: [0.3, 0.5], every: 14, reach: [ROOM_H + 80, ROOM_H + 80] }).setDepth(DEPTH.nearRain);

    // A ring that grows from `from` of its size and fades out from `alpha`. Particles start at
    // their full default size unless onEmit says otherwise, so both are set from the start.
    const ring = (size: number, from: number, alpha: number) => ({
      scale: {
        onEmit: (p?: Phaser.GameObjects.Particles.Particle) => this.ringScale(p?.y ?? 0, size) * from,
        onUpdate: (p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) =>
          this.ringScale(p.y, size) * (from + (1 - from) * Math.sqrt(t)),
      },
      alpha: { onEmit: () => alpha, onUpdate: (_p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) => alpha * (1 - t) },
    });

    // Ripples on the wet ground, smaller further away.
    const ripples = scene.add
      .particles(0, 0, 'fx-ring', {
        emitZone: { type: 'random', source: groundZone(rain.ground) },
        lifespan: { min: 380, max: 650 },
        frequency: 10,
        ...ring(0.11, 0.2, 0.55),
        tint: SPLASH_TINT,
        advance: 1000,
      })
      .setDepth(DEPTH.ripples);

    // Drips off awnings and ledges, landing with a ripple of their own.
    for (const d of rain.drips ?? []) {
      const g = 520;
      scene.add
        .particles(0, 0, 'fx-streak', {
          x: { min: d.x1, max: d.x2 },
          y: d.y,
          gravityY: g,
          lifespan: Math.sqrt((2 * (d.floor - d.y)) / g) * 1000,
          scaleX: 0.3,
          scaleY: 0.1,
          alpha: 0.6,
          tint: RAIN_TINT,
          frequency: 80,
          deathCallback: (p: Phaser.GameObjects.Particles.Particle) => ripples.emitParticleAt(p.x, d.floor, 1),
        })
        .setDepth(DEPTH.farRain);
    }

    // Under the player's boots: drops kicked up, and a ripple where the foot came down.
    this.kick = scene.add.particles(0, 0, 'fx-dot', {
      emitting: false,
      lifespan: { min: 220, max: 380 },
      speedX: { onEmit: () => ((Math.random() * 2 - 1) * 0.35 + this.stepDir * 0.15) * this.stepH },
      speedY: { onEmit: () => -(0.35 + Math.random() * 0.4) * this.stepH },
      scale: { onEmit: () => (this.stepH / 420) * (0.6 + Math.random() * 0.6) },
      alpha: { start: 0.9, end: 0 },
      tint: SPLASH_TINT,
    });
    this.stepRings = scene.add
      .particles(0, 0, 'fx-ring', {
        emitting: false,
        lifespan: { min: 450, max: 650 },
        ...ring(0.18, 0.3, 0.45),
        tint: SPLASH_TINT,
      })
      .setDepth(DEPTH.ripples);
  }

  /** How big a ring is drawn at a spot on the floor: `size` times the player's height there. */
  private ringScale(y: number, size: number): number {
    const p = this.perspective;
    const h = p ? p.scale * (y - p.horizon) : 60;
    return (Math.max(0, h) * size) / 44; // the ring texture is 44 px across
  }

  /** A boot comes down at x, y: splash, if the ground there is wet. */
  step(x: number, y: number, heroHeight: number, facing: number, heroDepth: number): void {
    if (!inside(this.rain.ground, x, y)) return;
    this.stepH = heroHeight;
    this.stepDir = facing;
    this.kick.gravityY = 3.2 * heroHeight;
    this.kick.setDepth(heroDepth + 0.0005);
    this.kick.emitParticleAt(x, y - heroHeight * 0.01, 5 + Math.floor(Math.random() * 4));
    this.stepRings.emitParticleAt(x, y, 1);
  }
}
