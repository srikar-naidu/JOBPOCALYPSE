// Keep track of leftover fire-interval fractions so automatic fire stays accurate,
// while ensuring idle time never carries over to speed up the first shot of a new burst.
export function nextShotDelay(interval, previous, dt, held) {
  const overlap = held && previous > 0 ? Math.max(0, dt - previous) : 0
  return interval - Math.min(overlap, interval)
}

// Exact formula for a critically damped spring hit by a single impulse at t = 0.
// Peak kick always reaches 1 / frequency regardless of the current framerate.
export class Recoil {
  constructor() {
    this.reset()
  }

  reset() {
    this.lift = this.liftSpeed = this.side = this.sideSpeed = 0
  }

  fire(strength, ads, shake, lateral) {
    const kick = strength * (1 - 0.42 * ads)
    this.liftSpeed += Math.E * 28 * kick
    if (shake) this.sideSpeed += Math.E * 23 * kick * lateral * 0.26
  }

  step(dt) {
    const vertical = this.liftSpeed + 28 * this.lift
    const horizontal = this.sideSpeed + 23 * this.side
    const upDecay = Math.exp(-28 * dt)
    const sideDecay = Math.exp(-23 * dt)
    this.lift = (this.lift + dt * vertical) * upDecay
    this.side = (this.side + dt * horizontal) * sideDecay
    this.liftSpeed = (this.liftSpeed - dt * 28 * vertical) * upDecay
    this.sideSpeed = (this.sideSpeed - dt * 23 * horizontal) * sideDecay
  }
}

// Rotate the pellet pattern per shell: one center pellet surrounded by an uneven ring.
// Each individual pellet still runs through standard wall-cover and headshot checks.
export function pelletOffset(index, rotation, radius, rng = Math.random) {
  const angle = rotation + (index - 1 + (rng() - 0.5) * 0.8) * (Math.PI / 4)
  const distance = radius * (index ? Math.sqrt(0.14 + rng() * 0.86) : rng() * 0.17)
  return [Math.sin(angle) * distance, Math.cos(angle) * distance]
}
