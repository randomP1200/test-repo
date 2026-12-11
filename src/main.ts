import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from './config';
import { hadSave } from './state';
import { IntroScene } from './scenes/IntroScene';
import { RoomScene } from './scenes/RoomScene';
import { DialogueScene } from './scenes/DialogueScene';
import { DeliveryScene } from './scenes/DeliveryScene';
import { ChatScene } from './scenes/ChatScene';

// A new game opens with the intro; a saved one carries on where it was (?intro plays it anyway).
const intro = !hadSave || new URLSearchParams(location.search).has('intro');
const rest = [DialogueScene, DeliveryScene, ChatScene];

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: STAGE_W * RENDER_SCALE,
  height: STAGE_H * RENDER_SCALE,
  backgroundColor: '#000000',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  // The first scene in the list starts.
  scene: intro ? [IntroScene, RoomScene, ...rest] : [RoomScene, IntroScene, ...rest],
});
