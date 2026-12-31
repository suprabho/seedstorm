import { expect, it } from 'vitest'
import { rng } from '../src/math'
import { MUTED, widthOf, type Drawing } from '../src/pictures'
import { QUESTIONS, answerText, type Question } from '../src/questions'

const each = (see: (q: Question, where: string, id: string, i: number) => void) => {
  for (const [id, makes] of Object.entries(QUESTIONS)) makes.forEach((make, i) => { for (const level of [1, 2, 3]) for (let s = 1; s <= 80; s++) see(make(rng(s * 91 + level), level), `${id} ${i} level ${level} seed ${s * 91 + level}`, id, i) })
}
const words = (d: Drawing) => d.marks.filter(m => m.t === 'text')
const boxes = (d: Drawing) => words(d).map(m => ({ s: m.s, l: m.x - (m.left ? 0 : widthOf(m.s, m.size) / 2), r: m.x + widthOf(m.s, m.size) / (m.left ? 1 : 2), t: m.y - m.size * 0.72, b: m.y }))

it('every arithmetic question has a picture once it is answered', () => each((q, where, id) => { if (id === 'granary') expect(q.picture?.(true), where).toBeTruthy() }))
it('no picture gives the answer away before it is asked for', () => each((q, where) => {
  const d = q.picture?.(false), a = answerText(q).replace(/ (m|g|mm|km\/s)$/, '')
  if (d) for (const m of words(d)) if (m.c !== MUTED && !q.ask.includes(m.s)) expect(m.s.replace(/^= |^. = /, ''), where).not.toBe(a)
}))
it('pictures stay inside their frame, with words that can be read', () => {
  const bad = new Map<string, string>(), say = (where: string, what: string) => { const k = where.replace(/ seed.*/, '') + what.replace(/:.*/, ''); if (!bad.has(k)) bad.set(k, `${where} ${what}`) }
  each((q, where) => {
    for (const done of [false, true]) {
      const d = q.picture?.(done); if (!d) continue
      const at = `${done ? 'after' : 'before'}`
      if (!(d.h > 20 && d.h <= 290)) say(where, `${at} height: ${d.h}`)
      for (const m of d.marks) for (const [x, y] of m.t === 'poly' || m.t === 'line' ? m.p : [[m.x, m.y]]) if (!(x >= -1 && x <= d.w + 1 && y >= -1 && y <= d.h + 1)) say(where, `${at} outside: ${m.t} ${x},${y} of ${d.h}`)
      const b = boxes(d)
      for (const m of b) if (m.t < -1 || m.b > d.h) say(where, `${at} cut off: ${m.s}`)
      b.forEach((m, i) => b.slice(i + 1).forEach(n => { if (m.l < n.r - 1 && n.l < m.r - 1 && m.t < n.b - 1 && n.t < m.b - 1) say(where, `${at} words overlap: ${m.s} / ${n.s}`) }))
    }
  })
  expect([...bad.values()]).toEqual([])
})
