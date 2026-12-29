import { COLOURS, type Colour } from '../engine/cards'
import { reducedMotion } from './dom'
import { HILL_BACK, HILL_FRONT, MOON, PETALS, SUN_RAYS } from './place-shapes'

// The place · Rangla's four colours are a sun, a lotus, hills and a moon, so the table is somewhere
// and the colour in play decides what stands behind the piles. They're the shapes from the cards, cuts and lines
// included, and the cuts are what lets each one arrive its own way: the sun comes up turning, the lotus opens petal
// by petal, the hills slide in one behind the other, and the moon unrolls from its lower horn.
// All of it is transitions on transform and opacity (see .scene in table.css), so a second colour change
// halfway through simply turns round from where things are.

// How far each piece turns to reach its place
const OPEN = [-66, -34, 0, 34, 66]
const UNROLL = [-28, -64, -100]

const PIECES: Record<Colour, string> = {
  marigold: `<path class="big__rays" d="${SUN_RAYS}"/><circle cx="50" cy="50" r="31"/>`,
  rani: PETALS.map((d, i) => `<path class="big__petal" style="--turn: ${-OPEN[i]}deg" d="${d}"/>`).join(''),
  teal: `<path class="big__hill big__hill--back" d="${HILL_BACK}"/><path class="big__hill big__hill--front" d="${HILL_FRONT}"/>`,
  indigo: MOON.map((d, i) => `<path class="big__phase" style="--turn: ${UNROLL[i]}deg" d="${d}"/>`).join(''),
}

// One of the four at any size · takes its colour from CSS
export const bigShapeHTML = (colour: Colour, className = ''): string =>
  `<svg class="big big--${colour} ${className}" viewBox="0 0 100 100" aria-hidden="true">${PIECES[colour]}</svg>`

export function sceneHTML(): string {
  return `<div class="scene" data-scene aria-hidden="true">${COLOURS.map((c) => bigShapeHTML(c, `scene__shape scene__shape--${c}`)).join('')}</div>`
}

let timer: ReturnType<typeof setTimeout> | null = null

// Changes the place · waits until the card that changed the colour has landed. The latest call wins
export function setScene(root: ParentNode, colour: Colour, delay = 0): void {
  const scene = root.querySelector<HTMLElement>('[data-scene]')
  if (!scene) return
  if (timer) clearTimeout(timer)
  timer = null
  const change = () => {
    if (scene.dataset.scene === colour) return
    scene.dataset.scene = colour
  }
  if (delay <= 0 || reducedMotion()) return change()
  timer = setTimeout(change, delay)
}

// A card of the same colour lands · the place answers with one small breath
export function nudgeScene(root: ParentNode, delay = 0): void {
  if (reducedMotion()) return
  const scene = root.querySelector<HTMLElement>('[data-scene]')
  scene?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 520, delay, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
}
