// Procedurally synthesize every sound effect client-side; each gunshot bundles its blast,
// mechanical action, and early room reflections into a single audio buffer.
const TAU = 2 * Math.PI
const RATE = 32000
const rand = () => Math.random() * 2 - 1
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))

class Track {
  constructor(seconds, rate = RATE) {
    this.rate = rate
    this.data = new Float32Array(Math.ceil(seconds * rate))
  }

  // Subtract two one-pole filters to isolate wind, grit, or low-end rumble bands.
  noise(at, length, low, high, level, attack = 0.001, decay = 6) {
    const r = this.rate,
      start = Math.round(at * r)
    const count = Math.min(Math.ceil(length * r), this.data.length - start)
    const fast = 1 - Math.exp((-TAU * high) / r),
      slow = 1 - Math.exp((-TAU * low) / r)
    const fall = Math.exp(-decay / count),
      rise = 1 / (attack * r)
    let a = 0,
      b = 0,
      amp = level / Math.sqrt(fast - slow)
    for (let i = 0; i < count; ++i) {
      const white = rand()
      a += fast * (white - a)
      b += slow * (white - b)
      this.data[start + i] += (a - b) * amp * Math.min(1, i * rise)
      amp *= fall
    }
  }

  tone(at, length, from, to, level, attack = 0.001, decay = 6) {
    const r = this.rate,
      start = Math.round(at * r)
    const count = Math.min(Math.ceil(length * r), this.data.length - start)
    const fall = Math.exp(-decay / count),
      glide = Math.exp(-8 / count)
    let phase = 0,
      bend = from - to
    for (let i = 0; i < count; ++i) {
      phase += (TAU * (to + bend)) / r
      this.data[start + i] += Math.sin(phase) * level * Math.min(1, i / (attack * r))
      level *= fall
      bend *= glide
    }
  }

  metal(at, pitch, level) {
    this.noise(at, 0.046, 1450, 10000, level)
    this.tone(at, 0.055, pitch, pitch * 0.92, level * 0.52)
    this.tone(at, 0.102, pitch * 2.77, pitch * 2.76, level * 0.24)
    this.tone(at, 0.044, 235, 87, level * 0.48)
  }

  // Brief pressure spike with a negative rebound; keep the transient pitch-independent
  // so every shot in full-auto retains a crisp initial crack.
  pressure(at, width, level) {
    const start = Math.round(at * this.rate)
    const period = width * this.rate
    const count = Math.min(Math.ceil(period * 9), this.data.length - start)
    for (let i = 0; i < count; i++) {
      const t = i / period
      this.data[start + i] += level * (1 - t) * Math.exp(-t)
    }
  }

  render(ctx, level) {
    const buffer = ctx.createBuffer(1, this.data.length, this.rate)
    const out = buffer.getChannelData(0)
    for (let i = 0; i < out.length; i++) {
      out[i] = Math.tanh(this.data[i]) * level * Math.min(1, (out.length - 1 - i) / 120)
    }
    return buffer
  }
}

const weapons = {
  pen: { length: 0.45, level: 0.56, echo: 0.045 },
  stapler: { length: 0.78, level: 0.72, echo: 0.115 },
  nailgun: { length: 0.64, level: 0.66, echo: 0.072 },
  laptop: { length: 0.85, level: 0.72, echo: 0.115 },
  ruler: { length: 1.05, level: 0.74, echo: 0.145 },
}

function shot(ctx, name) {
  const { length, level, echo } = weapons[name] || weapons.pen
  const s = new Track(length)
  const pitch = 1 + 0.055 * rand()
  if (name === 'pen') {
    // Crisp pneumatic spring dart thwip + metallic click!
    s.metal(0, 2600 * pitch, 0.42)
    s.noise(0.001, 0.045, 2200, 9800, 1.4, 0.0004)
    s.tone(0.002, 0.065, 880, 260 * pitch, 0.55)
    s.metal(0.032, 3400 * pitch, 0.30)
  } else if (name === 'stapler') {
    // Heavy industrial staple shotgun KA-BOOM-CHUNK!
    s.pressure(0.001, 0.0009 / pitch, 2.9)
    s.metal(0, 1650 * pitch, 0.72)
    s.noise(0.001, 0.12, 420, 8200, 1.9, 0.0003)
    s.tone(0.002, 0.14, 340, 74 * pitch, 1.15)
    s.noise(0.012, 0.22, 180, 2600, 1.05)
    s.metal(0.065, 1180 * pitch, 0.58)
    s.noise(0.08, 0.09, 480, 3200, 0.65, 0.012)
  } else if (name === 'ruler') {
    // High-velocity precision Laser Ruler sniper crack + laser whine
    s.pressure(0.001, 0.0006 / pitch, 3.1)
    s.metal(0, 3200 * pitch, 0.55)
    s.tone(0.001, 0.16, 2200, 180 * pitch, 0.75)
    s.noise(0.001, 0.14, 1400, 13000, 1.8, 0.0002)
    s.tone(0.004, 0.28, 190, 58 * pitch, 1.1)
    s.noise(0.012, 0.26, 240, 2400, 0.9)
  } else if (name === 'nailgun') {
    // Heavy pneumatic THWACK-hiss nail driver
    s.pressure(0.001, 0.0007 / pitch, 2.4)
    s.metal(0, 1480 * pitch, 0.55)
    s.noise(0.001, 0.085, 650, 9200, 1.6, 0.0003)
    s.tone(0.002, 0.09, 290, 88 * pitch, 0.95)
    s.noise(0.015, 0.14, 1800, 6800, 0.52, 0.004)
    s.metal(0.045, 920 * pitch, 0.42)
  } else if (name === 'laptop') {
    // Electronic whir + bright ZAP-WHOOSH optical disk launch
    s.tone(0.001, 0.18, 420, 1680 * pitch, 0.48)
    s.tone(0.002, 0.16, 1280, 190 * pitch, 0.68)
    s.noise(0.004, 0.22, 950, 11500, 1.1, 0.002)
    s.metal(0.05, 2100 * pitch, 0.38)
  } else if (name === 'pistol') {
    // Crisp pistol crack followed by the slide cycling back and locking forward.
    s.pressure(0.001, 0.00055 / pitch, 2.4)
    s.pressure(0.005, 0.00125 / pitch, -1.75)
    s.noise(0.001, 0.042, 1850, 12200, 1.78, 0.00035)
    s.noise(0.002, 0.109, 320, 4600, 1.15)
    s.tone(0.002, 0.058, 535, 142 * pitch, 0.72)
    s.tone(0.006, 0.136, 179, 105 * pitch, 0.76)
    s.noise(0.009, 0.183, 142, 685, 0.85)
    s.noise(0.017, 0.12, 660, 7860, 0.64, 0.003)
    s.metal(0.029, 2280 * pitch, 0.53)
    s.noise(0.044, 0.083, 630, 4140, 0.51, 0.026, 3.6)
    s.metal(0.088, 1290 * pitch, 0.63)
    s.metal(0.094, 735 * pitch, 0.33)
  } else if (name === 'rifle') {
    // Fit both the bolt clack and mid-range punch inside one rapid-fire cycle.
    s.pressure(0.001, 0.00072 / pitch, 2.65)
    s.pressure(0.004, 0.00153 / pitch, -1.96)
    s.noise(0.001, 0.045, 1210, 10900, 1.71, 0.00025)
    s.noise(0.002, 0.124, 580, 3860, 1.45)
    s.tone(0.002, 0.066, 355, 188 * pitch, 0.67)
    s.tone(0.004, 0.127, 162, 78 * pitch, 1.13)
    s.noise(0.005, 0.171, 78, 510, 1.07)
    s.noise(0.019 + 0.002 * rand(), 0.103, 440, 6880, 0.92, 0.002)
    s.metal(0.032, 1870 * pitch, 0.34)
    s.noise(0.035, 0.052, 370, 2950, 0.62, 0.008)
    s.metal(0.059, 880 * pitch, 0.49)
    s.metal(0.066, 2040 * pitch, 0.24)
  } else if (name === 'smg') {
    // Tight high-mid snap paired with a snappy, lightweight bolt action.
    s.pressure(0.001, 0.00042 / pitch, 1.82)
    s.noise(0, 0.043, 1510, 11300, 1.48, 0.00025)
    s.noise(0.002, 0.072, 470, 3570, 1.37)
    s.tone(0.003, 0.067, 316, 125 * pitch, 0.93)
    s.metal(0.022, 2580 * pitch, 0.33)
    s.metal(0.043, 1060 * pitch, 0.53)
  } else if (name === 'lmg') {
    // Dual heavy thumps combined with a metallic ammo-belt rattle.
    s.pressure(0.001, 0.00094 / pitch, 2.81)
    s.pressure(0.006, 0.00164 / pitch, -2.11)
    s.noise(0, 0.059, 950, 9100, 1.62, 0.0003)
    s.noise(0.003, 0.17, 360, 2310, 1.58)
    s.tone(0.004, 0.163, 226, 63 * pitch, 1.28)
    s.noise(0.008, 0.24, 60, 445, 1.39)
    s.metal(0.022, 1460 * pitch, 0.49)
    s.metal(0.053, 605 * pitch, 0.7)
    s.metal(0.065, 2210 * pitch, 0.37)
  } else if (name === 'sniper') {
    // High-velocity crack over deep bass thunder, ending with a bolt lock.
    s.pressure(0.001, 0.00045 / pitch, 3.36)
    s.pressure(0.006, 0.002 / pitch, -2.13)
    s.noise(0, 0.053, 2400, 13200, 2.24, 0.0001)
    s.noise(0.003, 0.184, 320, 4120, 1.91)
    s.tone(0.006, 0.213, 360, 54 * pitch, 1.16)
    s.noise(0.023, 0.75, 38, 510, 1.41, 0.02)
    s.metal(0.314, 1180 * pitch, 0.54)
    s.noise(0.331, 0.261, 422, 4690, 0.6, 0.058, 3.5)
    s.metal(0.6, 670 * pitch, 0.74)
  } else if (name === 'revolver') {
    s.pressure(0.002, 0.00104 / pitch, 2.7)
    s.noise(0.003, 0.075, 1140, 9440, 1.94)
    s.noise(0.006, 0.174, 270, 2070, 1.51)
    s.tone(0.004, 0.22, 290, 85 * pitch, 1.26)
    s.tone(0.008, 0.28, 870 * pitch, 803 * pitch, 0.28)
    s.metal(0.188, 1220 * pitch, 0.46)
    s.metal(0.226, 2110 * pitch, 0.39)
  } else if (name === 'plasma') {
    // Ascending capacitor whine collapsing into three detuned plasma sweeps.
    s.tone(0, 0.028, 190, 1740 * pitch, 0.5, 0.009, 2.7)
    s.noise(0.01, 0.144, 1510, 9690, 1.13)
    s.pressure(0.014, 0.00121, 2.04)
    for (const ratio of [1, 1.017, 1.5])
      s.tone(0.013, 0.28, 1570 * pitch * ratio, 104 * ratio, 0.38, 0.002, 4.6)
    s.tone(0.018, 0.27, 164, 62, 0.85)
    s.noise(0.041, 0.53, 450, 5710, 0.76, 0.013)
  } else {
    // Wide shotgun boom with long decay; sync two mechanical clicks to the pump stroke.
    s.pressure(0.001, 0.00114 / pitch, 2.46)
    s.pressure(0.006, 0.00219 / pitch, -1.84)
    s.noise(0.001, 0.089, 910, 9900, 1.56, 0.0005)
    s.noise(0.004, 0.225, 160, 2770, 1.32)
    s.tone(0.002, 0.172, 216, 72 * pitch, 1.21)
    s.tone(0.017, 0.31, 95, 51 * pitch, 0.97, 0.007)
    s.noise(0.012, 0.38, 45, 445, 1.3, 0.006)
    s.noise(0.024, 0.254, 425, 5420, 0.79, 0.004)
    s.noise(0.053, 0.213, 80, 3130, 0.71, 0.008)
    s.noise(0.152, 0.176, 340, 3920, 0.42, 0.057, 3.1)
    s.metal(0.25, 1150 * pitch, 0.74)
    s.noise(0.322, 0.163, 540, 4840, 0.48, 0.081, 2.9)
    s.metal(0.447, 687 * pitch, 0.88)
    s.metal(0.461, 1530 * pitch, 0.41)
  }
  // Keep the direct blast centered while bouncing filtered wall echoes from left
  // and right at slightly varied delays per shot variation.
  const buffer = ctx.createBuffer(2, s.data.length, RATE)
  const early = echo * (0.74 + 0.1 * rand())
  const late = echo * (1.51 + 0.17 * rand())
  const bounce = 0.38 + 0.032 * rand()
  for (let c = 0; c < 2; c++) {
    const side = c ? 1 : -1
    const a = Math.round((early + side * 0.003) * RATE)
    const b = Math.round((late - side * 0.007) * RATE)
    const out = buffer.getChannelData(c)
    // Split high and low frequencies into separate diffusion tails after the first bounce,
    // rolling off highs faster so distant echoes fade into low rumble.
    const air = new Track(length)
    air.noise(early, length * 0.63, 490, 5100, 0.32, 0.022)
    air.noise(late, length - late, 59, 1290, 0.34, 0.034)
    if (!['shotgun', 'revolver', 'plasma'].includes(name)) {
      const ring = c ? 0.11 : 0.048
      air.metal(bounce, 3070 * pitch, ring)
      air.metal(bounce + 0.082, 3740 * pitch, ring * 0.44)
    }
    const end = Math.floor(RATE * echo)
    let wall = 0,
      distant = 0
    for (let i = 0; i < out.length; i++) {
      wall += 0.31 * ((i >= a && i < a + end ? s.data[i - a] : 0) - wall)
      distant += 0.13 * ((i >= b && i < b + end ? s.data[i - b] : 0) - distant)
      const sample = s.data[i] + wall * (0.21 - side * 0.05) + distant * (0.14 + side * 0.032)
      out[i] = Math.tanh(sample + air.data[i]) * level * Math.min(1, (out.length - 1 - i) / 120)
    }
  }
  return buffer
}

// Blend raspy vocal pulses, breath noise, and three shifting formant filters;
// pitch jitter and subharmonics prevent it from sounding like a clean synth tone.
function creature(ctx, name, pitch) {
  const bark = name === 'snarl',
    dying = name === 'death'
  const duration = bark ? 0.62 : dying ? 1.05 : 1.86
  const s = new Track(duration)
  const poles = [72, 118, 228].map(bw => Math.exp((-Math.PI * bw) / RATE))
  const prev = [0, 0, 0],
    older = [0, 0, 0],
    resonance = [0, 0, 0]
  let phase = 0,
    jitter = 1,
    air = 0
  for (let i = 0; i < s.data.length; i++) {
    const t = i / RATE,
      p = t / duration
    const open = Math.sin(Math.PI * Math.pow(p, bark ? 0.45 : 0.76))
    const tension = dying ? 1 - p : open + 0.1 * Math.sin(23 * t + 1)
    const base = pitch * (dying ? 1.78 - p * 1.35 : 1)
    const f = base * (0.78 + (bark ? 0.48 : 0.2) * tension + 0.055 * Math.sin(39 * t))
    phase += (f * jitter) / RATE
    if (phase >= 1) {
      phase -= 1
      jitter = 1 + 0.26 * rand()
    }
    const pulse = (2 * phase - 1) * (1 + 0.57 * Math.sin(160 * t + 6 * Math.sin(16 * t)))
    air += 0.38 * (rand() - air)
    const source = 0.82 * pulse + (bark ? 3.08 : 2.45) * air
    if (!(i % 32)) {
      resonance[0] = 410 + 260 * tension
      resonance[1] = 980 + (bark ? 650 : 280) * open
      resonance[2] = 2120 + 238 * Math.sin(t * 7)
      for (let j = 0; j < 3; j++) {
        resonance[j] = 2 * poles[j] * Math.cos((TAU * resonance[j]) / RATE)
      }
    }
    let signal = 0.19 * source
    for (let j = 0; j < 3; j++) {
      const y = source * (1 - poles[j]) + resonance[j] * prev[j] - poles[j] ** 2 * older[j]
      older[j] = prev[j]
      prev[j] = y
      signal += y * (j === 0 ? 1.28 : 1.84)
    }
    const env = Math.min(1, t / (bark ? 0.026 : 0.135)) * (1 - p) ** 0.82
    s.data[i] = signal * env * (0.68 + 0.32 * Math.sin(31 * t + 4 * Math.sin(23 * t))) * 0.46
  }
  s.noise(0, duration, 510, 5180, dying ? 0.68 : 0.29, dying ? 0.31 : 0.08, dying ? 2.7 : 3.7)
  return s.render(ctx, bark ? 0.64 : 0.43)
}

function* buildBank(ctx, bank) {
  function add(name, length, level, fill) {
    const s = new Track(length)
    fill(s)
    bank[name] = s.render(ctx, level)
  }
  for (const name of Object.keys(weapons)) {
    bank[name] = []
    for (let i = 0; i < 4; i++) {
      bank[name].push(shot(ctx, name))
      yield
    }
  }
  for (const name of ['groan', 'snarl', 'death']) {
    bank[name] = []
    for (const f of [58, 81]) {
      bank[name].push(creature(ctx, name, f))
      yield
    }
  }
  for (const name of ['step', 'run']) {
    const run = name === 'run'
    add(name, 0.34, run ? 0.53 : 0.42, s => {
      s.tone(0.004, 0.149, run ? 140 : 113, 48, 0.64)
      s.noise(0, 0.19, 62, 450, 0.89, 0.011)
      s.noise(0, 0.17, 850, 7100, 0.26, 0.021)
      s.noise(0.074, 0.26, 350, 3500, 0.27, 0.034)
      for (let i = 0; i < 13; i++) s.noise(0.01 + Math.random() * 0.132, 0.029, 1300, 8100, 0.16)
      if (run) s.metal(0.146, 1090, 0.15)
    })
  }
  add('slash', 0.38, 0.68, s => {
    s.noise(0, 0.32, 130, 2900, 1.26, 0.075, 4)
    s.noise(0.065, 0.18, 2200, 11600, 0.48, 0.024)
    s.tone(0.069, 0.25, 340, 65, 0.41)
  })
  // Crisp tearing/ripping paper shatter when a flying Job Application dies!
  add('paperTear', 0.42, 0.88, s => {
    s.noise(0.0, 0.14, 1800, 9200, 1.55, 0.004)
    s.noise(0.04, 0.18, 1200, 7400, 1.35, 0.008)
    s.noise(0.09, 0.22, 900, 6200, 1.05, 0.012)
    s.noise(0.02, 0.08, 2600, 11500, 0.85, 0.002)
  })
  // Deep booming Juggernaut Hiring Manager ROAR when spawning or entering Phase 2!
  add('bossRoar', 1.35, 1.0, s => {
    s.tone(0.0, 1.15, 118, 42, 1.35)
    s.tone(0.04, 1.08, 175, 58, 0.95)
    s.tone(0.08, 0.95, 84, 34, 1.15)
    s.noise(0.02, 1.12, 160, 1450, 1.45, 0.08, 3.2)
    s.noise(0.08, 0.85, 420, 2600, 0.92, 0.12, 2.4)
  })
  // Wait 36 ms so the gunshot transient stays clear, and keep hitmarkers dry
  // so reverb never blurs rapid consecutive hits.
  for (const name of ['hit', 'critical']) {
    const critical = name === 'critical'
    add(name, critical ? 0.155 : 0.099, critical ? 0.57 : 0.48, s => {
      s.noise(0.036, 0.027, 1340, 8900, 0.8, 0.0006)
      s.tone(0.036, 0.033, 1380, 670, 0.43)
      s.noise(0.043, 0.049, 505, 2400, 0.6)
      s.noise(0.046, 0.021, 3110, 10700, 0.54)
      if (critical) {
        s.tone(0.045, 0.097, 2480, 2170, 0.52)
        s.tone(0.051, 0.089, 3220, 3040, 0.32)
      }
    })
  }
  add('lowAmmo', 0.23, 0.38, s => {
    s.tone(0.065, 0.075, 1175, 1175, 0.54, 0.004, 4)
    s.tone(0.152, 0.076, 784, 784, 0.52, 0.004, 4)
  })
  for (const name of ['head', 'hurt']) {
    const heavy = name === 'hurt'
    add(name, heavy ? 0.68 : 0.34, heavy ? 0.86 : 0.66, s => {
      s.noise(0, 0.23, 82, 1150, 1.8)
      s.tone(0, heavy ? 0.56 : 0.18, 190, heavy ? 38 : 62, 1.12)
      for (let i = 0; i < 8; ++i) s.noise(i * 0.012, 0.04, 1000, 7000, 0.54)
      if (heavy) s.noise(0.057, 0.616, 28, 230, 0.83, 0.029)
      if (name === 'head') {
        s.metal(0.024, 2380, 0.62)
        s.tone(0.034, 0.26, 3210, 2960, 0.225)
      }
    })
  }
  add('plate', 0.76, 0.48, s => {
    s.metal(0.038, 1850, 0.45)
    for (const hz of [682, 1180, 1825, 3350])
      s.tone(0.04, 0.64, hz, hz * 0.996, 0.24)
  })
  add('inspect', 0.55, 0.51, s => {
    // Subtle glove friction, cloth rustle, and sling swivel clink.
    s.noise(0, 0.31, 180, 2240, 0.43, 0.061, 3.8)
    s.noise(0.039, 0.27, 1490, 10500, 0.23, 0.043, 4)
    s.metal(0.128, 1040, 0.33)
    s.metal(0.149, 2170, 0.21)
    s.noise(0.208, 0.34, 290, 4200, 0.44, 0.083, 4.1)
    s.metal(0.327, 791, 0.32)
  })
  add('reload', 0.99, 0.58, s => {
    s.metal(0, 1420, 0.84)
    s.noise(0.045, 0.18, 420, 3900, 0.47, 0.023)
    s.metal(0.129, 760, 0.56)
    s.noise(0.29, 0.39, 200, 3200, 0.43, 0.071, 4.1)
    s.metal(0.65, 940, 0.67)
    s.metal(0.756, 620, 1.15)
  })
  add('rack', 0.309, 0.65, s => {
    s.metal(0, 1770, 0.78)
    s.noise(0.013, 0.174, 470, 5400, 0.72, 0.021)
    s.metal(0.132, 840, 1.1)
    s.metal(0.156, 1580, 0.42)
  })
  add('dry', 0.14, 0.52, s => s.metal(0, 1260, 0.99))
  add('flashlight', 0.17, 0.41, s => {
    s.metal(0, 1190, 0.79)
    s.metal(0.046, 2240, 0.69)
  })
  add('hover', 0.081, 0.21, s => s.metal(0, 840, 0.72))
  add('fail', 0.34, 0.42, s => {
    for (const t of [0, 0.122]) s.tone(t, 0.21, 200, 132, 0.79)
  })
  add('pickup', 0.49, 0.43, s => {
    s.metal(0, 870, 0.66)
    s.tone(0, 0.27, 540, 550, 0.58)
    s.tone(0.07, 0.41, 820, 825, 0.46)
  })
  add('buy', 0.84, 0.51, s => {
    s.metal(0, 930, 0.97)
    s.metal(0.096, 1580, 0.59)
    for (const [j, f] of [392, 587, 784].entries()) s.tone(0.07 * j, 0.68, f, f, 0.41, 0.009)
  })
  yield
  // Sync each Mystery Box tick to the reel spin rate so clicks never overlap.
  add('boxOpen', 0.82, 0.6, s => {
    s.metal(0, 817, 0.84)
    s.metal(0.067, 1730, 0.61)
    s.tone(0.075, 0.32, 129, 66, 0.88)
    s.noise(0.087, 0.63, 150, 3400, 0.72, 0.11, 3.8)
    s.tone(0.094, 0.65, 98, 294, 0.42, 0.09, 4.7)
  })
  add('boxSpin', 0.087, 0.38, s => {
    s.metal(0, 1580, 0.64)
    s.tone(0.007, 0.074, 530, 390, 0.51)
  })
  add('boxWin', 1.42, 0.52, s => {
    s.metal(0, 1020, 0.72)
    s.noise(0.014, 0.59, 680, 7300, 0.39, 0.053)
    for (const [i, hz] of [294, 440, 587, 740, 988].entries()) {
      const onset = i * 0.068
      s.tone(onset, 1.12, hz * 1.012, hz, 0.35, 0.008)
      s.tone(onset, 0.44, hz * 2.76, hz * 2.74, 0.11)
    }
  })
  add('boxClose', 0.51, 0.55, s => {
    s.noise(0, 0.23, 210, 2150, 0.83, 0.072, 3.7)
    s.tone(0.085, 0.37, 184, 47, 1.2)
    s.noise(0.085, 0.27, 54, 760, 1.21)
    s.metal(0.093, 621, 0.73)
    s.metal(0.165, 1012, 0.36)
  })
  yield
  for (const name of ['wave', 'end']) {
    const end = name === 'end'
    add(name, 3.54, 0.69, s => {
      s.noise(0, 2.3, 32, 300, 1.03)
      s.tone(0, 1.58, 117, 41, 0.87)
      for (const f of [73.42, 109.9, 146.83, 147.45, 220.1, 312.4]) {
        s.tone(0.09, 3.4, f, f * (end ? 0.59 : 1.013), 0.25, end ? 0.14 : 0.37, 4.9)
      }
      s.metal(0, 378, 0.54)
    })
    yield
  }
  for (const name of ['explosion', 'thunder']) {
    const storm = name === 'thunder'
    add(name, 4.2, storm ? 0.61 : 0.98, s => {
      s.noise(0, 0.47, 300, storm ? 1800 : 8800, 1.64, 0.004)
      s.tone(0, 0.98, 155, 34, storm ? 0.38 : 1.65)
      for (let j = 0; j < 7; ++j) {
        s.noise(j * 0.17, 2.9, 28, 327 - j * 36, 1.6 / (1 + j * 0.45), 0.024 + j * 0.036)
      }
    })
    yield
  }
  add('boss', 3.2, 0.79, s => {
    s.noise(0, 2.8, 24, 510, 1.5, 0.012)
    for (const f of [54, 81, 109, 136, 162, 217, 267, 341]) {
      s.tone(0.02, 3.1, f * 1.41, f, 0.255, 0.18, 4)
      s.tone(0.49, 2.45, f * 1.07, f * 0.76, 0.23, 0.16, 5)
    }
    s.metal(0, 450, 0.67)
  })
  add('alarm', 1.87, 0.48, s => {
    for (const t of [0, 0.56, 1.12]) {
      for (const f of [441, 447, 882, 1323]) s.tone(t, 0.7, f * 0.8, f, 0.35, 0.036, 3.2)
      s.noise(t, 0.38, 900, 4200, 0.12)
    }
  })
  add('shockwave', 1.82, 0.93, s => {
    s.tone(0, 0.68, 283, 32, 1.65)
    s.tone(0.038, 1.25, 117, 41, 1.16)
    s.noise(0, 0.25, 1030, 10300, 1.47)
    s.noise(0.015, 1.68, 42, 1160, 1.34, 0.051)
    s.noise(0.11, 1.6, 250, 6330, 0.57, 0.15)
  })
  yield
  add('rescue', 2.6, 0.68, s => {
    // Radio static burst followed by an evacuation ping and a warm chord.
    s.noise(0, 0.41, 690, 3520, 0.52)
    for (const t of [0.09, 0.29, 0.6]) {
      s.tone(t, 0.42, 884, 880, 0.31)
      s.tone(t + 0.06, 0.46, 1316, 1318, 0.26)
    }
    for (const f of [110, 165, 220, 330, 493.88]) s.tone(0.25, 2.32, f * 0.98, f, 0.21, 0.22, 4)
  })
  add('victory', 5.3, 0.72, s => {
    s.noise(0, 3.6, 28, 380, 1.1)
    for (const [i, f] of [146.83, 220, 293.66, 369.99, 440, 587.33, 659.25].entries()) {
      const start = 0.14 * i
      s.tone(start, 5.22 - start, f * 0.997, f, 0.22, 0.143, 4.3)
      s.tone(start, 5.22 - start, f * 0.501, f * 0.503, 0.16, 0.43, 4.3)
      s.tone(start, 1.94, f * 2.003, f * 2, 0.085, 0.011)
    }
  })
  add('choose', 0.68, 0.47, s => {
    s.metal(0, 1030, 0.73)
    s.tone(0.028, 0.4, 493, 494, 0.53)
    s.tone(0.092, 0.57, 742, 740, 0.41)
  })
  yield
  bank.rotor = rotorLoop(ctx)
  yield
  return yield* wind(ctx)
}

// Four rotor blades per revolution: align blade slaps, air wash, and turbine hum
// to exact integer cycles so the loop seam is seamless.
function rotorLoop(ctx) {
  const rate = 16000,
    length = rate * 4
  const buffer = ctx.createBuffer(1, length, rate),
    data = buffer.getChannelData(0)
  const s = new Track(4, rate)
  s.noise(0, 4, 66, 420, 0.68, 0.001, 0)
  s.noise(0, 4, 270, 3800, 0.31, 0.001, 0)
  for (let i = 0; i < length; ++i) {
    const t = (TAU * i) / length
    const shaft = t * 19 + 0.025 * Math.sin(t * 3)
    const pulse = (0.5 + 0.5 * Math.cos(shaft * 4)) ** 2
    const slap = Math.sin(shaft * 12) + 0.42 * Math.sin(shaft * 8)
    const whine = Math.sin(t * 4780 + Math.sin(t * 5) * 2)
    const engine =
      0.22 * Math.sin(shaft * 11 + 0.34 * Math.sin(shaft * 2)) +
      0.18 * Math.sin(t * 319 + Math.sin(t * 3) * 6)
    const wash = s.data[i] * Math.min(1, (length - i) / 160)
    data[i] =
      0.25 *
      (wash * (0.68 + pulse * 0.79) +
        0.046 * whine +
        engine +
        (0.12 + pulse * (0.34 + 0.29 * Math.sin(shaft))) * slap)
  }
  return buffer
}

function* wind(ctx) {
  const rate = 16000,
    seconds = 23
  const buffer = ctx.createBuffer(2, rate * seconds, rate)
  for (let c = 0; c < 2; ++c) {
    const s = new Track(seconds + 1, rate)
    s.noise(0, seconds + 1, 35, 430, 0.145, 0.01, 0)
    s.noise(0, seconds + 1, 530, 4900, 0.033, 0.01, 0)
    yield
    for (const start of [0.3, 4.7, 11.6, 15.1]) {
      s.noise(start + c * 0.2, 7, 180, 1220, 0.13, 1.75, 4.6)
    }
    yield
    const out = buffer.getChannelData(c)
    for (let i = 0; i < out.length; ++i) {
      const t = i / rate,
        phase = (TAU * t) / seconds
      const blend = Math.min(1, t)
      const rush = s.data[i] * blend + (t < 1 ? s.data[i + out.length] * (1 - blend) : 0)
      const gust = 0.7 + 0.28 * Math.sin(3 * phase + c * 0.37) + 0.17 * Math.sin(7 * phase)
      const wire = Math.sin(phase * 7820 + 9 * Math.sin(5 * phase + c * 0.4))
      out[i] = 0.52 * rush * gust + wire * 0.011 * gust ** 3 + 0.016 * Math.sin(TAU * t * (50 + c / seconds))
      if (!(i % 81920)) yield
    }
  }
  return buffer
}

// Shared short concrete reverb impulse used by all 3D world sound sources.
function reverb(ctx) {
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.33), ctx.sampleRate)
  for (let c = 0; c < 2; ++c) {
    const out = impulse.getChannelData(c)
    let low = 0
    for (let i = Math.floor(ctx.sampleRate * 0.034); i < out.length; ++i) {
      low += 0.47 * (rand() - low)
      out[i] = low * Math.exp((-6.3 * i) / out.length)
    }
  }
  const room = ctx.createConvolver()
  room.buffer = impulse
  return room
}

export class Sound {
  constructor() {
    this.level = 0.75
    this.paused = false
    this.rotorLevel = 0
    this.last = {}
    this.take = {}
    this.bank = {}
    // Pre-bake audio buffers in small chunks during the menu screen before audio unlocks.
    if (typeof requestIdleCallback === 'function' && typeof AudioBuffer === 'function') {
      this.prep = buildBank(
        {
          createBuffer: (numberOfChannels, length, sampleRate) =>
            new AudioBuffer({ numberOfChannels, length, sampleRate }),
        },
        this.bank
      )
      const warm = deadline => {
        if (!this.ambient && !this.prepare(deadline)) requestIdleCallback(warm)
      }
      requestIdleCallback(warm)
    }
  }

  prepare(deadline) {
    do {
      const result = this.prep.next()
      if (result.done) {
        this.ambient = result.value
        this.prep = null
        return true
      }
    } while (!deadline || deadline.timeRemaining() > 8)
    return false
  }

  start() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      const ctx = (this.ctx = new Audio({ latencyHint: 'interactive' }))
      this.master = ctx.createGain()
      this.master.gain.value = this.level
      this.bus = ctx.createGain()
      const wet = ctx.createGain(),
        limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -9
      limiter.knee.value = 8
      limiter.ratio.value = 9
      limiter.attack.value = 0.002
      limiter.release.value = 0.19
      wet.gain.value = 0.4
      this.direct = limiter
      this.bus.connect(reverb(ctx)).connect(wet).connect(limiter)
      this.bus.connect(limiter).connect(this.master).connect(ctx.destination)
      if (!this.ambient) {
        this.prep ||= buildBank(ctx, this.bank)
        this.prepare()
      }
      const air = ctx.createBufferSource()
      air.buffer = this.ambient
      air.loop = true
      air.connect(limiter)
      air.start()
      this.rotorGain = ctx.createGain()
      this.rotorGain.gain.value = this.rotorLevel
      const loop = ctx.createBufferSource()
      loop.buffer = this.bank.rotor
      loop.loop = true
      loop.connect(this.rotorGain).connect(limiter)
      loop.start()
    }
    this.pause(false)
  }

  pause(paused) {
    this.paused = paused
    if (!this.ctx) return
    clearTimeout(this.timer)
    this.volume(this.level)
    if (paused) {
      this.timer = setTimeout(() => this.ctx.suspend().catch(() => {}), 125)
    } else {
      this.ctx.resume().catch(() => {})
    }
  }

  volume(value) {
    this.level = clamp(value, 0, 1)
    if (!this.ctx) return
    const gain = this.master.gain
    gain.cancelScheduledValues(this.ctx.currentTime)
    gain.setTargetAtTime(this.paused ? 0 : this.level, this.ctx.currentTime, 0.02)
  }

  rotor(level) {
    level = clamp(level, 0, 1)
    if (level === this.rotorLevel) return
    this.rotorLevel = level
    if (!this.rotorGain) return
    const { gain } = this.rotorGain
    gain.cancelScheduledValues(this.ctx.currentTime)
    gain.setTargetAtTime(level, this.ctx.currentTime, 0.14)
  }

  play(name, pan = 0, gain = 1) {
    const ctx = this.ctx
    if (!ctx || this.paused || gain <= 0 || !this.level || !this.bank[name]) return
    // Multiple shotgun pellets or zombie attacks can trigger in the exact same frame.
    const now = ctx.currentTime
    const dt = now - (this.last[name] ?? -1)
    if (dt < (name === 'groan' || name === 'snarl' ? 0.16 : 0.022)) return
    if (name === 'lowAmmo' && dt < 0.45) return
    this.last[name] = now
    const sample = this.bank[name],
      source = ctx.createBufferSource()
    const mix = ctx.createGain(),
      panner = ctx.createStereoPanner()
    if (weapons[name]) {
      // Pick a different variation index so rapid fire never repeats the same sample twice.
      const jump = 1 + Math.floor(Math.random() * (sample.length - 1))
      this.take[name] = ((this.take[name] ?? -1) + jump) % sample.length
      source.buffer = sample[this.take[name]]
      source.playbackRate.value = 1 + 0.018 * rand()
      // Blend out the previous tail on rapid shots so at most two tails overlap at once.
      const previous = this.report
      if (previous && previous.end > now) {
        previous.gain.setTargetAtTime(0, now, 0.009)
        previous.source.stop(now + 0.045)
      }
      this.report = { source, gain: mix.gain, end: now + source.buffer.duration / source.playbackRate.value }
      if (dt < 0.16) gain *= 0.9
    } else {
      source.buffer = Array.isArray(sample) ? sample[Math.random() < 0.5 ? 0 : 1] : sample
      const spread = ['step', 'run', 'groan', 'snarl', 'death', 'hurt'].includes(name) ? 0.135 : 0.042
      source.playbackRate.value = 1 + spread * rand()
    }
    const feedback = name === 'hit' || name === 'critical' || name === 'lowAmmo'
    mix.gain.value = gain
    panner.pan.value = clamp(pan, -1, 1)
    source
      .connect(mix)
      .connect(panner)
      .connect(feedback ? this.direct : this.bus)
    source.start()
  }
}
