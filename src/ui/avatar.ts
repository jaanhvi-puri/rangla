// Who sits at the table · four animals, drawn the way the cards are.
// An avatar is "shape-colour-face-extra", e.g. "diamond-plum-cool-headphones". The words are the ones from the first version,
// so every saved look still works, and an older app draws the same code its own way
// Older two-part codes ("circle-teal") still work and get the plain smile with nothing extra

export const AVATAR_SHAPES = ['circle', 'triangle', 'square', 'diamond'] as const
export const AVATAR_COLOURS = {
  marigold: '#F6B13C',
  rani: '#EE80A5',
  teal: '#55B5A8',
  indigo: '#9598E8',
  plum: '#C08DBA',
  sage: '#8FBA93',
  coral: '#F2A08A',
  sky: '#7DB9DC',
} as const
export const AVATAR_FACES = ['smile', 'grin', 'happy', 'wink', 'cool', 'sleepy', 'wow', 'cheeky'] as const
// Extras sit on top · the supporter pack can add more here later
export const AVATAR_EXTRAS = ['none', 'cap', 'party', 'crown', 'flower', 'bow', 'headphones', 'moustache'] as const

export type Shape = (typeof AVATAR_SHAPES)[number]
export type AvatarColour = keyof typeof AVATAR_COLOURS
export type Face = (typeof AVATAR_FACES)[number]
export type Extra = (typeof AVATAR_EXTRAS)[number]
export interface Look {
  shape: Shape
  colour: AvatarColour
  face: Face
  extra: Extra
}

const COLOUR_NAMES = Object.keys(AVATAR_COLOURS) as AvatarColour[]
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

export function parseLook(code: unknown): Look | null {
  if (typeof code !== 'string') return null
  const [shape, colour, face = 'smile', extra = 'none'] = code.split('-')
  if (!(AVATAR_SHAPES as readonly string[]).includes(shape)) return null
  if (!(COLOUR_NAMES as string[]).includes(colour)) return null
  if (!(AVATAR_FACES as readonly string[]).includes(face)) return null
  if (!(AVATAR_EXTRAS as readonly string[]).includes(extra)) return null
  return { shape, colour, face, extra } as Look
}

export function lookCode(look: Look): string {
  return `${look.shape}-${look.colour}-${look.face}-${look.extra}`
}

export function sanitizeAvatar(value: unknown): string | null {
  const look = parseLook(value)
  return look ? lookCode(look) : null
}

export function randomAvatar(): string {
  return lookCode({ shape: pick(AVATAR_SHAPES), colour: pick(COLOUR_NAMES), face: pick(AVATAR_FACES), extra: 'none' })
}

// Different avatars for every bot · a colour nobody else has where possible, any face, and now and then an extra
export function pickAvatars(count: number, taken: string[]): string[] {
  const used = new Set(taken.map((a) => parseLook(a)?.colour))
  const result: string[] = []
  for (let i = 0; i < count; i++) {
    const free = COLOUR_NAMES.filter((c) => !used.has(c))
    const colour = free.length ? pick(free) : pick(COLOUR_NAMES)
    used.add(colour)
    const extra = Math.random() < 0.3 ? pick(AVATAR_EXTRAS.filter((e) => e !== 'none')) : 'none'
    result.push(lookCode({ shape: pick(AVATAR_SHAPES), colour, face: pick(AVATAR_FACES), extra }))
  }
  return result
}

// ─── Drawing ────────────────────────────────────────────────────

const ANIMAL: Record<Shape, string> = { circle: 'Rabbit', triangle: 'Fox', square: 'Penguin', diamond: 'Hedgehog' }
export const animalName = (shape: Shape): string => ANIMAL[shape]

// Four tones of one colour, the way a card has them · the ground, the animal, what stands out on it, and the ink of its eyes.
// The first four are the cards' own colours
export const TONE: Record<AvatarColour, [ground: string, body: string, strong: string, ink: string]> = {
  marigold: ['#FFE3A8', '#F6B13C', '#D97F00', '#5B2C00'], rani: ['#FFCBDB', '#EE80A5', '#D6336C', '#66082F'], teal: ['#B5E8DF', '#55B5A8', '#0F7F74', '#04403A'], indigo: ['#D3D5FF', '#9598E8', '#5559C0', '#22246B'],
  plum: ['#EFD6EC', '#C08DBA', '#8A4F7D', '#431B3B'], sage: ['#D5E8D3', '#8FBA93', '#52805E', '#1D3A27'], coral: ['#FFD6CA', '#F2A08A', '#D2634A', '#5F1E10'], sky: ['#CBE6F6', '#7DB9DC', '#3A82AE', '#0F3A55'],
}
const n = (v: number) => String(Math.round(v * 100) / 100)

// Eyes are dots, and a mood is only what the eyes do
type Eye = 'dot' | 'big' | 'shut' | 'half' | 'low'
const eye = (x: number, y: number, k: Eye, ink: string): string => {
  if (k === 'shut') return `<path d="M${n(x - 6)} ${y + 2}Q${x} ${y - 6} ${n(x + 6)} ${y + 2}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`
  if (k === 'low') return `<path d="M${n(x - 6.5)} ${y}H${n(x + 6.5)}" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`
  if (k === 'half') return `<path d="M${n(x - 6.5)} ${y - 1}H${n(x + 6.5)}A6.500 6.500 0 0 1 ${n(x - 6.5)} ${y - 1}Z" fill="${ink}"/>`
  return `<circle cx="${x}" cy="${y}" r="${k === 'big' ? 7.4 : 5}" fill="${ink}"/>`
}
const LOOKS: Record<Face, [Eye, Eye]> = { smile: ['dot', 'dot'], grin: ['dot', 'dot'], happy: ['shut', 'shut'], wink: ['dot', 'shut'], cool: ['dot', 'dot'], sleepy: ['low', 'low'], wow: ['big', 'big'], cheeky: ['half', 'dot'] }

// What each animal is made of · back lies behind the head, front on it. The eyes stand dx from the middle at y,
// a hat sits on top at its own size, and a moustache goes under the nose
interface Animal { back: string; front: string; dx: number; y: number; top: number; hat: number; lip: number }
const HEAD = 'M17 104C20 93 22 85 22 74V50A28 28 0 0 1 78 50V74C78 85 80 93 83 104Z'

function build(w: Look, open: boolean): Animal {
  const [ground, body, strong, ink] = TONE[w.colour]
  const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`
  const dot = (x: number, y: number, r: number, c: string) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${c}"/>`
  const both = (draw: (x: (v: number) => number) => string) => draw((v) => v) + draw((v) => 100 - v)
  const head = fill(HEAD, body)
  const mouth = (y: number, r = 6) => (open ? fill(`M${50 - r} ${y}H${50 + r}A${r} ${r} 0 0 1 ${50 - r} ${y}Z`, ink) : '')
  // Rabbit · two long ears
  if (w.shape === 'circle') return {
    back: both((x) => { const t = x(0) ? 9 : -9; return `<g transform="rotate(${t} ${x(37)} 30)"><rect x="${x(37) - 8.5}" y="-7" width="17" height="46" rx="8.500" fill="${body}"/><rect x="${x(37) - 4}" y="-1" width="8" height="34" rx="4" fill="${strong}"/></g>` }) + head,
    front: `<ellipse cx="50" cy="70" rx="14" ry="10" fill="${ground}"/>` + fill('M45 63.500H55L50 69.500Z', ink) + (open ? mouth(72.5, 5) : ''),
    dx: 14, y: 50, top: 24, hat: 0.86, lip: 70,
  }
  // Fox · pointed ears, and a light face that ends in the nose
  if (w.shape === 'triangle') return {
    back: both((x) => fill(`M${x(22)} 44L${x(19)} 7L${x(48)} 24Z`, strong)) + head,
    front: both((x) => fill(`M${x(22)} 57C${x(34)} 57 ${x(44)} 62 ${x(50)} 82C${x(40)} 84 ${x(28)} 79 ${x(22)} 70Z`, ground)) + dot(50, 77, 5.2, ink) + (open ? fill('M44 85H56A6 6 0 0 1 44 85Z', ink) : ''),
    dx: 13, y: 48, top: 22, hat: 1, lip: 84,
  }
  // Penguin · a dark cap round a light face
  if (w.shape === 'square') return {
    back: fill(HEAD, strong),
    front: fill('M50 40C45 30 28 32 28 48C28 60 32 66 30 80C29 90 26 98 26 104H74C74 98 71 90 70 80C68 66 72 60 72 48C72 32 55 30 50 40Z', ground) + fill(`M41 60Q50 54 59 60L50 ${open ? 76 : 71}Z`, body) + (open ? fill('M45 61.500Q50 59 55 61.500L50 69Z', ink) : ''),
    dx: 11.5, y: 50, top: 22, hat: 1, lip: 62,
  }
  // Hedgehog · a crown of spikes round a light face
  return {
    back: fill(`M10 104L4 90L14 84L3 72L14 66L5 53L17 49L11 35L24 34L22 20L34 23L37 9L46 17L50 5L54 17L63 9L66 23L78 20L76 34L89 35L83 49L95 53L86 66L97 72L86 84L96 90L90 104Z`, strong),
    front: fill('M50 34C44 28 26 32 26 52C26 72 34 82 32 104H68C66 82 74 72 74 52C74 32 56 28 50 34Z', ground) + both((x) => dot(x(33), 63, 4.6, body)) + dot(50, 62, 5, ink) + (open ? mouth(71) : `<path d="M44 72Q50 77 56 72" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`),
    dx: 11, y: 50, top: 24, hat: 0.9, lip: 68,
  }
}

// The animal by itself · in a box of 100 that reaches 8 higher. Every one is a round head on a neck that leaves the picture
// at the bottom, and one thing tells it apart
export function animalArt(w: Look): string {
  const ink = TONE[w.colour][3], [l, r] = LOOKS[w.face]
  const a = build(w, w.face === 'grin' || w.face === 'wow'), { dx, y } = a
  const eyes = w.face === 'cool'
    ? `<path d="M${n(50 - dx - 10)} ${y - 7}H${n(50 + dx + 10)}V${y - 1}A9 9 0 0 1 ${n(50 + dx - 7)} ${y - 1}H${n(50 - dx + 7)}A9 9 0 0 1 ${n(50 - dx - 10)} ${y - 1}Z" fill="${ink}"/>`
    : eye(50 - dx, y, l, ink) + eye(50 + dx, y, r, ink)
  return a.back + a.front + eyes + extra(w, a)
}
// What they wear · always the darkest tone with a light edge round it, so it never runs into ears, stripes or spikes
function extra(w: Look, a: Animal): string {
  const [ground, body, strong, ink] = TONE[w.colour], e = w.extra, lip = a.lip
  const cut = `stroke="${ground}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"`
  const hat = (d: string, more = '') => `<g transform="translate(50 ${a.top}) scale(${a.hat}) translate(-50 -22)"><path d="${d}" fill="${ink}" ${cut}/>${more}</g>`
  if (e === 'cap') return hat('M25 36A25 25 0 0 1 75 36H87A3 3 0 0 1 87 42H25A3 3 0 0 1 25 36Z', `<path d="M27.500 36.500H72.500" stroke="${body}" stroke-width="3.200"/>`)
  if (e === 'party') return hat('M33 29L51 -5L67 29Q50 35 33 29Z', `<path d="M40.500 15.500L60 14L63.500 21.500L37 23Z" fill="${body}"/><circle cx="51" cy="-3" r="5.500" fill="${body}"/>`)
  if (e === 'crown') return hat('M31 32L27 8L40 17L50 3L60 17L73 8L69 32Q50 37 31 32Z', `<path d="M39 26.500h.01M50 27.500h.01M61 26.500h.01" stroke="${body}" stroke-width="5" stroke-linecap="round"/>`)
  if (e === 'flower') return `<g transform="translate(${n(50 + 19 * a.hat)} ${n(a.top + 10 * a.hat)}) scale(${a.hat})">${[0, 72, 144, 216, 288].map((t) => `<circle cy="-7.500" r="6.200" transform="rotate(${t})" fill="${ink}" ${cut}/>`).join('')}${[0, 72, 144, 216, 288].map((t) => `<circle cy="-7.500" r="6.200" transform="rotate(${t})" fill="${ink}"/>`).join('')}<circle r="5" fill="${ground}"/></g>`
  if (e === 'bow') return `<path d="M50 96L31 86V106ZM50 96L69 86V106Z" fill="${ink}" ${cut}/><circle cx="50" cy="96" r="5.500" fill="${strong}" ${cut}/>`
  if (e === 'headphones') { const q = 29 * (a.hat < 0.8 ? 0.75 : 1), x = 50 - q; return `<path d="M${x} ${a.y + 4}V${a.top + q - 3}A${q} ${q} 0 0 1 ${100 - x} ${a.top + q - 3}V${a.y + 4}" fill="none" stroke="${ground}" stroke-width="10"/><path d="M${x} ${a.y + 4}V${a.top + q - 3}A${q} ${q} 0 0 1 ${100 - x} ${a.top + q - 3}V${a.y + 4}" fill="none" stroke="${ink}" stroke-width="5"/>${[x, 100 - x].map((v) => `<rect x="${v - 6.5}" y="${a.y - 8}" width="13" height="22" rx="6.500" fill="${ink}" ${cut}/>`).join('')}` }
  if (e === 'moustache') return `<path d="M50 ${lip}C44 ${lip - 5} 34 ${lip - 3} 29 ${lip + 5}C37 ${lip + 8} 46 ${lip + 8} 50 ${lip + 4}C54 ${lip + 8} 63 ${lip + 8} 71 ${lip + 5}C66 ${lip - 3} 56 ${lip - 5} 50 ${lip}Z" fill="${ink}"/>`
  return ''
}

export function avatarHTML(code: string | undefined, label = ''): string {
  return lookHTML(parseLook(code) ?? parseLook('circle-indigo')!, label)
}

// In a round picture, for a seat, a list or a button · CSS makes it round
// close · only the face, so a mood can be told apart when it's small
export function lookHTML(look: Look, label = '', close = false): string {
  return `<svg class="avatar" viewBox="0 0 100 100" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><path d="M0 0H100V100H0Z" fill="${TONE[look.colour][0]}"/><g transform="${close ? 'translate(-17.500 -20) scale(1.35)' : 'translate(5 13) scale(.9)'}">${animalArt(look)}</g></svg>`
}

// Standing free, without the round picture
export function standingHTML(code: string | undefined): string {
  return `<svg class="standing" viewBox="0 -8 100 112" aria-hidden="true">${animalArt(parseLook(code) ?? parseLook('circle-indigo')!)}</svg>`
}
