import { useMemo } from 'react'
import { TONES, type Drawing, type Mark, type Picture as Pic } from './pictures'

const paint = (c: string) => (c in TONES ? `url(#tone-${c})` : c)
const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
function Shape({ m, fresh }: { m: Mark; fresh: boolean }) {
  const className = fresh ? 'fresh' : undefined
  if (m.t === 'poly') return <polygon className={className} points={pts(m.p)} fill={paint(m.fill)} fillOpacity={m.a} />
  if (m.t === 'line') return <polyline className={className} points={pts(m.p)} fill="none" stroke={m.c} strokeWidth={m.w} strokeDasharray={m.dash} strokeLinecap="round" strokeLinejoin="round" />
  if (m.t === 'dot') return <circle className={className} cx={m.x} cy={m.y} r={m.r} fill={paint(m.fill)} />
  return <text className={className} x={m.x} y={m.y} fontSize={m.size} fill={m.c} textAnchor={m.left ? 'start' : 'middle'} fontWeight="650">{m.s}</text>
}
/** The question's picture. What the answer adds to it fades in. The words beside it say the same, so screen readers skip it. */
export function Picture({ picture, done }: { picture: Pic; done: boolean }) {
  const { drawing, old } = useMemo(() => ({ drawing: picture(done) as Drawing, old: new Set(done ? (picture(false)?.marks ?? []).map(m => JSON.stringify(m)) : []) }), [picture, done])
  return (
    <svg data-picture={done ? 'after' : 'before'} viewBox={`0 0 ${drawing.w} ${drawing.h}`} aria-hidden className={done ? 'mx-auto mt-3 max-h-72 w-full shrink-0' : 'absolute inset-0 size-full'}>
      <defs>{Object.entries(TONES).map(([k, [a, b]]) => <linearGradient key={k} id={`tone-${k}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>)}</defs>
      {drawing.marks.map((m, i) => <Shape key={i} m={m} fresh={done && !old.has(JSON.stringify(m))} />)}
    </svg>
  )
}
