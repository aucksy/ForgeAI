/**
 * R-1425 (F666): the colours and letters of "MettleUp Plus, free for life". The page is a dark room with warm light, in both
 * looks of the app, in one family with the last page of the New Year reel. No theme tokens: a gym's colours never paint it.
 */
export const LIFE_LOOK = {
  room: '#0E1116',
  glow: '#F0662A',
  ink: '#EEF0F3',
  soft: '#C9CED6',
  ember: '#FF8A4C',
  peach: '#FFB88C',
  /** Every word, the logo and the PLUS label on the orange card. */
  onCard: '#1B0C05',
  line: 'rgba(255, 184, 140, 0.22)',
  plate: 'rgba(255, 184, 140, 0.08)',
} as const;

/** When each part moves, in ms from the start of the show. All of it is over in under 2.5 seconds. */
export const SHOW = {
  glowMs: 500,
  cardAt: 120,
  cardMs: 780,
  /** The card lands: one strong vibration and the confetti. */
  landAt: 720,
  burstMs: 1650,
  shineAt: 960,
  shineMs: 850,
  wordsAt: 860,
  wordsStep: 110,
  wordsMs: 360,
  /** Design B: the lid flies away before the card comes. */
  boxMs: 420,
} as const;
