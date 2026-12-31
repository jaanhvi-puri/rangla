// Every small sign in a button · solid and cut like the pictures on the cards, never an outline. All in a box of 24
const n = (v: number) => +v.toFixed(2)
const icon = (body: string) => `<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${body}</svg>`
const path = (d: string) => icon(`<path d="${d}"/>`)
const hole = (x: number, y: number, r: number) => `M${n(x - r)} ${y}A${r} ${r} 0 1 0 ${n(x + r)} ${y}A${r} ${r} 0 1 0 ${n(x - r)} ${y}Z`

// Eight broad teeth, like the rays of the sun
const teeth = (() => {
  const at = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return `${n(12 + r * Math.cos(a))} ${n(12 + r * Math.sin(a))}` }
  return `M${Array.from({ length: 8 }, (_, i) => { const a = i * 45; return `${at(a - 11, 10.6)}L${at(a + 11, 10.6)}L${at(a + 15, 7.9)}L${at(a + 30, 7.9)}` }).join('L')}Z`
})()
export const GEAR = path(teeth + hole(12, 12, 3.5))
export const BACK = path('M16.800 3.500H11.600L4 12L11.600 20.500H16.800L9.300 12Z')
export const CROSS = path('M3.800 6.500L6.500 3.800L12 9.300L17.500 3.800L20.200 6.500L14.700 12L20.200 17.500L17.500 20.200L12 14.700L6.500 20.200L3.800 17.500L9.300 12Z')
export const CHEVRON = path('M3.500 7.200V12.400L12 20L20.500 12.400V7.200L12 14.700Z')
export const CHECK = path('M3 12.800L6 9.700L10 13.700L18 5.200L21 8.200L10 19.700Z')
// The plus of the +2, with the same cut
export const PLUS = path('M3.500 9.900H9.600V3.500H13V20.500H9.600V14.100H3.500ZM14.600 9.900H20.500V14.100H14.600Z')
export const PENCIL = path('M3 21L4.200 15.600L8.400 19.800ZM5.500 14.300L13.700 6.100L17.900 10.300L9.700 18.500ZM15 4.800L17.300 2.500L21.500 6.700L19.200 9Z')
const corner = (x: number, y: number) => `M${x} ${y}h8v8h-8ZM${n(x + 2.5)} ${n(y + 2.5)}v3h3v-3Z`
export const QR = path(`${corner(3, 3)}${corner(13, 3)}${corner(3, 13)}M13 13h3.500v3.500H13ZM17.500 17.500H21V21h-3.500ZM17.500 13H21v2.500h-3.500ZM13 18.500h2.500V21H13Z`)
export const SHARE = path('M12 1.800L18.300 8.600H14V14.500H10V8.600H5.700ZM3 12.500H7V18H17V12.500H21V22H3Z')
// Two cards, one in front of the other
export const COPY = path('M9.500 8H19.500A1.500 1.500 0 0 1 21 9.500V20.500A1.500 1.500 0 0 1 19.500 22H9.500A1.500 1.500 0 0 1 8 20.500V9.500A1.500 1.500 0 0 1 9.500 8ZM4.500 2H14.500A1.500 1.500 0 0 1 16 3.500V6.300H8A1.700 1.700 0 0 0 6.300 8V16H4.500A1.500 1.500 0 0 1 3 14.500V3.500A1.500 1.500 0 0 1 4.500 2Z')
export const REACT = path(`${hole(12, 12, 10)}${hole(8.4, 9.8, 1.5)}${hole(15.6, 9.8, 1.5)}M6.800 13.800H17.200A5.300 5.300 0 0 1 6.800 13.800Z`)
export const SORT = path('M3 4H13V7.200H3ZM3 10.400H10.500V13.600H3ZM3 16.800H8V20H3ZM15.200 4H18.800V13.500H22L17 20.200L12 13.500H15.200Z')
// A card with its lines cut out
export const RULES = path('M6.500 2H17.500A2 2 0 0 1 19.500 4V20A2 2 0 0 1 17.500 22H6.500A2 2 0 0 1 4.500 20V4A2 2 0 0 1 6.500 2ZM8 6.500V9H16V6.500ZM8 11V13.500H16V11ZM8 15.500V18H12.500V15.500Z')
export const BOT = path(`M10.700 1.800H13.300V5.500H18A3 3 0 0 1 21 8.500V17A3 3 0 0 1 18 20H6A3 3 0 0 1 3 17V8.500A3 3 0 0 1 6 5.500H10.700Z${hole(8.4, 11, 1.7)}${hole(15.6, 11, 1.7)}M8 14.700V16.900H16V14.700Z`)
// A card on its way to somebody
export const GIFT = path('M4 3H10.500A1.500 1.500 0 0 1 12 4.500V8.200H9V15.800H12V19.500A1.500 1.500 0 0 1 10.500 21H4A1.500 1.500 0 0 1 2.500 19.500V4.500A1.500 1.500 0 0 1 4 3ZM10.500 10H15V5.500L22 12L15 18.500V14H10.500Z')
// The two triangles and the bar of the skip card
export const SKIP = path('M2 4.500V19.500L10.500 12ZM11.500 4.500V19.500L20 12ZM19.300 4.500H22.500V19.500H19.300Z')
// The circle from the back of the cards, in its two halves · it stands for what nobody knows yet
export const HALVES = '<svg class="halves" viewBox="0 0 120 120" aria-hidden="true"><path d="M57 12A48 48 0 0 0 57 108Z"/><path d="M63 12A48 48 0 0 1 63 108Z"/></svg>'
