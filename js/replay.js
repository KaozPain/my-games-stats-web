// A game played back from OpenDota's analysis of its replay, and its highlights. OpenDota keeps what happened and when
// (kills, deaths and respawns, farm each minute, items, wards, towers, Roshan, fights) but not where heroes walked,
// so the map shows buildings, wards and where fights' deaths were, not moving heroes.

/** Dota's names for a run of kills, each within 18 seconds of the last. */
const MULTI = { 2: 'double kill', 3: 'triple kill', 4: 'ultra kill', 5: 'RAMPAGE' }

/** Kills in a row without dying: the streak names Dota calls out from 9 on. */
const STREAK = { 9: 'godlike', 10: 'beyond godlike' }

/** How long a ward stands when nothing destroys it. */
const WARD_LIFE = { obs: 360, sen: 420 }

const team = slot => (slot < 128 ? 'Radiant' : 'Dire')

/**
 * Radiant's buildings by their name in Dota's files, on OpenDota's map grid (64 to 192 across, y up), roughly where
 * they stand; Dire's are the same turned half a circle, with top and bottom swapped.
 */
const RADIANT_BUILDINGS = {
  tower1_top: [79, 142], tower2_top: [80, 121], tower3_top: [77, 101],
  tower1_mid: [116, 116], tower2_mid: [103, 105], tower3_mid: [93, 95],
  tower1_bot: [166, 79], tower2_bot: [124, 78], tower3_bot: [99, 77],
  melee_rax_top: [74, 98], range_rax_top: [80, 98], melee_rax_mid: [89, 93], range_rax_mid: [92, 90],
  melee_rax_bot: [97, 74], range_rax_bot: [97, 80], tower4: [86, 84], fort: [81, 81],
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

  const events = []
  const add = (time, kind, text, side = null, extra = {}) => events.push({ time, kind, text, side, ...extra })

  // Kills and deaths: a death log names whoever killed them (a hero, a tower, creeps); without one, heroes' kill logs.
  const deaths = new Map(players.map(p => [p.player_slot, []]))
  const kills = new Map(players.map(p => [p.player_slot, []]))
  const haveDeaths = players.some(p => Array.isArray(p.deaths_log))
  for (const p of players) {
    for (const k of p.kills_log ?? []) {
      const victim = byKey.get(k.key)
      if (!victim) continue
      kills.get(p.player_slot).push(k.time)
      if (!haveDeaths) deaths.get(victim.player_slot).push({ time: k.time, respawn: null, by: p })
    }
    // Meepo's clones die together, each in the log: one death a second counts.
    const mine = deaths.get(p.player_slot)
    for (const d of p.deaths_log ?? []) {
      if (mine.some(x => x.time === d.time)) continue
      mine.push({ time: d.time, respawn: d.time_dead ? d.time + d.time_dead : null, by: byKey.get(d.key) ?? null })
    }
  }
  for (const list of [...kills.values(), ...deaths.values()]) list.sort((a, b) => (a.time ?? a) - (b.time ?? b))
  for (const [slot, list] of deaths) {
    const p = bySlot.get(slot)
    for (const d of list) {
      const killer = d.by && d.by !== p ? d.by : null
      add(d.time, 'kill', killer ? `${name(killer)} killed ${name(p)}` : `${name(p)} died`, team(killer?.player_slot ?? (slot < 128 ? 128 : 0)), { slot, killer: killer?.player_slot ?? null })
    }
  }

  // Runs of kills within 18 seconds, and streaks without dying, from triple kills and godlike on.
  for (const p of players) {
    const times = kills.get(p.player_slot)
    const died = deaths.get(p.player_slot).map(d => d.time)
    let run = 1
    let streak = 0
    let called = 0
    for (let i = 0; i < times.length; i++) {
      run = i > 0 && times[i] - times[i - 1] <= 18 ? run + 1 : 1
      if (run >= 3 && (i + 1 === times.length || times[i + 1] - times[i] > 18)) {
        add(times[i], 'multi', `${name(p)}: ${MULTI[Math.min(run, 5)]}`, team(p.player_slot), { slot: p.player_slot, big: run >= 4 })
      }
      streak = died.some(t => t > (times[i - 1] ?? -Infinity) && t <= times[i]) ? 1 : streak + 1
      const at = Math.min(streak, 10)
      if (STREAK[at] && at > called) {
        called = at
        add(times[i], 'streak', `${name(p)} is ${STREAK[at]} (${streak} kills without dying)`, team(p.player_slot), { slot: p.player_slot, big: true })
      }
      if (streak === 1) called = 0
    }
    for (const b of p.buyback_log ?? []) add(b.time, 'buyback', `${name(p)} bought back`, team(p.player_slot), { slot: p.player_slot })
  }

  // Objectives: first blood, buildings, Roshan and the Aegis.
  const fell = new Map()
  let firstTower = true
  for (const ob of o.objectives ?? []) {
    const p = bySlot.get(ob.player_slot)
    switch (ob.type) {
      case 'CHAT_MESSAGE_FIRSTBLOOD':
        add(ob.time, 'firstblood', p ? `First blood: ${name(p)}` : 'First blood', p ? team(p.player_slot) : null, { slot: p?.player_slot, big: true })
        break
      case 'CHAT_MESSAGE_ROSHAN_KILL':
        add(ob.time, 'roshan', `${ob.team === 2 ? 'Radiant' : 'Dire'} killed Roshan`, ob.team === 2 ? 'Radiant' : 'Dire', { big: true })
        break
      case 'CHAT_MESSAGE_AEGIS':
        if (p) add(ob.time, 'aegis', `${name(p)} took the Aegis`, team(p.player_slot), { slot: p.player_slot })
        break
      case 'building_kill': {
        const n = fell.get(ob.key) ?? 0
        fell.set(ob.key, n + 1)
        const b = BUILDINGS.find(x => x.key === ob.key && x.i === n)
        if (!b) break
        const owner = b.team
        const taker = owner === 'Radiant' ? 'Dire' : 'Radiant'
        const where = laneWord(ob.key)
        if (b.kind === 'ancient') add(ob.time, 'end', `${taker} destroyed ${owner}'s Ancient`, taker, { big: true, key: ob.key, i: n })
        else if (b.kind === 'rax') add(ob.time, 'rax', `${taker} took ${owner}'s ${where} ${ob.key.includes('melee') ? 'melee' : 'ranged'} barracks`, taker, { big: true, key: ob.key, i: n })
        else {
          add(ob.time, 'tower', `${taker} took ${owner}'s ${ob.key.includes('tower4') ? 'tier 4' : `${where} tier ${ob.key.match(/tower(\d)/)[1]}`} tower` + (firstTower ? ' (the first)' : ''), taker, { big: firstTower, key: ob.key, i: n })
          firstTower = false
        }
        break
      }
    }
  }

  // Fights: who lost more heroes, and the gold it swung.
  const fights = (o.teamfights ?? []).map(f => {
    const fp = (f.players ?? []).map((x, i) => ({ ...x, p: players[i] }))
    const lost = side => fp.filter(x => x.p && team(x.p.player_slot) === side).reduce((t, x) => t + (x.deaths ?? 0), 0)
    const gold = fp.reduce((t, x) => t + (x.p ? (team(x.p.player_slot) === 'Radiant' ? 1 : -1) * (x.gold_delta ?? 0) : 0), 0)
    const spots = fp.flatMap(x => Object.entries(x.deaths_pos ?? {}).flatMap(([px, ys]) => Object.keys(ys).map(py => ({ x: +px, y: +py, side: x.p ? team(x.p.player_slot) : null }))))
    return { start: f.start, end: f.end, r: lost('Radiant'), d: lost('Dire'), gold, spots }
  })
  for (const f of fights) {
    if (f.r + f.d < 3) continue
    const winner = f.r === f.d ? null : f.r < f.d ? 'Radiant' : 'Dire'
    const swing = Math.abs(f.gold) >= 500 ? ` · ${f.gold >= 0 ? 'Radiant' : 'Dire'} +${(Math.abs(f.gold) / 1000).toFixed(1)}k gold` : ''
    add(f.start, 'fight', winner ? `Fight: ${winner} won it, ${Math.max(f.r, f.d)} heroes to ${Math.min(f.r, f.d)}${swing}` : `Fight: an even trade, ${f.r} heroes each${swing}`, winner, { big: f.r + f.d >= 5, end: f.end })
  }

  events.sort((a, b) => a.time - b.time)

  // Wards, each standing from its placing until it was destroyed or ran out.
  const wards = []
  for (const p of players) {
    for (const kind of ['obs', 'sen']) {
      const left = new Map((p[`${kind}_left_log`] ?? []).map(w => [w.ehandle, w.time]))
      for (const w of p[`${kind}_log`] ?? []) {
        if (w.x == null || w.y == null) continue
        wards.push({ kind, side: team(p.player_slot), x: w.x, y: w.y, from: w.time, to: left.get(w.ehandle) ?? w.time + WARD_LIFE[kind] })
      }
    }
  }

  // Each player's big items in the order bought: what they'd built so far, as far as purchases tell.
  const bought = new Map(players.map(p => [p.player_slot, (p.purchase_log ?? []).filter(b => b.key && itemCost(b.key) >= 1000).map(b => ({ time: b.time, key: b.key }))]))

  return {
    id: o.match_id, duration: o.duration ?? 0, radiantWin: !!o.radiant_win, players, events, wards, fights, bought, kills, deaths,
    goldAdv: o.radiant_gold_adv ?? [], xpAdv: o.radiant_xp_adv ?? [],
    highlights: events.filter(e => e.big || ['multi', 'roshan', 'rax', 'buyback', 'fight', 'aegis'].includes(e.kind)),
  }
}

/** The game at `t` seconds: the score, each player's state, the buildings standing, the wards up and the latest events. */
export function frameAt(pb, t) {
  const minute = Math.max(0, Math.floor(t / 60))
  const at = (list, i) => (list?.length ? list[Math.min(i, list.length - 1)] : null)
  let radiant = 0
  let dire = 0
  const players = pb.players.map(p => {
    const k = pb.kills.get(p.player_slot).filter(x => x <= t).length
    const ds = pb.deaths.get(p.player_slot).filter(d => d.time <= t)
    const last = ds[ds.length - 1]
    const dead = last != null && (last.respawn == null ? t - last.time < 20 : t < last.respawn)
    if (p.player_slot < 128) radiant += k
    else dire += k
    return {
      slot: p.player_slot, hero: p.hero_id, id: p.account_id ?? null, name: p.personaname ?? null, kills: k, deaths: ds.length,
      dead, respawn: dead && last.respawn != null ? Math.ceil(last.respawn - t) : null,
      netWorth: at(p.networth_t, minute) ?? at(p.gold_t, minute), lastHits: at(p.lh_t, minute),
      items: pb.bought.get(p.player_slot).filter(b => b.time <= t).slice(-6),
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
