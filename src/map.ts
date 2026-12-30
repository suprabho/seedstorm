import type { Region } from './engine'
import { freeLand, isBuilt, type PlotId, type Save } from './save'
import { BUILDINGS, WONDERS } from './town'

/** The whole world on one phone screen, in map units. Everything here is drawn back to front by y. */
export const MAP = { w: 390, h: 556 }
export type Spot = { x: number; y: number }
/** Two Wonders stand on the way to the regions they open, so the map itself shows what is in the way. */
export const SPOTS: Record<PlotId, Spot> = {
  granary: { x: 195, y: 256 }, aqueduct: { x: 134, y: 334 }, orchard: { x: 256, y: 334 }, lighthouse: { x: 195, y: 416 }, observatory: { x: 126, y: 494 }, weatherTower: { x: 265, y: 494 },
  stepwell: { x: 62, y: 252 }, planetarium: { x: 328, y: 252 }, library: { x: 62, y: 414 }, garden: { x: 323, y: 414 },
}
export const REGION_SPOTS: Record<Region, Spot> = { coast: { x: 195, y: 92 }, stepwell: { x: 64, y: 108 }, night: { x: 326, y: 108 } }
export const REGIONS = Object.keys(REGION_SPOTS) as Region[]
/** The Wonder that opens each region. The coast is open from the start. */
export const OPENED_BY: Record<Region, PlotId | null> = { coast: null, stepwell: 'stepwell', night: 'planetarium' }
export const isOpen = (s: Save, r: Region) => { const by = OPENED_BY[r]; return !by || isBuilt(s, by) }

const PLOTS = [...BUILDINGS, ...WONDERS]
export type Goal = { id: PlotId; state: 'begun' | 'ready' | 'saving'; short: number }
/** What to do next: finish what is begun, else build what the land allows, else save for the cheapest. */
export const nextGoal = (s: Save): Goal | null => {
  const left = PLOTS.filter(p => !isBuilt(s, p.id)), free = freeLand(s), begun = left.find(p => s.claimed.includes(p.id))
  if (begun) return { id: begun.id, state: 'begun', short: 0 }
  const p = left.find(q => q.land <= free) ?? [...left].sort((a, b) => a.land - b.land)[0]
  return p ? { id: p.id, state: p.land <= free ? 'ready' : 'saving', short: Math.max(0, p.land - free) } : null
}

export const TILE = 13 // half the width of one ground tile
export type Ground = Spot & { of: PlotId | Region }
const inside = (x: number, y: number, c: Spot, rx: number, ry: number) => {
  const a = Math.atan2(y - c.y, x - c.x)
  return Math.hypot((x - c.x) / rx, (y - c.y) / ry) < 1 + 0.07 * Math.sin(a * 3 + c.x) + 0.05 * Math.sin(a * 5 + c.y)
}
/** Every ground tile, and the place it belongs to, so land can take on colour as places are finished. */
export const ground = (): Ground[] => {
  const out: Ground[] = [], town = BUILDINGS.map(b => b.id)
  for (let row = 0; row * TILE / 2 < MAP.h + 20; row++) for (let x = row % 2 ? TILE : 0; x <= MAP.w; x += TILE * 2) {
    const y = row * TILE / 2
    const r = REGIONS.find(k => inside(x, y, REGION_SPOTS[k], 50, 30)), w = WONDERS.find(k => inside(x, y, SPOTS[k.id], 44, 25))
    if (r || w) { out.push({ x, y, of: r ?? w!.id }); continue }
    if (town.some(id => inside(x, y, SPOTS[id], 54, 34)) || inside(x, y, { x: 195, y: 376 }, 70, 118) || inside(x, y, { x: 195, y: 476 }, 62, 34)) {
      const of = town.reduce((a, b) => { const d = (id: PlotId) => Math.hypot(x - SPOTS[id].x, (y - SPOTS[id].y) * 1.4); return d(b) < d(a) ? b : a })
      out.push({ x, y, of })
    }
  }
  return out
}
