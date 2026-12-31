import { Buildings, Check, Mountains, Path, Play } from '@phosphor-icons/react'
import { barrierLabel, type Road } from './math'
import { MathText } from './MathText'
import { aimOf, nextMove, stepsTo, stretchOf, type Move } from './path'
import { practiceOf } from './practice'
import type { PlotId, Save } from './save'
import { Big, Plain } from './ui'

type Props = { save: Save; practise: (id: string) => void; full: () => void; build: (id: PlotId) => void; ready?: boolean; skip?: boolean }
/** The five practice steps to the next building, and the full level after them. They are the same five as the stones on the path. */
function Steps({ save, practise, full, ready = true }: Props) {
  const steps = stepsTo(save, stretchOf(save)), left = steps.some(p => p.state !== 'done'), level = nextMove(save).kind === 'level', won = !left && !level
  return (
    <ol className="relative mt-3 flex justify-between before:absolute before:inset-x-6 before:top-1/2 before:h-1 before:-translate-y-1/2 before:rounded-full before:bg-white/25">
      {steps.map(({ n, id, name, state }) => (
        <li key={id} className="relative">
          <button onClick={() => practise(id)} disabled={!ready} aria-current={state === 'now' ? 'step' : undefined} aria-label={`Practice ${n}: ${name}${state === 'done' ? ', done' : ''}`}
            className={`grid size-11 cursor-pointer place-items-center rounded-full text-xl font-bold ${state === 'done' ? 'gold text-ink' : 'bg-[#4b4488] text-white'} ${state === 'now' ? 'outline-3 outline-offset-2 outline-white' : ''}`}>
            {state === 'done' ? <Check weight="bold" /> : n}
          </button>
        </li>
      ))}
      {/* The end of the path only opens a full level once the steps are done, so a stray tap can't skip them. */}
      <li className="relative">{left
        ? <span role="img" aria-label="The full level, after the five steps" className="grid size-11 place-items-center rounded-full bg-[#38326a] text-2xl text-white/60"><Mountains weight="fill" /></span>
        : <button onClick={full} disabled={!ready} aria-label={`Full level${won ? ', done' : ''}`} className={`grid size-11 cursor-pointer place-items-center rounded-full text-2xl ${won ? 'gold text-ink' : 'bg-[#4b4488] text-white outline-3 outline-offset-2 outline-white'}`}><Mountains weight="fill" /></button>}</li>
    </ol>
  )
}

export const MoveLabel = ({ move }: { move: Move }) =>
  move.kind === 'practise' ? <><Play weight="fill" /> Practise: {move.step.name}</> : move.kind === 'build' ? <><Buildings weight="fill" /> Build the {move.name}</> : <><Path weight="bold" /> Run the full level</>

/** The steps, with whatever comes next as the main button. `skip` also offers the full level before they are all done. */
export function StepsMenu(p: Props) {
  const move = nextMove(p.save), aim = aimOf(p.save), off = p.ready === false
  return (
    <>
      <Steps {...p} />
      {move.kind === 'practise' && <Big onClick={() => p.practise(move.step.id)} disabled={off}><Play weight="fill" /> {off ? 'Loading' : `${move.n}. ${move.step.name}`}</Big>}
      {move.kind === 'level' && <Big onClick={p.full} disabled={off}><Path weight="bold" /> {off ? 'Loading' : 'Run the full level'}</Big>}
      {move.kind === 'build' && <Big onClick={() => p.build(move.id)}><Buildings weight="fill" /> {move.begun ? 'Keep building' : `Build the ${move.name}`}</Big>}
      {move.kind === 'practise' && p.skip && <Plain onClick={p.full} disabled={off}><Path weight="bold" /> Skip to the full level</Plain>}
      {move.kind === 'level' && aim?.ready && <Plain onClick={() => p.build(aim.id)}><Buildings weight="fill" /> Build the {aim.name}</Plain>}
      {move.kind === 'build' && <Plain onClick={p.full} disabled={off}><Path weight="bold" /> Run the full level</Plain>}
    </>
  )
}

/** What a practice step is about, shown before it starts. */
export function Lesson({ road }: { road: Road }) {
  const p = practiceOf(road.practice!)!
  return (
    <>
      <p className="mt-2 text-lg leading-snug"><MathText>{p.hint}</MathText></p>
      {p.ahead && (
        <ol className="mt-3 space-y-1 text-lg" aria-label="What is on this road">
          {road.stages.map((s, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl bg-white/14 px-3 py-1"><b>{i + 1}</b>
              <span className="flex flex-1 items-center justify-around gap-2 text-center">{s.type !== 'curve' && s.options.map((o, k) => <span key={k}>{'label' in o ? <MathText>{o.label}</MathText> : barrierLabel(o).filter(Boolean).join(' ')}</span>)}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
