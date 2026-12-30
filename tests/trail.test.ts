import { expect, it } from 'vitest'
import { PRACTICE } from '../src/practice'
import { empty, type Save } from '../src/save'
import { aimOf, placeOf, stepsTo } from '../src/Trail'
const all = PRACTICE.coast.map(p => p.id)
/** One letter for each step: x done, > next, . later. */
const look = (s: Save, i: number, region?: 'coast' | 'stepwell') => stepsTo(s, i, region).map(q => (q.done ? 'x' : q.now ? '>' : '.')).join('')
const nexts = (s: Save) => placeOf.flatMap((_, i) => stepsTo(s, i)).filter(q => q.now).length
it('starts at the first practice step', () => { expect(look(empty(), 0)).toBe('>........'); expect(look(empty(), 1)).toBe('....'); expect(nexts(empty())).toBe(1) })
it('ticks practice steps in any order', () => expect(look({ ...empty(), practised: [all[0], all[2]] }, 0)).toBe('x>x......'))
it('waits for practice before it ticks the land', () => {
  const s = { ...empty(), land: 332, practised: ['grow'] }
  expect(look(s, 0)).toBe('x>.......')
  expect(aimOf(s)).toMatchObject({ id: 'granary', ready: false })
})
it('ticks practice and then land before anything is built', () => {
  const s = { ...empty(), land: 3781, practised: all }
  expect(look(s, 0)).toBe('xxxxxx>..')
  expect(aimOf(s)).toMatchObject({ id: 'granary', ready: true })
  expect(look(s, 1)).toBe('....') // the path hasn't got there yet
  expect(look({ ...s, land: 100 }, 0)).toBe('xxxxx>...')
  expect(nexts(s)).toBe(1)
})
it('never ticks a step past an unfinished one when things are done in order', () => {
  const walk = (s: Save) => expect(placeOf.map((_, i) => look(s, i)).join('')).toMatch(/^x*>?\.*$/)
  for (const land of [0, 332, 9000]) for (let n = 0; n <= 5; n++) walk({ ...empty(), land, practised: all.slice(0, n) })
  for (let q = 0; q < 3; q++) walk({ ...empty(), land: 9000, practised: all, claimed: ['granary', 'aqueduct'], right: { granary: 3, aqueduct: q }, raised: { granary: 1 } })
  walk({ ...empty(), land: 9000, practised: all, claimed: ['granary'], right: { granary: 3 }, raised: { granary: 1 } })
})
it('follows the questions answered', () => {
  const s: Save = { ...empty(), land: 2000, practised: all, claimed: ['granary', 'aqueduct'], right: { granary: 3, aqueduct: 2 }, raised: { granary: 1 } }
  expect(look(s, 0)).toBe('xxxxxxxxx')
  expect(look(s, 1)).toBe('xxx>')
  expect(look(s, 2)).toBe('....')
  expect(stepsTo(s, 6).length).toBe(7)
  expect(look({ ...s, practised: [] }, 0)).toBe('>....xxxx') // a building never ticks practice that was skipped
  expect(look({ ...s, practised: [] }, 1, 'stepwell')).toBe('xxx>')
})
it('leaves room for every step', () => { for (let i = 1; i < placeOf.length; i++) expect(placeOf[i].top - placeOf[i - 1].top).toBeGreaterThan(160) })
