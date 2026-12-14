import Phaser from 'phaser';
import { STAGE_W, STAGE_H, RENDER_SCALE } from './config';
import { give, hadSave, save, setFlag, state } from './state';
import { IntroScene } from './scenes/IntroScene';
import { RoomScene } from './scenes/RoomScene';
import { DialogueScene } from './scenes/DialogueScene';
import { DeliveryScene } from './scenes/DeliveryScene';
import { ChatScene } from './scenes/ChatScene';
import { TitleScene } from './scenes/TitleScene';
import { ShopScene } from './scenes/ShopScene';
import { BusScene } from './scenes/BusScene';
import { preferLandscape } from './landscape';

// A new game opens with the intro; a saved one carries on where it was (?intro plays it anyway).
// ?room=piritori starts in that room, for trying out rooms the story doesn't reach yet.
const params = new URLSearchParams(location.search);
const jump = params.get('room');
if (jump) state.room = jump;
// For trying out puzzles the story doesn't reach yet: ?give=cardigan,zipties&flags=cardiganWet
for (const item of params.get('give')?.split(',') ?? []) give(item);
for (const f of params.get('flags')?.split(',') ?? []) setFlag(f);
if (params.has('give') || params.has('flags')) save();
const intro = (!hadSave && !jump) || params.has('intro');
const rest = [DialogueScene, DeliveryScene, ChatScene, ShopScene, BusScene, TitleScene];

const game = new Phaser.Game({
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

preferLandscape();

// ?debug: the game on window, for poking at it from the browser console.
if (params.has('debug')) (window as unknown as { game: Phaser.Game }).game = game;
