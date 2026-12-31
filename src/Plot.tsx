import { useEffect, useRef } from 'react'
import { glassSprite, pool } from './kit/iso-glass.js'
import { PAL, cone, flower, tile, tree, type Thing } from './kit/iso-kit.js'
import type { PlotId } from './save'
import { shapeOf } from './town'

export const DPR = Math.min(3, Math.max(2, globalThis.devicePixelRatio || 1))
export const PLOT = { w: 236, h: 226, x: 104, y: 158 } // canvas size, and where the middle of the plot sits in it
const things = new Map<string, Thing>()
export const made = (k: string, f: () => Thing) => things.get(k) ?? things.set(k, f()).get(k)!
const slab = (c: string) => made(c, () => [...tile(c, 0.16)])
const DECOR: [number, number, () => Thing][] = [
  [-72, 0, () => tree(0.34)], [-46, 17, () => flower()], [70, 3, () => cone(1.3)], [44, 20, () => flower(PAL.gate, 0.4)], [14, 34, () => flower(PAL.white, 0.5)], [-18, 34, () => cone(0.9, PAL.leafB)],
]
export const building = (id: PlotId, level = 1) => made(`${id}${level}`, () => shapeOf(id, level))
/** The same shape under a wash: pale for what is not finished yet, dark for lamps that have gone out. */
export const washed = (from: HTMLCanvasElement, wash = 'rgba(222,218,236,.8)') => {
  const c = document.createElement('canvas'); c.width = from.width; c.height = from.height
  const p = c.getContext('2d')!; p.drawImage(from, 0, 0); p.globalCompositeOperation = 'source-atop'; p.fillStyle = wash; p.fillRect(0, 0, c.width, c.height)
  return c
}
/** A building that fills with colour from the ground up as `part` goes from 0 to 1. */
export const drawBuilding = (k: CanvasRenderingContext2D, id: PlotId, part: number, U: number, dpr: number, x = 0, y = 0, level = 1) => {
  const g = glassSprite(building(id, level), { U, dpr })
  if (part < 1) { k.globalAlpha = 0.86; k.drawImage(washed(g.canvas), x + g.x, y + g.y, g.w, g.h); k.globalAlpha = 1 }
  if (part > 0) {
    const top = part >= 1 ? 0 : 1 - part, H = g.canvas.height
    k.drawImage(g.canvas, 0, H * top, g.canvas.width, H * (1 - top), x + g.x, y + g.y + g.h * top, g.w, g.h * (1 - top))
  }
}
/** One plot of the town. `part` is how much of the building has colour: 0 is a pale plan, 1 is finished. */
export function Plot({ id, part, level = 1, dim = false, className = '' }: { id: PlotId; part: number; level?: number; dim?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, k = c.getContext('2d')!
    c.width = PLOT.w * DPR; c.height = PLOT.h * DPR
    k.setTransform(DPR, 0, 0, DPR, PLOT.x * DPR, PLOT.y * DPR)
    const draw = (t: Thing, U: number, x = 0, y = 0) => { const g = glassSprite(t, { U, dpr: DPR }); k.drawImage(g.canvas, x + g.x, y + g.y, g.w, g.h); return g }
    const done = part >= 1
    pool(k, 0, 14, 74, PAL.shadow, 0.4)
    draw(slab(done ? PAL.leafB : '#E3E0EE'), 92, 0, 4)
    if (done) DECOR.slice(0, 1).forEach(([x, y, f], i) => draw(made(`d${i}`, f), 24, x, y))
    pool(k, 0, 2, 44, PAL.shadow, 0.3)
    drawBuilding(k, id, part, 25, DPR, 0, 0, level)
    if (done) DECOR.slice(1).forEach(([x, y, f], i) => draw(made(`d${i + 1}`, f), 24, x, y))
  }, [id, part, level])
  return <canvas ref={ref} aria-hidden style={{ width: PLOT.w, height: PLOT.h, filter: dim ? 'saturate(.35) brightness(.72)' : undefined }} className={className} />
}
