import { Container, Graphics, Matrix, Sprite, Text } from 'pixi.js'
import { hull, solid, PAL, bake, project, type Solid, type Thing } from './kit/iso-kit.js'
import { RAMP } from './kit/iso-glass-ramp.js'

/* The Monolith: cut blocks hovering around a core of light. As it takes damage the seams open, its carved
   signs light up and blocks tear loose. When it falls it holds its breath, blows apart, and its crown bursts into colour.
   Sizes here are in tiles: x runs down-right, y down-left, z up. */
const S = 46, UP = S * 1.2247
const DARK = ['#4A3D96', '#5A4BB0', '#3C317F']
Object.assign(RAMP, { [DARK[0]]: ['#A393F2', '#231A5E'], [DARK[1]]: ['#BDB0FF', '#32257A'], [DARK[2]]: ['#8576DC', '#191149'] })
const LEVELS = [1.08, 1.95, 2.8, 3.6, 4.35, 5] // where the tiers are cut
const wide = (z: number) => 1.02 - (z - 1) * 0.1
const SIGNS = ['π', '∑', '√', '∞', '∫', 'φ', 'Δ', 'e']
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

type V3 = [number, number, number]
type Part = { name: string; thing: Thing; at: V3; tier: number; sx: number; sy: number; half: number }
const at = ([x, y, z]: V3): [number, number] => { const [a, b] = project([x, y, z]); return [a * S, b * S] }

/** Cuts the tower into tiers, and each tier into four blocks, with every cut a little crooked. */
const cut = (): Part[] => {
  const out: Part[] = []
  const tilt = (i: number): [number, number] => (i === 0 || i === LEVELS.length - 1 ? [0, 0] : [0.13 * (i % 2 ? 1 : -1), 0.1 * (i % 3 ? -1 : 1)])
  for (let i = 0; i < LEVELS.length - 1; i++) {
    const cx = (z: number) => [0.18, -0.24, 0.3, -0.12, 0.1][i] + (z - LEVELS[i]) * (i % 2 ? 0.2 : -0.16)
    const cy = (z: number) => [-0.2, 0.26, -0.1, 0.2, -0.16][i] + (z - LEVELS[i]) * (i % 2 ? -0.18 : 0.2)
    // A corner sits where a sloping cut meets the tower's sloping side, so step towards the meeting point.
    const corner = (s: number, ex: number, ey: number): V3 => {
      const [a, b] = tilt(s); let x = 0, y = 0, z = LEVELS[s]
      for (let k = 0; k < 40; k++) { x = ex ? ex * wide(z) : cx(z); y = ey ? ey * wide(z) : cy(z); z = LEVELS[s] + a * x + b * y }
      return [x, y, z]
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const P = [i, i + 1].flatMap(s => [corner(s, 0, 0), corner(s, sx, 0), corner(s, 0, sy), corner(s, sx, sy)])
      out.push(part(`mono-${i}${sx}${sy}`, [P], DARK[(i * 2 + (sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0)) % 3], i + 1, sx, sy))
    }
  }
  const step = (r: number, z0: number, z1: number, sx: number, sy: number): V3[] => [0, sx * r].flatMap(x => [0, sy * r].flatMap(y => [z0, z1].map((z): V3 => [x, y, z])))
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(part(`mono-b${sx}${sy}`, [step(1.7, 0, 0.5, sx, sy), step(1.32, 0.5, 1, sx, sy)], '', 0, sx, sy))
  return out.sort((a, b) => a.tier - b.tier || a.sx + a.sy - b.sx - b.sy)
}
/** Each block is drawn around its own middle, so it can tumble. */
const part = (name: string, solids: V3[][], color: string, tier: number, sx: number, sy: number): Part => {
  const all = solids.flat(), mid = [0, 1, 2].map(q => all.reduce((s, p) => s + p[q], 0) / all.length) as V3
  const thing = Object.assign(solids.map((P, i) => hull(P.map(p => p.map((v, q) => v - mid[q])), color || [PAL.stoneB, PAL.stone][i], tier ? { tex: 'grit' } : {})), { op: 1, ordered: true })
  return { name, thing, at: mid, tier, sx, sy, half: mid[2] - Math.min(...all.map(p => p[2])) }
}
const PARTS = cut()

/** Paints every piece once. `solid` bakes a glass shape, `push` adds a ready canvas to the sheet. */
export const bakeMonolith = (solid: (name: string, t: Thing, scale: number) => void, push: (name: string, w: number, h: number, ax: number, ay: number, paint: (k: CanvasRenderingContext2D) => void) => void) => {
  for (const p of PARTS) solid(p.name, p.thing, S)
  push('mono-light', 128, 128, 64, 64, k => {
    const g = k.createRadialGradient(64, 64, 0, 64, 64, 64)
    ;[[0, 1], [0.25, 0.72], [0.55, 0.24], [1, 0]].forEach(([q, a]) => g.addColorStop(q, `rgba(255,255,255,${a})`))
    k.fillStyle = g; k.fillRect(0, 0, 128, 128)
  })
  push('mono-ray', 64, 300, 32, 300, k => {
    const g = k.createLinearGradient(0, 300, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.5, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    k.fillStyle = g; k.beginPath(); k.moveTo(29, 300); k.lineTo(4, 0); k.lineTo(60, 0); k.lineTo(35, 300); k.fill()
  })
  push('mono-ring', 256, 128, 128, 64, k => {
    k.scale(1, 0.5); const g = k.createRadialGradient(128, 128, 70, 128, 128, 127)
    ;[[0, 0], [0.7, 0.35], [0.9, 1], [1, 0]].forEach(([q, a]) => g.addColorStop(q, `rgba(255,255,255,${a})`))
    k.fillStyle = g; k.fillRect(0, 0, 256, 256)
  })
  // The light inside, seen wherever the blocks part.
  const face = (sx: number): [number, number][] => { const a = wide(1) - 0.06, b = wide(5) - 0.06; return [at([a, a, 1]), at(sx > 0 ? [a, -a, 1] : [-a, a, 1]), at(sx > 0 ? [b, -b, 4.94] : [-b, b, 4.94]), at([b, b, 4.94])] }
  push('mono-core', 110, 330, 55, 320, k => {
    k.translate(55, 320)
    const fill = (P: [number, number][], stops: string[]) => {
      const g = k.createLinearGradient(0, at([1, 1, 1])[1], 0, at([0.5, 0.5, 5])[1]); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c))
      k.fillStyle = k.strokeStyle = g; k.lineWidth = 0.8; k.beginPath(); P.forEach(p => k.lineTo(...p)); k.closePath(); k.fill(); k.stroke()
    }
    fill(face(-1), ['#FFF6C9', '#FFD24A', '#FF9A4A', '#FF6A8A']); fill(face(1), ['#FFE58A', '#FFB02E', '#FF6A4F', '#E23F9A'])
    const b = wide(5) - 0.06; fill([at([-b, -b, 4.94]), at([b, -b, 4.94]), at([b, b, 4.94]), at([-b, b, 4.94])], ['#FFF6C9', '#FFE9A0'])
  })
}

type Block = Part & { s: Container; body: Sprite; sign?: Text; off: V3; vel: V3; spin: number; free: boolean; gone: boolean; k: number; bounced: boolean }
type Fx = {
  sprite: (name: string) => Sprite
  plate: (text: string) => Container & { set: (t: string) => void }
  /** Chips fly from a point given in screen pixels from the Monolith's foot, and height above it. */
  burst: (du: number, dv: number, z: number, count: number, power: number) => void
  shake: (n: number) => void
  sound: { crack: (i: number) => void; thud: () => void; charge: (s: number) => void; shine: () => void; hold: () => void }
  calm: boolean
}
const BREATH = 0.62, RISE = 0.95 // seconds the Monolith holds its breath, then how long its crown climbs before it bursts

export class Monolith {
  box = new Container()
  private blocks: Block[] = []
  private queue: Block[] = []
  private shadow: Sprite; private pool: Sprite; private halo: Sprite; private core: Sprite; private ring: Sprite; private flash: Sprite
  private rays: Sprite[] = []
  private moons: { s: Sprite; k: number }[] = []
  private behind = new Container(); private front = new Container()
  private crown = new Graphics(); private crownGlow: Sprite
  readonly plate: ReturnType<Fx['plate']>
  private time = 0; private heat = 0; private damage = 0; private open = 0.06; private turn = 0
  private state: 'whole' | 'held' | 'breath' | 'broken' = 'whole'
  private t = 0; private lost = 0; private punch = 0; private burstDone = false
  private onBreak = () => {}; private onCrown = () => {}

  constructor(private fx: Fx, need: string) {
    const light = (tint: string | number, name = 'mono-light') => { const s = fx.sprite(name); s.tint = tint; s.alpha = 0; return s }
    this.shadow = light(PAL.shadow); this.shadow.setSize(430, 215)
    this.pool = light(PAL.gate); this.pool.setSize(560, 280)
    this.halo = light('#FFB65C'); this.ring = light('#FFF3C4', 'mono-ring'); this.core = fx.sprite('mono-core'); this.flash = light('#FFFBE8')
    this.crownGlow = light('#FFC46B')
    for (let i = 0; i < 9; i++) { const r = light(i % 3 ? '#FFE08A' : '#FF9CB0', 'mono-ray'); r.position.set(0, -165); this.rays.push(r) }
    this.box.addChild(this.shadow, this.pool, this.ring, ...this.rays, this.halo, this.behind)

    PARTS.forEach((p, k) => {
      const s = new Container(), body = fx.sprite(p.name); s.addChild(body)
      const b: Block = { ...p, s, body, off: [0, 0, 0], vel: [0, 0, 0], spin: 0, free: false, gone: false, k, bounced: false }
      const i = SIGNED.indexOf(p.name)
      if (i >= 0) {
        // The sign is carved into the block's outer face: left faces lean one way, right faces the other.
        const left = p.sx < 0, t = b.sign = new Text({ text: SIGNS[i], resolution: 3, style: { fontFamily: 'Georgia, "Times New Roman", serif', fontWeight: '700', fontSize: 27, fill: '#ffffff' } })
        t.anchor.set(0.5)
        const w = wide(p.at[2]), q: V3 = left ? [p.at[0], w, p.at[2]] : [w, p.at[1], p.at[2]], [x, y] = at(q), [x0, y0] = at(p.at)
        t.setFromMatrix(new Matrix(1, left ? 0.5 : -0.5, 0, 1.15, x - x0, y - y0)); s.addChild(t)
      }
      this.blocks.push(b)
      if (p.tier && p.sx + p.sy < 0) this.behind.addChild(s)
    })
    for (const b of this.blocks) if (!b.tier) this.box.addChildAt(b.s, this.box.getChildIndex(this.behind))
    this.box.addChild(this.core)
    for (const b of this.blocks) if (b.tier && b.sx + b.sy >= 0) this.box.addChild(b.s)
    this.box.addChild(this.crownGlow, this.crown, this.front)
    // Which blocks tear loose as the count falls: from all over, never two neighbours in a row.
    this.queue = ['4-11', '21-1', '311', '1-11', '41-1', '211', '3-11', '111'].map(n => this.blocks.find(b => b.name === `mono-${n}`)!)
    for (let k = 0; k < 9; k++) this.moons.push({ s: fx.sprite(`chip-obsidian${1 + (k % 2)}`), k })
    for (const m of this.moons) m.s.anchor.set(0.5)
    this.plate = fx.plate(need); this.box.addChild(this.flash)
    this.flash.position.set(0, -165)
    this.update(0)
  }

  get breathing() { return this.state === 'breath' }
  /** `d` runs from 0, untouched, to 1, beaten. */
  hit(d: number, left: string) {
    this.damage = d; this.plate.set(left)
    while (this.lost < this.queue.length && d > (this.lost + 0.9) / (this.queue.length + 0.6)) {
      const b = this.queue[this.lost++]; this.punch = 1
      this.throwOff(b, 1.6 + Math.random(), 3.4 + Math.random() * 1.5)
      const [x, y] = this.spot(b); this.fx.burst(x, 0, -y, 9, 0.9); this.fx.shake(7); this.fx.sound.crack(this.lost)
    }
  }
  /** It survived: the seams close and the light sinks back. */
  hold() { this.state = 'held'; this.t = 0; this.fx.sound.hold(); this.fx.shake(9) }
  fall(onBreak: () => void, onCrown: () => void) {
    this.state = 'breath'; this.t = 0; this.damage = 1; this.onBreak = onBreak; this.onCrown = onCrown
    this.plate.visible = false; this.fx.sound.charge(BREATH)
  }

  private spot(b: Block) { return at([b.at[0] + b.off[0], b.at[1] + b.off[1], b.at[2] + b.off[2]]) }
  private throwOff(b: Block, out: number, up: number) {
    const m = this.fx.calm ? 0.6 : 1
    b.free = true; b.vel = [b.sx * out * m * (0.7 + Math.random() * 0.6), b.sy * out * m * (0.7 + Math.random() * 0.6), up * m]
    b.spin = this.fx.calm ? 0 : (b.sx - b.sy || (b.k % 2 ? 1 : -1)) * (1.2 + Math.random() * 2.4)
  }
  private shatter() {
    this.state = 'broken'; this.t = 0
    for (const b of this.blocks) if (!b.free) this.throwOff(b, b.tier ? 2.2 + b.tier * 0.35 : 1.8, b.tier ? 3.5 + b.tier * 1.1 : 3)
    this.onBreak()
  }

  update(dt: number) {
    const { calm } = this.fx
    this.time += dt; this.t += dt
    const breath = this.state === 'breath' ? Math.min(1, this.t / BREATH) : 0, broken = this.state === 'broken', T = this.time
    if (breath >= 1) { this.shatter(); this.update(0); return }
    const want = broken ? 0 : this.state === 'held' ? 0.12 : this.state === 'breath' ? 1 : this.damage * 0.8
    this.heat += (want - this.heat) * (1 - Math.exp(-(broken ? 9 : 7) * dt))
    // The seams breathe while it waits, open with damage, clench for an instant, then swell.
    const gap = this.state === 'held' ? 0 : 0.06 + 0.016 * Math.sin(T * 1.7) + this.heat * 0.13 + (breath ? -0.16 * Math.sin(Math.min(1, breath * 2.2) * Math.PI) + breath ** 3 * 0.5 : 0)
    this.open += (gap - this.open) * (1 - Math.exp(-(this.state === 'held' ? 22 : 16) * dt))
    this.punch = Math.max(0, this.punch - dt * 5)

    const jit = calm ? 0 : this.state === 'whole' ? this.damage * 1.5 : breath * 3.2
    const warm = blend(0xffffff, 0xffc9b0, this.heat)
    for (const b of this.blocks) {
      if (b.gone) continue
      if (b.free) this.tumble(b, dt)
      else {
        const o = this.open * (b.tier ? 1 : 0.25), lift = b.tier ? (b.tier - 1) * o * 0.75 + Math.sin(T * 1.3 + b.tier * 0.9) * 0.022 * (this.state === 'held' ? 0 : 1) : 0
        b.off = [b.sx * o, b.sy * o, lift + (b.tier ? breath ** 3 * 0.12 * b.tier : 0)]
      }
      const [x, y] = this.spot(b)
      b.s.position.set(x + (b.free ? 0 : (Math.random() - 0.5) * jit), y + (b.free ? 0 : (Math.random() - 0.5) * jit))
      b.body.tint = b.tier ? warm : 0xffffff
      if (b.sign) {
        const i = SIGNED.indexOf(b.name), lit = broken || b.free ? 1 : clamp01(this.damage * (SIGNED.length + 1) - i) * (this.state === 'held' ? Math.max(0.15, 1 - this.t * 2) : 1)
        const idle = 0.34 + 0.14 * Math.sin(T * 1.6 - i * 0.9)
        b.sign.tint = blend(0xb9acff, 0xffe27a, lit); b.sign.alpha = idle + (1 - idle) * lit
      }
    }

    const beat = 0.5 + 0.5 * Math.sin(T * 2.1), glow = this.heat
    this.core.visible = !broken; this.core.tint = blend(0xc9a4c8, 0xffffff, clamp01(0.55 + glow * 1.6 + beat * 0.3 - (this.state === 'held' ? 0.5 : 0)))
    this.shadow.alpha = broken ? Math.max(0, 0.55 - this.t) : 0.55
    this.pool.alpha = (0.22 + 0.1 * beat + glow * 0.55) * (broken ? Math.max(0, 1 - this.t * 1.4) : 1)
    this.halo.position.set(0, -165); this.halo.setSize(300 + glow * 230 + breath * 110, 460 + glow * 200 + breath * 110); this.halo.alpha = broken ? Math.max(0, 0.9 - this.t * 1.3) : glow * 0.75 + breath * 0.2
    const rays = broken ? Math.max(0, 1 - this.t / 0.9) : clamp01((glow - 0.12) * 0.8) * 0.75 + breath * 0.25
    this.rays.forEach((r, i) => {
      r.visible = rays > 0.01; r.rotation = i * GOLDEN + (calm ? 0 : T * (i % 2 ? 0.22 : -0.16)); r.alpha = rays * (0.62 + 0.38 * Math.sin(T * 3 + i * 2))
      r.scale.set(0.8 + glow * 0.5 + (broken ? this.t * 1.5 : 0), 0.55 + glow * 0.45 + breath * 0.2 + (broken ? this.t * 1.3 : 0))
    })
    this.ring.visible = broken && this.t < 0.9; if (this.ring.visible) { const q = this.t / 0.9, w = 120 + 900 * (1 - (1 - q) ** 3); this.ring.setSize(w, w / 2); this.ring.alpha = (1 - q) ** 1.5 }
    this.flash.visible = broken && !calm && this.t < 0.45; if (this.flash.visible) { this.flash.setSize(560 + this.t * 900); this.flash.alpha = (1 - this.t / 0.45) ** 1.6 * 0.95 }
    this.plate.scale.set(1 + this.punch * 0.22)
    this.orbit(broken, breath)
    this.drawCrown(dt, broken, breath)
  }
  private tumble(b: Block, dt: number) {
    b.vel[2] -= 13 * dt; for (let q = 0; q < 3; q++) b.off[q] += b.vel[q] * dt
    b.s.rotation += b.spin * dt
    const z = b.at[2] + b.off[2], near = b.at[0] + b.off[0] + b.at[1] + b.off[1]
    b.s.scale.set(Math.max(0.5, 1 + near * 0.05))
    if (z > b.half * 0.7 || b.vel[2] > 0) return
    // It lands: big blocks break on the ground.
    b.gone = true; b.s.visible = false
    const [x, y] = at([b.at[0] + b.off[0], b.at[1] + b.off[1], 0])
    this.fx.burst(x, -y, 14, this.state === 'broken' ? 8 : 11, 0.75); this.fx.shake(this.state === 'broken' ? 3 : 6); this.fx.sound.thud()
  }
  /** Splinters that circle it. They wheel faster as it weakens, and are drawn in just before it breaks. */
  private orbit(broken: boolean, breath: number) {
    for (const { s, k } of this.moons) {
      if (broken) { s.visible = false; continue }
      const a = k * 2.4 + this.turn, r = (122 + (k % 3) * 20) * (1 - breath ** 2 * 0.8), y = -70 - ((k * 61) % 210), f = Math.sin(a)
      const home = f > 0 ? this.front : this.behind; if (s.parent !== home) home.addChild(s)
      s.position.set(Math.cos(a) * r, y + f * r * 0.42 + Math.sin(this.time * 1.4 + k) * 5); s.rotation = this.turn * 0.8 + k; s.scale.set((0.55 + (k % 4) * 0.13) * (1 + f * 0.15))
    }
  }
  private drawCrown(dt: number, broken: boolean, breath: number) {
    const slow = this.fx.calm ? 0.35 : 1
    this.turn += dt * slow * (0.55 + this.heat * 3 + breath * 5)
    const g = this.crown.clear()
    if (this.burstDone) { this.crownGlow.alpha = Math.max(0, this.crownGlow.alpha - dt * 2.5); return }
    const q = broken ? Math.min(1, this.t / RISE) : 0, rise = 1 - (1 - q) ** 3
    if (q >= 1) { this.burstDone = true; this.fx.sound.shine(); this.onCrown(); this.crownGlow.setSize(520); this.crownGlow.alpha = this.fx.calm ? 0.4 : 1; return }
    const spin = (broken ? this.crownTurn += dt * slow * (4 + q * 12) : (this.crownTurn = this.turn * 1.4)) % (Math.PI / 2)
    const z = 5.95 + this.open * 3.4 + Math.sin(this.time * 1.5) * 0.06 + breath * 0.25 + rise * 1.1 - (this.state === 'held' ? 0.12 : 0), r = 0.58 * (1 + q * 0.35 + this.punch * 0.12)
    const c = Math.cos(spin), s = Math.sin(spin), o = solid('octa', r, PAL.gate, 0, { tall: 1.35 })
    const turned: Solid = { ...o, F: o.F.map(f => ({ n: rot(f.n, c, s), p: f.p.map(p => rot(p, c, s)) })) }
    const y0 = -z * UP, hot = clamp01(this.heat * 0.45 + breath * 0.5 + q)
    this.crownGlow.position.set(0, y0); this.crownGlow.setSize(150 + this.heat * 130 + breath * 80 + q * 160); this.crownGlow.alpha = 0.3 + this.heat * 0.5 + q * 0.2
    for (const { pts, fill } of bake([turned])) {
      // Glassy faces: the colour runs from bright at the tip to deep at the waist.
      const P = pts.map(p => [p[0] * S, p[1] * S + y0]), tip = P.reduce((a, b) => (Math.abs(b[1] - y0) > Math.abs(a[1] - y0) ? b : a)), up = tip[1] < y0
      for (let i = 0; i < 18; i++) {
        const k = 1 - i / 18, col = blend(blend(num(fill), up ? 0xf0316f : 0xb02a86, 0.5 * (1 - i / 17)), 0xffe0a0, (i / 17) * (up ? 0.5 : 0.2))
        g.poly(P.flatMap(p => [tip[0] + (p[0] - tip[0]) * k, tip[1] + (p[1] - tip[1]) * k])).fill(blend(col, 0xfffbe0, hot * 0.8))
      }
    }
  }
  private crownTurn = 0
}
/** The blocks that carry a sign, in the order the signs light up. */
const SIGNED = ['mono-0-11', 'mono-01-1', 'mono-1-11', 'mono-11-1', 'mono-2-11', 'mono-21-1', 'mono-3-11', 'mono-31-1']
const rot = ([x, y, z]: number[], c: number, s: number) => [x * c - y * s, x * s + y * c, z]
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const num = (h: string) => parseInt(h.slice(1), 16)
const blend = (a: number, b: number, t: number) => [16, 8, 0].reduce((o, q) => { const x = (a >> q) & 255, y = (b >> q) & 255; return o | (Math.round(x + (y - x) * t) << q) }, 0)
