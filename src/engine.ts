import 'pixi.js/unsafe-eval'
import { AlphaFilter, Application, CanvasSource, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js'
import { STONE, STONES, polyhedron, ringedMentor, stoneHeight, swarmKind, type Rock } from './kit/iso-stones.js'
import { glassSprite, pool, sea } from './kit/iso-glass.js'
import { PAL, chunk, cone, flower, gate, iceWall, tile, tree, type Thing } from './kit/iso-kit.js'
import { CURVES, EDGE, FIELD_LENGTH, apply, barrierLabel, barrierSum, endOf, fmt, gateSum, halfWidth, launchFrom, makeField, reachOf, rng, share, startAt, stepLabel, touches, wave, type Barrier, type Curve, type Field, type Road, type Stage, type Step } from './math'
import { FONTS, cssFont, drawLine, drawMath, setMath } from './notation'
import { judge, type Verdict } from './practice'
import { Monolith, bakeMonolith } from './monolith'
import { sfx } from './sound'

// Positions are in road pixels: u across the screen, v up the road, z above the ground.
const U = 26, HALF = 156, ROW = U / 2, GAP = 540, MAX_SEEDS = 180
const X_UNIT = 44, Y_UNIT = 34 // one unit of the curve's x and y axes, in road pixels
const PANEL = 312 // height of the curve controls, in screen pixels
const DPR = (globalThis.devicePixelRatio || 1) > 1.5 ? 3 : 2 // shapes are painted once at this sharpness
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

type Tex = { t: Texture; ax: number; ay: number }
type Thing2 = { v: number; u: number; r: number; s: Container; kind: 'rubble' | 'field' | 'wall' | 'gate' | 'mono' | 'goal'; alive: boolean; size: number; rock?: Rock; stage?: number; choice?: number }
type Chunk = { s: Sprite; u: number; v: number; z: number; du: number; dv: number; dz: number; spin: number; life: number }
type Seed = { s: Sprite; u: number; v: number; z: number; k: number }
type Plant = { s: Sprite; age: number }
type TileT = { s: Sprite; u: number; v: number; bloom: number; age: number; to: number; edge: boolean }

export type Hud = {
  phase: 'idle' | 'run' | 'curve' | 'fly' | 'mono' | 'done'
  n: number; progress: number; smashed: number; chain: number
  sum?: { text: string; id: number; up: boolean }
  curve: Curve; from: number; undo: boolean
  verdict?: Verdict // practice only: whether the last choice was right
}
export type Region = 'coast' | 'stepwell' | 'night'
export type Trip = { region?: Region; mentor?: boolean; petals?: boolean }
/** A run part-way through, as plain data, so it can be picked up again after the page closes. */
export type Snapshot = {
  trip: Trip; aiming: boolean; si: number; u: number; v: number; n: number; steps: Step[]; smashed: number
  from: number; curve: Curve; undone: boolean; undo?: { before: number; choice: number }
  gone: number[]; green: number[] // which stones are broken, and which tiles are garden
}
export type Result = { won: boolean; n: number; steps: Step[]; smashed: number; cleared: number; hits: number; total: number; practice?: string }

export class Game {
  app = new Application()
  private world = new Container()
  private ground = new Container()
  private things = new Container({ sortableChildren: true })
  private over = new Container()
  private line = new Graphics()
  private band = new Graphics() // the ground the troop will cover, at its real width
  private mark?: Text
  private tex: Record<string, Tex> = {}
  private tiles: TileT[] = []
  private live: TileT[] = []
  private objs: Thing2[] = []
  private chunks: Chunk[] = []
  private pool: Sprite[] = []
  private seeds: Seed[] = []
  private plants: Plant[] = []
  private later: { t: number; f: () => void }[] = []
  private badge!: Text
  private mono!: Monolith
  private road!: Road
  private stageV: number[] = []
  private endV = 0
  private si = 0
  private u = 0; private v = 0; private wantU = 0; private z = 0
  private cam = 0; private camLift = 0
  private n = 1; private time = 0; private freeze = 0; private shake = 0
  private chain = 0; private chainT = 0; private smashed = 0
  private steps: Step[] = []
  private curve: Curve = CURVES.line.start
  private field?: Field
  private from = 0; private marked = NaN
  private rising: { s: Sprite; age: number }[] = []
  private hits = 0; private total = 0
  private flyX = 0; private monoT = 0; private monoLeft = 0; private won = false
  private keys = new Set<string>()
  private drag: { x: number; u: number } | null = null
  private random = rng(1)
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private scale = 1
  phase: Hud['phase'] = 'idle'
  paused = false
  private sum?: Hud['sum']
  onHud: (h: Hud) => void = () => {}
  onDone: (r: Result) => void = () => {}

  async init(host: HTMLElement) {
    await this.app.init({ resizeTo: host, background: PAL.sea, antialias: true, resolution: Math.min(devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl' })
    host.appendChild(this.app.canvas)
    this.app.canvas.style.touchAction = 'none'
    await Promise.race([Promise.all([document.fonts.load('700 40px Jost', 'n√₂'), ...(Object.keys(FONTS) as (keyof typeof FONTS)[]).map(f => document.fonts.load(cssFont(f, 40), '∫∑0x'))]), new Promise(r => setTimeout(r, 2500))]).catch(() => {})
    this.bakeAll()
    this.band.filters = [new AlphaFilter({ alpha: 0.5 })]
    this.world.addChild(this.ground, this.band, this.line, this.things, this.over)
    this.app.stage.addChild(this.back, this.world)
    this.listen(host)
    this.app.ticker.add(t => this.frame(Math.min(t.deltaMS / 1000, 0.05)))
  }
  destroy() { this.app.destroy(true, { children: true }) }

  // ---------- drawing ----------
  private cells: { name: string; canvas: HTMLCanvasElement; x: number; y: number }[] = []
  /** Paints one glass shape. `glow` adds its shadow, and light of its own colour, on the ground beneath it. */
  private bakeOne(name: string, thing: Thing, scale = U, glow?: string, r = 0) {
    const g = glassSprite(thing, { U: scale, dpr: DPR })
    if (!glow) { this.cells.push({ name, canvas: g.canvas, x: g.x, y: g.y }); return }
    const R = r * 1.5 + 8, x0 = Math.min(g.x, -R), y0 = Math.min(g.y, -R / 2), x1 = Math.max(g.x + g.w, R), y1 = Math.max(g.y + g.h, R / 2 + 4)
    const c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * DPR); c.height = Math.ceil((y1 - y0) * DPR)
    const k = c.getContext('2d')!; k.scale(DPR, DPR); k.translate(-x0, -y0)
    pool(k, 0, 1, r, PAL.shadow, 0.34); pool(k, r * 0.25, r * 0.2, r * 0.9, glow, 0.4)
    k.drawImage(g.canvas, g.x, g.y, g.w, g.h)
    this.cells.push({ name, canvas: c, x: x0, y: y0 })
  }
  /** Packs every shape into one sheet, so the whole scene draws in a few batches. */
  private pack() {
    const W = 2048, gap = 4, at = new Map<string, [number, number]>()
    let x = gap, y = gap, row = 0
    for (const c of this.cells.sort((a, b) => b.canvas.height - a.canvas.height)) {
      if (x + c.canvas.width + gap > W) { x = gap; y += row + gap; row = 0 }
      at.set(c.name, [x, y]); x += c.canvas.width + gap; row = Math.max(row, c.canvas.height)
    }
    const sheet = document.createElement('canvas'); sheet.width = W; sheet.height = y + row + gap
    const k = sheet.getContext('2d')!
    for (const c of this.cells) k.drawImage(c.canvas, ...at.get(c.name)!)
    const source = new CanvasSource({ resource: sheet, resolution: DPR, autoGenerateMipmaps: true, scaleMode: 'linear' })
    for (const c of this.cells) {
      const [cx, cy] = at.get(c.name)!, w = c.canvas.width / DPR, h = c.canvas.height / DPR
      this.tex[c.name] = { t: new Texture({ source, frame: new Rectangle(cx / DPR, cy / DPR, w, h) }), ax: -c.x / w, ay: -c.y / h }
    }
    this.sheet = `${W}x${sheet.height}`; this.cells = []
  }
  sheet = ''
  private paintSea() {
    const { width, height } = this.app.screen
    if (this.seaSize === `${width}x${height}`) return
    this.seaSize = `${width}x${height}`
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(width / 2)); c.height = Math.max(1, Math.ceil(height / 2))
    this.dim.sky(c.getContext('2d')!, c.width, c.height)
    const old = this.back.texture
    this.back.texture = Texture.from(c, true); this.back.setSize(width, height)
    if (old !== Texture.EMPTY) old.destroy(true)
  }
  private seaSize = ''
  private back = new Sprite(Texture.EMPTY)
  private shade?: Sprite
  private bakeAll() {
    for (const k of KINDS) this.bakeOne(k, polyhedron(k, 0.3, undefined, 0), 24)
    this.bakeOne('tile', ground('#E3E0EE')); this.bakeOne('flat', flat('#E3E0EE'), U * 1.05)
    ;[PAL.leaf, PAL.leafB, PAL.sand, PAL.blossom, PAL.water].forEach((c, i) => { this.bakeOne(`bloom${i}`, ground(c)); this.bakeOne(`bloomflat${i}`, flat(c), U * 1.05) })
    for (const k of RUBBLE) {
      const { chip, glow } = ROCKS[k]
      for (const v of [1, 2]) this.bakeOne(`small-${k}${v}`, STONES[k](1, v), 10, glow, 12)
      for (const v of [1, 2]) this.bakeOne(`chip-${k}${v}`, chunk(v + 2, chip))
    }
    for (const v of [1, 2]) this.bakeOne(`field${v}`, STONES[FIELD](1, v), 13.5, ROCKS[FIELD].glow, 17)
    for (const k of RUBBLE) this.bakeOne(`wall-${k}`, STONES[k](1, 2), 25, ROCKS[k].glow, 40)
    this.bakeOne('mentor', ringedMentor('cube', 0.42), 26)
    this.bakeOne('wall-ice', iceWall(4), 23, PAL.water, 44)
    this.bakeOne('gate', gate(5.4, 3.3))
    bakeMonolith((name, t, scale) => this.bakeOne(name, t, scale), (name, w, h, ax, ay, paint) => {
      const c = document.createElement('canvas'); c.width = w * DPR; c.height = h * DPR
      const k = c.getContext('2d')!; k.scale(DPR, DPR); paint(k)
      this.cells.push({ name, canvas: c, x: -ax, y: -ay })
    })
    for (let i = 0; i < 5; i++) { this.bakeOne(`chip${i}`, chunk(i + 1)); this.bakeOne(`chipc${i}`, chunk(i + 6, [PAL.blossom, PAL.seed, PAL.leafB, PAL.water, PAL.gate][i])) }
    this.bakeOne('icechip', chunk(3, PAL.ice))
    const plants = [flower(), flower(PAL.gate, 0.4), flower(PAL.white, 0.6), cone(1.5), tree(), tree(0.36, PAL.blossom), cone(1.1, PAL.leafB)]
    plants.forEach((p, i) => this.bakeOne(`plant${i}`, p, 24, [PAL.blossom, PAL.gate, PAL.water, PAL.leaf, PAL.leafB, PAL.blossom, PAL.leafB][i], 9))
    const c = document.createElement('canvas'); c.width = 128 * DPR; c.height = 64 * DPR
    const k = c.getContext('2d')!; k.scale(DPR, DPR)
    pool(k, 62, 30, 42, PAL.shadow, 0.5); pool(k, 68, 34, 40, PAL.seed, 0.4)
    this.cells.push({ name: 'swarm', canvas: c, x: -64, y: -32 })
    this.pack()
  }
  private sprite(name: string, u: number, v: number, z = 0) {
    const x = this.tex[name], s = new Sprite(x.t)
    s.anchor.set(x.ax, x.ay); s.position.set(u, -v - z)
    return s
  }
  // Some phones measure text a little narrower than they draw it. The padding keeps the last letter from being cut off.
  private label(text: string, size: number, color: string = PAL.ink, max = 999) {
    const t = new Text({ text, resolution: 3, style: { fontFamily: 'Jost, Century Gothic, sans-serif', fontWeight: '700', fontSize: size, fill: color, align: 'center', lineHeight: size * 1.05, padding: size / 2 } })
    t.anchor.set(0.5)
    if (t.width > max) t.scale.set(max / t.width)
    return t
  }

  /** What a gate does, as large as its banner allows. Integrals and sums are in textbook notation. */
  private gateLabel(label: string) {
    const s = setMath(label), sharp = 4
    const cv = s ? drawMath(s, Math.min(24, 112 / s.width, 58 / (s.bottom - s.top)) * sharp, PAL.white) : drawLine(label, 25 * sharp, 106 * sharp, PAL.white)
    const texture = new Texture({ source: new CanvasSource({ resource: cv, resolution: sharp, autoGenerateMipmaps: true, scaleMode: 'linear' }) }), t = new Sprite(texture)
    t.anchor.set(0.5); t.once('destroyed', () => texture.destroy(true))
    return t
  }

  // ---------- building a road ----------
  load(road: Road, trip: Trip = {}) {
    this.trip = trip; this.undoable = undefined; this.undone = false; this.finished = false; this.seaSize = ''; this.dim = REGIONS[trip.region ?? 'coast']
    for (const c of [this.ground, this.things, this.over]) c.removeChildren().forEach(k => k.destroy({ children: true }))
    this.tiles = []; this.live = []; this.objs = []; this.chunks = []; this.pool = []; this.shape = -1; this.seeds = []; this.plants = []; this.later = []
    this.line.clear(); this.band.clear(); this.field = undefined; this.mark = undefined; this.marked = NaN; this.rising = []
    this.world.setChildIndex(this.line, 2)
    this.road = road; this.random = rng(road.seed + 11); this.patch = Math.floor(this.random() * this.dim.rocks.length)
    this.si = 0; this.u = this.wantU = 0; this.v = 0; this.z = 0; this.cam = 0; this.camLift = 0
    this.n = road.start; this.steps = []; this.smashed = 0; this.chain = 0; this.hits = 0; this.total = 0; this.freeze = this.shake = this.linger = 0
    this.won = false; this.sum = undefined; this.verdict = undefined; this.hold = 0; this.marks = []; this.keys.clear(); this.drag = null

    let v = 460
    this.stageV = road.stages.map((s, i) => {
      const at = v
      if (s.type === 'gate') this.addGate(s, i, at)
      else if (s.type === 'wall') this.addWall(s, i, at)
      else v += FIELD_LENGTH * X_UNIT + 60
      if (s.type !== 'curve') this.addRubble(at + 110, at + GAP - 130)
      v += GAP
      return at
    })
    this.endV = v + 60
    this.addMonolith()
    this.addTiles(this.endV + 700)
    this.addRubble(130, 370)

    this.shade = this.sprite('swarm', 0, 0); this.things.addChild(this.shade); this.shade.zIndex = -1e6
    this.badge = this.label(fmt(this.n), 34, PAL.white)
    this.badge.style.stroke = { color: PAL.ink, width: 7, join: 'round' }
    this.over.addChild(this.badge)
    this.mentor = undefined
    if (trip.mentor) { this.mentor = this.sprite('mentor', 0, 0); this.things.addChild(this.mentor) }
    this.syncSeeds(true)
    this.phase = 'idle'
    this.place(); this.hud()
  }
  private trip: Trip = {}
  private dim = REGIONS.coast
  private mentor?: Sprite
  private undone = false
  private undoable?: { before: number; stage: Extract<Stage, { type: 'gate' }>; choice: number }
  /** Al-Khwarizmi's gift: once a run, take the other side of the gate just passed. */
  undo() {
    const q = this.undoable
    if (!q || this.phase !== 'run') return
    this.release(); this.verdict = undefined
    this.undone = true; this.undoable = undefined; this.steps.pop()
    const c = 1 - q.choice, before = q.before, after = apply(q.stage, c, before)
    this.n = after; this.steps.push({ label: q.stage.options[c].label, before, after, type: 'gate' })
    this.sum = { id: this.steps.length + 100, up: after >= before, text: `Undone: ${gateSum(q.stage.options[c], before)}` }
    sfx.gate(true); this.bloom(this.u, this.v, 70); this.syncSeeds(); this.hud()
  }
  /** The road rests while the town is on screen. */
  rest(on: boolean) { if (on) this.app.ticker.stop(); else { this.app.resize(); this.app.ticker.start() } }
  start() { this.phase = 'run'; this.hud() }
  /** The run as it stands, or null if there isn't one under way. A launch goes back to aiming, and the last fight to its start. */
  snapshot(): Snapshot | null {
    if (this.phase === 'idle' || this.finished) return null
    const aiming = this.phase === 'curve' || this.phase === 'fly', ending = this.phase === 'mono' || this.phase === 'done', q = this.undoable
    const flown = this.phase === 'fly' ? this.objs.filter(o => o.kind === 'field' && o.stage === this.si && !o.alive).length : 0
    return {
      trip: this.trip, aiming, si: this.si, u: this.u, v: ending ? this.endV - 150 : this.v, n: this.n, steps: this.steps,
      smashed: this.smashed - flown - (this.phase === 'done' && this.won ? 1 : 0), from: this.from, curve: this.curve, undone: this.undone, undo: q && { before: q.before, choice: q.choice },
      gone: this.objs.flatMap((o, i) => (o.alive || o.kind === 'field' || o.kind === 'mono' || o.kind === 'goal' ? [] : [i])), green: this.tiles.flatMap((t, i) => (t.bloom ? [i] : [])),
    }
  }
  /** Puts a saved run back, straight after its road is loaded. */
  resume(s: Snapshot) {
    this.si = s.si; this.u = this.wantU = s.u; this.v = s.v; this.n = s.n; this.steps = [...s.steps]; this.smashed = s.smashed; this.undone = s.undone
    const last = this.road.stages[s.si - 1]
    if (s.undo && last?.type === 'gate') this.undoable = { ...s.undo, stage: last }
    const gone = new Set(s.gone)
    this.objs.forEach((o, i) => { if (gone.has(i) || (o.stage ?? s.si) < s.si) { o.alive = false; o.s.visible = false } })
    for (const i of s.green) {
      const t = this.tiles[i]; if (!t || t.bloom) continue
      t.bloom = 1; t.to = (Math.random() * 5) | 0; this.live.push(t)
      if (Math.random() < 0.15 && this.plants.length < 700) this.plant(t.u, t.v)
    }
    this.phase = 'run'
    const at = this.road.stages[s.si]
    if (s.aiming && at?.type === 'curve') {
      this.wantU = s.from * Y_UNIT; this.arrive(at); this.curve = s.curve; this.drawCurve()
      this.u = this.wantU; this.v = this.stageV[s.si] - 8; this.later = []
    }
    this.syncSeeds(true)
    for (let i = 0; i < 90; i++) { this.moveSeeds(1 / 30); this.grow(1 / 30); this.place() } // let everything settle, as the game opens paused
    this.hud()
  }

  private addTiles(end: number) {
    const rows: TileT[] = []
    for (let k = -30; k * ROW < end; k++) {
      const off = k & 1 ? U : 0
      for (let c = -4; c <= 4; c++) {
        const u = c * 2 * U + off
        if (Math.abs(u) > HALF + 14) continue
        const edge = Math.abs(u) > HALF + 14 - U, s = this.sprite(edge ? 'tile' : 'flat', u, k * ROW)
        s.tint = roadTint(u, k * ROW, this.dim.road)
        rows.push({ s, u, v: k * ROW, bloom: 0, age: 0, to: 0, edge })
      }
    }
    rows.sort((a, b) => b.v - a.v)
    for (const t of rows) this.ground.addChild(t.s)
    this.tiles = rows
  }
  private put(o: Omit<Thing2, 'alive'>) {
    o.s.zIndex = -o.v; this.things.addChild(o.s)
    this.objs.push({ ...o, alive: true })
  }
  private addRubbleAt(u: number, v: number, rock: Rock = 'sandstone') {
    const s = this.sprite(`small-${rock}${1 + Math.floor(this.random() * 2)}`, u, v)
    s.scale.set(0.85 + this.random() * 0.35)
    this.put({ u, v, r: 15, s, kind: 'rubble', size: 1, rock })
  }
  /** Rubble costs nothing and is laid out as geometry: rings, waves, roses, spirals and lattices, drawn afresh each time. */
  private patch = 0
  private shape = -1
  private addRubble(from: number, to: number) {
    const rock = this.dim.rocks[this.patch++ % this.dim.rocks.length]
    const r = this.random, mid = (from + to) / 2, len = to - from, flip = r() < 0.5 ? -1 : 1, turn = r() * 2 * Math.PI, R = Math.min(105, len / 2)
    const at = (u: number, v: number) => this.addRubbleAt(clamp(u, -135, 135), v, rock)
    const ring = (count: number, size: number, bend = (_: number) => 1) => { for (let i = 0; i < count; i++) { const a = turn + (i / count) * 2 * Math.PI, q = size * bend(a); at(Math.cos(a) * q, mid + Math.sin(a) * q) } }
    const petals = 2 + Math.floor(r() * 4), sides = 3 + Math.floor(r() * 4), speed = 0.3 + r() * 0.45, sway = 60 + r() * 55
    const shapes = [
      () => { ring(16, R); ring(7, R * 0.4) },
      () => { ring(7, 42); for (let i = 0; i < 18; i++) at(Math.sin(turn + i * speed) * sway, from + (i * len) / 18) },
      () => { for (let i = 0; i < 22; i++) at(Math.sin(turn + i * speed) * sway * flip, from + (i * len) / 22) },
      () => { for (let i = 0; i < 6; i++) for (let j = 0; j <= i; j++) at((j - i / 2) * 40, flip > 0 ? from + 15 + (i * (len - 30)) / 5 : to - 15 - (i * (len - 30)) / 5) },
      () => { const cols = 3 + Math.floor(r() * 3); for (let i = 0; i < 6; i++) for (let j = 0; j < cols; j++) at((j - (cols - 1) / 2) * 34 + (i % 2) * 17 + flip * (r() < 0.5 ? 0 : 1) * 4 + flip * 30, from + 10 + (i * (len - 20)) / 5) },
      () => { for (let i = 0; i < 11; i++) for (const q of [-1, 1]) at(Math.sin(turn + i * speed * 1.4) * sway * q, from + (i * len) / 10) }, // two strands crossing
      () => { for (let i = 0; i < 22; i++) { const q = R * 1.1 * Math.sqrt((i + 0.5) / 22), a = turn + i * GOLDEN; at(Math.cos(a) * q, mid + Math.sin(a) * q) } }, // sunflower
      () => ring(24, R * 1.15, a => 0.35 + 0.65 * Math.abs(Math.cos((petals * (a - turn)) / 2))), // rose
      () => ring(sides * 4, R * 1.1, a => Math.cos(Math.PI / sides) / Math.cos(((a - turn) % ((2 * Math.PI) / sides)) - Math.PI / sides)), // polygon
      () => { for (let i = 0; i < 20; i++) { const q = 22 + (i * (R - 14)) / 20, a = turn + flip * i * 0.62; at(Math.cos(a) * q, mid + Math.sin(a) * q) } }, // spiral
      () => { for (let k = 0; k < 3; k++) for (let j = -3; j <= 3; j++) at(j * 34, from + 15 + (k * (len - 70)) / 2 + (flip > 0 ? Math.abs(j) : 3 - Math.abs(j)) * 16) }, // chevrons
    ]
    let k = Math.floor(r() * (shapes.length - 1)); if (k >= this.shape && this.shape >= 0) k++
    this.shape = k; shapes[k]()
  }
  private addGate(s: Extract<Stage, { type: 'gate' }>, i: number, v: number) {
    s.options.forEach((g, c) => {
      const box = new Container(), u = c ? 78 : -78
      const p = this.sprite('gate', 0, 0)
      const t = this.gateLabel(g.label); t.y = -2.27 * 1.2247 * U
      box.addChild(p, t); box.position.set(u, -v)
      this.put({ u, v, r: 0, s: box, kind: 'gate', size: 0, stage: i, choice: c })
    })
  }
  private barrier(b: Barrier) {
    const box = new Container()
    box.addChild(this.sprite(`wall-${b.kind}`, 0, 0))
    const [a, z] = barrierLabel(b)
    const y = b.kind === 'ice' ? -68 : -stoneHeight[b.kind] * 1.2247 * 25 - 14
    const plate = this.label(z ? `${a}\n${z}` : a, 22, PAL.white, 90)
    const w = plate.width + 14, h = plate.height + 6
    box.addChild(new Graphics().roundRect(-w / 2, y - h / 2, w, h, 8).fill(PAL.ink))
    plate.y = y; box.addChild(plate)
    return box
  }
  private addWall(s: Extract<Stage, { type: 'wall' }>, i: number, v: number) {
    s.options.forEach((b, c) => {
      const box = this.barrier(b), u = (c - 1) * 106
      box.position.set(u, -v)
      this.put({ u, v, r: 0, s: box, kind: 'wall', size: 3, rock: b.kind === 'ice' ? undefined : b.kind, stage: i, choice: c })
    })
  }
  /** Stones push up out of the road in front of the troop, nearest first. */
  private addField(f: Field, i: number, v: number) {
    for (const p of f.stones) {
      const u = p.y * Y_UNIT, at = v + p.x * X_UNIT, s = this.sprite(`field${1 + Math.floor(this.random() * 2)}`, u, at)
      this.put({ u, v: at, r: 0, s, kind: 'field', size: 2, stage: i, rock: FIELD })
      if (this.calm) continue
      s.scale.set(0); this.rising.push({ s, age: -0.1 - p.x * 0.07 })
      this.later.push({ t: 0.1 + p.x * 0.07, f: () => this.burst(u, at, 4, 3, 0.5, FIELD) })
    }
    sfx.rumble()
  }
  private goalPlate?: Container
  private addMonolith() {
    const v = this.endV
    this.mono = new Monolith({
      sprite: name => this.sprite(name, 0, 0),
      plate: text => {
        const t = this.label(text, 34, PAL.white), w = t.width + 26, h = t.height + 6
        return Object.assign(new Container({ children: [new Graphics().roundRect(-w / 2, -h / 2, w, h, 12).fill(PAL.ink), t] }), { set: (s: string) => { t.text = s } })
      },
      burst: (du, dv, z, count, power) => this.burst(du, v + dv, z, count, power, 'obsidian'),
      shake: n => { this.shake = Math.max(this.shake, n) },
      sound: sfx, calm: this.calm,
    }, fmt(this.road.monolith))
    if (this.road.practice) { // a practice road ends at one big stone instead
      this.mono.box.visible = false; this.things.addChild(this.mono.box)
      const rock = this.dim.rocks[this.dim.rocks.length - 1], s = this.sprite(`wall-${rock}`, 0, v), plate = this.label(fmt(this.road.monolith), 30, PAL.white), w = plate.width + 24, h = plate.height + 6
      s.scale.set(1.8)
      this.goalPlate = new Container({ children: [new Graphics().roundRect(-w / 2, -h / 2, w, h, 11).fill(PAL.ink), plate] })
      this.goalPlate.position.set(0, -v - stoneHeight[rock] * 1.2247 * 45 - 22); this.over.addChild(this.goalPlate)
      this.put({ u: 0, v, r: 0, s, kind: 'goal', size: 4, rock })
      return
    }
    this.mono.box.position.set(0, -v)
    this.mono.plate.position.set(0, -v - 176); this.over.addChild(this.mono.plate) // over the swarm, so the count stays readable
    this.put({ u: 0, v, r: 0, s: this.mono.box, kind: 'mono', size: 3 })
  }

  // ---------- input ----------
  private listen(host: HTMLElement) {
    const c = this.app.canvas
    c.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, u: this.wantU }; try { c.setPointerCapture(e.pointerId) } catch { /* fine without */ } })
    c.addEventListener('pointermove', e => {
      if (this.drag && this.phase === 'run') this.wantU = clamp(this.drag.u + ((e.clientX - this.drag.x) / this.scale) * 1.35, -HALF + 26, HALF - 26)
    })
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { this.drag = null })
    addEventListener('keydown', e => { if (/^Arrow(Left|Right)$|^[adAD]$/.test(e.key) && !(e.target instanceof HTMLInputElement)) this.keys.add(e.key.toLowerCase()) })
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()))
    addEventListener('blur', () => { this.keys.clear(); this.drag = null })
    // Two fingers on a trackpad steer too. The swarm follows the fingers, whichever way the computer scrolls.
    c.addEventListener('wheel', e => {
      if (e.ctrlKey) return
      e.preventDefault()
      if (this.phase !== 'run' || this.paused) return
      const flipped = (e as WheelEvent & { webkitDirectionInvertedFromDevice?: boolean }).webkitDirectionInvertedFromDevice ?? true
      this.wantU = clamp(this.wantU + ((flipped ? -1 : 1) * e.deltaX * (e.deltaMode ? 16 : 1)) / this.scale, -HALF + 26, HALF - 26)
    }, { passive: false })
    // Safari on a phone goes back when a drag starts at the screen's edge, unless the touch is claimed here.
    c.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault() }, { passive: false })
    void host
  }
  /** Used by the automatic playtest. */
  steer(u: number) { this.wantU = u }
  get view() { return { v: this.v, si: this.si, n: this.n, phase: this.phase, stageV: this.stageV, fps: this.app.ticker.FPS, road: this.road, seeds: this.seeds.length } }

  // ---------- curve moment ----------
  setCurve(k: Curve) { this.curve = k; if (this.phase === 'curve') this.drawCurve(); this.hud() }
  private drawCurve() {
    const v0 = this.stageV[this.si], g = this.axes(v0)
    this.trace(this.band.clear(), v0).stroke({ color: PAL.seed, width: 2 * halfWidth(this.n) * Y_UNIT, cap: 'round', join: 'round' })
    this.trace(g, v0).stroke({ color: PAL.gate, width: 5, cap: 'round', join: 'round' })
    for (const o of this.objs) if (o.kind === 'field' && o.stage === this.si && o.alive) (o.s as Sprite).tint = this.inPath(o) ? 0xffdc7a : 0xffffff
  }
  private inPath(o: Thing2) { return touches(this.curve, { x: (o.v - this.stageV[this.si]) / X_UNIT, y: o.u / Y_UNIT }, reachOf(this.n)) }
  private trace(g: Graphics, v0: number, curve = this.curve) {
    for (let x = 0, end = endOf(curve); x <= end + 0.01; x += 0.1) { const p = [wave(curve, x) * Y_UNIT, -(v0 + x * X_UNIT)] as const; if (x === 0) g.moveTo(...p); else g.lineTo(...p) }
    return g
  }
  /** On the way in, shows the y axis and the point on it the troop would launch from. */
  private approach(v0: number) {
    const from = startAt(this.wantU / Y_UNIT)
    if (from === this.marked) return
    this.marked = from
    this.axes(v0).circle(from * Y_UNIT, -v0, 9).fill(PAL.gate)
    if (!this.mark) { this.mark = this.label('', 26, PAL.white); this.mark.style.stroke = { color: PAL.ink, width: 6, join: 'round' }; this.over.addChild(this.mark) }
    this.mark.text = `start ${fmt(from)}`; this.mark.position.set(clamp(from * Y_UNIT, -110, 110), -v0 - 30)
  }
  /** The troop stops, takes its place on the y axis, and the stones rise to meet it. */
  private arrive(s: Extract<Stage, { type: 'curve' }>) {
    this.from = startAt(this.wantU / Y_UNIT); this.wantU = this.from * Y_UNIT
    this.field = makeField(rng(s.seed + this.from * 2), s.kind, this.from); this.curve = launchFrom(s.kind, this.from).start
    this.mark?.destroy(); this.mark = undefined; this.marked = NaN
    this.phase = 'curve'; this.undoable = undefined; this.world.setChildIndex(this.line, 3)
    this.addField(this.field, this.si, this.stageV[this.si]); this.drawCurve(); this.hud()
  }
  private axes(v0: number) {
    const g = this.line.clear()
    g.moveTo(0, -v0).lineTo(0, -(v0 + FIELD_LENGTH * X_UNIT)).stroke({ color: PAL.ink, width: 2, alpha: 0.45 })
    for (let x = 0; x <= FIELD_LENGTH; x++) g.moveTo(-5, -(v0 + x * X_UNIT)).lineTo(5, -(v0 + x * X_UNIT)).stroke({ color: PAL.ink, width: 2, alpha: 0.45 })
    g.moveTo(-4 * Y_UNIT, -v0).lineTo(4 * Y_UNIT, -v0).stroke({ color: PAL.ink, width: 2, alpha: 0.45 })
    for (let y = -4; y <= 4; y++) g.moveTo(y * Y_UNIT, -v0 - 5).lineTo(y * Y_UNIT, -v0 + 5).stroke({ color: PAL.ink, width: 2, alpha: 0.45 })
    return g
  }
  launch() {
    const f = this.field
    if (this.phase !== 'curve' || !f || this.hold > 0) return
    this.hits = f.stones.filter(p => touches(this.curve, p, reachOf(this.n))).length; this.total = f.total
    if (this.road.practice) {
      // Before the troop sets off, show the path that would have hit the most.
      const ok = this.hits >= f.total, says = (k: Curve) => `${CURVES[k.kind].text(k)} hits ${f.stones.filter(p => touches(k, p, reachOf(this.n))).length}`
      this.rule({ ok, title: ok ? 'Right on target' : `You hit ${this.hits} of ${f.total}`, rows: [{ text: says(this.curve), right: ok, mine: true }, ...(ok ? [] : [{ text: says(f.answer), right: true, mine: false }])] }, () => this.fire())
      if (!ok) this.trace(this.line, this.stageV[this.si], f.answer).stroke({ color: RIGHT, width: 7, cap: 'round', join: 'round' })
      return
    }
    this.fire()
  }
  private fire() {
    this.phase = 'fly'; this.flyX = Math.min(0, (this.v - this.stageV[this.si]) / X_UNIT); this.world.setChildIndex(this.line, 2); this.hud()
  }

  // ---------- the loop ----------
  private frame(real: number) {
    if (!this.road || this.paused) return
    this.keepUp(real)
    if (this.freeze > 0) { this.freeze -= real; this.jolt(real); return }
    const dt = real * (1 - 0.7 * this.linger)
    this.linger = Math.max(0, this.linger - real * 2)
    this.time += dt
    if (this.chainT > 0 && (this.chainT -= dt) <= 0) { this.chain = 0; this.hud() }
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) this.later.splice(i, 1)[0].f()

    if (this.hold > 0 && (this.hold -= dt) <= 0) this.release()
    if (this.phase === 'run') this.run(dt)
    else if (this.phase === 'curve') { const e = 1 - Math.exp(-7 * dt); this.wantU = this.from * Y_UNIT; this.u += (this.wantU - this.u) * e; this.v += (this.stageV[this.si] - 8 - this.v) * e }
    else if (this.phase === 'fly') this.fly(dt)
    else if (this.phase === 'mono') this.siege(dt)
    this.moveSeeds(dt); this.moveChunks(dt); this.grow(dt)
    if (this.mono.box.visible) this.mono.update(dt)
    this.place(); this.jolt(real)
  }
  private linger = 0 // 1 is slow motion, for the moment the Monolith breaks
  private slow = 0
  /** If a device can't hold about 45 frames a second, draw fewer pixels rather than stutter. */
  private keepUp(dt: number) {
    this.slow = clamp(this.slow + (dt > 0.023 ? dt : -dt * 1.5), 0, 9)
    const now = this.app.renderer.resolution
    if (this.slow > 1.5 && now > 1) { this.slow = 0; this.app.renderer.resolution = Math.max(1, now - 0.5); this.app.resize() }
  }
  private run(dt: number) {
    const k = this.keys, push = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0)
    if (push) this.wantU = clamp(this.wantU + push * 330 * dt, -HALF + 26, HALF - 26)
    this.u += (this.wantU - this.u) * (1 - Math.exp(-14 * dt))
    if (this.hold > 0) return // the troop waits while the answer is shown
    const s = this.road.stages[this.si], at = s ? this.stageV[this.si] : this.endV - (this.road.practice ? 60 : 150)
    const near = s && s.type !== 'curve' && at - this.v < 300 // time to do the sum
    this.v += (near ? 98 : 178) * dt
    this.smashNear()
    if (s?.type === 'curve') this.approach(at)
    if (this.v >= at - (s?.type === 'curve' ? 70 : s?.type === 'wall' ? 26 : 0)) {
      if (!s && this.road.practice) this.meetGoal()
      else if (!s) { this.phase = 'mono'; this.monoT = 0; this.monoLeft = this.road.monolith; this.hud() }
      else if (s.type === 'curve') this.arrive(s)
      else this.choose(s, s.type === 'gate' ? (this.u < 0 ? 0 : 1) : this.u < -53 ? 0 : this.u > 53 ? 2 : 1)
    }
  }
  private hold = 0
  private verdict?: Verdict
  private marks: Container[] = []
  private onward?: () => void
  /** Practice only: stops for a moment to show what was right, for longer after a mistake, and then goes on. */
  private rule(v: Verdict, then: () => void) {
    this.verdict = v; this.hold = (v.ok ? 1 : 2.6) + (v.note ? 1.2 : 0); this.onward = then
    sfx.gate(v.ok); this.hud()
    this.later.push({ t: this.hold + 1, f: () => { if (this.verdict === v) { this.verdict = undefined; this.hud() } } })
  }
  private release() {
    const go = this.onward
    this.hold = 0; this.onward = undefined
    for (const m of this.marks) m.destroy()
    this.marks = []; go?.()
  }
  /** A tick or a cross over an option. */
  private stamp(u: number, y: number, right: boolean) {
    const g = new Graphics().circle(0, 0, 21).fill(PAL.white).circle(0, 0, 17.5).fill(right ? RIGHT : WRONG)
    if (right) g.moveTo(-8, 0).lineTo(-2, 6.5).lineTo(8.5, -6); else g.moveTo(-6.5, -6.5).lineTo(6.5, 6.5).moveTo(6.5, -6.5).lineTo(-6.5, 6.5)
    g.stroke({ color: PAL.white, width: 4.5, cap: 'round', join: 'round' }).position.set(u, y)
    this.over.addChild(g); this.marks.push(g)
  }
  private step(s: Stage, c: number, sh = 1) {
    const before = this.n, after = apply(s, c, before, sh)
    this.n = after; this.steps.push({ label: stepLabel(s, c), before, after, type: s.type })
    this.sum = { id: this.steps.length, up: after >= before, text: '' }
    return [before, after]
  }
  private choose(s: Exclude<Stage, { type: 'curve' }>, c: number) {
    const mine = this.objs.filter(o => o.alive && o.stage === this.si && (o.kind === 'gate' || o.kind === 'wall'))
    const verdict = this.road.practice ? judge(this.road, this.si, this.n, c) : undefined, [before, after] = this.step(s, c)
    const clear = () => {
      for (const o of mine) {
        if (s.type === 'gate') this.vanish(o.s, o.choice === c ? 1.35 : 0.8)
        else if (o.choice !== c) this.later.push({ t: 0.16 + Math.abs(o.choice! - c) * 0.1, f: () => this.smash(o, true) })
      }
    }
    if (verdict) {
      for (const o of mine) {
        const right = verdict.rows[o.choice!].right
        this.stamp(o.u, -o.v - (s.type === 'gate' ? 118 : 128), right)
        if (!right) o.s.alpha = 0.55
      }
      this.rule(verdict, clear)
    }
    if (s.type === 'gate') {
      this.sum!.text = gateSum(s.options[c], before)
      this.undoable = this.trip.mentor && !this.undone ? { before, stage: s, choice: c } : undefined
      if (!verdict) sfx.gate(after >= before)
      for (const o of mine) o.alive = false
      this.bloom(this.u, this.v, 60)
    } else {
      this.sum!.text = barrierSum(s.options[c], before); this.undoable = undefined
      for (const o of mine) if (o.choice === c) this.smash(o, true)
    }
    if (!verdict) clear()
    this.si++; this.syncSeeds(); this.hud()
  }
  private vanish(s: Container, to: number) {
    const from = s.scale.x; let t = 0
    const go = (tk: { deltaMS: number }) => {
      if (s.destroyed) { this.app.ticker.remove(go); return }
      t += tk.deltaMS / 260; s.scale.set(from + (to - from) * t); s.alpha = 1 - t
      if (t >= 1) { this.app.ticker.remove(go); s.visible = false }
    }
    this.app.ticker.add(go)
  }
  private fly(dt: number) {
    const v0 = this.stageV[this.si]
    this.flyX += dt * 5.2
    const x = Math.max(0, this.flyX), y = clamp(wave(this.curve, Math.min(x, endOf(this.curve))), -EDGE, EDGE) // a curve that leaves the road ends at its edge
    this.v = v0 + this.flyX * X_UNIT; this.wantU = this.u = this.flyX < 0 ? this.u + (y * Y_UNIT - this.u) * 0.2 : y * Y_UNIT
    this.z = 26 * Math.sin(Math.min(1, x / FIELD_LENGTH) * Math.PI)
    for (const o of this.objs) if (o.alive && o.kind === 'field' && o.stage === this.si && o.v < this.v + 8 && this.inPath(o)) this.smash(o)
    if (this.flyX >= FIELD_LENGTH + 0.2) {
      const s = this.road.stages[this.si] as Extract<Stage, { type: 'curve' }>
      const f = this.field!, sh = share(f, this.curve, reachOf(this.n)), hit = this.hits < f.total ? `${this.hits} of ${f.total}` : `${this.hits} stones`
      const [before, after] = this.step(s, 0, sh)
      this.sum!.text = `${hit} hit: ${fmt(before)} × ${fmt(1 + sh)} ${Math.abs(before * (1 + sh) - after) < 1e-6 ? '=' : '≈'} ${fmt(after)}`
      this.verdict = undefined; sfx.gate(true)
      this.line.clear(); this.band.clear(); this.field = undefined; this.z = 0
      // What the curve missed crumbles once the swarm is through, so the way ahead is clear.
      for (const o of this.objs) if (o.alive && o.kind === 'field' && o.stage === this.si) { (o.s as Sprite).tint = 0xffffff }
      this.si++; this.phase = 'run'; this.wantU = clamp(this.u, -HALF + 26, HALF - 26); this.syncSeeds(); this.hud()
    }
  }
  /** The end of a practice road: the stone breaks if the swarm is big enough. */
  private meetGoal() {
    const o = this.objs.find(q => q.kind === 'goal')!
    this.phase = 'done'; this.won = this.n >= this.road.monolith; this.wantU = 0
    if (this.won) {
      this.smash(o, true); this.goalPlate!.visible = false; sfx.shine()
      for (let i = 1; i < 9; i++) this.later.push({ t: i * 0.055, f: () => this.bloom(0, this.endV, i * 24, 0.4) })
    } else { this.shake = 9; sfx.hold(); this.burst(0, this.endV - 20, 30, 6, 0.6, o.rock) }
    this.hud(); this.later.push({ t: this.won ? 1.5 : 1, f: () => this.finish() })
  }
  private siege(dt: number) {
    this.monoT += dt
    const m = this.road.monolith, dur = 2.1, p = clamp((this.monoT - 0.35) / dur, 0, 1)
    this.wantU = 0; this.u += (0 - this.u) * (1 - Math.exp(-6 * dt))
    const left = Math.max(0, Math.ceil(m - Math.max(0, this.n) * p - 1e-6)) // a swarm below zero can't lift a stone
    if (left !== this.monoLeft) {
      this.monoLeft = left
      this.mono.hit(1 - left / m, fmt(left))
      if (Math.random() < 0.3) { sfx.rumble(); this.burst((Math.random() - 0.5) * 90, this.endV - 20, 60 + Math.random() * 180, 2, 0.6); this.shake = Math.max(this.shake, 2 + p * 4) }
    }
    const o = this.objs.find(q => q.kind === 'mono')!
    if (o.alive && left === 0) { this.won = true; this.finale(o); return }
    if (o.alive && p >= 1) { this.won = false; this.mono.hold(); this.phase = 'done'; this.hud(); this.later.push({ t: 1.2, f: () => this.finish() }) }
  }
  private finale(o: Thing2) {
    o.alive = false; this.phase = 'done'; this.smashed++; this.hud()
    this.mono.fall(() => {
      this.freeze = this.calm ? 0 : 0.12; this.linger = this.calm ? 0 : 1; this.shake = 24; sfx.finale()
      for (let i = 0; i < 9; i++) this.burst((Math.random() - 0.5) * 120, this.endV + (Math.random() - 0.5) * 60, i * 30, 9, 1.6, 'obsidian')
      for (let i = 1; i < 26; i++) this.later.push({ t: i * 0.055, f: () => this.bloom(0, this.endV, i * 24, 0.5) })
      this.later.push({ t: 2.7, f: () => this.finish() })
    }, () => this.confetti(0, this.endV, 400))
  }
  /** The crown bursts into every shape and colour the swarm can take. */
  private confetti(u: number, v: number, z: number) {
    for (let i = 0; i < 90; i++) {
      const x = this.tex[KINDS[i % KINDS.length]], s = this.pool.pop() ?? new Sprite()
      s.texture = x.t; s.anchor.set(0.5); s.visible = true; s.alpha = 1; s.scale.set(0.7 + Math.random() * 0.9)
      if (!s.parent) this.things.addChild(s)
      const a = i * GOLDEN, q = 210 * Math.sqrt((i + 0.5) / 90) * (this.calm ? 0.6 : 1)
      this.chunks.push({ s, u, v: v - 30, z, du: Math.cos(a) * q, dv: Math.sin(a) * q * 0.45, dz: 130 + Math.sin(a) * q * 0.7, spin: (Math.random() - 0.5) * 10, life: 1.5 + Math.random() * 0.7 })
    }
  }
  private finished = false
  private finish() {
    this.finished = true
    this.onDone({ won: this.won, n: this.n, steps: this.steps, smashed: this.smashed, cleared: this.tiles.filter(t => t.bloom).length, hits: Math.min(this.hits, this.total), total: this.total, practice: this.road.practice })
  }

  // ---------- smashing ----------
  private get radius() { return 14 + 3.1 * Math.sqrt(this.seeds.length) }
  private smashNear() {
    const R = Math.min(62, this.radius)
    for (const o of this.objs) {
      if (!o.alive || (o.kind !== 'rubble' && o.kind !== 'field') || Math.abs(o.v - this.v) > 90) continue
      if (Math.hypot(o.u - this.u, (o.v - this.v) * 1.5) < R + o.r) this.smash(o)
    }
  }
  private smash(o: Thing2, big = false) {
    if (!o.alive) return
    o.alive = false; o.s.visible = false
    this.chain++; this.chainT = 0.9; this.smashed++
    sfx.smash(this.chain, big)
    this.burst(o.u, o.v, o.size * 12, big ? 26 : o.size === 2 ? 12 : 7, big ? 1.35 : 0.9, o.rock)
    this.bloom(o.u, o.v, big ? 84 : o.size === 2 ? 50 : 34)
    this.shake = Math.max(this.shake, big ? 11 : o.size === 2 ? 4 : 1.6)
    if (big && !this.calm) this.freeze = 0.07
    this.hud()
  }
  private burst(u: number, v: number, z: number, count: number, power: number, rock?: Rock) {
    for (let i = 0; i < count && this.chunks.length < 420; i++) {
      const x = this.tex[Math.random() < (this.trip.petals ? 0.65 : 0.3) ? `chipc${(Math.random() * 5) | 0}` : rock ? `chip-${rock}${1 + ((Math.random() * 2) | 0)}` : `chip${(Math.random() * 5) | 0}`]
      const s = this.pool.pop() ?? new Sprite()
      s.texture = x.t; s.anchor.set(0.5); s.visible = true; s.alpha = 1; s.scale.set((0.35 + Math.random() * 0.6) * (0.7 + power * 0.3))
      if (!s.parent) this.things.addChild(s)
      const a = Math.random() * 2 * Math.PI, q = (50 + Math.random() * 150) * power
      this.chunks.push({ s, u: u + Math.cos(a) * 8, v: v + Math.sin(a) * 8, z: z * Math.random() + 6, du: Math.cos(a) * q, dv: Math.sin(a) * q * 0.7 + 45, dz: (120 + Math.random() * 230) * power, spin: (Math.random() - 0.5) * 14, life: 0.8 + Math.random() * 0.6 })
    }
  }
  /** Stone turns to garden around a break. */
  private bloom(u: number, v: number, r: number, plantRate = 0.2) {
    if (this.trip.petals) { r *= 1.35; plantRate *= 1.5 }
    for (const t of this.tiles) {
      if (t.bloom || Math.abs(t.v - v) > r) continue
      const d = Math.hypot(t.u - u, (t.v - v) * 1.4)
      if (d > r) continue
      t.bloom = 1; t.age = -d / 420; t.to = [0, 0, 1, 1, 2, 3, 4][(Math.random() * 7) | 0]; this.live.push(t)
      if (Math.random() < plantRate && this.plants.length < 700) this.plant(t.u + (Math.random() - 0.5) * 12, t.v + (Math.random() - 0.5) * 8, d / 420)
    }
  }
  private plant(u: number, v: number, wait = 0) {
    const s = this.sprite(`plant${(Math.random() * 7) | 0}`, u, v)
    s.zIndex = -v; s.scale.set(0); this.things.addChild(s); this.plants.push({ s, age: -wait - 0.12 })
  }
  private grow(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const t = this.live[i]; t.age += dt
      if (t.age < 0) continue
      const p = Math.min(1, t.age / 0.32), x = this.tex[p >= 1 && !t.edge ? `bloomflat${t.to}` : `bloom${t.to}`]
      if (t.s.texture !== x.t) { t.s.texture = x.t; t.s.anchor.set(x.ax, x.ay); t.s.tint = 0xffffff }
      t.s.y = -t.v - Math.sin(p * Math.PI) * 9
      if (p >= 1) this.live.splice(i, 1)
    }
    for (let i = this.rising.length - 1; i >= 0; i--) {
      const p = this.rising[i]; p.age += dt
      if (p.age > 0) p.s.scale.set(springy(Math.min(1, p.age / 0.5)))
      if (p.age >= 0.5) { p.s.scale.set(1); this.rising.splice(i, 1) }
    }
    for (const p of this.plants) if (p.age < 0.7) { p.age += dt; if (p.age > 0) p.s.scale.set(springy(Math.min(1, p.age / 0.6))) }
  }

  // ---------- the swarm ----------
  private syncSeeds(now = false) {
    // 12.5 is twelve shapes and a half-sized one. Below zero the same number of shapes turn dark.
    const size = Math.abs(this.n), want = Math.min(MAX_SEEDS, size <= 100 ? Math.ceil(size) : Math.round(100 + 12 * Math.log2(size / 100)))
    while (this.seeds.length < want) {
      const i = this.seeds.length, s = this.sprite('tetra', 0, 0)
      this.things.addChild(s)
      const a = Math.random() * 6.3
      this.seeds.push({ s, u: this.u + (now ? 0 : Math.cos(a) * 20), v: this.v + (now ? 0 : Math.sin(a) * 14), z: now ? 0 : 34 + Math.random() * 40, k: i })
    }
    // The swarm gains faces with every tenfold: tetrahedra, cubes, octahedra, decahedra. A few keep an older shape.
    const kind = KINDS.indexOf(swarmKind(size)), part = size < 100 ? size % 1 : 0
    for (const q of this.seeds) {
      const h = (q.k * 0.7548) % 1, x = this.tex[KINDS[h < 0.15 ? Math.max(0, kind - 1) : kind]]
      if (q.s.texture !== x.t) { q.s.texture = x.t; q.s.anchor.set(x.ax, x.ay) }
      q.s.tint = this.n < 0 ? 0x5a4a8c : 0xffffff
      q.s.scale.set(part && q.k === want - 1 ? Math.max(0.35, Math.cbrt(part) * 0.85) : 1)
    }
    // A spent seed takes root where it lands.
    while (this.seeds.length > want) { const q = this.seeds.pop()!; if (Math.random() < 0.6) this.plant(q.u, q.v); q.s.destroy() }
  }
  private moveSeeds(dt: number) {
    const N = this.seeds.length, siege = this.phase === 'mono' || this.mono.breathing, flying = this.phase === 'fly', aimed = flying || this.phase === 'curve'
    // To launch, the troop draws in to the width of the path it will cut.
    const spread = aimed ? (halfWidth(this.n) * Y_UNIT) / Math.sqrt(Math.max(1, N)) : Math.min(9, 96 / Math.sqrt(N || 1))
    const clearing = this.mentor && !siege ? (aimed ? 16 : 27) : 0
    if (this.mono.breathing) this.monoT += dt // the storm keeps turning while the Monolith holds its breath
    for (const q of this.seeds) {
      // Sunflower spacing: each seed sits one golden angle on from the last.
      const r = Math.hypot(spread * Math.sqrt(q.k + 0.5), clearing), a = q.k * GOLDEN + this.time * 0.35
      let tu = this.u + Math.cos(a) * r, tv = this.v + Math.sin(a) * r * 0.62
      let tz = this.z + 5 + Math.abs(Math.sin(this.time * 7 + q.k * 1.7)) * 7
      if (siege) {
        // The swarm becomes a storm: three arms wind up around the Monolith, dipping in to strike it.
        const c = clamp((this.monoT - 0.1) * 2.2, 0, 1), h = (q.k * 0.618 + this.monoT * 0.34) % 1, w = ((q.k % 3) * 2 * Math.PI) / 3 + h * 4.6 + this.monoT * 4.4 + Math.sin(q.k * 7) * 0.3
        const R = (128 - h * 46) * (0.82 + 0.26 * Math.sin(this.monoT * 9 + q.k * 1.9)) * (this.mono.breathing ? 1.25 : 1)
        tu += (Math.cos(w) * R - tu) * c; tv += (this.endV + Math.sin(w) * R * 0.5 - 6 - tv) * c; tz += (14 + h * 290 - tz) * c
      }
      const e = 1 - Math.exp(-(siege ? 16 : flying ? 20 - (q.k % 9) : 13 - (q.k % 6)) * dt)
      q.u += (tu - q.u) * e; q.v += (tv - q.v) * e; q.z += (tz - q.z) * e
      if (!siege && !flying) q.u = clamp(q.u, -HALF, HALF)
      q.s.position.set(q.u, -q.v - q.z); q.s.rotation = Math.sin(this.time * 5 + q.k * 2.1) * 0.16; q.s.zIndex = -q.v
    }
  }
  private moveChunks(dt: number) {
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i]
      c.dz -= 720 * dt; c.u += c.du * dt; c.v += c.dv * dt; c.z += c.dz * dt; c.life -= dt
      const onRoad = Math.abs(c.u) < HALF + 20
      if (c.z < 0 && c.dz < 0 && onRoad) { c.z = 0; c.dz *= -0.42; c.du *= 0.6; c.dv *= 0.6; c.spin *= 0.5 }
      c.s.rotation += c.spin * dt; c.s.position.set(c.u, -c.v - c.z); c.s.zIndex = -c.v + 1
      c.s.alpha = Math.min(1, c.life * 4)
      if (c.life <= 0) { c.s.visible = false; this.pool.push(c.s); this.chunks.splice(i, 1) }
    }
  }

  // ---------- camera ----------
  private place() {
    const { width, height } = this.app.screen
    this.paintSea()
    let fit = Math.min(width / 372, height / 620, 1.7)
    if (this.phase === 'mono' || this.phase === 'done') fit *= 0.86 // room for the crown to rise
    if (this.phase === 'curve') fit = Math.min(fit, Math.max(0.5, (height - PANEL - 90) / (FIELD_LENGTH * X_UNIT + 50)))
    this.scale = this.phase === 'idle' ? fit : this.scale + (fit - this.scale) * 0.09
    const h = height / this.scale
    let want = this.v + h * 0.2, k = 0.12
    if (this.phase === 'curve') { want = this.stageV[this.si] + (FIELD_LENGTH * X_UNIT) / 2 - (PANEL / 2 - 34) / this.scale; k = 0.09 }
    if (this.phase === 'fly') { want = this.v + h * 0.12 }
    if (this.phase === 'mono' || (this.phase === 'done')) { want = this.endV + 125; k = 0.07 }
    if (this.phase === 'idle') this.cam = want
    this.cam += (want - this.cam) * k
    this.world.scale.set(this.scale)
    this.world.position.set(width / 2, height / 2 + this.cam * this.scale)
    // Only draw what the camera can see.
    const lo = this.cam - h / 2 - 260, hi = this.cam + h / 2 + 60
    for (const t of this.tiles) t.s.visible = t.v > lo && t.v < hi
    for (const o of this.objs) if (o.alive) o.s.visible = o.v > lo && o.v < hi
    for (const p of this.plants) p.s.visible = -p.s.y > lo && -p.s.y < hi
    this.badge.visible = this.phase === 'run' || this.phase === 'fly' || this.phase === 'idle' || this.phase === 'curve'
    this.shade!.position.set(this.u, -this.v); this.shade!.scale.set(((this.phase === 'curve' || this.phase === 'fly' ? halfWidth(this.n) * Y_UNIT : this.radius) + 12) / 46); { const off = this.phase === 'mono' || this.mono.breathing; this.shade!.alpha = off ? 0 : Math.min(1, this.shade!.alpha + 0.04) }
    if (this.mentor) {
      // The hero stands in the middle of the troop, which leaves a clearing for it, and rides with it on every curve.
      this.mentor.position.set(this.u, -this.v - 12 - this.z - Math.sin(this.time * 2.2) * 3)
      this.mentor.zIndex = -this.v; this.mentor.visible = this.phase !== 'mono' && !this.mono.breathing; this.mentor.alpha = this.undone ? 0.45 : 1
    }
    this.badge.text = fmt(this.n)
    this.badge.position.set(clamp(this.u, -120, 120), -this.v - this.z + (this.phase === 'curve' ? 20 : this.radius * 0.7) + 30)
    this.world.pivot.set(this.jx, this.jy)
    const p = clamp(this.v / this.endV, 0, 1)
    if (Math.abs(p - this.lastP) > 0.004) { this.lastP = p; this.hud() }
  }
  private jx = 0; private jy = 0; private lastP = -1
  private jolt(dt: number) {
    if (this.calm) this.shake = 0
    this.shake = Math.max(0, this.shake - this.shake * 7 * dt - dt)
    this.jx = (Math.random() - 0.5) * this.shake; this.jy = (Math.random() - 0.5) * this.shake
    this.world.pivot.set(this.jx, this.jy)
  }
  private hud() {
    this.onHud({ phase: this.phase, n: this.n, progress: clamp(this.v / this.endV, 0, 1), smashed: this.smashed, chain: this.chain, sum: this.sum, curve: this.curve, from: this.from, undo: !!this.undoable, verdict: this.verdict })
  }
}

const wash = (stops: string[], stars = 0) => (k: CanvasRenderingContext2D, w: number, h: number) => {
  const g = k.createLinearGradient(0, 0, w * 0.4, h); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c))
  k.fillStyle = g; k.fillRect(0, 0, w, h)
  const r = rng(5)
  for (let i = 0; i < stars; i++) { k.fillStyle = `rgba(255,246,214,${0.25 + r() * 0.65})`; k.beginPath(); k.arc(r() * w, r() * h, 0.4 + r() * 1, 0, 7); k.fill() }
}
/** Where a run takes place. Wonders open the second and third. */
const REGIONS: Record<Region, { road: number[]; rocks: Rock[]; sky: (k: CanvasRenderingContext2D, w: number, h: number) => void }> = {
  coast: { road: [255, 255, 255], rocks: ['sandstone', 'geode', 'pyrite', 'obsidian', 'marble', 'basalt'], sky: sea },
  stepwell: { road: [255, 206, 160], rocks: ['sandstone', 'pyrite', 'marble'], sky: wash(['#5B2A6E', '#C2496B', '#F08A5B']) },
  night: { road: [150, 146, 214], rocks: ['geode', 'obsidian', 'basalt'], sky: wash(['#0B0D2E', '#1B1B57', '#3A2A78'], 150) },
}
// How each kind of stone looks. Colours of its chips, and of the light it throws on the ground.
const ROCKS: Record<Rock, { chip: string; glow: string }> = {
  basalt: { chip: STONE.basaltB, glow: STONE.basaltB }, sandstone: { chip: STONE.sand1, glow: STONE.sand1 }, marble: { chip: STONE.marble, glow: PAL.blossom },
  geode: { chip: STONE.crystal, glow: STONE.crystal }, pyrite: { chip: STONE.pyrite, glow: STONE.pyrite }, obsidian: { chip: STONE.obsidian, glow: STONE.crystal },
  halite: { chip: STONE.halite, glow: PAL.blossom }, amber: { chip: STONE.amber, glow: STONE.amber },
}
/** The road's colour drifts slowly with position, so it never looks flat and never looks tiled. */
const roadTint = (u: number, v: number, [R, G, B]: number[]) => {
  const t = 0.5 + 0.5 * Math.sin(u * 0.016 + v * 0.011) * Math.cos(v * 0.0053 - u * 0.009), ch = (a: number, q: number) => Math.round(q * (1 - t * a))
  return (ch(0.09, R) << 16) | (ch(0.09, G) << 8) | ch(0.05, B)
}
const RIGHT = '#12A66A', WRONG = '#D62463'
const KINDS = ['tetra', 'cube', 'octa', 'deca', 'dodeca', 'icosa']
const RUBBLE: Rock[] = ['sandstone', 'geode', 'pyrite', 'obsidian', 'marble', 'basalt', 'halite', 'amber']
const FIELD: Rock = 'marble' // pale, so the highlight on stones the curve will hit shows clearly
/** Road tiles are solid, so no seam shows where two overlap. */
const ground = (c: string): Thing => Object.assign(tile(c), { op: 1 })
/** Just the top of a tile. Inner tiles need no sides, and without them neighbours join with no seam. */
const flat = (c: string): Thing => { const t = ground(c) as unknown as { F: { n: number[] }[] }[]; return Object.assign(t.map(q => ({ ...q, F: q.F.filter(f => f.n[2] > 0.5) })), { op: 1, tile: (t as { tile?: number }).tile }) }
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const springy = (p: number) => 1 - Math.cos(p * Math.PI * 2.5) * Math.exp(-p * 5)
