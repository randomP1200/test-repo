/** Messages that come in on the player's phone, in the Wussup app (ChatScene). */
export interface Chat {
  /** Who they're from. */
  from: string;
  /** What the phone's lock screen says. */
  time: string;
  day: string;
  /** Their messages, one bubble each, in order. */
  messages: string[];
  /** What the player says once the phone is put away, if anything. */
  after?: string;
}

export const CHATS: Record<string, Chat> = {
  // The message that starts the game, at the end of the intro: Frank wants to meet in Kallio.
  frank: {
    from: 'Frank',
    time: '18:47',
    day: 'Wednesday 14 October',
    messages: ['come down to vaasankatu', "i'll buy you a few beers", 'i need to talk'],
  },
};
