import type { Region } from './engine'
import { BASE, apply, barrierLabel, barrierSum, between, freshRoad, gateSum, greedy, makePair, makeStone, pick, rng, shuffle, solve, tidy, type Barrier, type CurveKind, type Gate, type Kit, type Rng, type Road, type Stage } from './math'

/** One obstacle: a gate of these kinds, a wall of these three stones, a curve, or a gate that can lift you above zero. */
type Part = { gate: string[] } | { wall: [Barrier['kind'], Barrier['kind'], Barrier['kind']] } | { curve: CurveKind } | 'climb'
export type Practice = {
  id: string; name: string; hint: string
  start: [number, number]; parts: Part[]
  ahead?: boolean // taking the biggest number each time must fail, and the card lists the whole road first
  needs?: (r: Road) => boolean // what a road has to have before it is offered
  /** Whether a full road calls for this skill. */
  used: (r: Road, kit: Kit) => boolean
}
const NUMBERS = ['add', 'times', 'timesAdd', 'addTimes']
const hasGate = (...kinds: string[]) => (r: Road) => r.stages.some(s => s.type === 'gate' && s.options.some(o => kinds.includes(o.kind)))
const hasStone = (...kinds: string[]) => (r: Road) => r.stages.some(s => s.type === 'wall' && s.options.some(o => kinds.includes(o.kind)))
const freeGeode = (r: Road) => r.best.some(s => s.type === 'wall' && s.after === s.before)
const decimals = (r: Road) => r.best.some(s => !Number.isInteger(s.after))
/** Lines and bends are the first curves on the road. Once waves arrive too, any curve will do, so waves aren't crowded out. */
const hasCurve = (kind: CurveKind) => (r: Road, kit: Kit) => r.stages.some(s => s.type === 'curve' && (s.kind === kind || kit.curves.length > 2))

/**
 * Five short challenges for each region, in order, and then its full road.
 * To change a set, edit its list. Progress is kept by id, so steps can be reordered or moved without losing it.
 */
export const PRACTICE: Record<Region, Practice[]> = {
  coast: [
    { id: 'grow', name: 'Add or multiply', hint: 'Work out which side leaves you with more. With 12 shapes, + 10 beats × 1.5.', start: [6, 20], parts: [{ gate: ['add', 'times'] }, { gate: ['add', 'times'] }, { gate: ['add', 'times'] }], used: hasGate('add', 'times') },
    { id: 'brackets', name: 'Brackets', hint: '2(n + 5) doubles the 5 as well. 2n + 5 does not.', start: [6, 20], parts: [{ gate: ['timesAdd', 'addTimes'] }, { gate: ['timesAdd', 'addTimes', 'add'] }, { gate: ['timesAdd', 'addTimes'] }], used: hasGate('timesAdd', 'addTimes') },
    { id: 'stones', name: 'Stone prices', hint: 'Basalt takes the number on it. Marble takes a fraction of your count. Break the cheapest.', start: [60, 140], parts: [{ wall: ['basalt', 'basalt', 'marble'] }, { gate: ['add', 'times'] }, { wall: ['basalt', 'marble', 'marble'] }], used: hasStone('basalt', 'marble') },
    { id: 'geodes', name: 'Free geodes', hint: 'A geode is free if your count divides exactly by its number. With 24 shapes, ÷6 is free.', start: [20, 60], needs: freeGeode, parts: [{ wall: ['geode', 'geode', 'geode'] }, { gate: ['add', 'times'] }, { wall: ['geode', 'geode', 'basalt'] }], used: hasStone('geode') },
    { id: 'lines', name: 'Straight lines', hint: 'Set the slope so your path hits the most stones, then launch. Hit 12 to double.', start: [15, 40], parts: [{ curve: 'line' }, { gate: ['add', 'times'] }, { curve: 'line' }], used: hasCurve('line') },
  ],
  stepwell: [
    { id: 'less', name: 'Take away first', hint: '3(n − 10) suits a big swarm, not a small one. With 15 shapes it leaves you at 15.', start: [12, 30], parts: [{ gate: ['less', 'add'] }, { gate: ['less', 'times'] }, { gate: ['less', 'add'] }], used: hasGate('less') },
    { id: 'fractions', name: 'Compare fractions', hint: 'Every stone here is marble, so the smallest fraction costs least. 2/7 is less than 1/3.', start: [80, 200], parts: [{ wall: ['marble', 'marble', 'marble'] }, { wall: ['marble', 'marble', 'marble'] }, { wall: ['marble', 'marble', 'marble'] }], used: hasStone('marble') },
    { id: 'climb', name: 'Below zero', hint: 'You start below zero, where multiplying takes you further down. Get above zero first.', start: [-20, -6], parts: ['climb', { gate: NUMBERS }, { gate: NUMBERS }], used: hasGate('less') },
    { id: 'cheapest', name: 'Three kinds of stone', hint: 'Price all three stones before you pick one.', start: [40, 100], parts: [{ wall: ['basalt', 'marble', 'geode'] }, { gate: NUMBERS }, { wall: ['basalt', 'marble', 'geode'] }], used: hasStone('basalt', 'marble', 'geode') },
    { id: 'bends', name: 'Curves that bend', hint: '“Bend” sets how sharply the path turns. “Level at” sets where it comes back in line with your start.', start: [15, 40], parts: [{ curve: 'parabola' }, { gate: NUMBERS }, { curve: 'parabola' }], used: hasCurve('parabola') },
  ],
  night: [
    { id: 'halves', name: 'Decimal counts', hint: '7 × 1.5 is 10.5. Only a whole number can get a free geode.', start: [7, 21], needs: decimals, parts: [{ gate: ['times', 'add'] }, { wall: ['geode', 'marble', 'basalt'] }, { gate: ['times', 'addTimes'] }], used: decimals },
    { id: 'setup', name: 'Set up a geode', hint: 'Choose the gate that makes a geode free, even if it gives you less at first.', start: [12, 40], ahead: true, needs: freeGeode, parts: [{ gate: NUMBERS }, { wall: ['geode', 'geode', 'basalt'] }, { gate: NUMBERS }], used: hasStone('geode') },
    { id: 'siege', name: 'Stone after stone', hint: 'Nothing here helps you grow. Lose as little as you can at each wall.', start: [120, 240], parts: [{ wall: ['basalt', 'marble', 'marble'] }, { wall: ['basalt', 'marble', 'geode'] }, { wall: ['basalt', 'basalt', 'marble'] }], used: hasStone('basalt', 'marble', 'geode') },
    { id: 'launch', name: 'Grow, then launch', hint: 'A bigger swarm cuts a wider path, so grow first and then aim.', start: [15, 40], parts: [{ gate: NUMBERS }, { gate: NUMBERS }, { curve: 'line' }], used: r => r.stages.findIndex(s => s.type === 'curve') > r.stages.findIndex(s => s.type === 'gate') },
    { id: 'curves', name: 'Two curves', hint: 'Where you stand when you arrive is where the curve starts.', start: [20, 60], parts: [{ curve: 'parabola' }, { gate: NUMBERS }, { curve: 'line' }], used: r => r.stages.filter(s => s.type === 'curve').length > 1 },
  ],
}
const ALL = Object.values(PRACTICE).flat()
export const practiceOf = (id: string) => ALL.find(p => p.id === id)
/** The first step in a region that hasn't been done, or nothing once all five are. */
export const nextStep = (done: string[], region: Region) => PRACTICE[region].find(p => !done.includes(p.id))

/** Two ways up from below zero. Both are written with the count in them, because that is what makes them surprising. */
const makeClimb = (r: Rng, n: number): [Gate, Gate] => {
  const by = (lo: number, hi: number) => Math.ceil(-n * between(r, lo, hi)), k = [by(1.3, 2), by(2.3, 3.2), by(1.2, 1.8), pick(r, [2, 3])]
  const all: Gate[] = [
    { kind: 'add', label: `+ ${k[0]}`, f: x => x + k[0] }, { kind: 'timesAdd', label: `2n + ${k[1]}`, f: x => 2 * x + k[1] },
    { kind: 'addTimes', label: `2(n + ${k[2]})`, f: x => 2 * (x + k[2]) }, { kind: 'times', label: `× ${k[3]}`, f: x => x * k[3] },
  ]
  return shuffle(r, all).slice(0, 2) as [Gate, Gate]
}
const makeStage = (r: Rng, p: Part, reach: number[]): Stage => {
  const n = reach[Math.floor((reach.length - 1) * 0.7)]
  if (p === 'climb') return { type: 'gate', options: makeClimb(r, n) }
  if ('curve' in p) return { type: 'curve', kind: p.curve, seed: Math.floor(r() * 1e9) }
  if ('gate' in p) return { type: 'gate', options: makePair(r, { gates: p.gate, stones: [], curves: [] }, 0, n, reach[reach.length - 1]) }
  const out: Barrier[] = []
  for (const kind of p.wall) {
    let s = makeStone(r, kind, n, reach)
    for (let i = 0; i < 30 && out.some(o => barrierLabel(o)[0] === barrierLabel(s)[0]); i++) s = makeStone(r, kind, n, reach)
    out.push(s)
  }
  return { type: 'wall', options: shuffle(r, out) as [Barrier, Barrier, Barrier] }
}
/** Where every route ends, one entry for each, with `share` of each field hit. */
export const endings = (start: number, stages: Stage[], share: number) => stages.reduce<number[]>((ns, s) => ns.flatMap(n => s.type === 'curve' ? [apply(s, 0, n, share)] : s.options.map((_, c) => apply(s, c, n))), [start])
/** The roundest whole number above `lo` and no more than `hi`. */
const roundest = (lo: number, hi: number) => {
  for (const by of [1000, 500, 100, 50, 10, 5, 1]) { const x = Math.floor(hi / by) * by; if (x > lo && x > 0) return x }
  return 0
}
/** A short road that practises one thing. About a third of the routes through it are good enough, so guessing rarely works. */
export const makePractice = (id: string, seed: number): Road => {
  const p = practiceOf(id)!
  for (let i = 0; i < 4000; i++) {
    const r = rng(seed * 7919 + i * 104729), start = p.start[0] + Math.floor(r() * (p.start[1] - p.start[0] + 1)), stages: Stage[] = []
    let reach = [start]
    for (const part of p.parts) {
      const s = makeStage(r, part, reach); stages.push(s)
      reach = [...new Set(reach.flatMap(n => (s.type === 'curve' ? [0] : s.options).map((_, c) => apply(s, c, n))))].sort((a, b) => a - b)
    }
    const curved = stages.some(s => s.type === 'curve'), ends = endings(start, stages, 0.7).sort((a, b) => b - a)
    const pass = ends[Math.floor((ends.length - 1) * 0.3)], below = ends.find(n => n < pass) ?? -Infinity
    // Poor aim has to fail even on the best route, or there is nothing to practise.
    const goal = roundest(Math.max(below, curved ? endings(start, stages, 0.4).reduce((a, b) => Math.max(a, b)) : -Infinity), pass)
    if (!goal || goal > 3000 || ends.filter(n => n >= goal).length > Math.max(1, ends.length * 0.45)) continue
    const best = solve(start, stages), road: Road = { seed, kit: BASE, start, stages, monolith: goal, best, bestCount: tidy(best[best.length - 1].after), practice: id }
    if ((p.ahead && greedy(road, 1) >= goal) || (p.needs && !p.needs(road))) continue
    return road
  }
  throw new Error(`No road for ${id}`)
}
export type Verdict = { ok: boolean; title: string; rows: { text: string; right: boolean; mine: boolean }[]; note?: string }
/** Says whether a choice was the right one: the one that can still lead to the biggest count at the end. Options that end level are both right. */
export const judge = (road: Road, at: number, n: number, choice: number): Verdict => {
  const s = road.stages[at] as Exclude<Stage, { type: 'curve' }>, rest = road.stages.slice(at + 1)
  const outs = s.options.map((_, c) => apply(s, c, n)), ends = outs.map(x => solve(x, rest).at(-1)?.after ?? x), top = Math.max(...ends)
  const rows = outs.map((_, c) => ({ text: s.type === 'gate' ? gateSum(s.options[c], n) : barrierSum(s.options[c], n), right: ends[c] === top, mine: c === choice }))
  const ok = rows[choice].right, later = outs[ends.indexOf(top)] < Math.max(...outs)
  return { ok, title: ok ? 'Right' : 'Not the best one', rows, note: later ? 'The smaller number wins here, because of what comes next.' : undefined }
}
/** A full road for a region. Of a few drawn, it takes the one that calls for the most of what the five steps practise. */
export const fullRoad = (region: Region, seed: () => number, kit: Kit, last?: Road): Road => {
  const score = (r: Road) => PRACTICE[region].filter(p => p.used(r, kit)).length
  let best = freshRoad(seed, kit, last), top = score(best)
  for (let i = 0; i < 11 && top < PRACTICE[region].length; i++) { const r = freshRoad(seed, kit, last), n = score(r); if (n > top) { best = r; top = n } }
  return best
}
