import { COLOURS, type Card, type Colour } from '../engine/cards'

// What is drawn on the cards · the number moves the picture. The sun climbs from 0 to 9, the lotus opens,
// the hills pile up and the moon fills. The ground of a card is a light tint, and only the picture has the strong colour.
// Everything is SVG text on a card of 100 by 140, so a card never waits for a font or a file.

interface Tint { paper: string; low: string; fill: string; mid: string; ink: string }
export const TINT: Record<Colour, Tint> = {
  marigold: { paper: '#FFE3A8', low: '#F8C35E', fill: '#E98E05', mid: '#F6B13C', ink: '#5B2C00' },
  rani: { paper: '#FFCBDB', low: '#F49DB9', fill: '#D6336C', mid: '#EB7099', ink: '#66082F' },
  teal: { paper: '#B5E8DF', low: '#78C7BA', fill: '#0F7F74', mid: '#3FA699', ink: '#04403A' },
  indigo: { paper: '#D3D5FF', low: '#A9ACEF', fill: '#5559C0', mid: '#868AE0', ink: '#22246B' },
}
const NIGHT = '#17152B'
const CREAM = '#FBF6EC'
// The four colours where they lie on dark
export const ON_DARK: Record<Colour, string> = { marigold: '#F4A51C', rani: '#EC5C8D', teal: '#2BB5A5', indigo: '#9296EC' }

const n = (v: number) => String(Math.round(v * 100) / 100)
const xy = (a: number, r: number, cx: number, cy: number) => `${n(cx + r * Math.sin((a * Math.PI) / 180))} ${n(cy - r * Math.cos((a * Math.PI) / 180))}`

// ─── The four things, at any moment from 0 to 9 ─────────────────
const HORIZON = 110

function sun(v: number, cx = 65, s = 1, cy = 126 - v * 5.6, c = TINT.marigold): string {
  let rays = ''
  for (let i = 0; i < v; i++) { const a = (i * 360) / v; rays += `M${xy(a - 10, 23 * s, cx, cy)}L${xy(a, 34 * s, cx, cy)}L${xy(a + 10, 23 * s, cx, cy)}Z` }
  return `${rays ? `<path d="${rays}" fill="${c.fill}"/>` : ''}<circle cx="${cx}" cy="${n(cy)}" r="${n(20 * s)}" fill="${c.fill}"/>`
}
const PETAL = 'M0 0C-13 -15 -11 -36 0 -50C11 -36 13 -15 0 0Z'
function lotus(v: number, cx = 60, y = 108, s = 1, c = TINT.rani): string {
  if (!v) return `<path d="M0 2C-9 -5 -9 -13 0 -22C9 -13 9 -5 0 2Z" transform="translate(${cx} ${y}) scale(${s})" fill="${c.fill}"/>`
  const step = v === 1 ? 0 : Math.min(26, 156 / (v - 1))
  const all = Array.from({ length: v }, (_, i) => (i - (v - 1) / 2) * step).sort((a, b) => Math.abs(b) - Math.abs(a))
  return all.map((a, i) => `<path d="${PETAL}" transform="translate(${cx} ${y}) rotate(${n(a)}) scale(${n(s * (0.82 + 0.18 * Math.cos((a * Math.PI) / 180)))})" fill="${(all.length - i) % 2 ? c.fill : c.mid}" stroke="${c.paper}" stroke-width="1.8"/>`).join('')
}
// x of the top, height, half width at the foot, how far back
const PEAKS: [number, number, number, number][] = [[64, 40, 36, 1], [34, 26, 25, 2], [90, 54, 34, 0], [80, 22, 22, 3], [50, 48, 34, 0], [18, 34, 24, 1], [58, 15, 17, 4], [70, 70, 32, -1], [100, 32, 22, 2]]
const HILLS = ['#8CCFC4', '#62B9AC', '#3FA699', '#23897D', '#0F7F74', '#0A6158']
const hills = (v: number, foot = HORIZON + 2): string =>
  PEAKS.slice(0, v).sort((a, b) => a[3] - b[3]).map(([x, h, w, z]) => `<path d="M${x - w} ${foot}L${x} ${foot - h}L${x + w} ${foot}Z" fill="${HILLS[z + 1]}"/><path d="M${x} ${foot - h}L${x + w} ${foot}H${n(x + w * 0.25)}Z" fill="#042F2A" opacity=".2"/>`).join('')
function moon(v: number, cx = 65, cy = 74, r = 28, lit = TINT.indigo.fill, dark = '#B9BBF4'): string {
  const k = v / 9, q = Math.abs(1 - 2 * k) * r
  const face = v === 9 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${lit}"/>` : v ? `<path d="M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${n(q)} ${r} 0 0 ${k < 0.5 ? 0 : 1} ${cx} ${cy - r}Z" fill="${lit}"/>` : ''
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${dark}"/>${face}`
}
// The ground each of them stands on
const LAND: Record<Colour, string> = { marigold: `M0 ${HORIZON}H100V140H0Z`, rani: 'M0 107H100V140H0Z', teal: `M0 ${HORIZON + 1}H100V140H0Z`, indigo: 'M0 119C26 109 60 126 100 115V140H0Z' }
const land = (c: Colour) => `<path d="${LAND[c]}" fill="${TINT[c].low}"/>`
const glint = (c: Colour, v: number) =>
  c === 'marigold' && v ? `<path d="M51 118h28M55 125h20M59 132h12" stroke="${TINT.marigold.paper}" stroke-width="2.600" stroke-linecap="round"/>` : c === 'rani' ? `<path d="M33 116h54M45 124h30M53 132h14" stroke="${TINT.rani.paper}" stroke-width="2.600" stroke-linecap="round"/>` : ''
const thing = (c: Colour, v: number) => (c === 'marigold' ? sun(v) + land(c) + glint(c, v) : c === 'rani' ? land(c) + glint(c, v) + lotus(v) : c === 'teal' ? hills(v) + land(c) : moon(v) + land(c))

// ─── Numbers ─── drawn as strokes and cut down the middle. A bowl's corners are never rounder than half its height, or its line runs back over itself and leaves a bump
interface Hand { w: number; h: number; s: number; r: number }
function digitPath(v: number, { w, h, s, r }: Hand): string {
  const l = s / 2, t = s / 2, R = w - s / 2, B = h - s / 2, m = h * 0.47
  const c = Math.min(r, (R - l) / 2)
  const a = (x: number, y: number, k = 1, q = c) => `A${n(q)} ${n(q)} 0 0 ${k} ${n(x)} ${n(y)}`
  const loop = (y0: number, y1: number) => { const q = Math.min(c, (y1 - y0) / 2); const b = (x: number, y: number) => `A${n(q)} ${n(q)} 0 0 1 ${n(x)} ${n(y)}`; return `M${n(l + q)} ${n(y0)}H${n(R - q)}${b(R, y0 + q)}V${n(y1 - q)}${b(R - q, y1)}H${n(l + q)}${b(l, y1 - q)}V${n(y0 + q)}${b(l + q, y0)}Z` }
  // Half the height of the upper and the lower bowl, no more than a corner of the 0
  const u = Math.min(c, (m - t) / 2), f = h * 0.43, d = Math.min(c, (B - m) / 2), e = Math.min(c, (B - f) / 2)
  switch (v) {
    case 0: return loop(t, B)
    case 1: { const x = w * 0.62; return `M${n(x - w * 0.44)} ${n(t)}H${n(x)}V${n(h)}` }
    case 2: return `M${n(l)} ${n(t + c + h * 0.06)}V${n(t + c)}${a(l + c, t)}H${n(R - c)}${a(R, t + c)}C${n(R)} ${n(h * 0.58)} ${n(l)} ${n(h * 0.56)} ${n(l)} ${n(h * 0.8)}V${n(B)}H${n(w)}`
    // The middle bar starts at the cut, so nothing is left lying in front of it
    case 3: return `M${n(l)} ${n(t + u + h * 0.04)}V${n(t + u)}${a(l + u, t, 1, u)}H${n(R - u)}${a(R, t + u, 1, u)}V${n(m - u)}${a(R - u, m, 1, u)}H${n(w / 2)}M${n(R - d)} ${n(m)}${a(R, m + d, 1, d)}V${n(B - d)}${a(R - d, B, 1, d)}H${n(l + d)}${a(l, B - d, 1, d)}V${n(B - d - h * 0.04)}`
    case 4: return `M${n(w * 0.5)} 0L${n(l + 0.4)} ${n(h * 0.69)}H${n(w)}M${n(w * 0.72)} ${n(h * 0.4)}V${n(h)}`
    case 5: return `M${n(w * 0.96)} ${n(t)}H${n(l)}V${n(f)}H${n(R - e)}${a(R, f + e, 1, e)}V${n(B - e)}${a(R - e, B, 1, e)}H${n(l + e)}${a(l, B - e, 1, e)}V${n(B - e - h * 0.04)}`
    case 6: return `M${n(R)} ${n(t + c + h * 0.04)}V${n(t + c)}${a(R - c, t, 0)}H${n(l + c)}${a(l, t + c, 0)}V${n(B - d)}${a(l + d, B, 0, d)}H${n(R - d)}${a(R, B - d, 0, d)}V${n(m + d)}${a(R - d, m, 0, d)}H${n(l)}`
    case 7: return `M0 ${n(t)}H${n(R)}C${n(R)} ${n(h * 0.42)} ${n(w * 0.36)} ${n(h * 0.55)} ${n(w * 0.36)} ${n(h)}`
    case 8: return loop(t, m) + loop(m, B)
    default: return `M${n(l)} ${n(B - c - h * 0.04)}V${n(B - c)}${a(l + c, B, 0)}H${n(R - c)}${a(R, B - c, 0)}V${n(t + d)}${a(R - d, t, 0, d)}H${n(l + d)}${a(l, t + d, 0, d)}V${n(h - m - d)}${a(l + d, h - m, 0, d)}H${n(R)}`
  }
}
const BIG: Hand = { w: 27, h: 37, s: 8.4, r: 11.5 }
function digit(v: number, x: number, y: number, ink: string, paper: string, d = BIG): string {
  return `<g transform="translate(${n(x)} ${n(y)})"><path d="${digitPath(v, d)}" fill="none" stroke="${ink}" stroke-width="${d.s}" stroke-linejoin="round"/>${v === 1 || v === 4 ? '' : `<path d="M${n(d.w / 2)} -1V${n(v === 7 ? d.s + 1 : d.h + 1)}" stroke="${paper}" stroke-width="2"/>`}</g>`
}
const plus = (v: number, ink: string, paper: string) =>
  `<path d="M7 28H20M13.500 21.500V34.500" fill="none" stroke="${ink}" stroke-width="6"/>${digit(v, 22, 9, ink, paper, { w: 23, h: 34, s: 7.4, r: 10 })}`

// ─── Signs ─── each about 27 wide and 36 high, where a number would stand
// Skip · the skip button of a music player
const next = (ink: string) => `<path d="M8 13V41L23.500 27ZM21.500 13V41L37 27Z" fill="${ink}"/><path d="M36 13h6.500v28H36z" fill="${ink}"/>`

// Reverse · three quarters of a circle, and an arrow that sits square on its end
const turn = (ink: string) => `<path d="M16.09 17.08A12.3 12.3 0 1 1 13.57 33.02" fill="none" stroke="${ink}" stroke-width="6.600"/><path d="M12.20 9.01L22.04 23.60L5.52 24.13Z" fill="${ink}"/>`

// The colour once more as a small sign · the same drawing as the picture on the card, with its second tone and its gaps, only smaller.
// Each lies in a box of 76 by 60. f is the strong colour, m the second one
const RAYS = Array.from({ length: 8 }, (_, i) => `M${xy(i * 45 - 11, 20.500, 38, 30)}L${xy(i * 45, 30, 38, 30)}L${xy(i * 45 + 11, 20.500, 38, 30)}Z`).join('')
const LOTUS_L = 'M-31.200 -25.600L-38.200 -25.700C-36 -15 -27 -3 -5.700 .2C-17 -6 -23.500 -15 -24.700 -24.300ZM-10.300 -34.500C-14 -38.500 -18.500 -41.500 -23 -43.200C-26 -27 -19 -9 -5.100 -2.500C-11 -11 -13 -23 -10.300 -34.500ZM0 0C-12.300 -13 -11.500 -34 0 -50C11.500 -34 12.300 -13 0 0Z'
const LOTUS_R = 'M31.200 -25.600L38.200 -25.700C36 -15 27 -3 5.700 .2C17 -6 23.500 -15 24.700 -24.300ZM10.300 -34.500C14 -38.500 18.500 -41.500 23 -43.200C26 -27 19 -9 5.100 -2.500C11 -11 13 -23 10.300 -34.500Z'
type Tone = (part: 'f' | 'm') => string
const SIGN: Record<Colour, (t: Tone) => string> = {
  marigold: (t) => `<path d="${RAYS}M38 12.500A17.500 17.500 0 1 0 38 47.500A17.500 17.500 0 1 0 38 12.500Z" ${t('f')}/>`,
  rani: (t) => `<g transform="translate(38 55)"><path d="${LOTUS_L}" ${t('f')}/><path d="${LOTUS_R}" ${t('m')}/></g>`,
  teal: (t) => `<path d="M31.500 28.500L47 4L55 54H50.500Z" ${t('m')}/><path d="M50.500 54L47 4L76 54Z" ${t('f')}/><path d="M0 54L25 23L29.500 54Z" ${t('m')}/><path d="M29.500 54L25 23L47 54Z" ${t('f')}/>`,
  indigo: (t) => `<path d="M38 3A27 27 0 0 0 38 57A10 27 0 0 0 38 3Z" ${t('m')}/><path d="M38 3A27 27 0 0 1 38 57A10 27 0 0 0 38 3Z" ${t('f')}/>`,
}
// w is the width it takes on the card
const small = (c: Colour, x: number, y: number, f: string, m: string, w = 21) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(w / 76)})">${SIGN[c]((p) => `fill="${p === 'f' ? f : m}"`)}</g>`

// The same small sign on its own, for text and buttons · both tones come from the colour of the text
export const signSVG = (c: Colour): string => `<svg class="shape" viewBox="0 0 76 60" fill="currentColor" aria-hidden="true">${SIGN[c]((p) => ((p === 'm') !== (c === 'teal') ? 'opacity=".68"' : ''))}</svg>`

// ─── The cards only Rangla has ─── all four colours, and one bold shape on each card
const all = (draw: (c: Colour, i: number) => string): string => COLOURS.map(draw).join('')
// The sign once more, with its two tones marked, so they can change while it moves (open-card.ts)
export const signPaths = (c: Colour): string => SIGN[c]((p) => `data-tone="${p}"`)

// Holi · the colours are thrown round in a circle, on a light card
const holi = (): string => all((c, i) => `<path d="M0 -4C-1 -12 6 -17 13 -13C18 -10 18.500 -3 14 1.500C14.500 -5 8 -9 0 -4Z" transform="translate(50 70) rotate(${i * 90 - 45}) scale(2.4)" fill="${TINT[c].fill}"/>`)

// Wild · the circle from the back of the cards. Turned over it has every colour in it, each with its own sign, and you say which one counts
const slices = (): string => all((c, i) => {
  const r = 42, from = -r + (i * r) / 2 + (i ? 1.3 : 0), to = -r + ((i + 1) * r) / 2 - (i < 3 ? 1.3 : 0), x = i % 2 ? 55 : 45
  const a = Math.sqrt(r * r - from * from), b = Math.sqrt(r * r - to * to), round = (x: number, y: number) => `A${r} ${r} 0 0 1 ${n(x)} ${n(y)}`
  return `<path d="M${n(x - a)} ${n(70 + from)}H${n(x + a)}${round(x + b, 70 + to)}H${n(x - b)}${round(x - a, 70 + from)}Z" fill="${ON_DARK[c]}"/>`
})
// Where the signs lie in it · each stays inside its own slice
const IN_SLICE: Record<Colour, [x: number, y: number, w: number]> = { marigold: [36, 29.8, 22], rani: [62, 51.3, 22], teal: [21, 72.6, 23], indigo: [55, 93.4, 20] }
const wild = (): string => slices() + all((c) => { const [x, y, w] = IN_SLICE[c]; return small(c, x, y, c === 'teal' ? TINT[c].low : TINT[c].paper, c === 'teal' ? TINT[c].paper : TINT[c].low, w) })

// +4 · one calm landscape under a night sky, and never four coloured cards on a heap
// Every colour is one long wave, with the sun behind them. The dark line between two of them is the cut of the wild, so nobody needs the colours to see four
const waves = (): string => {
  const wave = (d: string, c: Colour) => `<path d="M-4 144V${d}V144Z" fill="${ON_DARK[c]}" stroke="${NIGHT}" stroke-width="2.600"/>`
  return `<circle cx="67" cy="81" r="19" fill="${ON_DARK.marigold}"/>` + wave('98C20 78 44 79 62 91S90 100 104 93', 'rani') + wave('111C18 107 36 97 56 103S86 117 104 107', 'teal') + wave('126C24 117 52 120 72 125S94 127 104 124', 'indigo')
}
// What stands on such a card beside its colours
export const cardMark = (card: Card): string => (card.kind === 'wild4' ? plus(4, CREAM, NIGHT) : '')
// The four colours of such a card as outlines, for when it opens (open-card.ts) · in the order of COLOURS, and exactly where they are drawn
export interface Piece { outline: [number, number][]; fill: string; sign?: [x: number, y: number, w: number] }
const curve = (p: number[][], n = 14): [number, number][] => Array.from({ length: n }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]) as [number, number] })
export function cardPieces(card: Card): Piece[] {
  if (card.kind === 'holi') {
    const petal = [...curve([[0, -4], [-1, -12], [6, -17], [13, -13]]), ...curve([[13, -13], [18, -10], [18.5, -3], [14, 1.5]]), ...curve([[14, 1.5], [14.5, -5], [8, -9], [0, -4]])]
    return COLOURS.map((c, i) => { const a = ((i * 90 - 45) * Math.PI) / 180; return { fill: TINT[c].fill, outline: petal.map(([x, y]): [number, number] => [50 + 2.4 * (x * Math.cos(a) - y * Math.sin(a)), 70 + 2.4 * (x * Math.sin(a) + y * Math.cos(a))]) } })
  }
  if (card.kind === 'wild4') {
    const top = (list: number[][][]) => list.flatMap((p) => curve(p)).filter(([x]) => x >= 0 && x <= 100)
    const tops = [
      top([[[-4, 98], [20, 78], [44, 79], [62, 91]], [[62, 91], [80, 103], [90, 100], [104, 93]]]),
      top([[[-4, 111], [18, 107], [36, 97], [56, 103]], [[56, 103], [76, 109], [86, 117], [104, 107]]]),
      top([[[-4, 126], [24, 117], [52, 120], [72, 125]], [[72, 125], [92, 130], [94, 127], [104, 124]]]),
    ]
    const foot: [number, number][] = [[100, 128], [98, 134], [94, 138], [88, 140], [12, 140], [6, 138], [2, 134], [0, 128]]
    const disc = Array.from({ length: 40 }, (_, i): [number, number] => [67 + 19 * Math.cos((i * Math.PI) / 20), 81 + 19 * Math.sin((i * Math.PI) / 20)])
    return [disc, [...tops[0], ...[...tops[1]].reverse()], [...tops[1], ...[...tops[2]].reverse()], [...tops[2], ...foot]].map((outline, i) => ({ outline, fill: ON_DARK[COLOURS[i]] }))
  }
  return COLOURS.map((c, i) => {
    const r = 42, from = -r + (i * r) / 2 + (i ? 1.3 : 0), to = -r + ((i + 1) * r) / 2 - (i < 3 ? 1.3 : 0)
    const rows = Array.from({ length: 25 }, (_, k) => { const y = from + ((to - from) * k) / 24; return [Math.sqrt(Math.max(0, r * r - y * y)), 70 + y] })
    return { fill: ON_DARK[c], sign: IN_SLICE[c], outline: [...rows.map(([x, y]): [number, number] => [50 + x, y]), ...[...rows].reverse().map(([x, y]): [number, number] => [50 - x, y])] }
  })
}
// ─── A whole card ───────────────────────────────────────────────
const LEFT = 8, TOP = 9
function draw(card: Card): string {
  if (card.kind === 'holi') return holi()
  if (card.kind === 'wild') return wild()
  if (card.kind === 'wild4') return waves() + plus(4, CREAM, NIGHT)
  const c = card.colour!, t = TINT[c]
  const tag = small(c, 8.500, 51.500, t.fill, t.mid)
  if (card.kind === 'number') return thing(c, card.value!) + digit(card.value!, LEFT, TOP, t.ink, t.paper) + tag
  // Skip · the picture says it once more, bigger
  if (card.kind === 'skip') return `${land(c)}<path d="M34 62V104L58 83ZM55 62V104L79 83Z" fill="${t.fill}"/><path d="M79 62h9v42h-9z" fill="${t.fill}"/>${next(t.ink)}${tag}`
  // Reverse · the picture and its mirror image
  if (card.kind === 'reverse') {
    const half = c === 'marigold' ? sun(8, 63, 0.94, 82) : c === 'rani' ? lotus(7, 60, 94, 0.96) : c === 'teal' ? hills(5, 94) : moon(9, 63, 82, 26)
    return `<path d="M0 94H100V140H0Z" fill="${t.low}"/><svg width="100" height="94" viewBox="0 0 100 94">${half}</svg><g transform="translate(0 188) scale(1 -1)" opacity=".5"><svg width="100" height="94" viewBox="0 0 100 94">${half}</svg></g>${turn(t.ink)}${tag}`
  }
  const two = c === 'marigold' ? sun(8, 40, 0.6, 92) + sun(8, 77, 0.6, 66) : c === 'rani' ? '' : c === 'teal' ? `<path d="M2 111L36 68L70 111Z" fill="${HILLS[2]}"/><path d="M36 68L70 111H45Z" fill="#042F2A" opacity=".2"/><path d="M44 111L77 52L110 111Z" fill="${HILLS[4]}"/><path d="M77 52L110 111H86Z" fill="#042F2A" opacity=".2"/>` : moon(4, 38, 95, 17) + moon(9, 74, 66, 18)
  return two + land(c) + (c === 'rani' ? glint(c, 1) + lotus(5, 36, 121, 0.62) + lotus(5, 74, 102, 0.66) : '') + plus(2, t.ink, t.paper) + tag
}
// ─── The back ─── as little as possible, and the same either way up, so it never says anything about the card
// One circle, a sun or a moon, nobody knows yet · cut like the numbers
const BACK = '<path d="M48.500 43A22 22 0 0 0 48.500 87ZM51.500 53A22 22 0 0 1 51.500 97Z" fill="#8C90D8"/>'

const CACHE = new Map<string, string>()
const keep = (key: string, make: () => string) => { let svg = CACHE.get(key); if (!svg) CACHE.set(key, (svg = `<svg class="card__art" viewBox="0 0 100 140" aria-hidden="true">${make()}</svg>`)); return svg }
export const cardArt = (card: Card): string => keep(`${card.kind}${card.colour}${card.value}`, () => draw(card))
export const backArt = (): string => keep('back', () => BACK)

// A small moon on its own · for how full a room is
export const moonSVG = (v: number): string => `<svg class="moon" viewBox="0 0 60 60" aria-hidden="true">${moon(v, 30, 30, 29, '#9296EC" class="moon__lit', '#313C62" class="moon__dark')}</svg>`

// ─── The big pictures ─── home, behind the piles, the end of a round. In a box of 100, in pieces that move on their own.
// Class a is the main colour, b the quieter one, s the shaded side of a hill (.big in cards.css)
export interface BigPiece { cls: string; svg: string }
export const BIG_PIECES: Record<Colour, BigPiece[]> = {
  marigold: [
    { cls: 'rays', svg: `<path class="b" d="${Array.from({ length: 12 }, (_, i) => `M${xy(i * 30 - 9, 33, 50, 50)}L${xy(i * 30, 49, 50, 50)}L${xy(i * 30 + 9, 33, 50, 50)}Z`).join('')}"/>` },
    { cls: 'disc', svg: '<circle class="a" cx="50" cy="50" r="30"/>' },
  ],
  // The outer petals first, so the middle one lies on top
  rani: [-75, 75, -50, 50, -25, 25, 0].map((a, i) => ({ cls: 'petal', svg: `<path class="${i === 6 || i === 2 || i === 3 ? 'a' : 'b'} cut" d="${PETAL}" transform="translate(50 88) rotate(${a}) scale(${n(1.36 + 0.28 * Math.cos((a * Math.PI) / 180))})"/>` })),
  teal: [
    { cls: 'hill', svg: '<path class="b" d="M22 96L64 14L106 96Z"/><path class="s" d="M64 14L106 96H77Z"/>' },
    { cls: 'hill', svg: '<path class="a" d="M-6 96L32 40L70 96Z"/><path class="s" d="M32 40L70 96H43Z"/>' },
  ],
  indigo: [
    { cls: 'phase', svg: '<circle class="b" cx="50" cy="50" r="46"/>' },
    { cls: 'phase', svg: '<path class="a" transform="rotate(-22 50 50)" d="M50 4A46 46 0 0 1 50 96A16 46 0 0 0 50 4Z"/>' },
  ],
}
