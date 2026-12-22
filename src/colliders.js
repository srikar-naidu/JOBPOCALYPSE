import { Box3, Vector3, Triangle } from 'three'

// Collision boxes wrap entire props for smooth movement, while visual mesh faces
// stay exposed so bullet holes, sparks, and dust land cleanly at any angle.
export class Surfaces {
  constructor(floor) {
    this.floor = floor
    this.panels = []
  }

  add(geometry, material) {
    if (!geometry.isBoxGeometry && geometry.type !== 'BoxGeometry') return
    const { width, height, depth } = geometry.parameters
    if ([width, height, depth].filter(edge => edge >= 0.15).length < 2) return
    const positions = geometry.attributes.position
    this.panels.push({
      bounds: new Box3().setFromBufferAttribute(positions),
      positions,
      indices: geometry.index.array,
      material,
    })
  }

  cast(ray, limit = 42) {
    const { origin, direction } = ray
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    const point = new Vector3(),
      normal = new Vector3(0, 1, 0)
    let material = null
    if (direction.y < 0) {
      const t = -origin.y / direction.y
      ray.at(t, point)
      if (t <= limit && Math.abs(point.x) <= 20 && Math.abs(point.z) <= 20) {
        material = this.floor
        limit = t
      }
    }
    for (const { bounds, positions, indices, material: type } of this.panels) {
      if (!ray.intersectBox(bounds, point) || point.distanceToSquared(origin) > limit * limit) continue
      for (let i = 0; i < indices.length; i += 3) {
        a.fromBufferAttribute(positions, indices[i])
        b.fromBufferAttribute(positions, indices[i + 1])
        c.fromBufferAttribute(positions, indices[i + 2])
        if (!ray.intersectTriangle(a, b, c, true, point)) continue
        const d = point.distanceTo(origin)
        if (d >= limit) continue
        limit = d
        Triangle.getNormal(a, b, c, normal)
        material = type
      }
    }
    if (!material) return null
    return { point: ray.at(limit, point), normal, material }
  }
}
