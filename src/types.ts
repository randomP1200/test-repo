import type Phaser from 'phaser';

export type Verb = 'look' | 'take' | 'use' | 'talk';

/** What a hotspot says or does. A function can change the game state and return the line to say. */
export type Reaction = string | (() => string);

export type Rect = [x: number, y: number, w: number, h: number];
export type Point = [x: number, y: number];

export interface Hotspot {
  id: string;
  /** Shown in the sentence line, e.g. "Look at grandfather clock". */
  name: string;
  /** Clickable area on the 640x270 room. */
  area: Rect;
  /** Where the player walks to before acting. */
  stand: Point;
  /** Hide the hotspot until something has happened (e.g. an item appears). */
  visible?: () => boolean;
  look?: Reaction;
  take?: Reaction;
  use?: Reaction;
  talk?: Reaction;
  /** Reactions to using an inventory item on this hotspot, keyed by item id. */
  useItem?: Record<string, Reaction>;
  /** Walking through this hotspot leads to another room. */
  exit?: { to: string; at: Point };
}

export interface Room {
  id: string;
  name: string;
  /** The floor area the player can walk on. Smaller near the top = further away. */
  walk: { left: number; right: number; top: number; bottom: number };
  /** Where the player starts if they don't come through a door. */
  spawn: Point;
  /**
   * Placeholder art, drawn with code every frame. Later this is replaced by a
   * painted background image plus a few small sprites for things that change.
   */
  draw: (g: Phaser.GameObjects.Graphics, time: number) => void;
  hotspots: Hotspot[];
}

export interface Item {
  name: string;
  look: string;
}
