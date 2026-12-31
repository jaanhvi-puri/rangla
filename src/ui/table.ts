import { Coach } from './coach'
import { dailyStreak, dailyToday, recordDaily } from './progress'
import { shareDaily } from './daily'
import { activeRangla, openTableRules, ruleEntry } from './howto'
import { markTip, recordRound, recordRun, tipSeen } from './progress'
import { cardLabel, isWild, type Card, type Colour } from '../engine/cards'
import { comboOrder, comboPossible, type Action } from '../engine/moves'
import type { GameEvent } from '../engine/state'
import type { PlayerView } from '../engine/view'
import { turnSeconds } from '../engine/rules'
import type { HostUpdate, MatchInfo } from '../game/host'
import type { TableLink } from '../game/link'
import { banner, closeSheet, dimSeat, fly, pulse, settle, shake, spotOf, type Spot } from './anim'
import { openCard, type OpenCard } from './open-card'
import { setTally, tallyHTML, tallySpot } from './tally'
import { drawHit, followDrag } from './vfx'
import { fanOf, roomFor, stepOf } from './fan'
import { finish, finishTime, type Ending } from './finish'
import { EASE, motion } from './motion'
import { nudgeScene, sceneHTML, setScene } from './scene'
import { buzz, keepAwake } from './native'
import { arrive, settleSky, skyHTML } from './result'
import { reactionHTML } from './reactions'
import { PHRASES, REACTION_COOLDOWN, REACTION_TEXT, REACTIONS, type Reaction } from '../game/reactions'
import { audio } from './audio'
import { SLIDE_IN } from './sfx'
import { avatarHTML, standingHTML } from './avatar'
import { backHTML, cardHTML, COLOUR_NAME, shapeHTML } from './cards'
import { $, el, esc, reducedMotion } from './dom'
import { BOT, CHECK, CROSS, GEAR, GIFT, REACT, RULES, SORT } from './icons'
import { settingsPanel, type Screen } from './screens'
import { prefs, savePrefs } from './storage'
import { OVER, shareHeight, type Share } from './fit'
import { SWAP_WORDS, swapHTML } from './swap'
import { placeWay } from './way'
import { addMove, type Move } from './moves-log'
import { CALL } from './words'

// Phone · from your hand to the buttons, as in table.css, and the least air over and under the piles together
const ACTIONS_GAP = 14, BREATH = 16
// Gap between the cards of a run or a pair landing on the pile
const COMBO_STEP = 120
const COLOUR_ORDER: Record<string, number> = { marigold: 0, rani: 1, teal: 2, indigo: 3 }
const KIND_ORDER: Record<Card['kind'], number> = { number: 0, skip: 1, reverse: 2, draw2: 3, wild: 4, wild4: 5, holi: 6 }
// How far a press has to move before it counts as a drag rather than a tap
const DRAG_START = 10
// How far a dragged card turns in 3D, in degrees
const MAX_TURN = 40

interface Drag {
  kind: 'card' | 'pile'
  cardId: number | null
  pointerId: number
  startX: number
  startY: number
  lastX: number
  source: HTMLElement
  ghost: HTMLElement | null
  offsetX: number
  offsetY: number
  tilt: number
  tiltX: number
  // Where the pointer wants the card, and where the card actually is · it eases toward the pointer every frame
  targetX: number
  targetY: number
  // Where the last trail dot fell, and how many have fallen · wilds cycle through the four colours
  x: number
  y: number
  frame: number
}

const TITLE = 'Rangla'

// Everything on the table that says whose turn it is · it changes when the card that passed the turn has landed,
// so the ring, the words, your hand and the place always agree. What you can do never waits for it
type Told = Pick<PlayerView, 'turn' | 'winner' | 'holi' | 'direction' | 'currentColour' | 'pendingDraw' | 'drawnCardId' | 'canChallenge' | 'canJodiPass' | 'playable'> & {
  deadline: number | null
  // Your cards, how many everyone shows, and who is out
  hand: Card[]
  hands: Map<string, { count: number; out: boolean }>
  // A card came down with it
  landed: boolean
}

interface Snapshot {
  cards: Map<number, Spot>
  seats: Map<string, Spot>
  draw?: Spot
}

// How a card lies on the pile · it comes from the card itself, so it lands the way it will stay and never straightens up later
const pileTilt = (id: number) => (((id * 37) % 13) - 6) * 0.9
const pileX = (id: number) => ((id * 53) % 9) - 4
const pileY = (id: number) => ((id * 29) % 7) - 3

export class TableScreen implements Screen {
  root: HTMLElement
  private view: PlayerView | null = null
  private match: MatchInfo | null = null
  private deadline: number | null = null
  private log: Move[] = []
  private lastTurn: string | null = null
  // What the table says right now, and what it will say once the cards in the air are down
  private told: Told | null = null
  private untold: Told[] = []
  private toldAt = 0
  // When the last played card touches the pile · the next one leaves after that
  private pileBusy = 0
  private waits = new Set<ReturnType<typeof setTimeout>>()
  // Tap twice to play · the card lifted by the first tap, and whether the last tap was a finger
  private selected: number | null = null
  // More cards lifted after the first, for a run or a pair
  private extra: number[] = []
  private touch = false
  private stopReactions: (() => void) | null = null
  // Drag and drop · a press becomes a drag once it moves far enough, otherwise it stays a tap
  private drag: Drag | null = null
  private suppressClick = false
  private dropOrigin: Spot | null = null
  // A card you dropped on the pile yourself · it's already there, so it doesn't fly again
  private dropped: number | null = null
  // Cards on their way somewhere · their place is kept, and they show once they land
  private airborne = new Set<number>()
  // The last HTML each part was given · a part that hasn't changed is left alone, so nothing restarts under your finger
  private painted = new WeakMap<HTMLElement, string>()
  private seatKey = ''
  private ringUntil: number | null = null
  private reactedAt = 0
  private disconnect: () => void
  private resultsTimer: ReturnType<typeof setTimeout> | null = null
  private toastTimer: ReturnType<typeof setTimeout> | null = null
  private picking = false
  // A card that opened to ask for a colour · it lies over the table until the pile has it, or your hand again
  private opened: OpenCard | null = null
  private dealing = false
  private stopNotices: (() => void) | null = null
  private readonly link: TableLink
  private readonly me: string
  private readonly onLeave: () => void
  private readonly onResize = () => {
    this.layoutHand()
    this.placeMarker()
    this.holiHints()
  }
  // The hand you held as Daya knocked you out · shown until the drawing has played out
  private outHold: { hand: Card[]; until: number } | null = null
  // The card a Holi pass just gave you · it stays lifted and glowing for a moment
  private gift: { cardId: number; from: string; lands: number; until: number } | null = null
  private giftTimer: ReturnType<typeof setTimeout> | null = null
  private readonly onSettings = () => {
    if (this.view) this.render()
  }
  // The moment after a win · from when the card is down until the result is up, a tap moves on
  private ending: Ending | null = null
  private skipFrom = 0
  private readonly onKey = (event: KeyboardEvent) => this.keyboard(event)
  private readonly onVisible = () => {
    if (!document.hidden) document.title = TITLE
  }

  // Solo games allow a few personal shortcuts, like auto-calling your last card
  private readonly solo: boolean

  // The daily deal's date, when this is today's deal
  private readonly daily: string | null
  // The guided first game
  private readonly coach: Coach | null
  // Turns you've taken this round · the daily deal's score
  private myTurns = 0
  private turnBefore: string | null = null

  constructor(link: TableLink, me: string, onLeave: () => void, options: { solo?: boolean; daily?: string; tutorial?: boolean } = {}) {
    this.solo = !!options.solo
    this.daily = options.daily ?? null
    this.coach = options.tutorial ? new Coach() : null
    this.link = link
    this.me = me
    this.onLeave = onLeave
    this.root = el(`
      <main class="screen table">
        <div class="way" data-way aria-hidden="true"></div>
        <div class="turn-marker" data-marker aria-hidden="true"></div>
        <header class="table__top">
          <button class="icon-btn" data-act="leave" aria-label="Leave game">${CROSS}</button>
          <span class="table__meta" data-meta></span>
          <button class="icon-btn" data-act="settings" aria-label="Settings">${GEAR}</button>
        </header>
        <div class="arena" data-arena>
          ${sceneHTML()}
          <section class="seats" data-seats></section>
          <section class="centre">
            <div class="piles">
              <div class="direction" data-direction role="img"></div>
              <button class="pile pile--draw" data-act="draw" aria-label="Draw a card"></button>
              <div class="pile pile--discard" data-discard role="button" tabindex="0" aria-label="Last cards played"></div>
            </div>
            <div class="status" data-status></div>
            <p class="toast" data-toast aria-live="polite"></p>
          </section>
        </div>
        <aside class="log" aria-label="Recent moves">
          <h2 class="log__title">Recent moves</h2>
          <ol class="log__list" data-log></ol>
        </aside>
        <section class="me" data-me>
          <div class="me__head" data-me-head></div>
          <div class="hand" data-hand></div>
          <div class="actions" data-actions></div>
        </section>
      </main>
    `)

    this.root.addEventListener('click', (event) => this.onClick(event))
    this.root.addEventListener('pointerdown', (event) => {
      this.touch = event.pointerType === 'touch'
      this.pressStart(event)
    })
    this.root.addEventListener('pointermove', (event) => this.pressMove(event))
    this.root.addEventListener('pointerup', (event) => this.pressEnd(event, false))
    this.root.addEventListener('pointercancel', (event) => this.pressEnd(event, true))
    keepAwake(true)
    window.addEventListener('resize', this.onResize)
    window.addEventListener('rangla-settings', this.onSettings)
    window.addEventListener('keydown', this.onKey)
    document.addEventListener('visibilitychange', this.onVisible)
    this.stopNotices = link.onNotice?.((text) => this.toast(text)) ?? null
    this.stopReactions = link.onReaction?.((from, reaction) => this.showReaction(from, reaction)) ?? null
    this.disconnect = link.connect(me, (update) => this.update(update))
  }

  dispose(): void {
    keepAwake(false)
    this.disconnect()
    this.stopNotices?.()
    this.stopReactions?.()
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('rangla-settings', this.onSettings)
    window.removeEventListener('keydown', this.onKey)
    if (this.giftTimer) clearTimeout(this.giftTimer)
    this.coach?.close()
    document.removeEventListener('visibilitychange', this.onVisible)
    document.title = TITLE
    this.opened?.remove()
    if (this.resultsTimer) clearTimeout(this.resultsTimer)
    if (this.toastTimer) clearTimeout(this.toastTimer)
    for (const wait of this.waits) clearTimeout(wait)
  }

  private update(update: HostUpdate): void {
    const before = this.snapshot()
    const events = update.view.events
    const starting = events.some((e) => e.type === 'start') || (update.fresh && update.view.seq <= 1)
    // When the cards of this move leave, and when the last of them is down
    const now = Date.now()
    const plays = events.filter((e) => e.type === 'play').length
    const flies = plays > 0 && this.dropped === null && !starting && !update.fresh && !reducedMotion()
    const leaves = flies ? Math.max(0, this.pileBusy - now) : 0
    const lands = flies ? leaves + (plays - 1) * COMBO_STEP + motion.flyDuration : 0
    if (plays) this.pileBusy = Math.max(this.pileBusy, now + lands)
    // Knocked out by Daya · keep showing the hand as it grows to the limit, then let it go
    const outEvent = update.view.events.find((e) => e.type === 'out' && e.playerId === this.me)
    if (outEvent && this.view && !reducedMotion()) {
      const drawn = update.view.events.flatMap((e) => (e.type === 'draw' && e.playerId === this.me ? e.cards : []))
      const held = [...this.view.hand, ...drawn.filter((c) => !this.view!.hand.some((h) => h.id === c.id))]
      this.outHold = { hand: held, until: now + lands + drawn.length * 70 + motion.flyDuration + 500 }
      setTimeout(() => {
        this.outHold = null
        if (this.view) this.render()
      }, this.outHold.until - Date.now())
    }
    this.view = update.view
    this.match = update.match
    const turnBefore = this.turnBefore

    // A turn of yours ends when play moves on from you
    if (this.turnBefore === this.me && update.view.turn !== this.me) this.myTurns++
    if (events.some((e) => e.type === 'start')) this.myTurns = 0
    this.turnBefore = update.view.turn
    // Your time ran out while you were choosing a colour, so the card goes back to your hand
    if ((turnBefore === this.me && update.view.turn !== this.me) || update.view.winner) this.opened?.cancel()
    this.record(events)
    if (events.some((e) => e.type === 'start')) this.log = []
    for (const event of events) {
      this.log = addMove(this.log, event, this.describe(event), (id) => this.name(id))
    }
    this.log = this.log.slice(0, 40)

    // Deal at the start of a round · a game picked up halfway through just appears
    if (!update.view.winner) {
      this.ending?.clear()
      this.ending = null
    }
    if (starting && !reducedMotion()) for (const card of update.view.hand) this.airborne.add(card.id)
    // Cards that were played leave their hand at once · everything else waits for them to land
    for (const told of [this.told, ...this.untold]) {
      for (const event of events) {
        if (event.type !== 'play' || !told) continue
        const shown = told.hands.get(event.playerId)
        if (shown) shown.count = Math.max(0, shown.count - 1)
        told.hand = told.hand.filter((c) => c.id !== event.card.id)
      }
      if (told && !plays) told.hand = update.view.hand
    }
    const holiPass = events.some((e) => e.type === 'holiPass')
    if (holiPass && this.told?.holi) this.told.holi = { ...this.told.holi, waiting: [] }
    const drawnAway = events.some((e) => e.type === 'draw') && (update.view.turn !== turnBefore || !!update.view.winner)
    // A hair after the landing, so the card is down before anything else changes
    const hold = lands ? lands + 1 : reducedMotion() ? 0 : holiPass ? motion.flyDuration * 1.8 : drawnAway ? motion.flyDuration : 0
    this.tellAfter(this.tell(update, plays > 0), !this.told || starting || update.fresh || document.hidden ? null : hold)

    if (starting) requestAnimationFrame(() => requestAnimationFrame(() => this.deal()))
    else this.animate(events, before, leaves, lands, plays ? Math.max(0, this.toldAt - now) : 0)
    if (plays) {
      this.dropped = null
      this.putAway()
    }

    // The coach steps aside as soon as you've moved
    if (this.coach && update.view.turn !== this.me) this.coach.update(update.view, this.root, this.me)
    if (!this.coach) this.tip(update.view)

    const oldResults = this.root.querySelector<HTMLElement>('.overlay--results')
    if (oldResults) closeSheet(oldResults)
    if (this.resultsTimer) clearTimeout(this.resultsTimer)
    if (update.view.winner) this.resultsTimer = setTimeout(() => this.showResults(), Math.max(reducedMotion() ? 1400 : 0, lands + 60 + finishTime(this.isMyWin(update.view.winner))))
  }

  // ─── Whose turn it is ─────────────────────────────────────────

  private tell(update: HostUpdate, landed: boolean): Told {
    const { turn, winner, holi, direction, currentColour, pendingDraw, drawnCardId, canChallenge, canJodiPass, playable, hand, players } = update.view
    const hands = new Map(players.map((p) => [p.id, { count: p.count, out: p.out }]))
    return { turn, winner, holi, direction, currentColour, pendingDraw, drawnCardId, canChallenge, canJodiPass, playable, hand, deadline: update.deadline, hands, landed }
  }

  // Says it once the cards are down · in order, so quick moves pass the ring on one by one. Null says it now
  private tellAfter(next: Told, hold: number | null): void {
    const now = Date.now()
    if (hold === null) {
      this.untold = []
      this.toldAt = now
      return this.say(next)
    }
    this.toldAt = Math.max(this.toldAt, now + hold)
    if (this.toldAt <= now && !this.untold.length) return this.say(next)
    this.untold.push(next)
    this.render()
    this.after(this.toldAt - now, () => {
      const at = this.untold.indexOf(next)
      if (at < 0) return
      this.untold.splice(0, at + 1)
      this.say(next)
    })
  }

  private say(next: Told): void {
    const before = this.told
    this.told = next
    this.deadline = next.deadline
    this.render()
    // The place changes with it · a card of the same colour makes it breathe once
    if (before && next.landed && before.currentColour === next.currentColour) nudgeScene(this.root)
    setScene(this.root, next.currentColour)
    const seen = this.seen()
    this.turnAlert(seen)
    if (this.coach && next.turn === this.me) this.coach.update(seen, this.root, this.me)
  }

  // The game as the table shows it · your real cards, with the turn as last said
  private seen(): PlayerView {
    const view = this.view!
    const told = this.told
    if (!told || !this.untold.length) return view
    const { deadline: _deadline, hands, landed: _landed, ...turn } = told
    return { ...view, ...turn, players: view.players.map((p) => ({ ...p, ...hands.get(p.id) })) }
  }

  // Runs something later, unless you've left the table by then
  private after(ms: number, task: () => void): void {
    if (ms <= 0) return task()
    const wait = setTimeout(() => {
      this.waits.delete(wait)
      task()
    }, ms)
    this.waits.add(wait)
  }

  // Who plays after the current player · knocked out players are stepped over
  private nextUp(view: PlayerView): string | null {
    if (view.winner || view.holi) return null
    const count = view.players.length
    let index = view.players.findIndex((p) => p.id === view.turn)
    for (let i = 0; i < count; i++) {
      index = (((index + view.direction) % count) + count) % count
      if (!view.players[index].out) break
    }
    const id = view.players[index].id
    return id === view.turn ? null : id
  }

  // The last few cards played, with who played them and what they did
  private history: { card: Card; playerId: string; note: string }[] = []

  private record(events: GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'start') this.history = []
      if (event.type === 'play') this.history.unshift({ card: event.card, playerId: event.playerId, note: '' })
      const latest = this.history[0]
      if (!latest) continue
      if (event.type === 'colour' && event.playerId === latest.playerId) latest.note = `picked ${COLOUR_NAME[event.colour]}`
      if (event.type === 'skip') latest.note = `skipped ${this.name(event.playerId) === 'You' ? 'you' : this.name(event.playerId)}`
      if (event.type === 'win' && !this.counted) {
        this.counted = true
        const view = this.view!
        if (this.daily) recordDaily({ date: this.daily, won: event.playerId === this.me, turns: this.myTurns })
        if (this.coach) {
          this.coach.finish()
          continue
        }
        const winner = view.players.find((p) => p.id === event.playerId)
        const mine = view.players.find((p) => p.id === this.me)
        recordRound(!!winner && (winner.id === this.me || (view.jodi && winner.team === mine?.team)), view.jodi)
      }
      if (event.type === 'start') this.counted = false
      if (event.type === 'combo' && event.kind === 'run' && event.playerId === this.me) recordRun()
    }
    this.history = this.history.slice(0, 5)
  }
  private counted = false

  private openHistory(): void {
    if (!this.history.length) return
    const view = this.view!
    const sheet = el(`
      <div class="overlay" role="dialog" aria-modal="true" aria-label="Last cards played">
        <div class="sheet">
          <h2 class="sheet__title">Last ${this.history.length === 1 ? 'card' : `${this.history.length} cards`}</h2>
          <div class="history">${this.history
            .map((h) => {
              const who = view.players.find((p) => p.id === h.playerId)
              return `<div class="history__row"><span class="history__card">${cardHTML(h.card)}</span>${avatarHTML(who?.avatar ?? '')}<span class="history__who">${esc(this.name(h.playerId))}${h.note ? `<span>${esc(h.note)}</span>` : ''}</span></div>`
            })
            .join('')}</div>
          <button class="btn btn--primary" data-done>Close</button>
        </div>
      </div>`)
    sheet.addEventListener('click', (event) => {
      const target = event.target as HTMLElement
      if (target === sheet || target.closest('[data-done]')) closeSheet(sheet)
    })
    this.root.append(sheet)
  }

  // A one-time note the first time you sit at a table with a Rangla rule you haven't seen yet
  private tip(view: PlayerView): void {
    if (this.root.querySelector('.tip') || view.winner) return
    const fresh = activeRangla(view.rules, view.jodi).find((r) => !tipSeen(r.key))
    if (!fresh) return
    const entry = ruleEntry(fresh.key, view.rules)
    if (!entry) return
    const tip = el(`<div class="tip" role="status"><span class="tip__new">NEW</span><span class="tip__text"><strong>${esc(entry.title)} ${fresh.key === 'rangoli' || fresh.key === 'pairs' ? 'are' : 'is'} on at this table</strong>${esc(entry.text)}</span><button class="tip__ok" data-tip="${fresh.key}">Got it</button></div>`)
    // Just under the status line, clear of your hand
    $(this.root, '.centre').append(tip)
    const place = () => {
      const status = $(this.root, '[data-status]').getBoundingClientRect()
      const parent = (tip.offsetParent ?? this.root).getBoundingClientRect()
      tip.style.top = `${status.bottom - parent.top + 10}px`
    }
    place()
    // Once the deal settles the status line may have moved
    setTimeout(place, 600)
  }

  // A Holi card is out and you still have to pick a card to pass
  private passing(view: PlayerView): boolean {
    return !!view.holi && !view.winner && view.holi.waiting.includes(this.me)
  }

  // Picking a card to slide to your Jodi partner
  private jodiPicking = false

  // Cards you can tap right now · playable cards, or any card while passing for Holi or to your partner
  private tappable(view: PlayerView, cardId: number): boolean {
    return this.passing(view) || this.jodiPicking ? view.hand.some((c) => c.id === cardId) : view.playable.includes(cardId)
  }

  // Jodi numbers as players see them · Jodi 1, Jodi 2 and so on
  private jodiNumber(view: PlayerView, team: number): number {
    return [...new Set(view.players.map((p) => p.team))].sort((a, b) => a - b).indexOf(team) + 1
  }

  private partnerOf(view: PlayerView, id: string): string | null {
    const team = view.players.find((p) => p.id === id)?.team
    return view.players.find((p) => p.id !== id && p.team === team)?.id ?? null
  }

  private name(id: string): string {
    if (id === this.me) return 'You'
    return this.view?.players.find((p) => p.id === id)?.name ?? 'Someone'
  }

  // ─── Rendering ────────────────────────────────────────────────

  private paint(target: HTMLElement, html: string): void {
    if (this.painted.get(target) === html) return
    this.painted.set(target, html)
    target.innerHTML = html
  }

  // Which way play goes, at the players themselves
  private placeWay(view: PlayerView, turn: string | null): void {
    const layer = this.root.querySelector<HTMLElement>('[data-way]')
    if (!layer ) return
    const home = this.root.getBoundingClientRect()
    const middle = (node: Element | null | undefined) => {
      const box = node?.getBoundingClientRect()
      return box?.width ? { x: box.left - home.left + box.width / 2, y: box.top - home.top + box.height / 2, w: box.width } : null
    }
    const seats = [...this.root.querySelectorAll<HTMLElement>('[data-seats] .seat')]
    const places = seats.map((s) => middle(s.querySelector('.seat__avatar'))).filter((p) => !!p)
    if (places.length < seats.length || !seats.length) return
    const at = (id: string | null | undefined) => seats.findIndex((s) => s.dataset.seat === id)
    layer.dataset.colour = view.currentColour
    placeWay(layer, places, middle(this.root.querySelector('.me__avatar')), turn === null ? null : at(turn), view.direction, window.innerWidth >= 900 && window.innerHeight >= 560)
  }

  private render(): void {
    const real = this.view!
    const view = this.seen()
    const myTurn = view.turn === this.me && !view.winner && !view.holi
    const passing = this.passing(view)
    const meIndex = view.players.findIndex((p) => p.id === this.me)
    const others = [...view.players.slice(meIndex + 1), ...view.players.slice(0, meIndex)]

    this.root.classList.toggle('is-my-turn', myTurn)
    this.root.dataset.colour = view.currentColour
    if (!real.hand.some((c) => c.id === this.selected && this.tappable(real, c.id))) this.selected = null
    this.extra = this.selected === null || this.passing(real) || real.turn !== this.me ? [] : this.extra.filter((id) => view.hand.some((c) => c.id === id))

    const direction = $(this.root, '[data-direction]')
    direction.setAttribute('aria-label', view.direction === 1 ? 'Play goes clockwise' : 'Play goes anticlockwise')

    const next = this.nextUp(view)
    this.syncSeats(view, others, next)

    // What's switched on at this table · tap for the rules
    const rules = activeRangla(view.rules, view.jodi)
    const points = view.rules.mode === 'points' && this.match ? `Round ${this.match.round} · to ${view.rules.targetScore}` : ''
    const extras = rules.map((r) => r.short).join(' · ')
    this.paint($(this.root, '[data-meta]'), `<button class="rules-chip" data-act="rules" aria-label="Rules at this table">${RULES}<span>${[points, extras].filter(Boolean).join(' · ') || 'Classic rules'}</span></button>`)

    const drawPile = $(this.root, '.pile--draw')
    if (!drawPile.firstChild) drawPile.innerHTML = `<span class="pile__stack">${backHTML()}</span><span class="pile__count"></span>`
    drawPile.querySelector('.pile__count')!.textContent = `${view.drawCount} left`
    drawPile.dataset.depth = view.drawCount > 40 ? '3' : view.drawCount > 12 ? '2' : '1'
    drawPile.classList.toggle('is-live', myTurn && view.drawnCardId === null)
    // The pile asks for you when nothing in your hand fits

    this.syncPile(view)
    this.paint($(this.root, '[data-status]'), this.statusHTML(view, myTurn))

    const me = view.players[meIndex]
    const calledBadge = me.calledLast && me.count === 1
    // Jodi pass · once a round on your turn, slide a card to your partner
    if (!real.canJodiPass) this.jodiPicking = false
    const partner = view.jodi ? view.players.find((p) => p.id !== this.me && p.team === me.team) : null
    const jodiPill =
      view.canJodiPass && partner
        ? `<button class="power ${this.jodiPicking ? 'is-on' : ''}" data-act="jodipass" aria-pressed="${this.jodiPicking}">${GIFT}${this.jodiPicking ? 'Cancel' : 'Pass a card'}</button>`
        : ''
    const mine = this.outHold?.hand.length ?? me.count
    const note = me.out && !this.outHold ? 'You’re out · Daya' : view.catchable === this.me ? `Tap ${CALL} before you’re caught` : calledBadge ? `Called ${CALL}` : next === this.me ? 'You’re next' : `${mine} ${mine === 1 ? 'card' : 'cards'}`
    this.paint(
      $(this.root, '[data-me-head]'),
      `
      <span class="me__avatar">${avatarHTML(me.avatar)}</span>
      <span class="me__who"><span class="me__name">${esc(me.name)}</span><span class="me__note ${view.catchable === this.me || me.out ? 'is-warn' : calledBadge ? 'is-called' : ''}">${note}</span></span>
      <span class="me__spacer"></span>
      ${jodiPill}
      ${this.link.react ? `<button class="icon-btn icon-btn--small" data-act="react" aria-label="Send a reaction" aria-keyshortcuts="R" title="Reactions (R)">${REACT}</button>` : ''}
      <button class="icon-btn icon-btn--small" data-act="sort" aria-label="Sort by ${prefs.settings.handSort === 'colour' ? 'number' : 'colour'}" title="Sort by ${prefs.settings.handSort === 'colour' ? 'number' : 'colour'}">${SORT}</button>
      ${me.away ? '<button class="me__away" data-act="back">A bot is playing for you · tap to take back</button>' : ''}`,
    )

    const held = this.outHold && !this.untold.length && Date.now() < this.outHold.until ? this.outHold.hand : null
    const hand = [...(held ?? view.hand)].sort(prefs.settings.handSort === 'number' ? sortByNumber : sortByColour)
    const handEl = $(this.root, '[data-hand]')
    handEl.classList.toggle('is-waiting', !myTurn && !passing)
    handEl.classList.toggle('is-passing', passing)
    this.syncHand(handEl, hand, view, myTurn || passing || this.jodiPicking)
    this.paint($(this.root, '[data-actions]'), this.actionsHTML(view, myTurn))
    this.layoutHand()
    this.placeMarker()

    // The list of moves waits for the card too
    if (!this.untold.length) this.paint($(this.root, '[data-log]'), this.log.map((move) => `<li>${esc(move.text)}</li>`).join(''))
    this.holiHints()
  }

  // The other players · each seat is made once and then only updated, so a glow or a ring never starts over
  private syncSeats(view: PlayerView, others: PlayerView['players'], next: string | null): void {
    const seats = $(this.root, '[data-seats]')
    const count = others.length
    const key = others.map((p) => `${p.id} ${p.name} ${p.avatar}`).join('|')
    if (key !== this.seatKey) {
      this.seatKey = key
      seats.classList.toggle('seats--crowded', count >= 6)
      seats.classList.toggle('seats--tight', count === 5)
      seats.dataset.rows = count >= 6 ? '2' : '1'
      seats.innerHTML = others
        .map((p, i) => {
          // PC · an arc from your left, over the top, to your right, in the order play moves
          const x = count === 1 ? 50 : 7 + (86 * i) / (count - 1)
          const y = 62 - 52 * Math.sqrt(Math.max(0, 1 - ((x - 50) / 48) ** 2))
          // Phone · one shallow arc for up to five, then two staggered rows, still left to right in the order of play
          const edge = [50, 50, 32, 21, 14, 10.5][count] ?? 10
          const px = count === 1 ? 50 : edge + ((100 - 2 * edge) * i) / (count - 1)
          const py = count >= 6 ? (i % 2 ? 'var(--row)' : '0px') : `${Math.round(12 * ((px - 50) / 40) ** 2)}px`
          return `
        <button class="seat" data-seat="${p.id}" style="--x: ${x.toFixed(1)}%; --y: ${y.toFixed(1)}%; --px: ${px.toFixed(1)}%; --py: ${py}">
          <span class="seat__swap" aria-hidden="true"></span>
          <span class="seat__who">${tallyHTML()}<span class="seat__avatar">${avatarHTML(p.avatar)}<span class="seat__count"></span></span></span>
          <span class="seat__name">${esc(p.name)}</span>
          <span class="seat__note"></span>
        </button>`
        })
        .join('')
    }

    const myTeam = view.players.find((p) => p.id === this.me)!.team
    others.forEach((p, i) => {
      const seat = seats.children[i] as HTMLElement
      const isTurn = p.id === view.turn && !view.winner && !view.holi
      const catchable = view.catchable === p.id
      const partner = view.jodi && p.team === myTeam
      const isNext = next === p.id
      const last = p.count === 1 && !p.out
      const flags: Record<string, boolean> = { 'is-turn': isTurn, 'is-last': last, 'is-catchable': catchable, 'is-partner': partner, 'is-out': p.out, 'is-away': p.away }
      for (const name in flags) seat.classList.toggle(name, flags[name])
      seat.setAttribute(
        'aria-label',
        `${p.name} · ${p.out ? 'out' : `${p.count} cards`}${p.away ? ' · away, a bot is playing' : ''}${partner ? ' · your jodi' : ''}${isNext ? ' · next' : ''}${catchable ? ' · tap to catch' : ''}`,
      )
      setTally(seat.querySelector<HTMLElement>('.tally')!, p.out ? 0 : p.count)
      const number = seat.querySelector<HTMLElement>('.seat__count')!
      const shown = p.out ? 'Out' : String(p.count)
      if (number.textContent !== shown) {
        // The number answers when cards arrive or leave
        if (number.textContent) pulse(number)
        number.textContent = shown
      }
      // One short note under the name, the one that matters most right now
      const jodi = view.jodi ? (partner ? 'Your jodi' : `Jodi ${this.jodiNumber(view, p.team)}`) : ''
      const note = catchable ? 'Catch' : p.away ? `${BOT}Away` : p.calledLast && last ? CALL : isNext && !jodi ? 'Next' : jodi
      this.paint(seat.querySelector<HTMLElement>('.seat__note')!, note)
    })
  }

  // The pile · cards that are already there stay exactly as they fell, and new ones go on top
  private syncPile(view: PlayerView): void {
    const pile = $(this.root, '[data-discard]')
    const cards = [...view.under, view.top]
    const have = new Map([...pile.querySelectorAll<HTMLElement>('.pile__card')].map((n) => [Number(n.dataset.pile), n]))
    cards.forEach((card, i) => {
      let node = have.get(card.id)
      have.delete(card.id)
      if (!node) node = el(`<div class="pile__card" data-pile="${card.id}" style="--tilt: ${pileTilt(card.id).toFixed(1)}deg; --dx: ${pileX(card.id)}px; --dy: ${pileY(card.id)}px">${cardHTML(card)}</div>`)
      node.classList.toggle('is-top', i === cards.length - 1)
      if (pile.children[i] !== node) pile.insertBefore(node, pile.children[i] ?? null)
    })
    // Covered cards go once the one that covers them has landed
    for (const old of have.values()) old.remove()
  }

  // Your cards · each keeps its own element from the draw to the play, so the others slide over to close or open the gap
  private syncHand(handEl: HTMLElement, hand: Card[], view: PlayerView, active: boolean): void {
    const have = new Map([...handEl.querySelectorAll<HTMLElement>('.hand__card')].map((b) => [Number(b.dataset.card), b]))
    const keep = hand.filter((c) => have.has(c.id)).map((c) => c.id)
    const before = [...have.keys()].filter((id) => keep.includes(id))
    // Sorting moves elements around, which would make them jump · so note where they are first
    const resorted = keep.some((id, i) => id !== before[i]) ? new Map(keep.map((id) => [id, getComputedStyle(have.get(id)!).transform])) : null
    const wanted = new Set(hand.map((c) => c.id))
    for (const [id, button] of have) if (!wanted.has(id)) button.remove()

    hand.forEach((card, i) => {
      let button = have.get(card.id)
      if (!button) {
        button = el(`<button class="hand__card is-new" data-card="${card.id}">${cardHTML(card)}<span class="hand__dim"></span><span class="hand__key"></span><span class="hand__tag"></span></button>`)
      }
      const playable = this.tappable(view, card.id)
      const gift = this.gift && this.gift.cardId === card.id && Date.now() < this.gift.until ? this.gift : null
      // Still in the air · the card shows once it lands
      const landing = !!gift && Date.now() < gift.lands
      // The card you picked for Holi waits, lifted, until everyone has picked
      const picked = view.holi?.picked === card.id
      const flags: Record<string, boolean> = {
        'is-playable': playable && active,
        'is-dim': !playable && active,
        'is-selected': card.id === this.selected || this.extra.includes(card.id),
        'is-dragged': !!this.drag?.ghost && this.drag.cardId === card.id,
        'is-gift': !!gift && !landing,
        'is-picked': picked,
      }
      for (const name in flags) button.classList.toggle(name, flags[name])
      button.style.opacity = landing || this.airborne.has(card.id) ? '0' : ''
      button.style.zIndex = String(i + 1)
      const key = i < 9 ? String(i + 1) : i === 9 ? '0' : ''
      button.setAttribute('aria-label', `${cardLabel(card)}${playable ? ' · playable' : ''}${gift ? ` · from ${this.name(gift.from)}` : ''}`)
      if (key) button.setAttribute('aria-keyshortcuts', key)
      else button.removeAttribute('aria-keyshortcuts')
      button.querySelector('.hand__key')!.textContent = key
      const tag = gift && !landing ? `From ${this.name(gift.from)}` : picked ? `To ${this.name(this.neighbour(view, 1))}` : ''
      button.querySelector('.hand__tag')!.textContent = tag
      if (handEl.children[i] !== button) handEl.insertBefore(button, handEl.children[i] ?? null)
    })
    this.markAdds()
    if (resorted && !reducedMotion()) {
      requestAnimationFrame(() => {
        for (const [id, was] of resorted) have.get(id)?.animate([{ transform: was }, {}], { duration: motion.flyDuration, easing: EASE.spring })
      })
    }
  }

  // One ring marks whose turn it is, and it travels · round the table from seat to seat, and down to you.
  // With a turn timer the same ring runs out
  private placeMarker(): void {
    const view = this.view && this.seen()
    const marker = this.root.querySelector<HTMLElement>('[data-marker]')
    if (!view || !marker) return
    const id = view.winner || view.holi ? null : view.turn
    this.placeWay(view, id)
    const target = id === null ? null : id === this.me ? this.root.querySelector<HTMLElement>('.me__avatar') : this.seatEl(id)?.querySelector<HTMLElement>('.seat__avatar')
    marker.classList.toggle('is-off', !target)
    if (!target) return
    const colour = view.currentColour
    if (marker.dataset.colour !== colour || !marker.firstChild || this.ringUntil !== this.deadline) {
      // Shows the time that's really left, also when the ring arrives a moment into the turn
      const left = this.deadline ? Math.max(0, this.deadline - Date.now()) : 0
      const whole = Math.max(left, turnSeconds(view.rules) * 1000)
      marker.dataset.colour = colour
      this.ringUntil = this.deadline
      marker.innerHTML = `<svg viewBox="0 0 60 60"><circle class="turn-marker__track" cx="30" cy="30" r="27.5"/><circle class="turn-marker__ring ${left ? 'is-running' : ''}" cx="30" cy="30" r="27.5" pathLength="100" ${left ? `style="animation-duration: ${whole}ms; animation-delay: ${left - whole}ms"` : ''}/></svg>`
    }
    // You've moved and the card is on its way · the clock has stopped
    marker.classList.toggle('is-held', this.untold.length > 0)
    const box = target.getBoundingClientRect()
    // Not on the page yet · try again once it is
    if (box.width === 0) return void requestAnimationFrame(() => this.placeMarker())
    const home = this.root.getBoundingClientRect()
    const at = `translate(${(box.left - home.left + box.width / 2).toFixed(1)}px, ${(box.top - home.top + box.height / 2).toFixed(1)}px) scale(${(box.width / 48).toFixed(3)})`
    // The first time it simply appears
    if (!marker.style.transform) {
      marker.style.transition = 'none'
      marker.style.transform = at
      void marker.offsetWidth
      marker.style.transition = ''
    } else marker.style.transform = at
  }

  // The seat next to you in the direction of play, or the one before you · knocked out players are stepped over
  private neighbour(view: PlayerView, steps: 1 | -1): string {
    const count = view.players.length
    let index = view.players.findIndex((p) => p.id === this.me)
    for (let i = 0; i < count; i++) {
      index = (((index + view.direction * steps) % count) + count) % count
      if (!view.players[index].out) break
    }
    return view.players[index].id
  }

  // While you pick a Holi card · who gets it and who passes one to you is shown at the two of them, never across the table
  private holiHints(): void {
    const view = this.view && this.seen()
    const on = !!view && this.passing(view) && this.passing(this.view!)
    const to = on ? this.neighbour(view!, 1) : null, from = on ? this.neighbour(view!, -1) : null
    const mine = on && this.selected !== null ? this.view!.hand.find((c) => c.id === this.selected) : undefined
    this.root.querySelectorAll<HTMLElement>('.seat').forEach((seat) => {
      const role = seat.dataset.seat === to ? (to === from ? 'both' : 'to') : seat.dataset.seat === from ? 'from' : null
      this.paint(seat.querySelector<HTMLElement>('.seat__swap')!, role ? swapHTML(role, mine) : '')
      seat.classList.toggle('is-swapping', !!role)
      if (role) this.paint(seat.querySelector<HTMLElement>('.seat__note')!, SWAP_WORDS[role])
    })
  }

  // Daya · you reached the limit · a clear note on why, and that the round carries on
  private showOut(count: number): void {
    const view = this.view
    if (!view || view.winner) return
    const me = view.players.find((p) => p.id === this.me)
    const partnerIn = view.jodi && view.players.some((p) => p.id !== this.me && p.team === me?.team && !p.out)
    const sheet = el(`
      <div class="overlay" role="dialog" aria-modal="true" aria-label="You're out">
        <div class="sheet out-sheet">
          <span class="out-sheet__count">${count}</span>
          <h2 class="sheet__title">You’re out · Daya</h2>
          <p class="overlay__text">You reached ${count} cards, the Daya limit at this table. Your cards went back into the deck.</p>
          <p class="overlay__text">${partnerIn ? 'Your partner is still in · they can still win it for your jodi.' : 'The round carries on with the others · watch who wins.'}</p>
          <button class="btn btn--primary" data-done>Keep watching</button>
        </div>
      </div>`)
    sheet.addEventListener('click', (event) => {
      const target = event.target as HTMLElement
      if (target === sheet || target.closest('[data-done]')) closeSheet(sheet)
    })
    this.root.append(sheet)
  }

  // A Jodi pass · your card flies face up to your partner, or theirs lands in your hand with a tag
  private jodiPassed(event: Extract<GameEvent, { type: 'jodiPass' }>, before: Snapshot): void {
    const duration = motion.flyDuration * 1.5
    if (event.from === this.me) {
      fly({ from: before.cards.get(event.card.id), to: this.seatSpot(event.to), html: cardHTML(event.card), duration })
      return
    }
    if (event.to !== this.me) return
    this.receive(event.card, event.from, before, duration, 2500)
  }

  // A card someone passed you · it turns over on the way, then stays lifted with their name for a moment
  private receive(card: Card, from: string, before: Snapshot, duration: number, stay: number): void {
    const flight = reducedMotion() ? 0 : duration
    this.gift = { cardId: card.id, from, lands: Date.now() + flight, until: Date.now() + flight + stay }
    if (this.giftTimer) clearTimeout(this.giftTimer)
    this.render()
    const button = this.handCard(card.id)
    if (flight) fly({ from: before.seats.get(from), to: spotOf(button, this.angleOf(button)), html: cardHTML(card), turn: 'up', duration })
    setTimeout(() => this.view && this.render(), flight + 10)
    this.giftTimer = setTimeout(() => {
      this.gift = null
      if (this.view) this.render()
    }, flight + stay)
  }

  // Cards move round the table at once · yours face up to the next seat, the rest face down, and the one you get turns over on the way
  private holiPass(moves: Extract<GameEvent, { type: 'holiPass' }>['moves'], before: Snapshot): void {
    const duration = motion.flyDuration * 1.8
    for (const move of moves) {
      if (move.to === this.me) this.receive(move.card, move.from, before, duration, 2000)
      else if (move.from === this.me) fly({ from: before.cards.get(move.card.id), to: this.seatSpot(move.to), html: cardHTML(move.card), duration })
      else fly({ from: before.seats.get(move.from), to: this.seatSpot(move.to), duration })
    }
  }

  private statusHTML(view: PlayerView, myTurn: boolean): string {
    const colour = view.currentColour
    let text: string

    const holi = view.holi
    if (this.jodiPicking && !view.winner) {
      const mate = view.players.find((p) => p.id !== this.me && p.team === view.players.find((q) => q.id === this.me)!.team)
      text = `Pick a card to pass to ${esc(mate?.name ?? 'your partner')}`
    } else if (view.winner) text = this.winText(view)
    else if (holi && this.passing(view)) {
      const meAt = view.players.findIndex((p) => p.id === this.me)
      let next = meAt
      for (let i = 0; i < view.players.length; i++) {
        next = (((next + view.direction) % view.players.length) + view.players.length) % view.players.length
        if (!view.players[next].out) break
      }
      const to = view.players[next].id
      text = `Holi · pick a card to pass to ${to === this.me ? 'you' : esc(this.name(to))}`
    } else if (holi && !holi.waiting.length) text = 'Holi · cards are on their way'
    else if (holi) text = `Holi · waiting for ${holi.waiting.length === 1 ? esc(this.name(holi.waiting[0])) : `${holi.waiting.length} players`}<span class="dots" aria-hidden="true"></span>`
    else if (myTurn && view.canChallenge) text = `Challenge the +4, or draw ${view.pendingDraw}`
    else if (myTurn && view.pendingDraw > 0) text = `Stack, or draw ${view.pendingDraw}`
    else if (myTurn && view.drawnCardId !== null) text = 'Play it, or pass'
    else if (myTurn) text = 'Your turn'
    else text = `${esc(this.name(view.turn))}'s turn<span class="dots" aria-hidden="true"></span>`

    const pending = view.pendingDraw > 0 && !myTurn ? `<span class="status__pending">+${view.pendingDraw}</span>` : ''
    return `<span class="status__what ${myTurn ? 'is-mine' : ''}">${text}${pending}</span><span class="status__colour colour-${colour}">${shapeHTML(colour)}${COLOUR_NAME[colour]}</span>`
  }

  private actionsHTML(view: PlayerView, myTurn: boolean): string {
    const me = view.players.find((p) => p.id === this.me)!
    let main = `<button class="btn" data-act="draw" aria-keyshortcuts="D" ${myTurn ? '' : 'aria-disabled="true"'}>Draw</button>`
    if (myTurn && view.drawnCardId !== null) main = '<button class="btn" data-act="pass" aria-keyshortcuts="Space">Pass</button>'
    else if (myTurn && view.pendingDraw > 0) main = `<button class="btn" data-act="draw" aria-keyshortcuts="D">Draw ${view.pendingDraw}</button>`

    const canCall = !view.winner && me.count <= 2 && !me.calledLast && view.rules.lastCardPenalty
    // The reminder glows when you're about to go down to one card, and glows harder if you already did
    const remind =
      canCall && ((myTurn && me.count === 2 && view.playable.length > 0) || view.catchable === this.me)
        ? view.catchable === this.me ? 'is-urgent' : 'is-reminding'
        : ''
    // The call only takes up room once it can matter · until then Draw fills the row
    const called = me.calledLast && me.count <= 2
    const call = !this.callShown(view)
      ? ''
      : called
        ? `<button class="btn btn--called" aria-disabled="true">${CHECK}Called</button>`
        : `<button class="btn ${remind} ${canCall ? 'btn--primary' : ''}" data-act="last" aria-keyshortcuts="L" aria-label="${CALL} Call your last card" ${canCall ? '' : 'aria-disabled="true"'}>${CALL}</button>`
    const challenge = view.canChallenge ? '<button class="btn btn--accent" data-act="challenge" aria-keyshortcuts="C">Challenge</button>' : ''

    // Two or more cards lifted · the main button plays them all, or says what the run still needs
    if (myTurn && this.selected !== null && this.extra.length > 0) {
      const ready = this.comboReady(view)
      const count = this.extra.length + 1
      const label = ready ? `Play ${count} cards` : count === 2 ? 'Add 1 more for a run' : "These don't go together"
      main = `<button class="btn btn--accent" data-act="combo" aria-keyshortcuts="Enter" ${ready ? '' : 'aria-disabled="true"'}>${label}</button>`
    }
    return `${main}${challenge}${call}`
  }

  private callShown(view: PlayerView): boolean {
    const me = view.players.find((p) => p.id === this.me)!
    return view.rules.lastCardPenalty && !view.winner && !me.out && (me.count <= 2 || view.catchable === this.me)
  }

  // Fits the hand to the screen · one row while every card shows a comfortable strip, then two rows,
  // and if even two rows get too tight the cards step down a size until the hand shrinks again
  private layoutHand(): void {
    const hand = this.root.querySelector<HTMLElement>('[data-hand]')
    if (!hand) return
    const cards = [...hand.querySelectorAll<HTMLElement>('.hand__card')]
    const count = cards.length
    if (hand.clientWidth === 0) {
      requestAnimationFrame(() => this.layoutHand())
      return
    }
    const width = hand.clientWidth - 1
    const wide = window.matchMedia('(min-width: 900px) and (min-height: 560px)').matches
    const comfortable = wide ? 34 : 28
    const sizes = ['normal', 'large', 'xl'] as const
    const chosen = sizes.indexOf(prefs.settings.cardSize)
    const room = roomFor(wide, window.innerHeight)
    // Back to the size the stylesheet gives, so every fit starts from the same place
    for (const name of ['--card-w', '--over']) hand.style.removeProperty(name)
    const stepFor = (cardWidth: number, n: number) => stepOf(cardWidth, n, width, wide, room)

    let rows = 1
    let step = 0
    let cardWidth = 80
    for (let size = chosen; size >= 0; size--) {
      hand.dataset.fit = sizes[size]
      cardWidth = cards[0]?.offsetWidth || 80
      step = stepFor(cardWidth, count)
      rows = 1
      if (step >= comfortable || count < 2) break
      step = stepFor(cardWidth, Math.ceil(count / 2))
      rows = 2
      if (step >= comfortable) break
    }
    // A big hand needs the room, so the piles step down a size
    hand.classList.toggle('is-two', rows === 2)
    this.root.classList.toggle('is-full', rows === 2)
    hand.style.setProperty('--room', `${room}px`)
    let over = OVER
    if (!wide) {
      const share = this.fitPhone(hand, cardWidth, rows === 2)
      if (rows === 2) over = share.over
      if (share.card !== cardWidth) {
        cardWidth = share.card
        step = stepFor(cardWidth, rows === 2 ? Math.ceil(count / 2) : count)
      }
    }
    step = Math.max(12, step)

    // The back row is the first half of the sorted hand · the front row overlaps its lower part
    const split = rows === 2 ? Math.ceil(count / 2) : count
    const lines = [cards.slice(0, split), cards.slice(split)]
    lines.forEach((row, line) => {
      const up = rows === 2 && line === 0 ? cardWidth * 1.4 * over : 0
      fanOf(row.length, cardWidth, step, wide, room).forEach(({ x, y, turn }, i) => {
        row[i].style.setProperty('--x', `${x.toFixed(1)}px`)
        row[i].style.setProperty('--y', `${(y - up).toFixed(1)}px`)
        row[i].style.setProperty('--a', `${turn.toFixed(2)}deg`)
      })
    })
    if (wide) this.fitPiles()
    // New cards start in their place · everyone else slides there
    if (hand.querySelector('.is-new')) {
      void hand.offsetWidth
      hand.querySelectorAll('.is-new').forEach((card) => card.classList.remove('is-new'))
    }
    this.opened?.refit()
  }

  // Phone · what isn't a card is measured, and the cards share the rest (fit.ts)
  private fitPhone(hand: HTMLElement, card: number, two: boolean): Share {
    const arena = $(this.root, '[data-arena]')
    arena.style.removeProperty('--pile-w')
    const tall = (selector: string) => $(this.root, selector).offsetHeight
    const edges = (e: Element) => { const s = getComputedStyle(e); return (parseFloat(s.paddingTop) || 0) + (parseFloat(s.paddingBottom) || 0) }
    const gap = parseFloat(getComputedStyle($(this.root, '.centre')).rowGap) || 16
    // The air over your cards is what's left of your hand once they're taken off
    const air = hand.offsetHeight - card * 1.4 * (two ? 1 + OVER : 1)
    const words = tall('.table__top') + tall('[data-seats]') + tall('[data-status]') + tall('[data-me-head]') + tall('[data-actions]')
    const screen = window.innerHeight - edges(this.root) - edges(this.root.parentElement ?? this.root)
    const share = shareHeight(screen - words - gap - air - ACTIONS_GAP - BREATH, card, $(this.root, '.pile--draw').offsetWidth, two)
    hand.style.setProperty('--card-w', `${share.card}px`)
    hand.style.setProperty('--over', String(two ? share.over : 0))
    arena.style.setProperty('--pile-w', `${share.pile}px`)
    return share
  }

  // PC · the piles take the height that's left under the player at the top, so a name or a call never lies on them
  private fitPiles(): void {
    const arena = $(this.root, '[data-arena]'), piles = $(this.root, '.piles'), status = $(this.root, '[data-status]')
    const box = arena.getBoundingClientRect()
    if (!box.height) return
    // A low window · names stand beside their picture and the turn is told in one line, so the top player and the piles both have room
    const seats = this.root.querySelectorAll('.seat'), low = box.height < 290
    arena.classList.toggle('is-low', low)
    arena.classList.toggle('is-beside', low && seats.length < 5)
    const most = Math.max(96, Math.min(window.innerWidth * 0.11, window.innerHeight * 0.165, 220))
    let top = 0
    for (const seat of seats) {
      const r = seat.getBoundingClientRect()
      // Only who sits over the piles, arrows included
      if (Math.abs(r.left + r.width / 2 - box.left - box.width / 2) < most * 1.7 + r.width / 2) top = Math.max(top, r.bottom - box.top)
    }
    top = Math.round(top ? top + (low ? 8 : 12) : box.height * 0.08)
    const gap = parseFloat(getComputedStyle(piles.parentElement!).rowGap) || 24
    const words = Math.max(low ? 28 : 66, status.offsetHeight)
    const height = Math.max(low ? 84 : 100, box.height - top - gap - words - (low ? 6 : 14))
    arena.style.setProperty('--under', `${top}px`)
    arena.style.setProperty('--pile-w', `${Math.floor(Math.min(most, height / 1.4))}px`)
  }

  private handCard(id: number): HTMLElement | null {
    return this.root.querySelector<HTMLElement>(`[data-hand] [data-card="${id}"]`)
  }

  private angleOf(button: HTMLElement | null): number {
    return parseFloat(button?.style.getPropertyValue('--a') ?? '') || 0
  }

  // A card in someone's hand · about as big as their avatar can hold
  private seatSpot(id: string): Spot | undefined {
    // From the small cards they hold, and into them
    const tiny = id === this.me ? null : tallySpot(this.seatEl(id))
    if (tiny) return spotOf(tiny)
    const spot = spotOf(id === this.me ? this.root.querySelector<HTMLElement>('[data-hand]') : this.seatEl(id)?.querySelector<HTMLElement>('.seat__avatar'))
    if (!spot) return undefined
    return id === this.me ? { ...spot, w: this.root.querySelector<HTMLElement>('.hand__card')?.offsetWidth ?? 80 } : { ...spot, w: spot.w * 0.62 }
  }

  // ─── Input ────────────────────────────────────────────────────

  private onClick(event: Event): void {
    audio.unlock()
    // The click that ends a drag is not a tap
    if (this.suppressClick) {
      this.suppressClick = false
      return
    }
    const target = event.target as HTMLElement
    if (this.picking || !this.view) return
    const reaction = target.closest<HTMLElement>('[data-reaction]')?.dataset.reaction
    if (reaction) return this.sendReaction(reaction as Reaction)
    if (!target.closest('.tray')) this.closeTray()
    const quickAct = target.closest<HTMLElement>('[data-act="leave"], [data-act="settings"], [data-act="react"]')?.dataset.act
    if (quickAct) return this.act(quickAct)
    if (this.skipEnding()) return
    if (this.dealing) return

    const cardButton = target.closest<HTMLElement>('[data-card]')
    if (cardButton && cardButton.closest('[data-hand]')) return void this.tapCard(Number(cardButton.dataset.card), cardButton, this.touch)
    const tipOk = target.closest<HTMLElement>('[data-tip]')
    if (tipOk) {
      markTip(tipOk.dataset.tip!)
      tipOk.closest('.tip')?.remove()
      if (this.view) this.tip(this.view)
      return
    }
    if (target.closest('[data-act="rules"]') && this.view) return openTableRules(this.view.rules, this.view.jodi)
    if (target.closest('[data-act="back"]')) return void this.link.dispatch(this.me, { type: 'back' })
    if (target.closest('[data-act="jodipass"]') && this.view) {
      if (!this.view.canJodiPass) return
      this.jodiPicking = !this.jodiPicking
      this.select(null)
      return this.render()
    }
    if (target.closest('[data-discard]') && !this.suppressClick) return this.openHistory()

    // The combo button plays the lifted cards, so it runs before a tap elsewhere puts them down
    const combo = target.closest<HTMLElement>('[data-act="combo"]')
    if (combo) return combo.getAttribute('aria-disabled') === 'true' ? void shake(combo) : void this.playCombo()
    if (this.selected !== null) this.select(null)

    const seat = target.closest<HTMLElement>('[data-seat]')
    if (seat) {
      if (this.view.catchable === seat.dataset.seat) this.send({ type: 'catch' })
      return
    }

    const act = target.closest<HTMLElement>('[data-act]')
    if (!act) return
    const name = act.dataset.act ?? ''
    // While a card is still in the air the buttons lag a moment behind the game, so the game decides
    const lagging = this.untold.length > 0 && ['draw', 'pass', 'challenge'].includes(name)
    const mine = this.view.turn === this.me && !this.view.winner && !this.view.holi
    if (lagging ? !mine : act.getAttribute('aria-disabled') === 'true') return void shake(act)
    this.act(name)
  }

  private act(name: string): void {
    switch (name) {
      case 'draw':
        return void this.send({ type: 'draw' })
      case 'pass':
        return void this.send({ type: 'pass' })
      case 'last':
        return void this.send({ type: 'callLast' })
      case 'challenge':
        return void this.send({ type: 'challenge' })
      case 'combo':
        return void this.playCombo()
      case 'leave':
        return void this.confirmLeave()
      case 'settings':
        return void this.openSettings()
      case 'react':
        return this.toggleTray()
      case 'sort':
        prefs.settings.handSort = prefs.settings.handSort === 'colour' ? 'number' : 'colour'
        savePrefs()
        this.render()
        return
    }
  }

  // PC shortcuts · 1–9 and 0 play cards, D draws, Space passes, L calls last card, C challenges
  private keyboard(event: KeyboardEvent): void {
    if (!this.view || this.picking || this.dealing || event.ctrlKey || event.metaKey || event.altKey) return
    if ((event.target as HTMLElement).closest('input, select, textarea')) return
    const key = event.key.toLowerCase()
    if ((key === ' ' || key === 'enter' || key === 'escape') && this.skipEnding()) return event.preventDefault()

    if (/^[0-9]$/.test(key)) {
      const index = key === '0' ? 9 : Number(key) - 1
      const button = this.root.querySelectorAll<HTMLElement>('[data-hand] .hand__card')[index]
      if (button) void this.tapCard(Number(button.dataset.card), button, false)
      return
    }

    if (key === 'enter' && this.extra.length > 0) {
      event.preventDefault()
      return void this.playCombo()
    }
    if (key === 'escape' && this.selected !== null) return this.select(null)

    const map: Record<string, string> = { d: 'draw', ' ': 'pass', l: 'last', c: 'challenge', r: 'react' }
    const name = map[key]
    if (!name) return
    event.preventDefault()
    if (name === 'react') return this.toggleTray()
    if (name === 'pass' && this.view.drawnCardId === null) return
    if (name === 'draw' && this.view.drawnCardId !== null) return
    audio.unlock()
    this.act(name)
  }

  private async tapCard(cardId: number, button: HTMLElement, touch: boolean): Promise<void> {
    const view = this.view!
    const card = view.hand.find((c) => c.id === cardId)
    if (!card) return

    // Runs and pairs · with a card lifted, tapping another that fits adds it, and tapping a lifted one puts it back
    const combos = this.combining(view)
    if (combos && this.selected !== null && cardId !== this.selected) {
      if (this.extra.includes(cardId)) return this.select(this.selected, this.extra.filter((id) => id !== cardId))
      if (this.canAdd(view, cardId)) return this.select(this.selected, [...this.extra, cardId])
    }
    if (combos && this.selected === cardId && this.extra.length > 0) {
      // Putting back the first card · the next one leads, if it can be played
      const [lead, ...rest] = this.extra
      return this.tappable(view, lead) ? this.select(lead, rest) : this.select(null)
    }

    if (this.jodiPicking) {
      this.jodiPicking = false
      return this.send({ type: 'jodiPass', cardId })
    }

    if (!this.tappable(view, cardId)) {
      this.select(null)
      return void shake(button)
    }
    // On a touch screen the first tap only lifts the card, so a stray tap never plays it · the fast table skips this
    // With runs or pairs on, a card that could lead one lifts first everywhere, so more can be added
    const lift = (touch && prefs.settings.tapTwice && !view.rules.fastTable) || (combos && comboPossible(card, view.hand, view.rules))
    if (lift && this.selected !== cardId) return this.select(cardId)
    this.select(null)

    if (this.passing(view)) return this.send({ type: 'holiPass', cardId })

    const action = await this.playAction(cardId, spotOf(button, this.angleOf(button)), () => button.classList.add('is-dragged'))
    if (action) this.send(action)
    this.putAway(cardId)
  }

  private selection(view: PlayerView): Card[] {
    return [this.selected!, ...this.extra].map((id) => view.hand.find((c) => c.id === id)).filter((c): c is Card => !!c)
  }

  // Can this card join the lifted ones · a twin for a pair, or the next number up or down for a run
  private canAdd(view: PlayerView, cardId: number): boolean {
    const card = view.hand.find((c) => c.id === cardId)
    const chosen = this.selection(view)
    if (!card || isWild(card) || !chosen.length) return false
    const rules = view.rules
    const first = chosen[0]
    if (rules.pairs && chosen.length === 1 && card.kind === first.kind && card.colour === first.colour && card.value === first.value) return true
    if (!rules.rangoli) return false
    // Your cards of that colour, in one unbroken line with everything picked · it needs three, and one of its two ends has to fit on the pile.
    // So a card is only offered when it leads to a run you can really play
    const all = [...chosen, card]
    if (all.some((c) => c.kind !== 'number' || c.colour !== card.colour)) return false
    const low = Math.min(...all.map((c) => c.value!)), high = Math.max(...all.map((c) => c.value!))
    if (high - low !== all.length - 1 || new Set(all.map((c) => c.value)).size !== all.length) return false
    const held = (value: number) => all.find((c) => c.value === value) ?? view.hand.find((c) => c.kind === 'number' && c.colour === card.colour && c.value === value)
    const lows = [low], highs = [high]
    while (held(lows[lows.length - 1] - 1)) lows.push(lows[lows.length - 1] - 1)
    while (held(highs[highs.length - 1] + 1)) highs.push(highs[highs.length - 1] + 1)
    return lows.some((a) => highs.some((b) => b - a >= 2 && [a, b].some((end) => view.playable.includes(held(end)!.id))))
  }

  // With a card picked, the ones that can join it say so · the same question a tap asks, so a mark never promises what a tap won't do
  private markAdds(): void {
    const view = this.view && this.seen(), hand = this.root.querySelector<HTMLElement>('[data-hand]')
    if (!view || !hand) return
    const asks = this.selected !== null && this.combining(view)
    let some = false
    for (const button of hand.querySelectorAll<HTMLElement>('.hand__card')) {
      const id = Number(button.dataset.card), can = asks && id !== this.selected && !this.extra.includes(id) && this.canAdd(view, id)
      some ||= can
      button.classList.toggle('can-add', can)
      const label = button.getAttribute('aria-label')?.replace(' · can be added', '') ?? ''
      button.setAttribute('aria-label', can ? `${label} · can be added` : label)
    }
    hand.classList.toggle('is-adding', some || (asks && this.extra.length > 0))
  }

  private combining(view: PlayerView): boolean {
    return (view.rules.rangoli || view.rules.pairs) && view.turn === this.me && !view.holi && !view.winner && view.drawnCardId === null
  }

  private comboReady(view: PlayerView): boolean {
    return comboOrder(this.selection(view), view.rules, (c) => view.playable.includes(c.id)) !== null
  }

  private async playCombo(): Promise<void> {
    const view = this.view!
    const order = comboOrder(this.selection(view), view.rules, (c) => view.playable.includes(c.id))
    if (!order) return
    const action: Action = { type: 'playMany', cardIds: order.map((c) => c.id) }
    const last = order[order.length - 1]
    if (view.rules.sevenZero && last.kind === 'number' && last.value === 7 && view.hand.length > order.length) {
      const target = await this.pickPlayer()
      if (!target) return
      action.target = target
    }
    this.select(null)
    this.send(action)
  }

  // Builds the play · asks for a colour on wilds and who to swap with on 7s · null if the player backs out
  // A wild opens from where it is · by the time this answers it lies on the pile, or is back in your hand
  private async playAction(cardId: number, from?: Spot, lifted?: () => void): Promise<Action | null> {
    const view = this.view!
    const card = view.hand.find((c) => c.id === cardId)
    if (!card) return null
    const action: Action = { type: 'play', cardId }
    if (isWild(card)) {
      const colour = await this.pickColour(card, from, lifted)
      if (!colour) return null
      action.colour = colour
    }
    if (view.rules.sevenZero && card.kind === 'number' && card.value === 7 && view.hand.length > 1) {
      const target = await this.pickPlayer()
      if (!target) return null
      action.target = target
    }
    return action
  }

  // ─── Reactions ───────────────────────────────────────────────

  private toggleTray(): void {
    if (this.root.querySelector('.tray')) return this.closeTray()
    if (!this.link.react) return
    const faces = REACTIONS.filter((r) => !PHRASES.includes(r))
    const tray = el(`
      <div class="tray" role="menu" aria-label="Reactions">
        <div class="tray__faces">${faces.map((r) => `<button class="tray__face" role="menuitem" data-reaction="${r}">${reactionHTML(r)}</button>`).join('')}</div>
        <div class="tray__phrases">${PHRASES.map((r) => `<button class="tray__phrase" role="menuitem" data-reaction="${r}">${reactionHTML(r)}</button>`).join('')}</div>
      </div>`)
    $(this.root, '[data-me]').append(tray)
    if (Date.now() - this.reactedAt < REACTION_COOLDOWN) tray.classList.add('is-cooling')
  }

  private closeTray(): void {
    this.root.querySelector('.tray')?.remove()
  }

  private sendReaction(reaction: Reaction): void {
    this.closeTray()
    if (Date.now() - this.reactedAt < REACTION_COOLDOWN) return
    this.reactedAt = Date.now()
    this.link.react?.(this.me, reaction)
  }

  // A reaction rises from the sender's avatar and fades out
  private showReaction(from: string, reaction: Reaction): void {
    if (!prefs.settings.showReactions) return
    const anchor = from === this.me
      ? this.root.querySelector('.me__avatar')
      : this.root.querySelector(`[data-seat="${from}"] .seat__avatar`)
    const box = anchor?.getBoundingClientRect()
    if (!box) return

    const bubble = el(`<div class="reaction-float ${from === this.me ? '' : 'reaction-float--theirs'}" aria-live="polite" aria-label="${esc(this.name(from))}: ${REACTION_TEXT[reaction]}">${reactionHTML(reaction)}</div>`)
    bubble.style.top = `${box.top}px`
    this.root.append(bubble)
    // Kept fully on screen, even when the avatar sits at the very edge
    const half = bubble.offsetWidth / 2 + 8
    bubble.style.left = `${Math.min(window.innerWidth - half, Math.max(half, box.left + box.width / 2))}px`
    audio.play('pop')

    const rise = from === this.me ? -70 : 46
    const still = reducedMotion()
    bubble.animate(
      still
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
        : [
            { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 },
            { transform: `translate(-50%, calc(-50% + ${rise * 0.4}px)) scale(1.1)`, opacity: 1, offset: 0.15 },
            { transform: `translate(-50%, calc(-50% + ${rise * 0.8}px)) scale(1)`, opacity: 1, offset: 0.8 },
            { transform: `translate(-50%, calc(-50% + ${rise}px)) scale(0.95)`, opacity: 0 },
          ],
      { duration: 2200, easing: 'ease-out', fill: 'forwards' },
    ).onfinish = () => bubble.remove()
  }

  private select(cardId: number | null, extra: number[] = []): void {
    this.selected = cardId
    this.extra = cardId === null ? [] : extra
    for (const button of this.root.querySelectorAll<HTMLElement>('[data-hand] .hand__card')) {
      const id = Number(button.dataset.card)
      const on = id === cardId || this.extra.includes(id)
      // A small tip and settle as the card lifts, like the drag tilt
      if (on && !button.classList.contains('is-selected') && !reducedMotion()) {
        button.querySelector('.card')?.animate(
          [{ transform: 'perspective(700px) rotateX(0deg) scale(1)' }, { transform: 'perspective(700px) rotateX(16deg) rotateY(-5deg) scale(1.06)', offset: 0.45 }, { transform: 'perspective(700px) rotateX(7deg) scale(1.03)' }],
          { duration: 360, easing: motion.ease },
        )
      }
      button.classList.toggle('is-selected', on)
    }
    this.markAdds()
    const view = this.view && this.seen()
    if (view) this.paint($(this.root, '[data-actions]'), this.actionsHTML(view, view.turn === this.me && !view.winner && !view.holi))
    this.holiHints()
  }

  private send(action: Action): void {
    const result = this.link.dispatch(this.me, action)
    if (!result.ok) return this.toast(result.reason)
    // Auto-call · solo games only, once a play leaves you holding one card
    if (this.solo && prefs.settings.autoCall && (action.type === 'play' || action.type === 'playMany')) {
      setTimeout(() => {
        const me = this.view?.players.find((p) => p.id === this.me)
        if (me && me.count === 1 && !me.calledLast && !this.view?.winner) this.link.dispatch(this.me, { type: 'callLast' })
      }, 0)
    }
  }

  private async pickColour(card: Card, from?: Spot, lifted?: () => void): Promise<Colour | null> {
    const pile = $(this.root, '[data-discard]')
    // Where its place in your hand is before the hand makes room
    const held = this.handCard(card.id), home = spotOf(held, this.angleOf(held))
    this.picking = true
    // One that's still waiting for the pile makes way
    this.opened?.remove()
    const open = (this.opened = openCard(this.root, card, from ?? home ?? { x: window.innerWidth / 2, y: window.innerHeight, w: 80, a: 0 }))
    lifted?.()
    const colour = await open.picked
    const down = spotOf(pile)
    // Where the big sign of that colour stands once it's up
    const shape = colour ? this.root.querySelector<HTMLElement>(`.scene__shape--${colour}`) : null, big = shape?.getBoundingClientRect()
    const sign = big?.width ? { x: big.left + big.width / 2, y: big.top + big.height / 2 - (this.root.dataset.colour === colour ? 0 : big.height * 0.3), w: big.width, place: $(this.root, '[data-arena]') } : undefined
    await open.fold(colour && down ? { x: down.x + pileX(card.id), y: down.y + pileY(card.id), w: down.w, a: pileTilt(card.id) } : (home ?? down), sign)
    this.picking = false
    // It's there already, so it doesn't fly again
    if (colour) this.dropped = card.id
    return colour
  }

  // Takes the opened card away · in a room it waits a moment, until the pile really has the card
  private putAway(cardId?: number): void {
    const open = this.opened
    if (!open) return
    if (cardId !== undefined && this.dropped === cardId) {
      this.after(900, () => {
        if (this.opened !== open) return
        this.dropped = null
        this.putAway()
      })
      return
    }
    this.opened = null
    open.remove()
    this.root.querySelectorAll('.is-dragged').forEach((e) => e.classList.remove('is-dragged'))
  }

  private pickPlayer(): Promise<string | null> {
    const others = this.view!.players.filter((p) => p.id !== this.me)
    return this.overlay<string>(
      'Swap hands with',
      `<div class="choices">${others
        .map((p) => `<button class="choice" data-value="${p.id}"><span class="choice__who">${avatarHTML(p.avatar)}${esc(p.name)}</span><span class="choice__meta">${p.count} cards</span></button>`)
        .join('')}</div>`,
    )
  }

  private confirmLeave(): void {
    const note = !this.link.online
      ? 'You can continue it later from the home screen.'
      : this.link.canControl
        ? 'This ends the room for everyone.'
        : 'You can rejoin with the same code while the game is still on.'
    void this.overlay<string>(
      'Leave this game?',
      `<p class="overlay__text">${note}</p>
       <div class="overlay__row"><button class="btn btn--primary" data-value="leave">Leave</button></div>`,
    ).then((value) => {
      if (value === 'leave') this.onLeave()
    })
  }

  private openSettings(): void {
    this.picking = true
    const sheet = el(`
      <div class="overlay" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="sheet sheet--solid sheet--tall">
          <h2 class="sheet__title">Settings</h2>
          <button class="btn btn--ghost" data-close>Done</button>
        </div>
      </div>`)
    const panel = settingsPanel()
    sheet.querySelector('.sheet__title')!.after(panel)
    const close = () => {
      this.picking = false
      closeSheet(sheet)
      this.link.setBotSpeed?.(speedFactor())
      this.render()
    }
    sheet.addEventListener('click', (event) => {
      if (event.target === sheet || (event.target as HTMLElement).closest('[data-close]')) close()
    })
    this.root.append(sheet)
  }

  // A sheet that resolves with the chosen value, or null if dismissed
  private overlay<T extends string>(title: string, body: string): Promise<T | null> {
    this.picking = true
    const sheet = el(`
      <div class="overlay" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet">
          <h2 class="sheet__title">${esc(title)}</h2>
          ${body}
          <button class="btn btn--ghost" data-value="">Cancel</button>
        </div>
      </div>`)
    this.root.append(sheet)

    return new Promise((resolve) => {
      const finish = (value: string | null) => {
        this.picking = false
        closeSheet(sheet)
        window.removeEventListener('keydown', keys, true)
        resolve(value ? (value as T) : null)
      }
      // Number keys pick an option, Escape cancels
      const keys = (event: KeyboardEvent) => {
        if (event.key === 'Escape') return finish(null)
        const options = [...sheet.querySelectorAll<HTMLElement>('[data-value]')].filter((b) => b.dataset.value)
        const pick = options[Number(event.key) - 1]
        if (pick) {
          event.stopPropagation()
          finish(pick.dataset.value!)
        }
      }
      window.addEventListener('keydown', keys, true)
      sheet.addEventListener('click', (event) => {
        const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-value]')
        if (!hit && event.target !== sheet) return
        finish(hit?.dataset.value ?? null)
      })
    })
  }

  private showResults(skipped = false): void {
    if (this.resultsTimer) clearTimeout(this.resultsTimer)
    this.resultsTimer = null
    const opened = Date.now()
    const view = this.view!
    const match = this.match!
    const points = view.rules.mode === 'points'
    const matchOver = match.matchWinner !== null
    const title = this.winText(view, points ? (matchOver ? 'match' : 'round') : null)
    const winTeam = view.players.find((p) => p.id === view.winner)!.team

    // In Jodi each row is a pair · both partners share one score
    const rows = view.jodi
      ? [...new Set(view.players.map((p) => p.team))].map((team) => {
          const pair = view.players.filter((p) => p.team === team)
          return {
            win: team === winTeam,
            score: match.scores[pair[0].id] ?? 0,
            who: `<span class="duo">${pair.map((p) => avatarHTML(p.avatar)).join('')}</span>${esc(pair.map((p) => (p.id === this.me ? 'You' : p.name)).join(' and '))}`,
          }
        })
      : view.players.map((p) => ({ win: p.id === view.winner, score: match.scores[p.id] ?? 0, who: `${avatarHTML(p.avatar)}${esc(p.id === this.me ? 'You' : p.name)}` }))

    // A single round has no scores, so the rows say who came close
    const left = view.jodi
      ? []
      : view.players.filter((p) => p.id !== view.winner).sort((a, b) => a.count - b.count).map((p) => ({ win: false, who: `${avatarHTML(p.avatar)}${esc(p.id === this.me ? 'You' : p.name)}`, what: p.out ? 'Out' : `${p.count} ${p.count === 1 ? 'card' : 'cards'}` }))
    const list = points
      ? rows.sort((a, b) => b.score - a.score).map((r) => ({ win: r.win, who: r.who, what: `${r.win ? `<em>+${match.lastRoundPoints}</em> ` : ''}${r.score}` }))
      : left
    const scores = list.length
      ? `<ol class="scores ${list.length > 5 && !view.jodi ? 'scores--two' : ''}" style="--rows: ${Math.ceil(list.length / 2)}">${list.map((r) => `<li class="${r.win ? 'is-winner' : ''}"><span class="choice__who">${r.who.replace(/(<\/svg>|<\/span>)([^<]+)$/, '$1<span class="scores__name">$2</span>')}</span><span class="scores__what">${r.what}</span></li>`).join('')}</ol>`
      : ''

    // A Jodi win shows both partners, and how the round ended
    const champions = view.players.filter((p) => p.team === winTeam).map((p) => standingHTML(p.avatar))
    const how = this.winHow(view) ?? `The last card was ${isWild(view.top) ? 'a ' : ''}${cardLabel(view.top)}`

    let next = points && !matchOver
      ? '<button class="btn btn--primary" data-result="next">Next round</button>'
      : '<button class="btn btn--primary" data-result="again">Play again</button>'
    if (this.link.toLobby) next += '<button class="btn" data-result="lobby">Back to the lobby</button>'
    if (!this.link.canControl) next = '<p class="waiting">Waiting for the host</p>'

    // The daily deal · one counted try, so the result and a way to share it replace Play again
    const daily = this.daily ? dailyToday() : null
    if (this.daily) {
      next = daily
        ? `<p class="daily-result">${daily.won ? `Won in ${daily.turns} ${daily.turns === 1 ? 'turn' : 'turns'}` : 'Not today · try again tomorrow'} · ${dailyStreak()}-day streak</p><button class="btn btn--primary" data-result="share">Share</button>`
        : ''
    }

    const sheet = el(`
      <div class="overlay overlay--results place-${view.currentColour}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="result">
          ${skyHTML(view.top, view.currentColour, champions)}
          <div class="result__ground"><div class="result__body">
            <div class="result__head">
              ${view.grand ? `<span class="grand-tag">${shapeHTML(view.currentColour)}Grand finish · points ×2</span>` : ''}
              <h2 class="sheet__title sheet__title--big">${esc(title)}</h2>
              <p class="result-how">${esc(how)}</p>
            </div>
            ${scores}
            <div class="result__next">${next}<button class="btn btn--ghost" data-result="home">${this.link.online ? 'Leave room' : 'Home'}</button></div>
          </div></div>
        </div>
      </div>`)

    sheet.addEventListener('click', (event) => {
      // The second half of a double tap shouldn't start the next round
      if (skipped && Date.now() - opened < 350) return
      const choice = (event.target as HTMLElement).closest<HTMLElement>('[data-result]')?.dataset.result
      if (choice === 'next') this.link.nextRound()
      if (choice === 'again') this.link.newMatch()
      if (choice === 'lobby') this.link.toLobby?.()
      if (choice === 'home') this.onLeave()
      if (choice === 'share' && daily) void shareDaily(daily, dailyStreak()).then((note) => note && this.toast(note))
    })
    this.root.append(sheet)
    settleSky(sheet, view.currentColour)
    arrive(sheet, this.root)
  }

  // "You win", "Meera wins the round", "You and Meera won the match"
  private winText(view: PlayerView, what: 'round' | 'match' | null = null): string {
    const winner = view.winner!
    const suffix = what ? ` the ${what}` : ''
    if (view.jodi) {
      const partner = this.partnerOf(view, winner)
      const names = [winner, partner].filter((id): id is string => !!id)
      names.sort((a, b) => (a === this.me ? -1 : b === this.me ? 1 : 0))
      return `${names.map((id) => this.name(id)).join(' and ')} won${suffix}`
    }
    return `${this.name(winner)} ${winner === this.me ? 'win' : 'wins'}${suffix}`
  }

  // One line on how the round ended · who went out, and what the others were left holding
  private winHow(view: PlayerView): string | null {
    const winner = view.players.find((p) => p.id === view.winner)
    if (!winner) return null
    const knockedOut = winner.count > 0
    if (!view.jodi) return knockedOut ? 'Everyone else was knocked out by Daya' : null
    const others = view.players.filter((p) => p.team !== winner.team)
    const left = others.reduce((sum, p) => sum + p.count, 0)
    const went = knockedOut ? 'The other jodis were knocked out by Daya' : `${this.name(winner.id)} played ${winner.id === this.me ? 'your' : 'their'} last card`
    return knockedOut ? went : `${went} · ${others.length > 2 ? 'the others' : `Jodi ${this.jodiNumber(view, others[0].team)}`} had ${left} ${left === 1 ? 'card' : 'cards'} left`
  }

  // ─── Turn alert ───────────────────────────────────────────────

  private turnAlert(view: PlayerView): void {
    const turn = view.winner ? null : view.turn
    const becameMine = turn === this.me && this.lastTurn !== this.me && this.lastTurn !== null
    this.lastTurn = turn
    if (!becameMine || !prefs.settings.turnAlert) return

    // Once the card before it has settled
    audio.play('turn', { after: 0.16 })
    if (document.hidden) document.title = `● Your turn · ${TITLE}`
    void buzz()
  }

  // ─── Animation and the move log ───────────────────────────────

  private snapshot(): Snapshot {
    const cards = new Map<number, Spot>()
    const seats = new Map<string, Spot>()
    if (!this.view) return { cards, seats }
    this.root.querySelectorAll<HTMLElement>('[data-hand] .hand__card').forEach((b) => {
      const spot = spotOf(b, this.angleOf(b))
      if (spot) cards.set(Number(b.dataset.card), spot)
    })
    for (const player of this.view.players) {
      const spot = this.seatSpot(player.id)
      if (spot) seats.set(player.id, spot)
    }
    // A back you dragged to your hand deals from where you let it go
    const draw = this.dropOrigin ?? spotOf(this.root.querySelector<HTMLElement>('.pile--draw .card'))
    this.dropOrigin = null
    return { cards, seats, draw }
  }

  // ─── Drag and drop ───────────────────────────────────────────

  private pressStart(event: PointerEvent): void {
    if (event.button !== 0 || this.picking || this.dealing || !this.view || this.drag) return
    const target = event.target as HTMLElement
    const card = target.closest<HTMLElement>('[data-hand] .hand__card')
    const pile = target.closest<HTMLElement>('.pile--draw')
    const source = card ?? pile
    if (!source) return
    this.drag = {
      kind: card ? 'card' : 'pile',
      cardId: card ? Number(card.dataset.card) : null,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      source,
      ghost: null,
      offsetX: 0,
      offsetY: 0,
      tilt: 0,
      tiltX: 0,
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      frame: 0,
    }
  }

  private pressMove(event: PointerEvent): void {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_START) return
      this.beginDrag(drag, event)
      if (!drag.ghost) return
    }
    event.preventDefault()
    drag.targetX = event.clientX - drag.offsetX
    drag.targetY = event.clientY - drag.offsetY
    this.markDropTarget(this.dropTarget(drag, event.clientX, event.clientY))
  }

  private beginDrag(drag: Drag, event: PointerEvent): void {
    const visual = drag.source.querySelector<HTMLElement>('.card')
    if (!visual) return
    // The card's own size and middle · its bounding box is bigger while it's tilted
    const angle = this.angleOf(drag.kind === 'card' ? drag.source : null)
    const spot = spotOf(visual, angle)!
    const height = spot.w * 1.4
    const rect = { left: spot.x - spot.w / 2, top: spot.y - height / 2, width: spot.w, height }
    drag.offsetX = event.clientX - rect.left
    drag.offsetY = event.clientY - rect.top
    // The lifted card · lift (scale) wraps tilt (3D turn), with a soft shadow on the table beneath it
    const ghost = el(`<div class="drag-ghost"><div class="drag-lift"><div class="drag-tilt">${drag.kind === 'card' ? visual.outerHTML : backHTML()}<span class="drag-sheen"></span></div></div><div class="drag-shadow"></div></div>`)
    ghost.style.width = `${rect.width}px`
    ghost.style.setProperty('--ghost-w', `${rect.width}px`)
    drag.x = drag.targetX = rect.left
    drag.y = drag.targetY = rect.top
    drag.targetX = event.clientX - drag.offsetX
    drag.targetY = event.clientY - drag.offsetY
    ghost.style.transform = `translate(${rect.left}px, ${rect.top}px)`
    this.root.append(ghost)
    drag.ghost = ghost
    // The card lifts off the table · a gentle grow and a softening shadow
    if (!reducedMotion()) ghost.firstElementChild!.animate([{ transform: `rotate(${angle}deg) scale(1)` }, { transform: 'rotate(0deg) scale(1.06)' }], { duration: 240, easing: EASE.spring, fill: 'forwards' })
    const tilt = ghost.querySelector<HTMLElement>('.drag-tilt')!
    const sheen = ghost.querySelector<HTMLElement>('.drag-sheen')!
    const shadow = ghost.querySelector<HTMLElement>('.drag-shadow')!
    shadow.style.width = `${rect.width}px`
    shadow.style.height = `${rect.height}px`
    const dragged = drag.kind === 'card' ? this.view?.hand.find((c) => c.id === drag.cardId) : undefined
    if (dragged) followDrag(ghost, dragged.colour ?? 'wild', () => (this.drag === drag ? { x: drag.x + rect.width / 2, y: drag.y + rect.height / 2, w: rect.width } : null))
    const follow = () => {
      const still = reducedMotion()
      drag.x += (drag.targetX - drag.x) * (still ? 1 : 0.32)
      drag.y += (drag.targetY - drag.y) * (still ? 1 : 0.32)
      // The card turns in 3D with the movement · the leading edge dips away, and it levels out when you hold still
      const turnY = still ? 0 : Math.max(-MAX_TURN, Math.min(MAX_TURN, (drag.targetX - drag.x) * 1.1))
      const turnX = still ? 0 : Math.max(-MAX_TURN * 0.85, Math.min(MAX_TURN * 0.85, -(drag.targetY - drag.y) * 1.0))
      drag.tilt += (turnY - drag.tilt) * 0.2
      drag.tiltX += (turnX - drag.tiltX) * 0.2
      ghost.style.transform = `translate(${drag.x.toFixed(1)}px, ${drag.y.toFixed(1)}px)`
      tilt.style.transform = `perspective(600px) rotateX(${drag.tiltX.toFixed(2)}deg) rotateY(${drag.tilt.toFixed(2)}deg)`
      // A faint sheen slides across the face as it turns, and the shadow shifts away from the tilt
      sheen.style.setProperty('--sheen', `${(-drag.tilt * 2.2).toFixed(1)}%`)
      shadow.style.transform = `translate(${(10 - drag.tilt * 0.35).toFixed(1)}px, ${(20 + drag.tiltX * 0.3).toFixed(1)}px)`
      drag.frame = requestAnimationFrame(follow)
    }
    drag.frame = requestAnimationFrame(follow)
    drag.source.classList.add('is-dragged')
    this.select(null)
    this.closeTray()
    try {
      this.root.setPointerCapture(drag.pointerId)
    } catch {
      // Some browsers refuse capture on synthetic events · the drag still works without it
    }
  }

  // Where a drop would go · your card onto the middle of the table, or the draw pile into your hand
  private dropTarget(drag: Drag, x: number, y: number): 'pile' | 'hand' | null {
    if (drag.kind === 'card') {
      const pile = this.root.querySelector('[data-discard]')?.getBoundingClientRect()
      if (!pile) return null
      const cx = pile.left + pile.width / 2
      const cy = pile.top + pile.height / 2
      const reach = Math.max(pile.width * 1.6, Math.min(window.innerWidth, window.innerHeight) * 0.28)
      return Math.hypot(x - cx, y - cy) < reach ? 'pile' : null
    }
    const hand = this.root.querySelector('[data-hand]')?.getBoundingClientRect()
    return hand && y > hand.top - 40 ? 'hand' : null
  }

  private markDropTarget(target: 'pile' | 'hand' | null): void {
    this.root.querySelector('[data-discard]')?.classList.toggle('is-drop-target', target === 'pile')
    this.root.querySelector('[data-hand]')?.classList.toggle('is-drop-target', target === 'hand')
  }

  private pressEnd(event: PointerEvent, cancelled: boolean): void {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    this.drag = null
    if (!drag.ghost) return // never moved far enough · the normal click handles it as a tap

    this.suppressClick = true
    setTimeout(() => (this.suppressClick = false), 0)
    this.markDropTarget(null)
    const ghost = drag.ghost
    const target = cancelled ? null : this.dropTarget(drag, event.clientX, event.clientY)
    const view = this.view

    const finish = () => {
      ghost.remove()
      this.root.querySelectorAll('.is-dragged').forEach((e) => e.classList.remove('is-dragged'))
    }

    cancelAnimationFrame(drag.frame)

    if (view && target === 'pile' && drag.cardId !== null && this.passing(view)) {
      this.send({ type: 'holiPass', cardId: drag.cardId })
    } else if (view && target === 'pile' && drag.cardId !== null && view.playable.includes(drag.cardId)) {
      void this.dropOnPile(drag, ghost, finish)
      return
    }
    if (view && target === 'hand' && drag.kind === 'pile' && view.turn === this.me && view.drawnCardId === null && !view.winner) {
      // The back straightens up as it reaches your hand, then the drawn cards fly in from there
      this.glide(ghost, { x: drag.x + ghost.offsetWidth / 2, y: drag.y + ghost.offsetWidth * 0.7, w: ghost.offsetWidth, a: 0 }, 140).then(() => {
        this.dropOrigin = { x: drag.x + ghost.offsetWidth / 2, y: drag.y + ghost.offsetWidth * 0.7, w: ghost.offsetWidth, a: 0 }
        finish()
        this.act('draw')
        setTimeout(() => (this.dropOrigin = null), 2000)
      })
      return
    }

    // Not a valid drop · the card glides back to where it came from
    if (target === 'pile' && drag.cardId !== null) this.toast("That card doesn't match")
    this.glideHome(drag, ghost, finish)
  }

  private glideHome(drag: Drag, ghost: HTMLElement, finish: () => void): void {
    const button = drag.cardId !== null ? this.handCard(drag.cardId) : null
    const home = spotOf(drag.cardId !== null ? button : this.root.querySelector<HTMLElement>('.pile--draw .card'), this.angleOf(button))
    if (!home) return finish()
    void this.glide(ghost, home, motion.flyDuration, EASE.spring).then(finish)
  }

  // Your card settles onto the pile · it takes the pile's size and its own resting tilt on the way, so nothing jumps
  private async dropOnPile(drag: Drag, ghost: HTMLElement, finish: () => void): Promise<void> {
    // A wild opens right where you let go of it. A 7 waits under the picker while you choose
    const held: Spot = { x: drag.x + ghost.offsetWidth / 2, y: drag.y + ghost.offsetWidth * 0.7, w: ghost.offsetWidth, a: 0 }
    const action = await this.playAction(drag.cardId!, held, () => (ghost.style.opacity = '0'))
    if (this.opened) {
      ghost.remove()
      if (action) this.send(action)
      return this.putAway(drag.cardId!)
    }
    if (!action) return this.glideHome(drag, ghost, finish)
    const pile = spotOf($(this.root, '[data-discard]'))
    const id = drag.cardId!
    if (pile) await this.glide(ghost, { x: pile.x + pileX(id), y: pile.y + pileY(id), w: pile.w, a: pileTilt(id) }, motion.flyDuration * 0.7, motion.ease)
    this.dropped = id
    finish()
    this.send(action)
  }

  // Moves the dragged card to a place, taking its size and tilt on the way
  private glide(ghost: HTMLElement, to: Spot, duration: number, easing = motion.ease): Promise<void> {
    if (reducedMotion()) return Promise.resolve()
    const lift = ghost.querySelector<HTMLElement>('.drag-lift')!
    const tilt = ghost.querySelector<HTMLElement>('.drag-tilt')!
    const shadow = ghost.querySelector<HTMLElement>('.drag-shadow')!
    const width = ghost.offsetWidth
    const from = ghost.style.transform
    const end = `translate(${to.x - width / 2}px, ${to.y - width * 0.7}px)`
    ghost.style.transform = end
    const flat = 'perspective(600px) rotateX(0deg) rotateY(0deg)'
    const tiltFrom = tilt.style.transform || flat
    tilt.style.transform = flat
    const options = { duration, easing }
    const lifted = getComputedStyle(lift).transform
    lift.getAnimations().forEach((a) => a.cancel())
    return Promise.all([
      ghost.animate([{ transform: from }, { transform: end }], options).finished,
      tilt.animate([{ transform: tiltFrom }, { transform: flat }], options).finished,
      lift.animate([{ transform: lifted }, { transform: `rotate(${to.a}deg) scale(${to.w / width})` }], { ...options, fill: 'forwards' }).finished,
      shadow.animate([{ opacity: 1 }, { opacity: 0 }], { ...options, fill: 'forwards' }).finished,
    ]).then(() => undefined, () => undefined)
  }

  // Your cards leave the pile face down one at a time, turn over on the way and settle into the arc
  private deal(): void {
    const from = spotOf(this.root.querySelector<HTMLElement>('.pile--draw .card'))
    const mine = [...this.root.querySelectorAll<HTMLElement>('[data-hand] .hand__card')]
    if (!this.view || !from || reducedMotion()) {
      this.airborne.clear()
      for (const button of mine) button.style.opacity = ''
      return
    }
    this.dealing = true
    const faces = new Map(this.view.hand.map((c) => [c.id, c]))
    mine.forEach((button, i) => {
      const id = Number(button.dataset.card)
      const card = faces.get(id)
      // Played before the dealing even began · it's on its way to the pile already
      if (!card) return this.touchDown(id)
      const delay = i * DEAL_STEP
      setTimeout(() => audio.play('deal'), delay)
      fly({ from, to: spotOf(button, this.angleOf(button)), html: cardHTML(card), turn: 'up', delay, onLand: () => this.touchDown(id) })
    })
    setTimeout(() => (this.dealing = false), mine.length * DEAL_STEP + motion.flyDuration + 40)
  }

  // A card has reached your hand
  private touchDown(id: number): void {
    this.airborne.delete(id)
    const button = this.handCard(id)
    if (button) button.style.opacity = ''
  }

  // The end of a round · bigger when it ends a match that was played to a score
  private celebrate(winner: string): void {
    const view = this.view
    if (!view?.winner) return
    this.ending = finish({
      root: this.root,
      card: view.top,
      colour: view.currentColour,
      mine: this.isMyWin(winner),
      match: view.rules.mode === 'points' && !!this.match?.matchWinner,
    })
  }

  // You don't have to watch it to the end
  private skipEnding(): boolean {
    if (!this.view?.winner || !this.resultsTimer || Date.now() < this.skipFrom) return false
    this.ending?.skip()
    this.showResults(true)
    return true
  }

  // The bigger moment is for you, or for your side in Jodi
  private isMyWin(winner: string): boolean {
    const view = this.view
    if (winner === this.me) return true
    if (!view?.jodi) return false
    const team = (id: string) => view.players.find((p) => p.id === id)?.team
    return team(winner) !== undefined && team(winner) === team(this.me)
  }

  private seatEl(id: string): HTMLElement | null {
    return id === this.me ? this.root.querySelector<HTMLElement>('[data-me]') : this.root.querySelector<HTMLElement>(`[data-seat="${id}"]`)
  }

  private animate(events: GameEvent[], before: Snapshot, leaves: number, lands: number, told: number): void {
    const notes: string[] = []
    // One sound for each kind of moment, however often it happens at once
    const sounds = new Map<Parameters<typeof audio.play>[0], Parameters<typeof audio.play>[1]>()
    const plays = events.filter((e) => e.type === 'play')
    // What a card does comes after it has landed · the draws, the skip, the notes and the sounds
    let drawDelay = lands

    for (const event of events) {
      switch (event.type) {
        case 'play': {
          if (event.jumpIn) notes.push(`${this.name(event.playerId)} jumped in`)
          const card = event.card
          const node = this.root.querySelector<HTMLElement>(`[data-discard] [data-pile="${card.id}"]`)
          const landed = () => {
            if (!node) return
            node.style.opacity = ''
            settle(node)
          }
          if (this.dropped === card.id || reducedMotion()) audio.play('drop')
          if (this.dropped === card.id) {
            landed()
            break
          }
          // A run or a pair · the cards fly in one after another, and each stays where it lands
          const delay = leaves + plays.indexOf(event) * COMBO_STEP
          const mine = event.playerId === this.me
          // You hear it slide while it flies, and lie down as it touches the pile
          if (!reducedMotion()) setTimeout(() => audio.play('play'), Math.max(0, delay + motion.flyDuration - SLIDE_IN * 1000))
          if (node && !reducedMotion()) node.style.opacity = '0'
          const pile = spotOf($(this.root, '[data-discard]'))
          fly({
            from: mine ? before.cards.get(card.id) : before.seats.get(event.playerId),
            to: node ? spotOf(node, pileTilt(card.id)) : pile,
            html: cardHTML(card),
            turn: mine ? null : 'up',
            trail: card.colour,
            delay,
            onLand: landed,
          })
          break
        }
        case 'draw': {
          sounds.set(event.count > 1 && event.reason !== 'turn' ? 'hit' : 'draw', { count: event.count })
          if (event.playerId === this.me) {
            // Your hand opens up for them once the card that sent them has landed
            if (!reducedMotion()) for (const card of event.cards) this.airborne.add(card.id)
            const first = drawDelay
            drawDelay += event.cards.length * 70
            this.after(told, () => {
              event.cards.forEach((card, i) => {
                const button = this.handCard(card.id)
                const delay = first - lands + i * 70
                // Knocked out without the held hand (motion off) · fly to where the hand was
                if (!button) {
                  this.airborne.delete(card.id)
                  if (!this.outHold) fly({ from: before.draw, to: this.seatSpot(this.me), delay })
                } else if (!reducedMotion()) {
                  button.style.opacity = '0'
                  fly({ from: before.draw, to: spotOf(button, this.angleOf(button)), html: cardHTML(card), turn: 'up', delay, onLand: () => this.touchDown(card.id) })
                }
              })
            })
          } else {
            for (let i = 0; i < Math.min(event.count, 6); i++) {
              fly({ from: before.draw, to: this.seatSpot(event.playerId), delay: drawDelay, fade: true })
              drawDelay += 70
            }
          }
          if ((event.reason === 'penalty' || event.reason === 'catch' || event.reason === 'challenge') && event.count >= 2) {
            drawHit(() => this.seatEl(event.playerId), event.count, lands + 120)
          }
          if (event.reason === 'penalty' && event.count >= 2) {
            notes.push(`${this.name(event.playerId)} ${event.playerId === this.me ? 'draw' : 'draws'} ${event.count}`)
          }
          break
        }
        case 'out': {
          // Daya · the cards go back into the deck once the drawing has played out
          const wait = event.playerId === this.me && this.outHold ? Math.max(0, this.outHold.until - Date.now()) : reducedMotion() ? 0 : drawDelay + motion.flyDuration
          const pile = spotOf(this.root.querySelector<HTMLElement>('.pile--draw .card'))
          if (!reducedMotion()) for (let i = 0; i < 8; i++) fly({ from: this.seatSpot(event.playerId), to: pile, delay: wait + 120 + i * 45 })
          if (event.playerId === this.me) setTimeout(() => this.showOut(event.count), wait + 700)
          else setTimeout(() => this.seatEl(event.playerId)?.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { duration: 420, easing: motion.ease }), wait)
          break
        }
        case 'skip':
          sounds.set('skip', {})
          if (event.playerId === this.me) {
            this.after(lands, () => banner($(this.root, '[data-status]'), 'Your turn was skipped'))
          } else {
            this.after(lands, () => dimSeat(this.seatEl(event.playerId)))
          }
          break
        case 'reverse':
          sounds.set('reverse', {})
          notes.push('Reverse')
          break
        case 'stack':
          notes.push(`Stacked to +${event.total}`)
          break
        case 'colour':
          sounds.set('wild', { colour: event.colour })
          if (event.playerId !== this.me) notes.push(`${this.name(event.playerId)} picked ${COLOUR_NAME[event.colour]}`)
          break
        case 'call':
          sounds.set('call', {})
          pulse(this.seatEl(event.playerId))
          if (event.playerId !== this.me) notes.push(`${this.name(event.playerId)} called ${CALL}`)
          break
        case 'catch':
          sounds.set('catch', {})
          shake(this.seatEl(event.playerId))
          notes.push(`${this.name(event.byId)} caught ${event.playerId === this.me ? 'you' : this.name(event.playerId)} · +2`)
          break
        case 'challenge':
          notes.push(
            event.guilty
              ? `Caught bluffing · ${this.name(event.offenderId)} ${event.offenderId === this.me ? 'draw' : 'draws'}`
              : `The +4 was fair · ${this.name(event.challengerId)} ${event.challengerId === this.me ? 'draw' : 'draws'} 6`,
          )
          break
        case 'swap':
          sounds.set('pass', {})
          notes.push(`${this.name(event.playerId)} swapped hands with ${event.withId === this.me ? 'you' : this.name(event.withId)}`)
          break
        case 'rotate':
          sounds.set('pass', {})
          notes.push('Every hand moved on')
          break
        case 'holiPass':
          sounds.set('pass', {})
          this.holiPass(event.moves, before)
          break
        case 'jodiPass':
          sounds.set('pass', {})
          this.jodiPassed(event, before)
          break
        case 'reshuffle':
          notes.push('Reshuffled the pile')
          break
        case 'win':
          sounds.set(this.isMyWin(event.playerId) ? 'win' : 'lose', {})
          this.skipFrom = Date.now() + lands + 250
          this.after(lands + 60, () => this.celebrate(event.playerId))
          break
        case 'start':
        case 'pass':
          break
      }
    }

    this.after(lands, () => {
      // A card settles before its jingle, and two at once follow each other, so cards and jingles never blur into one
      let after = plays.length ? 0.16 : 0
      for (const [sound, detail] of sounds) {
        audio.play(sound, { ...detail, after })
        after += sound === 'hit' ? 0.12 + Math.min(detail?.count ?? 1, 6) * 0.11 : 0.28
      }
      if (notes.length) this.toast(notes.slice(-2).join(' · '))
    })
  }

  private describe(event: GameEvent): string | null {
    const who = (id: string) => this.name(id)
    const you = (id: string) => id === this.me
    switch (event.type) {
      case 'start':
        return 'New round'
      case 'play':
        return `${who(event.playerId)} played ${isWild(event.card) ? cardLabel(event.card).toLowerCase() : cardLabel(event.card)}${event.jumpIn ? ' · jump-in' : ''}`
      case 'colour':
        return `${who(event.playerId)} picked ${COLOUR_NAME[event.colour]}`
      case 'draw':
        if (event.reason === 'turn') return `${who(event.playerId)} drew ${event.count === 1 ? 'a card' : `${event.count} cards`}`
        if (event.reason === 'penalty') return `${who(event.playerId)} took ${event.count}`
        return null
      case 'pass':
        return `${who(event.playerId)} passed`
      case 'skip':
        return `${who(event.playerId)} ${you(event.playerId) ? 'were' : 'was'} skipped`
      case 'reverse':
        return 'Direction reversed'
      case 'stack':
        return `Stacked to +${event.total}`
      case 'swap':
        return `${who(event.playerId)} swapped hands with ${you(event.withId) ? 'you' : who(event.withId)}`
      case 'rotate':
        return 'Every hand moved on'
      case 'call':
        return `${who(event.playerId)} called ${CALL}`
      case 'catch':
        return `${who(event.byId)} caught ${you(event.playerId) ? 'you' : who(event.playerId)} · +2`
      case 'challenge':
        return event.guilty ? `${who(event.challengerId)} caught a bluff` : `${who(event.challengerId)} lost a challenge · +6`
      case 'reshuffle':
        return 'Pile reshuffled'
      case 'jodiPass':
        return event.to === this.me ? `${who(event.from)} passed you ${event.card.id === -1 ? 'a card' : cardLabel(event.card)}` : `${who(event.from)} passed a card to ${event.to === this.me ? 'you' : this.name(event.to)}`
      case 'combo':
        return `${who(event.playerId)} played ${event.kind === 'run' ? `a run of ${event.count}` : 'a pair'}`
      case 'holi':
        return `Holi · everyone passes a card`
      case 'holiPass': {
        const got = event.moves.find((m) => m.to === this.me)
        return got && got.card.id !== -1 ? `Holi · ${who(got.from)} passed you ${cardLabel(got.card)}` : 'Holi · cards passed on'
      }
      case 'out':
        return `${who(event.playerId)} ${you(event.playerId) ? 'are' : 'is'} out · ${event.count} cards`
      case 'win':
        return `${who(event.playerId)} ${you(event.playerId) ? 'win' : 'wins'}`
    }
  }

  private toast(text: string): void {
    const toast = $(this.root, '[data-toast]')
    toast.textContent = text
    toast.classList.remove('is-shown')
    void toast.offsetWidth
    toast.classList.add('is-shown')
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => toast.classList.remove('is-shown'), 2400)
  }
}

const DEAL_STEP = 80

// How long a deal takes · the host waits this long before bots start, so nobody moves mid-deal
export function dealDuration(_players: number, handSize: number): number {
  if (!prefs.settings.animations) return 0
  return handSize * DEAL_STEP + motion.flyDuration + 300
}

export function speedFactor(): number {
  return prefs.settings.botSpeed === 'relaxed' ? 1.5 : prefs.settings.botSpeed === 'fast' ? 0.55 : 1
}

const colourOf = (c: Card) => (c.colour ? COLOUR_ORDER[c.colour] : 9)

function sortByColour(a: Card, b: Card): number {
  return colourOf(a) - colourOf(b) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.value ?? 0) - (b.value ?? 0) || a.id - b.id
}

function sortByNumber(a: Card, b: Card): number {
  return KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.value ?? 0) - (b.value ?? 0) || colourOf(a) - colourOf(b) || a.id - b.id
}
