import { COLOURS, type Colour } from '../engine/cards'
import { motion } from './motion'

// The streak behind a moving card · one unbroken ribbon on a canvas, widest and strongest at the card,
// narrowing and fading to nothing behind it. It keeps the path the card really took, so it bends with every curve.
//
// Laying see-through dots over each other shows every dot as soon as they spread out. Here each dab first clears
// what's under it and then paints its own strength, so nothing adds up: with the dabs a few pixels apart, all you
// see is one smooth shape, however fast the card goes and however few frames the phone manages

const LIFE = 380 // ms a point of the ribbon stays
const WIDTH = 0.34 // of the card
const TAIL = 0.5 // how narrow it ends, of its full width

interface Mark {
  x: number
  y: number
  // The card's width when it passed here
  w: number
  at: number
  // How far along the path, for the colours of a wild
  gone: number
}

type RGB = [number, number, number]

// Where the card is right now, asked once a frame just before drawing · null when the trip is over
export type Where = (now: number) => { x: number; y: number; w: number } | null

interface Ribbon {
  marks: Mark[]
  paint: RGB[]
  where: Where | null
}

// The colours as they are in the theme · set once, since the card colours never change
let palette: Record<string, RGB> | null = null
function rgb(colour: Colour): RGB {
  if (!palette) {
    const css = getComputedStyle(document.documentElement)
    palette = Object.fromEntries(
      COLOURS.map((c) => {
        const hex = parseInt(css.getPropertyValue(`--${c}`).trim().slice(1), 16)
        return [c, [hex >> 16, (hex >> 8) & 255, hex & 255] as RGB]
      }),
    )
  }
  return palette[colour]
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

// A smooth curve through the points, so a card seen only a few times on its way still leaves a bend and not corners
function curve(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
}

// As strong at the card as the overlapping dots of 0.9.4 were, which lay about three deep there
export const strength = (): number => 1 - (1 - motion.trail) ** 3

function draw(pen: CanvasRenderingContext2D, ribbon: Ribbon, now: number): void {
  const { marks, paint } = ribbon
  const full = strength()
  for (let i = 0; i < marks.length - 1; i++) {
    const a = marks[i]
    const b = marks[i + 1]
    const p = marks[Math.max(0, i - 1)]
    const n = marks[Math.min(marks.length - 1, i + 2)]
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1.5, b.w * 0.02)))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      // 1 at the card, 0 where it's gone
      const young = 1 - (now - mix(a.at, b.at, t)) / LIFE
      if (young <= 0) continue
      const x = curve(p.x, a.x, b.x, n.x, t)
      const y = curve(p.y, a.y, b.y, n.y, t)
      const r = (mix(a.w, b.w, t) * WIDTH * mix(TAIL, 1, young)) / 2
      let c = paint[0]
      if (paint.length > 1) {
        const at = (mix(a.gone, b.gone, t) / 90) % paint.length
        const from = paint[Math.floor(at)]
        const to = paint[(Math.floor(at) + 1) % paint.length]
        c = from.map((v, k) => mix(v, to[k], at % 1)) as RGB
      }
      pen.beginPath()
      pen.arc(x, y, r, 0, Math.PI * 2)
      pen.globalCompositeOperation = 'destination-out'
      pen.fillStyle = '#000'
      pen.fill()
      pen.globalCompositeOperation = 'lighter'
      pen.fillStyle = `rgba(${c.map(Math.round).join(',')},${(full * young).toFixed(3)})`
      pen.fill()
    }
  }
}

// One canvas for each place trails are drawn · it only works while there's something on it
class Layer {
  private canvas = document.createElement('canvas')
  private ribbons: Ribbon[] = []
  private running = false
  private left = 0
  private top = 0

  start(host: Element, className: string, before: Element | null, colour: Colour | 'wild', where: Where): void {
    this.canvas.className = className
    this.canvas.setAttribute('aria-hidden', 'true')
    if (this.canvas.parentElement !== host) host.insertBefore(this.canvas, before)
    if (!this.running) this.fit()
    this.ribbons.push({ marks: [], paint: colour === 'wild' ? COLOURS.map(rgb) : [rgb(colour)], where })
    if (this.running) return
    this.running = true
    requestAnimationFrame(this.frame)
  }

  private follow(ribbon: Ribbon, now: number): void {
    const at = ribbon.where?.(now)
    if (!at) return void (ribbon.where = null)
    const { marks } = ribbon
    const x = at.x - this.left
    const y = at.y - this.top
    const last = marks[marks.length - 1]
    const before = marks[marks.length - 2]
    const mark = { x, y, w: at.w, at: now, gone: last ? last.gone + Math.hypot(x - last.x, y - last.y) : 0 }
    // The newest point rides along with the card, and becomes a fixed one every few pixels
    if (before && Math.hypot(last.x - before.x, last.y - before.y) < 4) marks[marks.length - 1] = mark
    else marks.push(mark)
  }

  private fit(): void {
    const box = this.canvas.getBoundingClientRect()
    this.left = box.left
    this.top = box.top
    const sharp = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(this.canvas.clientWidth * sharp)
    const h = Math.round(this.canvas.clientHeight * sharp)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.canvas.getContext('2d')?.setTransform(sharp, 0, 0, sharp, 0, 0)
  }

  private frame = (now: number): void => {
    const pen = this.canvas.getContext('2d')
    if (pen) pen.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight)
    for (const ribbon of this.ribbons) {
      this.follow(ribbon, now)
      // Old points go, but the last one that's gone stays as the far end of the ribbon
      while (ribbon.marks.length > 1 && now - ribbon.marks[1].at > LIFE) ribbon.marks.shift()
      if (pen) draw(pen, ribbon, now)
    }
    this.ribbons = this.ribbons.filter((r) => r.where || (r.marks.length > 0 && now - r.marks[r.marks.length - 1].at < LIFE))
    if (this.ribbons.length && this.canvas.isConnected) return void requestAnimationFrame(this.frame)
    this.ribbons = []
    this.running = false
    this.canvas.remove()
  }
}

let table: Layer | null = null
let hand: Layer | null = null

// Behind a card in flight · on the table, over the place and under the piles, the seats and your hand
export function tableTrail(host: HTMLElement, colour: Colour | 'wild', where: Where): void {
  // Last in the table but one step back, so it lies over the place and under everything else
  ;(table ??= new Layer()).start(host, 'trail', null, colour, where)
}

// Behind the card you're dragging · over everything but the card itself
export function dragTrail(ghost: HTMLElement, colour: Colour | 'wild', where: Where): void {
  ;(hand ??= new Layer()).start(ghost.parentElement!, 'trail trail--drag', ghost, colour, where)
}
