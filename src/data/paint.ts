import type Phaser from 'phaser';

// Small drawing helpers for effects drawn on top of the painted backgrounds.
type G = Phaser.GameObjects.Graphics;

export function rect(g: G, color: number, x: number, y: number, w: number, h: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRect(x, y, w, h);
}
