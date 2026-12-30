import { expect, it } from 'vitest'
import type { Snapshot } from '../src/engine'
import { packRun, unpackRun } from '../src/leave'
import { makeRoad } from '../src/math'
import { makePractice } from '../src/practice'
import { kitFor } from '../src/town'
const at: Snapshot = { trip: { region: 'coast' }, aiming: false, si: 2, u: 10, v: 1400, n: 42, steps: [], smashed: 9, from: 0, curve: { kind: 'line', a: 0, b: 0, c: 0 }, undone: false, gone: [1, 2], green: [5] }
it('rebuilds the same road for a run that was cut short', () => {
  for (const [seed, kit] of [[7, kitFor([])], [321, kitFor(['granary', 'lighthouse'], ['lighthouse'])]] as const) {
    const road = makeRoad(seed, kit), back = unpackRun(packRun(road, at))!
    expect(back.at).toEqual(at); expect(JSON.stringify(back.road)).toBe(JSON.stringify(road))
    const s = back.road.stages.find(q => q.type === 'gate')!; if (s.type === 'gate') expect(typeof s.options[0].f(3)).toBe('number')
  }
})
it('drops a run whose road can no longer be rebuilt, and anything unreadable', () => {
  const text = packRun(makeRoad(7), at)
  for (const bad of [null, '', 'x', '{}', text.replace('"seed":7', '"seed":8')]) expect(unpackRun(bad)).toBeNull()
})
it('rebuilds a practice step that was cut short', () => {
  const road = makePractice('climb', 12), back = unpackRun(packRun(road, at))!
  expect(back.road.practice).toBe('climb'); expect(JSON.stringify(back.road)).toBe(JSON.stringify(road))
})
