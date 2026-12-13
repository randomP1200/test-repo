import Phaser from 'phaser';
import type { Life, Prop } from '../types';
import { makeFxTextures } from './weather';
import { RENDER_SCALE } from '../config';

/** Called every frame with the time and where the player stands. */
export type Tick = (time: number, hero: { x: number; y: number }) => void;

const rand = Phaser.Math.FloatBetween;

/** The other pictures a prop's life switches to, for loading. */
export function lifePictures(life?: Life): string[] {
  switch (life?.kind) {
    case 'watch':
      return life.turn;
    case 'smoke':
      return [life.drag];
    case 'sip':
      return [life.sip];
    case 'fidget':
      return [...life.glances];
    case 'rock':
      return life.lean;
    case 'loop':
      return life.frames;
    default:
      return [];
  }
}

/** Makes a prop move. Returns what to run every frame, or null for a prop that keeps still. */
export function bringToLife(scene: Phaser.Scene, img: Phaser.GameObjects.Image, prop: Prop): Tick | null {
  const life = prop.life;
  if (!life) return null;
  let shown = prop.key;
  const show = (key: string) => {
    if (key === shown) return;
    shown = key;
    img.setTexture(`prop-${key}`);
  };
  switch (life.kind) {
    case 'watch':
      return watch(life, show);
    case 'smoke':
      return smoke(scene, img, prop, life, show);
    case 'sip':
      return sip(prop, life, show);
    case 'fidget':
      return fidget(img, prop, life, show);
    case 'rock':
      return rock(prop, life, show);
    case 'loop':
      return loop(img, prop, life, show);
  }
}

/**
 * Owl eyes: turn the head towards the player, a picture at a time, after a beat. Which way
 * the player is from him is taken as the eye reads the picture: how far to the side, against
 * how far in front of him (lower down the picture) the player stands. That counts double,
 * as the floor is foreshortened.
 */
function watch(life: Extract<Life, { kind: 'watch' }>, show: (k: string) => void): Tick {
  const [ax, ay] = life.at;
  const n = life.turn.length;
  const towards = (hero: { x: number; y: number }, current: number) => {
    const a = Phaser.Math.RadToDeg(Math.atan2(hero.x - ax, Math.max(0, hero.y - ay) * 2 + 12));
    let best = current;
    let bestOff = Math.abs(a - life.angles[current]) - 6; // don't flick between two pictures on the boundary
    for (let i = 0; i < n; i++) {
      const off = Math.abs(a - life.angles[i]);
      if (off < bestOff) [best, bestOff] = [i, off];
    }
    return best;
  };
  let head = -1;
  let target = -1;
  let nextAt = 0;
  return (time, hero) => {
    if (head < 0) {
      head = target = towards(hero, Math.floor(n / 2));
      show(life.turn[head]);
    }
    const want = towards(hero, target);
    if (want !== target) {
      if (head === target) nextAt = time + rand(150, 350); // a beat before the head starts to turn
      target = want;
    }
    if (head !== target && time >= nextAt) {
      head += Math.sign(target - head);
      show(life.turn[head]);
      nextAt = time + 80; // then it swivels round quickly
    }
  };
}

/** A drag now and then, smoke breathed out after it, and a cigarette end that glows and smoulders. */
function smoke(
  scene: Phaser.Scene,
  img: Phaser.GameObjects.Image,
  prop: Prop,
  life: Extract<Life, { kind: 'smoke' }>,
  show: (k: string) => void,
): Tick {
  makeFxTextures(scene);
  const depth = img.depth + 0.0005;
  const grey = 0xd3d9e0;
  const k = life.size ?? 1;
  const exhaled = scene.add
    .particles(0, 0, 'fx-puff', {
      emitting: false,
      lifespan: { min: 1400, max: 2200 },
      speedX: { min: -10 * k, max: 5 * k },
      speedY: { min: -5 * k, max: 3 * k },
      accelerationY: -16 * k,
      scale: { start: 0.06 * k, end: 0.45 * k },
      alpha: { start: 0.42, end: 0 },
      tint: grey,
    })
    .setDepth(depth);
  // A thin thread of smoke from the cigarette in his hand.
  const thread = scene.add
    .particles(life.tip[0], life.tip[1] - 0.5 * k, 'fx-puff', {
      frequency: 140,
      lifespan: { min: 1100, max: 1700 },
      speedX: { min: -3 * k, max: 1.5 * k },
      speedY: { min: -10 * k, max: -6 * k },
      scale: { start: 0.025 * k, end: 0.14 * k },
      alpha: { start: 0.28, end: 0 },
      tint: grey,
      advance: 1500,
    })
    .setDepth(depth);
  const ember = scene.add
    .image(life.tip[0], life.tip[1], 'fx-dot')
    .setTint(0xff8a3a)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(depth + 0.0001);

  let dragging = false;
  let nextAt = 0;
  let exhaleUntil = 0;
  return (time) => {
    if (nextAt === 0) nextAt = time + rand(1500, 4500);
    if (time >= nextAt) {
      dragging = !dragging;
      show(dragging ? life.drag : prop.key);
      thread.emitting = !dragging;
      ember.setPosition(...(dragging ? life.mouth : life.tip));
      if (!dragging) exhaleUntil = time + 1200;
      nextAt = time + (dragging ? rand(1300, 2000) : rand(4500, 8500));
    }
    if (time < exhaleUntil && Math.random() < 0.45) {
      exhaled.emitParticleAt(life.mouth[0] + rand(-0.5, 0.5) * k, life.mouth[1] + rand(-0.5, 0.5) * k, 1);
    }
    // The end glows hot while he drags on it and smoulders in between.
    ember.setScale((dragging ? 0.26 : 0.17) * k).setAlpha(dragging ? rand(0.85, 1) : rand(0.4, 0.65));
  };
}

/** A sip from the can every now and then. */
function sip(prop: Prop, life: Extract<Life, { kind: 'sip' }>, show: (k: string) => void): Tick {
  let sipping = false;
  let nextAt = 0;
  return (time) => {
    if (nextAt === 0) nextAt = time + rand(2000, 6000);
    if (time < nextAt) return;
    sipping = !sipping;
    show(sipping ? life.sip : prop.key);
    nextAt = time + (sipping ? rand(1400, 2400) : rand(4500, 9000));
  };
}

/** Round and round its pictures; with `jitter`, shaking about where it is. */
function loop(
  img: Phaser.GameObjects.Image,
  prop: Prop,
  life: Extract<Life, { kind: 'loop' }>,
  show: (k: string) => void,
): Tick {
  const pictures = [prop.key, ...life.frames];
  // The shake moves the picture round its corner, not the picture itself, so it can slide too.
  const ox = img.originX;
  const oy = img.originY;
  return (time) => {
    const beat = (time / 1000) * life.fps;
    show(pictures[Math.floor(beat) % pictures.length]);
    const j = (life.jitter ?? 0) * RENDER_SCALE;
    const up = Math.abs(Math.sin(beat * Math.PI)) * (life.bob ?? 0) * RENDER_SCALE;
    if (j || up) img.setOrigin(ox + rand(-j, j) / img.width, oy + (rand(-j, j) + up) / img.height);
  };
}

/** Glances over one shoulder, sometimes straight over the other, and bounces on his toes in the cold. */
function fidget(
  img: Phaser.GameObjects.Image,
  prop: Prop,
  life: Extract<Life, { kind: 'fidget' }>,
  show: (k: string) => void,
): Tick {
  const [left, right] = life.glances;
  let look = 0; // -1 towards the left of the picture, 0 ahead, 1 towards the right
  let nextAt = 0;
  let bounceFrom = 0;
  let bounceUntil = 0;
  return (time) => {
    if (nextAt === 0) nextAt = time + rand(600, 2000);
    if (time >= nextAt) {
      if (look === 0) {
        look = Math.random() < 0.5 ? -1 : 1;
        nextAt = time + rand(250, 900);
      } else if (Math.random() < 0.35) {
        look = -look; // a double take
        nextAt = time + rand(200, 600);
      } else {
        look = 0;
        nextAt = time + rand(700, 2600);
      }
      show(look < 0 ? left : look > 0 ? right : prop.key);
    }
    if (time > bounceUntil + 1500 && Math.random() < 0.004) {
      bounceFrom = time;
      bounceUntil = time + rand(1500, 3500);
    }
    const bounce = time < bounceUntil ? Math.abs(Math.sin(((time - bounceFrom) / 1000) * Math.PI * 1.8)) : 0;
    img.setPosition(prop.x + look * 0.25, prop.y - 0.4 * bounce);
  };
}

/** Rocks back and forth over his hips, holding his ankle; now and then leans back on the wall for a breather. */
function rock(prop: Prop, life: Extract<Life, { kind: 'rock' }>, show: (k: string) => void): Tick {
  const n = life.lean.length;
  let resting = false;
  let since = 0;
  let nextAt = 0;
  let period = 2300;
  return (time) => {
    if (nextAt === 0) [since, nextAt] = [time, time + rand(7000, 11000)];
    if (time >= nextAt) {
      resting = !resting;
      since = time;
      period = rand(2000, 2700);
      nextAt = time + (resting ? rand(2500, 4500) : rand(7000, 12000));
    }
    if (resting) {
      show(prop.key);
      return;
    }
    // Starts from sitting up (the second picture) and rocks forward first.
    const s = Math.sin(((time - since) / period) * Math.PI * 2 - Math.PI / 6);
    show(life.lean[Math.round(((s + 1) / 2) * (n - 1))]);
  };
}
