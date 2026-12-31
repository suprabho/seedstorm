import { expect, it } from 'vitest'
import { rng, type Road } from '../src/math'
import { PLOTS } from '../src/path'
import { PRACTICE, fullRoad } from '../src/practice'
import { BUILDINGS, kitFor } from '../src/town'
// Each full level is drawn with the math of the buildings that stand by the time the path gets there.
it.each(PLOTS.map((p, i) => [p.id, i] as const))('the full level before the %s calls for what its five steps practise', (id, i) => {
  const r = rng(4), seed = () => 1 + Math.floor(r() * 1e6), kit = kitFor(PLOTS.slice(0, i).flatMap(p => BUILDINGS.filter(b => b.id === p.id).map(b => b.id)))
  let last: Road | undefined, met = 0
  for (let k = 0; k < 12; k++) { last = fullRoad(id, seed, kit, last); expect(last.practice).toBeUndefined(); met += PRACTICE[id].filter(p => p.used(last!, kit)).length }
  expect(met / 12).toBeGreaterThan(4)
}, 30000)
