// The replay's map: a drawing of Dota's map in the style of the game's minimap (each side's ground, forest, the river,
// dirt lanes and raised bases), made once as a picture for the replay's map to draw its icons on. Positions are on
// OpenDota's map grid (64 to 192 across, y up), as the replay's icons are.

/** OpenDota's map grid on the picture, 300 across. */
const px = x => ((x - 64) * 300) / 128
const py = y => ((192 - y) * 300) / 128

/** The lanes, as laning heroes' spots place them: top and left, bottom and right (top turned half a circle), mid. */
export const LANES = [
  [[82, 86], [80, 162], [86, 167], [170, 170]],
  [[174, 170], [176, 94], [170, 89], [86, 86]],
  [[86, 86], [170, 170]],
]

/** The river, from the top-left of the map to the bottom-right, through the middle. */
const RIVER = [[62, 168], [76, 160], [92, 152], [108, 140], [120, 132], [128, 128], [136, 124], [148, 116], [164, 104], [180, 96], [194, 88]]

/** The bases, raised ground around each Ancient: centre and radius. */
const BASES = { Radiant: [[82, 82], 21], Dire: [[174, 174], 21] }

const path = pts => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join('')

/** How far a point is from a line of points, in grid cells. */
function distance([x, y], line) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]
    const [bx, by] = line[i]
    const dx = bx - ax
    const dy = by - ay
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x - (ax + k * dx), y - (ay + k * dy)))
  }
  return best
}

/** Which side of the river a point is on. */
const radiantSide = ([x, y]) => y - (128 - (x - 128) * 0.62) < 0

/** The same trees every time: a small seeded random. */
function random(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Clearings in the forest, where the jungle camps are roughly: centre and radius, Radiant's; Dire's are turned. */
const CLEARINGS = [[[108, 100], 6], [[120, 92], 5], [[136, 96], 6], [[96, 118], 5], [[146, 84], 5], [[100, 134], 5], [[150, 104], 4]]

let made = null

/** The map as an SVG picture's link, ready for an <image href>: made the first time, then kept. */
export function mapPicture() {
  if (made) return made
  const rnd = random(7)
  const clearings = CLEARINGS.flatMap(([[x, y], r]) => [[[x, y], r], [[256 - x, 256 - y], r]])
  // Trees: every few cells, nudged a little, wherever there's no lane, river, base or clearing.
  const trees = { Radiant: [], Dire: [] }
  for (let x = 64; x <= 192; x += 3.2) {
    for (let y = 64; y <= 192; y += 3.2) {
      const p = [x + (rnd() - 0.5) * 2.6, y + (rnd() - 0.5) * 2.6]
      if (LANES.some(l => distance(p, l) < 5.5)) continue
      if (distance(p, RIVER) < 7.5) continue
      if (Object.values(BASES).some(([[bx, by], r]) => Math.hypot(p[0] - bx, p[1] - by) < r + 4)) continue
      if (clearings.some(([[cx, cy], r]) => Math.hypot(p[0] - cx, p[1] - cy) < r)) continue
      if (rnd() < 0.18) continue
      trees[radiantSide(p) ? 'Radiant' : 'Dire'].push([p, 1.7 + rnd() * 1.6])
    }
  }
  const treeDots = (list, fill) => list.map(([[x, y], r]) => `<circle cx="${px(x).toFixed(1)}" cy="${py(y).toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}"/>`).join('')
  const base = (side, ground, edge) => {
    const [[x, y], r] = BASES[side]
    const s = (r * 300) / 128
    return `<circle cx="${px(x)}" cy="${py(y)}" r="${s}" fill="${ground}" stroke="${edge}" stroke-width="2"/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
    `<defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#3b5a34"/><stop offset="0.47" stop-color="#4a5f35"/><stop offset="0.53" stop-color="#4b4036"/><stop offset="1" stop-color="#3b2c2c"/></linearGradient>` +
    `<radialGradient id="v" cx="0.5" cy="0.5" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient></defs>` +
    `<rect width="300" height="300" rx="12" fill="url(#g)"/>` +
    // The river: dark water with a lighter middle.
    `<path d="${path(RIVER)}" fill="none" stroke="#1f3f5c" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${path(RIVER)}" fill="none" stroke="#2f6a91" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>` +
    treeDots(trees.Radiant, '#1f3a1f') + treeDots(trees.Dire, '#2a1f22') +
    // The lanes: dirt paths.
    LANES.map(l => `<path d="${path(l)}" fill="none" stroke="#8c7653" stroke-opacity="0.7" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
    LANES.map(l => `<path d="${path(l)}" fill="none" stroke="#b29a6e" stroke-opacity="0.35" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('') +
    base('Radiant', '#557a4a', '#2c4428') + base('Dire', '#6b4a44', '#3c2826') +
    `<circle cx="${px(68)}" cy="${py(68)}" r="7" fill="#7ad0c0" fill-opacity="0.55"/><circle cx="${px(188)}" cy="${py(188)}" r="7" fill="#f08a8a" fill-opacity="0.5"/>` +
    `<rect width="300" height="300" rx="12" fill="url(#v)"/></svg>`
  // A short blob: link, so the replay drawn four times a second doesn't carry the whole picture each time.
  made = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  return made
}
