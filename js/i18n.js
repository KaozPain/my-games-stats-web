// The page in English or Spanish. Text is written in English; in Spanish, each piece of text on the page is looked up
// as it's drawn: first whole, then against templates with the numbers and names in it left out ("{n} games"), then,
// for a line of parts joined by " · ", part by part. Text that's built from several pieces (the analysis of a game)
// is put together with t() instead. Roles, heroes and items keep their English names.

import { ES, ES_T } from './es.js'

const KEY = 'mgs:lang'

function initial() {
  try {
    const kept = localStorage.getItem(KEY)
    if (kept === 'en' || kept === 'es') return kept
  } catch {}
  return (navigator.language ?? '').toLowerCase().startsWith('es') ? 'es' : 'en'
}

/** The page's language: 'en' or 'es'; the browser's at first, then what's chosen in Settings. */
export let lang = initial()

export function setLang(l) {
  lang = l
  try { localStorage.setItem(KEY, l) } catch {}
  cache.clear()
}

/**
 * `en` in the page's language, with `{0}`, `{1}`… (or `{n}`) filled in from `args`. `you` picks the Spanish for a
 * sentence about you, where its verbs change ("you:" before the English in the dictionary), when there is one.
 */
export function t(en, args = [], { you = false } = {}) {
  const text = lang === 'es' ? (you && ES_T[`you:${en}`]) || ES_T[en] || ES[en] || en : en
  let i = 0
  return text.replace(/\{(\w+)\}/g, (_, k) => {
    const v = /^\d+$/.test(k) ? args[+k] : k === 'n' ? args[i++] : args[k]
    return v == null ? '' : String(v)
  })
}

// ----- translating the page as it's drawn -----

/**
 * The dictionary's templates as patterns, most literal text first, so "{0} killed Roshan" wins over "{0} killed {1}".
 * {n} stands for a number (12, 4.5k, 1,234, -3); {0}, {1}… for anything.
 */
const patterns = Object.entries(ES)
  .filter(([k]) => /\{\w+\}/.test(k) && !k.startsWith('you:'))
  .map(([k, v]) => {
    const names = []
    const source = k.split(/(\{\w+\})/).map(part => {
      const m = part.match(/^\{(\w+)\}$/)
      if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      names.push(m[1])
      return m[1] === 'n' ? '([-+]?[\\d.,]+[kM%]?)' : '(.+?)'
    }).join('')
    return { re: new RegExp(`^${source}$`), names, to: v, literal: k.replace(/\{\w+\}/g, '').length, dotted: k.includes(' · ') }
  })
  .sort((a, b) => b.literal - a.literal)

const cache = new Map()

/** A piece of text from the page in Spanish, as far as the dictionary knows it; unchanged when it doesn't. */
export function tr(text, depth = 0) {
  if (lang !== 'es' || !/[A-Za-z]/.test(text)) return text
  const lead = text.match(/^\s*/)[0]
  const tail = text.match(/\s*$/)[0]
  const core = text.trim()
  if (cache.has(core)) return lead + cache.get(core) + tail
  let out = ES[core]
  if (out == null) {
    // A line of parts joined by " · " is matched whole only by templates that have the " · " too, else part by part.
    const joined = core.includes(' · ')
    for (const p of patterns) {
      if (joined && !p.dotted) continue
      const m = core.match(p.re)
      if (!m) continue
      let n = 0
      out = p.to.replace(/\{(\w+)\}/g, (_, k) => {
        const i = k === 'n' ? p.names.findIndex((x, j) => x === 'n' && j >= n) : p.names.indexOf(k)
        if (k === 'n') n = i + 1
        const v = m[i + 1] ?? ''
        // What fills a template may be text to translate itself: "3d ago" in "last played 3d ago".
        return depth < 3 ? tr(v, depth + 1) : v
      })
      break
    }
  }
  if (out == null && core.includes(' · ')) out = core.split(' · ').map(x => tr(x, depth + 1)).join(' · ')
  out ??= core
  if (cache.size > 5000) cache.clear()
  cache.set(core, out)
  return lead + out + tail
}

const ATTRS = ['placeholder', 'aria-label']

/** The page's HTML as elements, its text in the page's language. */
export function translated(html) {
  const tpl = document.createElement('template')
  tpl.innerHTML = html
  if (lang === 'es') {
    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const p = n.parentNode
      if (p && (p.nodeName === 'STYLE' || p.nodeName === 'SCRIPT')) continue
      n.nodeValue = tr(n.nodeValue)
    }
    for (const el of tpl.content.querySelectorAll(ATTRS.map(a => `[${a}]`).join(','))) {
      for (const a of ATTRS) if (el.hasAttribute(a)) el.setAttribute(a, tr(el.getAttribute(a)))
    }
  }
  return tpl.content.firstElementChild
}
