import { describe, expect, it } from 'vitest'
import { BASE, apply, barrierCost, barrierSum, choose, endOf, gateSum, greedy, halfWidth, isPrime, launchFrom, makeField, makeRoad, reachOf, rng, share, startAt, tidy, touches, wave, type Gate, type CurveKind, type Kit, type Road } from '../src/math'
import { BUILDINGS, kitFor } from '../src/town'

const kits: [string, Kit][] = [['nothing built', BASE], ...BUILDINGS.map(b => [b.name, kitFor([b.id], [b.id])] as [string, Kit]), ['everything built', kitFor(BUILDINGS.map(b => b.id), ['weatherTower'])]]
const play = (r: Road, choose: (outs: number[]) => number, curve: number) =>
  r.stages.reduce((n, s) => s.type === 'curve' ? apply(s, 0, n, curve) : apply(s, choose(s.options.map((_, c) => apply(s, c, n))), n), r.start)

describe.each(kits)('roads with %s', (_name, kit) => {
  const roads = Array.from({ length: 60 }, (_, i) => makeRoad(i + 1, kit))
  it('stay readable, winnable and fair', () => {
    const rand = rng(99)
    for (const r of roads) {
      for (const s of r.best) { expect(tidy(s.after)).toBe(s.after); expect(s.after).toBeLessThan(40000) }
      expect(greedy(r, 1)).toBeLessThanOrEqual(r.bestCount)
      expect(greedy(r, 0.7)).toBeGreaterThanOrEqual(r.monolith)
    }
    const rate = (f: (r: Road) => number) => roads.filter(r => f(r) >= r.monolith).length / roads.length
    expect(rate(r => play(r, o => Math.floor(rand() * o.length), 0.5))).toBeLessThan(0.4)
  })
  it('only use what has been unlocked, and do use what is new', () => {
    const used = new Set<string>()
    for (const r of roads) for (const s of r.stages) {
      if (s.type === 'gate') for (const g of s.options) { expect(kit.gates).toContain(g.kind); used.add(g.kind) }
      if (s.type === 'wall') for (const b of s.options) { expect(kit.stones).toContain(b.kind); used.add(b.kind) }
      if (s.type === 'curve') { expect(kit.curves).toContain(s.kind); used.add(s.kind) }
    }
    for (const f of kit.fresh ?? []) expect([...used]).toContain(f)
  })
})
describe('stones', () => {
  it('follow their rules', () => {
    expect(barrierCost({ kind: 'sandstone', percent: 10, hits: 2 }, 100)).toBe(19)
    expect(barrierCost({ kind: 'marble', top: 3, bottom: 8 }, 80)).toBe(30)
    expect(barrierCost({ kind: 'geode', divisor: 7, cost: 50 }, 84)).toBe(0)
    expect(barrierCost({ kind: 'geode', divisor: 7, cost: 50 }, 85)).toBe(50)
    expect(barrierCost({ kind: 'pyrite', side: 12 }, 500)).toBe(144)
    expect(barrierCost({ kind: 'obsidian', cost: 60 }, 97)).toBe(0)
    expect(barrierCost({ kind: 'obsidian', cost: 60 }, 91)).toBe(60)
    expect(barrierCost({ kind: 'ice', times: 5, power: 8 }, 100)).toBe(40)
    expect([2, 3, 5, 7, 11, 13].every(isPrime) && ![1, 9, 91].some(isPrime)).toBe(true)
    expect(choose(9, 3)).toBe(84)
  })
})
const STARTS = Array.from({ length: 15 }, (_, i) => i / 2 - 3.5)
describe.each(['line', 'parabola', 'sine'] as CurveKind[])('%s fields', kind => {
  it.each(STARTS)('can be fully cleared from %d with the sliders, by the smallest troop', from => {
    const r = rng(5), { sliders } = launchFrom(kind, from)
    let small = 0, big = 0
    for (let i = 0; i < 25; i++) {
      const f = makeField(r, kind, from), k = f.answer
      expect(wave(k, 0)).toBe(from)
      expect(share(f, k, reachOf(0))).toBe(1)
      const hits = (n: number) => f.stones.filter(s => touches(k, s, reachOf(n))).length
      small += hits(0); big += hits(1e6)
      for (const s of sliders) { expect(k[s.key]).toBeGreaterThanOrEqual(s.min); expect(k[s.key]).toBeLessThanOrEqual(s.max); expect(Number.isInteger((k[s.key] - s.min) / s.step)).toBe(true) }
    }
    // The same aim breaks more stones with a bigger troop.
    expect(small / 25).toBeLessThan(12.1); expect(big / 25).toBeGreaterThan(14)
  })
  it('still need aiming, however big the troop', () => {
    const r = rng(7), mean = (n: number) => {
      const got = STARTS.flatMap(from => Array.from({ length: 12 }, () => {
        const f = makeField(r, kind, from), { start, sliders } = launchFrom(kind, from), k = { ...start }
        for (const s of sliders) k[s.key] = s.min + s.step * Math.floor(r() * ((s.max - s.min) / s.step + 1))
        return [share(f, start, reachOf(n)), share(f, k, reachOf(n))]
      }))
      return [0, 1].map(i => got.reduce((a, g) => a + g[i], 0) / got.length)
    }
    const small = mean(20), big = mean(1e5)
    for (const i of [0, 1]) { expect(big[i]).toBeGreaterThan(small[i]); expect(big[i]).toBeLessThan(0.65) }
  })
  it('have no setting that always doubles', () => {
    for (const from of STARTS) {
      const r = rng(3), fields = Array.from({ length: 24 }, () => makeField(r, kind, from)), { start, sliders: [p, q] } = launchFrom(kind, from)
      for (let a = p.min; a <= p.max; a += p.step) for (let b = q?.min ?? start.b; b <= (q?.max ?? start.b); b += q?.step ?? 1)
        expect(fields.reduce((t, f) => t + share(f, { ...start, a, b }, reachOf(1e6)), 0) / fields.length).toBeLessThan(0.97)
    }
  }, 30000)
})
it('a bigger troop cuts a wider path, up to a limit', () => {
  expect(halfWidth(400)).toBeCloseTo(2 * halfWidth(100)); expect(halfWidth(-400)).toBe(halfWidth(400))
  expect(halfWidth(0)).toBe(0.25); expect(halfWidth(1e6)).toBe(0.6)
  expect(endOf({ kind: 'line', a: 1, b: 0, c: 0 })).toBeCloseTo(4.25); expect(touches({ kind: 'line', a: 1, b: 0, c: 0 }, { x: 6, y: 6 }, 0.5)).toBe(false)
  expect([startAt(9), startAt(-0.1), startAt(1.3)]).toEqual([3.5, 0, 1.5])
})
it('curves match their formulas', () => {
  expect(wave({ kind: 'sine', a: 2, b: 1, c: 1 }, Math.PI / 2)).toBeCloseTo(3)
  expect(wave({ kind: 'parabola', a: 0.5, b: 3, c: 1 }, 5)).toBe(3)
  expect(wave({ kind: 'arc', a: 0.25, b: 6, c: 2 }, 6)).toBe(2)
  expect(wave({ kind: 'line', a: 0.5, b: -1, c: 0 }, 4)).toBe(1)
})
describe('counts', () => {
  const g = (label: string, f: Gate['f']): Gate => ({ kind: 'x', label, f }), at = (gate: Gate, n: number) => apply({ type: 'gate', options: [gate, gate] }, 0, n)
  it('can be decimals, zero or negative', () => {
    expect(tidy(22.5)).toBe(22.5); expect(tidy(-7.294)).toBe(-7.29); expect(tidy(1234.5)).toBe(1235); expect(Object.is(tidy(-0.001), 0)).toBe(true)
    expect(at(g('× 3/2', n => n * 1.5), 15)).toBe(22.5)
    expect(at(g('5 − n', n => 5 - n), 8)).toBe(-3)
    const basalt = { kind: 'basalt', cost: 20 } as const
    expect(apply({ type: 'wall', options: [basalt, basalt, basalt] }, 0, 12)).toBe(-8)
  })
  it('write their sums correctly', () => {
    expect(gateSum(g('20 − n', n => 20 - n), -3)).toBe('20 − (−3) = 23')
    expect(gateSum(g('2(n + 5)', n => 2 * (n + 5)), -3)).toBe('2(−3 + 5) = 4')
    expect(gateSum(g('2n + 5', n => 2 * n + 5), -3)).toBe('2 × (−3) + 5 = −1')
    expect(gateSum(g('n² ÷ 4', n => n * n / 4), -3)).toBe('(−3)² ÷ 4 = 2.25')
    expect(gateSum(g('× 3/2', n => n * 1.5), 15)).toBe('15 × 3/2 = 22.5')
    expect(gateSum(g('10√n', n => 10 * Math.sqrt(n)), 7)).toBe('10√7 ≈ 26.46')
    expect(barrierSum({ kind: 'marble', top: 1, bottom: 4 }, -8)).toBe('−8 − 1/4 of (−8) = −6')
    expect(barrierSum({ kind: 'marble', top: 1, bottom: 4 }, 0)).toBe('0 − 1/4 of 0 = 0')
  })
  it('keep the swarm when √ or log has no real answer', () => {
    const root = g('10√n', n => 10 * Math.sqrt(n))
    expect(at(root, -9)).toBe(-9); expect(gateSum(root, -9)).toBe('10√(−9) has no real answer: still −9')
    expect(at(g('5 log₂ n', n => 5 * Math.log2(n)), 0)).toBe(0)
  })
  it('only whole numbers get a free geode or obsidian', () => {
    expect(barrierCost({ kind: 'geode', divisor: 3, cost: 9 }, 4.5)).toBe(9); expect(barrierCost({ kind: 'geode', divisor: 3, cost: 9 }, -12)).toBe(0)
    expect(barrierCost({ kind: 'obsidian', cost: 9 }, 7.5)).toBe(9); expect(barrierCost({ kind: 'obsidian', cost: 9 }, -7)).toBe(9)
  })
})
