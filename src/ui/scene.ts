import { COLOURS, type Colour } from '../engine/cards'
import { reducedMotion } from './dom'
import { BIG_PIECES } from './card-art'

// The place · Rangla's four colours are a sun, a lotus, hills and a moon, so the table is somewhere
// and the colour in play decides what stands behind the piles. They're the pictures from the cards, and they come in
// pieces, so each one arrives its own way: the sun comes up turning, the lotus opens petal by petal,
// the hills slide in one behind the other, and the moon turns to the light.
// All of it is transitions on transform and opacity (see .scene in table.css), so a second colour change
// halfway through simply turns round from where things are.

const PETAL_TURN = [75, -75, 50, -50, 25, -25, 0]
const PIECES = Object.fromEntries(
  COLOURS.map((c) => [c, BIG_PIECES[c].map((p, i) => `<g class="big__${p.cls} big__${p.cls}--${i}"${p.cls === 'petal' ? ` style="--turn: ${PETAL_TURN[i]}deg"` : ''}>${p.svg}</g>`).join('')]),
) as Record<Colour, string>

// One of the four at any size · takes its colours from CSS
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
