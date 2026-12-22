import { guns } from './weapons.js'

export const cost = 950
export const claimTime = 10
const spinTime = 2.4
const weights = { rifle: 20, shotgun: 18, smg: 20, lmg: 12, sniper: 11, revolver: 14, plasma: 5 }
export const prizes = Object.keys(weights)

// Pick the prize once when the player pays so reloading a checkpoint mid-roll
// restores the exact same weapon and countdown timer.
export function draw(inventory, rng = Math.random) {
  const pool = prizes.filter(id => !Object.hasOwn(inventory, id))
  let roll = rng() * pool.reduce((total, id) => total + weights[id], 0)
  for (const id of pool) {
    roll -= weights[id]
    if (roll < 0) return id
  }
  return pool.at(-1)
}

export function validOffer(data, inventory) {
  return (
    data &&
    prizes.includes(data.weapon) &&
    !Object.hasOwn(inventory, data.weapon) &&
    Number.isFinite(data.remaining) &&
    data.remaining > 0 &&
    data.remaining <= spinTime + claimTime
  )
}

export class MysteryBox {
  constructor(saved) {
    this.weapon = saved?.weapon ?? null
    this.remaining = saved?.remaining ?? 0
  }

  get phase() {
    if (this.remaining > claimTime) return 'rolling'
    return this.weapon ? 'ready' : 'idle'
  }

  get preview() {
    if (this.phase !== 'rolling') return this.weapon
    // Gradually decelerate the spinning weapon preview as it nears the final pick.
    const t = (this.remaining - claimTime) / spinTime
    return prizes[Math.floor(8 * t + 9 * t * t) % prizes.length]
  }

  open(player, rng) {
    if (this.weapon || player.points < cost) return false
    const weapon = draw(player.inventory, rng)
    if (!weapon) return false
    player.points -= cost
    this.weapon = weapon
    this.remaining = spinTime + claimTime
    return true
  }

  step(dt) {
    if (!this.weapon) return
    const phase = this.phase,
      preview = this.preview
    this.remaining = Math.max(0, this.remaining - dt)
    if (this.remaining === 0) {
      this.weapon = null
      return 'boxClose'
    }
    if (phase !== this.phase) return 'boxWin'
    if (preview !== this.preview) return 'boxSpin'
  }

  claim(player) {
    if (this.phase !== 'ready' || !takeWeapon(player, this.weapon)) return false
    this.remaining = 0
    this.weapon = null
    return true
  }
}

// Swap the held weapon in place so hotkey numbers remain unchanged.
// Older saves with three weapons keep their third slot without adding more.
export function takeWeapon(player, id) {
  if (player.melee || player.swapping || player.throwTime || Object.hasOwn(player.inventory, id)) return false
  const slots = Object.entries(player.inventory)
  const index = slots.length < 2 ? slots.length : slots.findIndex(([key]) => key === player.gun)
  const { mag, reserve } = guns[id]
  slots[index] = [id, { rounds: mag, stock: reserve }]
  player.inventory = Object.fromEntries(slots)
  player.gun = id
  player.reload = player.inspect = player.ads = 0
  player.switchTo = null
  player.swapping = 0.5
  return true
}
