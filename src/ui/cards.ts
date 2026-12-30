import { cardLabel, COLOUR_LABEL, type Card, type Colour } from '../engine/cards'
import { backArt, cardArt } from './card-art'
import { colourShapeSVG } from './shapes'

export { SHAPE } from './shapes'

export const COLOUR_NAME: Record<Colour, string> = COLOUR_LABEL

// A card is one picture (card-art.ts) on a ground of its own colour
export function cardHTML(card: Card): string {
  const wild = card.kind === 'wild' || card.kind === 'wild4' || card.kind === 'holi'
  return `<div class="card card--${wild ? 'wild' : card.colour} card--${card.kind}" data-card="${card.id}">${cardArt(card)}</div>`
}

export function backHTML(): string {
  return `<div class="card card--back">${backArt()}</div>`
}

export function cardName(card: Card): string {
  return cardLabel(card)
}

export function shapeHTML(colour: Colour, extraClass = ''): string {
  return `<span class="glyph glyph--${colour} ${extraClass}" aria-hidden="true">${colourShapeSVG(colour)}</span>`
}
