// Which way play goes · one dart on the turn ring, flat, with a cut in its back. It points along the seats to whoever is next,
// and swings round once a reverse has landed
type Point = { x: number; y: number; w: number }
const LONG = 14, HALF = 7
// Longer than it's wide, so it can't be read any other way round when it's tilted
const DART = `<svg viewBox="${-LONG / 2} ${-HALF} ${LONG} ${HALF * 2}" width="${LONG}" height="${HALF * 2}" aria-hidden="true"><path d="M${-LONG / 2} ${-HALF}L${LONG / 2} 0L${-LONG / 2} ${HALF}L${-LONG / 2 + 3.5} 0Z"/></svg>`
const angle = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
// The short way round from where it points now
const near = (now: number, to: number) => now + ((((to - now + 180) % 360) + 360) % 360) - 180

// turn is the seat whose turn it is, -1 for your own place and null when it's nobody's
export function placeWay(layer: HTMLElement, seats: Point[], me: Point | null, turn: number | null, direction: number, wide: boolean): void {
  const node = (layer.firstElementChild ?? layer.appendChild(Object.assign(document.createElement('span'), { className: 'way__on', innerHTML: DART }))) as HTMLElement
  node.classList.toggle('is-off', turn === null)
  if (turn === null) return
  const mine = turn < 0, here = mine ? me : seats[turn]
  if (!here) return
  // From your own place it starts upwards, or goes off to the right
  const a = seats[Math.max(0, turn - 1)], b = seats[Math.min(seats.length - 1, turn + 1)]
  const to = mine ? (direction === 1 ? -90 : 0) : (!wide || seats.length === 1 ? 0 : angle(a, b)) + (direction === 1 ? 0 : 180)
  const now = node.dataset.deg === undefined ? null : Number(node.dataset.deg)
  // Half a turn has two ways round · always the one over the top
  const next = now === null ? to : Math.abs(Math.abs(near(now, to) - now) - 180) < 1 ? now - 180 : near(now, to)
  node.dataset.deg = next.toFixed(1)
  if (now === null) node.style.transition = 'none'
  node.style.transform = `translate(${here.x.toFixed(1)}px, ${here.y.toFixed(1)}px) rotate(${next.toFixed(1)}deg) translateX(${(here.w * 0.9).toFixed(1)}px)`
  if (now === null) { void node.offsetWidth; node.style.transition = '' }
}
