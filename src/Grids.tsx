import type { Figure } from './questions'

const f = (n: number) => String(n).replace('-', '−')
type Cell = { text: string; lit?: boolean; dim?: boolean }

/** Numbers in rows and columns between square brackets. */
function Grid({ rows }: { rows: Cell[][] }) {
  return (
    <span className="relative inline-grid gap-x-5 gap-y-1 px-4 py-1.5 text-center" style={{ gridTemplateColumns: `repeat(${rows[0].length}, auto)` }}>
      <span className="absolute inset-y-0 left-0 w-2 border-3 border-r-0 border-current" /><span className="absolute inset-y-0 right-0 w-2 border-3 border-l-0 border-current" />
      {rows.flatMap((row, j) => row.map((c, i) => <span key={`${j},${i}`} className={c.lit ? 'text-[#ffd85a]' : c.dim ? 'text-white/45' : ''}>{c.text}</span>))}
    </span>
  )
}
const spoken = (g: number[][]) => g[0].length === 1 ? `the vector ${g.map(r => f(r[0])).join(', ')}` : `the matrix with rows ${g.map(r => r.map(f).join(', ')).join(' and ')}`

/** The matrices and vectors of a question. Once it is answered, the row that gives the answer lights up. */
export function Grids({ figure: { grids, sought }, answer }: { figure: Figure; answer?: number }) {
  const done = answer !== undefined
  return (
    <div role="img" aria-label={grids.map(spoken).join(' times ')} className="mt-4 flex items-center justify-center gap-3 text-[2rem] leading-tight" style={{ fontFamily: '"Seedstorm Math"', fontWeight: 700 }}>
      {grids.map((g, k) => <Grid key={k} rows={g.map((row, j) => row.map(n => ({ text: f(n), lit: done && sought !== undefined && (k > 0 || j === sought) })))} />)}
      {sought !== undefined && <><span>=</span><Grid rows={grids[0].map((_, j) => [j === sought ? { text: done ? f(answer) : '?', lit: true } : { text: '·', dim: true }])} /></>}
    </div>
  )
}
