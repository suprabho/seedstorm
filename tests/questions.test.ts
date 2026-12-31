import { describe, expect, it } from 'vitest'
import { rng } from '../src/math'
import { MEMORY, notLately, remember } from '../src/deck'
import { QUESTIONS, answerText, ask, isRight } from '../src/questions'
import { FACTS } from '../src/wonders'
describe.each(Object.entries(QUESTIONS))('%s questions', (_id, makes) => {
  it.each(makes.map((m, i) => [i, m] as const))('template %i is right and fair at every level', (_i, make) => {
    for (const level of [1, 2, 3]) for (let s = 1; s <= 200; s++) {
      const q = make(rng(s * 37 + level), level), text = `${q.ask} | ${q.why} | ${answerText(q)}`
      expect(text).not.toMatch(/NaN|undefined|Infinity|\d\.\d{6}/)
      if (q.kind === 'number') { expect(String(Math.abs(q.answer)).length, text).toBeLessThanOrEqual(7); expect(q.check(q.answer), text).toBe(true); expect(q.check(q.answer + 1), text).toBe(false); expect(isRight(q, q.answer)).toBe(true) }
      if (q.kind === 'choice') { expect(q.options.length, text).toBe(4); expect(new Set(q.options).size).toBe(4); if (q.value) expect(q.value(q.options[q.answer]), text).toBe(true); expect(isRight(q, q.answer)).toBe(true) }
      if (q.kind === 'order') { const v = q.answer.map(k => q.values[k]); expect(v.every((x, i) => !i || x > v[i - 1]), text).toBe(true); expect(isRight(q, q.items)).toBe(false) }
      if (q.kind === 'graph') { expect(isRight(q, q.target)).toBe(true); expect(isRight(q, { ...q.target, b: q.target.b + 1 })).toBe(false) }
    }
  })
})
it('matrix and vector questions carry their numbers as grids, and the grids give the answer', () => {
  let matrices = 0, vectors = 0
  for (const make of QUESTIONS.weatherTower) for (let s = 1; s <= 200; s++) {
    const q = make(rng(s), 1 + (s % 3)); if (!q.figure || q.kind !== 'number') continue
    const { grids: [m, v], sought } = q.figure
    if (sought === undefined) { vectors++; expect(Math.hypot(...m.map(r => r[0]))).toBeCloseTo(q.answer) }
    else { matrices++; expect(m[sought].reduce((t, k, i) => t + k * v[i][0], 0)).toBe(q.answer) }
  }
  expect(matrices).toBe(200); expect(vectors).toBe(200)
})
it('every Wonder has plenty of complete questions, none of them twice', () => {
  for (const fs of Object.values(FACTS)) {
    expect(fs.length).toBeGreaterThanOrEqual(20); expect(new Set(fs.map(f => f.ask)).size).toBe(fs.length)
    for (const f of fs) expect(new Set(f.options).size).toBe(4)
  }
})
it('remembers more questions than any building has kinds', () => { for (const q of [...Object.values(QUESTIONS), ...Object.values(FACTS)]) expect(q.length).toBeLessThan(MEMORY) })
it('keeps the kind of question and its numbers from coming back soon', () => {
  for (const id of Object.keys(QUESTIONS) as (keyof typeof QUESTIONS)[]) {
    let seen: string[] = []; const n = QUESTIONS[id].length, kinds: number[] = []
    for (let s = 1; s <= 300; s++) { const { key } = ask(id, 1, s * 7919, seen); expect(seen.slice(-n), id).not.toContain(key); kinds.push(parseInt(key)); seen = remember(seen, key) }
    expect(new Set(kinds.slice(0, n)).size, id).toBe(n)
    for (let i = 1; i < kinds.length; i++) expect(kinds.slice(Math.max(0, i - Math.floor(n / 2)), i), id).not.toContain(kinds[i])
  }
})
it('goes through every fact before any comes back, then brings back the oldest', () => {
  const r = rng(5), n = 21; let seen: string[] = []; const got: number[] = []
  for (let i = 0; i < 200; i++) { const k = notLately(r, n, seen.map(Number)); got.push(k); seen = remember(seen, String(k)) }
  expect(new Set(got.slice(0, n)).size).toBe(n)
  for (let i = 1; i < got.length; i++) expect(got.slice(Math.max(0, i - 10), i)).not.toContain(got[i])
})
