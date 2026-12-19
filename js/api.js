// OpenDota's free public API, and fortnite-api.com. Both answer requests from a browser, so the page needs no server.

import { lang } from './i18n.js'
import { matchPosition, rankName } from './model.js'

export class ApiError extends Error {}

export const sleep = ms => new Promise(r => setTimeout(r, ms))

/** A message to show for anything that went wrong. */
export const message = e => (e instanceof ApiError ? e.message : e?.message && e.message !== 'Failed to fetch' ? e.message : 'no connection')

// ----- OpenDota -----

/** OpenDota allows 60 requests a minute, so long fetches pause between pages. */
const BASE = 'https://api.opendota.com/api'

/**
 * The fields of a game the page keeps; the rest of what OpenDota knows isn't fetched. significant=0 keeps every mode,
 * Turbo and the other non-standard ones too, which OpenDota leaves out by default.
 */
export const FIELDS = 'significant=0&project=hero_id&project=kills&project=deaths&project=assists&project=duration' +
  '&project=game_mode&project=lobby_type&project=start_time&project=lane_role&project=last_hits&project=is_roaming'

/** GETs a path under the API as JSON, trying again twice when OpenDota is busy or the network drops. */
export async function get(path) {
  let last = new ApiError("Couldn't reach OpenDota")
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await sleep(2000 * attempt)
    let r
    try {
      r = await fetch(`${BASE}/${path}`, { headers: { Accept: 'application/json' } })
    } catch (e) {
      last = e
      continue
    }
    if (r.ok) return r.json()
    last = new ApiError(`OpenDota answered ${r.status}`)
    last.status = r.status
    // Too many requests or a server error may pass; anything else (a wrong ID) won't.
    if (r.status !== 429 && r.status < 500) throw last
  }
  throw last
}

/** POSTs to a path with no body, for asking OpenDota to do something (analyse a game). True when it accepted. */
export async function post(path) {
  const r = await fetch(`${BASE}/${path}`, { method: 'POST' })
  return r.ok
}

/** The rows of an SQL query on OpenDota's database (its Explorer). */
export async function explorer(sql) {
  const o = await get(`explorer?sql=${encodeURIComponent(sql)}`)
  if (o.err) throw new ApiError(`OpenDota couldn't answer: ${o.err}`)
  return o.rows ?? []
}

const text = v => (v == null || v === '' ? null : String(v))

const cdn = img => (img ? `https://cdn.cloudflare.steamstatic.com${img}` : null)

/**
 * Heroes from OpenDota's heroStats, with their tags, win rate in recent public games, name in Dota's files
 * (npc_dota_hero_ left off) and whether they're melee, by ID.
 */
export function parseHeroes(list) {
  const out = new Map()
  for (const h of Array.isArray(list) ? list : Object.values(list ?? {})) {
    const picks = h.pub_pick ?? 0
    out.set(h.id, {
      id: h.id,
      name: text(h.localized_name) ?? `Hero ${h.id}`,
      img: cdn(h.img),
      roles: h.roles ?? [],
      pubWin: picks > 0 ? (h.pub_win ?? 0) / picks : null,
      key: (text(h.name) ?? '').replace(/^npc_dota_hero_/, ''),
      melee: h.attack_type === 'Melee',
    })
  }
  return out
}

/** Items from OpenDota's constants, with their cost, OpenDota's kind for them (consumable, component, epic…) and their tier if they're neutral items. */
export function parseItems(o) {
  const out = []
  for (const [key, it] of Object.entries(o ?? {})) {
    if (it?.id == null) continue
    out.push({ id: it.id, key, name: text(it.dname) ?? key, img: cdn(it.img), cost: +it.cost || 0, qual: text(it.qual), tier: it.tier == null ? null : +it.tier })
  }
  return out
}

export const parsePeers = a => (a ?? []).map(o => ({
  id: o.account_id,
  name: text(o.personaname) ?? `ID ${o.account_id}`,
  avatar: text(o.avatarfull) ?? text(o.avatar),
  lastPlayed: o.last_played ?? 0,
  withGames: o.with_games ?? 0,
  withWin: o.with_win ?? 0,
  againstGames: o.against_games ?? 0,
  againstWin: o.against_win ?? 0,
}))

export const parseProfile = (o, id) => ({
  name: text(o.profile?.personaname) ?? `ID ${id}`,
  avatar: text(o.profile?.avatarfull),
  rank: rankName(o.rank_tier, o.leaderboard_rank),
  win: o.win ?? 0,
  lose: o.lose ?? 0,
})

/** What OpenDota knows about a player beyond their name: rank, estimated MMR and country. */
export const parseInfo = o => ({
  rank: rankName(o.rank_tier, o.leaderboard_rank),
  mmr: o.computed_mmr == null ? null : Math.trunc(o.computed_mmr),
  country: text(o.profile?.loccountrycode),
})

/** The benchmarks shown, in order, with their labels: how a player did against everyone else on the same hero. */
const BENCH = [
  ['gold_per_min', 'GPM'], ['xp_per_min', 'XPM'], ['kills_per_min', 'Kills per min'], ['deaths_per_min', 'Deaths per min'],
  ['assists_per_min', 'Assists per min'], ['last_hits_per_min', 'Last hits per min'], ['hero_damage_per_min', 'Hero damage per min'],
  ['hero_healing_per_min', 'Healing per min'], ['tower_damage', 'Tower damage'],
]

export function parseMatch(o) {
  const players = (o.players ?? []).map(p => ({
    id: p.account_id ?? null,
    name: text(p.personaname),
    slot: p.player_slot ?? 0,
    hero: p.hero_id ?? 0,
    kills: p.kills ?? 0,
    deaths: p.deaths ?? 0,
    assists: p.assists ?? 0,
    netWorth: p.net_worth ?? 0,
    lastHits: p.last_hits ?? 0,
    denies: p.denies ?? 0,
    gpm: p.gold_per_min ?? 0,
    xpm: p.xp_per_min ?? 0,
    level: p.level ?? 0,
    heroDamage: p.hero_damage ?? 0,
    towerDamage: p.tower_damage ?? 0,
    healing: p.hero_healing ?? 0,
    // Known only once OpenDota has analysed the game (its replay).
    lane: p.lane_role ?? null,
    roaming: !!p.is_roaming,
    // OpenDota's estimate of the position played, from the whole team's lanes and farm; without one, the lane.
    pos: matchPosition(p, o.duration),
    laneEff: p.lane_efficiency_pct ?? null,
    teamfight: p.teamfight_participation ?? null,
    stuns: p.stuns ?? null,
    obs: p.obs_placed ?? null,
    sen: p.sen_placed ?? null,
    stacked: p.camps_stacked ?? null,
    firstBlood: !!p.firstblood_claimed,
    rankTier: p.rank_tier ?? null,
    items: [0, 1, 2, 3, 4, 5].map(i => p[`item_${i}`] ?? 0),
    backpack: [0, 1, 2].map(i => p[`backpack_${i}`] ?? 0),
    neutral: p.item_neutral ?? 0,
    purchases: (p.purchase_log ?? []).filter(b => b?.key).map(b => ({ time: b.time ?? 0, key: b.key })),
    benchmarks: p.benchmarks ? BENCH.filter(([k]) => p.benchmarks[k]).map(([k, label]) => ({ key: k, label, raw: +p.benchmarks[k].raw || 0, pct: +p.benchmarks[k].pct || 0 })) : [],
  })).sort((a, b) => a.slot - b.slot)
  return {
    id: o.match_id,
    start: o.start_time ?? 0,
    duration: o.duration ?? 0,
    mode: o.game_mode ?? 0,
    lobby: o.lobby_type ?? 0,
    radiantWin: !!o.radiant_win,
    radiantScore: o.radiant_score ?? 0,
    direScore: o.dire_score ?? 0,
    players,
    goldAdv: o.radiant_gold_adv ?? [],
    xpAdv: o.radiant_xp_adv ?? [],
    // Analysed by OpenDota (it has the replay's logs), and where Valve keeps the replay itself.
    parsed: o.version != null,
    replayUrl: text(o.replay_url),
    // The whole page as OpenDota sent it, for playing the game back.
    raw: o,
  }
}

// ----- Fortnite -----

export const FN_KEY_URL = 'https://dash.fortnite-api.com/account'

/** The inputs, as the API names them, with their labels. */
export const FN_INPUTS = [['all', 'Any input'], ['keyboardMouse', 'Keyboard'], ['gamepad', 'Controller'], ['touch', 'Touch']]

/** The platforms a name can be looked up on. */
export const FN_ACCOUNT_TYPES = [['epic', 'Epic'], ['psn', 'PlayStation'], ['xbl', 'Xbox']]

const FN_MODES = [['solo', 'Solo'], ['duo', 'Duos'], ['trio', 'Trios'], ['squad', 'Squads'], ['ltm', 'Limited-time modes']]

class NotFound extends ApiError {}

/**
 * Battle Royale totals as JSON; `window` is "lifetime" or "season". Throws ApiError with a message to show. A name
 * not found on PlayStation or Xbox is tried as an Epic name too, which every account has.
 */
export async function fortniteStats(name, accountType, window, key) {
  if (accountType === 'epic') return fortniteOnce(name, accountType, window, key)
  try {
    return await fortniteOnce(name, accountType, window, key)
  } catch (e) {
    if (e instanceof NotFound) return fortniteOnce(name, 'epic', window, key)
    throw e
  }
}

async function fortniteOnce(name, accountType, window, key) {
  const url = `https://fortnite-api.com/v2/stats/br/v2?name=${encodeURIComponent(name)}&accountType=${accountType}&timeWindow=${window}`
  const r = await fetch(url, { headers: { Authorization: key, Accept: 'application/json' } })
  switch (r.status) {
    case 200: return r.json()
    case 401: throw new ApiError("The API key wasn't accepted. Check it in Settings.")
    case 403: throw new ApiError(`${name}'s stats are private. In Fortnite, turn on Settings › Account and Privacy › Show on Career Leaderboard.`)
    case 404: throw new NotFound(`No account named ${name} was found, or it hasn't played Battle Royale yet.`)
    case 429: throw new ApiError('Too many requests. Try again in a minute.')
  }
  throw new ApiError(`fortnite-api.com answered ${r.status}`)
}

const epoch = s => {
  const t = s ? Date.parse(s) : NaN
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0
}

function fnMode(label, o) {
  return {
    label,
    matches: o.matches ?? 0,
    wins: o.wins ?? 0,
    kills: o.kills ?? 0,
    deaths: o.deaths ?? 0,
    kd: o.kd ?? 0,
    winRate: o.winRate ?? 0,
    killsPerMatch: o.killsPerMatch ?? 0,
    top10: o.top10 ?? 0,
    top25: o.top25 ?? 0,
    minutes: o.minutesPlayed ?? 0,
    last: epoch(o.lastModified),
  }
}

export function parseFortnite(json) {
  const data = json.data ?? {}
  const stats = data.stats ?? {}
  const inputs = {}
  for (const [key] of FN_INPUTS) {
    const o = stats[key]
    if (!o) continue
    const overall = o.overall ? fnMode('All modes', o.overall) : null
    const modes = FN_MODES.filter(([k]) => o[k]).map(([k, label]) => fnMode(label, o[k])).filter(m => m.matches > 0)
    if (overall || modes.length) inputs[key] = { overall, modes }
  }
  return {
    name: data.account?.name ?? '',
    level: data.battlePass?.level ?? null,
    progress: data.battlePass?.progress ?? null,
    inputs,
  }
}

/** Today's item shop; it needs no key, and changes every day at 00:00 UTC. */
export async function fortniteShop() {
  const r = await fetch(`https://fortnite-api.com/v2/shop?language=${lang}`, { headers: { Accept: 'application/json' } })
  if (!r.ok) throw new ApiError(`fortnite-api.com answered ${r.status}`)
  return r.json()
}

/**
 * The shop's offers, in the shop's own order: by section, then as each section lays them out. An offer is a bundle, a
 * cosmetic (outfit, emote, …), a Jam Track, a car part or an instrument.
 */
export function parseShop(json) {
  const data = json.data ?? {}
  const entries = (data.entries ?? []).map(shopEntry).filter(Boolean)
  entries.sort((a, b) => a.sectionIndex - b.sectionIndex || (a.section < b.section ? -1 : a.section > b.section ? 1 : 0) || b.priority - a.priority)
  return { date: epoch(data.date), entries }
}

function shopEntry(e) {
  const bundle = e.bundle
  const br = e.brItems
  const track = e.tracks?.[0]
  const item = br?.[0] ?? e.cars?.[0] ?? e.instruments?.[0]
  const name = text(bundle?.name) ?? text(item?.name) ?? text(track?.title)
  if (!name) return null
  const images = item?.images
  const layout = e.layout
  const rarity = text(item?.rarity?.displayValue)
  return {
    id: text(e.offerId) ?? name,
    name,
    kind: text(bundle?.info) ?? text(item?.type?.displayValue) ?? (track ? 'Jam Track' : 'Item'),
    rarity: rarity ? rarity[0].toUpperCase() + rarity.slice(1).toLowerCase() : null,
    artist: text(track?.artist),
    items: br?.length ?? 0,
    price: e.finalPrice ?? 0,
    regularPrice: e.regularPrice ?? 0,
    image: text(e.newDisplayAsset?.renderImages?.[0]?.image) ?? text(bundle?.image) ?? text(images?.featured) ?? text(images?.icon) ??
      text(images?.large) ?? text(images?.small) ?? text(track?.albumArt),
    color: /^[0-9a-f]{6}/i.test(e.colors?.color1 ?? '') ? `#${e.colors.color1.slice(0, 6)}` : null,
    section: text(layout?.name?.trim()) ?? (track ? 'Jam Tracks' : 'More'),
    sectionIndex: layout?.index ?? 999,
    priority: e.sortPriority ?? 0,
    leaves: epoch(e.outDate),
    banner: text(e.banner?.value),
  }
}
