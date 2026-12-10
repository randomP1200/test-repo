import type Phaser from 'phaser';

// Small drawing helpers for the placeholder art. Real art will replace these.
type G = Phaser.GameObjects.Graphics;

export function rect(g: G, color: number, x: number, y: number, w: number, h: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRect(x, y, w, h);
}

export function circle(g: G, color: number, x: number, y: number, r: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillCircle(x, y, r);
}

export function ellipse(g: G, color: number, x: number, y: number, w: number, h: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillEllipse(x, y, w, h);
}

export function tri(
  g: G, color: number,
  x1: number, y1: number, x2: number, y2: number, x3: number, y3: number,
  alpha = 1,
): void {
  g.fillStyle(color, alpha);
  g.fillTriangle(x1, y1, x2, y2, x3, y3);
}

export function line(g: G, color: number, width: number, x1: number, y1: number, x2: number, y2: number): void {
  g.lineStyle(width, color, 1);
  g.lineBetween(x1, y1, x2, y2);
}

/** A tiny key shape, used for items lying around in rooms. */
export function keyShape(g: G, color: number, x: number, y: number): void {
  circle(g, color, x, y, 4);
  circle(g, 0x000000, x, y, 1.5, 0.6);
  rect(g, color, x + 3, y - 1, 12, 2.5);
  rect(g, color, x + 11, y + 1, 2, 3);
  rect(g, color, x + 14, y + 1, 2, 4);
}
