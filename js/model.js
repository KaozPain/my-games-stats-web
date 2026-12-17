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

// ----- periods -----

export const PERIODS = { ALL: 'All time', SINCE_2022: 'Since 2022', YEAR: 'Last 12 months', THIS_YEAR: 'This year', MONTH: 'Last 30 days' }

/** The Unix time games count from; 0 for all time. */
export function since(p) {
  switch (p) {
    case 'SINCE_2022': return 1_640_995_200
    case 'YEAR': return now() - 365 * 86400
    case 'THIS_YEAR': return Math.floor(new Date(new Date().getFullYear(), 0, 1).getTime() / 1000)
    case 'MONTH': return now() - 30 * 86400
  }
  return 0
}

export const inPeriod = (games, p) => (p === 'ALL' ? games : ((s) => games.filter(g => g.start >= s))(since(p)))

// ----- seats and games -----

/** One player's place in a stored game: slot (0–4 Radiant, 128–132 Dire), hero, and K/D/A where known. */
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
      pos: position(r.lane, r.lastHits, r.duration ?? 0, r.roaming),
    })
  }
  return out.sort((a, b) => b.start - a.start || b.id - a.id)
}

const toSeat = p => ({ slot: p.slot, hero: p.hero ?? 0, kills: p.kills ?? null, deaths: p.deaths ?? null, assists: p.assists ?? null })

/** Each player's games on your team since `from`, with your wins and the last start time. */
export function teamCounts(games, from) {
  const out = new Map()
  for (const g of games) {
    if (g.start < from) continue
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
 * Your position in a game, from OpenDota's lane (1 safe, 2 mid, 3 off, 4 jungle), your last hits and whether you
 * roamed. Mid is position 2; in the safe lane, whoever farms (3 last hits a minute or more) is the carry and whoever
 * doesn't the hard support; in the off lane, the offlaner and the soft support. Roaming, or the jungle without
 * farming, is soft support. Null when OpenDota hasn't analysed the game.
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

/** Your record in each position, carry to hard support, for the games whose role is known. */
export const roleCounts = games =>
  Object.entries(POSITIONS).map(([p, label]) => count(label, games.filter(g => g.pos === +p))).filter(c => c.games > 0)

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

/**
 * The query for the positions each hero is played in, from the last four months or so of professional games OpenDota
 * has analysed, worked out the same way as `position` does for your games.
 */
export const HERO_POSITIONS_SQL = `SELECT pm.hero_id, CASE WHEN pm.lane_role = 2 THEN 2 WHEN pm.is_roaming THEN 4
  WHEN pm.last_hits * 60.0 / greatest(m.duration, 60) >= 3 THEN CASE WHEN pm.lane_role = 3 THEN 3 ELSE 1 END
  WHEN pm.lane_role = 1 THEN 5 ELSE 4 END AS pos, count(*) AS games
FROM matches m JOIN player_matches pm ON pm.match_id = m.match_id
WHERE m.match_id > (SELECT max(match_id) FROM matches) - 200000000 AND pm.lane_role BETWEEN 1 AND 4 GROUP BY 1, 2`.replace(/\s+/g, ' ')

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

/** The items a hero buys in recent professional games, by phase: (item ID, times bought), most bought first. */
export const parseItemBuild = o =>
  PHASES.map(([key, label, window]) => ({
    label, window,
    items: Object.entries(o?.[key] ?? {}).map(([k, v]) => [+k, +v]).filter(([k]) => Number.isFinite(k)).sort((a, b) => b[1] - a[1]),
  }))
