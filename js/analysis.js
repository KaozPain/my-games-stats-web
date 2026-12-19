// A written analysis of one game: each player rated from how they did against the other nine, best to worst, with what
// stood out for them, and how the game went.

import { t } from './i18n.js'
import { posName, short } from './model.js'

/** The benchmarks that count towards the rating: how a player did against everyone else on the same hero. */
const RATED = new Set(['gold_per_min', 'xp_per_min', 'kills_per_min', 'assists_per_min', 'last_hits_per_min', 'hero_damage_per_min', 'tower_damage'])

/** The benchmarks worth a line of their own when they're far from usual, with how to say them. */
const BENCH_WORDS = { gold_per_min: 'GPM', xp_per_min: 'XPM', last_hits_per_min: 'last hits', hero_damage_per_min: 'hero damage' }

const clamp = x => Math.max(0, Math.min(1, x))
const sum = (list, f) => list.reduce((t, x) => t + f(x), 0)

/** "a", "a and b", "a, b and c". */
export const joinAnd = parts => (parts.length < 2 ? parts.join('') : t('{0} and {1}', [parts.slice(0, -1).join(', '), parts[parts.length - 1]]))

/** A score out of 100 as a grade. */
export function grade(score) {
  if (score >= 82) return 'S'
  if (score >= 70) return 'A'
  if (score >= 57) return 'B'
  if (score >= 44) return 'C'
  return 'D'
}


/** Games shorter than this, or without ten players, say too little to rate anyone (an abandon, a remake). */
const MIN_DURATION = 10 * 60

/**
 * Every player of game `m` rated and ranked, best first, with the facts behind it, and a paragraph on the game; null
 * for a game too short to rate. `name(p)` is what to call a player ("You" for you), `heroName(id)` a hero's name, `me`
 * your account.
 */
export function analyse(m, { name, heroName, me }) {
  if (m.duration < MIN_DURATION || m.players.length !== 10) return null
  const min = Math.max(1, m.duration / 60)
  const side = p => (p.slot < 128 ? 'Radiant' : 'Dire')
  const parsed = m.players.some(p => p.lane != null)
  const teams = { Radiant: m.players.filter(p => p.slot < 128), Dire: m.players.filter(p => p.slot >= 128) }

  // Positions: OpenDota's estimate when it has analysed the game, which weighs the whole team, so a lane swap or a
  // support in mid is rated in the role they played; otherwise by net worth on each team.
  const pos = new Map()
  for (const team of Object.values(teams)) {
    const byNw = [...team].sort((a, b) => b.netWorth - a.netWorth)
    for (const p of team) pos.set(p, p.pos ?? byNw.indexOf(p) + 1)
  }

  const rows = m.players.map(p => {
    const team = teams[side(p)]
    const won = (p.slot < 128) === m.radiantWin
    const support = pos.get(p) >= 4
    const teamKills = sum(team, x => x.kills)
    const kp = teamKills > 0 ? (p.kills + p.assists) / teamKills : 0
    const share = (f, x) => { const t = sum(team, f); return t > 0 ? f(x) / t : 0 }
    const rated = p.benchmarks.filter(b => RATED.has(b.key))
    const bench = rated.length ? sum(rated, b => b.pct) / rated.length : null
    const dmg = share(x => x.heroDamage, p)
    const nw = share(x => x.netWorth, p)
    // Each part 0 to 1: how they did on their hero, fights, staying alive, damage, then towers for cores or helping for supports.
    const perf = bench ?? clamp(nw / (support ? 0.14 : 0.26))
    const fight = clamp(kp / 0.75)
    const alive = 1 / (1 + (p.deaths / min) * 10 / 1.6)
    const damage = clamp(dmg / (support ? 0.2 : 0.3))
    const wards = p.obs != null ? (p.obs + (p.sen ?? 0)) / (min / 10) : null
    const helping = support
      ? Math.max(clamp(share(x => x.healing, p) / 0.5), wards != null ? clamp(wards / 4) : 0, p.stuns != null ? clamp(p.stuns / min / 1.5) : 0, wards == null ? fight : 0)
      : clamp(share(x => x.towerDamage, p) / 0.35)
    const score = Math.round(100 * (0.3 * perf + 0.25 * fight + 0.2 * alive + 0.15 * damage + 0.1 * helping) + (won ? 4 : 0))
    return { p, side: side(p), won, pos: pos.get(p), support, kp, dmg, nw, wards, score: Math.min(100, score), good: [], bad: [] }
  })

  // What stood out, each with a weight: the most of something in the game, far from usual on the hero, or far off for the role.
  const top = (f, minimum) => {
    const best = Math.max(...rows.map(r => f(r.p)))
    return best >= minimum ? rows.filter(r => f(r.p) === best) : []
  }
  for (const r of top(p => p.kills, 5)) r.good.push([3, 'got the most kills ({0})', [r.p.kills]])
  for (const r of top(p => p.heroDamage, 5000)) r.good.push([3, 'did the most hero damage ({0})', [short(r.p.heroDamage)]])
  for (const r of top(p => p.netWorth, 5000)) r.good.push([2.5, 'had the highest net worth ({0})', [short(r.p.netWorth)]])
  for (const r of top(p => p.assists, 10)) r.good.push([2, 'had the most assists ({0})', [r.p.assists]])
  for (const r of top(p => p.towerDamage, 3000)) r.good.push([2, 'did the most tower damage ({0})', [short(r.p.towerDamage)]])
  for (const r of top(p => p.healing, 3000)) r.good.push([2, 'healed the most ({0})', [short(r.p.healing)]])
  for (const r of top(p => p.deaths, 8)) r.bad.push([3, 'died the most ({0} times)', [r.p.deaths]])
  for (const r of rows) {
    const p = r.p
    const hero = heroName(p.hero)
    const pctOf = Math.round(r.kp * 100)
    const teamKills = sum(teams[r.side], x => x.kills)
    if (r.kp >= 0.7 && teamKills >= 10) r.good.push([2.2, "was in {0}% of {1}'s kills", [pctOf, r.side]])
    else if (r.kp < 0.35 && teamKills >= 10) r.bad.push([2, "was in only {0}% of {1}'s kills", [pctOf, r.side]])
    if (p.deaths <= 2 && min >= 25) r.good.push([1.8, p.deaths === 0 ? 'never died' : p.deaths === 1 ? 'died only once' : 'died only twice'])
    else if (p.deaths / min * 10 >= 2.4 && !r.bad.some(b => b[1].startsWith('died'))) r.bad.push([2.2, 'died {0} times', [p.deaths]])
    const ratio = (p.kills + p.assists) / Math.max(1, p.deaths)
    if (ratio >= 5 && p.kills + p.assists >= 10) r.good.push([1.5, 'had a KDA of {0}', [ratio.toFixed(1)]])
    // On their hero: the most unusual of GPM, XPM, last hits and hero damage, either way.
    // Last hits are high for most good players, so the others come first when they're as far from usual.
    const odd = b => Math.abs(b.pct - 0.5) - (b.key === 'last_hits_per_min' ? 0.08 : 0)
    const benches = p.benchmarks.filter(b => BENCH_WORDS[b.key]).sort((a, b) => odd(b) - odd(a))
    const hi = benches.find(b => b.pct >= 0.85)
    if (hi) r.good.push([2 + hi.pct, 'had better {0} than {1}% of {2} players', [t(BENCH_WORDS[hi.key]), Math.round(hi.pct * 100), hero]])
    // Low farm on a support is how supports play, so only cores hear about it.
    const lo = benches.find(b => b.pct <= 0.15 && (!r.support || b.key === 'hero_damage_per_min' || b.key === 'xp_per_min'))
    if (lo) r.bad.push([2 + (1 - lo.pct), 'had {0} in the bottom {1}% for {2}', [t(BENCH_WORDS[lo.key]), Math.max(1, Math.round(lo.pct * 100)), hero]])
    if (!r.support && p.laneEff != null) {
      if (p.laneEff >= 80) r.good.push([1.6, 'won the lane ({0}% lane efficiency)', [p.laneEff]])
      else if (p.laneEff <= 45) r.bad.push([1.6, 'struggled in the lane ({0}% lane efficiency)', [p.laneEff]])
    }
    if (r.support && p.obs != null) {
      const placed = p.obs + (p.sen ?? 0)
      if (placed >= 10) r.good.push([1.6, 'placed {0} wards', [placed]])
      else if (placed <= 2 && min >= 25) r.bad.push([1.4, placed === 0 ? 'placed no wards' : placed === 1 ? 'placed only 1 ward' : 'placed only {0} wards', [placed]])
    }
    if (p.stuns != null && p.stuns >= 60) r.good.push([1.4, 'stunned enemies for {0} s', [Math.round(p.stuns)]])
    if (!r.support && parsed && teams[r.side].every(x => x === p || x.netWorth >= p.netWorth) && r.pos <= 3) {
      r.bad.push([1.8, 'had the lowest net worth on {0} as {1}', [r.side, posName(r.pos).toLowerCase()]])
    }
    if (p.firstBlood) r.good.push([0.8, 'took first blood', []])
    r.good.sort((a, b) => b[0] - a[0])
    r.bad.sort((a, b) => b[0] - a[0])
    r.grade = grade(r.score)
    r.hero = hero
    r.who = name(p)
    r.isMe = p.id != null && p.id === me
  }

  const ranked = [...rows].sort((a, b) => b.score - a.score || b.kp - a.kp)
  ranked.forEach((r, i) => { r.rank = i + 1 })
  for (const team of Object.keys(teams)) ranked.filter(r => r.side === team).forEach((r, i) => { r.teamRank = i + 1 })
  for (const r of ranked) r.text = sentence(r, r.isMe)
  return { ranked, story: story(m, rows, min), parsed }
}

/** Something that stood out, in words: about you (where Spanish verbs change) or someone else. */
export const said = (x, you = false) => t(x[1], x[2] ?? [], { you })

/**
 * What a player did, good first: "got the most kills (14) and did the most hero damage (50.1k), but died 9 times";
 * `you` when it's about you.
 */
function sentence(r, you = false, good = 3, bad = 2) {
  const g = r.good.slice(0, good).map(x => said(x, you))
  const b = r.bad.slice(0, bad).map(x => said(x, you))
  if (g.length && b.length) return t('{0}, but {1}', [joinAnd(g), joinAnd(b)])
  if (g.length) return joinAnd(g)
  if (b.length) return joinAnd(b)
  return t('went {0}/{1}/{2} without anything that stood out', [r.p.kills, r.p.deaths, r.p.assists], { you })
}

/** Who a player is in a sentence: "Gorgc on Kez (mid)", or "You on Kez (mid)". */
export const who = r => t('{0} on {1} ({2})', [r.who, r.hero, posName(r.pos).toLowerCase()], { you: r.isMe })

/** How the game went, from the score and the gold lead. */
function story(m, rows, min) {
  const winner = m.radiantWin ? 'Radiant' : 'Dire'
  const loser = m.radiantWin ? 'Dire' : 'Radiant'
  const [ws, ls] = m.radiantWin ? [m.radiantScore, m.direScore] : [m.direScore, m.radiantScore]
  const length = `${Math.floor(m.duration / 60)}:${String(m.duration % 60).padStart(2, '0')}`
  let out = t('{0} won in {1}, {2}–{3} in kills', [winner, length, ws, ls])
  const adv = m.goldAdv.map(v => (m.radiantWin ? v : -v))
  if (adv.length > 5) {
    const best = Math.max(...adv)
    const worst = Math.min(...adv)
    const at = v => adv.indexOf(v)
    if (-worst >= 5000) out += t(', and it was a comeback: {0} led by up to {1} gold at {2} min before {3} turned it around', [loser, short(-worst), at(worst), winner])
    else if (best >= 15000 && -worst < 2000) out += t('. It was one-sided: {0} were never really behind and led by up to {1} gold', [winner, short(best)])
    else if (best < 8000) out += t(". It was close all game: {0}'s lead was never more than {1} gold", [winner, short(Math.max(0, best))])
    else out += t('. {0} led by up to {1} gold, at {2} min', [winner, short(best), at(best)])
  } else {
    const nw = team => sum(rows.filter(r => r.side === team), r => r.p.netWorth)
    const ahead = nw(winner) - nw(loser)
    if (ahead >= 1000) out += t(', ending with {0} more net worth', [short(ahead)])
  }
  return `${out}.`
}

/** Dota's names for kills in a row, each within 18 seconds of the last. */
const MULTI_NAMES = { 2: 'Double kill', 3: 'Triple kill', 4: 'Ultra kill', 5: 'Rampage' }

/** Items bought for the team or to be used up, left out of a player's key items. */
const SUPPORT_ITEMS = new Set(['ward_observer', 'ward_sentry', 'ward_dispenser', 'smoke_of_deceit', 'dust', 'gem', 'tpscroll', 'tango', 'flask', 'clarity', 'enchanted_mango', 'faerie_fire', 'blood_grenade', 'tome_of_knowledge', 'cheese', 'aegis', 'refresher_shard'])

const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/**
 * What else a player did in a game, from its page on OpenDota (one of /matches/ID's players): [label, value] pairs,
 * only those OpenDota knows. `heroName(id)`, `heroId(key)` (a hero's name in Dota's files to its ID) and
 * `item(key)` ({ name, cost }) name things.
 */
export function details(raw, duration, { heroName, heroId, item }) {
  if (!raw) return []
  const out = []
  const add = (label, value) => { if (value != null && value !== '') out.push([label, String(value)]) }
  const most = map => {
    const heroes = Object.entries(map ?? {}).filter(([k]) => k.startsWith('npc_dota_hero_') && heroId(k) != null).sort((a, b) => b[1] - a[1])
    return heroes.length ? `${heroName(heroId(heroes[0][0]))} (${heroes[0][1]}×)` : null
  }
  const bought = key => raw.purchase?.[key] ?? 0
  const parsed = raw.purchase != null
  add('Hero killed most', most(raw.killed))
  add('Killed most by', most(raw.killed_by))
  if (parsed) {
    add('Observer wards', `${bought('ward_observer')} bought · ${raw.obs_placed ?? 0} placed`)
    add('Sentry wards', `${bought('ward_sentry')} bought · ${raw.sen_placed ?? 0} placed`)
    if (raw.observer_kills != null) add('Wards destroyed', `${raw.observer_kills} observers · ${raw.sentry_kills ?? 0} sentries`)
    add('Smokes bought', bought('smoke_of_deceit'))
    add('Dust bought', bought('dust'))
    if (bought('gem')) add('Gems bought', bought('gem'))
    add('TP scrolls bought', bought('tpscroll'))
  }
  if (raw.camps_stacked) add('Camps stacked', raw.camps_stacked)
  if (raw.rune_pickups) add('Runes picked up', raw.rune_pickups)
  if (raw.roshan_kills) add('Roshans killed', raw.roshan_kills)
  if (raw.tower_kills) add('Towers destroyed', raw.tower_kills)
  if (raw.courier_kills) add('Couriers killed', raw.courier_kills)
  if (raw.buyback_count) add('Buybacks', raw.buyback_count)
  if (raw.teamfight_participation != null) add('Teamfight participation', `${Math.round(raw.teamfight_participation * 100)}%`)
  if (raw.stuns) add('Stuns', `${Math.round(raw.stuns)} s`)
  if (raw.lane_efficiency_pct != null) add('Lane efficiency', `${raw.lane_efficiency_pct}%`)
  const streak = Math.max(0, ...Object.keys(raw.kill_streaks ?? {}).map(Number))
  if (streak >= 3) add('Longest kill streak', `${streak} kills`)
  const multi = Math.max(0, ...Object.keys(raw.multi_kills ?? {}).map(Number))
  if (multi >= 2) add('Best multi-kill', MULTI_NAMES[Math.min(multi, 5)])
  if (Array.isArray(raw.deaths_log) && raw.deaths_log.length) {
    const dead = raw.deaths_log.reduce((t, d) => t + (d.time_dead ?? 0), 0)
    if (dead > 0) add('Time dead', `${mmss(dead)} (${Math.round((dead * 100) / Math.max(1, duration))}% of the game)`)
    const lost = raw.deaths_log.reduce((t, d) => t + (d.gold_lost ?? 0), 0)
    if (lost > 0) add('Gold lost on deaths', short(lost))
  }
  if (raw.actions_per_min) add('Actions per minute', raw.actions_per_min)
  // Key items: the first four of 2000 gold or more, each the first time it was bought.
  const firsts = new Map()
  for (const b of raw.purchase_log ?? []) if (!firsts.has(b.key) && !SUPPORT_ITEMS.has(b.key) && (item(b.key)?.cost ?? 0) >= 2000) firsts.set(b.key, b.time)
  if (firsts.size) add('Key items', [...firsts].slice(0, 4).map(([k, at]) => `${item(k)?.name ?? k} ${mmss(Math.max(0, at))}`).join(' · '))
  return out
}
