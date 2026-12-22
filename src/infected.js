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

// ─── Suit shader for corporate humanoids ──────────────────────────────────────
// Applies a crisp business-suit appearance with varying tones per enemy type.
// `suitColor` is the primary suit hex; `accentColor` is tie/badge accent.
function wearSuit(material, seed, suitColor, accentColor, impact) {
  material.onBeforeCompile = shader => {
    shader.uniforms.grit = { value: grit }
    shader.uniforms.offset = { value: seed }
    shader.uniforms.suitCloth = { value: new THREE.Color(suitColor) }
    shader.uniforms.accentClr = { value: new THREE.Color(accentColor) }
    shader.uniforms.impact = { value: impact }
    shader.vertexShader =
      'varying vec3 vBind;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = position;')
    shader.fragmentShader =
      `
        varying vec3 vBind;
        uniform sampler2D grit;
        uniform float offset;
        uniform vec3 suitCloth;
        uniform vec3 accentClr;
        uniform vec3 impact;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec2 uv0 = vBind.xy + vec2(0.61, -0.75) * vBind.z + vec2(offset);
        float coarse = texture2D(grit, uv0 * .069).r;
        float patina = texture2D(grit, uv0 * .325).r;
        float fabric = texture2D(grit, uv0 * 2.1).r * .5 + .5;
        float grime  = coarse * .22 + patina * .18;

        // Suit fabric on torso/legs, shirt on upper chest.
        float h = vBind.y;
        float chest = smoothstep(1.28, 1.44, h);
        float collar = smoothstep(1.44, 1.52, h);
        float face = smoothstep(1.52, 1.62, h);

        // Shirt is lighter than the suit.
        vec3 shirt = mix(vec3(.92, .92, .90), vec3(.96,.96,.96), coarse * .3);
        // Tie stripe down the shirt centre.
        float tx = abs(vBind.x);
        float tie = (1. - smoothstep(.018, .045, tx)) * chest * (1. - collar);
        vec3 c = mix(suitCloth * fabric * (.72 + grime * .44), shirt, chest * (1. - tie));
        c = mix(c, accentClr, tie * .88);

        // Skin on face/hands.
        float handL = smoothstep(.28, .38, abs(vBind.x + .32));
        float handR = smoothstep(.28, .38, abs(vBind.x - .32));
        float hands = max(handL, handR);
        vec3 skin = vec3(.88, .72, .62) * (.85 + patina * .28);
        c = mix(c, skin, (face + hands) * .82);

        // Slight grime on the suit.
        c *= clamp(.55 + grime * .95, .55, 1.);
        diffuseColor.rgb = c;
      `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        diffuseColor.rgb;
        // Hit flash tint.
        float contact = 1. - smoothstep(.0, impact.z, abs(vBind.y - impact.y));
        totalEmissiveRadiance += vec3(.34, .089, .034) * contact * impact.x;
      `
        )
  }
}

// ─── Glowing ID badge shader for HR managers ──────────────────────────────────
// Adds a rectangular glowing badge on the chest.
function wearBadge(material, seed, impact) {
  material.onBeforeCompile = shader => {
    shader.uniforms.grit = { value: grit }
    shader.uniforms.offset = { value: seed }
    shader.uniforms.impact = { value: impact }
    shader.vertexShader =
      'varying vec3 vBind;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = position;')
    shader.fragmentShader =
      `
        varying vec3 vBind;
        uniform sampler2D grit;
        uniform float offset;
        uniform vec3 impact;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec2 uv0 = vBind.xy + vec2(0.61, -0.75) * vBind.z + vec2(offset);
        float coarse = texture2D(grit, uv0 * .069).r;
        float patina = texture2D(grit, uv0 * .325).r;
        float fabric = texture2D(grit, uv0 * 2.1).r * .5 + .5;

        float h = vBind.y;
        float chest = smoothstep(1.28, 1.44, h);
        float face   = smoothstep(1.52, 1.62, h);
        float tx = abs(vBind.x);
        float tie = (1. - smoothstep(.018, .045, tx)) * chest;

        // Dark charcoal suit.
        vec3 suitCol = vec3(.15, .16, .17) * fabric * (.72 + coarse * .44);
        // White shirt, red tie.
        vec3 shirt = vec3(.91, .91, .91);
        vec3 tieCol = vec3(.72, .05, .04);
        vec3 c = mix(suitCol, shirt, chest * (1. - tie));
        c = mix(c, tieCol, tie * .88);

        // ID badge: small rectangle on left chest.
        float bx = smoothstep(.06, .10, abs(vBind.x - .11));
        float by = smoothstep(1.31, 1.33, h) * (1. - smoothstep(1.37, 1.40, h));
        float badge = (1. - bx) * by;
        c = mix(c, vec3(.92, .92, 1.), badge * .9);

        // Skin for face.
        vec3 skin = vec3(.88, .72, .62) * (.85 + patina * .28);
        c = mix(c, skin, face * .82);
        c *= clamp(.55 + (coarse * .18 + patina * .15) * .95, .55, 1.);
        diffuseColor.rgb = c;
      `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        // ID badge glow — steady blue-white pulse.
        float h2 = vBind.y;
        float bx2 = smoothstep(.06, .10, abs(vBind.x - .11));
        float by2 = smoothstep(1.31, 1.33, h2) * (1. - smoothstep(1.37, 1.40, h2));
        float badge2 = (1. - bx2) * by2;
        totalEmissiveRadiance += vec3(.28, .44, 1.) * badge2 * .6;
        // Hit flash.
        float contact = 1. - smoothstep(.0, impact.z, abs(h2 - impact.y));
        totalEmissiveRadiance += vec3(.34, .089, .034) * contact * impact.x;
      `
        )
  }
}

// ─── Leg IK ───────────────────────────────────────────────────────────────────
function makeLeg(thigh, shin, foot, side) {
  const a = shin.position,
    b = foot.position
  const A = hypot(a.y, a.z),
    B = hypot(b.y, b.z),
    length = A + B
  const upper = atan2(a.z, -a.y),
    lower = atan2(b.z, -b.y)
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

// ─── Eye shader (re-used from original — kept for boss / brute ─────────────────
const eyePlane = new THREE.PlaneGeometry(0.245, 0.144)
function shine(sockets) {
  const gap = sockets.position.x
  const material = new THREE.ShaderMaterial({
    uniforms: { gap: { value: gap }, brightness: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
            varying vec2 d;
            varying float fade;
            void main(){
                d=position.xy;
                vec4 p=modelViewMatrix*vec4(position,1.);
                float facing=dot(normalize(normalMatrix*normal),normalize(-p.xyz));
                fade=(1.-smoothstep(15.,47.,-p.z))*smoothstep(.15,.55,facing);
                gl_Position=projectionMatrix*p;
            }`,
    fragmentShader: `
            varying vec2 d;
            varying float fade;
            uniform float gap;
            uniform float brightness;
            void main(){
                vec2 uv=vec2(abs(d.x)-gap, d.y*1.24);
                float r=length(uv);
                float blur=min(.015,fwidth(r)*.75);
                float core=1.-smoothstep(.007-blur,.015+blur,r);
                float halo=exp(-r*r*960.);
                gl_FragColor=vec4(vec3(1.,.22,.025)*halo*.75 +
                    vec3(1.,.69,.2)*core,fade*brightness);
            }`,
  })
  const eyes = new THREE.Mesh(eyePlane, material)
  eyes.position.set(-gap, 0, 0.006)
  sockets.add(eyes)
  return material.uniforms.brightness
}

// ─── Procedural Job Application (flying paper document) ───────────────────────
// No GLB needed. We build a folded A4 sheet with text texture using canvas.
let paperTex = null
const paperTexts = ['APPLICATION', 'RESUME', 'REJECTED', 'POSITION APPLIED', 'DENIED', 'APPLICATION']
function getDocumentTexture(index) {
  if (!paperTex) {
    // Create a cache of 3 canvas textures.
    paperTex = paperTexts.map((label, i) => {
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 320
      const ctx = canvas.getContext('2d')
      // Off-white paper background.
      ctx.fillStyle = '#f8f4ee'
      ctx.fillRect(0, 0, 256, 320)
      // Red header band.
      ctx.fillStyle = '#c0151a'
      ctx.fillRect(0, 0, 256, 44)
      // Header text.
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 20px Arial'
      ctx.textAlign = 'center'
      ctx.fillText(label, 128, 28)
      // Ruled lines.
      ctx.strokeStyle = '#c8bfb0'
      ctx.lineWidth = 1
      for (let y = 60; y < 300; y += 18) {
        ctx.beginPath()
        ctx.moveTo(16, y)
        ctx.lineTo(240, y)
        ctx.stroke()
      }
      // Fake text blocks.
      ctx.fillStyle = '#8a7a6a'
      ctx.font = '10px Arial'
      const lines = [
        'Name: ___________________',
        'Position: _________________',
        'Experience: _______________',
        'Education: ________________',
        'References: ______________',
        '',
        'Status: ' + (i % 2 === 0 ? 'PENDING' : 'REJECTED'),
      ]
      lines.forEach((line, li) => ctx.fillText(line, 128, 76 + li * 22))
      // Red REJECTED stamp (alternating).
      if (i % 3 !== 1) {
        ctx.save()
        ctx.translate(128, 220)
        ctx.rotate(-0.3)
        ctx.strokeStyle = '#d41820'
        ctx.lineWidth = 3
        ctx.font = 'bold 32px Arial'
        ctx.strokeText('REJECTED', 0, 0)
        ctx.fillStyle = 'rgba(212,24,32,0.18)'
        ctx.fillText('REJECTED', 0, 0)
        ctx.restore()
      }
      const tex = new THREE.CanvasTexture(canvas)
      tex.needsUpdate = true
      return tex
    })
  }
  return paperTex[index % paperTex.length]
}

function createApplication(index) {
  const root = new THREE.Group()
  const seed = (index * 1.713) % tau

  // A4 sheet geometry — slightly bent/folded for intimidation.
  const geo = new THREE.PlaneGeometry(0.56, 0.72, 4, 4)
  // Add a subtle wave deformation to the vertices.
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    pos.setZ(i, Math.sin(x * 3.1 + seed) * 0.045 + Math.sin(y * 2.4 + seed * 0.7) * 0.03)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()

  const mat = new THREE.MeshStandardMaterial({
    map: getDocumentTexture(index),
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0,
    emissive: new THREE.Color(0x200000),
    emissiveIntensity: 0.12,
  })
  const sheet = new THREE.Mesh(geo, mat)
  sheet.castShadow = true

  // Red border lines for intimidation.
  const edgeGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.56, 0.72))
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xcc1414 })
  const edges = new THREE.LineSegments(edgeGeo, edgeMat)
  edges.position.z = 0.001

  root.add(sheet, edges)

  // Tilt the document so it flies edge-on (more intimidating profile).
  root.rotation.x = PI * 0.18
  root.rotation.z = (index % 2 === 0 ? 1 : -1) * 0.26

  // The "head" node is the top-centre of the document for headshot detection.
  const head = new THREE.Object3D()
  head.position.set(0, 0.36, 0)
  root.add(head)

  let time = seed
  let shot = null

  function react(headshot, direction) {
    shot = { headshot, age: 0, lethal: false, dir: direction.clone() }
  }

  // Animate: flap/flutter while alive, spin and fall when dead.
  function update(dt, phase, attack = 0, hit = 0, dead = 0, _charge = 0) {
    if (dt === 0 && !hit && !dead && !attack) {
      time = seed
      shot = null
      return
    }
    time += dt
    if (shot) {
      if (shot.age === 0) shot.lethal = dead > 0
      shot.age += dt
      if (!shot.lethal && (dead || shot.age > 0.32)) shot = null
    }

    const fall = smooth(0.04, 0.9, dead)
    const limp = 1 - fall

    // Flutter animation: document flaps like a bat wing.
    const flutter = sin(time * 7.4 + seed) * 0.18 * limp
    root.rotation.x = PI * 0.18 + flutter - fall * PI * 0.5
    root.rotation.z = ((index % 2 === 0 ? 1 : -1) * 0.26 + sin(time * 6.1 + seed) * 0.12) * limp

    // Spin on hit.
    if (hit > 0) {
      root.rotation.y += hit * 0.3
    }

    // Attack lunge: zoom toward the player (move handled by engine, we tilt to show threat).
    if (attack > 0) {
      const lunge = smooth(0.18, 0.56, attack) * (1 - smooth(0.6, 1, attack))
      root.rotation.x = PI * 0.18 + lunge * 0.6
    }

    // Death spin.
    if (dead > 0 && shot?.lethal) {
      root.rotation.y += dt * (5 - dead * 4)
    }

    // Hit flash.
    mat.emissiveIntensity = 0.12 + hit * 0.5
  }

  update(0, 0)
  return { root, head, update, react }
}

// ─── GLB-based humanoid (Employee, HR Manager, Boss) ──────────────────────────
// Maps the existing rig with a corporate suit instead of zombie appearance.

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

// suit colour palette — varied so employees don't look identical
const suitTones = [
  [0x1f2d3c, 0x2e1a0e], // navy + brown tie
  [0x2b2b2b, 0x8b1a1a], // charcoal + dark-red tie
  [0x2a3a28, 0x1a3a2a], // dark-green + forest tie
  [0x3a2a1a, 0x0e1f2e], // dark-brown + navy tie
  [0x1a1a2e, 0xb5890c], // midnight + gold tie
]

export function createUndead(kind = 'employee', index = 0) {
  // Map new kinds to engine-expected booleans and model selection.
  const boss = kind === 'boss'
  const hr = kind === 'hr'
  const brute = hr || boss           // HR + boss share the "heavier" build
  const runner = kind === 'application'

  // Job Applications use procedural paper geometry — not GLB.
  if (runner) {
    return createApplication(index)
  }

  // For humanoid enemies (employee, hr, boss) use GLB templates.
  // Boss and HR use the stocky foreman model (index 1); employees rotate through all three.
  const model = boss ? 1 : hr ? 1 : [0, 1, 0, 2, 1, 0, 2][index % 7]
  const worker = model === 1
  const girl = model === 2

  const root = new THREE.Group()
  const rig = clone(templates[model])
  root.add(rig)
  const get = name => rig.getObjectByName(name)
  const body = get('Body')
  const hip = get('Pelvis')
  const spine = get('Spine')
  const neck = get('Neck')
  const head = get('Head')
  const jaw = get('Jaw')
  const sockets = get('Sockets')

  // Boss keeps glowing eyes; employees/HR get dimmed eyes.
  let eyes
  if (boss) {
    eyes = shine(sockets)
    sockets.position.z += 0.111
    sockets.position.y += 0.003
  } else {
    // Hide the eye glow plane for non-boss humanoids — they're corporate, not supernatural.
    sockets.visible = false
    eyes = { value: 0 }
  }

  const mat = (body.material = body.material.clone())
  const seed = (index * 1.713) % tau
  const mirror = index % 2 ? 1 : -1
  const aggression = 0.9 + 0.1 * sin(seed)
  const impact = new THREE.Vector3(0, 0, 1)

  if (boss) {
    // Boss gets the full Warden armor on top of its suit — acts as the corporate overlord.
    const suit = mountWarden(body, grit)
    // Also apply a dark base suit underneath.
    wearSuit(mat, seed, 0x1a1a1a, 0xb5890c, impact)
    // Upscale neck/spine for imposing presence.
    spine.scale.set(1.24, 1, 1.16)
    neck.scale.set(0.9, 1, 0.97)

    const hipY = hip.position.y
    const hipZ = hip.position.z
    const arms = ['L', 'R'].map((suffix, i) => ({
      side: i ? -1 : 1,
      arm: get('Arm' + suffix),
      fore: get('Forearm' + suffix),
      hand: get('Hand' + suffix),
      step: makeLeg(get('Thigh' + suffix), get('Shin' + suffix), get('Foot' + suffix), i ? -1 : 1),
    }))
    let time = seed, recovery = 0, shot = null

    function react(headshot, direction) {
      const yaw = root.rotation.y
      const x = direction.x * cos(yaw) - direction.z * sin(yaw)
      const z = direction.x * sin(yaw) + direction.z * cos(yaw)
      const length = hypot(x, z)
      shot = { headshot, x: length > 0.05 ? x / length : 0, z: length > 0.05 ? z / length : -1, y: direction.y, age: 0, lethal: false }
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
      recovery = charge >= 1 ? 1 : charge > 0 || dead > 0 || dt === 0 ? 0 : max(0, recovery - dt * 2.7)
      suit(time, charge, shot ? flash : hit, dead)
      if (shot) hit = 0
      const smash = max(smooth(0.78, 1, charge), smooth(0, 1, recovery)) * limp
      const raise = smooth(0, 0.61, charge) * (1 - smash) * limp
      const brace = max(raise, smash)
      const buckle = sin(fall * PI)
      const attackPower = smooth(0.18, 0.56, attack) * (1 - smooth(0.6, 1, attack)) * limp
      const wind = smooth(0, 0.21, attack) * (1 - smooth(0.2, 0.48, attack)) * limp
      const sway = sin(phase), bounce = cos(phase * 2)
      const stride = 0.295 * (1 - attackPower * 0.6)
      const weave = sin(time * 2.17)
      const lean = mirror * (0.052 + 0.05 * sin(seed))
      const roll = (0.046 * sway + 0.02 * weave) * limp
      const pelvis = hipY - 0.03 - (0.021) * bounce - 0.065 * attackPower - 0.021 * hit
      hip.position.set(
        (0.039 * sway + 0.009 * weave) * limp + mirror * 0.06 * fall,
        mix(pelvis, forwardFall ? 0.165 : 0.132, fall) - 0.04 * buckle - 0.37 * smash + 0.02 * raise,
        hipZ + attackPower * 0.084 - 0.32 * fall
      )
      hip.rotation.set(pitch, 0.094 * sway * limp, roll, 'XYZ')
      if (lethal) {
        const direction = forwardFall ? 1 : -1
        const turn = atan2(shot.x * direction, shot.z * direction)
        hip.rotation.set(pitch, hip.rotation.y + turn * fall, roll, 'YXZ')
        hip.position.x += shot.x * 0.32 * fall
        hip.position.z += (1 + shot.z) * 0.32 * fall
        hip.position.y += rebound * 0.032
      }
      spine.rotation.set(
        mix(0.216 + 0.04 * bounce + 0.036 * weave + attackPower * 0.245 - wind * 0.16 - hit * 0.31, -0.055, fall),
        (-0.19 * sway + mirror * (wind * 0.27 - attackPower * 0.33)) * limp,
        (lean - 0.098 * sway + 0.038 * sin(time * 3.1) + mirror * 0.2 * hit) * limp + 0.08 * fall * mirror
      )
      spine.rotation.x += smash * 1.04 - raise * 0.23
      const twitch = Math.pow(max(0, sin(time * 2.11)), 14) * sin(time * 32)
      neck.rotation.set(
        mix(-spine.rotation.x * 0.74 + 0.043 * weave + 0.06 * twitch - 0.24 * hit, 0.06, fall),
        (0.11 * sin(phase + 0.54) + 0.08 * twitch + mirror * 0.28 * hit) * limp,
        0.1 * mirror + (0.145 * sin(time * 1.8) + 0.065 * sway + 0.14 * twitch) * limp
      )
      jaw.rotation.x = (0.124 + 0.068 * weave + 0.19 * attackPower + 0.055 * twitch) * limp
      eyes.value = (1 + 0.09 * twitch + 0.22 * attackPower + charge * 0.6) * (1 - smooth(0.02, 0.53, dead))
      mat.emissive.setRGB(0.22 * hit, 0.017 * hit, 0.003 * hit)
      let recoil = 0
      if (shot) {
        const t = shot.age
        const weight = 0.38 * limp * (1 - brace) * (1 - attackPower * 0.6)
        const kick = 1.83 * weight * sin(31 * t) * Math.exp(-14 * t)
        const lag = max(0, t - 0.027)
        const follow = 1.9 * weight * sin(24 * lag) * Math.exp(-12 * lag)
        recoil = shot.headshot ? follow * 0.55 : kick
        const snap = shot.headshot ? kick * 0.51 : follow * 0.16 - kick * 0.1
        hip.position.y += (shot.y * 0.04 - 0.03) * recoil
        spine.rotation.x += shot.z * 0.25 * recoil
        spine.rotation.z -= shot.x * 0.27 * recoil
        neck.rotation.x += (shot.z - shot.y * 0.36) * snap
        neck.rotation.z -= (shot.x + mirror * 0.12) * snap
        if (shot.headshot) eyes.value *= 1 + flash * 0.58
        if (lethal) {
          neck.rotation.y += mirror * (forwardFall ? 0.84 : 0.35) * fall
          spine.rotation.z += mirror * 0.13 * buckle
        }
      }
      for (const { side, arm, fore, hand, step } of arms) {
        step(phase, hip.position.y, 0, stride, roll, fall, pitch, forwardFall)
        const reach = side === mirror
        const wave = sin(phase + side * 0.37) * side
        const lift = reach ? 1 : 0.41
        const raised = (reach ? 0.76 : 0.36) * aggression
        const swipe = (attackPower * 0.57 + wind * 0.81) * lift
        arm.rotation.set(
          mix(max(-2.01, -0.62 - raised + 0.27 * wave * 0.76 - swipe + 0.32 * hit), 0.065, fall),
          side * mix(0.15 * wind - 0.25 * attackPower - 0.13 - 0.08 * weave, 0.06, fall),
          side * mix(-0.23 + 0.1 * wave + 0.4 * wind + 0.12 * hit, 0.1 + 0.12 * side, fall), 'YXZ'
        )
        fore.rotation.set(
          mix(-0.2 - 0.13 * wave + attackPower * 0.14 - wind * 0.55, 0.12, fall),
          -side * (0.06 + 0.235 * attackPower) * limp,
          side * 0.054 * weave * limp
        )
        hand.rotation.set(0.19 + 0.13 * wave * limp + 0.33 * attackPower, -side * 0.11, side * (0.1 + 0.08 * sin(time * 4.32) * limp))
        if (shot) {
          arm.rotation.x -= shot.z * recoil * 0.17
          arm.rotation.z += (side * 0.12 - shot.x * 0.19) * recoil
          fore.rotation.x -= 0.17 * recoil
          if (lethal) {
            arm.rotation.z += side * (0.45 * fall + 0.13 * buckle)
            arm.rotation.x += (forwardFall ? 0.17 : -0.07) * fall
          }
        }
        // Boss arm raise for slam wind-up.
        arm.rotation.x = mix(arm.rotation.x, -2.36, raise)
        arm.rotation.x = mix(arm.rotation.x, -1.16, smash)
        arm.rotation.y = mix(arm.rotation.y, -side * 0.08, brace)
        arm.rotation.z = mix(arm.rotation.z, -side * 0.15, brace)
        fore.rotation.x = mix(fore.rotation.x, -0.34, raise)
        fore.rotation.x = mix(fore.rotation.x, 0.82, smash)
      }
    }
    update(0, 0)
    return { root, head, update, react }
  }

  // ── Employee / HR Manager ────────────────────────────────────────────────────
  const [suitCol, tieCol] = suitTones[index % suitTones.length]
  if (hr) {
    wearBadge(mat, seed, impact)
  } else {
    wearSuit(mat, seed, suitCol, tieCol, impact)
  }
  if (brute) {
    spine.scale.set(1.14, 1, 1.08)
    neck.scale.set(0.92, 1, 0.98)
  }

  const hipY = hip.position.y
  const hipZ = hip.position.z
  const arms = ['L', 'R'].map((suffix, i) => ({
    side: i ? -1 : 1,
    arm: get('Arm' + suffix),
    fore: get('Forearm' + suffix),
    hand: get('Hand' + suffix),
    step: makeLeg(get('Thigh' + suffix), get('Shin' + suffix), get('Foot' + suffix), i ? -1 : 1),
  }))

  let time = seed, shot = null

  function react(headshot, direction) {
    const yaw = root.rotation.y
    const x = direction.x * cos(yaw) - direction.z * sin(yaw)
    const z = direction.x * sin(yaw) + direction.z * cos(yaw)
    const length = hypot(x, z)
    shot = { headshot, x: length > 0.05 ? x / length : 0, z: length > 0.05 ? z / length : -1, y: direction.y, age: 0, lethal: false }
    impact.y = headshot ? 1.64 : 1.18
    impact.z = headshot ? 0.22 : 0.45
  }

  function update(dt, phase, attack = 0, hit = 0, dead = 0, _charge = 0) {
    if (dt === 0 && !hit && !dead && !attack) { time = seed; shot = null }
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
    if (shot) hit = 0
    const buckle = sin(fall * PI)
    const attackPower = smooth(0.18, 0.56, attack) * (1 - smooth(0.6, 1, attack)) * limp
    const wind = smooth(0, 0.21, attack) * (1 - smooth(0.2, 0.48, attack)) * limp
    const sway = sin(phase)
    const bounce = cos(phase * 2)
    // HR managers move with authority — straighter posture.
    const spineBase = hr ? 0.08 : worker ? 0.074 : girl ? 0.146 : 0.216
    const stride = (hr ? 0.265 : worker ? 0.205 : 0.295) * (1 - attackPower * 0.6)
    const weave = sin(time * 2.17)
    const lean = mirror * (0.052 + 0.05 * sin(seed))
    const roll = (0.046 * sway + 0.02 * weave) * limp
    const pelvis = hipY - (hr ? 0.015 : 0.03) - 0.021 * bounce - 0.065 * attackPower - 0.021 * hit
    hip.position.set(
      (0.039 * sway + 0.009 * weave) * limp + mirror * 0.06 * fall,
      mix(pelvis, forwardFall ? 0.165 : 0.132, fall) - 0.04 * buckle,
      hipZ + attackPower * 0.084 - 0.32 * fall
    )
    hip.rotation.set(pitch, 0.094 * sway * limp, roll, 'XYZ')
    if (lethal) {
      const dirF = forwardFall ? 1 : -1
      const turn = atan2(shot.x * dirF, shot.z * dirF)
      hip.rotation.set(pitch, hip.rotation.y + turn * fall, roll, 'YXZ')
      hip.position.x += shot.x * 0.32 * fall
      hip.position.z += (1 + shot.z) * 0.32 * fall
      hip.position.y += rebound * 0.032
    }
    spine.rotation.set(
      mix(spineBase + 0.04 * bounce + 0.036 * weave + attackPower * 0.245 - wind * 0.16 - hit * 0.31, worker ? -0.16 : -0.055, fall),
      (-0.19 * sway + mirror * (wind * 0.27 - attackPower * 0.33)) * limp,
      (lean - 0.098 * sway + 0.038 * sin(time * 3.1) + mirror * 0.2 * hit) * limp + 0.08 * fall * mirror
    )
    const twitch = Math.pow(max(0, sin(time * 2.11)), 14) * sin(time * 32)
    neck.rotation.set(
      mix(-spine.rotation.x * 0.74 + 0.043 * weave + 0.06 * twitch - 0.24 * hit, worker ? -0.22 : 0.06, fall),
      (0.11 * sin(phase + 0.54) + 0.08 * twitch + mirror * 0.28 * hit) * limp,
      0.1 * mirror + (0.145 * sin(time * 1.8) + 0.065 * sway + 0.14 * twitch) * limp
    )
    jaw.rotation.x = (0.044 + 0.028 * weave + 0.09 * attackPower) * limp   // subtle jaw — not gaping zombie
    mat.emissive.setRGB(0.22 * hit, 0.017 * hit, 0.003 * hit)
    let recoil = 0
    if (shot) {
      const t = shot.age
      const weight = (brute ? 0.72 : 1) * limp * (1 - attackPower * 0.6)
      const kick = 1.83 * weight * sin(31 * t) * Math.exp(-14 * t)
      const lag = max(0, t - 0.027)
      const follow = 1.9 * weight * sin(24 * lag) * Math.exp(-12 * lag)
      recoil = shot.headshot ? follow * 0.55 : kick
      const snap = shot.headshot ? kick * 0.51 : follow * 0.16 - kick * 0.1
      hip.position.y += (shot.y * 0.04 - 0.03) * recoil
      spine.rotation.x += shot.z * 0.25 * recoil
      spine.rotation.z -= shot.x * 0.27 * recoil
      neck.rotation.x += (shot.z - shot.y * 0.36) * snap
      neck.rotation.z -= (shot.x + mirror * 0.12) * snap
      if (lethal) {
        neck.rotation.y += mirror * (forwardFall ? 0.84 : 0.35) * fall
        spine.rotation.z += mirror * 0.13 * buckle
      }
    }
    for (const { side, arm, fore, hand, step } of arms) {
      step(phase, hip.position.y, 0, stride, roll, fall, pitch, forwardFall)
      const reach = side === mirror
      const wave = sin(phase + side * 0.37) * side
      const lift = reach ? 1 : 0.41
      const raised = (reach ? 0.76 : 0.36) * aggression
      const windup = worker ? 1.08 : girl ? 0.69 : hr ? 1.14 : 0.81
      const swipe = (attackPower * 0.57 + wind * windup) * lift
      const shoulder = worker ? -0.31 : girl ? -0.17 : -0.62
      const slant = worker ? -0.39 : girl ? -0.21 : -0.23
      arm.rotation.set(
        mix(max(-2.01, shoulder - raised + 0.27 * wave * 0.76 - swipe + 0.32 * hit), worker ? 0.02 : girl ? 0.024 : 0.065, fall),
        side * mix(0.15 * wind - 0.25 * attackPower - 0.13 - 0.08 * weave, 0.06, fall),
        side * mix(slant + 0.1 * wave + 0.4 * wind + 0.12 * hit, girl ? -0.3 : 0.1 + 0.12 * side, fall), 'YXZ'
      )
      fore.rotation.set(
        mix((worker ? 0.11 : girl ? 0.24 : -0.2) - 0.13 * wave + attackPower * 0.14 - wind * 0.55, worker ? 0.82 : girl ? 1.64 : 0.12, fall),
        -side * (0.06 + 0.235 * attackPower) * limp,
        side * 0.054 * weave * limp
      )
      hand.rotation.set(0.19 + 0.13 * wave * limp + 0.33 * attackPower, -side * 0.11, side * (0.1 + 0.08 * sin(time * 4.32) * limp))
      if (shot) {
        arm.rotation.x -= shot.z * recoil * 0.17
        arm.rotation.z += (side * 0.12 - shot.x * 0.19) * recoil
        fore.rotation.x -= 0.17 * recoil
        if (lethal) {
          const spread = side === mirror ? 0.45 : 0.18
          arm.rotation.z += side * (spread * fall + 0.13 * buckle)
          arm.rotation.x += (forwardFall ? 0.17 : -0.07) * fall
        }
      }
    }
  }

  update(0, 0)
  return { root, head, update, react }
}
