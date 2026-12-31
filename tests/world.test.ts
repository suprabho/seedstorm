import { expect, it } from 'vitest'
import { clean, empty, fromBackup, levelCost, merge, toBackup, type PlotId, type Save } from '../src/save'
import { PLOTS } from '../src/town'
import { HOME, REGIONS, biomeOf, earned, edge, isOpen, landNeeded, landOf, nextLand, settle, spare, startingSpots, uncover, villages, waiting, whoIsAt } from '../src/world'

const built = (ids: PlotId[], land = 0): Save => ({ ...empty(5), land, claimed: ids, raised: Object.fromEntries(ids.map(id => [id, 1])) })
const ALL = PLOTS.map(p => p.id)

it('grows with all the land ever cleared, and never shrinks when some is spent', () => {
  expect([0, 499, 500, 1500, 4113].map(earned)).toEqual([0, 0, 1, 2, 3])
  const s = built([], 1600); expect(spare(s)).toBe(2); expect(spare({ ...s, claimed: ['aqueduct'] })).toBe(2)
  expect(nextLand(s)).toMatchObject({ short: 1400 }); expect(earned(1e9)).toBe(48); expect(nextLand(built([], 1e9))).toBeNull()
})
it('uncovers only lands that touch the world, one for each earned', () => {
  let s = built([], 1500)
  expect(edge([HOME]).sort()).toEqual(['-1,0', '0,-1', '0,1', '1,0']); expect(uncover(s, '2,0')).toBe(s)
  s = uncover(uncover(s, '1,0'), '2,0'); expect(s.lands).toEqual([HOME, '1,0', '2,0']); expect(uncover(s, '0,1')).toBe(s)
  while (edge(s.lands).length) s = uncover({ ...s, land: 1e9 }, edge(s.lands)[0])
  expect(s.lands).toHaveLength(49); expect(s.lands.every(biomeOf)).toBe(true)
})
it('always has a lot for everything that can be afforded', () => {
  const costs = PLOTS.map(p => p.land).sort((a, b) => a - b)
  costs.reduce((sum, c, i) => { const t = sum + c; expect(4 * (1 + earned(t))).toBeGreaterThan(i); return t }, 0)
  expect(levelCost('granary', 2)).toBeGreaterThan(0)
})
it('places, moves and swaps', () => {
  let s = built(['granary', 'library', 'orchard'], 600)
  expect(waiting(s)).toEqual(['granary', 'orchard', 'library'])
  s = settle(s, 'granary', { x: 0, y: 0 }, 1); expect(settle(s, 'library', { x: 0, y: 0 }, 2)).toBe(s) // taken, and it has no place to swap
  expect(settle(s, 'library', { x: 2, y: 0 }, 2)).toBe(s); expect(settle(s, 'pyramid', { x: 1, y: 0 }, 2)).toBe(s) // covered land; not built
  s = settle(uncover(s, '1,0'), 'library', { x: 2, y: 0 }, 2); expect(villages(s.at)).toEqual([])
  s = settle(s, 'granary', { x: 1, y: 0 }, 3); expect(villages(s.at)).toEqual([['granary', 'library']]) // across two lands
  s = settle(s, 'granary', { x: 2, y: 0 }, 4); expect([whoIsAt(s.at, { x: 2, y: 0 }), whoIsAt(s.at, { x: 1, y: 0 })]).toEqual(['granary', 'library'])
  expect(waiting(s)).toEqual(['orchard']); expect(fromBackup(toBackup(s))).toEqual(s)
})
it('gives an older town a place for everything it has', () => {
  for (let n = 0; n <= ALL.length; n++) {
    const { lands: _l, at: _a, ...old } = built(ALL.slice(0, n), 5000), s = clean(old)!
    expect(waiting(s)).toEqual([]); expect(new Set(Object.values(s.at).map(p => `${p.x},${p.y}`)).size).toBe(n)
    if (n > 1) expect(villages(s.at)).toHaveLength(1)
    expect(s).toMatchObject(startingSpots(ALL.slice(0, n)))
  }
})
it('joins two copies: the latest move wins, and no two share a lot', () => {
  const a = settle(built(['granary', 'library'], 600), 'granary', { x: 0, y: 0 }, 1), b = settle(a, 'granary', { x: 1, y: 1 }, 9), c = settle(a, 'library', { x: 1, y: 1 }, 5)
  expect(merge(a, b).at.granary).toMatchObject({ x: 1, y: 1 }); expect(merge(b, a).at).toEqual(merge(a, b).at)
  const m = merge(b, c); expect(m.at).toEqual({ granary: { x: 1, y: 1, t: 9 } }); expect(waiting(m)).toEqual(['library']); expect(merge(c, b).at).toEqual(m.at)
})
it('drops places that make no sense', () => {
  const s = clean({ ...built(['granary', 'library'], 600), lands: ['3,3', '1,0', 'x', 7], at: { granary: { x: 6, y: 6, t: 1 }, library: { x: 2, y: 1, t: 1 }, pyramid: { x: 0, y: 0, t: 1 }, nope: 1 } })!
  expect(s.lands).toEqual([HOME, '1,0']); expect(s.at).toEqual({ library: { x: 2, y: 1, t: 1 } }); expect(landOf({ x: -1, y: 0 })).toBe('-1,0'); expect(landNeeded(3)).toBe(3000)
})
it('opens a region only when its Wonder is finished', () => expect(REGIONS.filter(r => isOpen(built(['stepwell']), r))).toEqual(['coast', 'stepwell']))
