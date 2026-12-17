// What the views use to react: click and input handlers, effects that run once, and each screen's own choices.

const handlers = []

/** Registers `fn` for this drawing of the page; the number goes in a data-on attribute. */
export const on = fn => handlers.push(fn) - 1

export const handler = i => handlers[i]

export const clearHandlers = () => { handlers.length = 0 }

const ran = new Set()
let pending = []

/** Runs `fn` after drawing, once for `key` while the screen stays open (Compose's LaunchedEffect). */
export function effect(key, fn) {
  if (ran.has(key)) return
  ran.add(key)
  pending.push(fn)
}

export const clearEffects = () => { ran.clear() }

export function runEffects() {
  const list = pending
  pending = []
  for (const fn of list) {
    try {
      fn()
    } catch (e) {
      console.error(e)
    }
  }
}

const states = new Map()

/** A screen's own choices (tab, filters, search), kept under `key` while the page is open. */
export function st(key, init) {
  if (!states.has(key)) states.set(key, { ...init })
  return states.get(key)
}
