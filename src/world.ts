import type { Region } from './engine'
import { isBuilt, type PlotId, type Save } from './save'
import { PLOTS } from './town'

/**
 * The map: square lands that join up as they are uncovered, each with four lots. A building stands on whichever lot the player picks.
 * Lands are earned by all the land ever cleared, never by what is left to spend, so building something can't shrink the world.
 */
export type Cell = { x: number; y: number }
export type Biome = 'meadow' | 'beach' | 'blossom' | 'snow' | 'dusk' | 'night'
export const REACH = 3, HOME = '0,0' // lands run from -REACH to REACH both ways, around the home land
const MOST = (2 * REACH + 1) ** 2 - 1
export const keyOf = (c: Cell) => `${c.x},${c.y}`
export const cellOf = (key: string): Cell => { const [x, y] = key.split(',').map(Number); return { x, y } }
export const landOf = (lot: Cell) => keyOf({ x: Math.floor(lot.x / 2), y: Math.floor(lot.y / 2) })
export const lotsOf = (land: string): Cell[] => { const { x, y } = cellOf(land); return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => ({ x: x * 2 + a, y: y * 2 + b })) }
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]
export const beside = (c: Cell): Cell[] => SIDES.map(([a, b]) => ({ x: c.x + a, y: c.y + b }))

/** Land cleared in all before the nth new land can be uncovered: 500, 1,500, 3,000, 5,000 and so on. */
export const landNeeded = (n: number) => 250 * n * (n + 1)
export const earned = (cleared: number) => { let n = 0; while (n < MOST && landNeeded(n + 1) <= cleared) n++; return n }
/** How many lands are waiting to be uncovered. */
export const spare = (s: Save) => Math.max(0, earned(s.land) - (s.lands.length - 1))
/** What the next land takes, and how far along that is. Nothing once the whole map is won. */
export const nextLand = (s: Save) => {
  const n = earned(s.land)
  return n >= MOST ? null : { short: landNeeded(n + 1) - s.land, part: (s.land - landNeeded(n)) / (landNeeded(n + 1) - landNeeded(n)) }
}
/** Every land has its own ground, so choosing where to grow also chooses what you get. */
const GROUND: Record<string, Biome> = { [HOME]: 'meadow', '1,0': 'beach', '0,1': 'blossom', '-1,0': 'dusk', '0,-1': 'snow', '1,1': 'meadow', '-1,-1': 'night', '1,-1': 'meadow', '-1,1': 'beach' }
const KINDS: Biome[] = ['meadow', 'night', 'beach', 'snow', 'meadow', 'blossom', 'dusk']
export const biomeOf = (land: string): Biome => { const { x, y } = cellOf(land); return GROUND[land] ?? KINDS[(((x * 3 + y * 5) % 7) + 7) % 7] }
const inReach = (c: Cell) => Math.abs(c.x) <= REACH && Math.abs(c.y) <= REACH
/** The covered lands that touch the world, where it can grow next. */
export const edge = (lands: string[]) => [...new Set(lands.flatMap(l => beside(cellOf(l)).filter(inReach).map(keyOf)))].filter(l => !lands.includes(l))
export const uncover = (s: Save, land: string): Save => (spare(s) > 0 && edge(s.lands).includes(land) ? { ...s, lands: [...s.lands, land] } : s)

export type Spot = Cell & { t: number } // t: when it was put there, so the latest move wins when two copies are joined
export type Spots = Partial<Record<PlotId, Spot>>
export const whoIsAt = (at: Spots, lot: Cell) => (Object.keys(at) as PlotId[]).find(id => at[id]!.x === lot.x && at[id]!.y === lot.y)
/** Finished buildings that still need a place. */
export const waiting = (s: Save) => PLOTS.filter(p => isBuilt(s, p.id) && !s.at[p.id]).map(p => p.id)
/** Puts a finished building on a lot. If another stands there, the two change places, or nothing happens if this one has no place to give. */
export const settle = (s: Save, id: PlotId, lot: Cell, t = Date.now()): Save => {
  const there = whoIsAt(s.at, lot), from = s.at[id]
  if (!isBuilt(s, id) || !s.lands.includes(landOf(lot)) || there === id || (there && !from)) return s
  return { ...s, at: { ...s.at, [id]: { ...lot, t }, ...(there && from ? { [there]: { x: from.x, y: from.y, t } } : {}) } }
}

/** Keeps only spots that can stand: on uncovered land, finished, and one to a lot, where the latest to arrive stays. */
export const tidySpots = (at: Spots, lands: string[], built: (id: PlotId) => boolean): Spots => {
  const out: Spots = {}
  for (const { id } of PLOTS) {
    const p = at[id]
    if (!p || !built(id) || !lands.includes(landOf(p))) continue
    const there = whoIsAt(out, p)
    if (there && out[there]!.t >= p.t) continue
    if (there) delete out[there]
    out[id] = p
  }
  return out
}
/** Keeps lands that join up with the home land. */
export const joinedUp = (lands: string[]) => {
  const out = [HOME]
  for (let grew = true; grew;) { grew = false; for (const l of lands) if (!out.includes(l) && edge(out).includes(l)) { out.push(l); grew = true } }
  return out.length === lands.length && lands[0] === HOME ? lands : out
}
/** Where a town from before the map could be arranged begins: its buildings side by side, on just enough land to hold them. */
export const startingSpots = (built: PlotId[]): { lands: string[]; at: Spots } => {
  const lands = [HOME, '1,0', '0,1', '1,1'].slice(0, Math.max(1, Math.ceil(built.length / 4))), lots = lands.flatMap(lotsOf)
  return { lands, at: Object.fromEntries(PLOTS.filter(p => built.includes(p.id)).map((p, i) => [p.id, { ...lots[i], t: 0 }])) }
}

/** Buildings on neighbouring lots join up. Each group of two or more is a village, and only villages come to life. */
export const villages = (at: Spots): PlotId[][] => {
  const left = new Set(Object.keys(at) as PlotId[]), out: PlotId[][] = []
  for (const first of left) {
    const group: PlotId[] = [first]; left.delete(first)
    for (const id of group) for (const n of beside(at[id]!)) { const o = whoIsAt(at, n); if (o && left.delete(o)) group.push(o) }
    if (group.length > 1) out.push(group)
  }
  return out
}

export const REGIONS: Region[] = ['coast', 'stepwell', 'night']
/** The Wonder that opens each region. The coast is open from the start. */
export const OPENED_BY: Record<Region, PlotId | null> = { coast: null, stepwell: 'stepwell', night: 'planetarium' }
export const isOpen = (s: Save, r: Region) => { const by = OPENED_BY[r]; return !by || isBuilt(s, by) }
