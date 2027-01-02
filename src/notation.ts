/**
 * Integrals and sums set the way a textbook sets them: a tall sign with its limits at both ends, and fractions stacked.
 * One layout serves the gates on the road and the text on the menus. Sizes are in em, and y is 0 on the line of writing.
 */
export type Glyph = { text: string; font: 'sign' | 'upright' | 'italic'; size: number; x: number; y: number; middle?: boolean }
export type Setting = { glyphs: Glyph[]; bar?: { x: number; y: number; w: number; h: number }; width: number; top: number; bottom: number; spoken: string }

export const FONTS = {
  sign: { family: 'Seedstorm Integral', weight: 400, style: 'normal' },
  upright: { family: 'Seedstorm Math', weight: 700, style: 'normal' },
  italic: { family: 'Seedstorm Math', weight: 700, style: 'italic' },
} as const
export const cssFont = (f: Glyph['font'], px: number) => `${FONTS[f].style} ${FONTS[f].weight} ${px}px "${FONTS[f].family}"`

/** Finds an integral inside a longer text. The group is the number x is divided by, if there is one. */
const INTEGRAL = /∫₀ⁿ x(?:\/([\d,.]+))? dx/
/** Finds a sum, along with the "n + " in front of it if there is one. The second group is the last number added. */
const SUM = /(n \+ )?∑ₖ₌₁([⁰¹²³⁴-⁹]+) k/
/** Finds whichever of the two comes first. */
export const NOTATION = new RegExp(`${INTEGRAL.source}|${SUM.source}`)
const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** The label for 1 + 2 + … + k. */
export const sumTo = (k: number) => `∑ₖ₌₁${[...String(k)].map(d => RAISED[+d]).join('')} k`
const DIGIT = 0.575, POINT = 0.319, X = 0.66, D = 0.62, LIMIT = 0.72
const N = 0.66, K = 0.59, PLUS = 0.89, SIGMA = 1.44
const widthOf = (n: string) => [...n].reduce((w, c) => w + (/\d/.test(c) ? DIGIT : POINT), 0)

export const setMath = (label: string) => setIntegral(label) ?? setSum(label)

function setSum(label: string): Setting | undefined {
  const m = SUM.exec(label)
  if (!m) return
  const to = [...m[2]].map(c => RAISED.indexOf(c)).join(''), from = (K + PLUS + DIGIT) * LIMIT // "k = 1" is a little wider than the sign
  const sign = m[1] ? N + PLUS + 0.4 : 0, wide = Math.max(SIGMA, from), mid = sign + wide / 2, low = mid - from / 2, k = sign + wide + 0.14
  return {
    glyphs: [
      ...(m[1] ? [{ text: 'n', font: 'italic', size: 1, x: 0, y: 0 }, { text: '+', font: 'upright', size: 1, x: N + 0.2, y: 0 }] as Glyph[] : []),
      { text: '∑', font: 'sign', size: 1, x: mid, y: 0, middle: true },
      { text: to, font: 'upright', size: LIMIT, x: mid, y: -1.08, middle: true },
      { text: 'k', font: 'italic', size: LIMIT, x: low, y: 1.06 },
      { text: '=', font: 'upright', size: LIMIT, x: low + K * LIMIT, y: 1.06 },
      { text: '1', font: 'upright', size: LIMIT, x: low + (K + PLUS) * LIMIT, y: 1.06 },
      { text: 'k', font: 'italic', size: 1, x: k, y: 0 },
    ],
    width: k + K, top: -1.56, bottom: 1.08, spoken: `${m[1] ? 'n plus ' : ''}the sum of k from 1 to ${to}`,
  }
}

function setIntegral(label: string): Setting | undefined {
  const m = INTEGRAL.exec(label)
  if (!m) return
  const under = m[1], wide = under ? widthOf(under) + 0.16 : X
  const from = Math.max(1.32, 1.6 - (wide - X) / 2), // a wide fraction may tuck in under the upper limit, but its x may not touch it
    dx = from + wide + 0.16
  const glyphs: Glyph[] = [
    { text: '∫', font: 'sign', size: 1, x: 0, y: 0 },
    { text: 'n', font: 'italic', size: LIMIT, x: 1.02, y: -0.98 },
    { text: '0', font: 'upright', size: LIMIT, x: 0.6, y: 0.86 },
    { text: 'x', font: 'italic', size: 1, x: from + wide / 2, y: under ? -0.46 : 0, middle: true },
    { text: 'dx', font: 'italic', size: 1, x: dx, y: 0 },
  ]
  if (under) glyphs.push({ text: under, font: 'upright', size: 1, x: from + wide / 2, y: 0.68, middle: true })
  return {
    glyphs, bar: under ? { x: from, y: -0.29, w: wide, h: 0.08 } : undefined,
    width: dx + D + X, top: -1.42, bottom: 0.92, spoken: `the integral from 0 to n of x${under ? ` over ${under}` : ''} dx`,
  }
}

/** Draws an integral or a sum on a canvas, with `px` to the em. */
export function drawMath(s: Setting, px: number, color: string) {
  const pad = Math.ceil(px * 0.1), cv = document.createElement('canvas'), c = cv.getContext('2d')!
  cv.width = Math.ceil(s.width * px) + 2 * pad; cv.height = Math.ceil((s.bottom - s.top) * px) + 2 * pad
  c.translate(pad, pad - s.top * px); c.fillStyle = c.strokeStyle = color; c.lineJoin = 'round'
  for (const g of s.glyphs) {
    c.font = cssFont(g.font, g.size * px); c.textAlign = g.middle ? 'center' : 'left'
    c.fillText(g.text, g.x * px, g.y * px)
    if (g.font === 'sign') { c.lineWidth = SIGN_WEIGHT * px; c.strokeText(g.text, g.x * px, g.y * px) }
  }
  if (s.bar) c.fillRect(s.bar.x * px, s.bar.y * px, s.bar.w * px, s.bar.h * px)
  return cv
}
/**
 * Draws plain text on a canvas, with a new line after each comma and space, `px` tall or smaller if it would be wider than `max`. Some phones measure text a little
 * narrower than they draw it, so the canvas has room to spare and the browser centres the text itself.
 */
export function drawLine(text: string, px: number, max: number, color: string) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d')!, font = (size: number) => `700 ${size}px Jost, "Century Gothic", sans-serif`
  const lines = text.split(', '), step = px * 1.1
  cv.width = Math.ceil(max * 1.2); cv.height = Math.ceil(px * 1.5 + step * (lines.length - 1))
  lines.forEach((line, i) => {
    c.font = font(px); c.font = font(px * Math.min(1, max / c.measureText(line).width))
    c.textAlign = 'center'; c.fillStyle = color
    c.fillText(line, cv.width / 2, cv.height / 2 + px * 0.33 + (i - (lines.length - 1) / 2) * step)
  })
  return cv
}
/** The sign only comes in a thin weight, so an outline brings it up to the bold letters beside it. */
export const SIGN_WEIGHT = 0.05
