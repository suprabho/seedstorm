import { FONTS, INTEGRAL, SIGN_WEIGHT, setIntegral } from './integral'

/** Text in which any integral is drawn in textbook notation. */
export function MathText({ children }: { children: string }) {
  const m = INTEGRAL.exec(children), s = m && setIntegral(m[0])
  if (!m || !s) return children
  const h = s.bottom - s.top
  return (
    <>
      {children.slice(0, m.index)}
      <svg role="img" aria-label={s.spoken} viewBox={`0 ${s.top} ${s.width} ${h}`} fill="currentColor" className="inline-block overflow-visible" style={{ width: `${s.width}em`, height: `${h}em`, verticalAlign: `${-s.bottom}em` }}>
        {s.glyphs.map((g, i) => (
          <text key={i} x={g.x} y={g.y} textAnchor={g.middle ? 'middle' : 'start'} stroke={g.font === 'sign' ? 'currentColor' : undefined} strokeWidth={SIGN_WEIGHT}
            style={{ fontFamily: `"${FONTS[g.font].family}"`, fontWeight: FONTS[g.font].weight, fontStyle: FONTS[g.font].style, fontSize: `${g.size}px` }}>{g.text}</text>
        ))}
        {s.bar && <rect x={s.bar.x} y={s.bar.y} width={s.bar.w} height={s.bar.h} />}
      </svg>
      <MathText>{children.slice(m.index + m[0].length)}</MathText>
    </>
  )
}
