# Adventure test

A small point-and-click adventure engine test: TypeScript + [Phaser 4](https://phaser.io), built with [Vite](https://vite.dev).
Eleven places painted from photos of Malmi (the station walkway, the stairwell behind its staff door, the station hall between the two tubes with Ravintola King Kong and the Malmin Siltatori fruit stand, the passage towards Malmintori, Malmintori's atrium with its dry fountain, seen from the tops of its two escalators in short cutscenes on the way through, the front of the Malmintori shopping centre, Ala-Malmintori outside Malmin Nova, Malmin Nova's upstairs lobby with the Amsterdam Coffee Shop, the hallway off it to the restrooms and the Holi Market liquor store, the same hallway from its far end, where two Securinator guards keep the liquor store and the back stairwell door, and where the roadie from Malmintori, once you tell him about his old band's reunion lager, gets hogtied and carried off after a cartoon scuffle, and Ravintola Makalu), three more made up (Nova's public restroom, with a dead hand dryer, where the cardigan gets washed; the top of Nova's back stairwell; and its roof, where two big exhaust fans spin under an awning in the rain and the washed cardigan can be dried; reached through Nova's lobby), and four in Kallio (Piritori, where zombie-like people shuffle round the square, a guy pushes a stolen-looking time trial bike and two parking wardens are ticketing a red Saab 900 convertible; Vaasankatu outside Ravintola Iltakoulu, with the bouncer's badly parked car and a familiar-looking guy squatting across the street; a close-up of Iltakoulu's door with the bouncer in it, which the camera zooms into when you walk up to the door; and the bar inside, empty for now. Two ways past the bouncer: zip-tie the broken umbrella back together for him, or ask him about his BMW on the crossing and tell the sighing parking warden about it, then watch him storm out to argue, get his ticket anyway and cry; reached on the bus once the courier is on his way home, or opened with `?room=piritori` and `?room=iltakoulu`), an animated character, rain that falls and splashes under your boots outdoors, people who move (a courier rocking with his hurt ankle, a smoker, a drinker, a twitchy guy who keeps looking over his shoulder, and a hooded ghost whose eyes follow you), an umbrella to pick up, and a first quest: help the injured Mol7 courier in the passage by riding his e-bike to Makalu and doing his deliveries, and split the pay. Then try to wheel him home in a shopping trolley from the station hall, as far as Malmintori's front door, where a wheel comes off. The three guys outside Malmintori will talk to you, too: the old roadie, the gopnik, a Ukrainian of very few words, and, once the courier needs something cold for his ankle, the shirtless one in the flaming beanie, who can get you something cold if you find him a top he's willing to wear. Once he has it, you play his shop run: a little maze chase inside the Spectrum supermarket, where you steer him with an on-screen joystick (or the arrow keys) past three Securinator guards, press the three red buttons in the corners to unlock the meat counter, grab the sirloin and get out. Caught three times, you can try again or skip it. Then strap the sirloin to the courier's ankle with the zip ties from the roof: he hobbles home, the beanie guy climbs the wall to the roof like a gecko, and you take the bus to Kallio, up Hämeentie past Paavalinkirkko in a short interlude.

Works with mouse and touch. Best played in landscape on phones.

## How to play

- A new game opens with the intro: the Earth from space, a dive down through Europe, the Nordics, southern Finland, Helsinki and Malmi, through the rain clouds and in through the roof of the tube at Malmi station, where a message comes in on the phone. **Skip ›** in the top-right corner (or Esc) jumps to the tube.
- **Tap** the floor to walk. Tap something to walk over and look at it. Every way out has a faint arrow on the floor, like a shadow: tap anywhere on it to leave. **Triple-tap** a way out to skip the walk and go straight through.
- **Double-tap** something to use it: pick it up, open it, whatever makes sense. Double-tap a person to talk: their portrait fills the left of the screen, what they say appears under it, and you pick your answers on the right. Tap to skip ahead.
- On a phone or tablet the game plays sideways: held upright, it asks to be turned, and on Android the first tap also goes fullscreen and locks it sideways.
- The inventory is hidden behind the **Inventory** tab at the bottom centre (or the I key). Tap it to slide the inventory up.
- **Drag** an item from the inventory onto something in the room to use it there; the inventory slides away as you drag. Tap an item to look at it.
- The **?** button in the top-right corner (or the space bar) lights up everything you can click, with names, for a few seconds.
- Progress is saved automatically in the browser. **Restart** starts over, from the intro.

## Run it on your own computer

Needs [Node.js](https://nodejs.org) (version 20 or newer).

```bash
npm install
npm run dev
```

Then open the address it prints. `npm run dev` also prints a network address you can open on a phone on the same Wi-Fi.

Add `?debug` to the address to see the clickable areas (green), the walkable floor (pink and yellow) and obstacles (orange).

Add `?room=piritori` (or any room's id) to start in that room. Add `?intro` to play the intro even with a saved game, or `?intro=7.5` to stop it 7.5 seconds in (to look at one moment of the dive).

## Where things are

| File | What it is |
| --- | --- |
| `src/data/rooms.ts` | The rooms: what's clickable, what it says, what it changes. Most game content goes here. |
| `src/data/items.ts` | Inventory items. |
| `src/data/dialogues.ts` | Conversations: what people say and the answers you can pick. |
| `src/state.ts` | Everything that changes during play (current room, flags, inventory), saved to the browser. |
| `src/scenes/RoomScene.ts` | The engine: walking, taps and double-taps, drag-and-drop inventory, hints, speech, room changes (zooming in and out of close-ups), and riding the courier's e-bike from room to room. |
| `src/scenes/IntroScene.ts` | The intro: the globe (a WebGL shader with day, night and city lights), then the painted zoom levels, the rain clouds and the dive through the tube's roof. |
| `src/scenes/TitleScene.ts` | Where and when the game starts ("Helsinki, Malmi Station", the day and the time), at the bottom of the screen from halfway down the intro's dive until the player takes out his phone in the tube. |
| `src/scenes/ChatScene.ts`, `src/data/chats.ts` | Messages on the player's phone, in the Wussup app: the lock screen, then the chat. |
| `src/scenes/DialogueScene.ts` | The conversation screen. |
| `src/scenes/DeliveryScene.ts` | The delivery run on the courier's phone, in the Mol7 app. |
| `src/scenes/weather.ts` | Rain outdoors: falling streaks, ripples on the wet ground, drips off awnings, and splashes under the player's boots. |
| `src/scenes/life.ts` | People who move: the courier rocking, the smoker, the drinker, the twitchy one, and the ghost's eyes. |
| `src/scenes/walkers.ts` | People who walk round a room on their own, like the shamblers on Piritori, with a hotspot that follows them. |
| `public/assets/` | Painted backgrounds, props (with extra poses for the people who move), the character's sprite sheets (walking, and pedalling the e-bike) and the parked e-bike. |
| `src/config.ts` | Screen size. The game is designed on a 640×270 stage (the shape of a phone held sideways), drawn at 2× for sharpness. |

## Next steps

- More rooms: the street below the stairwell, Sipoonkorpi.
- Walk areas as polygons instead of rectangles, and proper pathfinding.
- Sound, music and dialogue trees.
- Wrap for Android with Capacitor.
