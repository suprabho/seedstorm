// Small synth: no audio files. Notes climb a pentatonic scale as a chain of smashes grows.
let ctx: AudioContext | undefined, out: GainNode, noise: AudioBuffer
export let muted = false
export const setMuted = (m: boolean) => { muted = m; if (ctx) out.gain.value = m ? 0 : 0.5 }

export const wake = () => {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5
      const comp = ctx.createDynamicsCompressor(); out.connect(comp).connect(ctx.destination)
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    void ctx.resume().catch(() => {})
  } catch { /* the game plays fine in silence */ }
}
const SCALE = [0, 2, 4, 7, 9]
const pitch = (i: number) => 262 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12)
const tone = (f: number, len: number, vol: number, type: OscillatorType = 'triangle', at = 0, to = f) => {
  if (!ctx || muted) return
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len)
  o.connect(g).connect(out); o.start(t); o.stop(t + len)
}
const burst = (len: number, vol: number, cut: number) => {
  if (!ctx || muted) return
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(120, t + len)
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len)
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.4, len)
}
export const sfx = {
  smash: (chain: number, big = false) => {
    burst(big ? 0.5 : 0.16, big ? 0.9 : 0.35, big ? 2600 : 3800)
    tone(pitch(Math.min(chain, 19)), 0.22, 0.16)
    if (big) tone(110, 0.45, 0.6, 'sine', 0, 38)
  },
  gate: (up: boolean) => (up ? [4, 7, 9] : [4, 2, 0]).forEach((n, i) => tone(pitch(n), 0.4, 0.2, 'triangle', i * 0.06)),
  rumble: () => burst(0.12, 0.4, 500),
  finale: () => { burst(1.6, 1, 3000); tone(90, 1.4, 0.9, 'sine', 0, 28); for (let i = 0; i < 12; i++) tone(pitch(i), 0.9, 0.16, 'triangle', 0.15 + i * 0.07) },
  // The Monolith: a block tears off, a block lands, it draws breath, its crown bursts, or it holds.
  crack: (i: number) => { burst(0.28, 0.8, 4200); tone(pitch(i + 2), 0.5, 0.2); tone(150, 0.3, 0.5, 'sine', 0, 55) },
  thud: () => { burst(0.2, 0.3, 700); tone(80, 0.18, 0.3, 'sine', 0, 36) },
  charge: (s: number) => { tone(70, s, 0.4, 'sine', 0, 420); tone(140, s, 0.12, 'triangle', 0, 1250) },
  shine: () => { burst(0.5, 0.3, 7000); for (let i = 0; i < 9; i++) tone(pitch(9 + i), 1.1, 0.11, 'triangle', i * 0.045) },
  hold: () => { burst(0.35, 0.7, 900); tone(130, 0.7, 0.5, 'sine', 0, 48) },
  tick: () => tone(660, 0.04, 0.05, 'square'),
}
