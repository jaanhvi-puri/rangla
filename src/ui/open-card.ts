import { COLOURS, type Card, type Colour } from '../engine/cards'
import type { Spot } from './anim'
import { BIG_PIECES, cardMark, cardPieces, ON_DARK, signPaths, TINT } from './card-art'
import { COLOUR_NAME } from './cards'
import { el, reducedMotion } from './dom'
import { prefs } from './storage'

// Picking a colour · the card you threw turns into the four answers. Nothing fades out and nothing new comes in: the four colours that are drawn
// on it are the same four shapes all the way, and the dark card itself becomes the place in the middle where Cancel is.
// Every frame is worked out from a few numbers that say how far each part is, so it can turn round at any moment and run back into the card

type Point = [x: number, y: number]
const COUNT = 96
// How long everything takes, in ms · READY keeps a second tap on the card from picking a colour
const READY = 320, HOME = 460
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const part = (now: number, from: number, long: number) => clamp((now - from) / long)
const mix = (a: number, b: number, p: number) => a + (b - a) * p
// Slow at both ends, a bit quicker off the mark
const smooth = (p: number) => { const q = Math.pow(clamp(p), 0.8); return q * q * q * (q * (q * 6 - 15) + 10) }
// Goes a touch too far and comes back, once
const settle = (p: number) => { const q = clamp(p) - 1; return 1 + 1.9 * q * q * q + 0.9 * q * q }
const out = (p: number) => 1 - Math.pow(1 - clamp(p), 3)
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
// The second tone of a sign on its colour
const SOFT = Object.fromEntries(COLOURS.map((c) => [c, '#' + rgb(TINT[c].ink).map((v, i) => Math.round(v * 0.62 + rgb(ON_DARK[c])[i] * 0.38).toString(16).padStart(2, '0')).join('')])) as Record<Colour, string>
const blend = (a: string, b: string, p: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], clamp(p)))).join(' ')})` }
const spin = ([x, y]: Point, deg: number): Point => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c] }

// The same number of points round any outline, clockwise from its left end, so one can turn into another
function even(outline: Point[]): Point[] {
  let area = 0
  outline.forEach(([x, y], i) => { const [u, v] = outline[(i + 1) % outline.length]; area += x * v - u * y })
  const list = area < 0 ? [...outline].reverse() : outline
  const left = list.reduce((best, [x], i) => (x < list[best][0] ? i : best), 0)
  const ring = [...list.slice(left), ...list.slice(0, left), list[left]]
  const far = [0]
  for (let i = 1; i < ring.length; i++) far.push(far[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]))
  const all = far[far.length - 1]
  let k = 1
  return Array.from({ length: COUNT }, (_, i) => {
    const at = (all * i) / COUNT
    while (far[k] < at) k++
    const p = (at - far[k - 1]) / (far[k] - far[k - 1] || 1)
    return [mix(ring[k - 1][0], ring[k][0], p), mix(ring[k - 1][1], ring[k][1], p)]
  })
}
// Starts the second outline where it lies best on the first one, so no part has to run across another
function fit(a: Point[], b: Point[]): Point[] {
  const own = (list: Point[]) => { const cx = list.reduce((t, q) => t + q[0], 0) / COUNT, cy = list.reduce((t, q) => t + q[1], 0) / COUNT, size = Math.sqrt(list.reduce((t, q) => t + (q[0] - cx) ** 2 + (q[1] - cy) ** 2, 0) / COUNT); return list.map(([x, y]): Point => [(x - cx) / size, (y - cy) / size]) }
  const p = own(a), q = own(b)
  let best = 0, least = Infinity
  for (let k = 0; k < COUNT; k++) { let sum = 0; for (let i = 0; i < COUNT; i++) { const e = q[(i + k) % COUNT]; sum += (p[i][0] - e[0]) ** 2 + (p[i][1] - e[1]) ** 2 } if (sum < least) { least = sum; best = k } }
  return [...b.slice(best), ...b.slice(0, best)]
}
// Through the middles of its points, so any outline stays round
function pathOf(pts: Point[]): string {
  const half = (k: number): Point => { const [x, y] = pts[k % pts.length], [a, b] = pts[(k + 1) % pts.length]; return [(x + a) / 2, (y + b) / 2] }
  let d = ''
  pts.forEach(([x, y], k) => { const [a, b] = half(k); d += `${k ? `Q${x.toFixed(1)} ${y.toFixed(1)} ` : 'M'}${a.toFixed(1)} ${b.toFixed(1)}` })
  const [x, y] = pts[0], [a, b] = half(0)
  return `${d}Q${x.toFixed(1)} ${y.toFixed(1)} ${a.toFixed(1)} ${b.toFixed(1)}Z`
}
const CARD: Point[] = [[8, 8, 180], [92, 8, 270], [92, 132, 0], [8, 132, 90]].flatMap(([x, y, from]) => Array.from({ length: 9 }, (_, i): Point => { const a = ((from + i * 11.25) * Math.PI) / 180; return [x + 8 * Math.cos(a) - 50, y + 8 * Math.sin(a) - 70] }))

// Half a circle, cut in four, in pixels on the screen · on a phone on the bottom edge, where your hand was, and on a PC in the middle of the table.
// The points of a slice are kept by angle and distance, because that's how they move
interface Half { x: number; y: number; R: number; r: number; at: number }
const slice = (h: Half, i: number): Point[] => {
  const from = 180 + i * 45
  const arc = (d: number, back: boolean) => { const cut = (Math.asin(2.5 / d) * 180) / Math.PI, a = from + (i ? cut : 0), b = from + 45 - (i < 3 ? cut : 0); return Array.from({ length: 25 }, (_, k): Point => polar(h, mix(back ? b : a, back ? a : b, k / 24), d)) }
  return [...arc(h.R, false), ...arc(h.r, true)]
}
const polar = (h: Half, deg: number, d: number): Point => [h.x + d * Math.cos((deg * Math.PI) / 180), h.y + d * Math.sin((deg * Math.PI) / 180)]
function halfFor(x: number, y: number, floor: number): Half {
  const width = window.innerWidth, tall = window.innerHeight, wide = width >= 900 && tall >= 560
  const R = Math.min(width / 2 - 8, wide ? 250 : 240, tall - 60), r = Math.max(50, R * 0.29)
  return { x, y: wide ? Math.min(floor - 12, Math.max(12 + R, y + R / 2)) : floor - 14, R, r, at: (r + R) / 2 + 8 }
}

// Where the big sign on the table stands, and what it stands in
export interface Sign { x: number; y: number; w: number; place: HTMLElement }
export interface OpenCard {
  // The colour, or null when you change your mind
  picked: Promise<Colour | null>
  // Runs back into the card, on the way to the pile or to your hand · it lies there until it's removed. The colour you picked goes on into the big sign on the table
  fold: (to: Spot | undefined, sign?: Sign) => Promise<void>
  remove: () => void
}

export function openCard(host: HTMLElement, card: Card, from: Spot, middle: { x: number; y: number }): OpenCard {
  const still = reducedMotion(), calm = still || !prefs.settings.effects
  const floor = Math.min(window.innerHeight, host.getBoundingClientRect().bottom || window.innerHeight)
  const h = halfFor(middle.x, middle.y, floor), slices = COLOURS.map((_, i) => slice(h, i))
  // The card hangs over the half circle, and the colours run down out of it
  const seat: Spot = { x: h.x, y: Math.max(76, h.y - h.R - 52), w: 96, a: 0 }
  const pieces = cardPieces(card).map((p, i) => {
    const start = even(p.outline.map(([x, y]): Point => [x - 50, y - 70]))
    const end = fit(start, even(slices[i])).map(([x, y]) => ({ a: ((Math.atan2(y - h.y, x - h.x) * 180) / Math.PI + 360 + 1e-6) % 360, d: Math.hypot(x - h.x, y - h.y) }))
    for (const e of end) if (e.a < 90) e.a += 360
    const s: Point = p.sign ? [p.sign[0] + p.sign[2] / 2 - 50, p.sign[1] + p.sign[2] * 0.4 - 70] : [start.reduce((t, q) => t + q[0], 0) / COUNT, start.reduce((t, q) => t + q[1], 0) / COUNT]
    const flat = even(slices[i]), [ax, ay] = polar(h, 202.5 + i * 45, h.at), off: Point = [ax - flat.reduce((t, q) => t + q[0], 0) / COUNT, ay - 17 - flat.reduce((t, q) => t + q[1], 0) / COUNT]
    return { fill: p.fill, start, end, off, sign: s, size: p.sign?.[2] ?? 0 }
  })
  const ground = even(CARD)
  const hub = fit(ground, even(Array.from({ length: 33 }, (_, k) => polar(h, 180 + (k * 180) / 32, h.r - 5))))
  const paper = card.kind === 'holi' ? '#FBF6EC' : '#17152B', lined = card.kind === 'wild4', mark = cardMark(card)
  const px = (v: number) => `${v.toFixed(1)}px`
  const layer = el(`
    <div class="overlay open" role="dialog" aria-modal="true" aria-label="Pick a colour">
      <svg class="open__art" width="${window.innerWidth}" height="${window.innerHeight}" viewBox="0 0 ${window.innerWidth} ${window.innerHeight}" aria-hidden="true"><path class="open__ground" data-ground/><g data-mark>${mark}</g>${COLOURS.map((c) => `<g data-piece><path/><g data-sign>${signPaths(c)}</g></g>`).join('')}</svg>
      ${COLOURS.map((c, i) => {
        // You press exactly the shape you see
        const shape = slices[i], xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]), l = Math.min(...xs), t = Math.min(...ys), [nx, ny] = polar(h, 202.5 + i * 45, h.at)
        return `<button class="open__pick" data-value="${c}" aria-label="${COLOUR_NAME[c]}" aria-keyshortcuts="${i + 1}" style="left: ${px(l)}; top: ${px(t)}; width: ${px(Math.max(...xs) - l)}; height: ${px(Math.max(...ys) - t)}; clip-path: polygon(${shape.map(([a, b]) => `${px(a - l)} ${px(b - t)}`).join(', ')})"><span class="open__name" style="left: ${px(nx - l)}; top: ${px(ny + 19 - t)}">${COLOUR_NAME[c].split(' ').map((word) => `<span>${word}</span>`).join('')}</span></button>`
      }).join('')}
      <button class="btn btn--ghost open__cancel" data-value="" style="left: ${px(h.x)}; top: ${px(h.y - 44)}">Cancel</button>
    </div>`)
  host.append(layer)
  const base = layer.querySelector<SVGPathElement>('[data-ground]')!, marked = layer.querySelector<SVGGElement>('[data-mark]')!
  const nodes = [...layer.querySelectorAll<SVGGElement>('[data-piece]')].map((g) => {
    const sign = g.querySelector<SVGGElement>('[data-sign]')!
    return { g, path: g.querySelector('path')!, sign, tones: [...sign.querySelectorAll<SVGPathElement>('path')] }
  })
  const words = [...layer.querySelectorAll<HTMLElement>('.open__pick')]

  // Everything that can be somewhere between the card and the answers · go is a colour leaving the card, wide is its slice swinging open
  interface Pose { card: Spot; go: number[]; wide: number[]; base: number }
  const lag = 0.42
  const poseAt = (age: number): Pose => ({ card: between(from, seat, smooth(part(age, 0, 260))), go: COLOURS.map((_, i) => part(age, 110 + (3 - i) * 60, 560)), wide: COLOURS.map((_, i) => settle(part(age, 270 + (3 - i) * 60, 520))), base: smooth(part(age, 390, 380)) })
  const DONE = 970
  const between = (a: Spot, b: Spot, p: number): Spot => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), w: mix(a.w, b.w, p), a: mix(a.a, b.a, p) })

  const draw = (p: Pose) => {
    const deg = p.card.a, u = p.card.w / 100
    const onCard = (q: Point): Point => { const [x, y] = spin(q, deg); return [p.card.x + x * u, p.card.y + y * u] }
    base.setAttribute('d', pathOf(ground.map((q, k): Point => { const [x, y] = onCard(q); return [mix(x, hub[k][0], p.base), mix(y, hub[k][1], p.base)] })))
    base.setAttribute('fill', blend(paper, '#17152B', p.base))
    if (mark) marked.setAttribute('transform', `translate(${p.card.x.toFixed(1)} ${p.card.y.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${(u * (1 - smooth(p.go[3] * 1.6))).toFixed(4)}) translate(-50 -70)`)
    pieces.forEach((s, i) => {
      const c = COLOURS[i], tint = TINT[c], n = nodes[i], go = p.go[i], open = mix(0.12, 1, p.wide[i])
      // The part that goes first pulls the rest behind it, so a colour stretches on its way
      const near = (d: number) => (d - h.r) / (h.R - h.r)
      const way = (d: number) => smooth((go * (1 + lag) - lag * near(d)))
      const pts = s.start.map((q, k): Point => {
        const e = s.end[k], w = way(e.d), [x, y] = onCard(q), [a, b] = polar(h, 270 + (e.a - 270) * open, e.d)
        return [mix(x, a, w), mix(y, b, w)]
      })
      n.path.setAttribute('d', pathOf(pts))
      n.path.setAttribute('fill', blend(s.fill, ON_DARK[c], go))
      if (lined) { n.path.setAttribute('stroke', '#17152B'); n.path.setAttribute('stroke-width', (2.6 * u * (1 - smooth(go * 1.4))).toFixed(2)) }
      // The sign rides on its shape, wherever that is
      const w = way((h.r + h.R) / 2), [x, y] = onCard(s.sign), a = pts.reduce((t, q) => t + q[0], 0) / COUNT + s.off[0] * w, b = pts.reduce((t, q) => t + q[1], 0) / COUNT + s.off[1] * w
      const size = mix(s.size * u, h.R * 0.24, w)
      n.sign.setAttribute('opacity', part(size, 5, 6).toFixed(2))
      n.sign.setAttribute('transform', `translate(${mix(x, a, w).toFixed(2)} ${mix(y, b, w).toFixed(2)}) rotate(${(p.card.a * (1 - w)).toFixed(2)}) scale(${(size / 76).toFixed(4)}) translate(-38 -30)`)
      for (const t of n.tones) { const strong = (t.dataset.tone === 'f') !== (c === 'teal'); t.setAttribute('fill', blend(strong ? tint.paper : tint.low, strong ? tint.ink : SOFT[c], w)) }
      words[i].style.setProperty('--seen', part(Math.min(w, p.wide[i]), 0.88, 0.12).toFixed(2))
    })
  }

  const born = performance.now()
  let pose = poseAt(0), folding: { since: number; pose: Pose; to: Spot; done: () => void } | null = null, gone = false
  const frame = () => {
    if (gone || !layer.isConnected) return
    const now = performance.now(), age = now - born
    if (folding) {
      const f = folding, t = now - f.since, back = (from: number, long: number) => 1 - smooth(part(t, from, long))
      pose = { card: between(f.pose.card, f.to, smooth(part(t, 90, HOME - 90))), go: f.pose.go.map((v, i) => v * back((3 - i) * 18, 330)), wide: f.pose.wide.map((v) => v * back(0, 300)), base: f.pose.base * back(30, 300) }
    } else pose = poseAt(still ? 1e4 : age)
    draw(pose)
    if (folding && now - folding.since >= HOME) return folding.done()
    // Open · everything stands still until a colour is picked
    if (!folding && (still || age > DONE)) return
    requestAnimationFrame(frame)
  }
  frame()

  let chosen = -1
  const picked = new Promise<Colour | null>((resolve) => {
    const finish = (value: string | null) => {
      window.removeEventListener('keydown', keys, true)
      layer.removeEventListener('click', click)
      chosen = COLOURS.indexOf(value as Colour)
      if (chosen >= 0) nodes[chosen].g.parentNode!.append(nodes[chosen].g)
      resolve(value ? (value as Colour) : null)
    }
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); return finish(null) }
      const c = COLOURS[Number(event.key) - 1]
      if (c) { event.stopPropagation(); finish(c) }
    }
    let pressed = 0
    const press = () => { pressed = performance.now() }
    layer.addEventListener('pointerdown', press)
    const click = (event: Event) => {
      // The answers come up where your thumb just threw the card from · only a press that began a moment later counts. Keys always do
      if (event instanceof MouseEvent && event.detail > 0 && pressed < born + READY) return
      const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-value]')
      if (hit || event.target === layer) finish(hit?.dataset.value ?? null)
    }
    window.addEventListener('keydown', keys, true)
    layer.addEventListener('click', click)
  })
  return {
    picked,
    fold: (to, sign) => {
      layer.classList.add('is-leaving')
      if (still || !to || !layer.isConnected) return Promise.resolve()
      if (chosen >= 0 && sign && !calm) carry(COLOURS[chosen], polar(h, 202.5 + chosen * 45, h.at), h.R * 0.24, sign)
      return new Promise((done) => {
        const idle = !folding && performance.now() - born > DONE
        folding = { since: performance.now(), pose, to, done }
        if (idle) frame()
      })
    },
    remove: () => { gone = true; layer.remove() },
  }
}

// The colour you picked goes on · its sign leaves the slice and grows into the big one behind the piles
function carry(c: Colour, from: Point, w: number, to: Sign): void {
  const home = to.place.getBoundingClientRect()
  const node = el(`<svg class="open__carry big" viewBox="0 0 100 100" aria-hidden="true" style="--a: ${ON_DARK[c]}; --b: ${blend(ON_DARK[c], '#17152B', 0.28)}; --s: rgba(8, 20, 26, 0.12); --cut: transparent; width: ${to.w.toFixed(1)}px; height: ${to.w.toFixed(1)}px">${BIG_PIECES[c].map((p) => p.svg).join('')}</svg>`)
  to.place.append(node)
  const since = performance.now(), LONG = 640
  const step = () => {
    const t = performance.now() - since, p = smooth(part(t, 0, 520))
    node.style.transform = `translate(${(mix(from[0], to.x, p) - to.w / 2 - home.left).toFixed(1)}px, ${(mix(from[1], to.y, out(part(t, 0, 520))) - to.w / 2 - home.top).toFixed(1)}px) scale(${mix(w / to.w, 1, p).toFixed(4)})`
    node.style.opacity = (t < 520 ? mix(1, 0.3, p) : 0.3 * (1 - part(t, 520, LONG - 520))).toFixed(3)
    if (t < LONG && node.isConnected) requestAnimationFrame(step)
    else node.remove()
  }
  step()
}
