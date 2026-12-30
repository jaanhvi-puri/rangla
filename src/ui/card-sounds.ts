import place4 from '../sounds/card-place-4.mp3?inline'
import slide1 from '../sounds/card-slide-1.mp3?inline'
import slide2 from '../sounds/card-slide-2.mp3?inline'
import slide3 from '../sounds/card-slide-3.mp3?inline'
import slide4 from '../sounds/card-slide-4.mp3?inline'
import slide5 from '../sounds/card-slide-5.mp3?inline'
import slide6 from '../sounds/card-slide-6.mp3?inline'
import slide7 from '../sounds/card-slide-7.mp3?inline'
import slide8 from '../sounds/card-slide-8.mp3?inline'
import fan1 from '../sounds/card-fan-1.mp3?inline'

// Real cards, recorded by Kenney (kenney.nl, Casino Audio, CC0 · see src/sounds/LICENSE-kenney.txt). Only the thump under 190 Hz and
// the silence around them are taken out. They're MP3 because every phone and browser can read that, and part of the code, so they're
// there from the first card on, also without internet

// Each with how much louder it has to be, so that they're all the same to the ear
const CLIPS: Record<string, [url: string, level: number]> = {
  place4: [place4, 1.08],
  slide1: [slide1, 1.6],
  slide2: [slide2, 1.5],
  slide3: [slide3, 1.51],
  slide4: [slide4, 0.93],
  slide5: [slide5, 1.05],
  slide6: [slide6, 1.12],
  slide7: [slide7, 0.94],
  slide8: [slide8, 1.27],
  fan1: [fan1, 0.7],
}

// Which recordings a moment picks from, one after the other, so the same one never comes twice in a row
export type CardMoment = 'play' | 'deal' | 'draw' | 'take' | 'pass'
export const PICKS: Record<CardMoment, string[]> = {
  play: ['slide5', 'slide7', 'slide4', 'slide6'],
  deal: ['slide1', 'slide8', 'place4'],
  draw: ['slide5', 'slide4'],
  // Two cards or more at once
  take: ['slide2', 'slide3', 'slide6'],
  pass: ['fan1'],
}

export interface Clip { buffer: AudioBuffer; level: number; lands: number }

// Reads them all once, when the sound is switched on. lands is when the card is down in it, the loudest moment
export function readClips(ctx: AudioContext, into: Map<string, Clip>): void {
  for (const [name, [url, level]] of Object.entries(CLIPS)) {
    const text = atob(url.slice(url.indexOf(',') + 1)), bytes = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
    // Older iPhones only know the way with two functions
    void ctx.decodeAudioData(bytes.buffer, (buffer) => into.set(name, { buffer, level, lands: loudest(buffer) }), () => undefined)
  }
}

function loudest(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0), step = Math.max(1, Math.round(buffer.sampleRate * 0.005))
  let best = 0, at = 0
  for (let i = 0; i + step <= data.length; i += step) {
    let sum = 0
    for (let j = 0; j < step; j++) sum += data[i + j] ** 2
    if (sum > best) { best = sum; at = i }
  }
  return at / buffer.sampleRate
}
