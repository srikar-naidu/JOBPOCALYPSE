import * as T from 'three'

const up = new T.Vector3(0, 1, 0)
const forward = new T.Vector3(0, 0, 1)
const pose = new T.Object3D()
const tint = new T.Color()
const { random, PI } = Math
const surfaces = {
  metal: { dust: 0xffc473, fleck: 0xffad43, rim: 0xfce6ca },
  stone: { dust: 0xbdafa2, fleck: 0xb39b85, rim: 0xcbbba1 },
  wet: { dust: 0xa2d7ef, fleck: 0x9fe5ff, rim: 0x8e9ba8 },
  snow: { dust: 0xe7f4ff, fleck: 0xf5fbff, rim: 0xe3f5ff },
}

function dent() {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d')
  ctx.translate(48, 48)
  const soot = ctx.createRadialGradient(0, 0, 9, 0, 0, 47)
  soot.addColorStop(0, '#000')
  soot.addColorStop(1, '#0000')
  ctx.fillStyle = soot
  ctx.fillRect(-48, -48, 96, 96)
  for (const [color, r] of [
    ['#d4d9d9', 20],
    ['#34363b', 16],
    ['#08090c', 12],
  ]) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16,
        size = r * (0.78 + random() * 0.43)
      ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size)
    }
    ctx.fill()
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function batch(scene, geometry, capacity, options) {
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...options })
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}

// Preallocated ring buffer of bullet decals plus one shared streak mesh for debris.
export class ShotFX {
  constructor(scene, shine) {
    this.trail = batch(scene, new T.CylinderGeometry(0.004, 0.009, 1, 6), 1, {
      color: 0xffc06d,
      blending: T.AdditiveBlending,
    })
    this.trailDuration = 0.09
    // Preallocated pool of spinning glowing 3D optical disks for the Laptop Disk Shooter
    const diskGeo = new T.CylinderGeometry(0.16, 0.16, 0.022, 14)
    const diskMat = new T.MeshBasicMaterial({ color: 0xff8c22, transparent: true, opacity: 0.95 })
    const diskRingGeo = new T.TorusGeometry(0.16, 0.022, 6, 14).rotateX(PI / 2)
    const diskRingMat = new T.MeshBasicMaterial({ color: 0xffe099 })
    this.disks = Array.from({ length: 6 }, () => {
      const m = new T.Mesh(diskGeo, diskMat)
      m.add(new T.Mesh(diskRingGeo, diskRingMat))
      m.visible = false
      scene.add(m)
      return { mesh: m, from: new T.Vector3(), to: new T.Vector3(), age: 0, duration: 0.18 }
    })
    this.diskIdx = 0
    this.marks = batch(scene, new T.PlaneGeometry(), 72, {
      map: dent(),
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -2,
    })
    this.streaks = batch(scene, new T.CylinderGeometry(0.1, 1, 1, 5), 72, {
      blending: T.AdditiveBlending,
    })
    this.clouds = Array.from({ length: 8 }, () => {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: shine, depthWrite: false }))
      scene.add(sprite)
      return { sprite, velocity: new T.Vector3() }
    })
    this.reset()
  }

  reset() {
    this.trail.count = this.trailTime = 0
    this.marks.count = this.streaks.count = this.next = this.puff = 0
    this.flecks = []
    for (const { sprite } of this.clouds) sprite.visible = false
    if (this.disks) for (const d of this.disks) d.mesh.visible = false
  }

  impact({ point, normal, material }, compact) {
    const palette = surfaces[material]
    const metal = material === 'metal'
    const size = (compact ? 0.115 : 0.17) * (0.85 + random() * 0.35)
    pose.position.copy(point).addScaledVector(normal, 0.008)
    pose.quaternion.setFromUnitVectors(forward, normal)
    pose.rotateZ(random() * 2 * PI)
    pose.scale.set(size, size, 1)
    pose.updateMatrix()
    const slot = this.next++ % this.marks.instanceMatrix.count
    this.marks.setMatrixAt(slot, pose.matrix)
    this.marks.setColorAt(slot, tint.setHex(palette.rim))
    this.marks.count = Math.max(this.marks.count, slot + 1)
    this.marks.instanceMatrix.needsUpdate = this.marks.instanceColor.needsUpdate = true

    const cloud = this.clouds[this.puff++ % this.clouds.length]
    cloud.sprite.visible = true
    cloud.sprite.position.copy(point).addScaledVector(normal, 0.055)
    cloud.sprite.material.color.setHex(palette.dust)
    cloud.velocity.copy(normal).multiplyScalar(metal ? 0.35 : 0.87)
    cloud.velocity.y += 0.21
    cloud.size = compact ? 0.7 : 1.35
    cloud.life = cloud.duration = metal ? 0.135 : 0.38

    for (let i = 0; i < (compact ? 3 : 9) && this.flecks.length < 72; i++) {
      const velocity = new T.Vector3().randomDirection()
      if (velocity.dot(normal) < 0) velocity.reflect(normal)
      velocity.addScaledVector(normal, 0.31).multiplyScalar((metal ? 6 : 3) * (0.5 + random()))
      const life = 0.1 + random() * 0.18
      this.flecks.push({ velocity, point: point.clone(), life, duration: life, metal, color: palette.fleck })
    }
  }

  trace(muzzle, end, kind = false) {
    const distance = end.distanceTo(muzzle)
    if (distance < 0.8) return
    const isLaptop = kind === 'laptop' || kind === true
    const isRuler = kind === 'ruler'
    const isStapler = kind === 'stapler'
    const isPen = kind === 'pen'

    // Color-coded high-visibility bullet trace per weapon
    const color = isRuler ? 0xff2a20 : isLaptop ? 0xff7b1c : isPen ? 0xffe066 : isStapler ? 0xffb85c : 0xffd078
    this.trail.material.color.setHex(color)
    const length = isRuler || isLaptop ? distance - 0.12 : Math.min(distance * 0.92, 9.5)
    pose.position.lerpVectors(muzzle, end, (0.12 + length * 0.5) / distance)
    pose.quaternion.setFromUnitVectors(up, pose.scale.subVectors(end, muzzle).normalize())
    const width = isRuler ? 2.6 : isLaptop ? 2.8 : isStapler ? 2.2 : isPen ? 1.5 : 1.7
    pose.scale.set(width, length, width)
    pose.updateMatrix()
    this.trail.setMatrixAt(0, pose.matrix)
    this.trail.count = 1
    this.trail.instanceMatrix.needsUpdate = true
    this.trail.material.opacity = isRuler ? 0.92 : 0.78
    this.trailDuration = this.trailTime = isRuler ? 0.18 : isLaptop ? 0.14 : isPen ? 0.10 : 0.09

    // Physically launch a spinning glowing 3D optical disk out of the Laptop Disk Shooter!
    if (isLaptop && this.disks) {
      const d = this.disks[this.diskIdx++ % this.disks.length]
      d.from.copy(muzzle)
      d.to.copy(end)
      d.age = 0
      d.duration = Math.min(0.28, Math.max(0.08, distance / 46))
      d.mesh.position.copy(muzzle)
      d.mesh.visible = true
    }
  }

  step(dt) {
    if (this.trailTime > 0) {
      this.trailTime -= dt
      if (this.trailTime <= 0) this.trail.count = 0
      else this.trail.material.opacity = Math.max(0, this.trailTime / this.trailDuration) * 0.88
    }
    if (this.disks) {
      for (const d of this.disks) {
        if (!d.mesh.visible) continue
        d.age += dt
        const t = d.age / d.duration
        if (t >= 1) {
          d.mesh.visible = false
          continue
        }
        d.mesh.position.lerpVectors(d.from, d.to, t)
        d.mesh.rotation.y += dt * 36
        d.mesh.rotation.x += dt * 4
      }
    }
    for (const cloud of this.clouds) {
      const { sprite, velocity, duration } = cloud
      if (!sprite.visible) continue
      const t = (cloud.life -= dt) / duration
      if (t <= 0) {
        sprite.visible = false
        continue
      }
      sprite.position.addScaledVector(velocity, dt)
      sprite.scale.setScalar(cloud.size * (1.17 - t))
      sprite.material.opacity = t * 0.86
    }
    const mesh = this.streaks
    mesh.count = 0
    for (const f of this.flecks) {
      f.life -= dt
      if (f.life <= 0) continue
      const t = f.life / f.duration
      f.velocity.y -= dt * 11
      f.point.addScaledVector(f.velocity, dt)
      pose.position.copy(f.point)
      pose.quaternion.setFromUnitVectors(up, pose.scale.copy(f.velocity).normalize())
      const radius = f.metal ? 0.012 : 0.023
      pose.scale
        .set(radius, f.velocity.length() * (f.metal ? 0.029 : 0.012), radius)
        .multiplyScalar(Math.sqrt(t))
      pose.updateMatrix()
      this.flecks[mesh.count] = f
      mesh.setMatrixAt(mesh.count, pose.matrix)
      mesh.setColorAt(mesh.count++, tint.setHex(f.color).multiplyScalar(t * (f.metal ? 2 : 0.75)))
    }
    this.flecks.length = mesh.count
    if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }
}
