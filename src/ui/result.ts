import type { Card, Colour } from '../engine/cards'
import { cardHTML } from './cards'
import { reducedMotion } from './dom'
import { EASE, TIME } from './motion'
import { bigShapeHTML } from './scene'

// The result · it starts as the table with the winning card open on it, and becomes a picture of its own:
// the shape and the card move up, the ground comes in under them, and the winner looks out over the edge of it.
// The card's strong colour is only in the picture. The rest of the screen stays the table, with a quiet ground

// A cut in the table's colour runs round the winner, like the ones between the petals, so an animal in the card's own colour still stands out.
// The upper half · everything in it stands on the ground
export const skyHTML = (card: Card, colour: Colour, winners: string[]): string => `
  <div class="result__sky" data-sky aria-hidden="true">
    <div class="result__shape">${bigShapeHTML(colour)}</div>
    <div class="result__card">${cardHTML(card)}</div>
    <div class="result__winners" data-count="${winners.length}">${winners.map((w) => `<span class="result__winner"><span><span class="result__cut">${w}</span>${w}</span></span>`).join('')}</div>
  </div>`

// How far each picture reaches past its own box at the bottom, so all four stand on the ground
const SINK: Record<Colour, number> = { marigold: 0.24, rani: 0.12, teal: 0.04, indigo: 0.16 }

// Sizes follow the room that's left over the words · call it once the overlay is on the page
export function settleSky(overlay: HTMLElement, colour: Colour): void {
  const sky = overlay.querySelector<HTMLElement>('[data-sky]')
  if (!sky) return
  const box = sky.getBoundingClientRect()
  const s = Math.min(box.height * 0.96, box.width * 0.94, 460)
  sky.style.setProperty('--size', `${s.toFixed(1)}px`)
  sky.style.setProperty('--sink', `${(s * SINK[colour]).toFixed(1)}px`)
}

// From where things lie on the table to where they stand here. The table's own copies step aside in the same moment
export function arrive(overlay: HTMLElement, root: HTMLElement): void {
  const opens = root.querySelector<HTMLElement>('.opens')
  const pairs: [HTMLElement | null, HTMLElement | null | undefined][] = [
    [overlay.querySelector('.result__shape'), opens?.querySelector<HTMLElement>('.opens__shape')],
    [overlay.querySelector('.result__card'), opens?.querySelector<HTMLElement>('.opens__card')],
  ]
  if (reducedMotion()) return
  for (const [node, from] of pairs) {
    if (!node) continue
    const to = node.getBoundingClientRect()
    const at = from?.getBoundingClientRect()
    if (!at || !at.width || !to.width) {
      node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: TIME.panelIn, easing: EASE.out })
      continue
    }
    const x = at.left + at.width / 2 - to.left - to.width / 2
    const y = at.top + at.height / 2 - to.top - to.height / 2
    const lean = node.matches('.result__card') ? [' rotate(0deg)', ' rotate(9deg)'] : ['', '']
    node.animate([{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(at.width / node.offsetWidth || 1).toFixed(3)})${lean[0]}` }, { transform: `translate(0px, 0px) scale(1)${lean[1]}` }], { duration: 620, easing: EASE.panel })
  }
  if (opens) opens.style.visibility = 'hidden'
  const step = (node: Element, frames: Keyframe[], delay: number, duration: number, easing: string) => node.animate(frames, { delay, duration, easing, fill: 'backwards' })
  const ground = overlay.querySelector('.result__ground')
  if (ground) step(ground, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 0, 460, EASE.panel)
  // The winner comes up from behind the ground, once it's there
  overlay.querySelectorAll('.result__winner > *').forEach((w, i) => step(w, [{ transform: 'translateY(104%)' }, { transform: 'none' }], 380 + i * 70, 520, EASE.spring))
}
