import { Check, Mountains, Path, Play } from '@phosphor-icons/react'
import type { Region } from './engine'
import { barrierLabel, type Road } from './math'
import { PRACTICE, nextStep, practiceOf } from './practice'
import type { Save } from './save'
import { Big, Plain } from './ui'

/** The five practice steps of a region, leading to its Monolith. Any of them can be played at any time. */
export function Steps({ save, region, practise, full, ready = true, at }: { save: Save; region: Region; practise: (id: string) => void; full: () => void; ready?: boolean; at?: string }) {
  const next = at ?? nextStep(save.practised, region)?.id
  return (
    <ol className="relative mt-3 flex justify-between before:absolute before:inset-x-6 before:top-1/2 before:h-1 before:-translate-y-1/2 before:rounded-full before:bg-white/25">
      {PRACTICE[region].map((p, i) => {
        const done = save.practised.includes(p.id), now = p.id === next
        return (
          <li key={p.id} className="relative">
            <button onClick={() => practise(p.id)} disabled={!ready} aria-current={now ? 'step' : undefined} aria-label={`Practice ${i + 1}: ${p.name}${done ? ', done' : ''}`}
              className={`grid size-11 cursor-pointer place-items-center rounded-full text-xl font-bold ${done ? 'gold text-ink' : 'bg-[#4b4488] text-white'} ${now ? 'outline-3 outline-offset-2 outline-white' : ''}`}>
              {done ? <Check weight="bold" /> : i + 1}
            </button>
          </li>
        )
      })}
      {/* The end of the path only opens a full road once the steps are done, so a stray tap can't skip them. */}
      <li className="relative">{next
        ? <span role="img" aria-label="The Monolith, after the five steps" className="grid size-11 place-items-center rounded-full bg-[#38326a] text-2xl text-white/60"><Mountains weight="fill" /></span>
        : <button onClick={full} disabled={!ready} aria-label="Full level" className="grid size-11 cursor-pointer place-items-center rounded-full bg-[#4b4488] text-2xl text-white outline-3 outline-offset-2 outline-white"><Mountains weight="fill" /></button>}</li>
    </ol>
  )
}

/** The steps, with the next one as the main button. `skip` also offers the full road before they are all done. */
export function StepsMenu(p: Parameters<typeof Steps>[0] & { skip?: boolean }) {
  const next = nextStep(p.save.practised, p.region), ready = p.ready !== false
  return (
    <>
      <Steps {...p} />
      {next
        ? <><Big onClick={() => p.practise(next.id)} disabled={!ready}><Play weight="fill" /> {ready ? `${PRACTICE[p.region].indexOf(next) + 1}. ${next.name}` : 'Loading'}</Big>{p.skip && <Plain onClick={p.full} disabled={!ready}><Path weight="bold" /> Skip to the full level</Plain>}</>
        : <Big onClick={p.full} disabled={!ready}><Path weight="bold" /> {ready ? 'Run the full level' : 'Loading'}</Big>}
    </>
  )
}

/** What a practice step is about, shown before it starts. */
export function Lesson({ road }: { road: Road }) {
  const p = practiceOf(road.practice!)!
  return (
    <>
      <p className="mt-2 text-lg leading-snug">{p.hint}</p>
      {p.ahead && (
        <ol className="mt-3 space-y-1 text-lg" aria-label="What is on this road">
          {road.stages.map((s, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl bg-white/14 px-3 py-1"><b>{i + 1}</b>
              <span className="flex flex-1 justify-around gap-2 text-center">{s.type !== 'curve' && s.options.map((o, k) => <span key={k}>{'label' in o ? o.label : barrierLabel(o).filter(Boolean).join(' ')}</span>)}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
