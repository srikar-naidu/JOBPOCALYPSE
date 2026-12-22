import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { prizes } from './loot-box.js'

const { sin, cos, PI } = Math
const shell = 0x36434b,
  iron = 0x192129,
  steel = 0x829099,
  brass = 0xe19a36,
  light = 0xffcf69

// Combine all static crate parts into one draw call; only the lid and floating
// weapon preview animate separately.
function assembly(parent, material) {
  const pieces = []
  function part(geometry, paint, x, y, z) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    const colors = new Float32Array(g.attributes.position.count * 3)
    const tint = new T.Color(paint)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    pieces.push(g.translate(x, y, z))
  }
  return {
    box(color, x, y, z, w, h, d, roll = 0, bevel = 0) {
      const g = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d)
      part(g.rotateZ(roll), color, x, y, z)
    },
    pin(color, x, y, z, radius, length, horizontal = false) {
      const g = new T.CylinderGeometry(radius, radius, length, 12)
      part(horizontal ? g.rotateZ(PI / 2) : g.rotateX(PI / 2), color, x, y, z)
    },
    finish() {
      const mesh = new T.Mesh(mergeGeometries(pieces), material)
      parent.add(mesh)
      return mesh
    },
  }
}

// Prebuild all low-poly weapon preview silhouettes once at startup so opening
// the box never creates new geometry mid-combat.
function preview(parent, material, rim, id) {
  const build = assembly(parent, material)
  const { box, pin } = build
  const plasma = id === 'plasma',
    revolver = id === 'revolver'
  const pistol = plasma || revolver
  const sniper = id === 'sniper',
    compact = id === 'smg',
    heavy = id === 'lmg'
  const accent = plasma ? 0x58ffff : brass
  const end = compact ? 0.4 : sniper ? 0.79 : 0.61
  box(iron, -0.085, -0.056, 0, 0.084, 0.202, 0.088, -0.34)
  box(shell, 0, 0.044, 0, 0.35, 0.13, 0.107, 0, 0.014)
  box(steel, 0, 0.11, 0, 0.27, 0.019, 0.085)
  box(accent, -0.119, -0.153, 0, 0.086, 0.018, 0.09, -0.34)
  if (!pistol) {
    box(iron, -0.27, 0.06, 0, 0.22, 0.059, 0.067)
    box(compact ? steel : shell, -0.39, 0.04, 0, 0.17, compact ? 0.04 : 0.102, 0.081, 0.12)
    box(iron, -0.483, 0.009, 0, 0.041, 0.155, 0.093, 0.09)
    const length = compact ? 0.106 : 0.237
    box(id === 'shotgun' ? 0xae6742 : shell, 0.167 + length / 2, 0.063, 0, length, 0.078, 0.084)
    pin(iron, (0.18 + end) / 2, 0.091, 0, 0.025, end - 0.18, true)
    pin(steel, end, 0.091, 0, 0.036, 0.081, true)
    for (let i = 0; i < (compact ? 3 : 6); i++) box(iron, 0.19 + 0.032 * i, 0.059, 0, 0.015, 0.04, 0.089)
    if (sniper) {
      box(iron, -0.039, 0.158, 0, 0.105, 0.061, 0.064)
      pin(iron, -0.01, 0.205, 0, 0.037, 0.334, true)
      for (const side of [-1, 1]) pin(steel, -0.01 + 0.166 * side, 0.205, 0, 0.053, 0.069, true)
    } else if (id !== 'shotgun') box(iron, -0.086, 0.143, 0, 0.081, 0.063, 0.08)
    if (heavy) {
      pin(iron, 0.086, -0.086, 0, 0.119, 0.166)
      pin(brass, 0.086, -0.086, 0, 0.066, 0.171)
    } else if (id === 'shotgun') pin(iron, 0.359, 0.022, 0, 0.023, 0.432, true)
    else
      box(
        iron,
        0.095,
        -0.087,
        0,
        compact ? 0.057 : 0.098,
        sniper ? 0.126 : 0.186,
        0.074,
        compact ? -0.1 : 0.24
      )
  } else if (plasma) {
    pin(steel, 0.196, 0.075, 0, 0.081, 0.273, true)
    for (let i = 0; i < 4; i++) pin(accent, 0.143 + i * 0.049, 0.075, 0, 0.095, 0.021, true)
    box(accent, -0.109, 0.127, 0, 0.088, 0.035, 0.109)
  } else {
    pin(brass, 0.018, 0.056, 0, 0.085, 0.143, true)
    pin(steel, 0.196, 0.083, 0, 0.043, 0.245, true)
    box(iron, 0.27, 0.13, 0, 0.033, 0.033, 0.029)
  }
  for (const side of [-1, 1]) box(accent, -0.075, 0.066, side * 0.054, 0.095, 0.021, 0.009)
  const model = build.finish()
  model.geometry.center()
  model.add(new T.LineSegments(new T.EdgesGeometry(model.geometry, 34), rim))
  model.scale.setScalar(pistol ? 1.36 : 1)
  model.visible = false
  return model
}

function texture(draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function emblem(c) {
  c.translate(128, 128)
  c.beginPath()
  for (let i = 0; i <= 6; i++) c.lineTo(101 * sin((i * PI) / 3), 101 * cos((i * PI) / 3))
  c.fillStyle = '#201708'
  c.fill()
  c.shadowBlur = 20
  c.strokeStyle = c.shadowColor = '#ffac22'
  c.lineWidth = 9
  c.stroke()
  c.fillStyle = '#fff1b4'
  c.textAlign = 'center'
  c.font = 'bold 148px Arial'
  c.fillText('?', 0, 53)
}

export function createCache(scene, x, z) {
  const root = new T.Group(),
    hinge = new T.Group()
  root.position.set(x, 0, z)
  hinge.position.set(0, 0.7, -0.425)
  root.add(hinge)
  scene.add(root)
  const metal = new T.MeshPhongMaterial({ vertexColors: true, shininess: 34, specular: 0x48413d })
  const lit = new T.MeshBasicMaterial({ vertexColors: true })
  const body = assembly(root, metal),
    lid = assembly(hinge, metal),
    lights = assembly(root, lit)
  body.box(iron, 0, 0.098, 0, 1.82, 0.167, 0.93, 0, 0.035)
  body.box(shell, 0, 0.393, 0, 1.764, 0.464, 0.862, 0, 0.048)
  body.box(iron, 0, 0.636, 0, 1.825, 0.098, 0.916, 0, 0.023)
  lights.box(0xff9a29, 0, 0.689, 0, 1.735, 0.024, 0.815)
  body.box(iron, 0, 0.696, 0, 1.657, 0.014, 0.748)
  lights.box(light, 0, 0.701, 0, 1.583, 0.005, 0.664)
  for (let i = -8; i <= 8; i++) {
    body.box(shell, i * 0.092, 0.702, 0, 0.077, 0.005, 0.594)
    lights.box(0xffe4ab, i * 0.092, 0.703, 0, 0.041, 0.004, 0.114)
  }
  lid.box(iron, 0, 0.103, 0.425, 1.838, 0.196, 0.934, 0, 0.028)
  lid.box(shell, 0, 0.195, 0.425, 1.683, 0.111, 0.819, 0, 0.05)
  lid.box(steel, 0, -0.004, 0.425, 1.61, 0.023, 0.695)
  lid.box(shell, 0, -0.024, 0.425, 1.54, 0.022, 0.639)
  for (let i = -4; i <= 4; i++) lid.box(iron, i * 0.151, -0.039, 0.425, 0.068, 0.023, 0.52)
  for (const side of [-1, 1]) {
    body.box(steel, side * 0.889, 0.357, 0, 0.05, 0.505, 0.838)
    body.box(iron, side * 0.91, 0.381, 0, 0.03, 0.228, 0.446)
    body.box(brass, side * 0.915, 0.383, 0, 0.02, 0.044, 0.34)
    lid.box(brass, side * 0.58, 0.187, 0.425, 0.113, 0.146, 0.864, 0, 0.014)
    body.pin(steel, side * 0.56, 0.699, -0.424, 0.05, 0.303, true)
    for (const back of [-1, 1]) {
      body.box(iron, side * 0.813, 0.39, 0.431 * back, 0.155, 0.496, 0.074)
      body.box(brass, side * 0.813, 0.402, 0.469 * back, 0.097, 0.392, 0.01)
      body.box(iron, side * 0.58, 0.378, 0.438 * back, 0.135, 0.475, 0.066)
      body.box(steel, side * 0.58, 0.502, 0.459 * back, 0.102, 0.222, 0.027)
      for (const y of [0.203, 0.545]) body.pin(steel, side * 0.814, y, 0.47 * back, 0.024, 0.01)
      for (let i = 0; i < 4; i++)
        body.box(steel, side * 0.343, 0.24 + i * 0.063, 0.431 * back, 0.269, 0.02, 0.037)
      lights.box(light, side * 0.355, 0.635, 0.46 * back, 0.502, 0.021, 0.014)
      lid.box(brass, side * 0.58, 0.106, 0.425 + 0.45 * back, 0.115, 0.193, 0.033)
    }
  }
  body.finish().castShadow = true
  lid.finish()
  lights.finish()
  const badge = texture(emblem)
  for (const side of [-1, 1]) {
    const seal = new T.Mesh(
      new T.PlaneGeometry(0.47, 0.47),
      new T.MeshBasicMaterial({ map: badge, transparent: true })
    )
    seal.position.set(0, 0.399, side * 0.458)
    seal.rotation.y = side < 0 ? PI : 0
    root.add(seal)
  }
  const marker = new T.Sprite(new T.SpriteMaterial({ map: badge, depthWrite: false, fog: false }))
  marker.scale.setScalar(0.75)
  const glow = new T.PointLight(0xffa229, 2, 3.9)
  glow.position.set(0, 1.03, 0.09)
  const column = new T.Sprite(
    new T.SpriteMaterial({
      map: texture(c => {
        const fade = c.createLinearGradient(0, 0, 256, 0)
        fade.addColorStop(0, '#ff8b0800')
        fade.addColorStop(0.42, '#ff9d2138')
        fade.addColorStop(0.5, '#ffce6199')
        fade.addColorStop(0.58, '#ff9d2138')
        fade.addColorStop(1, '#ff8b0800')
        c.fillStyle = fade
        c.fillRect(0, 0, 256, 256)
        c.globalCompositeOperation = 'destination-in'
        const alpha = c.createLinearGradient(0, 0, 0, 256)
        alpha.addColorStop(0, '#0000')
        alpha.addColorStop(0.87, '#000')
        alpha.addColorStop(1, '#0000')
        c.fillStyle = alpha
        c.fillRect(0, 0, 256, 256)
      }),
      depthWrite: false,
      blending: T.AdditiveBlending,
      fog: false,
    })
  )
  column.scale.set(1.05, 13, 1)
  column.position.y = 7.1
  root.add(glow, marker, column)
  const dust = new T.BufferGeometry()
  const motes = new T.BufferAttribute(new Float32Array(34 * 3), 3).setUsage(T.DynamicDrawUsage)
  dust.setAttribute('position', motes)
  dust.boundingSphere = new T.Sphere(new T.Vector3(0, 1.45, 0), 1.4)
  const sparks = new T.Points(
    dust,
    new T.PointsMaterial({
      color: light,
      size: 0.015,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  )
  const mount = new T.Group()
  root.add(sparks, mount)
  const models = new Map()
  const finish = metal.clone()
  finish.emissive.setHex(0x191711)
  finish.polygonOffset = true
  finish.polygonOffsetFactor = finish.polygonOffsetUnits = 1
  const rim = new T.LineBasicMaterial({ color: 0xffcc69, transparent: true, opacity: 0.62 })
  for (const id of prizes) models.set(id, preview(mount, finish, rim, id))
  let time = 0,
    open = 0,
    selected
  function update(dt, phase, weapon, player) {
    time += dt
    const active = phase !== 'idle'
    open = dt ? T.MathUtils.clamp(open + dt * (active ? 3.7 : -4.4), 0, 1) : Number(active)
    const lift = open * open * (3 - 2 * open)
    hinge.rotation.x = -1.9 * lift
    // Hide the floating 3D marker once the player gets close enough for the HUD prompt.
    const dx = player.x - x,
      dz = player.z - z
    marker.material.opacity = T.MathUtils.smoothstep(Math.hypot(dx, dz), 2.35, 3.6)
    marker.visible = !active && marker.material.opacity > 0
    marker.position.y = 1.61 + 0.048 * sin(time * 2.5)
    glow.intensity = (1.7 + lift * 3.1) * (1 + 0.14 * sin(time * 6))
    column.material.opacity = 0.71 - 0.38 * lift + 0.08 * sin(time * 4)
    const shown = active ? models.get(weapon) : null
    if (selected !== shown) {
      if (selected) selected.visible = false
      selected = shown
      if (shown) shown.visible = true
    }
    mount.visible = open > 0.43
    mount.position.y = 0.85 + 0.84 * lift + 0.045 * sin(time * 3.2)
    // Add end-cap bevels so the crate remains easy to recognize from the sides.
    mount.rotation.y = Math.atan2(dx, dz) + 0.38 * sin(time * 1.75)
    mount.rotation.z = 0.068 * cos(time * 2.55)
    mount.scale.setScalar(phase === 'ready' ? 1.11 : 0.94)
    sparks.material.opacity = 0.45 + 0.54 * lift
    for (let i = 0; i < motes.count; i++) {
      const t = (i * 0.618 + time * (0.33 + 0.07 * (i % 4))) % 1
      motes.setXYZ(i, 0.69 * sin(i * 5.7 + t * 0.4), 0.75 + t * (0.66 + lift), 0.38 * cos(i * 2.1 + t * 0.8))
    }
    motes.needsUpdate = true
  }
  return { id: 'box', x, z, color: '#ffce63', update }
}
