import type { Dialogue, DialogueChoice } from '../types';
import { flag, setFlag } from '../state';

// ---------------------------------------------------------------------------
// Conversations. Each node is what the other person says, followed by what the
// player can answer. `once` choices disappear after they've been used; `show`
// hides a choice until something has been learned.
// ---------------------------------------------------------------------------

// The Mol7 courier in the Malmintori passage. A first sketch of the puzzle in
// story.md: he twisted his ankle on the way to the last pickup of the day, and as
// a "partner", not an employee, he has no insurance. Doing the delivery for him
// is left open for now.
const courierTopics: DialogueChoice[] = [
  { text: 'Rough night?', once: true, next: 'ankle', then: () => setFlag('courierAnkle') },
  {
    text: 'Were you on a delivery?',
    once: true,
    show: () => flag('courierAnkle'),
    next: 'order',
    then: () => setFlag('courierOrder'),
  },
  {
    text: 'Wait, the Nepalese place? Best momos in Malmi.',
    once: true,
    show: () => flag('courierOrder'),
    next: 'momos',
  },
  { text: 'Shouldn\'t you get that ankle looked at?', once: true, show: () => flag('courierAnkle'), next: 'doctor' },
  {
    text: "Doesn't Mol7 pay for that? Insurance or something?",
    once: true,
    show: () => flag('courierAnkle'),
    next: 'insurance',
    then: () => setFlag('courierNotEmployee'),
  },
  {
    text: 'I could do the delivery for you.',
    once: true,
    show: () => flag('courierOrder') && flag('courierNotEmployee'),
    next: 'offer',
    then: () => setFlag('courierOffer'),
  },
  { text: 'Nice bag.', once: true, next: 'bag' },
  { text: 'See you around.', next: 'bye' },
];

const courier: Dialogue = {
  name: 'Courier',
  portrait: 'portrait-courier',
  start: () => {
    const first = !flag('metCourier');
    setFlag('metCourier');
    return first ? 'first' : 'again';
  },
  nodes: {
    first: { say: ['What.', "If you're here to tell me to move, I can't. Literally."], choices: courierTopics },
    again: { say: ['You again.'], choices: courierTopics },
    ankle: {
      say: [
        'Slipped on the stairs down to the buses. Heard something go pop.',
        "Ankle's the size of a melon now. Can't put any weight on it.",
      ],
      choices: courierTopics,
    },
    order: {
      say: [
        'Last pickup of the day. The Nepalese place by Malmintori.',
        "It's ready by now. Getting cold. And I'm sitting here.",
      ],
      choices: courierTopics,
    },
    momos: {
      say: ['Great. Go and get some, then. Bring me a few while you\'re at it.', 'Oh, wait. You look as broke as I am.'],
      choices: courierTopics,
    },
    doctor: {
      say: [
        'With what money? A doctor costs more than I make in a day.',
        "And if I don't ride, I don't earn. Simple maths.",
      ],
      choices: courierTopics,
    },
    insurance: {
      say: [
        "Insurance? Mate. I'm not an employee.",
        "I'm a \"partner\". An independent entrepreneur. Says so in the app.",
        'Partners get no sick pay and no insurance. Partners get a rating.',
        "If I stop working, I can't pay the rent. If I can't pay the rent, I lose the flat.",
      ],
      choices: courierTopics,
    },
    offer: {
      say: [
        'You?',
        "You'd need my bag, my app and my bike. And if you mess it up, my rating's gone too.",
        'Let me think about it. Give me a minute.',
      ],
      choices: [],
    },
    bag: { say: ["Don't touch the bag."], choices: courierTopics },
    bye: { say: ["Yeah. I'll be here. Obviously."], choices: [] },
  },
};

export const DIALOGUES: Record<string, Dialogue> = { courier };
