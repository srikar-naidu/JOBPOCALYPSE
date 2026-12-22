import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { PI, sin, cos, max, min, pow } = Math
const V = T.Vector3,
  UP = new V(0, 1, 0),
  TAU = 2 * PI
const saturate = x => max(0, min(1, x))
const smooth = x => saturate(x) ** 2 * (3 - 2 * saturate(x))
const glow = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }

// Merge static hull parts together; only rotors and emissive lights use separate draw calls.
function batch(parent, material) {
  const parts = []
  function add(shape, color) {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.deleteAttribute('uv')
    const colors = new Float32Array(g.attributes.position.count * 3)
    const shade = new T.Color(color)
    for (let i = 0; i < colors.length; i += 3) shade.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g)
  }
  function box(x, y, z, w, h, d, color, angle = 0) {
    add(new T.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z), color)
  }
  function rod(x, y, z, X, Y, Z, r, color, end = r, segments = 8) {
    const a = new V(x, y, z),
      axis = new V(X, Y, Z).sub(a)
    const g = new T.CylinderGeometry(end, r, axis.length(), segments)
    a.addScaledVector(axis, 0.5)
    add(g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, axis.normalize())).translate(...a), color)
  }
  function quad(a, b, c, d, color) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
    g.computeVertexNormals()
    add(g, color)
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    parent.add(mesh)
    parts.forEach(g => g.dispose())
    return mesh
  }
  return { add, box, rod, quad, finish }
}

function halo(parent, map, x, y, z, color, size) {
  const s = new T.Sprite(new T.SpriteMaterial({ ...glow, map, color }))
  s.position.set(x, y, z)
  s.scale.setScalar(size)
  parent.add(s)
  return s
}

// Aircraft nose points along local +X. Lofted cross-sections shape the fuselage
// and define shared vertices for the cockpit windshield.
function helicopter(parent, shine) {
  const airframe = new T.Group()
  parent.add(airframe)
  const paint = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 27,
    specular: 0x434a54,
    side: T.DoubleSide,
  })
  const signal = new T.MeshBasicMaterial({ vertexColors: true })
  const hull = batch(airframe, paint),
    lamps = batch(airframe, signal)
  const { box, rod, quad } = hull
  const gray = 0x465661,
    charcoal = 0x233440,
    rubber = 0x101821,
    alloy = 0x82919a
  const ivory = 0xd4e1df,
    orange = 0xf54b20,
    glass = 0x18394a
  const frames = [
    // [X offset along hull, center Y, half-height, half-width]
    [-8.05, 1.05, 0.14, 0.12],
    [-7.45, 0.99, 0.22, 0.21],
    [-6.85, 0.89, 0.24, 0.23],
    [-6.52, 0.83, 0.26, 0.24],
    [-6.22, 0.78, 0.28, 0.26],
    [-3.1, 0.42, 0.49, 0.48],
    [-2.46, 0.21, 0.76, 0.76],
    [-1.69, 0.06, 1.02, 1.07],
    [-1.12, 0, 1.11, 1.2],
    [1.32, 0, 1.11, 1.2],
    [2.25, 0, 1.08, 1.15],
    [3.29, -0.28, 0.65, 0.84],
    [3.73, -0.42, 0.39, 0.61],
    [3.95, -0.43, 0.17, 0.27],
    [4, -0.43, 0.07, 0.07],
  ]
  const profile = [
    [-0.65, 1],
    [0.65, 1],
    [0.94, 0.76],
    [1, 0.09],
    [0.96, -0.63],
    [0.68, -0.93],
    [0.4, -1],
    [-0.4, -1],
    [-0.68, -0.93],
    [-0.96, -0.63],
    [-1, 0.09],
    [-0.94, 0.76],
  ]
  const rings = frames.map(([x, y, h, w]) => profile.map(([z, v]) => [x, y + h * v, z * w]))
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < profile.length; j++) {
      const k = (j + 1) % profile.length
      let color = j >= 4 && j <= 8 ? charcoal : gray
      if (i === 1 || i === 3 || i === 7) color = orange
      if (i === 2 || i === 9) color = ivory
      if (i === 10 && (j <= 2 || j >= 10)) color = j === 0 ? 0x346177 : glass
      if (i === 9 && (j === 2 || j === 10)) color = glass
      quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], color)
    }
  }
  for (const i of [9, 10, 11]) {
    for (const j of [0, 1, 2, 10, 11]) rod(...rings[i][j], ...rings[i][(j + 1) % 12], 0.037, charcoal)
  }
  for (const j of [0, 1, 3, 10]) rod(...rings[10][j], ...rings[11][j], 0.036, charcoal)
  rod(2.24, 1.09, 0, 3.31, 0.375, 0, 0.041, charcoal)
  // Twin turbine nacelles, exhaust pipes, side doors, and shock-absorbing landing skids.
  for (const s of [-1, 1]) {
    const z = 0.66 * s
    rod(-1.75, 1.11, z, 1.29, 1.23, z, 0.41, gray, 0.38, 16)
    rod(1.3, 1.23, z, 1.44, 1.23, z, 0.38, alloy, 0.34, 16)
    rod(1.441, 1.23, z, 1.46, 1.23, z, 0.31, rubber, 0.31, 16)
    rod(1.46, 1.23, z, 1.52, 1.23, z, 0.096, charcoal, 0.036)
    rod(-1.57, 1.12, z, -2.27, 1.08, z * 1.16, 0.33, charcoal, 0.29, 14)
    rod(-2.27, 1.08, z * 1.16, -2.43, 1.07, z * 1.18, 0.3, alloy, 0.31, 14)
    rod(-2.43, 1.07, z * 1.18, -2.46, 1.07, z * 1.18, 0.26, rubber, 0.26, 14)
    for (let j = 0; j < 7; j++) box(-1.3 + j * 0.128, 1.15, 1.064 * s, 0.073, 0.28, 0.031, rubber, -0.12)
    box(0.08, -0.06, 1.174 * s, 2.38, 1.82, 0.108, charcoal)
    box(0.08, -0.06, 1.237 * s, 2.27, 1.71, 0.033, gray)
    box(0.08, 0.38, 1.258 * s, 2.09, 0.697, 0.023, rubber)
    for (const i of [-1, 1]) box(0.08 + i * 0.518, 0.38, 1.277 * s, 0.93, 0.58, 0.021, glass)
    box(0.08, -0.431, 1.258 * s, 0.72, 0.72, 0.025, orange)
    box(0.08, -0.431, 1.278 * s, 0.555, 0.178, 0.018, ivory)
    box(0.08, -0.431, 1.279 * s, 0.178, 0.555, 0.018, ivory)
    box(0.93, -0.175, 1.273 * s, 0.23, 0.05, 0.042, rubber)
    box(-0.5, 0.87, 1.174 * s, 3.23, 0.078, 0.073, charcoal)
    box(1.786, -0.555, 1.116 * s, 0.612, 0.194, 0.066, charcoal)
    lamps.box(1.786, -0.555, 1.159 * s, 0.49, 0.045, 0.02, 0xaeffed)
    rod(-1.79, -0.56, 0.84 * s, -1.23, -1.28, 1.52 * s, 0.084, alloy)
    rod(-1.23, -0.33, 1.11 * s, -1.23, -1.33, 1.52 * s, 0.128, charcoal)
    rod(-1.23, -1.34, 1.36 * s, -1.23, -1.34, 1.67 * s, 0.39, rubber, 0.39, 20)
    rod(-1.23, -1.34, 1.681 * s, -1.23, -1.34, 1.69 * s, 0.205, alloy, 0.205, 16)
    rod(-1.23, -1.34, 1.694 * s, -1.23, -1.34, 1.723 * s, 0.12, charcoal)
    // Tailplane fins, radio antennas, and cable-strike cutters.
    box(-6.73, 1.04, 0.98 * s, 0.82, 0.08, 1.87, gray, 0.08)
    box(-6.73, 1.04, 1.92 * s, 0.82, 0.085, 0.24, orange, 0.08)
    rod(1.94, 0.94, 0.76 * s, 2.52, 1.42, 0.83 * s, 0.035, charcoal)
    rod(3.41, -0.43, 0.65 * s, 4.42, -0.57, 0.82 * s, 0.026, rubber)
    const color = s === 1 ? 0x37ffaf : 0xff3120
    lamps.box(-6.74, 1.04, 2.06 * s, 0.18, 0.1, 0.11, color)
    halo(airframe, shine, -6.74, 1.04, 2.08 * s, color, 0.91)
  }
  rod(2.71, -0.86, 0, 2.85, -1.49, 0, 0.09, alloy)
  rod(2.85, -1.48, -0.17, 2.85, -1.48, 0.17, 0.26, rubber, 0.26, 16)
  rod(2.85, -1.48, -0.18, 2.85, -1.48, 0.18, 0.122, alloy)
  box(-7.71, 1.66, 0, 0.79, 2.81, 0.156, gray, 0.36)
  box(-8.09, 2.71, 0, 0.81, 0.56, 0.165, orange, 0.36)
  box(-7.92, 2.23, 0, 0.815, 0.18, 0.17, ivory, 0.36)
  rod(-7.99, 2.35, -0.18, -7.99, 2.35, 0.35, 0.15, rubber)
  lamps.box(-8.22, 3.039, 0, 0.16, 0.13, 0.14, 0xff3d24)
  const strobe = halo(airframe, shine, -8.22, 3.12, 0, 0xff2717, 2.12)
  rod(0, 1, 0, 0, 1.74, 0, 0.76, gray, 0.47, 12)
  rod(0, 1.74, 0, 0, 2.32, 0, 0.15, alloy)
  rod(0, 1.99, 0, 0, 2.11, 0, 0.48, charcoal)
  for (const s of [-1, 1]) {
    rod(s * 0.42, 1.33, 0.16, s * 0.24, 2.1, 0.19, 0.058, rubber)
    rod(s * 0.42, 1.33, -0.16, s * 0.24, 2.1, -0.19, 0.058, rubber)
  }
  // Chin-mounted rescue spotlight and compact hoist housing.
  const lampOrigin = new V(2.08, -1.357, 0.575)
  box(2.08, -1.05, 0.575, 0.59, 0.22, 0.52, charcoal)
  rod(2.08, -1.1, 0.575, ...lampOrigin, 0.218, rubber, 0.23, 16)
  lamps.rod(...lampOrigin, 2.08, -1.389, 0.575, 0.196, 0xf2ffff, 0.196, 16)
  halo(airframe, shine, 2.08, -1.415, 0.575, 0xd7faff, 2.69)
  rod(1.16, 0.92, 1.08, 1.16, 0.92, 1.87, 0.119, charcoal)
  rod(0.87, 0.87, 1.81, 1.44, 0.87, 1.81, 0.188, orange)
  // Detail the belly carefully since players look straight up at it from the evac ring.
  // Includes cargo hatch, intake vents, downward camera pod, and tie-down rails.
  box(-0.05, -1.082, 0, 2.18, 0.119, 1.42, rubber)
  box(-0.05, -1.145, 0, 2.04, 0.053, 1.31, gray)
  box(-0.084, -1.18, 0, 0.941, 0.026, 0.941, orange)
  box(-0.084, -1.199, 0, 0.756, 0.025, 0.248, ivory)
  box(-0.084, -1.201, 0, 0.248, 0.025, 0.756, ivory)
  box(0.84, -1.184, 0, 0.306, 0.093, 0.88, rubber)
  for (let i = 0; i < 8; i++) box(0.84, -1.237, 0.36 - i * 0.102, 0.295, 0.042, 0.041, gray)
  for (const s of [-1, 1]) {
    rod(-1.54, -1.093, 0.731 * s, 1.41, -1.093, 0.731 * s, 0.049, alloy)
    for (let i = 0; i < 5; i++) {
      box(-1.38 + i * 0.65, -1.046, 0.73 * s, 0.12, 0.195, 0.121, charcoal)
      box(-0.93 + i * 0.42, -1.184, 0.589 * s, 0.056, 0.031, 0.056, alloy)
    }
    box(-1.43, -0.97, 0.45 * s, 0.27, 0.12, 0.256, rubber, 0.23)
    lamps.box(-1.43, -1.033, 0.45 * s, 0.082, 0.053, 0.177, 0xbcfff6, 0.23)
    rod(-2.51, -0.47, 0.15 * s, -5.27, 0.286, 0.149 * s, 0.032, alloy)
  }
  hull.add(new T.SphereGeometry(0.198, 12, 8).translate(1.73, -1.113, -0.497), charcoal)
  rod(1.73, -1.277, -0.497, 1.73, -1.334, -0.497, 0.118, alloy)
  rod(1.73, -1.334, -0.497, 1.73, -1.349, -0.497, 0.089, glass)
  hull.finish()
  lamps.finish()
  const blades = batch(airframe, paint)
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2
    for (const [x, w, d, col] of [
      [0.45, 0.9, 0.13, alloy],
      [3.86, 6.14, 0.36, rubber],
      [6.67, 0.23, 0.37, 0xf6b02f],
    ]) {
      blades.add(new T.BoxGeometry(w, x > 6 ? 0.076 : 0.069, d).translate(x, 0, 0).rotateY(a), col)
    }
  }
  const rotor = blades.finish()
  rotor.position.y = 2.292
  const tailParts = batch(airframe, paint)
  for (let i = 0; i < 4; i++) {
    for (const [x, w, col] of [
      [0.602, 1.201, rubber],
      [1.192, 0.115, ivory],
    ]) {
      tailParts.add(new T.BoxGeometry(w, 0.145, 0.05).translate(x, 0, 0).rotateZ((i * PI) / 2), col)
    }
  }
  const tail = tailParts.finish()
  tail.position.set(-7.99, 2.35, 0.357)
  // Semi-transparent motion blur arcs keep spinning rotors readable at low FPS.
  const sectors = []
  for (let i = 0; i < 4; i++) {
    const g = new T.RingGeometry(0.9, 6.92, 16, 1, (i * PI) / 2 - 0.85, 0.85).rotateX(-PI / 2)
    const rgba = new Float32Array(g.attributes.position.count * 4).fill(1)
    for (let j = 0; j < g.attributes.position.count; j++) rgba[j * 4 + 3] = ((j % 17) / 16) ** 1.4
    g.setAttribute('color', new T.BufferAttribute(rgba, 4))
    sectors.push(g)
  }
  const blur = new T.Mesh(
    mergeGeometries(sectors),
    new T.MeshBasicMaterial({
      color: 0x152434,
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0.37,
    })
  )
  rotor.add(blur)
  return { airframe, rotor, tail, strobe, lampOrigin }
}

// Smoothly fade the spotlight beam toward its outer edges and far tip without adding
// extra dynamic lights or custom arena shader variants.
function beam(parent, top, base, color, column = false) {
  const mesh = new T.Mesh(
    new T.CylinderGeometry(top, base, 1, 44, 1, true).translate(0, 0.5, 0),
    new T.ShaderMaterial({
      ...glow,
      uniforms: { tint: { value: new T.Color(color) }, strength: { value: 1 }, column: { value: column } },
      vertexShader: `
        varying float facing, height, range;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          facing=dot(normalize(normalMatrix*normal),-normalize(p.xyz));
          height=position.y;
          range=length(p.xyz);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        varying float facing, height, range;
        uniform vec3 tint;
        uniform float strength;
        uniform bool column;
        void main(){
          float a=pow(clamp(facing,0.,1.),column ? 1.8 : 1.18)*smoothstep(.75,2.7,range);
          float density=column ? pow(1.-height,1.42) : .28+.72*pow(height,2.);
          gl_FragColor=vec4(tint,a*density*strength);
          #include <colorspace_fragment>
        }`,
    })
  )
  parent.add(mesh)
  return mesh
}

function groundWash(parent, map, size, tint) {
  const m = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({ ...glow, map, color: tint })
  )
  m.rotation.x = -PI / 2
  m.position.y = 0.019
  parent.add(m)
  return m
}

// Signal flares spawn rising smoke puffs and glowing embers in a single instanced draw call.
// Rotor downwash gradually pushes the smoke outward.
function smoke(parent, locations) {
  const g = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(1, 1)
  g.setIndex(plane.index)
  g.setAttribute('position', plane.attributes.position)
  const data = []
  for (const [x, z] of locations) {
    for (let i = 0; i < 42; i++) data.push(x, z, i * 3.771 + x, i < 21 ? 0 : 1)
  }
  g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(data), 4))
  g.instanceCount = data.length / 4
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      ...glow,
      uniforms: { time: { value: 0 }, wash: { value: 0 } },
      vertexShader: `
      attribute vec4 seed;
      uniform float time, wash;
      varying vec2 uv0;
      varying float age, spark, phase;
      void main(){
        spark=seed.w;
        phase=seed.z;
        age=fract(.65*phase+time*(.34+.055*sin(phase)+.47*spark));
        float rise=age*(3.52-2.27*wash)*(1.+.13*sin(phase));
        vec3 p=vec3(seed.x,.26+rise,seed.y);
        p.xz+=age*(vec2(.73,.18)+vec2(cos(phase+time),sin(.8*phase-time))*(.25+.57*spark));
        p.xz+=seed.xy*age*age*wash*1.25;
        vec4 v=modelViewMatrix*vec4(p,1.);
        float size=mix(.34+age*2.35,.061+.019*cos(phase),spark);
        v.xy+=position.xy*size*vec2(1.,1.+spark*1.9);
        gl_Position=projectionMatrix*v;
        uv0=position.xy*2.;
      }`,
      fragmentShader: `
      uniform float time;
      varying vec2 uv0;
      varying float age, spark, phase;
      void main(){
        float swirl=sin(uv0.y*7.+phase-time)*cos(uv0.x*8.-time+phase);
        float f=max(0.,1.-length(uv0)+.16*swirl*(1.-spark));
        float a=f*f*(1.-age)*(1.-age)*mix(.34,2.,spark);
        vec3 color=mix(vec3(.08,.94,.87), vec3(.77,.90,.96),age+spark*.53);
        gl_FragColor=vec4(color,a);
      }`,
    })
  )
  m.frustumCulled = false
  parent.add(m)
  return m.material.uniforms
}

function beacon(parent, shine) {
  const site = new T.Group()
  site.position.z = -12
  parent.add(site)
  const white = 0xd4fffa,
    teal = 0x19ffdd
  const b = batch(site, new T.MeshBasicMaterial({ vertexColors: true }))
  const ring = (r, w, start, length, c) =>
    b.add(
      new T.RingGeometry(r - w, r, max(4, Math.ceil(length * 22)), 1, start, length)
        .rotateX(-PI / 2)
        .translate(0, 0.027, 0),
      c
    )
  ring(2.85, 0.055, 0, TAU, teal)
  for (let i = 0; i < 64; i++)
    ring(2.74, i % 4 === 0 ? 0.169 : 0.069, (i * TAU) / 64, 0.027, i % 4 === 0 ? white : teal)
  for (let i = 0; i < 4; i++) ring(2.915, 0.11, (i * PI) / 2 - 0.138, 0.276, white)
  const sites = [
    [2.59, 0.335],
    [-2.59, 0.335],
    [0, -2.61],
  ]
  const flares = []
  for (const [x, z] of sites) {
    b.rod(x, 0, z, x, 0.056, z, 0.164, 0x243343, 0.14)
    b.rod(x, 0.056, z, x, 0.247, z, 0.082, 0xee582b)
    b.rod(x, 0.118, z, x, 0.17, z, 0.084, 0xd7d9d2)
    b.rod(x, 0.245, z, x, 0.37, z, 0.073, white, 0.034)
    const flame = halo(site, shine, x, 0.405, z, teal, 1.72)
    flares.push(flame)
    const base = groundWash(site, shine, 2.83, teal)
    base.position.set(x, 0.023, z)
  }
  b.finish()
  const pulse = new T.Mesh(
    new T.RingGeometry(0.985, 1, 96).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ ...glow, color: teal })
  )
  pulse.position.y = 0.03
  site.add(pulse)
  groundWash(site, shine, 9.3, teal).material.opacity = 0.49
  const ball = halo(site, shine, 0, 0.33, 0, teal, 4.27)
  const vapor = smoke(site, sites)
  const plume = beam(site, 0.9, 0.57, teal, true)
  const ray = beam(site, 0.086, 0.055, white, true)
  return { site, pulse, ball, flares, vapor, plume, ray }
}

export class Extraction {
  constructor(scene, shine) {
    this.root = new T.Group()
    this.root.name = 'Rescue'
    scene.add(this.root)
    this.craft = helicopter(this.root, shine)
    this.beacon = beacon(this.root, shine)
    this.search = beam(this.root, 0.13, 2.11, 0xd6f6ff)
    this.pool = groundWash(this.root, shine, 6.37, 0xc0eaff)
    this.axis = new V()
    this.reset()
  }

  reset() {
    this.root.visible = false
    this.arrival = 0
    this.departure = 0
  }

  update(dt, progress, time, active, won) {
    if (won) this.departure += dt
    this.root.visible = (active || won) && this.departure < 7
    if (!this.root.visible) return
    this.arrival += dt
    const { airframe, rotor, tail, strobe, lampOrigin } = this.craft
    const arrive = smooth(this.arrival / 3.45),
      lift = smooth(this.departure / 2.5)
    const near = won ? 1 : smooth(progress)
    const fly = this.departure ** 2
    // Fly in above the dock crane, hold altitude until the tail clears the gantry,
    // then bank over the eastern watchtower on exit.
    const descent = smooth((near - 0.12) / 0.88)
    airframe.position.set(
      -5.48 + 3.86 * arrive + 1.98 * near + 0.36 * sin(time * 0.89) + fly * 1.69,
      18.83 - 3.07 * arrive - 6.38 * descent + 0.18 * cos(time * 1.75) + lift * 7.9 + fly * 0.52,
      -30 + 8.45 * arrive + 8.39 * near + 0.26 * cos(time * 0.65) - fly * 0.62
    )
    airframe.rotation.set(
      0.052 * sin(time * 1.3) + 0.21 * lift,
      -0.61 + 0.27 * arrive + 0.16 * near + 0.06 * sin(time * 0.49) + 0.71 * lift,
      -0.073 * (1 - arrive) + 0.024 * cos(time * 1.52) - 0.165 * lift,
      'YXZ'
    )
    rotor.rotation.y = time * TAU * 4.75
    tail.rotation.z = -time * TAU * 22.2
    strobe.material.opacity = pow(0.5 + 0.5 * cos(time * 6.2), 16)
    const { site, pulse, ball, flares, vapor, plume, ray } = this.beacon
    site.visible = !won
    if (!won) {
      const scan = (this.arrival * 0.72) % 1
      pulse.scale.setScalar(0.32 + 2.49 * scan)
      pulse.material.opacity = sin(PI * scan) * 0.97
      ball.material.opacity = 0.61 + 0.23 * sin(time * 5.2)
      vapor.time.value = time
      vapor.wash.value = near
      for (let i = 0; i < flares.length; i++) {
        const flicker = 0.86 + 0.115 * sin(time * 22.3 + i * 8.46)
        flares[i].scale.set(1.7 * flicker, 2.3 * flicker, 1)
      }
      plume.scale.y = 10.6 - 1.6 * near
      ray.scale.y = plume.scale.y
      plume.material.uniforms.strength.value = 0.41 + 0.095 * sin(time * 4)
      ray.material.uniforms.strength.value = 0.65 + 0.26 * sin(time * 4)
    }
    // Track the searchlight cone from the animated nose mount, sweeping a wide arc
    // before locking onto the extraction pad.
    const scan = 2.19 - 1.96 * near
    this.search.position.set(scan * sin(time * 1.26), 0.018, -12 + scan * cos(time * 1.64))
    this.pool.position.copy(this.search.position)
    this.axis.copy(lampOrigin).applyQuaternion(airframe.quaternion).add(airframe.position)
    this.axis.sub(this.search.position)
    this.search.scale.y = this.axis.length()
    this.search.quaternion.setFromUnitVectors(UP, this.axis.normalize())
    this.search.material.uniforms.strength.value = 0.88 * (1 - lift)
    this.pool.material.opacity = 0.56 * (1 - lift)
  }
}
