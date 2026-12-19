// The page: which screen is open (in the address, so Back works), drawing it, and passing on clicks and typing.

import { lang, tr, translated } from './i18n.js'
import morphdom from './morphdom.js'
import { onChange, vm } from './state.js'
import { clearEffects, clearHandlers, handler, runEffects } from './ui.js'
import { esc, screen, title } from './views.js'

/** The screen in the address: #dota, #friends/1,2, #match/123 (#match/123/replay/600 for its replay 10 minutes in), #hero/5 … or the list of games. */
function parse(hash) {
  const [name, arg, part, at] = hash.replace(/^#\/?/, '').split('/')
  switch (name) {
    case 'dota': case 'setup': case 'settings': case 'fortnite': case 'combo': case 'compare': case 'draft': case 'items':
      return { name }
    case 'friends': {
      const ids = (arg ?? '').split(',').map(Number).filter(n => n > 0)
      if (ids.length) return { name, ids }
      break
    }
    case 'match':
      if (+arg > 0) return { name, id: +arg, tab: { highlights: 2, replay: 3 }[part] ?? 0, at: Math.max(0, +at || 0) }
      break
    case 'hero':
      if (+arg > 0) return { name, id: +arg }
  }
  return { name: 'games' }
}

let route = parse(location.hash)
const scrolls = new Map()
const depth = () => history.state?.d ?? 0

function go(path) {
  scrolls.set(depth(), scrollY)
  history.pushState({ d: depth() + 1 }, '', `#${path}`)
  route = parse(location.hash)
  clearEffects()
  render()
  scrollTo(0, 0)
}

function back() {
  if (vm.picking) {
    vm.picking = false
    vm.picked = []
    render()
  } else if (depth() > 0) {
    history.back()
  } else {
    history.replaceState({ d: 0 }, '', location.pathname + location.search)
    route = parse('')
    clearEffects()
    render()
  }
}

vm.nav = {
  open: go,
  /** Shows `path` with only the list of games under it. */
  reset(path) {
    history.replaceState({ d: 0 }, '', location.pathname + location.search)
    go(path)
  },
}

addEventListener('popstate', () => {
  route = parse(location.hash)
  vm.picking = false
  vm.picked = []
  clearEffects()
  render()
  const y = scrolls.get(depth())
  requestAnimationFrame(() => scrollTo(0, y ?? 0))
})

let queued = false

function render() {
  if (queued) return
  queued = true
  requestAnimationFrame(draw)
}

vm.redraw = render
onChange(render)

const root = document.getElementById('app')

function draw() {
  queued = false
  clearHandlers()
  const deep = route.name !== 'games' || vm.picking
  const gear = ['games', 'dota', 'fortnite'].includes(route.name)
  const name = title(route)
  document.title = route.name === 'games' ? tr('My Games Stats') : `${tr(name)} · ${tr('My Games Stats')}`
  document.documentElement.lang = lang
  const html = `<div id="app">
    <header class="bar">
      ${deep ? '<button class="icon back" data-back aria-label="Back">‹</button>' : '<span class="w8"></span>'}
      <h1 class="title">${esc(name)}</h1>
      ${gear ? '<button class="icon" data-gear aria-label="Settings">⚙</button>' : ''}
    </header>
    <main>${screen(route)}</main>
  </div>`
  // In Spanish, the page's text is translated as it's drawn.
  morphdom(root, translated(html), {
    // A field being typed in keeps what's typed, even when its value on the page lags a keystroke behind.
    onBeforeElUpdated(from, to) {
      if (from === document.activeElement && from.tagName === 'INPUT') to.value = from.value
      return !from.isEqualNode(to)
    },
  })
  if (vm.loaded) runEffects()
}

// Dragging a hero onto another team: press on one (data-drag, its ID), move a little, and let go over a team
// (data-drop, the handler that takes it). A copy follows the finger; the team under it lights up. Fingers work too, as
// it's done with pointer events, not the browser's own drag and drop, which phones don't do.
let drag = null
let dragged = false

function endDrag() {
  if (!drag) return
  drag.ghost?.remove()
  drag.el.classList.remove('dragging')
  for (const z of root.querySelectorAll('.drop-on')) z.classList.remove('drop-on')
  drag = null
}

const zoneAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-drop]') ?? null

root.addEventListener('pointerdown', e => {
  const el = e.target.closest('[data-drag]')
  if (!el || e.button > 0) return
  drag = { el, id: +el.dataset.drag, from: el.closest('[data-drop]'), x: e.clientX, y: e.clientY, ghost: null }
})

addEventListener('pointermove', e => {
  if (!drag) return
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return
    drag.ghost = drag.el.cloneNode(true)
    drag.ghost.classList.add('drag-ghost')
    drag.ghost.removeAttribute('data-on')
    document.body.append(drag.ghost)
    drag.el.classList.add('dragging')
  }
  drag.ghost.style.left = `${e.clientX}px`
  drag.ghost.style.top = `${e.clientY}px`
  const zone = zoneAt(e.clientX, e.clientY)
  for (const z of root.querySelectorAll('[data-drop]')) z.classList.toggle('drop-on', z === zone && z !== drag.from)
})

addEventListener('pointerup', e => {
  if (!drag) return
  if (drag.ghost) {
    const zone = zoneAt(e.clientX, e.clientY)
    if (zone && zone !== drag.from) handler(+zone.dataset.drop)?.(drag.id)
    // The tap that ends a drag isn't a tap on the hero.
    dragged = true
    setTimeout(() => { dragged = false }, 0)
    endDrag()
    render()
  } else {
    drag = null
  }
})

addEventListener('pointercancel', endDrag)

root.addEventListener('click', e => {
  if (dragged) return
  if (e.target.closest('[data-back]')) return back()
  if (e.target.closest('[data-gear]')) return go('settings')
  const el = e.target.closest('[data-on]')
  if (!el || el.disabled) return
  handler(+el.dataset.on)?.()
  render()
})

root.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return
  const el = e.target.closest('[role=button][data-on]')
  if (!el) return
  e.preventDefault()
  handler(+el.dataset.on)?.()
  render()
})

root.addEventListener('input', e => {
  const el = e.target.closest('[data-in]')
  if (!el) return
  handler(+el.dataset.in)?.(el.value)
  render()
})

// A page opened straight on a screen goes back to the list of games.
if (history.state?.d == null) history.replaceState({ d: 0 }, '', location.href)
if (route.name === 'games' && vm.me != null && vm.openOnDota) go('dota')

render()
vm.start().catch(e => console.error(e))
