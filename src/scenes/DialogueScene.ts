import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from '../config';
import { DIALOGUES } from '../data/dialogues';
import { flag, setFlag, save } from '../state';
import { COLORS, FONT } from '../ui';
import { asset } from '../assets';
import type { Dialogue, DialogueChoice } from '../types';

// The conversation screen, opened on top of the paused room:
//
//   +----------------------------+--------------+
//   |                            | › choice 1   |
//   |      their portrait        | › choice 2   |
//   |                            | › choice 3   |
//   +----------------------------+              |
//   | NAME                       |              |
//   | What they just said.       |              |
//   +----------------------------+--------------+

const PORTRAIT_W = 400;
const PORTRAIT_H = 200;
const CHOICE_X = PORTRAIT_W + 14;
const CHOICE_W = STAGE_W - CHOICE_X - 12;
const ME = 'Me';

interface Line {
  who: string;
  text: string;
}

export class DialogueScene extends Phaser.Scene {
  private id = '';
  private dlg!: Dialogue;
  private nameLabel!: Phaser.GameObjects.Text;
  private lineText!: Phaser.GameObjects.Text;
  private more!: Phaser.GameObjects.Text;
  private choiceObjects: Phaser.GameObjects.Text[] = [];
  private lines: Line[] = [];
  /** The player's line for back in the room, from the last choice that had one. */
  private after: string | undefined;
  /** A scene to play once this one closes, from the last choice that had one. */
  private next: string | undefined;
  private onDone: () => void = () => {};
  private timer: Phaser.Time.TimerEvent | null = null;
  private closing = false;

  constructor() {
    super('dialogue');
  }

  private node?: string;

  /** `node`: start there instead of at the dialogue's `start`, e.g. when handed an item. */
  init(data: { id: string; node?: string }): void {
    this.id = data.id;
    this.node = data.node;
    this.dlg = DIALOGUES[data.id];
    this.choiceObjects = [];
    this.lines = [];
    this.after = undefined;
    this.next = undefined;
    this.timer = null;
    this.closing = false;
  }

  preload(): void {
    const key = `portrait-${this.dlg.portrait}`;
    if (!this.textures.exists(key)) this.load.image(key, asset(`${this.dlg.portrait}.jpg`));
  }

  create(): void {
    const cam = this.cameras.main;
    cam.setZoom(RENDER_SCALE);
    cam.centerOn(STAGE_W / 2, STAGE_H / 2);
    cam.setBackgroundColor('#000000');

    this.add.image(0, 0, `portrait-${this.dlg.portrait}`).setOrigin(0).setDisplaySize(PORTRAIT_W, PORTRAIT_H);
    this.add.rectangle(0, PORTRAIT_H, PORTRAIT_W, STAGE_H - PORTRAIT_H, COLORS.panel).setOrigin(0);
    this.add.rectangle(PORTRAIT_W, 0, STAGE_W - PORTRAIT_W, STAGE_H, 0x14111d).setOrigin(0);
    this.add.rectangle(PORTRAIT_W, 0, 1.5, STAGE_H, COLORS.edge).setOrigin(0);
    this.add.rectangle(0, PORTRAIT_H, PORTRAIT_W, 1.5, COLORS.edge).setOrigin(0);

    this.nameLabel = this.text(12, PORTRAIT_H + 6, '', 11, COLORS.label);
    this.lineText = this.text(12, PORTRAIT_H + 21, '', 14, COLORS.speech).setWordWrapWidth(PORTRAIT_W - 24);
    this.more = this.text(PORTRAIT_W - 10, STAGE_H - 6, '▼', 10, COLORS.text).setOrigin(1, 1).setVisible(false);
    this.tweens.add({ targets: this.more, alpha: 0.2, duration: 500, yoyo: true, repeat: -1 });

    // While a line is showing, a tap anywhere moves on to the next one.
    // (Taps on a choice are handled by the choice itself.)
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0 && this.more.visible) this.advance();
    });

    cam.fadeIn(150, 0, 0, 0);
    const start = this.node ?? (typeof this.dlg.start === 'function' ? this.dlg.start() : this.dlg.start);
    this.goto(start);
  }

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color })
      .setResolution(RENDER_SCALE * Math.max(1, window.devicePixelRatio || 1));
  }

  // ---------------------------------------------------------------- flow

  private goto(nodeId: string): void {
    const node = this.dlg.nodes[nodeId];
    this.speak(
      node.say.map((text) => ({ who: this.dlg.name, text })),
      () => {
        const choices = node.choices.filter((c) => this.offered(c));
        if (choices.length) this.showChoices(choices);
        else this.close();
      },
    );
  }

  private offered(c: DialogueChoice): boolean {
    if (c.once && flag(this.saidKey(c))) return false;
    return !c.show || c.show();
  }

  private saidKey(c: DialogueChoice): string {
    return `said:${this.id}:${c.text}`;
  }

  private pick(c: DialogueChoice): void {
    this.clearChoices();
    if (c.once) setFlag(this.saidKey(c));
    c.then?.();
    if (c.after) this.after = c.after;
    if (c.scene) this.next = c.scene;
    save();
    this.speak([{ who: ME, text: c.text }], () => (c.next ? this.goto(c.next) : this.close()));
  }

  /** Show lines one at a time; each moves on by itself after a while, or on a tap. */
  private speak(lines: Line[], onDone: () => void): void {
    this.lines = [...lines];
    this.onDone = onDone;
    this.advance();
  }

  private advance(): void {
    this.timer?.remove();
    this.timer = null;
    const line = this.lines.shift();
    if (!line) {
      this.more.setVisible(false);
      this.onDone();
      return;
    }
    const mine = line.who === ME;
    this.nameLabel.setText(line.who.toUpperCase()).setColor(mine ? COLORS.sentence : COLORS.label);
    this.lineText.setText(mine ? `“${line.text}”` : line.text).setColor(mine ? COLORS.sentence : COLORS.speech);
    this.more.setVisible(true);
    this.timer = this.time.delayedCall(1400 + line.text.length * 45, () => this.advance());
  }

  private showChoices(choices: DialogueChoice[]): void {
    let y = 14;
    for (const c of choices) {
      const bullet = this.text(CHOICE_X, y, '›', 13, COLORS.label);
      const t = this.text(CHOICE_X + 12, y, c.text, 13, COLORS.text)
        .setWordWrapWidth(CHOICE_W - 12)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor(COLORS.speech));
      t.on('pointerout', () => t.setColor(COLORS.text));
      t.on('pointerdown', () => this.pick(c));
      this.choiceObjects.push(bullet, t);
      y += t.height + 9;
    }
  }

  private clearChoices(): void {
    this.choiceObjects.forEach((t) => t.destroy());
    this.choiceObjects = [];
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    this.timer?.remove();
    this.cameras.main.fadeOut(150, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.events.emit('overlay-closed', this.after, this.next);
      this.scene.stop();
    });
  }
}
