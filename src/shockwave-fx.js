import * as T from 'three'
export const slamRange = 6.2

// Supports one active boss ring: the outer circle marks the slam blast radius,
// and the expanding inner circle reaches it right as the strike hits.
function ring(scene, radius, width, color) {
  const mesh = new T.Mesh(
    new T.RingGeometry(radius - width, radius, 96).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color,
      depthWrite: false,
      transparent: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  )
  mesh.visible = false
  scene.add(mesh)
  return mesh
}
export class CombatFX {
  constructor(scene) {
    this.radius = ring(scene, slamRange, 0.085, 0xff3f19)
    this.field = ring(scene, slamRange, slamRange, 0xff3011)
    this.wave = ring(scene, slamRange, 0.33, 0xff9b2c)
    this.sparks = new T.Group()
    const wire = new T.CylinderGeometry(0.014, 0.014, 1, 5)
    const glow = new T.MeshBasicMaterial({
      color: 0xabfaff,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    for (let i = 0; i < 18; i++) this.sparks.add(new T.Mesh(wire, glow))
    this.sparks.frustumCulled = false
    scene.add(this.sparks)
    this.reset()
  }
  reset() {
    this.shock = this.arcs = 0
    this.radius.visible = this.field.visible = this.wave.visible = this.sparks.visible = false
  }
  arc(origin, victims) {
    let n = 0
    const up = new T.Vector3(0, 1, 0),
      dir = new T.Vector3()
    for (const enemy of victims) {
      const target = enemy.pos.clone()
      target.y = enemy.scale * 1.14
      let start = origin
      for (let j = 1; j <= 9; j++) {
        const end = origin.clone().lerp(target, j / 9)
        if (j < 9) end.add(new T.Vector3().random().addScalar(-0.5).multiplyScalar(0.42))
        const rod = this.sparks.children[n++]
        rod.position.lerpVectors(start, end, 0.5)
        dir.subVectors(end, start)
        rod.scale.y = dir.length() + 0.017
        rod.quaternion.setFromUnitVectors(up, dir.normalize())
        start = end
      }
    }
    this.sparks.children.forEach((s, i) => (s.visible = i < n))
    this.arcs = 0.19
  }
  slam(point) {
    this.shock = 0.46
    this.wave.position.set(point.x, 0.058, point.z)
  }
  step(dt, time, boss) {
    const charge = boss?.hp > 0 ? boss.charge : 0
    this.field.visible = this.radius.visible = charge > 0
    this.wave.visible = charge > 0 || this.shock > 0
    if (charge > 0) {
      this.radius.position.set(boss.pos.x, 0.036, boss.pos.z)
      this.field.position.copy(this.radius.position)
      this.field.material.opacity = 0.08 + 0.2 * charge
      this.wave.position.set(boss.pos.x, 0.058, boss.pos.z)
      this.wave.material.opacity = 0.62 + 0.33 * Math.sin(time * 22)
      this.wave.scale.setScalar(charge)
    } else if (this.shock > 0) {
      this.wave.material.opacity = this.shock / 0.46
      this.wave.scale.setScalar(1 + (0.46 - this.shock) * 0.72)
      this.shock = Math.max(0, this.shock - dt)
    }
    this.sparks.visible = this.arcs > 0
    if (this.arcs > 0) {
      this.sparks.children[0].material.opacity = this.arcs / 0.19
      this.arcs -= dt
    }
  }
}
