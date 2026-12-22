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

function noiseTexture() {
  // Reuse one compact tileable noise texture across every zombie material.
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

// Sample procedural grime in bind-pose coordinates so stains stick to clothing
// as limbs bend and vary per zombie without extra texture memory.
function weather(material, seed, shade, impact) {
  material.onBeforeCompile = shader => {
    shader.uniforms.grit = { value: grit }
    shader.uniforms.offset = { value: seed }
    shader.uniforms.cloth = { value: new THREE.Color(shade) }
    shader.uniforms.impact = { value: impact }
    shader.vertexShader =
      'varying vec3 vBind;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = position;')
    shader.fragmentShader =
      `
            varying vec3 vBind;
            uniform sampler2D grit;
            uniform float offset;
            uniform vec3 cloth;
            uniform vec3 impact;
        ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
            #include <map_fragment>
            vec2 cut = vBind.xy + vec2(0.61, -0.75) * vBind.z + vec2(offset);
            vec2 run = cut * vec2(.37,.105);
            float coarse = texture2D(grit,cut * .069).r;
            float patina = texture2D(grit,cut * .325).r;
            float scratch = texture2D(grit,cut * 1.53).r;
            float grime = coarse * .34 + patina * .30 + scratch * .36;
            float drip = texture2D(grit,run).r;
            float h = vBind.y;
            float raw = smoothstep(1.43,1.56,h);
            float x = abs(vBind.x);
            float hands = smoothstep(.30,.39,x);
            float feed = 1.-smoothstep(.0,.13,abs(h-1.544)+x*.46);
            float stain = grime + drip * .27 + max(feed*.20,hands*.15)
                + .10*smoothstep(1.13,1.36,h)*(1.-raw);
            float blood = smoothstep(.792,.935,stain);
            vec3 c = diffuseColor.rgb;
            float value = dot(c,vec3(.23,.63,.14));
            c = mix(c,vec3(value),.38);
            c *= mix(cloth,vec3(.86,1.,.98),max(raw,hands));
            vec3 rust = vec3(.136,.008,.004) * (.2+value*2.7);
            c = mix(c,rust,blood*.94);
            c *= clamp(.28+grime*1.10,.32,1.) * mix(.86,1.15,raw);
            diffuseColor.rgb=c;
        `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
            #include <emissivemap_fragment>
            totalEmissiveRadiance += diffuseColor.rgb * .062;
            // Flash a short warm hit-tint at the impact spot in bind-pose space.
            float contact = 1.-smoothstep(.0,impact.z,abs(vBind.y-impact.y));
            totalEmissiveRadiance += vec3(.34,.089,.034)*contact*impact.x;
        `
        )
  }
}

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
      // Expand bounding sphere to cover lunges and falls so frustum culling skips CPU skinning.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.82, 0), 1.58)
      mesh.material.roughness = 0.83
      // Prevent normal smoothing from bleeding across separate UV atlas islands.
      mesh.material.normalMap.generateMipmaps = false
      mesh.material.normalMap.minFilter = THREE.LinearFilter
      templates[i] = scene
    })
  )
  return loading
}

// Render both glowing eye pupils and their soft halo on one head-attached quad.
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

// Compute leg joint angles analytically so the planted foot moves at a steady
// pace without sliding on the ground.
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

const tints = [0xbfc4c1, 0x899aa1, 0xa18a73, 0x9a967d, 0x788d8d]
// Position and facing are driven externally (meters, +Z forward).
// Walk phase is in radians; attack/death progress goes 0..1; hit flash fades to 0.
export function createUndead(kind = 'walker', index = 0) {
  const boss = kind === 'boss',
    brute = kind === 'brute' || boss,
    runner = kind === 'runner'
  const model = brute ? 1 : runner ? 0 : [0, 1, 0, 2, 1, 0, 2][index % 7]
  const worker = model === 1,
    girl = model === 2
  const root = new THREE.Group(),
    rig = clone(templates[model])
  root.add(rig)
  const get = name => rig.getObjectByName(name)
  const body = get('Body'),
    hip = get('Pelvis'),
    spine = get('Spine'),
    neck = get('Neck')
  const head = get('Head'),
    jaw = get('Jaw'),
    eyes = shine(get('Sockets'))
  const mat = (body.material = body.material.clone())
  const suit = boss ? mountWarden(body, grit) : null
  if (boss) {
    get('Sockets').position.z += 0.111
    get('Sockets').position.y += 0.003
  }
  const seed = (index * 1.713) % tau,
    mirror = index % 2 ? 1 : -1
  const aggression = 0.9 + 0.1 * sin(seed)
  const impact = new THREE.Vector3(0, 0, 1)
  weather(
    mat,
    seed,
    boss ? 0x272e34 : brute ? 0x9c7566 : runner ? 0xc99c89 : tints[index % tints.length],
    impact
  )
  if (brute) {
    spine.scale.set(1.24, 1, 1.16)
    neck.scale.set(0.9, 1, 0.97)
  }
  const hipY = hip.position.y,
    hipZ = hip.position.z
  const arms = ['L', 'R'].map((suffix, i) => ({
    side: i ? -1 : 1,
    arm: get('Arm' + suffix),
    fore: get('Forearm' + suffix),
    hand: get('Hand' + suffix),
    step: makeLeg(get('Thigh' + suffix), get('Shin' + suffix), get('Foot' + suffix), i ? -1 : 1),
  }))
  let time = seed,
    recovery = 0,
    shot = null

  // Shotgun pellets reuse one ray object, so save the impact direction immediately
  // in local actor space without altering movement or navigation state.
  function react(headshot, direction) {
    const yaw = root.rotation.y
    const x = direction.x * cos(yaw) - direction.z * sin(yaw)
    const z = direction.x * sin(yaw) + direction.z * cos(yaw)
    const length = hypot(x, z)
    shot = {
      headshot,
      x: length > 0.05 ? x / length : 0,
      z: length > 0.05 ? z / length : -1,
      y: direction.y,
      age: 0,
      lethal: false,
    }
    impact.y = headshot ? 1.64 : 1.18
    impact.z = headshot ? 0.22 : 0.45
  }

  function update(dt, phase, attack = 0, hit = 0, dead = 0, charge = 0) {
    // Pose freshly spawned or pooled zombies immediately using a zero delta time.
    if (dt === 0 && !hit && !dead && !charge && !attack) {
      time = seed
      recovery = 0
      shot = null
    }
    time += dt
    if (shot) {
      // Use the fatal shot's direction to pick the matching collapse animation.
      if (shot.age === 0) shot.lethal = dead > 0
      shot.age += dt
      if (!shot.lethal && (dead || shot.age > 0.32)) shot = null
    }
    const lethal = shot?.lethal
    const forwardFall = lethal && shot.z > 0
    const fall = lethal ? smooth(shot.headshot ? 0.025 : 0.085, 0.74, dead) : smooth(0.04, 0.9, dead),
      limp = 1 - fall
    const pitch = (forwardFall ? 1 : -1) * PI * 0.5 * fall
    const rebound = lethal ? sin(PI * smooth(0.74, 0.97, dead)) : 0
    const flash = shot ? 1 - smooth(0.018, 0.118, shot.age) : 0
    impact.x = flash
    if (boss) {
      recovery = charge >= 1 ? 1 : charge > 0 || dead > 0 || dt === 0 ? 0 : max(0, recovery - dt * 2.7)
      suit(time, charge, shot ? flash : hit, dead)
    }
    // Keep the default flinch animation for knife, grenade, and perk hits.
    if (shot) hit = 0
    const smash = max(smooth(0.78, 1, charge), smooth(0, 1, recovery)) * limp
    const raise = smooth(0, 0.61, charge) * (1 - smash) * limp
    const brace = max(raise, smash)
    const buckle = sin(fall * PI)
    const attackPower = smooth(0.18, 0.56, attack) * (1 - smooth(0.6, 1, attack)) * limp
    const wind = smooth(0, 0.21, attack) * (1 - smooth(0.2, 0.48, attack)) * limp
    const sway = sin(phase),
      bounce = cos(phase * 2)
    const hurry = runner ? 1 : 0
    const stride = (runner ? 0.337 : girl ? 0.205 : 0.295) * (1 - attackPower * 0.6)
    const weave = sin(time * 2.17)
    const lean = mirror * (0.052 + 0.05 * sin(seed))
    const roll = (0.046 * sway + 0.02 * weave) * limp
    const pelvis =
      hipY - (runner ? 0.052 : 0.03) - (0.021 + hurry * 0.032) * bounce - 0.065 * attackPower - 0.021 * hit
    hip.position.set(
      (0.039 * sway + 0.009 * weave) * limp + mirror * 0.06 * fall,
      mix(pelvis, forwardFall ? 0.165 : 0.132, fall) - 0.04 * buckle - 0.37 * smash + 0.02 * raise,
      hipZ + attackPower * 0.084 - 0.32 * fall
    )
    hip.rotation.set(pitch, 0.094 * sway * limp, roll, 'XYZ')
    if (lethal) {
      // Rotate only at the hips so forward/backward falls stay aligned with the shot.
      const direction = forwardFall ? 1 : -1
      const turn = atan2(shot.x * direction, shot.z * direction)
      hip.rotation.set(pitch, hip.rotation.y + turn * fall, roll, 'YXZ')
      hip.position.x += shot.x * 0.32 * fall
      hip.position.z += (1 + shot.z) * 0.32 * fall
      hip.position.y += rebound * 0.032
    }
    spine.rotation.set(
      mix(
        (worker ? 0.074 : girl ? 0.146 : 0.216) +
          hurry * 0.166 +
          0.04 * bounce +
          0.036 * weave +
          attackPower * 0.245 -
          wind * 0.16 -
          hit * 0.31,
        worker ? -0.16 : -0.055,
        fall
      ),
      (-0.19 * sway + mirror * (wind * 0.27 - attackPower * 0.33)) * limp,
      (lean - 0.098 * sway + 0.038 * sin(time * 3.1) + mirror * 0.2 * hit) * limp + 0.08 * fall * mirror
    )
    spine.rotation.x += smash * 1.04 - raise * 0.23
    // Add an occasional erratic head twitch to break up the looping walk cycle.
    const twitch = Math.pow(max(0, sin(time * 2.11)), 14) * sin(time * 32)
    neck.rotation.set(
      mix(-spine.rotation.x * 0.74 + 0.043 * weave + 0.06 * twitch - 0.24 * hit, worker ? -0.22 : 0.06, fall),
      (0.11 * sin(phase + 0.54) + 0.08 * twitch + mirror * 0.28 * hit) * limp,
      0.1 * mirror + (0.145 * sin(time * 1.8) + 0.065 * sway + 0.14 * twitch) * limp
    )
    jaw.rotation.x = (0.124 + 0.068 * weave + 0.19 * attackPower + 0.055 * twitch) * limp
    eyes.value = (1 + 0.09 * twitch + 0.22 * attackPower + charge * 0.6) * (1 - smooth(0.02, 0.53, dead))
    mat.emissive.setRGB(0.22 * hit, 0.017 * hit, 0.003 * hit)
    let recoil = 0
    if (shot) {
      // Spring-damped head snap: neck leads on headshots and lags behind on body shots.
      const t = shot.age
      const weight = (boss ? 0.38 : brute ? 0.72 : 1) * limp * (1 - brace) * (1 - attackPower * 0.6)
      const kick = 1.83 * weight * sin(31 * t) * Math.exp(-14 * t)
      const lag = max(0, t - 0.027)
      const follow = 1.9 * weight * sin(24 * lag) * Math.exp(-12 * lag)
      recoil = shot.headshot ? follow * 0.55 : kick
      const snap = shot.headshot ? kick * 0.51 : follow * 0.16 - kick * 0.1
      hip.position.y += (shot.y * 0.04 - 0.03) * recoil
      spine.rotation.x += shot.z * 0.25 * recoil
      spine.rotation.z -= shot.x * 0.27 * recoil
      spine.rotation.y += (mirror * 0.08 + shot.x * 0.16) * recoil
      neck.rotation.x += (shot.z - shot.y * 0.36) * snap
      neck.rotation.z -= (shot.x + mirror * 0.12) * snap
      neck.rotation.y += (shot.x + mirror * 0.28) * snap * 0.55
      if (shot.headshot) eyes.value *= 1 + flash * 0.58
      if (lethal) {
        neck.rotation.y += mirror * (forwardFall ? 0.84 : 0.35) * fall
        neck.rotation.x += (forwardFall ? -1 : 1) * rebound * 0.14
        spine.rotation.z += mirror * 0.13 * buckle
      }
    }
    for (const { side, arm, fore, hand, step } of arms) {
      step(phase, hip.position.y, hurry, stride, roll, fall, pitch, forwardFall)
      const reach = side === mirror
      const wave = sin(phase + side * 0.37) * side
      const lift = reach ? 1 : 0.41
      const raised = (runner ? 0.17 : reach ? 0.76 : 0.36) * aggression
      const windup = girl ? 0.69 : worker ? 1.08 : 0.81
      const swipe = (attackPower * 0.57 + wind * windup) * lift
      const shoulder = girl ? -0.17 : worker ? -0.31 : -0.62
      const slant = girl ? -0.21 : worker ? -0.39 : -0.23
      arm.rotation.set(
        mix(
          max(-2.01, shoulder - raised + 0.27 * wave * (runner ? 2 : 0.76) - swipe + 0.32 * hit),
          worker ? 0.02 : girl ? 0.024 : 0.065,
          fall
        ),
        side * mix(0.15 * wind - 0.25 * attackPower - 0.13 - 0.08 * weave, 0.06, fall),
        side * mix(slant + 0.1 * wave + 0.4 * wind + 0.12 * hit, girl ? -0.3 : 0.1 + 0.12 * side, fall),
        'YXZ'
      )
      fore.rotation.set(
        mix(
          (girl ? 0.24 : worker ? 0.11 : -0.2) -
            0.13 * wave -
            (runner ? 0.87 : 0) +
            attackPower * 0.14 -
            wind * 0.55,
          worker ? 0.82 : girl ? 1.64 : 0.12,
          fall
        ),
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
  return { root, head, update, react }
}
