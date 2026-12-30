// How your cards lie in your hand · a hand is a piece of a circle, and the cards stand on it, so they turn exactly as much as it bends.
// The more cards, the further it opens. x and y are measured from the middle of the hand's lower edge, turn is in degrees

export interface Place { x: number; y: number; turn: number }

// Half the opening of the fan
const opening = (count: number, wide: boolean) => {
  const most = wide ? 34 : 42
  return ((most * (1 - Math.exp((1 - count) / 7))) / 2) * (Math.PI / 180)
}
// How far the outer corner of a turned card hangs under a straight one
const dip = (cardWidth: number, a: number) => Math.max(0, cardWidth * (Math.sin(a) / 2 - 0.7 * (1 - Math.cos(a))))

// The height the bend may take · room is always kept for it, and a big hand may rise a little more, into the empty middle beside your name
export const roomFor = (wide: boolean, height: number): number => (wide ? Math.round(height * 0.08) : height > 700 ? 22 : 14)
const rise = (wide: boolean) => (wide ? 28 : 16)

// From card to card · a turned card is wider, and one that's lifted moves outwards too, so there's room for both at the sides
export function stepOf(cardWidth: number, count: number, width: number, wide: boolean, room: number): number {
  if (count < 2) return 0
  const a = opening(count, wide), reach = cardWidth * (Math.cos(a) + 1.4 * Math.sin(a)) + 12
  const step = Math.min(cardWidth * (wide ? 0.82 : 0.7), (width - reach) / (count - 1))
  // A wide screen has room for a long flat row · the cards move closer together instead, so it stays a fan
  const round = (2 * (room + rise(wide) - dip(cardWidth, a))) / Math.tan(a / 2) / (count - 1)
  return Math.floor(Math.min(step, wide ? Math.max(cardWidth * 0.36, round) : step) * 10) / 10
}

// The card in the middle stays at the same height and the ends drop as the hand opens, so nothing else on the table moves when you draw.
// room is the height that's kept for that. Only a very big hand pushes the middle up, by as much as fits under your name
export function fanOf(count: number, cardWidth: number, step: number, wide: boolean, room: number): Place[] {
  const half = ((count - 1) / 2) * step
  const deep = (a: number) => half * Math.tan(a / 2) + dip(cardWidth, a)
  let a = opening(count, wide)
  while (a > 0.02 && deep(a) > room + rise(wide)) a -= 0.01
  const round = a > 0 ? half / Math.sin(a) : 0, up = Math.max(room, deep(a))
  return Array.from({ length: count }, (_, i) => {
    const at = count > 1 ? ((i / (count - 1)) * 2 - 1) * a : 0
    return { x: round * Math.sin(at), y: round * (1 - Math.cos(at)) - up, turn: (at * 180) / Math.PI }
  })
}
