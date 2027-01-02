import { glassSprite, pool } from './kit/iso-glass.js'
import { BUILDINGS as SHAPES, PAL, atLevel, bird, cone, flower, project, tile, tree, type Thing } from './kit/iso-kit.js'
import { STONES, polyhedron } from './kit/iso-stones.js'
import { rng } from './math'
import { DPR, building, made, washed } from './Plot'
import { levelOf, type PlotId, type Save } from './save'
import { biomeOf, cellOf, edge, lotsOf, spare, villages, whoIsAt, type Biome, type Cell } from './world'

/** Draws the map, and what goes on in its villages. One lot is LOT px from its middle to its left or right corner at zoom 1. */
export const LOT = 84
const U = 13, SPAN = LOT / U // px in one unit of a building's shape, and how many of those a lot is wide
export const at = (x: number, y: number) => ({ x: (x - y) * LOT, y: ((x + y) * LOT) / 2 })
type K = CanvasRenderingContext2D
type Pt = { x: number; y: number }
type Sprite = { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number }

const GROUND: Record<Biome, { c: string; spots: [string, string]; grows: [string, () => Thing, number][] }> = {
  meadow: { c: PAL.leafB, spots: ['#7fdca6', '#48b57c'], grows: [['tree', () => tree(0.42), 24], ['cone', () => cone(1.4), 24], ['flower', () => flower(), 20], ['tree2', () => tree(0.5, PAL.leaf), 24]] },
  beach: { c: '#FFE3A6', spots: ['#fff0c9', '#f3cd84'], grows: [['sandstone', () => STONES.sandstone(), 11], ['flower3', () => flower(PAL.seed, 0.4), 20], ['tree3', () => tree(0.34, PAL.leafB), 26], ['marble', () => STONES.marble(), 9]] },
  blossom: { c: '#F6B4CC', spots: ['#ffd0e0', '#e795b6'], grows: [['tree4', () => tree(0.46, PAL.blossom), 26], ['tree5', () => tree(0.38, PAL.white), 26], ['flower4', () => flower(PAL.gate, 0.4), 20], ['flower5', () => flower(PAL.white, 0.5), 20]] },
  snow: { c: '#E3EFF9', spots: ['#ffffff', '#c9dcee'], grows: [['cone2', () => cone(1.5, '#8FC6DA'), 24], ['halite', () => STONES.halite(), 9], ['cone3', () => cone(1.1, '#B9E0EC'), 24], ['flower6', () => flower(PAL.cobalt, 0.4), 18]] },
  dusk: { c: '#F2A07A', spots: ['#ffbd9b', '#db8260'], grows: [['pyrite', () => STONES.pyrite(), 9], ['cone4', () => cone(1.3, PAL.gate), 24], ['sandstone', () => STONES.sandstone(), 11], ['amber', () => STONES.amber(), 8]] },
  night: { c: '#8E88D8', spots: ['#aaa4ea', '#746dc2'], grows: [['geode', () => STONES.geode(), 9], ['obsidian', () => STONES.obsidian(), 9], ['cone5', () => cone(1.4, PAL.cobalt), 24], ['flower7', () => flower(PAL.water, 0.5), 20]] },
}
const put = (k: K, g: Sprite, x: number, y: number, s = 1, tall = s) => k.drawImage(g.canvas, x + g.x * s, y + g.y * tall, g.w * s, g.h * tall)
const sprite = (key: string, f: () => Thing, u: number) => glassSprite(made(`v-${key}`, f), { U: u, dpr: DPR }) as Sprite
const bit = (kind: string, c: string, r: number) => sprite(`bit-${kind}-${c}-${r}`, () => polyhedron(kind, 0.5, c, 0), r * 2)

const grounds = new Map<string, Sprite>()
/** The slab a land is made of, with a few squares of lighter and darker ground. */
const slab = (kind: Biome | 'covered'): Sprite => {
  const got = grounds.get(kind); if (got) return got
  const g = glassSprite(made(`v-land-${kind}`, () => tile(kind === 'covered' ? '#D9D5E3' : GROUND[kind].c, 0.15)), { U: LOT * 2, dpr: DPR }) as Sprite
  const canvas = document.createElement('canvas'), k = canvas.getContext('2d')!, out = { ...g, canvas }
  canvas.width = g.canvas.width; canvas.height = g.canvas.height; k.drawImage(g.canvas, 0, 0)
  if (kind !== 'covered') {
    k.setTransform(DPR, 0, 0, DPR, -g.x * DPR, -g.y * DPR)
    const r = rng(kind.length * 77 + kind.charCodeAt(1)), n = 12
    for (let i = 0; i < 26; i++) { const a = Math.floor(r() * n) / n - 0.5, b = Math.floor(r() * n) / n - 0.5; k.globalAlpha = 0.5; flat(k, [[a, b], [a + 1 / n, b], [a + 1 / n, b + 1 / n], [a, b + 1 / n]].map(([x, y]) => at(x * 2, y * 2)), GROUND[kind].spots[i % 2]) }
  }
  grounds.set(kind, out); return out
}
const flat = (k: K, ps: Pt[], fill: string) => { k.beginPath(); ps.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](p.x, p.y)); k.closePath(); k.fillStyle = fill; k.fill() }
/** A flat rectangle on the ground, in lots. */
const strip = (k: K, x0: number, y0: number, x1: number, y1: number, fill: string, down = 0) => flat(k, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => { const p = at(x, y); return { x: p.x, y: p.y + down } }), fill)

// ---- people: small solids, like the swarm, that walk round each building and over to its neighbours
const RING = 0.415, WIDE = 0.036
const TURNS = [[0, -1], [1, 0], [0, 1], [-1, 0]] // the neighbour past each side of the ring
const corner = (i: number) => [[-RING, -RING], [RING, -RING], [RING, RING], [-RING, RING]][((i % 4) + 4) % 4]
/** A point on the ring round a lot. `s` goes from 0 to 4, one for each side. */
const onRing = (lot: Cell, s: number): Cell => { const i = Math.floor(s), f = s - i, a = corner(i), b = corner(i + 1); return { x: lot.x + a[0] + (b[0] - a[0]) * f, y: lot.y + a[1] + (b[1] - a[1]) * f } }
type Walker = { lot: Cell; s: number; way: 1 | -1; pace: number; over?: { to: Cell; side: number; f: number }; look: Sprite; beat: number }
const KINDS: [string, string][] = [['cube', PAL.gate], ['octa', PAL.seed], ['icosa', PAL.cobalt], ['tetra', PAL.blossom], ['dodeca', PAL.white], ['octa', PAL.gate], ['cube', PAL.water]]
const step = (w: Walker, dt: number, linked: (from: Cell, side: number) => boolean) => {
  if (w.over) {
    w.over.f += dt * w.pace * 2.4
    if (w.over.f >= 1) { w.lot = w.over.to; w.s = ((w.over.side + 2) % 4) + 0.5; w.over = undefined; w.way = Math.random() < 0.5 ? 1 : -1 }
    return
  }
  const before = w.s, now = before + w.way * dt * w.pace * 0.55, side = Math.floor(before), mid = side + 0.5
  if ((before - mid) * (now - mid) < 0 && linked(w.lot, side) && Math.random() < 0.6) w.over = { to: { x: w.lot.x + TURNS[side][0], y: w.lot.y + TURNS[side][1] }, side, f: 0 }
  w.s = (now + 4) % 4
}
const whereIs = (w: Walker): Cell => {
  if (!w.over) return onRing(w.lot, w.s)
  const a = onRing(w.lot, w.over.side + 0.5), b = onRing(w.over.to, ((w.over.side + 2) % 4) + 0.5), f = w.over.f
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}

// ---- what each building does once it is part of a village
type Life = (k: K, t: number, p: (x: number, y: number, z: number) => Pt, front: boolean) => void
const TAU = Math.PI * 2, wrap = (n: number) => n - Math.floor(n)
const dab = (k: K, g: Sprite, p: Pt, alpha = 1, s = 1) => { k.globalAlpha = Math.max(0, Math.min(1, alpha)); put(k, g, p.x, p.y, s); k.globalAlpha = 1 }
const glint = (k: K, p: Pt, r: number, alpha: number, c = '#fff6cf') => { k.globalAlpha = Math.max(0, alpha); flat(k, [{ x: p.x, y: p.y - r }, { x: p.x + r * 0.35, y: p.y - r * 0.35 }, { x: p.x + r, y: p.y }, { x: p.x + r * 0.35, y: p.y + r * 0.35 }, { x: p.x, y: p.y + r }, { x: p.x - r * 0.35, y: p.y + r * 0.35 }, { x: p.x - r, y: p.y }, { x: p.x - r * 0.35, y: p.y - r * 0.35 }], c); k.globalAlpha = 1 }
const each = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }
const LIFE: Record<PlotId, Life> = {
  // Grain leaps from the path into the roof.
  granary: (k, t, p, front) => front && each(5, i => { const f = wrap(t * 0.32 + i / 5), d = i % 2; dab(k, bit('octa', PAL.seed, 3.4), p(d ? 2.3 * (1 - f) : 0.6 * (1 - f), d ? 0.6 * (1 - f) : 2.3 * (1 - f), 2 * f + 4 * f * (1 - f) * 1.5), Math.min(1, (1 - f) * 6)) }),
  // Water runs down the channel.
  aqueduct: (k, t, p, front) => front && each(7, i => { const f = wrap(t * 0.22 + i / 7), x = -1.95 + 3.8 * f, z = 2.24 - 1.12 * (x + 2) / 4 + 0.02, dz = -0.28 * 0.24; k.globalAlpha = 0.85; flat(k, [p(x, -0.12, z), p(x + 0.24, -0.12, z + dz), p(x + 0.24, 0.12, z + dz), p(x, 0.12, z)], '#effbff'); k.globalAlpha = 1 }),
  orchard: (k, t, p, front) => front && each(9, i => { const f = wrap(t * 0.16 + i * 0.37), x = 0.9 + ((i * 7) % 5) * 0.12 - f * 0.9, y = -1.1 + ((i * 3) % 9) * 0.27; dab(k, bit('tetra', PAL.blossom, 2.6), p(x + Math.sin(t * 2 + i) * 0.16, y, 1.5 * (1 - f)), Math.min(1, (1 - f) * 4, f * 8)) }),
  // The beam sweeps right round, behind the tower and in front of it.
  lighthouse: (k, t, p, front) => {
    const a = t * 0.7, near = Math.cos(a) + Math.sin(a) > 0; if (near !== front) return
    const o = p(0, 0, 3.74), l = p(4 * Math.cos(a - 0.2), 4 * Math.sin(a - 0.2), 3.74), r = p(4 * Math.cos(a + 0.2), 4 * Math.sin(a + 0.2), 3.74)
    const g = k.createLinearGradient(o.x, o.y, (l.x + r.x) / 2, (l.y + r.y) / 2); g.addColorStop(0, 'rgba(255,244,190,.9)'); g.addColorStop(1, 'rgba(255,227,166,0)'); flat(k, [o, l, r], g as unknown as string)
  },
  observatory: (k, t, p, front) => {
    if (!front) return
    each(5, i => glint(k, p(1.9 + (i % 3) * 0.7, -0.9 + ((i * 2) % 5) * 0.5, 3.5 + (i % 2) * 0.7), 3.6, 0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.9)))
    const f = wrap(t * 0.18) * 4; if (f < 1) { const q = p(3 - f * 2.6, -1.6 + f * 1.2, 5 - f * 0.8); glint(k, q, 5, 1 - f); k.globalAlpha = 0.6 * (1 - f); k.strokeStyle = '#fff6cf'; k.lineWidth = 1.4; const e = p(3 - Math.max(0, f - 0.3) * 2.6, -1.6 + Math.max(0, f - 0.3) * 1.2, 5 - Math.max(0, f - 0.3) * 0.8); k.beginPath(); k.moveTo(e.x, e.y); k.lineTo(q.x, q.y); k.stroke(); k.globalAlpha = 1 }
  },
  // A small rain cloud goes round the tower.
  weatherTower: (k, t, p, front) => {
    const a = t * 0.45, x = 1.5 * Math.cos(a), y = 1.5 * Math.sin(a); if (x + y > 0 !== front) return
    each(6, i => { const f = wrap(t * 0.9 + i / 6), q = p(x - 0.35 + (i % 3) * 0.3, y + (i % 2) * 0.3 - 0.1, 3 * (1 - f)); k.globalAlpha = 0.8 * (1 - f * 0.5); flat(k, [{ x: q.x - 0.9, y: q.y }, { x: q.x, y: q.y - 6 }, { x: q.x + 0.9, y: q.y }, { x: q.x, y: q.y + 1 }], '#bdeaff') })
    k.globalAlpha = 1; dab(k, bit('icosa', PAL.white, 8), p(x, y, 3)); dab(k, bit('icosa', PAL.white, 6), p(x + 0.45, y - 0.25, 3)); dab(k, bit('icosa', PAL.white, 5.5), p(x - 0.35, y + 0.4, 2.95))
  },
  workshop: (k, t, p, front) => front && each(4, i => { const f = wrap(t * 0.24 + i / 4); dab(k, bit(['cube', 'octa', 'icosa', 'tetra'][i], [PAL.seed, PAL.blossom, PAL.water, PAL.gate][i], 4), p(-1 + (i % 3) * 0.8 + Math.sin(t + i) * 0.1, -0.4, 1.8 + 2.4 * f), Math.min(1, (1 - f) * 2.5), Math.min(1, f * 4)) }),
  clockTower: (k, t, p, front) => {
    if (!front) return
    for (const side of [0, 1]) {
      const q = (u: number, v: number) => (side ? p(0.9, -u, 2.7 + v) : p(u, 0.9, 2.7 + v))
      flat(k, Array.from({ length: 20 }, (_, i) => q(0.42 * Math.cos((i * TAU) / 20), 0.42 * Math.sin((i * TAU) / 20))), '#fbfaff')
      const hand = (a: number, l: number, w: number) => { const s = Math.sin(a), c = Math.cos(a); flat(k, [q(-w * c, w * s), q(w * c, -w * s), q(l * s, l * c)], PAL.ink) }
      hand(t * 1.1, 0.38, 0.05); hand((t * 1.1) / 12, 0.26, 0.07)
    }
  },
  // Light climbs one layer at a time.
  pyramid: (k, t, p, front) => {
    if (!front) return
    const l = Math.floor(t * 1.8) % 8; if (l < 5) { const h = (5 - l) * 0.29, z0 = l * 0.46, z1 = z0 + 0.46; k.globalAlpha = 0.5 * (1 - wrap(t * 1.8) * 0.6); flat(k, [p(-h, h, z0), p(h, h, z0), p(h, h, z1), p(-h, h, z1)], '#fffbe6'); flat(k, [p(h, h, z0), p(h, -h, z0), p(h, -h, z1), p(h, h, z1)], '#fff3c4'); k.globalAlpha = 1 }
    else glint(k, p(0, 0, 2.7), 9, Math.sin((wrap((t * 1.8) / 8) * 8 - 5) / 3 * Math.PI))
  },
  // The lamps count up in binary, and the dish calls out.
  signalHouse: (k, t, p, front) => {
    if (!front) return
    const n = Math.floor(t * 3)
    each(12, i => { const on = (n >> i) & 1, c = 3 - (i % 4), j = Math.floor(i / 4), a = -0.78 + c * 0.42, z = 0.5 + j * 0.6, f = on ? '#ffd84d' : '#2a2652'; flat(k, [p(a, 1.06, z), p(a + 0.3, 1.06, z), p(a + 0.3, 1.06, z + 0.38), p(a, 1.06, z + 0.38)], f); flat(k, [p(1.06, -a, z), p(1.06, -a - 0.3, z), p(1.06, -a - 0.3, z + 0.38), p(1.06, -a, z + 0.38)], f) })
    const o = p(0, 0, 3.9); k.strokeStyle = '#fff'; k.lineWidth = 1.5; each(3, i => { const f = wrap(t * 0.5 + i / 3); k.globalAlpha = 0.7 * (1 - f); k.beginPath(); k.ellipse(o.x, o.y, 4 + f * 20, 2 + f * 10, 0, 0, TAU); k.stroke() }); k.globalAlpha = 1
  },
  // The shuttle runs across and back, and leaves a row of light in the cloth.
  loom: (k, t, p, front) => {
    if (!front) return
    const go = wrap(t * 0.45) * 2, x = -1.1 + 2.2 * (go < 1 ? go : 2 - go), row = Math.floor(t * 0.9) % 8, z = 2.95 - (row + 0.5) * 0.28, from = go < 1 ? -1.15 : 1.15
    k.globalAlpha = 0.6; flat(k, [p(from, 0.63, z - 0.1), p(x, 0.63, z - 0.1), p(x, 0.63, z + 0.1), p(from, 0.63, z + 0.1)], '#fff6cf'); k.globalAlpha = 1
    dab(k, bit('octa', PAL.water, 4.5), p(x, 0.75, z - 0.12))
  },
  // Pages take off from the roof.
  library: (k, t, p, front) => front && each(5, i => { const f = wrap(t * 0.17 + i / 5), a = t * 0.8 + i * 2.1, q = p(Math.cos(a) * (0.3 + f), Math.sin(a) * (0.3 + f), 2.7 + 2.3 * f), w = 4.5, h = Math.sin(t * 9 + i) * 2.4; k.globalAlpha = Math.min(1, f * 6, (1 - f) * 2.5); flat(k, [q, { x: q.x - w, y: q.y - h }, { x: q.x - w, y: q.y - h - 3.4 }, { x: q.x, y: q.y - 3.4 }], '#ffffff'); flat(k, [q, { x: q.x + w, y: q.y - h }, { x: q.x + w, y: q.y - h - 3.4 }, { x: q.x, y: q.y - 3.4 }], '#dcd8f4'); k.globalAlpha = 1 }),
  garden: (k, t, p, front) => each(4, i => { const a = t * (0.5 + i * 0.09) + i * 1.7, x = 1.8 * Math.cos(a), y = 1.8 * Math.sin(a); if (x + y > 0 !== front) return; const q = p(x, y, 1.2 + 0.5 * Math.sin(t * 1.7 + i * 2)), w = 1.2 + 3.4 * Math.abs(Math.sin(t * 8 + i)), c = [PAL.gate, PAL.seed, PAL.cobalt, PAL.blossom][i]; flat(k, [q, { x: q.x - w, y: q.y - 4.4 }, { x: q.x - w, y: q.y + 1.6 }], c); flat(k, [q, { x: q.x + w, y: q.y - 4.4 }, { x: q.x + w, y: q.y + 1.6 }], c) }),
  stepwell: (k, t, p, front) => {
    if (!front) return
    const o = p(0, 0, 0.12); k.strokeStyle = '#fff'; k.lineWidth = 1; each(2, i => { const f = wrap(t * 0.45 + i / 2); k.globalAlpha = 0.9 * (1 - f); k.beginPath(); k.ellipse(o.x, o.y, 1 + f * 7, 0.5 + f * 3.5, 0, 0, TAU); k.stroke() }); k.globalAlpha = 1
    each(4, i => glint(k, p(1.6 * Math.cos(i * 1.57 + 0.78), 1.6 * Math.sin(i * 1.57 + 0.78), 1), 4, 0.5 + 0.5 * Math.sin(t * 2 + i * 1.6), '#ffe27a'))
  },
  // A moon goes round the ring.
  planetarium: (k, t, p, front) => { const a = t * 0.8; if (Math.cos(a) + Math.sin(a) > 0 !== front) return; dab(k, bit('dodeca', PAL.white, 4.5), p(1.9 * Math.cos(a), 1.9 * Math.sin(a), 1.85 + 0.53 * Math.sin(a - 0.6))) },
}

const shades = new Map<HTMLCanvasElement, HTMLCanvasElement>()
const dark = (c: HTMLCanvasElement) => shades.get(c) ?? shades.set(c, washed(c, 'rgba(43,38,74,.55)')).get(c)!
/** The lighthouse's own beam is left off here, because the map turns a moving one. */
const shapeOn = (id: PlotId, level: number) => (id === 'lighthouse' ? made(`map-lighthouse${level}`, () => atLevel((SHAPES.lighthouse as (beam: boolean) => Thing)(false), level)) : building(id, level))

type Ready = { save: Save; living: Set<PlotId>; groups: { ids: PlotId[]; mid: Pt }[]; walkers: Walker[] }
/** Works out who lives where. Called when the town changes, not on every frame. */
export const settleIn = (save: Save, before?: Ready): Ready => {
  const groups = villages(save.at).map(ids => { const ps = ids.map(id => at(save.at[id]!.x, save.at[id]!.y)); return { ids, mid: { x: ps.reduce((n, p) => n + p.x, 0) / ps.length, y: ps.reduce((n, p) => n + p.y, 0) / ps.length } } })
  const living = new Set(groups.flatMap(g => g.ids))
  if (before && JSON.stringify(before.save.at) === JSON.stringify(save.at)) return { ...before, save, living, groups }
  const walkers = groups.flatMap(g => g.ids).flatMap((id, i) => [0, 1, 2].map((j): Walker => { const [kind, c] = KINDS[(i * 3 + j) % KINDS.length]; return { lot: save.at[id]!, s: (i * 1.3 + j * 1.45) % 4, way: (i + j) % 2 ? 1 : -1, pace: 0.6 + ((i * 5 + j * 3) % 7) * 0.06, look: bit(kind, c, 5.4), beat: i + j * 2.1 } }))
  return { save, living, groups, walkers }
}

export type Shown = { x: number; y: number; zoom: number; w: number; h: number } // where on the screen the middle of the home land is
/** `born` says when each land and building arrived, in the same seconds as `t`, so new ones can rise. `holding` lights up the free lots. */
export function paint(k: K, ready: Ready, v: Shown, t: number, dt: number, born: Map<string, number>, holding: PlotId | null, dim: (id: PlotId) => boolean) {
  const { save, living, walkers, groups } = ready
  k.setTransform(DPR * v.zoom, 0, 0, DPR * v.zoom, v.x * DPR, v.y * DPR)
  const seen = (p: Pt, r: number) => { const x = p.x * v.zoom + v.x, y = p.y * v.zoom + v.y, q = r * v.zoom; return x > -q && x < v.w + q && y > -q && y < v.h + q }
  const mid = (land: string) => { const c = cellOf(land); return at(c.x * 2 + 0.5, c.y * 2 + 0.5) }
  const rise = (key: string, over = 0.8) => { const b = born.get(key); return b === undefined ? 1 : Math.min(1, Math.max(0, (t - b) / over)) }
  const back = (f: number) => 1 + 2.2 * (f - 1) ** 3 + 1.2 * (f - 1) ** 2 // a little past the mark, then back
  const order = (a: string, b: string) => { const p = cellOf(a), q = cellOf(b); return p.x + p.y - q.x - q.y }

  const more = spare(save) > 0, lands = [...save.lands].sort(order)
  for (const l of edge(save.lands)) { const m = mid(l); if (!seen(m, LOT * 2.4)) continue; k.globalAlpha = more ? 0.5 + 0.12 * Math.sin(t * 2.6) : 0.13; put(k, slab(more ? biomeOf(l) : 'covered'), m.x, m.y) }
  k.globalAlpha = 1
  for (const l of lands) { const m = mid(l); if (seen(m, LOT * 2.6)) pool(k, m.x, m.y + 34, LOT * 1.55, PAL.shadow, 0.3) }
  for (const l of lands) { const m = mid(l), f = rise(l); if (!seen(m, LOT * 2.4)) continue; k.globalAlpha = Math.min(1, f * 2); put(k, slab(biomeOf(l)), m.x, m.y + (1 - back(f)) * 90) }
  k.globalAlpha = 1

  // Paths: a ring round each building in a village, and a way across to each neighbour.
  for (const pass of [0, 1]) for (const id of living) {
    const c = save.at[id]!, w = WIDE + (pass ? 0 : 0.008), fill = pass ? '#fff0c4' : '#c99a5b', down = pass ? 0 : 2, o = RING
    strip(k, c.x - o - w, c.y - o - w, c.x + o + w, c.y - o + w, fill, down); strip(k, c.x - o - w, c.y + o - w, c.x + o + w, c.y + o + w, fill, down)
    strip(k, c.x - o - w, c.y - o, c.x - o + w, c.y + o, fill, down); strip(k, c.x + o - w, c.y - o, c.x + o + w, c.y + o, fill, down)
    if (whoIsAt(save.at, { x: c.x + 1, y: c.y })) strip(k, c.x + o, c.y - w * 1.6, c.x + 1 - o, c.y + w * 1.6, fill, down)
    if (whoIsAt(save.at, { x: c.x, y: c.y + 1 })) strip(k, c.x - w * 1.6, c.y + o, c.x + w * 1.6, c.y + 1 - o, fill, down)
  }
  if (holding) for (const l of lands) for (const c of lotsOf(l)) {
    const who = whoIsAt(save.at, c); if (who === holding || (who && !save.at[holding])) continue
    const joins = joining(save, holding, c), r = 0.44
    k.globalAlpha = (who ? 0.3 : joins ? 0.85 : 0.5) + 0.12 * Math.sin(t * 4); strip(k, c.x - r, c.y - r, c.x + r, c.y + r, joins && !who ? PAL.seed : '#ffffff')
    k.globalAlpha = 1
  }

  const draws: [number, () => void][] = []
  for (const l of lands) {
    const f = rise(l); if (f < 0.55 || !seen(mid(l), LOT * 3)) continue
    const grows = GROUND[biomeOf(l)].grows, size = Math.min(1, (f - 0.55) / 0.45)
    for (const c of lotsOf(l)) {
      const who = whoIsAt(save.at, c), r = rng((c.x + 40) * 131 + (c.y + 40) * 17)
      const spots = who ? [[0.47, 0.47, 2], [-0.47, 0.47, 2]] : Array.from({ length: 5 }, (_, i) => [[-0.27, -0.27], [0.27, -0.24], [0, 0.02], [-0.25, 0.27], [0.28, 0.28]][i].map(q => q + (r() - 0.5) * 0.2).concat(Math.floor(r() * 4))).filter(() => r() < 0.72)
      for (const [x, y, n] of spots) {
        const p = at(c.x + x, c.y + y), [key, make, u] = grows[n]
        draws.push([p.y, () => { if (holding && !who) k.globalAlpha = 0.45; put(k, sprite(key, make, who ? u * 0.7 : u), p.x, p.y, size); k.globalAlpha = 1 }])
      }
    }
  }
  for (const id of Object.keys(save.at) as PlotId[]) {
    const c = save.at[id]!, o = at(c.x, c.y); if (!seen(o, LOT * 1.6)) continue
    const level = Math.max(1, levelOf(save, id)), f = rise(id, 0.7), lift = [0, 0.2, 0.4][level - 1], off = dim(id), g = glassSprite(shapeOn(id, level), { U, dpr: DPR }) as Sprite
    const p = (x: number, y: number, z: number) => { const q = project([x, y, z + lift]); return { x: o.x + q[0] * U, y: o.y + q[1] * U } }
    draws.push([o.y, () => {
      const live = living.has(id) && !off && f >= 1
      pool(k, o.x, o.y + 2, 30, PAL.shadow, 0.3)
      if (live) LIFE[id](k, t + o.x, p, false)
      put(k, off ? { ...g, canvas: dark(g.canvas) } : g, o.x, o.y - (1 - f) ** 2 * 70, 1, f < 1 && f > 0.75 ? 1 - 0.12 * Math.sin(((f - 0.75) / 0.25) * Math.PI) : 1)
      if (live) LIFE[id](k, t + o.x, p, true)
      if (id === holding) glint(k, { x: o.x, y: o.y - 62 }, 9 + 2 * Math.sin(t * 5), 1, PAL.seed)
    }])
  }
  const linked = (from: Cell, side: number) => !!whoIsAt(save.at, { x: from.x + TURNS[side][0], y: from.y + TURNS[side][1] })
  for (const w of walkers) {
    step(w, dt, linked)
    const c = whereIs(w), p = at(c.x, c.y), hop = Math.abs(Math.sin(t * 6 * w.pace + w.beat)) * 3.6
    draws.push([p.y, () => { pool(k, p.x, p.y, 3.4, PAL.shadow, 0.5); put(k, w.look, p.x, p.y - hop) }])
  }
  draws.sort((a, b) => a[0] - b[0]).forEach(d => d[1]())

  // Bigger villages draw birds, and then a balloon.
  groups.forEach(({ ids, mid: m }, i) => {
    if (ids.length > 2) each(3, j => { const a = t * 0.32 + i * 2 - j * 0.22, x = m.x + Math.cos(a) * (105 + j * 9), y = m.y - 78 + Math.sin(a) * 42 - j * 5, flap = 0.55 + 0.75 * Math.abs(Math.sin(t * 5 + j)); put(k, sprite('bird', () => bird(), 13), x, y, 1, flap) })
    if (ids.length > 3) {
      const x = m.x + Math.sin(t * 0.13 + i) * 90, y = m.y - 104 + Math.sin(t * 0.7) * 6
      k.strokeStyle = PAL.sand; k.lineWidth = 1; k.beginPath(); k.moveTo(x - 7, y - 8); k.lineTo(x - 3, y + 10); k.moveTo(x + 7, y - 8); k.lineTo(x + 3, y + 10); k.stroke()
      put(k, bit('cube', PAL.sand, 5), x, y + 15); put(k, bit('icosa', PAL.gate, 17), x, y + 2)
    }
  })
}
/** Whether a building put on this lot would have a neighbour. */
export const joining = (s: Save, id: PlotId, c: Cell) => TURNS.some(([a, b]) => { const o = whoIsAt(s.at, { x: c.x + a, y: c.y + b }); return !!o && o !== id })
/** The part of the world, in px at zoom 1, that holds every land, and the middles of the ones around it if those are given. */
export const extent = (lands: string[], around: string[] = []): { x0: number; x1: number; y0: number; y1: number } => {
  if (around.length) { const a = extent(lands), b = extent(around); return { x0: Math.min(a.x0, b.x0 + LOT * 1.4), x1: Math.max(a.x1, b.x1 - LOT * 1.4), y0: Math.min(a.y0, b.y0 + LOT * 0.6), y1: Math.max(a.y1, b.y1 - LOT * 0.6) } }
  const ps = lands.map(l => { const c = cellOf(l); return at(c.x * 2 + 0.5, c.y * 2 + 0.5) }), xs = ps.map(p => p.x), ys = ps.map(p => p.y)
  return { x0: Math.min(...xs) - LOT * 2, x1: Math.max(...xs) + LOT * 2, y0: Math.min(...ys) - LOT - 40, y1: Math.max(...ys) + LOT + 30 }
}
