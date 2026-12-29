import { reducedMotion } from './dom'

// Blurring what's behind a panel costs a slow phone more than anything else in the game. So the first sheets that
// slide up are timed, and if frames go missing twice, the panels turn solid and stay that way on this device
const KEY = 'rangla.glass.off'
const SLOW = 26 // ms a frame, under 40 a second

const off = () => (document.documentElement.dataset.glass = 'off')

export function watchGlass(): void {
  try {
    if (localStorage.getItem(KEY)) return void off()
  } catch {
    // No storage · it's simply timed again next time
  }
  let slow = 0
  let timed = 0
  const time = (event: AnimationEvent) => {
    if (event.animationName !== 'sheet-up' || reducedMotion() || document.visibilityState !== 'visible') return
    if ((event.target as HTMLElement).matches('.sheet--solid')) return
    const frames: number[] = []
    let last = 0
    const step = (now: number) => {
      if (last) frames.push(now - last)
      last = now
      if (frames.length < 14) return void requestAnimationFrame(step)
      frames.sort((a, b) => a - b)
      if (frames[7] > SLOW) slow++
      if (slow >= 2) {
        off()
        try {
          localStorage.setItem(KEY, '1')
        } catch {
          // Solid for now, timed again next time
        }
      }
      if (++timed >= 4 || slow >= 2) document.removeEventListener('animationstart', time)
    }
    requestAnimationFrame(step)
  }
  document.addEventListener('animationstart', time)
}
