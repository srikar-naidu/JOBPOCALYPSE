import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Attach all rigid armor plates in the Foreman's bind pose (meters).
// Each vertex binds to a single skeleton bone so the entire suit renders in one draw call.
const V = (x, y, z) => new T.Vector3(x, y, z)
const up = V(0, 1, 0)
const PI = Math.PI
const steel = 0x45535b,
  rim = 0x9ca5a3,
  dark = 0x222c34,
  rubber = 0x11151a
const oxide = 0x782d1b,
  ochre = 0xd18224,
  brass = 0xb99c66,
  ash = 0xc0bda6,
  ember = 0xfe5210
let shell

function forge(skeleton) {
  const parts = []
  let joint
  const anchor = name => {
    joint = skeleton.bones.findIndex(b => b.name === name)
  }
  function plate(geo, hue, light = 0) {
    if (geo.index) geo = geo.toNonIndexed()
    geo.deleteAttribute('uv')
    const count = geo.attributes.position.count
    const indices = new Uint8Array(count * 4),
      weights = new Float32Array(count * 4)
    const tint = new Float32Array(count * 3),
      power = new Float32Array(count)
    const color = new T.Color(hue)
    for (let i = 0; i < count; i++) {
      indices[i * 4] = joint
      weights[i * 4] = 1
      color.toArray(tint, i * 3)
      power[i] = light
    }
    geo.setAttribute('skinIndex', new T.Uint8BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    geo.setAttribute('strength', new T.Float32BufferAttribute(power, 1))
    parts.push(geo)
  }
  function box(tint, xyz, size, rot = [0, 0, 0], bevel = 0, glow = 0) {
    const g = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new T.BoxGeometry(...size)
    if (rot.length) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot, 'YXZ')))
    plate(g.translate(...xyz), tint, glow)
  }
  function barrel(tint, from, to, r1, r2 = r1, sides = 12, glow = 0) {
    const a = V(...from),
      b = V(...to),
      dir = b.clone().sub(a)
    const g = new T.CylinderGeometry(r2, r1, dir.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()))
    plate(g.translate(...a.lerp(b, 0.5).toArray()), tint, glow)
  }
  function hose(tint, r, points, steps = 12, glow = 0) {
    const path = new T.CatmullRomCurve3(points.map(p => V(...p)))
    plate(new T.TubeGeometry(path, steps, r, 7, false), tint, glow)
  }
  function cap(tint, xyz, size, top = false) {
    const g = new T.SphereGeometry(1, 14, top ? 5 : 9, 0, PI * 2, 0, top ? PI * 0.5 : PI)
    plate(g.scale(...size).translate(...xyz), tint)
  }
  function face(tint, x, y, z, r, h, light = 0, sides = 16) {
    barrel(tint, [x, y, z], [x, y, z + h], r, r, sides, light)
  }
  function rivet(x, y, z, r = 0.008) {
    face(rim, x, y, z, r, 0.007, 0, 6)
  }
  function slice(a, b, t) {
    return a.map((v, i) => v + (b[i] - v) * t)
  }
  function band(c, a, b, t0, t1, r, glow = 0) {
    barrel(c, slice(a, b, t0), slice(a, b, t1), r, r, 12, glow)
  }

  anchor('Neck')
  // Heavy helmet shell with armored brow ridge, angled cheek plates, and visor slits.
  cap(dark, [0, 1.665, 0.168], [0.16, 0.172, 0.181])
  cap(steel, [0, 1.666, 0.159], [0.169, 0.181, 0.195], true)
  box(dark, [0, 1.67, 0.262], [0.302, 0.152, 0.159], [-0.12, 0, 0], 0.035)
  box(rubber, [0, 1.629, 0.328], [0.282, 0.074, 0.068], [], 0.018)
  box(steel, [0, 1.691, 0.333], [0.319, 0.046, 0.078], [-0.15, 0, 0], 0.012)
  box(rim, [0, 1.676, 0.371], [0.295, 0.006, 0.008])
  box(dark, [0, 1.744, 0.326], [0.065, 0.058, 0.043], [-0.25, 0, 0], 0.009)
  box(rim, [0, 1.747, 0.348], [0.04, 0.024, 0.004], [-0.25, 0, 0])
  box(steel, [0, 1.6, 0.348], [0.041, 0.083, 0.045], [0.07, 0, 0], 0.008)
  box(dark, [0, 1.559, 0.31], [0.187, 0.103, 0.119], [0.26, 0, 0], 0.024)
  box(rubber, [0, 1.56, 0.369], [0.105, 0.085, 0.025], [0.26, 0, 0], 0.011)
  for (let i = -2; i <= 2; i++) {
    box(steel, [0.018 * i, 1.56, 0.382], [0.007, 0.073, 0.01], [0.26, 0, 0])
  }
  for (const s of [-1, 1]) {
    const tilt = [0, s * 0.14, s * 0.125]
    box(rubber, [s * 0.069, 1.635, 0.363], [0.112, 0.046, 0.018], tilt, 0.007)
    box(ember, [s * 0.068, 1.634, 0.373], [0.098, 0.018, 0.009], tilt, 0.003, 1.75)
    box(ash, [s * 0.065, 1.636, 0.379], [0.089, 0.005, 0.004], tilt, 0, 2.4)
    box(dark, [s * 0.11, 1.593, 0.343], [0.092, 0.052, 0.044], [0.1, s * 0.29, s * 0.24], 0.01)
    box(ochre, [s * 0.124, 1.592, 0.366], [0.041, 0.009, 0.004], [0.1, s * 0.29, s * 0.24])
    box(steel, [s * 0.142, 1.622, 0.19], [0.058, 0.166, 0.197], [-0.07, 0, 0], 0.022)
    barrel(rubber, [s * 0.152, 1.635, 0.169], [s * 0.188, 1.635, 0.169], 0.075)
    barrel(steel, [s * 0.181, 1.635, 0.169], [s * 0.199, 1.635, 0.169], 0.054, 0.05, 8)
    barrel(brass, [s * 0.198, 1.635, 0.169], [s * 0.203, 1.635, 0.169], 0.021, 0.021, 6)
    // Dual threaded respirator filters with heatsink fins.
    const a = [s * 0.073, 1.555, 0.28],
      b = [s * 0.126, 1.536, 0.366]
    barrel(dark, a, b, 0.059, 0.053)
    for (const t of [0.29, 0.45, 0.61, 0.77, 0.94]) band(t === 0.94 ? rim : steel, a, b, t - 0.055, t, 0.058)
    band(rubber, a, b, 1, 1.11, 0.043)
    band(oxide, a, b, 1.09, 1.14, 0.028)
    for (const k of [0.046, 0.127]) rivet(k * s, 1.69, 0.371, 0.006)
  }
  // Corrugated air hoses curving along the jaw down into the neck guard.
  for (const s of [-1, 1])
    hose(rubber, 0.021, [
      [s * 0.116, 1.535, 0.32],
      [s * 0.164, 1.49, 0.276],
      [s * 0.166, 1.48, 0.142],
      [s * 0.122, 1.53, 0.036],
    ])

  anchor('Spine')
  // Heavy chest rig with segmented abdomen plates and tight webbing straps.
  box(rubber, [0, 1.221, 0.057], [0.392, 0.426, 0.351], [], 0.063)
  box(dark, [0, 1.341, 0.164], [0.401, 0.218, 0.153], [-0.09, 0, 0], 0.047)
  box(steel, [0, 1.341, 0.222], [0.354, 0.175, 0.064], [-0.09, 0, 0], 0.023)
  for (let i = 0; i < 3; i++) {
    box(dark, [0, 1.052 + 0.061 * i, 0.169], [0.347 + 0.014 * i, 0.07, 0.131], [0.12, 0, 0], 0.016)
    box(steel, [0, 1.053 + 0.061 * i, 0.23], [0.331 + 0.014 * i, 0.046, 0.019], [0.12, 0, 0], 0.008)
    for (const s of [-1, 1]) rivet(s * (0.139 + 0.007 * i), 1.054 + 0.061 * i, 0.24)
  }
  // Armored chest power core with glowing orange ring and alignment ticks.
  face(dark, 0, 1.305, 0.245, 0.122, 0.034, 0, 8)
  face(rim, 0, 1.305, 0.278, 0.102, 0.008, 0, 20)
  face(rubber, 0, 1.305, 0.285, 0.092, 0.008, 0, 20)
  face(ember, 0, 1.305, 0.293, 0.076, 0.008, 1.12, 24)
  face(steel, 0, 1.305, 0.301, 0.056, 0.01, 0, 12)
  face(dark, 0, 1.305, 0.31, 0.043, 0.005)
  for (let i = -1; i <= 1; i++)
    box(ember, [i * 0.019, 1.305, 0.317], [0.008, 0.042, 0.006], [0, 0, -0.2], 0, 0.73)
  for (let i = 0; i < 12; i++) {
    const t = (i * PI) / 6
    box(dark, [Math.sin(t) * 0.083, 1.305 + Math.cos(t) * 0.083, 0.302], [0.007, 0.034, 0.012], [0, 0, -t])
    if (i % 2 === 0) rivet(Math.sin(t) * 0.11, 1.305 + Math.cos(t) * 0.11, 0.279, 0.006)
  }
  // Backpack generator with dual copper coils and shielded power cables.
  box(rubber, [0, 1.302, -0.167], [0.363, 0.478, 0.172], [], 0.034)
  box(steel, [0, 1.333, -0.262], [0.183, 0.406, 0.078], [], 0.015)
  for (let i = 0; i < 7; i++) box(dark, [0, 1.239 + i * 0.034, -0.309], [0.147, 0.017, 0.024], [0.27, 0, 0])
  for (const s of [-1, 1]) {
    const a = [s * 0.193, 1.122, -0.206],
      b = [s * 0.21, 1.687, -0.175]
    barrel(oxide, a, b, 0.082, 0.086, 16)
    band(steel, a, b, -0.02, 0.08, 0.092)
    band(steel, a, b, 0.87, 1.02, 0.094)
    band(rim, a, b, 0.902, 0.93, 0.096)
    band(rubber, a, b, 1.025, 1.09, 0.056)
    band(ochre, a, b, 1.03, 1.06, 0.061)
    for (let i = 0; i < 9; i++) {
      const h = 0.125 + i * 0.083
      band(i % 4 === 0 ? steel : brass, a, b, h, h + 0.04, 0.091)
      band(ember, a, b, h + 0.04, h + 0.065, 0.087, 0.4)
    }
    hose(rubber, 0.027, [
      [s * 0.21, 1.736, -0.175],
      [s * 0.198, 1.765, -0.094],
      [s * 0.163, 1.674, -0.018],
      [s * 0.129, 1.465, 0.026],
    ])
    hose(ochre, 0.009, [
      [s * 0.214, 1.733, -0.142],
      [s * 0.204, 1.756, -0.075],
      [s * 0.173, 1.669, 0.007],
      [s * 0.139, 1.468, 0.05],
    ])
    box(dark, [s * 0.15, 1.339, 0.246], [0.057, 0.196, 0.035], [0, s * 0.185, s * 0.075], 0.008)
    box(ochre, [s * 0.15, 1.359, 0.264], [0.028, 0.105, 0.004], [0, s * 0.185, s * 0.075])
    for (let i = 0; i < 3; i++)
      box(rubber, [s * 0.15, 1.33 + i * 0.025, 0.268], [0.032, 0.009, 0.005], [0, s * 0.185, s * 0.41])
    box(dark, [s * 0.149, 1.42, 0.091], [0.09, 0.134, 0.257], [0.08, 0, s * 0.22], 0.022)
    box(rim, [s * 0.158, 1.419, 0.243], [0.044, 0.034, 0.018], [], 0.005)
  }
  anchor('Pelvis')
  box(dark, [0, 0.951, 0.025], [0.45, 0.151, 0.398], [], 0.035)
  box(steel, [0, 0.959, 0.22], [0.133, 0.096, 0.043], [], 0.01)
  box(rubber, [0, 0.959, 0.245], [0.092, 0.058, 0.012])
  for (let i = -1; i <= 1; i++) box(ochre, [0.023 * i, 0.961, 0.253], [0.011, 0.036, 0.004], [0, 0, -0.33])

  for (const s of [-1, 1]) {
    const side = s === 1 ? 'L' : 'R'
    anchor('Pelvis')
    box(steel, [s * 0.155, 0.941, 0.194], [0.104, 0.15, 0.087], [0.09, s * 0.21, 0], 0.012)
    box(dark, [s * 0.155, 0.984, 0.229], [0.114, 0.061, 0.031], [0.09, s * 0.21, 0], 0.005)
    rivet(s * 0.155, 0.973, 0.246)

    anchor('Arm' + side)
    // Multi-plate shoulder armor with raised edges and a painted rank stripe.
    const tilt = [0, s * 0.08, s * 0.42]
    const shoulder = [s * 0.249, 1.386, 0.025]
    cap(dark, shoulder, [0.131, 0.144, 0.139])
    box(steel, [s * 0.266, 1.419, 0.027], [0.218, 0.18, 0.283], tilt, 0.046)
    box(dark, [s * 0.289, 1.361, 0.027], [0.218, 0.087, 0.284], tilt, 0.025)
    box(ochre, [s * 0.28, 1.389, 0.027], [0.224, 0.025, 0.291], tilt, 0.008)
    box(steel, [s * 0.304, 1.316, 0.026], [0.202, 0.078, 0.256], tilt, 0.017)
    for (let i = 0; i < 3; i++) {
      box(
        rubber,
        [s * (0.258 + 0.027 * i), 1.454 - 0.013 * i, 0.171],
        [0.017, 0.055, 0.008],
        [0, s * 0.08, s * 0.66]
      )
    }
    rivet(s * 0.251, 1.378, 0.174)
    rivet(s * 0.331, 1.415, 0.17)
    const elbow = [s * 0.354, 1.148, 0.003],
      wrist = [s * 0.397, 1.007, 0.204]
    band(dark, shoulder, elbow, 0.52, 1.05, 0.097)
    band(rim, shoulder, elbow, 0.7, 0.76, 0.099)
    anchor('Forearm' + side)
    cap(dark, elbow, [0.093, 0.102, 0.1])
    barrel(steel, elbow, wrist, 0.117, 0.086)
    for (const t of [0.1, 0.24, 0.63, 0.82, 0.97])
      band(t === 0.24 ? ochre : dark, elbow, wrist, t - 0.075, t, 0.123 - 0.026 * t)
    for (let j = 0; j < 3; j++)
      band(ember, elbow, wrist, 0.32 + 0.1 * j, 0.36 + 0.1 * j, 0.117 - j * 0.003, 0.75)
    // Twin hydraulic pistons mounted along the forearm gauntlets.
    for (const k of [-1, 1]) {
      const a = [s * 0.451, 1.15 + k * 0.044, 0.006],
        b = [s * 0.489, 1.01 + k * 0.044, 0.211]
      barrel(rim, a, b, 0.014)
      band(dark, a, b, 0, 0.49, 0.023)
      band(ochre, a, b, 0.88, 1, 0.022)
    }
    anchor('Hand' + side)
    box(dark, [s * 0.412, 0.974, 0.247], [0.134, 0.109, 0.138], [-0.5, s * 0.16, s * 0.05], 0.027)
    box(steel, [s * 0.443, 0.982, 0.279], [0.081, 0.067, 0.102], [-0.5, s * 0.16, s * 0.05], 0.016)

    anchor('Thigh' + side)
    const thigh = [s * 0.129, 0.862, -0.013],
      knee = [s * 0.179, 0.524, -0.014],
      ankle = [s * 0.19, 0.089, -0.137]
    band(dark, thigh, knee, 0.18, 0.36, 0.127)
    box(steel, [s * 0.19, 0.708, 0.04], [0.128, 0.21, 0.122], [-0.03, s * 0.51, s * 0.12], 0.02)
    anchor('Shin' + side)
    barrel(dark, knee, ankle, 0.11, 0.08)
    band(steel, knee, ankle, 0.195, 0.716, 0.11)
    for (const t of [0.16, 0.45, 0.74, 0.92]) band(rubber, knee, ankle, t - 0.064, t, 0.116)
    box(steel, [s * 0.176, 0.503, 0.072], [0.197, 0.205, 0.122], [-0.17, s * 0.08, 0], 0.034)
    box(dark, [s * 0.176, 0.519, 0.131], [0.142, 0.125, 0.043], [-0.17, s * 0.08, 0], 0.022)
    box(ochre, [s * 0.176, 0.509, 0.154], [0.104, 0.024, 0.005], [-0.17, s * 0.08, 0])
    for (const k of [-1, 1]) rivet(s * 0.176 + k * 0.073, 0.447, 0.129)
    anchor('Foot' + side)
    box(rubber, [s * 0.2, 0.041, -0.045], [0.191, 0.096, 0.322], [0, s * 0.09, 0], 0.028)
    box(dark, [s * 0.199, 0.071, -0.048], [0.185, 0.108, 0.306], [0, s * 0.09, 0], 0.031)
    box(steel, [s * 0.211, 0.073, 0.073], [0.185, 0.084, 0.113], [0.14, s * 0.09, 0], 0.019)
  }
  const geometry = mergeGeometries(parts, false)
  return geometry
}

export function mountWarden(body, grit) {
  shell ??= forge(body.skeleton)
  const mat = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.31, roughness: 0.48 })
  const heat = { value: 0 },
    circuit = { value: 1 }
  mat.onBeforeCompile = shader => {
    shader.uniforms.grit = { value: grit }
    shader.uniforms.heat = heat
    shader.uniforms.circuit = circuit
    shader.vertexShader =
      'attribute float strength; varying vec3 vBind; varying float vPower;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vBind=position;vPower=strength;'
      )
    shader.fragmentShader =
      `
   varying vec3 vBind;
   varying float vPower;
   uniform sampler2D grit;
   uniform float heat;
   uniform float circuit;
  ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
   #include <color_fragment>
   vec2 local=vBind.xy+vBind.z*vec2(.497,-.63);
   float ox=texture2D(grit,local*.101).r;
   float chip=texture2D(grit,local*.723).r;
   float scratch=texture2D(grit,local*vec2(.106,2.54)).r;
   float corrode=smoothstep(.55,.78,ox*.63+chip*.37);
   vec3 tint=diffuseColor.rgb;
   tint*=.48+.38*chip+.44*ox;
   tint=mix(tint,vec3(.11,.028,.012),corrode*.69);
   tint+=vec3(.215,.195,.186)*smoothstep(.72,.86,scratch*.63+chip*.37);
   diffuseColor.rgb=tint;
  `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
   #include <emissivemap_fragment>
   vec3 furnace=mix(vec3(1.,.112,.008),vec3(1.,.56,.094),heat);
   totalEmissiveRadiance+=furnace*vPower*circuit;
  `
        )
        .replace(
          '#include <opaque_fragment>',
          `
   float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   outgoingLight+=vec3(.074,.096,.13)*edge;
   #include <opaque_fragment>
  `
        )
  }
  const suit = new T.SkinnedMesh(shell, mat)
  suit.name = 'Warden'
  suit.bind(body.skeleton, body.bindMatrix)
  suit.boundingSphere = new T.Sphere(V(0, 1, 0), 1.91)
  suit.castShadow = suit.receiveShadow = true
  body.parent.add(suit)
  return (time, charge, hit, dead) => {
    heat.value = charge
    circuit.value =
      (0.85 + 0.085 * Math.sin(5 * time) + charge * (0.83 + 0.24 * Math.sin(28 * time))) *
      (1 - T.MathUtils.smoothstep(dead, 0, 0.55))
    mat.emissive.setRGB(0.22 * hit, 0.012 * hit, 0)
  }
}
