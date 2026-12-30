import { describe, expect, it } from 'vitest'
import { BASE, freshRoad, opening, rng, type Kit, type Road } from '../src/math'
import { BUILDINGS, kitFor } from '../src/town'

const kits: [string, Kit][] = [['nothing built', BASE], ...BUILDINGS.map(b => [b.name, kitFor([b.id], [b.id])] as [string, Kit]), ['everything built', kitFor(BUILDINGS.map(b => b.id), ['weatherTower'])]]
describe.each(kits)('openings with %s', (_name, kit) => {
  it('vary, and never repeat the last road', () => {
    const r = rng(3), seed = () => 1 + Math.floor(r() * 1e6), seen = new Map<string, number>(), firsts = new Set<string>()
    let last: Road | undefined
    for (let i = 0; i < 100; i++) {
      const road = freshRoad(seed, kit, last), now = opening(road)
      if (last) now.forEach((o, k) => expect(o).not.toBe(opening(last!)[k]))
      seen.set(now.join(), (seen.get(now.join()) ?? 0) + 1); firsts.add(road.stages[0].type); last = road
    }
    expect(firsts.size).toBe(3); expect(Math.max(...seen.values())).toBeLessThan(12); expect(seen.size).toBeGreaterThan(40)
  })
})
