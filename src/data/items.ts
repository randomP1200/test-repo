import type { Item } from '../types';
import { flag } from '../state';

export const ITEMS: Record<string, Item> = {
  umbrella: {
    name: 'umbrella',
    look: 'A black umbrella with a proper wooden handle. Three bent spokes and one torn panel. Still better than nothing.',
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
