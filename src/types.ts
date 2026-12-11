import type Phaser from 'phaser';

/** What a hotspot says or does. A function can change the game state and return the line to say. */
export type Reaction = string | (() => string);

export type Rect = [x: number, y: number, w: number, h: number];
export type Point = [x: number, y: number];

export interface Hotspot {
  id: string;
  /** Shown in the sentence line and by the "?" hint button. */
  name: string;
  /** Clickable area on the 640x270 room. */
  area: Rect;
  /** Where the player walks to before acting. */
  stand: Point;
  /** Hide the hotspot until something has happened (e.g. an item appears). */
  visible?: () => boolean;
  /** Single tap: walk over and comment on it. */
  look?: Reaction;
  /** Double tap: walk over and do the obvious thing (pick up, open, talk, press...). */
  use?: Reaction;
  /** Dragging an inventory item onto this hotspot, keyed by item id. */
  useItem?: Record<string, Reaction>;
  /** Tapping this hotspot walks the player out to another room. */
  exit?: { to: string; at: Point };
}

export interface Room {
  id: string;
  name: string;
  /** The floor area the player can walk on: its top and bottom edge, and its widest left/right. */
  walk: { left: number; right: number; top: number; bottom: number };
  /**
   * Optional narrower floor, e.g. a corridor that shrinks towards the back.
   * Returns the walkable [minX, maxX] at a given y.
   */
  bounds?: (y: number) => [number, number];
  /**
   * Real perspective: the player's height in stage pixels is `scale * (y - horizon)`.
   * Without it, the player is drawn at a fixed size that grows a little towards the front.
   */
  perspective?: { horizon: number; scale: number };
  /** Where the player starts if they don't come through a door. */
  spawn: Point;
  /** Painted background: an image in public/assets/, drawn to fill the 640x270 room. */
  background?: string;
  /**
   * Placeholder art drawn with code every frame, or extra effects on top of a
   * painted background (flickering lights, rain).
   */
  draw?: (g: Phaser.GameObjects.Graphics, time: number) => void;
  /** Said when the game starts in this room. */
  intro?: string;
  hotspots: Hotspot[];
}

export interface Item {
  name: string;
  look: string;
}
