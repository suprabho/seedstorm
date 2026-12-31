import { ArrowLeft, Buildings, Lamp, LockSimple, Mountains, Path, Plant, Sparkle } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { Region } from './engine'
import { glassSprite, pool, sea } from './kit/iso-glass.js'
import { PAL, cone, flower, monolith, tile, tree, type Thing } from './kit/iso-kit.js'
import { STONES } from './kit/iso-stones.js'
import { MAP, OPENED_BY, REGIONS, REGION_SPOTS, SPOTS, TILE, ground, isOpen, type Spot } from './map'
import { DPR, building, drawBuilding, made, washed } from './Plot'
import { PLOTS, aimOf, nextMove, status } from './path'
import { freeLand, isBuilt, isRising, levelOf, type PlotId, type Save } from './save'
import { StepsMenu } from './Steps'
import { Detail, REGION_NAMES, isDim, nameOf, partOf } from './TownScreen'
import { BUILDINGS, WONDERS } from './town'
import { Big, Plain, Sheet, fmt } from './ui'

const SHORT: Partial<Record<PlotId, string>> = { library: 'Library', garden: 'Garden', clockTower: 'Clock', signalHouse: 'Signals' } // the full names don't fit beside a lock
const BARE = '#D9D5E3'
const LAND: Record<Region, { ground: string; rocks: (keyof typeof STONES)[]; about: string }> = {
  coast: { ground: '#FFE3A6', rocks: ['marble', 'basalt'], about: 'The first road, along the sea.' },
  stepwell: { ground: '#F2A07A', rocks: ['sandstone', 'pyrite'], about: 'The sandstone road at dusk.' },
  night: { ground: '#8E88D8', rocks: ['obsidian', 'geode'], about: 'The night road, under the stars.' },
}
// Bridges and roads: from, to, and the place that has to be finished before the way has colour.
const WAYS: [Spot, Spot, (s: Save) => boolean][] = [
  [{ x: 195, y: 226 }, { x: 195, y: 118 }, () => true],
  [{ x: 62, y: 226 }, { x: 64, y: 136 }, s => isOpen(s, 'stepwell')],
  [{ x: 328, y: 226 }, { x: 326, y: 136 }, s => isOpen(s, 'night')],
  [{ x: 128, y: 302 }, { x: 84, y: 272 }, s => isBuilt(s, 'stepwell')],
  [{ x: 262, y: 302 }, { x: 306, y: 272 }, s => isBuilt(s, 'planetarium')],
  [{ x: 132, y: 396 }, { x: 88, y: 410 }, s => isBuilt(s, 'library')],
  [{ x: 258, y: 396 }, { x: 302, y: 410 }, s => isBuilt(s, 'garden')],
  [{ x: 195, y: 500 }, { x: 195, y: 570 }, s => BUILDINGS.slice(6).some(b => isBuilt(s, b.id))],
]

function paintMap(k: CanvasRenderingContext2D, save: Save, dpr: number) {
  const put = (key: string, f: () => Thing, U: number, x: number, y: number, pale = false) => {
    const g = glassSprite(made(key, f), { U, dpr }); k.drawImage(pale ? washed(g.canvas) : g.canvas, x + g.x, y + g.y, g.w, g.h)
  }
  const slab = (c: string, x: number, y: number, U = TILE, h = 0.7) => put(`map-${c}-${h}`, () => tile(c, h), U, x, y)
  const land = ground(), lit = (of: PlotId | Region) => of === 'coast' || (of === 'night' ? isOpen(save, 'night') : isBuilt(save, of as PlotId))
  // "stepwell" names both a Wonder and the region it opens. They open together, and only the ground's place on the map tells them apart.
  const region = (t: Spot & { of: string }): Region | null => (t.y < 170 ? (t.of as Region) : null)
  for (const s of [...Object.values(SPOTS), ...Object.values(REGION_SPOTS)]) pool(k, s.x, s.y + 14, 50, PAL.shadow, 0.35)
  for (const [a, b, open] of WAYS) {
    const n = Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 13)
    k.globalAlpha = open(save) ? 1 : 0.45
    for (let i = 0; i <= n; i++) { const t = a.y < b.y ? i / n : 1 - i / n; slab(open(save) ? PAL.sand : BARE, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 8, 0.35) }
    k.globalAlpha = 1
  }
  for (const t of land) { const r = region(t); slab(!lit(t.of) ? BARE : r ? LAND[r].ground : PAL.leafB, t.x, t.y) }

  const draws: [number, () => void][] = []
  for (const { id } of PLOTS) {
    const { x, y } = SPOTS[id], part = partOf(save, id), done = part >= 1, level = Math.max(1, levelOf(save, id))
    draws.push([y, () => {
      pool(k, x, y + 1, 25, PAL.shadow, 0.3)
      if (!isDim(save, id)) return drawBuilding(k, id, part, 12.5, dpr, x, y, level)
      const g = glassSprite(building(id, level), { U: 12.5, dpr }); k.drawImage(washed(g.canvas, 'rgba(43,38,74,.55)'), x + g.x, y + g.y, g.w, g.h)
    }])
    if (done) {
      draws.push([y - 6, () => put('map-tree', () => tree(0.34), 13, x - 36, y - 6)], [y + 4, () => put('map-cone', () => cone(1.2), 12, x + 37, y + 2)])
      draws.push([y + 10, () => put('map-flower', () => flower(), 12, x - 27, y + 10)])
    }
  }
  for (const r of REGIONS) {
    const { x, y } = REGION_SPOTS[r], pale = !isOpen(save, r), [a, b] = LAND[r].rocks
    draws.push([y, () => { pool(k, x, y - 6, 20, PAL.shadow, 0.35); put('map-monolith', monolith, 9.5, x, y - 4, pale) }])
    draws.push([y + 5, () => put(`map-${a}`, () => STONES[a](), 8, x - 30, y + 3, pale)], [y + 6, () => put(`map-${b}`, () => STONES[b](), 8, x + 30, y + 4, pale)])
  }
  draws.sort((p, q) => p[0] - q[0]).forEach(d => d[1]())
}

type Props = { save: Save; ready: boolean; close: () => void; run: (r: Region) => void; practise: (id: string, at?: Region) => void; study: (id: PlotId) => void; raise: (id: PlotId) => void }
/** Everything in one place: the town, the Wonders, the regions, and what is still locked. */
export function WorldMap({ save, ready, close, run, practise, study, raise }: Props) {
  const back = useRef<HTMLCanvasElement>(null), world = useRef<HTMLCanvasElement>(null), frame = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [open, setOpen] = useState<PlotId | null>(null), [road, setRoad] = useState<Region | null>(null)
  useEffect(() => { const c = back.current!; c.width = 215; c.height = 450; sea(c.getContext('2d')!, 215, 450) }, [])
  useEffect(() => {
    const el = frame.current!, fit = () => setScale(Math.min(el.clientWidth / MAP.w, el.clientHeight / MAP.h))
    fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect()
  }, [])
  useEffect(() => {
    const c = world.current!, k = c.getContext('2d')!
    c.width = MAP.w * DPR; c.height = MAP.h * DPR; k.setTransform(DPR, 0, 0, DPR, 0, 0); paintMap(k, save, DPR)
  }, [save])
  const aim = aimOf(save), move = nextMove(save), free = freeLand(save), count = (ps: { id: PlotId }[]) => ps.filter(p => isBuilt(save, p.id)).length
  const label = 'pointer-events-none flex items-center gap-1 rounded-full px-2 text-[15px] leading-[21px] font-semibold whitespace-nowrap'
  return (
    <div className="absolute inset-0 z-10 flex flex-col overflow-hidden">
      <canvas ref={back} aria-hidden className="absolute inset-0 size-full" />
      <header className="relative flex items-center gap-3 p-3 pt-[max(.75rem,var(--sat))]">
        <button onClick={close} className="flex h-11 cursor-pointer items-center gap-2 rounded-full pill px-4 text-xl font-bold"><ArrowLeft weight="bold" /> Town</button>
        <span className="flex-1" />
        <p className="flex h-11 items-center gap-2 rounded-full pill px-4 text-xl font-bold"><Plant weight="fill" className="text-seed" /> {fmt(free)} land</p>
      </header>
      <div ref={frame} className="relative min-h-0 flex-1">
        <div className="absolute top-1/2 left-1/2" style={{ width: MAP.w, height: MAP.h, transform: `translate(-50%, -50%) scale(${scale})` }}>
          <canvas ref={world} aria-hidden className="absolute inset-0 size-full" />
          {REGIONS.map(r => {
            const { x, y } = REGION_SPOTS[r], on = isOpen(save, r)
            return (
              <button key={r} onClick={() => setRoad(r)} aria-label={`${REGION_NAMES[r]} region${on ? '' : ', locked'}`} className="absolute flex cursor-pointer flex-col items-center justify-end rounded-2xl" style={{ left: x - 56, top: y - 72, width: 112, height: 120 }}>
                <span className={`${label} bg-ink/60`}>{on ? <Path weight="bold" /> : <LockSimple weight="fill" />}{REGION_NAMES[r]}</span>
              </button>
            )
          })}
          {PLOTS.map(({ id }) => {
            const { x, y } = SPOTS[id], built = isBuilt(save, id), begun = save.claimed.includes(id), can = !built && (begun || (aim?.id === id && aim.ready)), dim = isDim(save, id)
            const state = built ? `level ${levelOf(save, id)}${isRising(save, id) ? ', being raised' : dim ? ', needs relighting' : ''}` : begun ? 'being built' : can ? 'ready to build' : 'locked'
            return (
              <button key={id} onClick={() => setOpen(id)} aria-label={`${nameOf(id)}, ${state}`} className="absolute flex cursor-pointer flex-col items-center justify-end rounded-2xl" style={{ left: x - 44, top: y - 46, width: 88, height: 81 }}>
                <span className={`${label} ${can ? 'gold text-ink' : 'bg-ink/60'}`}>
                  {dim ? <Lamp weight="fill" /> : !built && !can ? <LockSimple weight="fill" /> : null}{SHORT[id] ?? nameOf(id)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <footer className="relative glass rounded-t-3xl px-5 pt-3 pb-[max(1rem,calc(var(--sab)+.5rem))]">
        <dl className="grid grid-cols-4 text-center">
          {([[Buildings, 'Buildings', `${count(BUILDINGS)}/${BUILDINGS.length}`], [Sparkle, 'Wonders', `${count(WONDERS)}/${WONDERS.length}`], [Path, 'Regions', `${REGIONS.filter(r => isOpen(save, r)).length}/${REGIONS.length}`], [Mountains, 'Monoliths', fmt(save.wins)]] as const).map(([Icon, name, n]) => (
            <div key={name} className="flex flex-col-reverse items-center"><dt className="text-base leading-tight text-[#d6d2f4]">{name}</dt><dd className="flex items-center gap-1.5 text-xl leading-tight font-bold tabular-nums"><Icon weight="fill" className="text-seed" />{n}</dd></div>
          ))}
        </dl>
        {!aim ? <p className="mt-2 flex min-h-12 items-center justify-center text-lg font-semibold">Everything is built.</p>
          : move.kind === 'practise' ? <Plain className="bg-white/12" disabled={!ready} onClick={() => practise(move.step.id)}>Practise: {move.step.name}</Plain>
          : <Plain className="bg-white/12" onClick={() => setOpen(aim.id)}>{aim.begun ? `Keep building the ${aim.name}` : aim.ready ? `Build the ${aim.name}` : status(save, fmt)}</Plain>}
      </footer>
      {open && <Detail id={open} save={save} close={() => setOpen(null)} study={() => { const id = open; setOpen(null); study(id) }} raise={() => { const id = open; setOpen(null); raise(id) }} />}
      {road && <RegionSheet region={road} save={save} ready={ready} close={() => setRoad(null)} run={() => run(road)} practise={id => practise(id, road)} build={id => { setRoad(null); setOpen(id) }} see={id => { setRoad(null); setOpen(id) }} />}
    </div>
  )
}

function RegionSheet({ region, save, ready, close, run, practise, build, see }: { region: Region; save: Save; ready: boolean; close: () => void; run: () => void; practise: (id: string) => void; build: (id: PlotId) => void; see: (id: PlotId) => void }) {
  const by = OPENED_BY[region]
  return (
    <Sheet title={REGION_NAMES[region]} close={close}>
      <p className="mt-2 text-xl text-[#d6d2f4]">{LAND[region].about}</p>
      {isOpen(save, region)
        ? <StepsMenu save={save} practise={practise} full={run} build={build} ready={ready} skip />
        : <><p className="mt-3 text-lg leading-snug">Finish the {nameOf(by!)} to open this region.</p><Big onClick={() => see(by!)}><Sparkle weight="fill" /> See the {nameOf(by!)}</Big></>}
    </Sheet>
  )
}
