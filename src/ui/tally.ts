// What the others hold · the cards stand behind the head like a crown that closes as they get fewer, and the number is on a small card at its edge.
// The cards stay the same elements, so when one goes the others close the gap by themselves
const MOST = 7, STEP = 21

export const tallyHTML = (): string => `<span class="tally" aria-hidden="true">${'<i class="is-gone"></i>'.repeat(MOST)}</span>`
// The one a card comes from or goes to
export const tallySpot = (seat: HTMLElement | null | undefined): HTMLElement | null => [...(seat?.querySelectorAll<HTMLElement>('.tally i:not(.is-gone)') ?? [])].pop() ?? null

export function setTally(tally: HTMLElement, count: number): void {
  if (tally.dataset.count === String(count)) return
  tally.dataset.count = String(count)
  const shown = Math.min(count, MOST)
  tally.querySelectorAll<HTMLElement>('i').forEach((card, i) => {
    if (i < shown) card.style.setProperty('--k', `${(i - (shown - 1) / 2) * STEP}deg`)
    card.classList.toggle('is-gone', i >= shown)
  })
}
