import type { Card } from '../engine/cards'
import { backHTML, cardHTML } from './cards'

// Holi · everyone passes a card on. The sign for it stands at the players it's about: a place for your card at whoever gets it,
// and a card face down at whoever passes one to you. With two of you it's the same person, so both are there

export type SwapRole = 'to' | 'from' | 'both'
export const SWAP_WORDS: Record<SwapRole, string> = { to: 'Gets your card', from: 'Passes to you', both: 'Swaps with you' }

// mine is the card you've lifted, and it already lies where it would go
export function swapHTML(role: SwapRole, mine?: Card): string {
  const out = role !== 'from', back = role !== 'to'
  return `<span class="swap">${out ? `<span class="swap__out ${mine ? 'is-full' : ''}">${mine ? cardHTML(mine) : ''}</span>` : ''}${back ? `<span class="swap__back">${backHTML()}</span>` : ''}</span>`
}
