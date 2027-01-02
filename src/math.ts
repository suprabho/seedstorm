// All the maths of a run lives here, so the road and the results screen can never disagree.
import { sumTo } from './notation'

export type Rng = () => number
export const rng = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]
export const shuffle = <T,>(r: Rng, a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export const between = (r: Rng, lo: number, hi: number) => lo + r() * (hi - lo)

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

/** `again` is set on a gate that does one sum several times: that sum, and how many times. */
export type Gate = { label: string; work?: string; kind: string; f: (n: number) => number; again?: { f: (n: number) => number; times: number } }
export type Barrier =
  | { kind: 'basalt'; cost: number }
  | { kind: 'sandstone'; percent: number; hits: number }
  | { kind: 'marble'; top: number; bottom: number }
  | { kind: 'geode'; divisor: number; cost: number }
  | { kind: 'pyrite'; side: number }
  | { kind: 'obsidian'; cost: number }
  | { kind: 'ice'; times: number; power: number }
  | { kind: 'halite'; side: number }
  | { kind: 'amber'; divisor: number; times: number }
export type CurveKind = 'line' | 'parabola' | 'sine'
export type Curve = { kind: CurveKind | 'arc'; a: number; b: number; c: number }
export type Field = { answer: Curve; stones: { x: number; y: number; target: boolean }[]; total: number }
export type Stage =
  | { type: 'gate'; options: [Gate, Gate] }
  | { type: 'wall'; options: [Barrier, Barrier, Barrier] }
  | { type: 'curve'; kind: CurveKind; seed: number } // its stones are laid when the troop arrives, from where it stands
export type Step = { label: string; before: number; after: number; type: Stage['type'] }
export type Road = { seed: number; start: number; stages: Stage[]; monolith: number; best: Step[]; bestCount: number; kit: Kit; practice?: string } // a practice road ends at one stone, and `monolith` is what that takes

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
    case 'halite': return b.side ** 3
    case 'amber': return b.times * remainder(n, b.divisor)
  }
}
/** A stone's label says what it does to the count, so whatever it takes has a minus in front. */
export const barrierLabel = (b: Barrier): [string, string] => {
  switch (b.kind) {
    case 'basalt': return [`− ${fmt(b.cost)}`, '']
    case 'sandstone': return [`− ${b.percent}%`, TIMES[b.hits]]
    case 'marble': return [`− ${b.top}/${b.bottom} of n`, '']
    case 'geode': return [`÷${b.divisor} free`, `or − ${fmt(b.cost)}`]
    case 'pyrite': return [`− ${b.side}²`, '']
    case 'obsidian': return ['prime free', `or − ${fmt(b.cost)}`]
    case 'ice': return [`− ${b.times} log₂ ${2 ** b.power}`, '']
    case 'halite': return [`− ${b.side}³`, '']
    case 'amber': return [`− (n mod ${b.divisor})`, `times ${fmt(b.times)}`]
  }
}
/** The sum shown after breaking through. */
export const barrierSum = (b: Barrier, n: number) => {
  const cost = barrierCost(b, n), left = equals(n - cost)
  if (cost === 0 && b.kind === 'obsidian') return `${fmt(n)} is prime: free`
  if (cost === 0 && b.kind === 'geode') return `${fmt(n)} ÷ ${b.divisor} is whole: free`
  if (b.kind === 'amber') return cost === 0 ? `${fmt(n)} mod ${b.divisor} = 0: free` : `${fmt(n)} − ${fmt(b.times)} × ${fmt(tidy(remainder(n, b.divisor)))} ${left}`
  if (b.kind === 'sandstone') return `${fmt(n)} × ${(1 - b.percent / 100).toFixed(2).replace(/0$/, '')}${['', '', '²', '³'][b.hits]} ${left}`
  if (b.kind === 'marble') return `${fmt(n)} − ${b.top}/${b.bottom} of ${inner(n)} ${left}`
  return `${fmt(n)} − ${b.kind === 'ice' ? `${b.times} × ${b.power}` : b.kind === 'pyrite' ? `${b.side}²` : b.kind === 'halite' ? `${b.side}³` : fmt(cost)} ${left}`
}
/** What is left over when n is divided by d. It runs from 0 up to d, below zero too, like the hours on a clock. */
export const remainder = (n: number, d: number) => n - d * Math.floor(n / d)
/** What a gate really gives. √ and log have no real answer for some counts, and then the count stays as it was. */
const through = (g: Gate, n: number) => { const x = g.f(n); return Number.isFinite(x) ? x : n }
/** Puts the count into a gate's label: "2(n + 5)" with −3 becomes "2(−3 + 5)", and "20 − n" becomes "20 − (−3)". */
export const substitute = (label: string, n: number) => {
  if (/^[+×]/.test(label)) return `${fmt(n)} ${label}`
  return label.replace(/(\d)?n(²)?/, (_, d, sq = '', at: number) => d ? `${d} × ${inner(n)}${sq}` : `${sq || (at && label[at - 1] !== '(') ? inner(n) : fmt(n)}${sq}`)
}
/** The count to begin with, then after each go. */
export const repeated = (f: (n: number) => number, times: number, n: number) => { const out = [n]; for (let i = 0; i < times; i++) out.push(f(out[i])); return out }
/** The sum shown after a gate. */
export const gateSum = (g: Gate, n: number) => {
  if (g.again) return repeated(g.again.f, g.again.times, n).map(x => fmt(tidy(x))).join(' → ')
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
export const wave = ({ kind, a, b, c }: Curve, x: number) =>
  kind === 'line' ? a * x + b : kind === 'parabola' ? a * (x - b) ** 2 + c : kind === 'arc' ? a * x * (x - b) + c : a * Math.sin(b * x) + c
const num = (n: number) => String(n).replace('-', '−')
const lead = (n: number) => (n === 1 ? '' : n === -1 ? '−' : num(n))
const tail = (n: number) => (n === 0 ? '' : n < 0 ? ` − ${-n}` : ` + ${n}`)
export type Slider = { key: 'a' | 'b' | 'c'; name: string; min: number; max: number; step: number }
export const CURVES: Record<Curve['kind'], { start: Curve; text: (k: Curve) => string; sliders: Slider[] }> = {
  line: { start: { kind: 'line', a: 0, b: 0, c: 0 }, text: k => (k.a === 0 ? `y = ${num(k.b)}` : `y = ${lead(k.a)}x${tail(k.b)}`),
    sliders: [{ key: 'a', name: 'slope', min: -1, max: 1, step: 0.25 }, { key: 'b', name: 'start', min: -4, max: 4, step: 0.5 }] },
  parabola: { start: { kind: 'parabola', a: 0.125, b: 2, c: 0 }, text: k => `y = ${lead(k.a)}(x${tail(-k.b)})²${tail(k.c)}`,
    sliders: [{ key: 'a', name: 'bend', min: -0.5, max: 0.5, step: 0.125 }, { key: 'b', name: 'turn at', min: 0, max: 8, step: 1 }, { key: 'c', name: 'shift', min: -4, max: 4, step: 0.5 }] },
  // The same parabola, written so that c is where it starts and b is where it comes back level with that.
  arc: { start: { kind: 'arc', a: 0.125, b: 8, c: 0 }, text: k => (k.a === 0 ? `y = ${num(k.c)}` : `y = ${lead(k.a)}x${k.b === 0 ? '²' : `(x − ${k.b})`}${tail(k.c)}`), sliders: [] },
  sine: { start: { kind: 'sine', a: 1, b: 0.5, c: 0 }, text: k => k.a === 0 ? `y = ${num(k.c)}` : `y = ${lead(k.a)} sin(${lead(k.b)}x)${tail(k.c)}`.replace('=  ', '= ').replace('− sin', '−sin'),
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
// ---- launching: on the road, a curve starts from where the troop stands ----
/** How far across the road one unit of y is, for each unit of x up it. Keeps the path the same width on screen however it bends. */
export const ASPECT = 44 / 34
/** Places a troop can launch from, in units of y. */
export const startAt = (y: number) => Math.max(-3.5, Math.min(3.5, Math.round(y * 2) / 2)) || 0
/** Half the width of the path. Troops fill an area, so four times as many cut a path twice as wide, up to 400. */
export const halfWidth = (n: number) => Math.min(0.6, Math.max(0.25, 0.03 * Math.sqrt(Math.abs(n))))
/** A stone breaks when the edge of the path is well into it. */
export const reachOf = (n: number) => halfWidth(n) + 0.3
const steps = (lo: number, hi: number, by: number) => Array.from({ length: Math.round((hi - lo) / by) + 1 }, (_, i) => lo + i * by)
/** The tallest wave on offer. From near the edge, a wave can swing right across the road. */
const tall = (from: number) => (Math.abs(from) > 2 ? 6 : 4)
/** Straight ahead, and what can be changed about it. The start itself is fixed by where the troop is. */
export const launchFrom = (kind: CurveKind, from: number): { start: Curve; sliders: Slider[] } =>
  kind === 'line' ? { start: { kind, a: 0, b: from, c: 0 }, sliders: [{ key: 'a', name: 'slope', min: -1, max: 1, step: 0.125 }] }
    : kind === 'sine' ? { start: { kind, a: 0, b: 1, c: from }, sliders: [{ key: 'a', name: 'height', min: -tall(from), max: tall(from), step: 0.5 }, { key: 'b', name: 'ripples', min: 0.25, max: 1.25, step: 0.125 }] }
    : { start: { kind: 'arc', a: 0, b: 8, c: from }, sliders: [{ key: 'a', name: 'bend', min: -0.5, max: 0.5, step: 0.125 }, { key: 'b', name: 'level at', min: 0, max: 14, step: 1 }] }
/** Every curve worth finding from this start: on the road all the way, and never nearly flat. */
export const answersFrom = (kind: CurveKind, from: number): Curve[] => {
  const all: Curve[] = kind === 'line' ? steps(-1, 1, 0.125).map(a => ({ kind, a, b: from, c: 0 }))
    : kind === 'sine' ? steps(-tall(from), tall(from), 0.5).flatMap(a => steps(0.25, 1.25, 0.125).map(b => ({ kind, a, b, c: from })))
    : steps(-0.5, 0.5, 0.125).flatMap(a => steps(4, 12, 1).map(b => ({ kind: 'arc' as const, a, b, c: from })))
  const good = all.filter(k => { const ys = steps(0, 7.75, 0.25).map(x => wave(k, x)); return Math.max(...ys.map(Math.abs)) <= 3.9 && Math.max(...ys) - Math.min(...ys) > (kind === 'line' ? 1.8 : 2.2) })
  // Near the edge only gentle waves stay on the road. Anywhere else, ask for real ripples.
  const wavy = good.filter(k => k.kind === 'sine' && k.b >= 0.75)
  return wavy.length ? wavy : good
}
/** Where the path stops: the top of the field, or the edge of the road if the curve leaves it first. Otherwise a wild zigzag would clear everything. */
export const EDGE = 4.2
export const endOf = (k: Curve) => { for (let x = 0; x < FIELD_LENGTH; x += 0.05) if (Math.abs(wave(k, x)) > EDGE) return x; return FIELD_LENGTH }
export const touches = (k: Curve, p: { x: number; y: number }, reach: number, end = endOf(k)) => {
  for (let x = Math.max(0, p.x - reach); x <= Math.min(end, p.x + reach); x += 0.02)
    if (Math.hypot((x - p.x) * ASPECT, wave(k, x) - p.y) <= reach) return true
  return false
}
export const share = (f: Field, k: Curve, reach: number) => Math.min(1, Math.round((f.stones.filter(s => touches(k, s, reach)).length / f.total) * 100) / 100)

/** Lays stones along a hidden curve that starts from the troop, so there is always a way to hit all of them, then a few beside it that only a wide troop reaches, then scatters more. */
export const makeField = (r: Rng, kind: CurveKind, from: number): Field => {
  const answer = pick(r, answersFrom(kind, from))
  const stones: Field['stones'] = Array.from({ length: 12 }, (_, i) => {
    const x = 0.3 + (i * 7.4) / 11
    return { x, y: wave(answer, x), target: true }
  })
  for (let tries = 0, by = 0; by < 4 && tries < 60; tries++) {
    const x = between(r, 0.8, 7.2), slope = (wave(answer, x + 0.01) - wave(answer, x - 0.01)) / 0.02 / ASPECT, d = (r() < 0.5 ? -0.8 : 0.8) / Math.hypot(1, slope)
    const p = { x: x - (d * slope) / ASPECT, y: wave(answer, x) + d, target: false }
    if (p.x > 0.5 && p.x < 7.7 && Math.abs(p.y) <= 3.9 && !touches(answer, p, 0.7) && touches(answer, p, reachOf(1e6)) && stones.every(s => s.target || Math.hypot((s.x - p.x) * ASPECT, s.y - p.y) > 1.2)) { stones.push(p); by++ }
  }
  for (let tries = 0; stones.length < 20 && tries < 400; tries++) {
    const p = { x: between(r, 0.3, 7.7), y: between(r, -3.5, 3.5), target: false }
    if (stones.every(s => Math.hypot(s.x - p.x, s.y - p.y) > 0.95) && !touches(answer, p, reachOf(0))) stones.push(p)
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
    case 'sum': {
      // 1 + 2 + … + k is k(k + 1)/2. Past 20, k goes up in tens so the sum can still be done in your head.
      const k0 = Math.max(3, Math.round(Math.sqrt(2 * n * (g - 1)))), k = k0 > 20 ? Math.round(k0 / 10) * 10 : k0, v = (k * (k + 1)) / 2
      return { kind, label: `n + ${sumTo(k)}`, work: `n + ${fmt(v)}`, f: x => x + v }
    }
    case 'binary': {
      // Only the first four digits can be ones, which keeps long numbers readable.
      const want = Math.max(4, n * (g - 1)), by = 2 ** Math.max(0, Math.floor(Math.log2(want)) - 3), v = Math.round(want / by) * by
      return { kind, label: `n + ${v.toString(2)}₂`, work: `n + ${fmt(v)}`, f: x => x + v }
    }
    case 'again': {
      // Halving and adding k pulls every count towards 2k. Doubling and taking k away pushes them apart.
      const times = pick(r, [2, 2, 3]), grow = times === 2 && r() < 0.4, k = nice(grow ? ((4 - g) * n) / 3 : ((g - 0.5 ** times) * n) / (2 - 2 * 0.5 ** times))
      const f = grow ? (x: number) => 2 * x - k : (x: number) => x / 2 + k
      return { kind, label: `${grow ? `2n − ${fmt(k)}` : `n/2 + ${fmt(k)}`}, ${TIMES[times]}`, f: x => repeated(f, times, x)[times], again: { f, times } }
    }
    default: { const k = nice((g * n) / Math.log2(n)); return { kind, label: `${fmt(k)} log₂ n`, f: x => k * Math.log2(x) } }
  }
}
const TIERS = [
  ['add', 'times', 'timesAdd', 'addTimes', 'less', 'percent', 'half', 'binary'],
  ['add', 'times', 'percent', 'timesAdd', 'addTimes', 'half', 'choose', 'less', 'sum', 'binary', 'again'],
  ['timesAdd', 'addTimes', 'square', 'root', 'percent', 'from', 'power', 'slope', 'choose', 'less', 'sum', 'again'],
  ['square', 'root', 'from', 'log', 'addTimes', 'half', 'integral', 'slope', 'power'],
]
/** What the road can use. Buildings in the town add to it. */
export type Kit = { gates: string[]; stones: Barrier['kind'][]; curves: CurveKind[]; fresh?: string[] }
export const BASE: Kit = { gates: ['add', 'times', 'timesAdd', 'addTimes', 'less'], stones: ['basalt', 'marble', 'geode'], curves: ['line', 'parabola'] }
export const makePair = (r: Rng, kit: Kit, tier: number, n: number, most: number): [Gate, Gate] => {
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
export const makeStone = (r: Rng, kind: Barrier['kind'], n: number, reach: number[]): Barrier => {
  switch (kind) {
    case 'basalt': return { kind, cost: amount(r, n * between(r, 0.2, 0.4)) }
    case 'sandstone': { const hits = pick(r, [2, 3]); return { kind, hits, percent: pick(r, hits === 2 ? [10, 15, 20] : [10, 15]) } }
    case 'marble': { const [top, bottom] = pick(r, [[1, 4], [1, 5], [2, 7], [1, 3], [3, 8], [3, 10], [2, 9]]); return { kind, top, bottom } }
    case 'geode': return { kind, divisor: pick(r, divisors(reach)), cost: amount(r, n * between(r, 0.4, 0.6)) }
    case 'pyrite': return { kind, side: Math.max(2, Math.round(Math.sqrt(n * between(r, 0.18, 0.4)))) }
    case 'obsidian': return { kind, cost: amount(r, n * between(r, 0.3, 0.5)) }
    case 'ice': { const power = pick(r, [4, 5, 6, 7, 8, 9, 10]); return { kind, power, times: Math.max(1, Math.round((n * between(r, 0.15, 0.4)) / power)) } }
    case 'halite': return { kind, side: Math.max(2, Math.round(Math.cbrt(n * between(r, 0.18, 0.4)))) }
    case 'amber': { const divisor = pick(r, divisors(reach)); return { kind, divisor, times: nice((n * between(r, 0.4, 0.7)) / (divisor - 1)) } }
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
export const opening = (road: Road) => road.stages.slice(0, 2).map(s => s.type === 'curve' ? s.kind : `${s.type} ${s.options.map(o => o.kind).sort().join(' ')}`)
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
export const greedy = (r: Pick<Road, 'start' | 'stages'>, curve: number) => r.stages.reduce((n, s) => s.type === 'curve' ? apply(s, 0, n, curve)
  : Math.max(...s.options.map((_, c) => apply(s, c, n))), r.start)

/** Redraws until the numbers stay readable and careful play is enough to win. */
export const makeRoad = (seed: number, kit: Kit = BASE): Road => {
  for (let i = 0; ; i++) {
    const { bestCount, ...rest } = draft(seed, i, kit), last = i > 300
    if (!last && (bestCount <= 1200 || bestCount >= 40000)) continue
    const road: Road = { ...rest, seed, kit, bestCount, best: [], monolith: nice(bestCount * 0.6) }
    // The quick check comes first. Searching for the best route is the slow part.
    if (!last && greedy(road, 0.7) < road.monolith) continue
    road.best = solve(road.start, road.stages)
    if (last || road.best.every(s => s.after < 40000 && Math.abs(s.after) < 5 * Math.max(8, Math.abs(s.before)))) {
      const r = rng(seed * 6151 + i), news = kit.curves.filter(c => kit.fresh?.includes(c))
      for (const s of road.stages) if (s.type === 'curve') { s.kind = pick(r, news.length ? news : kit.curves); s.seed = Math.floor(r() * 1e9) }
      return road
    }
  }
}

const draft = (seed: number, attempt: number, kit: Kit) => {
  const r = rng(seed * 7919 + attempt * 104729)
  const start = 6 + Math.floor(r() * 15)
  const stages: Stage[] = []
  let reach = [start]
  for (const p of makePlan(r)) {
    const typical = reach[Math.floor((reach.length - 1) * 0.7)]
    const s: Stage = p === 'wall' ? { type: 'wall', options: makeWall(r, kit, typical, reach) }
      : p === 'curve' ? { type: 'curve', kind: 'line', seed: 0 }
      : { type: 'gate', options: makePair(r, kit, p, typical, reach[reach.length - 1]) }
    stages.push(s)
    const out = new Set<number>()
    for (const n of reach) for (let c = 0; c < (s.type === 'curve' ? 1 : s.options.length); c++) out.add(apply(s, c, n))
    reach = [...out].sort((a, b) => a - b)
    if (attempt <= 300 && reach[reach.length - 1] >= 40000) break // too big already, so it will be redrawn
  }
  return { start, stages, bestCount: reach[reach.length - 1] }
}
