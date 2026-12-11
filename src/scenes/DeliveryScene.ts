import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { setFlag, save } from '../state';
import { COLORS, FONT } from '../ui';

// The delivery run on the courier's phone, played out in the Mol7 app instead
// of in rooms of their own. Four orders from Ravintola Makalu, then the app asks
// for a selfie to check that the account holder is the one riding, and the
// account gets paused. Opened from Makalu's door (rooms.ts) while the player
// has his phone and bag.
//
//   +-----------------------+-----------+-----------------+
//   |                       | MOL7  €€€ |                 |
//   |  what the player      | order     |                 |
//   |  thinks on the way    | order     |                 |
//   |                       | order     |                 |
//   +-----------------------+-----------+-----------------+

const PHONE = { x: 230, y: 8, w: 180, h: 254 };
const SCREEN = { x: PHONE.x + 7, y: PHONE.y + 14, w: PHONE.w - 14, h: PHONE.h - 26 };
const HEADER_H = 26;
const CARD_H = 44;
const MUSTARD = 0xd9a62b;

interface Order {
  to: string;
  food: string;
  pay: number;
  km: string;
  thought: string;
}

const ORDERS: Order[] = [
  {
    to: 'Pihlajamäki',
    food: '2 × chicken momo, garlic naan',
    pay: 3.4,
    km: '2,6 km',
    thought: 'Pihlajamäki. Eighth floor, and the lift was out. Of course it was.',
  },
  {
    to: 'Tapanila',
    food: 'Vegetable momo, dal makhani',
    pay: 4.1,
    km: '3,4 km',
    thought: 'Tapanila. No tip, but they did write "thx!!" in the app.',
  },
  {
    to: 'Ala-Malmi',
    food: 'Lamb curry, rice, mango lassi',
    pay: 3.2,
    km: '1,9 km',
    thought: 'Ala-Malmi. The rain finds every hole in this jacket.',
  },
  {
    to: 'Pukinmäki',
    food: 'Momo platter for four',
    pay: 4.3,
    km: '3,8 km',
    thought: 'Pukinmäki. My legs would like to file a complaint.',
  },
];

/** Said back at the courier's side, where the game cuts to after the phone is put away (rooms.ts). */
const AFTER = "Bike's back outside Nova, locked. Fifteen euros for four runs in the rain. Time to give him his things back.";

const euros = (v: number): string => `${v.toFixed(2).replace('.', ',')} €`;

interface Step {
  run: () => void;
  /** Milliseconds before the next step. Leave out to wait for a button. */
  wait?: number;
}

export class DeliveryScene extends Phaser.Scene {
  private steps: Step[] = [];
  private timer: Phaser.Time.TimerEvent | null = null;
  private waiting = false;
  private closing = false;
  private earned = 0;
  private shown = { v: 0 };
  private earnings!: Phaser.GameObjects.Text;
  private thought!: Phaser.GameObjects.Text;
  private online!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private cards: { box: Phaser.GameObjects.Graphics; texts: Phaser.GameObjects.Text[]; status: Phaser.GameObjects.Text }[] = [];
  private screenObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('deliveries');
  }

  init(): void {
    this.steps = [];
    this.timer = null;
    this.waiting = false;
    this.closing = false;
    this.earned = 0;
    this.shown = { v: 0 };
    this.cards = [];
    this.screenObjects = [];
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    cam.setBackgroundColor('#000000');

    // Makalu, dimmed, behind the phone.
    this.add.image(0, 0, 'bg-makalu').setOrigin(0).setDisplaySize(STAGE_W, STAGE_H);
    this.add.rectangle(0, 0, STAGE_W, STAGE_H, 0x0b0a12, 0.78).setOrigin(0);

    const g = this.add.graphics();
    g.fillStyle(0x0d0d10, 1).fillRoundedRect(PHONE.x, PHONE.y, PHONE.w, PHONE.h, 16);
    g.lineStyle(1.5, 0x3a3a44, 1).strokeRoundedRect(PHONE.x, PHONE.y, PHONE.w, PHONE.h, 16);
    g.fillStyle(0x17171c, 1).fillRect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
    g.fillStyle(0x2a2a30, 1).fillRoundedRect(PHONE.x + PHONE.w / 2 - 18, PHONE.y + 5, 36, 4, 2);

    // App header: Mol7 Partner, and what this shift has earned so far.
    g.fillStyle(MUSTARD, 1).fillRect(SCREEN.x, SCREEN.y, SCREEN.w, HEADER_H);
    this.text(SCREEN.x + 7, SCREEN.y + 4, 'Mol7', 13, '#111111').setFontStyle('bold');
    this.text(SCREEN.x + 8, SCREEN.y + 17, 'PARTNER', 6, '#3a2c08');
    this.earnings = this.text(SCREEN.x + SCREEN.w - 7, SCREEN.y + 8, euros(0), 11, '#111111')
      .setOrigin(1, 0)
      .setFontStyle('bold');
    this.online = this.text(SCREEN.x + 7, SCREEN.y + HEADER_H + 4, '● Online · Malmi · 7 °C, rain', 7, '#8fd18a');

    this.thought = this.text(18, 96, '', 13, COLORS.speech).setWordWrapWidth(PHONE.x - 34);
    this.hint = this.text(STAGE_W - 10, STAGE_H - 8, 'tap to hurry', 9, '#6d6880').setOrigin(1, 1);

    // A tap anywhere moves on, except while the app is waiting for a button.
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0 && !this.waiting) this.next();
    });

    this.plan();
    cam.fadeIn(200, 0, 0, 0);
    this.time.delayedCall(250, () => this.next());
  }

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1));
  }

  // ---------------------------------------------------------------- the run

  private plan(): void {
    const think = (s: string, wait = 1600 + s.length * 40): Step => ({ run: () => this.think(s), wait });
    this.steps.push(think('Momos in the bag, bag on my back, bike unlocked. Right, app. What have you got?', 2800));

    ORDERS.forEach((o, i) => {
      this.steps.push({ run: () => this.addCard(o), wait: 1300 });
      this.steps.push({ run: () => this.setStatus(`Picked up ✓  ·  on the way, ${o.km}`, '#e0c36a'), wait: 1500 });
      this.steps.push({
        run: () => {
          this.setStatus(`Delivered ✓  +${euros(o.pay)}  ·  tip ${euros(0)}`, '#8fd18a');
          this.earn(o.pay);
          this.think(o.thought);
        },
        wait: 1800 + o.thought.length * 40,
      });
      if (i === 0) this.steps.push(think('Another one from Makalu. Must be the only place open in this rain.'));
    });

    this.steps.push(think(`${euros(15)}. Not bad for a beginner.`, 2000));
    this.steps.push({ run: () => this.identityCheck() });
  }

  private next(): void {
    if (this.closing) return;
    this.timer?.remove();
    this.timer = null;
    const step = this.steps.shift();
    if (!step) {
      this.close();
      return;
    }
    step.run();
    this.waiting = step.wait === undefined;
    if (!this.waiting) this.timer = this.time.delayedCall(step.wait!, () => this.next());
  }

  private think(s: string): void {
    this.thought.setText(s).setAlpha(0);
    this.tweens.add({ targets: this.thought, alpha: 1, duration: 200 });
  }

  private addCard(o: Order): void {
    this.tweens.add({ targets: this.thought, alpha: 0, duration: 200 });
    // Newest order on top; the older ones slide down and fade.
    for (const c of this.cards) {
      this.tweens.add({ targets: [c.box, ...c.texts, c.status], y: `+=${CARD_H + 5}`, alpha: 0.55, duration: 250 });
    }
    const x = SCREEN.x + 5;
    const y = SCREEN.y + HEADER_H + 18;
    const w = SCREEN.w - 10;
    const box = this.add.graphics({ x: 0, y: 0 });
    box.fillStyle(0x24242b, 1).fillRoundedRect(x, y, w, CARD_H, 5);
    box.fillStyle(MUSTARD, 1).fillRect(x, y + 5, 2.5, CARD_H - 10);
    const texts = [
      this.text(x + 8, y + 4, `Ravintola Makalu → ${o.to}`, 9, '#f2efe6').setFontStyle('bold'),
      this.text(x + 8, y + 17, o.food, 8, '#a9a5b6'),
    ];
    const status = this.text(x + 8, y + 29, 'New order · picking up…', 8, '#d9a62b');
    const card = { box, texts, status };
    this.cards.unshift(card);
    this.screenObjects.push(box, ...texts, status);
    for (const obj of [box, ...texts, status]) {
      obj.setAlpha(0);
      this.tweens.add({ targets: obj, alpha: 1, duration: 250 });
    }
    // Keep the screen tidy: only the latest few cards fit.
    if (this.cards.length > 4) {
      const old = this.cards.pop()!;
      [old.box, ...old.texts, old.status].forEach((obj) => obj.destroy());
    }
  }

  /** Update the order in progress (always the newest card). */
  private setStatus(s: string, color: string): void {
    this.cards[0]?.status.setText(s).setColor(color);
  }

  private earn(v: number): void {
    this.earned = Math.round((this.earned + v) * 100) / 100;
    this.tweens.add({
      targets: this.shown,
      v: this.earned,
      duration: 600,
      onUpdate: () => this.earnings.setText(euros(this.shown.v)),
      onComplete: () => this.earnings.setText(euros(this.earned)),
    });
  }

  // ---------------------------------------------------------------- the selfie

  private clearScreen(): void {
    this.screenObjects.forEach((o) => o.destroy());
    this.screenObjects = [];
    this.cards = [];
  }

  private identityCheck(): void {
    this.clearScreen();
    const x = SCREEN.x + 10;
    const w = SCREEN.w - 20;
    const top = SCREEN.y + HEADER_H + 22;
    this.screenObjects.push(
      this.text(x, top, 'Identity check', 12, '#f2efe6').setFontStyle('bold'),
      this.text(
        x,
        top + 20,
        "To keep Mol7 safe, we sometimes ask partners to confirm that they're the account holder.\n\nIt only takes a second!",
        8,
        '#a9a5b6',
      ).setWordWrapWidth(w),
    );
    const by = SCREEN.y + SCREEN.h - 44;
    const btn = this.add.graphics();
    btn.fillStyle(MUSTARD, 1).fillRoundedRect(x, by, w, 26, 13);
    const label = this.text(x + w / 2, by + 13, 'Take selfie', 11, '#111111').setOrigin(0.5).setFontStyle('bold');
    const zone = this.add.zone(x, by, w, 26).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.once('pointerdown', () => this.takeSelfie());
    this.screenObjects.push(btn, label, zone);
    this.think('"If the app asks for anything weird, keep riding." Right.');
    this.hint.setText('');
    this.tweens.add({ targets: label, scale: 1.08, duration: 450, yoyo: true, repeat: -1 });
  }

  private takeSelfie(): void {
    this.clearScreen();
    this.think('Hold still. Look natural. Look like a guy called...');

    // The front camera: the player's own face, where the account holder's should be.
    const vx = SCREEN.x + 12;
    const vy = SCREEN.y + HEADER_H + 14;
    const vw = SCREEN.w - 24;
    const vh = 118;
    const frame = this.add.graphics();
    frame.fillStyle(0x2b3340, 1).fillRect(vx, vy, vw, vh);
    const crop = { x: 46, y: 0, w: 70, h: 82 };
    const s = Math.min(vw / crop.w, vh / crop.h);
    const face = this.add
      .image(0, 0, 'hero', 8)
      .setOrigin(0)
      .setCrop(crop.x, crop.y, crop.w, crop.h)
      .setScale(s);
    face.setPosition(vx + (vw - crop.w * s) / 2 - crop.x * s, vy + (vh - crop.h * s) / 2 - crop.y * s);
    const guide = this.add.graphics();
    guide.lineStyle(1.5, 0xffffff, 0.8).strokeEllipse(vx + vw / 2, vy + vh / 2, 62, 84);
    const status = this.text(vx + vw / 2, vy + vh + 12, 'Hold still…', 9, '#f2efe6').setOrigin(0.5, 0);
    this.screenObjects.push(frame, face, guide, status);

    this.steps = [
      { run: () => status.setText('Checking…'), wait: 1500 },
      {
        run: () => {
          guide.clear().lineStyle(2, 0xe0533d, 1).strokeEllipse(vx + vw / 2, vy + vh / 2, 62, 84);
          status.setText("Face doesn't match\nthe account holder.").setColor('#ff8a73').setAlign('center');
          this.screenObjects.push(
            this.text(vx + vw / 2, vy + vh + 40, 'Account paused.\nContact Partner Support.', 8, '#a9a5b6')
              .setOrigin(0.5, 0)
              .setAlign('center'),
          );
          this.earnings.setText('PAUSED').setColor('#7a1d10');
          this.online.setText('● Offline · account paused').setColor('#ff8a73');
        },
        wait: 2200,
      },
      { run: () => this.think("Well. That's the end of my career in logistics."), wait: 3200 },
    ];
    this.waiting = false;
    this.hint.setText('tap to hurry');
    this.timer = this.time.delayedCall(1500, () => this.next());
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    this.timer?.remove();
    setFlag('deliveriesDone');
    save();
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.events.emit('overlay-closed', AFTER);
      this.scene.stop();
    });
  }
}
