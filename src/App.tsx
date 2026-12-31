import { ArrowClockwise, ArrowCounterClockwise, ArrowRight, Buildings, Check, CheckCircle, House, PaperPlaneTilt, Pause, Play, Shuffle, SpeakerHigh, SpeakerSlash, X, XCircle } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Game, type Hud, type Region, type Result } from './engine'
import { dropRun, guardBack, keepRun, keptRun } from './leave'
import { MathText } from './MathText'
import { CURVES, halfWidth, launchFrom, type Barrier, type Curve, type Kit, type Road, type Step } from './math'
import { WorldMap } from './MapScreen'
import { Quiz, Sliders } from './Quiz'
import { aimOf, nextMove, stretchOf } from './path'
import { PRACTICE, fullRoad, makePractice, practiceOf, stretchWith, type Verdict } from './practice'
import { clean, empty, freeLand, fromBackup, isBuilt, landBonus, landFrom, payLevel, played, toBackup, useSave, type PlotId, type Save } from './save'
import { setMuted, sfx, wake } from './sound'
import { Lesson, MoveLabel, StepsMenu } from './Steps'
import { Town, regionsOf } from './TownScreen'
import { BUILDINGS, kitFor } from './town'
import { Big, Plain, Round, Sheet, fmt } from './ui'

const newSeed = () => 1 + Math.floor(Math.random() * 1e6)
/** What the road may use now. A building raised in the last two runs is favoured, so its math turns up. */
const kitOf = (s: Save): Kit => {
  const built = BUILDINGS.filter(b => isBuilt(s, b.id)).map(b => b.id)
  return kitFor(built, built.filter(id => s.runs - s.raised[id]! < 2))
}
const tripOf = (s: Save, region: Region) => ({ region, mentor: isBuilt(s, 'library'), petals: isBuilt(s, 'garden') })
const RULES: Record<Barrier['kind'], [string, string]> = {
  basalt: ['Basalt', 'takes the number on it.'],
  marble: ['Marble', 'takes a fraction of your count.'],
  geode: ['Geode', 'is free if your count divides exactly. If not, it takes the number.'],
  sandstone: ['Sandstone', 'takes a percentage, then the same percentage of what is left.'],
  pyrite: ['Pyrite', 'takes a square number.'],
  ice: ['Ice', 'takes a multiple of a logarithm. log₂ 64 is 6, because 2⁶ is 64.'],
  halite: ['Halite', 'takes a cube number. 4³ is 4 × 4 × 4 = 64.'],
  amber: ['Amber', 'takes what is left over when you divide your count, times a number. 23 mod 7 is 2.'],
  obsidian: ['Obsidian', 'is free if your count is prime. If not, it takes the number.'],
}

/** A finished run. `cleared` already has the town's bonus in it. */
type Done = Result & { bonus: number }

export function App() {
  const host = useRef<HTMLDivElement>(null), game = useRef<Game | null>(null)
  const { save, update, put, place } = useSave()
  const latest = useRef(save); latest.current = save
  const [kept] = useState(keptRun) // a run that was cut short
  const [view, setView] = useState<'town' | 'road'>(() => (!kept && played(save) ? 'town' : 'road'))
  const touched = useRef(!!kept)
  const [plot, setPlot] = useState<PlotId | null>(null)
  const [map, setMap] = useState(false), [hold, setHold] = useState<PlotId>() // a building to place as the map opens
  const [sheet, setSheet] = useState<PlotId>()
  const [fresh, setFresh] = useState<PlotId | null>(null)
  const [region, setRegion] = useState<Region>(kept?.at.trip.region ?? 'coast')
  const [road, setRoad] = useState<Road>(() => kept?.road ?? (played(save) ? fullRoad(stretchOf(save), newSeed, kitOf(save)) : makePractice(PRACTICE.granary[0].id, newSeed())))
  const roadNow = useRef(road); roadNow.current = road
  const [hud, setHud] = useState<Hud | null>(null)
  const [result, setResult] = useState<Done | null>(null)
  const [paused, setPaused] = useState(false)
  const [back, setBack] = useState(0) // counts swipes back that the game caught
  const [settings, setSettings] = useState(false)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    const g = new Game()
    let gone = false
    g.onHud = setHud
    g.onDone = done => { dropRun(); const bonus = landBonus(latest.current), r = { ...done, bonus, cleared: landFrom(latest.current, done.cleared) }; setResult(r); update(s => r.practice
      ? { ...s, land: s.land + r.cleared, practised: r.won && !s.practised.includes(r.practice) ? [...s.practised, r.practice] : s.practised }
      : { ...s, land: s.land + r.cleared, runs: s.runs + 1, wins: s.wins + (r.won ? 1 : 0), felled: r.won && !s.felled.includes(stretchOf(s)) ? [...s.felled, stretchOf(s)] : s.felled }) }
    g.init(host.current!).then(() => {
      if (gone) { g.destroy(); return }
      game.current = g; (window as unknown as { seedstorm: Game }).seedstorm = g
      g.load(road, kept?.at.trip)
      if (kept) { g.resume(kept.at); pause(true) }
    }).catch(e => { console.error(e); setBroken(true) })
    const keep = () => keepRun(roadNow.current, g.snapshot())
    const hide = () => { if (!document.hidden) return; if (g.phase === 'run') pause(true); keep() }
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', keep)
    const unguard = guardBack(() => { setBack(b => b + 1); if (g.snapshot()) { pause(true); keep() } })
    return () => { gone = true; unguard(); removeEventListener('pagehide', keep); document.removeEventListener('visibilitychange', hide); if (game.current === g) { g.destroy(); game.current = null } }
  }, [])
  useEffect(() => { setMuted(save.mute) }, [save.mute])
  // The road rests while the town covers it.
  useEffect(() => { game.current?.rest(view === 'town') }, [view, !!hud])
  // If a saved town arrives from the account before anything has been played, open it.
  useEffect(() => { if (!touched.current && played(save)) setView('town') }, [save])

  // What a swipe back is answered with goes away by itself, or once play goes on.
  useEffect(() => { if (!back) return; const t = setTimeout(() => setBack(0), 4000); return () => clearTimeout(t) }, [back])

  const pause = (p: boolean) => { setPaused(p); if (game.current) game.current.paused = p }
  const lay = (r: Road, at = region) => {
    dropRun(); touched.current = true; wake(); setRoad(r); setResult(null); setPlot(null); setView('road'); pause(false)
    const g = game.current!; g.rest(false); g.load(r, tripOf(latest.current, regionsOf(latest.current).includes(at) ? at : 'coast'))
  }
  const begin = (r: Road, at = region) => { lay(r, at); game.current!.start() }
  const runIn = (r: Region) => { setMap(false); setRegion(r); begin(fullRoad(stretchOf(latest.current), newSeed, kitOf(latest.current), road.practice ? undefined : road), r) }
  const another = () => runIn(region)
  /** Lays out a practice step and shows what it is about. It starts when the player is ready. */
  const practise = (id: string, at = region) => { setMap(false); setRegion(at); lay(makePractice(id, newSeed()), at) }
  /** To the town, with a building's details open if one is given. */
  const town = (see?: PlotId) => { setSheet(see); setFresh(null); setMap(false); dropRun(); game.current?.load(road); touched.current = true; pause(false); setResult(null); setPlot(null); setView('town') }
  const study = (id: PlotId) => {
    wake(); touched.current = true; setFresh(null); setSheet(undefined); setPlot(id)
    update(s => (s.claimed.includes(id) ? s : { ...s, claimed: [...s.claimed, id] }))
  }
  /** Spends land on a building's next level if none is under way, then asks its questions. */
  const raise = (id: PlotId) => { wake(); touched.current = true; setFresh(null); setSheet(undefined); update(s => payLevel(s, id)); setPlot(id) }
  /** On to whatever the path has next: practice, the full level or a building. */
  const onward = () => { const m = nextMove(latest.current); if (m.kind === 'practise') practise(m.step.id); else if (m.kind === 'build') town(m.id); else another() }
  const mute = () => update(s => ({ ...s, mute: !s.mute }))
  const phase = hud?.phase ?? 'idle'
  const playing = view === 'road' && phase !== 'idle' && !result

  return (
    <main className="relative mx-auto h-full w-full overflow-hidden min-[520px]:max-h-[900px] min-[520px]:max-w-[430px] font-sans text-white">
      <div ref={host} className="absolute inset-0" />

      {playing && hud && (
        <header className="pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-xl items-start gap-3 p-3 pt-[max(.75rem,var(--sat))]">
          <div className="mt-4 h-3 flex-1 overflow-hidden rounded-full border border-white/30 bg-ink/50" role="progressbar" aria-label="Progress along the road" aria-valuenow={Math.round(hud.progress * 100)}>
            <div className="h-full rounded-full gold" style={{ width: `${hud.progress * 100}%` }} />
          </div>
          <Round label={save.mute ? 'Turn sound on' : 'Turn sound off'} onClick={mute}>{save.mute ? <SpeakerSlash weight="bold" /> : <SpeakerHigh weight="bold" />}</Round>
          <Round label="Pause" onClick={() => pause(true)}><Pause weight="fill" /></Round>
        </header>
      )}

      {playing && hud?.verdict && <Judged key={hud.verdict.rows.map(r => r.text).join()} verdict={hud.verdict} raised={hud.undo && phase === 'run'} />}
      {playing && hud?.sum && !hud.verdict && phase === 'run' && (
        <p key={hud.sum.id} aria-live="polite" className={`sum pointer-events-none absolute inset-x-0 bottom-[calc(5rem+var(--sab))] mx-auto w-fit max-w-[94%] rounded-xl px-5 py-2 text-center text-2xl font-bold text-white pill ${hud.sum.up ? '' : 'pill-less'}`}>{hud.sum.text}</p>
      )}
      {playing && hud && !hud.verdict && hud.chain >= 5 && (phase === 'run' || phase === 'fly') && (
        <p className="pointer-events-none absolute bottom-[calc(1.25rem+var(--sab))] left-4 rounded-lg bg-[linear-gradient(#ff7a60,#d62463)] px-3 text-2xl font-bold text-white">{hud.chain} in a row</p>
      )}
      {playing && hud?.undo && phase === 'run' && (
        <button onClick={() => game.current?.undo()} className="absolute right-3 bottom-[calc(1rem+var(--sab))] flex h-12 cursor-pointer items-center gap-2 rounded-full gold px-4 text-lg font-bold text-ink"><ArrowCounterClockwise weight="bold" /> Undo gate</button>
      )}

      {view === 'road' && phase === 'idle' && !result && (
        <section className="absolute inset-x-0 bottom-0 mx-auto max-w-xl glass rounded-t-3xl px-6 pt-6 pb-[max(2rem,calc(var(--sab)+.5rem))]">
          {road.practice
            ? <>
                {!played(save) && <p className="mb-4 text-lg leading-snug"><b className="mb-2 block text-5xl leading-none">Seedstorm</b> Five short steps, then the Monolith. Drag anywhere, or use the arrow keys, to steer.</p>}
                <p className="text-lg text-[#d6d2f4]">Practice {stretchWith(road.practice).findIndex(p => p.id === road.practice) + 1} of {stretchWith(road.practice).length}</p>
                <h1 className="text-4xl leading-none font-bold">{practiceOf(road.practice)!.name}</h1>
                <Lesson road={road} />
                <p className="mt-3 text-lg leading-snug">You have <b>{fmt(road.start)}</b> shapes. The last stone takes <b>{fmt(road.monolith)}</b>.</p>
              </>
            : <>
                <h1 className="text-5xl leading-none font-bold">Seedstorm</h1>
                <p className="mt-3 text-lg leading-snug">Bring down the Monolith. It takes <b>{fmt(road.monolith)}</b> shapes. You have {fmt(road.start)}.</p>
              </>}
          {broken
            ? <p className="mt-5 rounded-xl bg-white/15 p-4 text-lg">This browser couldn't start the graphics. Try opening the page in another browser.</p>
            : <Big onClick={() => begin(road)} disabled={!hud}><Play weight="fill" /> {hud ? 'Play' : 'Loading'}</Big>}
          {played(save) && <Plain onClick={() => town()}><House weight="fill" /> Back to town</Plain>}
        </section>
      )}

      {playing && phase === 'curve' && hud && !hud.verdict && <CurvePanel curve={hud.curve} from={hud.from} n={hud.n} onChange={k => { game.current?.setCurve(k); sfx.tick() }} onLaunch={() => { wake(); game.current?.launch() }} />}

      {view === 'road' && paused && (
        <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-ink/30 p-6">
          <div className="w-full max-w-sm glass rounded-3xl p-6">
            <h2 className="text-4xl font-bold">Paused</h2>
            <Big onClick={() => pause(false)}><Play weight="fill" /> Keep going</Big>
            <Plain onClick={() => begin(road)}><ArrowClockwise weight="bold" /> Restart this road</Plain>
            {played(save) && <Plain onClick={() => town()}><House weight="fill" /> Back to town</Plain>}
            <details className="mt-3">
              <summary className="cursor-pointer py-2 text-xl font-bold">What the stones do</summary>
              <ul className="space-y-2 text-lg leading-snug">{kitOf(save).stones.map(k => <li key={k}><b>{RULES[k][0]}</b> {RULES[k][1]}</li>)}</ul>
            </details>
          </div>
        </div>
      )}

      {view === 'road' && result?.practice && <Practised result={result} road={road} save={save} practise={practise} again={() => begin(road)} full={another} town={town} />}
      {view === 'road' && result && !result.practice && <Results result={result} road={road} save={save} again={() => begin(road)} fresh={another} onward={onward} town={town} />}

      {view === 'town' && !plot && map && <WorldMap save={save} update={update} hold={hold} region={region} ready={!!hud} close={() => setMap(false)} run={runIn} practise={practise} study={study} raise={raise} />}
      {view === 'town' && !plot && !map && <Town save={save} fresh={fresh} sheet={sheet} region={region} setRegion={setRegion} run={another} practise={practise} study={study} raise={raise} settings={() => setSettings(true)} map={() => { setFresh(null); setSheet(undefined); setHold(undefined); setMap(true) }} ready={!!hud} />}
      {view === 'town' && plot && <Quiz key={plot} id={plot} save={save} update={update} leave={() => setPlot(null)} move={nextMove(save)} run={onward} raised={id => { setMap(false); setFresh(id) }} place={id => { setPlot(null); setFresh(null); setHold(id); setMap(true) }} />}
      {back > 0 && <p role="status" className="pointer-events-none absolute inset-x-0 top-[calc(4.5rem+var(--sat))] z-40 mx-auto w-fit max-w-[94%] rounded-xl px-5 py-2 text-center text-lg font-semibold text-white pill">{paused ? 'Your run is safe. ' : ''}Go back again to leave.</p>}
      {settings && <Settings save={save} place={place} mute={mute} put={put} close={() => setSettings(false)} />}
    </main>
  )
}

/** Practice only: what each option would have given, with the right one in green. */
function Judged({ verdict: { ok, title, rows, note }, raised }: { verdict: Verdict; raised: boolean }) {
  return (
    <section role="status" className={`pointer-events-none absolute inset-x-3 mx-auto max-w-md rounded-3xl p-3 pill ${raised ? 'bottom-[calc(5rem+var(--sab))]' : 'bottom-[calc(1rem+var(--sab))]'}`}>
      <h2 className={`flex items-center gap-2 px-1 text-2xl leading-tight font-bold ${ok ? 'text-[#7df0b4]' : 'text-[#ffb3c8]'}`}>{ok ? <CheckCircle weight="fill" /> : <XCircle weight="fill" />} {title}</h2>
      <ul className="mt-2 space-y-1.5">
        {rows.map((r, i) => (
          <li key={i} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-xl leading-tight font-semibold ${r.right ? 'bg-[#0b7a4f]' : r.mine ? 'bg-[#b01f52]' : 'bg-white/12'}`}>
            {r.right ? <Check weight="bold" aria-label="Right" className="shrink-0" /> : <X weight="bold" aria-label="Wrong" className="shrink-0" />}<span className="flex-1">{r.text}</span>{r.mine && <span className="shrink-0 text-base font-normal">Yours</span>}
          </li>
        ))}
      </ul>
      {note && <p className="mt-2 px-1 text-lg leading-snug">{note}</p>}
    </section>
  )
}

function CurvePanel({ curve, from, n, onChange, onLaunch }: { curve: Curve; from: number; n: number; onChange: (c: Curve) => void; onLaunch: () => void }) {
  return (
    <section className="absolute inset-x-0 bottom-0 mx-auto max-w-xl glass rounded-t-3xl px-5 pt-4 pb-[max(1.25rem,calc(var(--sab)+.5rem))]">
      <h2 className="text-center text-2xl font-bold tabular-nums">{CURVES[curve.kind].text(curve)}</h2>
      <p className="mb-1 text-center text-[#cfcaf0]">You start at {fmt(from)} and cut a path {(2 * halfWidth(n)).toFixed(1)} wide. Hit 12 stones to double.</p>
      <Sliders curve={curve} onChange={onChange} sliders={launchFrom(curve.kind === 'line' || curve.kind === 'sine' ? curve.kind : 'parabola', from).sliders} />
      <Big onClick={onLaunch}><PaperPlaneTilt weight="fill" /> Launch</Big>
    </section>
  )
}

function Settings({ save, place, mute, put, close }: { save: Save; place: string; mute: () => void; put: (s: Save) => void; close: () => void }) {
  const [text, setText] = useState(''), [note, setNote] = useState(''), [sure, setSure] = useState(false)
  const restore = () => { const s = fromBackup(text); if (!s) { setNote("That isn't a backup from this game. Copy the whole text and try again."); return } put(clean({ ...s, since: Date.now() })!); setNote('Your town is back.'); setText('') }
  return (
    <Sheet title="Settings" close={close}>
      <p className="mt-3 text-lg leading-snug">{place === 'account' ? 'Your town is saved to your account, and only you can see it.' : place === 'device' ? 'Your town is saved in this browser, on this device.' : "This browser isn't letting the game save. Keep a backup below."}</p>
      <p className="mt-1 text-lg">{fmt(save.runs)} {save.runs === 1 ? 'run' : 'runs'}, {fmt(save.wins)} {save.wins === 1 ? 'Monolith' : 'Monoliths'} down, {fmt(save.land)} land cleared.</p>
      <Plain onClick={mute} className="bg-white/12">{save.mute ? <><SpeakerSlash weight="bold" /> Turn sound on</> : <><SpeakerHigh weight="bold" /> Turn sound off</>}</Plain>
      <details className="mt-3">
        <summary className="cursor-pointer py-2 text-xl font-bold">Backup</summary>
        <label className="block text-lg">Copy this somewhere safe:
          <textarea id="backup" readOnly rows={3} value={toBackup(save)} onFocus={e => e.target.select()} className="mt-1 w-full rounded-xl bg-ink/60 p-3 text-base break-all select-text" /></label>
        <label className="mt-2 block text-lg">Or paste one to bring a town back. It replaces this one:
          <textarea id="restore" rows={2} value={text} onChange={e => setText(e.target.value)} className="mt-1 w-full rounded-xl bg-ink/60 p-3 text-base break-all select-text" /></label>
        <Plain onClick={restore} disabled={!text.trim()} className="bg-white/12 disabled:opacity-45">Bring it back</Plain>
        {note && <p role="status" className="mt-2 text-lg">{note}</p>}
      </details>
      {sure
        ? <div className="mt-3 rounded-2xl bg-ink/50 p-4"><p className="text-lg leading-snug">This clears your land, buildings and Wonders for good.</p>
            <Plain className="bg-[#c22a55]" onClick={() => { put(empty(Date.now())); setSure(false); close() }}>Clear everything</Plain><Plain onClick={() => setSure(false)}>Keep my town</Plain></div>
        : <Plain onClick={() => setSure(true)}>Start over</Plain>}
    </Sheet>
  )
}

function Practised({ result, road, save, practise, again, full, town }: { result: Done; road: Road; save: Save; practise: (id: string) => void; again: () => void; full: () => void; town: (see?: PlotId) => void }) {
  const { won, n } = result, id = result.practice!, all = nextMove(save).kind === 'level'
  return (
    <section className="absolute inset-0 flex flex-col justify-end overflow-y-auto bg-ink/20">
      <div className="mx-auto w-full max-w-xl glass rounded-t-3xl px-6 pt-6 pb-[calc(1.5rem+var(--sab))]">
        <h2 className="text-4xl leading-none font-bold">{!won ? 'The stone held' : all ? 'Ready for the Monolith' : 'The stone broke'}</h2>
        <p className="mt-2 text-lg leading-snug">You brought <b>{fmt(n)}</b> shapes. It needed {fmt(road.monolith)}. <b>+{fmt(result.cleared)} land{result.bonus > 0 && `, with your town's ${result.bonus}% extra`}.</b></p>
        <details className="mt-1" open={!won}>
          <summary className="cursor-pointer py-2 text-xl font-bold">Compare with the best route</summary>
          <div className="mt-1 grid grid-cols-2 gap-4"><Route title="Yours" steps={result.steps} /><Route title="Best" steps={road.best} /></div>
        </details>
        {won
          ? <StepsMenu save={save} practise={practise} full={full} build={town} />
          : <><Big onClick={again}><ArrowClockwise weight="bold" /> Try again</Big></>}
        <div className="flex gap-2">
          <Plain className="whitespace-nowrap" onClick={() => practise(id)}><Shuffle weight="bold" /> New numbers</Plain>
          <Plain onClick={() => town()}><House weight="fill" /> Town</Plain>
        </div>
      </div>
    </section>
  )
}

function Results({ result, road, save, again, fresh, onward, town }: { result: Done; road: Road; save: Save; again: () => void; fresh: () => void; onward: () => void; town: (see?: PlotId) => void }) {
  const { won, n } = result, free = freeLand(save)
  const move = nextMove(save), aim = aimOf(save), Main = move.kind === 'level' ? Big : Plain
  return (
    <section className="absolute inset-0 overflow-y-auto bg-ink/20">
      <div className="mx-auto mt-28 min-h-[calc(100%-7rem)] max-w-xl glass rounded-t-3xl px-6 pt-6 pb-[calc(2.5rem+var(--sab))]">
        <h2 className="text-4xl leading-none font-bold">{won ? 'The Monolith fell' : 'The Monolith held'}</h2>
        <p className="mt-2 text-lg leading-snug">You brought <b>{fmt(n)}</b> shapes. It needed {fmt(road.monolith)}. You smashed {result.smashed} stones.</p>
        <p className="mt-3 rounded-2xl bg-white/14 px-4 py-2 text-xl"><b>+{fmt(result.cleared)} land{result.bonus > 0 && `, with your town's ${result.bonus}% extra`}.</b> You have {fmt(free)} to build on.{aim && !aim.begun && aim.short > 0 && ` The ${aim.name} needs ${fmt(aim.short)} more.`}</p>
        <Bars mine={n} need={road.monolith} best={road.bestCount} />
        {move.kind !== 'level' && <Big onClick={onward}><MoveLabel move={move} /></Big>}
        <Main onClick={fresh}><Shuffle weight="bold" /> New road</Main>
        <Plain onClick={again}><ArrowClockwise weight="bold" /> {won ? 'Same road again' : 'Try this road again'}</Plain>
        {move.kind === 'level' && aim?.ready && <Plain onClick={() => town(aim.id)}><Buildings weight="fill" /> Build the {aim.name}</Plain>}
        {move.kind !== 'build' && <Plain onClick={() => town()}><House weight="fill" /> Go to town</Plain>}
        <details className="mt-5">
          <summary className="cursor-pointer py-2 text-xl font-bold">Compare with the best route</summary>
          <div className="mt-2 grid grid-cols-2 gap-4">
            <Route title="Yours" steps={result.steps} />
            <Route title="Best" steps={road.best} />
          </div>
        </details>
      </div>
    </section>
  )
}
function Bars({ mine, need, best }: { mine: number; need: number; best: number }) {
  const max = Math.max(mine, best)
  return (
    <div className="mt-4 space-y-2 text-lg">
      {([['You', mine, 'gold'], ['Monolith', need, 'bg-[linear-gradient(#a393f2,#4a3d96)]'], ['Best', best, 'bg-[linear-gradient(#74e3a4,#0b8c93)]']] as const).map(([k, v, c]) => (
        <div key={k} className="grid grid-cols-[5.5rem_1fr_4.5rem] items-center gap-2">
          <span>{k}</span><span className={`block h-5 rounded ${c}`} style={{ width: `${Math.max(2, (v / max) * 100)}%` }} /><b className="text-right tabular-nums">{fmt(v)}</b>
        </div>
      ))}
    </div>
  )
}
function Route({ title, steps }: { title: string; steps: Step[] }) {
  return (
    <div>
      <h3 className="text-lg font-bold">{title}</h3>
      <ol className="mt-1 space-y-1">
        {steps.map((s, i) => <li key={i} className="flex flex-wrap items-center gap-x-1.5"><span><MathText>{s.label}</MathText></span><ArrowRight aria-hidden className="text-[#a9a3dc]" /><b className="tabular-nums">{fmt(s.after)}</b></li>)}
      </ol>
    </div>
  )
}
