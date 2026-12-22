/**
 * JOBPOCALYPSE — Corporate HQ Arena
 *
 * Layout (top-down, Z increases away from player):
 *
 *   ┌──────────────────────────────────────────┐  z = -18
 *   │  CEO OFFICE (back-centre boss arena)     │
 *   ├────────┬─────────────────┬───────────────┤  z = -11
 *   │ SERVER │   HR DEPARTMENT │  MEETING ROOM │
 *   │  ROOM  │                 │  (glass)      │
 *   ├────────┴─────────────────┴───────────────┤  z =  -3
 *   │       OPEN OFFICE (central combat)       │
 *   ├──────────────────────────────────────────┤  z =   5
 *   │          RECEPTION (player start)        │
 *   └──────────────────────────────────────────┘  z =  18
 *
 * Player spawns at (0, 0, 10.7) — inside Reception.
 * Evac beacon is at (0, 0, -12) inside CEO Office.
 */

import * as T from 'three'
import { Surfaces } from './colliders.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { haze } from './outpost.js'
import metalURL  from '../assets/metal.webp'
import cementURL from '../assets/cement.webp'
import brushURL  from '../assets/brush.webp'

const { sin, cos, PI, abs, min, max } = Math
const half = PI / 2
const V = (...a) => new T.Vector3(...a)

// ─── Deterministic PRNG ───────────────────────────────────────────────────────
let _seed = 2991
const rand = () => (_seed = (Math.imul(_seed, 1664525) + 1013904223) >>> 0) / 4294967296

// ─── Canvas texture helper ────────────────────────────────────────────────────
function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// ─── Colour palette ───────────────────────────────────────────────────────────
const C = {
  floor:    0x1a1c1f,   // dark charcoal tile
  wall:     0x252830,   // near-black wall panel
  ceiling:  0x1c1e22,   // ceiling
  trim:     0x303540,   // accent trim / skirting
  glass:    0x3a6e8a,   // tinted glass panels
  carpet:   0x1e1a26,   // dark corporate carpet
  desk:     0x2e3038,   // desk surface
  deskLeg:  0x1a1c20,   // desk leg
  screen:   0x0d2235,   // dark monitor face
  screenOn: 0x1a7fff,   // lit monitor glow (emissive)
  chair:    0x1a1a1a,   // chair body
  steel:    0x455260,   // metal fixtures
  brass:    0xc89c3a,   // corporate gold
  red:      0xc01020,   // corporate red accent
  ceilingTile: 0x22252b, // ceiling grid
  serverRack:  0x0d1118, // server rack
  serverLED:   0x00ff88, // green server LED
  serverLED2:  0xff4400, // red server LED
  emergency:   0xff2200, // emergency light
  windowFrame: 0x2a2e38,
}

// ─── Procedural textures ──────────────────────────────────────────────────────

function tileFloor() {
  return canvas(512, 512, (ctx) => {
    ctx.fillStyle = '#1a1c1f'
    ctx.fillRect(0, 0, 512, 512)
    ctx.strokeStyle = '#111315'
    ctx.lineWidth = 2
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke()
    }
    // subtle specular variation per tile
    for (let tx = 0; tx < 8; tx++) for (let ty = 0; ty < 8; ty++) {
      const v = 0.88 + rand() * 0.14
      ctx.globalAlpha = 0.07 * (v - 0.88) / 0.14
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(tx * 64 + 1, ty * 64 + 1, 62, 62)
    }
    ctx.globalAlpha = 1
  })
}

function carpetTex() {
  return canvas(256, 256, (ctx) => {
    ctx.fillStyle = '#1e1a26'
    ctx.fillRect(0, 0, 256, 256)
    // herringbone pattern
    ctx.strokeStyle = '#252030'
    ctx.lineWidth = 1
    for (let i = -256; i < 512; i += 12) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(i, 256); ctx.lineTo(i + 256, 0); ctx.stroke()
    }
  })
}

function wallTex() {
  return canvas(256, 512, (ctx) => {
    ctx.fillStyle = '#252830'
    ctx.fillRect(0, 0, 256, 512)
    // subtle vertical panel lines
    ctx.strokeStyle = '#1e2128'
    ctx.lineWidth = 1.5
    for (let x = 0; x < 256; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke()
    }
    // horizontal trim band
    ctx.fillStyle = '#1c1f26'
    ctx.fillRect(0, 490, 256, 22)
    ctx.fillStyle = '#3a3e4a'
    ctx.fillRect(0, 488, 256, 4)
  })
}

function officePoster(text, subtext, bgColor, textColor) {
  return canvas(256, 320, (ctx) => {
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, 256, 320)
    ctx.fillStyle = textColor
    ctx.font = 'bold 28px Arial'
    ctx.textAlign = 'center'
    ctx.fillText(text, 128, 70, 230)
    ctx.font = '15px Arial'
    const lines = subtext.split('\n')
    lines.forEach((line, i) => ctx.fillText(line, 128, 110 + i * 22, 230))
    // barcode decoration at bottom
    ctx.fillStyle = textColor
    for (let bx = 20; bx < 236; bx += 3) {
      const h = 12 + (rand() > 0.5 ? 8 : 0)
      ctx.fillRect(bx, 285, rand() > 0.6 ? 2 : 1, h)
    }
  })
}

function serverPanelTex() {
  return canvas(256, 512, (ctx) => {
    ctx.fillStyle = '#0d1118'
    ctx.fillRect(0, 0, 256, 512)
    // drive bays
    for (let row = 0; row < 20; row++) {
      ctx.fillStyle = '#161c24'
      ctx.fillRect(12, 20 + row * 24, 232, 18)
      // LED indicators
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = rand() > 0.3 ? '#00ff88' : (rand() > 0.5 ? '#ff4400' : '#001100')
        ctx.beginPath(); ctx.arc(220 + col * 8, 29 + row * 24, 2.5, 0, PI * 2); ctx.fill()
      }
    }
  })
}

// ─── Main builder ─────────────────────────────────────────────────────────────
export async function buildHQ(scene) {
  _seed = 2991

  const loader = new T.TextureLoader()
  const [metalMap, cementMap, brushMap] = await Promise.all(
    [metalURL, cementURL, brushURL].map(async url => {
      const t = await loader.loadAsync(url)
      t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      return t
    })
  )

  // Procedural textures
  const floorTex  = tileFloor()
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping
  floorTex.repeat.set(10, 10)

  const carTex = carpetTex()
  carTex.wrapS = carTex.wrapT = T.RepeatWrapping
  carTex.repeat.set(6, 6)

  const wallT = wallTex()
  wallT.wrapS = wallT.wrapT = T.RepeatWrapping
  wallT.repeat.set(4, 2)

  const servT = serverPanelTex()
  servT.wrapS = servT.wrapT = T.RepeatWrapping

  // Shared glow textures (required by engine for shadow blobs + muzzle flash)
  const shine = haze()
  const shade = haze('#000000', true)

  // ── Lighting ──────────────────────────────────────────────────────────────
  // Dark corporate atmosphere with cool overhead fluorescents
  const ambient = new T.HemisphereLight(0x8899bb, 0x111218, 1.2)
  scene.add(ambient)

  // Main shadow-casting directional "sun" (required by engine resize())
  // Positioned to cast dramatic interior shadows
  const sun = new T.DirectionalLight(0x9aaabb, 1.4)
  sun.position.set(-6, 18, -8)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -26, right: 26, bottom: -26, top: 26, near: 0.1, far: 68 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.0003
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.add(sun)

  // Dark atmospheric fog — office at night / emergency lighting
  scene.fog = new T.FogExp2(0x0a0d12, 0.038)

  // ── Material setup ────────────────────────────────────────────────────────
  const surfaces = new Surfaces('metal')

  const phong = (map, shin = 18, spec = 0x222830, vertCol = true) =>
    new T.MeshPhongMaterial({ map, shininess: shin, specular: spec, vertexColors: vertCol })

  const matFloor   = phong(floorTex, 32, 0x334455)
  const matCarpet  = phong(carTex, 4, 0x111118)
  const matWall    = phong(wallT, 8, 0x1a1e28)
  const matMetal   = phong(metalMap, 28, 0x303848)
  const matCement  = phong(cementMap, 6, 0x181c22)
  const matGlass   = new T.MeshPhongMaterial({
    color: C.glass, transparent: true, opacity: 0.42,
    shininess: 80, specular: 0x88ccff, side: T.DoubleSide, vertexColors: false,
  })
  const matEmissive = new T.MeshBasicMaterial({ vertexColors: true })

  const boxes      = []
  const stations   = []
  const batches    = new Map()
  const transform  = new T.Matrix4()
  const up         = V(0, 1, 0)

  // ── Geometry helpers (same pattern as outpost.js) ─────────────────────────
  function local(x, z, a, fn) {
    const prev = transform.clone()
    transform.multiply(new T.Matrix4().makeRotationY(a).setPosition(x, 0, z))
    fn()
    transform.copy(prev)
  }

  function batch(g, color, mat = matWall) {
    g.applyMatrix4(transform)
    if (mat !== matEmissive && mat !== matGlass) {
      surfaces.add(g, mat === matCement ? 'stone' : 'metal')
    }
    const n   = g.attributes.position.count
    const arr = new Float32Array(3 * n)
    const col = new T.Color(color)
    for (let i = 0; i < n; i++) col.toArray(arr, i * 3)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(g.index ? g : g.toNonIndexed())
  }

  function box(x, y, z, w, h, d, color, mat = matWall, ry = 0) {
    const g = new T.BoxGeometry(w, h, d)
    if (ry) g.applyEuler(new T.Euler(0, ry, 0))
    batch(g.translate(x, y, z), color, mat)
  }

  function block(x, z, w, d, h) {
    const p = V(x, 0, z).applyMatrix4(transform)
    const side = abs(transform.elements[0]) < 0.5
    boxes.push({ x: p.x, z: p.z, w: side ? d : w, d: side ? w : d, h })
  }

  function pipe(x, y, z, X, Y, Z, r, color, mat = matMetal, n = 8) {
    const a = V(x, y, z), b = V(X, Y, Z)
    const dir = b.clone().sub(a)
    const g = new T.CylinderGeometry(r, r, dir.length(), n)
    a.addScaledVector(dir.clone().normalize(), dir.length() * 0.5)
    batch(g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize())).translate(a.x, a.y, a.z), color, mat)
  }

  function glow(x, y, z, color, size) {
    const s = new T.Sprite(new T.SpriteMaterial({
      map: shine, color, blending: T.AdditiveBlending,
      transparent: true, depthWrite: false, opacity: 0.72,
    }))
    const p = V(x, y, z).applyMatrix4(transform)
    s.position.copy(p)
    s.scale.setScalar(size)
    scene.add(s)
    return s
  }

  function label(x, y, z, w, h, tex, ry = 0) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide })
    )
    mesh.position.copy(V(x, y, z).applyMatrix4(transform))
    mesh.rotation.y = ry + Math.atan2(transform.elements[8], transform.elements[0]) * 0
    // Apply just the Y rotation from the current transform
    const euler = new T.Euler().setFromRotationMatrix(transform)
    mesh.rotation.y = ry + euler.y
    scene.add(mesh)
  }

  function glasWall(x, y, z, w, h, ry = 0) {
    const g = new T.BoxGeometry(w, h, 0.06)
    if (ry) g.applyEuler(new T.Euler(0, ry, 0))
    const mesh = new T.Mesh(g.translate(x, y, z), matGlass)
    mesh.applyMatrix4(transform)
    scene.add(mesh)
  }

  // ── Fluorescent light strip helper ────────────────────────────────────────
  const fluoLights   = []   // { light, sprite, flickerTimer }
  const pointLights  = []   // ambient fill lights

  function fluorescent(x, y, z, len = 1.4) {
    // Ceiling-mounted light strip (visual)
    box(x, y - 0.04, z, len, 0.06, 0.18, 0xe8f4ff, matEmissive)
    glow(x, y - 0.08, z, 0xaaddff, len * 1.3)
    // Actual point light for scene illumination
    const pl = new T.PointLight(0xd0e8ff, 3.8, 9, 1.4)
    pl.position.set(x, y - 0.1, z)
    scene.add(pl)
    fluoLights.push({ light: pl, base: 3.8, flickerTimer: rand() * 4 })
    pointLights.push(pl)
  }

  // Emergency red strip light
  const emergencyLights = []
  function emergency(x, y, z) {
    const pl = new T.PointLight(C.emergency, 2.2, 5, 1.8)
    pl.position.set(x, y, z)
    scene.add(pl)
    emergencyLights.push({ light: pl, phase: rand() * PI * 2 })
    glow(x, y, z, C.emergency, 1.4)
  }

  // ══════════════════════════════════════════════════════════════════════════
  // ZONE 1 — RECEPTION  (z: 5 to 18, x: -17 to 17)
  // Player spawn: (0, 0, 10.7)
  // ══════════════════════════════════════════════════════════════════════════
  ;(() => {
    const ZC = 11.5   // zone centre Z
    const HH = 3.4    // ceiling height

    // Floor
    box(0, -0.05, ZC, 34, 0.1, 13, C.floor, matFloor)

    // Ceiling
    box(0, HH, ZC, 34, 0.12, 13, C.ceiling, matCement)

    // Perimeter walls
    box(0, HH / 2, 18, 34, HH, 0.3, C.wall, matWall)        // south wall (behind player)
    box(-17, HH / 2, ZC, 0.3, HH, 13, C.wall, matWall)       // west wall
    box(17, HH / 2, ZC, 0.3, HH, 13, C.wall, matWall)        // east wall

    // Reception desk (U-shape) — solid collision boxes
    box(0, 0.55, 14.5, 7, 1.1, 0.4, C.desk, matMetal)        // front face
    box(-3.1, 0.55, 13.4, 0.4, 1.1, 1.8, C.desk, matMetal)   // left return
    box(3.1, 0.55, 13.4, 0.4, 1.1, 1.8, C.desk, matMetal)    // right return
    box(0, 1.1, 14.5, 7, 0.08, 0.5, C.steel, matMetal)        // desk top cap
    block(0, 14.5, 7, 0.4, 1.1)
    block(-3.1, 13.4, 0.4, 1.8, 1.1)
    block(3.1, 13.4, 0.4, 1.8, 1.1)

    // Reception computer monitors (decorative)
    box(-1.5, 1.42, 14.1, 0.6, 0.38, 0.06, C.screen, matMetal)
    box(-1.5, 1.42, 14.1, 0.62, 0.40, 0.04, C.screenOn, matEmissive)
    box(1.5, 1.42, 14.1, 0.6, 0.38, 0.06, C.screen, matMetal)
    box(1.5, 1.42, 14.1, 0.62, 0.40, 0.04, C.screenOn, matEmissive)
    glow(-1.5, 1.52, 13.9, C.screenOn, 0.6)
    glow(1.5, 1.52, 13.9, C.screenOn, 0.6)

    // Corporate logo sign on south wall
    box(0, 2.4, 17.7, 5.2, 0.8, 0.08, C.red, matMetal)
    box(0, 2.4, 17.72, 4.8, 0.44, 0.06, 0xffffff, matEmissive)
    glow(0, 2.5, 17.5, 0xff2020, 3.2)

    // Reception waiting chairs (3 chairs, decorative + collision)
    for (let cx of [-5.5, 0, 5.5]) {
      box(cx, 0.42, 9.5, 0.76, 0.1, 0.72, C.chair, matMetal)   // seat
      box(cx, 0.9, 9.9, 0.76, 0.84, 0.1, C.chair, matMetal)    // back
      box(cx, 0.22, 9.3, 0.74, 0.44, 0.06, C.deskLeg, matMetal)// front legs base
    }

    // Accent strip lighting on reception desk
    box(0, 0.56, 14.72, 6.6, 0.04, 0.04, C.brass, matEmissive)
    glow(0, 0.6, 14.72, 0xffcc66, 1.6)

    // Ceiling fluorescents
    fluorescent(-6, HH, 11.5, 2)
    fluorescent(0, HH, 11.5, 2)
    fluorescent(6, HH, 11.5, 2)

    // Emergency lights on east/west
    emergency(-16.6, 2.2, 10)
    emergency(16.6, 2.2, 10)

    // Corporate poster on west wall
    const poster1 = officePoster('PERFORMANCE\nEXCEEDS\nEXPECTATIONS',
      'Strive. Deliver. Repeat.\nYour value is your output.',
      '#14101e', '#cc2020')
    label(-16.5, 2.0, ZC - 2, 1.4, 1.75, poster1, half)

    // "YOU ARE BEING MONITORED" sign on east wall
    const poster2 = officePoster('YOU ARE BEING\nMONITORED',
      'All activity is logged.\nCompliance is mandatory.',
      '#0a0a12', '#ff3030')
    label(16.5, 2.1, ZC + 1, 1.4, 1.75, poster2, -half)
  })()

  // ══════════════════════════════════════════════════════════════════════════
  // ZONE 2 — OPEN OFFICE  (z: -3 to 5, x: -17 to 17)
  // ══════════════════════════════════════════════════════════════════════════
  ;(() => {
    const ZC = 1.0
    const HH = 3.4

    box(0, -0.05, ZC, 34, 0.1, 8, C.carpet, matCarpet)
    box(0, HH, ZC, 34, 0.12, 8, C.ceiling, matCement)
    box(-17, HH / 2, ZC, 0.3, HH, 8, C.wall, matWall)
    box(17, HH / 2, ZC, 0.3, HH, 8, C.wall, matWall)

    // Ceiling tile grid
    for (let gx = -14; gx <= 14; gx += 3.5) {
      box(gx, HH - 0.02, ZC, 0.06, 0.04, 8, C.ceilingTile, matMetal)
    }
    for (let gz = -2; gz <= 5; gz += 1.75) {
      box(0, HH - 0.02, gz, 34, 0.04, 0.06, C.ceilingTile, matMetal)
    }

    // Desk clusters — 3 rows of 4 desks
    for (let row = 0; row < 3; row++) {
      const dz = -1.8 + row * 2.5
      for (let col of [-1, 1]) {
        const dx = col * 5.5
        // Desk surface
        box(dx, 0.76, dz, 1.8, 0.06, 0.9, C.desk, matMetal)
        // Desk frame
        for (const lx of [-0.84, 0.84]) for (const lz of [-0.38, 0.38])
          box(dx + lx, 0.38, dz + lz, 0.06, 0.76, 0.06, C.deskLeg, matMetal)
        // Monitor
        box(dx, 1.2, dz - 0.3, 0.52, 0.32, 0.05, C.screen, matMetal)
        box(dx, 1.2, dz - 0.3, 0.52, 0.32, 0.03, C.screenOn, matEmissive)
        glow(dx, 1.26, dz - 0.44, C.screenOn, 0.5)
        // Chair
        box(dx, 0.42, dz + 0.52, 0.56, 0.08, 0.5, C.chair, matMetal)
        box(dx, 0.78, dz + 0.78, 0.56, 0.6, 0.08, C.chair, matMetal)
        // Collision
        block(dx, dz, 1.8, 0.9, 0.78)
      }
      // Centre aisle desks (facing north/south)
      for (let col2 of [-1, 1]) {
        const dx2 = col2 * 1.6
        box(dx2, 0.76, dz, 1.4, 0.06, 0.8, C.desk, matMetal)
        for (const lx of [-0.64, 0.64]) for (const lz of [-0.34, 0.34])
          box(dx2 + lx, 0.38, dz + lz, 0.06, 0.76, 0.06, C.deskLeg, matMetal)
        box(dx2, 1.18, dz - 0.26, 0.46, 0.28, 0.04, C.screen, matMetal)
        box(dx2, 1.18, dz - 0.26, 0.46, 0.28, 0.025, C.screenOn, matEmissive)
        box(dx2, 0.42, dz + 0.44, 0.5, 0.08, 0.44, C.chair, matMetal)
        block(dx2, dz, 1.4, 0.8, 0.78)
      }
    }

    // Scattered papers on floor (decorative flat planes)
    for (let p = 0; p < 8; p++) {
      const px = (rand() - 0.5) * 28, pz = (rand() - 0.5) * 7 + ZC
      const pg = new T.PlaneGeometry(0.4 + rand() * 0.3, 0.3 + rand() * 0.2)
      pg.applyEuler(new T.Euler(-half, rand() * PI * 0.3, 0))
      pg.translate(px, 0.015, pz)
      batch(pg, 0xe8e4d8, matFloor)
    }

    // Ceiling fluorescents (rows)
    for (let gx = -12; gx <= 12; gx += 6) {
      fluorescent(gx, HH, -1, 2.2)
      fluorescent(gx, HH, 3, 2.2)
    }

    // Partitioning dividers — low fabric panels between desk clusters
    for (let dz = -2.5; dz <= 4; dz += 2.5) {
      box(0, 0.8, dz, 34, 1.6, 0.08, C.trim, matWall)
      block(0, dz, 34, 0.08, 1.6)
    }

    // "REJECTED" banner (easter egg)
    const rejBanner = officePoster('REJECTED', 'Application #' + Math.floor(rand() * 90000 + 10000),
      '#1a0808', '#ff2020')
    label(16.5, 2.2, 1, 1.4, 1.75, rejBanner, -half)

    emergency(-16.6, 2.2, 1)
    emergency(16.6, 2.2, 1)
  })()

  // ══════════════════════════════════════════════════════════════════════════
  // ZONE 3 — MEETING ROOMS  (z: -11 to -3, x: 5 to 17)
  // Glass-walled rooms with conference tables
  // ══════════════════════════════════════════════════════════════════════════
  ;(() => {
    const ZC = -7.0
    const HH = 3.4

    box(11, -0.05, ZC, 12, 0.1, 8, C.carpet, matCarpet)
    box(11, HH, ZC, 12, 0.12, 8, C.ceiling, matCement)
    box(17, HH / 2, ZC, 0.3, HH, 8, C.wall, matWall)        // east
    box(11, HH / 2, -11, 12, HH, 0.3, C.wall, matWall)      // north divider (shared with CEO)

    // Glass south wall (opening to open office)
    glasWall(11, HH / 2, -3, 12, HH)
    // Glass internal divider (splits into 2 rooms)
    glasWall(11, HH / 2, -7, 12, HH, half)
    // North side glass (CEO side)

    // Room A — south meeting room (z: -7 to -3)
    // Conference table
    box(11, 0.78, -5, 2.8, 0.08, 1.4, C.desk, matMetal)
    block(11, -5, 2.8, 1.4, 0.78)
    for (const [tx, tz] of [[-1.2, 0], [1.2, 0], [0, 0.6], [0, -0.6]])
      box(11 + tx, 0.42, -5 + tz, 0.52, 0.08, 0.46, C.chair, matMetal)
    // Monitor on table
    box(11, 1.22, -5.5, 0.56, 0.36, 0.05, C.screen, matMetal)
    box(11, 1.22, -5.5, 0.56, 0.36, 0.03, C.screenOn, matEmissive)
    glow(11, 1.28, -5.62, C.screenOn, 0.6)

    // Room B — north meeting room (z: -11 to -7)
    box(11, 0.78, -9, 2.8, 0.08, 1.4, C.desk, matMetal)
    block(11, -9, 2.8, 1.4, 0.78)
    for (const [tx, tz] of [[-1.2, 0], [1.2, 0], [0, 0.6], [0, -0.6]])
      box(11 + tx, 0.42, -9 + tz, 0.52, 0.08, 0.46, C.chair, matMetal)

    // East wall partial windows
    for (let wz = -10; wz <= -4; wz += 3) {
      box(16.86, HH * 0.5, wz, 0.06, HH * 0.6, 1.8, C.glass, matMetal)
    }

    // Corridor wall (opening between rooms, west side open)
    box(5.15, HH / 2, ZC, 0.3, HH, 8, C.wall, matWall)    // west wall of meeting zone
    block(5.15, ZC, 0.3, 8, HH)

    fluorescent(11, HH, -5, 1.8)
    fluorescent(11, HH, -9, 1.8)

    // "INTERVIEW IN PROGRESS" sign
    const iipTex = officePoster('INTERVIEW\nIN PROGRESS', 'Please do not disturb', '#120a0a', '#ff4420')
    label(5.2, 1.9, -5, 1.1, 1.4, iipTex, -half)

    emergency(16.6, 2.2, -7)
  })()

  // ══════════════════════════════════════════════════════════════════════════
  // ZONE 4 — SERVER ROOM  (z: -11 to -3, x: -17 to -5)
  // Dark, cool, with server racks and cable runs
  // ══════════════════════════════════════════════════════════════════════════
  ;(() => {
    const ZC = -7.0
    const HH = 3.4

    box(-11, -0.05, ZC, 12, 0.1, 8, C.floor, matFloor)
    box(-11, HH, ZC, 12, 0.12, 8, C.ceiling, matCement)
    box(-17, HH / 2, ZC, 0.3, HH, 8, C.wall, matWall)       // west wall
    box(-11, HH / 2, -11, 12, HH, 0.3, C.wall, matWall)      // north (shared with CEO)

    // West wall partial — opening to open office (south) is open
    // Corridor divider (east side)
    box(-5.15, HH / 2, ZC, 0.3, HH, 8, C.wall, matWall)
    block(-5.15, ZC, 0.3, 8, HH)

    // Server racks — 2 rows of 3
    for (let row = 0; row < 2; row++) {
      const rzStart = -10 + row * 4
      for (let col = 0; col < 3; col++) {
        const rx = -15.5 + col * 3.4
        const rz = rzStart + 1.5

        // Server rack body
        box(rx, 1.1, rz, 0.6, 2.2, 0.9, C.serverRack, matMetal)
        // Front panel (texture)
        const sg = new T.BoxGeometry(0.58, 2.1, 0.02)
        const sm = new T.MeshBasicMaterial({ map: servT })
        const smesh = new T.Mesh(sg, sm)
        smesh.position.set(rx, 1.1, rz + 0.46)
        smesh.applyMatrix4(transform)
        scene.add(smesh)
        // LED indicators
        glow(rx, 1.5 + rand() * 0.8, rz + 0.5, rand() > 0.3 ? C.serverLED : C.serverLED2, 0.22)
        glow(rx, 0.8 + rand() * 0.4, rz + 0.5, C.serverLED, 0.16)

        block(rx, rz, 0.6, 0.9, 2.2)
      }
      // Overhead cable trays
      box(-11, HH - 0.25, rzStart + 1.5, 11.5, 0.08, 0.3, C.steel, matMetal)
      // Hanging cables
      for (let ci = -14; ci <= -8; ci += 1.4) {
        pipe(ci, HH - 0.25, rzStart + 1.5, ci, HH - 0.25 - (0.5 + rand() * 0.8), rzStart + 1.5, 0.018, C.deskLeg, matMetal)
      }
    }

    // Green ambient server glow
    const serverGlow = new T.PointLight(0x00ff44, 1.2, 8, 2)
    serverGlow.position.set(-11, 1.4, -7)
    scene.add(serverGlow)
    pointLights.push(serverGlow)

    // Emergency red fill
    emergency(-16.6, 2.2, -7)
    emergency(-8, 1.8, -7)

    // "ACCESS RESTRICTED" sign
    const arTex = officePoster('ACCESS\nRESTRICTED', 'Authorised Personnel Only\nID Required', '#0a0a0a', '#ff2020')
    label(-5.2, 2.1, -7, 1.2, 1.5, arTex, half)
  })()

  // ══════════════════════════════════════════════════════════════════════════
  // ZONE 5 — HR DEPARTMENT  (z: -11 to -3, x: -5 to 5)
  // Central corridor zone — threatening, decorated with rejection notices
  // ══════════════════════════════════════════════════════════════════════════
  ;(() => {
    const ZC = -7.0
    const HH = 3.4

    box(0, -0.05, ZC, 10, 0.1, 8, C.carpet, matCarpet)
    box(0, HH, ZC, 10, 0.12, 8, C.ceiling, matCement)
    // North wall (shared with CEO)
    box(0, HH / 2, -11, 10, HH, 0.3, C.wall, matWall)

    // HR Manager desk (imposing, elevated platform)
    box(0, 0.12, -8.5, 10, 0.24, 2.5, C.trim, matMetal)   // platform
    box(0, 0.76, -8.5, 3.6, 0.1, 1.2, C.desk, matMetal)    // desk top
    block(0, -8.5, 3.6, 1.2, 0.86)
    for (const lx of [-1.72, 1.72]) for (const lz of [-0.54, 0.54])
      box(lx, 0.5, -8.5 + lz, 0.08, 1, 0.08, C.deskLeg, matMetal)
    // HR name plate
    box(0, 1.14, -8.96, 0.9, 0.12, 0.04, C.brass, matEmissive)
    glow(0, 1.14, -8.9, 0xffcc44, 0.5)

    // Filing cabinets
    for (let fx of [-4, 4]) {
      for (let fz = -10; fz <= -5; fz += 2.1) {
        box(fx, 0.68, fz, 0.72, 1.36, 0.5, C.steel, matMetal)
        block(fx, fz, 0.72, 0.5, 1.36)
        // Drawer handles
        box(fx, 0.52, fz + 0.27, 0.3, 0.04, 0.03, C.steel, matMetal)
        box(fx, 1.07, fz + 0.27, 0.3, 0.04, 0.03, C.steel, matMetal)
      }
    }

    // Rejection notices on north wall
    const rejTex  = officePoster('YOUR\nAPPLICATION\nHAS BEEN\nUNSUCCESSFUL',
      'Thank you for your interest.\nWe will not be proceeding.', '#120808', '#dd1818')
    label(2.5, 2.2, -10.8, 1.5, 2.0, rejTex, 0)
    label(-2.5, 2.2, -10.8, 1.5, 2.0, rejTex, 0)

    // "HR DEPARTMENT" header sign
    box(0, HH - 0.42, -10.86, 4.8, 0.52, 0.1, C.red, matMetal)
    box(0, HH - 0.42, -10.88, 4.4, 0.32, 0.08, 0xffffff, matEmissive)
    glow(0, HH - 0.42, -10.7, 0xff2020, 2.4)

    fluorescent(-2, HH, -7, 1.6)
    fluorescent(2, HH, -7, 1.6)
    emergency(0, 2.0, -5)
  })()

  // ══════════════════════════════════════════════════════════════════════════
  // ZONE 6 — CEO OFFICE  (z: -18 to -11, x: -17 to 17)
  // Final boss arena — large executive space
  // Evac point: (0, 0, -12)
  // ══════════════════════════════════════════════════════════════════════════
  ;(() => {
    const ZC = -14.5
    const HH = 4.0   // CEO office has higher ceiling

    box(0, -0.05, ZC, 34, 0.1, 7, C.floor, matFloor)
    box(0, HH, ZC, 34, 0.14, 7, C.ceiling, matCement)

    // North wall — large corporate windows
    box(0, HH / 2, -18, 34, HH, 0.3, C.wall, matWall)
    // Large windows in north wall
    for (let wx = -12; wx <= 12; wx += 6) {
      box(wx, HH * 0.44, -17.86, 3.8, HH * 0.72, 0.18, C.glass, matMetal)
      glow(wx, HH * 0.44, -17.7, 0x334455, 2.4)
    }

    // Side walls
    box(-17, HH / 2, ZC, 0.3, HH, 7, C.wall, matWall)
    box(17, HH / 2, ZC, 0.3, HH, 7, C.wall, matWall)

    // CEO's executive desk (imposing)
    box(0, 0.84, -15.2, 5.4, 0.1, 2.0, C.desk, matMetal)
    block(0, -15.2, 5.4, 2.0, 0.86)
    for (const [lx, lz] of [[-2.6, -0.86], [2.6, -0.86], [-2.6, 0.86], [2.6, 0.86]])
      box(lx, 0.42, -15.2 + lz, 0.1, 0.84, 0.1, C.deskLeg, matMetal)
    // Desk ornaments
    box(-1.8, 1.26, -15.7, 0.08, 0.84, 0.08, C.brass, matEmissive)   // flag post
    box(0.8, 0.98, -15.7, 0.42, 0.28, 0.04, C.screen, matMetal)
    box(0.8, 0.98, -15.7, 0.42, 0.28, 0.025, C.screenOn, matEmissive)
    glow(0, 1.1, -15.4, 0xffcc44, 0.9)
    glow(0.8, 1.04, -15.84, C.screenOn, 0.5)

    // CEO's chair (throne-like)
    box(0, 0.52, -14.1, 0.78, 0.1, 0.72, C.chair, matMetal)
    box(0, 1.3, -13.72, 0.78, 1.5, 0.1, C.chair, matMetal)

    // Side credenzas
    for (const sx of [-8.5, 8.5]) {
      box(sx, 0.5, -15.5, 3.2, 1, 0.56, C.desk, matMetal)
      block(sx, -15.5, 3.2, 0.56, 1)
      box(sx, 1.04, -15.5, 3.0, 0.08, 0.5, C.steel, matMetal)
    }

    // Trophy display on west wall
    for (let tx = 0; tx < 4; tx++) {
      box(-16.3, 1.2 + tx * 0.08, -13 - tx * 0.5, 0.3, 0.6, 0.1, C.brass, matEmissive)
    }
    glow(-16, 1.4, -13, 0xffcc33, 1.2)

    // Large "JOBPOCALYPSE CORP" sign above north windows
    box(0, HH - 0.46, -17.72, 10, 0.68, 0.14, C.red, matMetal)
    box(0, HH - 0.46, -17.74, 9.4, 0.42, 0.1, 0xffffff, matEmissive)
    glow(0, HH - 0.42, -17.5, 0xff2020, 4)

    // Ceiling fluorescents (dramatic rows)
    fluorescent(-8, HH, ZC, 2.4)
    fluorescent(0, HH, ZC, 2.4)
    fluorescent(8, HH, ZC, 2.4)

    // Emergency lighting
    for (const ex of [-14, -7, 0, 7, 14])
      emergency(ex, 1.9, -11.3)

    // Boss intro platform (subtle raised area at x=0, z=-12)
    box(0, 0.08, -12, 5, 0.16, 3, C.trim, matMetal)

    emergency(-16.6, 2.4, ZC)
    emergency(16.6, 2.4, ZC)
  })()

  // ══════════════════════════════════════════════════════════════════════════
  // CONNECTIVE WALLS — North/south zone dividers (between Reception / Open Office)
  // ══════════════════════════════════════════════════════════════════════════
  // Transition wall reception → open office (z=5) — opening in centre for doorway
  box(-10, 1.7, 5, 14, 3.4, 0.3, C.wall, matWall)
  block(-10, 5, 14, 0.3, 3.4)
  box(10, 1.7, 5, 14, 3.4, 0.3, C.wall, matWall)
  block(10, 5, 14, 0.3, 3.4)
  // Door frame centre opening (no wall at x: -3 to 3) — walkable
  // Header above door
  box(0, 3.05, 5, 6, 0.6, 0.3, C.wall, matWall)

  // Open office → back zone transition (z=-3)
  // Three openings for the three back zones
  box(-14, 1.7, -3, 6, 3.4, 0.3, C.wall, matWall)   // west segment (server room entry)
  block(-14, -3, 6, 0.3, 3.4)
  box(0, 1.7, -3, 10, 3.4, 0.3, C.wall, matWall)    // centre (HR)
  block(0, -3, 10, 0.3, 3.4)
  box(14, 1.7, -3, 6, 3.4, 0.3, C.wall, matWall)    // east (meeting rooms)
  block(14, -3, 6, 0.3, 3.4)
  // Headers
  box(-14, 3.05, -3, 6, 0.6, 0.3, C.wall, matWall)
  box(0, 3.05, -3, 10, 0.6, 0.3, C.wall, matWall)
  box(14, 3.05, -3, 6, 0.6, 0.3, C.wall, matWall)

  // ══════════════════════════════════════════════════════════════════════════
  // BUY STATIONS
  // Placed around the open office perimeter as supply terminals
  // ══════════════════════════════════════════════════════════════════════════
  function station(x, z, id, color, labelStr) {
    // Terminal body
    box(x, 0.68, z, 0.56, 1.36, 0.42, C.steel, matMetal)
    block(x, z, 0.56, 0.42, 1.36)
    box(x, 1.38, z, 0.5, 0.06, 0.38, C.trim, matMetal)   // top cap
    // Screen face
    box(x, 1.0, z + 0.22, 0.42, 0.52, 0.04,
        id === 'ammo' ? 0x00aaff : id === 'power' ? 0xff8800 : id === 'shotgun' ? 0xaa44ff : 0x00ff88,
        matEmissive)
    glow(x, 1.0, z + 0.26,
        id === 'ammo' ? 0x0088ff : id === 'power' ? 0xff6600 : id === 'shotgun' ? 0x9933ff : 0x00ff66, 0.9)
    stations.push({ x, z, id, color })
  }

  // Ammo — west wall of open office
  station(-15.5, 1.5, 'ammo', '#60f3fd', 'AMMO TERMINAL')
  // Power upgrade — east wall of open office
  station(15.5, 0.5, 'power', '#ff9441', 'UPGRADE TERMINAL')
  // Shotgun — south wall of reception
  station(-8, 16.5, 'shotgun', '#e5b2ff', 'ARMORY TERMINAL')
  // Health — HR department area
  station(3.5, -6.5, 'health', '#5bffab', 'CONFIDENCE BOOST')

  // ══════════════════════════════════════════════════════════════════════════
  // DECORATION — scattered resume papers on floor throughout
  // ══════════════════════════════════════════════════════════════════════════
  for (let i = 0; i < 22; i++) {
    const px = (rand() - 0.5) * 30
    const pz = (rand() - 0.5) * 32
    const pg = new T.PlaneGeometry(0.3 + rand() * 0.25, 0.22 + rand() * 0.15)
    pg.applyEuler(new T.Euler(-half, (rand() - 0.5) * 0.4, 0))
    pg.translate(px, 0.012, pz)
    batch(pg, 0xe4e0d6, matFloor)
  }

  // ══════════════════════════════════════════════════════════════════════════
  // MERGE ALL BATCHED GEOMETRY
  // ══════════════════════════════════════════════════════════════════════════
  for (const [mat, list] of batches) {
    const merged = mergeGeometries(list)
    if (!merged) continue
    const mesh = new T.Mesh(merged, mat)
    mesh.castShadow = mesh.receiveShadow = (mat !== matEmissive && mat !== matGlass)
    scene.add(mesh)
    list.forEach(g => g.dispose())
  }
  batches.clear()

  // ══════════════════════════════════════════════════════════════════════════
  // ENEMY SPAWN GATES — perimeter and interior points
  // Spread across all 6 zones so enemies flow through every area
  // ══════════════════════════════════════════════════════════════════════════
  const gates = [
    // Reception perimeter (south)
    [-12, 17], [12, 17], [-8, 16], [8, 16],
    // Open office east/west corridors
    [-16, 1], [16, 1], [-16, -1], [16, -1],
    // Server room back
    [-14, -10], [-8, -10],
    // Meeting rooms back
    [14, -10], [8, -10],
    // HR department
    [0, -10], [-4, -10], [4, -10],
    // CEO office sides
    [-14, -17], [14, -17], [-7, -17], [7, -17],
  ]

  // Wave-1 fixed spawns (line of sight to player at z=10.7)
  const starts = [
    [0, 16.5], [-5, 15], [5, 15], [-10, 14], [10, 14],
  ]

  // ══════════════════════════════════════════════════════════════════════════
  // ANIMATED UPDATE LOOP
  // ══════════════════════════════════════════════════════════════════════════
  let hqTime = 0

  function update(dt, t, camera) {
    hqTime += dt

    // Sky dome doesn't exist in an interior map — no skybox to track.
    // Flicker fluorescent lights
    for (const fl of fluoLights) {
      fl.flickerTimer -= dt
      if (fl.flickerTimer <= 0) {
        // Occasional random flicker
        fl.light.intensity = fl.base * (0.3 + rand() * 0.7)
        fl.flickerTimer = 0.06 + rand() * (rand() > 0.95 ? 0.4 : 3.5)
      } else {
        fl.light.intensity += (fl.base - fl.light.intensity) * min(1, dt * 8)
      }
    }

    // Pulse emergency lights
    for (const el of emergencyLights) {
      const pulse = 0.4 + 0.6 * Math.pow(max(0, sin(hqTime * 2.4 + el.phase)), 2)
      el.light.intensity = 2.2 * pulse
    }
  }

  return {
    range: undefined,
    boxes,
    gates,
    starts,
    stations,
    surfaces,
    shade,
    shine,
    update,
    sun,
    daylight: false,
  }
}
