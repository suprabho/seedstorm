import { useEffect, useRef } from 'react'
import { glassSprite, pool } from './kit/iso-glass.js'
import { PAL, cone, flower, tile, tree, type Thing } from './kit/iso-kit.js'
import type { PlotId } from './save'
import { shapeOf } from './town'

const DPR = Math.min(3, Math.max(2, globalThis.devicePixelRatio || 1))
export const PLOT = { w: 236, h: 226, x: 104, y: 158 } // canvas size, and where the middle of the plot sits in it
const things = new Map<string, Thing>(), made = (k: string, f: () => Thing) => things.get(k) ?? things.set(k, f()).get(k)!
const slab = (c: string) => made(c, () => [...tile(c, 0.16)])
const DECOR: [number, number, () => Thing][] = [
  [-72, 0, () => tree(0.34)], [-46, 17, () => flower()], [70, 3, () => cone(1.3)], [44, 20, () => flower(PAL.gate, 0.4)], [14, 34, () => flower(PAL.white, 0.5)], [-18, 34, () => cone(0.9, PAL.leafB)],
]
/** One plot of the town. `part` is how much of the building has colour: 0 is a pale plan, 1 is finished. */
export function Plot({ id, part, dim = false, className = '' }: { id: PlotId; part: number; dim?: boolean; className?: string }) {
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
    const g = glassSprite(made(id, () => shapeOf(id)), { U: 25, dpr: DPR })
    if (!done) {
      const pale = document.createElement('canvas'); pale.width = g.canvas.width; pale.height = g.canvas.height
      const p = pale.getContext('2d')!; p.drawImage(g.canvas, 0, 0); p.globalCompositeOperation = 'source-atop'; p.fillStyle = 'rgba(222,218,236,.8)'; p.fillRect(0, 0, pale.width, pale.height)
      k.globalAlpha = 0.86; k.drawImage(pale, g.x, g.y, g.w, g.h); k.globalAlpha = 1
    }
    if (part > 0) {
      const top = done ? 0 : 1 - part, H = g.canvas.height
      k.drawImage(g.canvas, 0, H * top, g.canvas.width, H * (1 - top), g.x, g.y + g.h * top, g.w, g.h * (1 - top))
    }
    if (done) DECOR.slice(1).forEach(([x, y, f], i) => draw(made(`d${i + 1}`, f), 24, x, y))
  }, [id, part])
  return <canvas ref={ref} aria-hidden style={{ width: PLOT.w, height: PLOT.h, filter: dim ? 'saturate(.35) brightness(.72)' : undefined }} className={className} />
}
