import { SKIP } from './icons'
import type { Colour } from '../engine/cards'
import { backHTML } from './cards'
import { el, aboveTable, reducedMotion } from './dom'
import { EASE, motion, TIME } from './motion'
import { cardTrail } from './vfx'

// ─── Where things are ───────────────────────────────────────────

// The middle of something on screen, how wide it really is, and how far it's turned.
// A tilted card's bounding box is bigger than the card, so flights are measured from the middle instead
export interface Spot {
  x: number
  y: number
  w: number
  a: number
}

export function spotOf(target: HTMLElement | null | undefined, angle = 0): Spot | undefined {
  const box = target?.getBoundingClientRect()
  if (!target || !box || box.width === 0) return undefined
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, w: target.offsetWidth || box.width, a: angle }
}

// ─── Flights ────────────────────────────────────────────────────

export interface Flight {
  from: Spot | undefined
  to: Spot | undefined
  // What the card shows · its face, or the back when nobody may see it
  html?: string
  // Turns over on the way · 'up' leaves face down and lands face up
  turn?: 'up' | null
  delay?: number
  duration?: number
  fade?: boolean
  // Leaves a streak of this colour behind it
  trail?: Colour | null
  // Runs as the card touches down
  onLand?: () => void
}

// One card travelling from one place to another. Sideways and up-and-down ease differently, so the path curves
// like a hand moving a card, and the size and turn settle with a small spring. It's a copy drawn above the table:
// the real card stays hidden until the copy lands, so nothing else has to wait or re-measure
export function fly(flight: Flight): void {
  const { from, to, html, turn = null, delay = 0, duration = motion.flyDuration, fade = false, trail = null, onLand } = flight
  if (!from || !to || reducedMotion()) {
    onLand?.()
    return
  }
  const face = html ?? backHTML()
  const card = el(`
    <div class="flight" aria-hidden="true"><div class="flight__y"><div class="flight__card">
      <div class="flight__face">${face}</div>${turn ? `<div class="flight__face flight__face--back">${backHTML()}</div>` : ''}
    </div></div></div>`)
  // Drawn at the bigger of its two sizes, so it never looks soft
  const size = Math.max(from.w, to.w)
  const height = size * 1.4
  card.style.setProperty('--ghost-w', `${size}px`)
  aboveTable().append(card)

  const rise = card.firstElementChild as HTMLElement
  const body = rise.firstElementChild as HTMLElement
  const x = (s: Spot) => `translateX(${(s.x - size / 2).toFixed(1)}px)`
  const y = (s: Spot) => `translateY(${(s.y - height / 2).toFixed(1)}px)`
  // A touch of extra turn on the way, always the same way round for the same trip
  const lean = Math.max(-motion.flyTilt, Math.min(motion.flyTilt, (to.x - from.x) * 0.06))
  const pose = (s: Spot, extra = 0, lift = 1, flip = 0) => `rotate(${(s.a + extra).toFixed(1)}deg) scale(${((s.w / size) * lift).toFixed(3)}) rotateY(${flip}deg)`
  const middle: Spot = { x: 0, y: 0, w: (from.w + to.w) / 2, a: (from.a + to.a) / 2 }
  const flips = turn === 'up' ? [180, 80, 0] : [0, 0, 0]
  const options = { duration, delay, fill: 'both' as const }

  card.animate([{ transform: x(from) }, { transform: x(to) }], { ...options, easing: motion.ease })
  rise.animate([{ transform: y(from) }, { transform: y(to) }], { ...options, easing: 'cubic-bezier(0.25, 0.7, 0.3, 1)' })
  body.animate(
    [
      { transform: pose(from, 0, 1, flips[0]) },
      { transform: pose(middle, lean, 1.1, flips[1]), offset: 0.45 },
      { transform: pose(to, 0, 1, flips[2]) },
    ],
    { ...options, easing: motion.ease },
  )
  // On the outside only · fading the part that turns over would flatten its two sides into one
  if (fade) card.animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], options)
  if (trail) setTimeout(() => cardTrail(body, trail, duration), delay)
  // Hidden until its turn comes, so a stack of waiting cards never shows
  if (delay > 0) {
    card.style.visibility = 'hidden'
    setTimeout(() => (card.style.visibility = ''), delay)
  }
  setTimeout(() => {
    onLand?.()
    card.remove()
  }, delay + duration)
}

// A card meets the pile · a small swell as it settles, and its shape breathes out and back
export function settle(wrapper: HTMLElement): void {
  if (reducedMotion()) return
  const card = wrapper.querySelector<HTMLElement>('.card')
  if (!card) return
  card.animate([{ transform: `scale(${motion.landScale})` }, { transform: 'scale(1)' }], { duration: 320, easing: EASE.spring })
  bloom(card, 0)
}

export function bloom(card: HTMLElement, delay = motion.bloomDelay): void {
  if (reducedMotion()) return
  const options: KeyframeAnimationOptions = { duration: motion.bloomDuration, delay: Math.max(0, delay), easing: motion.ease }
  const frames = (scale: number) => [
    { transform: 'scale(1)' },
    { transform: `scale(${scale})`, offset: 0.36 },
    { transform: 'scale(1)' },
  ]
  const shape = card.querySelector<HTMLElement>('.card__shape')
  if (shape) {
    shape.animate(frames(motion.bloomScale), options)
    return
  }
  card.querySelectorAll<HTMLElement>('.wild-top > span, .wild-big > span').forEach((piece) => piece.animate(frames(1 + (motion.bloomScale - 1) * 0.8), options))
}

// The tuner's preview · one card flying in and settling
export function land(wrapper: HTMLElement, from: DOMRect | undefined): void {
  const to = spotOf(wrapper)
  if (!from || !to) return settle(wrapper)
  wrapper.style.opacity = '0'
  fly({
    from: { x: from.left + from.width / 2, y: from.top + from.height / 2, w: from.width, a: 0 },
    to,
    html: wrapper.innerHTML,
    onLand: () => {
      wrapper.style.opacity = ''
      settle(wrapper)
    },
  })
}

// ─── Small answers ──────────────────────────────────────────────

export function pulse(target: HTMLElement | null): void {
  if (!target || reducedMotion()) return
  target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: 0.35 }, { transform: 'scale(1)' }], {
    duration: 420,
    easing: motion.ease,
  })
}

// "No" · added on top of whatever the element is already doing, so a tilted card shakes where it lies
export function shake(target: HTMLElement | null): void {
  if (!target || reducedMotion()) return
  target.animate(
    [{ translate: '0' }, { translate: '-5px' }, { translate: '4px' }, { translate: '-2px' }, { translate: '0' }],
    { duration: 280, easing: 'ease-out' },
  )
}

// A seat that was skipped dims for a moment and shows a small pause mark
export function dimSeat(target: HTMLElement | null): void {
  if (!target) return
  target.classList.add('is-skipped')
  setTimeout(() => target.classList.remove('is-skipped'), 1400)
}

// A calm message where the turn is told, for as long as it takes to read · used when your own turn is skipped
export function banner(status: HTMLElement, text: string): void {
  const place = status.parentElement!, box = status.getBoundingClientRect(), top = box.top - place.getBoundingClientRect().top
  place.querySelector('.banner')?.remove()
  const message = el(`<div class="banner" role="status" style="top: ${top.toFixed(1)}px; height: ${box.height.toFixed(1)}px">${SKIP}<span>${text}</span></div>`)
  place.append(message)
  status.classList.add('is-hushed')
  setTimeout(() => { message.classList.add('is-leaving'); if (place.querySelector('.banner') === message) status.classList.remove('is-hushed') }, 1700)
  setTimeout(() => message.remove(), 1700 + TIME.panelOut)
}

// Sheets slide back down before they go · anything waiting on the answer doesn't wait for this
export function closeSheet(sheet: HTMLElement): void {
  if (reducedMotion()) return sheet.remove()
  if (sheet.classList.contains('is-leaving')) return
  sheet.classList.add('is-leaving')
  setTimeout(() => sheet.remove(), TIME.panelOut)
}
