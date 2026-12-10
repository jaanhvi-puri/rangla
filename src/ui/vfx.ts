import { COLOURS, type Colour } from '../engine/cards'
import { reducedMotion } from './dom'
import { motion } from './motion'
import { prefs } from './storage'

// Light touches of colour on the table · always in the four card colours and the cream of the card rim,
// short and soft so they add a little life without pulling focus from the cards
// Off when Effects is off in Settings, when Animations is off, or when the device asks for less motion

export const effectsOn = (): boolean => prefs.settings.effects && !reducedMotion()

const CREAM = '#FBF6EC'
const tint = (colour: Colour) => `var(--${colour})`

// The table's own layer, under the cards and seats, so trails and washes pass behind what you're looking at
function layer(): { host: HTMLElement; box: DOMRect } | null {
  const table = document.querySelector<HTMLElement>('.table')
  if (!table) return null
  let host = table.querySelector<HTMLElement>(':scope > .vfx')
  if (!host) {
    host = document.createElement('div')
    host.className = 'vfx'
    host.setAttribute('aria-hidden', 'true')
    table.prepend(host)
  }
  return { host, box: table.getBoundingClientRect() }
}

function dot(host: HTMLElement, x: number, y: number, size: number, colour: string): HTMLElement {
  const piece = document.createElement('span')
  piece.className = 'vfx__dot'
  piece.style.cssText = `left: ${x}px; top: ${y}px; width: ${size}px; height: ${size}px; margin: ${-size / 2}px; background: ${colour}`
  host.append(piece)
  return piece
}

// 1 · Play burst · a ripple leaves the edge of the card as it settles, and a few sparks drift out behind it
export function playBurst(card: HTMLElement | null, colour: Colour, delay = 0): void {
  if (!card || !effectsOn()) return
  setTimeout(() => {
    const room = layer()
    const rect = card.getBoundingClientRect()
    if (!room || rect.width === 0) return
    const x = rect.left - room.box.left + rect.width / 2
    const y = rect.top - room.box.top + rect.height / 2

    const ripple = document.createElement('span')
    ripple.className = 'vfx__ripple'
    ripple.style.cssText = `left: ${x - rect.width / 2}px; top: ${y - rect.height / 2}px; width: ${rect.width}px; height: ${rect.height}px; border-color: ${tint(colour)}; border-radius: ${rect.width * 0.12}px`
    room.host.append(ripple)
    ripple.animate([{ transform: 'scale(1)', opacity: 0.75 }, { transform: 'scale(1.32)', opacity: 0 }], { duration: 560, easing: motion.ease }).onfinish = () => ripple.remove()

    for (let i = 0; i < 10; i++) {
      const piece = dot(room.host, x, y, 4 + Math.random() * 3, i % 3 === 0 ? CREAM : tint(colour))
      const angle = Math.random() * Math.PI * 2
      const distance = rect.width * (0.62 + Math.random() * 0.4)
      piece.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 0.9 },
          { transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) scale(0.3)`, opacity: 0 },
        ],
        { duration: 620 + Math.random() * 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      ).onfinish = () => piece.remove()
    }
  }, delay)
}

// 2 · Wild colour wash · the chosen colour spreads softly across the table from the pile
export function colourWash(pile: HTMLElement | null, colour: Colour, delay = 0): void {
  if (!pile || !effectsOn()) return
  setTimeout(() => {
    const room = layer()
    const rect = pile.getBoundingClientRect()
    if (!room || rect.width === 0) return
    const x = rect.left - room.box.left + rect.width / 2
    const y = rect.top - room.box.top + rect.height / 2
    const reach = Math.hypot(Math.max(x, room.box.width - x), Math.max(y, room.box.height - y))
    const wash = document.createElement('span')
    wash.className = 'vfx__wash'
    wash.style.cssText = `left: ${x - 40}px; top: ${y - 40}px; background: ${tint(colour)}`
    room.host.append(wash)
    wash.animate([{ transform: 'scale(0.4)', opacity: 0.16 }, { transform: `scale(${reach / 40})`, opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).onfinish = () => wash.remove()
  }, delay)
}

// 3 · Card trail · a faint streak of the card's colour follows it to the pile
export function cardTrail(card: HTMLElement | null, colour: Colour, duration = motion.flyDuration): void {
  if (!card || !effectsOn()) return
  const room = layer()
  if (!room) return
  const start = performance.now()
  let frame = 0
  const step = (now: number) => {
    const rect = card.getBoundingClientRect()
    if (frame++ % 2 === 0 && rect.width > 0) {
      const piece = dot(room.host, rect.left - room.box.left + rect.width / 2, rect.top - room.box.top + rect.height / 2, rect.width * 0.34, tint(colour))
      piece.animate([{ transform: 'scale(1)', opacity: 0.32 }, { transform: 'scale(0.25)', opacity: 0 }], { duration: 360, easing: 'ease-out' }).onfinish = () => piece.remove()
    }
    if (now - start < duration * 0.85) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

// 3b · The same trail while you drag a card · each dot sits just under the dragged card and fades
export function dragTrail(ghost: HTMLElement, x: number, y: number, size: number, colour: Colour): void {
  if (!effectsOn()) return
  const piece = document.createElement('span')
  piece.className = 'vfx__drag'
  piece.style.cssText = `left: ${x}px; top: ${y}px; width: ${size}px; height: ${size}px; margin: ${-size / 2}px; background: ${tint(colour)}`
  ghost.before(piece)
  piece.animate([{ transform: 'scale(1)', opacity: 0.3 }, { transform: 'scale(0.2)', opacity: 0 }], { duration: 420, easing: 'ease-out' }).onfinish = () => piece.remove()
}

// 4 · +2 and +4 hit · the player who has to draw gets a small jolt, a flash round their avatar and the count
export function drawHit(seat: HTMLElement | null, count: number, delay = 0): void {
  if (!seat || !effectsOn()) return
  const avatar = seat.querySelector<HTMLElement>('.seat__avatar, .me__avatar') ?? seat
  setTimeout(() => {
    avatar.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-5px) rotate(-4deg)' },
        { transform: 'translateX(5px) rotate(3deg)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 380, easing: 'ease-out' },
    )
    avatar.animate(
      [
        { boxShadow: '0 0 0 0 color-mix(in srgb, var(--rani) 0%, transparent)' },
        { boxShadow: '0 0 0 7px color-mix(in srgb, var(--rani) 45%, transparent)', offset: 0.3 },
        { boxShadow: '0 0 0 12px color-mix(in srgb, var(--rani) 0%, transparent)' },
      ],
      { duration: 700, easing: 'ease-out' },
    )
    const rect = avatar.getBoundingClientRect()
    const tag = document.createElement('span')
    tag.className = 'vfx__count'
    tag.textContent = `+${count}`
    tag.style.left = `${rect.left + rect.width / 2}px`
    tag.style.top = `${rect.top}px`
    document.body.append(tag)
    tag.animate(
      [
        { transform: 'translate(-50%, 0) scale(0.6)', opacity: 0 },
        { transform: 'translate(-50%, -18px) scale(1.1)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%, -30px) scale(1)', opacity: 0 },
      ],
      { duration: 1100, easing: motion.ease },
    ).onfinish = () => tag.remove()
  }, delay)
}

// 6 · Win confetti · paper in the four card colours drifts down the screen
export function confetti(delay = 0): void {
  if (!effectsOn()) return
  setTimeout(() => {
    const width = window.innerWidth
    const height = window.innerHeight
    const count = width > 900 ? 60 : 40
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('span')
      piece.className = 'vfx__paper'
      const w = 5 + Math.random() * 4
      piece.style.cssText = `left: ${Math.random() * width}px; width: ${w}px; height: ${w * 1.7}px; background: ${tint(COLOURS[i % 4])}`
      document.body.append(piece)
      const sway = (Math.random() - 0.5) * 120
      piece.animate(
        [
          { transform: 'translate(0, -20px) rotate(0deg)', opacity: 1 },
          { transform: `translate(${sway * 0.6}px, ${height * 0.5}px) rotate(${180 + Math.random() * 180}deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${sway}px, ${height + 20}px) rotate(${360 + Math.random() * 360}deg)`, opacity: 0.6 },
        ],
        { duration: 2200 + Math.random() * 1400, delay: Math.random() * 600, easing: 'cubic-bezier(0.3, 0.1, 0.6, 1)', fill: 'backwards' },
      ).onfinish = () => piece.remove()
    }
  }, delay)
}

// 7 · Your turn shimmer · a soft light runs across your hand from left to right
export function shimmer(cards: HTMLElement[]): void {
  if (!effectsOn() || cards.length === 0) return
  const ordered = [...cards].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
  ordered.forEach((card, i) =>
    card.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.3)' }, { filter: 'brightness(1)' }], {
      duration: 520,
      delay: 120 + i * Math.min(40, 420 / ordered.length),
      easing: 'ease-in-out',
    }),
  )
}

// 5 · Last card glow lives in CSS (.seat.is-last) · this keeps every glow on the same beat across re-renders
export const glowSync = (): string => `-${Date.now() % 1800}ms`
