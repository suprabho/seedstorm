import { expect, it } from 'vitest'
import { empty } from '../src/save'
import { placeOf, stepsTo } from '../src/Trail'
const town = { ...empty(), land: 2000, claimed: ['granary' as const, 'aqueduct' as const], right: { granary: 3, aqueduct: 2 }, raised: { granary: 1 } }
it('counts the steps to a building', () => {
  expect(stepsTo(town, 0)).toEqual({ of: 4, done: 4, now: -1 }) // built
  expect(stepsTo(town, 1)).toEqual({ of: 4, done: 3, now: 3 }) // one question left
  expect(stepsTo(town, 2)).toEqual({ of: 4, done: 0, now: 0 }) // land is free for it
  expect(stepsTo(town, 5)).toEqual({ of: 4, done: 0, now: -1 }) // not enough land yet
  expect(stepsTo(town, 6).of).toBe(7)
})
it('leaves room for every step', () => { for (let i = 1; i < placeOf.length; i++) expect(placeOf[i].top - placeOf[i - 1].top).toBeGreaterThan(160) })
