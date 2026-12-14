import type { Combine, Item } from '../types';
import { flag, give, remove } from '../state';

export const ITEMS: Record<string, Item> = {
  umbrella: {
    name: 'umbrella',
    look: () =>
      flag('bouncerWet')
        ? "Three bent spokes and one torn panel. With something to splint the spokes and hold the panel together, it'd keep a bouncer dry."
        : 'A black umbrella with a proper wooden handle. Three bent spokes and one torn panel. Still better than nothing.',
  },
  umbrellaFixed: {
    name: 'fixed umbrella',
    look: 'The umbrella, splinted and stitched with zip ties. Ugly as sin. Opens, stays open, keeps the rain off. A gift fit for a bouncer.',
  },
  phone: {
    name: "courier's phone",
    look: 'His phone, in a cracked case. The Mol7 app is open: one order waiting at Ravintola Makalu.',
  },
  mol7bag: {
    name: 'Mol7 bag',
    look: 'The Mol7 bag. Big enough to sleep in, and it smells of every dinner it has ever carried.',
  },
  bikekeys: {
    name: 'bike keys',
    look: 'His bike keys, on a ring with a tiny plastic momo. The small one opens the ring lock, the big one the battery.',
  },
  cash: {
    name: '7,50 €',
    look: "Seven euros fifty. Enough for the bus to Kallio and back. The beer's on my friend.",
  },
  cardigan: {
    name: 'cardigan',
    look: () =>
      flag('cardiganDry')
        ? 'The cardigan, washed and dried on a roof. Warm, and it smells faintly of doughnuts. Respectable.'
        : flag('cardiganWet')
          ? 'The cardigan, washed. Clean, but soaking wet. Nobody wears that in October.'
          : flag('cardiganStinks')
            ? "The cardigan. It needs a wash: soap, water, and somewhere out of the rain. Not a puddle."
            : 'A beige knitted cardigan off the hooks in the passage. Buttons and all. It smells of the station: wet concrete, old smoke, and something worse.',
  },
  cardiganTied: {
    name: 'zip-tied cardigan',
    look: 'The wet cardigan, a zip tie through every other buttonhole, loops left open. Ready to hang on something that blows warm air.',
  },
  zipties: {
    name: 'zip ties',
    look: 'A bundle of black zip ties. Pull one tight, and it never lets go.',
  },
  cutters: {
    name: 'wire cutters',
    look: "Red-handled wire cutters. They'd go through a zip tie like it isn't there.",
  },
  tape: {
    name: 'electrical tape',
    look: 'Black electrical tape, a roll and a half. It fixes everything, for a while.',
  },
  trolley: {
    name: 'shopping trolley',
    look: "A shopping trolley from the station hall. Don't ask where I'm keeping it. One wheel has ideas of its own.",
  },
  sirloin: {
    name: 'sirloin',
    look: "A whole sirloin from Spectrum, still in its packaging, frozen solid. Cold as a gravestone. Exactly what a swollen ankle wants.",
  },
};

// Dropping one item on another in the inventory (either way round).
export const COMBINE: Combine[] = [
  {
    // The umbrella from the Malmi stairwell, fixed for the soaked bouncer at Iltakoulu (story.md, act 1).
    // Only once he's said he'd give anything for one: before that, it's kept the rain off this far.
    items: ['umbrella', 'zipties'],
    use: () => {
      if (!flag('bouncerWet')) return "I could fix it up with zip ties. But it's kept the worst of the rain off me this far. Why bother?";
      remove('umbrella');
      give('umbrellaFixed');
      return 'A zip tie on every bent spoke, splinted straight, and a row of them stitching the torn panel shut. Ugly. But it holds.';
    },
  },
  {
    // Another way to dry the cardigan on the roof (rooms.ts, `dryOnFan`): tied first, then onto a fan.
    items: ['cardigan', 'zipties'],
    use: () => {
      if (flag('cardiganDry')) return "It's dry. It doesn't need tying to anything.";
      if (!flag('cardiganWet')) return "Tie it to what? It needs a wash first anyway.";
      remove('cardigan');
      give('cardiganTied');
      return 'A zip tie through every other buttonhole, loops left open. Ready to tie onto something.';
    },
  },
  // The sirloin goes on the courier's ankle, not together in the inventory: a pointer to him.
  {
    items: ['sirloin', 'zipties'],
    use: () => "Strapping a steak to nothing? It's his ankle it wants to go round. I'll do it on him.",
  },
  {
    items: ['sirloin', 'tape'],
    use: () => "Tape won't stick to a wet, frozen steak. Something that pulls tight would hold it, round his ankle.",
  },
];
