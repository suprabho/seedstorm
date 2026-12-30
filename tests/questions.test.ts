import { describe, expect, it } from 'vitest'
import { rng } from '../src/math'
import { QUESTIONS, answerText, isRight } from '../src/questions'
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
it('every Wonder has six complete questions', () => { for (const fs of Object.values(FACTS)) { expect(fs.length).toBe(6); for (const f of fs) expect(new Set(f.options).size).toBe(4) } })
