import type { Thing } from './kit/iso-kit.js'
import { BUILDINGS as SHAPES, WONDERS as WONDER_SHAPES } from './kit/iso-kit.js'
import { BASE, type Kit } from './math'

export type BuildingId = 'granary' | 'aqueduct' | 'orchard' | 'lighthouse' | 'observatory' | 'weatherTower'
export type WonderId = 'library' | 'garden' | 'stepwell' | 'planetarium'
export type Building = { id: BuildingId; name: string; idea: string; land: number; gains: string; adds: Partial<Kit> }
export type Wonder = { id: WonderId; name: string; idea: string; land: number; gains: string }

export const BUILDINGS: Building[] = [
  { id: 'granary', name: 'Granary', idea: 'Fractions and percentages', land: 300, gains: 'Percentage gates, half gates and sandstone', adds: { gates: ['percent', 'half'], stones: ['sandstone'] } },
  { id: 'aqueduct', name: 'Aqueduct', idea: 'Lines and quadratics', land: 700, gains: 'n² gates, √n gates and pyrite', adds: { gates: ['square', 'root', 'from'], stones: ['pyrite'] } },
  { id: 'orchard', name: 'Orchard', idea: 'Growth, powers and logs', land: 1000, gains: 'Power gates, log gates and ice', adds: { gates: ['power', 'log'], stones: ['ice'] } },
  { id: 'lighthouse', name: 'Lighthouse', idea: 'Angles and waves', land: 1400, gains: 'Sine curves', adds: { curves: ['sine'] } },
  { id: 'observatory', name: 'Observatory', idea: 'Calculus', land: 1800, gains: 'Derivative and integral gates', adds: { gates: ['slope', 'integral'] } },
  { id: 'weatherTower', name: 'Weather tower', idea: 'Chance, counting and vectors', land: 2200, gains: 'Combination gates and obsidian', adds: { gates: ['choose'], stones: ['obsidian'] } },
]
export const WONDERS: Wonder[] = [
  { id: 'library', name: 'Great Library', idea: 'History', land: 600, gains: 'Al-Khwarizmi joins you and can undo one gate each run' },
  { id: 'garden', name: 'Botanical Garden', idea: 'Science', land: 600, gains: 'Stones burst into blossom and plants spread further' },
  { id: 'stepwell', name: 'Stepwell', idea: 'Culture', land: 600, gains: 'A new region: the sandstone road at dusk' },
  { id: 'planetarium', name: 'Planetarium', idea: 'Astronomy', land: 600, gains: 'A new region: the night road' },
]
export const shapeOf = (id: BuildingId | WonderId): Thing => ({ ...SHAPES, ...WONDER_SHAPES })[id]()

/** Everything the road may use once these buildings stand. `recent` ones are favoured. */
export const kitFor = (built: BuildingId[], recent: BuildingId[] = []): Kit => {
  const on = BUILDINGS.filter(b => built.includes(b.id)), news = BUILDINGS.filter(b => recent.includes(b.id))
  const all = (bs: Building[]) => bs.flatMap(b => [...(b.adds.gates ?? []), ...(b.adds.stones ?? []), ...(b.adds.curves ?? [])])
  return {
    gates: [...BASE.gates, ...on.flatMap(b => b.adds.gates ?? [])], stones: [...BASE.stones, ...on.flatMap(b => b.adds.stones ?? [])],
    curves: [...BASE.curves, ...on.flatMap(b => b.adds.curves ?? [])], fresh: all(news),
  }
}
