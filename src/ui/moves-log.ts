import { cardLabel, type Card } from '../engine/cards'
import type { GameEvent } from '../engine/state'

// Recent moves · one move, one line. What belongs together is joined as it comes in, so a run doesn't fill the list with its cards

export interface Move { text: string; event: GameEvent; count: number; passed?: boolean }

// 9, 8 and 7 of one colour read as one name with three numbers, and two of the same as two
export function comboLine(who: string, cards: Card[]): string {
  const label = cardLabel(cards[0])
  if (cards.length > 1 && cards.every((c) => c.kind === 'number') && cards[0].value !== cards[1].value) return `${who} played a run · ${label} ${cards.slice(1).map((c) => c.value).join(' ')}`
  return `${who} played two ${label}s`
}

// The newest is first · line is what the move says by itself, or null when it says nothing
export function addMove(log: Move[], event: GameEvent, line: string | null, who: (id: string) => string): Move[] {
  const top = log[0]
  if (event.type === 'combo') {
    // Its cards came in just before it · they become this one line, where the first of them stood
    const cards: Card[] = [], rest: Move[] = []
    let at = -1
    for (const move of log) {
      if (cards.length < event.count && move.event.type === 'play' && move.event.playerId === event.playerId) { cards.unshift(move.event.card); at = rest.length } else rest.push(move)
    }
    if (cards.length < event.count) return line ? [{ text: line, event, count: 1 }, ...log] : log
    rest.splice(at, 0, { text: comboLine(who(event.playerId), cards), event, count: 1 })
    return rest
  }
  if (top) {
    const same = 'playerId' in top.event && 'playerId' in event && top.event.playerId === event.playerId
    // Draws in a row count up
    if (same && event.type === 'draw' && top.event.type === 'draw' && event.reason === 'turn' && top.event.reason === 'turn') {
      const count = top.count + event.count
      return [{ text: `${who(event.playerId)} drew ${count} cards`, event, count }, ...log.slice(1)]
    }
    if (same && event.type === 'pass' && top.event.type === 'draw' && top.event.reason === 'turn') return [{ ...top, text: `${who(event.playerId)} drew ${top.count === 1 ? 'a card' : `${top.count} cards`} and passed` }, ...log.slice(1)]
    // The colour belongs to the card that asked for it, and the word Reverse says it already
    if (same && event.type === 'colour' && top.event.type === 'play' && line) return [{ ...top, text: `${top.text} · ${line.replace(/^.* picked /, '')}` }, ...log.slice(1)]
    if (event.type === 'reverse' && (top.event.type === 'combo' || (top.event.type === 'play' && top.event.card.kind === 'reverse'))) return log
  }
  return line ? [{ text: line, event, count: event.type === 'draw' ? event.count : 1 }, ...log] : log
}
