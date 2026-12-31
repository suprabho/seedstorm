import { expect, it } from 'vitest'
import { clean, empty, freeLand, fromBackup, merge, toBackup, type Save } from '../src/save'
const a: Save = { ...empty(), land: 1500, runs: 3, claimed: ['granary'], right: { granary: 3 }, raised: { granary: 1 }, facts: { library: [0, 2] } }
const b: Save = { ...empty(), land: 900, runs: 4, claimed: ['library'], facts: { library: [1, 2] }, right: { granary: 1 } }
it('joins two copies without losing anything', () => {
  const m = merge(a, b)
  expect(m).toMatchObject({ land: 1500, runs: 4, claimed: ['granary', 'library'], right: { granary: 3 }, raised: { granary: 1 }, facts: { library: [0, 1, 2] } })
  expect(merge(m, a)).toEqual(m); expect(freeLand(m)).toBe(600)
})
it('lets a fresh start win over an older town', () => expect(merge(a, empty(5))).toEqual(empty(5)))
it('restores backups and refuses anything else', () => {
  expect(fromBackup(toBackup(a))).toEqual(a)
  for (const bad of ['', 'hello', btoa('{}'), btoa('null')]) expect(fromBackup(bad)).toBeNull()
  expect(clean({ v: 1, land: 'x', claimed: ['granary', 'nope'], facts: { library: [0, 99, 'a'] } })).toMatchObject({ land: 0, claimed: ['granary'], facts: { library: [0] } })
})
it('keeps full levels won, and takes saves from before they were kept', () => {
  const { felled: _, ...old } = a
  expect(clean(old)).toEqual(a)
  expect(clean({ ...a, felled: ['granary', 'nope', 'granary'] })!.felled).toEqual(['granary'])
  expect(merge({ ...a, felled: ['granary'] }, { ...b, felled: ['aqueduct'] }).felled).toEqual(['granary', 'aqueduct'])
})
it('keeps what was asked lately, and which copy is ahead', () => {
  const s = (...k: string[]): Save => ({ ...a, seen: { library: k } })
  expect(merge(s('1', '2'), s('1', '2', '3')).seen.library).toEqual(['1', '2', '3']); expect(merge(s('2', '3', '1'), s('1', '2', '3')).seen.library).toEqual(['2', '3', '1'])
  const { seen: _, ...old } = a
  expect(clean(old)).toEqual(a); expect(clean({ ...a, seen: { library: ['3', 4, '<b>'], granary: ['1:ab9'], nope: ['1'] } })!.seen).toEqual({ library: ['3'], granary: ['1:ab9'] })
  expect(clean({ ...a, facts: { library: [14, 400] } })!.facts.library).toEqual([14])
})
