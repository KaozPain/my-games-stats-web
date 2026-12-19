// The item builder: what each enemy hero (and item of theirs) does that items answer, and which items to buy for it. A
// port of the Android app's Items.kt.

import { usually } from './model.js'

/** Something an enemy hero, or an item of theirs, does that some items answer, and what those items do about it. */
export const THREATS = {
  INVIS: ['invisible', 'Sentries and Dust show them; a Gem shows them to the whole team'],
  ILLUSIONS: ['illusions or summons', 'cleave, chain lightning and area damage clear many units at once'],
  EVASION: ['evasion or blinds', 'these hit through evasion'],
  HEALING: ['healing', 'these cut their healing'],
  MAGIC: ['magic damage', 'spell immunity, magic resistance or a magic shield'],
  PHYSICAL: ['right-click damage', 'armour, evasion, disarms or turning the damage back'],
  TARGETED: ['single-target spells', 'these block or turn back a targeted spell'],
  DISABLES: ['area stuns', 'spell immunity or a way out before they land'],
  DEBUFFS: ['silences and roots', 'these dispel them off you'],
  PASSIVES: ['strong passives', 'Break turns their passives off'],
  ESCAPES: ['escapes', 'silence, hex or root them before they get away'],
  SAVES: ['saves and buffs', 'Nullifier dispels them and keeps them off'],
  SPELL_IMMUNE: ['spell immunity', 'Abyssal Blade stuns through it; otherwise save your disables until it ends'],
  SPELL_BLOCK: ['a spell block', 'pop it with a cheap targeted item before your big spell'],
}

const ORDER = Object.keys(THREATS)

const ANY = [1, 2, 3, 4, 5]
const CORES = [1, 2, 3]
const SUPPORTS = [4, 5]

/**
 * The items that answer each threat, best first, each with the positions it suits. Items that are gone from the game
 * (Hood of Defiance, Eternal Shroud) are left out.
 */
const COUNTERS = {
  INVIS: [['ward_sentry', ANY], ['dust', ANY], ['gem', [3, 4, 5]]],
  ILLUSIONS: [['bfury', [1]], ['mjollnir', [1, 2]], ['maelstrom', [1, 2]], ['radiance', [1, 3]], ['shivas_guard', [2, 3]]],
  EVASION: [['monkey_king_bar', CORES], ['bloodthorn', [1, 2]]],
  HEALING: [['spirit_vessel', [3, 4, 5]], ['shivas_guard', [2, 3]], ['skadi', [1, 2]]],
  MAGIC: [['black_king_bar', CORES], ['pipe', [3, 4]], ['glimmer_cape', SUPPORTS], ['mage_slayer', CORES]],
  PHYSICAL: [['ghost', SUPPORTS], ['solar_crest', SUPPORTS], ['pavise', SUPPORTS], ['heavens_halberd', [3]], ['crimson_guard', [3]], ['blade_mail', [2, 3]], ['assault', [1, 3]], ['shivas_guard', [2, 3]]],
  TARGETED: [['sphere', CORES], ['lotus_orb', [3, 4, 5]]],
  DISABLES: [['black_king_bar', CORES], ['aeon_disk', CORES], ['force_staff', SUPPORTS], ['glimmer_cape', SUPPORTS]],
  DEBUFFS: [['manta', [1, 2]], ['lotus_orb', [3, 4, 5]], ['cyclone', [2, 4, 5]]],
  PASSIVES: [['silver_edge', CORES]],
  ESCAPES: [['orchid', [2, 3]], ['bloodthorn', [1, 2]], ['sheepstick', [2, 3, 4, 5]], ['abyssal_blade', [1, 3]], ['rod_of_atos', [2, 4, 5]], ['gungir', [2, 4, 5]]],
  SAVES: [['nullifier', [1, 2]]],
  SPELL_IMMUNE: [['abyssal_blade', [1, 3]]],
  SPELL_BLOCK: [['force_staff', [3, 4, 5]], ['rod_of_atos', [2, 4, 5]], ['orchid', [2, 3]], ['cyclone', [2, 4, 5]]],
}

/** Items that only work for melee heroes. */
const MELEE_ONLY = new Set(['bfury'])

/** Items one hero carries for the whole team, so a second is mostly wasted. */
const TEAM_ITEMS = new Set(['pipe', 'crimson_guard', 'guardian_greaves', 'mekansm', 'vladmir', 'gem', 'solar_crest', 'lotus_orb'])

/** Items one of per team is usually enough: an ally who has one covers the team. */
const ONE_PER_TEAM = new Set([...TEAM_ITEMS, 'spirit_vessel'])

const i = 'INVIS', il = 'ILLUSIONS', ev = 'EVASION', h = 'HEALING', m = 'MAGIC', p = 'PHYSICAL', t = 'TARGETED', d = 'DISABLES'
const db = 'DEBUFFS', br = 'PASSIVES', es = 'ESCAPES', sv = 'SAVES'

/** What each hero does that items answer, by its name in OpenDota's list (npc_dota_hero_ left off). */
const HERO_THREATS = {
  antimage: [es, br, p], axe: [d, br], bane: [t, d], bloodseeker: [h, db, p],
  crystal_maiden: [m, db], drow_ranger: [p, db], earthshaker: [d, m], juggernaut: [p, h],
  mirana: [i, m, d], morphling: [es, p], nevermore: [m, p], phantom_lancer: [il, es, br],
  puck: [m, es, db], pudge: [t, m], razor: [p], sand_king: [i, d, m],
  storm_spirit: [m, es], sven: [p, d], tiny: [m, p, d], vengefulspirit: [t],
  windrunner: [ev, d, p], zuus: [m], kunkka: [d, p], lina: [m, t],
  lion: [m, t], shadow_shaman: [t, il], slardar: [p, d], tidehunter: [d, br],
  witch_doctor: [m, h, d], lich: [m, sv], riki: [i, db, p], enigma: [d, il],
  tinker: [m, ev], sniper: [p, t], necrolyte: [m, h, t, br], warlock: [d, h, il],
  beastmaster: [d, il], queenofpain: [m, es], venomancer: [m, il], faceless_void: [p, d, br, es],
  skeleton_king: [p, h], death_prophet: [m, db, h], phantom_assassin: [p, ev, br], pugna: [m],
  templar_assassin: [p, i], viper: [p, br], luna: [p, m], dragon_knight: [p, br],
  dazzle: [h, sv], rattletrap: [d, m], leshrac: [m], furion: [il, es],
  life_stealer: [p, h], dark_seer: [il, d], clinkz: [i, p], omniknight: [h, sv],
  enchantress: [h, il], huskar: [m, h, br], night_stalker: [db, p], broodmother: [il, i, p],
  bounty_hunter: [i], weaver: [i, es, p], jakiro: [m], batrider: [t, m],
  chen: [h, il], spectre: [p, br, il], ancient_apparition: [m], doom_bringer: [t, m],
  ursa: [p, br], spirit_breaker: [d, t], gyrocopter: [p, m], alchemist: [h, p],
  invoker: [m, i, d, il], silencer: [db, m], obsidian_destroyer: [m], lycan: [il, p],
  brewmaster: [ev, d, il], shadow_demon: [sv, m, db], lone_druid: [il, p], chaos_knight: [il, p, t],
  meepo: [il, es, p], treant: [i, h, d], ogre_magi: [t, sv, m], undying: [h, il, m],
  rubick: [t, m], disruptor: [d, m, db], nyx_assassin: [i, m], naga_siren: [il, db],
  keeper_of_the_light: [m], wisp: [h], visage: [il, m], slark: [es, br, h, p],
  medusa: [p], troll_warlord: [p, ev, br], centaur: [d], magnataur: [d, p],
  shredder: [m, br, es], bristleback: [br, p], tusk: [d, p], skywrath_mage: [m, db],
  abaddon: [h, sv, br], elder_titan: [d, m], legion_commander: [t, br, p], techies: [m, i],
  ember_spirit: [es, m, p], earth_spirit: [d, es, m, db], abyssal_underlord: [d, m], terrorblade: [il, p],
  phoenix: [m, h], oracle: [sv, h], winter_wyvern: [sv, d, m], arc_warden: [il, m, p],
  monkey_king: [p, il, br, es], dark_willow: [m, d], pangolier: [d, es, p], grimstroke: [m, t, db],
  hoodwink: [m, es, ev, d], void_spirit: [m, es], snapfire: [m, d], mars: [d, br],
  ringmaster: [d, m], dawnbreaker: [h, d], marci: [p, d], primal_beast: [d, m],
  muerta: [m, p], kez: [p, es],
}

/** What an item on an enemy hero does that items answer, by its key in OpenDota's list. */
const ITEM_THREATS = {
  invis_sword: [i], silver_edge: [i, p], shadow_amulet: [i], glimmer_cape: [i, sv],
  manta: [il], helm_of_the_dominator: [il], helm_of_the_overlord: [il],
  butterfly: [ev, p], heavens_halberd: [ev],
  satanic: [h, p, sv], mekansm: [h], guardian_greaves: [h], holy_locket: [h],
  heart: [h], bloodstone: [h], vladmir: [h], kaya_and_sange: [h, m],
  dagon: [m, t], dagon_2: [m, t], dagon_3: [m, t], dagon_4: [m, t], dagon_5: [m, t],
  ethereal_blade: [m, t, sv], kaya: [m], yasha_and_kaya: [m], octarine_core: [m],
  radiance: [m], shivas_guard: [m], revenants_brooch: [m], refresher: [d, m],
  desolator: [p], greater_crit: [p], rapier: [p], assault: [p], monkey_king_bar: [p],
  bfury: [p], mjollnir: [p], skadi: [p], echo_sabre: [p], basher: [p],
  orchid: [db, t], bloodthorn: [db, t, p], sheepstick: [t], rod_of_atos: [db], gungir: [db],
  abyssal_blade: [t, p], nullifier: [t],
  blink: [es], swift_blink: [es], arcane_blink: [es], overwhelming_blink: [es],
  force_staff: [es], hurricane_pike: [es], cyclone: [es, sv], wind_waker: [es, sv],
  ghost: [sv], pavise: [sv], solar_crest: [sv], lotus_orb: [sv],
  sphere: ['SPELL_BLOCK'], black_king_bar: ['SPELL_IMMUNE'],
}

export const heroThreats = hero => HERO_THREATS[hero?.key] ?? []

/** Whether an item turns whoever uses it invisible: Shadow Blade, Silver Edge, Glimmer Cape, Shadow Amulet. */
export const turnsInvisible = item => (ITEM_THREATS[item.key] ?? []).includes('INVIS')

/** Whether an item can be added to a hero in the item builder: one that's bought and kept, not a consumable or a neutral item. */
export const trackable = item => item.cost > 0 && item.tier == null && !item.qual?.startsWith('consumable') && !item.key.startsWith('recipe_')

/** The threats an enemy hero brings, its own and its items', each with the items that bring it (none for its own). */
function enemyThreats(hero, items) {
  const out = new Map()
  for (const x of heroThreats(hero)) if (!out.has(x)) out.set(x, [])
  for (const item of items) for (const x of ITEM_THREATS[item.key] ?? []) {
    if (!out.has(x)) out.set(x, [])
    out.get(x).push(item)
  }
  return out
}

/**
 * Items for your hero in your position against these enemies and the items you've added to them: for each threat they
 * bring, the two items that answer it best for your position, the ones bought on your hero more often in professional
 * games first. Items for several enemies come first. An item one per team is enough of is marked with the ally who has
 * it (`has`), and a team item with the ally who usually builds it (`coveredBy`).
 *
 * Each pick: { item, why: [[threat, ["Phantom Assassin (Butterfly)", …]]], enemies, proBuys, coveredBy, has }.
 */
export function recommendItems({ hero, pos, enemies, enemyItems, allies, allyItems, build, allyBuilds, itemsByKey }) {
  const threats = new Map(enemies.map(e => [e.id, enemyThreats(e, enemyItems.get(e.id) ?? [])]))
  const buys = item => build?.buys.get(item.id) ?? 0
  const picks = new Map()
  const byThreat = ORDER.map(x => [x, enemies.filter(e => threats.get(e.id).has(x))]).filter(([, foes]) => foes.length)
  byThreat.sort((a, b) => b[1].length - a[1].length)
  for (const [threat, foes] of byThreat) {
    const options = COUNTERS[threat]
      .filter(([key, positions]) => positions.includes(pos) && (!MELEE_ONLY.has(key) || hero.melee))
      .map(([key]) => itemsByKey.get(key))
      .filter(Boolean)
      .sort((a, b) => buys(b) - buys(a))
    const who = foes.map(f => {
      const from = threats.get(f.id).get(threat)
      return from.length ? `${f.name} (${from.map(x => x.name).join(', ')})` : f.name
    })
    for (const item of options.slice(0, 2)) {
      let b = picks.get(item.key)
      if (!b) picks.set(item.key, b = { item, why: [], enemies: new Set(), proBuys: buys(item) })
      b.why.push([threat, who])
      for (const f of foes) b.enemies.add(f.id)
    }
  }
  return [...picks.values()].map(b => {
    const key = b.item.key
    const has = ONE_PER_TEAM.has(key) ? allies.find(a => (allyItems.get(a) ?? []).some(x => x.id === b.item.id)) : undefined
    const builds = has == null && TEAM_ITEMS.has(key) ? allies.find(a => allyBuilds.get(a) && usually(allyBuilds.get(a), b.item.id)) : undefined
    return { item: b.item, why: b.why, enemies: [...b.enemies], proBuys: b.proBuys, coveredBy: has ?? builds ?? null, has: has != null }
  }).sort((a, b) => b.enemies.length - a.enemies.length || b.proBuys - a.proBuys)
}
