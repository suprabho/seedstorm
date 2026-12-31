import { expect, it } from 'vitest'
import { PLOTS, aimOf, nextMove, stepsTo, stretchOf } from '../src/path'
import { PRACTICE } from '../src/practice'
import { clean, empty, type PlotId, type Save } from '../src/save'
import { placeOf } from '../src/Trail'
const ids = (p: PlotId) => PRACTICE[p].map(q => q.id), coast = ids('granary')
/** One letter for each stone: x done, > next, o can be played, . later. */
const look = (s: Save, id: PlotId) => stepsTo(s, id).map(q => ({ done: 'x', now: '>', open: 'o', later: '.' })[q.state]).join('')
const town = (s: Save) => PLOTS.map(p => look(s, p.id)).join('')
const build = (s: Save, id: PlotId): Save => ({ ...s, claimed: [...s.claimed, id], raised: { ...s.raised, [id]: s.runs } })
const backup: Save = { ...empty(5), land: 4113, practised: coast } // the town that was restored on 30 December

it('has exactly five stones on every stretch', () => {
  for (const p of PLOTS) expect(stepsTo(empty(), p.id)).toHaveLength(5)
  expect(look(empty(), 'granary')).toBe('>oooo'); expect(look(empty(), 'aqueduct')).toBe('.....')
})
it('goes practice by practice, then the full level, then the building, all the way', () => {
  let s: Save = { ...empty(), land: 1e5 }
  for (const [i, p] of PLOTS.entries()) {
    expect(stretchOf(s)).toBe(p.id)
    for (const [k, id] of ids(p.id).entries()) {
      expect(nextMove(s)).toMatchObject({ kind: 'practise', step: { id }, n: k + 1 })
      expect(town(s)).toMatch(/^x*>o*\.*$/)
      expect(town(s).indexOf('>')).toBe(i * 5 + k)
      s = { ...s, practised: [...s.practised, id] }
    }
    expect(nextMove(s)).toEqual({ kind: 'level' })
    s = { ...s, runs: s.runs + 1, felled: [...s.felled, p.id] }
    expect(nextMove(s)).toMatchObject({ kind: 'build', id: p.id })
    s = build(s, p.id)
  }
  expect(aimOf(s)).toBeUndefined(); expect(nextMove(s)).toEqual({ kind: 'level' }); expect(town(s)).toMatch(/^x+$/)
})
it('asks for another full level while there is too little land', () => {
  const s: Save = { ...empty(), land: 100, practised: coast, felled: ['granary'] }
  expect(nextMove(s)).toEqual({ kind: 'level' }); expect(aimOf(s)).toMatchObject({ short: 200, ready: false })
})
it('works from the restored backup', () => {
  const { felled: _, ...old } = backup, s = clean(old)!
  expect(look(s, 'granary')).toBe('xxxxx'); expect(look(s, 'aqueduct')).toBe('.....')
  expect(aimOf(s)).toMatchObject({ id: 'granary', ready: true }); expect(nextMove(s)).toEqual({ kind: 'level' })
  // There is land for four buildings, but each still has its own practice first.
  const t = build(s, 'granary')
  expect(aimOf(t)).toMatchObject({ id: 'aqueduct', ready: false })
  expect(nextMove(t)).toMatchObject({ kind: 'practise', step: { id: ids('aqueduct')[0] } })
})
it('ticks stones behind the path, never ahead of it', () => {
  const s = build(backup, 'orchard') // built early
  expect(stretchOf(s)).toBe('granary'); expect(look(s, 'orchard')).toBe('.....')
  expect(look({ ...build(s, 'granary'), practised: [] }, 'granary')).toBe('xxxxx')
  expect(look({ ...empty(), practised: [coast[0], coast[2]] }, 'granary')).toBe('x>xoo')
})
it('finishes a building already begun before anything else', () => {
  expect(nextMove({ ...backup, claimed: ['granary'], right: { granary: 1 } })).toMatchObject({ kind: 'build', id: 'granary', begun: true })
})
it('leaves room for every step', () => { for (let i = 1; i < placeOf.length; i++) expect(placeOf[i].top - placeOf[i - 1].top).toBeGreaterThan(160) })
