import { REACTION_TEXT, type Reaction } from '../game/reactions'
import { animalArt, parseLook, TONE, type AvatarColour } from './avatar'

// The same animals that sit at the table, each with a little sign of how they feel ·
// so they look the same on every phone instead of each phone's own emoji
const TEAR = '#4FA3D1'
const tone = (code: string) => TONE[code.split('-')[1] as AvatarColour]
const animal = (code: string, signs: (strong: string) => string) => `<g transform="scale(.4)"><path d="M0 0H100V100H0Z" fill="${tone(code)[0]}"/><g transform="translate(5 13) scale(.9)">${animalArt(parseLook(code)!)}</g>${signs(tone(code)[2])}</g>`

const FACES: Record<'bravo' | 'laugh' | 'wow' | 'phew' | 'fire' | 'cry', string> = {
  // Beaming, with little lines of joy
  bravo: animal('circle-marigold-happy-none', (c) => `<path d="M12 30l7 6M88 30l-7 6M8 50h8M92 50h-8" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`),
  // Laughing, with two happy tears
  laugh: animal('square-rani-happy-none', () => `<path d="M17 56q-7 9 0 14q7 -5 0 -14zM83 56q-7 9 0 14q7 -5 0 -14z" fill="${TEAR}"/>`),
  wow: animal('triangle-teal-wow-none', (c) => `<path d="M50 6V20M50 28v.1" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`),
  // Relieved, with a bead of sweat
  phew: animal('diamond-indigo-happy-none', () => `<path d="M85 26q-9 12 0 18q9 -6 0 -18z" fill="${TEAR}"/>`),
  // On fire · a cheerful little flame
  fire: `<path d="M0 0H40V40H0Z" fill="${TONE.coral[0]}"/>
    <path d="M20 5.5 C27 12.5 31 18.5 29 25.500 C27.500 31 24 34 20 34 C16 34 12.500 31 11 26 C10 21.500 12 17 15.500 14.700 C15.500 18 17 20 18.600 21 C18 16 18.600 10.500 20 5.500 Z" fill="${TONE.coral[2]}"/>
    <path d="M20 19 C24 23 25.200 26 24.200 28.700 C23.300 30.800 21.800 32 20 32 C18.200 32 16.700 30.800 15.800 28.700 C15 26 16.500 22.500 20 19 Z" fill="${TONE.marigold[0]}"/>
    <circle cx="18" cy="27" r="1.300" fill="${TONE.coral[3]}"/><circle cx="22" cy="27" r="1.300" fill="${TONE.coral[3]}"/>`,
  // Crying · shut eyes and streams of tears
  cry: animal('diamond-coral-sleepy-none', () => `<path d="M38 66V92M62 66V92" stroke="${TEAR}" stroke-width="7" stroke-linecap="round"/>`),
}

export function reactionHTML(reaction: Reaction): string {
  if (reaction in FACES) {
    const face = FACES[reaction as keyof typeof FACES]
    return `<svg class="reaction reaction--face" viewBox="0 0 40 40" role="img" aria-label="${REACTION_TEXT[reaction]}">${face}</svg>`
  }
  return `<span class="reaction reaction--phrase">${REACTION_TEXT[reaction]}</span>`
}
