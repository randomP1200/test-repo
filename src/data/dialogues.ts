import type { Dialogue, DialogueChoice } from '../types';
import { flag, setFlag, give, remove, has } from '../state';

// ---------------------------------------------------------------------------
// Conversations. Each node is what the other person says, followed by what the
// player can answer. `once` choices disappear after they've been used; `show`
// hides a choice until something has been learned.
// ---------------------------------------------------------------------------

// The Mol7 courier in the Malmintori passage (story.md, act 1). He twisted his
// ankle on the way to the last pickup of the day, and as a "partner", not an
// employee, he has no insurance. The player offers to ride for him: he hands
// over his phone, his bag and the keys to his e-bike (parked outside Malmin
// Nova), the player rides to Makalu and does a few deliveries until the app
// wants a selfie, and they split the 15 € fifty-fifty.
//
// Visits go: first/again (talk) -> deal (after the offer) -> working (before
// setting off) / bikeAway (bike left at Makalu) -> payout (after the
// deliveries) -> stuck (paid, but he can't walk) -> waiting (the player has
// promised to get him home) -> loaded (in the trolley from the station hall,
// in the passage) -> broken / stillCold (the trolley broke down outside
// Malmintori, and he needs something cold on the ankle).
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

// After the split: the player offers to get him home (story.md, "helping the courier home").
const homeChoice: DialogueChoice = { text: 'How are you getting home, on that ankle?', next: 'home' };

const courier: Dialogue = {
  name: 'Courier',
  portrait: 'portrait-courier',
  start: () => {
    if (flag('trolleyBroke')) {
      if (has('sirloin')) return flag('sirloinShown') ? 'sirloinAgain' : 'sirloin';
      return flag('needCold') ? 'stillCold' : 'broken';
    }
    if (flag('courierLoaded')) return 'loaded';
    if (flag('helpHome')) return 'waiting';
    if (flag('paid')) return 'stuck';
    if (flag('deliveriesDone')) return 'payout';
    if (flag('bikeOut')) return 'bikeAway';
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
        "I'd left the bike outside Malmin Nova and run one down to the buses on foot. Quicker through the station.",
        "That's when the stairs got me. Makalu's order is ready by now. Getting cold. And I'm sitting here.",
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
        "Phone's logged in. My bike's outside Malmin Nova, other end of the tube. Black e-bike, ring lock on the back wheel.",
        'Across Ala-Malmintori, round the corner to Pekanraitti. Makalu is right by Malmitalo.',
      ],
      choices: [
        {
          text: 'Deal.',
          next: 'handover',
          then: () => {
            give('phone');
            give('mol7bag');
            give('bikekeys');
            setFlag('gotJob');
          },
        },
        { text: 'Let me think about it.', next: 'think' },
      ],
    },
    think: { say: ["Don't think too long. The momos won't."], choices: [] },
    handover: {
      say: [
        'Keys. Small one for the lock, big one for the battery.',
        "Don't drop the phone. Don't eat the food.",
        'And if the app asks for anything weird, just... keep riding.',
      ],
      choices: [],
    },
    working: {
      say: ['Why are you still here? The momos are getting cold.'],
      choices: [
        { text: 'Where was Makalu again?', next: 'directions' },
        // Only for a game saved before the bike had keys.
        { text: 'You never gave me the bike keys.', show: () => !has('bikekeys'), next: 'keys', then: () => give('bikekeys') },
        { text: 'On my way.' },
      ],
    },
    directions: {
      say: [
        'My bike is outside Malmin Nova, other end of the tube. Ride across Ala-Malmintori, round the corner to Pekanraitti.',
        'Makalu is right by Malmitalo. Go.',
      ],
      choices: [],
    },
    keys: { say: ["Didn't I? Here. Small one for the lock, big one for the battery."], choices: [] },
    bikeAway: {
      say: ['You left my bike outside Makalu? In Malmi? Go back before somebody rides off with it.'],
      choices: [{ text: 'On my way.' }],
    },

    // ---- back from the deliveries
    payout: {
      say: ["You're back. How's my bike?"],
      choices: [{ text: 'Locked up outside Nova. Not a scratch.', next: 'rounds' }],
    },
    rounds: {
      say: ['Good. And the deliveries?'],
      choices: [{ text: 'Four. Then the app wanted a selfie.', next: 'selfie' }],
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
          text: 'Fifteen euros, before it froze. Here, your phone and your keys.',
          next: 'split',
          then: () => {
            remove('phone');
            remove('mol7bag');
            remove('bikekeys');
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
    cheers: { say: ['Lucky you. Drink one for me.'], choices: [homeChoice] },

    // ---- getting him home
    stuck: {
      say: ['Go on. Kallio. Before your friend drinks your beer.'],
      choices: [homeChoice, { text: 'Look after that ankle.', next: 'bye' }],
    },
    home: {
      say: [
        'Home? Over the tracks and up the hill. Twenty minutes, on two good feet.',
        "On one, I don't know. I'll sit here until it stops hurting. Or until Monday.",
      ],
      choices: [
        { text: 'A taxi?', once: true, next: 'taxi' },
        { text: "I'll get you home. Somehow.", next: 'somehow', then: () => setFlag('helpHome') },
      ],
    },
    taxi: {
      say: ['With seven fifty? A taxi driver would laugh at me through the window and drive off.'],
      choices: [{ text: "I'll get you home. Somehow.", next: 'somehow', then: () => setFlag('helpHome') }],
    },
    somehow: {
      say: [
        'Somehow.',
        "You're serious. You've got your bus fare and you're still here.",
        "Okay. But I can't hop all the way. You'd have to carry me. Or wheel me, like a sack of potatoes.",
      ],
      choices: [],
    },
    waiting: {
      say: ['So. Somehow?', "I'm not hopping. Carry me, or find something with wheels."],
      choices: [{ text: 'Working on it.', next: 'bye' }],
    },
    loaded: {
      say: ['This is the least dignified moment of my life.', 'And I deliver dinners on a bike, in the rain, for a rating.'],
      choices: [{ text: 'Hold on to the bag. Next stop, Malmintori.', next: 'puddles' }],
    },
    puddles: { say: ['Mind the puddles.'], choices: [] },
    broken: {
      say: ["Well. That's that, then.", "And no, I'm not getting out and walking. I tried it in my head. It hurt."],
      choices: [{ text: 'Can you put any weight on it at all?', next: 'swelling' }],
    },
    swelling: {
      say: [
        "Look at it. It isn't an ankle any more, it's a balloon. The boot's the only thing holding it together.",
        'It needs something cold on it, wrapped on tight, to bring the swelling down.',
        'Then I could hobble. Slowly. Like a pensioner.',
      ],
      choices: [{ text: 'Where am I supposed to find something cold?', next: 'where', then: () => setFlag('needCold') }],
    },
    where: {
      say: [
        "It's October in Malmi. Everything's cold except the things you want cold.",
        'Ask around. Those guys by the door look like they know where to get things.',
      ],
      choices: [],
    },
    stillCold: {
      say: ['Anything cold yet?', "It's started to throb. In time with the rain."],
      choices: [{ text: "I'm on it.", next: 'bye' }],
    },
    bye: { say: ["Yeah. I'll be here. Obviously."], choices: [] },

    // ---- the sirloin (story.md, step 9); the zip ties then go on with a fade (rooms.ts)
    sirloin: {
      say: ['Is that... a whole sirloin?'],
      choices: [{ text: "Don't ask where it came from.", next: 'sirloinHow' }],
    },
    sirloinHow: {
      say: [
        "I wasn't going to.",
        "Frozen solid, too. That's perfect.",
        "But how's it staying on? I'm not hobbling home holding a steak to my ankle like a phone.",
      ],
      choices: [
        {
          text: 'Leave that to me.',
          next: 'bye',
          then: () => setFlag('sirloinShown'),
          after: 'Something to strap it on with. Something that pulls tight and never lets go.',
        },
      ],
    },
    sirloinAgain: {
      say: ["It's going soft at the edges. Whatever you're doing, do it fast."],
      choices: [{ text: "I'm on it.", next: 'bye' }],
    },
  },
};

// The two guys outside Malmintori who matter for the courier's ankle chain
// (story.md, "helping the courier home"). Both can be talked to from the start; the
// beanie guy's help with the ankle waits until the courier, stuck in the broken trolley,
// needs something cold on it.

// The jittery, shirtless one in the flaming beanie. A shoplifter by trade.
const beanieTopics: DialogueChoice[] = [
  { text: 'With who?', once: true, next: 'them' },
  { text: 'Where are your shoes?', once: true, next: 'shoes' },
  { text: "Aren't you cold?", once: true, next: 'cold' },
  { text: 'Nice sunglasses.', once: true, next: 'shades' },
  { text: 'What are you doing out here?', once: true, next: 'business', then: () => setFlag('beanieBusiness') },
  { text: 'Could you get me something, then?', once: true, show: () => flag('beanieBusiness') && !flag('needCold'), next: 'anything' },
  { text: 'My friend in the trolley needs something for his ankle.', once: true, show: () => flag('needCold'), next: 'magic' },
  { text: "I've got you a top.", show: () => has('cardigan') && !flag('cardiganStinks'), next: 'cardigan' },
  { text: 'About the cardigan.', show: () => has('cardigan') && flag('cardiganStinks') && !flag('cardiganWet') && !flag('cardiganDry'), next: 'washIt' },
  { text: "It's washed.", show: () => (has('cardigan') || has('cardiganTied')) && flag('cardiganWet'), next: 'dripping' },
  { text: "Washed and dried. Here.", show: () => has('cardigan') && flag('cardiganDry'), next: 'dryCardigan' },
  // If the shop run was left half way (the game closed during it), he goes back in.
  { text: 'How did the shopping go?', show: () => flag('cardiganGiven') && !flag('shopRunDone'), next: 'notYet', scene: 'shop' },
  { text: 'See you around.', next: 'bye' },
];

const beanie: Dialogue = {
  name: 'Beanie guy',
  portrait: 'portrait-beanie',
  start: () => {
    const first = !flag('metBeanie');
    setFlag('metBeanie');
    if (flag('shopRunDone') && !flag('beanieBack')) {
      setFlag('beanieBack');
      return 'back';
    }
    return first ? 'first' : 'again';
  },
  nodes: {
    first: { say: ["You're not with them, are you?"], choices: beanieTopics },
    again: { say: ["Oh. It's you. Thought you were someone."], choices: beanieTopics },
    them: {
      say: ['Them. You know.', "If you don't know, you're not with them. Good. That's good."],
      choices: beanieTopics,
    },
    shoes: { say: ["Sold 'em. Twenty euros. Great deal.", 'Well. Great deal for about an hour.'], choices: beanieTopics },
    cold: { say: ['Cold is a state of mind, man.', "A state of mind I'm in right now. But still."], choices: beanieTopics },
    shades: {
      say: ["It's not sunny. That's not what they're for.", "They're so nobody can see where I'm looking.", '...Nice pockets, by the way.'],
      choices: beanieTopics,
    },
    business: {
      say: [
        'Business. Little bit of this, little bit of that. Mostly that.',
        "If you ever need something from in there, I'm your man. Prices nobody can beat.",
        'Zero. My prices are zero.',
      ],
      choices: beanieTopics,
    },
    anything: {
      say: ['Depends. What do you need?', "Nothing? Come back when you know. Everybody needs something, sooner or later.", 'Usually sooner.'],
      choices: beanieTopics,
    },
    // ---- the courier's ankle
    magic: {
      say: [
        "Him? In the trolley? Forget the ankle, man. Think bigger.",
        "I've got something that'll take him right off his feet. In a good way.",
        "A little bit of magic, and he floats home on air. Won't feel a thing till Tuesday.",
      ],
      choices: [
        { text: 'No magic. Just something cold.', next: 'coldThing' },
        { text: "He needs his ankle fixed, not his brain.", next: 'coldThing' },
      ],
    },
    coldThing: {
      say: [
        "Your loss. Premium stuff. Locally sourced.",
        "Something cold, then. Something you can wrap round an ankle. Nice and tight.",
        "I can acquire something like that.",
        "Don't ask where from. Ask how fast.",
      ],
      choices: [{ text: 'How fast?', next: 'top', then: () => setFlag('beanieCold') }],
    },
    top: {
      say: [
        'Fast. But not like this. No shirt in October, they spot you from the car park.',
        'I need a top. Something with buttons. Respectable.',
        'Get me one, and we talk.',
      ],
      choices: beanieTopics,
    },
    // ---- the top: the cardigan off the hooks in the passage
    cardigan: {
      say: ['A cardigan. Buttons and everything. Respectable.', "Let's have a look at it.", 'Oh, no. No, no, no. That smells like the tube.'],
      choices: [{ text: "It's from the tube.", next: 'standards', then: () => setFlag('cardiganStinks') }],
    },
    standards: {
      say: [
        "I'm walking into a food shop, man. I've got standards. Low ones, but I've got them.",
        'They smell me before they see me, and then they watch me. Wash it.',
      ],
      choices: [{ text: 'Wash it where?', next: 'washWhere' }],
    },
    washWhere: {
      say: ["Not my department. Somewhere with soap and water.", 'This whole town is wet. How hard can it be?'],
      choices: [],
    },
    washIt: { say: ["Smells the same from here. Wash it. Then we talk."], choices: [] },
    dripping: {
      say: ["It's dripping.", 'Guy walks into a supermarket dripping wet. Who do they watch? Dripping guy.', 'Dry it.'],
      choices: [],
    },
    // He puts it on and does the shop run (story.md, step 8): the heist in Spectrum (ShopScene).
    dryCardigan: {
      say: ["Oh. That's warm. And it smells of... doughnuts?", 'Where did you dry this?'],
      choices: [
        {
          text: 'On a roof.',
          next: 'respect',
          then: () => {
            remove('cardigan');
            setFlag('cardiganGiven');
          },
          scene: 'shop',
        },
      ],
    },
    respect: {
      say: [
        'Respect.',
        'There. Buttons and everything. I look like a man who buys his meat.',
        "Spectrum's meat counter, then. Wait here. Don't look at anyone.",
      ],
      choices: [],
    },
    notYet: {
      say: ["Not yet. Those Securinators, man. They're slow, but there's a lot of them.", 'Right. Once more.'],
      choices: [],
    },
    back: {
      say: [
        'Told you. Zero euros.',
        "Frozen solid. Wrap that round his ankle and he'll be dancing.",
        "I'd keep it as my fee, but I'm a vegetarian.",
      ],
      choices: beanieTopics,
    },
    bye: { say: ['Not if I see you first.'], choices: [] },
  },
};

// The greasy-haired one in the bomber jacket: out-of-work roadie for Fränk 16 & Ratapäälliköt,
// an old local metal band (our own invention). Already drunk, and running dry.
const roadieTopics: DialogueChoice[] = [
  { text: "How's it going?", once: true, next: 'juice', then: () => setFlag('roadieJuice') },
  {
    text: "I've got seven fifty, and it's my bus fare.",
    once: true,
    show: () => flag('roadieJuice'),
    next: 'busFare',
    then: () => setFlag('heardBand'),
  },
  { text: 'Fränk 16 and the what?', once: true, show: () => flag('heardBand'), next: 'band' },
  { text: 'What happened to your forehead?', once: true, next: 'scar', then: () => setFlag('roadieScar') },
  { text: 'And your face?', once: true, show: () => flag('roadieScar'), next: 'face' },
  { text: 'Nice patches.', once: true, next: 'patches' },
  { text: "You've had a few, haven't you?", once: true, next: 'drunk' },
  // Sending him into the liquor store (story.md, step 6): he'll be refused, there'll be a scene,
  // and the guards will leave the stairwell door. Once the player knows Fränk 16 & Ratapäälliköt
  // was his band and has seen their ad in Nova's liquor store.
  {
    text: "Your old band's got its own beer now.",
    once: true,
    show: () => flag('heardBand') && flag('sawPoster') && !flag('roadieStorms'),
    next: 'reunion',
  },
  { text: 'See you.', next: 'bye' },
];

const roadie: Dialogue = {
  name: 'Roadie',
  portrait: 'portrait-roadie',
  start: () => {
    const first = !flag('metRoadie');
    setFlag('metRoadie');
    return first ? 'first' : 'again';
  },
  nodes: {
    first: { say: ['Do I know you?', "Doesn't matter. Nobody knows anybody anymore."], choices: roadieTopics },
    reunion: {
      say: ['They what?'],
      choices: [
        {
          text: "There's a poster in the liquor store in Nova. Thirty years, a reunion. Their faces on the can.",
          next: 'nobodyCalled',
        },
      ],
    },
    nobodyCalled: {
      say: [
        'A reunion.',
        'Nobody called me.',
        "So who's humping their amps? Some kid with a lanyard?",
        'Twelve years I carried that band. Every one of those cans has got my back in it.',
        "I'm owed a crate. Royalties.",
      ],
      choices: [
        {
          text: 'You should tell them that.',
          next: 'iWill',
          then: () => setFlag('roadieStorms'),
          after: 'And off he goes, towards Nova, to collect. Into a liquor store, in that state. This should be loud.',
        },
      ],
    },
    iWill: { say: ['I will.', 'Hold my can.', '...No. I need it.'], choices: [] },
    again: { say: ['You again.'], choices: roadieTopics },
    juice: {
      say: [
        "Running out of juice. That's how it's going.",
        "This stuff's water anyway. I need something with a bit of a kick.",
        'You buying?',
      ],
      choices: roadieTopics,
    },
    busFare: {
      say: ['Bus fare. Ha.', 'Twelve years on the road with Fränk 16 & Ratapäälliköt, and I never once paid for a bus.'],
      choices: roadieTopics,
    },
    band: {
      say: [
        'Ratapäälliköt. The chiefs of the tracks.',
        "Rata's the railway, and rata's a bender, and we were on both. Malmi boys.",
        'Fränk sang. Why sixteen? There were already fifteen Fränks in Kallio when he started.',
        'Best band Malmi ever had. Loud as a freight train, and about as subtle.',
        'I humped their amps from ninety-one till they split. Every gig, every van, every ferry.',
        "Then they split, and nobody needs a roadie for a band that doesn't exist.",
      ],
      choices: roadieTopics,
    },
    scar: { say: ['Kuopio, ninety-four. Monitor wedge.', 'The wedge won.'], choices: roadieTopics },
    face: { say: ["That's from Tuesday. Shorter story."], choices: roadieTopics },
    patches: {
      say: ['Lemmy shook my hand once. Helsinki. Didn\'t wash it for a week.', 'The other one I just like.'],
      choices: roadieTopics,
    },
    drunk: { say: ['A few what?', 'This is my first.', 'Of this one.'], choices: roadieTopics },
    bye: { say: ["Cheers. If there's any left."], choices: [] },
  },
};

// The gopnik in the squat, the game's recurring statue character (story.md).
// Ukrainian. Polite, closed off, and he speaks a word or two of Ukrainian, in Cyrillic,
// and the player is left to work out what. He has no time for dictators. He says goodbye
// with "Слава Україні" (Glory to Ukraine), and the player says it back. He served, and
// he doesn't talk about where.
const gopnikTopics: DialogueChoice[] = [
  { text: 'Do you speak Finnish?', once: true, next: 'finnish' },
  { text: 'English?', once: true, next: 'english' },
  { text: 'Where are you from?', once: true, next: 'from' },
  { text: 'Cold night.', once: true, next: 'cold' },
  { text: 'Were you in the army?', once: true, next: 'army', then: () => setFlag('gopnikServed') },
  { text: 'Where did you serve?', once: true, show: () => flag('gopnikServed'), next: 'where' },
  { text: 'Um... spasibo?', once: true, next: 'spasibo' },
  { text: 'What do you think of Putin?', once: true, next: 'putin', then: () => setFlag('gopnikPutin') },
  { text: 'And Lukashenko?', once: true, show: () => flag('gopnikPutin'), next: 'lukashenko', then: () => setFlag('gopnikLuka') },
  { text: 'Fuck the dictators, then. All of them.', once: true, show: () => flag('gopnikLuka'), next: 'dictators' },
  { text: 'Goodbye.', next: 'bye', after: 'Slava Ukraini.' },
];

const gopnik: Dialogue = {
  name: 'Gopnik',
  portrait: 'portrait-gopnik',
  start: () => {
    const first = !flag('metGopnik');
    setFlag('metGopnik');
    return first ? 'first' : 'again';
  },
  nodes: {
    first: { say: ['Добрий вечір.'], choices: gopnikTopics }, // Good evening.
    again: { say: ['Так?'], choices: gopnikTopics }, // Yes?
    finnish: { say: ['Ні. Вибачте.'], choices: gopnikTopics }, // No. Sorry.
    english: { say: ['Ні.'], choices: gopnikTopics }, // No.
    from: { say: ['Здалеку.'], choices: gopnikTopics }, // From far away.
    cold: { say: ['Так.'], choices: gopnikTopics }, // Yes.
    army: { say: ['Служив.'], choices: gopnikTopics }, // I served.
    where: { say: ['...', 'Не треба.'], choices: gopnikTopics }, // Don't.
    // "Spasibo" is Russian. He puts it right, in Ukrainian.
    spasibo: { say: ['Дякую.'], choices: gopnikTopics }, // Thank you.
    putin: { say: ['Путін — хуйло.'], choices: gopnikTopics }, // Putin is a dickhead.
    lukashenko: { say: ['Теж.'], choices: gopnikTopics }, // Him too.
    dictators: { say: ['Усі.', 'До одного.'], choices: gopnikTopics }, // All of them. Every last one.
    bye: { say: ['Слава Україні.'], choices: [] }, // Glory to Ukraine.
  },
};

// The parking wardens on Piritori, ticketing a red Saab 900 convertible left half on the
// pavement (story.md, act 1). She does the talking; he types in the plate. They don't say much:
// they sigh about the cars, until the player has asked the bouncer about the BMW on the crossing
// on Vaasankatu (the bouncer dialogue, below). Then she'll talk, and he can tell her about it: the
// second way into Iltakoulu. She goes straight up there, and is gone from Piritori until the BMW
// is ticketed (the ticket scene on Vaasankatu, src/data/rooms.ts).
const SIGHS = [
  ['Haaah...', 'Too many cars.'],
  ['Too many bad drivers...'],
  ['Haaah...', 'Half on the pavement. Every one of them.'],
  ['Mm.', 'Too many cars. Not enough of us.'],
];
let sighs = 0;
const sighTopics: DialogueChoice[] = [
  { text: 'Rough night?', next: 'sigh' },
  { text: "I'll let you get on with it.", next: 'bye' },
];
const wardenTopics: DialogueChoice[] = [
  { text: 'Is that your car?', once: true, next: 'yours' },
  { text: "That's a Saab 900 Turbo convertible. Do you know how rare those are?", once: true, next: 'rare' },
  { text: "Can't you let it off, just this once?", once: true, next: 'mercy' },
  { text: "There's a BMW parked on the crossing up on Vaasankatu.", once: true, next: 'tip' },
  { text: "I'll let you get on with it.", next: 'bye' },
];

const warden: Dialogue = {
  name: 'Parking warden',
  portrait: 'portrait-warden',
  start: () => {
    if (flag('bouncerTicketed')) return 'done';
    if (flag('wardensTipped')) return 'tipped';
    if (!flag('askedCar')) return 'sigh';
    const first = !flag('metWarden');
    setFlag('metWarden');
    return first ? 'first' : 'again';
  },
  nodes: {
    // Before the BMW: she barely looks up from the Saab.
    get sigh() {
      return { say: SIGHS[sighs++ % SIGHS.length], choices: sighTopics };
    },
    first: { say: ['Haaah...', "If it's yours, you're too late. It's in the system."], choices: wardenTopics },
    again: { say: ['Still here?'], choices: wardenTopics },
    yours: { say: ['On my salary?', "And if it was mine, it wouldn't be parked half on the pavement."], choices: wardenTopics },
    rare: { say: ["Rare enough that you'd think the owner could find a parking space."], choices: wardenTopics },
    mercy: {
      say: ['Two wheels on the pavement and no parking ticket in the window.', "I don't make the rules. I just enforce them.", 'With great pleasure.'],
      choices: wardenTopics,
    },
    tip: {
      say: ['On the crossing, you say.', 'Wheels on the stripes?'],
      choices: [{ text: 'Front wheels. Right outside Iltakoulu.', next: 'tip2', then: () => setFlag('wardensTipped') }],
    },
    tip2: { say: ['Now that is a crossing that needs keeping clear.', "This one's in the system. I'll go and have a look."], choices: [] },
    // Only if the player got into Iltakoulu some other way, and she's back.
    tipped: { say: ["I'll get to that BMW. It's not going anywhere."], choices: [] },
    done: { say: ['Crossings are for walking.', 'Thank you for the tip.'], choices: [] },
    bye: { say: ['Mm-hm.'], choices: [] },
  },
};

// The bouncer in Iltakoulu's door on Vaasankatu (story.md, act 1). No ID, no entry. But he's
// soaked and his cigarettes keep going out, which is what the umbrella and the zip ties are for
// (src/data/items.ts), and the BMW on the crossing is his, from Vantaa, where you park where you
// like. Asking him about it is what gets the wardens on Piritori talking.
const bouncerTopics: DialogueChoice[] = [
  { text: "It's in my other jacket. At home. In Malmi.", once: true, next: 'jacket' },
  { text: "I'm twenty.", once: true, next: 'twenty' },
  { text: "My mate's in there. Frank. He's buying.", once: true, next: 'mate' },
  { text: 'Wet night.', once: true, next: 'wet', then: () => setFlag('bouncerWet') },
  { text: 'Is that your BMW out there?', once: true, show: () => flag('sawBmw'), next: 'car', then: () => setFlag('askedCar') },
  { text: "It's parked on the crossing, you know.", once: true, show: () => flag('askedCar'), next: 'crossing' },
  { text: 'Never mind.', next: 'bye' },
];

const bouncer: Dialogue = {
  name: 'Bouncer',
  portrait: 'portrait-bouncer',
  start: () => {
    const first = !flag('metBouncer');
    setFlag('metBouncer');
    return first ? 'first' : 'again';
  },
  nodes: {
    first: { say: ['ID.'], choices: bouncerTopics },
    again: { say: ['ID.'], choices: bouncerTopics },
    jacket: { say: ['Then so are you.'], choices: bouncerTopics },
    twenty: { say: ["And I'm a ballerina.", 'ID.'], choices: bouncerTopics },
    // Half of Kallio is called Frank (story.md, "The Franks").
    mate: { say: ['Which one?', "There's fifteen Franks in there.", 'ID.'], choices: bouncerTopics },
    wet: {
      say: [
        'Eight hours in this.',
        "Third pack tonight. Can't get one past the second drag before the rain puts it out.",
        "Give me an umbrella and I'd be a happy man.",
        "I'm not a happy man.",
      ],
      choices: bouncerTopics,
    },
    car: {
      say: ['Three-series. Tuned. Lowered. Two hundred and eighty horses.', 'Mine. Right there, where I can keep an eye on it.', "Don't lean on it."],
      choices: bouncerTopics,
    },
    crossing: {
      say: ["I'm from Vantaa.", 'In Vantaa you park where you like. And for free.', 'Nobody tickets me. Nobody ever has.'],
      choices: bouncerTopics,
    },
    bye: { say: ['ID next time.'], choices: [] },
  },
};

export const DIALOGUES: Record<string, Dialogue> = { courier, beanie, roadie, gopnik, warden, bouncer };
