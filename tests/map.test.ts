import { expect, it } from 'vitest'
import { MAP, REGIONS, REGION_SPOTS, SPOTS, ground, isOpen } from '../src/map'
import { empty, type Save } from '../src/save'
import { BUILDINGS, WONDERS } from '../src/town'
const PLOTS = [...BUILDINGS, ...WONDERS]
it('gives every place its own spot on the map, with ground under it', () => {
  const spots = [...PLOTS.map(p => SPOTS[p.id]), ...REGIONS.map(r => REGION_SPOTS[r])], land = ground()
  expect(new Set(spots.map(s => `${s.x},${s.y}`)).size).toBe(PLOTS.length + REGIONS.length)
  for (const s of spots) {
    expect(s.x > 40 && s.x < MAP.w - 40 && s.y > 70 && s.y < MAP.h - 40).toBe(true)
    expect(land.some(t => Math.hypot(t.x - s.x, t.y - s.y) < 14)).toBe(true)
  }
})
it('opens a region only when its Wonder is finished', () => {
  const s: Save = { ...empty(), claimed: ['stepwell', 'planetarium'], raised: { stepwell: 2 } }
  expect(REGIONS.filter(r => isOpen(s, r))).toEqual(['coast', 'stepwell'])
})
