import type Phaser from 'phaser';

// Small drawing helpers for effects drawn on top of the painted backgrounds.
type G = Phaser.GameObjects.Graphics;

export function rect(g: G, color: number, x: number, y: number, w: number, h: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.fillRect(x, y, w, h);
}

/**
 * Rain seen through an open door or a window: thin streaks falling down the rectangle x, y, w, h
 * over and over, `t` being the time in ms.
 */
export function rainThrough(g: G, t: number, x: number, y: number, w: number, h: number, drops = 12): void {
  const drift = 0.05; // they fall slanting a little to the left, like the rain outside
  g.lineStyle(0.7, 0xd2dde8, 0.45);
  for (let i = 0; i < drops; i++) {
    // Spread the drops out evenly but irregularly, each with its own speed and length.
    const dx = drift * h + ((i * 0.618034) % 1) * (w - drift * h);
    const speed = 0.26 + ((i * 0.381966) % 1) * 0.12; // px per ms
    const len = 5 + ((i * 0.7548) % 1) * 6;
    const top = ((t * speed + i * 97) % (h + len)) - len;
    const y1 = Math.max(0, top);
    const y2 = Math.min(h, top + len);
    if (y2 > y1) g.lineBetween(x + dx - y1 * drift, y + y1, x + dx - y2 * drift, y + y2);
  }
}
