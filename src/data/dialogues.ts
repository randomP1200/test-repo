import type { Dialogue, DialogueChoice } from '../types';
import { flag, setFlag, give, remove } from '../state';

// ---------------------------------------------------------------------------
// Conversations. Each node is what the other person says, followed by what the
// player can answer. `once` choices disappear after they've been used; `show`
// hides a choice until something has been learned.
// ---------------------------------------------------------------------------

// The Mol7 courier in the Malmintori passage (story.md, act 1). He twisted his
// ankle on the way to the last pickup of the day, and as a "partner", not an
// employee, he has no insurance. The player offers to ride for him: he hands
// over his phone and bag, the player does a few deliveries until the app wants
// a selfie, and they split the 15 € fifty-fifty.
//
// Visits go: first/again (talk) -> deal (after the offer) -> working (while
// riding) -> payout (after the deliveries) -> after.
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
    text: 'Wait, Makalu? Best momos in Malmi.',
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
    if (flag('paid')) return 'after';
    if (flag('deliveriesDone')) return 'payout';
    if (flag('gotJob')) return 'working';
    if (flag('courierOffer')) return 'deal';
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
        'Last pickup of the day. Makalu, the Nepalese place by Malmitalo.',
        'Other side of the tracks. I was on my way down the stairs when it happened.',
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
        "Insurance? Ha. I'm not an employee.",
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

    // ---- the deal
    deal: {
      say: [
        'Okay. I thought about it.',
        "You ride, we split whatever the app pays. Fifty-fifty.",
        "Phone's logged in. My bike's chained at the bottom of the stairs, other end of the tube. Code's 0-7-0-7.",
        'Down the stairs, across Ala-Malmintori, round the corner to Pekanraitti. Makalu is right by Malmitalo.',
      ],
      choices: [
        {
          text: 'Deal.',
          next: 'handover',
          then: () => {
            give('phone');
            give('mol7bag');
            setFlag('gotJob');
          },
        },
        { text: 'Let me think about it.', next: 'think' },
      ],
    },
    think: { say: ["Don't think too long. The momos won't."], choices: [] },
    handover: {
      say: [
        "Don't drop the phone. Don't eat the food.",
        'And if the app asks for anything weird, just... keep riding.',
      ],
      choices: [],
    },
    working: {
      say: ['Why are you still here? The momos are getting cold.'],
      choices: [
        { text: 'Where was Makalu again?', next: 'directions' },
        { text: 'On my way.' },
      ],
    },
    directions: {
      say: [
        'Other end of the tube, down the stairs to Ala-Malmintori, round the corner to Pekanraitti. Makalu is right by Malmitalo.',
        'Bike code 0-7-0-7. Go.',
      ],
      choices: [],
    },

    // ---- back from the deliveries
    payout: {
      say: ["You're back. And?"],
      choices: [{ text: 'Four deliveries. Then the app wanted a selfie.', next: 'selfie' }],
    },
    selfie: {
      say: [
        'A selfie. Of course it did.',
        "They check now and then that it's really me riding. Nobody else is allowed on my account.",
        "So now it's paused, and I get to call support and explain. They'll love that.",
        'Still. Four deliveries. How much?',
      ],
      choices: [
        {
          text: 'Fifteen euros, before it froze.',
          next: 'split',
          then: () => {
            remove('phone');
            remove('mol7bag');
            give('cash');
            setFlag('paid');
          },
        },
      ],
    },
    split: {
      say: [
        'Fifteen. Four runs in the rain, fifteen euros.',
        'Here. Seven fifty, cash. The app pays me on Monday. Probably.',
        'Thanks. Really. If they unpause me, I can ride tomorrow. On this ankle.',
      ],
      choices: [{ text: "That gets me to Kallio and back. My friend's buying the beer.", next: 'cheers' }],
    },
    cheers: { say: ['Lucky you. Drink one for me.'], choices: [] },
    after: {
      say: ['Go on. Kallio. Before your friend drinks your beer.'],
      choices: [{ text: 'Look after that ankle.', next: 'bye' }],
    },
    bye: { say: ["Yeah. I'll be here. Obviously."], choices: [] },
  },
};

export const DIALOGUES: Record<string, Dialogue> = { courier };
