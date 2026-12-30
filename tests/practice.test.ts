import { describe, expect, it } from 'vitest'
import { BASE, greedy, rng, type Road } from '../src/math'
import { PRACTICE, endings, fullRoad, makePractice, nextStep } from '../src/practice'
import type { Region } from '../src/engine'
import { clean, empty, merge } from '../src/save'
import { BUILDINGS, kitFor } from '../src/town'

const regions = Object.keys(PRACTICE) as Region[], steps = regions.flatMap(r => PRACTICE[r])
it('gives every region five steps, each with its own id', () => {
  for (const r of regions) expect(PRACTICE[r]).toHaveLength(5)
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
describe.each([['nothing built', BASE], ['everything built', kitFor(BUILDINGS.map(b => b.id))]] as const)('full roads with %s', (_n, kit) => {
  it.each(regions)('call for what %s practises', region => {
    const r = rng(4), seed = () => 1 + Math.floor(r() * 1e6)
    let last: Road | undefined, met = 0
    for (let i = 0; i < 25; i++) { last = fullRoad(region, seed, kit, last); expect(last.practice).toBeUndefined(); met += PRACTICE[region].filter(p => p.used(last!, kit)).length }
    expect(met / 25).toBeGreaterThan(4.6)
  }, 30000)
})
it('keeps practice in the save, old saves included', () => {
  const { practised: _, ...old } = { ...empty(), runs: 3 }
  expect(clean(old)).toEqual({ ...empty(), runs: 3 })
  expect(clean({ ...empty(), practised: ['grow', 'nope', 4, 'grow'] })!.practised).toEqual(['grow'])
  expect(merge({ ...empty(), practised: ['grow'] }, { ...empty(), practised: ['lines'] }).practised).toEqual(['grow', 'lines'])
  expect(nextStep(['grow'], 'coast')!.id).toBe('brackets'); expect(nextStep(PRACTICE.coast.map(p => p.id), 'coast')).toBeUndefined()
})
