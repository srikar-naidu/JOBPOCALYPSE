/**
 * JOBPOCALYPSE — Abandoned Office Arena
 *
 * Replicates an atmospheric decaying open-plan corporate office:
 * - Panoramic misty windows along the back (z = -18.5) with bare winter trees
 * - Multi-pane double-hung windows along the right wall (x = 18.5)
 * - Decaying plaster left wall with doorways and frosted interior glass panels
 * - Grid of thick square peeling concrete structural pillars
 * - Water-stained drop-ceiling T-bar grid with missing/hanging tiles & dark plenum
 * - Rows of old office desks packed with flat-panel & CRT monitors, keyboards,
 *   PC towers, desk phones, papers, and swivel ergonomic office chairs
 * - Dusty debris-strewn floor with fallen ceiling tiles, dead leaves, and papers
 *
 * Player spawns at (0, 0, 10.7) looking down the central aisle toward the
 * foggy panoramic back windows at z = -18.5.
 * Mystery box spawns at (2.45, 7.55) (kept clear).
 * Evac / boss point is at (0, -12) (kept clear).
 */

import * as T from 'three'
import { Surfaces } from './colliders.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { haze } from './outpost.js'
import cementURL from '../assets/cement.webp'
import metalURL from '../assets/metal.webp'

const { sin, cos, PI, min, max, floor } = Math
const half = PI / 2

// ─── Deterministic PRNG ───────────────────────────────────────────────────────
let _seed = 7419
const rand = () => (_seed = (Math.imul(_seed, 1664525) + 1013904223) >>> 0) / 4294967296
const range = (a, b) => a + rand() * (b - a)

// ─── Canvas texture helper ────────────────────────────────────────────────────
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

// ─── Procedural Textures ──────────────────────────────────────────────────────

/** Dusty, cracked concrete & worn debris-stained floor */
function dustyFloorTex() {
  return canvasTex(512, 512, (ctx, w, h) => {
    // Base muted olive-grey dusty concrete
    ctx.fillStyle = '#3b4142'
    ctx.fillRect(0, 0, w, h)

    // Large damp/water-stained blotches
    for (let i = 0; i < 60; i++) {
      const x = rand() * w, y = rand() * h, r = 20 + rand() * 85
      const g = ctx.createRadialGradient(x, y, 2, x, y, r)
      const dark = rand() > 0.45
      g.addColorStop(0, dark ? 'rgba(20, 24, 24, 0.32)' : 'rgba(92, 98, 92, 0.20)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, PI * 2)
      ctx.fill()
    }

    // Subtle worn carpet/floor tile seams
    ctx.strokeStyle = 'rgba(18, 22, 22, 0.28)'
    ctx.lineWidth = 1.5
    for (let i = 0; i <= w; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke()
    }

    // Fine grit, dust & tiny debris specks
    for (let i = 0; i < 2200; i++) {
      const x = rand() * w, y = rand() * h, s = 1 + rand() * 2.5
      const shade = rand()
      ctx.fillStyle = shade < 0.5 ? '#262928' : shade < 0.85 ? '#4c4b42' : '#635c4e'
      ctx.globalAlpha = 0.25 + rand() * 0.4
      ctx.fillRect(x, y, s, s)
    }

    // Hairline cracks
    ctx.strokeStyle = 'rgba(16, 18, 18, 0.45)'
    ctx.lineWidth = 1
    ctx.globalAlpha = 0.6
    for (let i = 0; i < 8; i++) {
      let cx = rand() * w, cy = rand() * h
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      for (let s = 0; s < 5; s++) {
        cx += range(-28, 28)
        cy += range(-28, 28)
        ctx.lineTo(cx, cy)
      }
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }, 8, 8)
}

/** Peeling, water-stained plaster for concrete pillars & walls */
function peelingPillarTex() {
  return canvasTex(256, 512, (ctx, w, h) => {
    // Pale grey-greenish decaying paint
    ctx.fillStyle = '#5c6662'
    ctx.fillRect(0, 0, w, h)

    // Vertical moisture grime gradient (darker at bottom & top)
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, 'rgba(18, 24, 24, 0.65)')
    grad.addColorStop(0.22, 'rgba(28, 36, 34, 0.12)')
    grad.addColorStop(0.72, 'rgba(28, 34, 30, 0.18)')
    grad.addColorStop(1, 'rgba(15, 19, 18, 0.82)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // Exposed concrete / peeling paint spall patches
    for (let i = 0; i < 18; i++) {
      const x = rand() * w, y = 40 + rand() * (h - 90)
      const pw = 18 + rand() * 58, ph = 14 + rand() * 48
      ctx.fillStyle = rand() > 0.35 ? '#262926' : '#3a3c36'
      ctx.globalAlpha = 0.55 + rand() * 0.35
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + pw * 0.6, y - ph * 0.15)
      ctx.lineTo(x + pw, y + ph * 0.35)
      ctx.lineTo(x + pw * 0.8, y + ph)
      ctx.lineTo(x + pw * 0.15, y + ph * 0.85)
      ctx.closePath()
      ctx.fill()
    }

    // Water-stain streaks
    ctx.globalAlpha = 0.25
    for (let i = 0; i < 35; i++) {
      const x = rand() * w, len = 40 + rand() * 190
      ctx.fillStyle = '#1b211f'
      ctx.fillRect(x, 0, 2 + rand() * 5, len)
    }

    // Fine plaster grain
    ctx.globalAlpha = 0.18
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#1b1f1e' : '#7b8781'
      ctx.fillRect(rand() * w, rand() * h, 2, 2)
    }
    ctx.globalAlpha = 1
  })
}

/** Stained, mottled acoustic drop-ceiling tile texture */
function ceilingTileTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#404542'
    ctx.fillRect(0, 0, w, h)

    // Water-stain rings & dark mold patches
    for (let i = 0; i < 20; i++) {
      const x = rand() * w, y = rand() * h, r = 18 + rand() * 55
      const g = ctx.createRadialGradient(x, y, 2, x, y, r)
      g.addColorStop(0, 'rgba(20, 22, 18, 0.55)')
      g.addColorStop(0.7, 'rgba(54, 48, 38, 0.25)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill()
    }

    // Acoustic tile speckle pits
    ctx.fillStyle = '#1e201f'
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = 0.15 + rand() * 0.25
      ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5)
    }
    ctx.globalAlpha = 1
  })
}

/** Weathered wood-grain / laminate office desk surface */
function deskSurfaceTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5e4f3f'
    ctx.fillRect(0, 0, w, h)
    // Wood grain streaks
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(42, 34, 24, 0.18)' : 'rgba(116, 100, 82, 0.14)'
      ctx.fillRect(0, rand() * h, w, 1 + rand() * 3)
    }
    // Dust & stain blotches
    for (let i = 0; i < 30; i++) {
      const x = rand() * w, y = rand() * h, r = 12 + rand() * 40
      const g = ctx.createRadialGradient(x, y, 1, x, y, r)
      g.addColorStop(0, 'rgba(45, 42, 36, 0.35)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, PI * 2); ctx.fill()
    }
  })
}

/** Pale foggy winter sky + bare silhouetted trees outside the windows */
function mistyTreesTex(seedOffset = 0) {
  const prevSeed = _seed
  _seed = 9001 + seedOffset * 173
  const tex = canvasTex(1024, 384, (ctx, w, h) => {
    // Cold overcast blue-grey mist gradient (matching the uploaded photo)
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0.0, '#7c99a3')
    sky.addColorStop(0.32, '#9eb9c2')
    sky.addColorStop(0.62, '#b8cfd5')
    sky.addColorStop(0.84, '#90aab2')
    sky.addColorStop(1.0, '#5a7279')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)

    // Soft horizontal fog banks
    for (let i = 0; i < 16; i++) {
      const x = rand() * w, y = h * (0.25 + rand() * 0.65), rw = 160 + rand() * 280, rh = 30 + rand() * 65
      const g = ctx.createRadialGradient(x, y, 10, x, y, rw * 0.5)
      g.addColorStop(0, 'rgba(205, 224, 230, 0.28)')
      g.addColorStop(1, 'rgba(205, 224, 230, 0)')
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1, rh / rw)
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(0, 0, rw * 0.5, 0, PI * 2); ctx.fill()
      ctx.restore()
    }

    // Distant treeline silhouette haze
    ctx.fillStyle = 'rgba(92, 114, 120, 0.38)'
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 24) {
      const bh = h * (0.64 + sin(x * 0.015) * 0.06 + rand() * 0.08)
      ctx.lineTo(x, bh)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()

    // Recursive bare winter deciduous branches
    function branch(x, y, len, angle, width, depth) {
      if (depth <= 0 || len < 7) return
      const x2 = x + cos(angle) * len
      const y2 = y + sin(angle) * len
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x2, y2)
      ctx.stroke()

      const forks = depth > 3 ? 2 + (rand() > 0.55 ? 1 : 0) : 2
      for (let i = 0; i < forks; i++) {
        const spread = range(-0.62, 0.62)
        branch(x2, y2, len * range(0.62, 0.80), angle + spread, width * 0.64, depth - 1)
      }
    }

    // Far faint trees
    ctx.strokeStyle = 'rgba(72, 92, 98, 0.42)'
    ctx.lineCap = 'round'
    for (let i = 0; i < 8; i++) {
      branch(range(30, w - 30), h * 0.96, range(48, 72), -half + range(-0.14, 0.14), range(4, 6.5), 5)
    }

    // Closer bare winter trees (prominent silhouettes like the photo)
    ctx.strokeStyle = 'rgba(46, 62, 68, 0.65)'
    for (let i = 0; i < 5; i++) {
      const tx = (i + 0.5 + range(-0.28, 0.28)) * (w / 5)
      branch(tx, h * 1.02, range(78, 108), -half + range(-0.12, 0.12), range(7, 10.5), 5)
    }

    // Light misty wash across bottom to ground trees in fog
    const hazeBottom = ctx.createLinearGradient(0, h * 0.55, 0, h)
    hazeBottom.addColorStop(0, 'rgba(170, 195, 202, 0)')
    hazeBottom.addColorStop(1, 'rgba(142, 168, 176, 0.42)')
    ctx.fillStyle = hazeBottom
    ctx.fillRect(0, h * 0.55, w, h * 0.45)
  })
  tex.wrapS = T.ClampToEdgeWrapping
  tex.wrapT = T.ClampToEdgeWrapping
  _seed = prevSeed
  return tex
}

/** Keyboard texture for workstation desks */
function keyboardTex() {
  return canvasTex(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#181b1c'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#2d3234'
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 15; c++) {
        ctx.fillRect(6 + c * 7.8, 6 + r * 7.6, 5.8, 5.4)
      }
    }
  })
}

/** Frosted dirty interior glass for left-wall rooms */
function frostedGlassTex() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#6a8288')
    g.addColorStop(0.5, '#869fa5')
    g.addColorStop(1, '#54686d')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(30, 38, 38, 0.14)' : 'rgba(200, 220, 224, 0.12)'
      ctx.fillRect(rand() * w, rand() * h, 10 + rand() * 38, 12 + rand() * 48)
    }
  })
}

// ─── Main Arena Builder ───────────────────────────────────────────────────────
export async function buildOffice(scene) {
  _seed = 7419

  const loader = new T.TextureLoader()
  const [cementMap, metalMap] = await Promise.all(
    [cementURL, metalURL].map(async url => {
      const t = await loader.loadAsync(url)
      t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      return t
    })
  )

  const floorTex = dustyFloorTex()
  const pillarTex = peelingPillarTex()
  const ceilTex = ceilingTileTex()
  const deskTex = deskSurfaceTex()
  const kbTex = keyboardTex()
  const frostTex = frostedGlassTex()
  const backTreesTex = mistyTreesTex(0)
  const rightTreesTex = mistyTreesTex(1)

  const shine = haze()
  const shade = haze('#000000', true)

  // ── Atmosphere & Lighting ─────────────────────────────────────────────────
  // Cold, overcast misty blue-grey fog matching the reference photo
  scene.background = new T.Color(0x162126)
  scene.fog = new T.FogExp2(0x1d2d33, 0.032)

  // Cool overcast daylight from windows + dark muddy floor bounce (lean light count for smooth 60 FPS)
  const hemi = new T.HemisphereLight(0x88aab4, 0x1a1e1c, 1.25)
  scene.add(hemi)

  // Primary directional "sun" coming through the back-right windows
  const sun = new T.DirectionalLight(0xaecad4, 2.2)
  sun.position.set(16, 11, -24)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -24, right: 24, bottom: -24, top: 24, near: 0.5, far: 65 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.03
  sun.shadow.bias = -0.0004
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.add(sun)

  // Just 2 wide window-bounce fill lights (down from 10) for identical mood at much higher FPS
  const backFill = new T.PointLight(0x8eb3bf, 6.5, 34, 1.15)
  backFill.position.set(0, 2.6, -15.2)
  scene.add(backFill)

  const rightFill = new T.PointLight(0x85a9b5, 4.5, 28, 1.2)
  rightFill.position.set(15.2, 2.5, 0)
  scene.add(rightFill)

  // Single subtle flickering overhead fluorescent light near player start
  const fluoLights = []
  const fl = new T.PointLight(0xbfd4d8, 1.0, 14, 1.5)
  fl.position.set(0, 3.7, 7.5)
  scene.add(fl)
  fluoLights.push({ light: fl, base: 1.0, timer: range(0.5, 3.8) })

  // ── Materials ─────────────────────────────────────────────────────────────
  const surfaces = new Surfaces('stone')

  const matFloor = new T.MeshStandardMaterial({
    map: floorTex, roughness: 0.92, metalness: 0.04, vertexColors: true,
  })
  const matWall = new T.MeshStandardMaterial({
    map: pillarTex, roughness: 0.90, metalness: 0.03, vertexColors: true,
  })
  const matCeil = new T.MeshStandardMaterial({
    map: ceilTex, roughness: 0.95, metalness: 0.02, vertexColors: true, side: T.DoubleSide,
  })
  const matDesk = new T.MeshStandardMaterial({
    map: deskTex, roughness: 0.82, metalness: 0.05, vertexColors: true,
  })
  const matMetal = new T.MeshStandardMaterial({
    map: metalMap, roughness: 0.58, metalness: 0.62, vertexColors: true,
  })
  const matPlastic = new T.MeshStandardMaterial({
    roughness: 0.62, metalness: 0.14, vertexColors: true,
  })
  const matKeyboard = new T.MeshStandardMaterial({
    map: kbTex, roughness: 0.7, metalness: 0.1, vertexColors: true,
  })
  const matCement = new T.MeshStandardMaterial({
    map: cementMap, roughness: 0.94, metalness: 0.03, vertexColors: true,
  })
  const matGlass = new T.MeshPhongMaterial({
    color: 0x90b0b8, transparent: true, opacity: 0.14, shininess: 90, specular: 0xc8e4ec, side: T.DoubleSide,
  })
  const matFrosted = new T.MeshBasicMaterial({
    map: frostTex, side: T.DoubleSide,
  })
  const matEmissive = new T.MeshBasicMaterial({ vertexColors: true })

  // ── Batching Helpers ──────────────────────────────────────────────────────
  const boxes = []
  const stations = []
  const batches = new Map()
  const transform = new T.Matrix4()

  function local(x, z, a, fn) {
    const prev = transform.clone()
    transform.multiply(new T.Matrix4().makeRotationY(a).setPosition(x, 0, z))
    fn()
    transform.copy(prev)
  }

  function batch(geo, color, mat = matWall, shootable = true) {
    geo.applyMatrix4(transform)
    if (shootable && mat !== matEmissive && mat !== matGlass && mat !== matFrosted) {
      surfaces.add(geo, mat === matMetal || mat === matPlastic ? 'metal' : 'stone')
    }
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    const n = g.attributes.position.count
    const arr = new Float32Array(3 * n)
    const col = new T.Color(color)
    for (let i = 0; i < n; i++) col.toArray(arr, i * 3)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    if (!g.attributes.uv) {
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(2 * n), 2))
    }
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(g)
  }

  function addBox(x, y, z, w, h, d, color, mat = matWall, collide = false, shootable = true) {
    const g = new T.BoxGeometry(w, h, d)
    g.translate(x, y, z)
    batch(g, color, mat, shootable)
    if (collide) {
      // Transform collider center from local space into world space
      const worldCenter = new T.Vector3(x, y, z).applyMatrix4(transform)
      boxes.push({ x: worldCenter.x, z: worldCenter.z, w, h: y + h / 2, d })
    }
  }

  // ── Room Dimensions ───────────────────────────────────────────────────────
  const W = 37        // x ∈ [-18.5, 18.5]
  const D = 37        // z ∈ [-18.5, 18.5]
  const H = 4.25      // ceiling height
  const HW = W / 2    // 18.5
  const HD = D / 2    // 18.5

  // ── Floor ─────────────────────────────────────────────────────────────────
  const floorGeo = new T.PlaneGeometry(W + 1, D + 1)
  floorGeo.rotateX(-half)
  batch(floorGeo, 0xffffff, matFloor, true)

  // Perimeter containment colliders (thick invisible border outside walls)
  boxes.push({ x: 0, z: -HD - 0.4, w: W + 2, h: H, d: 0.8 })
  boxes.push({ x: 0, z: HD + 0.4, w: W + 2, h: H, d: 0.8 })
  boxes.push({ x: -HW - 0.4, z: 0, w: 0.8, h: H, d: D + 2 })
  boxes.push({ x: HW + 0.4, z: 0, w: 0.8, h: H, d: D + 2 })

  // ── Exterior Misty Bare-Tree Backdrops ────────────────────────────────────
  const backMist = new T.Mesh(
    new T.PlaneGeometry(W + 10, H + 4.5),
    new T.MeshBasicMaterial({ map: backTreesTex, fog: false })
  )
  backMist.position.set(0, H * 0.52, -HD - 3.2)
  scene.add(backMist)

  const rightMist = new T.Mesh(
    new T.PlaneGeometry(D + 10, H + 4.5),
    new T.MeshBasicMaterial({ map: rightTreesTex, fog: false })
  )
  rightMist.rotation.y = -half
  rightMist.position.set(HW + 3.2, H * 0.52, 0)
  scene.add(rightMist)

  // ── Back Wall (z = -18.5) — Panoramic Floor-to-Ceiling Foggy Windows ──────
  // Low concrete sill + narrow ceiling header
  addBox(0, 0.36, -HD, W, 0.72, 0.45, 0x626b68, matWall)
  addBox(0, H - 0.18, -HD, W, 0.36, 0.45, 0x454e4c, matWall)

  // Slim dark window mullions spanning the entire back wall
  for (let x = -HW; x <= HW + 0.01; x += 2.85) {
    const thick = (Math.abs(x - 0) < 0.2 || Math.abs(x + 8.55) < 0.3 || Math.abs(x - 8.55) < 0.3) ? 0.22 : 0.1
    addBox(x, H * 0.5 + 0.18, -HD + 0.04, thick, H - 0.72, 0.16, 0x262d2f, matMetal, false, false)
  }
  // Thin transom horizontal rail near upper quarter
  addBox(0, 3.15, -HD + 0.04, W, 0.08, 0.14, 0x262d2f, matMetal, false, false)
  // Translucent dirty glass pane across back windows
  const backGlassGeo = new T.PlaneGeometry(W, H - 1.08)
  backGlassGeo.translate(0, 0.72 + (H - 1.08) / 2, -HD + 0.02)
  batch(backGlassGeo, 0xffffff, matGlass, false)

  // ── Right Wall (x = 18.5) — Multi-Pane Double-Hung Windows ────────────────
  // Low plaster knee wall & header
  addBox(HW, 0.52, 0, 0.45, 1.04, D, 0x5c6662, matWall)
  addBox(HW, H - 0.25, 0, 0.45, 0.5, D, 0x444c49, matWall)

  // Wide masonry pilasters between window bays
  for (const pz of [-18.2, -9.2, 0, 9.2, 18.2]) {
    addBox(HW - 0.05, H / 2, pz, 0.55, H, 1.1, 0x626c68, matWall)
  }
  // Double-hung window frames & sash bars inside each bay
  const bayCenters = [-13.7, -4.6, 4.6, 13.7]
  for (const bc of bayCenters) {
    for (const off of [-2.05, 0, 2.05]) {
      // Vertical window divider
      addBox(HW, 2.52, bc + off, 0.16, 2.96, 0.14, 0x232a2c, matMetal, false, false)
    }
    // Horizontal double-hung sash bar
    addBox(HW, 2.58, bc, 0.14, 0.10, 7.9, 0x232a2c, matMetal, false, false)
    // Lower sill ledge protruding slightly inward
    addBox(HW - 0.18, 1.06, bc, 0.42, 0.08, 8.1, 0x4e5856, matCement)
  }
  const rightGlassGeo = new T.PlaneGeometry(D, 2.96)
  rightGlassGeo.rotateY(-half)
  rightGlassGeo.translate(HW - 0.02, 2.52, 0)
  batch(rightGlassGeo, 0xffffff, matGlass, false)

  // ── Left Wall (x = -18.5) — Peeling Plaster, Doorways & Frosted Glass ────
  // Main decaying plaster wall
  addBox(-HW, H / 2, 0, 0.42, H, D, 0x6d7772, matWall)
  // Dark grime baseboard
  addBox(-HW + 0.24, 0.14, 0, 0.08, 0.28, D, 0x242826, matCement, false, false)

  // Frosted dirty interior office windows (matching the left side of the photo)
  const sidePanels = [
    { z: -12.6, w: 1.5, h: 2.35, y: 1.82 },
    { z: -8.8, w: 2.2, h: 2.45, y: 1.85 },
    { z: 3.5, w: 2.0, h: 2.25, y: 1.85 },
  ]
  for (const sp of sidePanels) {
    // Metal frame
    addBox(-HW + 0.24, sp.y + sp.h / 2, sp.z, 0.12, 0.1, sp.w + 0.16, 0x262b2c, matMetal, false, false)
    addBox(-HW + 0.24, sp.y - sp.h / 2, sp.z, 0.12, 0.1, sp.w + 0.16, 0x262b2c, matMetal, false, false)
    addBox(-HW + 0.24, sp.y, sp.z - sp.w / 2, 0.12, sp.h, 0.1, 0x262b2c, matMetal, false, false)
    addBox(-HW + 0.24, sp.y, sp.z + sp.w / 2, 0.12, sp.h, 0.1, 0x262b2c, matMetal, false, false)
    // Frosted glowing interior glass
    const fg = new T.PlaneGeometry(sp.w, sp.h)
    fg.rotateY(half)
    fg.translate(-HW + 0.25, sp.y, sp.z)
    batch(fg, 0xffffff, matFrosted, false)
  }

  // Dark recessed doorway frames into side rooms
  for (const dz of [-3.2, 11.4]) {
    addBox(-HW + 0.22, 1.12, dz, 0.08, 2.24, 1.25, 0x0c1012, matPlastic, false, false)
    addBox(-HW + 0.28, 2.28, dz, 0.16, 0.12, 1.48, 0x353b3a, matMetal, false, false)
    addBox(-HW + 0.28, 1.12, dz - 0.68, 0.16, 2.24, 0.12, 0x353b3a, matMetal, false, false)
    addBox(-HW + 0.28, 1.12, dz + 0.68, 0.16, 2.24, 0.12, 0x353b3a, matMetal, false, false)
  }

  // ── South / Front Wall (z = 18.5) — Enclosed Weathered Wall + Fire Exit ──
  addBox(0, H / 2, HD, W, H, 0.42, 0x4c5452, matWall)
  addBox(0, 0.14, HD - 0.24, W, 0.28, 0.08, 0x202422, matCement, false, false)
  // Double metal fire-exit doors at center south
  addBox(0, 1.2, HD - 0.24, 2.2, 2.4, 0.12, 0x283032, matMetal)
  addBox(0, 1.2, HD - 0.29, 0.06, 2.38, 0.05, 0x111516, matPlastic, false, false)
  // Faint dim exit sign above south doors
  addBox(0, 2.7, HD - 0.30, 0.56, 0.22, 0.08, 0x7a1c18, matEmissive, false, false)

  // ── Drop-Ceiling Grid + Missing Tiles + Hanging Acoustic Panels ───────────
  // Dark recessed plenum roof above the drop ceiling
  const plenumGeo = new T.PlaneGeometry(W + 2, D + 2)
  plenumGeo.rotateX(half)
  plenumGeo.translate(0, H + 0.48, 0)
  batch(plenumGeo, 0x101416, matCement, false)

  // Exposed overhead ducts & pipes inside the plenum (visible through missing tiles)
  for (const px of [-9.5, 0, 9.5]) {
    addBox(px, H + 0.24, 0, 0.52, 0.28, D, 0x2a3032, matMetal, false, false)
  }
  for (const pz of [-10, -2, 6, 14]) {
    addBox(0, H + 0.20, pz, W, 0.14, 0.14, 0x23282a, matMetal, false, false)
  }

  // Suspended steel T-bar grid
  const cell = 2.05
  for (let x = -HW; x <= HW + 0.01; x += cell) {
    addBox(x, H, 0, 0.055, 0.045, D, 0x1c2021, matMetal, false, false)
  }
  for (let z = -HD; z <= HD + 0.01; z += cell) {
    addBox(0, H, z, W, 0.045, 0.055, 0x1c2021, matMetal, false, false)
  }

  // Fill cells with acoustic tiles — leaving ~18% missing or crookedly hanging!
  for (let x = -HW + cell / 2; x < HW; x += cell) {
    for (let z = -HD + cell / 2; z < HD; z += cell) {
      const r = rand()
      // Dead fluorescent troffer fixture pattern
      const isFixture =
        Math.abs((Math.round((x + 18) / cell) % 3)) === 1 &&
        Math.abs((Math.round((z + 18) / cell) % 3)) === 1

      if (isFixture) {
        addBox(x, H - 0.02, z, 1.35, 0.06, 0.55, 0x24282a, matMetal, false, false)
        const dimGlow = rand() > 0.78 ? 0x627c82 : 0x1e2526
        addBox(x, H - 0.055, z, 1.24, 0.02, 0.42, dimGlow, matEmissive, false, false)
        continue
      }

      if (r < 0.11) {
        // Missing tile — exposes dark plenum above!
        continue
      } else if (r < 0.19) {
        // Crooked / dangling broken tile hanging down
        const tg = new T.BoxGeometry(cell - 0.12, 0.035, cell - 0.12)
        tg.applyMatrix4(
          new T.Matrix4()
            .makeRotationFromEuler(new T.Euler(range(-0.42, 0.42), range(-0.15, 0.15), range(-0.35, 0.35)))
            .setPosition(x, H - range(0.18, 0.38), z)
        )
        batch(tg, 0x626762, matCeil, false)
      } else {
        // Intact stained acoustic ceiling tile with subtle per-tile tint variation
        const tint = rand() < 0.3 ? 0x525750 : rand() < 0.7 ? 0x686e68 : 0x767c76
        const tg = new T.PlaneGeometry(cell - 0.06, cell - 0.06)
        tg.rotateX(half)
        tg.translate(x, H - 0.012, z)
        batch(tg, tint, matCeil, false)
      }
    }
  }

  // ── Thick Square Concrete Structural Pillars (Exact photo rhythm) ─────────
  // Two symmetric rows flanking the wide open central sightline aisle
  const pillarCoords = [
    [-7.2, -11.5], [7.2, -11.5],
    [-7.2, -2.5],  [7.2, -2.5],
    [-7.2, 6.5],   [7.2, 6.5],
    [-14.2, -11.5], [14.2, -11.5],
    [-14.2, 6.5],   [14.2, 6.5],
  ]
  for (const [px, pz] of pillarCoords) {
    // Main square decaying concrete shaft
    addBox(px, H / 2, pz, 0.92, H, 0.92, 0x808c86, matWall, true, true)
    // Dark grime base collar
    addBox(px, 0.12, pz, 0.98, 0.24, 0.98, 0x262b2a, matCement, false, false)
    // Ceiling capital collar
    addBox(px, H - 0.08, pz, 0.98, 0.16, 0.98, 0x383f3d, matCement, false, false)
  }

  // ── Office Furniture Builders ─────────────────────────────────────────────

  /** Ergonomic black swivel office chair */
  function officeChair(cx, cz, yaw, tipped = false) {
    local(cx, cz, yaw, () => {
      if (tipped) {
        // Knocked over on its side as abandoned debris
        const base = new T.CylinderGeometry(0.28, 0.28, 0.06, 6)
        base.rotateZ(half)
        base.translate(-0.22, 0.28, 0)
        batch(base, 0x151819, matMetal, false)
        const seat = new T.BoxGeometry(0.46, 0.09, 0.46)
        seat.rotateZ(half + 0.18)
        seat.translate(0.14, 0.30, 0)
        batch(seat, 0x171b1c, matPlastic, false)
        const back = new T.BoxGeometry(0.44, 0.56, 0.08)
        back.rotateY(half)
        back.rotateZ(0.2)
        back.translate(0.26, 0.52, -0.22)
        batch(back, 0x16191a, matPlastic, false)
        return
      }

      // 5-star caster legs
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2
        const leg = new T.BoxGeometry(0.045, 0.04, 0.32)
        leg.translate(0, 0.06, 0.15)
        leg.rotateY(a)
        batch(leg, 0x141718, matMetal, false)
      }
      // Central gas lift cylinder
      const stem = new T.CylinderGeometry(0.032, 0.036, 0.38, 7)
      stem.translate(0, 0.26, 0)
      batch(stem, 0x191d1e, matMetal, false)

      // Padded contoured seat cushion
      addBox(0, 0.46, 0, 0.48, 0.085, 0.46, 0x171b1c, matPlastic, false, false)

      // Angled ergonomic backrest + spine
      const spine = new T.BoxGeometry(0.09, 0.38, 0.05)
      spine.rotateX(-0.18)
      spine.translate(0, 0.64, -0.24)
      batch(spine, 0x151819, matMetal, false)

      const back = new T.BoxGeometry(0.45, 0.52, 0.075)
      back.rotateX(-0.14)
      back.translate(0, 0.78, -0.23)
      batch(back, 0x181d1e, matPlastic, false)

      // T-armrests
      for (const side of [-0.26, 0.26]) {
        addBox(side, 0.56, -0.02, 0.035, 0.2, 0.04, 0x161a1b, matMetal, false, false)
        addBox(side, 0.66, 0.02, 0.065, 0.035, 0.24, 0x1a1e20, matPlastic, false, false)
      }
    })
  }

  /** Computer monitor (flat-panel dark LCD or old boxy CRT) */
  function monitor(mx, my, mz, yaw, isCRT = false) {
    local(mx, mz, yaw, () => {
      if (isCRT) {
        // Classic bulky beige-grey abandoned CRT monitor
        addBox(0, my + 0.19, 0, 0.38, 0.34, 0.32, 0x626058, matPlastic, false, true)
        addBox(0, my + 0.19, 0.165, 0.31, 0.24, 0.02, 0x131b1f, matPlastic, false, false)
        addBox(0, my + 0.025, 0, 0.22, 0.05, 0.22, 0x4c4a43, matPlastic, false, false)
      } else {
        // Flat-panel dark widescreen monitor
        addBox(0, my + 0.015, 0, 0.18, 0.025, 0.15, 0x181c1e, matMetal, false, false)
        addBox(0, my + 0.12, -0.03, 0.045, 0.21, 0.03, 0x181c1e, matMetal, false, false)
        addBox(0, my + 0.28, 0, 0.54, 0.32, 0.035, 0x14181a, matPlastic, false, true)
        // Dusty glass screen face (slightly reflective dark slate)
        addBox(0, my + 0.28, 0.02, 0.49, 0.27, 0.008, 0x1a262b, matMetal, false, false)
      }
    })
  }

  /** Long multi-workstation abandoned desk pod with computers & chairs */
  function deskPod(px, pz, yaw, seats = 3, doubleSided = true) {
    const deskLen = seats * 1.48
    const deskDepth = doubleSided ? 1.52 : 0.82
    const deskH = 0.76

    local(px, pz, yaw, () => {
      // Main worn wood-grain tabletop
      addBox(0, deskH, 0, deskLen, 0.055, deskDepth, 0x8d7d68, matDesk, false, true)
      // Single clean collider for the whole desk pod
      const worldCenter = new T.Vector3(0, deskH / 2, 0).applyMatrix4(transform)
      // Swap w/d if rotated ~90 deg
      const rotated = Math.abs(Math.sin(yaw)) > 0.7
      boxes.push({
        x: worldCenter.x,
        z: worldCenter.z,
        w: rotated ? deskDepth : deskLen,
        h: deskH,
        d: rotated ? deskLen : deskDepth,
      })

      // Desk steel end legs & cross panels
      for (const lx of [-deskLen / 2 + 0.08, 0, deskLen / 2 - 0.08]) {
        if (deskLen < 2.2 && lx === 0) continue
        addBox(lx, deskH / 2, -deskDepth / 2 + 0.1, 0.06, deskH, 0.06, 0x1d2122, matMetal, false, false)
        addBox(lx, deskH / 2, deskDepth / 2 - 0.1, 0.06, deskH, 0.06, 0x1d2122, matMetal, false, false)
      }
      // Modesty panel under desk center
      addBox(0, deskH * 0.56, 0, deskLen - 0.25, deskH * 0.62, 0.04, 0x2a2e2e, matMetal, false, true)

      // Low dusty divider strip down double-sided pod
      if (doubleSided) {
        addBox(0, deskH + 0.16, 0, deskLen - 0.12, 0.26, 0.04, 0x3b4444, matPlastic, false, false)
      }

      // Populate each workstation seat
      const sides = doubleSided ? [-1, 1] : [1]
      for (const side of sides) {
        for (let i = 0; i < seats; i++) {
          const sx = -deskLen / 2 + 0.74 + i * 1.48
          const sz = side * (doubleSided ? 0.42 : 0.08)
          const faceOut = side > 0 ? 0 : PI

          // Monitor(s) — slight organic skew for abandoned look
          const hasDual = rand() > 0.58
          const isCRT = !hasDual && rand() > 0.72
          if (hasDual) {
            monitor(sx - 0.24, deskH + 0.03, sz - side * 0.16, faceOut + 0.18 + range(-0.1, 0.1), false)
            monitor(sx + 0.25, deskH + 0.03, sz - side * 0.16, faceOut - 0.20 + range(-0.1, 0.1), false)
          } else {
            monitor(sx + range(-0.12, 0.12), deskH + 0.03, sz - side * 0.14, faceOut + range(-0.22, 0.22), isCRT)
          }

          // Keyboard
          const kb = new T.BoxGeometry(0.42, 0.022, 0.15)
          kb.rotateY(faceOut + range(-0.18, 0.18))
          kb.translate(sx + range(-0.08, 0.08), deskH + 0.04, sz + side * 0.18)
          batch(kb, 0xffffff, matKeyboard, false)

          // Mousepad & mouse
          addBox(sx + 0.30, deskH + 0.032, sz + side * 0.18, 0.18, 0.008, 0.16, 0x1a2022, matPlastic, false, false)
          addBox(sx + 0.30 + range(-0.03, 0.03), deskH + 0.048, sz + side * 0.18, 0.06, 0.028, 0.10, 0x15181a, matPlastic, false, false)

          // Desktop PC tower underneath desk edge
          if (rand() > 0.35) {
            addBox(sx + 0.45, 0.23, sz + side * 0.06, 0.20, 0.44, 0.42, 0x1b2022, matMetal, false, false)
          }

          // Scattered paper stacks / folders / mugs
          if (rand() > 0.28) {
            const p = new T.BoxGeometry(0.22, 0.025 + rand() * 0.04, 0.28)
            p.rotateY(range(-0.4, 0.4))
            p.translate(sx - 0.38, deskH + 0.042, sz + side * 0.05)
            batch(p, rand() > 0.35 ? 0x9aa09a : 0x7a6a4c, matFloor, false)
          }
          if (rand() > 0.65) {
            const mug = new T.CylinderGeometry(0.04, 0.035, 0.095, 8)
            mug.translate(sx + 0.44, deskH + 0.075, sz + side * 0.12)
            batch(mug, rand() > 0.5 ? 0x8d887e : 0x2d4a54, matPlastic, false)
          }
          // Old desk phone
          if (rand() > 0.55) {
            addBox(sx - 0.46, deskH + 0.055, sz - side * 0.08, 0.16, 0.065, 0.19, 0x202527, matPlastic, false, false)
          }

          // Swivel office chair pushed out organically into the aisle
          if (rand() > 0.12) {
            const chairOffsetZ = side * (doubleSided ? 1.15 + range(0.05, 0.42) : 0.72 + range(0.05, 0.35))
            const chairYaw = faceOut + PI + range(-0.95, 0.95)
            officeChair(sx + range(-0.18, 0.18), chairOffsetZ, chairYaw, rand() < 0.06)
          }
        }
      }
    })
  }

  // ── Desk Pod Layout (Clear Central Aisle + Wide Combat Lanes) ─────────────
  // Player spawns at (0, 0, 10.7) facing -Z straight down the central aisle
  // Mystery box is at (2.45, 7.55) w=1.85 d=0.95 — completely clear!
  // Boss / evac point is at (0, -12) — completely clear!

  // Foreground right & left desk rows (visible right away from spawn like the photo!)
  deskPod(-4.5, 4.0, half, 2, false)     // Left aisle-facing workstation row
  deskPod(-11.4, 2.2, 0, 3, true)        // Mid-left double pod
  deskPod(11.4, 2.2, 0, 3, true)         // Mid-right double pod

  // Midground back pods flanking the open corridor to the foggy window
  deskPod(-11.4, -7.2, 0, 3, true)       // Back-left double pod
  deskPod(11.4, -7.2, 0, 3, true)        // Back-right double pod
  deskPod(-4.5, -13.6, 0, 2, false)      // Near-window left desk facing out
  deskPod(4.5, -13.6, 0, 2, false)       // Near-window right desk facing out

  // South corner desks (behind spawn, framing the room)
  deskPod(-11.6, 12.2, 0, 2, true)
  deskPod(11.6, 12.2, 0, 2, true)

  // Standalone skewed desks for visual asymmetry like the photo
  deskPod(4.8, 1.8, -0.06, 2, false)

  // A couple of stray empty chairs near the central aisle
  officeChair(-2.1, -6.4, 0.65)
  officeChair(2.4, -1.2, -1.1)
  officeChair(-1.8, 1.4, 2.1, true)

  // ── Floor Debris (Fallen Ceiling Tiles, Scattered Papers, Dry Leaves) ─────
  for (let i = 0; i < 85; i++) {
    const px = range(-17.2, 17.2)
    const pz = range(-17.2, 17.2)
    const kind = rand()
    if (kind < 0.22) {
      // Fallen broken acoustic ceiling tile
      const w = range(0.35, 0.72), d = range(0.28, 0.65)
      const g = new T.BoxGeometry(w, 0.028, d)
      g.rotateY(range(0, PI))
      g.translate(px, 0.015, pz)
      batch(g, 0x5d625c, matCeil, false)
    } else if (kind < 0.62) {
      // Crumpled / loose office papers
      const g = new T.PlaneGeometry(range(0.18, 0.28), range(0.24, 0.34))
      g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(-half + range(-0.04, 0.04), range(0, PI), 0)))
      g.translate(px, 0.012 + rand() * 0.008, pz)
      batch(g, rand() > 0.3 ? 0x9aa09a : 0x7b715c, matFloor, false)
    } else {
      // Dry brown leaves & dark dirt clumps (denser near windows!)
      const lx = rand() > 0.45 ? range(-17, 17) : px
      const lz = rand() > 0.45 ? range(-18, -9) : pz
      const g = new T.PlaneGeometry(range(0.10, 0.22), range(0.08, 0.16))
      g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(-half, range(0, PI), 0)))
      g.translate(lx, 0.011, lz)
      batch(g, rand() > 0.5 ? 0x3b3326 : 0x262420, matFloor, false)
    }
  }

  // ── Survival Stations (Styled as Old Office Terminals) ────────────────────
  function station(x, z, id, color) {
    // Old metal cabinet base
    addBox(x, 0.52, z, 0.92, 1.04, 0.68, 0x283032, matMetal, true, true)
    // Glowing retro monitor indicator on top
    addBox(x, 1.18, z - 0.04, 0.56, 0.36, 0.36, 0x1a1e20, matPlastic, false, false)
    const screenColor = new T.Color(color).getHex()
    // Emissive screen carries the glow without adding extra real-time point lights per station
    addBox(x, 1.18, z + 0.15, 0.46, 0.26, 0.03, screenColor, matEmissive, false, false)
    stations.push({ x, z, id, color })
  }

  station(-16.2, -3.2, 'ammo', '#60f3fd')
  station(16.2, -3.2, 'power', '#ff9441')
  station(-16.2, 11.4, 'nailgun', '#e5b2ff')
  station(0, -16.8, 'health', '#5bffab')

  // ── Merge All Static Batches ──────────────────────────────────────────────
  for (const [mat, list] of batches) {
    const merged = mergeGeometries(list, false)
    if (!merged) continue
    const mesh = new T.Mesh(merged, mat)
    const shadows = mat !== matEmissive && mat !== matGlass && mat !== matFrosted
    mesh.castShadow = shadows
    mesh.receiveShadow = shadows
    scene.add(mesh)
    list.forEach(g => g.dispose())
  }
  batches.clear()

  // ── Enemy Spawn Gates & Wave-1 Starts ─────────────────────────────────────
  const gates = [
    [-16.2, -13.5], [16.2, -13.5], [-8.8, -15.5], [8.8, -15.5],
    [-16.2, -2.5],  [16.2, -2.5],  [-16.2, 6.5],  [16.2, 6.5],
    [-15.5, 15.8],  [15.5, 15.8],  [-6.5, 16.0],  [6.5, 16.0],
    [0, -14.8],
  ]

  // Wave-1 spawns pushed back around the center perimeter so the player at (0, 0) has breathing room!
  const starts = [
    [0, -11.5], [-4.5, -12.0], [4.5, -12.0], [-11.0, -1.8], [11.0, -1.8],
  ]

  // ── Interactive Shootable Jammed Office Printers (Explosive Hazards!) ────
  const hazards = []
  const printerBodyMat = new T.MeshStandardMaterial({ color: 0xd2cfc8, roughness: 0.65, metalness: 0.15 })
  const printerDarkMat = new T.MeshStandardMaterial({ color: 0x24282b, roughness: 0.55, metalness: 0.5 })
  const jamLightMat = new T.MeshBasicMaterial({ color: 0xff3b1f })
  const printerSpots = [
    [-7.6, -6.2],
    [7.6, -6.2],
    [0, 8.2],
  ]
  for (const [px, pz] of printerSpots) {
    const g = new T.Group()
    g.position.set(px, 0, pz)
    // Copier base cabinet
    const base = new T.Mesh(new T.BoxGeometry(0.95, 0.78, 0.72), printerDarkMat)
    base.position.y = 0.39
    // Upper beige office scanner/printer body
    const body = new T.Mesh(new T.BoxGeometry(1.02, 0.42, 0.78), printerBodyMat)
    body.position.y = 0.99
    // Glowing red "PAPER JAM" warning beacon strip on top
    const beacon = new T.Mesh(new T.BoxGeometry(0.38, 0.12, 0.22), jamLightMat)
    beacon.position.set(0, 1.26, 0.12)
    g.add(base, body, beacon)
    scene.add(g)
    boxes.push({ x: px, z: pz, w: 1.05, h: 1.25, d: 0.82 })
    hazards.push({
      x: px,
      z: pz,
      group: g,
      beacon,
      box: new T.Box3(new T.Vector3(px - 0.58, 0, pz - 0.48), new T.Vector3(px + 0.58, 1.38, pz + 0.48)),
      cooldown: 0,
    })
  }

  // ── Update Loop (Subtle Fluorescent Flicker + Hazard Pulse + Ambient Hum) ──
  let humOsc = null
  let humGain = null
  function ensureHum(audio) {
    if (humOsc || !audio?.ctx || audio.ctx.state !== 'running') return
    try {
      const ctx = audio.ctx
      humOsc = ctx.createOscillator()
      humGain = ctx.createGain()
      humOsc.type = 'triangle'
      humOsc.frequency.value = 60 // Faint 60Hz office fluorescent ballast hum
      humGain.gain.value = 0
      humOsc.connect(humGain)
      humGain.connect(audio.master || ctx.destination)
      humOsc.start()
    } catch {}
  }

  function update(dt, _t, _camera, audio) {
    for (const fl of fluoLights) {
      fl.timer -= dt
      if (fl.timer <= 0) {
        fl.light.intensity = fl.base * (0.2 + rand() * 0.8)
        fl.timer = 0.06 + rand() * (rand() > 0.92 ? 0.5 : 4.2)
      } else {
        fl.light.intensity += (fl.base - fl.light.intensity) * min(1, dt * 8)
      }
    }
    for (const h of hazards) {
      if (h.cooldown > 0) {
        h.cooldown = max(0, h.cooldown - dt)
        if (h.cooldown === 0) h.group.visible = true
      } else {
        h.beacon.visible = sin((performance.now() * 0.008)) > -0.2
      }
    }
    ensureHum(audio)
    if (humGain && audio?.ctx) {
      const target = audio.muted ? 0 : 0.014
      humGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.25)
    }
  }

  return {
    range: undefined,
    boxes,
    gates,
    starts,
    spawn: [0, 0],
    hazards,
    stations,
    surfaces,
    shade,
    shine,
    update,
    sun,
    daylight: false,
  }
}
