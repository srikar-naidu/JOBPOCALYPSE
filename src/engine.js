import * as T from 'three'
import { guns } from './weapons.js'
import { createCache } from './supply-crate.js'
import { MysteryBox, claimTime, cost as boxCost, takeWeapon } from './loot-box.js'
import { Arms } from './viewmodel.js'
import { Optics } from './scope-pip.js'
import { Recoil, nextShotDelay, pelletOffset } from './ballistics.js'
import { buildWorld } from './outpost.js'
import { plateHit } from './shooting-gallery.js'
import { buildHarbor } from './dockyard.js'
import { buildOffice } from './office.js'
import { Extraction } from './evac-chopper.js'
import { CombatFX, slamRange } from './shockwave-fx.js'
import { ShotFX } from './muzzle-fx.js'
import { perks, choices, fa, snapshot, checkpoint } from './checkpoints.js'
import { Navigation } from './pathfinding.js'
import { prepareUndead, createUndead } from './infected.js'

const { sin, cos, hypot, min, max, random, abs, PI } = Math
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (v, l = 0, h = 1) => max(l, min(h, v))
const mix = (from, to, speed, dt) => to + (from - to) * Math.exp(-speed * dt)
const dist = (a, b) => hypot(a.x - b.x, a.z - b.z)
const $ = id => document.getElementById(id)
const set = (id, v) => {
  if ($(id).textContent !== String(v)) $(id).textContent = v
}
const shops = {
  ammo: ['Restock Ammo', 350],
  nailgun: ['Acquire Nailgun', 1050],
  health: ['Boost Confidence to 150', 1200],
  power: ['Upgrade Firepower', 1600],
}
const starts = [
  [0.08, 1.66],
  [-2.25, -1.7],
  [2.98, -3.3],
  [-1.3, -11],
  [4, 1.38],
]
const gates = [
  [0, -18],
  [5, -17],
  [-6, -17],
  [-18, -7],
  [-18, 9],
  [-14, 17],
  [-6, 18],
  [0, 18],
  [18, 4],
  [18, 12],
  [12, -17],
  [-12, -15],
]
const mark2 = n => String(n).padStart(2, '0')

// ── Corporate wave spawn table ────────────────────────────────────────────────
// Returns the total enemy count for a given wave number.
// Every 5th wave spawns 1 boss + standard quota.
// Wave formula: applications scale fastest; employees from wave 2; HR from wave 4.
function waveCount(wave) {
  if (wave % 5 === 0) {
    // Boss wave: 1 boss + reduced quota.
    return 1 + waveApplications(wave) + waveEmployees(wave) + waveHR(wave)
  }
  return waveApplications(wave) + waveEmployees(wave) + waveHR(wave)
}
function waveApplications(w) {
  // Intense, fast, lag-free quotas: R1=10, R2=14, R3=18, R4=22, R5=26.
  if (w === 1) return 10
  if (w === 2) return 14
  if (w === 3) return 18
  if (w === 4) return 22
  return 26 + (w - 5) * 6
}
function waveEmployees(w) {
  if (w === 1) return 2
  if (w === 2) return 3
  if (w === 3) return 4
  if (w === 4) return 5
  return 6 + (w - 5) * 2
}
function waveHR(w) {
  if (w < 3) return 0
  if (w === 3) return 1
  if (w === 4) return 2
  return 2 + (w - 5)
}
// Given a wave and the spawn order index (0-based), return the kind string.
// Boss always occupies order 0 on wave%5===0 waves (handled in spawn() separately).
function selectKind(wave, order) {
  const bossBump = wave % 5 === 0 ? 1 : 0  // first slot already used by boss
  const adj = order - bossBump              // adjusted index among non-boss enemies
  const apps = waveApplications(wave)
  const emps = waveEmployees(wave)
  if (adj < apps) return 'application'
  if (adj < apps + emps) return 'employee'
  return 'hr'
}

export class Game {
  constructor(audio, opts, input, end, reward, hooks = {}) {
    this.audio = audio
    this.opts = opts
    this.input = input
    this.end = end
    this.reward = reward
    this.hooks = hooks
    this.recoil = new Recoil()
    this.maps = new Map()
    this.camera = new T.PerspectiveCamera(opts.angle, 1, 0.038, 135)
    this.camera.rotation.order = 'YXZ'
    this.renderer = new T.WebGLRenderer({
      canvas: $('view'),
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.autoClear = false
    this.optics = new Optics()
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.burst = new T.PointLight(0xff9944, 0, 6)
    this.pool = []
    this.enemies = []
    this.drops = []
    this.effects = []
    this.radar = $('radar').getContext('2d')
    this.armed = false
  }
  async prepare() {
    await prepareUndead()
    this.arms = new Arms()
    this.particles = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial(), 160)
    this.particles.frustumCulled = false
    this.particles.count = 0
    this.shadowGeo = new T.PlaneGeometry(1.7, 1.36).rotateX(-PI / 2)
    this.shadowMat = new T.MeshBasicMaterial({
      opacity: 0.76,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
    // Heavy faceted cast-iron & brass corporate desk Paper Weight (grenade)
    this.grenade = new T.Group()
    const pwBase = new T.Mesh(
      new T.CylinderGeometry(0.088, 0.118, 0.095, 8),
      new T.MeshStandardMaterial({ color: 0x26292d, roughness: 0.42, metalness: 0.78 })
    )
    const pwBand = new T.Mesh(
      new T.CylinderGeometry(0.098, 0.104, 0.026, 8),
      new T.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.28, metalness: 0.85 })
    )
    pwBand.position.y = 0.032
    const pwDome = new T.Mesh(
      new T.OctahedronGeometry(0.072, 1),
      new T.MeshStandardMaterial({ color: 0xff6e18, emissive: 0xff4c08, emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.3 })
    )
    pwDome.position.y = 0.08
    pwDome.scale.set(1, 0.72, 1)
    this.grenade.add(pwBase, pwBand, pwDome)
    this.flash = new T.Sprite(new T.SpriteMaterial({ blending: T.AdditiveBlending, depthWrite: false }))
    this.blast = new T.PointLight(0xff731c, 0, 10, 1.5)
    this.bonuses = new T.BoxGeometry(0.47, 0.35, 0.32)
    this.bonusMat = new T.MeshBasicMaterial({ color: 0x9fffe0 })
    this.docGeo = new T.PlaneGeometry(0.48, 0.62, 1, 1)
    this.docMat = new T.MeshStandardMaterial({
      color: 0xf4f0e8,
      side: T.DoubleSide,
      roughness: 0.9,
      emissive: new T.Color(0xc01010),
      emissiveIntensity: 0.22,
    })
    // Preallocated pool of fluttering torn white & crimson-ink paper scraps for shattering application deaths!
    this.paperScraps = []
    this.paperScrapGeo = new T.PlaneGeometry(0.26, 0.34)
    this.paperScrapMats = [
      new T.MeshBasicMaterial({ color: 0xf5efe2, side: T.DoubleSide }),
      new T.MeshBasicMaterial({ color: 0xe6d9c2, side: T.DoubleSide }),
      new T.MeshBasicMaterial({ color: 0xd9382c, side: T.DoubleSide }),
    ]
    this.armed = true
  }
  async selectArena(arena) {
    if (!this.maps.has(arena)) {
      const scene = new T.Scene()
      const world = await (
        arena === 'harbor'
          ? buildHarbor(scene)
          : arena === 'office'
            ? buildOffice(scene)
            : buildWorld(scene, arena === 'range')
      )
      if (!world.range) {
        const bounds = { x: 2.45, z: 7.55, w: 1.85, h: 0.96, d: 0.95 }
        const { x, z, w, h, d } = bounds
        world.cache = createCache(scene, x, z)
        world.stations.push(world.cache)
        world.boxes.push(bounds)
        world.surfaces.add(new T.BoxGeometry(w, h, d).translate(x, h / 2, z), 'metal')
      }
      const nav = new Navigation(world.boxes)
      const hulls = world.boxes.map(
        ({ x, z, w, d, h }) => new T.Box3(vec(x - w / 2, 0, z - d / 2), vec(x + w / 2, h, z + d / 2))
      )
      const extraction = new Extraction(scene, world.shine)
      const fx = new CombatFX(scene)
      const impacts = new ShotFX(scene, world.shine)
      this.maps.set(arena, { arena, world, scene, nav, hulls, extraction, fx, impacts })
    }
    this.clearActors()
    Object.assign(this, this.maps.get(arena))
    this.flash.material.map = this.world.shine
    this.shadowMat.map = this.world.shade
    this.scene.add(this.burst, this.particles, this.grenade, this.flash, this.blast)
    this.resize()
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      q = this.opts.quality
    const ratio = min(devicePixelRatio, [0.75, 1, 1.25][q], Math.sqrt([640000, 1450000, 2600000][q] / (w * h)))
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.optics.resize(this.renderer, q)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.shadowMap.enabled = q > 0
    if (this.world) {
      this.world.sun.shadow.needsUpdate = true
      this.world.sun.shadow.autoUpdate = q === 2
      for (const e of this.pool) e.root.traverse(m => (m.castShadow = q === 2))
    }
  }
  clearActors() {
    for (const e of this.enemies) this.retire(e)
    for (const d of this.drops) {
      this.scene.remove(d.mesh)
      d.mesh.children[0].material.dispose()
    }
    if (this.paperScraps) {
      for (const s of this.paperScraps) this.scene.remove(s.mesh)
      this.paperScraps = []
    }
    this.drops = []
    this.enemies = []
    this.effects = []
  }
  reset(saved = null) {
    this.clearActors()
    this.fx.reset()
    this.box = new MysteryBox(saved?.box)
    this.introducedBox = !!saved?.box
    this.impacts.reset()
    this.tracer = null
    this.extraction.reset()
    this.perks = new Set()
    this.boss = null
    this.pickDue = false
    this.usedRevive = false
    this.arcHits = 0
    this.escaped = false
    this.rescue = 0
    this.exitOpen = false
    this.interviewDone = false
    this.lowHpWarned = false
    this.tauntCooldown = 0
    this.waveMod = null
    this.combo = 0
    this.comboTimer = 0
    this.exitTime = 0
    this.healDelay = 0
    this.saved = false
    this.hitBearing = 0
    this.recoil.reset()
    this.grenades = 1
    this.blast.intensity = 0
    this.throwTime = 0
    this.grenade.visible = this.flash.visible = false
    this.arms.reset()
    const sp = this.world?.range ? [0, 10.7] : this.world?.spawn || [0, 0]
    Object.assign(this, {
      p: vec(sp[0], 0, sp[1]),
      yaw: 0,
      pitch: -0.014,
      vy: 0,
      walk: 0,
      phase: 0,
      sprint: 0,
      step: 0,
      health: 100,
      maxHealth: 100,
      points: 0,
      kills: 0,
      heads: 0,
      power: 0,
      invincible: 0,
      damage: 0,
      time: 0,
      wave: 0,
      intermission: 0,
      spawnTimer: 0,
      shot: 0,
      inspect: 0,
      kick: 0,
      ads: 0,
      gun: 'pen',
      switchTo: null,
      reload: 0,
      swapping: 0,
      melee: 0,
      near: null,
      roundTimer: 0,
      tipTimer: 0,
      scoreTimer: 0,
      markerTimer: 0,
      serial: 0,
      instant: 0,
      ending: false,
      grounded: true,
    })
    this.inventory = {}
    this.equip('pen')
    this.burst.intensity = 0
    if (saved) {
      for (const field of ['maxHealth', 'points', 'kills', 'heads', 'power', 'gun', 'grenades', 'usedRevive'])
        this[field] = saved[field]
      this.perks = new Set(saved.perks)
      this.inventory = JSON.parse(JSON.stringify(saved.inventory))
      this.health = Number.isFinite(saved.health) ? clamp(saved.health, 1, this.maxHealth) : this.maxHealth
      this.instant = Number.isFinite(saved.instant) ? clamp(saved.instant, 0, 15) : 0
      this.arcHits = Number.isSafeInteger(saved.arcHits) ? clamp(saved.arcHits, 0, 3) : 0
      this.wave = saved.wave - 1
      this.time = Number.isFinite(saved.time) ? max(0, saved.time) : 0
      this.rescue = Number.isFinite(saved.rescue) ? clamp(saved.rescue, 0, 1) : 0
      this.exitOpen = saved.wave > 5
    }
    const range = this.world.range
    $('hud').classList.toggle('training', !!range)
    $('drill').hidden = !range
    if (range) {
      range.reset()
      this.count = this.rangeHits = this.rangeShots = 0
      this.inventory = {}
      for (const id of Object.keys(guns)) this.equip(id)
      this.gun = 'pen'
      set(
        'rangeKeys',
        this.input.touch ? 'Inspect weapon with Inspect' : 'Inspect  [ F ]    ·    Switch  [ Q ]'
      )
    } else this.begin(!!saved)
    this.cameraUpdate(0)
    this.hud()
  }
  equip(id) {
    this.inventory[id] = { rounds: guns[id].mag, stock: guns[id].reserve }
  }
  begin(continuing = false) {
    this.wave++
    if (!continuing && this.wave > 1) this.grenades = min(4, this.grenades + 2)
    if (this.wave > 1) this.saved = checkpoint(this.arena, snapshot(this))
    this.boss = null
    // Corporate wave counts: applications swarm early; employees and HR join later.
    this.count = waveCount(this.wave)
    this.waiting = this.count
    this.intermission = 0
    this.spawnTimer = 0.45
    this.roundTimer = 1.6
    set('round', this.wave % 5 === 0 ? 'FINAL INTERVIEW INCOMING' : 'Hiring Round ' + fa(this.wave))
    // Keep initial burst lean so wave start never stutters; replacements stream in immediately.
    const initial = min(this.waiting, min(4 + Math.floor(this.wave / 2), 6))
    for (let i = 0; i < initial; i++) this.spawn()
    this.audio.play(this.wave % 5 === 0 ? 'boss' : 'wave', 0, 0.76)
    if (this.wave % 5 === 0) this.audio.play('bossRoar', 0, 1.0)
    this.fireTaunt(this.wave % 5 === 0 ? 'boss' : 'wave')
  }
  spawn() {
    let x, z
    const totalThisWave = waveCount(this.wave)
    const order = totalThisWave - this.waiting
    const boss = this.wave % 5 === 0 && order === 0
    const fixed = this.world.starts || starts
    if (boss && dist(this.p, { x: 0, z: -12 }) > 9) {
      x = 0
      z = -12
    } else if (
      this.wave === 1 &&
      order < fixed.length &&
      dist({ x: fixed[order][0], z: fixed[order][1] }, this.p) > 5 &&
      this.nav.clear(
        { x: fixed[order][0], z: fixed[order][1] },
        { x: fixed[order][0], z: fixed[order][1] },
        0.35
      )
    ) {
      ;[x, z] = fixed[order]
    } else {
      const allGates = (this.world.gates || gates).filter(([gx, gz]) => this.nav.clear({ x: gx, z: gz }, { x: gx, z: gz }, 0.37))
      const gatesOpen = allGates.filter(([gx, gz]) => dist({ x: gx, z: gz }, this.p) > 9)
      const candidates = gatesOpen.length ? gatesOpen : allGates.length ? allGates : (this.world.gates || gates)
      const outside = candidates.filter(([gx, gz]) => !this.enemies.some(e => dist({ x: gx, z: gz }, e.pos) < 1))
      const list = outside.length ? outside : candidates
      ;[x, z] = list[Math.floor(random() * list.length)]
    }

    // ── Corporate kind selection ──────────────────────────────────────────────
    // Wave quota breakdown uses the new spawn table.
    // Boss spawns first on every 5th wave; remaining enemies fill the quota in
    // order: applications first, then employees, then HR managers.
    const kind = boss ? 'boss' : selectKind(this.wave, order)

    const isApplication = kind === 'application'
    const isHR = kind === 'hr'
    const isBoss = kind === 'boss'

    let e = this.pool.find(v => v.kind === kind && !v.active)
    if (!e) {
      e = { ...createUndead(kind, this.serial), kind }
      e.root.traverse(m => (m.castShadow = this.opts.quality === 2))
      e.shadow = new T.Mesh(this.shadowGeo, this.shadowMat)
      this.pool.push(e)
    }
    this.serial++

    // Mixed random size tiers every wave so small, medium, and giant letters fly side-by-side!
    // Higher waves tilt the odds toward bigger sheets while still mixing in small & medium ones.
    let scale
    let sizeMult = 1
    if (isBoss) {
      scale = 1.62
    } else if (isHR) {
      scale = 1.2 + (this.wave - 1) * 0.04
    } else if (isApplication) {
      const r = random()
      const giantBoost = this.waveMod === 'giant_bias' ? 0.16 : 0
      const smallCutoff = max(0.10, 0.56 - this.wave * 0.08 - giantBoost * 0.6)
      const medCutoff = max(0.32, 0.86 - this.wave * 0.08 - giantBoost)
      if (r < smallCutoff) {
        // Small & agile
        scale = 0.82 + random() * 0.24
        sizeMult = 0.85
      } else if (r < medCutoff) {
        // Medium
        scale = 1.28 + random() * 0.30
        sizeMult = 1.15
      } else {
        // Giant scary sheet
        scale = 1.88 + random() * 0.42
        sizeMult = 1.55
      }
    } else {
      scale = 1.02 + (this.wave - 1) * 0.04 + random() * 0.06
    }
    e.root.scale.setScalar(scale)
    // Applications hover above the ground as flying documents (scaled slightly with size).
    const spawnY = isApplication ? 0.9 + scale * 0.30 + random() * 0.35 : 0
    e.root.position.set(x, spawnY, z)
    Object.assign(e, {
      pos: e.root.position,
      active: true,
      scale,
      sizeMult,
      // HP scales with wave, individual application size tier, and AI wave modifier.
      hp:
        (isBoss ? 1 : isHR ? 280 : isApplication ? 54 * sizeMult : 130) *
        (1 + 0.26 * (this.wave - 1)) *
        (this.waveMod === 'tank_wave' ? 1.16 : 1),
      // Small letters dart faster; giant letters loom heavier; AI speed_surge boosts all!
      speed: min(
        5.2,
        ((isBoss ? 2.75 : isHR ? 1.38 : isApplication ? (sizeMult < 1 ? 3.2 : sizeMult > 1.3 ? 2.45 : 2.85) : 1.35) +
          random() * 0.42 +
          this.wave * 0.16) *
          (this.waveMod === 'speed_surge' ? 1.12 : 1)
      ),
      attack: 0,
      swung: false,
      hit: 0,
      phase: random() * PI * 2,
      corpse: 0,
      groan: random() * 3 + 0.1,
      cool: 0,
      charge: 0,
      slow: 0,
      // HR managers also have a ranged attack cooldown.
      throwCD: isHR ? 2.5 + random() * 1.5 : 0,
    })
    if (isBoss) {
      this.boss = e
      e.hp = e.max = 2600 + 380 * (this.wave - 5)
      e.speed = 2.75
      e.slamCD = 1.2
      e.raged = false
    }
    e.shadow.scale.setScalar(scale)
    e.shadow.position.set(x, 0.023, z)
    // Applications face a random direction (swarm); others face the player.
    if (!isApplication) e.root.rotation.y = Math.atan2(this.p.x - x, this.p.z - z)
    else e.root.rotation.y = random() * PI * 2
    this.scene.add(e.root, e.shadow)
    this.enemies.push(e)
    this.waiting--
    e.update(0, e.phase)
  }
  // ── HR Manager document projectile system ──────────────────────────────────
  launchDocument(e) {
    // Reuse shared geometry & material to eliminate shader recompiles and GC hangs during boss fights.
    const mesh = new T.Mesh(this.docGeo, this.docMat)
    // Start position: HR manager's chest height.
    const startPos = e.pos.clone()
    startPos.y = 1.4
    mesh.position.copy(startPos)
    this.scene.add(mesh)
    // Direction toward player (guard zero-distance divide).
    const dx = this.p.x - e.pos.x
    const dz = this.p.z - e.pos.z
    const dist2d = max(0.01, Math.hypot(dx, dz))
    const speed = 9.5 + random() * 3.5
    const proj = {
      mesh,
      vx: (dx / dist2d) * speed,
      vy: 1.8 + random() * 0.8,
      vz: (dz / dist2d) * speed,
      life: 2.8,
      damage: 24 + this.wave * 4,
      hit: false,
    }
    this.docProjectiles = this.docProjectiles || []
    this.docProjectiles.push(proj)
    this.audio.play('groan', 0, 0.4)
  }
  stepDocProjectiles(dt) {
    if (!this.docProjectiles?.length) return
    const p = this.p
    this.docProjectiles = this.docProjectiles.filter(proj => {
      proj.life -= dt
      if (proj.life <= 0 || proj.hit) {
        this.scene.remove(proj.mesh)
        return false
      }
      proj.vy -= 9 * dt
      proj.mesh.position.x += proj.vx * dt
      proj.mesh.position.y += proj.vy * dt
      proj.mesh.position.z += proj.vz * dt
      proj.mesh.rotation.x += dt * 8
      proj.mesh.rotation.z += dt * 5
      const dx = proj.mesh.position.x - p.x
      const dz = proj.mesh.position.z - p.z
      const dy = proj.mesh.position.y - (p.y + 1.2)
      if (Math.hypot(dx, dz) < 0.56 && Math.abs(dy) < 0.95) {
        proj.hit = true
        this.pain({ kind: 'hr', pos: proj.mesh.position }, proj.damage)
        this.debris(proj.mesh.position, false, 8)
        this.scene.remove(proj.mesh)
        return false
      }
      if (proj.mesh.position.y < 0.08) {
        this.scene.remove(proj.mesh)
        return false
      }
      return true
    })
  }
  retire(e) {
    this.scene.remove(e.root, e.shadow)
    e.active = false
  }
  pain(
    e,
    amount = e.kind === 'boss'
      ? 68
      : e.kind === 'hr'
        ? 46 + this.wave * 5
        : e.kind === 'application'
          ? Math.round((20 + this.wave * 4) * (e.sizeMult || 1))
          : 32 + this.wave * 4
  ) {
    if (this.invincible > 0 || this.ending) return
    this.health = max(0, this.health - Math.round(amount * (this.perks.has('armor') ? 0.75 : 1)))
    this.hitBearing = Math.atan2(e.pos.x - this.p.x, this.p.z - e.pos.z)
    this.invincible = 0.54
    this.damage = 1
    this.healDelay = 4.5
    this.audio.play('hurt')
    if (!this.health && this.perks.has('revive') && !this.usedRevive) {
      this.usedRevive = true
      this.invincible = 3
      this.health = this.maxHealth
      this.tip('Second Interview  ·  3s Protection', 2.8)
      this.audio.play('rescue')
    } else if (!this.health) this.ending = true
  }
  slam(e, dt, d, open) {
    e.slamCD -= dt
    if (!e.charge && e.slamCD <= 0 && !e.attack && d < slamRange - 0.36 && open) {
      e.charge = 0.001
      this.audio.play('alarm')
    }
    if (!e.charge) return false
    e.charge = min(1, e.charge + dt / 1.82)
    if (e.charge === 1) {
      this.fx.slam(e.pos)
      this.audio.play('shockwave')
      if (open && d < slamRange && this.p.y < 0.46) this.pain(e, 78)
      this.debris(e.pos, false, 28)
      e.slamCD = 5.25
      e.cool = 1
    }
    e.update(dt, e.phase, 0, 0, 0, e.charge)
    if (e.charge === 1) e.charge = 0
    return true
  }
  animateHorde(dt) {
    const p = this.p
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        e.corpse += dt
        if (e.corpse > 3.1) {
          this.retire(e)
          continue
        }
        e.pos.y = -max(0, e.corpse - 2.25) * 0.95
        e.update(dt, e.phase, 0, 0, min(1, e.corpse / 0.82))
        continue
      }
      const d = dist(p, e.pos),
        brute = e.kind === 'hr' || e.kind === 'boss'
      e.hit = max(0, e.hit - dt * 4.9)
      e.cool -= dt
      e.groan -= dt
      const dir = this.nav.steer(e.pos, p)
      if (e.groan < 0) {
        e.groan = 3 + random() * 5
        const pan = clamp(
          ((e.pos.x - p.x) * cos(this.yaw) - (e.pos.z - p.z) * sin(this.yaw)) / max(d, 0.1),
          -1,
          1
        )
        this.audio.play(d < 3 ? 'snarl' : 'groan', pan, min(0.89, 3.8 / (d + 2)))
      }
      const reach = (e.kind === 'boss' ? 1.91 : brute ? 1.64 : e.kind === 'application' ? 0.95 : 1.29) + p.y * 0.45
      const open = this.nav.sweep(e.pos, p.x - e.pos.x, p.z - e.pos.z, 0, max(p.y, 0.1))
      if (e.kind === 'boss' && this.slam(e, dt, d, open)) continue
      if (d < reach && open && e.cool <= 0 && !e.attack) {
        e.attack = 0.001
        e.swung = false
      }
      if (e.attack) {
        e.attack += dt / (brute ? 1.07 : e.kind === 'application' ? 0.56 : 0.86)
        if (e.attack >= 0.56 && !e.swung) {
          e.swung = true
          if (d < reach + 0.38 && open) this.pain(e)
        }
        if (e.attack >= 1) {
          e.attack = 0
          e.cool = 0.39
        }
      }
      e.slow = max(0, e.slow - dt)
      // ── HR Manager ranged attack (thrown document projectile) ────────────────
      if (e.kind === 'hr' && e.throwCD !== undefined) {
        e.throwCD = max(0, e.throwCD - dt)
        const inRange = d < 12 && d > 2.5
        const open = this.nav.sweep(e.pos, p.x - e.pos.x, p.z - e.pos.z, 0, max(p.y, 0.1))
        if (e.throwCD <= 0 && inRange && open && !e.attack) {
          e.throwCD = 3.5 + random() * 2.5
          this.launchDocument(e)
        }
      }
      // ── Application hover above ground ───────────────────────────────────────
      if (e.kind === 'application' && e.hp > 0) {
        const targetY = 1.1 + 0.22 * sin(this.time * 3.4 + e.phase)
        e.pos.y += (targetY - e.pos.y) * min(1, dt * 6)
        e.shadow.position.set(e.pos.x, 0.023, e.pos.z)
      }
      const speed =
        (1 - e.hit * (e.kind === 'boss' ? 0.15 : 0.64)) * e.speed * (e.attack ? 0.21 : 1) * (e.slow ? 0.5 : 1)
      let vx = dir.x * speed,
        vz = dir.z * speed
      if (d < 0.89) {
        vx = 0
        vz = 0
      }
      for (const other of this.enemies) {
        if (other === e || other.hp <= 0) continue
        const gap = dist(e.pos, other.pos)
        if (gap < 0.68) {
          const strength = ((0.68 - gap) * 5) / max(0.01, gap)
          vx += (e.pos.x - other.pos.x) * strength
          vz += (e.pos.z - other.pos.z) * strength
        }
      }
      const x = e.pos.x,
        z = e.pos.z
      this.nav.move(e.pos, vx * dt, vz * dt, 0.32)
      const delta = hypot(e.pos.x - x, e.pos.z - z)
      e.phase += (delta * PI * 2) / (e.kind === 'runner' ? 1.65 : 1.12)
      const angle = d < 2.1 ? Math.atan2(p.x - x, p.z - z) : Math.atan2(dir.x, dir.z)
      const diff = angle - e.root.rotation.y
      e.root.rotation.y += Math.atan2(sin(diff), cos(diff)) * min(1, dt * 11)
      e.shadow.position.set(e.pos.x, 0.023, e.pos.z)
      e.update(dt, e.phase, e.attack, e.hit)
    }
    this.enemies = this.enemies.filter(e => e.active)
    if (this.waiting && this.enemies.length < 10 && (this.spawnTimer -= dt) <= 0) {
      this.spawn()
      this.spawnTimer = max(0.32, 0.72 - this.wave * 0.08)
    }
    if (!this.count) {
      if (!this.intermission) {
        this.intermission = 7.5
        this.points += 200
        this.audio.play('pickup')
        this.tip('Round Cleared  +200', 2.45)
        this.pickDue = this.wave % 2 === 1 && this.perks.size < Object.keys(perks).length
        this.waveMod = null
        if (this.wave < 5 && this.opts.ai !== false && this.hooks.onReview) {
          this.hooks.onReview({
            wave: this.wave,
            kills: this.kills,
            heads: this.heads,
            health: this.health,
            maxHealth: this.maxHealth,
            weapon: guns[this.gun]?.name || 'PEN PIERCER',
          })
        }
        if (this.wave === 5 && !this.interviewDone) {
          this.interviewDone = true
          if (this.hooks.onInterview) {
            // Helicopter only arrives after the player passes the Final Interview!
            this.hooks.onInterview(this)
          } else {
            this.exitOpen = true
            this.audio.play('rescue')
          }
        }
      }
      this.intermission -= dt
      if (this.pickDue && this.intermission < 6.45 && !this.ending) {
        this.pickDue = false
        this.reward(choices(this.perks, this.wave))
      }
      if (this.intermission <= 0) this.begin()
    }
  }
  pick(key) {
    if (!perks[key] || this.perks.has(key)) return
    this.perks.add(key)
    this.audio.play('choose')
    this.tip(perks[key][0] + ' activated', 1.8)
  }
  rescueStep(dt) {
    if (!this.exitOpen) return
    if (dist(this.p, { x: 0, z: -12 }) <= 2.85 && !this.ending) {
      this.rescue = min(1, this.rescue + dt / 12)
      if (this.rescue === 1) this.escaped = true
    }
    this.extraction.update(dt, this.rescue, this.time, true, this.escaped)
    this.audio.rotor(0.12 + 0.46 * this.rescue)
  }
  drop(pos) {
    const mesh = new T.Mesh(this.bonuses, this.bonusMat)
    mesh.position.copy(pos)
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: this.world.shine,
        color: 0x33ffb1,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    )
    s.scale.setScalar(2.33)
    mesh.add(s)
    this.scene.add(mesh)
    this.drops.push({ mesh, life: 18 })
  }
  supplies(dt) {
    this.near = this.world.stations.find(s => dist(s, this.p) < 2.35)
    if (this.world.cache) {
      const cue = this.box.step(dt)
      if (cue) this.audio.play(cue)
      if (cue === 'boxClose') this.tip('Weapon offer expired — act faster next time')
      if (!this.introducedBox && this.points >= boxCost && !this.tipTimer) {
        this.introducedBox = true
        this.tip('Supply Crate ready · Follow the gold ? on radar', 3)
      }
      this.world.cache.update(dt, this.box.phase, this.box.preview, this.p)
    }
    this.drops = this.drops.filter(({ mesh, life }, i) => {
      this.drops[i].life -= dt
      mesh.rotation.y += dt * 2
      mesh.position.y = 0.66 + 0.11 * sin(this.time * 3)
      if (life <= 0 || dist(mesh.position, this.p) < 1.17) {
        if (life > 0) {
          if (random() < 0.5) {
            this.restock()
            this.tip('Ammo Restocked', 2.5)
          } else {
            this.instant = 15
            this.tip('Instant Rejection  ·  One-Hit Mode', 2.5)
          }
          this.audio.play('pickup')
        }
        this.scene.remove(mesh)
        mesh.children[0].material.dispose()
        return false
      }
      return true
    })
  }
  restock() {
    for (const id in this.inventory) this.inventory[id].stock = guns[id].reserve
  }
  offer(id) {
    if (id === 'nailgun' && this.box.weapon) return ['Check the Supply Crate first', 0]
    if (
      (id === 'nailgun' && this.inventory.nailgun) ||
      (id === 'health' && this.maxHealth === 150) ||
      (id === 'power' && this.power === 3)
    )
      return ['Already Acquired', 0]
    if (
      id === 'ammo' &&
      Object.keys(this.inventory).every(id => this.inventory[id].stock === guns[id].reserve)
    )
      return ['Ammo Full', 0]
    if (id === 'power') return [shops.power[0], shops.power[1] + this.power * 600]
    if (id === 'nailgun' && Object.keys(this.inventory).length >= 2)
      return ['Nailgun (replaces ' + guns[this.gun].name + ')', shops.nailgun[1]]
    return shops[id]
  }
  useBox() {
    if (this.box.phase === 'rolling') return
    if (this.box.phase === 'ready') {
      if (!this.box.claim(this)) return this.tip('Wait — still processing your application')
      this.audio.play('buy')
      this.tip('Acquired  ·  ' + guns[this.gun].name)
      this.fireTaunt('pickup')
    } else if (this.box.open(this)) {
      this.introducedBox = true
      this.audio.play('boxOpen')
    } else {
      this.audio.play('fail')
      this.tip('Need ' + fa(boxCost - this.points) + ' more points to open')
    }
  }
  buy() {
    if (!this.near) return
    if (this.near.id === 'box') return this.useBox()
    const { id } = this.near,
      [, cost] = this.offer(id)
    if (!cost) return
    if (this.points < cost) {
      this.tip('Insufficient points')
      this.audio.play('fail')
      return
    }
    if (id === 'nailgun' && !takeWeapon(this, id)) return this.tip('Wait — still processing')
    this.points -= cost
    if (id === 'ammo') this.restock()
    if (id === 'health') this.maxHealth = this.health = 150
    if (id === 'power') this.power++
    this.audio.play('buy')
    this.tip('Acquired')
  }
  tip(text, t = 1.5) {
    set('action', text)
    this.tipTimer = t
  }
  action(key) {
    if (key === 'KeyF') {
      if (this.inspect) this.inspect = 0
      else if (!(
        this.reload ||
        this.swapping ||
        this.melee ||
        this.throwTime ||
        this.input.aim ||
        this.input.fire
      )) {
        this.inspect = 0.001
        this.audio.play('inspect')
      }
    }
    if (key === 'KeyG') this.throwGrenade()
    if (key === 'KeyR') this.load()
    if (key === 'KeyE') this.buy()
    if (key === 'Space' && this.grounded) {
      this.vy = this.perks.has('stride') ? 7.02 : 6.28
      this.grounded = false
    }
    if (key === 'KeyV' && !this.melee && !this.swapping) {
      this.melee = 0.001
      this.reload = 0
      this.audio.play('slash')
    }
    if (key === 'KeyQ') {
      const ids = Object.keys(this.inventory)
      this.change(ids[(ids.indexOf(this.gun) + 1) % ids.length])
    }
    if (key.startsWith('Digit')) this.change(Object.keys(this.inventory)[Number(key.slice(-1)) - 1])
  }
  load() {
    const inv = this.inventory[this.gun]
    if (this.swapping || this.reload || this.melee || inv.rounds === guns[this.gun].mag) return
    if (!inv.stock) {
      this.tip('No ammo — check a supply crate')
      return
    }
    this.reload = 0.001
    this.audio.play('reload')
  }
  change(id) {
    if (!id || this.gun === id || this.swapping || this.melee) return
    if (!this.inventory[id]) return
    this.reload = 0
    this.swapping = 0.001
    this.switchTo = id
  }
  get scoped() {
    return false
    if (this.opts.optic === 'reflex') return false
    return this.opts.optic === 'scope' || this.opts.finish !== 'rose'
  }
  move(dt) {
    const i = this.input,
      k = i.keys
    const zoom = this.gun === 'ruler' ? 0.72 : this.gun === 'laptop' ? 0.25 : this.gun === 'pen' ? 0.42 : 0.34
    const speed = this.opts.sensitivity * 0.000022 * (1 - this.ads * zoom)
    this.yaw -= speed * i.dx
    this.pitch = clamp(this.pitch - speed * i.dy, -1.43, 1.43)
    let side = +k.has('KeyD') - k.has('KeyA') + i.side,
      forward = +k.has('KeyW') - k.has('KeyS') + i.forward
    const len = hypot(side, forward),
      run =
        forward > 0.1 &&
        (k.has('ShiftLeft') || k.has('ShiftRight') || i.forward > 0.84) &&
        !(i.fire || i.aim || this.reload || this.melee)
    const aim = i.aim && !(this.reload || this.swapping || this.melee || this.throwTime)
    this.ads = mix(this.ads, aim ? 1 : 0, aim ? (this.scoped ? 13 : 18) : 20, dt)
    this.sprint = mix(this.sprint, run ? 1 : 0, 10, dt)
    this.walk = mix(this.walk, min(1, len), 11, dt)
    const step = (dt * (run ? 6.55 : aim ? 2.31 : 4.15) * (this.perks.has('stride') ? 1.18 : 1)) / max(1, len)
    this.nav.move(
      this.p,
      (side * cos(this.yaw) - forward * sin(this.yaw)) * step,
      (-forward * cos(this.yaw) - side * sin(this.yaw)) * step,
      0.34,
      this.p.y
    )
    if (this.world.range) {
      this.p.x = clamp(this.p.x, -5, 5)
      this.p.z = clamp(this.p.z, 7.6, 17.5)
    }
    this.vy -= 17.5 * dt
    this.p.y += this.vy * dt
    // Give the player enough breathing room to sidestep out of a crowd.
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      const gap = dist(this.p, e.pos),
        minGap = 0.53 * e.scale
      if (gap < minGap && gap > 0.0001) {
        const push = (minGap - gap) / gap
        this.nav.move(this.p, (this.p.x - e.pos.x) * push, (this.p.z - e.pos.z) * push, 0.34, this.p.y)
      }
    }
    const floor = this.nav.ground(this.p, 0.34)
    this.grounded = this.p.y <= floor
    if (this.grounded) {
      this.p.y = floor
      this.vy = 0
    }
    this.phase += step * len * 2.7
    this.step -= dt
    if (len > 0.2 && this.step < 0 && this.grounded) {
      this.audio.play(run ? 'run' : 'step', 0, 0.58)
      this.step = run ? 0.295 : 0.437
    }
    this.cameraUpdate(dt)
  }
  cameraUpdate(dt) {
    const c = this.camera
    const shake = this.opts.shake ? 1 : 0
    c.position.copy(this.p)
    c.position.y += 1.61 + shake * (0.032 * sin(this.phase * 2) * this.walk + 0.008 * sin(this.time * 2))
    this.recoil.step(dt)
    c.rotation.set(
      this.pitch + this.recoil.lift,
      this.yaw + shake * this.recoil.side,
      shake *
        (0.009 * cos(this.phase) * this.walk +
          0.047 * this.damage * sin(this.time * 29) -
          this.recoil.side * 0.8),
      'YXZ'
    )
    const focus = this.gun === 'ruler' ? 48 : 22
    c.fov = this.opts.angle + this.sprint * 6 - this.ads * focus + shake * this.recoil.lift * 22
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
  debris(pos, blood, n) {
    for (let i = 0; i < n; i++) {
      const vel = vec(random() - 0.5, random() - 0.23, random() - 0.5).multiplyScalar(5)
      const color = blood ? (random() < 0.5 ? 0x9d0803 : 0x580400) : random() < 0.6 ? 0xffd692 : 0xf56712
      this.effects.push({
        pos: pos.clone(),
        vel,
        color: new T.Color(color),
        life: 0.13 + random() * 0.23,
        size: blood ? 0.024 + random() * 0.039 : 0.019,
      })
    }
  }
  particlesStep(dt) {
    const m = new T.Matrix4()
    let count = 0
    this.effects = this.effects.filter(f => {
      f.life -= dt
      if (f.life <= 0 || count >= 160) return false
      f.pos.addScaledVector(f.vel, dt)
      f.vel.y -= 11 * dt
      const w = f.size * min(1, f.life * 6)
      this.particles.setMatrixAt(count, m.makeScale(w, w, w).setPosition(f.pos))
      this.particles.setColorAt(count++, f.color)
      return true
    })
    this.particles.count = count
    this.particles.instanceMatrix.needsUpdate = true
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true
  }
  hit(e, amount, head, point, bullet = false, knife = false, chained = false) {
    if (e.hp <= 0) return
    const boss = e.kind === 'boss'
    const dead = (e.hp -= this.instant > 0 && !boss ? 1e6 : amount * (1 + this.power * 0.48)) <= 0
    if (bullet && !boss && this.perks.has('frost')) e.slow = 2
    // Dramatic fluttering torn-paper SHATTER burst + rip sound when eliminating a Job Application!
    if (e.kind === 'application' && dead && !chained) {
      this.spawnPaperBurst(point, e.scale || 1)
      this.audio.play('paperTear', 0, 0.95)
    } else {
      this.debris(point, e.kind !== 'application', dead ? (chained ? 4 : 8) : 3)
    }
    this.markHit(dead, head)
    if (dead && !chained) this.audio.play(head ? 'head' : 'death', 0, bullet ? 0.63 : 1)
    else if (!bullet && !chained) this.audio.play('hit', 0, 0.75)
    e.hit = 1
    if (boss && !dead && !e.raged && e.hp <= e.max * 0.5) {
      // Phase 2: Hiring Manager enters PERFORMANCE IMPROVEMENT PLAN rage!
      e.raged = true
      e.speed = 3.65
      e.slamCD = min(e.slamCD, 0.5)
      this.tip('PERFORMANCE IMPROVEMENT PLAN!', 2.5)
      this.audio.play('bossRoar', 0, 1.0)
      this.fireTaunt('boss_rage')
    }
    if (dead) {
      this.kills++
      this.count--
      if (head) this.heads++
      const reward = boss ? 1000 : (head ? 150 : knife ? 130 : 100) + (e.kind === 'hr' ? 100 : 0)
      this.points += reward
      if (this.perks.has('drain') && !this.ending) this.health = min(this.maxHealth, this.health + 6)
      if (head && this.perks.has('marksman')) {
        const inv = this.inventory[this.gun]
        inv.rounds = min(guns[this.gun].mag, inv.rounds + 2)
      }
      this.scoreTimer = 0.92
      this.combo = (this.combo || 0) + 1
      this.comboTimer = 4.2
      const streakTable = {
        3: ['SYNERGY!', 75],
        5: ['DOWNSIZING!', 150],
        8: ['RESTRUCTURING!', 250],
        10: ['MASS LAYOFF!', 400],
        15: ['HOSTILE TAKEOVER!', 600],
      }
      const streak = streakTable[this.combo]
      if (streak) {
        this.points += streak[1]
        this.tip(this.combo + '× ' + streak[0] + '  +' + streak[1], 1.65)
        if (this.combo >= 5) this.fireTaunt('streak')
      }
      const comboEl = $('comboBadge')
      if (comboEl && this.combo >= 2) {
        comboEl.style.animation = 'none'
        void comboEl.offsetWidth
        comboEl.style.animation = ''
      }
      set('bonus', (boss ? 'HIRING MANAGER DEFEATED' : head ? 'Headshot  ·  REJECTED' : knife ? 'Melee Strike  ·  REJECTED' : 'APPLICATION REJECTED') + '  +' + reward)
      if (this.kills % 9 === 0) this.drop(e.pos)
      if (boss) {
        this.boss = null
        this.fireTaunt('boss_dead')
      } else if (head && random() < 0.35) {
        this.fireTaunt('headshot')
      }
    }
    if (chained) return
    const plasma = bullet && this.gun === 'laptop'
    const surge = bullet && this.perks.has('surge') && ++this.arcHits % 4 === 0
    if (plasma || surge) {
      const nearby = this.enemies
        .filter(
          v =>
            v !== e &&
            v.hp > 0 &&
            dist(e.pos, v.pos) < 5 &&
            this.nav.sweep(e.pos, v.pos.x - e.pos.x, v.pos.z - e.pos.z, 0, 1.15)
        )
        .sort((a, b) => dist(a.pos, e.pos) - dist(b.pos, e.pos))
        .slice(0, 2)
      if (nearby.length) {
        this.fx.arc(point, nearby)
        this.audio.play('shockwave', 0, 0.23)
        const arcDamage = (plasma ? 145 : 0) + (surge ? 94 : 0)
        for (const v of nearby) this.hit(v, arcDamage, false, v.pos.clone().add(vec(0, 1, 0)), false, false, true)
      }
    }
  }
  strike() {
    const t = this.enemies
      .filter(e => {
        const d = dist(e.pos, this.p)
        return (
          e.hp > 0 &&
          d <= 2.1 &&
          this.nav.sweep(this.p, e.pos.x - this.p.x, e.pos.z - this.p.z, 0, this.p.y) &&
          sin(this.yaw) * (this.p.x - e.pos.x) + cos(this.yaw) * (this.p.z - e.pos.z) > 0.4 * d
        )
      })
      .sort((a, b) => dist(a.pos, this.p) - dist(b.pos, this.p))[0]
    if (t) this.hit(t, 125, false, t.pos.clone().add(vec(0, 1.3, 0)), false, true)
  }
  throwGrenade() {
    if (this.throwTime || !this.grenades || this.melee || this.swapping || this.reload) return
    this.grenades--
    this.throwTime = 0.001
    this.velocity = this.camera.getWorldDirection(vec()).multiplyScalar(14)
    this.velocity.y += 2.45
    this.grenade.visible = true
    this.grenade.position.copy(this.camera.position)
    this.grenade.position.y -= 0.14
    this.audio.play('slash', 0, 0.8)
  }
  ordnance(dt) {
    if (this.flash.visible) {
      this.flash.material.opacity -= dt * 2.7
      this.blast.intensity = max(0, this.blast.intensity - 390 * dt)
      this.flash.scale.addScalar(dt * 12)
      if (this.flash.material.opacity <= 0) this.flash.visible = false
    }
    if (!this.throwTime) return
    this.throwTime += dt
    const pos = this.grenade.position,
      v = this.velocity
    const substeps = Math.ceil(dt / 0.012)
    for (let i = 0; i < substeps; i++) {
      const step = dt / substeps
      v.y -= 15 * step
      pos.addScaledVector(v, step)
      if (
        pos.y < 0.095 ||
        abs(pos.x) > 18.92 ||
        abs(pos.z) > 18.92 ||
        this.hulls.some(b => b.distanceToPoint(pos) < 0.096) ||
        this.enemies.some(e => e.hp > 0 && pos.y < 1.78 * e.scale && dist(e.pos, pos) < 0.39) ||
        this.throwTime > 2.2
      ) {
        this.throwTime = 0
        this.grenade.visible = false
        this.flash.visible = true
        this.flash.position.copy(pos)
        this.flash.position.y += 0.23
        this.flash.scale.setScalar(4.5)
        this.flash.material.color.setHex(0xff9d36)
        this.flash.material.opacity = 1.5
        this.blast.position.copy(this.flash.position)
        this.blast.intensity = 108
        this.debris(pos, false, 42)
        this.audio.play('explosion', 0, 0.9)
        const mult = this.perks.has('impact') ? 1.3 : 1
        for (const e of this.enemies) {
          const d = dist(e.pos, pos)
          if (
            e.hp > 0 &&
            d < 5.4 * mult &&
            this.nav.sweep(pos, e.pos.x - pos.x, e.pos.z - pos.z, 0, max(pos.y, 1.1))
          ) {
            this.hit(e, 360 * (mult - d / 5.5), false, e.pos.clone().add(vec(0, 0.95, 0)))
          }
        }
        break
      }
    }
    this.grenade.rotation.x += dt * 13
  }
  spread(spec) {
    return (
      spec.spread *
      (1 - (this.gun === 'stapler' ? 0.25 : this.gun === 'ruler' ? 0.99 : this.gun === 'laptop' ? 0.45 : 0.89) * this.ads) *
      (1 + this.walk * 0.53 + this.kick * 0.83)
    )
  }
  markHit(dead, head) {
    // Report the highest-priority hitmarker if one shotgun blast hits multiple enemies.
    const rank = (dead ? 2 : 0) + (head ? 1 : 0)
    if (this.markerTime !== this.time || rank > this.markerRank) {
      this.markerTime = this.time
      this.markerRank = rank
      this.markerTimer = dead ? 0.27 : 0.16
      $('marker').dataset.type = ['hit', 'critical', 'kill', 'headshot'][rank]
    }
  }
  // Stop bullet traces at solid cover; track headshots against the animated neck bone.
  shoot(spec) {
    const origin = this.camera.position
    const radius = this.spread(spec)
    const targets = []
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      const head = e.head.getWorldPosition(vec())
      const s = e.scale
      const torso = e.pos.clone().lerp(head, 0.43)
      const width = (e.kind === 'boss' ? 0.36 : 0.257) * s
      targets.push({
        e,
        skull: new T.Sphere(head, (e.kind === 'boss' ? 0.23 : 0.19) * s),
        torso: new T.Box3(
          vec(torso.x - width, 0.035, torso.z - width),
          vec(torso.x + width, head.y - 0.135 * s, torso.z + width)
        ),
      })
    }
    const ray = new T.Ray(origin),
      at = vec()
    const pelletCount = this.gun === 'stapler' ? 8 : this.gun === 'laptop' ? 3 : 1
    const rotation = random() * 2 * PI
    let connected = false,
      critical = false
    for (let n = 0; n < pelletCount; n++) {
      const r = Math.sqrt(random()) * radius
      const [x, y] =
        pelletCount > 1 ? pelletOffset(n, rotation, radius) : [sin(rotation) * r, cos(rotation) * r]
      ray.direction.set(x, y, -1).normalize().applyQuaternion(this.camera.quaternion)
      const maxDist = this.gun === 'stapler' ? 12.5 : 60
      let best = min(maxDist, ray.direction.y < 0 ? origin.y / -ray.direction.y : maxDist),
        victim = null,
        head = false
      for (const hull of this.hulls) if (ray.intersectBox(hull, at)) best = min(best, at.distanceTo(origin))
      for (const t of targets) {
        if (t.e.hp <= 0) continue
        const hs = ray.intersectSphere(t.skull, at)
        if (!hs && !ray.intersectBox(t.torso, at)) continue
        const d = at.distanceTo(origin)
        if (d > best) continue
        best = d
        victim = t.e
        head = !!hs
      }
      ray.at(best, at)
      if (victim) {
        connected = true
        critical ||= head
        victim.react(head, ray.direction)
        this.hit(victim, spec.dmg * (head ? 3.25 : 1), head, at, true)
      } else {
        const surface = this.world.surfaces.cast(ray)
        const hit =
          this.world.range &&
          plateHit(this.world.range.plates, ray, surface ? surface.point.distanceTo(origin) : 42)
        if (hit) {
          hit.plate.down = 1.5
          connected = true
          critical ||= hit.center
          this.points += hit.center ? 100 : 50
          this.markHit(false, hit.center)
          at.copy(hit.point)
          this.debris(at, false, 9)
        } else if (surface) {
          at.copy(surface.point)
          this.impacts.impact(surface, pelletCount > 1 || this.opts.quality === 0)
        }
      }
      if (n === 0 && this.opts.shake && this.ads < 0.6) this.tracer = at.clone()
    }
    if (this.world.range) {
      this.rangeShots++
      if (connected) this.rangeHits++
    }
    this.recoil.fire(spec.recoil, this.ads, this.opts.shake, random() * 2 - 1)
    this.kick = 1
    this.arms.fire()
    this.audio.play(this.gun)
    this.burst.color.setHex(this.gun === 'ruler' ? 0xff2a20 : this.gun === 'laptop' ? 0xff7a18 : this.gun === 'pen' ? 0xffe478 : 0xffaa33)
    // Distinct per-weapon hit confirmation feel (sniper zing, shotgun crunch, nail ping)
    if (connected) {
      const hitVol = this.gun === 'stapler' ? 1.0 : this.gun === 'ruler' ? 0.95 : this.gun === 'nailgun' ? 0.55 : 0.8
      this.audio.play(this.world.range ? 'plate' : critical ? 'critical' : 'hit', 0, hitVol)
    }
    if (this.inventory[this.gun].rounds === Math.floor(spec.mag / 4)) this.audio.play('lowAmmo')
    this.burst.intensity =
      (this.gun === 'stapler' || this.gun === 'ruler' ? 24 : this.gun === 'laptop' ? 21 : this.gun === 'pen' ? 8 : 12) * (this.opts.shake ? 1 : 0.55)
  }
  weapons(dt) {
    if (this.inspect) {
      const { fire, tap, aim } = this.input
      this.inspect += dt / 4
      if (
        this.inspect >= 1 ||
        fire ||
        tap ||
        aim ||
        this.reload ||
        this.swapping ||
        this.melee ||
        this.throwTime
      )
        this.inspect = 0
    }
    const previous = this.shot
    this.shot = max(0, this.shot - dt)
    this.kick = mix(this.kick, 0, 14, dt)
    this.burst.intensity = max(0, this.burst.intensity - 240 * dt)
    if (this.swapping) {
      this.swapping += dt / (0.42 * (this.perks.has('quick') ? 0.65 : 1))
      if (this.swapping >= 0.5 && this.switchTo) {
        this.gun = this.switchTo
        this.switchTo = null
        this.audio.play('rack')
      }
      if (this.swapping >= 1) this.swapping = 0
      return
    }
    if (this.melee) {
      const f = this.melee
      this.melee += dt / 0.57
      if (f < 0.43 && this.melee >= 0.43) this.strike()
      if (this.melee >= 1) this.melee = 0
      return
    }
    const spec = guns[this.gun],
      inv = this.inventory[this.gun]
    if (this.reload) {
      this.reload += dt / (spec.reload * (this.perks.has('quick') ? 0.65 : 1))
      if (this.reload >= 1) {
        const add = min(spec.mag - inv.rounds, inv.stock)
        if (!this.world.range) inv.stock -= add
        inv.rounds += add
        this.reload = 0
        this.audio.play('rack', 0, 0.6)
      }
      return
    }
    if (!this.shot && (this.input.fire || this.input.tap)) {
      this.input.tap = false
      if (!inv.rounds) {
        this.audio.play('dry')
        this.shot = 0.33
        this.load()
      } else {
        inv.rounds--
        this.shoot(spec)
        this.shot = nextShotDelay(spec.delay, previous, dt, this.input.fire)
      }
    } else if (!inv.rounds && inv.stock && !this.shot) this.load()
  }
  drawMap() {
    const c = this.radar
    c.clearRect(0, 0, 320, 320)
    c.save()
    c.translate(160, 160)
    function circle(r, style, w = 1) {
      c.beginPath()
      c.arc(0, 0, r, 0, PI * 2)
      c.lineWidth = w
      c.strokeStyle = style
      c.stroke()
    }
    circle(151, '#bacfd8', 2)
    c.clip()
    c.fillStyle = '#061322b8'
    c.fillRect(-155, -155, 310, 310)
    c.rotate(this.yaw)
    c.save()
    c.scale(7, 7)
    c.translate(-this.p.x, -this.p.z)
    c.fillStyle = '#849aad59'
    c.strokeStyle = '#c0d0e0a6'
    c.lineWidth = 0.165
    c.strokeRect(-19, -19, 38, 38)
    for (const b of this.world.boxes) {
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
      c.strokeRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
    }
    for (const s of this.world.stations) {
      if (s.id === 'box') continue
      c.fillStyle = s.color
      c.fillRect(s.x - 0.78, s.z - 0.78, 1.56, 1.56)
    }
    c.restore()
    if (this.world.cache) {
      const box = this.world.cache
      const dx = box.x - this.p.x,
        dz = box.z - this.p.z
      const distance = max(0.01, hypot(dx, dz))
      const k = clamp(distance * 7, 31, 134) / distance
      c.save()
      c.translate(dx * k, dz * k)
      c.rotate(-this.yaw)
      c.beginPath()
      c.arc(0, 0, 13, 0, 2 * PI)
      c.fillStyle = box.color
      c.fill()
      c.fillStyle = '#151821'
      c.font = 'bold 23px Arial'
      c.textAlign = 'center'
      c.fillText('?', 0, 8)
      c.restore()
    }
    if (this.exitOpen) {
      const dx = -this.p.x,
        dz = -12 - this.p.z,
        k = min(7, 136 / max(0.01, hypot(dx, dz)))
      c.save()
      c.translate(dx * k, dz * k)
      circle(2.85 * k, '#50fff0', 4)
      c.fillStyle = '#50fff0'
      c.font = 'bold 20px Arial'
      c.textAlign = 'center'
      c.rotate(-this.yaw)
      c.fillText('H', 0, 7)
      c.restore()
    }
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      const d = dist(e.pos, this.p)
      const k = min(7, 142 / max(0.01, d))
      c.beginPath()
      c.fillStyle =
        e.kind === 'boss' ? '#ff5a14' : e.kind === 'hr' ? '#ffae32' : e.slow ? '#a4efff' : e.kind === 'application' ? '#ff9bbb' : '#ff3929'
      c.arc((e.pos.x - this.p.x) * k, (e.pos.z - this.p.z) * k, e.kind === 'boss' ? 11 : 7, 0, 2 * PI)
      c.fill()
      if (e.kind === 'boss') {
        c.strokeStyle = '#fff'
        c.lineWidth = 2
        c.stroke()
      }
    }
    c.rotate(-this.yaw)
    circle(80, '#b4d7f235')
    c.fillStyle = '#a5eaff26'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(-128, -133)
    c.lineTo(128, -133)
    c.fill()
    c.fillStyle = '#71eeff'
    c.beginPath()
    c.moveTo(0, -16)
    c.lineTo(12, 13)
    c.lineTo(0, 8)
    c.lineTo(-12, 13)
    c.fill()
    c.restore()
  }
  boxHud() {
    const { phase, remaining, preview } = this.box
    const near = this.near?.id === 'box'
    const panel = $('mystery')
    panel.hidden = !near && phase === 'idle'
    set('use', near && phase === 'ready' ? 'Take' : 'Buy')
    if (panel.hidden) return
    if (panel.dataset.phase !== phase) panel.dataset.phase = phase
    const key = this.input.touch ? '' : '[ E ]  '
    let title = 'Supply Crate'
    let detail = key + 'Open  ·  ' + fa(boxCost) + ' pts'
    if (phase === 'rolling') {
      title = guns[preview].name
      detail = 'Processing requisition…'
    } else if (phase === 'ready') {
      title = guns[preview].name + '   ·   ' + fa(Math.ceil(remaining)) + 's'
      const full = Object.keys(this.inventory).length >= 2
      detail = near
        ? key + (full ? 'Replace ' + guns[this.gun].name : 'Claim weapon')
        : 'Return to the crate to claim'
    }
    set('boxName', title)
    set('boxAction', detail)
    const progress = phase === 'idle' ? min(1, this.points / boxCost) : min(1, remaining / claimTime)
    $('boxBar').style.transform = 'scaleX(' + progress + ')'
  }
  hud() {
    const inv = this.inventory[this.gun]
    const boss = this.boss?.hp > 0 ? this.boss : null
    $('enemyBar').hidden = !boss
    $('alert').hidden = !boss?.charge
    if (boss) {
      $('bossLife').style.transform = 'scaleX(' + clamp(boss.hp / boss.max) + ')'
      set('bossValue', fa(Math.ceil(boss.hp)))
      if (boss.charge) {
        const safe = dist(this.p, boss.pos) > slamRange
        set(
          'alert',
          safe ? 'SAFE — OUT OF RANGE' : this.input.touch ? 'EVADE THE PERFORMANCE REVIEW' : 'STEP OUT OF THE RED ZONE OR JUMP'
        )
        $('alert').classList.toggle('safe', safe)
      }
    }
    $('bearing').style.opacity = this.damage
    $('bearing').style.transform = 'rotate(' + (this.hitBearing + this.yaw) + 'rad)'
    $('objective').hidden = !this.exitOpen
    if (this.exitOpen) {
      const d = dist(this.p, { x: 0, z: -12 })
      const text =
        d <= 2.85
          ? 'Evacuating  ' + fa(Math.ceil((1 - this.rescue) * 12)) + 's'
          : 'Career Escape  ·  ' + fa(Math.round(d)) + 'm'
      set('mission', this.escaped ? 'OFFER RECEIVED' : text)
      $('missionBar').style.transform = 'scaleX(' + this.rescue + ')'
      $('direction').style.transform = 'rotate(' + (Math.atan2(-this.p.x, this.p.z + 12) + this.yaw) + 'rad)'
      $('direction').hidden = d <= 2.85
    }
    const active = [...this.perks].filter(key => key !== 'revive' || !this.usedRevive)
    if ($('traits').dataset.ids !== active.join()) {
      $('traits').dataset.ids = active.join()
      $('traits').innerHTML = active
        .map(key => '<svg style="color:' + perks[key][3] + '"><use href="#' + perks[key][2] + '"/></svg>')
        .join('')
    }
    set('points', this.points.toLocaleString('en-US'))
    set('kills', this.kills)
    const comboEl = $('comboBadge')
    if (comboEl) {
      comboEl.hidden = this.combo < 2
      if (this.combo >= 2) {
        comboEl.textContent = this.combo + '× COMBO'
        comboEl.dataset.hot = this.combo >= 8 ? 'high' : this.combo >= 5 ? 'mid' : 'low'
      }
    }
    set('grenades', this.grenades)
    $('throw').hidden = $('grenades').hidden = !this.grenades
    $('fragIcon').toggleAttribute('hidden', !this.grenades)
    $('change').hidden = Object.keys(this.inventory).length < 2
    set('hp', Math.ceil(this.health))
    set('wave', mark2(this.wave))
    set('ammo', mark2(inv.rounds))
    set('reserve', this.world.range ? '∞' : inv.stock)
    set('name', guns[this.gun].name + (this.power ? '  +' + this.power : ''))
    const pills = $('slotPills')
    if (pills) {
      const ids = Object.keys(this.inventory)
      const sig = ids.join(',') + ':' + this.gun
      if (pills.dataset.sig !== sig) {
        pills.dataset.sig = sig
        pills.innerHTML = ids
          .map((id, idx) => '<span class="' + (id === this.gun ? 'active' : '') + '">' + (idx + 1) + ' ' + guns[id].name.split(' ')[0] + '</span>')
          .join('')
      }
    }
    set(
      'left',
      this.intermission
        ? 'Next round in ' + Math.ceil(this.intermission).toLocaleString('en-US') + 's'
        : this.count.toLocaleString('en-US') + (this.count === 1 ? ' threat remaining' : ' threats remaining')
    )
    $('health').style.color = this.health <= 32 ? '#ff4a38' : 'white'
    $('health').lastElementChild.firstElementChild.style.width = (100 * this.health) / this.maxHealth + '%'
    $('ammo').style.color = inv.rounds <= 0.25 * guns[this.gun].mag ? '#ff5233' : 'white'
    $('damage').style.opacity = clamp(
      this.damage + (this.health <= 30 ? 0.32 + 0.09 * sin(this.time * 5) : 0)
    )
    const sniperScopeOn =
      this.gun === 'ruler' &&
      this.ads > 0.62 &&
      !this.reload &&
      !this.melee &&
      !this.swapping &&
      !this.inspect
    $('rulerScope').hidden = !sniperScopeOn
    this.arms.rig.visible = !sniperScopeOn
    $('cross').style.opacity =
      this.reload || this.melee || this.swapping || this.inspect || this.ads > 0.59 ? 0 : 1 - this.ads
    const focalLength = innerHeight / (2 * Math.tan((this.camera.fov * PI) / 360))
    const gap = max(4, focalLength * this.spread(guns[this.gun]))
    $('cross').style.setProperty('--gap', gap + 'px')
    $('reloadRing').hidden = !this.reload
    if (this.reload) $('reloadRing').style.setProperty('--progress', this.reload + 'turn')
    $('marker').style.opacity = clamp(this.markerTimer * 11)
    if (this.markerTimer) {
      const age = this.time - this.markerTime
      $('marker').style.setProperty('--gap', 0.46 + 0.49 * Math.exp(-age * 34) + 'em')
    }
    $('round').style.opacity = clamp(this.roundTimer * 2.7)
    $('bonus').style.opacity = clamp(this.scoreTimer * 2.5)
    $('bonus').style.top = 43 + this.scoreTimer * 4 + '%'
    let hint = ''
    this.boxHud()
    if (this.near && this.near.id !== 'box') {
      const [label, cost] = this.offer(this.near.id)
      hint =
        label +
        (cost
          ? '  ·  ' + cost.toLocaleString('en-US') + ' pts  ' + (this.input.touch ? '' : '  [ E ]')
          : '')
      $('hint').style.borderColor = this.near.color
    }
    set('hint', hint)
    $('use').hidden = !this.near || (this.near.id === 'box' && this.box.phase === 'rolling')
    if (this.tipTimer <= 0)
      set(
        'action',
        this.reload
          ? 'Reloading…'
          : this.instant
            ? 'INSTANT REJECTION  ' + Math.ceil(this.instant).toLocaleString('en-US') + 's'
            : !inv.rounds && !inv.stock
              ? 'No ammo — switch weapon'
              : ''
      )
    if (this.world.range) {
      const accuracy = Math.round((100 * this.rangeHits) / max(1, this.rangeShots))
      set(
        'resultsRange',
        fa(this.rangeHits) + ' / ' + fa(this.rangeShots) + ' hits  ·  ' + fa(accuracy) + '%'
      )
    } else this.drawMap()
  }
  render(dt) {
    const i = this.input
    this.arms.setFinish(this.opts.finish)
    this.arms.update(dt, {
      weapon: this.gun,
      scoped: this.scoped,
      inspect: this.inspect,
      harbor: this.arena === 'harbor',
      shake: this.opts.shake,
      ads: this.ads,
      walk: this.walk,
      phase: this.phase,
      sprint: this.sprint,
      kick: this.kick,
      reload: this.reload,
      melee: this.melee,
      swap: max(sin(PI * this.swapping), 0.5 * sin(PI * min(1, this.throwTime / 0.31))),
      ammo: this.inventory[this.gun].rounds,
      time: this.time,
      dx: i.dx,
      dy: i.dy,
    })
    i.dx = i.dy = 0
    if (this.burst.intensity) {
      // Project the viewmodel muzzle position into world-space camera coordinates.
      const muzzle = this.arms.muzzleNdc()
      muzzle.z = 0
      this.burst.position
        .copy(muzzle.unproject(this.camera))
        .sub(this.camera.position)
        .setLength(0.9)
        .add(this.camera.position)
      if (this.tracer) {
        this.impacts.trace(this.burst.position, this.tracer, this.gun)
        this.tracer = null
      }
    }
    const scope = this.scoped ? T.MathUtils.smoothstep(this.ads, 0.88, 0.98) : 0
    this.optics.render(this.renderer, this.scene, this.camera, this.world, scope)
    this.arms.render(this.renderer)
  }
  tick(dt) {
    if (this.escaped) {
      this.depart(dt)
      return
    }
    this.time += dt
    for (const key of [
      'instant',
      'invincible',
      'tipTimer',
      'scoreTimer',
      'markerTimer',
      'roundTimer',
      'healDelay',
    ])
      this[key] = max(0, (this[key] || 0) - dt)
    this.damage = max(0, this.damage - dt * 1.41)
    if (!this.healDelay) this.health = min(this.maxHealth, this.health + dt * 13)
    if (this.comboTimer > 0) {
      this.comboTimer = max(0, this.comboTimer - dt)
      if (this.comboTimer === 0) this.combo = 0
    }
    if (this.tauntCooldown > 0) this.tauntCooldown = max(0, this.tauntCooldown - dt)
    if (this.health < this.maxHealth * 0.35 && !this.lowHpWarned && !this.world.range) {
      this.lowHpWarned = true
      this.fireTaunt('lowhp')
    } else if (this.health > this.maxHealth * 0.7) {
      this.lowHpWarned = false
    }
    this.move(dt)
    if (this.world.range) this.world.range.update(dt)
    else this.animateHorde(dt)
    this.weapons(dt)
    this.impacts.step(dt)
    this.ordnance(dt)
    this.supplies(dt)
    this.particlesStep(dt)
    this.stepPaperBurst(dt)
    this.stepDocProjectiles(dt)
    this.fx.step(dt, this.time, this.boss)
    this.rescueStep(dt)
    this.world.update(dt, this.time, this.camera, this.audio, this.opts.quality)
    this.hud()
    this.render(dt)
    if (this.ending) this.end(this)
  }
  spawnPaperBurst(pos, scale = 1) {
    // Wide explosive shower of fluttering torn paper sheets & red stamp scraps!
    const count = min(22, Math.round(14 * scale))
    for (let i = 0; i < count; i++) {
      if (this.paperScraps.length > 140) {
        const old = this.paperScraps.shift()
        this.scene.remove(old.mesh)
      }
      const mat = this.paperScrapMats[i % 5 === 0 ? 2 : i % 2]
      const mesh = new T.Mesh(this.paperScrapGeo, mat)
      mesh.position.copy(pos)
      const s = (0.55 + random() * 0.95) * min(1.8, scale * 0.85)
      mesh.scale.set(s, s * (0.55 + random() * 0.65), 1)
      mesh.rotation.set(random() * PI, random() * PI, random() * PI)
      this.scene.add(mesh)
      const angle = random() * PI * 2
      const speed = 3.2 + random() * 5.8
      this.paperScraps.push({
        mesh,
        vx: cos(angle) * speed,
        vy: 1.8 + random() * 4.4,
        vz: sin(angle) * speed,
        rx: (random() - 0.5) * 14,
        ry: (random() - 0.5) * 14,
        rz: (random() - 0.5) * 12,
        life: 1.35 + random() * 0.9,
      })
    }
  }
  stepPaperBurst(dt) {
    if (!this.paperScraps?.length) return
    this.paperScraps = this.paperScraps.filter(s => {
      s.life -= dt
      if (s.life <= 0) {
        this.scene.remove(s.mesh)
        return false
      }
      // Air drag & fluttering paper drift
      s.vx *= 1 - min(0.9, dt * 2.2)
      s.vz *= 1 - min(0.9, dt * 2.2)
      s.vy = max(-2.2, s.vy - dt * 5.2)
      const m = s.mesh
      m.position.x += s.vx * dt
      m.position.y = max(0.03, m.position.y + s.vy * dt)
      m.position.z += s.vz * dt
      if (m.position.y > 0.04) {
        m.rotation.x += s.rx * dt
        m.rotation.y += s.ry * dt
        m.rotation.z += s.rz * dt
      }
      return true
    })
  }
  applyModifier(mod) {
    if (mod === 'supply_drop') this.grenades = min(4, this.grenades + 1)
    else if (mod === 'bonus_payout') {
      this.points += 200
      this.restock()
    } else if (mod === 'coffee_break') {
      this.health = min(this.maxHealth, this.health + 25)
    } else {
      this.waveMod = mod
    }
  }
  fireTaunt(event) {
    if (!this.opts.ai || this.world?.range || !this.hooks?.onTaunt) return
    const important = event === 'boss' || event === 'boss_dead' || event === 'boss_rage'
    if (!important && this.tauntCooldown > 0) return
    this.tauntCooldown = 6.5
    this.hooks.onTaunt(event, {
      wave: this.wave,
      weapon: guns[this.gun]?.name || 'PEN PIERCER',
      kills: this.kills,
      heads: this.heads,
      health: this.health,
      maxHealth: this.maxHealth,
    })
  }
  depart(dt) {
    if (!this.exitTime) {
      this.audio.play('victory')
      this.fx.reset()
      this.impacts.reset()
      $('hud').hidden = true
    }
    this.exitTime += dt
    this.audio.rotor(max(0, 0.68 - this.exitTime * 0.14))
    const sceneTime = this.time + this.exitTime
    this.extraction.update(dt, 1, sceneTime, true, true)
    this.camera.position.set(-1.3, 1.67 + this.exitTime * 0.86, 3.8 + this.exitTime * 1.95)
    this.camera.lookAt(this.extraction.craft.airframe.position)
    this.world.update(dt, sceneTime, this.camera, this.audio, this.opts.quality)
    this.camera.updateMatrixWorld()
    this.optics.render(this.renderer, this.scene, this.camera, this.world, 0)
    if (this.exitTime > 4.8) this.end(this)
  }
}
