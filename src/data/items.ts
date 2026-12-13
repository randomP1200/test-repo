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
      flag('cardiganStinks')
        ? "The cardigan. It needs a wash: soap, water, and somewhere out of the rain. Not a puddle."
        : 'A beige knitted cardigan off the hooks in the passage. Buttons and all. It smells of the station: wet concrete, old smoke, and something worse.',
  },
  trolley: {
    name: 'shopping trolley',
    look: "A shopping trolley from the station hall. Don't ask where I'm keeping it. One wheel has ideas of its own.",
  },
};
