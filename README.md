# Adventure test

A small point-and-click adventure engine test: TypeScript + [Phaser 4](https://phaser.io), built with [Vite](https://vite.dev).
Two rooms, four verbs (Look, Take, Use, Talk), an inventory and one short puzzle. All art is placeholder shapes drawn in code.

Works with mouse and touch. Best played in landscape on phones.

## How to play

- Pick a verb, then tap something in the room. Tap the floor to walk.
- To use an item: tap it in the inventory (with any verb except Look), then tap the target.
- With **Look** selected, tapping an inventory item describes it.
- Progress is saved automatically in the browser. **Restart** starts over.

## Run it on your own computer

Needs [Node.js](https://nodejs.org) (version 20 or newer).

```bash
npm install
npm run dev
```

Then open the address it prints. `npm run dev` also prints a network address you can open on a phone on the same Wi-Fi.

Add `?debug` to the address to see the clickable areas (green) and the walkable floor (pink).

## Where things are

| File | What it is |
| --- | --- |
| `src/data/rooms.ts` | The rooms: what's clickable, what it says, what it changes. Most game content goes here. |
| `src/data/items.ts` | Inventory items. |
| `src/state.ts` | Everything that changes during play (current room, flags, inventory), saved to the browser. |
| `src/scenes/RoomScene.ts` | The engine: walking, verbs, inventory panel, speech, room changes. |
| `src/config.ts` | Screen size. The game is designed on a 640×360 stage, drawn at 2× for sharpness. |

## Next steps

- Replace placeholder art with painted backgrounds and sprites.
- Walk areas as polygons instead of rectangles, and pathfinding around furniture.
- Sound, music and dialogue trees.
- Wrap for Android with Capacitor.
