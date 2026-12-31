import { COLOURS, type Card, type Colour } from '../engine/cards'
import type { Spot } from './anim'
import { BIG_PIECES, cardMark, cardPieces, ON_DARK, signPaths, TINT } from './card-art'
import { COLOUR_NAME } from './cards'
import { el, reducedMotion } from './dom'
import { prefs } from './storage'

// Picking a colour · the card you threw comes up out of your hand and opens. It's the same card all the way: it grows, and the four colours drawn on it
// grow out of it until each is a shape of its own, all four the same size. Its foot stays behind your hand, and your hand stays in the light, because you
// choose by what's in it. Every frame is worked out from a few numbers from 0 to 1, so it can turn round at any moment, and closing is the same backwards

type Point = [x: number, y: number]
// READY keeps a second tap on the card from picking a colour
const READY = 320, HOME = 400, COUNT = 168
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const part = (now: number, from: number, long: number) => clamp((now - from) / long)
const mix = (a: number, b: number, p: number) => a + (b - a) * p
const smooth = (p: number) => { const q = clamp(p); return q * q * (3 - 2 * q) }
const out = (p: number) => 1 - Math.pow(1 - clamp(p), 3)
// Slow at both ends, and a bit quicker off the mark, so it answers the tap
const flow = (p: number) => { const q = Math.pow(clamp(p), 0.74); return q * q * q * (q * (q * 6 - 15) + 10) }
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
// The second tone of a sign on its colour
const SOFT = Object.fromEntries(COLOURS.map((c) => [c, '#' + rgb(TINT[c].ink).map((v, i) => Math.round(v * 0.62 + rgb(ON_DARK[c])[i] * 0.38).toString(16).padStart(2, '0')).join('')])) as Record<Colour, string>
const blend = (a: string, b: string, p: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], clamp(p)))).join(' ')})` }
const spin = ([x, y]: Point, deg: number): Point => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c] }
const pathOf = (pts: Point[]) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`
const NIGHT = '#17152B'

// ─── Shapes ───
const heart = (pts: Point[]): Point => {
  let area = 0, x = 0, y = 0
  pts.forEach(([a, b], i) => { const [c, d] = pts[(i + 1) % pts.length], k = a * d - c * b; area += k; x += (a + c) * k; y += (b + d) * k })
  return [x / (3 * area), y / (3 * area)]
}
// The same number of points round any outline, clockwise from straight left of its middle, so one can turn into another without a twist
function even(outline: Point[]): Point[] {
  let area = 0
  outline.forEach(([x, y], i) => { const [u, v] = outline[(i + 1) % outline.length]; area += x * v - u * y })
  const list = area < 0 ? [...outline].reverse() : outline, [cx, cy] = heart(list)
  let first = 0, start: Point = list[0], best = Infinity
  list.forEach((a, i) => { const b = list[(i + 1) % list.length]; if (a[1] > cy === b[1] > cy) return; const x = a[0] + ((cy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); if (x < cx && x < best) { best = x; first = i + 1; start = [x, cy] } })
  const ring = [start, ...list.slice(first), ...list.slice(0, first), start], far = [0]
  for (let i = 1; i < ring.length; i++) far.push(far[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]))
  let k = 1
  return Array.from({ length: COUNT }, (_, i) => {
    const at = (far[far.length - 1] * i) / COUNT
    while (far[k] < at) k++
    const p = (at - far[k - 1]) / (far[k] - far[k - 1] || 1)
    return [mix(ring[k - 1][0], ring[k][0], p), mix(ring[k - 1][1], ring[k][1], p)]
  })
}
// For shapes without a dent · seen from the middle, each measured by its own width and height, so sides stay sides and corners stay corners on the way
const TURNS = 360
function round(outline: Point[]): Point[] {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), l = Math.min(...xs), t = Math.min(...ys), w = (Math.max(...xs) - l) / 2, h = (Math.max(...ys) - t) / 2
  return Array.from({ length: TURNS }, (_, i) => {
    const a = (i * 2 * Math.PI) / TURNS, dx = Math.cos(a) * w, dy = Math.sin(a) * h
    let far = 0
    outline.forEach(([x, y], k) => {
      const [u, v] = outline[(k + 1) % outline.length], ex = u - x, ey = v - y, cross = dx * ey - dy * ex
      if (Math.abs(cross) < 1e-9) return
      const ax = x - l - w, ay = y - t - h, q = (ax * ey - ay * ex) / cross, m = (ax * dy - ay * dx) / cross
      if (q > far && m >= -1e-6 && m <= 1 + 1e-6) far = q
    })
    return [l + w + dx * far, t + h + dy * far]
  })
}
const arc = (cx: number, cy: number, r: number, from: number, to: number, n: number): Point[] => Array.from({ length: n + 1 }, (_, i) => { const a = (mix(from, to, i / n) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] })
// A box with its own radius at each corner · top left, top right, bottom right, bottom left
const box = (x: number, y: number, w: number, h: number, [a, b, c, d]: number[]): Point[] => [...arc(x + a, y + a, a, 180, 270, 8), ...arc(x + w - b, y + b, b, 270, 360, 8), ...arc(x + w - c, y + h - c, c, 0, 90, 8), ...arc(x + d, y + h - d, d, 90, 180, 8)]
// Half a circle, its flat side at x and its middle at y · side says which way it's round. The two sharp corners are taken off a little
const half = (x: number, y: number, r: number, side: number): Point[] => {
  const k = 4, a = (Math.asin(k / (r - k)) * 180) / Math.PI, up = Math.sqrt((r - k) * (r - k) - k * k)
  const right: Point[] = [...arc(k, -up, k, 180, 270 + a, 5), ...arc(0, 0, r, -90 + a, 90 - a, 40), ...arc(k, up, k, 90 - a, 180, 5)]
  return right.map(([u, v]) => [x + side * u, y + v])
}

// ─── Where everything stands ───
interface Room { x: number; top: number; floor: number; width: number; wide: boolean; tuck: number }
function roomIn(host: HTMLElement): Room {
  const width = window.innerWidth, tall = window.innerHeight, hand = host.querySelector<HTMLElement>('[data-hand]')
  const area = hand?.getBoundingClientRect(), rows = [...(hand?.querySelectorAll<HTMLElement>('.hand__card:not(.is-dragged)') ?? [])]
  // From the place the hand and each card in it have, because on the screen they may still be moving
  const w = rows[0]?.offsetWidth ?? 0, high = w * 1.4, foot = (hand ? hand.parentElement!.getBoundingClientRect().top + hand.offsetTop + hand.offsetHeight : tall) - 8, of = (c: HTMLElement, name: string) => parseFloat(c.style.getPropertyValue(name)) || 0
  const cards = rows.map((c) => { const a = (of(c, '--a') * Math.PI) / 180, middle = foot + of(c, '--y') - high / 2, up = (high / 2) * Math.cos(a), lean = Math.sin(a) * w; return { top: middle - up - Math.abs(lean) / 2, sign: middle - up + high * 0.55 + Math.max(0, -lean * 0.4) } })
  const safe = (parseFloat(getComputedStyle(host).paddingBottom) || 0) / 2
  // Your hand goes down until the numbers and the small signs show, and that's all you need to choose
  const tuck = !cards.length ? 0 : Math.max(0, tall - safe - Math.max(...cards.map((c) => c.sign)))
  return { x: area?.width ? area.left + area.width / 2 : width / 2, top: 14, floor: cards.length ? Math.min(...cards.map((c) => c.top)) + tuck : tall - 16, width, wide: width >= 900 && tall >= 560, tuck }
}
interface Box { x: number; y: number; w: number; h: number; r: number }
interface Rest { shapes: Point[][]; names: Point[]; slip: number[]; sign: number; card: Box; cancel: number }
const CANCEL = 44, CUT = 6
// The circle on the card becomes two, each cut down the middle and slipped, as on the back of our cards · four halves, all the same
function restIn({ x, top, floor, width, wide }: Room): Rest {
  const gap = 16, r = Math.min((width - 32 - gap - 2 * CUT) / 4, wide ? 104 : 88, (floor - top - CANCEL - 38) / 2.24), s = r * 0.12, y = floor - CANCEL - 16 - r - s, far = r + CUT / 2 + gap / 2
  const flat = [-far - CUT / 2, -far + CUT / 2, far - CUT / 2, far + CUT / 2], w = r * 2.7
  return { shapes: flat.map((f, i) => half(x + f, y, r, i % 2 ? 1 : -1)), names: flat.map((f, i): Point => [x + f + (i % 2 ? 1 : -1) * r * 0.45, y]), slip: [-s, s, -s, s], sign: r * 0.6, cancel: floor - CANCEL - 6, card: { x: x - w / 2, y: y - r - s - 18, w, h: w * 1.4, r: w * 0.09 } }
}

// Where the big sign on the table stands, and what it stands in
export interface Sign { x: number; y: number; w: number; place: HTMLElement }
export interface OpenCard {
  // The colour, or null when you change your mind
  picked: Promise<Colour | null>
  // Closes again, on the way to the pile or to your hand · it lies there until it's removed. The colour you picked goes on into the big sign on the table
  fold: (to: Spot | undefined, sign?: Sign) => Promise<void>
  // Your hand or the window has changed while it's open
  refit: () => void
  // Closes without a colour, as Cancel does · for when your turn is over
  cancel: () => void
  remove: () => void
}

// The numbers · how far the card has grown, how far each colour is, and how far the halves have slipped
const DONE = 560
const opening = (t: number) => [flow(part(t, 0, 360)), ...COLOURS.map((_, i) => flow(part(t, 50 + [0, 22, 48, 70][i], 350))), smooth(part(t, 400, 160))]
const SHUT = [[60, 330], [50, 250], [30, 250], [15, 250], [0, 250], [0, 90]]

export function openCard(host: HTMLElement, card: Card, from: Spot): OpenCard {
  const still = reducedMotion(), calm = still || !prefs.settings.effects, px = (v: number) => `${v.toFixed(1)}px`
  let room = roomIn(host), rest = restIn(room)
  const pieces = cardPieces(card), same = card.kind === 'wild' ? round : even, starts = pieces.map((p) => same(p.outline)), at = (shapes: Point[][]) => shapes.map(same)
  let ends = at(rest.shapes)
  const layer = el(`
    <div class="overlay open" role="dialog" aria-modal="true" aria-label="Pick a colour">
      <svg class="open__art" aria-hidden="true"><path data-ground class="open__ground"/><g data-mark>${cardMark(card)}</g>${COLOURS.map((c) => `<path data-fill="${c}"/><g data-sign>${signPaths(c)}</g>`).join('')}</svg>
      ${COLOURS.map((c, i) => `<button class="open__pick" data-value="${c}" aria-label="${COLOUR_NAME[c]}" aria-keyshortcuts="${i + 1}"><span class="open__name">${COLOUR_NAME[c].split(' ').map((word) => `<span>${word}</span>`).join('')}</span></button>`).join('')}
      <button class="btn btn--ghost open__cancel" data-value="">Cancel</button>
    </div>`)
  const words = [...layer.querySelectorAll<HTMLElement>('.open__pick')], art = layer.querySelector<SVGSVGElement>('.open__art')!, no = layer.querySelector<HTMLElement>('.open__cancel')!
  const place = () => {
    const w = window.innerWidth, h = window.innerHeight
    art.setAttribute('width', String(w)); art.setAttribute('height', String(h)); art.setAttribute('viewBox', `0 0 ${w} ${h}`)
    words.forEach((word, i) => {
      // You press exactly the shape you see
      const shape = rest.shapes[i].map(([x, y]): Point => [x, y + rest.slip[i]]), xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]), l = Math.min(...xs), t = Math.min(...ys), [nx, ny] = rest.names[i]
      word.style.left = px(l); word.style.top = px(t); word.style.width = px(Math.max(...xs) - l); word.style.height = px(Math.max(...ys) - t)
      word.style.clipPath = `polygon(${shape.map(([a, b]) => `${px(a - l)} ${px(b - t)}`).join(', ')})`
      const name = word.firstElementChild as HTMLElement
      name.style.left = px(nx - l); name.style.top = px(ny + rest.slip[i] + 21 - t)
    })
    no.style.left = px(room.x); no.style.top = px(rest.cancel)
    host.style.setProperty('--tuck', px(room.tuck))
  }
  place()
  host.append(layer)
  // Your hand lies over the card and in the light, and makes room for it. While it closes the hand comes up again, still in front
  const settle = () => host.classList.remove('is-choosing', 'is-closing')
  settle()
  host.classList.add('is-choosing')
  const find = <T extends Element = SVGGElement>(name: string) => [...layer.querySelectorAll<T>(`[data-${name}]`)]
  const [ground] = find<SVGPathElement>('ground'), [mark] = find('mark'), fills = find<SVGPathElement>('fill'), signs = find('sign'), tones = signs.map((s) => [...s.querySelectorAll('[data-tone]')])

  // base is where the card would be if it were shut
  const draw = (base: Spot, v: number[]) => {
    const [grow, ...go] = v, slip = go.pop()!, b = rest.card, w = mix(base.w, b.w, grow), h = mix(base.w * 1.4, b.h, grow), cx = mix(base.x, b.x + b.w / 2, grow), cy = mix(base.y, b.y + b.h / 2, grow), a = base.a * (1 - grow), r = mix(base.w * 0.08, b.r, grow)
    const on = ([x, y]: Point): Point => { const [p, q] = spin([x, y], a); return [cx + p, cy + q] }
    ground.setAttribute('d', pathOf(box(-w / 2, -h / 2, w, h, [r, r, r, r]).map(on))); ground.setAttribute('fill', card.kind === 'holi' ? blend('#FBF6EC', NIGHT, grow * 1.6) : NIGHT)
    // The picture keeps its size on the card while the card grows round it
    const k = Math.min(w / 100, h / 140), seen = ([x, y]: Point) => on([(x - 50) * k, (y - 70) * k])
    mark.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${a.toFixed(2)}) scale(${k.toFixed(4)}) translate(-50 -70)`); mark.setAttribute('opacity', (1 - clamp(go[0] * 2.4)).toFixed(2))
    COLOURS.forEach((c, i) => {
      const p = go[i], t = TINT[c], off = rest.slip[i] * slip, own = pieces[i].sign
      const put = (s: Point, e: Point): Point => { const q = seen(s); return [mix(q[0], e[0], p), mix(q[1], e[1], p) + off] }
      fills[i].setAttribute('d', pathOf(p < 1 ? starts[i].map((s, n) => put(s, ends[i][n])) : rest.shapes[i].map(([x, y]): Point => [x, y + off]))); fills[i].setAttribute('fill', blend(pieces[i].fill, ON_DARK[c], p))
      // A sign is on the wild already · on the others it comes with its colour
      const [sx, sy] = put(own ? [own[0] + own[2] / 2, own[1] + (own[2] * 30) / 76] : heart(starts[i]), [rest.names[i][0], rest.names[i][1] - 16]), size = mix(own ? own[2] * k : 0, rest.sign, own ? p : smooth((p - 0.3) / 0.7))
      signs[i].setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${(a * (1 - p)).toFixed(1)}) scale(${(Math.max(0.1, size) / 76).toFixed(4)}) translate(-38 -30)`)
      for (const e of tones[i]) { const strong = (e.getAttribute('data-tone') === 'f') !== (c === 'teal'); e.setAttribute('fill', blend(strong ? t.paper : t.low, strong ? t.ink : SOFT[c], own ? p * 1.5 : 1)) }
    })
    return Math.min(...go)
  }

  const born = performance.now()
  let now: number[] = opening(0), base = from, folding: { since: number; v: number[]; base: Spot; to: Spot; done: () => void } | null = null, gone = false
  const frame = () => {
    if (gone || !layer.isConnected) return
    const age = performance.now() - born
    if (folding) {
      const f = folding, t = performance.now() - f.since, p = smooth(part(t, 0, 240))
      base = { x: mix(f.base.x, f.to.x, p), y: mix(f.base.y, f.to.y, p), w: mix(f.base.w, f.to.w, p), a: mix(f.base.a, f.to.a, p) }
      now = f.v.map((v, i) => v * (1 - smooth(part(t, SHUT[i][0], SHUT[i][1]))))
    } else now = opening(still ? 1e4 : age)
    const open = draw(base, now)
    for (const word of words) word.style.setProperty('--seen', folding ? '0' : part(open, 0.9, 0.1).toFixed(2))
    if (folding && performance.now() - folding.since >= HOME) return folding.done()
    // Open · everything stands still until a colour is picked
    if (!folding && (still || age > DONE)) return
    requestAnimationFrame(frame)
  }
  frame()

  let chosen = -1, give: (value: string | null) => void = () => {}
  const picked = new Promise<Colour | null>((resolve) => {
    const finish = (give = (value: string | null) => {
      give = () => {}
      window.removeEventListener('keydown', keys, true)
      layer.removeEventListener('click', click)
      chosen = COLOURS.indexOf(value as Colour)
      resolve(value ? (value as Colour) : null)
    })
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
      host.classList.add('is-closing')
      if (still || !to || !layer.isConnected) { settle(); return Promise.resolve() }
      if (chosen >= 0 && sign && !calm) { const [x, y] = rest.names[chosen]; carry(COLOURS[chosen], [x, y + rest.slip[chosen] - 16], rest.sign, sign) }
      return new Promise((done) => {
        const idle = !folding && performance.now() - born > DONE
        folding = { since: performance.now(), v: now, base, to, done: () => { settle(); done() } }
        if (idle) frame()
      })
    },
    refit: () => {
      if (folding || gone) return
      room = roomIn(host); rest = restIn(room); ends = at(rest.shapes)
      place(); draw(base, now)
    },
    cancel: () => give(null),
    // Whoever still waits for an answer or for the end of the way back gets it, or the table would never take a tap again
    remove: () => { gone = true; settle(); layer.remove(); give(null); folding?.done() },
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
