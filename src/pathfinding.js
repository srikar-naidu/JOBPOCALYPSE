// 2D horizontal navigation grid shared across the static map. Padding obstacle boxes
// equally for movement and line-of-sight keeps wall-hugging paths collision-free.
const BODY = 0.32
const EPS = 1e-7
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function direction(a, b) {
  const d = distance(a, b)
  return d < EPS ? { x: 0, z: 0 } : { x: (b.x - a.x) / d, z: (b.z - a.z) / d }
}

function inside(p, box, r) {
  return (
    p.x > box.left - r + EPS &&
    p.x < box.right + r - EPS &&
    p.z > box.near - r + EPS &&
    p.z < box.far + r - EPS
  )
}

export class Navigation {
  constructor(boxes, limit = 19) {
    this.limit = limit
    this.boxes = boxes.map(({ x, z, w, d, h }) => ({
      left: x - w / 2,
      right: x + w / 2,
      near: z - d / 2,
      far: z + d / 2,
      h,
    }))
    this.nodes = []
    // Optimal paths around rectangular cover always pivot on exposed corners.
    for (const b of this.boxes) {
      for (const x of [b.left - BODY, b.right + BODY]) {
        for (const z of [b.near - BODY, b.far + BODY]) {
          const node = { x, z, links: [], cost: Infinity }
          if (!this.clear(node, node, BODY)) continue
          for (const other of this.nodes) {
            if (!this.clear(node, other, BODY)) continue
            const length = distance(node, other)
            node.links.push({ node: other, length })
            other.links.push({ node, length })
          }
          this.nodes.push(node)
        }
      }
    }
  }

  // Swept-circle collision against every obstacle box; records the earliest hit for
  // wall sliding, or exits early for simple line-of-sight checks.
  sweep(p, dx, dz, r, feet, hit) {
    let first = 1
    for (const b of this.boxes) {
      if (b.h <= feet) continue
      const x0 = b.left - r - p.x,
        x1 = b.right + r - p.x
      const z0 = b.near - r - p.z,
        z1 = b.far + r - p.z
      if (
        Math.max(0, dx) <= x0 + EPS ||
        Math.min(0, dx) >= x1 - EPS ||
        Math.max(0, dz) <= z0 + EPS ||
        Math.min(0, dz) >= z1 - EPS
      )
        continue
      const enterX = dx === 0 ? -Infinity : (dx > 0 ? x0 : x1) / dx
      const enterZ = dz === 0 ? -Infinity : (dz > 0 ? z0 : z1) / dz
      const exitX = dx === 0 ? Infinity : (dx > 0 ? x1 : x0) / dx
      const exitZ = dz === 0 ? Infinity : (dz > 0 ? z1 : z0) / dz
      const t = Math.max(enterX, enterZ)
      if (t >= first || t >= Math.min(exitX, exitZ) - EPS) continue
      if (!hit) return false
      // Allow an actor that spawned or got pushed inside a box to walk back out.
      if (t < 0 && inside(p, b, r)) continue
      first = Math.max(t, 0)
      hit.xAxis = enterX >= enterZ
    }
    if (hit) hit.time = first
    return first === 1
  }

  clear(a, b, radius = 0) {
    const edge = this.limit - radius + EPS
    return (
      Math.max(Math.abs(a.x), Math.abs(a.z), Math.abs(b.x), Math.abs(b.z)) <= edge &&
      this.sweep(a, b.x - a.x, b.z - a.z, radius, -Infinity)
    )
  }

  move(pos, dx, dz, radius, feetY = 0) {
    const edge = this.limit - radius
    dx = clamp(pos.x + dx, -edge, edge) - pos.x
    dz = clamp(pos.z + dz, -edge, edge) - pos.z
    const hit = {}
    // Second pass slides any leftover movement along the surface normal of the hit wall.
    for (let i = 0; i < 2; i++) {
      this.sweep(pos, dx, dz, radius, feetY, hit)
      pos.x += dx * hit.time
      pos.z += dz * hit.time
      if (hit.time === 1) break
      dx = hit.xAxis ? 0 : dx * (1 - hit.time)
      dz = hit.xAxis ? dz * (1 - hit.time) : 0
    }
    return pos
  }

  ground(pos, radius) {
    let top = 0
    for (const b of this.boxes) {
      if (b.h > top && inside(pos, b, radius)) top = b.h
    }
    return top
  }

  // When the player climbs onto a crate, expose valid perimeter points around it
  // so zombies don't try to pathfind into solid geometry.
  approaches(target) {
    const edge = this.limit - BODY
    const p = { x: clamp(target.x, -edge, edge), z: clamp(target.z, -edge, edge) }
    if (this.clear(p, p, BODY)) return [p]
    let choices = []
    for (const b of this.boxes) {
      if (!inside(p, b, BODY)) continue
      choices.push(
        { x: b.left - BODY, z: p.z },
        { x: b.right + BODY, z: p.z },
        { x: p.x, z: b.near - BODY },
        { x: p.x, z: b.far + BODY }
      )
    }
    choices = choices.filter(q => this.clear(q, q, BODY)).concat(this.nodes)
    let nearest = Infinity
    for (const q of choices) nearest = Math.min(nearest, distance(p, q))
    return choices.filter(q => distance(p, q) <= Math.max(1.05, nearest + 0.15))
  }

  // Reverse Dijkstra from the player's tile: since all zombies share one target,
  // we only rebuild the distance field when the player moves to a new cell.
  update(target) {
    this.target = { x: target.x, z: target.z }
    this.goals = this.approaches(target)
    for (const node of this.nodes) {
      node.done = false
      node.cost = Infinity
      for (const goal of this.goals) {
        if (this.clear(node, goal, BODY)) node.cost = Math.min(node.cost, distance(node, goal))
      }
    }
    while (true) {
      let next,
        best = Infinity
      for (const node of this.nodes) {
        if (!node.done && node.cost < best) {
          next = node
          best = node.cost
        }
      }
      if (!next) break
      next.done = true
      for (const { node, length } of next.links) {
        if (best + length < node.cost) node.cost = best + length
      }
    }
  }

  steer(pos, target) {
    if (this.clear(pos, target, BODY)) return direction(pos, target)
    if (!this.target || this.target.x !== target.x || this.target.z !== target.z) this.update(target)
    let best = Infinity,
      waypoint = target
    for (const goal of this.goals) {
      const d = distance(pos, goal)
      if (d < best && this.clear(pos, goal, BODY)) {
        if (d < 0.035) return direction(pos, target)
        best = d
        waypoint = goal
      }
    }
    for (const node of this.nodes) {
      if (node.cost >= best) continue
      const d = distance(pos, node)
      if (d > EPS && node.cost + d < best - EPS && this.clear(pos, node, BODY)) {
        best = node.cost + d
        waypoint = node
      }
    }
    return direction(pos, waypoint)
  }
}
