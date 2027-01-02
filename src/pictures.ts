import { project, solid } from './kit/iso-kit.js'

/** A picture for a question, drawn from the question's own numbers. Before the answer it only sets the question out; `done` adds how it works out. Null means there is nothing to show yet. */
export type Picture = (done: boolean) => Drawing | null
export type Drawing = { w: number; h: number; marks: Mark[] }
export type Tone = 'sea' | 'gold' | 'leaf' | 'coral' | 'violet' | 'pale' | 'ghost'
type P = [number, number]
export type Mark =
  | { t: 'poly'; p: P[]; fill: string; a?: number }
  | { t: 'line'; p: P[]; c: string; w: number; dash?: string }
  | { t: 'dot'; x: number; y: number; r: number; fill: string }
  | { t: 'text'; x: number; y: number; s: string; c: string; size: number; left?: true }

/** For each tone: the lit and deep ends of the front, then the top, then the side. */
export const TONES: Record<Tone, [string, string, string, string]> = {
  sea: ['#a9ecff', '#5a97f8', '#dbf8ff', '#3d6fd0'], gold: ['#ffe98a', '#ffad1f', '#fff6c8', '#d97a12'], leaf: ['#a8f2be', '#2fb3a4', '#d9fce3', '#1b7f83'],
  coral: ['#ffb39c', '#f5517c', '#ffd9cc', '#b92d63'], violet: ['#ffd0ea', '#c583f0', '#ffe9f6', '#8a4fc0'], pale: ['#f1eefa', '#b9b9e0', '#ffffff', '#8886b8'], ghost: ['#ffffff2e', '#ffffff1a', '#ffffff3d', '#ffffff14'],
}
const W = 340, WHITE = '#ffffff', GOLD = '#ffd85a', INK = '#1d1a3b', DEEP = 7
/** The colour of scale numbers, such as those round a clock. They are there whatever the answer is. */
export const MUTED = '#cfcaf0'
const f = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString('en', { maximumFractionDigits: 3 }).replace('-', '−')
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const widthOf = (s: string, size: number) => s.length * size * 0.54
const text = (x: number, y: number, s: string | number, c = WHITE, size = 17): Mark => { const s2 = typeof s === 'number' ? f(s) : s, half = widthOf(s2, size) / 2 + 2; return { t: 'text', x: Math.max(half, Math.min(W - half, x)), y, s: s2, c, size } }
const label = (y: number, s: string, c = MUTED): Mark => ({ t: 'text', x: 8, y, s, c, size: 15, left: true })
const line = (p: P[], c = WHITE, w = 2, dash?: string): Mark => ({ t: 'line', p, c, w, dash })
const poly = (p: P[], fill: string, a?: number): Mark => ({ t: 'poly', p, fill, a })
const dot = (x: number, y: number, r = 6, fill = 'gold'): Mark => ({ t: 'dot', x, y, r, fill })
const arc = (x: number, y: number, r: number, from: number, to: number): P[] => { const n = Math.max(6, Math.ceil(Math.abs(to - from) / 6)); return range(n + 1).map(i => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [x + r * Math.cos(a), y - r * Math.sin(a)] }) }
const arrow = (p: P[], c = GOLD, w = 3): Mark[] => {
  const [x, y] = p[p.length - 1], [u, v] = p[p.length - 2], a = Math.atan2(y - v, x - u), at = (d: number): P => [x - 11 * Math.cos(a + d), y - 11 * Math.sin(a + d)]
  return [line(p, c, w), poly([[x, y], at(0.45), at(-0.45)], c)]
}
/** A block seen from the front, with its top and side showing. */
const slab = (x: number, y: number, w: number, h: number, tone: Tone, d = DEEP): Mark[] => [
  poly([[x, y], [x + d, y - d], [x + w + d, y - d], [x + w, y]], TONES[tone][2]), poly([[x + w, y], [x + w + d, y - d], [x + w + d, y + h - d], [x + w, y + h]], TONES[tone][3]),
  poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], tone),
]

type Row = { name?: string; parts: [size: number, tone: Tone, text?: string | number][]; marks?: [from: number, to: number, text: string | number][] }
/** Lengths to compare, all on one scale. Marks are brackets under a row. */
const bars = (rows: Row[], max = Math.max(...rows.map(r => r.parts.reduce((s, p) => s + p[0], 0)))): Drawing => {
  const k = 318 / max, X = (v: number) => 6 + v * k, marks: Mark[] = []; let y = 4
  for (const { name, parts, marks: under = [] } of rows) {
    if (name) { marks.push(label(y + 13, name)); y += 19 }
    y += DEEP; let at = 0
    for (const [size, tone, s] of parts) {
      const w = size * k, gap = w > 8 ? 1.5 : w > 3 ? 0.6 : 0
      marks.push(...slab(X(at), y, w - gap, 30, tone))
      const big = s === undefined ? 0 : Math.min(17, (w - 5) / widthOf(typeof s === 'number' ? f(s) : s, 1.1))
      if (s !== undefined && big >= 11.5) marks.push(text(X(at) + w / 2, y + 15 + big / 3, s, tone === 'ghost' ? WHITE : INK, big))
      at += size
    }
    y += 30
    for (const [a, b, s] of under) { marks.push(line([[X(a) + 1, y + 4], [X(a) + 1, y + 9], [X(b) - 2, y + 9], [X(b) - 2, y + 4]], GOLD)); marks.push(text((X(a) + X(b)) / 2, y + 27, s, GOLD, 19)) }
    y += under.length ? 40 : 10
  }
  return { w: W, h: y, marks }
}
const equal = (n: number, on: number, tone: Tone, s?: (i: number) => string | number | undefined, size = 1): Row['parts'] => range(n).map(i => [size, i < on ? tone : 'ghost', s?.(i)])

/** Hops along a number line. */
const numberLine = (lo: number, hi: number, dots: [number, string, boolean?][], hops: [number, number, string?][], done: boolean): Drawing => {
  const k = 300 / (hi - lo), X = (v: number) => 20 + (v - lo) * k, y = 78, marks: Mark[] = [line([[8, y], [332, y]], WHITE, 3)]
  const gap = [1, 2, 5, 10, 20, 50].find(g => g * k >= 34)!
  for (let v = Math.ceil(lo); v <= hi; v++) if (k >= 5 || v % gap === 0) marks.push(line([[X(v), y - (v ? 4 : 12)], [X(v), y + (v ? 4 : 12)]], v ? MUTED : WHITE, v ? 1.5 : 3))
  for (let v = Math.ceil(lo); v <= hi; v++) if (v === 0 || (done && v % gap === 0)) marks.push(text(X(v), y + 48, v, MUTED, 15))
  for (const [a, b, s] of hops) {
    const r = Math.min(46, Math.max(16, (Math.abs(b - a) * k) / 2)), p: P[] = range(25).map(i => [X(a + ((b - a) * i) / 24), y - 9 - r * Math.sin((i / 24) * Math.PI)])
    marks.push(...arrow(p)); if (s) marks.push(text((X(a) + X(b)) / 2, y - r - 14, s, GOLD))
  }
  for (const [v, s, gold] of dots) marks.push(dot(X(v), y, 7, gold ? 'gold' : 'sea'), text(X(v), y + 28, s, gold ? GOLD : WHITE, 19))
  return { w: W, h: 132, marks }
}

/** Columns that stand side by side. A null height is one still to find: those come last, and only show which way things go. */
const columns = (cs: [height: number | null, text: string | number, name?: string | number, tone?: Tone][], falls = false): Drawing => {
  const known = cs.filter(c => c[0] !== null).map(c => c[0]!), still = cs.length - known.length, up = known.length < 2 ? falls ? 0 : 1 : known[known.length - 1] > known[0] ? 1 : 0, last = up && still ? 56 : 100
  const n = cs.length, step = Math.min(64, 326 / n), w = step - (n > 6 ? 9 : 14), top = Math.max(...cs.map(c => c[0] ?? 0)), x0 = (W - step * n) / 2, base = 136, marks: Mark[] = []
  cs.forEach(([h, s, name, tone], i) => {
    const x = x0 + i * step + 1, H = h === null ? last + (((up ? 100 : 20) - last) * (i - known.length + 1)) / still : Math.max(2, (h / top) * last)
    marks.push(...slab(x, base - H, w, H, h === null ? 'ghost' : tone ?? 'sea'))
    marks.push(text(x + w / 2 + 3, base - H - DEEP - 5, s, h === null || tone === 'gold' ? GOLD : WHITE, Math.min(17, step / widthOf(typeof s === 'number' ? f(s) : s, 1))))
    if (name !== undefined) marks.push(text(x + w / 2, base + 18, name, MUTED, 15))
  })
  return { w: W, h: cs.some(c => c[2] !== undefined) ? 160 : 142, marks }
}

type Cube = [x: number, y: number, z: number, tone: Tone]
/** Cubes in the isometric view of the town. */
const cubes = (all: Cube[], labels: [x: number, y: number, z: number, text: string | number, gold?: boolean][] = [], tall = 160): Drawing => {
  const at = new Set(all.map(c => c.slice(0, 3).join())), S = 0.93, corner = (x: number, y: number, z: number) => project([x, y, z])
  const ends = all.flatMap(([x, y, z]) => [corner(x, y, z), corner(x + 1, y, z), corner(x, y + 1, z), corner(x + 1, y + 1, z), corner(x, y, z + 1), corner(x + 1, y + 1, z + 1)])
  const xs = ends.map(p => p[0]), ys = ends.map(p => p[1]), lo = Math.min(...xs), hi = Math.max(...xs), up = Math.min(...ys), down = Math.max(...ys)
  const pad = labels.length ? 30 : 6, k = Math.min(17, (W - 2 * pad - 40) / (hi - lo), (tall - 2 * pad) / (down - up)), ox = W / 2 - ((lo + hi) / 2) * k, oy = pad - up * k
  const to = (x: number, y: number, z: number): P => { const [u, v] = project([x, y, z]); return [ox + u * k, oy + v * k] }, marks: Mark[] = []
  for (const [x, y, z, tone] of [...all].sort((a, b) => a[2] - b[2] || a[0] + a[1] - b[0] - b[1])) {
    const c = TONES[tone], X = x + S, Y = y + S, Z = z + S
    if (!at.has([x, y, z + 1].join())) marks.push(poly([to(x, y, Z), to(X, y, Z), to(X, Y, Z), to(x, Y, Z)], c[2]))
    if (!at.has([x, y + 1, z].join())) marks.push(poly([to(x, Y, z), to(X, Y, z), to(X, Y, Z), to(x, Y, Z)], tone))
    if (!at.has([x + 1, y, z].join())) marks.push(poly([to(X, y, z), to(X, Y, z), to(X, Y, Z), to(X, y, Z)], c[3]))
  }
  for (const [x, y, z, s, gold] of labels) { const [u, v] = to(x, y, z); marks.push(text(u, v + 6, s, gold ? GOLD : WHITE)) }
  return { w: W, h: (down - up) * k + 2 * pad, marks }
}
const box = (a: number, b: number, c: number, tone: Tone | ((x: number, y: number, z: number) => Tone), x0 = 0, y0 = 0): Cube[] =>
  range(c).flatMap(z => range(b).flatMap(y => range(a).map((x): Cube => [x + x0, y + y0, z, typeof tone === 'string' ? tone : tone(x, y, z)])))

/** Places round a circle, clockwise from the top. The hand goes from one to another. */
const dial = (names: (string | number)[], from: number | null, turn: number | null, note?: string): Drawing => {
  const n = names.length, x = W / 2, y = 90, r = 66, R = names.some(s => String(s).length > 2) ? 20 : 15, a = (i: number) => 90 - (360 * i) / n, on = (i: number, q: number): P => arc(x, y, q, a(i), a(i))[0]
  const marks: Mark[] = [poly(arc(x, y, r + 18, 0, 360), '#ffffff', 0.1)], end = from !== null && turn !== null ? (from + turn) % n : null
  names.forEach((s, i) => { const [u, v] = on(i, r); if (i === end) marks.push(dot(u, v, R, 'gold')); else if (i === from) marks.push(dot(u, v, R, 'sea')); marks.push(text(u, v + 6, s, i === end || i === from ? INK : MUTED, 16)) })
  if (from !== null) marks.push(line([[x, y], on(from, 42)], '#8fd4ff', 5))
  if (from !== null && turn) marks.push(...arrow(arc(x, y, 40, a(from), a(from) - (360 * turn) / n)))
  if (end !== null) marks.push(line([[x, y], on(end, 34)], GOLD, 5))
  if (note) marks.push(text(x + 128, y + 5, note, GOLD))
  return { w: W, h: 180, marks: [...marks, dot(x, y, 5, 'pale')] }
}

type Plot = { x: [number, number]; y?: [number, number]; lines?: [(x: number) => number, Tone, string?][]; dots?: [number, number, string?, boolean?][]; runs?: [path: P[], text?: string, at?: P, move?: P][]; under?: (x: number) => number; ticks?: [number, string][] }
const HEX: Partial<Record<Tone, string>> = { sea: '#7fd0ff', gold: GOLD, coral: '#ff8a9a', leaf: '#8ff0b8' }
/** Curves over an x-axis and a y-axis. `runs` are paths with a name, and `under` shades down to the x-axis. */
const plot = ({ x: [x0, x1], y: fixed, lines = [], dots = [], runs = [], under, ticks = [] }: Plot): Drawing => {
  const H = 172, xs = range(121).map(i => x0 + ((x1 - x0) * i) / 120), all = [0, ...lines.flatMap(l => (l[2] ? [] : xs.map(l[0]))), ...dots.map(d => d[1]), ...runs.flatMap(r => r[0].map(p => p[1]))]
  const [y0, y1] = fixed ?? [Math.min(...all), Math.max(...all)], X = (x: number) => 14 + ((x - x0) / (x1 - x0)) * 312, Y = (y: number) => 148 - ((y - y0) / (y1 - y0 || 1)) * 122, to = ([x, y]: P): P => [X(x), Y(y)], marks: Mark[] = []
  if (under) marks.push(poly([[X(xs[0]), Y(0)], ...xs.map((x): P => to([x, under(x)])), [X(x1), Y(0)]], 'gold', 0.75))
  if (y0 <= 0 && y1 >= 0) marks.push(line([[6, Y(0)], [334, Y(0)]], '#ffffff99')); if (x0 <= 0 && x1 >= 0) marks.push(line([[X(0), 6], [X(0), 166]], '#ffffff99'))
  for (const [g, tone, dash] of lines) { let run: P[] = []; const flush = () => { if (run.length > 1) marks.push(line(run, HEX[tone], 4, dash)); run = [] }; for (const x of xs) { const v = Y(g(x)); if (v < 4 || v > 168) flush(); else run.push([X(x), v]) } flush() }
  for (const [p, s, at, [du, dv] = [0, 0]] of runs) { marks.push(line(p.map(to), GOLD, 3)); if (s) { const [u, v] = to(at ?? p[0]); marks.push(text(u + du, v + 5 + dv, s, GOLD)) } }
  for (const [x, s] of ticks) { const above = dots.some(d => d[0] === x && d[1] < 0); marks.push(line([[X(x), Y(0) - 4], [X(x), Y(0) + 4]], WHITE), text(X(x), above ? Y(0) - 9 : Math.min(168, Y(0) + 19), s, MUTED, 15)) }
  for (const [x, y, s, gold] of dots) { const [u, v] = to([x, y]); marks.push(dot(u, v, 7, gold ? 'gold' : 'sea')); if (s) marks.push(text(u, v < 30 || (y < 0 && v < 140) ? v + 25 : v - 12, s, gold ? GOLD : WHITE)) }
  return { w: W, h: H, marks }
}

/** A flat shape. Points are in its own units and are made to fit. */
const fit = (pts: P[], tall: number, pad = 28) => {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), lo = Math.min(...xs), hi = Math.max(...xs), up = Math.min(...ys), down = Math.max(...ys), k = Math.min(240 / (hi - lo), (tall - 2 * pad) / (down - up))
  return { k, h: (down - up) * k + 2 * pad, to: ([x, y]: P): P => [W / 2 + (x - (lo + hi) / 2) * k, pad + (y - up) * k] }
}
/** A lamp for each digit, lit for 1. */
const lamps = (rows: { digits: string; tops?: (string | number)[]; name?: string; gold?: number }[]): Drawing => {
  const n = Math.max(...rows.map(r => r.digits.length)), step = Math.min(44, 316 / n), r = Math.min(15, step * 0.4), marks: Mark[] = []; let y = 4
  for (const { digits, tops, gold } of rows) {
    if (tops) y += 20
    const x0 = W / 2 + (step * n) / 2 - step * digits.length
    ;[...digits].forEach((d, i) => {
      const x = x0 + (i + 0.5) * step, on = d === '1'
      if (tops) marks.push(text(x, y - 3, tops[i], on ? GOLD : MUTED, 15))
      if (on) marks.push({ t: 'dot', x, y: y + r + 3, r: r + 4, fill: '#ffd85a40' })
      marks.push(dot(x, y + r + 3, r, on ? (gold === i ? 'coral' : 'gold') : 'ghost'), text(x, y + r + 9, d, on ? INK : WHITE, 16))
    })
    y += 2 * r + 14
  }
  return { w: W, h: y, marks }
}
const after = (g: () => Drawing): Picture => done => (done ? g() : null)
const ask = (done: boolean, answer: string | number) => (done ? answer : '?')

/* ---- fractions, percentages and arithmetic ---- */
export const share = (a: number, b: number, n: number): Picture => done => bars([{ parts: equal(b, a, 'gold', () => (done ? n / b : undefined)), marks: [[0, a, ask(done, (n / b) * a)]] }, { parts: [[b, 'sea', n]] }])
export const growBy = (n: number, p: number): Picture => done => bars([{ name: 'Before', parts: [[100, 'sea', n]] }, { name: 'After', parts: [[100, 'sea', n], [p, 'gold', done ? `+${f((n * p) / 100)}` : `+${p}%`]], marks: [[0, 100 + p, ask(done, n + (n * p) / 100)]] }])
export const loseTwice = (n: number, p: number): Picture => done => {
  const q = 100 - p, r = (q * q) / 100
  return bars([{ parts: [[100, 'sea', n]] }, { parts: [[q, 'sea', done ? (n * q) / 100 : undefined], [p, 'ghost', `−${p}%`]] }, { parts: [[r, 'gold'], [q - r, 'ghost', `−${p}%`]], marks: [[0, r, ask(done, (n * r) / 100)]] }])
}
export const undoGrowth = (n: number, p: number): Picture => done => bars([{ name: 'Before', parts: [[100, 'gold', ask(done, n)]] }, { name: 'After', parts: [[100, 'gold'], [p, 'sea', `+${p}%`]], marks: [[0, 100 + p, n + (n * p) / 100]] }])
export const addRows = (a: number, b: number, c: number): Picture => done => {
  const d = cubes([...box(a, 1, 1, 'sea'), ...box(c, b, 1, 'gold', 0, 2)], [[a + 0.9, 0.2, 0.5, a], [-1.2, b + 2.6, 0.5, `${b} × ${c}`, true]])
  return done ? { ...d, marks: [...d.marks, text(300, 22, `${a + b * c} in all`, GOLD)] } : d
}
export const lessSquare = (d: number, s: number, c: number, sum: string): Picture => done => {
  const a = d * s, b = c * c, gap: Row['marks'] = a === b ? undefined : [[Math.min(a, b), Math.max(a, b), ask(done, a - b)]]
  return bars([{ name: `${d} × (${sum})`, parts: range(d).map(() => [s, 'sea', done ? s : undefined]), marks: a < b ? gap : undefined }, { name: `${c} × ${c}`, parts: range(c).map(() => [c, 'coral', c]), marks: a > b ? gap : undefined }], Math.max(a, b))
}
export const inOrder = (fs: string[]): Picture => after(() => bars(fs.map(s => { const [a, b] = s.split('/').map(Number); return { name: s, parts: equal(b, a, 'gold', undefined, 1 / b) } }), 1))
export const takeAway = (a: number, b: number, places = 0): Picture => done => numberLine(Math.floor(Math.min(a - b, 0)) - 1, Math.ceil(a) + 1, [[a, f(a)], [a - b, ask(done, Number((a - b).toFixed(places))), true]] as [number, string, boolean?][], [[a, a - b, `−${f(b)}`]], done)
export const takeNegative = (a: number, b: number): Picture => after(() => numberLine(-a - 1, b - a + 1, [[-a, f(-a)], [b - a, f(b - a), true]], [[-a, b - a, `−(−${b}) is +${b}`]], true))
export const flipHops = (c: number, d: number): Picture => after(() => numberLine(-d - 1, c * d + 1, [[-d, f(-d)], [c * d, f(c * d), true]], range(c).map(i => [i * d, (i + 1) * d, i === (c >> 1) ? `${c} hops of ${d}` : undefined]), true))
export const timesDecimal = (n: number, m: number): Picture => done => { const whole = Math.floor(m), rest = Math.round((m - whole) * 10) / 10; return bars([{ name: '1 time', parts: [[1, 'sea', n]] }, { name: `${m} times`, parts: [...range(whole).map((): Row['parts'][0] => [1, 'gold', n]), [rest, 'gold', done ? n * rest : undefined]], marks: [[0, m, ask(done, n * m)]] }], Math.max(1, m)) }
export const asPercent = (a: number, b: number): Picture => done => bars([{ parts: equal(b, a, 'gold'), marks: [[0, a, ask(done, `${f((a / b) * 100)}%`)]] }, { parts: done ? equal(10, 10, 'sea', i => `${i * 10 + 10}`, b / 10) : [[b, 'sea', '100%']] }])
export const addFractions = (k: number, a: number, b: number): Picture => done => {
  const n = k * b + a, rows: Row[] = [{ name: `${k}/${a}`, parts: equal(a, k, 'gold', undefined, 1 / a) }, { name: `1/${b}`, parts: equal(b, 1, 'leaf', undefined, 1 / b) }]
  return bars(done ? [...rows, { name: `${k * b}/${a * b} + ${a}/${a * b} = ${n}/${a * b}`, parts: range(a * b).map(i => [1 / (a * b), i < k * b ? 'gold' : i < n ? 'leaf' : 'ghost']) }] : rows, 1)
}
export const ratio = (a: number, b: number, k: number): Picture => done => bars([{ parts: equal(a, a, 'sea', () => (done ? k : undefined)) }, { parts: equal(b, b, 'gold', () => (done ? k : undefined)), marks: [[0, b, ask(done, b * k)]] }])
export const rectangles = (p: number, no: number[]): Picture => after(() => {
  const marks: Mark[] = []; let y = 4
  for (const n of [p, ...no]) {
    const d = n === p ? 1 : [3, 7, 11].find(q => n % q === 0)!, c = n / d, s = Math.min(6, 318 / c), tone: Tone = n === p ? 'gold' : 'sea', g = s > 3 ? 1 : 0.5
    marks.push(label(y + 14, n === p ? `${n}: one row only` : `${n} = ${d} × ${c}`, n === p ? GOLD : WHITE)); y += 20
    for (let j = 0; j < d; j++) for (let i = 0; i < c; i++) marks.push(poly([[10 + i * s, y + j * s], [10 + (i + 1) * s - g, y + j * s], [10 + (i + 1) * s - g, y + (j + 1) * s - g], [10 + i * s, y + (j + 1) * s - g]], tone))
    y += d * s + 7
  }
  return { w: W, h: y, marks }
})

/* ---- growth ---- */
/** Something that is multiplied by the same number at each step. The first is known and the last is asked for. */
export const growth = (start: number, by: number, steps: number, name: (i: number) => string | number, known = 1): Picture => done => columns(range(steps + 1).map(i => { const v = start * by ** i, last = i === steps; return i < known || done ? [v, v, name(i), last ? 'gold' : 'sea'] : [null, last ? '?' : '', name(i)] }), by < 1)
export const powersUpTo = (x: number): Picture => after(() => growth(1, 2, x, i => i)(true)!)
export const next = (s: number[]): Picture => done => columns(s.map((v, i) => (i < s.length - 1 ? [v, v] : done ? [v, v, undefined, 'gold'] : [null, '?'])))
export const heights = (vs: [string, number][]): Picture => after(() => columns(vs.map(([s, v]) => [v, v, s])))
export const joinPowers = (kind: number, a: number, b: number): Picture => after(() => { const x = (n: number, t: Tone): Row['parts'] => range(n).map(() => [1, t, 'x'])
  return bars(kind === 0 ? [{ parts: [...x(a, 'sea'), ...x(b, 'gold')], marks: [[0, a, a], [a, a + b, b]] }] : kind === 1 ? range(b).map(i => ({ parts: x(a, i % 2 ? 'gold' : 'sea') })) : [{ parts: [...x(b, 'gold'), ...range(a).map((): Row['parts'][0] => [1, 'ghost', 'x'])], marks: [[0, b, b], [b, a + b, `${a} cancel`]] }], kind === 1 ? Math.max(a, 6) : a + b) })
export const lastDigits = (ends: number[], k: number): Picture => after(() => dial(ends, 0, (k - 1) % ends.length, `power ${k}`))

/* ---- clocks and remainders ---- */
export const leftOver = (n: number, d: number): Picture => after(() => { const m = n % d, q = Math.floor(n / d); return bars([{ parts: [...range(q).map((i): Row['parts'][0] => [d, i % 2 ? 'leaf' : 'sea', d]), ...(m ? [[m, 'gold', m] as Row['parts'][0]] : [])], marks: [[0, q * d, n - m], ...(m ? [[q * d, n, m] as [number, number, number]] : [])] }]) })
export const clockOn = (h: number, t: number): Picture => done => dial([12, ...range(11).map(i => i + 1)], h % 12, done ? t % 12 : null, done ? (t % 12 ? `+${t % 12} hour${t % 12 > 1 ? 's' : ''}` : '+0') : undefined)
export const weekOn = (day: number, t: number): Picture => done => dial(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], day, done ? t % 7 : null, done ? (t % 7 ? `+${t % 7} day${t % 7 > 1 ? 's' : ''}` : '+0') : undefined)
export const meet = (a: number, b: number, y: number): Picture => after(() => bars([{ parts: range(y / a).map(i => [a, i % 2 ? 'leaf' : 'sea', a]) }, { parts: range(y / b).map(i => [b, i % 2 ? 'violet' : 'gold', b]), marks: [[0, y, y]] }]))
export const measure = (g: number, p: number, q: number): Picture => after(() => bars([{ name: String(g * p), parts: equal(p, p, 'gold', () => g) }, { name: String(g * q), parts: equal(q, q, 'sea', () => g) }]))

/* ---- sums and patterns ---- */
const stairs = (n: number): P[] => [[0, n], ...range(n).flatMap((i): P[] => [[i, n - i - 1], [i + 1, n - i - 1]]), [n, n]]
export const twoStairs = (n: number): Picture => done => {
  const { to, h } = fit([[0, -1], [n, n]], 172, 24), at = ([x, y]: P) => to([n - x, y])
  const marks: Mark[] = [poly(stairs(n).map(at), 'sea'), text(...to([n / 2, n]), String(n))]; (marks[1] as { y: number }).y += 19
  if (done) { marks.push(poly(stairs(n).map(([x, y]): P => at([n - x, n - 1 - y])), 'gold', 0.85)); const [u, v] = to([n, n / 2]); marks.push(text(u + 28, v + 6, n + 1), text(to([0, 0])[0] - 48, v + 6, 'half of it', GOLD)) }
  return { w: W, h, marks }
}
export const inSteps = (a: number, d: number, n: number): Picture => done => { const y = a + (n - 1) * d; return columns([[a, a, '1st'], [a + d, a + d, '2nd'], [a + 2 * d, a + 2 * d, '3rd'], [done ? y / 2 : null, done ? `+${d} each` : '…', '…', 'pale'], [done ? y : null, ask(done, y), `no. ${n}`, 'gold']]) }
export const corners = (k: number): Picture => done => {
  const s = Math.min(26, 150 / k), show = done ? k : 3, x0 = W / 2 - (k * s) / 2, y0 = 8, marks: Mark[] = []
  for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const c = Math.max(i, j), x = x0 + i * s, y = y0 + (k - 1 - j) * s; marks.push(poly([[x, y], [x + s - 1, y], [x + s - 1, y + s - 1], [x, y + s - 1]], c >= show ? 'ghost' : c % 2 ? 'gold' : 'sea')) }
  if (done) marks.push(text(x0 + k * s + 34, y0 + (k * s) / 2, `${k} × ${k}`, GOLD))
  return { w: W, h: k * s + 16, marks }
}
export const layers = (k: number): Picture => done => cubes(range(k).flatMap(i => box(k - i, k - i, 1, (['sea', 'gold', 'leaf', 'violet'] as const)[i % 4]).map(([x, y, , t]): Cube => [x + i / 2, y + i / 2, i, t])), done ? range(k).filter(i => k < 7 || i % 2 === 0).map(i => [k - i / 2 + 0.6, i / 2 - 0.6, i + 0.4, (k - i) ** 2, true]) : [], 180)
export const powersSum = (q: number, k: number): Picture => after(() => bars(q === 2 ? [{ parts: range(k + 1).map(i => [2 ** (k - i), i % 2 ? 'gold' : 'sea', 2 ** (k - i)]) }, { parts: [[2 ** (k + 1) - 1, 'leaf', 2 ** (k + 1) - 1], [1, 'coral']] }] : [{ parts: range(k + 1).map(i => [3 ** (k - i), i % 2 ? 'gold' : 'sea', 3 ** (k - i)]) }, { parts: range(k + 1).map(i => [3 ** (k - i), i % 2 ? 'gold' : 'sea', 3 ** (k - i)]) }, { parts: [[3 ** (k + 1) - 1, 'leaf', 3 ** (k + 1) - 1], [1, 'coral']] }]))

/* ---- binary ---- */
const places = (n: number) => range(n).map(i => 2 ** (n - 1 - i))
export const lampValue = (b: string): Picture => done => lamps([{ digits: b, tops: done ? places(b.length) : undefined }])
export const toLamps = (b: string): Picture => after(() => lampValue(b)(true)!)
export const codes = (k: number): Picture => done => lamps([{ digits: '10110100110'.slice(0, k), tops: done ? range(k).map(() => '×2') : undefined }])
export const evenLamp = (bits: number[]): Picture => done => { const ones = bits.reduce((s, b) => s + b, 0) % 2; return lamps([{ digits: bits.join('') + (done ? ones : '?'), gold: bits.length }]) }
export const addLamps = (a: number, b: number): Picture => after(() => { const n = (a + b).toString(2).length; return lamps([{ digits: a.toString(2).padStart(n, '0'), tops: places(n) }, { digits: b.toString(2).padStart(n, '0') }, { digits: (a + b).toString(2) }]) })

/* ---- patterns that build on themselves ---- */
/** Numbers in a row of beads. Those left out of `shown` are blank until the end, and the first or last of them is the one asked for. */
const beads = (s: number[], shown: (i: number) => string, gold: number, over?: string): Drawing => {
  const n = s.length, step = 320 / n, x = (i: number) => 10 + (i + 0.5) * step, r = Math.min(27, step * 0.36), y = over ? r + step * 0.36 + 21 : 42, marks: Mark[] = []
  if (over) for (let i = 0; i < n - 1; i++) marks.push(...arrow(arc((x(i) + x(i + 1)) / 2, y - r + 2, step * 0.36, 160, 24)), text((x(i) + x(i + 1)) / 2, y - r - step * 0.36 - 3, over, MUTED, 14))
  s.forEach((_, i) => { const w = shown(i); marks.push(dot(x(i), y, r, i === gold ? 'gold' : w ? 'sea' : 'ghost')); if (w) marks.push(text(x(i), y + 6, w, INK, Math.min(19, (2 * r - 6) / widthOf(w, 1)))) })
  return { w: W, h: y + r + 8, marks }
}
export const chain = (s: number[], over: string, known: number[]): Picture => done => { const want = known[0] ? 0 : s.length - 1; return beads(s, i => (done || known.includes(i) ? f(s[i]) : i === want ? '?' : ''), want, over) }
/** With no gap, −1, the picture comes only after the answer and shows how far each number is from the last. */
export const missing = (s: number[], gap: number): Picture => done => {
  if (gap < 0) return done ? columns(s.map((v, i) => [v, v, undefined, i ? 'sea' : 'gold'])) : null
  const d = beads(s, i => (done || i !== gap ? f(s[i]) : '?'), gap), step = 320 / s.length, x = (i: number) => 10 + (i + 0.5) * step
  return done ? { ...d, h: d.h + 34, marks: [...d.marks, line([[x(0), d.h - 2], [x(0), d.h + 6], [x(1), d.h + 6], [x(1), d.h - 2]], GOLD), text((x(0) + x(1)) / 2, d.h + 26, `${f(s[0])} + ${f(s[1])} = ${f(s[2])}`, GOLD)] } : d
}
export const stairWays = (n: number, ways: number[]): Picture => done => {
  if (done) return columns(ways.map((v, i) => [v, v, i + 1, i === n - 1 ? 'gold' : i >= n - 3 ? 'leaf' : 'sea']))
  const w = Math.min(34, 300 / n), h = Math.min(20, 120 / n), x0 = (W - w * n) / 2
  return { w: W, h: n * h + 22, marks: range(n).flatMap(i => slab(x0 + i * w, 12 + (n - 1 - i) * h, w - 1, (i + 1) * h, i % 2 ? 'leaf' : 'sea', 5)) }
}
export const settles = (a: number, d: number, k: number, y: number): Picture => after(() => {
  const s = [a]; for (let i = 0; i < 5; i++) s.push(s[i] / d + k)
  const far = Math.abs(a - y), sign = a > y ? 1 : -1
  return plot({ x: [0.5, 7], y: a > y ? [y - far * 0.5, a + far * 0.25] : [a - far * 0.35, y + far * 0.4], lines: [[() => y, 'gold', '7 6']], runs: [[[[7, y], [7, y]], f(y), [6.7, y], [0, sign * 20]]], dots: s.map((v, i) => [i + 1, v, i < 2 ? f(v) : undefined]) })
})
const THREADS: Tone[] = ['sea', 'gold', 'leaf', 'coral']
export const threads = (first: number[], n: number): Picture => done => {
  const p = first.length, shown = done ? p : p * 2, w = Math.min(46, 290 / shown), x0 = (W - w * shown) / 2 - (done ? 0 : 10), marks: Mark[] = range(shown).flatMap(i => slab(x0 + i * w, 12, w - 5, 84, THREADS[first[i % p]], 5))
  if (!done) return { w: W, h: 104, marks: [...marks, text(x0 + shown * w + 14, 60, '…', WHITE, 22)] }
  const at = (n - 1) % p, x = x0 + at * w + w / 2 - 2
  return { w: W, h: 158, marks: [...marks, ...range(p).map(i => text(x0 + i * w + w / 2 - 2, 116, i + 1, i === at ? GOLD : MUTED, 16)), ...arrow([[x, 138], [x, 121]]), text(x, 154, `thread ${n}`, GOLD)] }
}
/** Each square sits along the whole side of the ones before it. */
export const goldenSquares = (s: number[]): Picture => done => {
  let [x0, y0, x1, y1] = [0, 0, 1, 1]
  const at: [number, number, number][] = [[0, 0, 1]]
  s.slice(1).forEach((v, i) => { const q = i % 4; if (q === 0) { at.push([x1, y0, v]); x1 += v } else if (q === 1) { at.push([x0, y0 - v, v]); y0 -= v } else if (q === 2) { at.push([x0 - v, y0, v]); x0 -= v } else { at.push([x0, y1, v]); y1 += v } })
  if (y1 - y0 > x1 - x0) { at.forEach(q => { [q[0], q[1]] = [q[1], q[0]] }); [x0, y0, x1, y1] = [y0, x0, y1, x1] } // always lying on its long side
  const { k, h, to } = fit([[x0, y0], [x1, y1]], 190, 26), tones: Tone[] = ['gold', 'sea', 'leaf', 'coral', 'violet'], marks: Mark[] = []
  at.forEach(([x, y, v], i) => { const [u, w] = to([x, y]), e = v * k - 1.5; marks.push(poly([[u, w], [u + e, w], [u + e, w + e], [u, w + e]], tones[i % 5])); if (v * k > 17) marks.push(text(u + e / 2, w + e / 2 + 6, v, INK, Math.min(19, v * k * 0.7))) })
  if (done) { const [u, v] = to([(x0 + x1) / 2, y0]), [a, b] = to([x1, (y0 + y1) / 2]); marks.push(text(u, v - 8, x1 - x0, GOLD, 19), text(a + 20, b + 6, y1 - y0, GOLD, 19)) }
  return { w: W, h, marks }
}
export const goldenStep = (v: number, next: number): Picture => after(() => bars([{ parts: [[v, 'sea', v]] }, { parts: [[v, 'sea', v], [next - v, 'leaf', next - v]], marks: [[0, next, `${f(next)}, about × 1.618`]] }]))
/** A triangle with its middle cut out, and the middles of what is left, `k` times over. */
export const triangles = (k: number): Picture => done => {
  const cut = ([a, b, c]: P[], n: number): P[][] => { if (!n) return [[a, b, c]]; const m = (p: P, q: P): P => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return [[a, m(a, b), m(a, c)], [m(a, b), b, m(b, c)], [m(a, c), m(b, c), c]].flatMap(t => cut(t as P[], n - 1)) }
  const at = (x: number, n: number, name: string, big = 78): Mark[] => [...cut([[x, 160 - big * 1.73], [x - big, 160], [x + big, 160]], n).map((t, i, all) => poly(t, (['sea', 'gold', 'leaf'] as const)[Math.floor((i * 3) / all.length)])), text(x, 180, name, MUTED, 15)]
  return { w: W, h: 188, marks: done ? at(W / 2, k, `round ${k}`, 86) : [...at(88, 0, 'start'), ...at(252, 1, 'round 1')] }
}

/* ---- chance ---- */
export const twoDice = (hit: (sum: number) => boolean): Picture => done => {
  const s = 24, x0 = W / 2 - 60, marks: Mark[] = []
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) if (i || j) { const x = x0 + i * s, y = 4 + j * s, sum = i + j, edge = !i || !j; if (!edge) marks.push(poly([[x, y], [x + s - 2, y], [x + s - 2, y + s - 2], [x, y + s - 2]], done && hit(sum) ? 'gold' : 'ghost')); if (edge || (done && hit(sum))) marks.push(text(x + s / 2 - 1, y + 17, sum, edge ? MUTED : INK, 15)) }
  return { w: W, h: 7 * s + 8, marks }
}
export const pairs = (n: number): Picture => done => { const p = range(n).map(i => arc(W / 2, 84, 66, 90 - (360 * i) / n, 90 - (360 * i) / n)[0]); return { w: W, h: 168, marks: [...(done ? p.flatMap((a, i) => p.slice(i + 1).map(b => line([a, b], GOLD, 2.5))) : []), ...p.map(([x, y]) => dot(x, y, 12, 'sea'))] } }
export const tosses = (k: number, some: boolean): Picture => after(() => bars(range(k).map(i => ({ name: k > 4 ? undefined : `Toss ${i + 1}`, parts: range(2 ** (i + 1)).map((j): Row['parts'][0] => { const all = j === 0; return [2 ** (k - i - 1), i < k - 1 ? (all ? 'sea' : 'ghost') : all !== some ? 'gold' : 'ghost', all ? (some ? 'T' : 'H') : undefined] }) }))))
export const expected = (p: number, a: number, b: number, y: number): Picture => done => {
  const X = (v: number) => 10 + v * 3.1, top = Math.max(a, b), Y = (v: number) => 128 - (v / top) * 96, marks = [...slab(X(0), Y(a), p * 3.1 - 2, 128 - Y(a), 'sea'), ...slab(X(p), b ? Y(b) : 126, (100 - p) * 3.1 - 2, b ? 128 - Y(b) : 2, 'leaf')]
  marks.push(text(X(p / 2), 146, `${p}%`, MUTED, 15), text(X(50 + p / 2), 146, `${100 - p}%`, MUTED, 15), text(X(p / 2), 166, p < 20 ? a : `${a} mm`), text(X(50 + p / 2), 166, `${b} mm`))
  if (done) marks.push(line([[6, Y(y)], [334, Y(y)]], GOLD, 4, '8 6'))
  return { w: W, h: 174, marks }
}
export const middle = (xs: number[]): Picture => after(() => { const s = [...xs].sort((a, b) => a - b), lo = s[0], n = s.length, step = 326 / n, marks: Mark[] = []; s.forEach((v, i) => { const mid = Math.abs(i - (n - 1) / 2) < 1, h = 24 + ((v - lo) / (s[n - 1] - lo || 1)) * 80, x = 7 + i * step; marks.push(...slab(x, 134 - h, step - 14, h, mid ? 'gold' : 'sea'), text(x + step / 2 - 7, 154, v, mid ? GOLD : WHITE)) }); return { w: W, h: 162, marks } })
export const addArrows = (a: number, b: number, c: number, d: number): Picture => after(() => {
  const pts: P[] = [[0, 0], [a, -b], [a + c, -b - d]], lo = pts.map(p => p[0]), up = pts.map(p => p[1])
  if (Math.max(...lo) === Math.min(...lo)) { pts.push([pts[0][0] + 1, 0]) } if (Math.max(...up) === Math.min(...up)) pts.push([0, 1])
  const { to, h } = fit(pts, 170, 18), [o, p, q] = pts.map(to), same = (u: P, v: P) => u[0] === v[0] && u[1] === v[1]
  return { w: W, h, marks: [...(same(o, p) ? [] : arrow([o, p], '#7fd0ff', 4)), ...(same(p, q) ? [] : arrow([p, q], '#8ff0b8', 4)), ...(same(o, q) ? [] : arrow([o, q], GOLD, 5)), dot(...o, 5, 'pale')] }
})

/* ---- shapes and angles ---- */
export const boxOf = (a: number, b: number, c: number): Picture => done => cubes(box(a, b, c, done ? (_x, _y, z) => (z % 2 ? 'gold' : 'sea') : 'sea'), [[a / 2, b + 0.9, -0.5, a], [a + 0.9, b / 2, -0.5, b], [-0.7, b + 0.7, c / 2, c]], 190)
/** The same box once its faces matter: each pair of opposite faces has one colour and its own area. */
export const skinOf = (a: number, b: number, c: number): Picture => done => {
  if (!done) return boxOf(a, b, c)(false)
  const d = cubes(box(a, b, c, 'sea'), [[a / 2, b, c / 2, a * c], [a, b / 2, c / 2, b * c], [a / 2, b / 2, c, a * b]], 190), faces = TONES.sea.slice(2)
  return { ...d, marks: [...d.marks.flatMap((m): Mark[] => (m.t === 'text' ? [dot(m.x, m.y - 6, 15, '#ffffffd9'), { ...m, c: INK }] : m.t === 'poly' ? [{ ...m, fill: m.fill === faces[0] ? TONES.leaf[2] : m.fill === faces[1] ? TONES.coral[0] : 'gold' }] : [m])), text(284, 22, 'and 3 behind', GOLD, 16)] }
}
export const cubeOf = (k: number): Picture => after(() => cubes(box(k, k, k, 'gold'), [[k / 2, k + 0.9, -0.5, k], [k + 0.9, k / 2, -0.5, k], [-0.7, k + 0.7, k / 2, k]], 170))
export const scaled = (k: number, solid: boolean): Picture => done => cubes([...box(1, 1, 1, 'gold', 0, k + 1), ...(done ? box(k, k, solid ? k : 1, (x, y, z) => ((x + y + z) % 2 ? 'sea' : 'leaf')) : box(k, k, solid ? k : 1, 'ghost').filter(([x, y, z]) => x === k - 1 || y === k - 1 || z === (solid ? k - 1 : 0)))], [], 170)
const ring = (n: number): P[] => range(n).map(i => { const a = Math.PI * (0.5 + (2 * i + 1) / n); return [Math.cos(a), Math.sin(a)] as P })
export const fan = (n: number): Picture => done => { const { to, h } = fit(ring(n), 170, 10), p = ring(n).map(to); return { w: W, h, marks: done ? range(n - 2).flatMap(i => { const c = [p[0], p[i + 1], p[i + 2]], x = c.reduce((s, q) => s + q[0], 0) / 3, y = c.reduce((s, q) => s + q[1], 0) / 3; return [poly(c, i % 2 ? 'gold' : 'sea'), ...(n < 7 ? [text(x, y + 5, '180°', INK, n < 6 ? 15 : 13)] : [])] }) : [poly(p, 'sea')] } }
export const halfBox = (b: number, h: number): Picture => done => { const { to, h: H } = fit([[0, 0], [b, h]], 160), m = b * 0.35, [u, v] = to([b / 2, h]), top = to([m, 0]), foot = to([m, h]); return { w: W, h: H, marks: [...(done ? [poly([to([0, 0]), to([b, 0]), to([b, h]), to([0, h])], 'gold', 0.5)] : []), poly([to([0, h]), top, to([b, h])], 'sea'), line([top, foot], INK, 2, '5 5'), text(u, v + 21, b), text(foot[0] + 16, (top[1] + foot[1]) / 2 + 18, h, INK)] } }
export const tableTop = (b: number, t: number, h: number): Picture => done => { const e = t / 2, { to, h: H } = fit([[0, 0], [b + t, h]], 160), [u, v] = to([b / 2 + e, h]), top = to([b / 2 + e, 0]); return { w: W, h: H, marks: [poly([to([e, 0]), to([e + b, 0]), to([b + t, h]), to([0, h])], 'sea'), ...(done ? [poly([to([e / 2, 0]), to([b + e * 1.5, 0]), to([b + e * 1.5, h]), to([e / 2, h])], 'gold', 0.6)] : []), text(top[0], top[1] - 7, b), text(u, v + 21, b + t), line([top, [u, v]], INK, 2, '5 5'), text(u + 16, (top[1] + v) / 2 + 6, h, INK)] } }
export const roundOf = (q: number): Picture => done => { const x = W / 2, y = 82, r = 72; return { w: W, h: 164, marks: [poly(arc(x, y, r, 0, 360), 'sea'), ...(done ? [poly([[x, y], [x + r, y], [x + r, y - r], [x, y - r]], 'gold', 0.6), text(x + r + 44, y - 32, `${q} × ${q}`, GOLD)] : []), line([[x, y], [x + r, y]], INK, 3), dot(x, y, 4, INK), text(x + 34, y + 20, q, INK)] } }
const KIND: Record<string, string> = { cube: 'cube', tetrahedron: 'tetra', octahedron: 'octa', dodecahedron: 'dodeca', icosahedron: 'icosa' }
/** A see-through solid. Once answered, its edges are drawn on, the far ones thinner. */
export const crystal = (name: string): Picture => done => {
  const { F } = solid(KIND[name], 1, '#63CDF2'), turn = ([x, y, z]: number[]) => { const a = 0.32, c = Math.cos(a), s = Math.sin(a), X = c * x - s * y, Y = s * x + c * y; return [X, 0.94 * z - 0.34 * Y, 0.94 * Y + 0.34 * z] }
  const faces = F.map(({ p }) => { const q = p.map(turn); return { q, z: q.reduce((s, v) => s + v[2], 0) / q.length } }).sort((a, b) => a.z - b.z), { to, h } = fit(faces.flatMap(({ q }) => q.map((v): P => [v[0], -v[1]])), 170, 10)
  const mid = faces.reduce((s, c) => s + c.z, 0) / faces.length
  return { w: W, h, marks: faces.flatMap(({ q, z }, i): Mark[] => { const p = q.map((v): P => to([v[0], -v[1]])), front = z > mid + 0.02; return [poly(p, (['sea', 'violet', 'leaf'] as const)[i % 3], front ? 0.6 : 0.4), ...(done ? [line([...p, p[0]], GOLD, front ? 3 : 1.3)] : [])] }) }
}
export const beam = (up: number, across: number, long: number, want: 'long' | 'up'): Picture => done => { const { to, h } = fit([[0, 0], [across, up]], 160, 26), a = to([0, 0]), b = to([0, up]), c = to([across, up]); return { w: W, h, marks: [poly([a, b, c], 'sea', 0.45), line([a, c], GOLD, 5), line([b, [b[0], b[1] - 12], [b[0] + 12, b[1] - 12], [b[0] + 12, b[1]]], WHITE), text(a[0] - 22, (a[1] + b[1]) / 2 + 6, want === 'up' ? ask(done, up) : up, want === 'up' ? GOLD : WHITE), text((b[0] + c[0]) / 2, b[1] + 21, across), text((a[0] + c[0]) / 2 + 26, (a[1] + c[1]) / 2 - 10, want === 'long' ? ask(done, long) : long, want === 'long' ? GOLD : WHITE)] } }
/** A triangle with the angles a and b at its foot. */
export const cornersOf = (a: number, b: number, names: (done: boolean) => [string, string, string]): Picture => done => {
  const A = Math.tan((a * Math.PI) / 180), B = Math.tan((b * Math.PI) / 180), x = a === 90 ? 0 : b === 90 ? 1 : B / (A + B), y = a === 90 ? B : x * A, { to, h } = fit([[0, 0], [1, 0], [x, -y]], 180, 32), p = to([0, 0]), q = to([1, 0]), r = to([x, -y]), c = 180 - a - b, n = names(done), hue = names(false).map(s => (s === '?' ? GOLD : WHITE))
  return { w: W, h, marks: [poly([p, q, r], 'sea', 0.55), poly([p, ...arc(...p, 20, 0, a)], 'pale'), poly([q, ...arc(...q, 20, 180 - b, 180)], 'pale'), poly([r, ...arc(...r, 20, 180 + a, 180 + a + c)], 'gold'), text(p[0] - 26, p[1] + 10, n[0], hue[0]), text(q[0] + 26, q[1] + 10, n[1], hue[1]), text(r[0], r[1] - 9, n[2], hue[2])] }
}
export const onCircle = (deg: number, fn: string): Picture => done => {
  const x = W / 2, y = 86, r = 68, [u, v] = arc(x, y, r, deg, deg)[0]
  return { w: W, h: 172, marks: [poly(arc(x, y, r, 0, 360), '#ffffff', 0.12), line([[x - 82, y], [x + 82, y]], '#ffffff99'), line([[x, 4], [x, 168]], '#ffffff99'), poly([[x, y], ...arc(x, y, 24, 0, deg)], 'gold', 0.8), ...(done && fn !== 'cos' ? [line([[u, y], [u, v]], '#8ff0b8', 9), text(290, 40, 'up is sin', '#8ff0b8')] : []), ...(done && fn !== 'sin' ? [line([[x, y], [u, y]], '#ff8a9a', 9), text(290, 62, 'across is cos', '#ff8a9a')] : []), line([[x, y], [u, v]], '#8fd4ff', 4), dot(u, v, 7, 'sea'), text(44, 28, `${deg}°`, GOLD, 19)] }
}
export const partCircle = (deg: number, name: string): Picture => done => { const x = W / 2, y = 82, r = 72; return { w: W, h: 164, marks: [poly(arc(x, y, r, 0, 360), 'ghost'), ...(deg < 360 ? [poly([[x, y], ...arc(x, y, r, 0, deg)], 'gold')] : [poly(arc(x, y, r, 0, 360), 'gold')]), ...(done ? [line([[x - r - 10, y], [x + r + 10, y]], WHITE, 2, '6 5'), text(x - 118, y + 6, '180° = π', MUTED)] : []), text(292, 30, done ? name : `${deg}°`, GOLD, 19)] } }
export const hands = (h: number, m: number, y: number): Picture => done => {
  const base = dial([12, ...range(11).map(i => i + 1)], null, null), x = W / 2, c = 90, hour = 90 - 30 * h - m / 2, min = 90 - 6 * m, d = ((hour - min + 540) % 360) - 180, turn = d === -180 ? 180 : d
  return { ...base, marks: [...base.marks, ...(done ? [poly([[x, c], ...arc(x, c, 30, min, min + turn)], 'gold', 0.85), text(x + 122, c + 6, `${f(y)}°`, GOLD, 19)] : []), line([[x, c], arc(x, c, 32, hour, hour)[0]], '#8fd4ff', 7), line([[x, c], arc(x, c, 48, min, min)[0]], WHITE, 4)] }
}

/* ---- curves ---- */
export const wave = (a: number, b: number, c: number): Picture => after(() => plot({ x: [0, 360], lines: [[x => a * Math.sin((b * x * Math.PI) / 180) + c, 'sea'], [() => a + c, 'gold', '7 6']], dots: [[90 / b, a + c, f(a + c), true]] }))
export const oneWave = (b: number): Picture => after(() => plot({ x: [0, Math.min(360, 1080 / b)], lines: [[x => Math.sin((b * x * Math.PI) / 180), 'sea']], runs: [[[[0, 0], [360 / b, 0]], `${360 / b}°`, [360 / b, 0], [29, 15]]], dots: [[360 / b, 0, undefined, true]] }))
export const slopeBetween = (x: number, y: number, w: number, m: number): Picture => done => plot({ x: [Math.min(0, x) - 1, Math.max(0, x + w) + 1], lines: [[t => y + m * (t - x), 'sea']], dots: [[x, y], [x + w, y + m * w]], runs: done ? [[[[x, y], [x + w, y]], f(w), [x + w / 2, y], [0, m > 0 ? 14 : -14]], [[[x + w, y], [x + w, y + m * w]], f(m * w), [x + w, y + (m * w) / 2], [18, 0]]] : [] })
export const readLine = (a: number, b: number, x: number): Picture => done => { const y = a * x + b, g = (t: number) => a * t + b; return plot({ x: [Math.min(0, x) - 1, Math.max(0, x) + 1], lines: [[g, 'sea']], runs: done ? [[[[x, 0], [x, y], [0, y]]]] : [], dots: done ? [[x, y, f(y), true]] : [], ticks: [[x, `x = ${f(x)}`]] }) }
export const crossings = (g: (x: number) => number, at: number[], x: [number, number]): Picture => after(() => plot({ x, lines: [[g, 'sea']], dots: at.map((v, i) => [v, 0, f(v), i === at.length - 1]) }))
export const turning = (g: (x: number) => number, h: number, value: 'x' | 'y'): Picture => after(() => plot({ x: [Math.min(-1, h - 4), h + 4], lines: [[g, 'sea']], dots: [[h, g(h), value === 'x' ? `x = ${f(h)}` : `y = ${f(g(h))}`, true]] }))
/** Two lines on a true scale, so that a right angle looks like one. */
export const twoSlopes = (g: (x: number) => number, k: (x: number) => number, y: number): Picture => after(() => plot({ x: [-6, 6], y: [y - 2.35, y + 2.35], lines: [[g, 'sea'], [k, 'coral']] }))
export const twoLines = (g: (x: number) => number, k: (x: number) => number, at: number, x: [number, number]): Picture => after(() => plot({ x, lines: [[g, 'sea'], [k, 'coral']], dots: [[at, g(at), `x = ${f(at)}`, true]] }))
/** The curve at a point, then the straight line that has its slope there. */
export const slopeAt = (g: (x: number) => number, x: number, m: number, name = 'x'): Picture => done => { const all = range(41).map(i => g(((x + 1.5) * i) / 40)), lo = Math.min(0, ...all), hi = Math.max(0, ...all); return plot({ x: [0, x + 1.5], y: [lo, hi], lines: [[g, 'sea'], ...(done ? [[t => g(x) + m * (t - x), 'gold'] as [(x: number) => number, Tone]] : [])], dots: [[x, g(x), undefined, done]], ticks: [[x, `${name} = ${x}`]] }) }
export const areaUnder = (g: (x: number) => number, k: number): Picture => done => plot({ x: [0, k], lines: [[g, 'sea']], y: [0, g(k) * 1.25], under: g, dots: done ? [[k, g(k), f(g(k))]] : [], ticks: [[k, `x = ${k}`]] })
const SHAPES: Record<string, (x: number) => number> = { Falling: x => 2 - x + 0.12 * x * x, Rising: x => x + 1 - 0.1 * x * x, 'At a peak': x => 3 - x * x / 2, 'In a dip': x => 0.4 + x * x / 2 }
export const hereIs = (what: string): Picture => after(() => plot({ x: [-2.4, 2.4], lines: [[SHAPES[what], 'sea']], dots: [[0, SHAPES[what](0), 'here', true]] }))
/** (x + a)(x + b) as the area of a rectangle. */
export const areaModel = (a: number, b: number): Picture => done => {
  const X = [70, 190, 290], Y = [30, 100, 158], n = (v: number) => (v < 0 ? f(v) : `+${v}`), cell = (i: number, j: number, tone: Tone, s: string): Mark[] => [poly([[X[i], Y[j]], [X[i + 1] - 2, Y[j]], [X[i + 1] - 2, Y[j + 1] - 2], [X[i], Y[j + 1] - 2]], tone), ...(done ? [text((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2 + 6, s, INK, 19)] : [])], x = (v: number) => (Math.abs(v) === 1 ? (v < 0 ? '−x' : 'x') : `${f(v)}x`)
  return { w: W, h: 164, marks: [text(130, 20, 'x'), text(240, 20, n(b)), text(48, 71, 'x'), text(48, 135, n(a)), ...cell(0, 0, 'sea', 'x²'), ...cell(1, 0, 'gold', x(b)), ...cell(0, 1, 'gold', x(a)), ...cell(1, 1, 'leaf', f(a * b))] }
}
