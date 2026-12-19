// Everything the page shows and how it's fetched: a port of the Android app's AppViewModel.

import * as api from './api.js'
import * as db from './db.js'
import * as M from './model.js'

const { now } = M

const prefs = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(`mgs:${key}`)
      return v == null ? fallback : JSON.parse(v)
    } catch {
      return fallback
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(`mgs:${key}`, JSON.stringify(value))
    } catch {}
  },
}

let changed = () => {}

/** Calls `fn` whenever something shown changes. */
export const onChange = fn => { changed = fn }

/** Runs a promise in the background, ignoring its failure, and shows what it changed. */
const bg = p => { p.catch(() => {}).finally(() => changed()) }

const memo = new Map()

/** `make()`, kept until `deps` change. */
function remember(name, deps, make) {
  const m = memo.get(name)
  if (m && m.deps.length === deps.length && m.deps.every((d, i) => d === deps[i])) return m.value
  const value = make()
  memo.set(name, { deps, value })
  return value
}

export const vm = {
  me: prefs.get('me', null),
  /** Opens a screen and goes back; set by the page. */
  nav: { open() {}, reset() {} },

  heroes: new Map(),
  items: new Map(),
  itemsByKey: new Map(),
  profile: null,
  peers: [],
  peersLoaded: false,
  /** Players you added to your friends yourself, in the order added. */
  saved: prefs.get('saved', []),
  /** Your stored games by match ID, as kept in the browser. */
  records: new Map(),
  /** Every game of yours, newest first, with the heroes on both teams. */
  history: [],
  /** True once your whole history has been stored. */
  complete: false,
  /** The time your games count over, everywhere in Dota but OpenDota's own figures (profile, lifetime totals, pros). */
  period: prefs.get('period', 'ALL'),
  /** Rank, MMR and country of players looked at, you included. */
  players: new Map(),
  totals: [],
  pros: null,
  proMatchups: new Map(),
  found: null,
  finding: false,
  findError: null,
  /** Games OpenDota was asked to analyse, so the button says so. */
  parseRequested: new Map(),

  syncing: false,
  /** True while your whole history is being stored, the first time. */
  firstSync: false,
  syncedAt: 0,
  syncError: null,
  /** Goes up whenever stored games change, so views work their figures out again. */
  dataVersion: 0,
  updating: false,
  guestNames: new Map(),
  guestAvatars: new Map(),

  match: null,
  matchError: null,
  searchResults: null,
  /** Games with each player on your team, counted from your stored games, friends' own lists of them included. */
  teamCounts: new Map(),

  picking: false,
  picked: [],

  minGames: prefs.get('minGames', 3),
  showAllFriends: prefs.get('showAllFriends', false),
  openOnDota: prefs.get('openOnDota', false),
  sorts: prefs.get('sorts', {}),

  fnName: prefs.get('fnName', ''),
  fnType: prefs.get('fnType', 'epic'),
  fnKey: prefs.get('fnKey', ''),
  fnWindow: 'lifetime',
  fnInput: 'all',
  fnStats: new Map(),
  fnFetchedAt: new Map(),
  fnLoading: new Set(),
  fnError: null,
  fnFriends: prefs.get('fnFriends', []),
  fnFriendStats: new Map(),
  fnFriendErrors: new Map(),
  fnFriendLoading: new Set(),
  fnFriendAt: new Map(),
  shop: null,
  shopAt: 0,
  shopLoading: false,
  shopError: null,
  get fnReady() { return this.fnName.trim() !== '' && this.fnKey.trim() !== '' },

  /** The friends on the comparison; empty until chosen, when it shows your regulars. */
  compareIds: prefs.get('compare', []),
  overall: new Map(),
  overallAt: new Map(),
  /** True while friends' own K/D/A in your games together is being fetched for the comparison. */
  comparing: false,

  heroData: new Map(),
  heroDataAt: new Map(),
  heroDataLoading: new Set(),
  heroDataError: null,
  draftEnemies: [],
  draftAllies: [],
  heroPositions: new Map(),
  heroPositionsLoading: false,
  /** Each hero's items, neutral items included, in this patch's professional games, kept for a day. */
  heroItems: new Map(),
  /** Each hero's items in recent professional games from OpenDota, for when this patch's can't be had. */
  itemPopularity: new Map(),
  /** The heroes whose items are being fetched. */
  itemsLoading: new Set(),
  /** The item builder's hero, and the position (1 to 5, 0 for its usual one) you play it in; the teams are the draft's. */
  buildHero: null,
  buildPos: 0,
  /** The items you've seen on each hero in the item builder's teams, by hero: they change what it recommends. */
  draftItems: new Map(),

  /** Your games in the period, newest first. */
  get games() {
    return remember('games', [this.history, this.period, M.Patches.list], () => M.inPeriod(this.history, this.period))
  },

  get stored() { return this.records.size },

  /** Your analysed games (those with a lane), and how many of them have every player's position fetched. */
  get positionsTotal() { let n = 0; for (const r of this.records.values()) if (r.lane != null) n++; return n },
  get positionsDone() { let n = 0; for (const r of this.records.values()) if (r.lane != null && r.checked) n++; return n },
  fetchingPositions: false,

  // ----- starting -----

  async start() {
    await this.loadLocal()
    this.loaded = true
    changed()
    this.refresh(false)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.me != null && now() - this.syncedAt >= 600) this.refresh(false)
    })
  },

  async loadLocal() {
    const id = this.me
    const heroes = await db.meta('heroes')
    if (heroes) this.heroes = api.parseHeroes(heroes)
    const items = await db.meta('items')
    if (items) this.setItems(api.parseItems(items))
    const patches = M.Patches.parse(await db.meta('patches'))
    if (patches.length) M.Patches.list = patches
    if (id != null) {
      const peers = await db.meta('peers')
      if (peers) { this.peers = api.parsePeers(peers); this.peersLoaded = true }
      const profile = await db.meta('profile')
      if (profile) this.profile = api.parseProfile(profile, id)
      this.syncedAt = (await db.meta(`synced:${id}`)) ?? 0
      this.complete = (await db.meta(`complete:${id}`)) === true
      for (const r of await db.matches()) this.records.set(r.id, r)
      this.rebuild()
      const stats = await db.meta('stats')
      if (stats) try { this.setStats(stats) } catch {}
    }
    for (const f of this.fnFriends) for (const w of ['lifetime', 'season']) {
      const k = fnKey(f, w)
      const kept = await db.meta(`fnf:${k}`)
      if (kept) try { this.fnFriendStats.set(k, api.parseFortnite(kept)) } catch {}
      this.fnFriendAt.set(k, (await db.meta(`fnfAt:${k}`)) ?? 0)
    }
    const shop = await db.meta('shop')
    if (shop) try { this.shop = api.parseShop(shop) } catch {}
    this.shopAt = (await db.meta('shopAt')) ?? 0
    for (const w of ['lifetime', 'season']) {
      const kept = await db.meta(`fn:${w}`)
      if (kept) try { this.fnStats.set(w, api.parseFortnite(kept)) } catch {}
      this.fnFetchedAt.set(w, (await db.meta(`fnAt:${w}`)) ?? 0)
    }
  },

  /** Your games put together again from the stored records, after they change. */
  rebuild() {
    if (this.me == null) return
    this.history = M.buildGames(this.records.values(), this.me)
    this.teamCounts = M.teamCounts(this.history, M.since(this.period), M.until(this.period))
    this.dataVersion++
  },

  // ----- your account -----

  /** Opens Dota 2: your games, or finding your account the first time. */
  openDota() {
    this.nav.open(this.me == null ? 'setup' : 'dota')
  },

  /** Switches to another Dota account, forgetting the games stored for the last one, and opens its games. */
  async chooseAccount(id) {
    if (id === this.me) return this.showDota()
    await db.clear()
    this.records = new Map()
    this.history = []
    this.complete = false
    this.teamCounts = new Map()
    this.profile = null
    this.peers = []
    this.peersLoaded = false
    this.pros = null
    this.totals = []
    this.syncedAt = 0
    this.me = id
    prefs.set('me', id)
    this.dataVersion++
    this.showDota()
    this.refresh(true)
  },

  showDota() {
    this.picking = false
    this.picked = []
    this.nav.reset('dota')
  },

  /** Forgets your stored games and fetches all of them again; your friends list is kept. */
  async refetchAll() {
    if (this.me == null || this.syncing) return
    await db.clear()
    this.records = new Map()
    this.complete = false
    this.syncedAt = 0
    this.rebuild()
    this.refresh(true)
  },

  // ----- settings -----

  changePeriod(p) {
    if (p === this.period) return
    this.period = p
    prefs.set('period', p)
    this.teamCounts = M.teamCounts(this.history, M.since(p), M.until(p))
    this.dataVersion++
    changed()
  },

  changeMinGames(n) { this.minGames = n; prefs.set('minGames', n); changed() },

  changeShowAllFriends(on) { this.showAllFriends = on; prefs.set('showAllFriends', on); changed() },

  changeOpenOnDota(on) { this.openOnDota = on; prefs.set('openOnDota', on); changed() },

  /** The order chosen for a list (`key` names it), or `fallback` until one is chosen. */
  sort(key, fallback) { return this.sorts[key] ?? fallback },

  setSort(key, sort) { this.sorts[key] = sort; prefs.set('sorts', this.sorts); changed() },

  searchSeq: 0,

  async search(q) {
    const query = q.trim()
    const seq = ++this.searchSeq
    this.searchResults = null
    changed()
    if (query.length < 3) return
    let results
    try {
      const a = await api.get(`search?q=${encodeURIComponent(query)}`)
      results = a.slice(0, 25).map(o => ({ id: o.account_id, name: o.personaname || `ID ${o.account_id}`, avatar: o.avatarfull || null }))
    } catch {
      results = []
    }
    if (seq !== this.searchSeq) return
    this.searchResults = results
    changed()
  },

  // ----- syncing -----

  /** Fetches the games you played since the last sync (the first time, all of them), and your profile and friends. */
  async refresh(force) {
    const id = this.me
    if (id == null) {
      // Heroes, items and patches don't need an account: hero pages and the item builder work without one.
      bg(this.loadHeroes())
      bg(this.loadItems())
      bg(this.loadPatches())
      return
    }
    if (this.syncing) return
    this.syncing = true
    this.syncError = null
    changed()
    bg(this.loadHeroes())
    bg(this.loadItems())
    bg(this.loadPatches())
    bg(this.loadProfile(id))
    bg(this.loadPeers(id))
    bg(this.loadStats(id))
    try {
      if (force || now() - this.syncedAt >= 600) {
        this.firstSync = !this.complete
        changed()
        await this.sync(id)
        try { await this.syncRoles(id) } catch {}
      }
      if (this.me !== id) return
      this.syncedAt = (await db.meta(`synced:${id}`)) ?? 0
      this.rebuild()
      bg(this.backfillFriends(id))
      bg(this.syncPositions(id))
    } catch (e) {
      if (this.me === id) this.syncError = `Couldn't sync: ${api.message(e)}`
    } finally {
      this.syncing = false
      this.firstSync = false
      changed()
    }
  },

  /** Pages of 1000 to the end the first time; after that, pages of 100 until one holds a stored game. */
  async sync(me) {
    const complete = this.complete
    const size = complete ? 100 : 1000
    let offset = 0
    for (;;) {
      const page = await api.get(`players/${me}/matches?included_account_id=${me}&limit=${size}&offset=${offset}&${api.FIELDS}`)
      if (this.me !== me) throw new Error('Switched account')
      const fresh = await this.storePage(me, page)
      if (!complete) changed()
      if (page.length < size) break
      if (complete && fresh < page.length) break
      offset += size
      await api.sleep(1000)
    }
    this.complete = true
    await db.setMeta(`complete:${me}`, true)
    await db.setMeta(`synced:${me}`, now())
  },

  /**
   * Stores a page of your games from OpenDota (/players/ME/matches with yourself included, so each lists every
   * player's hero): the game, every player's slot, account and hero, your K/D/A and your lane. Returns how many were new.
   */
  async storePage(me, page) {
    let fresh = 0
    const put = []
    for (const m of page) {
      let r = this.records.get(m.match_id)
      if (!r) {
        fresh++
        r = { id: m.match_id, players: [] }
        this.records.set(r.id, r)
      }
      r.start = m.start_time ?? null
      r.duration = m.duration ?? null
      r.mode = m.game_mode ?? null
      r.lobby = m.lobby_type ?? null
      r.radiantWin = !!m.radiant_win
      for (const [slot, h] of Object.entries(m.heroes ?? {})) {
        if (!r.players.some(p => p.slot === +slot)) r.players.push({ slot: +slot, account: h.account_id ?? null, hero: h.hero_id ?? null })
      }
      // Your own seat, in case the game's list of players left it out.
      const slot = m.player_slot ?? 0
      let mine = r.players.find(p => p.slot === slot)
      if (!mine) r.players.push(mine = { slot })
      Object.assign(mine, { account: me, hero: m.hero_id ?? null, kills: m.kills ?? null, deaths: m.deaths ?? null, assists: m.assists ?? null })
      setRole(r, m)
      put.push(r)
    }
    await db.putMatches(put)
    return fresh
  },

  /**
   * Your role in every game, again once a day: OpenDota analyses games after they're played (or when asked), and only
   * then knows the lane. One request: only the lane, last hits and roaming of each game.
   */
  async syncRoles(me) {
    if (now() - ((await db.meta(`rolesAt:${me}`)) ?? 0) < 86400) return
    const page = await api.get(`players/${me}/matches?significant=0&project=lane_role&project=last_hits&project=is_roaming`)
    const put = []
    for (const m of page) {
      const r = this.records.get(m.match_id)
      if (r && setRole(r, m)) put.push(r)
    }
    await db.putMatches(put)
    await db.setMeta(`rolesAt:${me}`, now())
  },

  /**
   * Every player's position in each of your analysed games, from the game's own page on OpenDota: its estimate weighs
   * the whole team, so a lane swap or a support in mid comes out right where the lane alone doesn't. One request a
   * game (about 50 KB), each game once, newest first, one every 1.5 seconds so the rest of the page has room under
   * OpenDota's 60 a minute, and waiting while friends' K/D/A is fetched. On mobile data (where the browser says so)
   * only the last week's games; the rest wait for Wi-Fi. Stops at the first failure and goes on at the next sync.
   */
  async syncPositions(me) {
    if (this.fetchingPositions) return
    this.fetchingPositions = true
    let done = 0
    try {
      for (;;) {
        const since = metered() ? now() - 7 * 86400 : 0
        const todo = [...this.records.values()].filter(r => r.lane != null && !r.checked && (r.start ?? 0) >= since)
          .sort((a, b) => (b.start ?? 0) - (a.start ?? 0))
        if (todo.length === 0) break
        for (const r of todo.slice(0, 50)) {
          while (this.updating || this.comparing) await api.sleep(2000)
          if (this.me !== me) return
          let o
          try {
            o = await api.get(`matches/${r.id}`)
          } catch (e) {
            // A game OpenDota no longer has: nothing to fetch, so it's done.
            if (!(e.status && e.status !== 429 && e.status < 500)) throw e
            o = { match_id: r.id, version: 0, players: [] }
          }
          if (this.me !== me) return
          await this.storePositions(o, true)
          done++
          // Every 100 games, the roles shown so far change to the fetched ones.
          if (done % 100 === 0) this.rebuild()
          changed()
          await api.sleep(1500)
        }
      }
    } finally {
      this.fetchingPositions = false
      if (done > 0 && this.me === me) this.rebuild()
    }
  },

  /**
   * Every player's position in a stored game, from its page on OpenDota (/matches/ID): OpenDota's estimate, or for a
   * player without one, their lane. With `check`, the game is marked as done, so it isn't fetched for this again.
   * False when it isn't one of your stored games.
   */
  async storePositions(o, check) {
    const r = this.records.get(o.match_id)
    if (!r) return false
    for (const p of o.players ?? []) {
      const pos = M.matchPosition(p, o.duration)
      if (pos == null) continue
      let seat = r.players.find(x => x.slot === p.player_slot)
      if (!seat) r.players.push(seat = { slot: p.player_slot, account: p.account_id ?? null, hero: p.hero_id ?? null })
      seat.pos = pos
    }
    if (check) r.checked = true
    await db.putMatches([r])
    return true
  },

  async loadHeroes() {
    const last = (await db.meta('heroesAt')) ?? 0
    // Heroes kept from before without their public win rates are fetched again.
    if (this.heroes.size && [...this.heroes.values()].some(h => h.pubWin != null) && now() - last < 86400) return
    const list = await api.get('heroStats')
    this.heroes = api.parseHeroes(list)
    await db.setMeta('heroes', list)
    await db.setMeta('heroesAt', now())
  },

  async loadItems() {
    const last = (await db.meta('itemsAt')) ?? 0
    if (this.items.size && now() - last < 86400) return
    const o = await api.get('constants/items')
    this.setItems(api.parseItems(o))
    await db.setMeta('items', o)
    await db.setMeta('itemsAt', now())
  },

  /** The patches and when each came out, again once a day. */
  async loadPatches() {
    if (now() - ((await db.meta('patchesAt')) ?? 0) < 86400) return
    const a = await api.get('constants/patch')
    const list = M.Patches.parse(a)
    if (list.length === 0) return
    M.Patches.list = list
    this.teamCounts = M.teamCounts(this.history, M.since(this.period), M.until(this.period))
    this.dataVersion++
    await db.setMeta('patches', a)
    await db.setMeta('patchesAt', now())
  },

  setItems(list) {
    this.items = new Map(list.map(i => [i.id, i]))
    this.itemsByKey = new Map(list.map(i => [i.key, i]))
  },

  async loadProfile(id) {
    const [p, wl] = await Promise.all([api.get(`players/${id}`), api.get(`players/${id}/wl?significant=0`)])
    p.win = wl.win ?? 0
    p.lose = wl.lose ?? 0
    if (this.me !== id) return
    await db.setMeta('profile', p)
    this.profile = api.parseProfile(p, id)
    this.players.set(id, api.parseInfo(p))
  },

  async loadPeers(id) {
    const list = await api.get(`players/${id}/peers?significant=0`)
    if (this.me !== id) return
    this.peers = api.parsePeers(list)
    this.peersLoaded = true
    if (!this.syncing) bg(this.backfillFriends(id))
    await db.setMeta('peers', list)
  },

  // ----- Fortnite -----

  /** Saves the Fortnite account and key, forgetting the stats kept for the last account, and fetches its stats. */
  async setFortnite(name, type, key) {
    this.fnName = name.trim()
    this.fnType = type
    this.fnKey = key.trim()
    prefs.set('fnName', this.fnName)
    prefs.set('fnType', this.fnType)
    prefs.set('fnKey', this.fnKey)
    this.fnStats.clear()
    this.fnFetchedAt.clear()
    this.fnError = null
    changed()
    for (const w of ['lifetime', 'season']) { await db.setMeta(`fn:${w}`, null); await db.setMeta(`fnAt:${w}`, 0) }
    this.loadFortnite(true)
  },

  addFnFriend(name, type) {
    const f = { name: name.trim(), type }
    if (!f.name || this.fnFriends.some(x => fnKey(x, '') === fnKey(f, ''))) return
    this.fnFriends = [...this.fnFriends, f]
    prefs.set('fnFriends', this.fnFriends)
    this.loadFnFriend(f, true)
  },

  removeFnFriend(f) {
    this.fnFriends = this.fnFriends.filter(x => x !== f)
    prefs.set('fnFriends', this.fnFriends)
    changed()
  },

  /** Every friend's stats for the chosen time window, but those fetched in the last 10 minutes. */
  loadFnFriends(force = false) {
    for (const f of this.fnFriends) this.loadFnFriend(f, force)
  },

  async loadFnFriend(f, force) {
    const window = this.fnWindow
    const k = fnKey(f, window)
    if (!this.fnReady || this.fnFriendLoading.has(k)) return
    if (!force && this.fnFriendStats.has(k) && now() - (this.fnFriendAt.get(k) ?? 0) < 600) return
    this.fnFriendLoading.add(k)
    this.fnFriendErrors.delete(k)
    changed()
    try {
      const json = await api.fortniteStats(f.name, f.type, window, this.fnKey)
      this.fnFriendStats.set(k, api.parseFortnite(json))
      this.fnFriendAt.set(k, now())
      await db.setMeta(`fnf:${k}`, json)
      await db.setMeta(`fnfAt:${k}`, now())
    } catch (e) {
      this.fnFriendErrors.set(k, e instanceof api.ApiError ? e.message : "Couldn't reach fortnite-api.com")
    } finally {
      this.fnFriendLoading.delete(k)
      changed()
    }
  },

  /** Today's item shop, unless the one kept is today's and was fetched in the last hour. */
  async loadShop(force = false) {
    if (this.shopLoading) return
    const kept = this.shop
    if (!force && kept && now() < kept.date + 86400 && now() - this.shopAt < 3600) return
    this.shopLoading = true
    this.shopError = null
    changed()
    try {
      const json = await api.fortniteShop()
      this.shop = api.parseShop(json)
      this.shopAt = now()
      await db.setMeta('shop', json)
      await db.setMeta('shopAt', this.shopAt)
    } catch (e) {
      this.shopError = `Couldn't load the shop: ${api.message(e)}`
    } finally {
      this.shopLoading = false
      changed()
    }
  },

  /** The Fortnite stats for the chosen time window, unless they were fetched in the last 10 minutes. */
  async loadFortnite(force = false) {
    const window = this.fnWindow
    if (!this.fnReady || this.fnLoading.has(window)) return
    if (!force && this.fnStats.has(window) && now() - (this.fnFetchedAt.get(window) ?? 0) < 600) return
    this.fnLoading.add(window)
    this.fnError = null
    changed()
    try {
      const json = await api.fortniteStats(this.fnName, this.fnType, window, this.fnKey)
      this.fnStats.set(window, api.parseFortnite(json))
      this.fnFetchedAt.set(window, now())
      await db.setMeta(`fn:${window}`, json)
      await db.setMeta(`fnAt:${window}`, now())
    } catch (e) {
      this.fnError = e instanceof api.ApiError ? e.message : `Couldn't reach fortnite-api.com: ${api.message(e)}`
    } finally {
      this.fnLoading.delete(window)
      changed()
    }
  },

  // ----- friends -----

  /** The friends list in `sort`'s order: friends you added, and everyone you've played with twice or more (or once, with all). */
  friendList(showAll, sort) {
    // Your stored games count a friend's games with you better than OpenDota's list of the people you've played
    // with, once their own list of games has filled in the ones where they were anonymous; take whichever is more.
    const item = (id, name, avatar, p, added) => {
      const t = this.teamCounts.get(id)
      // OpenDota's figures are all-time; over a shorter period only the stored games count.
      if (this.period !== 'ALL') return { id, name, avatar, withGames: t?.games ?? 0, withWin: t?.wins ?? 0, lastPlayed: t?.last ?? 0, added }
      if (t && t.games > (p?.withGames ?? 0)) return { id, name, avatar, withGames: t.games, withWin: t.wins, lastPlayed: Math.max(t.last, p?.lastPlayed ?? 0), added }
      return { id, name, avatar, withGames: p?.withGames ?? 0, withWin: p?.withWin ?? 0, lastPlayed: p?.lastPlayed ?? 0, added }
    }
    const byId = new Map(this.peers.map(p => [p.id, p]))
    const added = this.saved.map(s => { const p = byId.get(s.id); return item(s.id, p?.name ?? s.name, p?.avatar ?? s.avatar, p, true) })
    const savedIds = new Set(this.saved.map(s => s.id))
    const others = this.peers
      .filter(p => !savedIds.has(p.id))
      .map(p => item(p.id, p.name, p.avatar, p, false))
      .filter(f => f.withGames >= (showAll ? 1 : 2))
    return M.ordered([...added, ...others], sort, this.minGames, f => f.withGames, f => f.withWin, f => f.lastPlayed, f => f.name)
  },

  peer(id) { return this.peers.find(p => p.id === id) },

  nameOf(id) { return this.peer(id)?.name ?? this.saved.find(s => s.id === id)?.name ?? this.guestNames.get(id) ?? `ID ${id}` },

  avatarOf(id) { return this.peer(id)?.avatar ?? this.saved.find(s => s.id === id)?.avatar ?? this.guestAvatars.get(id) ?? null },

  /** Opens your history with any player by their ID, fetching their name when they aren't a friend. */
  async lookUp(id) {
    if (!(id > 0) || id === this.me) return
    this.nav.open(`friends/${id}`)
    if (this.peer(id) || this.isSaved(id) || this.guestNames.has(id)) return
    try {
      const p = (await api.get(`players/${id}`)).profile
      if (p?.personaname) this.guestNames.set(id, p.personaname)
      if (p?.avatarfull) this.guestAvatars.set(id, p.avatarfull)
      changed()
    } catch {}
  },

  isSaved(id) { return this.saved.some(s => s.id === id) },

  toggleSaved(id, name = null) {
    this.saved = this.isSaved(id)
      ? this.saved.filter(s => s.id !== id)
      : [...this.saved, { id, name: name ?? this.nameOf(id), avatar: this.avatarOf(id) }]
    prefs.set('saved', this.saved)
    changed()
  },

  togglePicked(id) {
    if (this.picked.includes(id)) this.picked = this.picked.filter(x => x !== id)
    else if (this.picked.length < 4) this.picked = [...this.picked, id]
    changed()
  },

  /** Your stored games with all of `ids` in the match, or null until your games are stored. */
  shared(ids) {
    if (!this.complete) return null
    const key = ids.join(',')
    return remember(`shared:${key}`, [this.history, this.period], () =>
      new M.Shared(this.games.filter(g => ids.every(id => g.others.has(id))), ids))
  },

  /** Your stored games with all of `ids`, then each friend's own K/D/A in them where it's public. */
  async loadFriends(ids, force = false) {
    const id = this.me
    if (id == null) return
    if (!this.complete) {
      // The first sync stores your games; the view works them out again when it's done.
      this.refresh(false)
      return
    }
    const stale = []
    for (const f of ids) if (force || now() - ((await db.meta(`fetched:${f}`)) ?? 0) >= 600) stale.push(f)
    if (stale.length === 0 || this.updating) return
    this.updating = true
    changed()
    try {
      for (const f of stale) await this.fetchKda(id, f)
      this.rebuild()
    } catch {
    } finally {
      this.updating = false
      changed()
    }
  },

  /**
   * Every regular's (played with twice or more, or added) own list of their games with you, read once: it puts them
   * back in the games where your list left them out, and adds their K/D/A. After that, opening them reads their newest.
   */
  async backfillFriends(me) {
    if (this.updating || this.comparing || !this.complete) return
    const ids = [...new Set([...this.peers.filter(p => p.withGames >= 2).map(p => p.id), ...this.saved.map(s => s.id)])]
    const todo = []
    for (const f of ids) if ((await db.meta(`fetched:${f}`)) == null) todo.push(f)
    if (todo.length === 0) return
    this.updating = true
    changed()
    try {
      for (const f of todo) {
        if (this.me !== me) return
        await this.fetchKda(me, f)
      }
      this.rebuild()
    } finally {
      this.updating = false
    }
  },

  /** Their games with you, from their side: all of them the first time, then their newest page. */
  async fetchKda(me, id) {
    const first = (await db.meta(`fetched:${id}`)) == null
    let offset = 0
    for (;;) {
      let page
      try {
        page = await api.get(`players/${id}/matches?included_account_id=${me}&limit=1000&offset=${offset}&significant=0&project=hero_id&project=kills&project=deaths&project=assists`)
      } catch {
        return
      }
      if (this.me !== me) return
      await this.storeKda(id, page)
      if (!first || page.length < 1000) break
      offset += 1000
      await api.sleep(1000)
    }
    await db.setMeta(`fetched:${id}`, now())
  },

  /**
   * A friend's games with you, from their side: their seat, hero and K/D/A in your stored games. Your own list of a
   * game leaves out players whose match data was private then, even once they've made it public; their own list
   * doesn't, so this also puts them back in those games. Games that aren't stored are left out.
   */
  async storeKda(account, page) {
    const put = []
    for (const m of page) {
      const r = this.records.get(m.match_id)
      if (!r) continue
      const slot = m.player_slot ?? 0
      let seat = r.players.find(p => p.slot === slot)
      if (!seat) r.players.push(seat = { slot, account, hero: m.hero_id ?? null })
      if (seat.account === account || seat.account == null || seat.account === M.ANON) {
        Object.assign(seat, { account, kills: m.kills ?? null, deaths: m.deaths ?? null, assists: m.assists ?? null })
      }
      put.push(r)
    }
    await db.putMatches(put)
  },

  // ----- comparing friends -----

  setCompare(ids) {
    this.compareIds = ids
    prefs.set('compare', ids)
    changed()
  },

  /** The friends compared: those chosen, or until then your five most played-with. */
  compared() {
    return this.compareIds.length ? this.compareIds : this.friendList(false, 'GAMES').slice(0, 5).map(f => f.id)
  },

  toggleCompare(id) {
    const ids = this.compared()
    this.setCompare(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])
  },

  /** Each friend's own K/D/A in your games together, where it's public and stale. */
  async loadCompare(ids, force = false) {
    const self = this.me
    if (self == null || !this.complete || this.comparing || this.updating) return
    const stale = []
    for (const f of ids) if (force || now() - ((await db.meta(`fetched:${f}`)) ?? 0) >= 3600) stale.push(f)
    if (stale.length === 0) return
    this.comparing = true
    changed()
    try {
      for (const f of stale) {
        await this.fetchKda(self, f)
        this.rebuild()
        changed()
      }
    } catch {
    } finally {
      this.comparing = false
      changed()
    }
  },

  /** Every party you've played in, from your stored games: friends you've met twice or more, or added. */
  parties() {
    const friends = new Set([...this.peers.filter(p => p.withGames >= 2).map(p => p.id), ...this.saved.map(s => s.id)])
    return remember('parties', [this.games, this.peers, this.saved], () => M.parties(this.games, friends))
  },

  /** Each player's career (wins, losses, average totals) and rank, kept for an hour, fetched one player at a time. */
  async loadOverall(ids, force = false) {
    for (const id of ids) {
      this.loadPlayer(id)
      if (!this.overall.has(id)) {
        const kept = await db.meta(`overall:${id}`)
        if (kept) {
          this.overall.set(id, M.parseOverall(kept))
          this.overallAt.set(id, (await db.meta(`overallAt:${id}`)) ?? 0)
          changed()
        }
      }
      if (!force && this.overall.has(id) && now() - (this.overallAt.get(id) ?? 0) < 3600) continue
      try {
        const o = { wl: await api.get(`players/${id}/wl?significant=0`), totals: await api.get(`players/${id}/totals?significant=0`) }
        await db.setMeta(`overall:${id}`, o)
        await db.setMeta(`overallAt:${id}`, now())
        this.overall.set(id, M.parseOverall(o))
        this.overallAt.set(id, now())
        changed()
      } catch {}
    }
  },

  // ----- your stats, profiles, heroes -----

  /** Lifetime totals and pro players, from OpenDota; kept so they show offline. */
  async loadStats(id) {
    const o = { totals: await api.get(`players/${id}/totals?significant=0`), pros: await api.get(`players/${id}/pros?significant=0`) }
    if (this.me !== id) return
    await db.setMeta('stats', o)
    this.setStats(o)
  },

  setStats(o) {
    const byField = new Map((o.totals ?? []).map(f => [f.field, f]))
    const shown = [
      ['kills', 'Kills'], ['deaths', 'Deaths'], ['assists', 'Assists'], ['gold_per_min', 'GPM'], ['xp_per_min', 'XPM'],
      ['last_hits', 'Last hits'], ['denies', 'Denies'], ['hero_damage', 'Hero damage'], ['tower_damage', 'Tower damage'],
      ['hero_healing', 'Healing'], ['level', 'Level'], ['duration', 'Game length'],
    ]
    this.totals = shown.flatMap(([field, label]) => {
      const f = byField.get(field)
      const n = f?.n ?? 0
      if (n === 0) return []
      const sum = f.sum ?? 0
      if (field === 'duration') return [{ label, average: `${Math.trunc(sum / n / 60)} min`, sum: `${Math.trunc(sum / 3600)} h played` }]
      return [{ label, average: M.short(sum / n), sum: M.short(sum) }]
    })
    this.pros = (o.pros ?? []).map(p => ({
      id: p.account_id,
      name: p.name || p.personaname || `ID ${p.account_id}`,
      team: p.team_name || null,
      avatar: p.avatarfull || null,
      withGames: p.with_games ?? 0,
      withWin: p.with_win ?? 0,
      againstGames: p.against_games ?? 0,
      againstWin: p.against_win ?? 0,
      lastPlayed: p.last_played ?? 0,
    })).sort((a, b) => b.lastPlayed - a.lastPlayed)
    for (const p of this.pros) {
      if (!this.guestNames.has(p.id)) this.guestNames.set(p.id, p.name)
      if (p.avatar && !this.guestAvatars.has(p.id)) this.guestAvatars.set(p.id, p.avatar)
    }
  },

  /** A player's rank, estimated MMR and country, once per player while the page is open. */
  async loadPlayer(id) {
    if (this.players.has(id)) return
    this.players.set(id, null)
    try {
      const o = await api.get(`players/${id}`)
      this.players.set(id, api.parseInfo(o))
      const p = o.profile
      if (p) {
        if (!this.peer(id) && p.personaname && !this.guestNames.has(id)) this.guestNames.set(id, p.personaname)
        if (p.avatarfull && !this.guestAvatars.has(id)) this.guestAvatars.set(id, p.avatarfull)
      }
      changed()
    } catch {
      this.players.delete(id)
    }
  },

  // ----- heroes in public games: counters, teammates, draft suggestions -----

  /** Puts you on the other team of the draft: its heroes become your team's, and yours the enemy's. */
  swapDraft() {
    if (this.draftEnemies.length > 4) return
    ;[this.draftEnemies, this.draftAllies] = [this.draftAllies, this.draftEnemies]
    this.draftNote = null
    changed()
  },

  /** Why the last hero dragged onto a team didn't go: that team was full. */
  draftNote: null,

  /** Moves a hero of the draft onto the other team, `to` 'enemies' or 'allies', when it has room (5 enemies, 4 allies). */
  moveDraftHero(h, to) {
    const enemies = to === 'enemies'
    if ((enemies ? this.draftEnemies : this.draftAllies).includes(h)) return
    if ((enemies ? this.draftEnemies.length >= 5 : this.draftAllies.length >= 4)) {
      this.draftNote = enemies ? 'The enemy team is full: take a hero off it first.' : 'Your team is full: take a hero off it first.'
    } else {
      this.draftEnemies = this.draftEnemies.filter(x => x !== h)
      this.draftAllies = this.draftAllies.filter(x => x !== h)
      if (enemies) this.draftEnemies = [...this.draftEnemies, h]
      else this.draftAllies = [...this.draftAllies, h]
      this.draftNote = null
    }
    changed()
  },

  /**
   * The positions, 1 to 5, each hero is played in professional games: the ones that come with the page (or were kept)
   * at once, then this patch's from OpenDota, again once a week or when a new patch comes out.
   */
  async loadHeroPositions() {
    if (this.heroPositionsLoading) return
    this.heroPositionsLoading = true
    try {
      const kept = await db.meta('heroPos')
      const keptAt = (await db.meta('heroPosAt')) ?? 0
      const samePatch = (await db.meta('heroPosPatch')) === M.Patches.dataName
      if (this.heroPositions.size === 0) {
        try {
          this.heroPositions = M.parseHeroPositions(kept ?? await (await fetch('hero_positions.json')).json())
          changed()
        } catch {}
      }
      // OpenDota stops Explorer queries after about 15 seconds, and this one can come close, so it's tried again.
      if (kept == null || !samePatch || now() - keptAt >= 7 * 86400) {
        for (let attempt = 0; attempt < 3; attempt++) {
          let rows = null
          try { rows = await api.explorer(M.heroPositionsSql()) } catch {}
          if (rows?.length) {
            this.heroPositions = M.parseHeroPositions(rows)
            await db.setMeta('heroPos', rows)
            await db.setMeta('heroPosAt', now())
            await db.setMeta('heroPosPatch', M.Patches.dataName)
            changed()
            break
          }
          await api.sleep(5000 * (attempt + 1))
        }
      }
    } finally {
      this.heroPositionsLoading = false
    }
  },

  /** Each hero's matchups in public games, one at a time (each takes OpenDota a few seconds), unless kept from today. */
  async loadHeroData(heroes) {
    const todo = [...new Set(heroes)].filter(h => !this.heroDataLoading.has(h) && (!this.heroData.has(h) || now() - (this.heroDataAt.get(h) ?? 0) >= 86400))
    if (todo.length === 0) return
    for (const h of todo) this.heroDataLoading.add(h)
    this.heroDataError = null
    changed()
    for (const h of todo) {
      const kept = await db.meta(`pub:${h}`)
      const keptAt = (await db.meta(`pubAt:${h}`)) ?? 0
      try {
        if (kept && now() - keptAt < 86400) {
          this.heroData.set(h, M.HeroMatchups.parse(h, kept))
          this.heroDataAt.set(h, keptAt)
        } else {
          const rows = await api.explorer(M.HeroMatchups.sql(h))
          this.heroData.set(h, M.HeroMatchups.parse(h, rows))
          this.heroDataAt.set(h, now())
          await db.setMeta(`pub:${h}`, rows)
          await db.setMeta(`pubAt:${h}`, now())
        }
      } catch (e) {
        // Older matchups beat none.
        if (kept) this.heroData.set(h, M.HeroMatchups.parse(h, kept))
        else this.heroDataError = `Couldn't load matchups: ${api.message(e)}`
      } finally {
        this.heroDataLoading.delete(h)
        changed()
      }
    }
  },

  /** A hero's build in position `pos` (0 for any): this patch's when loaded, otherwise OpenDota's recent one. */
  itemBuild(hero, pos = 0) {
    const data = this.heroItems.get(hero)
    if (data && data.games(0) > 0) return remember(`build:${hero}:${pos}`, [data, this.itemsByKey], () => data.build(pos, this.itemsByKey))
    return this.itemPopularity.get(hero) ?? null
  },

  /** A hero's items and neutral items in this patch's professional games, kept from today and the same patch, or fetched again. */
  async loadItemBuild(hero) {
    if (this.heroItems.has(hero) || this.itemsLoading.has(hero)) return
    this.itemsLoading.add(hero)
    changed()
    try {
      const samePatch = (await db.meta(`itemsPatch:${hero}`)) === M.Patches.dataName
      const kept = samePatch ? await db.meta(`items:${hero}`) : null
      const keptAt = (await db.meta(`itemsAt:${hero}`)) ?? 0
      if (kept) { this.heroItems.set(hero, new M.HeroItems(kept)); changed() }
      if (!kept || now() - keptAt >= 86400) {
        // OpenDota sometimes stops an Explorer query that takes too long, so it's tried again once.
        let rows = null
        for (let attempt = 0; attempt < 2 && rows == null; attempt++) {
          if (attempt > 0) await api.sleep(3000)
          try { rows = await api.explorer(M.HeroItems.sql(hero)) } catch {}
        }
        if (rows) {
          this.heroItems.set(hero, new M.HeroItems(rows))
          await db.setMeta(`items:${hero}`, rows)
          await db.setMeta(`itemsAt:${hero}`, now())
          await db.setMeta(`itemsPatch:${hero}`, M.Patches.dataName)
        }
      }
      if (!(this.heroItems.get(hero)?.games(0) > 0)) await this.loadItemPopularity(hero)
    } finally {
      this.itemsLoading.delete(hero)
      changed()
    }
  },

  async loadItemPopularity(hero) {
    const kept = await db.meta(`build:${hero}`)
    const keptAt = (await db.meta(`buildAt:${hero}`)) ?? 0
    if (kept) this.itemPopularity.set(hero, M.parseItemBuild(kept))
    if (kept && now() - keptAt < 86400) return
    try {
      const o = await api.get(`heroes/${hero}/itemPopularity`)
      this.itemPopularity.set(hero, M.parseItemBuild(o))
      await db.setMeta(`build:${hero}`, o)
      await db.setMeta(`buildAt:${hero}`, now())
    } catch {}
  },

  /** Opens the item builder for `hero` in its usual position, with the draft's teams. */
  openItemBuilder(hero = this.buildHero) {
    if (hero !== this.buildHero) { this.buildHero = hero; this.buildPos = 0 }
    this.nav.open('items')
  },

  /** A hero's win rate against each other hero in pro games. */
  async loadProMatchups(hero) {
    if (this.proMatchups.has(hero)) return
    try {
      const a = await api.get(`heroes/${hero}/matchups`)
      this.proMatchups.set(hero, a.map(o => ({ hero: o.hero_id, n: o.games_played ?? 0, w: o.wins ?? 0 })).sort((x, y) => y.n - x.n))
      changed()
    } catch {}
  },

  /** Public games with every hero in `a` on one team and every hero in `b` on the other, newest first. */
  async findCombo(a, b) {
    if (a.length === 0 && b.length === 0) return
    const query = [...a.map(h => `teamA=${h}`), ...b.map(h => `teamB=${h}`)].join('&')
    this.finding = true
    this.findError = null
    this.found = null
    changed()
    try {
      const r = await api.get(`findMatches?${query}`)
      this.found = r.map(m => ({ id: m.match_id, start: m.start_time ?? 0, teamA: m.teama ?? [], teamB: m.teamb ?? [], teamAWin: !!m.teamawin }))
    } catch (e) {
      this.findError = `Couldn't search: ${api.message(e)}`
    } finally {
      this.finding = false
      changed()
    }
  },

  /** Asks OpenDota to analyse a game (its replay), for the gold graph and purchase log. */
  async requestParse(id) {
    let ok = false
    try { ok = await api.post(`request/${id}`) } catch {}
    this.parseRequested.set(id, ok)
    changed()
  },

  /** Loads the open game again, to see whether its analysis is done. */
  reloadMatch(id) {
    this.match = null
    this.openMatch(id)
  },

  async openMatch(id) {
    if (this.match?.id === id) return
    this.match = null
    this.matchError = null
    changed()
    try {
      const o = await api.get(`matches/${id}`)
      // The page has every player's position: kept for your stored games, so they needn't be fetched again.
      try { if (await this.storePositions(o, o.version != null)) this.rebuild() } catch {}
      this.match = api.parseMatch(o)
    } catch (e) {
      this.matchError = `Couldn't load this game: ${api.message(e)}`
    }
    changed()
  },

  openPlayer(p) {
    if (p.id == null || p.id === this.me) return
    if (p.name) this.guestNames.set(p.id, p.name)
    this.nav.open(`friends/${p.id}`)
  },
}

/** A Fortnite friend's stats' key for a time window; names match whatever their case. */
export const fnKey = (f, window) => `${f.type}:${f.name.toLowerCase()}:${window}`

/** True on mobile data, or when the browser asks to save data, as far as it says (only some browsers do). */
const metered = () => navigator.connection?.type === 'cellular' || !!navigator.connection?.saveData

/** Your lane, last hits and roaming in a game, for working out your role; OpenDota knows them only once it's analysed it. */
function setRole(r, m) {
  if (m.lane_role == null) return false
  r.lane = m.lane_role
  r.lastHits = m.last_hits ?? null
  r.roaming = !!m.is_roaming
  return true
}
