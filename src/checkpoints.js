import { guns } from './weapons.js'
import { validOffer } from './loot-box.js'

// Save only plain JSON run data between waves—never Three.js objects,
// live input state, or active zombie entities.
export const arenas = { alpine: 'Alpine Base', harbor: 'Stormy Harbor', sector: 'Quarantine Sector', hq: 'Corporate HQ' }
export const perks = {
  surge:     ['LinkedIn Surge',    'Every 4th hit chains rejection to two nearby applicants.',           'volt',   '#79ddff'],
  drain:     ['Networking Drain',  'Each elimination restores 6 confidence.',                            'drop',   '#ff745f'],
  quick:     ['Fast-Track',        'Reload and weapon swap are 35% faster.',                             'fast',   '#fdd682'],
  armor:     ['Corporate Armour',  'Incoming threats deal 25% less damage.',                             'shield', '#94bdff'],
  marksman:  ['Sharpshooter',      'Lethal headshots refund 2 rounds to your magazine.',                 'aim',    '#b9f1a4'],
  stride:    ['Power Walk',        'Movement speed +18% and jump height +25%.',                          'shoe',   '#ffce78'],
  frost:     ['Hiring Freeze',     'Bullet hits slow regular applicants for 2 seconds.',                 'ice',    '#88eff5'],
  revive:    ['Second Interview',  'Once per run, survive a lethal blow with full confidence restored.', 'heart',  '#ff8972'],
  impact:    ['Resume Blast',      'Grenade blast radius and damage increased by 30%.',                  'frag',   '#fea574'],
}
export const fa = n => n.toLocaleString('en-US')
export function choices(owned, wave) {
  const pool = Object.keys(perks).filter(key => !owned.has(key))
  if (wave === 1) return pool.slice(0, 3)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, 3)
}
export function snapshot(game) {
  const { wave, points, maxHealth, kills, heads, power, gun, grenades, inventory, usedRevive, time, rescue } =
    game
  return {
    wave,
    points,
    maxHealth,
    kills,
    heads,
    power,
    gun,
    grenades,
    usedRevive,
    time,
    rescue,
    health: game.health,
    instant: game.instant,
    arcHits: game.arcHits % 4,
    inventory: JSON.parse(JSON.stringify(inventory)),
    ...(game.box?.weapon && { box: { weapon: game.box.weapon, remaining: game.box.remaining } }),
    perks: [...game.perks],
  }
}
const slot = arena => 'outbreak-run-v1-' + arena
export function checkpoint(arena, data) {
  try {
    if (data === null) localStorage.removeItem(slot(arena))
    else localStorage.setItem(slot(arena), JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
export function readCheckpoint(arena) {
  try {
    const c = JSON.parse(localStorage.getItem(slot(arena)))
    const valid = n => Number.isSafeInteger(n) && n >= 0
    if (
      !c ||
      !valid(c.wave) ||
      c.wave < 2 ||
      c.wave > 100000 ||
      ![100, 150].includes(c.maxHealth) ||
      ![c.kills, c.points, c.heads, c.power, c.grenades].every(valid) ||
      c.power > 3 ||
      c.grenades > 4 ||
      !Array.isArray(c.perks) ||
      !c.perks.every(p => Object.hasOwn(perks, p)) ||
      !c.inventory ||
      Object.keys(c.inventory).length > 3 ||
      (c.box != null && !validOffer(c.box, c.inventory)) ||
      !Object.hasOwn(c.inventory, c.gun)
    )
      return null
    for (const [key, a] of Object.entries(c.inventory)) {
      if (!Object.hasOwn(guns, key) || !valid(a.rounds) || !valid(a.stock)) return null
      if (a.rounds > guns[key].mag || a.stock > guns[key].reserve) return null
    }
    return c
  } catch {
    return null
  }
}
