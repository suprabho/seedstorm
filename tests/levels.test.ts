import { setMath } from '../src/notation'
import { describe, expect, it } from 'vitest'
import { apply, barrierCost, barrierLabel, barrierSum, fmt, gateSum, makePair, rng } from '../src/math'
import { nextMove, stretchOf } from '../src/path'
import { NEED, clean, empty, freeLand, fromBackup, isRising, landBonus, landFrom, levelCost, levelOf, merge, payLevel, toBackup, type Save } from '../src/save'

const town: Save = { ...empty(5), land: 1000, claimed: ['granary'], raised: { granary: 1 }, right: { granary: 3 } }
const answer = (s: Save): Save => ({ ...s, grown: { ...s.grown, granary: (s.grown.granary ?? 0) + 1 } })
describe('levels', () => {
  it('take land and three answers each, up to level 3', () => {
    expect([levelOf(empty(), 'granary'), levelOf(town, 'granary')]).toEqual([0, 1])
    let s = payLevel(town, 'granary')
    expect(freeLand(s)).toBe(700 - levelCost('granary', 2)); expect(isRising(s, 'granary')).toBe(true); expect(payLevel(s, 'granary')).toBe(s)
    for (let i = 0; i < NEED; i++) { expect(levelOf(s, 'granary')).toBe(1); s = answer(s) }
    expect(levelOf(s, 'granary')).toBe(2); expect(isRising(s, 'granary')).toBe(false); expect(landBonus(s)).toBe(10); expect(landFrom(s, 205)).toBe(226)
    s = payLevel(s, 'granary'); expect(freeLand(s)).toBe(1000 - 300 - 150 - 300)
    for (let i = 0; i < NEED; i++) s = answer(s)
    expect(levelOf(s, 'granary')).toBe(3); expect(payLevel({ ...s, land: 1e6 }, 'granary').paid.granary).toBe(3)
  })
  it('need a finished building and enough land', () => {
    expect(payLevel(town, 'aqueduct')).toBe(town); const poor = { ...town, land: 400 }; expect(payLevel(poor, 'granary')).toBe(poor)
  })
  it('survive a backup and a merge, and leave the path alone', () => {
    const s = answer(payLevel(town, 'granary'))
    expect(fromBackup(toBackup(s))).toEqual(s); expect(merge(s, town)).toEqual(s); expect(merge(town, s)).toEqual(s)
    expect(nextMove(s)).toEqual(nextMove(town)); expect(stretchOf(s)).toBe('aqueduct')
  })
  it('take saves from before there were levels, and drop nonsense', () => {
    const { paid: _p, grown: _g, ...old } = town
    expect(clean(old)).toEqual(town)
    expect(clean({ ...town, paid: { granary: 9, aqueduct: 2 }, grown: { granary: 99, aqueduct: 3 } })).toMatchObject({ paid: { granary: 3 }, grown: { granary: 6 } })
    expect(clean({ ...town, grown: { granary: 5 } })).toEqual(town)
  })
})
describe('the new stones and gates', () => {
  it('follow their rules', () => {
    expect(barrierCost({ kind: 'halite', side: 4 }, 100)).toBe(64); expect(barrierSum({ kind: 'halite', side: 4 }, 100)).toBe('100 − 4³ = 36')
    const amber = { kind: 'amber', divisor: 7, times: 5 } as const
    expect([23, 84, -3].map(n => barrierCost(amber, n))).toEqual([10, 0, 20])
    expect(barrierSum(amber, 23)).toBe('23 − 5 × 2 = 13'); expect(barrierSum(amber, 84)).toBe('84 mod 7 = 0: free'); expect(barrierSum(amber, 23.5)).toBe('23.5 − 5 × 2.5 = 11')
  })
  it('add exactly what their labels say', () => {
    const r = rng(8)
    for (const kind of ['sum', 'binary']) for (const n of [8, 20, 75, 400, 3000]) for (let i = 0; i < 40; i++) {
      const g = makePair(r, { gates: [kind, 'times'], stones: [], curves: [] }, 1, n, n).find(q => q.kind === kind)!, by = apply({ type: 'gate', options: [g, g] }, 0, n) - n
      const k = +(setMath(g.label)?.spoken.match(/\d+$/)?.[0] ?? 0); expect(by).toBe(kind === 'sum' ? (k * (k + 1)) / 2 : parseInt(g.label.match(/(\d+)₂$/)![1], 2)); expect(gateSum(g, n)).toContain('=')
    }
  })
})

it('gates that repeat do their sum as often as the label says, and show each go', () => {
  const r = rng(11), kinds = new Set<string>()
  for (const n of [8, 20, 75, 400, 3000]) for (let i = 0; i < 60; i++) {
    const g = makePair(r, { gates: ['again', 'times'], stones: [], curves: [] }, 1, n, n).find(q => q.kind === 'again')!
    const [, grow, k, often] = /^(?:(2n) − |n\/2 \+ )([\d,.]+), (twice|3 times)$/.exec(g.label)!, by = +k.replace(/,/g, ''), goes = often === 'twice' ? 2 : 3
    for (const from of [n, 7, -4, 0]) {
      let want = from; for (let j = 0; j < goes; j++) want = grow ? want * 2 - by : want / 2 + by
      expect(g.f(from)).toBeCloseTo(want); expect(gateSum(g, from).split(' → ')).toHaveLength(goes + 1)
      expect(gateSum(g, from).split(' → ').at(-1)).toBe(fmt(apply({ type: 'gate', options: [g, g] }, 0, from)))
    }
    kinds.add(`${grow} ${goes}`)
  }
  expect(kinds.size).toBe(3)
})

it('puts a minus in front of whatever a stone takes', () => {
  const labels = ([
    { kind: 'basalt', cost: 1060 }, { kind: 'sandstone', percent: 10, hits: 3 }, { kind: 'marble', top: 1, bottom: 5 },
    { kind: 'geode', divisor: 6, cost: 1000 }, { kind: 'obsidian', cost: 60 }, { kind: 'pyrite', side: 7 },
    { kind: 'ice', times: 3, power: 6 }, { kind: 'halite', side: 4 }, { kind: 'amber', divisor: 7, times: 5 },
  ] as const).map(b => barrierLabel(b).filter(Boolean).join(' '))
  expect(labels).toEqual(['− 1,060', '− 10% 3 times', '− 1/5 of n', '÷6 free or − 1,000', 'prime free or − 60', '− 7²', '− 3 log₂ 64', '− 4³', '− (n mod 7) times 5'])
})
