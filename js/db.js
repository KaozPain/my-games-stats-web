// Your games and everything fetched, kept in the browser (IndexedDB), as the app keeps them in SQLite on the phone.

let opening

function open() {
  opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('my-games-stats', 1)
    r.onupgradeneeded = () => {
      // matches: one record per game of yours, with every player's slot, account and hero, and K/D/A where known.
      r.result.createObjectStore('matches', { keyPath: 'id' })
      r.result.createObjectStore('meta')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return opening
}

async function run(store, mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode)
    const req = fn(t.objectStore(store))
    t.oncomplete = () => resolve(req?.result)
    t.onerror = t.onabort = () => reject(t.error)
  })
}

export const meta = key => run('meta', 'readonly', s => s.get(key))

export const setMeta = (key, value) => run('meta', 'readwrite', s => { s.put(value, key) })

export const matches = () => run('matches', 'readonly', s => s.getAll())

export const putMatches = list => (list.length ? run('matches', 'readwrite', s => { for (const m of list) s.put(m) }) : Promise.resolve())

/** Forgets your stored games and what was fetched, for switching to another account. */
export async function clear() {
  await run('matches', 'readwrite', s => { s.clear() })
  await run('meta', 'readwrite', s => { s.clear() })
}
