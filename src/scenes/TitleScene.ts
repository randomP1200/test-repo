import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { COLORS, FONT } from '../ui';
import { CHATS } from '../data/chats';

/**
 * Where and when the game starts, at the bottom of the screen. IntroScene shows it halfway
 * down the dive, as southern Finland comes into view; it stays through the cut into the tube
 * until the player takes out his phone, when RoomScene hides it. It's a scene of its own so
 * it stays put while the scenes under it change, fade and zoom.
 */
export class TitleScene extends Phaser.Scene {
  private lines: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('title');
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);

    // The same moment as the message on his phone (chats.ts).
    const { day, time } = CHATS.frank;
    const res = RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1);
    this.lines = [
      this.add
        .text(20, STAGE_H - 34, 'Helsinki, Malmi Station', { fontFamily: FONT, fontSize: '20px', color: COLORS.text })
        .setShadow(0, 1, '#000000', 6, false, true),
      this.add
        .text(21, STAGE_H - 16, `${day}, ${time}`, { fontFamily: FONT, fontSize: '11px', color: COLORS.label })
        .setShadow(0, 1, '#000000', 4, false, true),
    ];
    for (const line of this.lines) line.setResolution(res).setOrigin(0, 1).setAlpha(0);
    this.tweens.add({ targets: this.lines, alpha: 1, duration: 800 });
  }

  /** Fade out, then stop. */
  hide(): void {
    this.tweens.killTweensOf(this.lines);
    this.tweens.add({ targets: this.lines, alpha: 0, duration: 500, onComplete: () => this.scene.stop() });
  }
}
