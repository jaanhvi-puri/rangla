import { JODI_SIZES, type Rules } from '../engine/rules'
import { audio } from './audio'
import { avatarHTML, lookCode, parseLook, pickAvatars, type Face } from './avatar'
import { closeSheet } from './anim'
import { openHowTo, ruleEntry } from './howto'
import { homeHTML } from './home'
import { tiltBoxes } from './tilt'
import { openLookSheet } from './look'
import { $, el, esc } from './dom'
import { prefs, savePrefs, type Settings } from './storage'
import { applyTheme } from './theme'
import { clearRejoin, dismissInstall, installDismissed, loadStats, type DailyResult, type RejoinRecord } from './progress'
import { shareDaily } from './daily'
import { installKind, promptInstall } from './native'
import { allPresets, deletePreset, matches, presetRules, savePreset } from './presets'
import { CALL } from './words'

export interface Screen {
  root: HTMLElement
  dispose?: () => void
}

const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>'

export interface HomeActions {
  solo: () => void
  resume: (() => void) | null
  friends: () => void
  settings: () => void
  tune: () => void
  // A room game that may still be going · joins it again with the same seat
  rejoin?: { record: RejoinRecord; go: () => void } | null
  // Today's daily deal · played already or not, and the streak so far
  daily?: { today: DailyResult | null; streak: number; play: () => void }
}

export const PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>'
const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'

// "Meera's room · ABC234" · back into a room game that may still be going
function rejoinHTML(record: RejoinRecord): string {
  return `
    <div class="rejoin lift"><span class="lift__shade"></span><div class="lift__face">
      ${avatarHTML(record.hostAvatar)}
      <span class="rejoin__text">${esc(record.hostName)}’s room · ${esc(record.code)}<span>Your game may still be going</span></span>
      <button class="btn rejoin__go" data-act="rejoin">Rejoin</button>
      <button class="rejoin__x" data-act="rejoin-no" aria-label="Forget this room">${CROSS}</button>
    </div></div>`
}

// Under today's deal · how it went once it's played, or the streak it would keep going
function dailyNote(today: DailyResult | null, streak: number): string {
  const days = streak ? ` · ${streak}-day streak` : ''
  if (today) return today.won ? `Won in ${today.turns} ${today.turns === 1 ? 'turn' : 'turns'}${days}` : `Not today · back tomorrow${days}`
  return `Same cards for everyone${days}`
}

// The first solo game · offer a short guided game first
export function askTutorial(yes: () => void, no: () => void): void {
  const sheet = el(`
    <div class="overlay" role="dialog" aria-modal="true" aria-label="First game">
      <div class="sheet">
        <h2 class="sheet__title">First time playing?</h2>
        <p class="overlay__text">A short guided game against one bot shows you the basics as they come up.</p>
        <button class="btn btn--primary" data-yes>Play the guided game</button>
        <button class="btn btn--ghost" data-no>Skip · I know how to play</button>
      </div>
    </div>`)
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-yes]')) {
      closeSheet(sheet)
      yes()
    } else if (target.closest('[data-no]') || target === sheet) {
      closeSheet(sheet)
      no()
    }
  })
  document.body.append(sheet)
}

// Your stats · kept only on this device
function openStats(): void {
  const s = loadStats()
  const rate = s.games ? Math.round((s.wins / s.games) * 100) : 0
  const sheet = el(`
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Your stats">
      <div class="sheet">
        <h2 class="sheet__title">Your stats</h2>
        <p class="stats__lead"><b>${s.wins}</b> ${s.wins === 1 ? 'win' : 'wins'} in ${s.games} ${s.games === 1 ? 'game' : 'games'}<span>${rate}%</span></p>
        ${s.recent.length ? `<div class="stats__recent"><span class="stat__bars" aria-label="${s.recent.filter(Boolean).length} wins">${s.recent.map((w) => `<i class="${w ? 'is-win' : ''}"></i>`).join('')}</span><span>Last ${s.recent.length}, newest on the right</span></div>` : ''}
        <dl class="stats">
          <div><dt>Best win streak</dt><dd>${s.best}</dd></div>
          <div><dt>Streak now</dt><dd>${s.streak}</dd></div>
          <div><dt>Rangoli runs played</dt><dd>${s.runs}</dd></div>
          <div><dt>Jodi wins</dt><dd>${s.jodiWins}</dd></div>
        </dl>
        <p class="overlay__text">Kept only on this device</p>
        <button class="btn btn--primary" data-done>Close</button>
      </div>
    </div>`)
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target === sheet || target.closest('[data-done]')) closeSheet(sheet)
  })
  document.body.append(sheet)
}

// Safari has no install button · three steps instead
function openIosInstall(): void {
  const sheet = el(`
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Add Rangla to your home screen">
      <div class="sheet">
        <h2 class="sheet__title">Add Rangla to your home screen</h2>
        <ol class="ios-steps">
          <li><i>1</i>Tap the Share button at the bottom of Safari</li>
          <li><i>2</i>Scroll down and tap “Add to Home Screen”</li>
          <li><i>3</i>Tap Add · Rangla opens like an app, and updates arrive on their own</li>
        </ol>
        <button class="btn btn--primary" data-done>Got it</button>
      </div>
    </div>`)
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target === sheet || target.closest('[data-done]')) closeSheet(sheet)
  })
  document.body.append(sheet)
}

const nameLabel = () => (prefs.name === 'You' ? 'Add your name' : esc(prefs.name))
const youHTML = () => `${avatarHTML(prefs.avatar)}<span class="you__name">${nameLabel()}</span>${PENCIL}`

export function homeScreen(actions: HomeActions): Screen {
  const stats = loadStats()
  const daily = actions.daily ?? null
  const root = el(`
    <main class="screen home">
      <header class="home__top">
        <button class="you" data-act="look" aria-label="Change your name and look">${youHTML()}</button>
        <button class="icon-btn" data-act="settings" aria-label="Settings">${GEAR}</button>
      </header>
      ${homeHTML({
        resume: !!actions.resume,
        daily: daily && { played: !!daily.today, note: dailyNote(daily.today, daily.streak) },
        rejoin: actions.rejoin ? rejoinHTML(actions.rejoin.record) : '',
        foot: `<div class="home__foot">
          <button class="link" data-act="howto">How to play</button>
          ${stats.games > 0 ? `<button class="link" data-act="stats">${stats.games} ${stats.games === 1 ? 'game' : 'games'} · ${stats.wins} ${stats.wins === 1 ? 'win' : 'wins'}</button>` : ''}
        </div>`,
      })}
    </main>
  `)

  // The install hint · only on the website, and only until it's dismissed
  const paintInstall = () => {
    const kind = installDismissed() ? null : installKind()
    root.querySelector('[data-install]')!.innerHTML = kind
      ? `<div class="install"><img src="./icons/icon-192.png" alt="" /><span>Add Rangla to your home screen</span><button class="btn btn--small" data-act="install">${kind === 'ios' ? 'How' : 'Install'}</button><button class="install__x" data-act="install-no" aria-label="Dismiss">${CROSS}</button></div>`
      : ''
  }
  paintInstall()
  window.addEventListener('rangla-installable', paintInstall)

  tiltBoxes(root)

  let nameTaps = 0
  let tapTimer: ReturnType<typeof setTimeout> | null = null

  root.addEventListener('click', (event) => {
    const act = (event.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act
    if (act === 'solo') {
      actions.solo()
    }
    if (act === 'resume' && actions.resume) {
      actions.resume()
    }
    if (act === 'settings') actions.settings()
    if (act === 'howto') openHowTo()
    if (act === 'rejoin' && actions.rejoin) {
      actions.rejoin.go()
    }
    if (act === 'rejoin-no') {
      clearRejoin()
      root.querySelector('.rejoin')?.remove()
    }
    if (act === 'stats') openStats()
    if (act === 'daily') {
      actions.daily?.play()
    }
    if (act === 'daily-share' && actions.daily?.today) void shareDaily(actions.daily.today, actions.daily.streak)
    if (act === 'install') {
      if (installKind() === 'ios') openIosInstall()
      else void promptInstall().then(paintInstall)
    }
    if (act === 'install-no') {
      dismissInstall()
      paintInstall()
    }
    if (act === 'look') {
      event.preventDefault()
      openLookSheet(
        prefs.avatar,
        (code, name) => {
          prefs.avatar = code
          if (name !== undefined) prefs.name = name.trim().slice(0, 16) || 'You'
          savePrefs()
          root.querySelector('.you')!.innerHTML = youHTML()
        },
        prefs.name === 'You' ? '' : prefs.name,
      )
    }
    if (act === 'friends') {
      actions.friends()
    }
    if (act === 'name') {
      nameTaps++
      if (tapTimer) clearTimeout(tapTimer)
      tapTimer = setTimeout(() => (nameTaps = 0), 1200)
      if (nameTaps >= 5) {
        nameTaps = 0
        actions.tune()
      }
    }
  })

  return { root }
}

interface Option {
  value: string
  label: string
}

const toggle = (attr: string, key: string, label: string, hint: string, checked: boolean, picture = '') => `
  <label class="rule">
    ${picture ? `<span class="rule__picture" aria-hidden="true">${picture}</span>` : ''}
    <span class="rule__text"><span class="rule__label">${label}</span>${hint ? `<span class="rule__hint">${hint}</span>` : ''}</span>
    <input type="checkbox" class="switch" ${attr}="${key}" ${checked ? 'checked' : ''} />
  </label>`

// Every option on show, one tap away · in place of a menu that hides them
const choice = (attr: string, key: string, label: string, options: Option[], value: string, hint = '', picture = '') => `
  <div class="rule rule--choice" role="radiogroup" aria-label="${label}">
    ${picture ? `<span class="rule__picture" aria-hidden="true">${picture}</span>` : ''}
    <span class="rule__text"><span class="rule__label">${label}</span>${hint ? `<span class="rule__hint">${hint}</span>` : ''}</span>
    <span class="options">
      ${options.map((o) => `<label class="options__item"><input type="radio" name="${key}" ${attr}="${key}" value="${o.value}" ${value === o.value ? 'checked' : ''} /><span>${o.label}</span></label>`).join('')}
    </span>
  </div>`

const slider = (key: string, label: string, value: number) => `
  <label class="rule rule--slider">
    <span class="rule__label">${label}</span>
    <input type="range" class="range" min="0" max="1" step="0.05" value="${value}" data-setting="${key}" />
  </label>`

export const BOT_SKILL: Option[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
]

// Who you'll play against · picked once and kept, so the ones you see here are the ones at the table.
// Their mood shows how well they play
const MOOD: Record<string, Face[]> = { easy: ['sleepy', 'happy', 'wow'], medium: ['smile', 'grin', 'wink'], hard: ['cool', 'cheeky', 'cool'] }
let bots: string[] = []
export function soloBots(count: number): string[] {
  if (!bots.length || bots.slice(0, count).includes(prefs.avatar)) bots = pickAvatars(9, [prefs.avatar])
  const moods = MOOD[prefs.rules.botLevel] ?? MOOD.medium
  return bots.slice(0, count).map((code, i) => lookCode({ ...parseLook(code)!, face: moods[i % moods.length] }))
}

export function soloSetupScreen(actions: { back: () => void; start: () => void }): Screen {
  const r = prefs.rules
  const rule = (key: keyof Rules) => String(r[key])
  const root = el(`
    <main class="screen setup">
      <header class="bar">
        <button class="icon-btn" data-act="back" aria-label="Back">${BACK}</button>
        <h1 class="bar__title">Solo game</h1>
      </header>

      <section class="who">
        <div class="who__row">
          <button class="step" data-act="less" aria-label="Fewer bots">−</button>
          <p class="who__count"><output data-bots></output><span data-bots-word></span></p>
          <button class="step" data-act="more" aria-label="More bots">+</button>
        </div>
        <div class="who__seats" data-who aria-hidden="true">
        </div>
      </section>
      <section class="group">
        ${choice('data-rule', 'botLevel', 'Bot skill', BOT_SKILL, rule('botLevel'))}
      </section>

      ${rulesHTML(r)}

      <div class="setup__start">
        <p class="setup__note" data-jodi-note hidden>Jodi needs 4, 6 or 8 players · you plus 3, 5 or 7 bots</p>
        <button class="btn btn--primary" data-act="start">Start game</button>
      </div>
    </main>
  `)

  const bots = $(root, '[data-bots]')
  const note = $(root, '[data-jodi-note]')
  const start = $(root, '[data-act="start"]')
  const paintBots = () => {
    bots.textContent = String(prefs.botCount)
    $(root, '[data-bots-word]').textContent = prefs.botCount === 1 ? 'bot and you' : 'bots and you'
    const seats = $(root, '[data-who]')
    seats.style.setProperty('--pic', prefs.botCount > 6 ? '44px' : '58px')
    const all = [prefs.avatar, ...soloBots(prefs.botCount)]
    // Only what's new comes in · the others just change their mood
    all.forEach((code, i) => {
      const seat = seats.children[i] ?? seats.appendChild(el(`<span class="who__seat ${seats.dataset.ready ? 'is-new' : ''}"></span>`))
      if ((seat as HTMLElement).dataset.code !== code) { seat.innerHTML = avatarHTML(code); (seat as HTMLElement).dataset.code = code }
    })
    while (seats.children.length > all.length) seats.lastElementChild!.remove()
    seats.dataset.ready = 'yes'
    $(root, '[data-act="less"]').toggleAttribute('disabled', prefs.botCount === 1)
    $(root, '[data-act="more"]').toggleAttribute('disabled', prefs.botCount === 9)
  }
  paintBots()
  const checkJodi = () => {
    const blocked = prefs.rules.jodi && !JODI_SIZES.includes(prefs.botCount + 1)
    note.hidden = !blocked
    start.setAttribute('aria-disabled', String(blocked))
  }

  root.addEventListener('click', (event) => {
    const act = (event.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act
    if (act === 'back') actions.back()
    if (act === 'less' || act === 'more') {
      prefs.botCount = Math.min(9, Math.max(1, prefs.botCount + (act === 'more' ? 1 : -1)))
      paintBots()
      savePrefs()
      checkJodi()
    }
    if (act === 'start' && start.getAttribute('aria-disabled') !== 'true') {
      savePrefs()
      actions.start()
    }
  })

  bindRules(root, prefs.rules, () => {
    paintBots()
    savePrefs()
    checkJodi()
  })
  checkJodi()

  return { root }
}

// The longer lists stay folded, and say what's on. So the whole setup fits on about one screen
const CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
const fold = (key: string, title: string) => `<details class="fold" data-fold="${key}"><summary><span class="fold__text"><span class="fold__title">${title}</span><span class="fold__on" data-on></span></span>${CHEVRON}</summary>`
const OWN: [keyof Rules, string][] = [['holi', 'Holi cards'], ['rangoli', 'Rangoli run'], ['pairs', 'Pairs'], ['jodi', 'Jodi'], ['fastTable', 'Fast table'], ['daya', 'Daya']]
const HOUSE: [keyof Rules, string][] = [['stacking', 'Stacking'], ['lastCardPenalty', `${CALL} call`], ['playAfterDraw', 'Play what you draw'], ['drawUntilPlayable', 'Draw until you can play'], ['sevenZero', '7 swaps · 0 passes'], ['jumpIn', 'Jump-in'], ['wild4Challenge', 'Challenge a +4']]
function onNow(rules: Rules, list: [keyof Rules, string][]): string {
  const on = list.filter(([key]) => rules[key] && rules[key] !== 'off').map(([key, name]) => (key === 'daya' ? `Daya at ${rules.daya}` : name))
  return on.length ? on.join(', ') : 'All off'
}

// The house rules list · shared by the solo setup and the room lobby
export function rulesHTML(r: Rules): string {
  const rule = (key: keyof Rules) => String(r[key])
  const picture = (key: string) => ruleEntry(key)?.picture ?? ''
  const plain = (values: (string | number)[]) => values.map((v) => ({ value: String(v), label: String(v) }))
  return `
      <h2 class="group__title">Rules</h2>
      <div class="presets" data-presets role="toolbar" aria-label="Rule presets"></div>
      <section class="group">
        ${choice('data-rule', 'handSize', 'Starting hand', plain([5, 6, 7, 8, 9, 10]), rule('handSize'), 'Cards each')}
        ${choice('data-rule', 'mode', 'Game length', [
          { value: 'round', label: 'Single round' },
          { value: 'points', label: 'Play to a score' },
        ], rule('mode'))}
        ${choice('data-rule', 'targetScore', 'Target score', plain([100, 250, 500, 1000]), rule('targetScore'), 'Points to win the game')}
        ${choice('data-rule', 'turnTimer', 'Turn timer', [
          { value: '0', label: 'Off' },
          { value: '15', label: '15 s' },
          { value: '30', label: '30 s' },
        ], rule('turnTimer'))}
      </section>

      ${fold('own', 'Rangla’s own')}
      <section class="group group--pictures">
        ${toggle('data-rule', 'holi', 'Holi cards', 'Adds 4 Holi wilds · everyone passes a card on', r.holi, picture('holi'))}
        ${toggle('data-rule', 'rangoli', 'Rangoli run', '3 or more same-colour numbers in a row, at once', r.rangoli, picture('rangoli'))}
        ${toggle('data-rule', 'pairs', 'Pairs', 'Two identical cards together · their effects add up', r.pairs, picture('pairs'))}
        ${toggle('data-rule', 'jodi', 'Jodi (2v2)', 'Partners sit opposite · 4, 6 or 8 players', r.jodi, picture('jodi'))}
        ${toggle('data-rule', 'fastTable', 'Fast table', '5-second turns · a bot plays if time runs out', r.fastTable, picture('fast'))}
        ${choice('data-rule', 'daya', 'Daya (mercy)', [
          { value: '0', label: 'Off' },
          { value: '20', label: '20' },
          { value: '25', label: '25' },
          { value: '30', label: '30' },
        ], rule('daya'), 'Hold this many cards and you’re out', picture('daya'))}
      </section>

      </details>
      ${fold('house', 'House rules')}
      <section class="group">
        ${choice('data-rule', 'stacking', 'Stacking', [
          { value: 'off', label: 'Off' },
          { value: 'same', label: 'Same kind' },
          { value: 'mixed', label: 'Mix them' },
        ], rule('stacking'), 'Answer a +2 or +4 with another')}
        ${toggle('data-rule', 'lastCardPenalty', `${CALL} call`, 'Tap it at one card, or draw 2 if you’re caught', r.lastCardPenalty)}
        ${toggle('data-rule', 'playAfterDraw', 'Play what you draw', 'If the drawn card fits, play it straight away', r.playAfterDraw)}
        ${toggle('data-rule', 'drawUntilPlayable', 'Draw until you can play', 'Keep drawing instead of drawing one', r.drawUntilPlayable)}
        ${toggle('data-rule', 'sevenZero', '7 swaps · 0 passes', '7 swaps hands with a player, 0 passes every hand on', r.sevenZero)}
        ${toggle('data-rule', 'jumpIn', 'Jump-in', 'Play an identical card out of turn', r.jumpIn)}
        ${toggle('data-rule', 'wild4Challenge', 'Challenge a +4', 'Call a bluff when someone could have matched the colour', r.wild4Challenge)}
      </section>
      </details>
`
}

// Keeps a rules object in step with the controls, and hides the target score unless playing to a score
export function bindRules(root: HTMLElement, rules: Rules, onChange: () => void): void {
  const target = root.querySelector<HTMLElement>('[data-rule="targetScore"]')?.closest<HTMLElement>('.rule')
  // The fast table sets its own 5-second timer, so the turn timer steps aside
  const timer = root.querySelector<HTMLElement>('[data-rule="turnTimer"]')?.closest<HTMLElement>('.rule')
  const sync = () => {
    target?.classList.toggle('is-hidden', rules.mode !== 'points')
    timer?.classList.toggle('is-hidden', rules.fastTable)
    for (const [key, list] of [['own', OWN], ['house', HOUSE]] as const) {
      const line = root.querySelector(`[data-fold="${key}"] [data-on]`)
      if (line) line.textContent = onNow(rules, list)
    }
  }
  sync()

  // Presets · a row of chips over the house rules, the one matching the rules right now is filled
  const presets = root.querySelector<HTMLElement>('[data-presets]')
  const paintPresets = () => {
    if (!presets) return
    presets.innerHTML =
      allPresets()
        .map(
          (p) => `<span class="preset ${matches(p, rules) ? 'is-on' : ''}">
            <button class="preset__pick" data-preset="${esc(p.name)}" aria-pressed="${matches(p, rules)}">${esc(p.name)}</button>${
              p.mine ? `<button class="preset__x" data-preset-x="${esc(p.name)}" aria-label="Delete ${esc(p.name)}">${CROSS}</button>` : ''
            }</span>`,
        )
        .join('') + '<button class="preset preset--save" data-preset-save>Save these</button>'
  }
  // Writes the rules back into every switch and menu after a preset changes them
  const paintInputs = () => {
    const record = rules as unknown as Record<string, unknown>
    root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-rule]').forEach((input) => {
      const value = record[input.dataset.rule!]
      if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = !!value
      else if (input instanceof HTMLInputElement && input.type === 'radio') input.checked = input.value === String(value)
      else input.value = String(value)
    })
  }
  paintPresets()

  presets?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    const name = target.closest<HTMLElement>('[data-preset]')?.dataset.preset
    const drop = target.closest<HTMLElement>('[data-preset-x]')?.dataset.presetX
    if (name) {
      const preset = allPresets().find((p) => p.name === name)
      if (!preset) return
      Object.assign(rules, presetRules(preset, rules))
      paintInputs()
      sync()
      paintPresets()
      onChange()
    } else if (drop) {
      deletePreset(drop)
      paintPresets()
    } else if (target.closest('[data-preset-save]')) {
      askName((typed) => {
        savePreset(typed, rules)
        paintPresets()
      })
    }
  })

  root.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement | HTMLSelectElement
    const key = input.dataset.rule
    if (!key) return
    const record = rules as unknown as Record<string, unknown>
    if (input instanceof HTMLInputElement && input.type === 'checkbox') record[key] = input.checked
    else if (['handSize', 'turnTimer', 'targetScore', 'daya'].includes(key)) record[key] = Number(input.value)
    else record[key] = input.value
    sync()
    paintPresets()
    onChange()
  })
}

// A small sheet to name a preset
function askName(done: (name: string) => void): void {
  const sheet = el(`
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Save these rules">
      <form class="sheet" data-form>
        <h2 class="sheet__title">Save these rules</h2>
        <input class="field__input" data-name aria-label="Name for these rules" maxlength="20" placeholder="Family night" autocomplete="off" />
        <button class="btn btn--primary" type="submit">Save</button>
        <button class="btn btn--ghost" type="button" data-cancel>Cancel</button>
      </form>
    </div>`)
  const close = () => closeSheet(sheet)
  sheet.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target === sheet || target.closest('[data-cancel]')) close()
  })
  sheet.querySelector('[data-form]')!.addEventListener('submit', (event) => {
    event.preventDefault()
    const name = sheet.querySelector<HTMLInputElement>('[data-name]')!.value.trim()
    if (!name) return
    close()
    done(name)
  })
  document.body.append(sheet)
  sheet.querySelector<HTMLInputElement>('[data-name]')!.focus()
}

// The settings list · used as its own screen from home, and as a sheet during a game
export function settingsPanel(): HTMLElement {
  const s = prefs.settings
  const panel = el(`
    <div class="settings">
      <h2 class="group__title">Look</h2>
      <section class="group">
        ${choice('data-setting', 'theme', 'Theme', [
          { value: 'system', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ], s.theme)}
        ${toggle('data-setting', 'animations', 'Animations', 'Cards fly and land, and the sun, lotus, hills and moon move · off keeps everything still', s.animations)}
        ${toggle('data-setting', 'effects', 'Effects', 'Card trails, the end of a round, see-through panels and the glow on a last card', s.effects)}
        ${toggle('data-setting', 'festivals', 'Festival themes', 'Diwali and Holi decorations around the festival days', s.festivals)}
        ${choice('data-setting', 'handSort', 'Sort my hand', [
          { value: 'colour', label: 'By colour' },
          { value: 'number', label: 'By number' },
        ], s.handSort)}
        ${choice('data-setting', 'cardSize', 'Card size', [
          { value: 'normal', label: 'Normal' },
          { value: 'large', label: 'Large' },
          { value: 'xl', label: 'Larger' },
        ], s.cardSize)}
        ${choice('data-setting', 'textSize', 'Text size', [
          { value: 'normal', label: 'Normal' },
          { value: 'large', label: 'Large' },
        ], s.textSize)}
        ${toggle('data-setting', 'leftHanded', 'Left-handed', `Swaps Draw with ${CALL} and moves the icons over your hand`, s.leftHanded)}
      </section>

      <h2 class="group__title">Sound</h2>
      <section class="group">
        ${toggle('data-setting', 'sound', 'Sound effects', '', s.sound)}
        ${slider('soundVolume', 'Effects volume', s.soundVolume)}
        ${toggle('data-setting', 'music', 'Music', 'Lo-fi café', s.music)}
        ${slider('musicVolume', 'Music volume', s.musicVolume)}
      </section>

      <h2 class="group__title">Play</h2>
      <section class="group">
        ${choice('data-setting', 'botSpeed', 'Bot speed', [
          { value: 'relaxed', label: 'Relaxed' },
          { value: 'normal', label: 'Normal' },
          { value: 'fast', label: 'Fast' },
        ], s.botSpeed)}
        ${toggle('data-setting', 'turnAlert', 'Turn alert', 'A soft note and a buzz when it becomes your turn', s.turnAlert)}
        ${toggle('data-setting', 'showReactions', 'Reactions', 'Show the faces and phrases players send', s.showReactions)}
        ${toggle('data-setting', 'botReactions', 'Bots react', 'Bots send a reaction now and then', s.botReactions)}
        ${toggle('data-setting', 'tapTwice', 'Tap twice to play', 'On touch screens, the first tap lifts a card and the second plays it', s.tapTwice)}
        ${toggle('data-setting', 'autoCall', `Auto-call ${CALL}`, 'Solo games only · calls for you when you play down to one card', s.autoCall)}
      </section>
    </div>`)

  const update = (event: Event) => {
    const input = event.target as HTMLInputElement | HTMLSelectElement
    const key = input.dataset.setting as keyof Settings | undefined
    if (!key) return
    const settings = prefs.settings as unknown as Record<string, unknown>
    if (input instanceof HTMLInputElement && input.type === 'checkbox') settings[key] = input.checked
    else if (input instanceof HTMLInputElement && input.type === 'range') settings[key] = Number(input.value)
    else settings[key] = input.value
    savePrefs()
    applyTheme()
    audio.unlock()
    audio.apply()
    if (key === 'soundVolume') audio.play('tap')
    // The table re-lays itself out when sizes or hands change
    window.dispatchEvent(new Event('rangla-settings'))
  }
  panel.addEventListener('change', update)
  panel.addEventListener('input', (event) => {
    if ((event.target as HTMLInputElement).type === 'range') update(event)
  })
  return panel
}

export function settingsScreen(actions: { back: () => void }): Screen {
  const root = el(`
    <main class="screen setup">
      <header class="bar">
        <button class="icon-btn" data-act="back" aria-label="Back">${BACK}</button>
        <h1 class="bar__title">Settings</h1>
      </header>
    </main>`)
  root.append(
    settingsPanel(),
    el(`<p class="about">Rangla ${__APP_VERSION__} · open source, no ads, no tracking<br /><a href="https://github.com/jaanhvi-puri/rangla" target="_blank" rel="noopener">Source code on GitHub</a></p>`),
  )
  root.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-act="back"]')) actions.back()
  })
  return { root }
}



export { BACK, choice, GEAR, toggle }
