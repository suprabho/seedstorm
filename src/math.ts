// All the maths of a run lives here, so the road and the results screen can never disagree.

export type Rng = () => number
export const rng = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]
const between = (r: Rng, lo: number, hi: number) => lo + r() * (hi - lo)

/** Seeds are whole, and there is always at least one. */
export const whole = (x: number) => Math.max(1, Math.floor(x + 1e-9))

/** Rounds to a number that is comfortable to calculate with: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten. */
export const nice = (x: number) => {
  if (x < 1) return 1
  const p = 10 ** Math.floor(Math.log10(x)), m = x / p
  const best = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))
  return Math.max(1, Math.round(best * p))
}

export type Gate = { label: string; work?: string; kind: string; f: (n: number) => number }
export type Barrier =
  | { kind: 'basalt'; cost: number }
  | { kind: 'sandstone'; percent: number; hits: number }
  | { kind: 'marble'; top: number; bottom: number }
  | { kind: 'geode'; divisor: number; cost: number }
  | { kind: 'pyrite'; side: number }
  | { kind: 'obsidian'; cost: number }
  | { kind: 'ice'; times: number; power: number }
export type CurveKind = 'line' | 'parabola' | 'sine'
export type Curve = { kind: CurveKind; a: number; b: number; c: number }
export type Field = { answer: Curve; stones: { x: number; y: number; target: boolean }[]; total: number }
export type Stage =
  | { type: 'gate'; options: [Gate, Gate] }
  | { type: 'wall'; options: [Barrier, Barrier, Barrier] }
  | { type: 'curve'; field: Field }
export type Step = { label: string; before: number; after: number; type: Stage['type'] }
export type Road = { seed: number; start: number; stages: Stage[]; monolith: number; best: Step[]; bestCount: number }

export const isPrime = (n: number) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true }
const fmt = (n: number) => n.toLocaleString('en')
const TIMES = ['', 'once', 'twice', '3 times']

/** How many shapes each kind of stone takes. This is the whole rule for that stone. */
export const barrierCost = (b: Barrier, n: number): number => {
  switch (b.kind) {
    case 'basalt': return b.cost
    case 'sandstone': return n - Math.floor(n * (1 - b.percent / 100) ** b.hits + 1e-9)
    case 'marble': return Math.ceil((n * b.top) / b.bottom - 1e-9)
    case 'geode': return n % b.divisor === 0 ? 0 : b.cost
    case 'pyrite': return b.side ** 2
    case 'obsidian': return isPrime(n) ? 0 : b.cost
    case 'ice': return b.times * b.power
  }
}
export const barrierLabel = (b: Barrier): [string, string] => {
  switch (b.kind) {
    case 'basalt': return [fmt(b.cost), '']
    case 'sandstone': return [`− ${b.percent}%`, TIMES[b.hits]]
    case 'marble': return [`${b.top}/${b.bottom} of n`, '']
    case 'geode': return [`÷${b.divisor} free`, `or ${fmt(b.cost)}`]
    case 'pyrite': return [`${b.side}²`, '']
    case 'obsidian': return ['prime free', `or ${fmt(b.cost)}`]
    case 'ice': return [`${b.times} log₂ ${2 ** b.power}`, '']
  }
}
/** The sum shown after breaking through. */
export const barrierSum = (b: Barrier, n: number) => {
  const cost = barrierCost(b, n), left = fmt(whole(n - cost))
  if (cost === 0) return b.kind === 'obsidian' ? `${fmt(n)} is prime: free` : `${fmt(n)} ÷ ${(b as { divisor: number }).divisor} is whole: free`
  if (b.kind === 'sandstone') return `${fmt(n)} × ${(1 - b.percent / 100).toFixed(2).replace(/0$/, '')}${['', '', '²', '³'][b.hits]} = ${left}`
  return `${fmt(n)} − ${b.kind === 'ice' ? `${b.times} × ${b.power}` : b.kind === 'pyrite' ? `${b.side}²` : fmt(cost)} = ${left}`
}

/** What one choice does to the swarm. Curves take the share of the field that was hit. */
export const apply = (s: Stage, choice: number, n: number, share = 1): number =>
  s.type === 'gate' ? whole(s.options[choice].f(n))
  : s.type === 'wall' ? whole(n - barrierCost(s.options[choice], n))
  : whole(n * (1 + share))
export const stepLabel = (s: Stage, choice: number) =>
  s.type === 'gate' ? s.options[choice].label
  : s.type === 'wall' ? (([a, b]) => (b ? `${a} ${b}` : a))(barrierLabel(s.options[choice]))
  : 'curve'

// ---- curves: x runs up the road, y across it ----
export const FIELD_LENGTH = 8
export const HIT = 0.5
export const wave = ({ kind, a, b, c }: Curve, x: number) =>
  kind === 'line' ? a * x + b : kind === 'parabola' ? a * (x - b) ** 2 + c : a * Math.sin(b * x) + c
const num = (n: number) => String(n).replace('-', '−')
const lead = (n: number) => (n === 1 ? '' : n === -1 ? '−' : num(n))
const tail = (n: number) => (n === 0 ? '' : n < 0 ? ` − ${-n}` : ` + ${n}`)
export type Slider = { key: 'a' | 'b' | 'c'; name: string; min: number; max: number; step: number }
export const CURVES: Record<CurveKind, { start: Curve; text: (k: Curve) => string; sliders: Slider[] }> = {
  line: { start: { kind: 'line', a: 0, b: 0, c: 0 }, text: k => (k.a === 0 ? `y = ${num(k.b)}` : `y = ${lead(k.a)}x${tail(k.b)}`),
    sliders: [{ key: 'a', name: 'slope', min: -1, max: 1, step: 0.25 }, { key: 'b', name: 'start', min: -4, max: 4, step: 0.5 }] },
  parabola: { start: { kind: 'parabola', a: 0.125, b: 2, c: 0 }, text: k => `y = ${lead(k.a)}(x${tail(-k.b)})²${tail(k.c)}`,
    sliders: [{ key: 'a', name: 'bend', min: -0.5, max: 0.5, step: 0.125 }, { key: 'b', name: 'turn at', min: 0, max: 8, step: 1 }, { key: 'c', name: 'shift', min: -4, max: 4, step: 0.5 }] },
  sine: { start: { kind: 'sine', a: 1, b: 0.5, c: 0 }, text: k => `y = ${lead(k.a)} sin(${lead(k.b)}x)${tail(k.c)}`.replace('=  ', '= ').replace('− sin', '−sin'),
    sliders: [{ key: 'a', name: 'height', min: -3, max: 3, step: 0.5 }, { key: 'b', name: 'ripples', min: 0.25, max: 1.75, step: 0.25 }, { key: 'c', name: 'shift', min: -2, max: 2, step: 0.5 }] },
}
/** A curve worth finding: never flat, and always on the road. */
export const makeCurve = (r: Rng, kind: CurveKind): Curve => {
  for (;;) {
    const k: Curve = kind === 'line' ? { kind, a: pick(r, [-0.75, -0.5, 0.5, 0.75]), b: pick(r, [-3, -2, -1, 0, 1, 2, 3]), c: 0 }
      : kind === 'parabola' ? { kind, a: pick(r, [-0.375, -0.25, 0.25, 0.375]), b: pick(r, [3, 4, 5]), c: pick(r, [-3, -2, -1, 1, 2, 3]) }
      : { kind, a: pick(r, [-2.5, -2, -1.5, 1.5, 2, 2.5]), b: pick(r, [0.75, 1, 1.25, 1.5]), c: pick(r, [-1, -0.5, 0, 0.5, 1]) }
    const ys = Array.from({ length: 17 }, (_, i) => wave(k, i / 2))
    if (Math.max(...ys.map(Math.abs)) <= 3.6 && Math.max(...ys) - Math.min(...ys) > 2.4) return k
  }
}
export const touches = (k: Curve, p: { x: number; y: number }) => {
  for (let x = Math.max(0, p.x - 0.6); x <= Math.min(FIELD_LENGTH, p.x + 0.6); x += 0.05)
    if (Math.hypot(x - p.x, wave(k, x) - p.y) <= HIT) return true
  return false
}
export const share = (f: Field, k: Curve) => Math.min(1, f.stones.filter(s => touches(k, s)).length / f.total)

export const makeField = (r: Rng, kind: CurveKind = 'sine'): Field => {
  const answer = makeCurve(r, kind)
  const stones: Field['stones'] = Array.from({ length: 12 }, (_, i) => {
    const x = 0.3 + (i * 7.4) / 11
    return { x, y: wave(answer, x), target: true }
  })
  for (let tries = 0; stones.length < 20 && tries < 400; tries++) {
    const p = { x: between(r, 0.3, 7.7), y: between(r, -3.5, 3.5), target: false }
    if (stones.every(s => Math.hypot(s.x - p.x, s.y - p.y) > 0.95) && !touches(answer, p)) stones.push(p)
  }
  return { answer, stones, total: 12 }
}

export const choose = (m: number, k: number) => { let v = 1; for (let i = 1; i <= k; i++) v = (v * (m - k + i)) / i; return Math.round(v) }

// ---- gates ----
const makeGate = (r: Rng, kind: string, n: number): Gate => {
  const g = between(r, 1.3, 2.4) // roughly how much this gate should grow a swarm of n
  switch (kind) {
    case 'add': { const k = nice(n * (g - 1)); return { kind, label: `+ ${k.toLocaleString('en')}`, f: x => x + k } }
    case 'times': { const k = g < 1.8 ? 1.5 : g < 2.2 ? 2 : 3; return { kind, label: k === 1.5 ? '× 3/2' : `× ${k}`, f: x => x * k } }
    case 'percent': { const p = pick(r, [25, 40, 50, 60, 75, 80]); return { kind, label: `+ ${p}%`, f: x => (x * (100 + p)) / 100 } }
    case 'timesAdd': { const k = nice(n * between(r, 0.1, 0.5)); return { kind, label: `2n + ${k.toLocaleString('en')}`, f: x => 2 * x + k } }
    case 'addTimes': { const k = nice(n * between(r, 0.1, 0.3)); return { kind, label: `2(n + ${k.toLocaleString('en')})`, f: x => 2 * (x + k) } }
    case 'half': { const k = nice(n * (g - 0.5)); return { kind, label: `n/2 + ${k.toLocaleString('en')}`, f: x => x / 2 + k } }
    case 'square': { const k = nice(n / g); return { kind, label: k === 1 ? 'n²' : `n² ÷ ${k.toLocaleString('en')}`, f: x => (x * x) / k } }
    case 'root': { const k = nice(g * Math.sqrt(n)); return { kind, label: `${k.toLocaleString('en')}√n`, f: x => k * Math.sqrt(x) } }
    case 'from': { const k = nice((g + 1) * n); return { kind, label: `${k.toLocaleString('en')} − n`, f: x => k - x } }
    case 'power': { const [t, v] = pick(r, [['(3/2)²', 2.25], ['(5/4)²', 1.5625], ['(5/4)³', 1.953125], ['1.1⁵', 1.61051], ['1.2³', 1.728]] as [string, number][]); return { kind, label: `n × ${t}`, f: x => x * v } }
    case 'integral': { const k = nice(n / (2 * g)); return { kind, label: k === 1 ? '∫₀ⁿ x dx' : `∫₀ⁿ x/${fmt(k)} dx`, work: `n² ÷ ${fmt(2 * k)}`, f: x => (x * x) / (2 * k) } }
    case 'slope': { const k = nice(n * between(r, 0.1, 0.5)); return { kind, label: `(n² + ${fmt(k)}n)′`, work: `2n + ${fmt(k)}`, f: x => 2 * x + k } }
    case 'choose': {
      const want = n * (g - 1); let best = [4, 2, 6]
      for (let m = 4; m <= 20; m++) for (let k = 2; k <= Math.min(5, m >> 1); k++) { const v = choose(m, k); if (Math.abs(v - want) < Math.abs(best[2] - want)) best = [m, k, v] }
      const [m, k, v] = best; return { kind, label: `n + C(${m},${k})`, work: `n + ${fmt(v)}`, f: x => x + v }
    }
    default: { const k = nice((g * n) / Math.log2(n)); return { kind, label: `${k.toLocaleString('en')} log₂ n`, f: x => k * Math.log2(x) } }
  }
}
const TIERS = [
  ['add', 'times'],
  ['add', 'times', 'percent', 'timesAdd', 'addTimes', 'half', 'choose'],
  ['timesAdd', 'addTimes', 'square', 'root', 'percent', 'from', 'power', 'slope', 'choose'],
  ['square', 'root', 'from', 'log', 'addTimes', 'half', 'integral', 'slope', 'power'],
]
/** What the road can use. Buildings in the town add to it. */
export type Kit = { gates: string[]; stones: Barrier['kind'][]; curves: CurveKind[]; fresh?: string[] }
export const BASE: Kit = { gates: ['add', 'times', 'timesAdd', 'addTimes'], stones: ['basalt', 'marble', 'geode'], curves: ['line', 'parabola'] }
const makePair = (r: Rng, kit: Kit, tier: number, n: number): [Gate, Gate] => {
  let last: [Gate, Gate] | undefined
  const open = TIERS[tier].filter(k => kit.gates.includes(k)), kinds = open.length > 1 ? open : kit.gates
  // Lean towards what was learned most recently, so a new building shows up on the very next road.
  const news = kinds.filter(k => kit.fresh?.includes(k)), first = news.length && r() < 0.6 ? pick(r, news) : undefined
  for (let i = 0; i < 500; i++) {
    const a = first && i < 200 ? first : pick(r, kinds), b = pick(r, kinds)
    if (a === b) continue
    const pair: [Gate, Gate] = [makeGate(r, a, n), makeGate(r, b, n)]
    const [x, y] = pair.map(g => whole(g.f(n)))
    last = pair
    const ratio = Math.max(x, y) / Math.min(x, y)
    // Close enough that you have to work it out, far enough apart that it matters.
    if (ratio > 1.12 && ratio < 1.7 && Math.max(x, y) > 1.25 * n && Math.min(x, y) > n * 0.9) return pair
  }
  return last!
}
const makeStone = (r: Rng, kind: Barrier['kind'], n: number): Barrier => {
  switch (kind) {
    case 'basalt': return { kind, cost: nice(n * between(r, 0.2, 0.4)) }
    case 'sandstone': { const hits = pick(r, [2, 3]); return { kind, hits, percent: pick(r, hits === 2 ? [10, 15, 20] : [10, 15]) } }
    case 'marble': { const [top, bottom] = pick(r, [[1, 4], [1, 5], [2, 7], [1, 3], [3, 8], [3, 10], [2, 9]]); return { kind, top, bottom } }
    case 'geode': return { kind, divisor: pick(r, [3, 4, 5, 6, 7, 9]), cost: nice(n * between(r, 0.4, 0.6)) }
    case 'pyrite': return { kind, side: Math.max(2, Math.round(Math.sqrt(n * between(r, 0.18, 0.4)))) }
    case 'obsidian': return { kind, cost: nice(n * between(r, 0.3, 0.5)) }
    case 'ice': { const power = pick(r, [4, 5, 6, 7, 8, 9, 10]); return { kind, power, times: Math.max(1, Math.round((n * between(r, 0.15, 0.4)) / power)) } }
  }
}
const makeWall = (r: Rng, kit: Kit, n: number): [Barrier, Barrier, Barrier] => {
  const bag = [...kit.stones], out: Barrier[] = []
  const news = bag.filter(k => kit.fresh?.includes(k))
  if (news.length && r() < 0.7) { const k = pick(r, news); bag.splice(bag.indexOf(k), 1); out.push(makeStone(r, k, n)) }
  while (out.length < 3) out.push(makeStone(r, bag.splice(Math.floor(r() * bag.length), 1)[0], n))
  for (let i = 2; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out as [Barrier, Barrier, Barrier]
}

const PLAN: (number | 'wall' | 'curve')[] = [0, 1, 'wall', 1, 2, 'curve', 2, 'wall', 2, 3, 'wall', 3]

/** Tries every route. Counts are deduplicated at each stage, which keeps it exact and quick. */
export const solve = (start: number, stages: Stage[]): Step[] => {
  let front = new Map<number, Step[]>([[start, []]])
  for (const s of stages) {
    const next = new Map<number, Step[]>()
    for (const [n, path] of front)
      for (let c = 0; c < (s.type === 'curve' ? 1 : s.options.length); c++) {
        const after = apply(s, c, n)
        if (!next.has(after)) next.set(after, [...path, { label: stepLabel(s, c), before: n, after, type: s.type }])
      }
    front = next
  }
  return [...front].reduce((a, b) => (b[0] > a[0] ? b : a))[1]
}

/** Always takes the biggest result on offer, and hits `curve` of the field. */
export const greedy = (r: Road, curve: number) => r.stages.reduce((n, s) => s.type === 'curve' ? apply(s, 0, n, curve)
  : Math.max(...s.options.map((_, c) => apply(s, c, n))), r.start)

/** Redraws until the numbers stay readable and careful play is enough to win. */
export const makeRoad = (seed: number, kit: Kit = BASE): Road => {
  for (let i = 0; ; i++) {
    const road = draft(seed, i, kit)
    const tame = road.bestCount > 1200 && road.bestCount < 40000 && road.best.every(s => s.after < 5 * s.before)
    if ((tame && greedy(road, 0.7) >= road.monolith) || i > 300) return road
  }
}

const draft = (seed: number, attempt: number, kit: Kit): Road => {
  const r = rng(seed * 7919 + attempt * 104729)
  const start = pick(r, [8, 10, 12, 15])
  const stages: Stage[] = []
  let reach = [start]
  for (const p of PLAN) {
    const typical = reach[Math.floor((reach.length - 1) * 0.7)]
    const s: Stage = p === 'wall' ? { type: 'wall', options: makeWall(r, kit, typical) }
      : p === 'curve' ? { type: 'curve', field: makeField(r, pick(r, kit.curves.filter(c => kit.fresh?.includes(c)).length ? kit.curves.filter(c => kit.fresh!.includes(c)) : kit.curves)) }
      : { type: 'gate', options: makePair(r, kit, p, typical) }
    stages.push(s)
    const out = new Set<number>()
    for (const n of reach) for (let c = 0; c < (s.type === 'curve' ? 1 : s.options.length); c++) out.add(apply(s, c, n))
    reach = [...out].sort((a, b) => a - b)
  }
  const best = solve(start, stages)
  const bestCount = best[best.length - 1].after
  return { seed, start, stages, best, bestCount, monolith: nice(bestCount * 0.6) }
}
