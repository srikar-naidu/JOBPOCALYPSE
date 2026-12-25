/**
 * JOBPOCALYPSE — 60-Second 6-Scene Survival-Horror Opening Cinematic
 *
 * Plays BEFORE the existing main menu using real game assets, live rain/glitch
 * canvas FX, procedural Web Audio SFX (typing, email chime, error buzz, impacts,
 * horror riser), and automatically plays ./assets/audio/intro.mp3 as the
 * ElevenLabs narration voiceover (never uses robotic browser TTS).
 */

const INTRO_AUDIO_PATH = './assets/audio/intro.mp3'
const TOTAL_DURATION = 60000 // 60 seconds exact

const SCENES = [
  { id: 'scene1', start: 0,     end: 8000 },
  { id: 'scene2', start: 8000,  end: 17000 },
  { id: 'scene3', start: 17000, end: 28000 },
  { id: 'scene4', start: 28000, end: 40000 },
  { id: 'scene5', start: 40000, end: 50000 },
  { id: 'scene6', start: 50000, end: 60000 },
]

// Exact timed text & SFX cues synced across the 60s timeline
const CUES = [
  // Scene 1: The Job Market (0-8s)
  { t: 400,   fn: (c) => { c.typingBurst(24); c.showText('s1Text', 'APPLICATION SUBMITTED.') } },
  { t: 2800,  fn: (c) => { c.errorBeep(520); c.showText('s1Text', 'APPLICATION VIEWED.') } },
  { t: 5200,  fn: (c) => { c.errorBeep(210, 0.28); c.impact(0.45); c.glitch(220); c.showText('s1Text', 'APPLICATION REJECTED.', 'red') } },

  // Scene 2: The Invitation (8-17s)
  { t: 8200,  fn: (c) => { c.emailChime(); c.showEl('s2Email', true) } },
  { t: 12200, fn: (c) => { c.showEl('s2Email', false); c.showEl('s2Building', true); c.impact(0.55) } },

  // Scene 3: Entering the Corporation (17-28s)
  { t: 17400, fn: (c) => { c.flicker(); c.showText('s3Text', 'WELCOME, APPLICANT.') } },
  { t: 22200, fn: (c) => { c.errorBeep(180, 0.22); c.glitch(180); c.showText('s3Text', 'YOUR FINAL INTERVIEW BEGINS NOW.', 'red') } },

  // Scene 4: Something Is Wrong (28-40s)
  { t: 28300, fn: (c) => { c.impact(0.7); c.glitch(300); c.showText('s4Text', 'THERE IS NO EXIT.', 'red') } },
  { t: 31500, fn: (c) => { c.glitch(260); c.flicker() } },
  { t: 34200, fn: (c) => { c.impact(0.75); c.glitch(340); c.showText('s4Text', 'THERE IS NO REJECTION APPEAL.', 'red') } },
  { t: 37500, fn: (c) => { c.glitch(280); c.flicker() } },

  // Scene 5: The Threat (40-50s)
  { t: 40500, fn: (c) => { c.riser(9.0) } },
  { t: 45200, fn: (c) => { c.glitch(420); c.impact(0.85); c.showText('s5Text', 'YOUR INTERVIEW STARTS NOW.', 'red') } },

  // Scene 6: Game Title (50-60s)
  { t: 50000, fn: (c) => { c.impact(1.0); c.glitch(520); c.showEl('s6Logo', true) } },
  { t: 53000, fn: (c) => { c.showEl('s6Tag', true) } },
]

export class IntroCinematic {
  constructor(onDone) {
    this.onDone = onDone
    this.root = document.getElementById('intro')
    this.canvas = document.getElementById('introRain')
    this.ctx2d = this.canvas?.getContext('2d')
    this.skipBtn = document.getElementById('skipIntro')
    this.bar = document.getElementById('introProgress')
    this.running = false
    this.startTime = 0
    this.raf = 0
    this.fired = new Set()
    this.timers = []
    this.voice = null
    this.audioCtx = null
    this.master = null
    this.drone = null
    this.drops = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.4 + Math.random() * 0.9,
    }))

    if (this.skipBtn) this.skipBtn.onclick = () => this.finish()
    this.onKey = e => {
      if (!this.running) return
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        this.finish()
      }
    }
  }

  initAudio() {
    if (this.audioCtx) return
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      this.audioCtx = new AC()
      this.master = this.audioCtx.createGain()
      this.master.gain.value = 0.55 // Kept lower so ElevenLabs narration stays crystal clear above SFX
      this.master.connect(this.audioCtx.destination)

      // Dark low-frequency atmospheric office drone
      const osc = this.audioCtx.createOscillator()
      const g = this.audioCtx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = 46
      const filter = this.audioCtx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 110
      g.gain.value = 0.14
      osc.connect(filter)
      filter.connect(g)
      g.connect(this.master)
      osc.start()
      this.drone = { osc, g }
    } catch {}
  }

  typingBurst(count = 18) {
    if (!this.audioCtx) return
    for (let i = 0; i < count; i++) {
      const delay = i * (95 + Math.random() * 75)
      this.timers.push(
        setTimeout(() => {
          if (!this.running || !this.audioCtx) return
          try {
            const ctx = this.audioCtx
            const osc = ctx.createOscillator()
            const g = ctx.createGain()
            osc.type = 'square'
            osc.frequency.value = 900 + Math.random() * 750
            g.gain.setValueAtTime(0.06, ctx.currentTime)
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025)
            osc.connect(g)
            g.connect(this.master)
            osc.start()
            osc.stop(ctx.currentTime + 0.03)
          } catch {}
        }, delay)
      )
    }
  }

  emailChime() {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      ;[660, 990].forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq
        const t = ctx.currentTime + idx * 0.11
        g.gain.setValueAtTime(0.22, t)
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.38)
        osc.connect(g)
        g.connect(this.master)
        osc.start(t)
        osc.stop(t + 0.4)
      })
    } catch {}
  }

  errorBeep(freq = 220, dur = 0.2) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = freq
      g.gain.setValueAtTime(0.18, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur)
      osc.connect(g)
      g.connect(this.master)
      osc.start()
      osc.stop(ctx.currentTime + dur + 0.02)
    } catch {}
  }

  impact(power = 0.8) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(115, t)
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.9)
      g.gain.setValueAtTime(0.65 * power, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.15)
      osc.connect(g)
      g.connect(this.master)
      osc.start(t)
      osc.stop(t + 1.2)
    } catch {}
  }

  riser(seconds = 8) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(55, t)
      osc.frequency.exponentialRampToValueAtTime(240, t + seconds)
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.setValueAtTime(140, t)
      f.frequency.exponentialRampToValueAtTime(1400, t + seconds)
      g.gain.setValueAtTime(0.01, t)
      g.gain.linearRampToValueAtTime(0.24, t + seconds - 0.15)
      g.gain.exponentialRampToValueAtTime(0.001, t + seconds + 0.2)
      osc.connect(f)
      f.connect(g)
      g.connect(this.master)
      osc.start(t)
      osc.stop(t + seconds + 0.25)
    } catch {}
  }

  showText(id, text, cls = '') {
    const el = document.getElementById(id)
    if (!el) return
    el.textContent = text
    el.className = 'introCaption show ' + cls
  }

  showEl(id, on) {
    const el = document.getElementById(id)
    if (el) el.hidden = !on
  }

  glitch(ms = 240) {
    if (!this.root) return
    this.root.classList.add('glitch')
    this.timers.push(setTimeout(() => this.root?.classList.remove('glitch'), ms))
  }

  flicker() {
    if (!this.root) return
    this.root.classList.add('flicker')
    this.timers.push(setTimeout(() => this.root?.classList.remove('flicker'), 480))
  }

  drawRain(dt, intensity = 1) {
    if (!this.ctx2d || !this.canvas) return
    const w = (this.canvas.width = window.innerWidth)
    const h = (this.canvas.height = window.innerHeight)
    const ctx = this.ctx2d
    ctx.clearRect(0, 0, w, h)
    if (intensity <= 0) return
    ctx.strokeStyle = 'rgba(182, 206, 222, 0.36)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (const d of this.drops) {
      d.y = (d.y + dt * (0.9 + d.s * 0.8) * intensity) % 1
      d.x = (d.x - dt * 0.08 + 1) % 1
      const x = d.x * w, y = d.y * h
      ctx.moveTo(x, y)
      ctx.lineTo(x - 4, y + 18 + d.s * 14)
    }
    ctx.stroke()
  }

  start() {
    if (!this.root || this.running) return
    this.running = true
    this.fired.clear()
    this.timers = []
    this.startTime = performance.now()
    this.root.hidden = false
    this.root.classList.remove('leaving', 'glitch', 'flicker')
    document.getElementById('front').hidden = true

    // Reset scene cards
    for (const s of SCENES) this.showEl(s.id, false)
    this.showEl('s2Email', false)
    this.showEl('s2Building', false)
    this.showEl('s6Logo', false)
    this.showEl('s6Tag', false)
    for (const id of ['s1Text', 's3Text', 's4Text', 's5Text']) {
      const el = document.getElementById(id)
      if (el) { el.textContent = ''; el.className = 'introCaption' }
    }

    // Attempt to play user's ElevenLabs narration file (silently skipped if not added yet!)
    this.initAudio()
    try {
      const v = new Audio(INTRO_AUDIO_PATH)
      v.volume = 1.0
      this.voice = v
      v.play().catch(() => {})
    } catch {}

    window.addEventListener('keydown', this.onKey)
    let last = this.startTime
    const tick = (now) => {
      if (!this.running) return
      const elapsed = now - this.startTime
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now

      if (this.bar) this.bar.style.width = Math.min(100, (elapsed / TOTAL_DURATION) * 100) + '%'

      // Activate current scene
      for (const s of SCENES) {
        this.showEl(s.id, elapsed >= s.start && elapsed < s.end)
      }

      // Rain active during building & abandoned office glimpses
      this.drawRain(dt, elapsed >= 12000 && elapsed < 28000 ? 1.0 : elapsed >= 28000 && elapsed < 40000 ? 0.45 : 0)

      // Fire timed cues
      for (let i = 0; i < CUES.length; i++) {
        if (!this.fired.has(i) && elapsed >= CUES[i].t) {
          this.fired.add(i)
          CUES[i].fn(this)
        }
      }

      if (elapsed >= TOTAL_DURATION) {
        this.finish()
        return
      }
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  finish() {
    if (!this.running) return
    this.running = false
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.onKey)
    for (const id of this.timers) clearTimeout(id)
    this.timers = []

    if (this.voice) {
      try {
        this.voice.pause()
        this.voice.currentTime = 0
      } catch {}
      this.voice = null
    }
    if (this.audioCtx) {
      try {
        this.drone?.osc.stop()
        this.audioCtx.close()
      } catch {}
      this.audioCtx = null
      this.master = null
      this.drone = null
    }

    // Smooth fade transition straight into the untouched existing main menu
    this.root?.classList.add('leaving')
    document.getElementById('front').hidden = false
    setTimeout(() => {
      if (this.root) {
        this.root.hidden = true
        this.root.classList.remove('leaving')
      }
      this.onDone?.()
    }, 620)
  }
}
