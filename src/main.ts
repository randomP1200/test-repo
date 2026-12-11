import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from './config';
import { RoomScene } from './scenes/RoomScene';
import { DialogueScene } from './scenes/DialogueScene';
import { DeliveryScene } from './scenes/DeliveryScene';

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
  scene: [RoomScene, DialogueScene, DeliveryScene],
});
