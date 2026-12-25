/**
 * JOBPOCALYPSE — 38-Second Video-Story Opening Cinematic
 *
 * Act 1 (0–9.0s):   "squint your eyes" optical-illusion skyline that blurs into a giant J*B APPLICATION
 * Act 2 (9.0–18.5s): First-person abandoned corridor chase + teleporting J*B APPLICATION + jumpscare burst
 * Act 3 (18.5–29.5s): Pure visual survival-horror montage (office -> corridor -> Hiring Manager)
 * Act 4 (29.5–38.0s): Title slam with red embers -> smooth fade into existing main menu
 *
 * Audio: Plays ./assets/audio/intro.mp3 (ElevenLabs voiceover, zero browser TTS fallback).
 * Procedural Web Audio SFX (soft jazz-like lull, frantic footsteps, screech sting, paper tear, sub-bass booms)
 * stay tucked cleanly under the voiceover.
 */

const INTRO_CLIPS = {
  skyline: './assets/audio/act1-skyline.mp3',
  reveal:  './assets/audio/act1-reveal.mp3',
  act2:    './assets/audio/act2.mp3',
  act3:    './assets/audio/act3-truth.mp3',
  act4:    './assets/audio/act4.mp3',
}
const TOTAL_DURATION = 42000 // 42s director's cut synced to all 5 ElevenLabs clips

const ACTS = [
  { id: 'act1', start: 0,     end: 9800 },
  { id: 'act2', start: 9800,  end: 21000 },
  { id: 'act3', start: 21000, end: 33800 },
  { id: 'act4', start: 33800, end: 42000 },
]

// Offscreen high-detail J*B APPLICATION document texture for the chase & jumpscare
function makeApplicationCanvas() {
  const c = document.createElement('canvas')
  c.width = 520
  c.height = 680
  const ctx = c.getContext('2d')

  // Off-white aged paper with subtle vignette
  const bg = ctx.createLinearGradient(0, 0, 0, 680)
  bg.addColorStop(0, '#f4f1ea')
  bg.addColorStop(0.65, '#ece7dc')
  bg.addColorStop(1, '#d8d0c2')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 520, 680)

  // Subtle paper border & grain lines
  ctx.strokeStyle = 'rgba(22, 20, 18, 0.22)'
  ctx.lineWidth = 3
  ctx.strokeRect(18, 18, 484, 644)

  ctx.fillStyle = 'rgba(0,0,0,0.03)'
  for (let i = 0; i < 48; i++) {
    ctx.fillRect(0, Math.random() * 680, 520, 1.5)
  }

  // Header
  ctx.fillStyle = '#141312'
  ctx.font = 'bold 40px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText('J*B APPLICATION', 260, 82)

  ctx.fillStyle = '#7d1b17'
  ctx.font = 'bold 14px "Courier New", monospace'
  ctx.fillText('FORM HR-404 · MANDATORY ATTENDANCE', 260, 110)

  ctx.strokeStyle = '#191716'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(42, 128)
  ctx.lineTo(478, 128)
  ctx.stroke()

  // Crisp form fields
  const fields = [
    ['FULL NAME:', 'APPLICANT #09412'],
    ['POSITION:', 'ENTRY-LEVEL SURVIVOR'],
    ['EXPERIENCE REQ:', '10+ YEARS (MANDATORY)'],
    ['COMPENSATION:', 'EXPERIENCE & EXPOSURE'],
    ['AVAILABILITY:', '24 / 7 / NO EXIT'],
    ['WORK-LIFE BALANCE:', 'REDACTED'],
  ]
  ctx.textAlign = 'left'
  fields.forEach(([label, val], i) => {
    const y = 178 + i * 68
    ctx.fillStyle = '#332f2b'
    ctx.font = 'bold 15px "Courier New", monospace'
    ctx.fillText(label, 48, y)
    ctx.fillStyle = '#12100f'
    ctx.font = '18px "Courier New", monospace'
    ctx.fillText(val, 48, y + 26)
    ctx.strokeStyle = 'rgba(20, 18, 16, 0.35)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(48, y + 36)
    ctx.lineTo(472, y + 36)
    ctx.stroke()
  })

  // Signature block
  ctx.fillStyle = '#221f1c'
  ctx.font = 'bold 13px "Courier New", monospace'
  ctx.fillText('SIGN BELOW TO FORFEIT APPEAL RIGHTS:', 48, 594)
  ctx.strokeStyle = '#141210'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(48, 628)
  ctx.lineTo(350, 628)
  ctx.stroke()
  ctx.fillStyle = '#b41b16'
  ctx.font = 'italic 26px Georgia, serif'
  ctx.fillText('No Return', 64, 622)

  return c
}

function drawStamp(ctx, text, x, y, angle, scale, alpha) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  ctx.globalAlpha = alpha
  ctx.strokeStyle = '#d41b16'
  ctx.lineWidth = 6
  ctx.strokeRect(-145, -36, 290, 72)
  ctx.lineWidth = 2
  ctx.strokeRect(-137, -28, 274, 56)
  ctx.fillStyle = '#d41b16'
  ctx.font = '900 42px Impact, "Arial Black", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 3)
  ctx.restore()
}

export class IntroCinematic {
  constructor(onDone) {
    this.onDone = onDone
    this.root = document.getElementById('intro')
    this.flashEl = document.getElementById('introFlash')
    this.bar = document.getElementById('introProgress')
    this.skipBtn = document.getElementById('skipIntro')
    this.gateEl = document.getElementById('introGate')
    this.enterBtn = document.getElementById('introEnter')

    this.squintImg = document.getElementById('squintImg')
    this.squintGhost = document.getElementById('squintGhost')
    this.squintBanner = document.getElementById('squintBanner')

    this.corridorPlate = document.getElementById('corridorPlate')
    this.canvas = document.getElementById('introCanvas')
    this.ctx = this.canvas?.getContext('2d')

    this.rainCanvas = document.getElementById('introRain')
    this.rainCtx = this.rainCanvas?.getContext('2d')

    this.emberCanvas = document.getElementById('introEmbers')
    this.emberCtx = this.emberCanvas?.getContext('2d')

    this.appDoc = makeApplicationCanvas()

    this.running = false
    this.startTime = 0
    this.raf = 0
    this.fired = new Set()
    this.timers = []
    this.voice = null
    this.voiceSource = null
    this.voiceGain = null
    this.buffers = {}
    this.loadPromise = null
    this.clips = []
    this.waitingGate = false
    this.audioCtx = null
    this.master = null
    this.drone = null
    this.shards = []
    this.fog = Array.from({ length: 18 }, (_, i) => ({
      x: Math.random(),
      y: 0.45 + Math.random() * 0.5,
      r: 0.14 + Math.random() * 0.22,
      s: 0.015 + Math.random() * 0.03,
      phase: i * 0.7,
    }))
    this.drops = Array.from({ length: 115 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.4 + Math.random() * 0.9,
    }))
    this.embers = Array.from({ length: 65 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.4 + Math.random() * 1.1,
      drift: (Math.random() - 0.5) * 0.04,
    }))

    if (this.skipBtn) this.skipBtn.onclick = () => this.finish()
    if (this.gateEl) this.gateEl.onclick = () => this.unlockAndRoll()
    if (this.enterBtn) this.enterBtn.onclick = (e) => { e.stopPropagation(); this.unlockAndRoll() }
    this.onKey = e => {
      if (!this.running && !this.waitingGate) return
      if (this.waitingGate && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault()
        this.unlockAndRoll()
        return
      }
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        this.finish()
      }
    }
  }

  initAudio() {
    if (!this.audioCtx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext
        this.audioCtx = new AC()
        this.master = this.audioCtx.createGain()
        this.master.gain.value = 0.42 // SFX headroom so voiceover is crystal clear on phone & desktop
        this.master.connect(this.audioCtx.destination)

        this.voiceGain = this.audioCtx.createGain()
        this.voiceGain.gain.value = 1.15 // Clear, loud narration on mobile speakers
        this.voiceGain.connect(this.audioCtx.destination)
      } catch {}
    }
    this.preloadClips()
  }

  startDrone() {
    if (!this.audioCtx || this.drone) return
    try {
      const osc = this.audioCtx.createOscillator()
      const filter = this.audioCtx.createBiquadFilter()
      const g = this.audioCtx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = 48
      filter.type = 'lowpass'
      filter.frequency.value = 115
      g.gain.value = 0.12
      osc.connect(filter)
      filter.connect(g)
      g.connect(this.master)
      osc.start()
      this.drone = { osc, g, filter }
    } catch {}
  }

  preloadClips() {
    if (this.loadPromise || !this.audioCtx) return this.loadPromise
    const ctx = this.audioCtx
    this.loadPromise = Promise.all(
      Object.entries(INTRO_CLIPS).map(async ([key, url]) => {
        try {
          const res = await fetch(url)
          if (!res.ok) return
          const ab = await res.arrayBuffer()
          this.buffers[key] = await ctx.decodeAudioData(ab)
        } catch {}
      })
    )
    return this.loadPromise
  }

  playVoice(key) {
    if (!this.running) return
    this.stopVoices()
    const buf = this.buffers[key]
    if (buf && this.audioCtx && this.audioCtx.state === 'running') {
      try {
        const src = this.audioCtx.createBufferSource()
        src.buffer = buf
        src.connect(this.voiceGain || this.audioCtx.destination)
        src.start(0)
        this.voiceSource = src
        return
      } catch {}
    }
    // Fallback to HTMLAudio only if Web Audio buffer wasn't decoded
    try {
      const a = new Audio(INTRO_CLIPS[key])
      a.volume = 1.0
      this.voice = a
      this.clips.push(a)
      a.play().catch(() => {})
    } catch {}
  }

  // Calm lull chord at the start of "squint your eyes" (echoes the reel's quiet setup)
  calmChord() {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      ;[220, 261.63, 329.63, 392.0].forEach((freq, i) => {
        const osc = ctx.createOscillator()
        const f = ctx.createBiquadFilter()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq
        f.type = 'lowpass'
        f.frequency.value = 620
        const t = ctx.currentTime + i * 0.08
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(0.055, t + 1.1)
        g.gain.exponentialRampToValueAtTime(0.001, t + 7.5)
        osc.connect(f)
        f.connect(g)
        g.connect(this.master)
        osc.start(t)
        osc.stop(t + 7.8)
      })
    } catch {}
  }

  // Dissonant horror screech sting (for smash cut & jumpscare)
  screech(dur = 0.9, power = 0.35) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const t = ctx.currentTime
      ;[880, 932.3, 1318.5, 1396.9].forEach(freq => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(freq, t)
        osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + dur)
        const f = ctx.createBiquadFilter()
        f.type = 'bandpass'
        f.frequency.value = 1800
        f.Q.value = 3.2
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(power * 0.22, t + 0.04)
        g.gain.exponentialRampToValueAtTime(0.001, t + dur)
        osc.connect(f)
        f.connect(g)
        g.connect(this.master)
        osc.start(t)
        osc.stop(t + dur + 0.05)
      })
    } catch {}
  }

  // Frantic corridor footstep thump
  footstep(vol = 0.3) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(105 + Math.random() * 25, t)
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.09)
      g.gain.setValueAtTime(vol, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
      osc.connect(g)
      g.connect(this.master)
      osc.start(t)
      osc.stop(t + 0.12)
    } catch {}
  }

  // Torn paper burst noise for jumpscare
  paperTear() {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const len = Math.floor(ctx.sampleRate * 0.36)
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 0.7)
      }
      const src = ctx.createBufferSource()
      src.buffer = buf
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.setValueAtTime(1900, ctx.currentTime)
      f.frequency.linearRampToValueAtTime(650, ctx.currentTime + 0.35)
      const g = ctx.createGain()
      g.gain.value = 0.42
      src.connect(f)
      f.connect(g)
      g.connect(this.master)
      src.start()
    } catch {}
  }

  impact(power = 0.85) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(118, t)
      osc.frequency.exponentialRampToValueAtTime(26, t + 0.95)
      g.gain.setValueAtTime(0.68 * power, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.2)
      osc.connect(g)
      g.connect(this.master)
      osc.start(t)
      osc.stop(t + 1.25)
    } catch {}
  }

  riser(seconds = 6.5) {
    if (!this.audioCtx) return
    try {
      const ctx = this.audioCtx
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(52, t)
      osc.frequency.exponentialRampToValueAtTime(255, t + seconds)
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.setValueAtTime(120, t)
      f.frequency.exponentialRampToValueAtTime(1450, t + seconds)
      g.gain.setValueAtTime(0.01, t)
      g.gain.linearRampToValueAtTime(0.22, t + seconds - 0.15)
      g.gain.exponentialRampToValueAtTime(0.001, t + seconds + 0.25)
      osc.connect(f)
      f.connect(g)
      g.connect(this.master)
      osc.start(t)
      osc.stop(t + seconds + 0.3)
    } catch {}
  }

  flash(red = false, ms = 110) {
    if (!this.flashEl) return
    this.flashEl.classList.toggle('red', red)
    this.flashEl.classList.add('on')
    this.timers.push(setTimeout(() => this.flashEl?.classList.remove('on', 'red'), ms))
  }

  glitch(ms = 220) {
    if (!this.root) return
    this.root.classList.add('glitch')
    this.timers.push(setTimeout(() => this.root?.classList.remove('glitch'), ms))
  }

  shake(ms = 380) {
    if (!this.root) return
    this.root.classList.add('shake')
    this.timers.push(setTimeout(() => this.root?.classList.remove('shake'), ms))
  }

  flicker() {
    if (!this.root) return
    this.root.classList.add('flicker')
    this.timers.push(setTimeout(() => this.root?.classList.remove('flicker'), 420))
  }

  showEl(id, on) {
    const el = document.getElementById(id)
    if (el) el.hidden = !on
  }

  spawnShards(w, h) {
    this.shards = Array.from({ length: 46 }, () => {
      const angle = Math.random() * Math.PI * 2
      const speed = 220 + Math.random() * 880
      return {
        x: w * 0.5 + (Math.random() - 0.5) * 200,
        y: h * 0.5 + (Math.random() - 0.5) * 240,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        sz: 14 + Math.random() * 52,
        red: Math.random() < 0.28,
        alpha: 1,
      }
    })
  }

  renderAct2(tLocal, dt) {
    if (!this.ctx || !this.canvas) return
    const w = (this.canvas.width = window.innerWidth)
    const h = (this.canvas.height = window.innerHeight)
    const ctx = this.ctx
    ctx.clearRect(0, 0, w, h)

    // First-person panic camera sway & look-back whips
    let camX = 0, camY = 0, zoom = 1.04
    let docScale = 0.08
    let docJitter = 0
    let docAlpha = 0.9
    let redGlow = 0
    let stamps = 0
    let jumpBurst = false

    if (tLocal < 3.4) {
      // Beat 1: Dead still far down the hall, slow nervous breathing
      camX = Math.sin(tLocal * 1.4) * 12
      camY = Math.sin(tLocal * 2.1) * 7
      zoom = 1.04 + tLocal * 0.015
      docScale = 0.14 + tLocal * 0.01
      docAlpha = 0.72 + Math.sin(tLocal * 8) * 0.12
    } else if (tLocal < 6.2) {
      // Beat 2: Panic whip left/right, then IT TELEPORTED halfway down the corridor
      const u = tLocal - 3.4
      const whip = u < 0.65 ? Math.sin((u / 0.65) * Math.PI) * 140 : 0
      camX = whip + Math.sin(u * 14) * 14
      camY = Math.abs(Math.sin(u * 8.5)) * 18
      zoom = 1.12 + u * 0.04
      docScale = 0.36 + u * 0.03
      docJitter = 6
      redGlow = 0.26
      stamps = 1
    } else if (tLocal < 9.05) {
      // Beat 3: Frantic sprint bob, IT'S RIGHT IN FRONT OF YOU
      const u = tLocal - 6.2
      camX = Math.sin(u * 22) * 24
      camY = Math.abs(Math.sin(u * 13)) * 28
      zoom = 1.24 + u * 0.055
      docScale = 0.66 + u * 0.1
      docJitter = 14 + u * 6
      redGlow = 0.52
      stamps = 2
    } else {
      // Beat 4: JUMPSCARE SLAM -> paper shatters into the lens
      const u = tLocal - 9.05
      jumpBurst = true
      zoom = 1.48
      docScale = 1.35 + u * 1.25
      docJitter = 26
      redGlow = 0.85
      stamps = 3
    }

    // Draw corridor background with cover framing + camera offset
    if (this.corridorPlate?.complete && this.corridorPlate.naturalWidth > 0) {
      const iw = this.corridorPlate.naturalWidth
      const ih = this.corridorPlate.naturalHeight
      const scale = Math.max(w / iw, h / ih) * zoom
      const dw = iw * scale, dh = ih * scale
      ctx.save()
      ctx.filter = `contrast(${1.18 + redGlow * 0.4}) brightness(${0.78 - (Math.sin(tLocal * 27) > 0.82 ? 0.3 : 0)})`
      ctx.drawImage(this.corridorPlate, (w - dw) / 2 - camX, (h - dh) / 2 - camY, dw, dh)
      ctx.restore()
    }

    // Drifting low volumetric fog
    for (const f of this.fog) {
      f.x = (f.x + dt * f.s) % 1.4
      const fx = (f.x - 0.2) * w
      const fy = f.y * h + Math.sin(tLocal + f.phase) * 18
      const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, f.r * w)
      grad.addColorStop(0, 'rgba(182, 198, 200, 0.12)')
      grad.addColorStop(1, 'rgba(182, 198, 200, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(fx, fy, f.r * w, 0, Math.PI * 2)
      ctx.fill()
    }

    // Red emergency rim pulse when close
    if (redGlow > 0) {
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.08, w * 0.5, h * 0.5, w * 0.65)
      rg.addColorStop(0, `rgba(255, 40, 28, ${redGlow * 0.14})`)
      rg.addColorStop(1, `rgba(140, 0, 0, ${redGlow * 0.55})`)
      ctx.fillStyle = rg
      ctx.fillRect(0, 0, w, h)
    }

    // Draw the giant floating J*B APPLICATION haunting the corridor
    if (!jumpBurst || tLocal < 9.5) {
      const dh = Math.min(h * 0.88, 760) * docScale
      const dw = dh * (520 / 680)
      const dx = w * 0.5 - camX * 0.65 + (Math.random() - 0.5) * docJitter
      const dy = h * 0.48 - camY * 0.55 + Math.sin(tLocal * 4.5) * 10 * docScale + (Math.random() - 0.5) * docJitter

      ctx.save()
      ctx.globalAlpha = docAlpha
      ctx.shadowColor = redGlow > 0.3 ? 'rgba(255, 44, 30, 0.9)' : 'rgba(235, 240, 232, 0.78)'
      ctx.shadowBlur = 24 + docScale * 55
      ctx.translate(dx, dy)
      ctx.rotate(Math.sin(tLocal * 3.1) * 0.025 + (redGlow > 0.45 ? (Math.random() - 0.5) * 0.08 : 0))
      ctx.drawImage(this.appDoc, -dw / 2, -dh / 2, dw, dh)

      // Progressive red ink stamps slamming onto the giant document
      if (stamps >= 1) drawStamp(ctx, 'DENIED', dw * 0.06, -dh * 0.08, -0.22, dw / 520, 0.9)
      if (stamps >= 2) drawStamp(ctx, '10+ YRS REQ', -dw * 0.08, dh * 0.14, 0.16, dw / 520, 0.92)
      if (stamps >= 3) drawStamp(ctx, 'REJECTED', 0, 0, -0.14, (dw / 520) * 1.25, 0.98)
      ctx.restore()
    }

    // Jumpscare flying torn-paper shard burst
    if (jumpBurst) {
      if (!this.shards.length) this.spawnShards(w, h)
      for (const s of this.shards) {
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.vy += 680 * dt
        s.rot += s.vrot * dt
        s.alpha = Math.max(0, s.alpha - dt * 0.75)
        ctx.save()
        ctx.globalAlpha = s.alpha
        ctx.translate(s.x, s.y)
        ctx.rotate(s.rot)
        ctx.fillStyle = s.red ? '#d82018' : '#eee9df'
        ctx.beginPath()
        ctx.moveTo(-s.sz * 0.5, -s.sz * 0.35)
        ctx.lineTo(s.sz * 0.45, -s.sz * 0.42)
        ctx.lineTo(s.sz * 0.55, s.sz * 0.25)
        ctx.lineTo(-s.sz * 0.32, s.sz * 0.44)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    }
  }

  drawRain(dt, intensity = 1) {
    if (!this.rainCtx || !this.rainCanvas) return
    const w = (this.rainCanvas.width = window.innerWidth)
    const h = (this.rainCanvas.height = window.innerHeight)
    const ctx = this.rainCtx
    ctx.clearRect(0, 0, w, h)
    if (intensity <= 0) return
    ctx.strokeStyle = 'rgba(182, 206, 222, 0.36)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (const d of this.drops) {
      d.y = (d.y + dt * (0.95 + d.s * 0.85) * intensity) % 1
      d.x = (d.x - dt * 0.08 + 1) % 1
      const x = d.x * w, y = d.y * h
      ctx.moveTo(x, y)
      ctx.lineTo(x - 4, y + 18 + d.s * 14)
    }
    ctx.stroke()
  }

  drawEmbers(dt) {
    if (!this.emberCtx || !this.emberCanvas) return
    const w = (this.emberCanvas.width = window.innerWidth)
    const h = (this.emberCanvas.height = window.innerHeight)
    const ctx = this.emberCtx
    ctx.clearRect(0, 0, w, h)
    for (const p of this.embers) {
      p.y = (p.y - dt * (0.04 + p.s * 0.08) + 1) % 1
      p.x = (p.x + dt * p.drift + 1) % 1
      ctx.fillStyle = p.s > 1 ? '#ff4a28' : '#ff9138'
      ctx.globalAlpha = 0.25 + p.s * 0.35
      ctx.beginPath()
      ctx.arc(p.x * w, p.y * h, 1.2 + p.s * 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  start() {
    if (!this.root || this.running || this.waitingGate) return
    this.fired.clear()
    this.timers = []
    this.shards = []
    this.root.hidden = false
    this.root.classList.remove('leaving', 'glitch', 'flicker', 'shake')
    document.getElementById('front').hidden = true

    for (const a of ACTS) this.showEl(a.id, a.id === 'act1')
    this.squintImg?.classList.remove('squinting', 'blurred')
    this.squintGhost?.classList.remove('show')
    this.squintBanner?.classList.remove('fade')
    this.showEl('mOffice', false)
    this.showEl('mCorridor', false)
    this.showEl('mBoss', false)
    this.showEl('mStrobe', false)
    this.showEl('s4Logo', false)
    this.showEl('s4Tag', false)
    if (this.bar) this.bar.style.width = '0%'
    const t3 = document.getElementById('act3Text')
    if (t3) { t3.textContent = ''; t3.className = 'introCaption' }

    this.initAudio()
    this.stopVoices()
    window.addEventListener('keydown', this.onKey)

    // If AudioContext is already unlocked (e.g. from Settings -> Replay Intro), roll immediately!
    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.beginTimeline()
      return
    }
    // Otherwise show the subtle one-tap audio unlock gate so desktop & mobile play EVERY clip cleanly
    this.waitingGate = true
    this.showEl('introGate', true)
  }

  async unlockAndRoll() {
    if (!this.waitingGate) return
    this.waitingGate = false
    this.showEl('introGate', false)
    this.initAudio()
    try {
      if (this.audioCtx) {
        if (this.audioCtx.state === 'suspended') await this.audioCtx.resume()
        // Silent 1-sample unlock ping for iOS Safari
        const silent = this.audioCtx.createBuffer(1, 1, 22050)
        const s = this.audioCtx.createBufferSource()
        s.buffer = silent
        s.connect(this.audioCtx.destination)
        s.start(0)
      }
    } catch {}
    // Ensure first clip (act1-skyline) is decoded before rolling so it never drops
    if (!this.buffers.skyline && this.loadPromise) {
      await Promise.race([this.loadPromise, new Promise(r => setTimeout(r, 1500))])
    }
    if (this.root && !this.root.hidden) this.beginTimeline()
  }

  beginTimeline() {
    if (this.running) return
    this.running = true
    this.startTime = performance.now()
    this.startDrone()
    const t3 = document.getElementById('act3Text')
    const playClip = (key) => this.playVoice(key)

    const cues = [
      // Act 1: "squint your eyes" calm optical illusion (0-9.8s)
      { t: 150,   fn: () => { this.calmChord(); this.squintImg?.classList.add('squinting') } },
      { t: 350,   fn: () => { playClip('skyline') } },
      { t: 6000,  fn: () => { this.squintBanner?.classList.add('fade'); this.squintImg?.classList.add('blurred'); this.squintGhost?.classList.add('show') } },
      { t: 6700,  fn: () => { playClip('reveal') } },
      { t: 8600,  fn: () => { this.riser(1.2) } },

      // Act 2: SMASH CUT into corridor chase & teleporting J*B APPLICATION (9.8-21.0s)
      { t: 9800,  fn: () => { this.flash(false, 120); this.screech(0.8, 0.3); this.glitch(240); this.footstep(0.24) } },
      { t: 10100, fn: () => { playClip('act2') } },
      { t: 13200, fn: () => { this.flash(false, 80); this.footstep(0.32); this.impact(0.42); this.glitch(180) } },
      { t: 13650, fn: () => { this.footstep(0.34) } },
      { t: 14100, fn: () => { this.footstep(0.36) } },
      { t: 16000, fn: () => { this.flash(true, 110); this.impact(0.58); this.footstep(0.4); this.glitch(220) } },
      { t: 16400, fn: () => { this.footstep(0.42) } },
      { t: 16800, fn: () => { this.footstep(0.44) } },
      { t: 17200, fn: () => { this.footstep(0.46) } },
      // Right after "don't look back." lands -> FULL JUMPSCARE SLAM!
      { t: 18850, fn: () => { this.flash(true, 180); this.screech(1.15, 0.48); this.paperTear(); this.impact(1.0); this.shake(680); this.glitch(520) } },

      // Act 3: Visual Montage -> Office -> Corridor -> Hiring Manager (21.0-33.8s)
      { t: 21000, fn: () => { this.showEl('mOffice', true); this.flicker() } },
      { t: 21300, fn: () => { playClip('act3') } },
      { t: 25000, fn: () => { this.showEl('mOffice', false); this.showEl('mCorridor', true); this.showEl('mStrobe', true); this.glitch(220); this.impact(0.5) } },
      { t: 28200, fn: () => { this.showEl('mCorridor', false); this.showEl('mStrobe', false); this.showEl('mBoss', true); this.riser(5.4) } },
      { t: 31600, fn: () => {
        this.glitch(280); this.impact(0.7)
        if (t3) { t3.textContent = 'NO EXIT.'; t3.className = 'introCaption show' }
      }},

      // Act 4: Title Slam (33.8-42.0s)
      { t: 33800, fn: () => { this.flash(false, 95); this.impact(1.0); this.glitch(480); this.showEl('s4Logo', true) } },
      { t: 34000, fn: () => { playClip('act4') } },
      { t: 36300, fn: () => { this.showEl('s4Tag', true) } },
    ]

    window.addEventListener('keydown', this.onKey)
    let last = this.startTime
    const tick = (now) => {
      if (!this.running) return
      const elapsed = now - this.startTime
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now

      if (this.bar) this.bar.style.width = Math.min(100, (elapsed / TOTAL_DURATION) * 100) + '%'

      for (const a of ACTS) this.showEl(a.id, elapsed >= a.start && elapsed < a.end)

      if (elapsed >= 9800 && elapsed < 21000) this.renderAct2((elapsed - 9800) / 1000, dt)
      if (elapsed >= 21000 && elapsed < 33800) this.drawRain(dt, elapsed < 28200 ? 0.95 : 0.4)
      if (elapsed >= 33800) this.drawEmbers(dt)

      for (let i = 0; i < cues.length; i++) {
        if (!this.fired.has(i) && elapsed >= cues[i].t) {
          this.fired.add(i)
          cues[i].fn()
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

  stopVoices() {
    if (this.voiceSource) {
      try {
        this.voiceSource.stop()
        this.voiceSource.disconnect()
      } catch {}
      this.voiceSource = null
    }
    for (const a of this.clips) {
      try {
        a.pause()
        a.currentTime = 0
      } catch {}
    }
    this.clips = []
    this.voice = null
  }

  finish() {
    if (!this.running && !this.waitingGate) return
    this.running = false
    this.waitingGate = false
    this.showEl('introGate', false)
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.onKey)
    for (const id of this.timers) clearTimeout(id)
    this.timers = []

    this.stopVoices()
    if (this.drone) {
      try { this.drone.osc.stop() } catch {}
      this.drone = null
    }
    if (this.audioCtx) {
      try { this.audioCtx.close() } catch {}
      this.audioCtx = null
      this.master = null
      this.voiceGain = null
      this.buffers = {}
      this.loadPromise = null
    }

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
