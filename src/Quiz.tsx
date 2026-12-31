import { ArrowRight, Backspace, Check, House, MapPin, X } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { CURVES, FIELD_LENGTH, rng, wave, type Curve, type Slider } from './math'
import { Grids } from './Grids'
import { notLately, remember } from './deck'
import { Picture } from './Picture'
import { Plot } from './Plot'
import { answerText, ask, isRight, type Answer, type Question } from './questions'
import { FACTS_NEEDED, NEED, PER_LEVEL, isBuilt, isRising, levelOf, type PlotId, type Save } from './save'
import type { Move } from './path'
import { MoveLabel } from './Steps'
import { sfx } from './sound'
import { nameOf, partOf } from './TownScreen'
import { BUILDINGS, WONDERS, type BuildingId, type WonderId } from './town'
import { Big, Dots, Plain, Round } from './ui'
import { FACTS, sourceOf } from './wonders'

const isWonder = (id: PlotId): id is WonderId => WONDERS.some(w => w.id === id)
type Item = { q: Question; key: string; fact?: number; source?: string }
type Props = { id: PlotId; save: Save; update: (f: (s: Save) => Save) => void; leave: () => void; move: Move; run: () => void; raised: (id: PlotId) => void; place: (id: PlotId) => void } // `run` goes on to `move`, which is what the path has next

export function Quiz({ id, save, update, leave, move, run, raised, place }: Props) {
  const [from] = useState(() => levelOf(save, id)), [rising] = useState(() => isRising(save, id)), [practice] = useState(() => isBuilt(save, id) && !isRising(save, id)), wonder = isWonder(id)
  const [count, setCount] = useState(0) // right answers this visit
  const draw = (): Item => {
    const seed = 1 + Math.floor(Math.random() * 1e9)
    if (!isWonder(id)) return ask(id, rising ? from + 1 : save.skills[id]?.level ?? 1, seed, save.seen[id])
    // Until a Wonder stands, only facts not yet answered count. After that any may come, and the ones just learned wait longest.
    const r = rng(seed), done = save.facts[id] ?? [], seen = (save.seen[id] ?? []).map(Number), all = FACTS[id].map((_, i) => i)
    const i = notLately(r, all.length, [...done.filter(j => !seen.includes(j)), ...seen], from ? all : all.filter(j => !done.includes(j))), f = FACTS[id][i]
    const options = f.options.map(o => [r(), o] as const).sort((a, b) => a[0] - b[0]).map(o => o[1])
    return { q: { kind: 'choice', ask: f.ask, options, answer: options.indexOf(f.options[0]), why: f.why }, fact: i, source: sourceOf(f), key: String(i) }
  }
  const [item, setItem] = useState<Item>(() => draw())
  const [given, setGiven] = useState<{ a: Answer; ok: boolean } | null>(null)
  const { q } = item, picture = q.picture?.(!!given) ? q.picture : undefined
  const level = levelOf(save, id), finished = !practice && level > from, need = practice ? 2 : rising || !wonder ? NEED : FACTS_NEEDED
  const on = practice ? Math.min(2, count) : rising ? (save.grown[id] ?? 0) - NEED * (from - 1) : wonder ? save.facts[id]?.length ?? 0 : save.right[id as BuildingId] ?? 0

  const submit = (a: Answer) => {
    if (given) return
    const ok = isRight(q, a)
    setGiven({ a, ok }); sfx.gate(ok); if (ok) setCount(count + 1)
    update(s => {
      const out = { ...s, seen: { ...s.seen, [id]: remember(s.seen[id], item.key) } }
      if (rising && ok && isRising(s, id)) out.grown = { ...s.grown, [id]: (s.grown[id] ?? 0) + 1 }
      if (isWonder(id)) {
        if (ok) out.facts = { ...s.facts, [id]: [...new Set([...(s.facts[id] ?? []), item.fact!])] }
        if ((out.facts[id]?.length ?? 0) >= FACTS_NEEDED && !isBuilt(s, id)) out.raised = { ...s.raised, [id]: s.runs }
      } else {
        const k = s.skills[id] ?? { level: 1, streak: 0, last: 0 }, up = ok && k.streak >= 1 && k.level < 3
        // Lamps relight after two right answers, so one doesn't reset the clock on a dim building.
        const last = !isBuilt(s, id) || (ok && count >= 1) ? Date.now() : k.last
        out.skills = { ...s.skills, [id]: { level: ok ? (up ? k.level + 1 : k.level) : Math.max(1, k.level - 1), streak: ok ? (up ? 0 : k.streak + 1) : 0, last } }
        if (ok && !isBuilt(s, id)) {
          out.right = { ...s.right, [id]: Math.min(NEED, (s.right[id] ?? 0) + 1) }
          if (out.right[id]! >= NEED) out.raised = { ...s.raised, [id]: s.runs }
        }
      }
      return out
    })
  }
  const next = () => { setItem(draw()); setGiven(null) }
  useEffect(() => { if (finished) { raised(id); const t = setTimeout(() => sfx.finale(), 250); return () => clearTimeout(t) } }, [finished])

  if (finished && given === null) return <Raised id={id} level={level} leave={leave} move={move} run={run} place={save.at[id] ? undefined : () => place(id)} />
  return (
    <section className="absolute inset-0 z-30 flex flex-col overflow-y-auto bg-[linear-gradient(165deg,#2b2766,#17375f_60%,#0f6670)] px-5 pt-[max(.75rem,var(--sat))] pb-[max(1.25rem,calc(var(--sab)+.5rem))]">
      <header className="flex items-center gap-3">
        <Round label="Back to town" onClick={leave}><X weight="bold" /></Round>
        <h1 className="flex-1 text-2xl font-bold">{nameOf(id)}</h1>
        <Dots of={need} on={on} />
      </header>
      {q.kind !== 'graph' && !given && !picture && <div className="mx-auto h-[150px] shrink-0 [@media(max-height:710px)]:hidden origin-top [&>*]:origin-top [&>*]:scale-[.66]"><Plot id={id} part={partOf(save, id)} level={Math.max(1, level)} /></div>}
      {given && !practice && !picture && <div className="mx-auto -mt-4 h-[226px] shrink-0"><Plot id={id} part={partOf(save, id)} level={Math.max(1, level)} className={given.ok ? 'grow' : ''} /></div>}
      <p className="mt-2 text-[1.6rem] leading-tight font-semibold text-balance">{q.ask}</p>
      {q.figure && <Grids figure={q.figure} answer={given && q.kind === 'number' ? q.answer : undefined} />}
      {picture && given && <Picture picture={picture} done />}
      {picture && !given ? <div className="relative mt-2 min-h-16 flex-1"><Picture picture={picture} done={false} /></div> : <div className="flex-1" />}
      {!given && <Ask key={item.key} q={q} submit={submit} />}
      {given && (
        <div aria-live="polite" className="relative mt-4 rounded-3xl glass p-5">
          {picture && !practice && <div className="pointer-events-none absolute -top-14 right-1 h-[113px] w-[118px] [&>*]:origin-top-left [&>*]:scale-50"><Plot id={id} part={partOf(save, id)} level={Math.max(1, level)} /></div>}
          <h2 className={`flex items-center gap-2 text-3xl font-bold ${picture && !practice ? 'pr-24' : ''} ${given.ok ? 'text-[#8ff0b8]' : 'text-[#ffc9a8]'}`}>{given.ok ? <><Check weight="bold" /> Right</> : <>It's {answerText(q)}</>}</h2>
          {given.ok && q.kind !== 'choice' && <p className="mt-1 text-xl font-bold">{answerText(q)}</p>}
          {q.kind === 'graph' && !given.ok && <Chart target={q.target} mine={given.a as Curve} />}
          <p className="mt-2 text-lg leading-snug">{q.why}</p>
          {item.source && <a href={item.source} target="_blank" rel="noreferrer" className="mt-2 inline-block text-lg underline">Read more on Wikipedia</a>}
          {finished ? <Big onClick={() => setGiven(null)}>See it stand <ArrowRight weight="bold" /></Big>
            : <Big onClick={next}>{given.ok ? 'Next question' : 'Try another'} <ArrowRight weight="bold" /></Big>}
          {practice && count >= 2 && <Plain onClick={leave}><House weight="fill" /> Back to town</Plain>}
        </div>
      )}
    </section>
  )
}

/** `place` is there while the building has no spot on the map yet. */
function Raised({ id, level, leave, move, run, place }: { id: PlotId; level: number; leave: () => void; move: Move; run: () => void; place?: () => void }) {
  const p = [...BUILDINGS, ...WONDERS].find(q => q.id === id)!
  return (
    <section className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[linear-gradient(165deg,#2b2766,#17375f_60%,#0f6670)] px-6 pb-6 text-center">
      <div className="scale-125 pb-6"><Plot id={id} part={1} level={level} className="rise" /></div>
      <h1 className="text-4xl leading-tight font-bold text-balance">{level > 1 ? `The ${p.name} is at level ${level}` : `The ${p.name} stands`}</h1>
      <p className="mt-3 text-xl leading-snug text-balance">{level > 1 ? `Every run now brings in ${PER_LEVEL}% more land.` : `You gain: ${p.gains}.`}</p>
      {place && <Big onClick={place} className="!mt-8"><MapPin weight="fill" /> Place it on your map</Big>}
      {place ? <Plain onClick={run}><MoveLabel move={move} /></Plain> : <Big onClick={run} className="!mt-8"><MoveLabel move={move} /></Big>}
      <Plain onClick={leave}><House weight="fill" /> Back to town</Plain>
    </section>
  )
}

function Ask({ q, submit }: { q: Question; submit: (a: Answer) => void }) {
  if (q.kind === 'number') return <Keypad unit={q.unit} submit={submit} />
  if (q.kind === 'choice') return (
    <div className={`mt-4 grid gap-3 ${q.options.every(o => o.length < 12) ? 'grid-cols-2' : ''}`}>
      {q.options.map((o, i) => <button key={o} onClick={() => submit(i)} className="min-h-16 cursor-pointer rounded-2xl glass px-4 py-3 text-2xl font-semibold hover:bg-white/16 active:translate-y-0.5">{o}</button>)}
    </div>
  )
  if (q.kind === 'order') return <Order q={q} submit={submit} />
  return <Graph q={q} submit={submit} />
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', '.']
function Keypad({ unit, submit }: { unit?: string; submit: (a: Answer) => void }) {
  const [text, setText] = useState('')
  const press = (k: string) => setText(t => k === 'back' ? t.slice(0, -1) : k === '−' ? (t.startsWith('−') ? t.slice(1) : '−' + t) : k === '.' && t.includes('.') ? t : t.replace('−', '').length < 7 ? t + k : t)
  const ok = /\d/.test(text), go = () => { if (ok) submit(+text.replace('−', '-')) }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return
      if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back'); else if (e.key === '-') press('−'); else if (e.key === '.' || e.key === ',') press('.'); else if (e.key === 'Enter') { e.preventDefault(); go() }
    }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  })
  return (
    <div className="mt-3">
      <div className="relative mb-3">
      <p aria-live="polite" aria-label="Your answer" id="typed" className="h-14 rounded-2xl bg-ink/50 text-center text-4xl leading-[3.5rem] font-bold tabular-nums">{text || <span className="text-white/45">?</span>}{unit && <span className="ml-2 text-2xl text-[#cfcaf0]">{unit}</span>}</p>
      <button aria-label="Delete" onClick={() => { press('back'); sfx.tick() }} className="absolute inset-y-0 right-0 grid w-14 cursor-pointer place-items-center rounded-2xl text-3xl active:bg-white/20"><Backspace /></button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map(k => <button key={k} aria-label={k === '.' ? 'Decimal point' : k === '−' ? 'Minus' : k} onClick={() => { press(k); sfx.tick() }} className="grid h-13 cursor-pointer place-items-center rounded-2xl bg-white/14 text-3xl font-semibold active:bg-white/30">{k}</button>)}
      </div>
      <Big onClick={go} disabled={!ok} className="!mt-3"><Check weight="bold" /> Check</Big>
    </div>
  )
}
function Order({ q, submit }: { q: Extract<Question, { kind: 'order' }>; submit: (a: Answer) => void }) {
  const [put, setPut] = useState<string[]>([])
  return (
    <div className="mt-4">
      <p className="mb-3 text-lg text-[#d6d2f4]">Tap them in order. Tap again to take one back.</p>
      <div className={`grid gap-3 ${q.items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {q.items.map(s => { const at = put.indexOf(s); return (
          <button key={s} aria-pressed={at >= 0} onClick={() => { sfx.tick(); setPut(at >= 0 ? put.filter(p => p !== s) : [...put, s]) }} className={`relative h-20 cursor-pointer rounded-2xl text-3xl font-bold ${at >= 0 ? 'gold text-ink' : 'glass'}`}>
            {at >= 0 && <span className="absolute top-1.5 left-2 grid size-7 place-items-center rounded-full bg-ink text-lg text-white">{at + 1}</span>}{s}
          </button>) })}
      </div>
      <Big onClick={() => submit(put)} disabled={put.length < q.items.length}><Check weight="bold" /> Check</Big>
    </div>
  )
}
function Graph({ q, submit }: { q: Extract<Question, { kind: 'graph' }>; submit: (a: Answer) => void }) {
  const [k, setK] = useState<Curve>(CURVES[q.target.kind].start)
  return (
    <div className="mt-2">
      <Chart target={q.target} mine={k} />
      <h2 className="mt-2 text-center text-2xl font-bold tabular-nums">{CURVES[k.kind].text(k)}</h2>
      <Sliders curve={k} onChange={c => { setK(c); sfx.tick() }} />
      <Big onClick={() => submit(k)} className="!mt-2"><Check weight="bold" /> Check</Big>
    </div>
  )
}
export function Sliders({ curve, onChange, sliders = CURVES[curve.kind].sliders }: { curve: Curve; onChange: (c: Curve) => void; sliders?: Slider[] }) {
  return <>{sliders.map(s => (
    <label key={s.key} className="grid grid-cols-[6.5rem_1fr_3.4rem] items-center gap-3 text-lg">
      <span><b>{s.key}</b> <span className="text-[#cfcaf0]">{s.name}</span></span>
      <input id={`curve-${s.key}`} type="range" min={s.min} max={s.max} step={s.step} value={curve[s.key]} onChange={e => onChange({ ...curve, [s.key]: +e.target.value })} />
      <b className="text-right tabular-nums">{String(curve[s.key]).replace('-', '−')}</b>
    </label>
  ))}</>
}
function Chart({ target, mine }: { target: Curve; mine: Curve }) {
  const X = (x: number) => 24 + x * 38, Y = (y: number) => 112 - y * 25
  const line = (k: Curve) => Array.from({ length: 81 }, (_, i) => `${X((i * FIELD_LENGTH) / 80).toFixed(1)},${Y(wave(k, (i * FIELD_LENGTH) / 80)).toFixed(1)}`).join(' ')
  const clip = useMemo(() => `c${Math.random().toString(36).slice(2)}`, [])
  return (
    <svg viewBox="0 0 340 224" className="mt-2 w-full rounded-2xl bg-ink/45" role="img" aria-label={`Your curve is ${CURVES[mine.kind].text(mine)}`}>
      <clipPath id={clip}><rect x="24" y="4" width="308" height="216" /></clipPath>
      {[-4, -2, 2, 4].map(y => <g key={y}><line x1="24" x2="332" y1={Y(y)} y2={Y(y)} stroke="#fff" strokeOpacity=".14" /><text x="19" y={Y(y) + 5} fontSize="13" textAnchor="end" fill="#cfcaf0">{String(y).replace('-', '−')}</text></g>)}
      {[2, 4, 6, 8].map(x => <g key={x}><line x1={X(x)} x2={X(x)} y1="6" y2="218" stroke="#fff" strokeOpacity=".14" /><text x={X(x) - 4} y={Y(0) + 15} fontSize="13" textAnchor="end" fill="#cfcaf0">{x}</text></g>)}
      <line x1="24" x2="332" y1={Y(0)} y2={Y(0)} stroke="#fff" strokeOpacity=".6" strokeWidth="1.5" /><line x1="24" x2="24" y1="6" y2="218" stroke="#fff" strokeOpacity=".6" strokeWidth="1.5" />
      <g clipPath={`url(#${clip})`} fill="none" strokeLinecap="round">
        <polyline points={line(mine)} stroke="#ff6a78" strokeWidth="6" />
        <polyline points={line(target)} stroke="#ffd85a" strokeWidth="5" strokeDasharray="0.1 11" />
      </g>
    </svg>
  )
}
