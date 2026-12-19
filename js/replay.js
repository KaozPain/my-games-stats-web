// A game played back from OpenDota's analysis of its replay, and its highlights. OpenDota keeps what happened and when
// (kills, deaths and respawns, farm each minute, items, wards, towers, Roshan, fights) but not where heroes walked,
// so the map shows buildings, wards, where fights' heroes died and where heroes were last seen, not moving heroes.

import { clock, short } from './model.js'

/** Dota's names for a run of kills, each within 18 seconds of the last. */
const MULTI = { 2: 'double kill', 3: 'triple kill', 4: 'ultra kill', 5: 'RAMPAGE' }

/** Kills in a row without dying: the streak names Dota calls out from 9 on. */
const STREAK = { 9: 'godlike', 10: 'beyond godlike' }

/** How long a ward stands when nothing destroys it. */
const WARD_LIFE = { obs: 360, sen: 420 }

const team = slot => (slot < 128 ? 'Radiant' : 'Dire')

/**
 * Radiant's buildings by their name in Dota's files, on OpenDota's map grid (64 to 192 across, y up), roughly where
 * they stand, on the lanes as laning heroes' spots place them; Dire's are the same turned half a circle, with top and bottom swapped.
 */
const RADIANT_BUILDINGS = {
  tower1_top: [80, 142], tower2_top: [80, 121], tower3_top: [80, 101],
  tower1_mid: [116, 116], tower2_mid: [103, 105], tower3_mid: [93, 95],
  tower1_bot: [166, 89], tower2_bot: [124, 89], tower3_bot: [100, 88],
  melee_rax_top: [77, 98], range_rax_top: [83, 98], melee_rax_mid: [89, 93], range_rax_mid: [92, 90],
  melee_rax_bot: [97, 85], range_rax_bot: [97, 91], tower4: [87, 86], fort: [82, 82],
}

const turn = ([x, y]) => [256 - x, 256 - y]
const flipLane = name => name.replace(/top|bot/, l => (l === 'top' ? 'bot' : 'top'))

/** Every building on the map: its name in objectives, its side, where it stands, and what kind it is. */
export const BUILDINGS = Object.entries(RADIANT_BUILDINGS).flatMap(([name, at]) => {
  const kind = name.startsWith('tower') ? 'tower' : name === 'fort' ? 'ancient' : 'rax'
  // Two tier-4 towers stand by each Ancient.
  const both = name === 'tower4' ? [at, [at[0] - 3, at[1] + 3]] : [at]
  return both.flatMap((p, i) => [
    { key: `npc_dota_goodguys_${name}`, i, team: 'Radiant', at: p, kind },
    { key: `npc_dota_badguys_${flipLane(name)}`, i, team: 'Dire', at: turn(p), kind },
  ])
})

/** A lane of a building's name, as words: "top", "middle" or "bottom". */
const laneWord = key => (key.includes('_top') ? 'top' : key.includes('_mid') ? 'middle' : 'bottom')

/**
 * Everything played back from a game's page on OpenDota (/matches/ID, analysed), worked out once: each player's
 * kills, deaths and respawns, farm, items and wards over time, the buildings' falls, Roshan and the fights.
 * `heroKey(id)` is a hero's name in Dota's files, npc_dota_hero_ left off; `heroName(id)` the name to show; `itemCost(key)`
 * an item's cost (0 when unknown).
 */
export function playback(o, { heroKey, heroName, itemCost }) {
  const players = [...(o.players ?? [])].sort((a, b) => a.player_slot - b.player_slot)
  const bySlot = new Map(players.map(p => [p.player_slot, p]))
  const byKey = new Map(players.map(p => [`npc_dota_hero_${heroKey(p.hero_id)}`, p]))
  const name = p => heroName(p.hero_id)
  const names = slots => slots.map(s => name(bySlot.get(s))).join(', ')

  const events = []
  const add = (time, kind, text, side = null, extra = {}) => events.push({ time, kind, text, side, victims: [], lines: [], ...extra })

  // Kills and deaths: a death log names whoever killed them (a hero, a tower, creeps); without one, heroes' kill logs.
  const deaths = new Map(players.map(p => [p.player_slot, []]))
  const kills = new Map(players.map(p => [p.player_slot, []]))
  const haveDeaths = players.some(p => Array.isArray(p.deaths_log))
  for (const p of players) {
    for (const k of p.kills_log ?? []) {
      const victim = byKey.get(k.key)
      if (!victim) continue
      kills.get(p.player_slot).push({ time: k.time, victim: victim.player_slot })
      if (!haveDeaths) deaths.get(victim.player_slot).push({ time: k.time, respawn: null, by: p })
    }
    // Meepo's clones die together, each in the log: one death a second counts.
    const mine = deaths.get(p.player_slot)
    for (const d of p.deaths_log ?? []) {
      if (mine.some(x => x.time === d.time)) continue
      mine.push({ time: d.time, respawn: d.time_dead ? d.time + d.time_dead : null, by: byKey.get(d.key) ?? null, gold: d.gold_lost ?? null })
    }
  }
  for (const list of [...kills.values(), ...deaths.values()]) list.sort((a, b) => a.time - b.time)
  for (const [slot, list] of deaths) {
    const p = bySlot.get(slot)
    for (const d of list) {
      const killer = d.by && d.by !== p ? d.by : null
      add(d.time, 'kill', killer ? `${name(killer)} killed ${name(p)}` : `${name(p)} died`, team(killer?.player_slot ?? (slot < 128 ? 128 : 0)), { slot: killer?.player_slot ?? slot, victims: [slot] })
    }
  }

  // Runs of kills within 18 seconds, with who fell, and streaks without dying, from triple kills and godlike on.
  for (const p of players) {
    const ks = kills.get(p.player_slot)
    const died = deaths.get(p.player_slot).map(d => d.time)
    let run = []
    let streak = 0
    let called = 0
    const victimsSince = []
    for (let i = 0; i < ks.length; i++) {
      run = i > 0 && ks[i].time - ks[i - 1].time <= 18 ? [...run, ks[i]] : [ks[i]]
      if (run.length >= 3 && (i + 1 === ks.length || ks[i + 1].time - ks[i].time > 18)) {
        add(ks[i].time, 'multi', `${name(p)}: ${MULTI[Math.min(run.length, 5)]}`, team(p.player_slot), {
          slot: p.player_slot, big: run.length >= 4, victims: run.map(k => k.victim),
          lines: [`Killed ${run.map(k => `${name(bySlot.get(k.victim))} ${clock(k.time)}`).join(', ')}`, `In ${run[run.length - 1].time - run[0].time} s`],
        })
      }
      const reset = died.some(t => t > (ks[i - 1]?.time ?? -Infinity) && t <= ks[i].time)
      streak = reset ? 1 : streak + 1
      if (reset) victimsSince.length = 0
      victimsSince.push(ks[i].victim)
      if (streak === 1) called = 0
      const at = Math.min(streak, 10)
      if (STREAK[at] && at > called) {
        called = at
        add(ks[i].time, 'streak', `${name(p)} is ${STREAK[at]} (${streak} kills without dying)`, team(p.player_slot), {
          slot: p.player_slot, big: true, victims: [...new Set(victimsSince)],
        })
      }
    }
    for (const b of p.buyback_log ?? []) {
      const before = deaths.get(p.player_slot).filter(d => d.time <= b.time).pop()
      const killer = before?.by && before.by !== p ? before.by : null
      add(b.time, 'buyback', `${name(p)} bought back`, team(p.player_slot), {
        slot: p.player_slot,
        lines: before ? [killer ? `Died at ${clock(before.time)}, killed by ${name(killer)}` : `Died at ${clock(before.time)}`] : [],
      })
    }
  }

  // Objectives: first blood, buildings, Roshan and the Aegis.
  const fell = new Map()
  let firstTower = true
  let roshans = 0
  for (const ob of o.objectives ?? []) {
    const p = bySlot.get(ob.player_slot)
    switch (ob.type) {
      case 'CHAT_MESSAGE_FIRSTBLOOD': {
        const victim = p ? kills.get(p.player_slot).find(k => Math.abs(k.time - ob.time) <= 3)?.victim : null
        add(ob.time, 'firstblood', p && victim != null ? `First blood: ${name(p)} killed ${name(bySlot.get(victim))}` : p ? `First blood: ${name(p)}` : 'First blood',
          p ? team(p.player_slot) : null, { slot: p?.player_slot, big: true, victims: victim != null ? [victim] : [] })
        break
      }
      case 'CHAT_MESSAGE_ROSHAN_KILL':
        roshans++
        add(ob.time, 'roshan', `${ob.team === 2 ? 'Radiant' : 'Dire'} killed Roshan`, ob.team === 2 ? 'Radiant' : 'Dire', { big: true, lines: [`Roshan number ${roshans}`] })
        break
      case 'CHAT_MESSAGE_AEGIS':
        if (!p) break
        add(ob.time, 'aegis', `${name(p)} took the Aegis`, team(p.player_slot), { slot: p.player_slot })
        // The Aegis goes with the Roshan kill it came from.
        for (const e of events) if (e.kind === 'roshan' && Math.abs(e.time - ob.time) <= 15 && !e.slot) { e.slot = p.player_slot; e.lines.push(`Aegis: ${name(p)}`) }
        break
      case 'building_kill': {
        const n = fell.get(ob.key) ?? 0
        fell.set(ob.key, n + 1)
        const b = BUILDINGS.find(x => x.key === ob.key && x.i === n)
        if (!b) break
        const owner = b.team
        const taker = owner === 'Radiant' ? 'Dire' : 'Radiant'
        const where = laneWord(ob.key)
        const by = byKey.get(ob.unit)
        const lines = by ? [`Last hit by ${name(by)}`] : ob.unit?.includes('creep') ? ['Last hit by creeps'] : []
        const extra = { key: ob.key, i: n, slot: by?.player_slot, lines }
        if (b.kind === 'ancient') add(ob.time, 'end', `${taker} destroyed ${owner}'s Ancient`, taker, { big: true, ...extra })
        else if (b.kind === 'rax') add(ob.time, 'rax', `${taker} took ${owner}'s ${where} ${ob.key.includes('melee') ? 'melee' : 'ranged'} barracks`, taker, { big: true, ...extra })
        else {
          add(ob.time, 'tower', `${taker} took ${owner}'s ${ob.key.includes('tower4') ? 'tier 4' : `${where} tier ${ob.key.match(/tower(\d)/)[1]}`} tower` + (firstTower ? ' (the first)' : ''), taker, { big: firstTower, ...extra })
          firstTower = false
        }
        break
      }
    }
  }

  // Fights: who died on each side, who did the most damage, and the gold and experience it swung.
  const seen = new Map(players.map(p => [p.player_slot, []]))
  const fights = (o.teamfights ?? []).map(f => {
    const fp = (f.players ?? []).map((x, i) => ({ ...x, p: players[i] })).filter(x => x.p)
    const side = x => team(x.p.player_slot)
    const lost = s => fp.filter(x => side(x) === s).reduce((t, x) => t + (x.deaths ?? 0), 0)
    const swing = key => fp.reduce((t, x) => t + (side(x) === 'Radiant' ? 1 : -1) * (x[key] ?? 0), 0)
    const spots = []
    for (const x of fp) {
      // Where each hero died: on the map, and as the last place they were seen.
      const when = deaths.get(x.p.player_slot).find(d => d.time >= f.start - 2 && d.time <= f.end + 2)?.time ?? f.end
      for (const [px, ys] of Object.entries(x.deaths_pos ?? {})) {
        for (const py of Object.keys(ys)) {
          spots.push({ x: +px, y: +py, side: side(x), slot: x.p.player_slot })
          seen.get(x.p.player_slot).push({ time: when, x: +px, y: +py, how: 'died' })
        }
      }
    }
    const fallen = fp.filter(x => x.deaths > 0)
    const top = [...fp].sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))[0]
    return { start: f.start, end: f.end, r: lost('Radiant'), d: lost('Dire'), gold: swing('gold_delta'), xp: swing('xp_delta'), spots, fallen, top }
  })
  for (const f of fights) {
    if (f.r + f.d < 3) continue
    const winner = f.r === f.d ? null : f.r < f.d ? 'Radiant' : 'Dire'
    const swing = Math.abs(f.gold) >= 500 ? ` · ${f.gold >= 0 ? 'Radiant' : 'Dire'} +${(Math.abs(f.gold) / 1000).toFixed(1)}k gold` : ''
    const lines = []
    for (const s of ['Radiant', 'Dire']) {
      const dead = f.fallen.filter(x => team(x.p.player_slot) === s)
      if (dead.length) lines.push(`${s} lost: ${dead.map(x => name(x.p) + (x.deaths > 1 ? ` ×${x.deaths}` : '')).join(', ')}`)
    }
    if (f.top?.damage) lines.push(`Most damage: ${name(f.top.p)} (${short(f.top.damage)})`)
    if (Math.abs(f.xp) >= 500) lines.push(`Experience: ${f.xp >= 0 ? 'Radiant' : 'Dire'} +${short(Math.abs(f.xp))}`)
    lines.push(`Lasted ${Math.max(1, f.end - f.start)} s`)
    add(f.start, 'fight', winner ? `Fight: ${winner} won it, ${Math.max(f.r, f.d)} heroes to ${Math.min(f.r, f.d)}${swing}` : `Fight: an even trade, ${f.r} heroes each${swing}`, winner, {
      big: f.r + f.d >= 5, end: f.end, victims: f.fallen.map(x => x.p.player_slot), lines,
    })
  }

  events.sort((a, b) => a.time - b.time)

  // Wards, each standing from its placing until it was destroyed or ran out; whoever placed one was there then.
  const wards = []
  for (const p of players) {
    for (const kind of ['obs', 'sen']) {
      const left = new Map((p[`${kind}_left_log`] ?? []).map(w => [w.ehandle, w.time]))
      for (const w of p[`${kind}_log`] ?? []) {
        if (w.x == null || w.y == null) continue
        wards.push({ kind, side: team(p.player_slot), slot: p.player_slot, x: w.x, y: w.y, from: w.time, to: left.get(w.ehandle) ?? w.time + WARD_LIFE[kind] })
        seen.get(p.player_slot).push({ time: w.time, x: w.x, y: w.y, how: 'ward' })
      }
    }
  }
  for (const list of seen.values()) list.sort((a, b) => a.time - b.time)

  // Where each hero spent the laning phase (OpenDota counts their spots in about the first ten minutes).
  const lanes = new Map(players.map(p => [p.player_slot,
    Object.entries(p.lane_pos ?? {}).flatMap(([x, ys]) => Object.entries(ys).map(([y, n]) => ({ x: +x, y: +y, n })))]))

  // Each player's big items in the order bought: what they'd built so far, as far as purchases tell.
  const bought = new Map(players.map(p => [p.player_slot, (p.purchase_log ?? []).filter(b => b.key && itemCost(b.key) >= 1000).map(b => ({ time: b.time, key: b.key }))]))

  return {
    id: o.match_id, duration: o.duration ?? 0, radiantWin: !!o.radiant_win, players, events, wards, fights, bought, kills, deaths, seen, lanes,
    goldAdv: o.radiant_gold_adv ?? [], xpAdv: o.radiant_xp_adv ?? [],
    highlights: events.filter(e => e.big || ['multi', 'roshan', 'rax', 'buyback', 'fight'].includes(e.kind)),
  }
}

/** How long a place a hero was seen at stays on the map. */
const SEEN_FOR = 90

/**
 * The game at `t` seconds: the score, each player's state, the buildings standing, the wards up, where heroes were
 * last seen (placing a ward or dying in a fight, in the last 90 seconds), where fights' heroes died and the latest events.
 */
export function frameAt(pb, t) {
  const minute = Math.max(0, Math.floor(t / 60))
  const at = (list, i) => (list?.length ? list[Math.min(i, list.length - 1)] : null)
  let radiant = 0
  let dire = 0
  const players = pb.players.map(p => {
    const k = pb.kills.get(p.player_slot).filter(x => x.time <= t).length
    const ds = pb.deaths.get(p.player_slot).filter(d => d.time <= t)
    const last = ds[ds.length - 1]
    const dead = last != null && (last.respawn == null ? t - last.time < 20 : t < last.respawn)
    if (p.player_slot < 128) radiant += k
    else dire += k
    const spot = pb.seen.get(p.player_slot).filter(s => s.time <= t && t - s.time <= SEEN_FOR).pop() ?? null
    return {
      slot: p.player_slot, hero: p.hero_id, id: p.account_id ?? null, name: p.personaname ?? null, kills: k, deaths: ds.length,
      dead, respawn: dead && last.respawn != null ? Math.ceil(last.respawn - t) : null,
      netWorth: at(p.networth_t, minute) ?? at(p.gold_t, minute), lastHits: at(p.lh_t, minute),
      items: pb.bought.get(p.player_slot).filter(b => b.time <= t).slice(-6),
      seen: spot && { ...spot, ago: Math.round(t - spot.time) },
    }
  })
  const fallen = new Set(pb.events.filter(e => e.key && e.time <= t).map(e => `${e.key}#${e.i}`))
  return {
    t, radiant, dire, players,
    buildings: BUILDINGS.map(b => ({ ...b, up: !fallen.has(`${b.key}#${b.i}`) })),
    wards: pb.wards.filter(w => w.from <= t && t < w.to),
    deathSpots: pb.fights.filter(f => t >= f.start && t <= f.end + 15).flatMap(f => f.spots),
    feed: pb.events.filter(e => e.time <= t).slice(-6).reverse(),
    lead: at(pb.goldAdv, minute),
  }
}

/** Items used up or bought for the team, left out of what a player had built. */
const USED_UP = new Set(['ward_observer', 'ward_sentry', 'ward_dispenser', 'smoke_of_deceit', 'dust', 'tpscroll', 'tango', 'tango_single', 'flask', 'clarity', 'enchanted_mango', 'faerie_fire', 'blood_grenade', 'tome_of_knowledge', 'cheese', 'aegis', 'refresher_shard', 'famango', 'great_famango', 'greater_famango'])

/**
 * One player at `t` seconds into the game, from their page on OpenDota (one of /matches/ID's players, analysed):
 * kills and deaths so far, whether they were dead, last hits, denies, net worth, gold and XP earned and per minute,
 * damage and healing (each as of the last whole minute), the items of 1000 gold or more bought so far, wards placed,
 * smokes bought, runes and buybacks. At the end, the game's own totals. Null when OpenDota hasn't analysed the game.
 * `itemCost(key)` is an item's cost.
 */
export function playerAt(p, t, duration, itemCost) {
  if (!p?.lh_t?.length) return null
  const end = t >= duration
  const minute = Math.floor(t / 60)
  const at = list => (list?.length ? list[Math.max(0, Math.min(minute, list.length - 1))] : null)
  const upTo = list => (list ?? []).filter(x => x.time <= t)
  // Deaths: Meepo's clones die together, each in the log; one death a second counts.
  const deaths = []
  for (const d of p.deaths_log ?? []) if (d.time <= t && !deaths.some(x => x.time === d.time)) deaths.push(d)
  const last = deaths[deaths.length - 1]
  const respawn = last?.time_dead ? last.time + last.time_dead : null
  const bought = upTo(p.purchase_log)
  const perMin = v => (v == null || minute < 1 ? null : Math.round(v / Math.min(minute, (p.gold_t?.length ?? 1) - 1 || 1)))
  return {
    t, end, minute,
    kills: end ? p.kills : upTo(p.kills_log).length,
    deaths: end ? p.deaths : deaths.length,
    assists: end ? p.assists : null,
    dead: !end && respawn != null && t < respawn ? Math.ceil(respawn - t) : null,
    lastHits: end ? p.last_hits : at(p.lh_t),
    denies: end ? p.denies : at(p.dn_t),
    netWorth: end ? p.net_worth : at(p.networth_t) ?? at(p.gold_t),
    gold: at(p.gold_t),
    xp: end ? p.total_xp ?? at(p.xp_t) : at(p.xp_t),
    gpm: end ? p.gold_per_min : perMin(at(p.gold_t)),
    xpm: end ? p.xp_per_min : perMin(at(p.xp_t)),
    heroDamage: end ? p.hero_damage : at(p.hero_damage_t),
    towerDamage: end ? p.tower_damage : at(p.tower_damage_t),
    healing: end ? p.hero_healing : at(p.hero_healing_t),
    items: bought.filter(b => b.key && !USED_UP.has(b.key) && itemCost(b.key) >= 1000).map(b => b.key),
    observers: upTo(p.obs_log).length,
    sentries: upTo(p.sen_log).length,
    smokes: bought.filter(b => b.key === 'smoke_of_deceit').length,
    runes: upTo(p.runes_log).length,
    buybacks: upTo(p.buyback_log).length,
  }
}
