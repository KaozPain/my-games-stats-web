// A written analysis of one game: each player rated from how they did against the other nine, best to worst, with what
// stood out for them, and how the game went.

import { posName, short } from './model.js'

/** The benchmarks that count towards the rating: how a player did against everyone else on the same hero. */
const RATED = new Set(['gold_per_min', 'xp_per_min', 'kills_per_min', 'assists_per_min', 'last_hits_per_min', 'hero_damage_per_min', 'tower_damage'])

/** The benchmarks worth a line of their own when they're far from usual, with how to say them. */
const BENCH_WORDS = { gold_per_min: 'GPM', xp_per_min: 'XPM', last_hits_per_min: 'last hits', hero_damage_per_min: 'hero damage' }

const clamp = x => Math.max(0, Math.min(1, x))
const sum = (list, f) => list.reduce((t, x) => t + f(x), 0)

/** "a", "a and b", "a, b and c". */
export const joinAnd = parts => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

/** A score out of 100 as a grade. */
export function grade(score) {
  if (score >= 82) return 'S'
  if (score >= 70) return 'A'
  if (score >= 57) return 'B'
  if (score >= 44) return 'C'
  return 'D'
}

const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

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
  for (const r of top(p => p.kills, 5)) r.good.push([3, `got the most kills (${r.p.kills})`])
  for (const r of top(p => p.heroDamage, 5000)) r.good.push([3, `did the most hero damage (${short(r.p.heroDamage)})`])
  for (const r of top(p => p.netWorth, 5000)) r.good.push([2.5, `had the highest net worth (${short(r.p.netWorth)})`])
  for (const r of top(p => p.assists, 10)) r.good.push([2, `had the most assists (${r.p.assists})`])
  for (const r of top(p => p.towerDamage, 3000)) r.good.push([2, `did the most tower damage (${short(r.p.towerDamage)})`])
  for (const r of top(p => p.healing, 3000)) r.good.push([2, `healed the most (${short(r.p.healing)})`])
  for (const r of top(p => p.deaths, 8)) r.bad.push([3, `died the most (${r.p.deaths} times)`])
  for (const r of rows) {
    const p = r.p
    const hero = heroName(p.hero)
    const pctOf = Math.round(r.kp * 100)
    const teamKills = sum(teams[r.side], x => x.kills)
    if (r.kp >= 0.7 && teamKills >= 10) r.good.push([2.2, `was in ${pctOf}% of ${r.side}'s kills`])
    else if (r.kp < 0.35 && teamKills >= 10) r.bad.push([2, `was in only ${pctOf}% of ${r.side}'s kills`])
    if (p.deaths <= 2 && min >= 25) r.good.push([1.8, p.deaths === 0 ? 'never died' : `died only ${times(p.deaths)}`])
    else if (p.deaths / min * 10 >= 2.4 && !r.bad.some(b => b[1].startsWith('died'))) r.bad.push([2.2, `died ${p.deaths} times`])
    const ratio = (p.kills + p.assists) / Math.max(1, p.deaths)
    if (ratio >= 5 && p.kills + p.assists >= 10) r.good.push([1.5, `had a KDA of ${ratio.toFixed(1)}`])
    // On their hero: the most unusual of GPM, XPM, last hits and hero damage, either way.
    // Last hits are high for most good players, so the others come first when they're as far from usual.
    const odd = b => Math.abs(b.pct - 0.5) - (b.key === 'last_hits_per_min' ? 0.08 : 0)
    const benches = p.benchmarks.filter(b => BENCH_WORDS[b.key]).sort((a, b) => odd(b) - odd(a))
    const hi = benches.find(b => b.pct >= 0.85)
    if (hi) r.good.push([2 + hi.pct, `had better ${BENCH_WORDS[hi.key]} than ${Math.round(hi.pct * 100)}% of ${hero} players`])
    // Low farm on a support is how supports play, so only cores hear about it.
    const lo = benches.find(b => b.pct <= 0.15 && (!r.support || b.key === 'hero_damage_per_min' || b.key === 'xp_per_min'))
    if (lo) r.bad.push([2 + (1 - lo.pct), `had ${BENCH_WORDS[lo.key]} in the bottom ${Math.max(1, Math.round(lo.pct * 100))}% for ${hero}`])
    if (!r.support && p.laneEff != null) {
      if (p.laneEff >= 80) r.good.push([1.6, `won the lane (${p.laneEff}% lane efficiency)`])
      else if (p.laneEff <= 45) r.bad.push([1.6, `struggled in the lane (${p.laneEff}% lane efficiency)`])
    }
    if (r.support && p.obs != null) {
      const placed = p.obs + (p.sen ?? 0)
      if (placed >= 10) r.good.push([1.6, `placed ${placed} wards`])
      else if (placed <= 2 && min >= 25) r.bad.push([1.4, placed === 0 ? 'placed no wards' : `placed only ${placed} ${placed === 1 ? 'ward' : 'wards'}`])
    }
    if (p.stuns != null && p.stuns >= 60) r.good.push([1.4, `stunned enemies for ${Math.round(p.stuns)} s`])
    if (!r.support && parsed && teams[r.side].every(x => x === p || x.netWorth >= p.netWorth) && r.pos <= 3) {
      r.bad.push([1.8, `had the lowest net worth on ${r.side} as ${posName(r.pos).toLowerCase()}`])
    }
    if (p.firstBlood) r.good.push([0.8, 'took first blood'])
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
  for (const r of ranked) r.text = sentence(r)
  return { ranked, story: story(m, rows, min), parsed }
}

/** What a player did, good first: "got the most kills (14) and did the most hero damage (50.1k), but died 9 times". */
function sentence(r, good = 3, bad = 2) {
  const g = r.good.slice(0, good).map(x => x[1])
  const b = r.bad.slice(0, bad).map(x => x[1])
  if (g.length && b.length) return `${joinAnd(g)}, but ${joinAnd(b)}`
  if (g.length) return joinAnd(g)
  if (b.length) return joinAnd(b)
  return `went ${r.p.kills}/${r.p.deaths}/${r.p.assists} without anything that stood out`
}

/** Who a player is in a sentence: "Gorgc on Kez (mid)", or "You on Kez (mid)". */
export const who = r => `${r.who} on ${r.hero} (${posName(r.pos).toLowerCase()})`

/** How the game went, from the score and the gold lead. */
function story(m, rows, min) {
  const winner = m.radiantWin ? 'Radiant' : 'Dire'
  const loser = m.radiantWin ? 'Dire' : 'Radiant'
  const [ws, ls] = m.radiantWin ? [m.radiantScore, m.direScore] : [m.direScore, m.radiantScore]
  const length = `${Math.floor(m.duration / 60)}:${String(m.duration % 60).padStart(2, '0')}`
  let out = `${winner} won in ${length}, ${ws}–${ls} in kills`
  const adv = m.goldAdv.map(v => (m.radiantWin ? v : -v))
  if (adv.length > 5) {
    const best = Math.max(...adv)
    const worst = Math.min(...adv)
    const at = v => adv.indexOf(v)
    if (-worst >= 5000) out += `, and it was a comeback: ${loser} led by up to ${short(-worst)} gold at ${at(worst)} min before ${winner} turned it around`
    else if (best >= 15000 && -worst < 2000) out += `. It was one-sided: ${winner} were never really behind and led by up to ${short(best)} gold`
    else if (best < 8000) out += `. It was close all game: ${winner}'s lead was never more than ${short(Math.max(0, best))} gold`
    else out += `. ${winner} led by up to ${short(best)} gold, at ${at(best)} min`
  } else {
    const nw = team => sum(rows.filter(r => r.side === team), r => r.p.netWorth)
    const ahead = nw(winner) - nw(loser)
    if (ahead >= 1000) out += `, ending with ${short(ahead)} more net worth`
  }
  return `${out}.`
}
