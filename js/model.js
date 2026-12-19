// What the app works out from your stored games and OpenDota's data: a port of the Android app's Model.kt.

export const C = {
  bg: '#1a1b26', card: '#24283b', fg: '#c0caf5', muted: '#737aa2', accent: '#7aa2f7',
  green: '#9ece6a', red: '#f7768e', orange: '#ff9e64', yellow: '#e0af68',
}

/** The account ID OpenDota gives players whose match data was private. */
export const ANON = 4294967295

export const now = () => Math.floor(Date.now() / 1000)

export const MODES = {
  1: 'All Pick', 2: 'Captains Mode', 3: 'Random Draft', 4: 'Single Draft', 5: 'All Random',
  12: 'Least Played', 16: 'Captains Draft', 18: 'Ability Draft', 20: 'AR Deathmatch',
  21: '1v1 Mid', 22: 'All Pick', 23: 'Turbo',
}

export const modeName = (mode, lobby) => (lobby === 7 ? 'Ranked ' : '') + (MODES[mode] ?? 'Custom')

const RANKS = ['', 'Herald', 'Guardian', 'Crusader', 'Archon', 'Legend', 'Ancient', 'Divine', 'Immortal']

export function rankName(tier, leaderboard = null) {
  if (tier == null || tier <= 0) return 'Unranked'
  if (Math.floor(tier / 10) >= 8) return leaderboard != null ? `Immortal #${leaderboard}` : 'Immortal'
  return `${RANKS[Math.floor(tier / 10)] ?? ''} ${tier % 10}`
}

/** How long ago a Unix time was, short: 5m, 3h, 2d, 6w, 1y. */
export function ago(t) {
  const s = now() - t
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 86400 * 14) return `${Math.floor(s / 86400)}d`
  if (s < 86400 * 365) return `${Math.floor(s / (86400 * 7))}w`
  return `${Math.floor(s / (86400 * 365))}y`
}

/** How long ago a Unix time was, as words: just now, 5m ago. */
export function agoText(t) {
  const a = ago(t)
  return a === 'now' ? 'just now' : `${a} ago`
}

/** How long until a Unix time, short: 5h, 3d. */
export function leavesIn(t) {
  const s = t - now()
  if (s <= 0) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400 * 2) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}

export const pct = (w, n) => (n === 0 ? 0 : Math.round((w * 100) / n))

export const rateColor = (w, n) => (n === 0 ? C.muted : w * 2 >= n ? C.green : C.red)

/** A number shortened for a small space: 950, 12.3k, 4.1M. */
export function short(x) {
  if (x >= 1_000_000) return `${(x / 1_000_000).toFixed(1)}M`
  if (x >= 10_000) return `${(x / 1000).toFixed(0)}k`
  if (x >= 1000) return `${(x / 1000).toFixed(1)}k`
  if (x >= 100) return x.toFixed(0)
  return x.toFixed(1)
}

/** 1,234 */
export const num = n => Math.round(n).toLocaleString('en-US')

/** A signed figure with one decimal: +2.5, -1.0. */
export const signed = x => (x >= 0 ? '+' : '') + x.toFixed(1)

/** Minutes as hours and minutes: 45m, 12h 5m, 1,204h. */
export function playtime(minutes) {
  if (minutes < 60) return `${minutes}m`
  if (minutes < 6000) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
  return `${num(Math.floor(minutes / 60))}h`
}

/** Seconds from the horn as m:ss, with a minus before it. */
export function clock(t) {
  const s = Math.abs(t)
  return (t < 0 ? '-' : '') + `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// ----- sorting -----

export const SORTS = {
  RECENT: 'Recent', GAMES: 'Most games', BEST: 'Best win %', WORST: 'Worst win %',
  LOST: 'Most losses', BEAT: 'Most wins', NAME: 'A–Z',
}

const by = (...keys) => (a, b) => {
  for (const k of keys) {
    const d = k(a, b)
    if (d !== 0) return d
  }
  return 0
}

/**
 * Records put in `sort`'s order. The win-rate orders rank only records with `min` games or more, and the rest follow
 * by games, so one lucky win doesn't top the list.
 */
export function ordered(list, sort, min, n, w, last = () => 0, name = () => '') {
  const rate = t => (n(t) === 0 ? 0 : w(t) / n(t))
  const byGames = (a, b) => n(b) - n(a)
  const copy = [...list]
  switch (sort) {
    case 'RECENT': return copy.sort(by((a, b) => last(b) - last(a), byGames))
    case 'GAMES': return copy.sort(by(byGames, (a, b) => w(b) - w(a)))
    case 'BEST':
    case 'WORST': {
      const enough = copy.filter(t => n(t) >= min)
      const few = copy.filter(t => n(t) < min)
      const byRate = sort === 'BEST' ? (a, b) => rate(b) - rate(a) : (a, b) => rate(a) - rate(b)
      return [...enough.sort(by(byRate, byGames)), ...few.sort(byGames)]
    }
    case 'LOST': return copy.sort(by((a, b) => (n(b) - w(b)) - (n(a) - w(a)), (a, b) => rate(a) - rate(b)))
    case 'BEAT': return copy.sort(by((a, b) => w(b) - w(a), (a, b) => rate(b) - rate(a)))
    case 'NAME': return copy.sort((a, b) => cmp(name(a).toLowerCase(), name(b).toLowerCase()))
  }
  return copy
}

export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

export const GAME_SORTS = { NEWEST: 'Newest', OLDEST: 'Oldest', LONGEST: 'Longest', SHORTEST: 'Shortest', KDA: 'Best K/D/A' }

export function orderedGames(games, sort) {
  const c = [...games]
  switch (sort) {
    case 'OLDEST': return c.sort((a, b) => a.start - b.start)
    case 'LONGEST': return c.sort((a, b) => b.duration - a.duration)
    case 'SHORTEST': return c.sort((a, b) => a.duration - b.duration)
    case 'KDA': return c.sort((a, b) => ratio(b.me) - ratio(a.me))
  }
  return c.sort((a, b) => b.start - a.start)
}

export const OUTCOMES = { ALL: 'All', WON: 'Won', LOST: 'Lost' }

export const withOutcome = (games, r) => (r === 'WON' ? games.filter(won) : r === 'LOST' ? games.filter(g => !won(g)) : games)

// ----- patches -----

/** The patches, oldest first: OpenDota's list once loaded, until then the ones up to 7.42 that came with the page. */
export const Patches = {
  list: [
    ['7.30', 1629255201], ['7.31', 1645659974], ['7.32', 1661307392], ['7.33', 1682040176], ['7.34', 1691539875],
    ['7.35', 1702570063], ['7.36', 1716441965], ['7.37', 1722497427], ['7.38', 1739972909], ['7.39', 1747956961],
    ['7.40', 1765846240], ['7.41', 1774313459], ['7.42', 1795037287],
  ].map(([name, start]) => ({ name, start })),

  get current() { return this.list[this.list.length - 1] },
  get previous() { return this.list[this.list.length - 2] ?? null },

  /**
   * When the figures from everyone else's games (positions, item builds) count from: this patch, or the last one as
   * well while this one is under a week old and has had few games.
   */
  get dataStart() {
    return now() - this.current.start < 7 * 86400 ? this.previous?.start ?? this.current.start : this.current.start
  },

  /** The patches `dataStart` covers, to say where figures are from: "7.42", or "7.41 and 7.42". */
  get dataName() {
    return this.dataStart === this.current.start ? this.current.name : `${this.previous?.name} and ${this.current.name}`
  },

  /** The patch a game started in; null before the first one known. */
  of(start) {
    let p = null
    for (const x of this.list) if (x.start <= start) p = x
    return p
  },

  /** OpenDota's constants/patch: [{name, date}], oldest first. */
  parse(a) {
    return (Array.isArray(a) ? a : [])
      .map(o => ({ name: String(o.name), start: Math.floor(Date.parse(o.date) / 1000) }))
      .filter(p => Number.isFinite(p.start))
      .sort((x, y) => x.start - y.start)
  },
}

/** Your record in each patch, newest first, for the patches you played in. */
export function patchCounts(games) {
  const groups = new Map()
  for (const g of games) {
    const p = Patches.of(g.start)
    const l = groups.get(p) ?? []
    l.push(g)
    groups.set(p, l)
  }
  return [...groups].sort((a, b) => (b[0]?.start ?? 0) - (a[0]?.start ?? 0))
    .map(([p, l]) => count(p ? `Patch ${p.name}` : 'Before 7.30', l))
}

// ----- periods -----

export const PERIOD_KEYS = ['ALL', 'SINCE_2022', 'YEAR', 'THIS_YEAR', 'MONTH', 'PATCH', 'LAST_PATCH']

const FIXED_PERIODS = { ALL: 'All time', SINCE_2022: 'Since 2022', YEAR: 'Last 12 months', THIS_YEAR: 'This year', MONTH: 'Last 30 days', PATCH: 'This patch', LAST_PATCH: 'Last patch' }

/** A period's name; the patches show theirs: "Patch 7.42". */
export function periodLabel(p) {
  if (p === 'PATCH') return `Patch ${Patches.current.name}`
  if (p === 'LAST_PATCH' && Patches.previous) return `Patch ${Patches.previous.name}`
  return FIXED_PERIODS[p] ?? p
}

/** The Unix time games count from; 0 for all time. */
export function since(p) {
  switch (p) {
    case 'SINCE_2022': return 1_640_995_200
    case 'YEAR': return now() - 365 * 86400
    case 'THIS_YEAR': return Math.floor(new Date(new Date().getFullYear(), 0, 1).getTime() / 1000)
    case 'MONTH': return now() - 30 * 86400
    case 'PATCH': return Patches.current.start
    case 'LAST_PATCH': return Patches.previous?.start ?? 0
  }
  return 0
}

/** The Unix time games count until: the last patch ends when this one came out; the rest run to now. */
export const until = p => (p === 'LAST_PATCH' ? Patches.current.start : Infinity)

export function inPeriod(games, p) {
  if (p === 'ALL') return games
  const s = since(p)
  const u = until(p)
  return games.filter(g => g.start >= s && g.start < u)
}

// ----- seats and games -----

/**
 * One player's place in a stored game: slot (0–4 Radiant, 128–132 Dire), hero, K/D/A where known, and position, 1
 * (carry) to 5 (hard support), once the game's positions are fetched (yours from your lane until then).
 */
export const radiant = seat => seat.slot < 128

export const kda = s => (s.kills == null || s.deaths == null || s.assists == null ? null : `${s.kills}/${s.deaths}/${s.assists}`)

/** Kills plus assists over deaths (deaths counted as at least 1); seats without K/D/A go last. */
export const ratio = s => (s.kills == null || s.deaths == null || s.assists == null ? -1 : (s.kills + s.assists) / Math.max(1, s.deaths))

export const won = g => radiant(g.me) === g.radiantWin

export const ally = (g, id) => {
  const o = g.others.get(id)
  return o != null && radiant(o) === radiant(g.me)
}

/**
 * Your stored games put together from their records, newest first: your seat, every other known player's, the heroes
 * on each team and your position.
 */
export function buildGames(records, me) {
  const out = []
  for (const r of records) {
    const mine = r.players.find(p => p.account === me)
    if (!mine) continue
    const seat = toSeat(mine)
    // Until the game's positions are fetched, yours goes by your lane, last hits and roaming.
    seat.pos ??= position(r.lane, r.lastHits, r.duration ?? 0, r.roaming)
    const others = new Map()
    const enemies = []
    const allies = []
    for (const p of r.players) {
      if (p === mine) continue
      if (p.account != null && p.account !== me && p.account !== ANON) others.set(p.account, toSeat(p))
      if (p.hero == null) continue
      ;((p.slot < 128) === (mine.slot < 128) ? allies : enemies).push(p.hero)
    }
    out.push({
      id: r.id, start: r.start ?? 0, duration: r.duration ?? 0, mode: r.mode ?? 0, lobby: r.lobby ?? 0,
      radiantWin: r.radiantWin, me: seat, others, enemies, allies,
      pos: seat.pos,
    })
  }
  return out.sort((a, b) => b.start - a.start || b.id - a.id)
}

const toSeat = p => ({ slot: p.slot, hero: p.hero ?? 0, kills: p.kills ?? null, deaths: p.deaths ?? null, assists: p.assists ?? null, pos: p.pos ?? null })

/** Each player's games on your team from `from` until `to`, with your wins and the last start time. */
export function teamCounts(games, from, to = Infinity) {
  const out = new Map()
  for (const g of games) {
    if (g.start < from || g.start >= to) continue
    const w = won(g)
    for (const [id, s] of g.others) {
      if (radiant(s) !== radiant(g.me)) continue
      const t = out.get(id) ?? { games: 0, wins: 0, last: 0 }
      t.games++
      if (w) t.wins++
      if (g.start > t.last) t.last = g.start
      out.set(id, t)
    }
  }
  return out
}

/** Your stored games with every one of `ids` in the match, and the stats worked out from them. */
export class Shared {
  constructor(games, ids) {
    this.games = games
    this.ids = ids
    /** Games with all of them on your team. */
    this.together = games.filter(g => ids.every(id => ally(g, id)))
  }

  pool(side, focus) {
    if (side === 'TOGETHER') return this.together
    if (side === 'AGAINST') return this.games.filter(g => !ally(g, focus))
    return this.games
  }

  /** `focus`'s position in a game, and whether the game went their way. */
  posOf(g, focus) { return g.others.get(focus)?.pos ?? null }
  wonBy(g, focus) { return ally(g, focus) ? won(g) : !won(g) }

  /** Your record together in each pair of positions, yours and `focus`'s, most played first, labelled with `name`. */
  rolePairs(focus, name) {
    const groups = new Map()
    for (const g of this.together) {
      const theirs = this.posOf(g, focus)
      if (g.pos == null || theirs == null) continue
      const k = `You ${posName(g.pos).toLowerCase()} · ${name} ${posName(theirs).toLowerCase()}`
      const c = groups.get(k) ?? { label: k, games: 0, win: 0 }
      c.games++
      if (won(g)) c.win++
      groups.set(k, c)
    }
    return [...groups.values()].sort((a, b) => b.games - a.games)
  }

  /** The heroes `focus` picked in these games, and how they did on each. */
  theirs(side, focus) {
    return tally(this.pool(side, focus), g => g.others.get(focus).hero, g => (ally(g, focus) ? won(g) : !won(g)))
  }

  /** The heroes you picked in these games, and how you did on each. */
  mine(side, focus) {
    return tally(this.pool(side, focus), g => g.me.hero, won)
  }

  /** Heroes you've both picked, in different games, with each of your records on them. */
  both(side, focus) {
    const mine = new Map(this.mine(side, focus).map(m => [m.hero, m]))
    return this.theirs(side, focus)
      .filter(t => mine.has(t.hero))
      .map(t => { const m = mine.get(t.hero); return { hero: t.hero, myN: m.n, myW: m.w, theirN: t.n, theirW: t.w } })
      .sort((a, b) => (b.myN + b.theirN) - (a.myN + a.theirN))
  }

  /**
   * How each set of heroes did: with several friends, the heroes you all picked in your games together; with one,
   * your hero and theirs in the games `side` picks. A set played again in another game adds to its count.
   */
  combos(side, focus) {
    const games = this.ids.length > 1 ? this.together : this.pool(side, focus)
    const groups = new Map()
    for (const g of games) {
      const heroes = [g.me.hero, ...this.ids.map(id => g.others.get(id).hero)]
      const k = heroes.join(',')
      const c = groups.get(k) ?? { heroes, n: 0, w: 0, last: 0 }
      c.n++
      if (won(g)) c.w++
      c.last = Math.max(c.last, g.start)
      groups.set(k, c)
    }
    return [...groups.values()].sort((a, b) => b.n - a.n || b.w - a.w)
  }
}

function tally(games, hero, win) {
  const groups = new Map()
  for (const g of games) {
    const h = hero(g)
    const s = groups.get(h) ?? { hero: h, n: 0, w: 0, last: 0 }
    s.n++
    if (win(g)) s.w++
    s.last = Math.max(s.last, g.start)
    groups.set(h, s)
  }
  return [...groups.values()].sort((a, b) => b.n - a.n)
}

/** The enemy heroes in these games, with how many games and how many you won. */
export function enemyStats(games) {
  const m = new Map()
  for (const g of games) {
    const w = won(g)
    for (const h of g.enemies) {
      const s = m.get(h) ?? { hero: h, n: 0, w: 0, last: 0 }
      s.n++
      if (w) s.w++
      if (g.start > s.last) s.last = g.start
      m.set(h, s)
    }
  }
  return [...m.values()].sort((a, b) => b.n - a.n)
}

/**
 * Each set of `size` heroes that played on your team alongside `hero`, and how your team did with them: in the games
 * you played `hero` (`mine`), or in every game it was on your team, whoever played it.
 */
export function teamCombos(games, hero, size, mine) {
  const m = new Map()
  for (const g of games) {
    const team = [...g.allies, g.me.hero]
    if (mine ? g.me.hero !== hero : !team.includes(hero)) continue
    const rest = [...new Set(team.filter(h => h !== hero && h > 0))].sort((a, b) => a - b)
    for (const set of subsets(rest, size)) {
      const k = set.join(',')
      const c = m.get(k) ?? { heroes: set, n: 0, w: 0, last: 0 }
      c.n++
      if (won(g)) c.w++
      if (g.start > c.last) c.last = g.start
      m.set(k, c)
    }
  }
  return [...m.values()]
}

function subsets(items, k) {
  if (k === 0) return [[]]
  if (items.length < k) return []
  const [first, ...rest] = items
  return [...subsets(rest, k - 1).map(s => [first, ...s]), ...subsets(rest, k)]
}

const count = (label, games) => ({ label, games: games.length, win: games.filter(won).length })

/** Radiant and Dire. */
export const sideCounts = games => [count('Radiant', games.filter(g => radiant(g.me))), count('Dire', games.filter(g => !radiant(g.me)))]

/** Games by length: under 25 minutes, 25 to 35, 35 to 45, and 45 or more. */
export function lengthCounts(games) {
  const buckets = [['Under 25 min', 0, 25 * 60], ['25–35 min', 25 * 60, 35 * 60], ['35–45 min', 35 * 60, 45 * 60], ['45 min or more', 45 * 60, Infinity]]
  return buckets.map(([label, lo, hi]) => count(label, games.filter(g => g.duration >= lo && g.duration < hi)))
}

/** The five positions, by number. */
export const POSITIONS = { 1: 'Carry', 2: 'Mid', 3: 'Offlane', 4: 'Support', 5: 'Hard support' }

export const posName = pos => POSITIONS[pos] ?? 'Unknown role'

/**
 * A player's position in a game from their lane alone, for when OpenDota has no estimate: from its lane (1 safe, 2
 * mid, 3 off, 4 jungle), their last hits and whether they roamed. Mid is position 2; in the safe lane, whoever farms
 * (3 last hits a minute or more) is the carry and whoever doesn't the hard support; in the off lane, the offlaner and
 * the soft support. Roaming, or the jungle without farming, is soft support. Lane swaps and a support in mid come out
 * wrong, so `matchPosition` is used where it can be. Null when OpenDota hasn't analysed the game.
 */
export function position(lane, lastHits, duration, roaming) {
  if (lane == null || lane < 1 || lane > 4) return null
  const farmed = (lastHits ?? 0) / Math.max(1, duration / 60) >= 3
  if (lane === 2) return 2
  if (roaming) return 4
  if (lane === 1) return farmed ? 1 : 5
  if (lane === 3) return farmed ? 3 : 4
  return farmed ? 1 : 4
}

/**
 * A player's position in a game's page on OpenDota (one of /matches/ID's players): OpenDota's estimate, which weighs
 * the whole team's lanes and farm, so a lane swap or a support in mid comes out right; without one, their lane.
 */
export const matchPosition = (p, duration) =>
  (p.position_est >= 1 && p.position_est <= 5 ? p.position_est : position(p.lane_role ?? null, p.last_hits ?? null, duration ?? 0, !!p.is_roaming))

/**
 * The record in each position, carry to hard support, for the games whose role is known: yours, or with `pos` and
 * `win`, someone else's.
 */
export const roleCounts = (games, pos = g => g.pos, win = won) =>
  Object.entries(POSITIONS).map(([p, label]) => { const list = games.filter(g => pos(g) === +p); return { label, games: list.length, win: list.filter(win).length } }).filter(c => c.games > 0)

/** Average kills, deaths and assists over the seats whose K/D/A is known, and how many seats that was. */
export function avgKda(seats) {
  const known = seats.filter(s => s.kills != null && s.deaths != null && s.assists != null)
  if (known.length === 0) return null
  const avg = f => known.reduce((t, s) => t + s[f], 0) / known.length
  const k = { kills: avg('kills'), deaths: avg('deaths'), assists: avg('assists'), n: known.length }
  k.ratio = (k.kills + k.assists) / Math.max(1, k.deaths)
  k.text = `${k.kills.toFixed(1)} / ${k.deaths.toFixed(1)} / ${k.assists.toFixed(1)}`
  return k
}

/**
 * Every party you've played in: the friends on your team (none for solo games), and your games with exactly them of
 * `friends` on your team, newest first.
 */
export function parties(games, friends) {
  const groups = new Map()
  for (const g of games) {
    const mates = new Map([...g.others].filter(([id, s]) => friends.has(id) && radiant(s) === radiant(g.me)))
    const ids = [...mates.keys()].sort((a, b) => a - b)
    const k = ids.join(',')
    const p = groups.get(k) ?? { ids, games: [] }
    p.games.push({ ...g, others: mates })
    groups.set(k, p)
  }
  return [...groups.values()].map(p => ({
    ...p,
    size: p.ids.length + 1,
    won: p.games.filter(won).length,
    last: p.games[0]?.start ?? 0,
    mine: avgKda(p.games.map(g => g.me)),
    member: id => avgKda(p.games.map(g => g.others.get(id)).filter(Boolean)),
  }))
}

/** A player's career on OpenDota: wins, losses, and their average per game of each total. */
export function parseOverall(o) {
  const wl = o.wl ?? {}
  const avg = {}
  for (const f of o.totals ?? []) if (f?.n > 0) avg[f.field] = f.sum / f.n
  const win = wl.win ?? 0
  const lose = wl.lose ?? 0
  const games = win + lose
  const k = avg.kills, d = avg.deaths, a = avg.assists
  return {
    win, lose, avg, games,
    /**
     * True when the history looks cut off at Steam's limit: a player who makes their match data public gets only their
     * newest 500 games shared, so their games before those, private then, are anonymous in everyone's games.
     */
    capped: games >= 480 && games <= 560,
    kda: k == null || d == null || a == null ? null : (k + a) / Math.max(1, d),
  }
}

// ----- heroes in public games -----

/** Fewer games than this between two heroes say too little to count. */
const MIN_MATCHUP = 200

/**
 * How a hero does in recent public games against each other hero and with each on its team: `vs` and `with` map a
 * hero to its games and wins with that hero on the other team or on its own, `base` its win rate in all of them.
 */
export class HeroMatchups {
  constructor(hero, vs, wth) {
    this.hero = hero
    this.vs = vs
    this.with = wth
    let w = 0, n = 0
    for (const s of vs.values()) { w += s.w; n += s.n }
    this.base = w / Math.max(1, n)
    this.games = n
  }

  /**
   * How much better than its usual `other` does against this hero, in win-rate points: positive means it counters it.
   * `otherWin` is `other`'s own win rate in public games, taken off so a hero that wins a lot isn't a counter to all.
   */
  counter(other, otherWin) {
    const s = this.vs.get(other)
    return s && s.n >= MIN_MATCHUP ? (this.base - s.w / s.n - edge(otherWin)) * 100 : null
  }

  /** How much better than both their usual this hero and `other` do on one team, in win-rate points. */
  synergy(other, otherWin) {
    const s = this.with.get(other)
    return s && s.n >= MIN_MATCHUP ? (s.w / s.n - this.base - edge(otherWin)) * 100 : null
  }

  /**
   * The query for a hero's matchups: OpenDota's public games of the last few days (the newest 3 million match IDs,
   * about 2 million games), each enemy and teammate with the games and the hero's wins.
   */
  static sql(h) {
    return `WITH t AS (SELECT (m.radiant_win = (${h} = ANY(m.radiant_team)))::int AS w,
      CASE WHEN ${h} = ANY(m.radiant_team) THEN m.dire_team ELSE m.radiant_team END AS foes,
      CASE WHEN ${h} = ANY(m.radiant_team) THEN m.radiant_team ELSE m.dire_team END AS mates
      FROM public_matches m WHERE m.match_id > (SELECT max(match_id) FROM public_matches) - 3000000
      AND (${h} = ANY(m.radiant_team) OR ${h} = ANY(m.dire_team)))
    SELECT 0 AS ally, h AS hero_id, count(*) AS games, sum(w) AS wins FROM t, unnest(t.foes) AS h GROUP BY h
    UNION ALL SELECT 1, h, count(*), sum(w) FROM t, unnest(t.mates) AS h WHERE h <> ${h} GROUP BY h`.replace(/\s+/g, ' ')
  }

  static parse(hero, rows) {
    const vs = new Map()
    const wth = new Map()
    for (const r of rows) {
      const s = { hero: +r.hero_id, n: +(r.games ?? 0), w: +(r.wins ?? 0) }
      ;(+r.ally === 1 ? wth : vs).set(s.hero, s)
    }
    return new HeroMatchups(hero, vs, wth)
  }
}

const edge = win => (win ?? 0.5) - 0.5

/**
 * Heroes for a draft, best first: each one's score is how much it counters each enemy plus how well it does with each
 * ally, in win-rate points beyond its own win rate. Heroes already picked are left out.
 */
export function suggest(enemies, allies, data, candidates) {
  const out = []
  for (const c of candidates) {
    if (enemies.includes(c.id) || allies.includes(c.id)) continue
    const vs = enemies.map(e => [e, data.get(e)?.counter(c.id, c.pubWin)]).filter(p => p[1] != null)
    const wth = allies.map(a => [a, data.get(a)?.synergy(c.id, c.pubWin)]).filter(p => p[1] != null)
    if (vs.length === 0 && wth.length === 0) continue
    const score = [...vs, ...wth].reduce((t, p) => t + p[1], 0)
    out.push({ hero: c.id, score, vs, with: wth })
  }
  return out.sort((a, b) => b.score - a.score)
}

/** A player's position in a professional game, 1 to 5, in SQL, worked out the same way as `position` does for your games. */
const POS_SQL = `CASE WHEN pm.lane_role = 2 THEN 2 WHEN pm.is_roaming THEN 4
  WHEN pm.last_hits * 60.0 / greatest(m.duration, 60) >= 3 THEN CASE WHEN pm.lane_role = 3 THEN 3 ELSE 1 END
  WHEN pm.lane_role = 1 THEN 5 ELSE 4 END`

/** The query for the positions each hero is played in, from the professional games OpenDota has analysed this patch. */
export const heroPositionsSql = () => `SELECT pm.hero_id, ${POS_SQL} AS pos, count(*) AS games
FROM matches m JOIN player_matches pm ON pm.match_id = m.match_id
WHERE m.start_time >= ${Patches.dataStart} AND pm.lane_role BETWEEN 1 AND 4 GROUP BY 1, 2`.replace(/\s+/g, ' ')

/** Each hero's positions, 1 to 5: the ones it's played in at least 15% of its games (and twice or more). */
export function parseHeroPositions(rows) {
  const games = new Map()
  for (const r of rows) {
    const m = games.get(+r.hero_id) ?? new Map()
    m.set(+r.pos, +(r.games ?? 0))
    games.set(+r.hero_id, m)
  }
  const out = new Map()
  for (const [h, byPos] of games) {
    const n = [...byPos.values()].reduce((a, b) => a + b, 0)
    out.set(h, new Set([...byPos].filter(([, g]) => g >= 2 && g >= 0.15 * n).map(([p]) => p)))
  }
  return out
}

/** A hero's positions: from professional games when it's been played in them, otherwise from OpenDota's tags for it. */
export function heroPositions(h, played) {
  const p = played.get(h.id)
  if (p) return p
  const s = new Set()
  if (h.roles.includes('Carry')) s.add(1)
  if (h.roles.includes('Support')) { s.add(4); s.add(5) }
  return s
}

const PHASES = [
  ['start_game_items', 'Starting items', 'before the horn'],
  ['early_game_items', 'Early game', '0–10 min'],
  ['mid_game_items', 'Mid game', '10–25 min'],
  ['late_game_items', 'Late game', '25 min on'],
]

/**
 * The items a hero buys in professional games, by phase (`phases`: label, window and [item ID, times bought], most
 * bought first). With `patch`, they're from this patch's `games` with the hero in position `pos` (0 for any); without,
 * OpenDota's own figures from recent professional games, any patch and position. `buys` counts every item, consumables too.
 */
const buildOf = (phases, extra = {}) => {
  const buys = new Map()
  for (const ph of phases) for (const [id, n] of ph.items) buys.set(id, (buys.get(id) ?? 0) + n)
  return { phases, patch: false, games: 0, pos: 0, buys, ...extra }
}

/** OpenDota's heroes/{id}/itemPopularity, for when this patch's games can't be had. */
export const parseItemBuild = o => buildOf(PHASES.map(([key, label, window]) => ({
  label, window,
  items: Object.entries(o?.[key] ?? {}).map(([k, v]) => [+k, +v]).filter(([k]) => Number.isFinite(k)).sort((a, b) => b[1] - a[1]),
})))

/** Whether an item is among the first six of any phase of a build: something that hero usually buys. */
export const usually = (build, item) => build.phases.some(p => p.items.slice(0, 6).some(([id]) => id === item))

/** OpenDota's kinds for items bought to build bigger ones. */
const PARTS = new Set(['component', 'secret_shop'])

/** A neutral item's or enchantment's name: Dota's, or for one OpenDota doesn't know yet, its key made readable. */
const neutralName = (key, item) => item?.name ?? (s => s.charAt(0).toUpperCase() + s.slice(1))(key.replace(/^enhancement_/, '').replace(/_/g, ' '))

/**
 * A hero's items in the professional games OpenDota has analysed this patch, from the rows of `sql`: what it bought in
 * each phase, its neutral items and enchantments in each tier, and its games, each by position. Rows of kind 0: item
 * `item` bought in `n` games in phase `at` (0 to 3); kind 1: neutral `item` with enchantment `ench` picked `n` times by
 * tier `at`, `w` of them in games won; kind 2: `n` games with a purchase log, `w` won. Each in position `pos`.
 */
export class HeroItems {
  /** Fewer games than this in a position say too little, and all positions are used instead. */
  static MIN_GAMES = 10

  constructor(rows) {
    this.rows = rows.map(r => ({ kind: +r.kind, pos: +r.pos, at: +r.at, item: r.item ?? null, ench: r.ench ?? null, n: +(r.n ?? 0), w: +(r.w ?? 0) }))
  }

  inPos(pos) { return this.rows.filter(r => pos === 0 || r.pos === pos) }

  /** The games with a purchase log in position `pos`, or in any for 0. */
  games(pos) { return this.inPos(pos).filter(r => r.kind === 2).reduce((t, r) => t + r.n, 0) }

  /** The position figures for `pos` come from: `pos` itself when it has enough games, otherwise all of them (0). */
  posFor(pos) { return pos !== 0 && this.games(pos) >= HeroItems.MIN_GAMES ? pos : 0 }

  /**
   * The build in position `pos` (or the closest, see `posFor`): after the starting items, consumables are left out, and
   * from the mid game on, items under 1000 gold and components under 1500 as well.
   */
  build(pos, itemsByKey) {
    const p = this.posFor(pos)
    const bought = this.inPos(p).filter(r => r.kind === 0).map(r => [r.at, itemsByKey.get(r.item), r.n]).filter(b => b[1])
    const phases = PHASES.map(([, label, window], i) => {
      const counts = new Map()
      for (const [at, item, n] of bought) {
        if (at !== i) continue
        if (i > 0 && item.qual?.startsWith('consumable')) continue
        if (i >= 2 && (item.cost < 1000 || (PARTS.has(item.qual) && item.cost < 1500))) continue
        counts.set(item.id, (counts.get(item.id) ?? 0) + n)
      }
      return { label, window, items: [...counts].sort((a, b) => b[1] - a[1]) }
    })
    const b = buildOf(phases, { patch: true, games: this.games(p), pos: p })
    b.buys = new Map()
    for (const [, item, n] of bought) b.buys.set(item.id, (b.buys.get(item.id) ?? 0) + n)
    return b
  }

  /** The neutral items in each tier, 1 to 5, in position `pos` (or the closest): an artifact in its own tier, an enchantment in the tier it was picked in. */
  neutrals(pos, itemsByKey) {
    const picks = this.inPos(this.posFor(pos)).filter(r => r.kind === 1)
    const ranked = pairs => {
      const m = new Map()
      for (const [key, r] of pairs) {
        const x = m.get(key) ?? { key, item: itemsByKey.get(key) ?? null, n: 0, w: 0 }
        x.n += r.n
        x.w += r.w
        m.set(key, x)
      }
      return [...m.values()].map(x => ({ ...x, name: neutralName(x.key, x.item) })).sort((a, b) => b.n - a.n)
    }
    return [1, 2, 3, 4, 5].map(t => ({
      tier: t,
      artifacts: ranked(picks.filter(r => r.item && (itemsByKey.get(r.item)?.tier ?? r.at) === t).map(r => [r.item, r])),
      enchantments: ranked(picks.filter(r => r.ench && r.at === t).map(r => [r.ench, r])),
    })).filter(t => t.artifacts.length || t.enchantments.length)
  }

  /**
   * The query for a hero's items in this patch's analysed professional games: each item and the games it was bought in,
   * by position and phase; each neutral item and enchantment and the times picked and won, by position and tier; and
   * the games, by position. Neutral tiers come from when they were picked: 1 to 15 min, 2 to 25, 3 to 35, 4 to 60, then 5.
   */
  static sql(h) {
    return `WITH g AS (SELECT pm.match_id, pm.purchase_log, pm.neutral_item_history, ((pm.player_slot < 128) = m.radiant_win)::int AS won,
      ${POS_SQL} AS pos FROM matches m JOIN player_matches pm ON pm.match_id = m.match_id
      WHERE m.start_time >= ${Patches.dataStart} AND pm.hero_id = ${h})
    SELECT 0 AS kind, pos, CASE WHEN (p->>'time')::int < 0 THEN 0 WHEN (p->>'time')::int < 600 THEN 1 WHEN (p->>'time')::int < 1500 THEN 2 ELSE 3 END AS at,
      p->>'key' AS item, NULL AS ench, count(DISTINCT match_id) AS n, 0 AS w FROM g, unnest(g.purchase_log) AS p GROUP BY 2, 3, 4
    UNION ALL SELECT 1, pos, CASE WHEN (e->>'time')::int < 900 THEN 1 WHEN (e->>'time')::int < 1500 THEN 2 WHEN (e->>'time')::int < 2100 THEN 3
      WHEN (e->>'time')::int < 3600 THEN 4 ELSE 5 END, e->>'item_neutral', e->>'item_neutral_enhancement', count(*), sum(won)
      FROM g, unnest(g.neutral_item_history) AS e GROUP BY 2, 3, 4, 5
    UNION ALL SELECT 2, pos, 0, NULL, NULL, count(purchase_log), sum(won) FROM g GROUP BY 2`.replace(/\s+/g, ' ')
  }
}
