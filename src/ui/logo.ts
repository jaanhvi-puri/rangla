// The name and the marks · the name counts up from a thin moon to a full sun

const CREAM = 'currentColor'
const n = (v: number) => String(Math.round(v * 100) / 100)

// A moon at any moment from 0 to 9, without its dark side
const lit = (v: number, cx: number, cy: number, r: number, fill: string) => {
  const k = v / 9, q = Math.abs(1 - 2 * k) * r
  return v === 9 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>` : `<path d="M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${n(q)} ${r} 0 0 ${k < 0.5 ? 0 : 1} ${cx} ${cy - r}Z" fill="${fill}"/>`
}
export function wordmark(ink = CREAM, mono = false): string {
  const st = `fill="none" stroke="${ink}" stroke-width="13"`
  // The light in it follows the theme, so it's a class (cards.css)
  const col = mono ? [ink, ink, ink] : ['#9296EC" class="word-moon', '#EC5C8D" class="word-half', '#F4A51C" class="word-sun']
  const bowl = (x: number, v: number, c: string) => `<circle cx="${x}" cy="70" r="24" ${st}/><path d="M${x + 24} 40V100" ${st}/>${lit(v, x, 70, 12, c)}`
  return `<svg class="wordmark" viewBox="0 10 356 124" role="img" aria-label="rangla"><path d="M10 40V100M10 72C10 55 18 46 36 46" ${st}/>${bowl(74, 3, col[0])}<path d="M128 40V100M128 70A20 23.500 0 0 1 168 70V100" ${st}/><circle cx="217" cy="70" r="24" ${st}/><path d="M241 40V104C241 120 231 127 217 127C207 127 200 124 195 118" ${st}/>${lit(5, 217, 70, 12, col[1])}<path d="M273 14V100" ${st}/>${bowl(321, 9, col[2])}</svg>`
}

// ─── The mark ─── the app icon is a card of the game, with an r where the number stands and the sun coming up. In a box of 100
const ray = (a: number, r0: number, r1: number, w: number, cx: number, cy: number) => {
  const p = (q: number, r: number) => `${n(cx + r * Math.sin((q * Math.PI) / 180))} ${n(cy - r * Math.cos((q * Math.PI) / 180))}`
  return `M${p(a - w, r0)}L${p(a, r1)}L${p(a + w, r0)}Z`
}
const sun = (cx: number, cy: number, r: number, count = 12) => `<circle cx="${cx}" cy="${cy}" r="${r}"/><path d="${Array.from({ length: count }, (_, i) => ray((i * 360) / count, r * 1.16, r * 1.72, 10, cx, cy)).join('')}"/>`
const svg = (inner: string) => `<svg class="mark" viewBox="0 0 100 100" role="img" aria-label="Rangla">${inner}</svg>`
// The r is cut like the numbers
const letter = (ink: string) => `<path d="M12 52V13H23V52Z" fill="${ink}"/><path d="M26.500 25.500C28 17 33.500 12.500 43 13V24C33 24 27.500 28.500 26.500 37Z" fill="${ink}"/>`

// In its own colours, and in one colour
export const iconPicture = (): string => `${letter('#5B2C00')}<g fill="#E98E05">${sun(62, 66, 19)}</g><path d="M-60 74H160V160H-60Z" fill="#F8C35E"/><path d="M42 82h40M50 90h24" stroke="#FFE3A8" stroke-width="3.600" stroke-linecap="round"/>`
export const iconSVG = (): string => svg(`<rect width="100" height="100" fill="#FFE3A8"/><g transform="translate(12 13) scale(.8)">${iconPicture()}</g>`)
export const iconMono = (ink: string): string => svg(`${letter(ink)}<svg width="100" height="74" viewBox="0 0 100 74"><g fill="${ink}">${sun(62, 66, 19)}</g></svg><path d="M30 80h64M42 89h40" stroke="${ink}" stroke-width="4.400" stroke-linecap="round"/>`)
