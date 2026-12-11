import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { FONT } from '../ui';
import { CHATS, type Chat } from '../data/chats';

// The player's phone, close up: a message in Wussup. First the lock screen with the
// notification, buzzing, then the chat, the messages arriving one by one. Opened as an
// overlay over the room (RoomScene.openOverlay), which shows dimmed around the phone.
// A tap hurries it along.

const PHONE = { x: 230, y: 8, w: 180, h: 254 };
const SCREEN = { x: PHONE.x + 7, y: PHONE.y + 14, w: PHONE.w - 14, h: PHONE.h - 26 };
const HEADER_H = 30;
const BAR_H = 26; // the message box at the bottom

const C = {
  bg: 0x0e1416,
  header: 0x1a2327,
  bubble: 0x232d31,
  text: '#e9edef',
  muted: '#8696a0',
  accent: 0x3ccf7a,
  accentText: '#3ccf7a',
};

interface Step {
  run: () => void;
  wait: number;
}

export class ChatScene extends Phaser.Scene {
  private chat!: Chat;
  private steps: Step[] = [];
  private timer: Phaser.Time.TimerEvent | null = null;
  private closing = false;
  private phone!: Phaser.GameObjects.Container;
  private screen!: Phaser.GameObjects.Container;
  private nextY = 0;
  private typing: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('chat');
  }

  init(data: { chat?: string }): void {
    this.chat = CHATS[data?.chat ?? 'jomppe'];
    this.steps = [];
    this.timer = null;
    this.closing = false;
    this.typing = [];
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);

    // The room stays in view behind, dimmed.
    const dim = this.add.rectangle(0, 0, STAGE_W, STAGE_H, 0x05060a, 0.6).setOrigin(0).setAlpha(0);
    this.tweens.add({ targets: dim, alpha: 1, duration: 300 });

    this.phone = this.add.container(0, 0).setAlpha(0);
    const g = this.add.graphics();
    g.fillStyle(0x0d0d10, 1).fillRoundedRect(PHONE.x, PHONE.y, PHONE.w, PHONE.h, 16);
    g.lineStyle(1.5, 0x3a3a44, 1).strokeRoundedRect(PHONE.x, PHONE.y, PHONE.w, PHONE.h, 16);
    g.fillStyle(C.bg, 1).fillRect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
    g.fillStyle(0x2a2a30, 1).fillRoundedRect(PHONE.x + PHONE.w / 2 - 18, PHONE.y + 5, 36, 4, 2);
    this.screen = this.add.container(0, 0);
    this.phone.add([g, this.screen]);
    this.tweens.add({ targets: this.phone, alpha: 1, duration: 300 });

    this.add.text(STAGE_W - 10, STAGE_H - 8, 'tap to hurry', { fontFamily: FONT, fontSize: '9px', color: '#6d6880' })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1))
      .setOrigin(1, 1);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => this.next());

    this.plan();
    this.timer = this.time.delayedCall(350, () => this.next());
  }

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    const t = this.add
      .text(x, y, s, { fontFamily: 'Helvetica, Arial, sans-serif', fontSize: `${size}px`, color })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1));
    this.screen.add(t);
    return t;
  }

  private plan(): void {
    const [first, ...rest] = this.chat.messages;
    this.steps.push({ run: () => this.lockScreen(first), wait: 2200 });
    this.steps.push({ run: () => this.openChat(first), wait: 900 });
    for (const m of rest) {
      this.steps.push({ run: () => this.showTyping(), wait: 700 + m.length * 35 });
      this.steps.push({ run: () => this.addBubble(m), wait: 900 });
    }
    this.steps.push({ run: () => undefined, wait: 1500 });
  }

  private next(): void {
    if (this.closing) return;
    this.timer?.remove();
    const step = this.steps.shift();
    if (!step) {
      this.close();
      return;
    }
    step.run();
    this.timer = this.time.delayedCall(step.wait, () => this.next());
  }

  /** The lock screen, with the notification on it, and the phone buzzing. */
  private lockScreen(preview: string): void {
    const midX = SCREEN.x + SCREEN.w / 2;
    this.text(midX, SCREEN.y + 26, this.chat.time, 34, C.text).setOrigin(0.5, 0);
    this.text(midX, SCREEN.y + 68, this.chat.day, 9, C.muted).setOrigin(0.5, 0);
    const x = SCREEN.x + 8;
    const y = SCREEN.y + 100;
    const w = SCREEN.w - 16;
    const card = this.add.graphics();
    card.fillStyle(0x1f282d, 0.96).fillRoundedRect(x, y, w, 46, 8);
    this.screen.add(card);
    this.appIcon(x + 13, y + 13, 7);
    this.text(x + 25, y + 7, 'WUSSUP · now', 7, C.muted);
    this.text(x + 9, y + 21, this.chat.from, 9, C.text).setFontStyle('bold');
    this.text(x + 9, y + 32, preview, 8, C.text);
    this.buzz();
  }

  private appIcon(x: number, y: number, r: number): void {
    const g = this.add.graphics();
    g.fillStyle(C.accent, 1).fillCircle(x, y, r);
    g.fillStyle(0xffffff, 1).fillCircle(x, y - 0.5, r * 0.5);
    g.fillTriangle(x - r * 0.45, y + r * 0.1, x - r * 0.15, y + r * 0.35, x - r * 0.6, y + r * 0.6);
    this.screen.add(g);
  }

  private buzz(): void {
    this.tweens.add({ targets: this.phone, x: 1.5, duration: 40, yoyo: true, repeat: 5, ease: 'Sine.InOut' });
    this.time.delayedCall(700, () =>
      this.tweens.add({ targets: this.phone, x: 1.5, duration: 40, yoyo: true, repeat: 5, ease: 'Sine.InOut' }),
    );
  }

  /** Unlocked: the chat with the first message in it. */
  private openChat(first: string): void {
    this.screen.removeAll(true);
    const g = this.add.graphics();
    g.fillStyle(C.header, 1).fillRect(SCREEN.x, SCREEN.y, SCREEN.w, HEADER_H);
    g.fillStyle(0x52626b, 1).fillCircle(SCREEN.x + 22, SCREEN.y + HEADER_H / 2, 9);
    g.fillStyle(C.header, 1).fillRect(SCREEN.x, SCREEN.y + SCREEN.h - BAR_H, SCREEN.w, BAR_H);
    g.fillStyle(0x2a3439, 1).fillRoundedRect(SCREEN.x + 5, SCREEN.y + SCREEN.h - BAR_H + 5, SCREEN.w - 32, 16, 8);
    g.fillStyle(C.accent, 1).fillCircle(SCREEN.x + SCREEN.w - 13, SCREEN.y + SCREEN.h - BAR_H / 2, 8);
    this.screen.add(g);
    this.text(SCREEN.x + 5, SCREEN.y + HEADER_H / 2, '‹', 16, C.text).setOrigin(0, 0.55);
    this.text(SCREEN.x + 22, SCREEN.y + HEADER_H / 2, this.chat.from[0], 10, C.text).setOrigin(0.5).setFontStyle('bold');
    this.text(SCREEN.x + 36, SCREEN.y + 6, this.chat.from, 10, C.text).setFontStyle('bold');
    this.text(SCREEN.x + 36, SCREEN.y + 18, 'online', 7, C.accentText);
    this.text(SCREEN.x + 12, SCREEN.y + SCREEN.h - BAR_H / 2, 'Message', 8, C.muted).setOrigin(0, 0.5);
    this.text(SCREEN.x + SCREEN.w / 2, SCREEN.y + HEADER_H + 8, 'Today', 7, C.muted).setOrigin(0.5, 0);
    this.nextY = SCREEN.y + HEADER_H + 24;
    this.addBubble(first, false);
  }

  private showTyping(): void {
    const x = SCREEN.x + 6;
    const y = this.nextY;
    const g = this.add.graphics();
    g.fillStyle(C.bubble, 1).fillRoundedRect(x, y, 30, 16, 6);
    this.screen.add(g);
    const dots = [0, 1, 2].map((i) => {
      const d = this.add.circle(x + 9 + i * 6, y + 8, 1.7, 0x9aa6ad);
      this.screen.add(d);
      this.tweens.add({ targets: d, alpha: 0.25, duration: 300, yoyo: true, repeat: -1, delay: i * 150 });
      return d;
    });
    this.typing = [g, ...dots];
  }

  /** One incoming message, under the ones before. */
  private addBubble(s: string, animate = true): void {
    this.typing.forEach((o) => o.destroy());
    this.typing = [];
    const x = SCREEN.x + 6;
    const y = this.nextY;
    const body = this.text(x + 6, y + 4, s, 9, C.text).setWordWrapWidth(SCREEN.w * 0.72);
    const time = this.text(0, 0, this.chat.time, 6, C.muted);
    const w = Math.max(body.width + 10, body.width + time.width + 14);
    const h = body.height + 9;
    time.setPosition(x + w - time.width - 4, y + h - time.height - 2);
    const g = this.add.graphics();
    g.fillStyle(C.bubble, 1).fillRoundedRect(x, y, w, h, 6);
    g.fillTriangle(x, y, x + 8, y, x - 3, y - 0.5);
    this.screen.addAt(g, this.screen.length - 2);
    this.nextY = y + h + 5;
    if (animate) {
      for (const o of [g, body, time]) {
        o.setAlpha(0);
        this.tweens.add({ targets: o, alpha: 1, duration: 200 });
      }
    }
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    this.timer?.remove();
    this.tweens.add({
      targets: this.children.list,
      alpha: 0,
      duration: 300,
      onComplete: () => {
        this.events.emit('overlay-closed', this.chat.after);
        this.scene.stop();
      },
    });
  }
}
