// Pequeno "ding" feito com Web Audio (não precisa de ficheiros de som).
// No iPhone o som só é permitido depois de um toque, por isso "desbloqueamos"
// o áudio quando carregas em Começar.
let ctx: AudioContext | null = null

export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* sem áudio */
  }
}

export function ding() {
  try {
    navigator.vibrate?.([200, 100, 200])
    if (!ctx) return
    const notes = [880, 1175, 1568]
    notes.forEach((freq, i) => {
      const t = ctx!.currentTime + i * 0.18
      const osc = ctx!.createOscillator()
      const gain = ctx!.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
      osc.connect(gain).connect(ctx!.destination)
      osc.start(t)
      osc.stop(t + 0.65)
    })
  } catch {
    /* ignorar */
  }
}
