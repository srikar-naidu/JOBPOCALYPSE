import * as T from 'three'

const radius = 0.41

// Find the closest active steel target along a shot ray before it hits cover.
// Targets fold down on impact and ignore shots until they pop back up.
export function plateHit(plates, ray, limit) {
  if (ray.direction.z >= 0) return null
  let hit = null
  for (const plate of plates) {
    if (plate.down) continue
    const t = (plate.z - ray.origin.z) / ray.direction.z
    if (t <= 0 || t >= limit) continue
    const point = ray.at(t, new T.Vector3())
    const offset = Math.hypot(point.x - plate.x, point.y - plate.y)
    if (offset > radius) continue
    limit = t
    hit = { plate, point, center: offset < radius * 0.32 }
  }
  return hit
}

export function buildRange(scene, { box, block, pipe, sign, bank, batch, canvas, rand, wall, plate, frost }) {
  // Build sandbag-filled wire gabions, wooden backstop, and snow drifts.
  const grid = canvas(256, 256, (c, size) => {
    c.fillStyle = '#74765a'
    c.fillRect(0, 0, size, size)
    for (let i = 0; i < 16000; i++) {
      c.fillStyle = rand() > 0.5 ? '#1318112e' : '#dbd6ae25'
      c.fillRect(rand() * size, rand() * size, 1 + rand() * 3, 1 + rand() * 4)
    }
    for (let i = 0; i < size; i += 16) {
      c.fillStyle = '#242823'
      c.fillRect(i, 0, 3, size)
      c.fillRect(0, i, size, 3)
      c.fillStyle = '#959884'
      c.fillRect(i, 0, 1, size)
      c.fillRect(0, i, size, 1)
    }
  })
  grid.wrapS = grid.wrapT = T.RepeatWrapping
  const mesh = new T.MeshPhongMaterial({ map: grid, bumpMap: grid, bumpScale: 0.015, vertexColors: true })
  const steel = 0x383932
  function barrier(x, z, levels) {
    for (let n = 0; n < levels; n++) {
      box(x, 0.6 + n * 1.2, z, 1.46, 1.19, 1.46, n ? 0xb5b7a3 : 0x939884, mesh, 0, 1.2)
      for (let dx of [-0.71, 0.71])
        pipe(x + dx, n * 1.2, z + 0.734, x + dx, n * 1.2 + 1.2, z + 0.734, 0.02, steel)
    }
    box(x, levels * 1.2, z, 1.46, 0.06, 1.46, 0xe7eeed, frost)
    block(x, z, 1.46, 1.46, levels * 1.2)
    bank(x + 0.52, z, 0.69, 0.18 + rand() * 0.24, 1.04)
  }
  for (let i = -10; i <= 10; i++) {
    barrier(i * 1.48, -18.4, 1 + (Math.abs(i) > 6 ? 1 : 0))
    barrier(i * 1.48, 18.75, 2)
  }
  for (let i = -11; i <= 11; i++) {
    barrier(-6.25, 1.48 * i, i > 0 && i < 8 ? 2 : 1)
    if (i > 4) barrier(6.25, 1.48 * i, 1)
  }
  // Build a jagged rock ridge along the eastern border using layered, displaced faces
  // with snow drifts gathered along the bottom.
  for (let i = 0; i < 25; i++) {
    const x = 9 + rand() * 3,
      z = 6 - rand() * 24
    const rock = new T.SphereGeometry(1, 21, 14)
    const p = rock.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j),
        v = p.getY(j),
        w = p.getZ(j)
      const scale = 1 + 0.058 * Math.sin(17 * v + u * 6) + 0.13 * Math.sin(4 * w + i)
      p.setXYZ(j, u * scale + 0.24 * v, v * scale, w * scale)
    }
    rock.computeVertexNormals()
    const size = 2 + rand() * 2.2
    rock
      .scale(size, 3 + rand() * 5, size)
      .rotateZ(-0.35)
      .translate(x, 0, z)
    batch(rock, 0x575958, wall)
    bank(x - 3.6, z, 1.77, 0.44 + rand() * 0.85, 2.3)
  }
  // Add the range overhang shelter and two yardage marker signs downrange.
  box(-9, 2, -4, 5, 4, 10, 0x8e8874, plate, 0, 2)
  box(-9, 4.1, -4, 6, 0.3, 11, 0xcad4d7, frost, 0, 3)
  for (let i = 0; i < 5; i++) box(-6.47, 2.88, -7.5 + i * 1.75, 0.1, 0.84, 1.52, 0x1e2b2c)
  for (let z of [-14.3, -6.3, 2.7]) {
    const x = z < -10 ? -4.7 : 4.85
    box(x, 1, z, 0.08, 2, 0.08, steel)
    sign(x, 1.72, z + 0.06, 1.2, 0.53, Math.round(10.7 - z) + ' M', '#e3e1c5', '#282c26')
  }
  for (let x of [-4, -2, 0, 2, 4]) {
    box(x, 0.31, 6.7, 1.97, 0.62, 0.62, 0xb0a89c, wall)
    box(x, 0.64, 6.7, 1.99, 0.07, 0.64, 0xe2e4df, frost)
    for (let d of [-0.86, 0.86]) box(x + d, 0.32, 7.02, 0.08, 0.51, 0.025, 0xd19934)
  }

  const face = canvas(512, 512, c => {
    for (const [radius, color] of [
      [256, '#4e4844'],
      [246, '#bb2e20'],
      [182, '#f8ead0'],
      [119, '#b42518'],
      [79, '#fff0d9'],
      [49, '#c12a1c'],
    ]) {
      c.fillStyle = color
      c.beginPath()
      c.arc(256, 256, radius, 0, Math.PI * 2)
      c.fill()
    }
    c.fillStyle = '#1f1f1e4f'
    for (let i = 0; i < 2700; i++) c.fillRect(rand() * 512, rand() * 512, 1 + rand() * 5, 1 + rand() * 2)
  })
  const disk = new T.CircleGeometry(radius, 56)
  const enamel = new T.MeshPhongMaterial({ map: face, shininess: 30, side: T.DoubleSide })
  const plates = [
    [0, 1.43, -2.3],
    [-3.45, 1.52, 2.7],
    [3.58, 1.27, 2.7],
    [-2.4, 1.86, -7],
    [2.4, 1.52, -7],
    [-0.98, 1.95, -14.3],
    [1.32, 1.2, -14.3],
  ].map(([x, y, z]) => {
    const mount = new T.Group()
    mount.position.set(x, y - 0.42, z)
    scene.add(mount)
    const target = new T.Mesh(disk, enamel)
    target.position.y = 0.42
    mount.add(target)
    box(x, (y - 0.42) / 2, z - 0.07, 0.095, y - 0.42, 0.105, steel)
    box(x, 0.15, z, 0.84, 0.3, 0.49, 0x44483e, plate)
    box(x, 0.32, z, 0.86, 0.06, 0.5, 0xe7edf1, frost)
    return { x, y, z, mount, down: 0 }
  })
  return {
    plates,
    reset() {
      for (const p of plates) p.down = p.mount.rotation.x = 0
    },
    update(dt) {
      for (const p of plates) {
        if (!p.down) continue
        p.down = Math.max(0, p.down - dt)
        const tilt = Math.min(1, (1.5 - p.down) * 7, p.down * 4)
        p.mount.rotation.x = -1.52 * Math.sin((tilt * Math.PI) / 2)
      }
    },
  }
}
