import * as T from 'three'

const { cos, sin, PI } = Math
const up = new T.Vector3(0, 1, 0)

// Two pine branch textures share one atlas; each tree wraps multi-plane boughs
// around the trunk instead of using flat camera-facing billboards.
function branches(random) {
  const image = document.createElement('canvas')
  image.width = 1024
  image.height = 512
  const ctx = image.getContext('2d')
  ctx.lineCap = 'round'
  function twig(x, y, dx, dy, width, tint) {
    ctx.strokeStyle = tint
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + dx, y + dy)
    ctx.stroke()
  }
  for (const pine of [true, false]) {
    const needles = ['#1a2825', '#354638', '#526452', '#78816a']
    const frost = ['#8d9e93', '#b3c2b9', '#d2dedb', '#e7ede9']
    // Stagger long and short side needles along a slightly curved central twig.
    for (let i = 0; i < 32; i++) {
      const t = i / 32
      const x = t * 465
      const y = 256 + 26 * sin(t * PI)
      twig(x, y, 16, 2.5 * cos(t * PI), 13 - t * 11, '#39352f')
      const side = i % 2 ? 1 : -1
      const length = (0.6 + random() * 0.6) * (1 - 0.7 * t)
      const dx = (70 + random() * 78) * length
      const dy = (94 + random() * 82) * side * length
      twig(x, y, dx, dy, 3.5 * length, '#423c33')
      const dusted = random() < 0.42
      for (let j = 0; j < 20; j++) {
        const u = j / 20
        const a = x + dx * u
        const b = y + dy * u
        const ex = (random() * 56 - 13) * length
        const ey = (random() * 43 + 8) * side * length
        twig(a, b, ex, ey, 1.8, '#3e4138')
        if (!pine && random() < 0.81) continue
        const frozen = dusted && random() < 0.68
        for (let k = 0; k < (pine ? 17 : 9); k++) {
          const v = random()
          const snowy = frozen && k > 9
          const tint = (snowy ? frost : needles)[Math.floor(random() * 4)]
          twig(
            a + ex * v,
            b + ey * v - (snowy ? 4 : 0),
            random() * 21 - 8,
            (random() * 15 - 5) * side,
            pine ? 3 + random() * 5 : 5,
            tint
          )
        }
      }
    }
    ctx.translate(512, 0)
  }
  const atlas = new T.CanvasTexture(image)
  atlas.colorSpace = T.SRGBColorSpace
  return atlas
}

// Combine outer forest trees and small ground scatter into two static meshes
// that need no per-frame updates or physics bodies.
class Batch {
  xyz = []
  uv = []
  rgb = []
  indices = []
  point(p, tint, u = 0, v = 0) {
    this.xyz.push(p.x, p.y, p.z)
    this.rgb.push(tint.r, tint.g, tint.b)
    this.uv.push(u, v)
  }
  quad(start, end) {
    this.indices.push(start, start + 1, end, end, start + 1, end + 1)
  }
  add(scene, params) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, ...params }))
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
}

export function addWoodland(scene, boxes, training = false) {
  let seed = 937
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const bark = new Batch()
  const canopy = new Batch()
  const verge = new Batch()
  function tree(x, z, height, pine) {
    const angle = rand() * 2 * PI
    const lean = new T.Vector3(cos(angle), 0, sin(angle)).multiplyScalar(height * rand() * 0.09)
    const axis = t => new T.Vector3(x, height * t, z).addScaledVector(lean, t * t)
    const radius = height * (0.012 + rand() * 0.007)
    const tint = new T.Color(pine ? 0x564f42 : 0x74736b)
    for (let j = 0; j <= 7; j++) {
      const r = radius * (1 - 0.95 * j / 7) * (j ? 1 : 1.6)
      const base = bark.xyz.length / 3
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4
        const p = axis(j / 7).add(new T.Vector3(r * cos(a), 0, r * sin(a)))
        bark.point(p, tint.clone().multiplyScalar(0.35 + rand() * 0.8), i / 8, j)
        if (j) {
          const next = base + (i + 1) % 8
          bark.indices.push(base + i - 8, base + i, next, next, next - 8, base + i - 8)
        }
      }
    }
    const count = pine ? 36 : 20
    const start = pine ? 0.25 + 0.18 * rand() : 0.41 + 0.17 * rand()
    for (let i = 0; i < count; i++) {
      const t = i / count
      const a = angle + i * 2.4 + rand() * 0.56
      const anchor = axis(start + (1 - start) * t)
      const width = pine ? 0.24 * (1 - 0.85 * t) : 0.31 * (1 - 0.46 * t)
      const length = height * width * (0.64 + 0.56 * rand())
      const slope = pine ? -0.3 + t * 0.65 + 0.28 * rand() : 0.18 + t * 0.85 + rand() * 0.4
      const dir = new T.Vector3(cos(a), slope, sin(a)).normalize()
      const cross = new T.Vector3().crossVectors(dir, up).normalize()
      const hue = 0.6 + rand() * 0.53 + 0.18 * t
      const shade = new T.Color(hue, hue, hue)
      const u = pine ? 0 : 0.5
      const roll = rand() * 0.9 - 0.45
      for (const turn of [roll, roll + PI / 2]) {
        const across = cross.clone().applyAxisAngle(dir, turn)
        for (let j = 0; j <= 2; j++) {
          const center = anchor.clone().addScaledVector(dir, length * j / 2)
          if (j === 1) center.y -= length * 0.085
          const index = canopy.xyz.length / 3
          for (const side of [-1, 1]) {
            const p = center.clone().addScaledVector(across, side * length * 0.36)
            canopy.point(p, shade, u + j * 0.247, side > 0 ? 1 : 0)
          }
          if (j) canopy.quad(index - 2, index)
        }
      }
    }
  }

  // Leave an open flight corridor near the orange-lit watchtower for the evac chopper.
  for (let side = 0; side < 4; side++) {
    const a = side * PI / 2
    for (let i = 0; i < 24; i++) {
      const nearby = i < 10
      const span = nearby ? 23 : 36
      const u = span * (2 * ((nearby ? i : i - 10) + rand()) / (nearby ? 10 : 14) - 1)
      const distance = nearby ? 22.5 + rand() * 4 : 32 + rand() * 13
      const x = u * cos(a) + distance * sin(a)
      const z = u * sin(a) - distance * cos(a)
      if (nearby && ((side === 0 && Math.abs(u - 8.36) < 3) || (side === 1 && Math.abs(u - 7) < 3))) continue
      const approach = side === 0 && distance < 39 && u > -15 && u < 5
      const height = approach ? 7 + rand() * 4.5 : (nearby ? 10 : 15) + rand() * 12
      tree(x, z, height, rand() < 0.65)
    }
  }
  // Background treetops framing the open extraction approach.
  for (let i = 0; i < 7; i++) tree(-18 + i * 4.5, -42 - rand() * 5, 14 + rand() * 10, i % 3 === 0)
  if (training) {
    for (let i = 0; i < 36; i++) {
      const side = i % 2 ? 1 : -1
      tree(side * (7.5 + rand() * 6), 15 - rand() * 34, 10 + rand() * 10, rand() > .36)
    }
    for (let i = 0; i < 14; i++)
      tree(rand() * 14 - 7, -16 - rand() * 4, 8 + rand() * 8, rand() < .55)
  }
  bark.add(scene)
  canopy.add(scene, { map: branches(rand), alphaTest: 0.34 })

  const base = new T.IcosahedronGeometry(1, 1)
  const stone = new T.Color(0x65645f)
  const snow = new T.Color(0xd2dce0)
  function rock(x, z, r) {
    const p = base.attributes.position
    const h = r * (0.52 + rand() * 0.5)
    const skew = rand() - 0.5
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3().fromBufferAttribute(p, i)
      const seam = sin(v.x * 9 + v.z * 12 + x)
      const tint = v.y > 0.53 + seam * 0.21 ? snow : stone
      const color = tint.clone().multiplyScalar((0.55 + rand() * 0.44) * (v.y < 0.1 ? 0.48 : 1))
      v.multiplyScalar(1 + 0.15 * seam)
      v.set(x + r * (v.x + skew * v.y), h * (v.y - 0.12), z + r * v.z)
      verge.indices.push(verge.xyz.length / 3)
      verge.point(v, color)
    }
  }
  for (const [x, z, r] of [[-7, -27, 5], [14, -25, 4], [28, 12, 6], [-22, -9, 3], [3, 26, 5]]) {
    rock(x, z, r)
    rock(x + 3, z, r * 0.7)
  }
  const straw = new T.Color(0xbcb092)
  const root = new T.Color(0x383128)
  function grass(x, z) {
    const size = 0.13 + rand() * 0.27
    for (let i = 0; i < 19; i++) {
      const a = rand() * PI * 2
      const h = size * (0.4 + 0.68 * rand())
      const p = new T.Vector3(x + rand() * 0.22, -0.01, z + rand() * 0.22)
      const stem = verge.xyz.length / 3
      const width = new T.Vector3(-sin(a), 0, cos(a)).multiplyScalar(0.006 + 0.006 * rand())
      const tint = straw.clone().multiplyScalar(0.28 + 0.64 * rand())
      for (const sign of [-1, 1]) verge.point(p.clone().addScaledVector(width, sign), root)
      p.add(new T.Vector3(cos(a) * h * 0.17, h * 0.62, sin(a) * h * 0.17))
      for (const sign of [-1, 1]) verge.point(p.clone().addScaledVector(width, sign * 0.55), tint)
      p.add(new T.Vector3((cos(a) + 0.48) * h * 0.38, h * 0.29, sin(a) * h * 0.38))
      verge.point(p, tint)
      verge.quad(stem, stem + 2)
      verge.indices.push(stem + 2, stem + 3, stem + 4)
    }
  }
  for (const { x, z, w, d } of boxes) {
    for (let i = 0; i < (w + d) * 0.9; i++) {
      const s = rand() < 0.5 ? 1 : -1
      const north = rand() < w / (w + d)
      const px = x + (north ? (rand() - 0.5) * w : s * (w * 0.5 + 0.23))
      const pz = z + (north ? s * (d * 0.5 + 0.23) : (rand() - 0.5) * d)
      if (rand() < 0.37) rock(px, pz, 0.055 + rand() * 0.12)
      else grass(px, pz)
    }
  }
  base.dispose()
  verge.add(scene)
}
