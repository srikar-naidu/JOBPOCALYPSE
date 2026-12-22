import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import drifter from '../assets/drifter.glb'
import foreman from '../assets/foreman.glb'
import specter from '../assets/specter.glb'
import { mountWarden } from './juggernaut.js'

const { sin, cos, atan2, acos, hypot, PI, max, min } = Math
const tau = PI * 2
const saturate = x => Math.min(1, Math.max(0, x))
const smooth = (a, b, t) => {
  const x = saturate((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
const mix = (a, b, w) => a + (b - a) * w
const templates = []
let loading, grit

// ─── Shared noise texture ─────────────────────────────────────────────────────
function noiseTexture() {
  const n = new Uint8Array(256 * 256)
  let s = 1941
  for (let i = 0; i < n.length; i++) {
    s = (Math.imul(1664525, s) + 1013904223) | 0
    n[i] = s >>> 24
  }
  const tex = new THREE.DataTexture(n, 256, 256, THREE.RedFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// ─── Corporate suit shader ────────────────────────────────────────────────────
// Works the same way as the original weather() shader — it injects GLSL that
// runs AFTER #include <map_fragment> so diffuseColor already contains the
// baked GLB texture.  We then tint it with corporate suit colours in bind-pose
// space, keeping the original normal/specular detail intact.
//
// suitRGB  : vec3 for suit body colour (0–1 each channel)
// shirtRGB : vec3 for shirt colour
// tieRGB   : vec3 for tie/badge accent colour
// badgeGlow: true → adds blue ID-badge emissive on the left chest
function corporateSuit(material, seed, suitRGB, shirtRGB, tieRGB, impact, badgeGlow = false) {
  material.onBeforeCompile = shader => {
    shader.uniforms.grit      = { value: grit }
    shader.uniforms.offset    = { value: seed }
    shader.uniforms.suitRGB   = { value: new THREE.Color(...suitRGB) }
    shader.uniforms.shirtRGB  = { value: new THREE.Color(...shirtRGB) }
    shader.uniforms.tieRGB    = { value: new THREE.Color(...tieRGB) }
    shader.uniforms.impact    = { value: impact }

    // Pass bind-pose position to the fragment shader.
    shader.vertexShader =
      'varying vec3 vBind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vBind = position;'
      )

    // Declare uniforms + varying at the top of the fragment shader.
    shader.fragmentShader =
      `varying vec3 vBind;
uniform sampler2D grit;
uniform float offset;
uniform vec3 suitRGB;
uniform vec3 shirtRGB;
uniform vec3 tieRGB;
uniform vec3 impact;
` +
      shader.fragmentShader

        // ── Colour tint: runs after the baked texture is in diffuseColor ───────
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{
  // ── Bind-pose derived UV for procedural noise ───────────────────────────
  vec2 cut  = vBind.xy + vec2(0.61, -0.75) * vBind.z + vec2(offset);
  vec2 run  = cut * vec2(.37, .105);
  float coarse  = texture2D(grit, cut * .069).r;
  float patina  = texture2D(grit, cut * .325).r;
  float scratch = texture2D(grit, cut * 1.53).r;
  float grime   = coarse * .34 + patina * .30 + scratch * .36;
  float drip    = texture2D(grit, run).r;

  // ── Vertical regions in bind-pose space ────────────────────────────────
  float h      = vBind.y;
  // Shirt visible on upper torso (above waistband, below collar).
  float shirt  = smoothstep(1.18, 1.32, h) * (1.0 - smoothstep(1.46, 1.54, h));
  // Collar/neck transition.
  float collar = smoothstep(1.46, 1.56, h);
  // Face skin above collar.
  float face   = smoothstep(1.56, 1.65, h);
  // Hands: mirrored X positions of wrist/hand region.
  float handL  = smoothstep(.24, .34, abs(vBind.x + .30));
  float handR  = smoothstep(.24, .34, abs(vBind.x - .30));
  float hands  = max(handL, handR);

  // ── Tie: narrow vertical stripe down the shirt centre ──────────────────
  float tx  = abs(vBind.x);
  float tie = (1.0 - smoothstep(.018, .048, tx)) * shirt * (1.0 - collar);

  // ── Blood-stain / grime accumulation ───────────────────────────────────
  float stain = grime + drip * .27 + .10 * smoothstep(1.13, 1.36, h);
  float blood = smoothstep(.82, .97, stain);   // reddish blood patches

  // ── Base colour selection ───────────────────────────────────────────────
  // Start from the baked texture's luminance so we keep surface detail.
  float lum = dot(diffuseColor.rgb, vec3(.23, .63, .14));

  // Suit fabric: tint the baked base toward the suit colour.
  vec3 c = mix(diffuseColor.rgb, suitRGB * (.55 + lum * .9), .92);

  // Shirt area override.
  c = mix(c, shirtRGB * (.88 + coarse * .18), shirt * (1.0 - tie));

  // Tie stripe.
  c = mix(c, tieRGB, tie * .88);

  // Face/hands: skin tone, grimed up slightly.
  vec3 skin = vec3(.80, .61, .50) * (.78 + patina * .28);
  // Zombie pallor — desaturate skin toward ash, add slight green-grey tint.
  vec3 deadSkin = mix(skin, vec3(.68, .70, .62), .55);
  c = mix(c, deadSkin, (face + hands) * .82);

  // Blood patches on clothing.
  vec3 rust = vec3(.14, .010, .004) * (.2 + lum * 2.4);
  c = mix(c, rust, blood * .88 * (1.0 - face) * (1.0 - hands));

  // General grime darkening.
  c *= clamp(.32 + grime * 1.05, .32, 1.0);

  diffuseColor.rgb = c;
}`
        )

        // ── Emissive: hit flash + optional ID-badge glow ──────────────────────
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  float h2 = vBind.y;
  // Hit flash.
  float contact = 1.0 - smoothstep(.0, impact.z, abs(h2 - impact.y));
  totalEmissiveRadiance += vec3(.34, .089, .034) * contact * impact.x;
  // Faint zombie-eye glow on face.
  float face2 = smoothstep(1.56, 1.63, h2);
  totalEmissiveRadiance += vec3(.06, .03, .01) * face2;
${badgeGlow ? `
  // ID badge: left chest rectangle glows blue-white.
  float bx = smoothstep(.06, .11, abs(vBind.x - .12));
  float by = smoothstep(1.28, 1.31, h2) * (1.0 - smoothstep(1.37, 1.41, h2));
  float badge = (1.0 - bx) * by;
  totalEmissiveRadiance += vec3(.28, .44, 1.0) * badge * .75;
` : ''}
}`
        )
  }
}

// ─── Leg IK ───────────────────────────────────────────────────────────────────
function makeLeg(thigh, shin, foot, side) {
  const a = shin.position, b = foot.position
  const A = hypot(a.y, a.z), B = hypot(b.y, b.z), length = A + B
  const upper = atan2(a.z, -a.y), lower = atan2(b.z, -b.y)
  return function pose(phase, hipHeight, speed, stride, roll, fall, pitch, forwardFall) {
    const t = (((phase / tau + (side === 1 ? 0.5 : 0)) % 1) + 1) % 1
    const support = 0.57 - speed * 0.18
    const lift = saturate((t - support) / (1 - support))
    const forward = t < support ? 1 - (2 * t) / support : 2 * smooth(0, 1, lift) - 1
    const swing = sin(lift * PI)
    const up = swing * (0.074 + 0.128 * speed) * (side > 0 ? 0.9 : 1)
    const drop = hipHeight + roll * side * 0.108 - 0.078 - up * (1 - fall)
    const extension = (length - 0.014 + 0.008 * side) * (forwardFall ? -1 : 1)
    const dz = mix(forward * stride - 0.017, extension, fall * fall)
    const D = min(length - 0.002, hypot(drop, dz))
    const base = atan2(dz, drop)
    const bend = acos(Math.min(1, (A * A + D * D - B * B) / (2 * A * D)))
    const knee = PI - acos(Math.min(1, Math.max(-1, (A * A + B * B - D * D) / (2 * A * B))))
    const flex = upper - base - bend
    const hinge = knee + lower - upper
    thigh.rotation.x = flex - pitch
    thigh.rotation.z = side * (fall * 0.22 - 0.05) - roll
    shin.rotation.x = hinge
    foot.rotation.x = mix(-flex - hinge + 0.5 * swing, -lower + (forwardFall ? -0.46 : 0.1), fall)
  }
}

// ─── Glowing zombie eyes ──────────────────────────────────────────────────────
const eyePlane = new THREE.PlaneGeometry(0.245, 0.144)
function shine(sockets) {
  const gap = sockets.position.x
  const material = new THREE.ShaderMaterial({
    uniforms: { gap: { value: gap }, brightness: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 d; varying float fade;
      void main(){
        d=position.xy;
        vec4 p=modelViewMatrix*vec4(position,1.);
        float facing=dot(normalize(normalMatrix*normal),normalize(-p.xyz));
        fade=(1.-smoothstep(15.,47.,-p.z))*smoothstep(.15,.55,facing);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 d; varying float fade;
      uniform float gap; uniform float brightness;
      void main(){
        vec2 uv=vec2(abs(d.x)-gap, d.y*1.24);
        float r=length(uv);
        float blur=min(.015,fwidth(r)*.75);
        float core=1.-smoothstep(.007-blur,.015+blur,r);
        float halo=exp(-r*r*960.);
        gl_FragColor=vec4(vec3(1.,.22,.025)*halo*.75+vec3(1.,.69,.2)*core,fade*brightness);
      }`,
  })
  const eyes = new THREE.Mesh(eyePlane, material)
  eyes.position.set(-gap, 0, 0.006)
  sockets.add(eyes)
  return material.uniforms.brightness
}

// ─── Procedural Job Application (flying paper document) ───────────────────────
let paperTex = null
const paperLabels = ['APPLICATION', 'RESUME', 'REJECTED', 'POSITION APPLIED', 'DENIED', 'OVERQUALIFIED']
function getDocumentTexture(index) {
  if (!paperTex) {
    paperTex = paperLabels.map((label, i) => {
      const canvas = document.createElement('canvas')
      canvas.width = 256; canvas.height = 320
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#f5f0e8'; ctx.fillRect(0, 0, 256, 320)
      ctx.fillStyle = '#b8121a'; ctx.fillRect(0, 0, 256, 44)
      ctx.fillStyle = '#fff'; ctx.font = 'bold 19px Arial'; ctx.textAlign = 'center'
      ctx.fillText(label, 128, 28)
      ctx.strokeStyle = '#c0b8a8'; ctx.lineWidth = 1
      for (let y = 60; y < 300; y += 18) {
        ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(240, y); ctx.stroke()
      }
      ctx.fillStyle = '#7a6a5a'; ctx.font = '10px Arial'
      ;['Name: ___________________', 'Position: ________________', 'Exp: _____________________',
        'Education: _______________', 'Status: ' + (i % 2 === 0 ? 'PENDING' : 'REJECTED')]
        .forEach((line, li) => ctx.fillText(line, 128, 76 + li * 22))
      if (i % 3 !== 1) {
        ctx.save(); ctx.translate(128, 220); ctx.rotate(-0.3)
        ctx.strokeStyle = '#d41820'; ctx.lineWidth = 3; ctx.font = 'bold 32px Arial'
        ctx.strokeText('REJECTED', 0, 0)
        ctx.fillStyle = 'rgba(212,24,32,0.15)'; ctx.fillText('REJECTED', 0, 0)
        ctx.restore()
      }
      const tex = new THREE.CanvasTexture(canvas); tex.needsUpdate = true; return tex
    })
  }
  return paperTex[index % paperTex.length]
}

let sharedAppMats = null
let sharedAppEdgeGeo = null
let sharedAppEdgeMat = null
function createApplication(index) {
  const root = new THREE.Group()
  const seed = (index * 1.713) % tau
  if (!sharedAppMats) {
    sharedAppMats = [0, 1, 2].map(i => new THREE.MeshStandardMaterial({
      map: getDocumentTexture(i), side: THREE.DoubleSide,
      roughness: 0.88, metalness: 0,
      emissive: new THREE.Color(0x200000), emissiveIntensity: 0.12,
    }))
    sharedAppEdgeGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.56, 0.72))
    sharedAppEdgeMat = new THREE.LineBasicMaterial({ color: 0xcc1414 })
  }
  const geo = new THREE.PlaneGeometry(0.56, 0.72, 2, 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, Math.sin(pos.getX(i) * 3.1 + seed) * 0.045 + Math.sin(pos.getY(i) * 2.4 + seed * 0.7) * 0.03)
  }
  pos.needsUpdate = true; geo.computeVertexNormals()
  const sheet = new THREE.Mesh(geo, sharedAppMats[index % sharedAppMats.length])
  sheet.castShadow = false
  const edges = new THREE.LineSegments(sharedAppEdgeGeo, sharedAppEdgeMat)
  edges.position.z = 0.001
  root.add(sheet, edges)
  root.rotation.x = PI * 0.18
  root.rotation.z = (index % 2 === 0 ? 1 : -1) * 0.26
  const head = new THREE.Object3D(); head.position.set(0, 0.36, 0); root.add(head)
  let time = seed, shot = null

  function react(headshot, direction) {
    shot = { headshot, age: 0, lethal: false, dir: direction.clone() }
  }
  function update(dt, phase, attack = 0, hit = 0, dead = 0, _charge = 0) {
    if (dt === 0 && !hit && !dead && !attack) { time = seed; shot = null; return }
    time += dt
    if (shot) {
      if (shot.age === 0) shot.lethal = dead > 0
      shot.age += dt
      if (!shot.lethal && (dead || shot.age > 0.32)) shot = null
    }
    const fall = smooth(0.04, 0.9, dead), limp = 1 - fall
    const flutter = sin(time * 7.4 + seed) * 0.18 * limp
    root.rotation.x = PI * 0.18 + flutter - fall * PI * 0.5
    root.rotation.z = ((index % 2 === 0 ? 1 : -1) * 0.26 + sin(time * 6.1 + seed) * 0.12) * limp
    if (hit > 0) root.rotation.y += hit * 0.3
    if (attack > 0) {
      const lunge = smooth(0.18, 0.56, attack) * (1 - smooth(0.6, 1, attack))
      root.rotation.x = PI * 0.18 + lunge * 0.6
    }
    if (dead > 0 && shot?.lethal) root.rotation.y += dt * (5 - dead * 4)
    mat.emissiveIntensity = 0.12 + hit * 0.5
  }
  update(0, 0)
  return { root, head, update, react }
}

// ─── GLB asset loading ────────────────────────────────────────────────────────
export function prepareUndead() {
  if (loading) return loading
  grit = noiseTexture()
  const loader = new GLTFLoader()
  loading = Promise.all(
    [drifter, foreman, specter].map(async (url, i) => {
      const { scene } = await loader.loadAsync(url)
      const mesh = scene.getObjectByName('Body')
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.82, 0), 1.58)
      mesh.material.roughness = 0.83
      mesh.material.normalMap.generateMipmaps = false
      mesh.material.normalMap.minFilter = THREE.LinearFilter
      templates[i] = scene
    })
  )
  return loading
}

// ─── Corporate colour palettes ────────────────────────────────────────────────
// Five vivid variations so employees are clearly distinguishable on screen.
// Each entry: [ suitRGB, shirtRGB, tieRGB ]   (values 0–1)
// Suit values boosted so the tint pushes through the baked GLB texture clearly.
const PALETTES = [
  [[0.08, 0.22, 0.46], [0.95, 0.95, 0.92], [0.75, 0.10, 0.08]], // bright navy, white shirt, red tie
  [[0.55, 0.14, 0.12], [0.94, 0.94, 0.92], [0.08, 0.14, 0.38]], // deep crimson suit, navy tie
  [[0.08, 0.38, 0.18], [0.92, 0.94, 0.88], [0.70, 0.55, 0.04]], // forest green, gold tie
  [[0.44, 0.32, 0.06], [0.93, 0.92, 0.88], [0.08, 0.20, 0.44]], // mustard/ochre, navy tie
  [[0.18, 0.08, 0.42], [0.94, 0.94, 0.90], [0.72, 0.08, 0.08]], // deep purple, red tie
]
// HR manager: dark charcoal with glowing ID badge — authority figure
const HR_PALETTE  = [[0.10, 0.10, 0.11], [0.92, 0.92, 0.90], [0.68, 0.04, 0.04]]
// Boss base under the Warden armour — near-black power suit
const BOSS_PALETTE = [[0.07, 0.07, 0.08], [0.88, 0.88, 0.85], [0.72, 0.56, 0.04]]

// ─── Shared humanoid animation logic ─────────────────────────────────────────
function buildHumanoidAnim({ root, get, hip, spine, neck, jaw, eyes, mat, seed, mirror,
                              aggression, impact, boss, hr, worker, girl, brute,
                              hipY, hipZ, arms, suitFn }) {
  let time = seed, recovery = 0, shot = null

  function react(headshot, direction) {
    const yaw = root.rotation.y
    const x = direction.x * cos(yaw) - direction.z * sin(yaw)
    const z = direction.x * sin(yaw) + direction.z * cos(yaw)
    const length = hypot(x, z)
    shot = {
      headshot,
      x: length > 0.05 ? x / length : 0,
      z: length > 0.05 ? z / length : -1,
      y: direction.y, age: 0, lethal: false,
    }
    impact.y = headshot ? 1.64 : 1.18
    impact.z = headshot ? 0.22 : 0.45
  }

  function update(dt, phase, attack = 0, hit = 0, dead = 0, charge = 0) {
    if (dt === 0 && !hit && !dead && !charge && !attack) { time = seed; recovery = 0; shot = null }
    time += dt
    if (shot) {
      if (shot.age === 0) shot.lethal = dead > 0
      shot.age += dt
      if (!shot.lethal && (dead || shot.age > 0.32)) shot = null
    }
    const lethal = shot?.lethal
    const forwardFall = lethal && shot.z > 0
    const fall = lethal ? smooth(shot.headshot ? 0.025 : 0.085, 0.74, dead) : smooth(0.04, 0.9, dead)
    const limp = 1 - fall
    const pitch = (forwardFall ? 1 : -1) * PI * 0.5 * fall
    const rebound = lethal ? sin(PI * smooth(0.74, 0.97, dead)) : 0
    const flash = shot ? 1 - smooth(0.018, 0.118, shot.age) : 0
    impact.x = flash

    // Boss slam charge animation.
    let smash = 0, raise = 0, brace = 0
    if (boss) {
      recovery = charge >= 1 ? 1 : charge > 0 || dead > 0 || dt === 0 ? 0 : max(0, recovery - dt * 2.7)
      suitFn(time, charge, shot ? flash : hit, dead)
      smash = max(smooth(0.78, 1, charge), smooth(0, 1, recovery)) * limp
      raise = smooth(0, 0.61, charge) * (1 - smash) * limp
      brace = max(raise, smash)
    }

    if (shot) hit = 0
    const buckle = sin(fall * PI)
    const attackPower = smooth(0.18, 0.56, attack) * (1 - smooth(0.6, 1, attack)) * limp
    const wind       = smooth(0, 0.21, attack) * (1 - smooth(0.2, 0.48, attack)) * limp
    const sway = sin(phase), bounce = cos(phase * 2)
    const spineBase = boss ? 0.216 : hr ? 0.08 : worker ? 0.074 : girl ? 0.146 : 0.216
    const stride    = (boss ? 0.295 : hr ? 0.265 : worker ? 0.205 : 0.295) * (1 - attackPower * 0.6)
    const weave = sin(time * 2.17)
    const lean  = mirror * (0.052 + 0.05 * sin(seed))
    const roll  = (0.046 * sway + 0.02 * weave) * limp
    const pelvis = hipY - (hr ? 0.015 : 0.03) - 0.021 * bounce - 0.065 * attackPower - 0.021 * hit

    hip.position.set(
      (0.039 * sway + 0.009 * weave) * limp + mirror * 0.06 * fall,
      mix(pelvis, forwardFall ? 0.165 : 0.132, fall) - 0.04 * buckle - 0.37 * smash + 0.02 * raise,
      hipZ + attackPower * 0.084 - 0.32 * fall
    )
    hip.rotation.set(pitch, 0.094 * sway * limp, roll, 'XYZ')
    if (lethal) {
      const dir = forwardFall ? 1 : -1
      const turn = atan2(shot.x * dir, shot.z * dir)
      hip.rotation.set(pitch, hip.rotation.y + turn * fall, roll, 'YXZ')
      hip.position.x += shot.x * 0.32 * fall
      hip.position.z += (1 + shot.z) * 0.32 * fall
      hip.position.y += rebound * 0.032
    }

    spine.rotation.set(
      mix(spineBase + 0.04 * bounce + 0.036 * weave + attackPower * 0.245 - wind * 0.16 - hit * 0.31,
          worker ? -0.16 : -0.055, fall),
      (-0.19 * sway + mirror * (wind * 0.27 - attackPower * 0.33)) * limp,
      (lean - 0.098 * sway + 0.038 * sin(time * 3.1) + mirror * 0.2 * hit) * limp + 0.08 * fall * mirror
    )
    spine.rotation.x += smash * 1.04 - raise * 0.23

    const twitch = Math.pow(max(0, sin(time * 2.11)), 14) * sin(time * 32)
    neck.rotation.set(
      mix(-spine.rotation.x * 0.74 + 0.043 * weave + 0.06 * twitch - 0.24 * hit,
          worker ? -0.22 : 0.06, fall),
      (0.11 * sin(phase + 0.54) + 0.08 * twitch + mirror * 0.28 * hit) * limp,
      0.1 * mirror + (0.145 * sin(time * 1.8) + 0.065 * sway + 0.14 * twitch) * limp
    )
    // Zombies have an open jaw — keep the original gape behaviour.
    jaw.rotation.x = (0.124 + 0.068 * weave + 0.19 * attackPower + 0.055 * twitch) * limp

    if (boss) {
      eyes.value = (1 + 0.09 * twitch + 0.22 * attackPower + charge * 0.6) * (1 - smooth(0.02, 0.53, dead))
    }
    mat.emissive.setRGB(0.22 * hit, 0.017 * hit, 0.003 * hit)

    let recoil = 0
    if (shot) {
      const t = shot.age
      const weight = (boss ? 0.38 : brute ? 0.72 : 1) * limp * (1 - brace) * (1 - attackPower * 0.6)
      const kick   = 1.83 * weight * sin(31 * t) * Math.exp(-14 * t)
      const lag    = max(0, t - 0.027)
      const follow = 1.9  * weight * sin(24 * lag) * Math.exp(-12 * lag)
      recoil = shot.headshot ? follow * 0.55 : kick
      const snap = shot.headshot ? kick * 0.51 : follow * 0.16 - kick * 0.1
      hip.position.y    += (shot.y * 0.04 - 0.03) * recoil
      spine.rotation.x  += shot.z * 0.25 * recoil
      spine.rotation.z  -= shot.x * 0.27 * recoil
      spine.rotation.y  += (mirror * 0.08 + shot.x * 0.16) * recoil
      neck.rotation.x   += (shot.z - shot.y * 0.36) * snap
      neck.rotation.z   -= (shot.x + mirror * 0.12) * snap
      neck.rotation.y   += (shot.x + mirror * 0.28) * snap * 0.55
      if (shot.headshot && boss) eyes.value *= 1 + flash * 0.58
      if (lethal) {
        neck.rotation.y    += mirror * (forwardFall ? 0.84 : 0.35) * fall
        neck.rotation.x    += (forwardFall ? -1 : 1) * rebound * 0.14
        spine.rotation.z   += mirror * 0.13 * buckle
      }
    }

    for (const { side, arm, fore, hand, step } of arms) {
      step(phase, hip.position.y, boss ? 0 : (worker ? 0 : girl ? 0 : 0), stride, roll, fall, pitch, forwardFall)
      const reach  = side === mirror
      const wave   = sin(phase + side * 0.37) * side
      const lift   = reach ? 1 : 0.41
      const raised = (boss ? 0 : reach ? 0.76 : 0.36) * aggression
      const windup = girl ? 0.69 : worker ? 1.08 : hr ? 1.14 : 0.81
      const swipe  = (attackPower * 0.57 + wind * windup) * lift
      const shoulder = worker ? -0.31 : girl ? -0.17 : -0.62
      const slant    = worker ? -0.39 : girl ? -0.21 : -0.23

      arm.rotation.set(
        mix(max(-2.01, shoulder - raised + 0.27 * wave * (0.76) - swipe + 0.32 * hit),
            worker ? 0.02 : girl ? 0.024 : 0.065, fall),
        side * mix(0.15 * wind - 0.25 * attackPower - 0.13 - 0.08 * weave, 0.06, fall),
        side * mix(slant + 0.1 * wave + 0.4 * wind + 0.12 * hit, girl ? -0.3 : 0.1 + 0.12 * side, fall), 'YXZ'
      )
      fore.rotation.set(
        mix((worker ? 0.11 : girl ? 0.24 : -0.2) - 0.13 * wave + attackPower * 0.14 - wind * 0.55,
            worker ? 0.82 : girl ? 1.64 : 0.12, fall),
        -side * (0.06 + 0.235 * attackPower) * limp,
        side * 0.054 * weave * limp
      )
      hand.rotation.set(
        0.19 + 0.13 * wave * limp + 0.33 * attackPower,
        -side * 0.11,
        side * (0.1 + 0.08 * sin(time * 4.32) * limp)
      )
      if (shot) {
        arm.rotation.x -= shot.z * recoil * 0.17
        arm.rotation.z += (side * 0.12 - shot.x * 0.19) * recoil
        fore.rotation.x -= 0.17 * recoil
        if (lethal) {
          const spread = side === mirror ? 0.45 : 0.18
          arm.rotation.z += side * (spread * fall + 0.13 * buckle)
          arm.rotation.x += (forwardFall ? 0.17 : -0.07) * fall
          hand.rotation.x += rebound * 0.32
        }
      }
      if (boss) {
        arm.rotation.x = mix(arm.rotation.x, -2.36, raise)
        arm.rotation.x = mix(arm.rotation.x, -1.16, smash)
        arm.rotation.y = mix(arm.rotation.y, -side * 0.08, brace)
        arm.rotation.z = mix(arm.rotation.z, -side * 0.15, brace)
        fore.rotation.x = mix(fore.rotation.x, -0.34, raise)
        fore.rotation.x = mix(fore.rotation.x, 0.82, smash)
      }
    }
  }

  update(0, 0)
  return { update, react }
}

// ─── Main factory ─────────────────────────────────────────────────────────────
export function createUndead(kind = 'employee', index = 0) {
  const boss = kind === 'boss'
  const hr   = kind === 'hr'

  // Job applications are flying paper documents — no GLB.
  if (kind === 'application') return createApplication(index)

  // Boss and HR use the stocky foreman build; employees cycle all three models.
  const model  = (boss || hr) ? 1 : [0, 1, 0, 2, 1, 0, 2][index % 7]
  const worker = model === 1
  const girl   = model === 2
  const brute  = hr || boss

  const root = new THREE.Group()
  const rig  = clone(templates[model])
  root.add(rig)
  const get = name => rig.getObjectByName(name)

  const body  = get('Body')
  const hip   = get('Pelvis')
  const spine = get('Spine')
  const neck  = get('Neck')
  const head  = get('Head')
  const jaw   = get('Jaw')
  const sockets = get('Sockets')

  // Boss gets the original glowing eyes (they look great on the overlord).
  // Employees/HR get eyes hidden — they look like unhinged office workers.
  let eyes
  if (boss) {
    eyes = shine(sockets)
    sockets.position.z += 0.111
    sockets.position.y += 0.003
  } else {
    sockets.visible = false
    eyes = { value: 0 }
  }

  const mat    = (body.material = body.material.clone())
  const seed   = (index * 1.713) % tau
  const mirror = index % 2 ? 1 : -1
  const aggression = 0.9 + 0.1 * sin(seed)
  const impact = new THREE.Vector3(0, 0, 1)

  // ── Apply corporate suit shader ─────────────────────────────────────────────
  // The key difference from the broken version: corporateSuit() runs AFTER
  // <map_fragment> so diffuseColor already has the GLB texture in it.
  // We tint it toward corporate colours rather than replacing it.
  let suitFn = null
  if (boss) {
    // Boss: dark base tinted under Warden armour.
    const [s, sh, t] = BOSS_PALETTE
    corporateSuit(mat, seed, s, sh, t, impact, false)
    suitFn = mountWarden(body, grit)
    spine.scale.set(1.24, 1, 1.16)
    neck.scale.set(0.9, 1, 0.97)
  } else if (hr) {
    // HR Manager: dark charcoal + glowing ID badge.
    const [s, sh, t] = HR_PALETTE
    corporateSuit(mat, seed, s, sh, t, impact, true)
    spine.scale.set(1.14, 1, 1.08)
    neck.scale.set(0.92, 1, 0.98)
  } else {
    // Employee: one of five suit colour variations.
    const [s, sh, t] = PALETTES[index % PALETTES.length]
    corporateSuit(mat, seed, s, sh, t, impact, false)
  }

  const hipY = hip.position.y
  const hipZ = hip.position.z
  const arms = ['L', 'R'].map((suffix, i) => ({
    side: i ? -1 : 1,
    arm:  get('Arm'      + suffix),
    fore: get('Forearm'  + suffix),
    hand: get('Hand'     + suffix),
    step: makeLeg(get('Thigh' + suffix), get('Shin' + suffix), get('Foot' + suffix), i ? -1 : 1),
  }))

  const { update, react } = buildHumanoidAnim({
    root, get, hip, spine, neck, jaw, eyes, mat,
    seed, mirror, aggression, impact,
    boss, hr, worker, girl, brute,
    hipY, hipZ, arms,
    suitFn: suitFn ?? (() => {}),
  })

  return { root, head, update, react }
}
