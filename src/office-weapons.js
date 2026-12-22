/**
 * JOBPOCALYPSE — Custom Office Weapon 3D Viewmodels
 *
 * Faithful first-person procedural models matching the 4 concept arts:
 *  1. pen     — "Fatal Pen" Piercer (dark gunmetal, gold collar, emerald gem, dart tip)
 *  2. nailgun — Industrial yellow/steel Nailgun with glowing amber drum magazine
 *  3. laptop  — Ruggedized olive-slate cyber-deck Laptop Disk Shooter with orange terminal
 *  4. stapler — Compact heavy yellow/gunmetal industrial Stapler pistol
 *
 * All models face down -Z in viewmodel space (same coordinate frame as viewmodel.js).
 */
import * as T from 'three'

const { PI } = Math
const half = PI / 2

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const std = (color, roughness = 0.45, metalness = 0.35, emissive = 0, emissiveIntensity = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity })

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

/** Terminal screen canvas for the Laptop Disk Shooter */
function laptopScreenTex() {
  return canvasTex(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#261208'
    ctx.fillRect(0, 0, w, h)
    // Glowing amber bezel header
    ctx.fillStyle = '#ff7e22'
    ctx.fillRect(14, 14, w - 28, 28)
    ctx.fillStyle = '#1b0a03'
    ctx.font = 'bold 18px monospace'
    ctx.fillText('JOBPOCALYPSE // DISK_LAUNCH.EXE', 24, 34)
    // Left file sidebar
    ctx.strokeStyle = '#ff8c2c'
    ctx.lineWidth = 2
    ctx.strokeRect(14, 52, 118, h - 66)
    ctx.fillStyle = '#ffaa44'
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(24, 68 + i * 28, 72 + (i % 3) * 10, 12)
    }
    // Code/terminal lines
    ctx.strokeRect(144, 52, w - 158, h - 98)
    ctx.fillStyle = '#ff9a38'
    for (let i = 0; i < 12; i++) {
      const lw = 110 + ((i * 67) % 210)
      ctx.globalAlpha = i % 3 === 0 ? 0.95 : 0.65
      ctx.fillRect(158, 66 + i * 16, lw, 7)
    }
    ctx.globalAlpha = 1
    // Bottom command prompt
    ctx.fillStyle = '#ff6a18'
    ctx.fillRect(144, h - 38, w - 158, 24)
    ctx.fillStyle = '#1a0a02'
    ctx.font = 'bold 14px monospace'
    ctx.fillText('> FIRE DISK [LMB]  READY_', 154, h - 21)
  })
}

/** Mechanical QWERTY keyboard canvas for the Laptop Disk Shooter */
function laptopKeyboardTex() {
  return canvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1b1d1b'
    ctx.fillRect(0, 0, w, h)
    const rows = 5
    const cols = 13
    const kw = (w - 36) / cols
    const kh = (h - 36) / rows
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 4 && c >= 3 && c <= 8) {
          if (c === 3) {
            ctx.fillStyle = '#2d312d'
            ctx.fillRect(18 + c * kw + 2, 18 + r * kh + 3, kw * 6 - 4, kh - 6)
            ctx.strokeStyle = '#ffaa33'
            ctx.lineWidth = 2
            ctx.strokeRect(18 + c * kw + 2, 18 + r * kh + 3, kw * 6 - 4, kh - 6)
          }
          continue
        }
        ctx.fillStyle = '#2b2f2b'
        ctx.fillRect(18 + c * kw + 2, 18 + r * kh + 3, kw - 4, kh - 6)
        ctx.strokeStyle = '#b9882f'
        ctx.lineWidth = 1.5
        ctx.strokeRect(18 + c * kw + 2, 18 + r * kh + 3, kw - 4, kh - 6)
        ctx.fillStyle = '#f2c14e'
        ctx.fillRect(18 + c * kw + 8, 18 + r * kh + 10, 6, 4)
      }
    }
  })
}

/** Small optical disk texture for the Laptop Disk Shooter */
function diskCardTex() {
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2b1a10'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#ff9833'
    ctx.lineWidth = 5
    ctx.strokeRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#ff8822'
    for (let i = 0; i < 4; i++) ctx.fillRect(18, 20 + i * 20, w - 36, 9)
    ctx.fillStyle = '#ffdd88'
    ctx.fillRect(18, 100, 40, 12)
  })
}

// ─── 1. PEN PIERCER ("Fatal Pen") ─────────────────────────────────────────────
function buildPen() {
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  const matBarrel = std(0x2c3339, 0.34, 0.72)
  const matChrome = std(0xc8cfd4, 0.22, 0.88)
  const matGold = std(0xd8ae4e, 0.28, 0.82)
  const matGem = std(0x2ae878, 0.15, 0.2, 0x22d668, 1.4)
  const matDart = std(0xe6be46, 0.26, 0.76, 0xaa8010, 0.35)
  const matSkin = std(0x9a7560, 0.72, 0.02)
  const matSleeve = std(0x1f2428, 0.88, 0.04)

  // Rear pen body barrel (tapered sleeve)
  const rear = cyl(1.18, 1.05, 11.5, 18, matBarrel, 0, 0, 3.2, half, 0, 0)
  carrier.add(rear)
  // Chrome pocket clip along top-right
  carrier.add(box(0.45, 0.32, 7.6, matChrome, 0.3, 1.28, 3.8))
  // Rear clicker cap
  carrier.add(cyl(0.88, 1.06, 1.4, 16, matChrome, 0, 0, 9.2, half, 0, 0))

  // Ribbed gold collar ring in center
  carrier.add(cyl(1.38, 1.38, 1.65, 20, matGold, 0, 0, -2.6, half, 0, 0))
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2
    carrier.add(box(0.24, 0.24, 1.5, matBarrel, Math.cos(a) * 1.36, Math.sin(a) * 1.36, -2.6))
  }

  // Forward tapered barrel & chrome split collar
  group.add(cyl(0.72, 1.22, 8.8, 18, matBarrel, 0, 0, -7.8, half, 0, 0))
  // Chrome star inlay & glowing emerald-green safety gem
  group.add(box(1.5, 0.38, 1.5, matChrome, 0, 1.08, -6.2, 0, PI / 4, 0))
  group.add(cyl(0.38, 0.38, 0.42, 12, matGold, 0, 1.22, -6.2))
  group.add(new T.Mesh(new T.SphereGeometry(0.26, 12, 10), matGem).translateY(1.34).translateZ(-6.2))

  // Chrome split nosecone
  group.add(cyl(0.32, 0.82, 3.2, 14, matChrome, 0, 0, -13.3, half, 0, 0))
  // Protruding golden dart/pen nib loaded inside!
  const nib = new T.Mesh(new T.ConeGeometry(0.36, 4.2, 14), matDart)
  nib.rotation.x = -half
  nib.position.set(0, 0, -15.4)
  carrier.add(nib)

  // Tactical hand gripping the pen barrel
  const hand = new T.Group()
  hand.add(box(3.4, 2.8, 5.2, matSkin, -0.6, -2.1, 2.2, 0.12, 0, 0.1))
  hand.add(box(3.6, 3.2, 7.5, matSleeve, -1.6, -3.5, 8.8, 0.15, 0.12, 0))
  group.add(hand)

  // Minimal sight line aligned over the gold gem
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

// ─── 2. NAILGUN (Yellow Drum-Fed Industrial Rifle) ────────────────────────────
function buildNailgun() {
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  const matYellow = std(0xe2b424, 0.48, 0.18)
  const matSteel = std(0xbec6cc, 0.34, 0.72)
  const matDark = std(0x23272b, 0.65, 0.38)
  const matLED = std(0xffa818, 0.25, 0.1, 0xff9a08, 2.0)
  const matLens = new T.MeshBasicMaterial({ color: 0xffb833, transparent: true, opacity: 0.26, side: T.DoubleSide })

  // Brushed steel upper receiver body
  group.add(box(3.3, 3.4, 15.5, matSteel, 0, 0.6, -4.5))
  // Rear upper angled dark panel
  group.add(box(3.35, 1.5, 4.2, matDark, 0, 1.3, 3.2, -0.35, 0, 0))

  // Yellow industrial side shrouds along front barrel
  group.add(box(4.2, 2.55, 11.4, matYellow, 0, -0.3, -10.8))
  // Cooling louver vents on shroud sides
  for (let i = 0; i < 5; i++) {
    group.add(box(4.32, 0.95, 0.32, matDark, 0, -0.1, -13.5 + i * 1.15, 0.25, 0, 0))
  }

  // Forward steel muzzle block + twin iron blade sight
  group.add(box(2.5, 2.7, 3.8, matSteel, 0, -0.2, -17.6))
  group.add(cyl(0.65, 0.65, 2.2, 12, matDark, 0, -0.2, -19.2, half, 0, 0))
  group.add(box(0.26, 1.3, 0.38, matDark, 0, 1.4, -18.2))
  // Moving piston slide bar on top
  carrier.add(box(1.1, 0.55, 6.4, matDark, 0, 2.35, -3.5))

  // Iconic underslung glowing yellow DRUM MAGAZINE full of nails!
  const drum = new T.Group()
  drum.position.set(0, -4.9, -9.8)
  drum.add(cyl(4.1, 4.1, 3.4, 24, matYellow, 0, 0, 0, 0, 0, half))
  drum.add(cyl(3.85, 3.85, 2.1, 24, matDark, 0, 0, 0, 0, 0, half))
  // Inner exposed dark nail rows
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2
    drum.add(box(1.7, 0.16, 0.55, matSteel, 0, Math.sin(a) * 3.7, Math.cos(a) * 3.7, -a, 0, 0))
  }
  // Glowing amber perimeter LED pips on both drum rims!
  for (const sx of [-1.76, 1.76]) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2
      drum.add(new T.Mesh(new T.SphereGeometry(0.24, 8, 6), matLED).translateX(sx).translateY(Math.sin(a) * 3.55).translateZ(Math.cos(a) * 3.55))
    }
  }
  group.add(drum)

  // Grip & skeletonized yellow industrial buttstock
  group.add(box(1.9, 5.2, 2.5, matDark, 0, -3.8, 2.2, 0.28, 0, 0))
  group.add(box(2.5, 2.2, 10.5, matYellow, 0, 0.2, 9.2))
  group.add(box(2.5, 4.6, 2.0, matYellow, 0, -1.6, 13.8))
  group.add(box(2.6, 4.8, 1.0, matDark, 0, -1.6, 15.0))
  group.add(box(2.3, 1.2, 8.8, matYellow, 0, -3.6, 9.8, -0.18, 0, 0))

  // Top-mounted yellow holographic sight
  const optic = new T.Group()
  optic.position.set(0, 2.85, -3.8)
  optic.add(box(2.3, 0.45, 3.6, matYellow, 0, -0.2, 0))
  optic.add(box(0.32, 1.9, 2.4, matYellow, -1.05, 0.85, 0.1))
  optic.add(box(0.32, 1.9, 2.4, matYellow, 1.05, 0.85, 0.1))
  optic.add(box(2.4, 0.3, 2.4, matYellow, 0, 1.85, 0.1))
  optic.add(box(1.8, 1.5, 0.08, matLens, 0, 0.85, -0.1))
  optic.add(new T.Mesh(new T.SphereGeometry(0.11, 8, 6), matLED).translateY(0.85).translateZ(-0.12))
  group.add(optic)

  return {
    name: 'nailgun',
    group,
    sight: { height: 3.7, optic },
    scope: null,
    pistol: false,
    shotgun: false,
    muzzle: -20.0,
    capacity: 60,
  }
}

// ─── 3. LAPTOP DISK SHOOTER (Ruggedized Cyber-Deck) ───────────────────────────
function buildLaptop() {
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  const matArmor = std(0x4b574e, 0.62, 0.25)
  const matRubber = std(0x181a19, 0.85, 0.08)
  const matBrass = std(0xa87c3a, 0.35, 0.78)
  const matGlow = std(0xff8420, 0.25, 0.1, 0xff7010, 1.8)
  const matScreen = new T.MeshBasicMaterial({ map: laptopScreenTex() })
  const matKB = new T.MeshStandardMaterial({ map: laptopKeyboardTex(), roughness: 0.55, metalness: 0.2, emissive: 0x331906, emissiveIntensity: 0.55 })
  const matDisk = new T.MeshStandardMaterial({ map: diskCardTex(), roughness: 0.35, metalness: 0.45, emissive: 0xff6a14, emissiveIntensity: 0.45 })

  // Lower armored keyboard deck
  const deck = new T.Group()
  deck.position.set(0, -1.8, -5.5)
  deck.add(box(12.2, 1.3, 8.8, matArmor))
  // Heavy black rubber corner bumpers
  for (const sx of [-5.9, 5.9]) {
    for (const sz of [-4.1, 4.1]) {
      deck.add(box(1.5, 1.65, 1.5, matRubber, sx, 0, sz))
    }
  }
  // Glowing mechanical keyboard bed on top of deck
  deck.add(box(10.2, 0.18, 5.8, matKB, 0, 0.7, 0.2))
  // Right-side disk launcher tray & ejecting optical disk cartridge!
  deck.add(box(4.2, 0.48, 3.0, matRubber, 7.6, -0.05, 1.1))
  deck.add(box(3.8, 0.34, 2.7, matDisk, 7.8, 0.1, 1.1))
  group.add(deck)

  // Brass mechanical hinges connecting deck and lid
  for (const hx of [-3.4, 3.4]) {
    group.add(cyl(0.65, 0.65, 2.0, 12, matBrass, hx, -0.9, -9.4, 0, 0, half))
  }

  // Upper hinged armored screen tilted toward player
  const lid = new T.Group()
  lid.position.set(0, 2.9, -10.2)
  lid.rotation.x = 0.24
  lid.add(box(12.2, 8.2, 0.95, matArmor))
  // Thick corner rubber bumpers on lid
  for (const sx of [-5.9, 5.9]) {
    for (const sy of [-3.8, 3.8]) {
      lid.add(box(1.65, 1.65, 1.35, matRubber, sx, sy, 0))
    }
  }
  // Glowing orange cyber-deck terminal display facing the player (+Z)
  const screenMesh = new T.Mesh(new T.PlaneGeometry(10.1, 6.2), matScreen)
  screenMesh.position.set(0, 0, 0.50)
  lid.add(screenMesh)
  // Left-side ejecting dual data disk cartridges sticking out of the monitor!
  lid.add(box(2.8, 2.2, 0.38, matDisk, -6.9, 1.7, 0.1))
  lid.add(box(2.8, 2.2, 0.38, matDisk, -6.9, -1.0, 0.1))
  group.add(lid)

  // Forward glowing disk inside the launch rail (kicks forward on shot!)
  const projectileDisk = new T.Group()
  projectileDisk.add(cyl(2.2, 2.2, 0.24, 20, matGlow, 0, -1.0, -11.5))
  carrier.add(projectileDisk)

  // Sight sits centered slightly above the top bezel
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

// ─── 4. STAPLER (Compact Yellow/Gunmetal Industrial Pistol) ───────────────────
function buildStapler() {
  const group = new T.Group()
  const carrier = new T.Group()
  group.carrier = carrier
  group.add(carrier)

  const matYellow = std(0xe0b220, 0.45, 0.2)
  const matDark = std(0x272a2e, 0.58, 0.48)
  const matSteel = std(0x7c848a, 0.38, 0.72)

  // Upper yellow reciprocating stapler arm/slide
  carrier.add(box(2.6, 1.7, 10.6, matYellow, 0, 1.9, -4.8))
  // Top Picatinny-style ribbed rail
  for (let i = 0; i < 8; i++) {
    carrier.add(box(1.5, 0.28, 0.42, matDark, 0, 2.85, -1.6 - i * 0.95))
  }
  // Ribbed dark/yellow side body vents
  group.add(box(2.8, 2.3, 10.2, matDark, 0, 0.1, -4.8))
  for (let i = 0; i < 9; i++) {
    group.add(box(2.96, 1.15, 0.36, matYellow, 0, 0.2, -1.2 - i * 0.85))
  }

  // Flat heavy front vertical stapler anvil / nose block
  group.add(box(2.6, 6.2, 2.4, matDark, 0, -0.4, -10.4))
  group.add(box(2.9, 5.4, 0.75, matYellow, 0, -0.4, -9.2))
  // Staple exit slot at nose tip
  group.add(cyl(0.45, 0.45, 1.2, 10, matSteel, 0, 0.9, -11.5, half, 0, 0))
  // Bottom protruding anvil lip
  group.add(box(1.8, 0.45, 1.4, matYellow, 0, -3.5, -10.8))

  // Upright dual-prong yellow front sight hood
  group.add(box(0.32, 1.4, 0.65, matYellow, -1.15, 2.95, -9.4))
  group.add(box(0.32, 1.4, 0.65, matYellow, 1.15, 2.95, -9.4))
  group.add(box(2.6, 0.26, 0.45, matYellow, 0, 3.6, -9.4))

  // Textured grip + open industrial trigger guard
  group.add(box(2.0, 4.6, 2.4, matDark, 0, -3.1, -0.5, 0.18, 0, 0))
  // Yellow lower guard framing under grip to front magazine
  group.add(box(2.2, 0.65, 8.8, matYellow, 0, -5.2, -4.6))
  // Curved/angled bottom staple strip magazine!
  group.add(box(1.5, 4.4, 1.6, matDark, 0, -6.5, -7.2, 0.32, 0, 0))
  group.add(box(1.62, 3.2, 0.4, matYellow, 0, -6.4, -6.4, 0.32, 0, 0))

  const optic = new T.Group()
  group.add(optic)

  return {
    name: 'stapler',
    group,
    sight: { height: 3.3, optic },
    scope: null,
    pistol: true,
    shotgun: false,
    muzzle: -12.0,
    capacity: 30,
  }
}

export function buildOfficeWeapon(name) {
  if (name === 'nailgun') return buildNailgun()
  if (name === 'laptop') return buildLaptop()
  if (name === 'stapler') return buildStapler()
  return buildPen()
}
