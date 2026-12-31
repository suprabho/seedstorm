import { describe, expect, it } from 'vitest'
import { apply, greedy } from '../src/math'
import { PRACTICE, endings, judge, makePractice, nextStep } from '../src/practice'
import type { PlotId } from '../src/save'
import { clean, empty, merge } from '../src/save'
import { PLOTS } from '../src/path'

const stretches = Object.keys(PRACTICE) as PlotId[], steps = stretches.flatMap(r => PRACTICE[r])
it('gives the way to every building five steps, each with its own id', () => {
  expect(stretches).toEqual(PLOTS.map(p => p.id))
  for (const r of stretches) expect(PRACTICE[r]).toHaveLength(5)
  expect(new Set(steps.map(p => p.id)).size).toBe(steps.length)
})
describe.each(steps.map(p => [p.id, p] as const))('%s', (id, p) => {
  const roads = Array.from({ length: 80 }, (_, i) => makePractice(id, i + 1))
  it('can be passed with care, and rarely by guessing', () => {
    let lucky = 0
    for (const r of roads) {
      expect(r.stages).toHaveLength(p.parts.length); expect(Number.isInteger(r.monolith) && r.monolith > 0).toBe(true)
      const good = endings(r.start, r.stages, 0.7), ok = good.filter(n => n >= r.monolith).length / good.length
      expect(ok).toBeGreaterThan(0); lucky += ok
      if (r.stages.some(s => s.type === 'curve')) expect(Math.max(...endings(r.start, r.stages, 0.4))).toBeLessThan(r.monolith)
      if (p.ahead) expect(greedy(r, 1)).toBeLessThan(r.monolith)
      for (const s of r.best) expect(Math.abs(s.after)).toBeLessThan(5000)
      // Two options that read the same would be no choice at all.
      for (const s of r.stages) if (s.type === 'gate') expect(s.options[0].label).not.toBe(s.options[1].label)
    }
    if (!roads[0].stages.every(s => s.type === 'curve')) expect(lucky / roads.length).toBeLessThan(0.51)
  })
  it('varies', () => expect(new Set(roads.map(r => JSON.stringify([r.start, r.monolith, r.best]))).size).toBeGreaterThan(40))
})
it('marks the choices that lead to the best end, and only those', () => {
  for (const p of steps) for (let i = 1; i <= 30; i++) {
    const road = makePractice(p.id, i)
    let n = road.start
    road.stages.forEach((s, at) => {
      if (s.type !== 'curve') {
        const all = s.options.map((_, c) => judge(road, at, n, c)), c = all.findIndex(v => v.ok)
        expect(c).toBeGreaterThanOrEqual(0)
        for (const [k, v] of all.entries()) { expect(v.rows[k].mine).toBe(true); expect(v.rows[k].right).toBe(v.ok) }
        n = apply(s, c, n)
      } else n = apply(s, 0, n)
    })
    expect(n).toBe(road.bestCount) // following every tick gives the best result there is
    // With gates that keep bigger counts bigger, the bigger number is always right. Only k − n turns that round.
    if (road.stages.every(s => s.type === 'gate' && s.options.every(o => o.kind !== 'from'))) expect(judge(road, 0, road.start, 0).note).toBeUndefined()
  }
}, 30000)
it('keeps practice in the save, old saves included', () => {
  const { practised: _, ...old } = { ...empty(), runs: 3 }
  expect(clean(old)).toEqual({ ...empty(), runs: 3 })
  expect(clean({ ...empty(), practised: ['grow', 'nope', 4, 'grow'] })!.practised).toEqual(['grow'])
  expect(merge({ ...empty(), practised: ['grow'] }, { ...empty(), practised: ['lines'] }).practised).toEqual(['grow', 'lines'])
  expect(nextStep(['grow'], 'granary')!.id).toBe('brackets'); expect(nextStep(PRACTICE.granary.map(p => p.id), 'granary')).toBeUndefined()
})
