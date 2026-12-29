import type { Card, Colour } from '../engine/cards'
import { cardHTML } from './cards'
import { el, reducedMotion } from './dom'
import { EASE, motion } from './motion'
import { HILL_BACK, HILL_FRONT, MOON, PETALS, SUN_RAYS } from './place-shapes'
import { prefs } from './storage'

// The end of a round · one short moment round the winning card, and the table stays as it is.
// It's quieter when someone else wins, a little bigger for a whole match, and a still picture with Animations off.
// What it leaves behind stays until the next round, so there's something of it to see behind the result.
// Everything moves on transform and opacity, and nothing in here takes a tap. A piece goes on the table first and moves after that

export interface Finish {
  // The table
  root: HTMLElement
  // The winning card, and the colour in play (a wild has none of its own)
  card: Card
  colour: Colour
  // Your win, or your jodi's
  mine: boolean
  // The whole match, not only a round
  match: boolean
}

export interface Ending {
  // Straight to the last frame, when you tap to move on
  skip: () => void
  // Gone, for the next round
  clear: () => void
}

// How long the result waits after the card has landed
export const finishTime = (mine: boolean): number => (mine ? 1450 : 1000)

const NONE: Ending = { skip: () => undefined, clear: () => undefined }

export function finish(options: Finish): Ending {
  if (!prefs.settings.effects) return NONE
  const layer = opened(options)
  if (!layer) return NONE
  return {
    skip: () => layer.getAnimations({ subtree: true }).forEach((a) => a.finish()),
    clear: () => {
      options.root.querySelector('[data-discard]')?.classList.remove('is-lifted')
      if (reducedMotion()) return layer.remove()
      layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' })
      setTimeout(() => layer.remove(), 180)
    },
  }
}

// Where something sits inside the row of piles
function placeIn(host: HTMLElement, target: HTMLElement) {
  const a = host.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height }
}

// ─── The card opens ─────────────────────────────────────────────
// The winning card moves to the middle, and its own shape opens once from behind it, in full colour.
// It stands where the big quiet one already is, so nothing else on the table has to change

// [the piece, where it turns round, where it starts]
type Piece = [svg: string, origin: string, from: string]
const OPENS: Record<Colour, Piece[]> = {
  marigold: [
    [`<path d="${SUN_RAYS}"/>`, '50% 50%', 'rotate(-80deg) scale(0.5)'],
    ['<circle cx="50" cy="50" r="31"/>', '50% 50%', 'scale(0.6)'],
  ],
  // The outer petals first, so the middle one opens last and lies on top
  rani: [0, 4, 1, 3, 2].map((i) => [`<path d="${PETALS[i]}"/>`, '50% 86%', `rotate(${[66, 34, 0, -34, -66][i]}deg) scale(0.5)`]),
  teal: [
    [`<path d="${HILL_BACK}"/>`, '50% 96%', 'translate(-6%, 86%)'],
    [`<path d="${HILL_FRONT}"/>`, '50% 96%', 'translate(6%, 62%)'],
  ],
  indigo: MOON.map((d, i) => [`<path d="${d}"/>`, '50% 50%', `rotate(${[-40, -90, -140][i]}deg) scale(0.7)`]),
}
// How far each shape reaches past its own box at the bottom, so all four stand on the card's lower edge
const SINK: Record<Colour, number> = { marigold: 0.02, rani: 0.14, teal: 0.04, indigo: 0.02 }

function opened({ root, card: won, colour, mine, match }: Finish): HTMLElement | null {
  const piles = root.querySelector<HTMLElement>('.piles')
  const pile = root.querySelector<HTMLElement>('[data-discard]')
  if (!piles || !pile) return null
  const at = placeIn(piles, pile)
  const row = piles.getBoundingClientRect()
  const middle = row.width / 2
  // As big as it can be without touching the players above
  const top = Math.max(-at.w, ceiling(root, row.top + at.y, row.left + middle, at.w * 1.1) - row.top)
  const foot = at.y + at.h / 2 + 4
  const want = at.w * (mine ? 2.2 : 1.8) * (match ? 1.16 : 1)
  const size = Math.max(at.w * 1.5, Math.min(want, (foot - top) / (1 - SINK[colour])))
  const layer = el('<div class="opens" aria-hidden="true"></div>')
  piles.append(layer)
  const shape = el(`<div class="opens__shape opens__shape--${colour} ${mine ? '' : 'is-quiet'}"></div>`)
  Object.assign(shape.style, { width: `${size}px`, height: `${size}px`, left: `${middle - size / 2}px`, top: `${foot - size * (1 - SINK[colour])}px` })
  layer.append(shape)
  const still = reducedMotion()
  OPENS[colour].forEach(([svg, origin, from], i) => {
    const piece = el(`<svg class="opens__piece" viewBox="0 0 100 100">${svg}</svg>`)
    piece.style.transformOrigin = origin
    shape.append(piece)
    if (still) return
    const wait = (mine ? 140 : 100) + i * (mine ? 70 : 50)
    piece.animate([{ transform: from }, { transform: 'none' }], { duration: mine ? 900 : 640, delay: wait, easing: mine ? EASE.spring : EASE.out, fill: 'backwards' })
    piece.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: wait, fill: 'backwards' })
  })
  const rest = restOf(pile)
  const card = el(`<div class="opens__card">${cardHTML(won)}</div>`)
  card.style.setProperty('--ghost-w', `${at.w}px`)
  // With a full table there's less room above, so the card steps back a little and its shape still shows
  const big = Math.min(mine ? 1.04 : 1, size / at.w / 2.05)
  const stand = at.y + (at.h * (1 - big)) / 2
  const pose = (x: number, y: number, a: number, k: number) => `translate(${(x - at.w / 2).toFixed(1)}px, ${(y - at.h / 2).toFixed(1)}px) rotate(${a.toFixed(1)}deg) scale(${k})`
  const end = pose(middle, stand, 0, big)
  card.style.transform = end
  layer.append(card)
  if (!still) {
    card.animate(
      [{ transform: pose(at.x + rest.x, at.y + rest.y, rest.a, 1), easing: EASE.out }, ...(mine ? [{ transform: pose(middle, stand - at.h * (match ? 0.09 : 0.06), 0, big * 1.05), offset: 0.5, easing: motion.ease }] : []), { transform: end }],
      { duration: mine ? 720 : 420 },
    )
  }
  // Its place on the pile stays empty until the next round
  pile.classList.add('is-lifted')
  return layer
}

// Where the free space above the piles begins, in the window · under the lowest name that is over this part of the table
function ceiling(root: HTMLElement, below: number, x: number, reach: number): number {
  let top = 0
  for (const seat of root.querySelectorAll('.seat')) {
    const box = seat.getBoundingClientRect()
    if (box.bottom < below && Math.abs(box.left + box.width / 2 - x) < reach + box.width / 2) top = Math.max(top, box.bottom + 4)
  }
  return top
}

// How the top card lies on the pile
function restOf(pile: HTMLElement) {
  const style = pile.querySelector<HTMLElement>('.is-top')?.style
  const read = (name: string) => parseFloat(style?.getPropertyValue(name) ?? '') || 0
  return { x: read('--dx'), y: read('--dy'), a: read('--tilt') }
}
