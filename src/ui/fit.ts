// A phone's whole table has to fit between the top of the screen and the browser's bar, with the buttons at the bottom fully in view.
// Everything with words keeps its size, and the cards share the height that's left. Widths are of one card, which is 1.4 times as high

export interface Share { card: number; over: number; pile: number }

// How much of the back row shows above the front one, as a part of a card's height · its numbers end at .3, and a card you can play stands a little higher
export const OVER = 0.42
const LEAST_OVER = 0.38

// First your cards get a little smaller, then the piles, and only then the two rows of your hand move closer together.
// Only the smallest screens with a full table come to the second round
export function shareHeight(free: number, card: number, pile: number, two: boolean): Share {
  const room = free / 1.4
  const s: Share = { card, over: two ? OVER : 0, pile }
  const rest = () => room - s.card * (1 + s.over) - s.pile
  const closer = () => { if (two && rest() < 0) s.over = Math.max(LEAST_OVER, s.over + rest() / s.card) }
  const smaller = (least: number) => { if (rest() < 0) s.card = Math.max(Math.min(s.card, least), s.card + rest() / (1 + s.over)) }
  const lower = (least: number) => { if (rest() < 0) s.pile = Math.max(Math.min(s.pile, least), s.pile + rest()) }
  smaller(card * 0.84); lower(62); smaller(card * 0.72); lower(48); closer(); smaller(44); lower(30); smaller(36)
  // Whole pixels, always rounded down, so nothing adds up to more than there is
  return { card: Math.floor(s.card), over: Math.floor(s.over * 1000) / 1000, pile: Math.floor(s.pile) }
}
