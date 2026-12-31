import { ArrowLeft, Buildings, CornersOut, Lamp, LockSimple, MapPin, Minus, Path, Plant, Plus, Sparkle } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { Region } from './engine'
import { sea } from './kit/iso-glass.js'
import { DPR, drawBuilding } from './Plot'
import { PLOTS, aimOf, nextMove, status } from './path'
import { freeLand, isBuilt, isRising, levelOf, type PlotId, type Save } from './save'
import { sfx } from './sound'
import { StepsMenu } from './Steps'
import { Detail, REGION_NAMES, isDim, nameOf, partOf } from './TownScreen'
import { LOT, at, extent, joining, paint, settleIn } from './village'
import { Big, Plain, Round, Sheet, fmt } from './ui'
import { OPENED_BY, REGIONS, biomeOf, cellOf, edge, isOpen, lotsOf, nextLand, settle, spare, uncover, villages, waiting, whoIsAt, type Biome, type Cell } from './world'

const SHORT: Partial<Record<PlotId, string>> = { library: 'Library', garden: 'Garden', weatherTower: 'Weather', clockTower: 'Clock', signalHouse: 'Signals' } // the full names don't fit under a small picture
const ABOUT: Record<Region, string> = { coast: 'The first road, along the sea.', stepwell: 'The sandstone road at dusk.', night: 'The night road, under the stars.' }
const LAND_NAMES: Record<Biome, string> = { meadow: 'Meadow', beach: 'Beach', blossom: 'Blossom', snow: 'Snow', dusk: 'Dusk rock', night: 'Night crystal' }
const NEAR = 0.3, FAR = 2.2, clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const the = (id: PlotId) => `the ${nameOf(id)}`, The = (id: PlotId) => `The ${nameOf(id)}`

type Props = { save: Save; update: (f: (s: Save) => Save) => void; hold?: PlotId; region: Region; ready: boolean; close: () => void; run: (r: Region) => void; practise: (id: string, at?: Region) => void; study: (id: PlotId) => void; raise: (id: PlotId) => void }
/** The world: lands to uncover, a place to choose for every building, and villages that come to life. `hold` opens it with a building in hand. */
export function WorldMap({ save, update, hold, region, ready, close, run, practise, study, raise }: Props) {
  const back = useRef<HTMLCanvasElement>(null), world = useRef<HTMLCanvasElement>(null), root = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null)
  const [holding, setHolding] = useState<PlotId | null>(hold ?? null)
  const [open, setOpen] = useState<PlotId | null>(null), [roads, setRoads] = useState(false), [near, setNear] = useState(true)
  const [note, setNote] = useState<{ text: string } | null>(null)
  const view = useRef({ x: 0, y: 0, zoom: 1, w: 0, h: 0 }), goal = useRef<{ x: number; y: number; zoom: number } | null>(null), born = useRef(new Map<string, number>()), clock = useRef(0), dragged = useRef(false)
  const scene = useRef(settleIn(save)), held = useRef(holding), wake = useRef(() => {})
  held.current = holding
  useEffect(() => { scene.current = settleIn(save, scene.current); wake.current() }, [save])
  useEffect(() => { wake.current() }, [holding])
  useEffect(() => { const c = back.current!; c.width = 215; c.height = 450; sea(c.getContext('2d')!, 215, 450) }, [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4500); return () => clearTimeout(t) }, [note])

  /** Moves the names and buttons along with the picture. */
  const follow = () => {
    const v = view.current, e = extent(scene.current.save.lands), l = layer.current!
    // Some of the world always stays on screen.
    v.x = clamp(v.x, 90 - e.x1 * v.zoom, v.w - 90 - e.x0 * v.zoom); v.y = clamp(v.y, 160 - e.y1 * v.zoom, v.h - 330 - e.y0 * v.zoom)
    l.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`; l.style.setProperty('--k', String(1 / v.zoom)); setNear(v.zoom > 0.6); wake.current()
  }
  /** Shows every land at once, gliding there if asked to. */
  const fit = (glide = false) => {
    const v = view.current, s = scene.current.save, e = extent(s.lands, spare(s) ? edge(s.lands) : []), top = 76, h = v.h - top - (root.current!.querySelector('footer')?.offsetHeight ?? 0) - 12
    const zoom = clamp(Math.min(v.w / (e.x1 - e.x0), h / (e.y1 - e.y0)), NEAR, 1.25), to = { zoom, x: v.w / 2 - ((e.x0 + e.x1) / 2) * zoom, y: top + h / 2 - ((e.y0 + e.y1) / 2) * zoom }
    goal.current = null
    if (glide && !matchMedia('(prefers-reduced-motion: reduce)').matches) goal.current = to; else { Object.assign(v, to); follow() }
  }
  const zoomBy = (f: number, x = view.current.w / 2, y = view.current.h * 0.4) => {
    const v = view.current, z = clamp(v.zoom * f, NEAR, FAR), r = z / v.zoom
    goal.current = null; v.x = x - (x - v.x) * r; v.y = y - (y - v.y) * r; v.zoom = z; follow()
  }
  const many = useRef(save.lands.length)
  useEffect(() => { if (save.lands.length !== many.current) { many.current = save.lands.length; fit(true) } }, [save.lands.length])
  useEffect(() => {
    const el = root.current!, c = world.current!, k = c.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0, last = 0, first = true
    const draw = (dt: number) => { k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); paint(k, scene.current, view.current, clock.current, dt, still.matches ? new Map() : born.current, held.current, id => isDim(scene.current.save, id)) }
    const loop = (now: number) => {
      raf = still.matches ? 0 : requestAnimationFrame(loop)
      // Thirty frames a second is plenty for a stroll, and is kinder to the battery.
      if (!still.matches && now - last < 30) return
      const dt = Math.min(0.1, (now - last) / 1000); last = now
      if (!still.matches) clock.current += dt
      const to = goal.current, v = view.current
      if (to) { const f = 1 - Math.exp(-dt * 6); v.x += (to.x - v.x) * f; v.y += (to.y - v.y) * f; v.zoom += (to.zoom - v.zoom) * f; if (Math.abs(to.zoom - v.zoom) < 0.001 && Math.hypot(to.x - v.x, to.y - v.y) < 0.5) goal.current = null; follow() }
      draw(still.matches ? 0 : dt)
    }
    // With motion turned down the picture is only drawn again when something changes.
    wake.current = () => { if (still.matches && !raf) raf = requestAnimationFrame(loop) }
    const size = () => { const v = view.current, dx = el.clientWidth - v.w; v.w = el.clientWidth; v.h = el.clientHeight; c.width = v.w * DPR; c.height = v.h * DPR; if (first) { first = false; fit() } else { v.x += dx / 2; follow() } }
    size(); const o = new ResizeObserver(size); o.observe(el); raf ||= requestAnimationFrame(loop)

    // One finger moves the map, two zoom it. A tap that turns into a drag doesn't press what is under it.
    const on = new Map<number, { x: number; y: number }>(), from = { x: 0, y: 0 }
    const spot = (e: { clientX: number; clientY: number }) => { const b = el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest('[data-world]')) return; if (!on.size) { dragged.current = false; Object.assign(from, spot(e)) } on.set(e.pointerId, spot(e)) }
    const move = (e: PointerEvent) => {
      const was = on.get(e.pointerId); if (!was) return
      const now = spot(e), other = [...on].find(([id]) => id !== e.pointerId)?.[1]
      if (!dragged.current && !other && Math.hypot(now.x - from.x, now.y - from.y) < 8) return
      dragged.current = true; goal.current = null; on.set(e.pointerId, now); view.current.x += (now.x - was.x) / on.size; view.current.y += (now.y - was.y) / on.size
      if (other) zoomBy(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (now.x + other.x) / 2, (now.y + other.y) / 2); else follow()
    }
    const up = (e: PointerEvent) => { on.delete(e.pointerId) }
    const wheel = (e: WheelEvent) => { if (!(e.target as Element).closest('[data-world]')) return; e.preventDefault(); const p = spot(e); zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), p.x, p.y) }
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { cancelAnimationFrame(raf); o.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.removeEventListener('pointerdown', down); el.removeEventListener('wheel', wheel) }
  }, [])
  const tap = (f: () => void) => () => { if (!dragged.current) f() }

  const more = spare(save), next = nextLand(save), queue = waiting(save), aim = aimOf(save), move = nextMove(save)
  const grow = (land: string) => {
    if (!more) { setNote({ text: next ? `Clear ${fmt(next.short)} more land to uncover this.` : 'The whole map is uncovered.' }); return }
    born.current.set(land, clock.current); sfx.gate(true); update(s => uncover(s, land)); setNote({ text: `${LAND_NAMES[biomeOf(land)]} land joins your world, with room for four buildings.` })
  }
  const place = (id: PlotId, c: Cell) => {
    const other = whoIsAt(save.at, c), was = villages(save.at).flat(), after = settle(save, id, c), group = villages(after.at).find(g => g.includes(id))
    born.current.set(id, clock.current); if (other) born.current.set(other, clock.current)
    update(s => settle(s, id, c)); setHolding(null); if (group) sfx.finale(); else sfx.gate(true)
    const [mate] = group?.filter(g => g !== id && Math.abs(after.at[g]!.x - c.x) + Math.abs(after.at[g]!.y - c.y) === 1) ?? []
    setNote({ text: !mate ? `Put a neighbour beside ${the(id)} to bring it to life.` : was.includes(id) ? `${The(id)} has moved in beside ${the(mate)}.` : `${The(id)} and ${the(mate)} are joined, and people move in.` })
  }
  const label = 'pointer-events-none flex items-center gap-1 rounded-full px-2 text-[15px] leading-[21px] font-semibold whitespace-nowrap'
  const lie = (p: { x: number; y: number }) => ({ left: p.x, top: p.y }) // where something lies in the world, at zoom 1
  const spots = holding ? save.lands.flatMap(lotsOf).filter(c => { const who = whoIsAt(save.at, c); return who !== holding && (!who || save.at[holding]) }) : []
  const tray = holding ? [] : [...queue, ...PLOTS.map(p => p.id).filter(id => !isBuilt(save, id))]
  return (
    <div ref={root} className="absolute inset-0 z-10 overflow-clip">
      <canvas ref={back} aria-hidden className="absolute inset-0 size-full" />
      <div data-world className="absolute inset-0 overflow-clip cursor-grab touch-none active:cursor-grabbing">
        <canvas ref={world} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
        <div ref={layer} className="absolute top-0 left-0 size-0">
          {!holding && edge(save.lands).map(l => {
            const c = cellOf(l), p = at(c.x * 2 + 0.5, c.y * 2 + 0.5)
            return (
              <button key={l} onClick={tap(() => grow(l))} aria-label={`Uncover ${LAND_NAMES[biomeOf(l)].toLowerCase()} land`} aria-disabled={!more} className="absolute grid -translate-1/2 cursor-pointer place-items-center [clip-path:polygon(50%_0,100%_50%,50%_100%,0_50%)]" style={{ ...lie(p), width: LOT * 4, height: LOT * 2 }}>
                {more > 0 && <span className="grid size-11 place-items-center rounded-full gold text-2xl text-ink" style={{ transform: 'scale(var(--k))' }}><Plus weight="bold" /></span>}
              </button>
            )
          })}
          {!holding && (Object.keys(save.at) as PlotId[]).map(id => {
            const c = save.at[id]!, dim = isDim(save, id)
            return (
              <button key={id} onClick={tap(() => setOpen(id))} aria-label={`${nameOf(id)}, level ${levelOf(save, id)}${isRising(save, id) ? ', being raised' : dim ? ', needs relighting' : ''}`} className="absolute cursor-pointer rounded-2xl" style={{ ...lie(at(c.x, c.y)), width: LOT * 1.2, height: 96, marginLeft: -LOT * 0.6, marginTop: -66 }}>
                {(near || dim) && <span className={`${label} absolute top-[84px] left-1/2 origin-top bg-ink/70`} style={{ transform: 'translateX(-50%) scale(min(1.4, var(--k)))' }}>{dim && <Lamp weight="fill" />}{nameOf(id)}</span>}
              </button>
            )
          })}
          {holding && spots.map(c => {
            const who = whoIsAt(save.at, c)
            return <button key={`${c.x},${c.y}`} onClick={tap(() => place(holding, c))} aria-label={who ? `Swap with ${the(who)}` : `Free spot at ${c.x}, ${c.y}${joining(save, holding, c) ? ', beside a neighbour' : ''}`} className="absolute -translate-1/2 cursor-pointer [clip-path:polygon(50%_0,100%_50%,50%_100%,0_50%)]" style={{ ...lie(at(c.x, c.y)), width: LOT * 2, height: LOT }} />
          })}
        </div>
      </div>
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-3 p-3 pt-[max(.75rem,var(--sat))]">
        <button onClick={close} className="pointer-events-auto flex h-11 cursor-pointer items-center gap-2 rounded-full pill px-4 text-xl font-bold"><ArrowLeft weight="bold" /> Town</button>
        <span className="flex-1" />
        <p className="flex h-11 items-center gap-2 rounded-full pill px-4 text-xl font-bold"><Plant weight="fill" className="text-seed" /> {fmt(freeLand(save))} land</p>
      </header>
      {note && <p key={note.text} role="status" className="sheet pointer-events-none absolute inset-x-0 top-[calc(4.25rem+var(--sat))] mx-auto w-fit max-w-[92%] rounded-2xl px-4 py-2 text-center text-lg leading-snug font-semibold text-balance pill">{note.text}</p>}
      <div className="absolute inset-x-0 bottom-0">
        <div className="pointer-events-none flex justify-end gap-2 p-3">
          <Round label="Zoom out" onClick={() => zoomBy(1 / 1.35)}><Minus weight="bold" /></Round><Round label="Zoom in" onClick={() => zoomBy(1.35)}><Plus weight="bold" /></Round><Round label="See the whole map" onClick={() => fit(true)}><CornersOut weight="bold" /></Round>
        </div>
        <footer className="relative glass rounded-t-3xl px-5 pt-3 pb-[max(1rem,calc(var(--sab)+.5rem))]">
          {holding ? (
            <>
              <h2 className="text-center text-2xl font-bold">Pick a spot for {the(holding)}</h2>
              <p className="mt-1 flex items-center justify-center gap-2 text-lg">{spots.some(c => !whoIsAt(save.at, c) && joining(save, holding, c)) ? <><span className="h-3 w-6 gold [clip-path:polygon(50%_0,100%_50%,50%_100%,0_50%)]" /> joins a neighbour</> : 'Tap any lit square.'}</p>
              <Plain className="bg-white/12" onClick={() => setHolding(null)}>{save.at[holding] ? 'Leave it here' : 'Later'}</Plain>
            </>
          ) : (
            <>
              {tray.length > 0 && (
                <ul className="-mx-5 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none]" aria-label="Buildings that aren't on the map yet">
                  {tray.map(id => {
                    const can = isBuilt(save, id), begun = save.claimed.includes(id), go = begun || (aim?.id === id && aim.ready)
                    return (
                      <li key={id}><button onClick={() => (can ? setHolding(id) : setOpen(id))} aria-label={can ? `Place ${the(id)}` : `${nameOf(id)}, ${begun ? 'being built' : go ? 'ready to build' : 'not built yet'}`} className="flex min-w-[76px] cursor-pointer flex-col items-center">
                        <Small id={id} part={partOf(save, id)} />
                        <span className={`${label} ${can || go ? 'gold text-ink' : ''}`}>{can ? <><MapPin weight="fill" /> Place</> : (SHORT[id] ?? nameOf(id))}</span>
                      </button></li>
                    )
                  })}
                </ul>
              )}
              {more > 0
                ? <p className="mt-2 text-center text-lg font-semibold">{more === 1 ? 'A new land is' : `${more} new lands are`} ready. Tap a <Plus weight="bold" className="inline -mt-1 rounded-full gold p-0.5 text-ink" /></p>
                : next && <div className="mt-2 flex items-center gap-3 text-lg"><span className="h-3 flex-1 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full gold" style={{ width: `${next.part * 100}%` }} /></span><span>{fmt(next.short)} to a new land</span></div>}
              <div className="flex gap-2">
                {!aim ? <p className="mt-2 flex min-h-12 flex-1 items-center justify-center text-lg font-semibold">Everything is built.</p>
                  : move.kind === 'practise' ? <Plain className="flex-1 bg-white/12" disabled={!ready} onClick={() => practise(move.step.id)}>Practise: {move.step.name}</Plain>
                  : <Plain className="flex-1 bg-white/12" onClick={() => setOpen(aim.id)}>{aim.begun || aim.ready ? <Buildings weight="fill" /> : null}{aim.begun ? `Keep building ${the(aim.id)}` : aim.ready ? `Build ${the(aim.id)}` : status(save, fmt)}</Plain>}
                <Plain className="!w-auto shrink-0 bg-white/12 px-4" onClick={() => setRoads(true)}><Path weight="bold" /> Roads</Plain>
              </div>
            </>
          )}
        </footer>
      </div>
      {open && <Detail id={open} save={save} close={() => setOpen(null)} move={isBuilt(save, open) ? () => { setHolding(open); setOpen(null) } : undefined} study={() => { const id = open; setOpen(null); study(id) }} raise={() => { const id = open; setOpen(null); raise(id) }} />}
      {roads && <Roads from={region} save={save} ready={ready} close={() => setRoads(false)} run={run} practise={practise} see={id => { setRoads(false); setOpen(id) }} />}
    </div>
  )
}

/** A small picture of a building, for the tray. */
function Small({ id, part }: { id: PlotId; part: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current!, k = c.getContext('2d')!; c.width = 76 * DPR; c.height = 62 * DPR; k.setTransform(DPR, 0, 0, DPR, 38 * DPR, 48 * DPR); drawBuilding(k, id, part, id === 'stepwell' ? 7.6 : 8.2, DPR) }, [id, part])
  return <canvas ref={ref} aria-hidden style={{ width: 76, height: 62 }} />
}

/** The three roads to run. Two of them open with a Wonder. */
function Roads({ from, save, ready, close, run, practise, see }: { from: Region; save: Save; ready: boolean; close: () => void; run: (r: Region) => void; practise: (id: string, at: Region) => void; see: (id: PlotId) => void }) {
  const [region, setRegion] = useState(from), by = OPENED_BY[region]
  return (
    <Sheet title="Roads" close={close}>
      <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Where to run">
        {REGIONS.map(r => <button key={r} role="radio" aria-checked={region === r} onClick={() => setRegion(r)} className={`flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-lg font-semibold ${region === r ? 'bg-white text-ink' : 'bg-white/14'}`}>{!isOpen(save, r) && <LockSimple weight="fill" aria-label="Locked" />}{REGION_NAMES[r]}</button>)}
      </div>
      <p className="mt-3 text-xl text-[#d6d2f4]">{ABOUT[region]}</p>
      {isOpen(save, region)
        ? <StepsMenu save={save} practise={id => practise(id, region)} full={() => run(region)} build={see} ready={ready} skip />
        : <><p className="mt-3 text-lg leading-snug">Finish {the(by!)} to open this road.</p><Big onClick={() => see(by!)}><Sparkle weight="fill" /> See {the(by!)}</Big></>}
    </Sheet>
  )
}
