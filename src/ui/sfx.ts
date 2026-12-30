import type { Colour } from '../engine/cards'
import { PICKS, readClips, type CardMoment, type Clip } from './card-sounds'

// Every sound effect. There are two families, and no sound is both.
// Cards are recordings of real cards (card-sounds.ts) · dealing, drawing, playing a card, taking a +2 or +4, and hands going round.
// Jingles are for special moments only: your turn, Rangla!, caught, skip, reverse, a colour picked, a reaction and the end of a round.
// They're made in code, soft notes of the D major pentatonic scale, so any two fit together, and all of them fit the café music.

export type SoundName = 'play' | 'drop' | 'draw' | 'deal' | 'hit' | 'turn' | 'call' | 'catch' | 'skip' | 'reverse' | 'wild' | 'pass' | 'win' | 'lose' | 'tap' | 'pop'
// How long a played card slides before it's down, in seconds · the table starts the sound that much before the card lands
export const SLIDE_IN = 0.24
export interface SoundDetail { colour?: Colour | null; count?: number; after?: number }

const hz = (note: number) => 440 * Math.pow(2, (note - 69) / 12)
const about = (v: number, spread: number) => v * (1 + (Math.random() * 2 - 1) * spread)

// How each colour rings · seconds until a note is there, seconds until it's gone, and how much of the octave above is in it
const VOICE: Record<Colour, [attack: number, length: number, octave: number]> = {
  marigold: [0.045, 0.62, 0.1],
  rani: [0.065, 0.6, 0.03],
  teal: [0.05, 0.48, 0.06],
  indigo: [0.05, 0.85, 0.08],
}
const COLOURS: Colour[] = ['marigold', 'rani', 'teal', 'indigo']
// Half a wave from nothing to full, so there's no corner where a sound starts or ends
const SWELL = [0.095, 0.345, 0.655, 0.905, 1]

export class Sfx {
  private readonly noise: AudioBuffer
  private readonly clips = new Map<string, Clip>()
  private readonly turn: Partial<Record<CardMoment, number>> = {}
  private readonly room: GainNode
  private readonly ctx: AudioContext
  private readonly out: AudioNode

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx
    this.out = out
    const rate = ctx.sampleRate
    this.noise = ctx.createBuffer(1, Math.floor(rate / 5), rate)
    const white = this.noise.getChannelData(0)
    for (let i = 0; i < white.length; i++) white[i] = Math.random() * 2 - 1
    readClips(ctx, this.clips)
    // A little room behind the notes, never behind the cards
    this.room = ctx.createGain()
    const delay = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain(), soft = ctx.createBiquadFilter()
    delay.delayTime.value = 0.17
    back.gain.value = 0.26
    wet.gain.value = 0.2
    soft.type = 'lowpass'
    soft.frequency.value = 1800
    this.room.connect(delay)
    delay.connect(soft)
    soft.connect(back)
    back.connect(delay)
    soft.connect(wet)
    wet.connect(out)
  }

  play(name: SoundName, detail: SoundDetail = {}): void {
    const { colour, count = 1, after = 0 } = detail
    const t = this.ctx.currentTime + 0.01 + after
    const many = Math.min(count, 6)
    const tune = (notes: number[], step: number, voice: Colour, peak: number, longer = 1) => notes.forEach((n, i) => this.note(t + i * step, n, voice, peak, longer))
    switch (name) {
      // ─── Cards ───
      // It slides while it flies, and is down when the table says so
      case 'play':
        this.card('play', t, 1, SLIDE_IN)
        break
      // You put it down yourself, so it's nearly there already
      case 'drop':
        this.card('play', t, 1, 0.04)
        break
      case 'deal':
        this.card('deal', t, 0.55, 0.05)
        break
      // One card off the deck is a slide, and several are dealt to you
      case 'draw':
      case 'hit':
        if (many === 1) this.card('draw', t, 0.7)
        else for (let i = 0; i < many; i++) this.card('take', t + i * 0.11, 0.68, 0.05)
        break
      // Hands or cards going round the table
      case 'pass':
        this.card('pass', t, 0.85)
        break
      // ─── Jingles ───
      // Two quick steps, and the turn is somewhere else
      case 'skip':
        tune([81, 86], 0.12, 'teal', 0.05)
        break
      // Up and back again
      case 'reverse':
        tune([78, 83, 78], 0.12, 'marigold', 0.045)
        break
      // One note from each colour, and the one that was picked comes last and rings on
      case 'wild': {
        const order = colour ? [...COLOURS.filter((c) => c !== colour), colour] : COLOURS
        order.forEach((c, i) => this.note(t + i * 0.1, [74, 78, 81, 86][i], c, i === 3 ? 0.055 : 0.034, i === 3 ? 1.4 : 1))
        break
      }
      case 'turn':
        tune([78, 81], 0.16, 'indigo', 0.05)
        break
      // Two short beats and a ring, the rhythm of the word Rangla
      case 'call':
        this.note(t, 78, 'marigold', 0.05)
        this.note(t + 0.17, 86, 'marigold', 0.058, 1.3)
        this.note(t + 0.17, 81, 'marigold', 0.03, 1.3)
        break
      case 'catch':
        tune([83, 76], 0.15, 'marigold', 0.05)
        break
      // Up the scale through all four colours, and all of them together at the top
      case 'win':
        ;[69, 74, 78, 81, 86].forEach((n, i) => this.note(t + i * 0.11, n, COLOURS[i % 4], 0.045))
        ;[69, 74, 78, 81, 86].forEach((n, i) => this.note(t + 0.64, n, COLOURS[(i + 1) % 4], 0.03, 1.9))
        break
      // The same steps, softer, and they stop halfway
      case 'lose':
        tune([81, 78, 74], 0.17, 'rani', 0.042)
        break
      case 'pop':
        this.note(t, 81 + [0, 2, 5][Math.floor(Math.random() * 3)], 'teal', 0.036, 0.8)
        break
      case 'tap':
        this.knock(t)
        break
    }
  }

  // The next recording for this moment. lead says how many seconds from now the card is down · with none it simply starts
  private card(moment: CardMoment, t: number, loud: number, lead?: number): void {
    const list = PICKS[moment], at = this.turn[moment] ?? Math.floor(Math.random() * list.length)
    this.turn[moment] = at + 1
    const clip = this.clips.get(list[at % list.length])
    if (!clip) return
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), early = lead === undefined ? 0 : clip.lands - lead, skip = Math.max(0, early), start = t + Math.max(0, -early)
    source.buffer = clip.buffer
    // No card moves quite like the one before
    source.playbackRate.value = about(1, 0.03)
    const peak = 0.42 * clip.level * loud * about(1, 0.08)
    // Coming in halfway through a slide needs a soft edge, or it would click
    gain.gain.setValueAtTime(skip ? 0 : peak, start)
    if (skip) gain.gain.linearRampToValueAtTime(peak, start + 0.012)
    source.connect(gain)
    gain.connect(this.out)
    source.start(start, skip)
  }

  private note(t: number, note: number, colour: Colour, peak: number, longer = 1): void {
    const [attack, long, octave] = VOICE[colour]
    const f = hz(note), length = long * longer
    // Two voices a hair apart, which is rounder than one, and a little of the octave above
    for (const [times, loud] of [[0.9988, 0.52], [1.0012, 0.52], [2, octave * 0.7]]) {
      const end = t + attack + length
      const gain = this.ctx.createGain(), osc = this.ctx.createOscillator()
      gain.gain.setValueAtTime(0, t)
      SWELL.forEach((k, i) => gain.gain.linearRampToValueAtTime(peak * loud * k, t + (attack * (i + 1)) / 5))
      gain.gain.exponentialRampToValueAtTime(peak * loud * 0.002, end)
      gain.gain.linearRampToValueAtTime(0, end + 0.03)
      osc.frequency.value = f * times
      osc.connect(gain)
      gain.connect(this.out)
      gain.connect(this.room)
      osc.start(t)
      osc.stop(end + 0.05)
    }
  }

  // The one sound with some weight · a fingertip on the table, for the volume in Settings
  private knock(t: number): void {
    const fade = (peak: number, length: number): GainNode => {
      const gain = this.ctx.createGain()
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(peak, t + 0.002)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.002 + length)
      gain.connect(this.out)
      return gain
    }
    const source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter()
    source.buffer = this.noise
    filter.type = 'lowpass'
    filter.Q.value = 0.7
    filter.frequency.value = 900
    source.connect(filter)
    filter.connect(fade(0.1, 0.05))
    source.start(t, Math.random() * 0.1, 0.08)
    const osc = this.ctx.createOscillator()
    osc.frequency.setValueAtTime(190, t)
    osc.frequency.exponentialRampToValueAtTime(92, t + 0.05)
    osc.connect(fade(0.09, 0.085))
    osc.start(t)
    osc.stop(t + 0.12)
  }
}
