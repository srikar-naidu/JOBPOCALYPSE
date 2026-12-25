/**
 * JOBPOCALYPSE — Realistic Gritty Office Weapon 3D Viewmodels
 *
 * Worn, grounded industrial PBR materials (brushed metal, gunmetal, scratched ochre,
 * olive-drab, antique brass, vulcanized rubber) — zero cartoonish flat colors:
 *  1. pen     — Pen Piercer (precision dart pen, brushed titanium, antique brass collar, emerald catch)
 *  2. stapler — Heavy Industrial Staple Shotgun (weathered ochre & parkerized steel, multi-pellet blast)
 *  3. nailgun — Drum-Fed Nailgun (scratched safety-ochre steel, gunmetal alloy, dark coiled nails)
 *  4. laptop  — Ruggedized Cyber-Deck Disk Shooter (matte olive-drab armor, rubber bumpers, amber CRT)
 *  5. ruler   — Laser Ruler Sniper (etched aluminum architect ruler rail, brass protractor, red laser optic)
 */
import * as T from 'three'

const { PI } = Math
const half = PI / 2

// Simple deterministic PRNG for reproducible surface scratches & grime
let _seed = 1337
const rand = () => (_seed = (Math.imul(_seed, 1664525) + 1013904223) >>> 0) / 4294967296

function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(repeatX, repeatY)
  t.anisotropy = 4
  return t
}

/** Procedural worn brushed/scratched metal surface map */
function wornMetalTex(baseHex, scratchHex, grimeAlpha = 0.28) {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex
    ctx.fillRect(0, 0, w, h)
    // Brushed directional grain
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)'
      ctx.fillRect(0, rand() * h, w, 1)
    }
    // Oil smudges / grime blotches
    for (let i = 0; i < 28; i++) {
      const x = rand() * w, y = rand() * h, r = 14 + rand() * 44
      const g = ctx.createRadialGradient(x, y, 2, x, y, r)
      g.addColorStop(0, `rgba(14,13,12,${grimeAlpha})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill()
    }
    // Edge wear & fine scratches
    ctx.strokeStyle = scratchHex
    ctx.lineWidth = 1
    for (let i = 0; i < 48; i++) {
      ctx.globalAlpha = 0.14 + rand() * 0.25
      const x = rand() * w, y = rand() * h
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (rand() - 0.5) * 34, y + (rand() - 0.5) * 10)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  })
}

/** Etched aluminum architect's ruler markings for the Laser Ruler sniper */
function rulerMarkingsTex() {
  return canvasTex(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#8b9298'
    ctx.fillRect(0, 0, w, h)
    // Brushed finish
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
      ctx.fillRect(0, rand() * h, w, 1)
    }
    // Dark etched ruler ticks & numbers
    ctx.fillStyle = '#181c20'
    for (let x = 8; x < w; x += 6) {
      const idx = Math.round((x - 8) / 6)
      const th = idx % 10 === 0 ? 28 : idx % 5 === 0 ? 18 : 11
      ctx.fillRect(x, 0, idx % 10 === 0 ? 2 : 1, th)
      if (idx % 10 === 0 && idx > 0) {
        ctx.font = 'bold 14px monospace'
        ctx.fillText(String(idx / 10), x + 3, 44)
      }
    }
  })
}

/** Rich weathered walnut wood-grain texture with subtle oil sheen */
function walnutTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5a3922'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 240; i++) {
      const dark = rand() > 0.45
      ctx.fillStyle = dark ? 'rgba(28, 16, 8, 0.24)' : 'rgba(128, 86, 48, 0.16)'
      ctx.fillRect(0, rand() * h, w, 1 + rand() * 3)
    }
    // Checkered diamond grain strip overlay on lower-left region
    for (let i = 0; i < 24; i++) {
      const x = rand() * w, y = rand() * h, r = 10 + rand() * 32
      const g = ctx.createRadialGradient(x, y, 2, x, y, r)
      g.addColorStop(0, 'rgba(24, 14, 7, 0.22)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill()
    }
  })
}

/** Perforated brushed-steel heat-shield shroud texture (matching Swingline blueprint) */
function perfHeatShieldTex() {
  return canvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#596066'
    ctx.fillRect(0, 0, w, h)
    // Brushed longitudinal steel grain
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)'
      ctx.fillRect(0, rand() * h, w, 1)
    }
    // Oil patina shading along edges
    const edge = ctx.createLinearGradient(0, 0, 0, h)
    edge.addColorStop(0, 'rgba(15, 17, 19, 0.48)')
    edge.addColorStop(0.22, 'rgba(0, 0, 0, 0)')
    edge.addColorStop(0.78, 'rgba(0, 0, 0, 0)')
    edge.addColorStop(1, 'rgba(15, 17, 19, 0.48)')
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, w, h)
    // Rows of countersunk dark cooling perforations
    for (let r = 0; r < 3; r++) {
      const y = 26 + r * 38
      const offset = r % 2 === 1 ? 19 : 0
      for (let x = 22 + offset; x < w - 16; x += 38) {
        // Metallic rim highlight
        ctx.fillStyle = 'rgba(200, 210, 218, 0.25)'
        ctx.beginPath(); ctx.arc(x, y + 1.5, 11.5, 0, PI * 2); ctx.fill()
        // Deep dark perforation hole
        ctx.fillStyle = '#0e1012'
        ctx.beginPath(); ctx.arc(x, y, 10, 0, PI * 2); ctx.fill()
      }
    }
  })
}

/** Tightly stacked chrome silver staple strips texture */
function stapleStripTex() {
  return canvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#9aa2a8'
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? '#d2d8dc' : '#586066'
      ctx.fillRect(x, 0, 1.5, h)
    }
    // Subtle dark groove down the strip
    ctx.fillStyle = 'rgba(20, 22, 24, 0.24)'
    ctx.fillRect(0, 0, w, 5)
    ctx.fillRect(0, h - 5, w, 5)
  })
}

/** Analog brass pressure gauge dial face for the pneumatic Nailgun */
function pressureGaugeTex() {
  return canvasTex(128, 128, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.46
    ctx.fillStyle = '#e8e2d4'
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, PI * 2); ctx.fill()
    ctx.strokeStyle = '#1e2022'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, PI * 2); ctx.stroke()
    // Tick marks around dial
    for (let i = 0; i <= 10; i++) {
      const a = PI * 0.75 + (i / 10) * PI * 1.5
      ctx.strokeStyle = i >= 8 ? '#c4221a' : '#1b1d1f'
      ctx.lineWidth = i % 2 === 0 ? 3 : 1.5
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * (r * 0.68), cy + Math.sin(a) * (r * 0.68))
      ctx.lineTo(cx + Math.cos(a) * (r * 0.88), cy + Math.sin(a) * (r * 0.88))
      ctx.stroke()
    }
    // Needle pointing into high pressure
    const na = PI * 1.85
    ctx.strokeStyle = '#c4221a'; ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(na) * (r * 0.72), cy + Math.sin(na) * (r * 0.72))
    ctx.stroke()
    ctx.fillStyle = '#181a1c'
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, PI * 2); ctx.fill()
  })
}

/** Radial coiled steel framing nails visible inside the transparent drum */
function coilNailDrumTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2
    ctx.fillStyle = '#202428'
    ctx.fillRect(0, 0, w, h)
    // Concentric rings of tightly packed steel nail heads
    for (let ring = 22; ring < 118; ring += 9) {
      const count = Math.floor((2 * PI * ring) / 9)
      for (let i = 0; i < count; i++) {
        const a = (i / count) * PI * 2
        const x = cx + Math.cos(a) * ring, y = cy + Math.sin(a) * ring
        ctx.fillStyle = (i + ring) % 2 === 0 ? '#aeb6bc' : '#707880'
        ctx.beginPath(); ctx.arc(x, y, 2.8, 0, PI * 2); ctx.fill()
      }
    }
    // Outer ring of pointed nail shanks
    ctx.strokeStyle = '#c8d0d6'; ctx.lineWidth = 2
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * PI * 2
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102)
      ctx.lineTo(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124)
      ctx.stroke()
    }
    // Center steel spindle cap
    ctx.fillStyle = '#383e42'
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, PI * 2); ctx.fill()
    ctx.fillStyle = '#14171a'
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, PI * 2); ctx.fill()
  })
}

/** Muted diagonal ochre/black industrial hazard stripe band */
function hazardBandTex() {
  return canvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#9b7820'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#18191a'
    for (let x = -h; x < w + h; x += 24) {
      ctx.beginPath()
      ctx.moveTo(x, h); ctx.lineTo(x + 12, h)
      ctx.lineTo(x + 12 + h, 0); ctx.lineTo(x + h, 0)
      ctx.closePath(); ctx.fill()
    }
  })
}

/** Red/black braided pneumatic air hose texture */
function braidedHoseTex() {
  return canvasTex(128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#19191b'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#7f2420'; ctx.lineWidth = 4
    for (let x = -32; x < w + 32; x += 16) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 24, h); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(x + 24, 0); ctx.lineTo(x, h); ctx.stroke()
    }
  }, 4, 1)
}

/** Machined steel side receiver plate engraved with SWINGLINE */
function swinglinePlateTex() {
  return canvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#4e555b'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'
      ctx.fillRect(0, rand() * h, w, 1)
    }
    ctx.fillStyle = 'rgba(18, 20, 22, 0.72)'
    ctx.font = 'bold 26px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('SWINGLINE', w / 2, 56)
    ctx.font = 'bold 11px monospace'
    ctx.fillText('COACH GUN · NO. 747-DB', w / 2, 76)
    ctx.fillStyle = 'rgba(215, 222, 228, 0.22)'
    ctx.font = 'bold 26px Georgia, serif'
    ctx.fillText('SWINGLINE', w / 2, 55)
  })
}

/** Shared gritty PBR material factory */
function createPalette() {
  const texOchre = wornMetalTex('#9c7a24', '#c9b47a', 0.34)
  const texGunmetal = wornMetalTex('#25292d', '#5c646c', 0.25)
  const texSteel = wornMetalTex('#687076', '#aeb6bc', 0.24)
  const texOlive = wornMetalTex('#394037', '#6c7468', 0.32)
  const texBrass = wornMetalTex('#8f6f2e', '#d6b96a', 0.26)
  const texRubber = wornMetalTex('#171819', '#2e3133', 0.36)
  const texWalnut = walnutTex()
  const texPerf = perfHeatShieldTex()
  const texStaples = stapleStripTex()
  const texSwingline = swinglinePlateTex()
  const texGauge = pressureGaugeTex()
  const texCoil = coilNailDrumTex()
  const texHazard = hazardBandTex()
  const texHose = braidedHoseTex()

  return {
    ochre: new T.MeshStandardMaterial({ map: texOchre, roughness: 0.58, metalness: 0.36 }),
    gunmetal: new T.MeshStandardMaterial({ map: texGunmetal, roughness: 0.42, metalness: 0.78 }),
    steel: new T.MeshStandardMaterial({ map: texSteel, roughness: 0.34, metalness: 0.85 }),
    olive: new T.MeshStandardMaterial({ map: texOlive, roughness: 0.64, metalness: 0.24 }),
    brass: new T.MeshStandardMaterial({ map: texBrass, roughness: 0.32, metalness: 0.86 }),
    rubber: new T.MeshStandardMaterial({ map: texRubber, roughness: 0.88, metalness: 0.08 }),
    walnut: new T.MeshStandardMaterial({ map: texWalnut, roughness: 0.56, metalness: 0.06 }),
    perfSteel: new T.MeshStandardMaterial({ map: texPerf, roughness: 0.38, metalness: 0.84 }),
    stapleChrome: new T.MeshStandardMaterial({ map: texStaples, roughness: 0.24, metalness: 0.92 }),
    swinglinePlate: new T.MeshStandardMaterial({ map: texSwingline, roughness: 0.42, metalness: 0.78 }),
    gaugeFace: new T.MeshBasicMaterial({ map: texGauge }),
    coilDrum: new T.MeshStandardMaterial({ map: texCoil, roughness: 0.45, metalness: 0.75 }),
    hazard: new T.MeshStandardMaterial({ map: texHazard, roughness: 0.62, metalness: 0.28 }),
    hose: new T.MeshStandardMaterial({ map: texHose, roughness: 0.78, metalness: 0.16 }),
    clearShell: new T.MeshStandardMaterial({ color: 0xc8d8e0, transparent: true, opacity: 0.28, roughness: 0.12, metalness: 0.25, side: T.DoubleSide }),
    dark: new T.MeshStandardMaterial({ color: 0x16181a, roughness: 0.62, metalness: 0.55 }),
    amberLED: new T.MeshStandardMaterial({ color: 0xc97b18, emissive: 0xff8c10, emissiveIntensity: 1.5, roughness: 0.25, metalness: 0.2 }),
    emerald: new T.MeshStandardMaterial({ color: 0x1d8a4b, emissive: 0x19d062, emissiveIntensity: 1.25, roughness: 0.18, metalness: 0.25 }),
    laserRed: new T.MeshStandardMaterial({ color: 0xaa1a14, emissive: 0xff2218, emissiveIntensity: 2.0, roughness: 0.2, metalness: 0.1 }),
    rulerTex: new T.MeshStandardMaterial({ map: rulerMarkingsTex(), roughness: 0.36, metalness: 0.82 }),
  }
}

let sharedPal = null
const pal = () => (sharedPal ||= createPalette())

const box = (w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  if (rx || ry || rz) m.rotation.set(rx, ry, rz)
  return m
}

const cyl = (rt, rb, h, segs, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, segs), mat)
  m.position.set(x, y, z)
  if (rx || ry || rz) m.rotation.set(rx, ry, rz)
  return m
}

/** Gritty amber terminal screen canvas for the Laptop Disk Shooter */
function laptopScreenTex() {
  return canvasTex(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#180d07'
    ctx.fillRect(0, 0, w, h)
    // Subtle scanlines
    ctx.fillStyle = 'rgba(255, 130, 30, 0.05)'
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1)
    ctx.fillStyle = '#cc6216'
    ctx.fillRect(14, 14, w - 28, 28)
    ctx.fillStyle = '#160903'
    ctx.font = 'bold 17px monospace'
    ctx.fillText('SYS://DISK_LAUNCHER.EXE', 24, 34)
    ctx.strokeStyle = '#c86a1e'
    ctx.lineWidth = 2
    ctx.strokeRect(14, 52, 118, h - 66)
    ctx.fillStyle = '#d4802c'
    for (let i = 0; i < 8; i++) ctx.fillRect(24, 68 + i * 28, 72 + (i % 3) * 10, 11)
    ctx.strokeRect(144, 52, w - 158, h - 98)
    ctx.fillStyle = '#e08934'
    for (let i = 0; i < 12; i++) {
      const lw = 110 + ((i * 67) % 210)
      ctx.globalAlpha = i % 3 === 0 ? 0.92 : 0.58
      ctx.fillRect(158, 66 + i * 16, lw, 6)
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = '#b95412'
    ctx.fillRect(144, h - 38, w - 158, 24)
    ctx.fillStyle = '#180802'
    ctx.font = 'bold 14px monospace'
    ctx.fillText('> EJECT OPTICAL DISK [LMB]', 154, h - 21)
  })
}

function laptopKeyboardTex() {
  return canvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#151615'
    ctx.fillRect(0, 0, w, h)
    const rows = 5, cols = 13
    const kw = (w - 36) / cols, kh = (h - 36) / rows
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 4 && c >= 3 && c <= 8) {
          if (c === 3) {
            ctx.fillStyle = '#242724'
            ctx.fillRect(18 + c * kw + 2, 18 + r * kh + 3, kw * 6 - 4, kh - 6)
            ctx.strokeStyle = '#9c6e26'
            ctx.lineWidth = 1.5
            ctx.strokeRect(18 + c * kw + 2, 18 + r * kh + 3, kw * 6 - 4, kh - 6)
          }
          continue
        }
        ctx.fillStyle = '#222522'
        ctx.fillRect(18 + c * kw + 2, 18 + r * kh + 3, kw - 4, kh - 6)
        ctx.strokeStyle = '#6b4e1e'
        ctx.lineWidth = 1
        ctx.strokeRect(18 + c * kw + 2, 18 + r * kh + 3, kw - 4, kh - 6)
        ctx.fillStyle = '#c49134'
        ctx.fillRect(18 + c * kw + 8, 18 + r * kh + 10, 5, 3.5)
      }
    }
  })
}

function diskCardTex() {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#221812'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#c87324'
    ctx.lineWidth = 5
    ctx.strokeRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#b9691e'
    for (let i = 0; i < 4; i++) ctx.fillRect(18, 22 + i * 20, w - 36, 8)
    ctx.fillStyle = '#e0a952'
    ctx.fillRect(18, 100, 38, 10)
  })
}

/** Realistic gloved right hand + dark suit sleeve forearm gripping a weapon handle */
function gripHand(gx, gy, gz, scale = 1, pitch = 0.22, yaw = -0.14) {
  const P = pal()
  const matGlove = new T.MeshStandardMaterial({ color: 0x1c1f22, roughness: 0.78, metalness: 0.12 })
  const matKnuckle = new T.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.62, metalness: 0.22 })
  const matSleeve = new T.MeshStandardMaterial({ color: 0x262c34, roughness: 0.88, metalness: 0.05 })
  const matCuff = new T.MeshStandardMaterial({ color: 0x16191c, roughness: 0.75, metalness: 0.15 })

  const g = new T.Group()
  g.position.set(gx, gy, gz)
  g.rotation.set(pitch, yaw, 0)
  g.scale.setScalar(scale)

  // Palm seated snugly around the right side of the grip
  g.add(cyl(1.42, 1.32, 3.6, 12, matGlove, 0.95, 0.0, 0.3, 0, 0, 0.12))
  // Knuckle guard plate along back of hand
  g.add(box(0.55, 2.5, 2.2, matKnuckle, 1.85, 0.2, -0.35, 0, 0.08, 0.12))

  // 4 curled fingers wrapping across the front-left of the handle
  for (let i = 0; i < 4; i++) {
    const fy = 1.05 - i * 0.72
    const fz = -0.95 + i * 0.18
    // Proximal knuckle segment
    g.add(cyl(0.36, 0.34, 1.75, 8, matGlove, 0.45, fy, fz - 0.55, half, 0, 0.18))
    // Curled tip wrapping left
    g.add(cyl(0.33, 0.29, 1.65, 8, matGlove, -0.45, fy, fz - 1.15, 0, 0, half))
  }

  // Thumb resting along upper-left side of receiver/grip
  g.add(cyl(0.42, 0.36, 2.2, 8, matGlove, -0.55, 1.65, 0.35, 0.45, 0.35, 0.65))

  // Wrist cuff sealed directly into the forearm sleeve (zero floating gap!)
  g.add(cyl(1.62, 1.72, 2.2, 14, matCuff, 1.55, -0.95, 2.1, half + 0.2, 0.22, -0.14))
  g.add(box(0.65, 0.48, 0.30, P.brass, 2.55, -0.78, 2.0))

  // Solid matte suit/jacket forearm overlapping cleanly inside the cuff
  const arm = cyl(1.78, 2.55, 17.5, 14, matSleeve, 3.35, -3.15, 9.2, half + 0.24, 0, -0.26)
  g.add(arm)

  return g
}

// ─── 1. PEN PIERCER (Precision Tactical Dart Pen) ─────────────────────────────
function buildPen() {
  const P = pal()
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  // Matte gunmetal rear barrel
  carrier.add(cyl(1.16, 1.02, 11.4, 20, P.gunmetal, 0, 0, 3.2, half, 0, 0))
  // Brushed steel pocket clip along top-right
  carrier.add(box(0.42, 0.28, 7.6, P.steel, 0.28, 1.24, 3.8))
  // Knurled rear clicker cap
  carrier.add(cyl(0.84, 1.02, 1.4, 18, P.steel, 0, 0, 9.2, half, 0, 0))

  // Weathered antique-brass ribbed collar ring
  carrier.add(cyl(1.36, 1.36, 1.6, 20, P.brass, 0, 0, -2.6, half, 0, 0))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    carrier.add(box(0.22, 0.22, 1.46, P.dark, Math.cos(a) * 1.34, Math.sin(a) * 1.34, -2.6))
  }

  // Tapered gunmetal nose section
  group.add(cyl(0.70, 1.20, 8.8, 20, P.gunmetal, 0, 0, -7.8, half, 0, 0))
  // Steel bezel + glowing emerald safety catch
  group.add(box(1.45, 0.34, 1.45, P.steel, 0, 1.06, -6.2, 0, PI / 4, 0))
  group.add(cyl(0.36, 0.36, 0.38, 12, P.brass, 0, 1.20, -6.2))
  group.add(new T.Mesh(new T.SphereGeometry(0.24, 12, 10), P.emerald).translateY(1.32).translateZ(-6.2))

  // Brushed steel nosecone & golden machined dart tip
  group.add(cyl(0.30, 0.80, 3.2, 16, P.steel, 0, 0, -13.3, half, 0, 0))
  const nib = new T.Mesh(new T.ConeGeometry(0.34, 4.1, 14), P.brass)
  nib.rotation.x = -half
  nib.position.set(0, 0, -15.3)
  carrier.add(nib)

  // Firm gloved right hand gripping the pen barrel
  group.add(gripHand(0.35, -1.6, 2.8, 0.86, 0.26, -0.18))

  const sight = { height: 2.35, optic: new T.Group() }
  group.add(sight.optic)

  return {
    name: 'pen',
    group,
    sight,
    scope: null,
    pistol: true,
    shotgun: false,
    muzzle: -16.8,
    capacity: 12,
  }
}

// ─── 2. STAPLER — SWINGLINE Double-Barrel Coach Gun Shotgun ───────────────────
function buildStapler() {
  const P = pal()
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  // ── Side-by-side twin wide rectangular staple-chute barrels + perforated heat shields
  for (const sx of [-1.72, 1.72]) {
    // Solid steel inner barrel core
    carrier.add(box(2.95, 2.35, 19.6, P.gunmetal, sx, 0.85, -14.2))
    // Perforated brushed-steel heat shield wrapping top & outer side
    carrier.add(box(3.05, 2.48, 15.8, P.perfSteel, sx, 0.92, -16.0))
    // Beveled front steel muzzle frame + recessed dark rectangular chute opening
    carrier.add(box(3.15, 2.58, 0.65, P.steel, sx, 0.92, -24.1))
    carrier.add(box(2.38, 1.68, 0.45, P.dark, sx, 0.92, -24.38))
    // Top front brass rivet stud matching the blueprint
    carrier.add(cyl(0.28, 0.30, 0.28, 10, P.brass, sx * 0.42, 2.24, -22.2))
    // Underside small brass pin near muzzle jaw
    carrier.add(cyl(0.24, 0.24, 0.35, 10, P.brass, sx * 1.15, -0.35, -21.8, 0, 0, half))
  }

  // Central stapler spine bridge & hinge rib running down top center between the barrels
  carrier.add(box(0.88, 0.82, 22.8, P.steel, 0, 2.22, -12.6))
  // Raised rear hinge knuckle bridge
  carrier.add(box(1.35, 1.25, 4.4, P.gunmetal, 0, 2.35, -1.8))
  carrier.add(cyl(0.45, 0.45, 1.7, 12, P.brass, 0, 2.55, -0.1, 0, 0, half))

  // ── Twin underslung exposed CHROME STAPLE TRAYS (iconic Swingline jaw!)
  for (const sx of [-1.72, 1.72]) {
    // Lower stamped-steel U-channel tray
    group.add(box(2.55, 0.95, 17.5, P.steel, sx, -2.55, -14.0))
    // Tightly stacked silver chrome staple strip clearly visible on top of tray!
    group.add(box(2.15, 0.72, 15.8, P.stapleChrome, sx, -1.92, -14.5))
    // Front steel tray bumper cap
    group.add(box(2.65, 1.25, 0.75, P.gunmetal, sx, -2.25, -22.7))
    // Internal coil push spring visible near rear of staple channel
    group.add(cyl(0.28, 0.28, 3.6, 8, P.dark, sx, -1.65, -7.2))
    // Forged steel angled pivot linkage arm connecting lower jaw to receiver
    group.add(box(0.38, 0.95, 4.6, P.steel, sx + (sx > 0 ? 1.42 : -1.42), -1.35, -6.2, -0.58, 0, 0))
    // Brass pivot pins on both ends of the linkage arm
    group.add(cyl(0.36, 0.36, 0.55, 10, P.brass, sx + (sx > 0 ? 1.45 : -1.45), -0.45, -4.6, 0, 0, half))
    group.add(cyl(0.36, 0.36, 0.55, 10, P.brass, sx + (sx > 0 ? 1.45 : -1.45), -2.25, -7.8, 0, 0, half))
  }

  // ── Heavy break-action SWINGLINE side receiver
  group.add(box(6.15, 3.25, 8.2, P.gunmetal, 0, 0.55, -4.2))
  // Engraved SWINGLINE steel side plates
  const plateGeo = new T.PlaneGeometry(7.2, 2.8)
  const leftPlate = new T.Mesh(plateGeo, P.swinglinePlate)
  leftPlate.rotation.y = -half
  leftPlate.position.set(-3.10, 0.65, -4.2)
  group.add(leftPlate)
  const rightPlate = new T.Mesh(plateGeo, P.swinglinePlate)
  rightPlate.rotation.y = half
  rightPlate.position.set(3.10, 0.65, -4.2)
  group.add(rightPlate)
  // Large antique-brass main break-action pivot hinge & side rivets
  group.add(cyl(0.72, 0.72, 6.55, 16, P.brass, 0, -0.45, -5.6, 0, 0, half))
  for (const rz of [-1.2, -2.5]) {
    group.add(cyl(0.22, 0.22, 6.45, 10, P.brass, 0, -0.15, rz, 0, 0, half))
  }

  // ── Rear top-lever hammer + twin curved triggers + steel trigger guard
  group.add(box(0.72, 0.95, 2.6, P.steel, 0, 2.35, 0.8, 0.42, 0, 0))
  group.add(box(0.36, 1.55, 0.42, P.dark, -0.55, -1.55, -1.2, 0.25, 0, 0))
  group.add(box(0.36, 1.55, 0.42, P.dark, 0.55, -1.55, -0.7, 0.25, 0, 0))
  // Rounded steel trigger guard loop
  group.add(box(2.05, 0.36, 4.4, P.gunmetal, 0, -2.55, -1.2))
  group.add(box(2.05, 1.65, 0.38, P.gunmetal, 0, -1.75, -3.3))

  // ── Rich weathered WALNUT coach-gun pistol grip & buttstock
  // Curved walnut grip neck
  group.add(box(2.95, 3.85, 5.2, P.walnut, 0, -1.8, 2.1, 0.58, 0, 0))
  // Brass bottom grip cap
  group.add(box(3.05, 0.42, 2.55, P.brass, 0, -3.65, 3.35, 0.32, 0, 0))
  // Classic tapered walnut coach-gun buttstock
  group.add(box(3.15, 5.4, 12.2, P.walnut, 0, -1.35, 9.8, -0.14, 0, 0))
  // Antique-brass curved buttplate at rear of stock
  group.add(box(3.25, 6.0, 0.85, P.brass, 0, -1.75, 16.0, -0.14, 0, 0))

  // Firm gloved right hand wrapped snugly around the walnut pistol grip
  group.add(gripHand(0.65, -2.2, 2.0, 1.02, 0.34, -0.10))

  const optic = new T.Group()
  group.add(optic)

  return {
    name: 'stapler',
    group,
    sight: { height: 2.85, optic },
    scope: null,
    pistol: false,
    shotgun: true,
    muzzle: -24.6,
    capacity: 2,
  }
}

// ─── 3. NAILGUN — 6-Barrel Rotary Pneumatic Minigun Nailer ────────────────────
function buildNailgun() {
  const P = pal()
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  // ── 6-Barrel Rotating Gatling Nail Cluster (spins live when firing!)
  const rotor = new T.Group()
  rotor.position.set(0, 0.2, -16.8)
  group.rotor = rotor
  const clusterR = 1.85
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2
    const bx = Math.cos(a) * clusterR
    const by = Math.sin(a) * clusterR
    // Long brushed-gunmetal steel barrel tube
    rotor.add(cyl(0.46, 0.46, 22.4, 12, P.steel, bx, by, 0, half, 0, 0))
    // Hollow dark muzzle bore tip
    rotor.add(cyl(0.32, 0.32, 1.0, 10, P.dark, bx, by, -11.3, half, 0, 0))
  }
  // 4 machined dark-steel circular collar clamp rings holding all 6 barrels
  for (const cz of [8.2, 2.2, -6.4, -9.8]) {
    rotor.add(new T.Mesh(new T.TorusGeometry(clusterR + 0.05, 0.48, 8, 24), P.gunmetal).translateZ(cz))
  }
  // Solid inner rotor spindle shaft
  rotor.add(cyl(0.65, 0.65, 21.8, 12, P.dark, 0, 0, 0.4, half, 0, 0))
  group.add(rotor)

  // ── Heavy Cylindrical Pneumatic Motor Housing
  group.add(cyl(2.65, 2.65, 9.8, 20, P.gunmetal, 0, 0.3, -1.6, half, 0, 0))
  // Muted industrial diagonal hazard-stripe caution band
  group.add(cyl(2.70, 2.70, 1.8, 20, P.hazard, 0, 0.3, -4.4, half, 0, 0))
  // Lower auxiliary pneumatic pressure cylinder
  group.add(cyl(1.35, 1.35, 7.6, 16, P.gunmetal, -1.2, -2.55, -0.8, half, 0, 0))
  // Antique-brass quick-disconnect hydraulic/air fittings at rear
  for (const [fx, fy] of [[-1.2, -2.55], [0.85, -1.35]]) {
    group.add(cyl(0.45, 0.45, 2.2, 10, P.brass, fx, fy, 3.8, half, 0, 0))
    group.add(cyl(0.56, 0.56, 0.75, 10, P.brass, fx, fy, 4.6, half, 0, 0))
  }

  // Coiled red/black braided pneumatic air hoses curving behind motor housing
  const hose1 = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new T.Vector3(-1.2, -2.55, 5.2),
      new T.Vector3(-2.3, -2.1, 7.6),
      new T.Vector3(-1.4, 0.2, 7.8),
      new T.Vector3(0, 0.4, 5.2),
    ]),
    20, 0.34, 8, false
  )
  group.add(new T.Mesh(hose1, P.hose))
  const hose2 = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new T.Vector3(0.85, -1.35, 5.2),
      new T.Vector3(1.85, -2.4, 7.2),
      new T.Vector3(1.2, 1.1, 7.6),
      new T.Vector3(0.4, 1.2, 4.8),
    ]),
    20, 0.30, 8, false
  )
  group.add(new T.Mesh(hose2, P.hose))

  // ── Analog Brass Pressure Gauge Dial on upper-left side of housing
  const gauge = new T.Group()
  gauge.position.set(-2.35, 2.05, 0.5)
  gauge.rotation.set(0.15, -half + 0.35, 0)
  gauge.add(cyl(1.18, 1.18, 0.85, 20, P.brass, 0, 0, 0, half, 0, 0))
  const dial = new T.Mesh(new T.CircleGeometry(1.02, 20), P.gaugeFace)
  dial.position.z = 0.45
  gauge.add(dial)
  group.add(gauge)

  // ── Side-Mounted Transparent Coil-Nail Drum Magazine + Nail Belt Feed!
  const drum = new T.Group()
  drum.position.set(-4.3, -1.9, -4.8)
  // Inner solid steel coiled-nail stack face (visible through clear shell!)
  drum.add(cyl(3.25, 3.25, 2.15, 24, P.coilDrum, 0, 0, 0, 0, 0, half))
  // Outer transparent polycarbonate clear drum shell
  drum.add(cyl(3.55, 3.55, 2.6, 24, P.clearShell, 0, 0, 0, 0, 0, half))
  // Dark steel rim rings & rear latch
  drum.add(cyl(3.58, 3.58, 0.25, 24, P.gunmetal, 1.25, 0, 0, 0, 0, half))
  drum.add(cyl(0.65, 0.65, 2.9, 12, P.gunmetal, 0, 0, 0, 0, 0, half))
  group.add(drum)

  // Curved metallic belt of framing nails feeding straight up from drum into breech!
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    const bx = -4.0 + t * 2.2
    const by = 0.8 + Math.sin(t * PI * 0.65) * 1.4
    group.add(box(0.18, 0.14, 1.35, P.steel, bx, by, -5.2, 0, 0, -0.5 + t * 0.6))
    group.add(box(0.24, 0.08, 0.22, P.brass, bx, by, -5.2))
  }

  // ── Raised Heavy Steel Carry Handle Frame + Rear Vertical Chainsaw Grip
  // Front upright hoop carry handle with brass bolts
  group.add(box(5.6, 0.9, 2.2, P.gunmetal, 0, 2.75, -5.6))
  group.add(box(0.55, 3.1, 0.65, P.gunmetal, -2.0, 4.35, -5.6))
  group.add(box(0.55, 3.1, 0.65, P.gunmetal, 2.0, 4.35, -5.6))
  group.add(box(4.55, 0.62, 0.65, P.gunmetal, 0, 5.75, -5.6))
  for (const bx of [-2.4, 2.4]) {
    group.add(cyl(0.28, 0.28, 0.55, 8, P.brass, bx, 2.75, -4.4, half, 0, 0))
  }
  // Angled truss bridge back to rear trigger handle
  group.add(box(0.55, 0.55, 11.4, P.gunmetal, 0, 3.15, 0.4, -0.05, 0, 0))
  group.add(box(0.55, 3.8, 0.75, P.gunmetal, 0, 1.2, 5.8))
  // Rear vertical ribbed vulcanized-rubber spade/chainsaw handle grip
  group.add(box(1.9, 5.2, 2.4, P.rubber, 0, 0.5, 6.8, -0.18, 0, 0))

  // Firm gloved right hand gripping the vertical rear handle
  group.add(gripHand(0.45, -1.6, 6.4, 1.04, 0.2, -0.12))

  // Low-profile top sight marker aligned between carry handle bars
  const optic = new T.Group()
  optic.position.set(0, 3.9, -5.6)
  group.add(optic)

  return {
    name: 'nailgun',
    group,
    sight: { height: 4.1, optic },
    scope: null,
    pistol: false,
    shotgun: false,
    muzzle: -28.0,
    capacity: 100,
  }
}

// ─── 4. LAPTOP DISK SHOOTER (Ruggedized Olive-Drab Cyber-Deck) ────────────────
function buildLaptop() {
  const P = pal()
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  const matScreen = new T.MeshBasicMaterial({ map: laptopScreenTex() })
  const matKB = new T.MeshStandardMaterial({ map: laptopKeyboardTex(), roughness: 0.58, metalness: 0.25, emissive: 0x261205, emissiveIntensity: 0.45 })
  const matDisk = new T.MeshStandardMaterial({ map: diskCardTex(), roughness: 0.42, metalness: 0.55, emissive: 0xc85814, emissiveIntensity: 0.32 })

  const deck = new T.Group()
  deck.position.set(0, -1.8, -5.5)
  deck.add(box(12.2, 1.3, 8.8, P.olive))
  for (const sx of [-5.9, 5.9]) {
    for (const sz of [-4.1, 4.1]) deck.add(box(1.5, 1.65, 1.5, P.rubber, sx, 0, sz))
  }
  deck.add(box(10.2, 0.18, 5.8, matKB, 0, 0.7, 0.2))
  deck.add(box(4.2, 0.48, 3.0, P.gunmetal, 7.6, -0.05, 1.1))
  deck.add(box(3.8, 0.34, 2.7, matDisk, 7.8, 0.1, 1.1))
  group.add(deck)

  for (const hx of [-3.4, 3.4]) {
    group.add(cyl(0.65, 0.65, 2.0, 12, P.brass, hx, -0.9, -9.4, 0, 0, half))
  }

  const lid = new T.Group()
  lid.position.set(0, 2.9, -10.2)
  lid.rotation.x = 0.24
  lid.add(box(12.2, 8.2, 0.95, P.olive))
  for (const sx of [-5.9, 5.9]) {
    for (const sy of [-3.8, 3.8]) lid.add(box(1.65, 1.65, 1.35, P.rubber, sx, sy, 0))
  }
  const screenMesh = new T.Mesh(new T.PlaneGeometry(10.1, 6.2), matScreen)
  screenMesh.position.set(0, 0, 0.50)
  lid.add(screenMesh)
  lid.add(box(2.8, 2.2, 0.38, matDisk, -6.9, 1.7, 0.1))
  lid.add(box(2.8, 2.2, 0.38, matDisk, -6.9, -1.0, 0.1))
  group.add(lid)

  const projectileDisk = new T.Group()
  projectileDisk.add(cyl(2.2, 2.2, 0.22, 20, P.amberLED, 0, -1.0, -11.5))
  carrier.add(projectileDisk)

  // Firm gloved right hand bracing the right side of the cyber-deck chassis
  group.add(gripHand(5.2, -2.5, -2.8, 1.08, 0.2, -0.18))

  const sight = { height: 7.1, optic: new T.Group() }
  group.add(sight.optic)

  return {
    name: 'laptop',
    group,
    sight,
    scope: null,
    pistol: false,
    shotgun: true,
    muzzle: -13.0,
    capacity: 8,
  }
}

// ─── 5. LASER RULER (Precision Sniper Rail — Architect's Ruler + Laser Pointer) ─
function buildRuler() {
  const P = pal()
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  // Long etched aluminum architect's ruler barrel rail (34cm!)
  group.add(box(1.15, 2.15, 34.0, P.rulerTex, 0, 0.2, -16.5))
  // Heavy matte obsidian-graphite upper chassis & cooling spine
  group.add(box(2.2, 2.8, 17.0, P.gunmetal, 0, 0.15, -3.5))
  // Brass stabilizing bands clamping the ruler rail
  for (const bz of [-12.0, -21.0, -29.5]) {
    group.add(box(1.85, 2.55, 1.25, P.brass, 0, 0.2, bz))
  }

  // Forward precision laser emitter collar & glowing crimson diode tip
  group.add(cyl(0.85, 0.95, 4.2, 16, P.gunmetal, 0, 0.2, -33.2, half, 0, 0))
  group.add(cyl(0.55, 0.65, 1.2, 16, P.brass, 0, 0.2, -35.5, half, 0, 0))
  group.add(new T.Mesh(new T.SphereGeometry(0.28, 12, 10), P.laserRed).translateY(0.2).translateZ(-36.0))
  // Subtle crimson laser guide beam extending forward
  const beamMat = new T.MeshBasicMaterial({ color: 0xff2218, transparent: true, opacity: 0.42 })
  const beam = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 90, 6), beamMat)
  beam.rotation.x = half
  beam.position.set(0, 0.2, -81)
  group.add(beam)

  // Brass degree protractor elevation dial mounted on the left side
  group.add(cyl(2.1, 2.1, 0.32, 20, P.brass, -1.28, 0.5, -5.8, 0, 0, half))
  group.add(cyl(1.45, 1.45, 0.38, 18, P.dark, -1.32, 0.5, -5.8, 0, 0, half))

  // Compact bolt-action reciprocating charge handle (carrier)
  carrier.add(box(0.55, 0.55, 6.2, P.steel, 1.35, 0.85, -1.2))
  carrier.add(new T.Mesh(new T.SphereGeometry(0.48, 10, 8), P.brass).translateX(1.75).translateY(0.85).translateZ(1.6))

  // Vulcanized ergonomic rifle grip & precision skeletonized stock
  group.add(box(1.9, 5.2, 2.5, P.rubber, 0, -3.5, 3.8, 0.26, 0, 0))
  group.add(box(1.85, 1.6, 12.2, P.gunmetal, 0, 0.4, 11.2))
  group.add(box(2.1, 4.8, 1.3, P.rubber, 0, -1.2, 17.5))
  group.add(box(1.5, 0.9, 11.0, P.steel, 0, -2.5, 11.8, -0.18, 0, 0))

  // Firm gloved right hand gripping the Laser Ruler rifle stock
  group.add(gripHand(0.45, -3.4, 3.8, 1.0, 0.24, -0.10))

  // Brass-ringed telescopic laser-presenter optic (open-ended hollow tube — crystal clear sight picture!)
  const optic = new T.Group()
  optic.position.set(0, 3.3, -4.8)
  optic.add(box(1.0, 1.6, 1.0, P.gunmetal, 0, -1.2, -2.4))
  optic.add(box(1.0, 1.6, 1.0, P.gunmetal, 0, -1.2, 2.4))
  const hollowTubeMat = P.gunmetal.clone()
  hollowTubeMat.side = T.DoubleSide
  const tube = new T.Mesh(new T.CylinderGeometry(1.28, 1.28, 10.6, 24, 1, true), hollowTubeMat)
  tube.rotation.x = half
  optic.add(tube)
  // Hollow brass ring bezels front & rear (never block the view through the glass!)
  const frontRing = new T.Mesh(new T.TorusGeometry(1.32, 0.16, 10, 24), P.brass)
  frontRing.position.z = -5.4
  optic.add(frontRing)
  const rearRing = new T.Mesh(new T.TorusGeometry(1.32, 0.16, 10, 24), P.brass)
  rearRing.position.z = 5.4
  optic.add(rearRing)
  // Crystal-clear faint glass lens + razor-sharp crimson dot
  const lens = new T.Mesh(
    new T.CircleGeometry(1.18, 24),
    new T.MeshBasicMaterial({ color: 0xcce8f4, transparent: true, opacity: 0.08, side: T.DoubleSide, depthWrite: false })
  )
  lens.position.set(0, 0, 5.25)
  optic.add(lens)
  optic.add(new T.Mesh(new T.SphereGeometry(0.08, 8, 6), P.laserRed).translateZ(5.28))
  group.add(optic)

  return {
    name: 'ruler',
    group,
    sight: { height: 3.3, optic },
    scope: null,
    pistol: false,
    shotgun: false,
    sniper: true,
    muzzle: -36.2,
    capacity: 5,
  }
}

export function buildOfficeWeapon(name) {
  if (name === 'nailgun') return buildNailgun()
  if (name === 'laptop') return buildLaptop()
  if (name === 'stapler') return buildStapler()
  if (name === 'ruler') return buildRuler()
  return buildPen()
}
