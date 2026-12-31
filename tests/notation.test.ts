import { expect, test } from 'vitest'
import { NOTATION, setMath, sumTo } from '../src/notation'

test('an integral becomes a sign, two limits, a stacked fraction and dx', () => {
  const s = setMath('∫₀ⁿ x/1,500 dx')!
  expect(s.glyphs.map(g => g.text).sort()).toEqual(['0', '1,500', 'dx', 'n', 'x', '∫'])
  expect(s.bar).toBeDefined()
  expect(s.spoken).toBe('the integral from 0 to n of x over 1,500 dx')
})
test('without a divisor there is no fraction bar', () => {
  const s = setMath('∫₀ⁿ x dx')!
  expect(s.bar).toBeUndefined(); expect(s.width).toBeLessThan(setMath('∫₀ⁿ x/500 dx')!.width)
})
test('other gates are left alone', () => { for (const l of ['60√n', '+ 40', '(n² + 5n)′']) expect(setMath(l)).toBeUndefined() })
test('an integral is found inside a sentence', () => { expect(NOTATION.exec('∫₀ⁿ x dx is the area.')![0]).toBe('∫₀ⁿ x dx') })
test('a sum becomes a sign with its first and last numbers below and above', () => {
  const s = setMath(`n + ${sumTo(16)}`)!
  expect(s.glyphs.map(g => g.text)).toEqual(['n', '+', '∑', '16', 'k', '=', '1', 'k'])
  expect(s.spoken).toBe('n plus the sum of k from 1 to 16')
})
test('a sum is found inside a sentence', () => { expect(NOTATION.exec(`${sumTo(120)} is a lot.`)![0]).toBe(sumTo(120)); expect(setMath(sumTo(120))!.spoken).toBe('the sum of k from 1 to 120') })
