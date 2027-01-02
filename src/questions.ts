import { CURVES, choose, makeCurve, rng, wave, type Curve, type CurveKind, type Rng } from './math'
import { notLately } from './deck'
import type { BuildingId } from './town'
import * as P from './pictures'

/** `why` is the worked answer. `check` tests an answer in a different way from how it was made, for the test suite. */
type Base = { ask: string; why: string; figure?: Figure; picture?: P.Picture }
/** Matrices and vectors, each a list of rows, drawn one after the other under the question. `sought` is the row of their product that is asked for. */
export type Figure = { grids: number[][][]; sought?: number }
export type Question =
  | (Base & { kind: 'number'; answer: number; unit?: string; check: (x: number) => boolean })
  | (Base & { kind: 'choice'; options: string[]; answer: number; value?: (option: string) => boolean })
  | (Base & { kind: 'order'; items: string[]; answer: string[]; values: Record<string, number> })
  | (Base & { kind: 'graph'; target: Curve })
type Make = (r: Rng, level: number) => Question

const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
const pick = <T,>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
const mix = <T,>(r: Rng, xs: readonly T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const f = (n: number) => n.toLocaleString('en').replace('-', '−')
const sup = (n: number) => String(n).replace(/./g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b))
/** "3x² − x + 4" from [3, −1, 4] and the powers that go with them. */
const poly = (terms: [number, string][]) => terms.filter(([k]) => k !== 0).map(([k, x], i) => {
  const size = Math.abs(k), body = x && size === 1 ? x : `${f(size)}${x}`
  return i ? (k < 0 ? ` − ${body}` : ` + ${body}`) : k < 0 ? `−${body}` : body
}).join('') || '0'
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
const frac = (a: number, b: number) => { const g = gcd(a, b); return b / g === 1 ? String(a / g) : `${a / g}/${b / g}` }
const val = (s: string) => { const [a, b] = s.split('/').map(Number); return b ? a / b : a }
const number = (ask: string, answer: number, why: string, check: (x: number) => boolean, unit?: string, figure?: Figure): Question => ({ kind: 'number', ask, answer, why, check, unit, figure })
const choice = (r: Rng, ask: string, right: string, wrong: string[], why: string, value?: (o: string) => boolean): Question => {
  const options = mix(r, [right, ...[...new Set(wrong)].filter(w => w !== right).slice(0, 3)])
  return { kind: 'choice', ask, options, answer: options.indexOf(right), why, value }
}
const order = (r: Rng, ask: string, values: Record<string, number>, why: string): Question => {
  const answer = Object.keys(values).sort((a, b) => values[a] - values[b])
  let items = mix(r, answer)
  while (items.join() === answer.join()) items = mix(r, answer)
  return { kind: 'order', ask, items, answer, values, why }
}
const graph = (r: Rng, kind: CurveKind, why: (k: Curve) => string): Question => { const target = makeCurve(r, kind); return { kind: 'graph', ask: 'Match the dotted curve.', target, why: why(target) } }
const drawn = (picture: P.Picture, q: Question): Question => ({ ...q, picture })

/** Where a rule takes you: times `m`, then add `b`, over and over. The start comes first. */
const follow = (a: number, m: number, b: number, goes: number) => { const s = [a]; for (let i = 0; i < goes; i++) s.push(s[i] * m + b); return s }
/** "× 2 + 3", or only the part that does something. */
const rule = (m: number, b: number) => [m === 1 ? '' : `× ${m}`, b === 0 ? '' : b < 0 ? `− ${f(-b)}` : `+ ${f(b)}`].filter(Boolean).join(' ')

export const QUESTIONS: Record<BuildingId, Make[]> = {
  granary: [
    (r, l) => {
      const [a, b] = pick(r, l === 1 ? [[1, 4], [2, 3], [3, 4], [2, 5]] : [[3, 8], [5, 6], [4, 9], [7, 12], [5, 8]]), n = b * int(r, 4, l * 12)
      return drawn(P.share(a, b, n), number(`What is ${a}/${b} of ${f(n)}?`, (n / b) * a, `Split ${f(n)} into ${b} equal parts of ${f(n / b)}. Take ${a}: ${f((n / b) * a)}.`, x => x * b === n * a))
    },
    (r, l) => {
      const p = pick(r, l === 1 ? [10, 20, 25, 50] : l === 2 ? [15, 30, 35, 45] : [12, 18, 32, 65]), n = 100 * int(r, 1, 3 * l), y = n + (n * p) / 100
      return drawn(P.growBy(n, p), number(`A store of ${f(n)} grows by ${p}%. How many now?`, y, `${p}% of ${f(n)} is ${f((n * p) / 100)}. Add it on: ${f(y)}. In one step, that's × ${1 + p / 100}.`, x => near(x / n, 1 + p / 100)))
    },
    (r, l) => {
      const p = pick(r, [10, 20, 30, 50]), n = 100 * int(r, 2, 3 + 3 * l), y = (n * (100 - p) ** 2) / 1e4
      return drawn(P.loseTwice(n, p), number(`You have ${f(n)}. You lose ${p}%, then ${p}% of what's left. How many remain?`, y, `Losing ${p}% is × ${(100 - p) / 100}. Doing it twice is × ${(100 - p) / 100}² = ${(100 - p) ** 2 / 1e4}. So ${f(n)} becomes ${f(y)}.`, x => { const once = n - (n * p) / 100; return near(x, once - (once * p) / 100) }))
    },
    (r, l) => {
      const p = pick(r, l < 3 ? [20, 25, 50] : [15, 35, 60]), n = 20 * int(r, 2, 6 * l), y = (n * (100 + p)) / 100
      return drawn(P.undoGrowth(n, p), number(`After growing by ${p}%, there are ${f(y)}. How many were there before?`, n, `Growing by ${p}% is × ${1 + p / 100}, so undo it: ${f(y)} ÷ ${1 + p / 100} = ${f(n)}. Taking ${p}% off ${f(y)} would remove too much.`, x => near(x + (x * p) / 100, y)))
    },
    (r, l) => {
      const a = int(r, 2, 12), b = int(r, 3, 9), c = int(r, 2, 8), d = int(r, 2, 5)
      if (l === 1) return drawn(P.addRows(a, b, c), number(`${a} + ${b} × ${c} = ?`, a + b * c, `Multiply first: ${b} × ${c} = ${b * c}. Then add ${a}: ${a + b * c}.`, x => (x - a) / b === c))
      return drawn(P.lessSquare(d, a + b, c, `${a} + ${b}`), number(`${d}(${a} + ${b}) − ${c}² = ?`, d * (a + b) - c * c, `Brackets first: ${a + b}. The power: ${c}² = ${c * c}. Then ${d} × ${a + b} − ${c * c} = ${f(d * (a + b) - c * c)}.`, x => (x + c * c) / d - b === a))
    },
    (r, l) => {
      const pool = mix(r, l === 1 ? ['1/2', '1/3', '3/4', '2/3', '1/4'] : ['3/5', '5/8', '2/3', '4/7', '5/9', '7/12', '3/4']).slice(0, l === 1 ? 3 : 4)
      const values = Object.fromEntries(pool.map(s => [s, val(s)]))
      return drawn(P.inOrder(pool.slice().sort((a, b) => val(a) - val(b))), order(r, 'Put these in order, smallest first.', values, `As decimals: ${pool.slice().sort((a, b) => val(a) - val(b)).map(s => `${s} ≈ ${val(s).toFixed(2)}`).join(', ')}.`))
    },
    // Below zero
    (r, l) => {
      const a = int(r, 2, 6 + 4 * l), b = a + int(r, 1, 5 + 4 * l), c = int(r, 2, 4 + l)
      if (l === 1) return drawn(P.takeAway(a, b), number(`You have ${a} and lose ${b}. What is ${a} − ${b}?`, a - b, `Taking ${a} gets you to 0. There are ${b - a} still to take, so you land on ${f(a - b)}.`, x => x + b === a))
      return r() < 0.5
        ? drawn(P.takeNegative(a, b), number(`${f(-a)} − (${f(-b)}) = ?`, b - a, `Taking away a negative is adding: ${f(-a)} + ${b} = ${b - a}.`, x => x - b === -a))
        : drawn(P.flipHops(c, b - a), number(`${f(-c)} × (${a} − ${b}) = ?`, c * (b - a), `Brackets first: ${a} − ${b} = ${f(a - b)}. A negative times a negative is positive: ${c * (b - a)}.`, x => x / -c === a - b))
    },
    // Decimals
    (r, l) => {
      const t = int(r, 2, l === 1 ? 9 : 19) * 2 + 1, m = pick(r, l === 1 ? [1.5, 2.5] : [0.4, 1.2, 2.5]), n = l === 1 ? t : t / 2, y = Math.round(n * m * 100) / 100
      if (l === 3) { const a = int(r, 11, 49) / 10, b = int(r, 51, 95) / 10, d = Math.round((a - b) * 10) / 10; return drawn(P.takeAway(a, b, 1), number(`${a} − ${b} = ?`, d, `${b} is bigger, so the answer is below zero. ${b} − ${a} = ${f(-d)}, which makes it ${f(d)}.`, x => near(x + b, a))) }
      return drawn(P.timesDecimal(n, m), number(`What is ${f(n)} × ${m}?`, y, `Work it out as ${f(n)} × ${f(m * 10)} = ${f(n * m * 10)}, then divide by 10: ${f(y)}.`, x => near(x / m, n)))
    },
    (r, l) => {
      const [a, b] = pick(r, l === 1 ? [[1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [3, 10], [7, 10]] : [[1, 8], [3, 8], [5, 8], [7, 8], [7, 20], [9, 20], [13, 20], [9, 25], [17, 40]]), y = (a / b) * 100
      return drawn(P.asPercent(a, b), number(`What is ${a}/${b} as a percentage?`, y, `Per cent means out of 100. ${a} ÷ ${b} = ${a / b}, and × 100 gives ${y}%.`, x => near((x / 100) * b, a), '%'))
    },
    (r, l) => {
      const [a, b] = pick(r, l === 1 ? [[2, 3], [2, 5], [3, 4], [3, 5]] : [[4, 5], [3, 7], [5, 6], [4, 7], [5, 8]]), k = l === 3 ? 2 : 1, n = k * b + a
      return drawn(P.addFractions(k, a, b), choice(r, `${k}/${a} + 1/${b} = ?`, frac(n, a * b), [frac(k + 1, a + b), frac(n + 1, a * b), frac(1, a * b), frac(n - 2, a * b), `1/${a + b}`].filter(o => !near(val(o), n / (a * b))), `Use a shared bottom, ${a * b}: ${k * b}/${a * b} + ${a}/${a * b} = ${n}/${a * b}${gcd(n, a * b) > 1 ? `, which is ${frac(n, a * b)}` : ''}. Adding the bottoms doesn't work, because the pieces are different sizes.`, o => near(val(o) - 1 / b, k / a)))
    },
    (r, l) => {
      const [a, b] = pick(r, l === 1 ? [[1, 2], [1, 3], [2, 3]] : [[2, 5], [3, 4], [3, 5], [4, 7]]), k = int(r, 3, 5 + 5 * l)
      return drawn(P.ratio(a, b, k), number(`Two villages share ${f((a + b) * k)} sacks in the ratio ${a} : ${b}. How many does the larger share have?`, b * k, `There are ${a} + ${b} = ${a + b} parts, and each is ${f((a + b) * k)} ÷ ${a + b} = ${k}. The larger share is ${b} × ${k} = ${f(b * k)}.`, x => ((a + b) * k - x) * b === x * a))
    },
    (r, l) => {
      const prime = (n: number) => n > 1 && Array.from({ length: n - 2 }, (_, i) => i + 2).every(d => n % d), hi = l === 1 ? 40 : l === 2 ? 70 : 130
      const odd = Array.from({ length: hi }, (_, i) => i + 5).filter(n => n % 2), p = pick(r, odd.filter(prime)), no = mix(r, odd.filter(n => !prime(n) && n % 5)).slice(0, 3)
      return drawn(P.rectangles(p, no), choice(r, 'Which of these is a prime number?', String(p), no.map(String), `Only 1 and ${p} divide ${p}. The others break up: ${no.map(n => { const d = [3, 7, 11].find(d => n % d === 0)!; return `${n} = ${d} × ${n / d}` }).join(', ')}.`, o => prime(+o)))
    },
  ],
  aqueduct: [
    (r, l) => {
      const m = pick(r, l === 1 ? [1, 2, 3, 4] : [-4, -3, -2, 2, 3, 5]), x = int(r, l === 1 ? 0 : -4, 3), w = int(r, 2, 5), y = int(r, l === 1 ? 0 : -6, 9)
      return drawn(P.slopeBetween(x, y, w, m), number(`A channel runs from (${f(x)}, ${f(y)}) to (${f(x + w)}, ${f(y + m * w)}). What is its slope?`, m, `Slope is rise ÷ run. The rise is ${f(m * w)}, the run is ${w}, so the slope is ${f(m)}.`, s => y + s * w === y + m * w))
    },
    (r, l) => {
      const a = int(r, 2, 4 * l), b = pick(r, [-9, -5, -3, 2, 4, 7]), x = int(r, l === 1 ? 2 : -5, 9)
      return drawn(P.readLine(a, b, x), number(`y = ${poly([[a, 'x'], [b, '']])}. What is y when x = ${f(x)}?`, a * x + b, `${a} × ${f(x)} = ${f(a * x)}, then ${b < 0 ? `take away ${-b}` : `add ${b}`}: ${f(a * x + b)}.`, y => near((y - b) / a, x)))
    },
    (r, l) => {
      const m = pick(r, l === 1 ? [0.5, 1.5, 2.5] : [-2.5, -1.5, -0.5, 0.25, -0.75]), w = pick(r, [4, 8]), y = int(r, 0, 6)
      return drawn(P.slopeBetween(0, y, w, m), number(`A line goes through (0, ${y}) and (${w}, ${f(y + m * w)}). What is its slope, as a decimal?`, m, `The rise is ${f(m * w)} and the run is ${w}. ${f(m * w)} ÷ ${w} = ${f(m)}.`, s => near(y + s * w, y + m * w)))
    },
    r => graph(r, 'line', k => `At x = 0 the line sits at ${f(k.b)}, so b = ${f(k.b)}. Each step of 1 in x changes y by ${f(k.a)}, so a = ${f(k.a)}.`),
    (r, l) => {
      const p = int(r, l === 1 ? 1 : -6, 5), q = int(r, p + 1, p + 7), b = -(p + q), c = p * q
      return drawn(P.crossings(x => x * x + b * x + c, [p, q], [p - 1.5, q + 1.5]), number(`${poly([[1, 'x²'], [b, 'x'], [c, '']])} = 0 has two solutions. What is the larger one?`, q, `Find two numbers that add to ${f(p + q)} and multiply to ${f(c)}: they are ${f(p)} and ${f(q)}. The larger is ${f(q)}.`, x => x * x + b * x + c === 0 && -b - x <= x))
    },
    (r, l) => {
      const h = int(r, 1, 3 + l), k = int(r, -5, 9)
      if (l === 1) return drawn(P.turning(x => (x - h) ** 2 + k + 6, h, 'y'), number(`y = (x − ${h})² + ${k + 6}. What is the smallest y can be?`, k + 6, `A square is never below 0, and it is 0 when x = ${h}. So y is at least ${k + 6}.`, y => Math.min(...Array.from({ length: 401 }, (_, i) => (i / 10 - 20 - h) ** 2 + k + 6)) === y))
      return drawn(P.turning(x => x * x - 2 * h * x + k, h, 'x'), number(`At which x is y = ${poly([[1, 'x²'], [-2 * h, 'x'], [k, '']])} lowest?`, h, `Complete the square: y = (x − ${h})² ${k - h * h < 0 ? '−' : '+'} ${Math.abs(k - h * h)}. It is lowest when x = ${h}.`, x => [-1, 1].every(d => (x + d) ** 2 - 2 * h * (x + d) > x * x - 2 * h * x)))
    },
    r => graph(r, 'parabola', k => `It turns at x = ${f(k.b)}, where y = ${f(k.c)}. One step either side of that, y changes by ${f(k.a)}, so a = ${f(k.a)}.`),
    (r, l) => {
      const x = int(r, 2, 6 + 3 * l), y = int(r, l === 1 ? 1 : -6, x - 1), k = l === 3 ? 2 : 1
      return drawn(P.twoLines(t => k * x + y - k * t, t => t - x + y, x, [0, x + 3]), number(`${k === 1 ? '' : k}x + y = ${f(k * x + y)} and x − y = ${f(x - y)}. What is x?`, x, `Add the two lines and y disappears: ${k + 1}x = ${f((k + 1) * x)}. So x = ${x}.`, v => { const w = v - (x - y); return k * v + w === k * x + y }))
    },
    (r, l) => {
      const a = int(r, 1, 6), b = l === 1 ? int(r, 1, 6) : -int(r, 1, 6), show = (s: number, p: number) => poly([[1, 'x²'], [s, 'x'], [p, '']]), br = (n: number) => `(x ${n < 0 ? '−' : '+'} ${Math.abs(n)})`
      return drawn(P.areaModel(a, b), choice(r, `Multiply out ${br(a)}${br(b)}.`, show(a + b, a * b), mix(r, [show(a * b, a + b), show(a + b, -a * b), show(a - b, a * b), show(a + b + 1, a * b), show(a + b, a * b + 2)]), `Each part times each part: the x terms are ${poly([[a, 'x']])} and ${poly([[b, 'x']])}, which add to ${poly([[a + b, 'x']])}. The last term is ${f(a)} × ${f(b)} = ${f(a * b)}.`))
    },
    (r, l) => {
      const n = int(r, 0, 2), h = l === 1 ? 0 : pick(r, [-3, -2, -1, 1, 2, 3]), k = n === 1 ? 0 : int(r, 1, 5) ** 2 * (n ? -1 : 1), c = h * h + k, words = ['None', 'One', 'Two', 'Three'], d = 4 * h * h - 4 * c
      return drawn(P.crossings(x => x * x - 2 * h * x + c, n === 2 ? [h - Math.sqrt(-k), h + Math.sqrt(-k)] : n ? [h] : [], [h - 3 - (n === 2 ? Math.sqrt(-k) : 0), h + 3 + (n === 2 ? Math.sqrt(-k) : 0)]), choice(r, `How many times does y = ${poly([[1, 'x²'], [-2 * h, 'x'], [c, '']])} touch or cross the x-axis?`, words[n], words, `Here b² − 4ac = ${f(d)}. ${n === 2 ? 'It is above 0, so the curve crosses twice' : n ? 'It is exactly 0, so the curve just touches once' : 'It is below 0, so the curve never gets there'}.`, () => (d > 0 ? 2 : d === 0 ? 1 : 0) === n))
    },
    (r, l) => {
      const m = int(r, 2, 6), b = int(r, 1, 9), square = l > 1 && r() < 0.6, line = (s: string, c: number) => `y = ${s}x + ${c}`, right = line(square ? `−1/${m} ` : String(m), b + 2)
      return drawn(P.twoSlopes(t => m * t + b, t => (square ? -t / m : m * t) + b + 2, b + 1), choice(r, `Which line is ${square ? 'at right angles' : 'parallel'} to y = ${m}x + ${b}?`, right, mix(r, [line(`−${m}`, b), line(`1/${m} `, b), line(String(m + 1), b), square ? line(String(m), b + 2) : line(`−1/${m} `, b + 2)]), square ? `Lines at right angles have slopes that multiply to −1. ${m} × −1/${m} = −1.` : `Parallel lines have the same slope, here ${m}. Only where they cross the y-axis differs.`))
    },
  ],
  orchard: [
    (r, l) => {
      const [b, k] = pick(r, l === 1 ? [[2, 1], [10, 1], [2, 2], [5, 1], [4, 1], [10, 2]] : [[2, 2], [10, 2], [5, 1], [4, 1], [10, 3], [2, 3], [5, 2]]), s = l === 3 ? pick(r, [3, 6, 7]) : 1, y = Math.round((s / b ** k) * 1000) / 1000
      return number(`${s === 1 ? '' : `${s} × `}${b}⁻${sup(k)} = ? Answer as a decimal.`, y, `A negative power means divide: ${b}⁻${sup(k)} = 1/${b ** k}. So the answer is ${s} ÷ ${b ** k} = ${f(y)}.`, x => near(x * b ** k, s))
    },
    (r, l) => {
      const b = l === 1 ? 2 : pick(r, l === 2 ? [2, 3, 10] : [2, 3, 4, 5]), k = b === 2 ? int(r, 3, 6 + l) : int(r, 2, b === 10 ? 6 : 4), low = '₀₁₂₃₄₅₆₇₈₉', sub = String(b).replace(/./g, d => low[+d])
      return number(`log${sub} ${f(b ** k)} = ?`, k, `It asks: ${b} to what power is ${f(b ** k)}? ${b}${sup(k)} = ${f(b ** k)}, so the answer is ${k}.`, x => b ** x === b ** k)
    },
    (r, l) => {
      const s = int(r, 2, 9), k = int(r, 3, 4 + l), t = pick(r, [2, 3, 5])
      return drawn(P.growth(s, 2, k, i => i * t), number(`${s} trees double every ${t} years. How many are there after ${k * t} years?`, s * 2 ** k, `${k * t} ÷ ${t} = ${k} doublings, and 2${sup(k)} = ${2 ** k}. So ${s} × ${2 ** k} = ${f(s * 2 ** k)}.`, x => { let n = s; for (let i = 0; i < k; i++) n += n; return n === x }))
    },
    (r, l) => {
      const p = pick(r, l === 1 ? [10, 50] : [10, 20, 30]), n = 100 * int(r, 1, 5), t = l === 3 && p === 10 ? 3 : 2, m = t === 3 ? n * 10 : n, y = Math.round(m * (1 + p / 100) ** t)
      return drawn(P.growth(m, 1 + p / 100, t, i => (i ? `Year ${i}` : 'Now')), number(`An orchard of ${f(m)} grows ${p}% a year. How many trees after ${t} years?`, y, `Each year is × ${1 + p / 100}. Over ${t} years: ${f(m)} × ${1 + p / 100}${sup(t)} = ${f(y)}. Growth builds on growth.`, x => { let n = m; for (let i = 0; i < t; i++) n += (n * p) / 100; return near(n, x) }))
    },
    (r, l) => {
      const x = int(r, 3, 6 + l), c = l === 1 ? 1 : pick(r, [3, 5, 6])
      return drawn(P.powersUpTo(x), number(`${c === 1 ? '' : `${c} × `}2ˣ = ${f(c * 2 ** x)}. What is x?`, x, `${c === 1 ? '' : `Divide by ${c}: 2ˣ = ${f(2 ** x)}. `}2${sup(x)} = ${f(2 ** x)}, so x = ${x}.`, y => c * 2 ** y === c * 2 ** x))
    },
    (r, l) => {
      const a = int(r, 1, 5), q = pick(r, l === 1 ? [2, 3] : [3, 4, 5]), s = [0, 1, 2, 3].map(i => a * q ** i)
      return drawn(P.next([...s, a * q ** 4]), number(`What comes next? ${s.map(f).join(', ')}, …`, a * q ** 4, `Each number is ${q} times the one before. ${f(s[3])} × ${q} = ${f(a * q ** 4)}.`, x => x / s[3] === s[3] / s[2]))
    },
    (r, l) => {
      const pool: [string, number][] = l === 1 ? [['2⁵', 32], ['5²', 25], ['3³', 27], ['10¹', 10], ['4³', 64]] : [['2¹⁰', 1024], ['10³', 1000], ['3⁶', 729], ['5⁴', 625], ['6⁴', 1296], ['7³', 343]]
      const some = mix(r, pool).slice(0, l === 1 ? 3 : 4)
      return drawn(P.heights(some.slice().sort((a, b) => a[1] - b[1])), order(r, 'Put these in order, smallest first.', Object.fromEntries(some), some.slice().sort((a, b) => a[1] - b[1]).map(([s, v]) => `${s} = ${f(v)}`).join(', ') + '.'))
    },
    (r, l) => {
      const a = int(r, 2, 5), b = int(r, 2, 5) + 1, kind = l === 1 ? 0 : int(r, 0, 2), top = a + b, [ask, n, why] = ([
        [`x${sup(a)} × x${sup(b)}`, a + b, `${a} x's times ${b} more x's makes ${a + b} of them, so add the powers.`],
        [`(x${sup(a)})${sup(b)}`, a * b, `That is ${b} groups of ${a} x's, so multiply the powers: ${a * b}.`],
        [`x${sup(top)} ÷ x${sup(a)}`, b, `${a} of the ${top} x's cancel, so subtract the powers: ${top} − ${a} = ${b}.`],
      ] as [string, number, string][])[kind]
      return drawn(P.joinPowers(kind, a, b), choice(r, `${ask} = ?`, `x${sup(n)}`, mix(r, [a + b, a * b, a * b + 1, top + a, b + 1, n + 2].filter(q => q !== n)).map(q => `x${sup(q)}`), why, () => near(2 ** n, kind === 0 ? 2 ** a * 2 ** b : kind === 1 ? (2 ** a) ** b : 2 ** top / 2 ** a)))
    },
    (r, l) => {
      const k = int(r, 2, 2 + l), s = int(r, 1, 9) * 2 ** k, t = pick(r, [3, 5, 8, 10])
      return drawn(P.growth(s, 0.5, k, i => i * t), number(`${f(s)} g of a substance halves every ${t} days. How many grams are left after ${k * t} days?`, s / 2 ** k, `${k * t} ÷ ${t} = ${k} halvings. ${f(s)} ÷ 2${sup(k)} = ${f(s)} ÷ ${2 ** k} = ${s / 2 ** k}.`, x => { let n = s; for (let i = 0; i < k; i++) n /= 2; return n === x }, 'g'))
    },
    (r, l) => {
      const a = int(r, 2, 9), b = int(r, 3, 9), minus = l > 1 && r() < 0.5
      return minus
        ? number(`log ${a * b} − log ${b} = log ?`, a, `Taking logs away divides: ${a * b} ÷ ${b} = ${a}.`, x => near(Math.log(a * b) - Math.log(b), Math.log(x)))
        : number(`log ${a} + log ${b} = log ?`, a * b, `Adding logs multiplies: ${a} × ${b} = ${a * b}. That's how slide rules worked.`, x => near(Math.log(a) + Math.log(b), Math.log(x)))
    },
    (r, l) => {
      const n = pick(r, l === 1 ? [2, 3, 4] : [3, 7, 8, 9]), k = int(r, l === 1 ? 3 : 4, 5 + l), one = (n ** (((k - 1) % 4) + 1)) % 10
      const ends = [1, 2, 3, 4].map(i => n ** i % 10)
      return drawn(P.lastDigits(ends, k), number(`What is the last digit of ${n}${sup(k)}?`, one, `The last digits of ${n}¹, ${n}², ${n}³, ${n}⁴ are ${ends.join(', ')}, and then they repeat. ${n}${sup(k)} ends in ${one}.`, x => { let d = 1; for (let i = 0; i < k; i++) d = (d * n) % 10; return d === x }))
    },
  ],
  lighthouse: [
    (r, l) => {
      const a = int(r, 2, 9), c = l === 1 ? 0 : pick(r, [-5, -3, 2, 4, 6]), b = pick(r, [1, 2, 3])
      return drawn(P.wave(a, b, c), number(`How high does y = ${a} sin(${b === 1 ? '' : b}x)${c ? (c < 0 ? ` − ${-c}` : ` + ${c}`) : ''} get?`, a + c, `Sine never goes above 1, so ${a} sin tops out at ${a}.${c ? ` Then ${c < 0 ? `take away ${-c}` : `add ${c}`}: ${f(a + c)}.` : ''} The ${b === 1 ? 'x' : `${b}x`} inside only changes how often it gets there.`, y => near(Math.max(...Array.from({ length: 3601 }, (_, i) => a * Math.sin((b * i * Math.PI) / 1800) + c)), y)))
    },
    (r, l) => {
      const T: [string, string, number][] = [['sin 30°', '1/2', 0.5], ['cos 60°', '1/2', 0.5], ['sin 45°', '√2/2', Math.SQRT1_2], ['cos 30°', '√3/2', Math.sqrt(3) / 2], ['tan 45°', '1', 1], ['sin 90°', '1', 1], ['cos 90°', '0', 0]]
      const H: [string, string, number][] = [['sin 150°', '1/2', 0.5], ['cos 120°', '−1/2', -0.5], ['cos 180°', '−1', -1], ['sin 240°', '−√3/2', -Math.sqrt(3) / 2], ['tan 135°', '−1', -1]]
      const [q, a, v] = pick(r, l === 1 ? T : [...T, ...H, ...H]), m = q.match(/(\w+) (\d+)/)!, deg = +m[2]
      const why = deg > 90 ? `${deg}° is ${deg > 180 ? deg - 180 : 180 - deg}° from the horizontal, so the size matches ${m[1]} ${deg > 180 ? deg - 180 : 180 - deg}°. The sign comes from which way the point sits on the circle. That gives ${a}.` : `On the unit circle, cos is how far across and sin is how far up. At ${deg}°, ${m[1]} is ${a}.`
      return drawn(P.onCircle(deg, m[1]), choice(r, `What is ${q}?`, a, mix(r, ['1/2', '√2/2', '√3/2', '1', '0', ...(l > 1 ? ['−1/2', '−√3/2', '−1'] : [])]), why, () => near((Math as unknown as Record<string, (x: number) => number>)[m[1]]((deg * Math.PI) / 180) + 1, v + 1)))
    },
    r => graph(r, 'sine', k => `The middle of the wave is at ${f(k.c)}, so c = ${f(k.c)}. It swings ${Math.abs(k.a)} either side${k.a < 0 ? ' and starts downwards, so a is negative' : ''}: a = ${f(k.a)}. One full wave takes ${((2 * Math.PI) / k.b).toFixed(1)}, which gives b = ${k.b}.`),
    (r, l) => {
      const D: [number, string, number][] = [[180, 'π', 1], [90, 'π/2', 1 / 2], [60, 'π/3', 1 / 3], [45, 'π/4', 1 / 4], [30, 'π/6', 1 / 6], [360, '2π', 2], ...(l > 1 ? [[120, '2π/3', 2 / 3], [135, '3π/4', 3 / 4], [270, '3π/2', 3 / 2], [150, '5π/6', 5 / 6]] as [number, string, number][] : [])]
      const [d, s, v] = pick(r, D)
      return drawn(P.partCircle(d, s), choice(r, `What is ${d}° in radians?`, s, mix(r, D.map(q => q[1])), `180° is π. ${d}° is ${frac(d, 180)} of that, so it is ${s}.`, () => near(d / 180, v)))
    },
    (r, l) => {
      const [a, b, c] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]), k = int(r, 1, l)
      return r() < 0.5
        ? drawn(P.beam(a * k, b * k, c * k, 'long'), number(`A beam reaches a boat ${b * k} m away from a lamp ${a * k} m up. How long is the beam, in metres?`, c * k, `The beam is the long side of a right triangle: √(${a * k}² + ${b * k}²) = √${f((c * k) ** 2)} = ${c * k}.`, x => x * x === (a * k) ** 2 + (b * k) ** 2, 'm'))
        : drawn(P.beam(a * k, b * k, c * k, 'up'), number(`A ${c * k} m beam reaches a boat ${b * k} m away. How high is the lamp, in metres?`, a * k, `The beam is the long side: √(${c * k}² − ${b * k}²) = √${f((a * k) ** 2)} = ${a * k}.`, x => x * x + (b * k) ** 2 === (c * k) ** 2, 'm'))
    },
    (r, l) => {
      const a = 5 * int(r, 5, 17), b = 5 * int(r, 5, 17)
      return l === 1 || r() < 0.5
        ? drawn(P.cornersOf(a, b, d => [`${a}°`, `${b}°`, d ? `${180 - a - b}°` : '?']), number(`Two angles of a triangle are ${a}° and ${b}°. What is the third, in degrees?`, 180 - a - b, `The three always add to 180°. 180 − ${a} − ${b} = ${180 - a - b}.`, x => a + b + x === 180, '°'))
        : drawn(P.cornersOf(90 - a, 90 - a, d => [d ? `${90 - a}°` : '?', d ? `${90 - a}°` : '?', `${2 * a}°`]), number(`A triangle has two equal sides, and the angle between them is ${2 * a}°. How big is each of the other angles?`, 90 - a, `Equal sides mean equal angles. They share 180 − ${2 * a} = ${180 - 2 * a}°, so each is ${90 - a}°.`, x => 2 * x + 2 * a === 180, '°'))
    },
    (r, l) => {
      const [n, name] = pick(r, [[5, 'pentagon'], [6, 'hexagon'], [8, 'octagon'], ...(l > 1 ? [[9, 'nonagon'], [10, 'decagon'], [12, 'dodecagon']] : [])] as [number, string][]), all = (n - 2) * 180, each = l > 1 || r() < 0.5
      return drawn(P.fan(n), number(each ? `How big is each inside angle of a regular ${name}?` : `What do the inside angles of a ${name} add up to?`.replace('a octagon', 'an octagon'), each ? all / n : all, `It has ${n} sides and splits into ${n - 2} triangles: ${n - 2} × 180° = ${f(all)}°.${each ? ` Shared between ${n} corners, that's ${all / n}°.` : ''}`, x => near(each ? (180 - x) * n : n * 180 - x, 360), '°'))
    },
    (r, l) => {
      const b = pick(r, l === 1 ? [2, 3, 4] : [2, 3, 4, 5, 6, 8, 9, 10, 12])
      return drawn(P.oneWave(b), number(`How many degrees of x does one full wave of y = sin(${b}x) take?`, 360 / b, `A plain sine wave takes 360°. The ${b} makes it run ${b} times as fast, so one wave takes 360 ÷ ${b} = ${360 / b}°.`, x => near(b * x, 360), '°'))
    },
    (r, l) => {
      const h = int(r, 1, 11), m = l === 1 ? 0 : 30, raw = Math.abs(30 * h + m / 2 - 6 * m), y = Math.min(raw, 360 - raw)
      return drawn(P.hands(h, m, y), number(`What is the smaller angle between a clock's hands at ${h}:${m ? '30' : '00'}?`, y, m ? `At half past, the long hand is at 180°. The short hand is halfway past ${h}, at ${30 * h + 15}°. The smaller angle between them is ${y}°.` : `Each hour is 360 ÷ 12 = 30°. The hands are ${y / 30} hour${y === 30 ? '' : 's'} apart, so ${y}°.`, x => near(Math.cos((x * Math.PI) / 180), Math.cos(((30 * h + m / 2 - 6 * m) * Math.PI) / 180)), '°'))
    },
  ],
  observatory: [
    (r, l) => {
      const a = int(r, 1, 2 + l), b = pick(r, [-6, -4, 2, 3, 5]), x = int(r, 1, 5)
      if (l === 3) return drawn(P.slopeAt(t => t ** 3 + b * t, x, 3 * x * x + b), number(`y = ${poly([[1, 'x³'], [b, 'x']])}. What is the slope at x = ${x}?`, 3 * x * x + b, `The derivative is ${poly([[3, 'x²'], [b, '']])}. At x = ${x} that's ${f(3 * x * x + b)}.`, s => Math.abs(((x + 1e-4) ** 3 + b * (x + 1e-4) - (x - 1e-4) ** 3 - b * (x - 1e-4)) / 2e-4 - s) < 1e-3))
      return drawn(P.slopeAt(t => a * t * t + b * t, x, 2 * a * x + b), number(`y = ${poly([[a, 'x²'], [b, 'x']])}. What is the slope at x = ${x}?`, 2 * a * x + b, `The derivative is ${poly([[2 * a, 'x'], [b, '']])}. At x = ${x} that's ${f(2 * a * x + b)}.`, s => Math.abs((a * (x + 1e-4) ** 2 + b * (x + 1e-4) - a * (x - 1e-4) ** 2 - b * (x - 1e-4)) / 2e-4 - s) < 1e-3))
    },
    (r, l) => {
      const k = int(r, 2, 4 + l), a = l === 1 ? 2 : pick(r, [2, 4, 6]), c = l === 3 ? int(r, 1, 5) : 0
      const g = (x: number) => a * x + c, mid = Array.from({ length: 1000 }, (_, i) => (g(((i + 0.5) * k) / 1000) * k) / 1000).reduce((p, q) => p + q, 0)
      return drawn(P.areaUnder(g, k), number(`What is the area under y = ${poly([[a, 'x'], [c, '']])} from x = 0 to x = ${k}?`, (a / 2) * k * k + c * k, `Integrate: ${poly([[a / 2, 'x²'], [c, 'x']])}. At x = ${k} that's ${f((a / 2) * k * k + c * k)}, and at 0 it's 0.`, x => near(x, mid)))
    },
    (r, l) => {
      const h = int(r, 1, 4 + l), a = l === 1 ? 1 : int(r, 1, 3), c = int(r, 1, 9)
      return drawn(P.turning(x => -a * x * x + 2 * a * h * x + c, h, 'x'), number(`At which x does y = ${poly([[-a, 'x²'], [2 * a * h, 'x'], [c, '']])} peak?`, h, `At the peak the slope is 0. The derivative is ${poly([[-2 * a, 'x'], [2 * a * h, '']])}, which is 0 when x = ${h}.`, x => { const y = (t: number) => -a * t * t + 2 * a * h * t; return y(x) > y(x + 0.01) && y(x) > y(x - 0.01) }))
    },
    (r, l) => {
      const a = int(r, 1, 1 + l), b = int(r, 1, 6), t = int(r, 1, 5)
      return drawn(P.slopeAt(q => a * q * q + b * q, t, 2 * a * t + b, 't'), number(`A comet has travelled ${poly([[a, 't²'], [b, 't']])} km after t seconds. How fast is it going at t = ${t}, in km/s?`, 2 * a * t + b, `Speed is how quickly distance changes: ${poly([[2 * a, 't'], [b, '']])}. At t = ${t} that's ${2 * a * t + b}.`, v => { const s = (q: number) => a * q * q + b * q; return Math.abs((s(t + 1e-4) - s(t - 1e-4)) / 2e-4 - v) < 1e-3 }, 'km/s'))
    },
    (r, l) => {
      const n = int(r, 2, 3 + l), k = int(r, 2, 6), right = poly([[k * n, n === 2 ? 'x' : `x${sup(n - 1)}`]])
      return choice(r, `What is the derivative of ${k}x${sup(n)}?`, right, [`${k}x${sup(n - 1)}`, `${k * n}x${sup(n)}`, `${k + n}x${sup(n - 1)}`, `${n}x${sup(n - 1)}`, `${k * n + 1}x${sup(n - 1)}`, `${k * n}x${sup(n + 1)}`].map(s => s.replace('x¹', 'x')), `Bring the power down and lower it by one: ${k} × ${n} = ${k * n}, and x${sup(n)} becomes ${n === 2 ? 'x' : `x${sup(n - 1)}`}. So ${right}.`)
    },
    (r, l) => {
      const D: [string, string, (x: number) => number, (x: number) => number][] = [['sin x', 'cos x', Math.sin, Math.cos], ['cos x', '−sin x', Math.cos, x => -Math.sin(x)], ['eˣ', 'eˣ', Math.exp, Math.exp], ['ln x', '1/x', Math.log, x => 1 / x], ['1/x', '−1/x²', x => 1 / x, x => -1 / x ** 2], ['√x', '1/(2√x)', Math.sqrt, x => 1 / (2 * Math.sqrt(x))]]
      const W = ['The slope of the sine wave is 1 at 0 and flat at its peak, just like cos x.', 'The cosine wave starts flat and then falls, so its slope is −sin x.', 'eˣ is its own slope. The higher it gets, the faster it climbs.', 'ln x climbs ever more slowly. At x its slope is 1/x.', 'Write it as x⁻¹. Bring the power down and lower it by one: −x⁻², which is −1/x².', 'Write it as x to the power 1/2. Bring the power down and lower it by one, and you get 1/(2√x).']
      const i = int(r, 0, l === 1 ? 3 : 5), [a, b, g, d] = D[i]
      return choice(r, `What is the derivative of ${a}?`, b, mix(r, ['cos x', '−sin x', '1/x', '−1/x²', 'eˣ', '1/(2√x)', 'sin x']), W[i], () => Math.abs((g(1.3 + 1e-5) - g(1.3 - 1e-5)) / 2e-5 - d(1.3)) < 1e-4)
    },
    (r, l) => {
      const a = int(r, 2, 5 + 2 * l), k = l === 3 ? int(r, 2, 4) : 1
      return number(`As x gets close to ${a}, what does ${k === 1 ? '' : k}(x² − ${a * a}) ÷ (x − ${a}) get close to?`, 2 * a * k, `x² − ${a * a} is (x − ${a})(x + ${a}), so the x − ${a} cancels. That leaves ${k === 1 ? '' : `${k} × `}(x + ${a}), which gets close to ${2 * a * k}.`, y => Math.abs((k * ((a + 1e-4) ** 2 - a * a)) / 1e-4 - y) < 1e-2)
    },
    (r, l) => {
      const n = int(r, 1, 1 + l), k = int(r, 1, 5), x = (c: number, p: number) => poly([[c, p === 1 ? 'x' : `x${sup(p)}`]]) + ' + C', c = k * (n + 1)
      return choice(r, `Integrate ${poly([[c, n === 1 ? 'x' : `x${sup(n)}`]])}.`, x(k, n + 1), mix(r, [x(c, n + 1), x(c * n + 1, n), x(k, n), x(k + 1, n + 1), x(k, n + 2)]), `Go backwards from a derivative: raise the power to ${n + 1}, then divide by it. ${c} ÷ ${n + 1} = ${k}. The C is there because a constant has slope 0.`)
    },
    (r, l) => {
      const all: [string, string, string][] = [
        ['The slope of a curve is negative here. What is the curve doing?', 'Falling', 'Slope tells you how y changes as x grows. Negative means y is going down.'],
        ['The slope of a curve is positive here. What is the curve doing?', 'Rising', 'Slope tells you how y changes as x grows. Positive means y is going up.'],
        ['The slope is 0 here, positive just before and negative just after. Where are you?', 'At a peak', 'The curve climbs, levels off, then falls. That is a peak.'],
        ['The slope is 0 here, negative just before and positive just after. Where are you?', 'In a dip', 'The curve falls, levels off, then climbs. That is the bottom of a dip.'],
        ['The first derivative is 0 and the second is positive. Where are you?', 'In a dip', 'A positive second derivative means the slope is growing, so the curve bends upwards. Flat and bending up is a dip.'],
        ['The first derivative is 0 and the second is negative. Where are you?', 'At a peak', 'A negative second derivative means the slope is shrinking, so the curve bends downwards. Flat and bending down is a peak.'],
      ]
      const [q, a, why] = pick(r, l === 1 ? all.slice(0, 4) : all)
      return drawn(P.hereIs(a), choice(r, q, a, ['Falling', 'Rising', 'At a peak', 'In a dip'], why))
    },
  ],
  weatherTower: [
    (r, l) => {
      const t = int(r, 2, 12), ways = 6 - Math.abs(7 - t), most = l > 1 && r() < 0.5 && t < 12
      const n = most ? Array.from({ length: 36 }, (_, i) => Math.floor(i / 6) + (i % 6) + 2).filter(s => s >= t).length : ways
      return drawn(P.twoDice(s => (most ? s >= t : s === t)), choice(r, `You roll two dice. What is the chance they add to ${most ? `${t} or more` : t}?`, frac(n, 36), [frac(n + 1, 36), frac(Math.max(1, n - 1), 36), '1/11', '1/2', '1/4', frac(n, 72)], `There are 36 equally likely rolls, and ${n} of them ${n === 1 ? 'adds' : 'add'} to ${most ? `${t} or more` : t}. ${n}/36 = ${frac(n, 36)}.`, o => near(val(o) * 36, Array.from({ length: 36 }, (_, i) => Math.floor(i / 6) + (i % 6) + 2).filter(s => (most ? s >= t : s === t)).length)))
    },
    (r, l) => {
      const n = int(r, 4, 5 + l), k = int(r, 2, l === 1 ? 2 : 3), v = choose(n, k)
      const q = number(`How many ways can you choose ${k} clouds from ${n}?`, v, k === 2 ? `There are ${n} for the first and ${n - 1} for the second. Order doesn't matter, so halve it: ${n} × ${n - 1} ÷ 2 = ${v}.` : `${n} × ${n - 1} × ${n - 2} ways in order, and each group is counted 6 times: ${n * (n - 1) * (n - 2)} ÷ 6 = ${v}.`, x => { let c = 0; for (let m = 0; m < 1 << n; m++) if (m.toString(2).replace(/0/g, '').length === k) c++; return c === x })
      return k === 2 ? drawn(P.pairs(n), q) : q
    },
    (r, l) => {
      const p = pick(r, [10, 20, 25, 40, 50]), a = 20 * int(r, 1, 4 * l), b = l === 1 ? 0 : 20 * int(r, 1, 4), y = (p * a + (100 - p) * b) / 100
      return drawn(P.expected(p, a, b, y), number(`There's a ${p}% chance of ${a} mm of rain, and ${b ? `${b} mm` : 'none'} otherwise. How much do you expect on average, in mm?`, y, `Weight each by its chance: ${p / 100} × ${a}${b ? ` + ${(100 - p) / 100} × ${b}` : ''} = ${y}.`, x => near(100 * x, Array.from({ length: 100 }, (_, i) => (i < p ? a : b)).reduce((q, s) => q + s, 0)), 'mm'))
    },
    (r, l) => {
      const [a, b, c] = pick(r, [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17]]), sx = l > 1 && r() < 0.5 ? -1 : 1
      return number(`The wind blows as this vector. How strong is it?`, c, `Its length is √(${a}² + ${b}²) = √${c * c} = ${c}.`, x => near(Math.hypot(a * sx, b), x), undefined, { grids: [[[a * sx], [b]]] })
    },
    (r, l) => {
      const [a, b, c, d] = [0, 0, 0, 0].map(() => int(r, l === 1 ? 0 : -2, 4)), x = int(r, 1, 5), y = int(r, 1, 5), top = r() < 0.5, [p, q] = top ? [a, b] : [c, d]
      return number(`The matrix acts on the vector. What is the ${top ? 'first' : 'second'} number of the result?`, p * x + q * y, `Use the ${top ? 'first' : 'second'} row: ${f(p)} × ${x} + ${f(q)} × ${y} = ${f(p * x + q * y)}.`, v => [[a, b], [c, d]].map(w => w[0] * x + w[1] * y)[top ? 0 : 1] === v, undefined, { grids: [[[a, b], [c, d]], [[x], [y]]], sought: top ? 0 : 1 })
    },
    (r, l) => {
      const n = l === 1 ? 5 : 6, xs = Array.from({ length: n }, () => int(r, l === 1 ? 5 : -5, 30)), s = [...xs].sort((a, b) => a - b), y = n % 2 ? s[2] : (s[2] + s[3]) / 2
      return drawn(P.middle(xs), number(`Temperatures this week: ${xs.map(f).join(', ')}. What is the median?`, y, `In order they are ${s.map(f).join(', ')}. ${n % 2 ? `The middle one is ${f(y)}.` : `The middle two are ${f(s[2])} and ${f(s[3])}, and halfway between them is ${f(y)}.`}`, x => near(xs.reduce((q, v) => q + Math.abs(v - x), 0), Math.min(...xs.map(m => xs.reduce((q, v) => q + Math.abs(v - m), 0)))) && near(2 * x, n % 2 ? 2 * s[2] : s[2] + s[3])))
    },
    (r, l) => {
      const k = int(r, 2, 2 + l), some = l > 1 && r() < 0.5, n = 2 ** k, a = some ? n - 1 : 1
      return drawn(P.tosses(k, some), choice(r, `You toss a coin ${k} times. What is the chance of ${some ? 'at least one head' : 'heads every time'}?`, frac(a, n), mix(r, [frac(1, 2), frac(1, k + 1), frac(1, 2 * n), frac(n - 1, 2 * n), frac(k, k + 1), frac(1, 2 * k + 1)]).filter(o => o !== frac(a, n)), some ? `The only way to miss is all tails, which is 1/${n}. So the chance is 1 − 1/${n} = ${a}/${n}.` : `Each toss halves the chance: 1/2 multiplied ${k} times is 1/${n}.`, o => near(val(o) * n, Array.from({ length: n }, (_, i) => i).filter(i => (some ? i > 0 : i === n - 1)).length)))
    },
    (r, l) => {
      const [a, b, c, d] = [0, 0, 0, 0].map(() => int(r, l === 1 ? 1 : -6, 8)), k = l === 3 ? 2 : 1, v = (x: number, y: number) => `(${f(x)}, ${f(y)})`, X = k * a + c, Y = k * b + d
      const q = choice(r, `One gust is ${v(a, b)} and the next is ${v(c, d)}. What is ${k === 1 ? 'their sum' : 'twice the first plus the second'}?`, v(X, Y), mix(r, [v(X + 1, Y), v(X, Y - 1), v(X - 1, Y + 1), v(X + 2, Y + 1)]), `Add across, then add up: ${k === 1 ? '' : '2 × '}${f(a)} + ${f(c)} = ${f(X)} and ${k === 1 ? '' : '2 × '}${f(b)} + ${f(d)} = ${f(Y)}.`)
      return k === 1 ? drawn(P.addArrows(a, b, c, d), q) : q
    },
    (r, l) => {
      const n = int(r, 3, 4 + l), k = l > 1 && r() < 0.5 ? 3 : n, y = Array.from({ length: k }, (_, i) => n - i).reduce((p, q) => p * q, 1), some = k < n
      return number(some ? `${n} kites race. In how many ways can first, second and third be filled?` : `In how many orders can you fly ${n} flags on one pole?`, y, `${some ? 'Fill first place, then second, then third' : 'Pick the top flag, then the next, and so on'}: ${Array.from({ length: k }, (_, i) => n - i).join(' × ')} = ${f(y)}.`, x => { let c = 0; const go = (left: number, used: number) => { if (!left) { c++; return } for (let i = 0; i < n; i++) if (!(used & (1 << i))) go(left - 1, used | (1 << i)) }; go(k, 0); return c === x })
    },
  ],
  workshop: [
    (r, l) => {
      const a = int(r, 3, 6 + 2 * l), b = int(r, 3, 6 + 2 * l), c = int(r, 2, 3 + l)
      if (l === 1) return drawn(P.boxOf(a, b, c), number(`A box is ${a} by ${b} by ${c}. What is its volume?`, a * b * c, `One layer holds ${a} × ${b} = ${a * b}. There are ${c} layers: ${f(a * b * c)}.`, x => x / c / b === a))
      return drawn(P.skinOf(a, b, c), number(`A box is ${a} by ${b} by ${c}. What is the area of its whole surface?`, 2 * (a * b + b * c + a * c), `Opposite faces match, so double three of them: 2 × (${a * b} + ${b * c} + ${a * c}) = ${f(2 * (a * b + b * c + a * c))}.`, x => { let n = 0; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) for (let k = 0; k < c; k++) n += +(i === 0) + +(i === a - 1) + +(j === 0) + +(j === b - 1) + +(k === 0) + +(k === c - 1); return n === x }))
    },
    (r, l) => {
      const n = pick(r, l === 1 ? [3, 4, 5, 6] : l === 2 ? [5, 6, 8, 9] : [8, 10, 12, 15]), sum = (n - 2) * 180
      if (l === 1) return drawn(P.fan(n), number(`What do the angles inside a shape with ${n} sides add up to, in degrees?`, sum, `Cut it into triangles from one corner. You get ${n - 2}, and each has 180°: ${n - 2} × 180 = ${sum}°.`, x => near(x / n + 360 / n, 180), '°'))
      return drawn(P.fan(n), number(`A regular shape has ${n} equal sides. How big is each inside angle, in degrees?`, sum / n, `Walking round it turns you 360° in ${n} equal turns of ${f(360 / n)}°. Each inside angle is 180 − ${f(360 / n)} = ${f(sum / n)}°.`, x => near(n * (180 - x), 360), '°'))
    },
    (r, l) => {
      const b = 2 * int(r, 2, 4 + 2 * l), h = int(r, 3, 6 + 2 * l), t = int(r, 1, 3 * l) * 2
      if (l === 1) return drawn(P.halfBox(b, h), number(`A triangle has a base of ${b} and a height of ${h}. What is its area?`, (b * h) / 2, `It is half of a ${b} by ${h} rectangle: ${b * h} ÷ 2 = ${(b * h) / 2}.`, x => x + x === b * h))
      return drawn(P.tableTop(b, t, h), number(`A table top has parallel sides of ${b} and ${b + t}, set ${h} apart. What is its area?`, ((2 * b + t) * h) / 2, `Average the parallel sides: (${b} + ${b + t}) ÷ 2 = ${b + t / 2}. Times ${h} is ${((2 * b + t) * h) / 2}.`, x => x === b * h + (t * h) / 2))
    },
    (r, l) => {
      const k = int(r, 2, 2 + l), v = int(r, 2, 9), solid = l > 1 && r() < 0.6
      return solid
        ? drawn(P.scaled(k, true), number(`Every side of a model that holds ${v} litres is made ${k} times as long. How many litres does it hold now?`, v * k ** 3, `It grows in three directions, so volume goes up by ${k}³ = ${k ** 3}. ${v} × ${k ** 3} = ${f(v * k ** 3)}.`, x => x / v === k * k * k))
        : drawn(P.scaled(k, false), number(`Every side of a tile with area ${v} is made ${k} times as long. What is its area now?`, v * k ** 2, `It grows in two directions, so area goes up by ${k}² = ${k ** 2}. ${v} × ${k ** 2} = ${v * k ** 2}.`, x => x / v === k * k))
    },
    (r, l) => {
      const S: [string, number, number, number][] = [['cube', 8, 12, 6], ['tetrahedron', 4, 6, 4], ['octahedron', 6, 12, 8], ['dodecahedron', 20, 30, 12], ['icosahedron', 12, 30, 20]]
      const [name, v, e, fs] = pick(r, l === 1 ? S.slice(0, 3) : S)
      if (l === 1) return drawn(P.crystal(name), number(`How many edges does ${name === 'octahedron' ? 'an' : 'a'} ${name} have?`, e, `It has ${fs} faces with ${(2 * e) / fs} sides each. That counts every edge twice: ${2 * e} ÷ 2 = ${e}.`, x => v - x + fs === 2))
      return drawn(P.crystal(name), number(`A solid with flat faces and no holes has ${v} corners and ${e} edges. How many faces?`, fs, `Euler found that corners − edges + faces is always 2. So faces = 2 − ${v} + ${e} = ${fs}. This is the ${name}.`, x => v - e + x === 2))
    },
    (r, l) => {
      const k = int(r, 2, 4 + 2 * l), cube = k ** 3
      return l === 1 || r() < 0.5
        ? drawn(P.cubeOf(k), number(`A cube has a volume of ${f(cube)}. How long is each side?`, k, `You need the number that makes ${f(cube)} when used three times: ${k} × ${k} × ${k} = ${f(cube)}.`, x => x * x * x === cube))
        : drawn(P.cubeOf(k), number(`A cube has a volume of ${f(cube)}. What is the area of its whole surface?`, 6 * k * k, `Each side is ${k}, because ${k}³ = ${f(cube)}. Six faces of ${k * k} make ${6 * k * k}.`, x => near(Math.sqrt(x / 6) ** 3, cube)))
    },
    (r, l) => {
      const q = int(r, 2, 4 + 2 * l), h = int(r, 2, 6)
      const [ask, k, why] = l === 1 ? [`A circle has a radius of ${q}. What is its area?`, q * q, `Area is π × radius²: ${q}² = ${q * q}.`] as const : [`A can has a radius of ${q} and a height of ${h}. What is its volume?`, q * q * h, `The base is π × ${q}² = ${q * q}π. Times the height, ${h}: ${q * q * h}π.`] as const
      const it = choice(r, ask, `${k}π`, [`${2 * q * (l === 1 ? 1 : h)}π`, `${k * 2}π`, `${k + q}π`, `${k * 4}π`, `${k + 1}π`], why, o => { let a = 0; for (let i = 0; i < 2000; i++) a += (2 * Math.sqrt(q * q - (((i + 0.5) / 2000) * 2 * q - q) ** 2) * 2 * q) / 2000; return Math.abs((a * (l === 1 ? 1 : h)) / Math.PI - parseInt(o)) < 0.01 * k })
      return l === 1 ? drawn(P.roundOf(q), it) : it
    },
  ],
  clockTower: [
    (r, l) => {
      const d = int(r, 3, 6 + 2 * l), n = int(r, 20, 60 * l), m = n % d
      return drawn(P.leftOver(n, d), number(`What is ${n} mod ${d}? That is the remainder when you divide.`, m, `${d} goes into ${n} ${Math.floor(n / d)} times, which makes ${n - m}. ${n} − ${n - m} leaves ${m}.`, x => x >= 0 && x < d && (n - x) % d === 0 && x === m))
    },
    (r, l) => {
      const h = int(r, 1, 12), t = l === 1 ? int(r, 5, 20) : int(r, 25, 60 * l), y = ((h + t - 1) % 12) + 1
      return drawn(P.clockOn(h, t), number(`A 12-hour clock shows ${h} o'clock. What hour does it show ${t} hours later?`, y, `Every 12 hours changes nothing. ${t} mod 12 is ${t % 12}, and ${h} + ${t % 12} = ${h + (t % 12)}${h + (t % 12) > 12 ? `, which is 12 too many, so ${y}` : ''}.`, x => { let c = h; for (let i = 0; i < t; i++) c = c === 12 ? 1 : c + 1; return c === x }))
    },
    (r, l) => {
      const D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], a = int(r, 0, 6), t = l === 1 ? int(r, 8, 20) : int(r, 30, 150 * l), y = (a + t) % 7
      return drawn(P.weekOn(a, t), choice(r, `Today is ${D[a]}. What day is it in ${t} days?`, D[y], mix(r, D), `Weeks change nothing, and ${t} is ${Math.floor(t / 7)} weeks and ${t % 7} ${t % 7 === 1 ? 'day' : 'days'}. ${t % 7 ? `Count ${t % 7} on from ${D[a]}: ${D[y]}.` : `So it is ${D[y]} again.`}`, o => { let c = a; for (let i = 0; i < t; i++) c = c === 6 ? 0 : c + 1; return D[c] === o }))
    },
    (r, l) => {
      const b = pick(r, l === 1 ? [2, 3] : [2, 3, 7, 8]), k = int(r, 5, 12 * l), cyc: number[] = []
      for (let x = b; !cyc.includes(x % 10); x = (x % 10) * b) cyc.push(x % 10)
      const y = cyc[(k - 1) % cyc.length]
      return drawn(P.lastDigits(cyc, k), number(`What is the last digit of ${b}${sup(k)}?`, y, `The last digits of the powers of ${b} repeat: ${cyc.join(', ')}. ${k} is ${k % 4 ? `${k % 4} past a multiple of 4` : 'a multiple of 4'}, so the last digit is ${y}.`, x => BigInt(x) === BigInt(b) ** BigInt(k) % 10n))
    },
    (r, l) => {
      const [a, b] = pick(r, l === 1 ? [[4, 6], [3, 5], [6, 8], [4, 10]] : l === 2 ? [[6, 9], [8, 12], [10, 15], [9, 12]] : [[12, 18], [14, 21], [15, 20], [16, 24]]), g = gcd(a, b), y = (a * b) / g
      return drawn(P.meet(a, b, y), number(`One bell rings every ${a} minutes and another every ${b}. They just rang together. In how many minutes do they next ring together?`, y, `You need the smallest number both divide. ${a} × ${b} = ${a * b}${g > 1 ? `, but they share a factor of ${g}, so divide: ${y}` : ', and they share no factor, so that is the smallest'}.`, x => { let t = 1; while (t % a || t % b) t++; return t === x }))
    },
    (r, l) => {
      const g = int(r, 2, 5 + 3 * l), [p, q] = pick(r, [[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 7]]), a = g * p, b = g * q
      return drawn(P.measure(g, p, q), number(`What is the biggest number that divides both ${a} and ${b}?`, g, `Take the smaller from the larger as often as you can: ${b} mod ${a} = ${b % a}, and carry on until nothing is left. You end at ${g}. ${a} = ${g} × ${p} and ${b} = ${g} × ${q}.`, x => { let best = 1; for (let i = 1; i <= a; i++) if (a % i === 0 && b % i === 0) best = i; return best === x }))
    },
    (r, l) => {
      const [p, q] = pick(r, l === 1 ? [[2, 3], [2, 5], [3, 4]] : l === 2 ? [[3, 5], [4, 5], [3, 7]] : [[5, 7], [4, 9], [5, 8]]), y = int(r, 1, p * q - 1), a = y % p, b = y % q
      return number(`A number below ${p * q} leaves ${a} when divided by ${p}, and ${b} when divided by ${q}. What is it?`, y, `List the numbers that leave ${b} when divided by ${q}: ${Array.from({ length: p }, (_, i) => b + i * q).join(', ')}. Only ${y} leaves ${a} when divided by ${p}.`, x => x < p * q && x % p === a && x % q === b)
    },
  ],
  pyramid: [
    (r, l) => {
      const k = l === 1 ? int(r, 5, 12) : pick(r, l === 2 ? [15, 20, 24, 30] : [40, 50, 60, 99, 100]), y = (k * (k + 1)) / 2
      return drawn(P.twoStairs(k), number(`1 + 2 + 3 + … + ${k} = ?`, y, `Pair the ends: 1 + ${k}, 2 + ${k - 1}, and so on. Each pair makes ${k + 1}, and there are ${f(k / 2)} pairs: ${f(y)}.`, x => { let s = 0; for (let i = 1; i <= k; i++) s += i; return s === x }))
    },
    (r, l) => {
      const a = int(r, 2, 9), d = int(r, 2, 4 + 2 * l), n = l === 1 ? int(r, 6, 10) : int(r, 12, 20 * l)
      return drawn(P.inSteps(a, d, n), number(`A pattern goes ${a}, ${a + d}, ${a + 2 * d}, … What is number ${n} in the list?`, a + (n - 1) * d, `It goes up by ${d} each time. From the first to number ${n} is ${n - 1} steps: ${a} + ${n - 1} × ${d} = ${a + (n - 1) * d}.`, x => { let c = a; for (let i = 1; i < n; i++) c += d; return c === x }))
    },
    (r, l) => {
      const k = int(r, 4, 6 + 5 * l), y = k * k
      return drawn(P.corners(k), number(`What do the first ${k} odd numbers add up to? 1 + 3 + 5 + … + ${2 * k - 1}`, y, `Each odd number wraps a corner round a square and makes it one bigger. ${k} of them make a ${k} by ${k} square: ${y}.`, x => { let s = 0; for (let i = 0; i < k; i++) s += 2 * i + 1; return s === x }))
    },
    (r, l) => {
      const k = int(r, 3, 3 + 2 * l), y = (k * (k + 1) * (2 * k + 1)) / 6
      return drawn(P.layers(k), number(`A pyramid has square layers: 1 block on top, then 4, then 9, and so on. How many blocks are in ${k} layers?`, y, `Add the squares: ${Array.from({ length: k }, (_, i) => (i + 1) ** 2).join(' + ')} = ${y}.`, x => { let s = 0; for (let i = 1; i <= k; i++) for (let j = 0; j < i; j++) s += i; return s === x }))
    },
    (r, l) => {
      const a = int(r, 1, 3 * l), b = int(r, a, 5 * l), s = [a, b]; for (let i = 0; i < 4; i++) s.push(s[i] + s[i + 1])
      return drawn(P.next(s), number(`What comes next? ${s.slice(0, 5).join(', ')}, …`, s[5], `Each number is the two before it added together: ${s[3]} + ${s[4]} = ${s[5]}.`, x => x - s[4] === s[3]))
    },
    (r, l) => {
      const q = l === 1 ? 2 : pick(r, [2, 3]), k = int(r, 4, q === 3 ? 5 : 5 + l), y = (q ** (k + 1) - 1) / (q - 1)
      return drawn(P.powersSum(q, k), number(`${[0, 1, 2].map(i => q ** i).join(' + ')} + … + ${f(q ** k)} = ? Each number is ${q} times the last.`, y, q === 2 ? `Every sum is one short of the next number: ${f(2 ** (k + 1))} − 1 = ${f(y)}.` : `Three times the sum is the same list without the 1 and with ${f(3 ** (k + 1))} on the end. So twice the sum is ${f(3 ** (k + 1))} − 1, and half of that is ${f(y)}.`, x => { let s = 0; for (let i = 0; i <= k; i++) s += q ** i; return s === x }))
    },
    (r, l) => {
      const c = int(r, 0, 4), d = int(r, 1, 1 + l), s = [1, 2, 3, 4, 5].map(i => d * i * i + c), gaps = s.slice(1).map((v, i) => v - s[i])
      return drawn(P.next(s), number(`What comes next? ${s.slice(0, 4).join(', ')}, …`, s[4], `Look at the gaps: ${gaps.slice(0, 3).join(', ')}. They go up by ${2 * d} each time, so the next gap is ${gaps[3]}: ${s[3]} + ${gaps[3]} = ${s[4]}.`, x => x - 2 * s[3] + s[2] === s[3] - 2 * s[2] + s[1]))
    },
  ],
  signalHouse: [
    (r, l) => {
      const n = int(r, 2 ** (l + 1), 2 ** (l + 3) - 1), b = n.toString(2), on = [...b].map((c, i) => (c === '1' ? 2 ** (b.length - 1 - i) : 0)).filter(Boolean)
      return drawn(P.lampValue(b), number(`What is the binary number ${b} in ordinary digits?`, n, `The places are worth ${b.replace(/./g, '1').split('').map((_, i) => 2 ** (b.length - 1 - i)).join(', ')}. Add the ones that are on: ${on.join(' + ')}${on.length > 1 ? ` = ${n}` : ''}.`, x => parseInt(b, 2) === x))
    },
    (r, l) => {
      const n = int(r, 2 ** (l + 1), 2 ** (l + 2) - 1), on: number[] = []; for (let p = 32, m = n; p; p >>= 1) if (m >= p) { on.push(p); m -= p }
      return drawn(P.toLamps(n.toString(2)), number(`Write ${n} in binary.`, +n.toString(2), `Take out the biggest powers of 2: ${n} = ${on.join(' + ')}. Put a 1 in each of those places and 0 in the rest: ${n.toString(2)}.`, x => [...String(x)].every(c => c === '0' || c === '1') && [...String(x)].reduce((v, c) => 2 * v + +c, 0) === n))
    },
    (r, l) => {
      const k = int(r, 3, 5 + 2 * l)
      return drawn(P.codes(k), number(`A signal has ${k} lamps, each on or off. How many different signals can it send?`, 2 ** k, `Each lamp doubles the count, so it is 2${sup(k)} = ${f(2 ** k)}.`, x => { let n = 1; for (let i = 0; i < k; i++) n += n; return n === x }))
    },
    (r, l) => {
      const n = l === 1 ? int(r, 5, 30) : int(r, 40, 300 * l), k = Math.ceil(Math.log2(n))
      return number(`You want a different on-off code for each of ${n} ships. What is the fewest lamps that is enough?`, k, `${k - 1} ${k === 2 ? 'lamp makes' : 'lamps make'} only ${f(2 ** (k - 1))} codes. ${k} make ${f(2 ** k)}, which is enough for ${n}.`, x => 2 ** x >= n && 2 ** (x - 1) < n)
    },
    (r, l) => {
      const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', word = pick(r, ['SEA', 'SUN', 'MAP', 'OAR', 'ICE', 'SKY', 'BAY', 'FOG']), k = int(r, 1, 3 * l), move = (w: string, by: number) => w.replace(/./g, c => L[(L.indexOf(c) + by + 26) % 26]), code = move(word, k)
      return choice(r, `Each letter was moved ${k} ${k === 1 ? 'place' : 'places'} forward in the alphabet to make ${code}. What was the word?`, word, mix(r, ['SEA', 'SUN', 'MAP', 'OAR', 'ICE', 'SKY', 'BAY', 'FOG']), `Move each letter ${k} back: ${[...code].map((c, i) => `${c} is ${word[i]}`).join(', ')}. After Z the alphabet starts again at A.`, o => move(o, k) === code)
    },
    (r, l) => {
      const a = int(r, 2 ** l, 2 ** (l + 2) - 1), b = int(r, 2 ** l, 2 ** (l + 2) - 1)
      return drawn(P.addLamps(a, b), number(`Add these binary numbers, and answer in binary: ${a.toString(2)} + ${b.toString(2)}`, +(a + b).toString(2), `Add from the right. In binary 1 + 1 is 10, so write 0 and carry 1. You get ${(a + b).toString(2)}. In ordinary digits, that is ${a} + ${b} = ${a + b}.`, x => /^[01]+$/.test(String(x)) && parseInt(String(x), 2) - a === b))
    },
    (r, l) => {
      const len = l === 1 ? 4 : l === 2 ? 6 : 8, bits = Array.from({ length: len }, () => int(r, 0, 1)), ones = bits.filter(Boolean).length
      return drawn(P.evenLamp(bits), number(`A code adds one last digit, 0 or 1, so the number of 1s is always even. What is the last digit for ${bits.join('')}?`, ones % 2, `There ${ones === 1 ? 'is 1 one' : `are ${ones} ones`}, which is ${ones % 2 ? 'odd, so add a 1' : 'even already, so add a 0'}. If one digit gets flipped on the way, the count turns odd and you know.`, x => (x === 0 || x === 1) && bits.reduce((p, b) => p ^ b, x) === 0))
    },
  ],
  loom: [
    (r, l) => {
      const m = l === 1 ? 2 : pick(r, [2, 3]), up = r() < 0.5, b = int(r, 1, 3 + 2 * l), a = up ? int(r, 1, 4 + l) : b + int(r, 1, 4), k = l === 3 ? 4 : 3, s = follow(a, m, up ? b : -b, k)
      return drawn(P.chain(s, rule(m, up ? b : -b), [0]), number(`Start with ${a}. ${m === 2 ? 'Double' : 'Triple'} it, then ${up ? 'add' : 'take away'} ${b}. Do that ${k} times in all. Where do you end?`, s[k], `Use each answer to make the next: ${s.map(f).join(' → ')}.`, x => { let v = x; for (let i = 0; i < k; i++) v = (v + (up ? -b : b)) / m; return near(v, a) }))
    },
    (r, l) => {
      const m = l === 1 ? 2 : pick(r, [2, 3]), b = int(r, 1, 3 + 2 * l), a = int(r, 2, 5 + 2 * l), k = l === 1 ? 2 : 3, s = follow(a, m, b, k)
      return drawn(P.chain(s, rule(m, b), [k]), number(`A rule says: ${m === 2 ? 'double' : 'triple'} it, then add ${b}. After ${k} goes you have ${f(s[k])}. What did you start with?`, a, `Undo the last thing first: take away ${b}, then ${m === 2 ? 'halve' : 'divide by 3'}. Going back: ${[...s].reverse().map(f).join(' → ')}.`, x => { let v = x; for (let i = 0; i < k; i++) v = v * m + b; return v === s[k] }))
    },
    (r, l) => {
      const a = int(r, 1, 4 * l), b = int(r, a + 1, 4 + 5 * l), s = [a, b]; for (let i = 0; i < 3; i++) s.push(s[i] + s[i + 1])
      const gap = l === 1 ? 2 : 1, shown = s.map((v, i) => (i === gap ? '?' : f(v)))
      return drawn(P.missing(s, gap), number(`Each number is the two before it added together. Which number is missing? ${shown.join(', ')}`, s[gap], gap === 2 ? `Add the two before it: ${a} + ${b} = ${s[2]}. Check with the next one: ${b} + ${s[2]} = ${s[3]}.` : `The first two make the third, so take away: ${s[2]} − ${a} = ${b}. Check with the next one: ${b} + ${s[2]} = ${s[3]}.`, x => (gap === 2 ? x + b === s[3] : x + s[2] === s[3] && a + x === s[2])))
    },
    (r, l) => {
      const n = int(r, 2 + l, 4 + 2 * l), ways = [1, 2]; while (ways.length < n) ways.push(ways[ways.length - 1] + ways[ways.length - 2])
      return drawn(P.stairWays(n, ways), number(`You climb ${n} stairs, taking 1 or 2 at a time. How many different ways are there?`, ways[n - 1], `The last move is 1 stair or 2, so add the ways to reach the two stairs before: ${ways[n - 3]} + ${ways[n - 2]} = ${ways[n - 1]}. From the first stair up, the ways go ${ways.join(', ')}.`, x => { let c = 0; for (let twos = 0; 2 * twos <= n; twos++) c += choose(n - twos, twos); return c === x }))
    },
    (r, l) => {
      const d = l === 1 ? 2 : pick(r, [2, 3, 4]), k = int(r, 2, 6 + 5 * l) * (d - 1), y = (k * d) / (d - 1), off = d * int(r, 1, 3), a = off < y && r() < 0.5 ? y - off : y + off, part = d === 2 ? 'Halve it' : `Divide it by ${d}`
      return drawn(P.settles(a, d, k, y), number(`Start with ${f(a)}. ${part}, then add ${k}. Keep doing that for ever. Which number do you settle at?`, y, `It settles where the rule changes nothing. ${y} ÷ ${d} + ${k} = ${y / d} + ${k} = ${y}. Anywhere else, each go brings you ${d} times closer to ${y}.`, x => { let v = a; for (let i = 0; i < 80; i++) v = v / d + k; return Math.abs(v - x) < 1e-6 }))
    },
    (r, l) => {
      const m = pick(r, l === 1 ? [2, 3] : [2, 3, 4]), b = pick(r, [-1, 1]) * int(r, 1, 1 + 2 * l), a = Math.max(1, -b) + int(r, 1, 4), s = follow(a, m, b, 3)
      // The wrong rules all make the second number too, so the third has to be checked.
      const rules = Object.fromEntries([m, 1, m + 1, m === 2 ? 4 : m - 1].map(q => [rule(q, s[1] - q * a), q])), right = rule(m, b)
      return drawn(P.missing(s, -1), choice(r, `Which rule makes this list? ${s.map(f).join(', ')}`, right, Object.keys(rules), `Try it all the way: ${s.slice(0, 3).map((v, i) => `${f(v)} ${right} = ${f(s[i + 1])}`).join(', then ')}. The other rules get from ${a} to ${s[1]}, but then they miss ${f(s[2])}.`, o => { const q = rules[o]; return s.slice(1).every((v, i) => v === q * s[i] + s[1] - q * a) }))
    },
    (r, l) => {
      const size = l === 1 ? 4 : l === 2 ? 5 : 6, names = ['Blue', 'Gold', 'Green', 'Red'], first = mix(r, [0, 1, 2, 3]); while (first.length < size) { const c = int(r, 0, 3); if (c !== first[first.length - 1] && (first.length < size - 1 || c !== first[0])) first.push(c) }
      const n = int(r, 4 * size, 20 * l + 10 * size), at = (n - 1) % size, left = n % size
      return drawn(P.threads(first, n), choice(r, `Threads repeat in this order: ${first.map(c => names[c].toLowerCase()).join(', ')}. What colour is thread ${n}?`, names[first[at]], names, `The pattern is ${size} threads long. ${n} ÷ ${size} ${left ? `is ${Math.floor(n / size)} whole patterns with ${left} left over, so count ${left} along` : `is exactly ${n / size} patterns, so it is the last in the pattern`}: ${names[first[at]].toLowerCase()}.`, o => { let c = 0; for (let i = 1; i < n; i++) c = (c + 1) % size; return names[first[c]] === o }))
    },
    (r, l) => {
      const k = int(r, 3 + l, 5 + l), s = [1, 1]; while (s.length < k) s.push(s[s.length - 1] + s[s.length - 2])
      const a = s[k - 1], b = s[k - 1] + s[k - 2]
      return drawn(P.goldenSquares(s), number(`Squares with sides ${s.join(', ')} fit together to make one rectangle. What is its area?`, a * b, `The last square sets the short side, ${a}. The last two sit side by side, so the long side is ${s[k - 2]} + ${a} = ${b}. The area is ${a} × ${b} = ${f(a * b)}.`, x => s.reduce((t, v) => t + v * v, 0) === x))
    },
    (r, l) => {
      const s = [1, 1]; while (s.length < 24) s.push(s[s.length - 1] + s[s.length - 2])
      const i = int(r, 7 + 2 * l, 12 + 3 * l), v = s[i], wrong = [1.2, 2, 2.5].map(q => f(Math.round(v * q)))
      return drawn(P.goldenStep(v, s[i + 1]), choice(r, `In 1, 1, 2, 3, 5, 8, … each number is the two before it added together. One of them is ${f(v)}. Which comes next?`, f(s[i + 1]), wrong, `Far along this list, each number is about 1.618 times the one before. That is the golden ratio. ${f(v)} × 1.618 ≈ ${f(Math.round(v * 1.618))}, and the closest here is ${f(s[i + 1])}.`, o => { const x = Number(o.replace(/,/g, '')); let p = 1, q = 1; while (q < x) [p, q] = [q, p + q]; return q === x && p === v }))
    },
    (r, l) => {
      const k = l === 1 ? int(r, 2, 4) : int(r, 3, 5), holes = l === 3 && r() < 0.5, y = holes ? (3 ** k - 1) / 2 : 3 ** k, s = Array.from({ length: k }, (_, i) => 3 ** i)
      return drawn(P.triangles(k), number(`Cut the middle out of a triangle and 3 smaller ones are left. Do the same to each of those, and so on. After ${k} rounds, how many ${holes ? 'holes' : 'triangles'} are there?`, y, holes ? `Each round cuts one hole in every triangle there is: ${s.join(' + ')} = ${y}.` : `Every triangle turns into 3, so multiply by 3 each round: ${s.join(' → ')} → ${y}.`, x => { let t = 1, h = 0; for (let i = 0; i < k; i++) { h += t; t += t + t } return (holes ? h : t) === x }))
    },
  ],
}

/** A short name for a question, made of its template and what it asked, to tell later whether it has been asked before. */
const keyOf = (template: number, q: Question) => { let h = 5381; for (const c of q.ask + q.why + (q.figure ? JSON.stringify(q.figure) : '')) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return `${template}:${h.toString(36)}` }
/** A question for a building. `seen` holds the keys of those asked lately, oldest first, so neither the kind nor the numbers come back soon. */
export const ask = (id: BuildingId, level: number, seed: number, seen: string[] = []): { q: Question; key: string } => {
  const r = rng(seed), template = notLately(r, QUESTIONS[id].length, seen.map(k => parseInt(k)))
  const draw = () => { const q = QUESTIONS[id][template](r, level); return { q, key: keyOf(template, q) } }
  let best = draw()
  for (let i = 0; i < 20 && seen.includes(best.key); i++) { const next = draw(); if (seen.indexOf(next.key) < seen.indexOf(best.key)) best = next } // −1, never seen, beats everything
  return best
}
export type Answer = number | string[] | Curve
export const isRight = (q: Question, a: Answer): boolean => {
  if (q.kind === 'number') return typeof a === 'number' && near(a, q.answer)
  if (q.kind === 'choice') return a === q.answer
  if (q.kind === 'order') return Array.isArray(a) && a.join('|') === q.answer.join('|')
  const k = a as Curve
  return Array.from({ length: 17 }, (_, i) => i / 2).every(x => Math.abs(wave(k, x) - wave(q.target, x)) < 0.12)
}
export const answerText = (q: Question) => q.kind === 'number' ? `${f(q.answer)}${q.unit ? (/[°%]/.test(q.unit) ? q.unit : ` ${q.unit}`) : ''}` : q.kind === 'choice' ? q.options[q.answer] : q.kind === 'order' ? q.answer.join(', ') : CURVES[q.target.kind].text(q.target)
