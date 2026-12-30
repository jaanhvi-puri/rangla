import type { Colour } from '../engine/cards'
import { wordmark } from './logo'
import { bigShapeHTML } from './scene'

// Home · fields of colour, each with its picture from the cards running off the edge. The first one is the way in most
// people want, so it's twice as wide and the only one in full Haldi. The rest take the quiet colours of the table

export interface HomeParts {
  // A solo game that can go on
  resume: boolean
  daily: { played: boolean; note: string } | null
  // Ready to place · a room to go back to, and the links at the bottom
  rejoin: string
  foot: string
}

interface Tile {
  act: string
  colour: Colour
  label: string
  note?: string
}

function tilesFor(p: HomeParts): Tile[] {
  const list: Tile[] = p.resume
    ? [{ act: 'resume', colour: 'marigold', label: 'Continue last game' }, { act: 'friends', colour: 'rani', label: 'With friends' }, { act: 'solo', colour: 'indigo', label: 'New solo' }]
    : [{ act: 'solo', colour: 'marigold', label: 'Play solo' }, { act: 'friends', colour: 'rani', label: 'With friends' }]
  // Everyone gets the same cards today, so the date is part of the name. Once it's played, the same tile shares it
  if (p.daily) list.push({ act: p.daily.played ? 'daily-share' : 'daily', colour: 'teal', label: p.daily.played ? 'Share today\'s deal' : 'Daily deal', note: p.daily.note })
  return list
}

export function homeHTML(p: HomeParts): string {
  const list = tilesFor(p)
  return `
    <div class="home__brand">
      <h1 class="home__name" data-act="name">${wordmark()}</h1>
      <p class="home__tag">A colourful card game for friends</p>
    </div>
    ${p.rejoin}
    <div class="tiles" data-count="${list.length}">
      ${list
        .map((t, i) => `<button class="tile tile--${t.colour} lift ${i === 0 ? 'is-lead' : ''}" data-act="${t.act}"><span class="lift__shade"></span><span class="lift__face">${bigShapeHTML(t.colour, 'tile__shape')}<span class="tile__label">${t.label}${t.note ? `<small>${t.note}</small>` : ''}</span></span></button>`)
        .join('')}
    </div>
    <div data-install></div>
    ${p.foot}`
}
