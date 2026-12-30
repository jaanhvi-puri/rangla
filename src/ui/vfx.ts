import type { Colour } from '../engine/cards'
import { aboveTable, reducedMotion } from './dom'
import { motion } from './motion'
import { prefs } from './storage'
import { dragTrail, tableTrail, type Where } from './trail'

// Light touches on the table · always in the four card colours, short and soft. The place behind the piles (scene.ts) does the rest
// Off when Effects is off in Settings, when Animations is off, or when the device asks for less motion

export const effectsOn = (): boolean => prefs.settings.effects && !reducedMotion()

// 1 · Card trail · a smooth streak of the card's colour follows it to the pile (trail.ts)
export function cardTrail(card: HTMLElement, colour: Colour, duration = motion.flyDuration): void {
  const table = document.querySelector<HTMLElement>('.table')
  if (!table || !effectsOn() || motion.trail <= 0) return
  const start = performance.now()
  tableTrail(table, colour, (now) => {
    const rect = card.getBoundingClientRect()
    if (!card.isConnected || rect.height === 0 || now - start > duration) return null
    // From the height, since a card turning over is thin for a moment and its streak shouldn't be
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: rect.height / 1.4 }
  })
}

// 2 · The same streak behind the card you're dragging
export function followDrag(ghost: HTMLElement, colour: Colour | 'wild', where: Where): void {
  if (effectsOn() && motion.trail > 0) dragTrail(ghost, colour, where)
}

// 3 · +2 and +4 hit · the player who has to draw gets a small jolt, a flash round their avatar and the count
// The avatar is looked up when it's time · by then the table may have been drawn again, and the old one is gone
export function drawHit(find: () => HTMLElement | null, count: number, delay = 0): void {
  if (!effectsOn()) return
  setTimeout(() => {
    const seat = find()
    if (!seat) return
    const avatar = seat.querySelector<HTMLElement>('.seat__avatar, .me__avatar') ?? seat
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
    aboveTable().append(tag)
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
