import { reducedMotion } from './dom'

// The boxes on the home screen tilt like a card you hold · where the pointer is, the box is pushed in, and the corner across from it
// comes out. It's the turn a dragged card makes, only calmer. A mouse does it by being there, a finger by moving over the screen

// How far an edge goes in, in pixels, and the most a box may turn. The same depth for every box, so a wide one turns less than a narrow one
const DEPTH = 16, MOST = 9
const FAR = 900
// Seconds until a box is two thirds of the way there · following is quicker than settling back
const FOLLOW = 0.075, SETTLE = 0.16
// A finger has to move this far before anything tilts, so a tap stays a tap
const FINGER = 10

interface Box { slot: HTMLElement; face: HTMLElement; shade: HTMLElement; picture: HTMLElement | null; x: number; y: number; toX: number; toY: number; still: boolean }

// Every .lift inside the screen has a slot that never moves, which is what you press, and a face and a shadow that do
export function tiltBoxes(screen: HTMLElement): void {
  const boxes = new Map<HTMLElement, Box>()
  let frame = 0, last = 0

  const find = (x: number, y: number): Box | null => {
    for (const slot of screen.querySelectorAll<HTMLElement>('.lift')) {
      const r = slot.getBoundingClientRect()
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue
      let box = boxes.get(slot)
      if (!box) boxes.set(slot, (box = { slot, face: slot.querySelector('.lift__face')!, shade: slot.querySelector('.lift__shade')!, picture: slot.querySelector('.tile__shape'), x: 0, y: 0, toX: 0, toY: 0, still: true }))
      // -1 to 1 from edge to edge
      box.toX = ((x - r.left) / r.width) * 2 - 1
      box.toY = ((y - r.top) / r.height) * 2 - 1
      return box
    }
    return null
  }

  const pose = (box: Box) => {
    // The size without any turn · a slot is never turned itself
    const turn = (size: number) => Math.min(MOST, (Math.asin(Math.min(1, DEPTH / (size / 2))) * 180) / Math.PI)
    const turnY = box.x * turn(box.slot.offsetWidth), turnX = -box.y * turn(box.slot.offsetHeight)
    box.face.style.transform = `perspective(${FAR}px) rotateX(${turnX.toFixed(2)}deg) rotateY(${turnY.toFixed(2)}deg)`
    // The shadow shifts away from the side that's pushed in, and the picture floats a little above its box
    box.shade.style.transform = `translate(${(-box.x * DEPTH * 0.5).toFixed(1)}px, ${(-box.y * DEPTH * 0.35).toFixed(1)}px)`
    if (box.picture) box.picture.style.translate = `${(box.x * DEPTH * 0.3).toFixed(1)}px ${(box.y * DEPTH * 0.3).toFixed(1)}px`
    box.face.style.setProperty('--sheen', `${(-box.x * 34).toFixed(1)}%`)
    box.face.classList.add('is-turned')
  }
  // Nothing is left on a box that lies flat, so its words are as sharp as anywhere else
  const flat = (box: Box) => {
    box.x = box.y = 0
    box.still = true
    box.face.style.transform = box.shade.style.transform = ''
    if (box.picture) box.picture.style.translate = ''
    box.face.classList.remove('is-turned')
  }

  let over: Box | null = null
  const step = (now: number) => {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60)
    last = now
    let moving = false
    for (const box of boxes.values()) {
      if (box.still) continue
      const part = 1 - Math.exp(-dt / (box === over ? FOLLOW : SETTLE))
      box.x += (box.toX - box.x) * part
      box.y += (box.toY - box.y) * part
      if (box !== over && Math.hypot(box.x, box.y) < 0.012) { flat(box); continue }
      pose(box)
      if (box !== over || Math.hypot(box.toX - box.x, box.toY - box.y) > 0.002) moving = true
    }
    frame = moving && screen.isConnected ? requestAnimationFrame(step) : 0
    if (!frame) last = 0
  }
  const go = () => { if (!frame) frame = requestAnimationFrame(step) }

  const point = (x: number, y: number) => {
    if (reducedMotion()) return leave()
    const box = find(x, y)
    if (over && over !== box) over.toX = over.toY = 0
    over = box
    if (box) box.still = false
    go()
  }
  const leave = () => {
    if (over) over.toX = over.toY = 0
    over = null
    if (reducedMotion()) for (const box of boxes.values()) flat(box)
    else go()
  }

  screen.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') point(e.clientX, e.clientY) })
  screen.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') leave() })

  // A finger · these only listen, so scrolling never waits for them. Once the page itself scrolls, the boxes lie down again
  let from: Touch | null = null, dragged = 0, scrolled = false
  const passive = { passive: true }
  screen.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? e.touches[0] : null; scrolled = false; dragged = 0; if (!from) leave() }, passive)
  screen.addEventListener('touchmove', (e) => {
    if (!from || scrolled) return
    const { clientX: x, clientY: y } = e.touches[0]
    if (!dragged && Math.hypot(x - from.clientX, y - from.clientY) < FINGER) return
    dragged = performance.now()
    point(x, y)
  }, passive)
  const lift = () => { if (dragged) dragged = performance.now(); from = null; leave() }
  screen.addEventListener('touchend', lift, passive)
  screen.addEventListener('touchcancel', lift, passive)
  screen.addEventListener('scroll', () => { scrolled = true; leave() }, passive)
  // A finger that was moving didn't mean to press anything
  screen.addEventListener('click', (e) => {
    if (dragged && performance.now() - dragged < 350) { e.preventDefault(); e.stopPropagation() }
    dragged = 0
  }, true)
}
