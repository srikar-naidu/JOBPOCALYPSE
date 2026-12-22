import * as T from 'three'
import { Surfaces } from './colliders.js'
import { haze } from './outpost.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import pavement from '../assets/terrain.webp'
import red from '../assets/red.webp'
import metal from '../assets/metal.webp'
import cement from '../assets/cement.webp'

const { PI, sin, cos } = Math,
  half = PI / 2

function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export async function buildSector(scene) {
  let seed = 409
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const loader = new T.TextureLoader()
  const [road, rust, sheet, concrete] = await Promise.all(
    [pavement, red, metal, cement].map(async url => {
      const t = await loader.loadAsync(url)
      t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      return t
    })
  )

  const shade = haze('#040608', true)
  const shine = haze()

  // Procedural smoky dusk sky dome with a warm ember horizon and distant city silhouettes.
  const skyTex = canvas(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#0a0d14')
    g.addColorStop(0.45, '#191822')
    g.addColorStop(0.72, '#3d221c')
    g.addColorStop(0.86, '#7c3820')
    g.addColorStop(1, '#151215')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)

    // Soft sunset glow on the western horizon.
    const sunGlow = c.createRadialGradient(w * 0.28, h * 0.78, 8, w * 0.28, h * 0.78, 220)
    sunGlow.addColorStop(0, 'rgba(255, 160, 82, 0.55)')
    sunGlow.addColorStop(0.45, 'rgba(215, 78, 36, 0.24)')
    sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    c.fillStyle = sunGlow
    c.fillRect(0, 0, w, h)

    // Distant ruined skyline silhouettes along the horizon band.
    c.fillStyle = '#100e13'
    for (let x = 0; x < w; x += 14) {
      const bh = 18 + rand() * 54
      const bw = 10 + rand() * 14
      c.fillRect(x, h * 0.84 - bh, bw, bh + 30)
      if (rand() > 0.72) {
        c.fillStyle = 'rgba(255, 120, 48, 0.35)'
        c.fillRect(x + 3, h * 0.84 - bh + 5, 2, 2)
        c.fillStyle = '#100e13'
      }
    }
  })
  const sky = new T.Mesh(
    new T.SphereGeometry(102, 48, 28),
    new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, depthWrite: false, fog: false })
  )
  sky.renderOrder = -10
  scene.add(sky)
  scene.fog = new T.FogExp2(0x1b1517, 0.021)

  const ambient = new T.HemisphereLight(0x6d7d92, 0x2a1d19, 1.45)
  const sun = new T.DirectionalLight(0xffb470, 2.35)
  sun.position.set(-16, 12, -22)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -28, right: 28, bottom: -26, top: 26, near: 0.1, far: 74 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.027
  sun.shadow.bias = -0.00032
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.add(ambient, sun)

  const boxes = []
  const surfaces = new Surfaces()
  const batches = new Map()
  const gates = [
    [0, -18],
    [7, -17.5],
    [-7, -17.5],
    [-18, -6],
    [-18, 8],
    [18, -6],
    [18, 9],
    [0, 18],
  ]

  const mat = (color, tex, opts = {}) =>
    new T.MeshPhongMaterial({
      color,
      map: tex,
      shininess: opts.shininess ?? 24,
      specular: opts.specular ?? 0x22262a,
      ...opts,
    })

  const darkSteel = mat(0x282d33, sheet, { shininess: 48, specular: 0x444b54 })
  const wallMat = mat(0x52565a, concrete, { shininess: 14 })
  const oliveMat = mat(0x4b533b, sheet, { shininess: 22 })
  const hazardMat = mat(0xb88424, sheet, { shininess: 26 })
  const rustMat = mat(0x7c3326, rust, { shininess: 20 })
  const tentMat = mat(0x3a4a44, concrete, { shininess: 10 })
  const emissive = new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })

  function pushBatch(geometry, material) {
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(geometry)
  }

  function box(x, y, z, w, h, d, material, tag = 'concrete', solid = false, ry = 0) {
    const g = new T.BoxGeometry(w, h, d)
    if (ry) g.rotateY(ry)
    g.translate(x, y, z)
    pushBatch(g, material)
    if (tag) surfaces.add(g.clone(), tag)
    if (solid) boxes.push({ x, z, w, h: y + h / 2, d })
  }

  function glowBox(x, y, z, w, h, d, hex) {
    const g = new T.BoxGeometry(w, h, d)
    const c = new T.Color(hex)
    const count = g.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.translate(x, y, z)
    pushBatch(g, emissive)
  }

  // Perimeter retaining walls and corner guard towers.
  for (const [x, z, w, d] of [
    [0, -20.5, 42, 1.2],
    [0, 20.5, 42, 1.2],
    [-20.5, 0, 1.2, 42],
    [20.5, 0, 1.2, 42],
  ]) {
    box(x, 1.9, z, w, 3.8, d, wallMat, 'concrete', true)
    box(x, 3.95, z, w, 0.25, d * 0.4, darkSteel, 'metal', false)
  }

  const strobes = []
  for (const [tx, tz] of [
    [-17.5, -17.5],
    [17.5, -17.5],
    [-17.5, 17.5],
    [17.5, 17.5],
  ]) {
    for (const dx of [-0.9, 0.9])
      for (const dz of [-0.9, 0.9]) box(tx + dx, 3.2, tz + dz, 0.22, 6.4, 0.22, darkSteel, 'metal')
    box(tx, 6.5, tz, 2.5, 0.35, 2.5, darkSteel, 'metal')
    box(tx, 7.6, tz, 2.1, 1.8, 2.1, oliveMat, 'metal')
    glowBox(tx, 7.8, tz, 2.15, 0.45, 2.15, 0xffaa55)
    const strobe = new T.Sprite(
      new T.SpriteMaterial({ map: shine, color: 0xff3b24, blending: T.AdditiveBlending, depthWrite: false })
    )
    strobe.position.set(tx, 8.9, tz)
    strobe.scale.setScalar(2.4)
    scene.add(strobe)
    strobes.push(strobe)
  }

  // Overhead quarantine checkpoint gantry spanning the center road at z = -5.
  box(-4.2, 2.7, -5, 0.45, 5.4, 0.45, darkSteel, 'metal', true)
  box(4.2, 2.7, -5, 0.45, 5.4, 0.45, darkSteel, 'metal', true)
  box(0, 5.2, -5, 9.2, 0.55, 0.65, darkSteel, 'metal')
  const signTex = canvas(512, 128, (c, w, h) => {
    c.fillStyle = '#181a1c'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#e09a26'
    for (let x = -32; x < w; x += 40) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + 20, 0)
      c.lineTo(x + 6, 18)
      c.lineTo(x - 14, 18)
      c.fill()
      c.beginPath()
      c.moveTo(x, h - 18)
      c.lineTo(x + 20, h - 18)
      c.lineTo(x + 6, h)
      c.lineTo(x - 14, h)
      c.fill()
    }
    c.fillStyle = '#f2f2ee'
    c.font = 'bold 38px Impact, sans-serif'
    c.textAlign = 'center'
    c.fillText('SECTOR 04 // QUARANTINE', w / 2, 78)
  })
  const signBoard = new T.Mesh(
    new T.BoxGeometry(5.6, 1.35, 0.16),
    new T.MeshBasicMaterial({ map: signTex })
  )
  signBoard.position.set(0, 5.15, -5)
  scene.add(signBoard)

  // Medical triage tent on the west side with glowing cyan interior.
  box(-11.8, 1.5, -2.5, 4.6, 3.0, 6.2, tentMat, 'concrete', true)
  glowBox(-9.45, 2.2, -2.5, 0.12, 1.2, 3.8, 0x4ef2ff)
  const medLight = new T.PointLight(0x42e8ff, 9, 9)
  medLight.position.set(-8.6, 2.1, -2.5)
  scene.add(medLight)

  // Hazmat shipping containers and wrecked armored convoy vehicles forming cover loops.
  const containers = [
    [9.8, 5.5, 2.6, 2.7, 6.2, rustMat],
    [10.2, -7.2, 2.6, 2.7, 6.0, hazardMat],
    [-11.2, -11.5, 6.0, 2.7, 2.6, oliveMat],
    [10.5, -14.2, 5.6, 2.7, 2.6, rustMat],
    [-10.2, 9.5, 2.6, 2.7, 6.2, oliveMat],
  ]
  for (const [x, z, w, h, d, m] of containers) {
    box(x, h / 2, z, w, h, d, m, 'metal', true)
    // Add climbable cargo pallet beside select containers.
    box(x - (w > d ? 0 : 1.9), 0.55, z + (w > d ? 1.9 : 0), 1.3, 1.1, 1.3, hazardMat, 'wood', true)
  }

  // Concrete Jersey barriers creating chicane cover along the main road.
  for (const [x, z, w, d] of [
    [-2.4, -0.8, 2.4, 0.65],
    [2.6, -8.5, 2.4, 0.65],
    [-2.6, -14.2, 2.4, 0.65],
    [2.6, 12.2, 2.4, 0.65],
    [-5.8, 12.5, 0.65, 2.6],
  ]) {
    box(x, 0.52, z, w, 1.04, d, wallMat, 'concrete', true)
    box(x, 1.08, z, w * 0.96, 0.14, d * 0.8, hazardMat, 'concrete')
  }

  // 4 Buy Stations matching the radar colors and core survival economy.
  const stations = [
    { id: 'ammo', x: -4.8, z: 4.2, color: '#60f3fd' },
    { id: 'power', x: 4.8, z: -2.5, color: '#ff9441' },
    { id: 'shotgun', x: -10.2, z: -7.5, color: '#e5b2ff' },
    { id: 'health', x: 10.2, z: 1.5, color: '#5bffab' },
  ]
  for (const s of stations) {
    box(s.x, 0.5, s.z, 1.5, 1.0, 1.1, darkSteel, 'metal', true)
    glowBox(s.x, 1.04, s.z, 1.32, 0.08, 0.92, s.color)
    const lamp = new T.PointLight(s.color, 5.5, 5.5)
    lamp.position.set(s.x, 1.45, s.z)
    scene.add(lamp)
  }

  // Burning oil drums casting warm flickering light across the yard.
  const fires = []
  for (const [fx, fz] of [
    [-6.2, -3.2],
    [6.5, 1.8],
    [4.6, -13.5],
  ]) {
    box(fx, 0.48, fz, 0.72, 0.96, 0.72, rustMat, 'metal', true)
    const lamp = new T.PointLight(0xff6b24, 15, 9.5)
    lamp.position.set(fx, 1.3, fz)
    scene.add(lamp)
    const flame = new T.Sprite(
      new T.SpriteMaterial({ map: shine, color: 0xff7b29, blending: T.AdditiveBlending, depthWrite: false })
    )
    flame.position.set(fx, 1.28, fz)
    flame.scale.set(1.15, 1.45, 1)
    scene.add(flame)
    const sparks = Array.from({ length: 10 }, () => {
      const sp = new T.Sprite(
        new T.SpriteMaterial({ map: shine, color: 0xffaa44, blending: T.AdditiveBlending, depthWrite: false })
      )
      scene.add(sp)
      return sp
    })
    fires.push({ x: fx, z: fz, lamp, flame, sparks })
  }

  // Asphalt road surface with quarantine markings and baked contact shadows.
  road.repeat.set(6, 6)
  const floor = new T.Mesh(
    new T.PlaneGeometry(44, 44),
    new T.MeshPhongMaterial({ map: road, bumpMap: road, bumpScale: 0.07, shininess: 22, specular: 0x2c2828 })
  )
  floor.rotation.x = -half
  floor.receiveShadow = true
  scene.add(floor)

  const paint = canvas(2048, 2048, c => {
    c.scale(2048 / 40, 2048 / 40)
    c.translate(20, 20)
    c.globalAlpha = 0.34
    c.fillStyle = '#d49a2a'
    for (const j of [-1, 1]) {
      c.fillRect(j * 3.0, -19, 0.12, 38)
      for (let i = -19; i < 19; i += 2.6) c.fillRect(j * 3.25, i, 0.12, 1.3)
    }
    c.fillStyle = '#e8e4d8'
    c.font = 'bold 1.8px Impact, sans-serif'
    c.textAlign = 'center'
    for (const j of [-11, 1, 11]) c.fillText('QUARANTINE', 0, j)
    c.globalAlpha = 1
    c.fillStyle = '#070608'
    for (const b of boxes) {
      c.shadowColor = '#040305'
      c.shadowBlur = 38
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
      c.shadowBlur = 10
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
    }
  })
  const decal = new T.Mesh(
    new T.PlaneGeometry(40, 40),
    new T.MeshBasicMaterial({ map: paint, transparent: true, opacity: 0.78, depthWrite: false })
  )
  decal.rotation.x = -half
  decal.position.y = 0.006
  scene.add(decal)

  for (const [matKey, list] of batches) {
    const mesh = new T.Mesh(mergeGeometries(list), matKey)
    mesh.castShadow = mesh.receiveShadow = matKey !== emissive
    scene.add(mesh)
    list.forEach(g => g.dispose())
  }
  batches.clear()

  // Drifting glowing ash & ember particles.
  const ashGeo = new T.BufferGeometry(),
    positions = new Float32Array(2000 * 3)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = rand() * 44 - 22
    positions[i + 1] = rand() * 14
    positions[i + 2] = rand() * 44 - 22
  }
  ashGeo.setAttribute('position', new T.BufferAttribute(positions, 3))
  const ash = new T.Points(
    ashGeo,
    new T.PointsMaterial({
      map: shine,
      color: 0xff9452,
      transparent: true,
      depthWrite: false,
      size: 0.11,
      opacity: 0.75,
      blending: T.AdditiveBlending,
    })
  )
  scene.add(ash)

  function update(dt, t, camera) {
    sky.position.copy(camera.position)
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] += dt * (0.85 + 0.45 * sin(t + i))
      positions[i + 1] -= dt * (0.95 + 0.45 * sin(i))
      if (positions[i] > 22) positions[i] -= 44
      if (positions[i + 1] < 0) positions[i + 1] = 14
    }
    ashGeo.attributes.position.needsUpdate = true
    const pulse = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * sin(t * 5.2), 4)
    for (const s of strobes) s.material.opacity = pulse
    for (const { lamp, x, z, sparks, flame } of fires) {
      const f = rand()
      lamp.intensity = 14 + f * 9
      flame.material.opacity = 0.65 + f * 0.25
      sparks.forEach((sp, i) => {
        const k = (i * 0.382 + t * 1.15) % 1
        const w = 0.12 - 0.08 * k
        sp.position.set(x + 0.25 * cos(i * 48 + k * 3), 1.05 + k * 2.6, z + 0.25 * sin(i * 19 + k * 4))
        sp.scale.set(w, w * 2.2, 1)
        sp.material.opacity = 1 - k * k
      })
    }
  }

  return { boxes, gates, stations, surfaces, shade, shine, update, sun }
}
