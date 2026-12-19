// Every screen, as HTML: a port of the Android app's Compose screens.

import { analyse, details, joinAnd, said, who } from './analysis.js'
import { lang, setLang, t } from './i18n.js'
import { mapPicture } from './minimap.js'
import { frameAt, playback, playerAt } from './replay.js'
import { FN_ACCOUNT_TYPES, FN_INPUTS, FN_KEY_URL } from './api.js'
import { heroThreats, recommendItems, THREATS, trackable, turnsInvisible } from './items.js'
import * as M from './model.js'
import { fnKey, vm } from './state.js'
import { effect, on, st } from './ui.js'

const { C, ago, agoText, pct, rateColor, short, num, plural, won, ally, radiant, kda, POSITIONS, posName, modeName } = M

// ----- pieces -----

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** Makes an element do `fn` when clicked or, with the keyboard, pressed. */
const act = fn => `data-on="${on(fn)}" role="button" tabindex="0"`

const muted = (text, size = 13, cls = '') => `<div class="muted ${cls}" style="font-size:${size}px">${esc(text)}</div>`
const label = (text, cls = '') => `<div class="label ${cls}">${esc(text)}</div>`
const link = (text, fn, cls = '') => `<span class="link ${cls}" ${act(fn)}>${esc(text)}</span>`
const extLink = (text, url) => `<a class="link" href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`
const chip = (text, selected, fn) => `<span class="chip${selected ? ' on' : ''}" ${act(fn)}>${esc(text)}</span>`
const chipRow = (lbl, inner) => `<div class="chiprow">${lbl ? `<span class="chiprow-label">${esc(lbl)}</span>` : ''}${inner}</div>`
const card = (inner, cls = '', fn = null) => `<div class="card ${cls}${fn ? ' click' : ''}" ${fn ? act(fn) : ''}>${inner}</div>`
const section = (title, inner) => card(label(title) + inner, 'col gap8')
const button = (text, fn, enabled = true, cls = '') => `<button class="btn ${cls}" ${enabled ? `data-on="${on(fn)}"` : 'disabled'}>${esc(text)}</button>`

/** A text field; `id` keeps it the same field (and focused) as the page is drawn again. */
const field = (id, placeholder, value, fn, type = 'text') =>
  `<input class="field" id="${esc(id)}" type="${type}" placeholder="${esc(placeholder)}" value="${esc(value)}" data-in="${on(fn)}" autocomplete="off" autocapitalize="off" spellcheck="false">`

const tabs = (labels, selected, fn, scroll = false) =>
  `<div class="tabs${scroll ? ' scroll' : ''}">${labels.map((l, i) => `<span class="tab${i === selected ? ' on' : ''}" ${act(() => fn(i))}>${esc(l)}</span>`).join('')}</div>`

const avatar = (url, size = 44) =>
  `<span class="avatar" style="width:${size}px;height:${size}px">${url ? `<img src="${esc(url)}" alt="" loading="lazy">` : ''}</span>`

/** A hero's portrait, 16:9, from OpenDota's list of heroes. */
function heroImg(id, width = 64, ring = null) {
  const h = vm.heroes.get(id)
  const img = h?.img ? `<img src="${esc(h.img)}" alt="${esc(h.name)}" loading="lazy">` : ''
  return `<span class="hero${ring ? ' ring' : ''}" style="width:${width}px;height:${Math.round((width * 9) / 16)}px${ring ? `;border-color:${ring}` : ''}">${img}</span>`
}

const heroName = id => vm.heroes.get(id)?.name ?? `Hero ${id}`

/** An item's picture, as Dota shows it in the inventory; an empty slot is a dark square. Backpack items show faded. */
function itemIcon(id, width = 32, faded = false) {
  const it = vm.items.get(id)
  const img = id !== 0 && it?.img ? `<img src="${esc(it.img)}" alt="${esc(it.name)}" title="${esc(it.name)}" loading="lazy"${faded ? ' class="faded"' : ''}>` : ''
  return `<span class="item" style="width:${width}px;height:${Math.round(width * 0.73)}px">${img}</span>`
}

/** A win rate over its record: "62%" above "5W 3L". */
const rate = (w, n) => `<div class="rate"><div class="pct" style="color:${rateColor(w, n)}">${pct(w, n)}%</div><div class="wl">${w}W ${n - w}L</div></div>`

const statCard = (lbl, value, sub, tint = C.fg) =>
  `<div class="stat">${label(lbl)}<div class="v" style="color:${tint}">${esc(value)}</div><div class="sub">${esc(sub)}</div></div>`

const statRow = cards => `<div class="statrow">${cards.join('')}</div>`

const resultBadge = w => `<span class="badge ${w ? 'won' : 'lost'}">${w ? 'WON' : 'LOST'}</span>`

/** Twenty small squares, green for a win and red for a loss, newest first. */
const formStrip = results => `<div class="form">${results.map(w => `<span class="${w ? 'won' : 'lost'}"></span>`).join('')}</div>`

const countRow = c => `<div class="row"><div class="grow">${esc(c.label)}</div>${muted(plural(c.games, 'game', 'games'), 12, 'pr12')}${rate(c.win, c.games)}</div>`

/** Chips to choose the order of the list `key` names; the choice is kept for next time. */
function sortBar(key, options) {
  const cur = vm.sort(key, options[0])
  return chipRow('Sort', options.map(s => chip(M.SORTS[s], s === cur, () => vm.setSort(key, s))).join(''))
}

/** Chips to choose the time your Dota games count over; the same everywhere, and kept for next time. */
const periodBar = () => chipRow('Period', M.PERIOD_KEYS.map(p => chip(M.periodLabel(p), vm.period === p, () => vm.changePeriod(p))).join(''))

const copied = { id: null }

/** A player's Dota ID, with Copy to put it on the clipboard (it says Copied for a moment after). */
function idLine(id) {
  const done = copied.id === id
  return `<div class="row gap8"><span class="mono muted" style="font-size:13px">ID ${id}</span><span class="copy${done ? ' done' : ''}" ${act(() => {
    navigator.clipboard?.writeText(String(id))
    copied.id = id
    setTimeout(() => { if (copied.id === id) { copied.id = null; vm.redraw() } }, 1500)
  })}>${done ? 'Copied' : 'Copy'}</span></div>`
}

const steamUrl = id => `https://steamcommunity.com/profiles/${76561197960265728n + BigInt(id)}`

const list = items => items.join('')

/** A heading, a line or two under it, and something on the right: the shape of most rows. */
const line = (left, title, sub, right = '', fn = null, cls = '') =>
  `<div class="row line ${cls}${fn ? ' click' : ''}" ${fn ? act(fn) : ''}>${left}<div class="grow">${title}${sub}</div>${right}</div>`

const strong = (text, cls = '') => `<div class="strong ellipsis ${cls}">${esc(text)}</div>`

// ----- the page's screens -----

export function title(route) {
  switch (route.name) {
    case 'games': return 'My Games Stats'
    case 'settings': return 'Settings'
    case 'fortnite': return 'Fortnite'
    case 'setup': return 'Find your Dota account'
    case 'dota': return vm.picking ? 'Pick up to 4 friends' : 'Dota 2'
    case 'friends': return route.ids.length > 1 ? `You + ${route.ids.length} friends` : vm.nameOf(route.ids[0])
    case 'match': return 'Game'
    case 'hero': return heroName(route.id)
    case 'combo': return 'Hero combo search'
    case 'compare': return 'Compare friends'
    case 'draft': return 'Hero suggestions'
    case 'items': return 'Item builder'
  }
  return 'My Games Stats'
}

export function screen(route) {
  switch (route.name) {
    case 'settings': return settingsScreen()
    case 'fortnite': return fortniteScreen()
    case 'setup': return setupScreen()
    case 'dota': return vm.me == null ? setupScreen() : homeScreen()
    case 'friends': return friendsScreen(route.ids)
    case 'match': return matchScreen(route.id, route.tab, route.at)
    case 'hero': return heroScreen(route.id)
    case 'combo': return comboSearchScreen()
    case 'compare': return compareScreen()
    case 'draft': return draftScreen()
    case 'items': return itemsScreen()
  }
  return gamesScreen()
}

// ----- the list of games -----

function gamesScreen() {
  effect(`fn:${vm.fnReady}`, () => vm.loadFortnite())
  const p = vm.profile
  const n = (p?.win ?? 0) + (p?.lose ?? 0)
  const last = vm.history[0]
  const dota = gameTile('D2', '#c23c2a', 'Dota 2',
    vm.me == null ? ['Find your account to see your games and friends'] : [
      [p?.name, p?.rank].filter(Boolean).join(' · '),
      `${vm.stored} games stored` + (last ? ` · last played ${agoText(last.start + last.duration)}` : ''),
    ].filter(Boolean),
    n > 0 ? `${pct(p.win, n)}%` : null, n > 0 ? `${p.win}W ${p.lose}L` : null, n > 0 ? rateColor(p.win, n) : C.fg,
    () => vm.openDota())
  const s = vm.fnStats.get('lifetime')
  const all = s?.inputs.all?.overall
  const fnLines = !vm.fnReady ? ["Today's item shop", 'Add your Fortnite name and API key in Settings for your stats']
    : s == null ? [vm.fnName, vm.fnError ?? (vm.fnLoading.size ? 'Loading stats…' : 'No stats yet')]
    : [[s.name || vm.fnName, s.level > 1 ? `Battle Pass level ${s.level}` : null].filter(Boolean).join(' · '),
      all ? `${num(all.matches)} matches · ${all.kd.toFixed(2)} K/D` : null].filter(Boolean)
  const fortnite = gameTile('FN', '#9d4dff', 'Fortnite', fnLines, all ? num(all.wins) : null, all ? 'wins' : null, C.green, () => vm.nav.open('fortnite'))
  return `<div class="stack gap12">${dota}${fortnite}${muted('Tap a game to open it. The gear at the top opens Settings: your Dota player ID, your Fortnite account, and how lists are sorted.', 12)}</div>`
}

/** A game on the list: a coloured badge, its name, a line or two about you, and a figure on the right. */
function gameTile(badge, tint, name, lines, value, valueSub, valueTint, fn) {
  const right = value != null
    ? `<div class="right"><div class="big" style="color:${valueTint}">${esc(value)}</div>${valueSub ? muted(valueSub, 12) : ''}</div>`
    : '<span class="chev">›</span>'
  return `<div class="tile click" ${act(fn)}><span class="tile-badge" style="background:${tint}">${badge}</span><div class="grow col gap2"><div class="tile-title">${esc(name)}</div>${lines.map(l => muted(l, 12)).join('')}</div>${right}</div>`
}

// ----- settings -----

function settingsScreen() {
  const s = st('settings', { changing: false, confirmRefetch: false })
  const me = vm.me
  let account = me == null ? muted('No account chosen yet.')
    : `<div class="row gap12">${avatar(vm.profile?.avatar, 44)}<div class="grow">${strong(vm.profile?.name ?? '…')}${idLine(me)}</div></div>`
  if (me == null || s.changing) {
    if (me != null) account += muted('Switching forgets the games stored for this account and fetches the new one\'s. Your added friends are kept.', 12)
    account += accountPicker()
    if (me != null) account += link('Cancel', () => { s.changing = false })
  } else {
    account += link('Change player ID', () => { s.changing = true })
  }
  const lists = `<div class="fg14">Win % sorting ranks only entries with at least</div>` +
    chipRow(null, [1, 3, 5, 10, 20].map(n => chip(plural(n, 'game', 'games'), vm.minGames === n, () => vm.changeMinGames(n))).join('')) +
    muted("The rest follow, by games, so one lucky win doesn't top the list.", 12) +
    `<div class="fg14 pt4">Dota friends list shows</div>` +
    chipRow(null, chip('Played with 2+ times', !vm.showAllFriends, () => vm.changeShowAllFriends(false)) + chip('Everyone', vm.showAllFriends, () => vm.changeShowAllFriends(true)))
  const app = `<div class="fg14">Open the page on</div>` +
    chipRow(null, chip('Your games', !vm.openOnDota, () => vm.changeOpenOnDota(false)) + chip('Dota 2', vm.openOnDota, () => vm.changeOpenOnDota(true)))
  let stored = ''
  if (me != null) {
    stored = section('Stored Dota games', muted(
      vm.firstSync ? `Storing your games… ${vm.stored} so far`
        : vm.syncing ? 'Fetching new games…'
        : vm.syncedAt === 0 ? `${vm.stored} games stored · not synced yet`
        : `${vm.stored} games stored · synced ${agoText(vm.syncedAt)}`) +
      (vm.syncing ? '' : link('Sync now', () => vm.refresh(true)) +
        link(s.confirmRefetch ? 'Tap again to forget and fetch every game again' : 'Fetch every game again', () => {
          if (s.confirmRefetch) { s.confirmRefetch = false; vm.refetchAll() } else s.confirmRefetch = true
        })))
  }
  const language = chipRow(null, chip('English', lang === 'en', () => setLang('en')) + chip('Español', lang === 'es', () => setLang('es')))
  return `<div class="stack gap12">${section('Language', language)}${section('Dota 2 account', account)}${section('Fortnite account', fortniteForm())}${section('Lists', lists)}${section('Page', app)}${stored}` +
    muted('My Games Stats · Dota data from OpenDota, Fortnite data from fortnite-api.com. Everything is kept in this browser only.', 12) + '</div>'
}

/** The Fortnite account name, its platform and the API key, with a Save button. */
function fortniteForm() {
  const f = st('fnForm', { name: vm.fnName, type: vm.fnType, key: vm.fnKey, show: false })
  const changed = f.name.trim() !== vm.fnName || f.type !== vm.fnType || f.key.trim() !== vm.fnKey
  return `<div class="col gap8">` +
    field('fn-name', 'Your Fortnite name', f.name, v => { f.name = v }) +
    chipRow('On', FN_ACCOUNT_TYPES.map(([k, l]) => chip(l, f.type === k, () => { f.type = k })).join('')) +
    field('fn-key', 'fortnite-api.com API key', f.key, v => { f.key = v }, f.show ? 'text' : 'password') +
    `<div class="row">${link(f.show ? 'Hide key' : 'Show key', () => { f.show = !f.show }, 'grow')}${extLink('Get a free key ›', FN_KEY_URL)}</div>` +
    muted('Sign in at fortnite-api.com with Discord to get a free key. Your stats must be public: in Fortnite, Settings › Account and Privacy › Show on Career Leaderboard. The key stays in this browser and is only sent to fortnite-api.com.', 12) +
    button(changed || !vm.fnReady ? 'Save' : 'Saved', () => vm.setFortnite(f.name, f.type, f.key), changed && f.name.trim() !== '' && f.key.trim() !== '') +
    '</div>'
}

// ----- choosing your account -----

/** A Dota friend ID typed or pasted: as it is, or a Steam profile's 64-bit ID turned into one. */
function typedId(q) {
  const digits = q.match(/\d{5,}/)?.[0]
  if (!digits) return null
  return digits.length >= 16 ? Number(BigInt(digits) - 76561197960265728n) : Number(digits)
}

function setupScreen() {
  return `<div class="stack gap12">${muted('Type your Steam name, your Dota friend ID (in Dota 2, under your name on your profile), or paste a Steam profile link.', 15)}${accountPicker()}` +
    muted('Your games show up only with Expose Public Match Data on: in Dota 2, Settings › Options › Social. Ask your friends to turn it on too.') + '</div>'
}

let searchTimer

/** Finding a Dota account by name, friend ID or Steam profile link; choosing one switches to it. */
function accountPicker() {
  const s = st('picker', { q: '' })
  const id = typedId(s.q)
  let out = field('account', 'Name, friend ID or profile link', s.q, v => {
    s.q = v
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => { if (typedId(s.q) == null) vm.search(s.q) }, 500)
  })
  if (id != null && id > 0) {
    out += button(id === vm.me ? `Keep account ${id}` : `Use account ${id}`, () => { s.q = ''; vm.chooseAccount(id) })
  } else if (s.q.trim().length >= 3) {
    const results = vm.searchResults
    if (results == null) out += muted('Searching…')
    else if (results.length === 0) out += muted('No one by that name. Try your friend ID instead.')
    else out += list(results.map(r => line(avatar(r.avatar, 40), strong(r.name), muted(`ID ${r.id}`), '', () => { s.q = ''; vm.chooseAccount(r.id) })))
  }
  return `<div class="col gap10">${out}</div>`
}

// ----- Dota 2: your games, friends, heroes and stats -----

/** How many games a list shows before Show more. */
const PAGE = 200

function homeScreen() {
  const s = st('home', { tab: 0, heroQuery: '', heroRole: 0, look: '', outcome: 'ALL', mode: null, role: 0, gameSort: 'NEWEST', shown: PAGE })
  const p = vm.profile
  let head = `<div class="row gap14">${avatar(p?.avatar, 56)}<div class="grow"><div class="h1 ellipsis">${esc(p?.name ?? '…')}</div>${muted(p?.rank ?? '')}${idLine(vm.me)}</div>`
  if (p && p.win + p.lose > 0) {
    const n = p.win + p.lose
    head += `<div class="right"><div class="h1" style="color:${rateColor(p.win, n)}">${((p.win * 100) / n).toFixed(1)}%</div>${muted(`${p.win}W ${p.lose}L`, 12)}</div>`
  }
  head += '</div>'
  const status = vm.firstSync ? `Storing your games for the first time… ${vm.stored} so far`
    : vm.syncing ? 'Fetching new games…'
    : vm.syncError ?? (vm.syncedAt === 0 ? 'Not synced yet' : `${vm.stored} games stored · synced ${agoText(vm.syncedAt)}`)
  const statusRow = `<div class="row">${muted(status, 12, 'grow')}${vm.syncing ? '' : link('Sync now', () => vm.refresh(true))}</div>`
  let body
  switch (s.tab) {
    case 0: body = matchesTab(s); break
    case 1: body = friendsTab(s); break
    case 2: body = heroesTab(s); break
    default: body = statsTab()
  }
  let pickBar = ''
  if (vm.picking && vm.picked.length) {
    pickBar = `<div class="floating">${button(vm.picked.length === 1 ? 'Show games with 1 friend' : `Show games with all ${vm.picked.length}`, () => {
      const ids = vm.picked
      vm.picking = false
      vm.picked = []
      vm.nav.open(`friends/${ids.join(',')}`)
    })}</div>`
  }
  return `<div class="stack gap10 pb96">${head}${statusRow}${periodBar()}${tabs(['Matches', 'Friends', 'Heroes', 'Stats'], s.tab, i => { s.tab = i })}${body}</div>${pickBar}`
}

function matchesTab(s) {
  const all = vm.games
  // The modes you've played, most played first, for the filter.
  const modes = rememberModes(all)
  const games = M.orderedGames(M.withOutcome(all, s.outcome).filter(g => (s.mode == null || modeName(g.mode, g.lobby) === s.mode) && (s.role === 0 || g.pos === s.role)), s.gameSort)
  let out = '<div class="col gap8">' +
    chipRow('Result', Object.entries(M.OUTCOMES).map(([o, l]) => chip(l, s.outcome === o, () => { s.outcome = o; s.shown = PAGE })).join(''))
  if (modes.length > 1) out += chipRow('Mode', chip('All', s.mode == null, () => { s.mode = null; s.shown = PAGE }) + modes.map(m => chip(m, s.mode === m, () => { s.mode = m; s.shown = PAGE })).join(''))
  if (all.some(g => g.pos != null)) out += roleChips(s.role, r => { s.role = r; s.shown = PAGE })
  out += chipRow('Sort', Object.entries(M.GAME_SORTS).map(([k, l]) => chip(l, s.gameSort === k, () => { s.gameSort = k })).join('')) + '</div>'
  if (games.length) {
    const w = games.filter(won).length
    out += muted(`${plural(games.length, 'game', 'games')} · ${w}W ${games.length - w}L · ${pct(w, games.length)}% won`, 12)
  }
  if (vm.history.length === 0) out += muted(vm.syncing ? 'Loading games…' : 'No games stored yet. Tap Sync now.')
  else if (games.length === 0) out += muted('No games match these filters.')
  out += list(games.slice(0, s.shown).map(g => line(
    heroImg(g.me.hero, 64),
    strong(heroName(g.me.hero)),
    muted([g.pos != null ? posName(g.pos) : null, modeName(g.mode, g.lobby), `${Math.floor(g.duration / 60)}m`, `${agoText(g.start + g.duration)}`].filter(Boolean).join(' · '), 12),
    `<div class="right">${resultBadge(won(g))}<div class="mono fg12">${kda(g.me) ?? ''}</div></div>`,
    () => vm.nav.open(`match/${g.id}`))))
  if (games.length > s.shown) out += link(`Show more (${games.length - s.shown} left)`, () => { s.shown += PAGE })
  return out
}

let modesMemo = { games: null, modes: [] }

function rememberModes(games) {
  if (modesMemo.games !== games) {
    const counts = new Map()
    for (const g of games) { const m = modeName(g.mode, g.lobby); counts.set(m, (counts.get(m) ?? 0) + 1) }
    modesMemo = { games, modes: [...counts].sort((a, b) => b[1] - a[1]).map(e => e[0]) }
  }
  return modesMemo.modes
}

const roleChips = (role, fn) => chipRow('Role', chip('Any', role === 0, () => fn(0)) + Object.entries(POSITIONS).map(([p, l]) => chip(l, role === +p, () => fn(+p))).join(''))

function friendsTab(s) {
  const sort = vm.sort('friends', 'RECENT')
  const friends = vm.friendList(vm.showAllFriends, sort)
  const lookId = typedId(s.look)
  // Your history with anyone, by their ID or a Steam profile link, friend or not.
  let out = `<div class="row gap8">${field('look', 'Look up a player ID', s.look, v => { s.look = v })}${button('Open', () => { vm.lookUp(lookId); s.look = '' }, lookId != null, 'small')}</div>`
  out += '<div class="row gap16">'
  if (vm.picking) {
    out += muted(vm.picked.length === 0 ? 'Tap the friends you played with, up to 4' : `${vm.picked.length} picked`, 13, 'grow') +
      link('Cancel', () => { vm.picking = false; vm.picked = [] })
  } else {
    out += muted(vm.showAllFriends ? "Everyone you've played with" : 'Played with 2+ times', 13, 'grow') +
      link('Compare', () => vm.nav.open('compare')) +
      link('Select', () => { vm.picking = true; vm.picked = [] }) +
      link(vm.showAllFriends ? 'Regulars' : 'All', () => vm.changeShowAllFriends(!vm.showAllFriends))
  }
  out += '</div>' + sortBar('friends', ['RECENT', 'GAMES', 'BEST', 'WORST', 'NAME'])
  if (sort === 'BEST' || sort === 'WORST') out += muted(`Ranks friends with ${vm.minGames}+ games together; the rest follow. Change the number in Settings.`, 12)
  if (friends.length === 0) {
    out += muted(!vm.peersLoaded ? 'Loading friends…'
      : "No games with anyone yet. If you've played, your match data may be private: in Dota 2, turn on Settings › Options › Social › Expose Public Match Data, then play a game.")
  }
  out += list(friends.map(f => {
    const picked = vm.picked.includes(f.id)
    const check = vm.picking ? `<span class="check${picked ? ' on' : ''}">${picked ? '✓' : ''}</span>` : ''
    return line(check + avatar(f.avatar, 44), strong((f.added ? '★ ' : '') + f.name),
      muted(f.withGames > 0 ? `${f.withGames} games together · ${agoText(f.lastPlayed)}` : 'Added by you', 12),
      f.withGames > 0 ? rate(f.withWin, f.withGames) : '',
      () => { if (vm.picking) vm.togglePicked(f.id); else vm.nav.open(`friends/${f.id}`) })
  }))
  return out
}

// ----- home: Heroes -----

/** Hero suggestions and combo search, then every hero with your record on it; a hero opens its counters and matchups. */
function heroesTab(s) {
  let out = card(`<div class="grow">${strong('Hero suggestions')}${muted('Add the heroes picked so far and get heroes that counter the enemies and suit your team', 12)}</div><span class="chev">›</span>`, 'row', () => vm.nav.open('draft'))
  out += card(`<div class="grow">${strong('Item builder')}${muted('Pick your hero and both teams and get the items to buy against them', 12)}</div><span class="chev">›</span>`, 'row', () => vm.openItemBuilder())
  out += card(`<div class="grow">${strong('Hero combo search')}${muted('Public games with the heroes you pick on each side, and who won', 12)}</div><span class="chev">›</span>`, 'row', () => vm.nav.open('combo'))
  out += field('hero-q', 'Find a hero', s.heroQuery, v => { s.heroQuery = v })
  out += sortBar('heroes', ['GAMES', 'RECENT', 'BEST', 'WORST', 'NAME'])
  if (vm.games.some(g => g.pos != null)) out += roleChips(s.heroRole, r => { s.heroRole = r })
  // With a role chosen, your record on each hero counts only the games you played it in that role.
  const role = s.heroRole
  const mine = new Map()
  for (const g of vm.games) {
    if (role !== 0 && g.pos !== role) continue
    const l = mine.get(g.me.hero) ?? []
    l.push(g)
    mine.set(g.me.hero, l)
  }
  const q = s.heroQuery.trim().toLowerCase()
  const heroes = [...vm.heroes.values()]
    .filter(h => (!q || h.name.toLowerCase().includes(q)) && (role === 0 || mine.has(h.id)))
    .sort((a, b) => M.cmp(a.name, b.name))
  const sorted = M.ordered(heroes, vm.sort('heroes', 'GAMES'), vm.minGames,
    h => mine.get(h.id)?.length ?? 0, h => mine.get(h.id)?.filter(won).length ?? 0,
    h => Math.max(0, ...(mine.get(h.id) ?? []).map(g => g.start)), h => h.name)
  out += list(sorted.map(h => {
    const games = mine.get(h.id) ?? []
    return line(heroImg(h.id, 56), strong(h.name),
      muted(games.length === 0 ? "You haven't played it"
        : `You: ${plural(games.length, 'game', 'games')}` + (role !== 0 ? ` as ${posName(role)}` : '') + ` · last ${agoText(Math.max(...games.map(g => g.start)))}`, 12),
      games.length ? rate(games.filter(won).length, games.length) : '',
      () => vm.nav.open(`hero/${h.id}`))
  }))
  return out
}

// ----- home: Stats -----

/** You: profile, lifetime averages, sides, lane roles, game length, enemy heroes and the pros you've met. */
function statsTab() {
  const me = vm.me
  const info = vm.players.get(me)
  let out = card(label('Profile') + `<div class="h2">${esc(info?.rank ?? vm.profile?.rank ?? '…')}</div>` +
    muted([info?.mmr != null ? `MMR about ${info.mmr} (OpenDota's estimate)` : null, info?.country ? `Country: ${info.country}` : null, `${vm.history.length} games stored`].filter(Boolean).join(' · ')) +
    `<div class="row gap16">${extLink('Steam profile', steamUrl(me))}${extLink('OpenDota', `https://www.opendota.com/players/${me}`)}</div>`, 'col gap4')
  out += `<div class="col gap6">${label('Win rate by role', 'pt8')}${roleCards(vm.games)}</div>`
  out += patchList(vm.games, 'Win rate by patch')
  if (vm.totals.length) {
    out += label('Lifetime, average per game', 'pt8') + grid3(vm.totals.map(t => statCard(t.label, t.average, t.sum)))
  }
  out += `<div class="col gap6">${label('Radiant or Dire', 'pt8')}${list(M.sideCounts(vm.games).map(countRow))}</div>`
  out += `<div class="col gap6">${label('Game length', 'pt8')}${list(M.lengthCounts(vm.games).map(countRow))}</div>`
  out += enemyList(M.enemyStats(vm.games), 'Enemy heroes')
  out += label("Pro players you've played with", 'pt8') + sortBar('pros', ['RECENT', 'GAMES', 'NAME'])
  const pros = vm.pros && M.ordered(vm.pros, vm.sort('pros', 'RECENT'), vm.minGames, p => p.withGames + p.againstGames, p => p.withWin + p.againstWin, p => p.lastPlayed, p => p.name)
  if (pros == null) out += muted('Loading…')
  else if (pros.length === 0) out += muted('None of your stored games had a pro player in them.')
  else out += list(pros.map(p => line(avatar(p.avatar, 40), strong(p.name), muted([p.team, `${agoText(p.lastPlayed)}`].filter(Boolean).join(' · '), 12),
    `<div class="right">${p.withGames > 0 ? muted(`with ${p.withWin}–${p.withGames - p.withWin}`, 12) : ''}${p.againstGames > 0 ? muted(`against ${p.againstWin}–${p.againstGames - p.againstWin}`, 12) : ''}</div>`,
    () => vm.lookUp(p.id))))
  return out
}

const grid3 = cards => `<div class="grid3">${cards.join('')}</div>`

/** Your win rate in each role as cards, three to a row, with the record and games under each. */
function roleCards(games) {
  const roles = M.roleCounts(games)
  if (roles.length === 0) return roleList(games)
  return grid3(roles.map(c => statCard(c.label, `${pct(c.win, c.games)}%`, `${c.win}W ${c.games - c.win}L · ${c.games} games`, rateColor(c.win, c.games)))) +
    roleNote(roles.reduce((t, c) => t + c.games, 0), games.length)
}

/**
 * Your record in each patch you played in, newest first: patches change heroes and items, so a hero that did well for
 * you in one may not in the next.
 */
function patchList(games, heading) {
  const patches = M.patchCounts(games)
  if (patches.length === 0) return ''
  const s = st(`patches:${heading}`, { all: false })
  return `<div class="col gap6">${label(heading, 'pt8')}${list((s.all ? patches : patches.slice(0, 4)).map(countRow))}` +
    (patches.length > 4 ? link(s.all ? 'Show fewer' : `All ${patches.length} patches`, () => { s.all = !s.all }) : '') + '</div>'
}

/**
 * A record as carry, mid, offlane, support and hard support, with how many games that's from: yours, or with `who`,
 * `pos` and `win`, a friend's.
 */
function roleList(games, who = null, pos = undefined, win = undefined) {
  const roles = M.roleCounts(games, pos, win)
  if (roles.length === 0) {
    return who == null
      ? muted("Roles are known only for games OpenDota has analysed, and none of these are yet. Open a game and tap Request analysis to add it.") + positionProgress()
      : muted(`No position known for ${who} in these games yet.`)
  }
  return list(roles.map(countRow)) + roleNote(roles.reduce((t, c) => t + c.games, 0), games.length, who)
}

/** Where the roles come from, under a list of them: `known` of `total` games, yours or (with `who`) a friend's. */
function roleNote(known, total, who = null) {
  const pending = vm.positionsDone < vm.positionsTotal
  return muted(`From the ${known} of ${total} games with a known position: OpenDota's estimate, from the lanes and farm of the whole team, so a lane swap or a support in mid counts right` +
    (who == null && pending ? ". Games whose positions aren't fetched yet go by your lane and last hits alone." : '.'), 12) +
    (who == null ? positionProgress() : '')
}

/** How far fetching every player's position in your analysed games has got, while it isn't done. */
function positionProgress() {
  if (vm.positionsDone >= vm.positionsTotal) return ''
  return muted(`Positions fetched for ${vm.positionsDone} of ${vm.positionsTotal} analysed games` + (vm.fetchingPositions ? ', newest first' : '') +
    '. The rest come in while this page is open, about 25 games a minute; on mobile data, games over a week old wait for Wi-Fi.', 12)
}

/** Enemy heroes in the order chosen: the games you lost or won against them, win rate, games or how recent. */
function enemyList(enemies, heading) {
  const s = st(`enemies:${heading}`, { all: false })
  const sort = vm.sort('enemies', 'LOST')
  const beat = sort === 'BEAT' || sort === 'BEST'
  const sorted = M.ordered(enemies, sort, vm.minGames, h => h.n, h => h.w, h => h.last)
  let out = label(heading, 'pt8') + sortBar('enemies', ['LOST', 'BEAT', 'WORST', 'BEST', 'GAMES', 'RECENT'])
  if (enemies.length === 0) out += muted('No games here.')
  out += list((s.all ? sorted : sorted.slice(0, 15)).map(h => line(heroImg(h.hero, 56), strong(heroName(h.hero)),
    muted((beat ? `You beat it ${h.w} of ${h.n} times` : `It beat you ${h.n - h.w} of ${h.n} times`) + (sort === 'RECENT' && h.last > 0 ? ` · last met ${agoText(h.last)}` : ''), 12),
    rate(h.w, h.n), () => vm.nav.open(`hero/${h.hero}`))))
  if (sorted.length > 15) out += link(s.all ? 'Show fewer' : `Show all ${sorted.length}`, () => { s.all = !s.all })
  return `<div class="col gap6">${out}</div>`
}

// ----- one friend, or several -----

function friendsScreen(ids) {
  const key = ids.join(',')
  effect(`friends:${key}:${vm.dataVersion}`, () => vm.loadFriends(ids))
  effect(`players:${key}`, () => ids.forEach(id => vm.loadPlayer(id)))
  if (ids.length === 1) effect(`overall:${key}`, () => vm.loadOverall(ids))
  const data = vm.shared(ids)
  const group = ids.length > 1
  const s = st(`friends:${key}`, { tab: 0, side: 'TOGETHER', focus: ids[0], outcome: 'ALL' })
  const focus = s.focus
  const focusName = vm.nameOf(focus)
  const heroSort = vm.sort('friend-heroes', 'GAMES')
  const comboSort = vm.sort('combos', 'GAMES')
  // With several friends, only the games you all played on one team count.
  const eff = group ? 'TOGETHER' : s.side
  const byHero = l => M.ordered(l, heroSort, vm.minGames, h => h.n, h => h.w, h => h.last, h => heroName(h.hero))

  let out = ''
  if (group) {
    out += `<div class="col gap8"><div class="row gap8">${ids.map(id => avatar(vm.avatarOf(id), 48)).join('')}</div><div class="h1">${esc(ids.map(id => vm.nameOf(id)).join(', '))}</div>${muted(`Your games with all ${ids.length} of them on your team`)}</div>`
  } else {
    const p = vm.players.get(ids[0])
    const lastTogether = data?.games[0]
    out += `<div class="row gap14">${avatar(vm.avatarOf(ids[0]), 64)}<div class="grow"><div class="h1 ellipsis">${esc(vm.nameOf(ids[0]))}</div>${idLine(ids[0])}` +
      (p ? muted([p.rank, p.mmr != null ? `MMR about ${p.mmr}` : null, p.country].filter(Boolean).join(' · '), 12) : '') +
      (lastTogether ? muted(`Last played together ${agoText(lastTogether.start + lastTogether.duration)}`) : '') + '</div></div>'
  }
  out += periodBar()
  if (data == null) {
    out += statRow([statCard('games', '…', 'loading')])
  } else {
    const tn = data.together.length
    const tw = data.together.filter(won).length
    const cards = [statCard(group ? 'as a party' : 'together', tn > 0 ? `${pct(tw, tn)}%` : '–', `${tw}W ${tn - tw}L`, rateColor(tw, tn))]
    if (!group) {
      const vs = data.games.filter(g => !ally(g, ids[0]))
      const vw = vs.filter(won).length
      cards.push(statCard('against', vs.length ? `${pct(vw, vs.length)}%` : '–', `you ${vw}–${vs.length - vw}`, rateColor(vw, vs.length)))
      cards.push(statCard('games', `${data.games.length}`, 'in all'))
    } else {
      cards.push(statCard('games', `${tn}`, 'as a party'))
    }
    out += statRow(cards)
  }
  const capped = group ? null : vm.overall.get(ids[0])
  if (capped?.capped) {
    const name = vm.nameOf(ids[0])
    const n = data?.together.length
    out += `<div class="card warn col gap4"><div class="warn-title">${n != null ? `${n} games together known. ` : ''}Earlier games may be missing</div>` +
      muted(`OpenDota has only ${name}'s latest ${capped.games} games: when someone makes their match data public, Steam shares just their newest 500. ` +
        `Games you played together before those, while ${name}'s data was private, show them as an anonymous player, so they can't be counted here. Every game from now on counts.`, 12) + '</div>'
  }
  if (data == null) {
    out += muted(vm.firstSync ? `Storing all your games for the first time… ${vm.stored} so far` : 'Loading games…')
  } else {
    const pool = data.pool(eff, focus)
    const poolN = pool.length
    if (data.together.length) {
      const form = data.together.slice(0, 20).map(won)
      out += `<div class="col gap6">${label(group ? `last ${form.length} as a party, newest first` : `last ${form.length} together, newest first`)}${formStrip(form)}</div>`
    }
    const topTheirs = data.theirs('TOGETHER', focus)
    if (topTheirs.length) {
      const open = () => { s.tab = 1; s.side = 'TOGETHER' }
      out += `<div class="col gap6"><div class="row">${label(`${focusName}'s top heroes with you`, 'grow')}<span class="more" ${act(open)}>all ${topTheirs.length} heroes ›</span></div>` +
        `<div class="grid3">${topTheirs.slice(0, 3).map(h => `<div class="card col gap4 pad8 click" ${act(open)}>${heroImg(h.hero, 88)}<div class="strong ellipsis fg13">${esc(heroName(h.hero))}</div><div class="fg12" style="color:${rateColor(h.w, h.n)}">${h.n} games · ${pct(h.w, h.n)}%</div></div>`).join('')}</div></div>`
    }
    out += tabs(['Games', 'Theirs', 'Yours', 'Both', 'Combos', 'Enemies', 'Breakdown'], s.tab, i => { s.tab = i }, true)
    if (s.tab !== 0) {
      if (group && (s.tab === 1 || s.tab === 3)) out += chipRow(null, ids.map(id => chip(vm.nameOf(id), focus === id, () => { s.focus = id })).join(''))
      if (!group) {
        out += chipRow(null, chip(`Together ${data.together.length}`, s.side === 'TOGETHER', () => { s.side = 'TOGETHER' }) +
          chip(`Against ${data.games.filter(g => !ally(g, focus)).length}`, s.side === 'AGAINST', () => { s.side = 'AGAINST' }) +
          chip(`All ${data.games.length}`, s.side === 'ALL', () => { s.side = 'ALL' }))
      }
      const where = eff === 'TOGETHER' ? (group ? 'with all of you on one team' : 'on the same team') : eff === 'AGAINST' ? `with ${focusName} against you` : 'with or against each other'
      out += muted({
        1: `Heroes ${focusName} picked in ${poolN} games ${where}, with how often and the record on each.`,
        2: `Heroes you picked in ${poolN} games ${where}, with how often and the record on each.`,
        3: `Heroes you and ${focusName} have both picked, in different games, in ${poolN} games ${where}, and each of your records on them.`,
        5: `The heroes on the other team in ${poolN} games ${where}, and how you did against each.`,
        6: `Your record in ${poolN} games ${where}, by side, game length and your role, and ` + (group ? "each one's role." : `${focusName}'s role and yours together.`),
      }[s.tab] ?? (group ? 'Each set of heroes you all picked' : `Each pair of heroes you and ${focusName} picked`) + ` in ${poolN} games ${where}. A set picked again in another game adds to its count and win rate.`)
    }
    switch (s.tab) {
      case 0: {
        const shown = M.withOutcome(group ? data.together : data.games, s.outcome)
        out += chipRow('Result', Object.entries(M.OUTCOMES).map(([o, l]) => chip(l, s.outcome === o, () => { s.outcome = o })).join(''))
        if (shown.length === 0) out += muted(s.outcome !== 'ALL' ? 'No games match this filter.' : group ? 'No stored games with all of you on one team.' : 'No stored games together.')
        out += list(shown.slice(0, 1000).map(g => gameCard(g, ids)))
        if (shown.length > 1000) out += muted(`Showing your newest 1000 of ${shown.length} games; the stats count all of them.`)
        break
      }
      case 1:
      case 2: {
        const l = byHero(s.tab === 1 ? data.theirs(eff, focus) : data.mine(eff, focus))
        out += sortBar('friend-heroes', ['GAMES', 'RECENT', 'BEST', 'WORST', 'NAME'])
        if (l.length === 0) out += muted('No games here.')
        out += list(l.map(h => line(heroImg(h.hero, 64), strong(heroName(h.hero)), muted(`${plural(h.n, 'game', 'games')} · ${pct(h.n, poolN)}% of picks`, 12), rate(h.w, h.n))))
        break
      }
      case 3: {
        const both = data.both(eff, focus)
        if (both.length === 0) out += muted("No hero you've both picked in these games.")
        out += list(both.map(b => card(`<div class="row gap10">${heroImg(b.hero, 56)}${strong(heroName(b.hero))}</div>${bothLine('You', b.myN, b.myW)}${bothLine(focusName, b.theirN, b.theirW)}`, 'col gap6')))
        break
      }
      case 4: {
        const combos = M.ordered(data.combos(eff, focus), comboSort, vm.minGames, c => c.n, c => c.w, c => c.last)
        out += sortBar('combos', ['GAMES', 'RECENT', 'BEST', 'WORST'])
        if (combos.length === 0) out += muted('No games here.')
        out += list(combos.map(c => comboRow(c, ids)))
        break
      }
      case 5: out += enemyList(M.enemyStats(pool), 'Enemy heroes'); break
      case 6:
        out += `<div class="col gap6">${label('Radiant or Dire')}${list(M.sideCounts(pool).map(countRow))}${label('Game length', 'pt8')}${list(M.lengthCounts(pool).map(countRow))}${label('Your role', 'pt8')}${roleList(pool)}` +
          // Each friend's position, and their record in it: against you, their wins are your losses.
          (group ? ids : [focus]).map(id => {
            const name = vm.nameOf(id)
            return label(`${name}'s role`, 'pt8') + roleList(pool.filter(g => g.others.has(id)), name, g => data.posOf(g, id), g => data.wonBy(g, id))
          }).join('') +
          (group ? '' : (() => {
            const pairs = data.rolePairs(focus, focusName)
            return label('Your roles together', 'pt8') + (pairs.length === 0 ? muted('No game together with both your positions known yet.')
              : list(pairs.map(countRow)) + muted(`Your record on the same team, by your position and ${focusName}'s.`, 12))
          })()) + '</div>'
        break
    }
  }
  out += '<div class="col">'
  if (!group) {
    const id = ids[0]
    const compared = vm.compared().includes(id)
    out += link(vm.updating ? `Fetching ${vm.nameOf(id)}'s K/D/A…` : 'Update now', () => vm.loadFriends(ids, true)) +
      link(vm.isSaved(id) ? '★ In your friends: tap to remove' : '+ Add to your friends', () => vm.toggleSaved(id)) +
      link(compared ? 'In your comparison: tap to remove' : '+ Add to your comparison', () => vm.toggleCompare(id)) +
      (compared ? link('Open the comparison', () => vm.nav.open('compare')) : '') +
      extLink('Open their Steam profile', steamUrl(id)) +
      extLink('Open their OpenDota profile', `https://www.opendota.com/players/${id}`)
  } else {
    out += link(vm.updating ? 'Fetching their K/D/A…' : 'Update now', () => vm.loadFriends(ids, true))
  }
  return `<div class="stack gap12">${out}</div></div>`
}

const bothLine = (who, n, w) =>
  `<div class="row"><div class="grow muted ellipsis" style="font-size:13px">${esc(who)}</div><span class="mono muted fg13">${plural(n, 'game', 'games')} · ${w}W ${n - w}L</span><span class="bold w52 tr" style="color:${rateColor(w, n)}">${pct(w, n)}%</span></div>`

function gameCard(g, ids) {
  const group = ids.length > 1
  let tag
  if (group) {
    const party = ids.every(id => ally(g, id))
    tag = `<span class="tag" style="color:${party ? C.accent : C.orange}">${party ? 'party' : 'split teams'}</span>`
  } else {
    const a = ally(g, ids[0])
    tag = `<span class="tag" style="color:${a ? C.accent : C.orange}">${a ? 'with' : 'against'}</span>`
  }
  let out = `<div class="row gap8">${resultBadge(won(g))}${tag}${muted(`${modeName(g.mode, g.lobby)} · ${Math.floor(g.duration / 60)}m`, 12, 'grow')}${muted(ago(g.start + g.duration), 12)}</div>`
  out += `<div class="row">${heroImg(g.me.hero, 56)}<div class="grow pl10"><div class="fg12 ellipsis">You · ${esc(heroName(g.me.hero))}</div><div class="mono bold">${kda(g.me) ?? '–'}</div>${g.pos ? muted(posName(g.pos), 11) : ''}</div>`
  if (!group) {
    const them = g.others.get(ids[0])
    if (them) out += `${heroImg(them.hero, 56)}<div class="grow pl10"><div class="fg12 ellipsis">${esc(heroName(them.hero))}</div><div class="mono bold"${kda(them) ? '' : ` style="color:${C.muted}"`}>${kda(them) ?? 'private'}</div>${them.pos ? muted(posName(them.pos), 11) : ''}</div>`
  }
  out += '</div>'
  if (group) {
    // Each friend's hero, with an orange ring on whoever was against you.
    out += `<div class="row gap8 top">${ids.map(id => {
      const seat = g.others.get(id)
      return `<div class="grow col center">${seat ? heroImg(seat.hero, 52, ally(g, id) ? null : C.orange) : ''}<div class="muted ellipsis fg11">${esc(vm.nameOf(id))}</div><div class="mono fg11">${seat ? kda(seat) ?? '' : ''}</div>${seat?.pos ? muted(posName(seat.pos), 11) : ''}</div>`
    }).join('')}</div>`
  }
  return card(out, 'col gap8', () => vm.nav.open(`match/${g.id}`))
}

/** One set of heroes: yours first, then each friend's, with who played what and the win rate when it was picked. */
function comboRow(c, ids) {
  const who = ['You', ...ids.map(id => vm.nameOf(id))]
  return card(`<div class="row"><div class="grow row gap6">${c.heroes.map(h => heroImg(h, c.heroes.length > 3 ? 44 : 52)).join('')}</div>${rate(c.w, c.n)}</div>` +
    muted(c.heroes.map((h, i) => `${who[i]}: ${heroName(h)}`).join(' · ') + ` · ${plural(c.n, 'game', 'games')}`, 12), 'col gap6 pad10')
}

// ----- one game, all ten players -----

/** What to call a player in a game: You, their name, or Anonymous for private match data. */
const playerName = p => (p.id != null && p.id === vm.me ? t('You') : p.name ?? (p.id == null ? t('Anonymous') : `ID ${p.id}`))

const ordinal = n => (lang === 'es' ? `${n}.º` : `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`)

const capital = t => t.charAt(0).toUpperCase() + t.slice(1)

/** A grade as a small coloured badge: S and A green to blue, B yellow, C orange, D red. */
const gradeBadge = (g, big = false) => `<span class="grade g${g}${big ? ' big' : ''}">${g}</span>`

function matchScreen(id, tab = 0, at = 0) {
  effect(`match:${id}`, () => vm.openMatch(id))
  const s = st(`match:${id}`, { opened: null, benched: null, graph: 0, tab, t: at, speed: 30, playing: false, timer: null })
  const m = vm.match?.id === id ? vm.match : null
  if (!m) return `<div class="stack">${muted(vm.matchError ?? 'Loading the game…')}</div>`
  const a = analyse(m, { name: playerName, heroName, me: vm.me })
  const byPlayer = new Map(a?.ranked.map(r => [r.p, r]) ?? [])
  const mine = m.players.find(p => p.id != null && p.id === vm.me)
  const length = `${Math.floor(m.duration / 60)}:${String(m.duration % 60).padStart(2, '0')}`

  // The score, each side in its colour, the winner marked.
  let out = `<div class="card scoreboard">` +
    `<div class="sb-side radiant${m.radiantWin ? ' win' : ''}"><span class="sb-name">Radiant</span>${m.radiantWin ? '<span class="sb-won">WON</span>' : ''}</div>` +
    `<div class="sb-mid"><div class="sb-score mono"><span class="r">${m.radiantScore}</span><span class="dash">–</span><span class="d">${m.direScore}</span></div><div class="muted fg12">${length}</div></div>` +
    `<div class="sb-side dire${m.radiantWin ? '' : ' win'}"><span class="sb-name">Dire</span>${m.radiantWin ? '' : '<span class="sb-won">WON</span>'}</div></div>`
  out += muted([modeName(m.mode, m.lobby), agoText(m.start + m.duration), mine ? (radiant(mine) === m.radiantWin ? 'You won' : 'You lost') : null, `Match ${m.id}`].filter(Boolean).join(' · '), 12, 'tc')
  out += tabs(['Scoreboard', 'Analysis', 'Highlights', 'Replay'], s.tab, i => { s.tab = i })
  if (s.tab === 1) return `<div class="stack gap10">${out}${analysisView(m, a, s)}</div>`
  if (s.tab === 2) return `<div class="stack gap10">${out}${highlightsView(m, s)}</div>`
  if (s.tab === 3) return `<div class="stack gap10">${out}${replayView(m, s)}</div>`

  if (a) {
    // The verdict: the best player, the roughest game, and you.
    const best = a.ranked[0]
    const worst = a.ranked[a.ranked.length - 1]
    const me = a.ranked.find(r => r.isMe)
    const vline = (tag, r, cls) => `<div class="row gap10">${heroImg(r.p.hero, 44)}<div class="grow"><div class="row gap6"><span class="vtag ${cls}">${tag}</span>${strong(r.who, 'fg14')}</div>${muted(`${r.hero} · ${r.p.kills}/${r.p.deaths}/${r.p.assists}`, 12)}</div>${gradeBadge(r.grade)}</div>`
    out += card(`<div class="row">${label('Verdict', 'grow')}${link('Full analysis ›', () => { s.tab = 1 })}</div>` + vline('BEST', best, 'best') +
      (me && me !== best && me !== worst ? vline(`YOU · ${ordinal(me.rank)}`, me, 'you') : '') + vline('WORST', worst, 'worst'), 'col gap8')
  }

  let graph
  if (m.goldAdv.length) {
    graph = `<div class="row gap6">${chip('Gold lead', s.graph === 0, () => { s.graph = 0 })}${chip('XP lead', s.graph === 1, () => { s.graph = 1 })}</div>` +
      leadGraph(s.graph === 0 || m.xpAdv.length === 0 ? m.goldAdv : m.xpAdv)
  } else {
    graph = muted("OpenDota hasn't analysed this game, so there's no gold or XP graph, purchase log, lanes or wards yet.")
    const req = vm.parseRequested.get(m.id)
    if (req === true) graph += muted('Analysis requested. It usually takes a few minutes, if the replay is still available.') + link('Check again', () => vm.reloadMatch(m.id))
    else if (req === false) graph += muted("OpenDota didn't accept the request. Try again later.")
    else graph += button('Request analysis', () => vm.requestParse(m.id))
  }
  out += card(graph, 'col gap8')

  for (const team of ['Radiant', 'Dire']) {
    const players = m.players.filter(p => (team === 'Radiant') === radiant(p))
    const won = (team === 'Radiant') === m.radiantWin
    const nw = players.reduce((t, p) => t + p.netWorth, 0)
    let rows = `<div class="team-head ${team.toLowerCase()}"><span class="strong">${team}</span>${won ? '<span class="sb-won">WON</span>' : ''}<span class="grow"></span>` +
      `<span class="muted fg12">${players.reduce((t, p) => t + p.kills, 0)} kills · ${short(nw)} net worth</span></div>`
    for (const p of players) rows += playerRow(m, p, byPlayer.get(p), s)
    out += `<div class="team ${team.toLowerCase()}">${rows}</div>`
  }
  out += extLink('Open the full game on OpenDota', `https://www.opendota.com/matches/${m.id}`)
  out += replayFile(m)
  return `<div class="stack gap10">${out}</div>`
}

// ----- one game: highlights and the replay -----

/** The game worked out for playing back, kept with it; null until it's analysed and the heroes are known. */
function playbackOf(m) {
  if (!m.parsed || vm.heroes.size === 0) return null
  if (m.pb?.heroes !== vm.heroes || m.pb?.items !== vm.itemsByKey) {
    m.pb = playback(m.raw, { heroKey: id => vm.heroes.get(id)?.key ?? '', heroName, itemCost: k => vm.itemsByKey.get(k)?.cost ?? 0 })
    m.pb.heroes = vm.heroes
    m.pb.items = vm.itemsByKey
  }
  return m.pb
}

/** Where to get the replay itself: only Dota 2 on a computer plays it. */
function replayFile(m) {
  const how = `To watch it as it was played, open Dota 2 on a computer, go to Watch › Replays and search for match ${m.id}, or download the file and put it in Dota 2's replays folder.`
  return '<div class="col gap4">' + (m.replayUrl ? extLink('Download the replay file', m.replayUrl) : '') + muted(how, 12) + '</div>'
}

/** Why there's nothing to play back yet, with the button to ask OpenDota for its analysis. */
function notParsed(m) {
  const req = vm.parseRequested.get(m.id)
  let out = muted("OpenDota hasn't analysed this game, so there are no highlights or replay to play back yet: they come from its analysis of the replay.")
  if (req === true) out += muted('Analysis requested. It usually takes a few minutes, if the replay is still available.') + link('Check again', () => vm.reloadMatch(m.id))
  else if (req === false) out += muted("OpenDota didn't accept the request. Try again later.")
  else out += button('Request analysis', () => vm.requestParse(m.id))
  return card(out, 'col gap8')
}

const sideColor = side => (side === 'Radiant' ? 'var(--radiant)' : side === 'Dire' ? 'var(--dire)' : C.muted)

/** The moments that decided the game, in order; each opens the replay a little before it. */
function highlightsView(m, s) {
  if (!m.parsed) return notParsed(m)
  const pb = playbackOf(m)
  if (!pb) return muted('Loading heroes…')
  if (pb.highlights.length === 0) return muted('Nothing stood out in this game.')
  const rows = pb.highlights.map(h => {
    const p = h.slot != null ? pb.players.find(x => x.player_slot === h.slot) : null
    // Who fell, as small portraits ringed in their side's colour, and what else there is to know.
    const victims = h.victims.map(v => pb.players.find(x => x.player_slot === v)).filter(Boolean)
    return card(`<div class="row gap10 top"><span class="mono fg13 w40">${M.clock(h.time)}</span><span class="dot mt6" style="background:${sideColor(h.side)}"></span>` +
      `${p ? heroImg(p.hero_id, 40) : ''}<div class="grow col gap4"><div class="fg14${h.big ? ' strong' : ''}">${esc(h.text)}</div>` +
      (victims.length ? `<div class="row gap4 wrap">${victims.map(v => heroImg(v.hero_id, 32, sideColor(v.player_slot < 128 ? 'Radiant' : 'Dire'))).join('')}</div>` : '') +
      h.lines.map(l => muted(l, 12)).join('') + `</div><span class="more">▶</span></div>`, '', () => {
      s.tab = 3
      s.t = Math.max(0, h.time - 10)
      s.playing = true
      startPlaying(m, s)
    })
  })
  return list(rows) + muted('Tap a moment to watch it in the replay, from 10 seconds before.', 12) + replayFile(m)
}

/** Moves the replay on while it plays, four times a second, and stops when the game, the tab or the page is left. */
function startPlaying(m, s) {
  if (s.timer) return
  s.timer = setInterval(() => {
    const pb = m.pb
    if (!s.playing || s.tab !== 3 || !pb || !location.hash.startsWith(`#match/${m.id}`) || vm.match?.id !== m.id) {
      clearInterval(s.timer)
      s.timer = null
      s.playing = false
      vm.redraw?.()
      return
    }
    s.t = Math.min(pb.duration, s.t + s.speed / 4)
    if (s.t >= pb.duration) s.playing = false
    vm.redraw?.()
  }, 250)
}

/** OpenDota's map grid (64 to 192, y up) on the map's picture, 300 across. */
const mx = x => (((x - 64) * 300) / 128).toFixed(1)
const my = y => (((192 - y) * 300) / 128).toFixed(1)
const pts = list => list.map(([x, y]) => `${mx(x)},${my(y)}`).join(' ')

/** The icons on the replay's map, drawn around 0,0, about 12 across: each thing's shape, in `fill`, outlined in `stroke`. */
const ICONS = {
  // An eye: observer wards yellow with a round pupil, sentries blue with a slit.
  obs: (fill, stroke) => `<path d="M-6.5 0Q0 -6 6.5 0Q0 6 -6.5 0Z" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/><circle r="2.1" fill="#20253a"/>`,
  sen: (fill, stroke) => `<path d="M-6.5 0Q0 -6 6.5 0Q0 6 -6.5 0Z" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/><rect x="-0.9" y="-2.6" width="1.8" height="5.2" rx="0.9" fill="#20253a"/>`,
  // A tower with battlements, a barracks' roof, the Ancient's crystal.
  tower: (fill, stroke) => `<path d="M-3.5 4.5V-1.5H-4.5V-5H-2.5V-3.5H-1V-5H1V-3.5H2.5V-5H4.5V-1.5H3.5V4.5Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`,
  rax: (fill, stroke) => `<path d="M-4.5 4V-0.5L0 -4.5L4.5 -0.5V4Z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`,
  ancient: (fill, stroke) => `<path d="M0 -7.5L5.5 0L0 7.5L-5.5 0Z" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/><path d="M0 -3.5L2.5 0L0 3.5L-2.5 0Z" fill="#20253a" fill-opacity="0.45"/>`,
  // A skull where a hero died.
  death: (fill, stroke) => `<circle cy="-1.2" r="4.3" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/><rect x="-2.6" y="1.8" width="5.2" height="2.8" rx="0.8" fill="${fill}"/><circle cx="-1.6" cy="-1.2" r="1.1" fill="#20253a"/><circle cx="1.6" cy="-1.2" r="1.1" fill="#20253a"/>`,
}

const icon = (kind, x, y, fill, stroke = 'none', extra = '') => `<g transform="translate(${x} ${y})"${extra}>${ICONS[kind](fill, stroke)}</g>`

/** An icon on its own, for the chips that show or hide each thing. */
const iconSvg = (kind, fill, stroke = 'none') => `<svg class="ricon" viewBox="-8 -8 16 16" aria-hidden="true">${ICONS[kind](fill, stroke)}</svg>`

/** What the replay's map shows at first: both sides, everything, no hero followed. */
const LAYERS = { side: 'both', heroes: true, obs: true, sen: true, buildings: true, deaths: true, focus: null }

/** Whether something of `side` shows with the map's side choice. */
const sideShown = (show, side) => show.side === 'both' || !side || show.side === side

/**
 * The map at a moment: lanes and river, buildings standing (faded once fallen), wards up, where fights' heroes died
 * and where heroes were last seen, each as its own icon, only as `show` picks. With a hero followed, only their wards,
 * deaths and last place show, over where they spent the laning phase.
 */
function replayMap(f, pb, show) {
  const mine = x => show.focus == null || x.slot === show.focus
  // The drawn map (ground, forest, river, lanes, bases), then everything on it.
  let svg = `<defs><clipPath id="hclip"><circle r="9"/></clipPath></defs><image href="${mapPicture()}" width="300" height="300"/>`
  if (show.focus != null) {
    // Where the followed hero spent the laning phase: brighter where they stood longer.
    const cells = pb.lanes.get(show.focus) ?? []
    const max = Math.max(1, ...cells.map(c => c.n))
    const c = sideColor(show.focus < 128 ? 'Radiant' : 'Dire')
    svg += cells.map(p => `<rect x="${mx(p.x)}" y="${my(p.y + 1)}" width="2.4" height="2.4" fill="${c}" fill-opacity="${(0.15 + (0.65 * p.n) / max).toFixed(2)}"/>`).join('')
  }
  if (show.buildings) {
    for (const b of f.buildings) {
      if (!sideShown(show, b.team)) continue
      const c = sideColor(b.team)
      svg += b.up ? icon(b.kind, mx(b.at[0]), my(b.at[1]), c, '#20253a') : icon(b.kind, mx(b.at[0]), my(b.at[1]), 'none', c, ' opacity="0.35"')
    }
  }
  for (const w of f.wards) {
    if (!sideShown(show, w.side) || !show[w.kind] || !mine(w)) continue
    svg += icon(w.kind, mx(w.x), my(w.y), w.kind === 'obs' ? C.yellow : C.accent, sideColor(w.side))
  }
  if (show.deaths) {
    for (const d of f.deathSpots) {
      if (!sideShown(show, d.side) || !mine(d)) continue
      svg += icon('death', mx(d.x), my(d.y), sideColor(d.side), '#20253a')
    }
  }
  if (show.heroes) {
    // Each hero where they were last seen, fading as it gets older.
    for (const p of f.players) {
      const side = p.slot < 128 ? 'Radiant' : 'Dire'
      if (!p.seen || !sideShown(show, side) || !mine(p)) continue
      const img = vm.heroes.get(p.hero)?.img
      const fade = (1 - (0.55 * p.seen.ago) / 90).toFixed(2)
      svg += `<g transform="translate(${mx(p.seen.x)} ${my(p.seen.y)})" opacity="${fade}">` +
        `<circle r="10.5" fill="#20253a" stroke="${sideColor(side)}" stroke-width="2"/>` +
        (img ? `<image href="${esc(img)}" x="-16" y="-9" width="32" height="18" clip-path="url(#hclip)" preserveAspectRatio="xMidYMid slice"/>` : '') + '</g>'
    }
  }
  return `<svg class="rmap" viewBox="0 0 300 300" role="img" aria-label="The map at this moment">${svg}</svg>`
}

/** A tile that shows or hides one kind of thing on the map: its icon, its name and how many there are now. */
const layerTile = (iconHtml, text, count, on, fn) =>
  `<span class="ltile${on ? ' on' : ''}" ${act(fn)}>${iconHtml}<span class="grow">${esc(text)}</span><span class="mono fg12">${count}</span></span>`

/**
 * The map's choices: which side, what shows (with how many of each there are at this moment), and a hero to follow,
 * picked from both teams' portraits. Your side reads "Your team" when you played.
 */
function mapFilters(m, f, pb, show) {
  const mine = m.players.find(p => p.id != null && p.id === vm.me)
  const sideName = side => (!mine ? side : (side === 'Radiant') === radiant(mine) ? 'Your team' : 'Enemies')
  const flip = k => () => { show[k] = !show[k] }
  const inSide = x => sideShown(show, x.side ?? x.team) && (show.focus == null || x.slot == null || x.slot === show.focus)
  const count = { obs: 0, sen: 0 }
  for (const w of f.wards) if (inSide(w)) count[w.kind]++
  const heroes = f.players.filter(p => p.seen && sideShown(show, p.slot < 128 ? 'Radiant' : 'Dire') && (show.focus == null || p.slot === show.focus)).length
  const standing = f.buildings.filter(b => b.up && sideShown(show, b.team)).length
  const deaths = f.deathSpots.filter(inSide).length
  let out = label('Map', 'pt6')
  out += chipRow(null, chip('Both teams', show.side === 'both', () => { show.side = 'both' }) +
    chip(sideName('Radiant'), show.side === 'Radiant', () => { show.side = 'Radiant' }) + chip(sideName('Dire'), show.side === 'Dire', () => { show.side = 'Dire' }))
  out += `<div class="lgrid">` +
    layerTile(`<span class="hdot"></span>`, 'Heroes last seen', heroes, show.heroes, flip('heroes')) +
    layerTile(iconSvg('obs', C.yellow), 'Observer wards', count.obs, show.obs, flip('obs')) +
    layerTile(iconSvg('sen', C.accent), 'Sentry wards', count.sen, show.sen, flip('sen')) +
    layerTile(iconSvg('tower', C.fg), 'Buildings standing', standing, show.buildings, flip('buildings')) +
    layerTile(iconSvg('death', C.fg), 'Deaths in fights', deaths, show.deaths, flip('deaths')) + '</div>'
  // Following a hero: tap a portrait, tap it again to see everyone.
  out += `<div class="row">${label('Follow a hero', 'grow')}${show.focus != null ? link('Everyone', () => { show.focus = null }) : ''}</div>`
  for (const side of ['Radiant', 'Dire']) {
    out += `<div class="row gap6 follow">${f.players.filter(p => (side === 'Radiant') === (p.slot < 128)).map(p =>
      `<span class="fhero${show.focus === p.slot ? ' on' : ''}${show.focus != null && show.focus !== p.slot ? ' off' : ''}" style="border-color:${sideColor(side)}" ${act(() => { show.focus = show.focus === p.slot ? null : p.slot })}>${heroImg(p.hero, 54)}</span>`).join('')}</div>`
  }
  if (show.focus != null) {
    const p = f.players.find(x => x.slot === show.focus)
    const where = !p.seen ? 'Not seen in the last 90 s'
      : p.seen.how === 'ward' ? `Last seen ${p.seen.ago} s ago, placing a ward` : `Last seen ${p.seen.ago} s ago, dying in a fight`
    out += muted(`${heroName(p.hero)}: ${where}`, 12) +
      muted("The shading is where they spent the laning phase, brighter where they stood longer. Their wards and deaths show on their own.", 11)
  }
  out += muted("OpenDota doesn't record where heroes walked: a hero shows where they were last seen, placing a ward or dying in a fight, for 90 seconds, fading as it gets older. Towers, barracks and Ancients fade once destroyed; wards are ringed in their side's colour.", 11)
  return card(out, 'col gap8')
}

/**
 * The game played back: a clock to play, pause or drag, the score and gold lead, the map, every hero alive or
 * waiting to respawn with kills, deaths, net worth, last hits and big items, and the latest events.
 */
function replayView(m, s) {
  if (!m.parsed) return notParsed(m)
  const pb = playbackOf(m)
  if (!pb) return muted('Loading heroes…')
  const f = frameAt(pb, s.t)
  const lead = f.lead == null ? '' : f.lead === 0 ? 'even' : `${f.lead > 0 ? 'Radiant' : 'Dire'} +${short(Math.abs(f.lead))} gold`
  let out = card(
    `<div class="row gap10"><span class="mono bold fg20" style="color:var(--radiant)">${f.radiant}</span><span class="mono bold fg20">${M.clock(Math.floor(s.t))}</span>` +
    `<span class="mono bold fg20" style="color:var(--dire)">${f.dire}</span><span class="grow"></span>${muted(lead, 12)}</div>` +
    `<input type="range" min="0" max="${pb.duration}" step="1" value="${Math.floor(s.t)}" aria-label="Time in the game" data-in="${on(v => { s.t = +v })}">` +
    `<div class="row gap6">${button(s.playing ? '❚❚ Pause' : '▶ Play', () => {
      if (s.t >= pb.duration) s.t = 0
      s.playing = !s.playing
      if (s.playing) startPlaying(m, s)
    })}<span class="grow"></span>${[10, 30, 60].map(x => chip(`${x}×`, s.speed === x, () => { s.speed = x })).join('')}</div>`,
    'col gap8 replay-bar')
  s.layers ??= { ...LAYERS }
  out += replayMap(f, pb, s.layers)
  out += mapFilters(m, f, pb, s.layers)
  for (const side of ['Radiant', 'Dire']) {
    const rows = f.players.filter(p => (side === 'Radiant') === (p.slot < 128)).map(p => {
      const status = p.dead ? `<span class="fg12" style="color:${C.red}">${p.respawn != null ? `dead · back in ${p.respawn}s` : 'dead'}</span>` : ''
      return `<div class="row gap8 prow"><span class="${p.dead ? 'dead' : ''}">${heroImg(p.hero, 48)}</span><div class="grow col gap2">` +
        `<div class="row gap6"><span class="strong ellipsis fg13">${esc(heroName(p.hero))}</span>${status}</div>` +
        `<div class="row gap3">${p.items.map(b => itemIcon(vm.itemsByKey.get(b.key)?.id ?? 0, 24)).join('')}</div></div>` +
        `<div class="pfigs"><span class="mono bold">${p.kills}/${p.deaths}</span><span class="muted fg11">${p.netWorth != null ? `${short(p.netWorth)} NW` : ''}${p.lastHits != null ? ` · ${p.lastHits} LH` : ''}</span></div></div>`
    }).join('')
    out += `<div class="team ${side.toLowerCase()}"><div class="team-head ${side.toLowerCase()}"><span class="strong">${side}</span><span class="grow"></span><span class="muted fg12">K/D · net worth · last hits</span></div>${rows}</div>`
  }
  out += label('Latest', 'pt6')
  out += f.feed.length === 0 ? muted('Nothing has happened yet.') : list(f.feed.map(e =>
    `<div class="row gap8"><span class="mono muted fg12 w40">${M.clock(e.time)}</span><span class="dot" style="background:${sideColor(e.side)}"></span><span class="fg13 grow">${esc(e.text)}</span></div>`))
  out += muted("Items shown are the big ones (1000 gold or more) bought so far, latest last, as the purchase log tells; what's sold or used up isn't known. Assists over time aren't in OpenDota's data.", 11)
  return out + replayFile(m)
}

/** One player on the scoreboard: hero, name, rank in the analysis, K/D/A, farm, then items and what opens under them. */
function playerRow(m, p, r, s) {
  const mine = p.id != null && p.id === vm.me
  const friendChip = p.id != null && !mine ? chip(vm.isSaved(p.id) ? '★' : '+ friend', vm.isSaved(p.id), () => vm.toggleSaved(p.id, p.name)) : ''
  const nameLine = `<div class="row gap6"><span class="strong ellipsis"${p.id == null ? ` style="color:${C.muted}"` : ''}>${esc(playerName(p))}</span>${r ? gradeBadge(r.grade) : ''}</div>`
  const sub = muted([heroName(p.hero), r ? posName(r.pos) : p.pos ? posName(p.pos) : null, p.rankTier != null ? M.rankName(p.rankTier) : null].filter(Boolean).join(' · '), 12, 'ellipsis')
  const figs = `<div class="pfigs"><span class="mono bold">${p.kills}/${p.deaths}/${p.assists}</span>` +
    `<span class="muted fg11">${short(p.netWorth)} NW · ${p.lastHits}/${p.denies} · ${p.gpm}/${p.xpm}</span></div>`
  let row = `<div class="row gap10 prow${p.id != null && !mine ? ' click' : ''}" ${p.id != null && !mine ? act(() => vm.openPlayer(p)) : ''}>` +
    `${r ? `<span class="rank">${r.rank}</span>` : ''}${heroImg(p.hero, 56)}<div class="grow">${nameLine}${sub}</div>${figs}</div>`
  // What they ended the game with: six slots, the neutral item, then the backpack, faded.
  row += `<div class="row gap3 items">${p.items.map(it => itemIcon(it, 34)).join('')}<span class="w4"></span>${p.neutral ? itemIcon(p.neutral, 30) : ''}${p.backpack.filter(Boolean).map(it => itemIcon(it, 24, true)).join('')}</div>`
  const subs = []
  if (p.purchases.length) subs.push(`<span class="sublink" ${act(() => { s.opened = s.opened === p.slot ? null : p.slot })}>${s.opened === p.slot ? 'Hide purchases' : `Purchases (${p.purchases.length}) ›`}</span>`)
  if (p.benchmarks.length) subs.push(`<span class="sublink" ${act(() => { s.benched = s.benched === p.slot ? null : p.slot })}>${s.benched === p.slot ? 'Hide benchmarks' : 'Benchmarks ›'}</span>`)
  if (subs.length || friendChip) row += `<div class="row">${subs.join('')}<span class="grow"></span>${friendChip}</div>`
  row += timeBar(m, p, s)
  if (s.benched === p.slot) row += benchList(p.benchmarks)
  if (s.opened === p.slot) {
    row += `<div class="flow pad6">${p.purchases.map(b => `<div class="col center">${itemIcon(vm.itemsByKey.get(b.key)?.id ?? 0, 34)}<span class="mono muted fg10">${M.clock(b.time)}</span></div>`).join('')}</div>`
  }
  return `<div class="col player${mine ? ' me' : ''}">${row}</div>`
}

/**
 * A bar under a player on the scoreboard, at the end of the game at first, to drag to any moment: then it shows what
 * they had by then (kills, deaths, last hits, denies, net worth, gold and XP per minute, damage, healing, wards,
 * smokes, runes, buybacks and big items), and whether they were dead. Only for games OpenDota has analysed.
 */
function timeBar(m, p, s) {
  const raw = m.raw?.players?.find(x => x.player_slot === p.slot)
  s.at ??= {}
  const t = s.at[p.slot] ?? m.duration
  const d = playerAt(raw, t, m.duration, key => vm.itemsByKey.get(key)?.cost ?? 0)
  if (!d) return ''
  let out = `<div class="row gap8 tbar"><input type="range" min="0" max="${m.duration}" step="10" value="${Math.min(t, m.duration)}" aria-label="Time in the game" data-in="${on(v => { s.at[p.slot] = +v >= m.duration - 5 ? m.duration : +v })}">` +
    `<span class="mono fg12 w52 tr">${M.clock(Math.min(t, m.duration))}</span></div>`
  if (d.end) return out + muted(`Drag to see ${heroName(p.hero)} at any moment of the game.`, 11)
  const n = v => (v == null ? '–' : short(v))
  const cell = (lbl, v) => `<div class="tcell"><span class="muted fg11">${esc(lbl)}</span><span class="mono fg13">${esc(v)}</span></div>`
  out += `<div class="col gap6 tpanel">` +
    `<div class="row gap8"><span class="strong fg13 grow">${esc(`At ${M.clock(t)}`)}</span>` +
    (d.dead != null ? `<span class="fg12" style="color:${C.red}">${esc(`dead · back in ${d.dead}s`)}</span>` : '') +
    link('End', () => { s.at[p.slot] = m.duration }, 'fg13') + '</div>' +
    `<div class="tgrid">` +
    cell('K/D', `${d.kills}/${d.deaths}`) + cell('Last hits', `${d.lastHits ?? '–'}/${d.denies ?? '–'}`) + cell('Net worth', n(d.netWorth)) +
    cell('GPM', d.gpm ?? '–') + cell('XPM', d.xpm ?? '–') + cell('XP', n(d.xp)) +
    cell('Hero damage', n(d.heroDamage)) + cell('Tower damage', n(d.towerDamage)) + cell('Healing', n(d.healing)) +
    cell('Wards', `${d.observers}/${d.sentries}`) + cell('Smokes', d.smokes) + cell('Runes', d.runes) +
    (d.buybacks ? cell('Buybacks', d.buybacks) : '') + '</div>' +
    (d.items.length ? `<div class="flow gap3">${d.items.map(k => itemIcon(vm.itemsByKey.get(k)?.id ?? 0, 30)).join('')}</div>` : muted('No items of 1000 gold or more yet.', 11)) +
    muted('Last hits, net worth, GPM, XP and damage are as of the last whole minute. Wards are observers/sentries placed; items are the ones of 1000 gold or more bought so far. Assists are only known for the whole game.', 11) +
    '</div>'
  return out
}

/** The written analysis: how the game went, who did best and worst and why, you, then all ten from best to worst. */
function analysisView(m, a, s) {
  if (!a) return muted('This game was too short, or had too few players, to rate anyone: an abandon or a remake, most likely.')
  const best = a.ranked[0]
  const worst = a.ranked[a.ranked.length - 1]
  const me = a.ranked.find(r => r.isMe)
  const teamLine = team => {
    const rs = a.ranked.filter(r => r.side === team)
    const one = r => `${r.who} (${r.hero})`
    if (rs[0].isMe) return t('On {0}, you were the best and {1} the weakest.', [team, one(rs[4])])
    if (rs[4].isMe) return t('On {0}, {1} was the best and you the weakest.', [team, one(rs[0])])
    return t('On {0}, {1} was the best and {2} the weakest.', [team, one(rs[0]), one(rs[4])])
  }
  let text = `<p>${esc(a.story)}</p>` +
    `<p><b class="c-best">Best player:</b> ${esc(t('{0} {1}.', [who(best), best.text]))}</p>` +
    `<p><b class="c-worst">Roughest game:</b> ${esc(t('{0} {1}.', [who(worst), worst.text]))}</p>` +
    `<p>${esc(`${teamLine(m.radiantWin ? 'Radiant' : 'Dire')} ${teamLine(m.radiantWin ? 'Dire' : 'Radiant')}`)}</p>`
  if (me) {
    const tops = me.good.slice(0, 3).map(x => said(x, true))
    const lows = me.bad.slice(0, 3).map(x => said(x, true))
    text += `<p><b class="c-you">You:</b> ${esc(t('{0} of 10 and {1} on {2}, on {3} as {4}, grade {5} ({6}/100).', [ordinal(me.rank), ordinal(me.teamRank), me.side, me.hero, posName(me.pos).toLowerCase(), me.grade, me.score]))}` +
      (tops.length ? ` ${esc(t('You {0}.', [joinAnd(tops)]))}` : '') +
      (lows.length ? ` ${esc(t('To work on: you {0}.', [joinAnd(lows)]))}` : tops.length ? '' : ` ${esc(t('Nothing stood out either way.'))}`) + '</p>'
  }
  let out = card(label('What happened') + `<div class="prose">${text}</div>`, 'col gap8')
  out += label('Best to worst', 'pt6')
  out += list(a.ranked.map(r => {
    const tint = r.side === 'Radiant' ? 'radiant' : 'dire'
    return card(`<div class="row gap10"><span class="rank big">${r.rank}</span>${heroImg(r.p.hero, 56)}<div class="grow">` +
      `<div class="row gap6"><span class="dot ${tint}"></span>${strong(r.who, 'fg14')}</div>${muted(`${r.hero} · ${posName(r.pos)} · ${r.p.kills}/${r.p.deaths}/${r.p.assists}`, 12, 'ellipsis')}</div>` +
      `<div class="col center gap2">${gradeBadge(r.grade, true)}<span class="muted fg11">${r.score}</span></div></div>` +
      `<span class="meter wide"><span class="g${r.grade}" style="width:${r.score}%"></span></span>` +
      `<div class="fg13 readable">${esc(capital(r.text))}.</div>` + playerDetails(m, r.p, s), `col gap8${r.isMe ? ' me' : ''}`)
  }))
  out += muted('How it\'s rated: a score out of 100 from how each player did on their hero against everyone else on it (OpenDota\'s benchmarks: GPM, XPM, last hits, damage), their share of their team\'s kills, how often they died, their share of the team\'s hero damage, and tower damage for cores or healing, wards and stuns for supports. Winners get 4 points more. ' +
    (a.parsed ? "Roles are OpenDota's estimate from the replay, weighing the whole team's lanes and farm, so a lane swap or a support in mid is rated in the role they played." : "OpenDota hasn't analysed this game, so roles are guessed from net worth on each team, and lanes and wards don't count."), 11)
  return out
}

/** A hero's ID by its name in Dota's files (npc_dota_hero_ and all), worked out again when the heroes change. */
let heroKeys = { heroes: null, ids: new Map() }
function heroIdOf(key) {
  if (heroKeys.heroes !== vm.heroes) heroKeys = { heroes: vm.heroes, ids: new Map([...vm.heroes.values()].map(h => [`npc_dota_hero_${h.key}`, h.id])) }
  return heroKeys.ids.get(key) ?? null
}

/**
 * A player's details under their place in the analysis, opened one at a time: who they killed and died to most,
 * wards, sentries, smokes and dust bought, wards placed and destroyed, stacks, runes, Roshans, fights, time dead and
 * key items, as far as OpenDota knows them.
 */
function playerDetails(m, p, s) {
  const open = s.details === p.slot
  let out = `<span class="sublink" ${act(() => { s.details = open ? null : p.slot })}>${esc(open ? 'Hide details' : 'Details ›')}</span>`
  if (!open) return out
  const rows = details(m.raw?.players?.find(x => x.player_slot === p.slot), m.duration, {
    heroName, heroId: heroIdOf, item: key => vm.itemsByKey.get(key),
  })
  if (rows.length === 0) return out + muted("OpenDota has nothing more on this player in this game.", 12)
  return out + `<div class="col gap4 details">${rows.map(([l, v]) => `<div class="row gap10 top"><span class="muted fg12 dl">${esc(l)}</span><span class="fg12 dv">${esc(v)}</span></div>`).join('')}</div>` +
    (m.parsed ? '' : muted("OpenDota hasn't analysed this game, so wards, items bought and more aren't known yet.", 11))
}

/** Radiant's lead each minute as bars: green above the line while Radiant is ahead, red below while Dire is. */
function leadGraph(values) {
  const max = Math.max(1, ...values.map(Math.abs))
  const w = 600, h = 120, mid = h / 2
  const bar = w / Math.max(1, values.length)
  const bars = values.map((v, i) => {
    const bh = (v / max) * (mid - 2)
    return `<rect x="${(i * bar).toFixed(2)}" y="${(bh > 0 ? mid - bh : mid).toFixed(2)}" width="${Math.max(1, bar - 1).toFixed(2)}" height="${Math.abs(bh).toFixed(2)}" fill="${v >= 0 ? C.green : C.red}"/>`
  }).join('')
  return `<div class="col gap2"><div class="row">${muted('Radiant ahead', 11, 'grow')}${muted(`+${short(max)}`, 11)}</div>` +
    `<svg class="graph" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><line x1="0" y1="${mid}" x2="${w}" y2="${mid}" stroke="${C.muted}" stroke-opacity="0.5" stroke-width="1" vector-effect="non-scaling-stroke"/>${bars}</svg>` +
    `<div class="row">${muted('Dire ahead', 11, 'grow')}${muted(`${values.length - 1} min`, 11)}</div></div>`
}

/** How a player did against everyone else on the same hero: the value, and a bar for the share they did better than. */
function benchList(items) {
  return `<div class="col gap5 bench">${items.map(b => {
    const p = Math.max(0, Math.min(100, Math.trunc(b.pct * 100)))
    const c = p >= 50 ? C.green : C.red
    return `<div class="row"><div class="grow fg12 ellipsis">${esc(b.label)}</div><span class="fg12 w52">${b.raw < 10 ? b.raw.toFixed(2) : short(b.raw)}</span><span class="meter"><span style="width:${p}%;background:${c}"></span></span><span class="fg12 w40 pl6" style="color:${c}">${p}%</span></div>`
  }).join('')}${muted('The bar is the share of players on this hero who did worse.', 11)}</div>`
}

// ----- one hero: your record and its matchups -----

function heroScreen(id) {
  effect(`pro:${id}`, () => vm.loadProMatchups(id))
  effect(`pub:${id}`, () => vm.loadHeroData([id]))
  effect(`build:${id}`, () => vm.loadItemBuild(id))
  const s = st(`hero:${id}`, { source: 0, sort: 0, pos: 0 })
  const name = heroName(id)
  const asHero = vm.games.filter(g => g.me.hero === id)
  const vsHero = vm.games.filter(g => g.enemies.includes(id))
  const base = s.source === 0 ? M.enemyStats(asHero) : vm.proMatchups.get(id) ?? []
  // Best and worst only count matchups seen often enough to mean something.
  const min = s.source === 0 ? vm.minGames : 20
  const matchups = s.sort === 1 ? base.filter(h => h.n >= min).sort((a, b) => b.w / b.n - a.w / a.n)
    : s.sort === 2 ? base.filter(h => h.n >= min).sort((a, b) => a.w / a.n - b.w / b.n)
    : [...base].sort((a, b) => b.n - a.n)
  const aw = asHero.filter(won).length
  const vw = vsHero.filter(won).length
  let out = `<div class="row gap14">${heroImg(id, 120)}<div class="h1">${esc(name)}</div></div>`
  out += statRow([
    statCard(`you as ${name}`, asHero.length ? `${pct(aw, asHero.length)}%` : '–', `${aw}W ${asHero.length - aw}L`, rateColor(aw, asHero.length)),
    statCard('you against it', vsHero.length ? `${pct(vw, vsHero.length)}%` : '–', `${vw}W ${vsHero.length - vw}L`, rateColor(vw, vsHero.length)),
  ])
  if (asHero.some(g => g.pos != null)) out += `<div class="col gap6">${label(`You as ${name}, by role`, 'pt6')}${roleList(asHero)}</div>`
  if (asHero.length) out += patchList(asHero, `You as ${name}, by patch`)
  out += teamCombosCard(id)
  out += `<div class="col gap8">${label(`${name}'s items this patch`, 'pt6')}${posChips(id, s.pos, p => { s.pos = p })}</div>`
  out += itemBuildCard(id, s.pos) + neutralCard(id, s.pos)
  out += card(`<div class="grow">${strong(`Items for ${name} against an enemy team`)}${muted('Pick the heroes in the game and get what to buy against them', 12)}</div><span class="chev">›</span>`, 'row', () => vm.openItemBuilder(id))
  out += countersCard(id)
  out += label(`Matchups: ${name} against each hero`, 'pt6')
  out += chipRow(null, chip('Your games', s.source === 0, () => { s.source = 0 }) + chip('Pro games', s.source === 1, () => { s.source = 1 }) +
    '<span class="w8"></span>' + chip('Most games', s.sort === 0, () => { s.sort = 0 }) + chip('Best', s.sort === 1, () => { s.sort = 1 }) + chip('Worst', s.sort === 2, () => { s.sort = 2 }))
  out += muted((s.source === 0 ? `Your record as ${name} against each enemy hero.` : `${name}'s record against each hero in pro games.`) +
    (s.sort !== 0 ? ` Best and worst count heroes met ${min} times or more.` : ''))
  if (s.source === 0 && asHero.length === 0) out += muted(`You haven't played ${name}.`)
  if (s.source === 1 && !vm.proMatchups.has(id)) out += muted('Loading…')
  out += list(matchups.map(h => line(heroImg(h.hero, 56), strong(`vs ${heroName(h.hero)}`), muted(plural(h.n, 'game', 'games'), 12), rate(h.w, h.n), () => vm.nav.open(`hero/${h.hero}`))))
  return `<div class="stack gap10">${out}</div>`
}

/**
 * The heroes that played on your team with this one, alone or two at a time, and how your team did with them: in the
 * games you played it, or every game it was on your team. A search narrows to combos with a given hero.
 */
function teamCombosCard(hero) {
  const name = heroName(hero)
  const s = st(`teamCombos:${hero}`, { mine: true, size: 1, query: '', all: false })
  const sort = vm.sort('heroCombos', 'BEST')
  const combos = M.teamCombos(vm.games, hero, s.size, s.mine)
  const q = s.query.trim().toLowerCase()
  const sorted = M.ordered(combos.filter(c => !q || c.heroes.some(h => heroName(h).toLowerCase().includes(q))), sort, vm.minGames, c => c.n, c => c.w, c => c.last)
  let out = label('Combos in your games') +
    chipRow(null, chip(`You as ${name}`, s.mine, () => { s.mine = true }) + chip(`${name} on your team`, !s.mine, () => { s.mine = false })) +
    chipRow(null, chip('With 1 hero', s.size === 1, () => { s.size = 1 }) + chip('With 2 heroes', s.size === 2, () => { s.size = 2 })) +
    sortBar('heroCombos', ['BEST', 'GAMES', 'WORST', 'RECENT']) +
    field(`combo-q-${hero}`, 'With a hero…', s.query, v => { s.query = v }) +
    muted((s.mine ? `Your record as ${name}` : `Your record with ${name} on your team, whoever played it,`) +
      (s.size === 1 ? ' with each hero beside it.' : ' with each pair of heroes beside it.') +
      (sort === 'BEST' || sort === 'WORST' ? ` Best and worst rank combos played ${vm.minGames} times or more.` : ''), 12)
  if (sorted.length === 0) out += muted(combos.length === 0 ? (s.mine ? `You haven't played ${name} in this period.` : `${name} hasn't been on your team in this period.`) : 'No combos with that hero.')
  out += list((s.all ? sorted : sorted.slice(0, 8)).map(c => `<div class="row line">${c.heroes.map(h => `<span class="click pr6" ${act(() => vm.nav.open(`hero/${h}`))}>${heroImg(h, 48)}</span>`).join('')}<div class="grow pl4"><div class="strong fg14 clamp2">${esc(c.heroes.map(heroName).join(' + '))}</div>${muted(plural(c.n, 'game', 'games') + (sort === 'RECENT' ? ` · last ${agoText(c.last)}` : ''), 11)}</div>${rate(c.w, c.n)}</div>`))
  if (sorted.length > 8) out += link(s.all ? 'Show fewer' : `Show all ${sorted.length}`, () => { s.all = !s.all })
  return card(out, 'col gap8')
}

/** Chips for the positions a hero has enough professional games in this patch to show its items for, and Any. */
function posChips(hero, chosen, onPick) {
  const data = vm.heroItems.get(hero)
  if (!data) return ''
  const shown = Object.entries(POSITIONS).filter(([p]) => data.games(+p) >= M.HeroItems.MIN_GAMES)
  if (shown.length < 2) return ''
  return chipRow('Role', chip('Any', chosen === 0, () => onPick(0)) + shown.map(([p, l]) => chip(l, chosen === +p, () => onPick(+p))).join(''))
}

/** Where a hero's item figures come from, for position `asked` (0 for any) when they're from `pos` in `games` games this patch. */
const itemSource = (name, asked, pos, games) =>
  `From ${num(games)} professional games with ${name} in patch ${M.Patches.dataName}` +
  (pos !== 0 ? ` as ${posName(pos).toLowerCase()}` : '') +
  (asked !== 0 && pos === 0 ? ` (too few as ${posName(asked).toLowerCase()}, so every position counts)` : '') + ', from OpenDota.'

/**
 * What a hero buys in this patch's professional games in position `pos` (0 for any), phase by phase: the most bought
 * items as a build to follow, and with Details, every item with how often it was bought.
 */
function itemBuildCard(hero, pos = 0) {
  const build = vm.itemBuild(hero, pos)
  const s = st(`build:${hero}`, { details: false })
  let out = `<div class="row">${label('Item build', 'grow')}${build ? link(s.details ? 'Less' : 'Details', () => { s.details = !s.details }) : ''}</div>`
  if (!build) out += muted(vm.itemsLoading.has(hero) ? 'Loading this patch\'s professional games… (a few seconds)' : "Couldn't load the build from OpenDota.")
  else if (build.phases.every(p => p.items.length === 0)) out += muted(`No recent professional games with ${heroName(hero)}.`)
  else {
    out += list(build.phases.filter(p => p.items.length).map(phase => {
      let inner = `<div class="row"><span class="strong fg14">${esc(phase.label)}</span>${muted(`  ${phase.window}`, 12, 'pl6')}</div>`
      if (s.details) {
        // Bars against the phase's most bought item.
        const top = Math.max(1, phase.items[0][1])
        inner += list(phase.items.slice(0, 12).map(([id, n]) => `<div class="row">${itemIcon(id, 32)}<span class="grow fg13 ellipsis pl8">${esc(vm.items.get(id)?.name ?? `Item ${id}`)}</span><span class="meter dark"><span style="width:${(n / top) * 100}%;background:${C.accent}"></span></span><span class="muted fg12 w44 pl6">×${n}</span></div>`))
      } else {
        inner += `<div class="flow">${phase.items.slice(0, 6).map(([id]) => `<div class="col center w52">${itemIcon(id, 44)}<span class="muted fg10 clamp2 tc">${esc(vm.items.get(id)?.name ?? '')}</span></div>`).join('')}</div>`
      }
      return `<div class="col gap6">${inner}</div>`
    }))
    out += muted(build.patch ? `${itemSource(heroName(hero), pos, build.pos, build.games)} ×N is how many games it was bought in.`
      : `The items most bought on ${heroName(hero)} in recent professional games, from OpenDota: this patch's couldn't be loaded. ×N is how many times.`, 11)
  }
  return card(out, 'col gap10')
}

/**
 * The neutral items professionals pick on a hero in this patch in position `pos` (0 for any), tier by tier: the most
 * picked artifacts, with how often and the win rate with each, and the enchantments most picked with them.
 */
function neutralCard(hero, pos = 0) {
  const data = vm.heroItems.get(hero)
  const tiers = data ? data.neutrals(pos, vm.itemsByKey) : []
  const name = heroName(hero)
  let out = label('Neutral items')
  if (!data) out += muted(vm.itemsLoading.has(hero) ? 'Loading…' : "Couldn't load neutral items from OpenDota.")
  else if (tiers.length === 0) out += muted(`No neutral items recorded for ${name} in professional games this patch.`)
  else {
    out += `<div class="tiers">${tiers.map(t => {
      const picked = t.artifacts.reduce((n, a) => n + a.n, 0)
      const enchanted = t.enchantments.reduce((n, a) => n + a.n, 0)
      return `<div class="col gap6"><span class="tier">Tier ${t.tier}</span>` +
        list(t.artifacts.slice(0, 3).map(a => `<div class="row gap8">${itemIcon(a.item?.id ?? 0, 32)}<span class="grow fg13 ellipsis">${esc(a.name)}</span>` +
          `<span class="muted fg12 w40 tr">${pct(a.n, picked)}%</span><span class="fg12 w64 tr" style="color:${rateColor(a.w, a.n)}">${pct(a.w, a.n)}% won</span></div>`)) +
        (t.enchantments.length ? muted('Enchantment: ' + t.enchantments.slice(0, 2).map(e => `${e.name} (${pct(e.n, enchanted)}%, ${pct(e.w, e.n)}% won)`).join(' or '), 12) : '') + '</div>'
    }).join('')}</div>`
    const p = data.posFor(pos)
    out += muted(`${itemSource(name, pos, p, data.games(p))} The first % is how often it's picked in that tier; few picks say little about the win rate.`, 11)
  }
  return card(out, 'col gap10')
}

/**
 * The heroes that do best and worst against this one, and best with it, in recent public games: how many win-rate
 * points better or worse than usual, each opening its own page.
 */
function countersCard(hero) {
  const name = heroName(hero)
  const data = vm.heroData.get(hero)
  const s = st(`counters:${hero}`, { tab: 0, all: false })
  let out = label('Counters in public games') +
    chipRow(null, chip('Good against it', s.tab === 0, () => { s.tab = 0 }) + chip('Bad against it', s.tab === 1, () => { s.tab = 1 }) + chip('Good with it', s.tab === 2, () => { s.tab = 2 }))
  if (!data) {
    const loading = vm.heroDataLoading.has(hero)
    out += muted(loading ? 'Loading recent public games… (a few seconds)' : vm.heroDataError ?? '')
    if (!loading && vm.heroDataError) out += link('Try again', () => vm.loadHeroData([hero]))
  } else {
    const ids = s.tab === 2 ? [...data.with.keys()] : [...data.vs.keys()]
    const scored = ids.map(h => [h, s.tab === 2 ? data.synergy(h, vm.heroes.get(h)?.pubWin) : data.counter(h, vm.heroes.get(h)?.pubWin)]).filter(p => p[1] != null)
    scored.sort(s.tab === 1 ? (a, b) => a[1] - b[1] : (a, b) => b[1] - a[1])
    out += muted({ 0: `Pick these against ${name}: they win more than their usual against it.`, 1: `Avoid these against ${name}: it beats them more than usual.`, 2: `${name} and these win more than their usual on one team.` }[s.tab] +
      ` ${name} wins ${(data.base * 100).toFixed(1)}% of ${num(Math.floor(data.games / 5))} recent games.`, 12)
    out += list((s.all ? scored : scored.slice(0, 8)).map(([h, delta]) => {
      const x = s.tab === 2 ? data.with.get(h) : data.vs.get(h)
      return line(heroImg(h, 48), strong(heroName(h)), x ? muted(`${num(x.n)} games ${s.tab === 2 ? 'together' : 'against'}`, 11) : '',
        `<span class="bold" style="color:${delta >= 0 ? C.green : C.red}">${M.signed(delta)}</span>`, () => vm.nav.open(`hero/${h}`))
    }))
    if (scored.length > 8) out += link(s.all ? 'Show fewer' : `Show all ${scored.length}`, () => { s.all = !s.all })
  }
  out += muted('The number is win-rate points above or below usual. From OpenDota\'s public games of the last few days.', 11)
  return card(out, 'col gap8')
}

// ----- picking heroes, for combo search and suggestions -----

/** A team's heroes, each removed with a tap, and a chip to add one. */
function pickSide(heading, heroes, max, picking, onPick, onRemove, onDrop = null) {
  const drop = onDrop ? ` data-drop="${on(onDrop)}"` : ''
  return `<div class="col gap6 pad4"${drop}>${label(heading)}<div class="flow gap8">${heroes.map(h => `<div class="col center click"${onDrop ? ` data-drag="${h}"` : ''} ${act(() => onRemove(h))}>${heroImg(h, 60)}${muted(`✕ ${heroName(h)}`, 11)}</div>`).join('')}` +
    (heroes.length < max ? chip(picking ? 'Picking…' : '+ Add hero', picking, onPick) : '') + '</div></div>'
}

/** A search box and every hero not taken yet; tapping one picks it. */
function heroPicker(s, taken, onPick) {
  const q = s.query.trim().toLowerCase()
  const heroes = [...vm.heroes.values()].filter(h => !taken.includes(h.id) && (!q || h.name.toLowerCase().includes(q))).sort((a, b) => M.cmp(a.name, b.name))
  return field('pick-q', 'Find a hero', s.query, v => { s.query = v }) +
    list(heroes.map(h => `<div class="row line click" ${act(() => onPick(h.id))}>${heroImg(h.id, 48)}<span class="pl12">${esc(h.name)}</span></div>`))
}

// ----- hero combo search -----

function comboSearchScreen() {
  const s = st('combo', { a: [], b: [], picking: 0, query: '' })
  const side = (heading, key, which) => pickSide(heading, s[key], 5, s.picking === which,
    () => { s.picking = s.picking === which ? 0 : which; s.query = '' }, h => { s[key] = s[key].filter(x => x !== h) },
    // Dragged here from the other side, when this one has room.
    h => {
      const other = key === 'a' ? 'b' : 'a'
      if (s[key].length >= 5 || !s[other].includes(h)) return
      s[other] = s[other].filter(x => x !== h)
      s[key] = [...s[key], h]
    })
  let out = muted("Pick up to 5 heroes for each side. It finds recent public games with all of side A's heroes on one team and all of side B's on the other, and who won.") +
    side('Side A', 'a', 1) + side('Side B', 'b', 2)
  if (s.picking !== 0) {
    out += heroPicker(s, [...s.a, ...s.b], h => {
      const key = s.picking === 1 ? 'a' : 'b'
      if (s[key].length < 5) s[key] = [...s[key], h]
      s.picking = 0
    })
  } else {
    out += button(vm.finding ? 'Searching…' : 'Search', () => vm.findCombo(s.a, s.b), (s.a.length > 0 || s.b.length > 0) && !vm.finding)
    if (vm.findError) out += muted(vm.findError)
    const found = vm.found
    if (found) {
      if (found.length === 0) out += muted('No recent public games with these heroes.')
      else {
        const w = found.filter(f => f.teamAWin).length
        out += `<div class="strong" style="color:${rateColor(w, found.length)}">Side A won ${w} of ${found.length} (${pct(w, found.length)}%)</div>`
        out += list(found.map(f => card(`<div class="row gap8">${resultBadge(f.teamAWin)}${muted(`for side A · ${agoText(f.start)}`, 12, 'grow')}</div>` +
          `<div class="row gap4">${f.teamA.map(h => heroImg(h, 40)).join('')}</div><div class="row gap4">${f.teamB.map(h => heroImg(h, 40)).join('')}</div>`,
        'col gap6 pad10', () => vm.nav.open(`match/${f.id}`))))
      }
    }
  }
  return `<div class="stack gap10">${out}</div>`
}

// ----- hero suggestions -----

/** Pick the heroes already in the draft, on the other team and on yours, and get heroes that counter and fit them. */
function draftScreen() {
  const s = st('draft', { picking: 0, query: '', role: 0, mine: false, all: false })
  const enemies = vm.draftEnemies
  const allies = vm.draftAllies
  const picked = [...enemies, ...allies]
  effect(`draft:${picked.join(',')}`, () => vm.loadHeroData(picked))
  effect('heroPositions', () => vm.loadHeroPositions())
  const loading = picked.filter(h => vm.heroDataLoading.has(h)).length
  const played = new Map()
  for (const g of vm.games) { const l = played.get(g.me.hero) ?? []; l.push(g); played.set(g.me.hero, l) }
  const candidates = [...vm.heroes.values()].filter(h => (s.role === 0 || M.heroPositions(h, vm.heroPositions).has(s.role)) && (!s.mine || played.has(h.id)))
  const suggestions = M.suggest(enemies, allies, vm.heroData, candidates)
  const pick = which => () => { s.picking = s.picking === which ? 0 : which; s.query = '' }

  let out = muted('Add the heroes already picked. Suggestions counter the enemy heroes and do well with your team\'s, from recent public games.')
  out += pickSide('Enemy team', enemies, 5, s.picking === 1, pick(1), h => { vm.draftEnemies = vm.draftEnemies.filter(x => x !== h) }, h => vm.moveDraftHero(h, 'enemies'))
  // Swapping puts you on the other team: its heroes become yours, and yours the enemy's.
  if (picked.length && s.picking === 0) {
    out += enemies.length <= 4 ? link('⇅ Swap teams', () => vm.swapDraft()) : muted("⇅ Swap teams: the enemy team is full, so there's no pick left for you there.", 12)
  }
  out += pickSide('Your team (not counting you)', allies, 4, s.picking === 2, pick(2), h => { vm.draftAllies = vm.draftAllies.filter(x => x !== h) }, h => vm.moveDraftHero(h, 'allies'))
  if (vm.draftNote) out += `<div class="fg13" style="color:${C.yellow}">${esc(vm.draftNote)}</div>`
  if (picked.length && s.picking === 0) out += muted('Tap a hero to take it off, or drag it onto the other team.', 12) + link('Clear all', () => { vm.draftEnemies = []; vm.draftAllies = []; vm.draftNote = null })
  if (s.picking !== 0) {
    out += heroPicker(s, picked, h => {
      if (s.picking === 1 && vm.draftEnemies.length < 5) vm.draftEnemies = [...vm.draftEnemies, h]
      if (s.picking === 2 && vm.draftAllies.length < 4) vm.draftAllies = [...vm.draftAllies, h]
      s.picking = 0
    })
    return `<div class="stack gap10">${out}</div>`
  }
  if (picked.length === 0) return `<div class="stack gap10">${out}${link('Item builder ›', () => vm.openItemBuilder())}</div>`
  out += `<div class="col gap8">${roleChips(s.role, r => { s.role = r })}${chipRow('Show', chip('Every hero', !s.mine, () => { s.mine = false }) + chip("Heroes I've played", s.mine, () => { s.mine = true }))}</div>`
  out += muted(loading > 0 ? `Loading matchups for ${loading} ${loading === 1 ? 'hero' : 'heroes'}… a few seconds each`
    : vm.heroDataError ?? 'Best picks first. The score adds up how many win-rate points above its usual each one does against each enemy and with each ally.', 12)
  if (suggestions.length === 0 && loading === 0) out += muted('No suggestions with these choices.')
  out += list((s.all ? suggestions : suggestions.slice(0, 20)).map(x => {
    const games = played.get(x.hero) ?? []
    const parts = [...x.vs.map(([h, d]) => `vs ${heroName(h)} ${M.signed(d)}`), ...x.with.map(([h, d]) => `with ${heroName(h)} ${M.signed(d)}`)]
    return card(`<div class="row">${heroImg(x.hero, 56)}<div class="grow pl10">${strong(heroName(x.hero))}${muted(games.length === 0 ? "You haven't played it" : `You: ${games.length} games · ${pct(games.filter(won).length, games.length)}% won`, 12)}</div>` +
      `<span class="score-big" style="color:${x.score >= 0 ? C.green : C.red}">${M.signed(x.score)}</span></div><div class="muted fg11 clamp3">${esc(parts.join(' · '))}</div>`,
    'col gap4 pad10', () => vm.nav.open(`hero/${x.hero}`))
  }))
  if (suggestions.length > 20) out += link(s.all ? 'Show fewer' : `Show all ${suggestions.length}`, () => { s.all = !s.all })
  out += link('Item builder for these teams ›', () => vm.openItemBuilder())
  return `<div class="stack gap10">${out}</div>`
}

// ----- item builder -----

/**
 * Pick your hero, your position and the heroes on both teams (the same teams as the hero suggestions), add the items
 * you've seen on them, and get the items to buy against that enemy team, then the build and neutral items
 * professionals use on your hero.
 */
function itemsScreen() {
  // picking: 0 none, 1 an enemy, 2 an ally, 3 your hero, 4 an item for the open hero.
  const s = st('items', { picking: 0, query: '', selected: null })
  const hero = vm.buildHero != null ? vm.heroes.get(vm.buildHero) : null
  const enemies = vm.draftEnemies
  const allies = vm.draftAllies
  const open = s.selected != null && (enemies.includes(s.selected) || allies.includes(s.selected)) ? s.selected : null
  effect('heroPositions', () => vm.loadHeroPositions())
  const load = [vm.buildHero, open, ...allies].filter(h => h != null)
  effect(`items:${load.join(',')}`, () => load.forEach(h => vm.loadItemBuild(h)))
  const usual = hero ? Math.min(...M.heroPositions(hero, vm.heroPositions)) : 1
  const pos = vm.buildPos || (Number.isFinite(usual) ? usual : 1)
  const itemsOf = h => (vm.draftItems.get(h) ?? []).map(id => vm.items.get(id)).filter(Boolean)
  const picks = !hero ? [] : recommendItems({
    hero, pos,
    enemies: enemies.map(e => vm.heroes.get(e)).filter(Boolean), enemyItems: new Map(enemies.map(e => [e, itemsOf(e)])),
    allies, allyItems: new Map(allies.map(a => [a, itemsOf(a)])),
    build: vm.itemBuild(hero.id, pos), allyBuilds: new Map(allies.map(a => [a, vm.itemBuild(a)]).filter(([, b]) => b)),
    itemsByKey: vm.itemsByKey,
  })
  const pickChip = (which, text) => chip(s.picking === which ? 'Picking…' : text, s.picking === which, () => { s.picking = s.picking === which ? 0 : which; s.query = ''; s.selected = null })

  const side = (heading, heroes, max, which) => `<div class="col gap6 pad4" data-drop="${on(h => vm.moveDraftHero(h, which === 1 ? 'enemies' : 'allies'))}">${label(heading)}<div class="flow gap8">${heroes.map(h => {
    const its = vm.draftItems.get(h) ?? []
    return `<div class="pickhero click${open === h ? ' on' : ''}" data-drag="${h}" ${act(() => { s.selected = open === h ? null : h; s.picking = 0; s.query = '' })}>${heroImg(h, 60)}` +
      `<div class="muted fg11 ellipsis">${esc(heroName(h))}</div>${its.length ? `<div class="flow gap1">${its.map(i => itemIcon(i, 18)).join('')}</div>` : ''}</div>`
  }).join('')}${heroes.length < max ? pickChip(which, '+ Add hero') : ''}</div></div>`

  let out = muted("Pick your hero and the heroes in the game, and tap a hero to add the items you've seen on them. You get items against the enemy team, then the build and neutral items professionals use on your hero.")
  out += card(`<div class="col gap6">${label('Your hero')}<div class="row gap12">${hero ? `${heroImg(hero.id, 72)}<div class="grow">${strong(hero.name)}${muted(posName(pos), 12)}</div>` : '<div class="grow"></div>'}` +
    `${pickChip(3, hero ? 'Change' : '+ Pick your hero')}</div></div>`, 'col')
  out += side('Enemy team', enemies, 5, 1)
  // Swapping puts you on the other team: its heroes become yours, and yours the enemy's.
  if (enemies.length + allies.length > 0 && s.picking === 0) {
    out += enemies.length <= 4 ? link('⇅ Swap teams', () => vm.swapDraft()) : muted("⇅ Swap teams: the enemy team is full, so there's no pick left for you there.", 12)
  }
  out += side('Your team (not counting you)', allies, 4, 2)
  if (vm.draftNote) out += `<div class="fg13" style="color:${C.yellow}">${esc(vm.draftNote)}</div>`
  if (enemies.length + allies.length > 0 && s.picking === 0 && open == null) out += muted("Tap a hero to add the items you've seen on them, or drag it onto the other team.", 12)

  if (open != null) {
    const its = vm.draftItems.get(open) ?? []
    const name = heroName(open)
    let panel = `<div class="row gap10">${heroImg(open, 44)}<div class="grow strong">${esc(name)}'s items</div>${link('Done', () => { s.selected = null; s.picking = 0 })}</div>`
    if (its.length === 0) {
      panel += muted(enemies.includes(open) ? `Add the items you've seen on ${name}: you get items against what they do, a Butterfly or a BKB, say.`
        : `Add the items ${name} has: a team item they have (Pipe, Greaves, Spirit Vessel…) counts for the whole team.`, 12)
    }
    panel += `<div class="flow gap8">${its.map(id => `<div class="col center w52 click" ${act(() => vm.draftItems.set(open, its.filter(x => x !== id)))}>${itemIcon(id, 44)}<span class="muted fg10 clamp2 tc">✕ ${esc(vm.items.get(id)?.name ?? '')}</span></div>`).join('')}` +
      (its.length < 6 ? chip(s.picking === 4 ? 'Picking…' : '+ Add item', s.picking === 4, () => { s.picking = s.picking === 4 ? 0 : 4; s.query = '' }) : '') + '</div>'
    panel += `<span class="danger" ${act(() => {
      vm.draftEnemies = vm.draftEnemies.filter(x => x !== open)
      vm.draftAllies = vm.draftAllies.filter(x => x !== open)
      vm.draftItems.delete(open)
      s.selected = null
      s.picking = 0
    })}>Take ${esc(name)} off the team</span>`
    out += card(panel, 'col gap8 raised')
  }

  if (s.picking === 4 && open != null) {
    const q = s.query.trim().toLowerCase()
    const have = vm.draftItems.get(open) ?? []
    // With nothing typed, what this hero buys most in professional games; otherwise every item that matches.
    const items = q === ''
      ? [...(vm.itemBuild(open)?.buys ?? new Map())].sort((a, b) => b[1] - a[1]).map(([id]) => vm.items.get(id))
        .filter(it => it && trackable(it) && it.cost >= 1000 && !have.includes(it.id)).slice(0, 18)
      : [...vm.items.values()].filter(it => trackable(it) && !have.includes(it.id) && it.name.toLowerCase().includes(q)).sort((a, b) => M.cmp(a.name, b.name)).slice(0, 40)
    out += field('item-q', 'Find an item', s.query, v => { s.query = v })
    if (q === '') out += muted(items.length ? `What ${heroName(open)} buys most in pro games, or type an item's name.` : "Type an item's name.", 12)
    out += `<div class="picklist">${items.map(it => `<div class="row line click" ${act(() => {
      if (have.length < 6) vm.draftItems.set(open, [...have, it.id])
      s.picking = 0
      s.query = ''
    })}>${itemIcon(it.id, 44)}<span class="grow pl4">${esc(it.name)}</span>${muted(num(it.cost), 12)}</div>`).join('')}</div>`
    return `<div class="stack gap10">${out}</div>`
  }
  if (s.picking >= 1 && s.picking <= 3) {
    out += heroPicker(s, [...enemies, ...allies, ...(vm.buildHero != null ? [vm.buildHero] : [])], h => {
      if (s.picking === 1 && vm.draftEnemies.length < 5) vm.draftEnemies = [...vm.draftEnemies, h]
      if (s.picking === 2 && vm.draftAllies.length < 4) vm.draftAllies = [...vm.draftAllies, h]
      if (s.picking === 3) { vm.buildHero = h; vm.buildPos = 0 }
      s.picking = 0
    })
    return `<div class="stack gap10">${out}</div>`
  }
  if (!hero) return `<div class="stack gap10">${out}</div>`

  out += chipRow('Role', Object.entries(POSITIONS).map(([p, l]) => chip(l, pos === +p, () => { vm.buildPos = +p })).join(''))
  if (enemies.length === 0) {
    out += muted('Add the enemy heroes to get items against them.')
  } else {
    const needed = picks.filter(x => x.coveredBy == null)
    const covered = picks.filter(x => x.coveredBy != null)
    out += label('Against this enemy team', 'pt6')
    if (needed.length === 0) out += muted(`Nothing in particular for ${posName(pos).toLowerCase()} against these heroes: follow the build below.`)
    out += list(needed.map(x => itemPickCard(x, hero)))
    if (covered.length) {
      out += label('Your team has these', 'pt6') + muted('One of these per team is usually enough, and the ally named has it or usually builds it.', 12)
      out += list(covered.map(x => itemPickCard(x, hero)))
    }
    out += muted(`From what each enemy hero does, and the items you've added to them: invisibility, illusions, healing, evasion, magic or physical damage, disables, escapes, BKB, Linken's and so on. Of the items for each, the ones bought on ${hero.name} more often in professional games come first.`, 11)
  }
  out += label('Build', 'pt6') + itemBuildCard(hero.id, pos)
  out += neutralCard(hero.id, pos)
  return `<div class="stack gap10">${out}</div>`
}

/** An item against the enemy team: what it answers, in whom, and how often professionals buy it on your hero. */
function itemPickCard(x, hero) {
  const covered = x.coveredBy != null
  const sub = covered && x.has ? `${heroName(x.coveredBy)} has it`
    : covered ? `${heroName(x.coveredBy)} usually builds it`
    : x.proBuys > 0 ? `Bought in ${num(x.proBuys)} pro games on ${hero.name}`
    : `Not usually bought on ${hero.name}`
  let out = `<div class="row gap10">${itemIcon(x.item.id, 52, covered)}<div class="grow">${strong(x.item.name)}${muted(sub, 12)}</div>` +
    (x.enemies.length > 1 ? `<span class="pill">vs ${x.enemies.length}</span>` : '') + '</div>'
  out += list(x.why.map(([t, foes]) => `<div class="why"><span class="threat">${esc(THREATS[t][0])}</span> ${esc(`vs ${foes.join(', ')}: ${THREATS[t][1]}.`)}</div>`))
  // Your hero can go invisible already, so the invisibility isn't the point of this item.
  if (turnsInvisible(x.item) && heroThreats(hero).includes('INVIS')) out += muted(`${hero.name} can already go invisible: this is for what's above, not its invisibility.`, 12)
  return card(out, `col gap6${covered ? ' dim' : ''}`)
}

// ----- comparing friends -----

/** The most friends on the comparison at once; each one costs a few requests to OpenDota. */
const MAX_COMPARE = 10
const TOGETHER_SORTS = ['Games', 'Win %', 'Their KDA', 'Your KDA', 'Recent', 'A–Z']
const OVERALL_SORTS = ['Win %', 'Games', 'KDA', 'GPM', 'XPM', 'Kills', 'MMR', 'A–Z']
const PARTY_SORTS = ['Games', 'Win %', 'Recent', 'Your KDA', 'Size']

function compareScreen() {
  const s = st('compare', { view: 0, partySize: 0, partySort: 0, sortTogether: 0, sortOverall: 0, editing: false })
  const me = vm.me
  if (me == null) return ''
  // Until you choose, your five most played-with friends.
  const ids = vm.compared()
  const key = ids.join(',')
  effect(`compare:${key}:${vm.dataVersion}`, () => vm.loadCompare(ids))
  if (s.view === 1) effect(`overall:${key}`, () => vm.loadOverall([me, ...ids]))

  let out = tabs(['Together', 'Overall', 'Parties'], s.view, i => { s.view = i })
  if (s.view !== 1) out += periodBar()
  if (s.view === 2) return `<div class="stack gap10">${out}${partiesView(s)}</div>`
  out += muted(s.view === 0 ? 'Your games with each friend on your team: the record, and your average K/D/A next to theirs in those games.'
    : "Each player's whole career on OpenDota, side by side. Green beats you, red doesn't.", 12)
  out += `<div class="row">${muted(vm.comparing ? "Fetching friends' K/D/A…" : vm.compareIds.length === 0 ? 'Showing your 5 most played-with friends' : plural(ids.length, 'friend', 'friends'), 12, 'grow')}${link(s.editing ? 'Done' : 'Choose friends', () => { s.editing = !s.editing })}</div>`
  if (s.editing) {
    out += muted(`Tap to add or remove, up to ${MAX_COMPARE}.`, 12)
    out += list(vm.friendList(vm.showAllFriends, 'GAMES').map(f => {
      const sel = ids.includes(f.id)
      return line(`<span class="check${sel ? ' on' : ''}">${sel ? '✓' : ''}</span>${avatar(f.avatar, 36)}`, strong(f.name), muted(`${f.withGames} games together`, 12), '',
        () => vm.setCompare(sel ? ids.filter(x => x !== f.id) : ids.length < MAX_COMPARE ? [...ids, f.id] : ids))
    }))
    return `<div class="stack gap10">${out}</div>`
  }
  if (ids.length === 0) return `<div class="stack gap10">${out}${muted('No friends to compare yet. Play a few games with someone, or tap Choose friends.')}</div>`
  if (s.view === 0) {
    out += chipRow('Sort', TOGETHER_SORTS.map((l, i) => chip(l, s.sortTogether === i, () => { s.sortTogether = i })).join(''))
    const rows = ids.flatMap(id => {
      const d = vm.shared([id])
      if (!d) return []
      return [{ id, games: d.together, against: d.games.filter(g => !ally(g, id)), yours: M.avgKda(d.together.map(g => g.me)), theirs: M.avgKda(d.together.map(g => g.others.get(id)).filter(Boolean)) }]
    })
    for (const r of rows) { r.won = r.games.filter(won).length; r.last = r.games[0]?.start ?? 0 }
    const sorted = s.sortTogether === 1 ? M.ordered(rows, 'BEST', vm.minGames, r => r.games.length, r => r.won)
      : s.sortTogether === 2 ? [...rows].sort((a, b) => (b.theirs?.ratio ?? -1) - (a.theirs?.ratio ?? -1))
      : s.sortTogether === 3 ? [...rows].sort((a, b) => (b.yours?.ratio ?? -1) - (a.yours?.ratio ?? -1))
      : s.sortTogether === 4 ? [...rows].sort((a, b) => b.last - a.last)
      : s.sortTogether === 5 ? [...rows].sort((a, b) => M.cmp(vm.nameOf(a.id).toLowerCase(), vm.nameOf(b.id).toLowerCase()))
      : [...rows].sort((a, b) => b.games.length - a.games.length)
    if (rows.length === 0) out += muted(vm.firstSync ? `Storing your games first… ${vm.stored} so far` : 'Loading…')
    out += list(sorted.map(togetherCard))
    out += muted(`A friend's K/D/A shows only where their match data is public. Win % ranks friends with ${vm.minGames}+ games together first.`, 12)
  } else {
    out += chipRow('Sort', OVERALL_SORTS.map((l, i) => chip(l, s.sortOverall === i, () => { s.sortOverall = i })).join(''))
    const mine = vm.overall.get(me)
    const all = [me, ...ids]
    const value = id => {
      const o = vm.overall.get(id)
      switch (s.sortOverall) {
        case 0: return o && o.games > 0 ? o.win / o.games : null
        case 1: return o?.games
        case 2: return o?.kda
        case 3: return o?.avg.gold_per_min
        case 4: return o?.avg.xp_per_min
        case 5: return o?.avg.kills
        case 6: return vm.players.get(id)?.mmr
      }
      return null
    }
    const sorted = s.sortOverall === 7
      ? [...all].sort((a, b) => M.cmp(((a === me ? vm.profile?.name : vm.nameOf(a)) ?? '').toLowerCase(), ((b === me ? vm.profile?.name : vm.nameOf(b)) ?? '').toLowerCase()))
      : [...all].sort((a, b) => (value(b) ?? -1) - (value(a) ?? -1))
    out += list(sorted.map(id => overallCard(id, id === me, mine)))
  }
  return `<div class="stack gap10">${out}</div>`
}

function togetherCard(r) {
  const aw = r.against.filter(won).length
  let out = `<div class="row">${avatar(vm.avatarOf(r.id), 40)}<div class="grow pl12">${strong(vm.nameOf(r.id))}` +
    muted(`${r.games.length} together` + (r.last > 0 ? ` · last ${agoText(r.last)}` : '') + (r.against.length ? ` · against: you ${aw}–${r.against.length - aw}` : ''), 12) +
    `</div>${r.games.length ? rate(r.won, r.games.length) : ''}</div>`
  if (r.games.length) out += kdaLine('You', r.yours, null) + kdaLine(vm.nameOf(r.id), r.theirs, r.yours)
  return card(out, 'col gap6', () => vm.nav.open(`friends/${r.id}`))
}

/** Average K/D/A and its ratio on one line; with `against`, the ratio is green when it beats it and red when not. */
function kdaLine(who, k, against) {
  const tint = !k || !against ? C.fg : k.ratio >= against.ratio ? C.green : C.red
  return `<div class="row"><div class="grow muted ellipsis fg13">${esc(who)}</div>` +
    (k ? `<span class="fg13 pr10">${k.text}</span><span class="fg13 bold" style="color:${tint}">${k.ratio.toFixed(2)} KDA</span>` : muted('private', 13)) + '</div>'
}

function overallCard(id, isYou, mine) {
  const o = vm.overall.get(id)
  const info = vm.players.get(id)
  const tint = (theirs, yours) => (isYou || theirs == null || yours == null ? C.fg : theirs >= yours ? C.green : C.red)
  let out = `<div class="row">${avatar(isYou ? vm.profile?.avatar : vm.avatarOf(id), 40)}<div class="grow pl12">${strong(isYou ? `${vm.profile?.name ?? 'You'} (you)` : vm.nameOf(id))}` +
    muted([info?.rank, info?.mmr != null ? `MMR about ${info.mmr}` : null].filter(Boolean).join(' · ') || '…', 12) +
    `</div>${o && o.games > 0 ? rate(o.win, o.games) : ''}</div>`
  if (!o) out += muted('Loading…', 12)
  else if (o.games === 0) out += muted('No public games: their match data may be private.', 12)
  else {
    const a = f => o.avg[f]
    const m = f => mine?.avg[f]
    const fmt0 = v => (v == null ? '–' : v.toFixed(0))
    out += `<div class="figs">${figure('K / D / A', ['kills', 'deaths', 'assists'].map(f => (a(f) ?? 0).toFixed(1)).join(' / '), C.fg, 1.4)}${figure('KDA', o.kda != null ? o.kda.toFixed(2) : '–', tint(o.kda, mine?.kda))}${figure('Games', num(o.games))}</div>` +
      `<div class="figs">${figure('GPM', fmt0(a('gold_per_min')), tint(a('gold_per_min'), m('gold_per_min')))}${figure('XPM', fmt0(a('xp_per_min')), tint(a('xp_per_min'), m('xp_per_min')))}` +
      `${figure('Last hits', fmt0(a('last_hits')), tint(a('last_hits'), m('last_hits')))}${figure('Hero dmg', a('hero_damage') != null ? short(a('hero_damage')) : '–', tint(a('hero_damage'), m('hero_damage')))}</div>`
  }
  return card(out, `col gap6${isYou ? ' me' : ''}`, isYou ? null : () => vm.nav.open(`friends/${id}`))
}

const figure = (lbl, value, color = C.fg, weight = 1) =>
  `<div class="fig" style="flex:${weight}"><div class="strong fg14" style="color:${color}">${esc(value)}</div>${muted(lbl, 11)}</div>`

/** Every group of friends you've played with, and solo games for comparison, with the record and each one's K/D/A. */
function partiesView(s) {
  let out = muted("Each group of friends you've had on your team, from your stored games: games with exactly those friends " +
    "(of everyone you've played with twice or more), the record, and each one's average K/D/A in them.", 12)
  out += `<div class="col gap8">${chipRow('Size', chip('Any', s.partySize === 0, () => { s.partySize = 0 }) + chip('Solo', s.partySize === 1, () => { s.partySize = 1 }) +
    [2, 3, 4, 5].map(n => chip(n === 5 ? '5-stack' : `${n}`, s.partySize === n, () => { s.partySize = n })).join(''))}` +
    chipRow('Sort', PARTY_SORTS.map((l, i) => chip(l, s.partySort === i, () => { s.partySort = i })).join('')) + '</div>'
  if (!vm.complete) return out + muted('Finding your parties…')
  // A party played once says little; solo games always show, as the baseline.
  const all = vm.parties().filter(p => (p.ids.length === 0 || p.games.length >= 2) && (s.partySize === 0 || p.size === s.partySize))
  const sorted = s.partySort === 1 ? M.ordered(all, 'BEST', vm.minGames, p => p.games.length, p => p.won)
    : s.partySort === 2 ? [...all].sort((a, b) => b.last - a.last)
    : s.partySort === 3 ? [...all].sort((a, b) => (b.mine?.ratio ?? -1) - (a.mine?.ratio ?? -1))
    : s.partySort === 4 ? [...all].sort((a, b) => b.size - a.size || b.games.length - a.games.length)
    : [...all].sort((a, b) => b.games.length - a.games.length)
  if (sorted.length === 0) out += muted('No parties of this size with 2 or more games.')
  out += list(sorted.map(partyCard))
  out += muted("A friend's K/D/A shows where their match data is public and it's been fetched: open them once, or add them to the comparison.", 12)
  return out
}

function partyCard(p) {
  const solo = p.ids.length === 0
  const members = [...p.ids].sort((a, b) => M.cmp(vm.nameOf(a).toLowerCase(), vm.nameOf(b).toLowerCase()))
  const out = `<div class="row"><div class="grow col gap4">` +
    (solo ? '' : `<div class="row gap6">${members.map(id => avatar(vm.avatarOf(id), 32)).join('')}</div>`) +
    `<div class="strong clamp2">${esc(solo ? 'Solo: no friends on your team' : members.map(id => vm.nameOf(id)).join(', '))}</div>` +
    muted(`${p.size === 5 ? '5-stack' : solo ? 'Solo' : `Party of ${p.size}`} · ${p.games.length} games` + (p.last > 0 ? ` · last ${agoText(p.last)}` : ''), 12) +
    `</div>${rate(p.won, p.games.length)}</div>` + kdaLine('You', p.mine, null) + members.map(id => kdaLine(vm.nameOf(id), p.member(id), p.mine)).join('')
  return card(out, `col gap6${solo ? ' me' : ''}`, solo ? null : () => vm.nav.open(`friends/${members.join(',')}`))
}

// ----- Fortnite -----

function fortniteScreen() {
  const s = st('fortnite', { tab: vm.fnReady ? 0 : 2 })
  const body = s.tab === 0 ? fortniteStats() : s.tab === 1 ? fnFriendsView() : shopView()
  return `<div class="stack gap10">${tabs(['Your stats', 'Friends', 'Item shop'], s.tab, i => { s.tab = i })}${body}</div>`
}

const timeChips = () => chipRow('Time', chip('Lifetime', vm.fnWindow === 'lifetime', () => { vm.fnWindow = 'lifetime' }) + chip('This season', vm.fnWindow === 'season', () => { vm.fnWindow = 'season' }))

function fortniteStats() {
  effect(`fnStats:${vm.fnWindow}:${vm.fnReady}`, () => vm.loadFortnite())
  if (!vm.fnReady) {
    return muted('See your Fortnite Battle Royale stats: wins, K/D and more, for each mode, all-time or this season.', 15) + section('Your account', fortniteForm())
  }
  const s = vm.fnStats.get(vm.fnWindow)
  const input = s?.inputs[vm.fnInput] ?? s?.inputs.all
  // The API says level 1 for accounts whose Battle Pass it can't see.
  let out = `<div class="row gap14"><span class="tile-badge" style="background:#9d4dff">FN</span><div class="grow"><div class="h1 ellipsis">${esc(s?.name || vm.fnName)}</div>` +
    (s?.level > 1 ? muted(`Battle Pass level ${s.level}` + (s.progress != null ? ` · ${s.progress}% to the next` : '')) : '') + '</div></div>'
  const at = vm.fnFetchedAt.get(vm.fnWindow) ?? 0
  const loading = vm.fnLoading.has(vm.fnWindow)
  out += `<div class="row">${muted(loading ? 'Fetching stats…' : vm.fnError ?? (at > 0 ? `Updated ${agoText(at)}` : ''), 12, 'grow')}${loading ? '' : link('Refresh', () => vm.loadFortnite(true))}</div>`
  out += `<div class="col gap8">${timeChips()}` +
    (s && Object.keys(s.inputs).length > 1 ? chipRow('Input', FN_INPUTS.filter(([k]) => s.inputs[k]).map(([k, l]) => chip(l, vm.fnInput === k, () => { vm.fnInput = k })).join('')) : '') + '</div>'
  if (!s) {
    if (loading) out += muted('Loading…')
  } else if (!input) {
    out += muted(vm.fnWindow === 'season' ? 'No matches this season yet.' : 'No matches found.')
  } else {
    const o = input.overall
    if (o) {
      out += grid3([
        statCard('wins', num(o.wins), `${o.winRate.toFixed(1)}% of matches`, C.green),
        statCard('K/D', o.kd.toFixed(2), `${num(o.kills)} kills`, o.kd >= 1 ? C.green : C.red),
        statCard('matches', num(o.matches), M.playtime(o.minutes)),
        statCard('kills/match', o.killsPerMatch.toFixed(2), 'average'),
        statCard('top 10', num(o.top10), 'solo top 10s'),
        statCard('top 25', num(o.top25), 'solo top 25s'),
      ])
    }
    out += label('By mode', 'pt4') + sortBar('fortnite', ['GAMES', 'RECENT', 'BEST', 'WORST'])
    const modes = M.ordered(input.modes, vm.sort('fortnite', 'GAMES'), 1, m => m.matches, m => m.wins, m => m.last)
    if (modes.length === 0) out += muted('No matches in any mode.')
    out += list(modes.map(m => card(`<div class="row"><div class="grow">${strong(m.label)}${muted(`${num(m.matches)} matches · ${M.playtime(m.minutes)}` + (m.last > 0 ? ` · last ${agoText(m.last)}` : ''), 12)}</div>` +
      `<div class="right"><div class="bold fg15" style="color:${m.wins > 0 ? C.green : C.muted}">${m.winRate.toFixed(1)}%</div>${muted(`${num(m.wins)} wins`, 12)}</div></div>` +
      `<div class="figs">${figure('K/D', m.kd.toFixed(2))}${figure('Kills', num(m.kills))}${figure('Kills/match', m.killsPerMatch.toFixed(2))}</div>`, 'col gap6')))
    out += muted("Epic doesn't share match history or friends lists, so only totals show. Top 10 and top 25 count solo matches.", 12)
  }
  return out
}

/** The orders the shop can be shown in. */
const SHOP_ORDERS = ['Shop order', 'Price: high', 'Price: low', 'On sale', 'Leaving soon', 'A–Z']

function shopView() {
  effect('shop', () => vm.loadShop())
  const s = st('shop', { query: '', kind: null, order: 0 })
  const shop = vm.shop
  let out = `<div class="row">${muted(vm.shopLoading ? 'Loading the shop…' : vm.shopError ?? (shop ? `${shop.entries.length} offers · new shop in ${M.leavesIn(shop.date + 86400)}` : ''), 12, 'grow')}${vm.shopLoading ? '' : link('Refresh', () => vm.loadShop(true))}</div>`
  if (!shop) return out
  // The kinds of offer today, most common first, with how many of each.
  const kinds = new Map()
  for (const e of shop.entries) kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1)
  const q = s.query.trim().toLowerCase()
  let shown = shop.entries.filter(e => (s.kind == null || e.kind === s.kind) &&
    (!q || e.name.toLowerCase().includes(q) || e.section.toLowerCase().includes(q) || e.artist?.toLowerCase().includes(q)))
  switch (s.order) {
    case 1: shown = [...shown].sort((a, b) => b.price - a.price); break
    case 2: shown = [...shown].sort((a, b) => a.price - b.price); break
    case 3: shown = shown.filter(e => e.price < e.regularPrice).sort((a, b) => (b.regularPrice - b.price) - (a.regularPrice - a.price)); break
    case 4: shown = [...shown].sort((a, b) => a.leaves - b.leaves); break
    case 5: shown = [...shown].sort((a, b) => M.cmp(a.name.toLowerCase(), b.name.toLowerCase())); break
  }
  out += field('shop-q', 'Find an item, song or artist', s.query, v => { s.query = v })
  out += `<div class="col gap8">${chipRow('Type', chip(`All ${shop.entries.length}`, s.kind == null, () => { s.kind = null }) +
    [...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => chip(`${k} ${n}`, s.kind === k, () => { s.kind = k })).join(''))}` +
    chipRow('Sort', SHOP_ORDERS.map((l, i) => chip(l, s.order === i, () => { s.order = i })).join('')) + '</div>'
  if (shown.length === 0) out += muted(s.order === 3 ? 'Nothing on sale here today.' : 'Nothing matches.')
  if (s.order === 0) {
    // In shop order, under each section's name, as the game shows them.
    const sections = new Map()
    for (const e of shown) { const l = sections.get(e.section) ?? []; l.push(e); sections.set(e.section, l) }
    for (const [name, entries] of sections) out += label(name, 'pt6') + `<div class="shop">${entries.map(shopTile).join('')}</div>`
  } else {
    out += `<div class="shop">${shown.map(shopTile).join('')}</div>`
  }
  out += muted('Prices in V-Bucks. From fortnite-api.com; the shop changes every day at 00:00 UTC.', 12)
  return out
}

/** An offer: its picture on its own colour, a sale banner, then name, kind, price and when it leaves. */
function shopTile(e) {
  return `<div class="shop-tile"><div class="shop-img" style="background:${e.color ?? C.card}">${e.image ? `<img src="${esc(e.image)}" alt="${esc(e.name)}" loading="lazy">` : ''}` +
    (e.banner ? `<span class="shop-banner">${esc(e.banner)}</span>` : '') + '</div>' +
    `<div class="col gap2 pad8">${strong(e.name, 'fg14')}<div class="muted fg11 ellipsis">${esc([e.kind, e.artist ?? e.rarity, e.items > 1 ? `${e.items} items` : null].filter(Boolean).join(' · '))}</div>` +
    `<div class="row"><span class="bold fg14">${num(e.price)}</span><span class="vb">&nbsp;V</span>${e.regularPrice > e.price ? `<span class="muted fg11 strike pl6">${num(e.regularPrice)}</span>` : ''}</div>` +
    (e.leaves > 0 ? `<div class="muted fg11">Leaves in ${M.leavesIn(e.leaves)}</div>` : '') + '</div></div>'
}

/** What the friends comparison can be sorted by. */
const FN_SORTS = ['Wins', 'Win %', 'K/D', 'Kills/match', 'Kills', 'Matches', 'A–Z']

/** The modes it can compare: every mode together, or one, by its label. */
const FN_MODE_LABELS = ['All modes', 'Solo', 'Duos', 'Trios', 'Squads']

const fnMode = (stats, lbl) => {
  const all = stats?.inputs.all
  if (!all) return null
  return lbl === 'All modes' ? all.overall : all.modes.find(m => m.label === lbl) ?? null
}

function fnFriendsView() {
  effect(`fnFriends:${vm.fnWindow}:${vm.fnReady}`, () => { vm.loadFortnite(); vm.loadFnFriends() })
  const s = st('fnFriends', { name: '', type: 'epic', mode: 'All modes', sort: 0 })
  if (!vm.fnReady) return muted('Add your Fortnite name and API key first, then add friends to compare with.', 15) + section('Your account', fortniteForm())
  const window = vm.fnWindow
  const you = vm.fnStats.get(window)
  const rows = [{ name: you?.name || vm.fnName, friend: null, mode: fnMode(you, s.mode), note: vm.fnError ?? 'Loading…' }]
  for (const f of vm.fnFriends) {
    const k = fnKey(f, window)
    const x = vm.fnFriendStats.get(k)
    const note = vm.fnFriendErrors.get(k) ?? (vm.fnFriendLoading.has(k) ? 'Loading…' : x ? 'No matches in this mode' : '')
    rows.push({ name: x?.name || f.name, friend: f, mode: fnMode(x, s.mode), note })
  }
  const withStats = rows.filter(r => r.mode)
  const value = m => [m.wins, m.winRate, m.kd, m.killsPerMatch, m.kills, m.matches][s.sort] ?? m.wins
  const sorted = [...(s.sort === 6 ? withStats.sort((a, b) => M.cmp(a.name.toLowerCase(), b.name.toLowerCase())) : withStats.sort((a, b) => value(b.mode) - value(a.mode))), ...rows.filter(r => !r.mode)]
  const mine = rows[0].mode

  let out = section('Add a friend', field('fnf-name', 'Their Fortnite name', s.name, v => { s.name = v }) +
    chipRow('On', FN_ACCOUNT_TYPES.map(([k, l]) => chip(l, s.type === k, () => { s.type = k })).join('')) +
    button('Add', () => { vm.addFnFriend(s.name, s.type); s.name = '' }, s.name.trim() !== ''))
  out += `<div class="col gap8">${timeChips()}${chipRow('Mode', FN_MODE_LABELS.map(m => chip(m, s.mode === m, () => { s.mode = m })).join(''))}` +
    chipRow('Sort', FN_SORTS.map((l, i) => chip(l, s.sort === i, () => { s.sort = i })).join('')) + '</div>'
  if (vm.fnFriends.length === 0) out += muted('Add friends by their Fortnite name to see how you compare. Their stats need to be public too.')
  else out += `<div class="row">${muted('Green is better than you, red is worse.', 12, 'grow')}${link('Refresh', () => { vm.loadFortnite(true); vm.loadFnFriends(true) })}</div>`
  out += list(sorted.map(r => fnFriendCard(r, mine)))
  out += muted("Epic doesn't share who played in which match, so these are each player's own totals, not just your matches together: " +
    "a friend's Duos and Squads count all their duo and squad matches. Battle Royale counts no assists, so K/D and kills per match stand in for KDA.", 12)
  return out
}

function fnFriendCard(r, mine) {
  const isYou = r.friend == null
  // Green when a friend beats you on a figure, red when they don't.
  const tint = (theirs, yours) => (isYou || yours == null ? C.fg : theirs >= yours ? C.green : C.red)
  const m = r.mode
  let out = `<div class="row"><div class="grow">${strong(isYou ? `${r.name} (you)` : r.name)}${muted(m ? `${num(m.matches)} matches · ${M.playtime(m.minutes)}` + (m.last > 0 ? ` · last ${agoText(m.last)}` : '') : r.note, 12)}</div>` +
    (r.friend ? `<span class="remove" ${act(() => vm.removeFnFriend(r.friend))} aria-label="Remove">✕</span>` : '') + '</div>'
  if (m) {
    out += `<div class="figs">${figure('Wins', num(m.wins), tint(m.wins, mine?.wins))}${figure('Win %', m.winRate.toFixed(1), tint(m.winRate, mine?.winRate))}${figure('K/D', m.kd.toFixed(2), tint(m.kd, mine?.kd))}</div>` +
      `<div class="figs">${figure('Kills/match', m.killsPerMatch.toFixed(2), tint(m.killsPerMatch, mine?.killsPerMatch))}${figure('Kills', num(m.kills), tint(m.kills, mine?.kills))}${figure('Deaths', num(m.deaths))}</div>`
  }
  return card(out, `col gap6${isYou ? ' me' : ''}`)
}
