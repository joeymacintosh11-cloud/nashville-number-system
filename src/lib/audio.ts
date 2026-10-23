/** Tiny Web Audio preview synth — just enough to hear a voicing. Not a substitute for FL Studio. */

let ctx: AudioContext | null = null
let master: GainNode | null = null

function getContext(): { ctx: AudioContext; master: GainNode } {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.22
    const comp = ctx.createDynamicsCompressor()
    master.connect(comp).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, master: master! }
}

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

function playNote(midi: number, start: number, duration: number) {
  const { ctx, master } = getContext()
  const gain = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 2200
  filter.Q.value = 0.4
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(0.5, start + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.18, start + 0.35)
  gain.gain.setValueAtTime(0.18, start + duration)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.6)
  gain.connect(filter).connect(master)
  for (const [type, detune, level] of [['triangle', 0, 1], ['sine', 1200, 0.25]] as const) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq(midi)
    osc.detune.value = detune
    g.gain.value = level
    osc.connect(g).connect(gain)
    osc.start(start)
    osc.stop(start + duration + 0.7)
  }
}

export function playChord(midis: number[], duration = 1.2, delay = 0) {
  const { ctx } = getContext()
  const t = ctx.currentTime + 0.02 + delay
  midis.forEach((m, i) => playNote(m, t + i * 0.012, duration))
}

export function playSequence(chords: number[][], secondsPerChord = 1) {
  chords.forEach((midis, i) => playChord(midis, secondsPerChord * 0.9, i * secondsPerChord))
  return chords.length * secondsPerChord
}
