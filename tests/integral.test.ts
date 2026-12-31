import { expect, test } from 'vitest'
import { INTEGRAL, setIntegral } from '../src/integral'

test('an integral becomes a sign, two limits, a stacked fraction and dx', () => {
  const s = setIntegral('∫₀ⁿ x/1,500 dx')!
  expect(s.glyphs.map(g => g.text).sort()).toEqual(['0', '1,500', 'dx', 'n', 'x', '∫'])
  expect(s.bar).toBeDefined()
  expect(s.spoken).toBe('the integral from 0 to n of x over 1,500 dx')
})
test('without a divisor there is no fraction bar', () => {
  const s = setIntegral('∫₀ⁿ x dx')!
  expect(s.bar).toBeUndefined(); expect(s.width).toBeLessThan(setIntegral('∫₀ⁿ x/500 dx')!.width)
})
test('other gates are left alone', () => { for (const l of ['60√n', '+ 40', '(n² + 5n)′']) expect(setIntegral(l)).toBeUndefined() })
test('an integral is found inside a sentence', () => { expect(INTEGRAL.exec('∫₀ⁿ x dx is the area.')![0]).toBe('∫₀ⁿ x dx') })
