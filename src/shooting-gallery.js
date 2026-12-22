import * as T from 'three'

const letterW = 0.68
const letterH = 0.88
const halfW = letterW / 2
const halfH = letterH / 2

// Find the closest active job application letter target along a shot ray before it hits cover.
// Letters fold down on impact and ignore shots until they pop back up.
export function plateHit(plates, ray, limit) {
  if (ray.direction.z >= 0) return null
  let hit = null
  for (const plate of plates) {
    if (plate.down) continue
    const t = (plate.z - ray.origin.z) / ray.direction.z
    if (t <= 0 || t >= limit) continue
    const point = ray.at(t, new T.Vector3())
    const dx = Math.abs(point.x - plate.x)
    const dy = Math.abs(point.y - plate.y)
    if (dx > halfW || dy > halfH) continue
    limit = t
    hit = { plate, point, center: Math.hypot(dx, dy) < 0.16 }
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

  // Build realistic weathered Job Application Letter target textures
  const letterVariants = [
    { heading: 'JOB APPLICATION', stamp: 'REJECTED', sub: 'POSITION: SENIOR INTERN' },
    { heading: 'CURRICULUM VITAE', stamp: 'GHOSTED', sub: 'EXPERIENCE: 10+ YEARS' },
    { heading: 'COVER LETTER', stamp: 'DENIED', sub: 'STATUS: PENDING REVIEW' },
  ]
  const letterMats = letterVariants.map(v => {
    const tex = canvas(384, 512, (c, w, h) => {
      // Aged cream paper sheet
      c.fillStyle = '#efe7d6'
      c.fillRect(0, 0, w, h)

      // Subtle paper border & dust vignette
      c.strokeStyle = '#3b362e'
      c.lineWidth = 6
      c.strokeRect(10, 10, w - 20, h - 20)
      c.strokeStyle = '#8a7e6b'
      c.lineWidth = 2
      c.strokeRect(20, 20, w - 40, h - 40)

      // Dark corporate letterhead bar
      c.fillStyle = '#1b1d20'
      c.fillRect(26, 28, w - 52, 54)
      c.fillStyle = '#f2eadc'
      c.font = 'bold 28px Arial, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(v.heading, w / 2, 56)

      // Subheading
      c.fillStyle = '#4a4338'
      c.font = 'bold 14px Arial, sans-serif'
      c.textAlign = 'left'
      c.fillText(v.sub, 34, 104)
      c.fillStyle = '#b9b09c'
      c.fillRect(34, 118, w - 68, 2)

      // Applicant photo placeholder on upper right
      c.fillStyle = '#d3c9b5'
      c.fillRect(w - 114, 134, 78, 92)
      c.strokeStyle = '#5a5246'
      c.lineWidth = 2
      c.strokeRect(w - 114, 134, 78, 92)
      // Head & shoulders silhouette
      c.fillStyle = '#4a443c'
      c.beginPath()
      c.arc(w - 75, 166, 15, 0, Math.PI * 2)
      c.fill()
      c.beginPath()
      c.arc(w - 75, 214, 24, Math.PI, 0)
      c.fill()

      // Fake typed form lines beside photo
      c.fillStyle = '#554f45'
      for (let i = 0; i < 4; i++) {
        c.fillRect(34, 140 + i * 24, 198 - (i % 2) * 28, 7)
      }

      // Full-width resume text lines
      for (let i = 0; i < 8; i++) {
        const y = 250 + i * 22
        if (i === 3) {
          c.fillStyle = '#c2b9a5'
          c.fillRect(34, y, w - 68, 2)
          continue
        }
        c.fillStyle = i === 0 || i === 4 ? '#2b2823' : '#6b6356'
        const lw = (w - 72) * (0.62 + ((i * 37) % 35) / 100)
        c.fillRect(34, y, lw, i === 0 || i === 4 ? 9 : 6)
      }

      // Signature line at bottom
      c.fillStyle = '#3b362e'
      c.fillRect(34, 464, 148, 2)
      c.font = 'italic 16px Georgia, serif'
      c.fillText('Applicant', 34, 456)
      c.font = 'bold 12px Arial, sans-serif'
      c.fillText('DATE: ___/___/___', 236, 460)

      // Subtle paper grain & grime specks
      c.fillStyle = '#2c272026'
      for (let i = 0; i < 900; i++) {
        c.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 2)
      }

      // Diagonal crimson rubber stamp (also serves as the bullseye center!)
      c.save()
      c.translate(w / 2, h / 2)
      c.rotate(-0.22)
      c.strokeStyle = '#c4221a'
      c.lineWidth = 8
      c.strokeRect(-124, -42, 248, 84)
      c.lineWidth = 2.5
      c.strokeRect(-114, -32, 228, 64)
      c.fillStyle = '#c4221a'
      c.font = 'bold 46px Arial, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(v.stamp, 0, 2)
      c.restore()
    })
    return new T.MeshPhongMaterial({ map: tex, shininess: 10, side: T.DoubleSide })
  })
  const sheetGeo = new T.PlaneGeometry(letterW, letterH)
  const backingGeo = new T.BoxGeometry(letterW + 0.04, letterH + 0.04, 0.03)
  const backingMat = new T.MeshPhongMaterial({ color: 0x3b352c, shininess: 6 })
  const clipGeo = new T.BoxGeometry(0.18, 0.06, 0.055)
  const clipMat = new T.MeshPhongMaterial({ color: 0x26292c, shininess: 40 })

  const plates = [
    [0, 1.43, -2.3],
    [-3.45, 1.52, 2.7],
    [3.58, 1.27, 2.7],
    [-2.4, 1.86, -7],
    [2.4, 1.52, -7],
    [-0.98, 1.95, -14.3],
    [1.32, 1.2, -14.3],
  ].map(([x, y, z], idx) => {
    const mount = new T.Group()
    mount.position.set(x, y - halfH, z)
    scene.add(mount)
    // Clipboard backing behind the letter
    const backing = new T.Mesh(backingGeo, backingMat)
    backing.position.set(0, halfH, -0.018)
    mount.add(backing)
    // Metal binder clip at top of the letter
    const clip = new T.Mesh(clipGeo, clipMat)
    clip.position.set(0, letterH + 0.01, 0.005)
    mount.add(clip)
    // Printed job application letter front face
    const target = new T.Mesh(sheetGeo, letterMats[idx % letterMats.length])
    target.position.y = halfH
    mount.add(target)
    box(x, (y - halfH) / 2, z - 0.07, 0.095, y - halfH, 0.105, steel)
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
