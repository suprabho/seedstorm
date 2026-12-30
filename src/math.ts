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

/** A count can be a decimal, zero or negative. It keeps two decimal places, or none from 1,000 up, so it stays readable. */
export const tidy = (x: number) => {
  const p = Math.abs(x) < 1000 ? 100 : 1
  return (Math.sign(x) * Math.round(Math.abs(x) * p + 1e-6)) / p || 0 // `|| 0` turns -0 into 0
}
export const fmt = (n: number) => n.toLocaleString('en', { maximumFractionDigits: 5 }).replace('-', '−')
/** "= 22.5", or "≈ 7.29" when the count had to be rounded. */
const equals = (x: number) => `${Math.abs(x - tidy(x)) < 1e-6 ? '=' : '≈'} ${fmt(tidy(x))}`
/** A negative number in the middle of a sum goes in brackets: 5 − (−3). */
const inner = (n: number) => (n < 0 ? `(${fmt(n)})` : fmt(n))

/** Rounds to a number that is comfortable to calculate with: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten. */
export const nice = (x: number) => {
  if (x < 1) return 1
  const p = 10 ** Math.floor(Math.log10(x)), m = x / p
  const best = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))
  return Math.max(1, Math.round(best * p))
}
/** Small numbers can be anything, sometimes with a half. Bigger ones are rounded so the sum can be done in your head. */
const amount = (r: Rng, x: number) => (x < 30 ? Math.max(1, r() < 0.2 ? Math.floor(x) + 0.5 : Math.round(x)) : nice(x))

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

export const isPrime = (n: number) => { if (n < 2 || !Number.isInteger(n)) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true }
const TIMES = ['', 'once', 'twice', '3 times']

/** How many shapes each kind of stone takes. This is the whole rule for that stone. */
export const barrierCost = (b: Barrier, n: number): number => {
  switch (b.kind) {
    case 'basalt': return b.cost
    case 'sandstone': return n - n * (1 - b.percent / 100) ** b.hits
    case 'marble': return (n * b.top) / b.bottom
    case 'geode': return Number.isInteger(n) && n % b.divisor === 0 ? 0 : b.cost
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
  const cost = barrierCost(b, n), left = equals(n - cost)
  if (cost === 0 && b.kind === 'obsidian') return `${fmt(n)} is prime: free`
  if (cost === 0 && b.kind === 'geode') return `${fmt(n)} ÷ ${b.divisor} is whole: free`
  if (b.kind === 'sandstone') return `${fmt(n)} × ${(1 - b.percent / 100).toFixed(2).replace(/0$/, '')}${['', '', '²', '³'][b.hits]} ${left}`
  if (b.kind === 'marble') return `${fmt(n)} − ${b.top}/${b.bottom} of ${inner(n)} ${left}`
  return `${fmt(n)} − ${b.kind === 'ice' ? `${b.times} × ${b.power}` : b.kind === 'pyrite' ? `${b.side}²` : fmt(cost)} ${left}`
}
/** What a gate really gives. √ and log have no real answer for some counts, and then the count stays as it was. */
const through = (g: Gate, n: number) => { const x = g.f(n); return Number.isFinite(x) ? x : n }
/** Puts the count into a gate's label: "2(n + 5)" with −3 becomes "2(−3 + 5)", and "20 − n" becomes "20 − (−3)". */
export const substitute = (label: string, n: number) => {
  if (/^[+×]/.test(label)) return `${fmt(n)} ${label}`
  return label.replace(/(\d)?n(²)?/, (_, d, sq = '', at: number) => d ? `${d} × ${inner(n)}${sq}` : `${sq || (at && label[at - 1] !== '(') ? inner(n) : fmt(n)}${sq}`)
}
/** The sum shown after a gate. */
export const gateSum = (g: Gate, n: number) => {
  const sum = substitute(g.work ?? g.label, n)
  return Number.isFinite(g.f(n)) ? `${sum} ${equals(g.f(n))}` : `${sum} has no real answer: still ${fmt(n)}`
}

/** What one choice does to the swarm. Curves take the share of the field that was hit. */
export const apply = (s: Stage, choice: number, n: number, share = 1): number =>
  s.type === 'gate' ? tidy(through(s.options[choice], n))
  : s.type === 'wall' ? tidy(n - barrierCost(s.options[choice], n))
  : tidy(n * (1 + share))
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
/** Kept to two decimals, so the multiplier on screen is exactly the one used. */
export const share = (f: Field, k: Curve) => Math.min(1, Math.round((f.stones.filter(s => touches(k, s)).length / f.total) * 100) / 100)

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
    case 'add': { const k = amount(r, n * (g - 1)); return { kind, label: `+ ${fmt(k)}`, f: x => x + k } }
    case 'times': { const k = pick(r, [1.5, 1.5, 2, 2, 2.5, 3]); return { kind, label: k === 1.5 && r() < 0.5 ? '× 3/2' : `× ${k}`, f: x => x * k } }
    case 'percent': { const p = pick(r, [25, 40, 50, 60, 75, 80]); return { kind, label: `+ ${p}%`, f: x => (x * (100 + p)) / 100 } }
    case 'timesAdd': { const k = amount(r, n * between(r, 0.1, 0.5)); return { kind, label: `2n + ${fmt(k)}`, f: x => 2 * x + k } }
    case 'addTimes': { const k = amount(r, n * between(r, 0.1, 0.3)); return { kind, label: `2(n + ${fmt(k)})`, f: x => 2 * (x + k) } }
    // Good for a big swarm, but it takes a small one below zero.
    case 'less': { const m = pick(r, [3, 4, 5]), k = amount(r, n * (1 - g / m)); return r() < 0.5 ? { kind, label: `${m}(n − ${fmt(k)})`, f: x => m * (x - k) } : { kind, label: `${m}n − ${fmt(m * k)}`, f: x => m * x - m * k } }
    case 'half': { const k = amount(r, n * (g - 0.5)); return { kind, label: `n/2 + ${fmt(k)}`, f: x => x / 2 + k } }
    case 'square': { const k = nice(n / g); return { kind, label: k === 1 ? 'n²' : `n² ÷ ${fmt(k)}`, f: x => (x * x) / k } }
    case 'root': { const k = nice(g * Math.sqrt(n)); return { kind, label: `${fmt(k)}√n`, f: x => k * Math.sqrt(x) } }
    case 'from': { const k = nice((g + 1) * n); return { kind, label: `${fmt(k)} − n`, f: x => k - x } }
    case 'power': { const [t, v] = pick(r, [['(3/2)²', 2.25], ['(5/4)²', 1.5625], ['(5/4)³', 1.953125], ['1.1⁵', 1.61051], ['1.2³', 1.728]] as [string, number][]); return { kind, label: `n × ${t}`, f: x => x * v } }
    case 'integral': { const k = nice(n / (2 * g)); return { kind, label: k === 1 ? '∫₀ⁿ x dx' : `∫₀ⁿ x/${fmt(k)} dx`, work: `n² ÷ ${fmt(2 * k)}`, f: x => (x * x) / (2 * k) } }
    case 'slope': { const k = nice(n * between(r, 0.1, 0.5)); return { kind, label: `(n² + ${fmt(k)}n)′`, work: `2n + ${fmt(k)}`, f: x => 2 * x + k } }
    case 'choose': {
      const want = n * (g - 1); let best = [4, 2, 6]
      for (let m = 4; m <= 20; m++) for (let k = 2; k <= Math.min(5, m >> 1); k++) { const v = choose(m, k); if (Math.abs(v - want) < Math.abs(best[2] - want)) best = [m, k, v] }
      const [m, k, v] = best; return { kind, label: `n + C(${m},${k})`, work: `n + ${fmt(v)}`, f: x => x + v }
    }
    default: { const k = nice((g * n) / Math.log2(n)); return { kind, label: `${fmt(k)} log₂ n`, f: x => k * Math.log2(x) } }
  }
}
const TIERS = [
  ['add', 'times', 'timesAdd', 'addTimes', 'less', 'percent', 'half'],
  ['add', 'times', 'percent', 'timesAdd', 'addTimes', 'half', 'choose', 'less'],
  ['timesAdd', 'addTimes', 'square', 'root', 'percent', 'from', 'power', 'slope', 'choose', 'less'],
  ['square', 'root', 'from', 'log', 'addTimes', 'half', 'integral', 'slope', 'power'],
]
/** What the road can use. Buildings in the town add to it. */
export type Kit = { gates: string[]; stones: Barrier['kind'][]; curves: CurveKind[]; fresh?: string[] }
export const BASE: Kit = { gates: ['add', 'times', 'timesAdd', 'addTimes', 'less'], stones: ['basalt', 'marble', 'geode'], curves: ['line', 'parabola'] }
const makePair = (r: Rng, kit: Kit, tier: number, n: number, most: number): [Gate, Gate] => {
  let last: [Gate, Gate] | undefined
  const open = TIERS[tier].filter(k => kit.gates.includes(k)), kinds = open.length > 1 ? open : kit.gates
  // Lean towards what was learned most recently, so a new building shows up on the very next road.
  const news = kinds.filter(k => kit.fresh?.includes(k)), first = news.length && r() < 0.6 ? pick(r, news) : undefined
  for (let i = 0; i < 500; i++) {
    const a = first && i < 200 ? first : pick(r, kinds), b = pick(r, kinds)
    if (a === b) continue
    const pair: [Gate, Gate] = [makeGate(r, a, n), makeGate(r, b, n)]
    const [x, y] = pair.map(g => tidy(through(g, n)))
    last = pair
    // n² can run away with the biggest swarm you could have here.
    if (most > 20 && pair.some(g => through(g, most) > 4 * most)) continue
    const ratio = Math.max(x, y) / Math.min(x, y)
    // Close enough that you have to work it out, far enough apart that it matters.
    if (Math.min(x, y) > 0 && ratio > 1.12 && ratio < 1.7 && Math.max(x, y) > 1.25 * n && Math.min(x, y) > n * 0.9) return pair
  }
  return last!
}
/** Divisors that some of the counts you could have here divide by, so a free geode is there to be planned for. */
const divisors = (reach: number[]) => {
  const all = [3, 4, 5, 6, 7, 8, 9, 11, 12], free = all.filter(d => { const k = reach.filter(n => Number.isInteger(n) && n % d === 0).length; return k > 0 && k < reach.length * 0.6 })
  return free.length ? free : all
}
const makeStone = (r: Rng, kind: Barrier['kind'], n: number, reach: number[]): Barrier => {
  switch (kind) {
    case 'basalt': return { kind, cost: amount(r, n * between(r, 0.2, 0.4)) }
    case 'sandstone': { const hits = pick(r, [2, 3]); return { kind, hits, percent: pick(r, hits === 2 ? [10, 15, 20] : [10, 15]) } }
    case 'marble': { const [top, bottom] = pick(r, [[1, 4], [1, 5], [2, 7], [1, 3], [3, 8], [3, 10], [2, 9]]); return { kind, top, bottom } }
    case 'geode': return { kind, divisor: pick(r, divisors(reach)), cost: amount(r, n * between(r, 0.4, 0.6)) }
    case 'pyrite': return { kind, side: Math.max(2, Math.round(Math.sqrt(n * between(r, 0.18, 0.4)))) }
    case 'obsidian': return { kind, cost: amount(r, n * between(r, 0.3, 0.5)) }
    case 'ice': { const power = pick(r, [4, 5, 6, 7, 8, 9, 10]); return { kind, power, times: Math.max(1, Math.round((n * between(r, 0.15, 0.4)) / power)) } }
  }
}
const makeWall = (r: Rng, kit: Kit, n: number, reach: number[]): [Barrier, Barrier, Barrier] => {
  // Two of these can stand side by side and still take some working out, so walls aren't always the same three.
  const bag = [...kit.stones, ...kit.stones.filter(k => k === 'marble' || k === 'geode' || k === 'sandstone' || k === 'ice')], out: Barrier[] = []
  const news = bag.filter(k => kit.fresh?.includes(k))
  if (news.length && r() < 0.7) { const k = pick(r, news); bag.splice(bag.indexOf(k), 1); out.push(makeStone(r, k, n, reach)) }
  while (out.length < 3) {
    const at = Math.floor(r() * bag.length)
    let s = makeStone(r, bag[at], n, reach)
    for (let i = 0; i < 20 && out.some(o => barrierLabel(o)[0] === barrierLabel(s)[0]); i++) s = makeStone(r, bag[at], n, reach)
    bag.splice(at, 1); out.push(s)
  }
  for (let i = 2; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out as [Barrier, Barrier, Barrier]
}

/** The order of a road: 12 obstacles, shuffled for each one. Gates are numbers, and get harder further along. */
export const makePlan = (r: Rng): (number | 'wall' | 'curve')[] => {
  const curves = r() < 0.35 ? 2 : 1, gates = 9 - curves
  const bag = [...Array<'gate'>(gates).fill('gate'), ...Array<'wall'>(3).fill('wall'), ...Array<'curve'>(curves).fill('curve')]
  for (;;) {
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]] }
    const row = bag.map(b => b[0]).join('')
    if (!/ww|cc|gggg|c$/.test(row)) break
  }
  let g = 0
  return bag.map(b => (b === 'gate' ? Math.floor((g++ * 4) / gates) : b))
}
/** The first two obstacles of a road, used to keep one road from starting like the last. */
export const opening = (road: Road) => road.stages.slice(0, 2).map(s => s.type === 'curve' ? s.field.answer.kind : `${s.type} ${s.options.map(o => o.kind).sort().join(' ')}`)
/** A new road that shares neither of its first two obstacles with the one just played. */
export const freshRoad = (seed: () => number, kit: Kit, last?: Road): Road => {
  let road = makeRoad(seed(), kit)
  for (let i = 0; last && i < 30 && opening(road).some((o, k) => o === opening(last)[k]); i++) road = makeRoad(seed(), kit)
  return road
}

/** Tries every route. Counts are deduplicated at each stage, which keeps it exact and quick. */
export const solve = (start: number, stages: Stage[]): Step[] => {
  // For each stage, every count it can leave you with, and the count and choice that led there.
  const from: Map<number, [number, number]>[] = []
  let front: Iterable<number> = [start]
  for (const s of stages) {
    const next = new Map<number, [number, number]>()
    for (const n of front)
      for (let c = 0; c < (s.type === 'curve' ? 1 : s.options.length); c++) {
        const after = apply(s, c, n)
        if (!next.has(after)) next.set(after, [n, c])
      }
    from.push(next); front = next.keys()
  }
  let after = -Infinity
  for (const n of front) if (n > after) after = n
  const steps: Step[] = []
  for (let i = stages.length - 1; i >= 0; i--) {
    const [before, c] = from[i].get(after)!
    steps.unshift({ label: stepLabel(stages[i], c), before, after, type: stages[i].type }); after = before
  }
  return steps
}

/** Always takes the biggest result on offer, and hits `curve` of the field. */
export const greedy = (r: Road, curve: number) => r.stages.reduce((n, s) => s.type === 'curve' ? apply(s, 0, n, curve)
  : Math.max(...s.options.map((_, c) => apply(s, c, n))), r.start)

/** Redraws until the numbers stay readable and careful play is enough to win. */
export const makeRoad = (seed: number, kit: Kit = BASE): Road => {
  for (let i = 0; ; i++) {
    const { bestCount, ...rest } = draft(seed, i, kit), last = i > 300
    if (!last && (bestCount <= 1200 || bestCount >= 40000)) continue
    const road: Road = { ...rest, seed, bestCount, best: [], monolith: nice(bestCount * 0.6) }
    // The quick check comes first. Searching for the best route is the slow part.
    if (!last && greedy(road, 0.7) < road.monolith) continue
    road.best = solve(road.start, road.stages)
    if (last || road.best.every(s => s.after < 40000 && Math.abs(s.after) < 5 * Math.max(8, Math.abs(s.before)))) {
      // Curve fields are slow to lay out and don't change the numbers, so only the road that is kept gets them.
      const r = rng(seed * 6151 + i), news = kit.curves.filter(c => kit.fresh?.includes(c))
      for (const s of road.stages) if (s.type === 'curve') s.field = makeField(r, pick(r, news.length ? news : kit.curves))
      return road
    }
  }
}

const NO_FIELD: Field = { answer: { kind: 'line', a: 0, b: 0, c: 0 }, stones: [], total: 0 }
const draft = (seed: number, attempt: number, kit: Kit) => {
  const r = rng(seed * 7919 + attempt * 104729)
  const start = 6 + Math.floor(r() * 15)
  const stages: Stage[] = []
  let reach = [start]
  for (const p of makePlan(r)) {
    const typical = reach[Math.floor((reach.length - 1) * 0.7)]
    const s: Stage = p === 'wall' ? { type: 'wall', options: makeWall(r, kit, typical, reach) }
      : p === 'curve' ? { type: 'curve', field: NO_FIELD }
      : { type: 'gate', options: makePair(r, kit, p, typical, reach[reach.length - 1]) }
    stages.push(s)
    const out = new Set<number>()
    for (const n of reach) for (let c = 0; c < (s.type === 'curve' ? 1 : s.options.length); c++) out.add(apply(s, c, n))
    reach = [...out].sort((a, b) => a - b)
    if (attempt <= 300 && reach[reach.length - 1] >= 40000) break // too big already, so it will be redrawn
  }
  return { start, stages, bestCount: reach[reach.length - 1] }
}
