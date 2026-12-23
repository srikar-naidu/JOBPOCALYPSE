import { guns } from './weapons.js'
import { buildOfficeWeapon } from './office-weapons.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Viewmodel coordinates are measured in centimeters: the weapon receiver sits at
// the origin and the barrel points along -Z.
const PI = Math.PI,
  TAU = 2 * PI,
  sin = Math.sin,
  cos = Math.cos
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep,
  clamp = T.MathUtils.clamp
const black = 0x11151c,
  rubber = 0x1e222b,
  steel = 0x333944,
  grey = 0x55606a
const red = 0xda3920,
  ivory = 0xd9d8cd,
  silver = 0x989d9e,
  amber = 0xe9a031,
  cyan = 0x65f9ff
const vec = (x, y, z) => new T.Vector3(x, y, z)
const graphite = 0x484947,
  brass = 0xc39144

// Procedural brushed-metal grain in object space so wear marks stay crisp and
// locked to the gun geometry during reloads and inspection.
function grainTexture() {
  const size = 512,
    data = new Uint8Array(size * size)
  let state = 2384
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < data.length; i++) data[i] = 184 + 71 * random()
  for (let i = 0; i < 1200; i++) {
    let x = random() * size,
      y = random() * size
    const length = 2 + random() ** 4 * 54,
      angle = random() * PI,
      shade = random() > 0.5 ? 125 : 255
    for (let j = 0; j < length; j++) {
      data[(x & 511) + (y & 511) * size] = shade
      x += cos(angle)
      y += sin(angle)
    }
  }
  const texture = new T.DataTexture(data, size, size, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = texture.needsUpdate = true
  return texture
}

// Tileable hydro-dipped camo pattern mapped to receiver coordinates while leaving
// brass, glass, rubber, and hardware unpainted.
function roseFilm() {
  const c = document.createElement('canvas')
  const size = 512
  c.width = c.height = size
  const ctx = c.getContext('2d')
  let seed = 1932
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  ctx.fillStyle = '#e36c9f'
  ctx.fillRect(0, 0, size, size)
  for (const ink of ['#ad305e', '#f593b5', '#fde2db', '#cf417d']) {
    ctx.fillStyle = ink
    for (let i = 0; i < 36; i++) {
      const path = new Path2D()
      const x = roll() * size,
        y = roll() * size
      const w = 12 + roll() ** 2 * 112
      path.moveTo(x, y)
      path.bezierCurveTo(x + w * 0.5, y - w * 0.7, x + w * 0.8, y + w * 0.1, x + w, y - w * 0.5)
      path.bezierCurveTo(x + w * 0.6, y + w * 0.35, x + w * 0.4, y - w * 0.3, x, y)
      for (const u of [-size, 0])
        for (const v of [-size, 0, size]) {
          ctx.setTransform(1, 0, 0, 1, u, v)
          ctx.fill(path)
        }
    }
  }
  const film = new T.CanvasTexture(c)
  film.colorSpace = T.SRGBColorSpace
  film.wrapS = film.wrapT = T.RepeatWrapping
  return film
}

function finish(grain, fabric, lighting, rose) {
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: fabric ? 0x111215 : 0x42464b,
    shininess: fabric ? 16 : 94,
    map: grain,
  })
  if (rose) mat.defines = { RECEIVER: 1 }
  mat.onBeforeCompile = shader => {
    if (rose) {
      shader.uniforms.rose = rose
      shader.uniforms.film = { value: rose.film }
    }
    shader.uniforms.harbor = lighting
    shader.uniforms.isFabric = { value: fabric }
    shader.vertexShader =
      `attribute float bevel; varying float edgeMask;
      #ifdef RECEIVER
        attribute float paint;
        varying float coat;
        varying vec2 wrapUv;
      #endif
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        edgeMask = bevel;
        #ifdef RECEIVER
          coat = paint;
          wrapUv = (position.zy+vec2(.48,-.77)*position.x)/13.;
        #endif
      `
      )
    shader.fragmentShader =
      `
      varying float edgeMask;
      uniform bool isFabric;
      uniform bool harbor;
      #ifdef RECEIVER
        uniform bool rose;
        uniform sampler2D film;
        varying float coat;
        varying vec2 wrapUv;
      #endif
    ` + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <map_fragment>',
        `
      #include <color_fragment>
      float wear = texture2D(map, vMapUv).r;
      float grit = texture2D(map, vMapUv*.41).r;
      float chips = edgeMask * (1.-smoothstep(.59,.79,grit));
      #ifdef RECEIVER
        if (rose) {
          vec3 enamel = texture2D(film,wrapUv).rgb;
          if (coat > .01) diffuseColor.rgb = enamel*(.16+.78*coat);
          diffuseColor.rgb += vec3(.45,.25,.16)*smoothstep(.93,.99,wear)*coat;
        }
      #endif
      if (isFabric) {
        vec2 weave = sin(520.*vMapUv);
        float visibility = 1.-smoothstep(.0012,.006,length(fwidth(vMapUv)));
        diffuseColor.rgb *= .76+(wear-.87)*1.31+weave.x*weave.y*visibility*.43;
      } else {
        diffuseColor.rgb *= 1.+(wear-.87)*1.13+(grit-.87)*.44;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.39,.42,.46),chips*.6);
      }
    `
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 viewDir = normalize(vViewPosition);
      float edge = 1.0 - abs(dot(normal,viewDir));
      if (isFabric) {
        outgoingLight += vec3(.028,.03,.033)*pow(edge,3.);
      } else {
        // Fake metallic reflections with a sky band and two narrow light strips across
        // weapon bevels—no costly environment-map pass needed.
        vec3 r = reflect(-viewDir,normal);
        float sky = smoothstep(-.13,.34,r.y);
        float strip = pow(max(0.,1.-abs(r.y+r.x*.27-.34)),26.);
        float glint = pow(max(0.,1.-abs(r.x-r.z*.32+.38)),33.);
        vec3 rim = harbor ? vec3(.07,.53,.72) : vec3(.67,.35,.17);
        vec3 env = vec3(.16,.27,.39)*sky*.23 + rim*strip*.33 + vec3(.27,.34,.45)*glint;
        float fresnel = .14+pow(edge,3.)+edgeMask*.51+chips*.36;
        outgoingLight += env*fresnel*clamp(wear*1.42-.26,.14,1.3);
      }
      #include <opaque_fragment>
    `
      )
  }
  return mat
}

// Merge each rigid sub-assembly into one vertex-colored mesh with baked UVs and highlights.
class Part {
  constructor(material) {
    this.material = material
    this.pieces = []
  }
  add(g, color, x, y, z, rx = 0, ry = 0, rz = 0, edges = false) {
    if (g.index) g = g.toNonIndexed()
    const { position, normal, uv } = g.attributes
    const count = position.count,
      colors = new Float32Array(count * 3),
      bevel = new Float32Array(count)
    const base = new T.Color(color)
    for (let i = 0; i < count; i++) {
      const a = Math.abs(normal.getX(i)),
        b = Math.abs(normal.getY(i)),
        c = Math.abs(normal.getZ(i))
      bevel[i] = edges ? clamp((1 - Math.max(a, b, c)) * 3.5, 0, 1) : 0
      const highlight = bevel[i] * 0.028
      const ao = 1 - 0.16 * Math.max(0, -normal.getY(i))
      colors[3 * i] = base.r * ao + highlight
      colors[3 * i + 1] = base.g * ao + highlight
      colors[3 * i + 2] = base.b * ao + highlight
    }
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)))
    g.translate(x, y, z)
    for (let i = 0; i < count; i++) {
      const u = position.getX(i),
        v = position.getY(i),
        w = position.getZ(i)
      uv.setXY(i, (u + 0.84 * w) / 18, (v + 0.37 * w - 0.39 * u) / 18)
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    g.setAttribute('bevel', new T.BufferAttribute(bevel, 1))
    if (this.material.defines?.RECEIVER) {
      const coat = color === graphite ? 1 : color === steel ? 0.38 : color === rubber ? 0.12 : 0
      g.setAttribute('paint', new T.BufferAttribute(new Float32Array(count).fill(coat), 1))
    }
    this.pieces.push(g)
  }
  box(c, x, y, z, w, h, d, r = 0.06, rx, ry, rz) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    this.add(g, c, x, y, z, rx, ry, rz, !!r)
  }
  cyl(c, x, y, z, radius, length, axis = 'z', n = 16, endRadius = radius, spin = 0) {
    const g = new T.CylinderGeometry(endRadius, radius, length, n)
    if (spin) g.rotateY(spin)
    this.add(g, c, x, y, z, axis === 'z' ? PI / 2 : 0, 0, axis === 'x' ? -PI / 2 : 0)
  }
  join(c, a, b, r1, r2 = r1, segments = 14) {
    const start = vec(...a),
      end = vec(...b),
      axis = end.clone().sub(start)
    const g = new T.CylinderGeometry(r2, r1, axis.length(), segments)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), axis.normalize()))
    this.add(g, c, ...start.lerp(end, 0.5).toArray())
  }
  pad(c, x, y, z, w, h, d, rx, ry, rz) {
    const g = new T.SphereGeometry(1, 12, 8)
    g.scale(w, h, d)
    this.add(g, c, x, y, z, rx, ry, rz)
  }
  build(parent) {
    const mesh = new T.Mesh(mergeGeometries(this.pieces), this.material)
    this.pieces.length = 0
    parent.add(mesh)
    return mesh
  }
}

function hexBolt(p, x, y, z, r = 0.31) {
  p.cyl(black, x, y, z, r * 1.35, 0.08, 'x', 12)
  p.cyl(grey, x - 0.04, y, z, r, 0.085, 'x', 12)
  p.cyl(black, x - 0.088, y, z, r * 0.52, 0.02, 'x', 6)
}

function rail(p, y, z, n) {
  p.box(black, 0, y - 0.18, z + (n - 1) * 0.52, 2.45, 0.4, n * 1.04, 0.05)
  for (let i = 0; i < n; i++) {
    p.box(steel, 0, y + 0.105, z + i * 1.04, 2.85, 0.29, 0.62, 0.082)
  }
}

// Keep the center of the reflex lens transparent, pushing tint and glare toward
// the outer rim as the player aligns their aim.
function coatedGlass(grain, harbor, scope = false) {
  return new T.ShaderMaterial({
    defines: scope ? { SCOPE: 1 } : {},
    transparent: true,
    depthWrite: false,
    uniforms: { grain: { value: grain }, harbor, aim: { value: 0 } },
    vertexShader: `
      varying vec2 plane;
      varying float tilt;
      void main() {
        vec4 eye = modelViewMatrix*vec4(position,1.);
        #ifdef SCOPE
          plane = position.xy/3.66;
        #else
          plane = position.xy/vec2(3.82,3.01);
        #endif
        tilt = dot(normalize(eye.xyz), normalize(modelViewMatrix[0].xyz));
        gl_Position = projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 plane;
      varying float tilt;
      uniform bool harbor;
      uniform sampler2D grain;
      uniform float aim;
      void main() {
        float side = max(abs(plane.x),abs(plane.y));
        float edge = smoothstep(.5,1.04,side);
        float dust = 1.-smoothstep(.42,.75,texture2D(grain,plane*.47).r);
        float flare = 1.-smoothstep(.03,.24,abs(plane.y-plane.x*.61+tilt*1.72-.93));
        float slant = 1.-smoothstep(.0,.11,abs(plane.x+plane.y*.64+tilt*1.2-.91));
        float transmission = 1.-aim*.8;
        vec3 tint = mix(vec3(.018,.059,.11),vec3(.039,.25,.32),edge);
        vec3 sky = harbor ? vec3(.29,.55,.95) : vec3(.87,.41,.13);
        vec3 coat = mix(tint,sky,clamp(flare*.92+slant*.43,0.,1.));
        float opacity = .036+.155*edge+transmission*(.085+.26*flare+.122*slant+.17*dust);
        #ifdef SCOPE
          float rim = smoothstep(.5,1.,length(plane));
          float reflection = smoothstep(-.16,.41,plane.y + tilt*1.65 + plane.x*.29);
          coat = mix(vec3(.006,.009,.017), vec3(.039,.145,.154), reflection);
          coat += vec3(.29,.33,.41)*flare + vec3(.36,.14,.08)*slant;
          opacity = mix(.77+.21*rim, .026+.14*rim, aim);
        #endif
        gl_FragColor=vec4(coat,opacity);
        #include <colorspace_fragment>
      }`,
  })
}

const aperture = 5.15,
  objectiveZ = -4

// Tapered scope tube with beveled end rings; the front objective sets the visible
// aperture even when viewed through the narrower eyepiece.
function hybridOptic(group, mats) {
  const height = 9.54
  const optic = new T.Group()
  optic.position.y = height
  group.add(optic)
  const tube = new Part(mats.metal)
  const turn = (color, section) => {
    const profile = [...section, section[0]].map(([r, z]) => new T.Vector2(r, z))
    tube.add(new T.LatheGeometry(profile, 80), color, 0, 0, 0, PI / 2)
  }
  turn(black, [
    [aperture, objectiveZ],
    [5.66, -4],
    [5.78, -3.72],
    [5.76, -1.96],
    [4.6, 0.77],
    [4.49, 3.1],
    [4.31, 3.35],
    [3.71, 3.35],
    [3.63, 3.18],
  ])
  turn(graphite, [
    [5.38, -3.68],
    [5.86, -3.68],
    [5.86, -1.83],
    [4.56, 1.12],
    [4.12, 0.53],
  ])
  turn(rubber, [
    [4.29, 0.72],
    [4.72, 0.72],
    [4.72, 2.64],
    [4.32, 2.88],
  ])
  turn(steel, [
    [4.19, 2.82],
    [4.53, 2.82],
    [4.53, 3.12],
    [4.25, 3.23],
  ])
  turn(grey, [
    [3.74, 3.25],
    [3.87, 3.25],
    [3.87, 3.38],
    [3.8, 3.4],
  ])
  turn(0x171717, [
    [3.97, 3.29],
    [4.23, 3.29],
    [4.22, 3.42],
    [4.03, 3.42],
  ])
  for (let i = 0; i < 80; i++) {
    const a = (i * TAU) / 80
    tube.box(black, 4.74 * sin(a), 4.74 * cos(a), 1.75, 0.19, 0.14, 1.36, 0, 0, 0, -a)
    if (i % 5 === 0)
      tube.box(i === 0 ? brass : grey, 4.11 * sin(a), 4.11 * cos(a), 3.43, 0.052, 0.23, 0.024, 0, 0, 0, -a)
  }
  tube.box(black, 0, -5.93, 0, 6.37, 1.24, 8.44, 0.22)
  tube.box(steel, 0, -5.33, 1.18, 5.47, 1.3, 5.64, 0.16)
  tube.box(rubber, 0, -5.62, 4.03, 4.3, 0.97, 0.44, 0.12)
  for (const dir of [-1, 1]) {
    tube.cyl(steel, 1.56 * dir, -5.66, 4.3, 0.31, 0.14)
    tube.cyl(black, 1.56 * dir, -5.66, 4.39, 0.18, 0.07, 'z', 6)
    tube.cyl(black, -3.31, -5.86, dir * 2.57, 0.81, 0.95, 'x')
    tube.cyl(grey, -3.88, -5.86, dir * 2.57, 0.58, 0.26, 'x', 6)
  }
  // Windage/elevation turrets plus a canted backup red-dot mount.
  tube.cyl(black, -5.57, 0, -1.38, 1.54, 1.46, 'x', 28)
  tube.cyl(steel, -6.41, 0, -1.38, 1.49, 0.64, 'x', 28)
  tube.cyl(rubber, -6.76, 0, -1.38, 1.31, 0.17, 'x', 28)
  tube.box(silver, -6.86, 0, -1.38, 0.05, 0.13, 1.65, 0, 0.51)
  tube.cyl(black, 0, 5.74, -1.38, 1.49, 0.89, 'y', 28)
  tube.cyl(grey, 0, 6.14, -1.38, 1.52, 0.31, 'y', 28)
  for (let i = 0; i < 28; i++) {
    const a = (i * TAU) / 28
    tube.box(black, -6.37, 1.48 * cos(a), -1.38 + 1.48 * sin(a), 0.61, 0.14, 0.14, 0, a)
    tube.box(rubber, 1.5 * sin(a), 6.12, -1.38 + 1.5 * cos(a), 0.14, 0.4, 0.14, 0, 0, a)
  }
  tube.join(steel, [1.32, -5.57, -0.52], [5.79, -5.57, -0.52], 0.78)
  const cant = -0.7
  const offset = (color, x, y, w, h, d) =>
    tube.box(
      color,
      7.3 + x * cos(cant) - y * sin(cant),
      -3.1 + x * sin(cant) + y * cos(cant),
      -0.48,
      w,
      h,
      d,
      0.14,
      0,
      0,
      cant
    )
  offset(black, 0, -2.2, 5.5, 1.65, 4.91)
  offset(graphite, 0, -1.64, 5.29, 0.81, 3.65)
  offset(black, 0, 2.62, 3.78, 0.49, 1.36)
  for (const side of [-1, 1]) {
    offset(black, side * 2.36, 0.19, 0.42, 3.89, 1.39)
    const corner = (x, y) => [
      7.3 + x * cos(cant) - y * sin(cant),
      -3.1 + x * sin(cant) + y * cos(cant),
      -0.48,
    ]
    tube.join(black, corner(side * 2.36, 1.95), corner(side * 1.67, 2.62), 0.39)
  }
  tube.cyl(brass, 7.22, -5.67, 1.87, 0.63, 0.37, 'z', 20)
  tube.cyl(black, 7.22, -5.67, 2.12, 0.36, 0.17, 'z', 6)
  tube.build(optic)
  // Depth-mask the front rail and barrel out of the scope view so only the world
  // pass shows through the lens.
  const mask = new T.Mesh(new T.CircleGeometry(aperture, 80), new T.MeshBasicMaterial({ colorWrite: false }))
  mask.renderOrder = -1
  mask.position.z = objectiveZ
  const glass = new T.Mesh(new T.CircleGeometry(3.66, 80), mats.scopeLens)
  glass.position.z = 3.17
  optic.add(mask, glass)
  return { height, optic }
}

function optics(group, mats, pistol, shotgun) {
  const p = new Part(mats.metal),
    light = new Part(mats.light)
  const height = pistol ? 4.42 : 7.72
  const optic = new T.Group()
  optic.position.set(0, height, pistol ? 3 : -0.65)
  const s = pistol ? 0.65 : 1
  optic.scale.setScalar(s)
  group.add(optic)

  // Beveled reflex shroud, rubber bumper, and lens retaining rings.
  const ring = (w, h, cut) => [
    [-w, -h],
    [w, -h],
    [w, h - cut],
    [w - cut, h],
    [-w + cut, h],
    [-w, h - cut],
  ]
  const profile = points => points.map(([x, y]) => new T.Vector2(x, y))
  const hood = (color, w, h, cut, hole, depth, z) => {
    const shape = new T.Shape(profile(ring(w, h, cut)))
    // Keep inner 45-degree chamfers parallel along the thin retaining bezel.
    const insetCut = cut - hole * (2 - Math.SQRT2)
    shape.holes.push(new T.Path(profile(ring(w - hole, h - hole, insetCut).reverse())))
    const g = new T.ExtrudeGeometry(shape, {
      depth,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 1,
    })
    p.add(g, color, 0, 0, z)
  }
  hood(black, 4.36, 3.54, 1.52, 0.62, 3.9, -1.8)
  hood(pistol || shotgun ? steel : graphite, 4.46, 3.65, 1.58, 0.44, 2.52, -1.75)
  hood(grey, 4.36, 3.54, 1.51, 0.19, 0.16, 2.14)
  hood(rubber, 4.41, 3.59, 1.55, 0.46, 0.24, 1.73)
  hood(black, 4.15, 3.41, 1.41, 0.4, 0.08, 2.22)
  // Lens bezel with a high-contrast alignment notch at top center.
  hood(shotgun ? 0x826440 : 0x667380, 4.19, 3.44, 1.4, 0.063, 0.09, 2.34)
  const accent = shotgun ? amber : pistol ? red : brass
  for (let i = -3; i <= 3; i++) {
    p.box(i === 0 ? accent : silver, i * 0.47, 3.214, 2.38, 0.059, i === 0 ? 0.261 : 0.122, 0.048, 0)
  }
  for (const dir of [-1, 1]) {
    p.box(rubber, 4.15 * dir, -1.53, 0.1, 0.84, 3.9, 5.08, 0.22)
    p.box(black, 4.08 * dir, -0.83, 2.59, 0.66, 1.94, 0.39, 0.11)
    p.box(accent, 4.08 * dir, -0.9, 2.74, 0.35, 1.49, 0.18, 0.065)
    for (let i = 0; i < 3; i++)
      light.box(shotgun ? 0xffc15a : 0xff5a36, dir * 4.08, -0.41 - 0.48 * i, 2.84, 0.17, 0.26, 0.04, 0)
    p.cyl(black, 4.05 * dir, -2.61, 2.59, 0.32, 0.19, 'z', 12)
    p.cyl(grey, 4.05 * dir, -2.61, 2.71, 0.23, 0.096, 'z', 12)
    p.cyl(black, 4.05 * dir, -2.61, 2.77, 0.144, 0.04, 'z', 6)
    p.box(steel, dir * 3.86, -2.96, 2.39, 0.87, 0.13, 0.2, 0.04)
    for (let i = 0; i < 4; i++)
      p.box(grey, dir * (2.35 + i * 0.41), -3.63, 2.96, 0.21, 0.56, 0.11, 0.033, 0, 0, -dir * 0.26)
    p.cyl(steel, dir * 3.13, 2.52, 2.39, 0.18, 0.079, 'z', 10)
    p.cyl(black, dir * 3.13, 2.52, 2.44, 0.092, 0.047, 'z', 6)
  }
  p.box(rubber, 0, -3.66, 0, 8.53, 1.25, 5.85, 0.26)
  p.box(steel, 0, -4.18, -0.34, 6.2, 0.65, 7.3, 0.14)
  p.box(black, 0, -4.38, 0.1, 4.64, 0.52, 8.05, 0.08)
  p.box(black, 0, -3.63, 2.92, 3.75, 0.77, 0.24, 0.093)
  p.box(grey, 0, -3.63, 3.035, 3.22, 0.47, 0.12, 0.064)
  p.box(black, 0, -3.63, 3.11, 3.11, 0.36, 0.069, 0.059)
  light.box(accent, 0, -3.63, 3.147, 2.83, 0.119, 0.071, 0.023)
  // Side windage dial and textured top elevation turret.
  p.cyl(black, -4.46, -0.84, -0.19, 1.22, 0.65, 'x', 24)
  p.cyl(grey, -4.88, -0.84, -0.19, 1.11, 0.22, 'x', 24)
  p.cyl(rubber, -5.15, -0.84, -0.19, 0.96, 0.53, 'x', 24)
  p.cyl(steel, -5.42, -0.84, -0.19, 0.7, 0.07, 'x', 16)
  p.box(black, -5.47, -0.84, -0.19, 0.07, 0.19, 0.98, 0.025, 0.5)
  for (let i = 0; i < 20; i++) {
    const a = (TAU * i) / 20
    p.box(grey, -5.15, -0.84 + 0.96 * cos(a), -0.19 + 0.96 * sin(a), 0.47, 0.09, 0.13, 0, a)
  }
  p.cyl(rubber, 0, 3.74, 0, 1.18, 0.38, 'y', 20)
  p.cyl(steel, 0, 3.97, 0, 0.98, 0.14, 'y', 20)
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24
    p.box(i === 0 ? accent : grey, 1.18 * sin(a), 3.75, 1.18 * cos(a), 0.11, 0.26, 0.081, 0, 0, a)
  }
  p.box(black, 0, 4.05, 0, 1.4, 0.05, 0.22, 0.02)
  for (let i = 0; i < 5; i++) p.box(black, -4.605, -2.73, 1.81 - i * 0.42, 0.14, 1.05, 0.18, 0.025)
  if (!pistol && !shotgun) {
    // Rear blue-anodized sensor housing and brass quick-detach lever.
    p.box(graphite, 0, -4.1, 2.6, 6.35, 2.76, 2.73, 0.32)
    p.box(black, 0, -4.1, 4, 5.79, 2.35, 0.19, 0.16)
    p.box(0x285485, 0, -4.1, 4.13, 5.48, 2.08, 0.14, 0.12)
    p.cyl(brass, -3.4, -4.28, 1.5, 0.77, 1.36, 'x', 16)
    p.box(brass, -3.83, -4.29, -0.8, 0.44, 0.94, 4.42, 0.15)
  }
  p.build(optic)
  light.build(optic)
  const lens = new T.Mesh(new T.ShapeGeometry(new T.Shape(profile(ring(3.82, 3.01, 1.25)))), mats.lens)
  lens.position.z = 0.68
  optic.add(lens)
  return { height, optic }
}

function ammoDisplay(parent, mats, pistol) {
  const screen = new T.Group()
  parent.add(screen)
  screen.position.set(0, pistol ? 0.45 : 2.45, pistol ? 7.07 : 6.66)
  screen.scale.setScalar(pistol ? 0.7 : 0.81)
  screen.rotation.x = -0.36
  const p = new Part(mats.metal)
  p.box(steel, 0, 0, 0, 5.29, 3.74, 1.76, 0.36)
  p.box(rubber, 0, 0, 0.65, 5, 3.54, 0.93, 0.25)
  p.box(0x05141a, 0, 0, 1.08, 4.33, 2.92, 0.17, 0.08)
  for (const x of [-2.27, 2.27]) for (const y of [-1.4, 1.4]) p.cyl(black, x, y, 1.14, 0.11, 0.08, 'z', 6)
  p.build(screen)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  const panel = new T.Mesh(new T.PlaneGeometry(4.05, 2.59), new T.MeshBasicMaterial({ map: tex }))
  panel.position.z = 1.18
  screen.add(panel)
  let value
  return (rounds, max) => {
    if (rounds === value) return
    value = rounds
    const color = rounds <= max * 0.25 ? '#ff6236' : '#70f8f2'
    const glass = ctx.createLinearGradient(64, 0, 132, 160)
    glass.addColorStop(0, '#1b333c')
    glass.addColorStop(0.42, '#0d1d25')
    glass.addColorStop(1, '#040f15')
    ctx.fillStyle = glass
    ctx.fillRect(0, 0, 256, 160)
    ctx.fillStyle = ctx.shadowColor = color
    ctx.shadowBlur = 7
    ctx.textAlign = 'center'
    ctx.font = '900 139px Arial'
    ctx.fillText(String(rounds).padStart(2, '0'), 128, 118)
    ctx.shadowBlur = 0
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i < (16 * rounds) / max ? color : '#25333b'
      ctx.fillRect(8 + i * 15, 136, 11, 8)
    }
    ctx.fillStyle = '#030c161f'
    for (let y = 0; y < 160; y += 4) ctx.fillRect(0, y, 256, 1)
    ctx.fillStyle = color
    for (const x of [11, 245])
      for (let y = 29; y <= 117; y += 11) ctx.fillRect(x, y, (x < 128 ? 1 : -1) * (y === 73 ? 14 : 6), 3)
    tex.needsUpdate = true
  }
}

function stencil(parent, name, x, y, z, width, materialColor = black) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  if (name === 'rifle') {
    ctx.fillStyle = '#181a1d'
    ctx.beginPath()
    ctx.roundRect(2, 20, 508, 150, 66)
    ctx.fill()
    ctx.strokeStyle = ctx.fillStyle = '#e9c182'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.roundRect(12, 31, 488, 128, 57)
    ctx.stroke()
    ctx.font = 'bold 73px Arial'
    ctx.fillText(name, 256, 109)
    ctx.font = 'bold 22px Consolas'
    ctx.fillText('W H I T E O U T', 256, 141)
    // Symmetrical decorative scrollwork on the inlay.
    for (const sign of [-1, 1]) {
      ctx.setTransform(sign, 0, 0, 1, 256, 95)
      ctx.beginPath()
      ctx.moveTo(95, 29)
      ctx.quadraticCurveTo(159, 32, 206, -24)
      ctx.stroke()
      for (let i = 0; i < 5; i++) {
        const x = 119 + i * 18,
          y = 16 - i * i * 2.25
        ctx.beginPath()
        ctx.ellipse(x, y, 13, 5, -1.02, 0, TAU)
        ctx.fill()
        ctx.beginPath()
        ctx.ellipse(x + 11, y + 15, 11, 4, -0.22, 0, TAU)
        ctx.fill()
      }
    }
  } else {
    ctx.font = '900 159px Arial'
    ctx.fillText(name, 256, 140, 500)
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  const marking = new T.Mesh(
    new T.PlaneGeometry(width, width * 0.375),
    new T.MeshBasicMaterial({
      map,
      color: materialColor,
      transparent: true,
      depthWrite: false,
    })
  )
  marking.position.set(x, y, z)
  marking.rotation.y = -PI / 2
  parent.add(marking)
}

function magazine(parent, mats, pistol, shotgun) {
  const p = new Part(mats.metal)
  const w = pistol ? 3.1 : shotgun ? 5.79 : 4.12
  const h = pistol ? 9 : shotgun ? 17 : 15
  const d = pistol ? 4.3 : shotgun ? 9.2 : 7.15
  p.box(black, 0, -h / 2, 0, w, h, d, 0.36)
  p.box(rubber, 0, -h * 0.98, 0, w + 0.57, 1.64, d + 0.57, 0.23)
  p.box(steel, 0, -h * 0.98 - 0.25, 0, w + 0.64, 0.5, d + 0.63, 0.18)
  p.box(red, 0, -h * 0.98 + 0.87, 0, w + 0.18, 0.28, d + 0.18, 0.1)
  for (const s of [-1, 1]) {
    const x = (s * w) / 2
    for (let i = 0; i < 4; i++) p.box(steel, x, -h * 0.59, (i - 1.5) * d * 0.19, 0.28, h * 0.61, 0.48, 0.13)
    for (let j = 0; j < 3; j++) p.box(rubber, x, -h * (0.35 + j * 0.21), 0, 0.41, 0.42, d - 0.3, 0.1)
  }
  p.cyl(0xa38852, 0, 0.24, 0.21, 1, d - 0.8)
  const mesh = p.build(parent)
  return mesh
}

function longGun(group, mats, name) {
  const shotgun = name === 'shotgun'
  const paint = { shotgun: 0x645e51, rifle: graphite, smg: 0x9e3427, lmg: 0x636245, sniper: 0x85989d }[name]
  const p = new Part(mats.metal),
    led = new Part(mats.light)
  const accent = shotgun ? amber : brass
  // Main receiver body with a cutout track for the charging handle.
  p.box(rubber, 0, -0.52, -4.04, 5.86, 6.51, 21.22, 0.54)
  p.box(steel, 0, -1.89, 9.21, 5.5, 4.06, 7.23, 0.53)
  p.box(black, 0, -1.84, 12.95, 5.63, 4.48, 1.74, 0.35)
  p.box(steel, 0, -2.16, 19, 5.36, 4.35, 12.4, 0.74)
  p.box(black, 0, -1.72, 18.6, 4.92, 4.01, 13.4, 0.61)
  for (let i = 0; i < 5; i++) p.box(black, 0, 0.52, 8.56 + i * 1.72, 4.32, 0.68, 0.94, 0.18)
  p.box(rubber, 0, -3.18, -7, 5.42, 3.98, 12.56, 0.31)
  p.box(paint, 0, -0.84, -2.61, 6.21, 5.17, 20.28, 0.39)
  p.box(steel, 0, 1.83, -3.31, 5.55, 1.28, 21.14, 0.36)
  p.box(black, 0, 2.38, -4.21, 4.05, 0.64, 18.98, 0.12)
  rail(p, 2.81, -12.68, 17)
  p.box(black, 0, -0.96, -13.47, 6.29, 5.88, 1.21, 0.19)
  p.box(accent, 0, -0.64, -13.73, 6.41, 6.58, 0.59, 0.14)
  p.box(steel, 0, -0.39, -14.32, 5.87, 6.38, 0.67, 0.09)
  for (const sign of [-1, 1]) {
    const x = sign * 3.1
    p.box(black, x, 0.43, -4.76, 0.39, 1.94, 10.12, 0.16)
    p.box(steel, x * 1.03, 0.47, -4.75, 0.39, 1.42, 9.59, 0.12)
    p.box(grey, x * 1.07, 0.75, -4.95, 0.22, 0.21, 8.85, 0.075)
    p.box(black, x * 1.06, 0.07, -3.73, 0.26, 0.56, 6.71, 0.045)
    p.box(black, x * 1.09, 0.04, -4.45, 0.25, 0.86, 4.55, 0.09)
    p.box(rubber, x, 0.34, 4.49, 0.42, 2.21, 5.38, 0.2)
    for (let i = 0; i < 3; i++) p.box(accent, x * 1.078, 0.23, 3.58 + i * 0.83, 0.32, 1.38, 0.49, 0.11, 0.41)
    for (let i = 0; i < 3; i++) p.box(black, x, -1.63, -8.7 + i * 0.82, 0.17, 1.41, 0.4, 0.06, -0.29)
    p.box(rubber, x, -2.15, 5.18, 0.43, 0.69, 3.91, 0.16)
    p.box(black, x, -1.56, 9.68, 0.64, 3.95, 4.35, 0.2)
    for (let i = 0; i < 4; i++) p.box(steel, x * 1.085, -1.56, 8.21 + i * 0.84, 0.41, 3.86, 0.51, 0.08)
  }
  led.box(cyan, -3.54, 0.04, -4.45, 0.085, 0.38, 3.79, 0.02)
  for (const [y, z] of [
    [0.35, -11.54],
    [-2.15, -11.54],
    [0.39, 0.98],
    [-2.41, 1.35],
    [-2.27, 6.54],
    [-2.27, 3.7],
  ]) {
    hexBolt(p, -3.16, y, z)
  }
  p.box(black, 0, -4.68, -7.41, 5.98, 1.91, 8.96, 0.29)
  p.box(rubber, 0, -5.51, -7.41, 6.19, 0.51, 9.25, 0.18)
  p.box(accent, 0, -4.11, -7.41, 6.13, 0.37, 9.18, 0.07)
  p.box(steel, -3.11, -3.09, -2.76, 0.46, 0.99, 1.56, 0.19)
  // Animated charging handle kept as its own mesh so it slides during fire/reload
  // without splitting the main receiver draw call.
  p.box(black, -3.22, 0.47, -8.33, 0.29, 1.26, 6.17, 0.23)
  const bolt = new Part(mats.metal)
  bolt.cyl(black, -3.68, 0.38, -10.43, 0.41, 2.37, 'x')
  bolt.cyl(steel, -4.99, 0.38, -10.43, 0.66, 1.49, 'x', 16)
  for (let i = 0; i < 6; i++)
    bolt.cyl(i === 5 ? accent : rubber, -4.43 - 0.219 * i, 0.38, -10.43, 0.715, 0.097, 'x', 16)
  bolt.cyl(grey, -5.75, 0.38, -10.43, 0.54, 0.2, 'x', 12)
  bolt.cyl(black, -5.86, 0.38, -10.43, 0.33, 0.06, 'x', 8)
  group.carrier = bolt.build(group)
  // Textured buttstock pad and numbered top Picatinny rail slots.
  p.box(black, 0, 0.29, 10.73, 4.62, 0.39, 6.51, 0.19)
  for (let i = 0; i < 5; i++) {
    p.box(steel, 0, 0.83, 8.56 + i * 1.72, 3.55, 0.14, 0.51, 0.069)
    if (!shotgun) p.box(i % 2 === 0 ? red : grey, -1.23, 2.95, -18.68 - 3.12 * i, 0.16, 0.13, 0.69, 0.031)
  }
  for (const s of [-1, 1]) {
    p.box(steel, s * 2.15, 1.15, 7.53, 1.16, 1.46, 0.39, 0.19)
    p.cyl(grey, s * 2.23, 1.42, 7.77, 0.237, 0.16, 'z', 12)
    p.cyl(black, s * 2.23, 1.42, 7.87, 0.124, 0.09, 'z', 6)
  }
  if (name === 'lmg') stencil(group, 'NEBULA', -3.12, -1.99, -0.1, 3.52, ivory)
  else stencil(group, guns[name].name, -3.119, -1.99, -3.09, shotgun ? 5.62 : 6.35, ivory)
  // Pistol grip, trigger guard, and forward handguard.
  p.box(rubber, 0, -8.89, 6.69, 3.91, 13.07, 5.02, 0.58, -0.26)
  p.box(steel, 0, -8.81, 0.87, 2.06, 0.74, 8.04, 0.26)
  p.box(steel, 0, -6.61, -2.38, 2.06, 5.01, 0.71, 0.24)
  p.box(black, 0, -5.91, 1.56, 0.83, 3.79, 0.64, 0.19, 0.29)
  if (name !== 'smg') p.cyl(black, 0, -0.42, -27.5, 2.65, 26, 'z', 12)
  // Barrel shroud and top rail (or twin mag tubes and ribbed pump on the SHAWTY shotgun).
  let slide
  if (shotgun) {
    p.cyl(steel, 0, 0.04, -37.03, 1.88, 43)
    for (let i = 0; i < 4; i++)
      p.cyl(i === 3 ? amber : black, 0, 0.04, -53.06 - 1.11 * i, 1.94, 0.39, 'z', 24)
    p.box(black, 0, 1.83, -55.65, 0.61, 0.41, 5.08, 0.085)
    p.cyl(rubber, 0, -3.96, -34.2, 1.79, 38.67)
    p.cyl(amber, 0, -3.96, -52.7, 1.87, 0.67)
    p.cyl(black, 0, -3.96, -53.75, 1.93, 1.36)
    p.box(rubber, 0, -1.96, -49.26, 4.41, 8.01, 2.96, 1.11)
    p.box(steel, 0, 1.92, -32.9, 1.78, 0.52, 35, 0.14)
    p.box(black, 0, 2.57, -48.9, 1.57, 1.38, 2.26, 0.15)
    led.box(amber, 0, 2.87, -47.71, 0.75, 0.48, 0.19, 0.06)
    const pump = new Part(mats.metal)
    pump.box(rubber, 0, -3.79, -30.46, 6.19, 6, 14.55, 1.12)
    for (let i = 0; i < 11; i++) pump.box(steel, 0, -3.71, -36.95 + i * 1.25, 6.64, 6.39, 0.63, 0.24)
    pump.box(amber, 0, -3.79, -23.53, 6.57, 6.26, 0.82, 0.29)
    slide = pump.build(group)
    for (let i = 0; i < 5; i++) {
      const z = 1.81 + i * 1.69
      p.cyl(red, -3.78, -1.27, z, 0.78, 4.21, 'y')
      p.cyl(0xa52114, -3.78, -3.31, z, 0.73, 0.27, 'y', 10, 0.65)
      p.cyl(0xb4955a, -3.78, 0.57, z, 0.8, 1.27, 'y')
      p.cyl(0xf4c26d, -3.78, 1.17, z, 0.86, 0.27, 'y')
      p.cyl(black, -3.78, 1.34, z, 0.3, 0.11, 'y')
      p.cyl(0xe4a158, -3.78, 1.39, z, 0.22, 0.11, 'y')
    }
    p.box(rubber, -4.45, -1.73, 5.13, 0.69, 2.09, 8.82, 0.19)
    for (let i = 0; i < 5; i++) {
      p.box(steel, -4.81, -1.69, 1.81 + i * 1.69, 0.13, 1.69, 0.69, 0.08)
      p.box(amber, -4.88, -1.69, 1.81 + i * 1.69, 0.07, 0.29, 0.43, 0.031)
    }
  } else if (name === 'smg') {
    // Short perforated barrel shroud, ribbed grip, and wire folding stock.
    p.box(paint, 0, -0.2, -20, 5.5, 5.6, 11.5, 0.95)
    rail(p, 2.79, -25.2, 10)
    for (let i = 0; i < 8; i++) p.box(black, 0, -0.68, -16 - i * 1.25, 5.83, 5.1, 0.68, 0.3)
    p.cyl(black, 0, 0.1, -29, 2.26, 7.2)
    for (let i = 0; i < 4; i++) p.cyl(steel, 0, 0.1, -26 - i * 1.7, 2.4, 0.32)
    for (const d of [-1, 1]) {
      p.cyl(paint, d * 2.65, 0, 8.5, 0.51, 18)
      p.cyl(silver, d * 2.65, 0, 3.6, 0.59, 2.21)
    }
  } else {
    // Recessed fire-selector switch and safety lever above the grip.
    p.cyl(black, -3.36, -2.05, 2.99, 0.87, 0.38, 'x', 24)
    p.cyl(steel, -3.62, -2.05, 2.99, 0.71, 0.25, 'x', 24)
    p.box(black, -3.79, -2.24, 3.78, 0.35, 0.63, 2.62, 0.15, 0.26)
    p.box(brass, -3.99, -2.09, 3.05, 0.06, 0.12, 0.73, 0.02, 0.26)
    for (let i = 0; i < 4; i++)
      p.box(grey, -3.99, -2.33 - i * 0.054, 4.1 + i * 0.21, 0.08, 0.53, 0.096, 0.02, 0.26)
    for (const sign of [-1, 1]) {
      const x = sign * 2.8
      p.box(graphite, x, -1.86, 15.62, 0.5, 3.73, 6.11, 0.23)
      for (let i = 0; i < 5; i++)
        p.box(black, x * 1.08, -1.83, 13.77 + i * 0.91, 0.21, 2.47, 0.39, 0.095, 0.46)
      p.cyl(brass, x * 1.1, -2.4, 18.26, 0.29, 0.17, 'x', 6)
    }
    p.box(paint, 0, -0.52, -26.43, 5.76, 5.98, 23.01, 0.67)
    p.box(steel, 0, -3.22, -26.19, 4.92, 1.38, 22.37, 0.39)
    p.box(black, 0, 2.39, -26.47, 3.87, 0.52, 23.57, 0.14)
    rail(p, 2.79, -37.41, 23)
    p.box(black, 0, -0.16, -38.06, 5.98, 6.22, 1.09, 0.28)
    p.box(accent, 0, -0.12, -38.62, 6.12, 6.39, 0.54, 0.17)
    for (let i = 0; i < 10; i++) {
      const z = -16.83 - i * 2.08
      p.box(black, -2.81, -0.14, z, 0.56, 3.29, 1.14, 0.24, 0.29)
      p.box(steel, -3.03, -0.07, z, 0.17, 2.7, 0.73, 0.081, 0.29)
      p.box(black, -3.11, -0.06, z, 0.08, 2.51, 0.59, 0.04, 0.29)
      p.box(black, -1.96, 2.47, z, 0.62, 0.17, 1.23, 0.06)
    }
    p.cyl(steel, 0, 0.09, -41.37, 1.53, 5.29)
    p.cyl(black, 0, 0.09, -43.49, 1.95, 2.57)
    p.cyl(red, 0, 0.09, -43.61, 2.09, 0.43)
    p.cyl(steel, 0, 0.09, -47.43, 2.34, 6.94, 'z', 12)
    for (let i = 0; i < 5; i++) p.cyl(black, 0, 0.09, -44.71 - i * 1.31, 2.51, 0.78, 'z', 12)
    p.box(black, 0, 2.31, -38.21, 1.16, 2.57, 1.39, 0.18)
    led.box(cyan, 0, 3.12, -37.44, 0.41, 0.56, 0.11, 0.04)
  }
  if (name === 'sniper') {
    // Long fluted barrel, folded bipod legs, and adjustable cheek riser.
    p.cyl(black, 0, 0.1, -54, 1.42, 15)
    p.cyl(steel, 0, 0.1, -67, 2.56, 15, 'z', 28)
    for (let i = 0; i < 9; i++) p.cyl(rubber, 0, 0.1, -61 - i * 1.4, 2.65, 0.74)
    for (const d of [-1, 1]) {
      p.join(black, [d * 3, -2, -36], [d * 4, -4.1, -55], 0.8)
      p.cyl(paint, d * 4, -4.1, -55, 1.18, 2.5)
    }
    p.box(paint, 0, 0, 15.5, 5.84, 3.65, 12, 0.67)
    p.box(rubber, 0, 1.6, 15.5, 5.94, 1.9, 12.2, 0.7)
    p.join(silver, [3, 0, 3], [6, -1, 5], 0.42)
    p.pad(black, 6, -1, 5, 1.3, 1.3, 1.3)
  }
  if (name === 'lmg') {
    // Linked brass ammo belt draping out of the left feed tray.
    p.box(paint, 0, 0, -7, 9.3, 5.3, 11, 0.56)
    for (let i = 0; i < 6; i++) {
      const a = i * 0.39
      const x = -4 - 5 * sin(a),
        y = -3.6 + 5 * cos(a)
      p.cyl(brass, x, y, -6, 0.83, 7.2)
      p.cyl(0xd08a53, x, y, -10.6, 0.7, 2, 'z', 16, 0.15)
      p.cyl(steel, x, y, -6, 0.99, 2.8)
      p.cyl(black, x, y, -2.34, 0.5, 0.1)
    }
    p.box(paint, 0, 0.58, 10.44, 6.2, 2.5, 9, 0.33)
    for (let i = 0; i < 6; i++) p.box(rubber, 0, 1.85, 7.6 + i * 1.06, 5.2, 0.34, 0.68)
    p.cyl(black, 0, 0.1, -51, 2.44, 11)
  }
  p.build(group)
  led.build(group)
  return slide
}

function sidearm(group, mats) {
  const p = new Part(mats.metal)
  p.box(rubber, 0, -2.93, -3.14, 3.69, 2.98, 18.25, 0.54)
  p.box(black, 0, -7.91, 3.12, 4.07, 12.7, 5.3, 0.53, -0.19)
  p.box(steel, 0, -7.44, -1.68, 1.91, 0.69, 5.72, 0.23)
  p.box(steel, 0, -5.48, -4.48, 1.99, 4.42, 0.61, 0.21)
  p.box(black, 0, -5.45, -1.16, 0.71, 2.26, 0.55, 0.09, 0.38)
  p.cyl(black, 0, 0.11, -9.6, 1.32, 12.36)
  p.build(group)
  const slide = new Part(mats.metal)
  slide.box(steel, 0, 0.11, -3.96, 4.12, 3.59, 21.22, 0.53)
  slide.box(0x545862, 0, 0.02, -4.46, 4.23, 3.37, 18.99, 0.49)
  slide.box(rubber, 0, 1.52, -3.86, 3.65, 0.83, 19.65, 0.26)
  slide.box(black, 0, 1.88, -13.91, 0.73, 0.76, 0.96, 0.16)
  slide.box(0xff7043, 0, 2.19, -13.38, 0.36, 0.54, 0.16, 0.07)
  for (let i = 0; i < 6; i++) {
    slide.box(black, -2.13, 0, 4.29 - i * 0.71, 0.11, 2.5, 0.32, 0.045, -0.36)
    if (i < 4) slide.box(rubber, -2.13, 0, -12.6 + i * 0.88, 0.11, 2.13, 0.42, 0.045, -0.36)
  }
  slide.box(black, 0, 1.88, -4, 2.95, 0.22, 4.99, 0.1)
  slide.box(red, 0, 1.99, -4, 2.51, 0.11, 0.36, 0.04)
  slide.box(steel, 0, 2.03, -5.58, 2.37, 0.1, 1.41, 0.05)
  for (let i = 0; i < 4; i++) slide.box(black, 0, 1.95, -7.71 - i * 1.28, 1.64, 0.15, 0.55, 0.069)
  for (const z of [-8.51, -2.62]) hexBolt(slide, -2.14, -0.96, z, 0.24)
  for (let i = 0; i < 3; i++) slide.box(red, -2.14, -0.83, -13.21 + i * 0.51, 0.17, 0.93, 0.22, 0.046, -0.32)
  rearNotch(slide, 6.1, 2.45)
  const mesh = slide.build(group)
  stencil(mesh, 'DEAGLE', -2.13, 0.15, -5.72, 4.1, silver)
  return mesh
}

function watch(parent, mats) {
  const rim = new Part(mats.metal),
    dial = new Part(mats.light)
  const mount = new T.Group()
  mount.position.set(-7.12, -4.32, 11.86)
  mount.rotation.set(-0.84, 0.14, 0.12)
  parent.add(mount)
  rim.box(black, 0, 0, -0.96, 5.2, 7.44, 1.77, 0.57)
  rim.box(rubber, 0, 0, -0.21, 5.04, 6.51, 0.94, 0.34)
  rim.cyl(steel, 0, 0, 0.24, 2.97, 0.94, 'z', 24)
  rim.cyl(black, 0, 0, 0.7, 2.87, 0.36, 'z', 24)
  rim.cyl(grey, 0, 0, 0.89, 2.47, 0.17, 'z', 32)
  rim.cyl(0x0a1626, 0, 0, 0.99, 2.36, 0.16, 'z', 32)
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24
    rim.box(i < 4 ? red : silver, 2.69 * sin(a), 2.69 * cos(a), 0.9, 0.12, 0.19, 0.04, 0, 0, 0, -a)
    if (i % 2 === 0)
      dial.box(i % 6 === 0 ? cyan : silver, 2.01 * sin(a), 2.01 * cos(a), 1.08, 0.12, 0.35, 0.08, 0, 0, 0, -a)
  }
  rim.cyl(rubber, 2.96, 0, 0.22, 0.46, 0.54, 'x', 10)
  dial.box(ivory, -0.59, 0.42, 1.13, 0.21, 1.62, 0.07, 0, 0, 0, 0.96)
  dial.box(ivory, 0.34, 0.81, 1.19, 0.13, 1.82, 0.07, 0, 0, 0, -0.4)
  rim.cyl(silver, 0, 0, 1.3, 0.19, 0.07)
  rim.build(mount)
  dial.build(mount)
  const second = new Part(mats.light)
  second.box(red, 0, 0.74, 1.26, 0.084, 2.16, 0.07, 0)
  return second.build(mount)
}

function supportHand(mats) {
  const group = new T.Group(),
    p = new Part(mats.cloth)
  const fabric = 0x343b43,
    seams = 0x1d2126,
    leather = 0x262727,
    trim = 0x4e5053
  p.pad(leather, -2.36, -4.77, -0.23, 3.54, 2.36, 5.06, 0.08, 0, 0.45)
  p.pad(seams, -4.22, -3.96, -0.27, 1.84, 2.64, 4.27, 0.09, 0, 0.25)
  // Articulated fingers curled beneath the handguard with distinct knuckles.
  for (let i = 0; i < 4; i++) {
    const z = -3.13 + i * 2.08,
      y = -0.16 * (i - 1) ** 2,
      r = 1.09 - 0.048 * i
    p.join(leather, [-2.81, y - 4.88, z], [1.12, y - 4.75, z - 0.14], r, r * 0.94)
    p.pad(seams, 1.1, y - 4.63, z - 0.14, r, r, r)
    p.join(leather, [1.15, y - 4.72, z - 0.14], [3.14, y - 3.74, z - 0.29], r * 0.95, r * 0.91)
    p.pad(leather, 3.12, y - 3.71, z - 0.29, r, r, r)
    p.join(seams, [3.17, y - 3.71, z - 0.29], [3.49, y - 2.2, z - 0.38], r * 0.87, r * 0.84)
    p.pad(leather, 3.47, y - 2.03, z - 0.37, r * 0.81, r, r * 0.79)
  }
  // Thumb braced along the left side of the barrel shroud.
  p.pad(fabric, -4.76, -2.19, 1.84, 1.7, 2.42, 2.12, -0.29)
  p.join(leather, [-4.67, -2.11, 1.59], [-4.57, -0.91, -2.74], 1.61, 1.34)
  p.pad(seams, -4.57, -0.91, -2.71, 1.35, 1.36, 1.47, 0.4)
  p.join(fabric, [-4.57, -0.92, -2.74], [-4.36, -0.57, -5.11], 1.31, 1.13)
  p.pad(leather, -4.36, -0.57, -5.07, 1.13, 1.13, 1.24, 0.2)
  p.box(seams, -4.46, 0.34, -4.54, 1.61, 0.38, 1.96, 0.17, 0.12)
  p.box(trim, -5.61, -0.58, -0.38, 0.67, 0.91, 2.66, 0.25, 0.24)
  for (let i = 0; i < 9; i++) {
    const z = i * 0.51 - 2.7
    p.box(trim, -5.11, 0.27 - z * 0.27, z, 0.24, 0.12, 0.31, 0.044, 0.24)
    p.box(trim, -6.48, -3.14 - z * 0.12, z, 0.18, 0.16, 0.28, 0.04, 0.1)
  }
  p.box(seams, -5.68, -3.38, -0.11, 1.05, 3.51, 5.93, 0.44, 0.12, 0.02, -0.26)
  for (let i = 0; i < 4; i++)
    p.box(fabric, -6.18, -3.32, -2 + i * 1.3, 0.46, 2.52, 0.88, 0.2, 0.1, 0.02, -0.29)
  p.box(rubber, -5.21, -1.7, 2.91, 2.27, 1.39, 1.89, 0.44, -0.13)
  // Segmented tactical sleeve tapering down into the wrist cuff.
  const at = t => [-4.16 - 0.37 * t, -5.05 - 0.43 * t, 2.69 + t]
  const band = (c, a, b, r1, r2) => p.join(c, at(a), at(b), r1, r2, 18)
  band(leather, 0, 5, 3.17, 3.69)
  band(seams, 2.3, 4.8, 3.64, 3.87)
  band(trim, 4.43, 4.71, 3.96, 3.96)
  band(fabric, 4.69, 13.2, 3.69, 4.62)
  band(black, 6.4, 11.2, 4.24, 4.68)
  band(rubber, 7.1, 10.6, 4.47, 4.81)
  for (let i = 0; i < 3; i++) band(seams, 7.26 + i, 7.59 + i, 4.61 + i * 0.12, 4.66 + i * 0.12)
  band(seams, 11.43, 15.61, 5.18, 5.62)
  band(0x454738, 11.59, 12.41, 5.32, 5.49)
  band(rubber, 12.46, 12.72, 5.51, 5.57)
  band(fabric, 12.77, 14.96, 5.62, 5.46)
  band(0x2d3742, 14.78, 36, 5.92, 7.44)
  p.join(0x2b313a, at(34), [-19, -45, 72], 7.28, 8.96)
  for (let i = 0; i < 8; i++) {
    const t = 15 + i * 2.23,
      r = 6.18 + i * 0.2
    band(i % 2 === 0 ? fabric : 0x293443, t, t + 1.58, r - 0.38, r + 0.32)
    band(0x29313e, t + 1.58, t + 2.35, r + 0.32, r - 0.34)
  }
  p.box(black, -12.66, -7.94, 20.36, 5.12, 1.86, 8.35, 0.72, 0.48, -0.4, 0.11)
  for (let i = 0; i < 5; i++)
    p.box(
      fabric,
      -11.24 - 0.48 * i,
      -5.69 - 0.61 * i,
      18.42 + i * 1.31,
      4.56,
      0.62,
      0.92,
      0.19,
      0.47,
      -0.39,
      0.11
    )
  p.build(group)
  group.secondHand = watch(group, mats)
  return group
}

function triggerHand(group, mats, pistol) {
  const p = new Part(mats.cloth)
  const c = 0x252a30,
    trim = 0x343c47,
    z = pistol ? 3.26 : 6.31
  p.pad(c, 3.05, -9.41, z, 2.53, 4.63, 3.88, -0.08)
  p.pad(black, 3.26, -9.26, z + 1.47, 2.71, 4.21, 2.81, -0.19)
  for (let i = 0; i < 3; i++) {
    const y = -9.16 - i * 1.86
    p.join(trim, [2.55, y, z - 0.89], [1.21, y, z - 3.25], 1.28, 1.12)
    p.pad(c, 1.21, y, z - 3.25, 1.15, 1.08, 1.17)
    p.join(c, [1.24, y, z - 3.25], [-1.88, y, z - 3.25], 1.06, 1.03)
    p.pad(black, -1.88, y, z - 3.25, 1.06, 1.02, 1.04)
    p.join(c, [-1.88, y, z - 3.25], [-2.21, y, z - 1.11], 1.03, 0.96)
    p.pad(trim, -2.21, y, z - 1.11, 0.96, 0.96, 1.06)
    p.box(trim, 5.37, y + 0.52, z, 0.9, 1.38, 3.39, 0.38)
  }
  p.join(trim, [3.81, -6.48, z], [2.46, -5.91, z - 4.13], 1.29, 1.14)
  p.join(c, [2.46, -5.91, z - 4.13], [-0.47, -5.97, z - 5.77], 1.14, 0.91)
  p.pad(c, -0.47, -5.97, z - 5.77, 0.96, 0.92, 0.96)
  p.pad(c, 0.92, -7.95, z + 3.77, 2.77, 3.54, 1.87, 0.14)
  p.join(c, [1.26, -6.76, z + 3.46], [-2.73, -5.39, z + 2.47], 1.63, 1.61)
  p.pad(c, -2.73, -5.39, z + 2.47, 1.64, 1.63, 1.68)
  p.join(trim, [-2.73, -5.39, z + 2.47], [-3.04, -4.94, z - 2.31], 1.58, 1.32)
  p.pad(c, -3.04, -4.94, z - 2.31, 1.28, 1.24, 1.48)
  p.box(black, -4.32, -5.22, z + 0.87, 0.38, 1.66, 2.36, 0.18, 0.11)
  for (let i = 0; i < 3; i++) p.box(trim, -4.57, -5.22, z + 0.23 + 0.59 * i, 0.16, 1.33, 0.24, 0.055, 0.11)
  p.join(c, [2.11, -9.94, z + 1.96], [6.58, -13.58, z + 8], 3.48, 4.26)
  p.join(black, [5.17, -12.69, z + 6.46], [7.12, -14.23, z + 9.42], 4.33, 4.51)
  p.join(0x454738, [6.71, -13.92, z + 8.81], [7.38, -14.52, z + 9.94], 4.53, 4.71)
  p.join(trim, [7.34, -14.52, z + 9.94], [22.29, -22.33, z + 28.54], 5.16, 7.65)
  p.build(group)
}

function radial(kind) {
  const size = 128,
    bytes = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x - 63.5) / 64,
        dy = (y - 63.5) / 64,
        d = Math.hypot(dx, dy),
        a = Math.atan2(dy, dx)
      const i = 4 * (y * size + x)
      if (kind === 'dot') {
        const core = clamp((0.27 - d) * 39, 0, 1)
        const rim = clamp((0.39 - d) * 29, 0, 1)
        bytes[i] = 255 * (core + 1 - rim)
        bytes[i + 1] = 72 * core
        bytes[i + 2] = 28 * core
        bytes[i + 3] = 255 * Math.min(1, core + 0.81 * rim + 0.65 * Math.max(0, 1 - d) ** 2.3)
      } else if (kind === 'smoke') {
        const turbulence =
          (sin(14 * dx + cos(19 * dy)) +
            cos(16 * dy + sin(9 * dx)) +
            0.5 * cos(31 * dx + 41 * dy) +
            0.3 * cos(81 * dy - 64 * dx)) *
          0.092
        bytes[i] = 206
        bytes[i + 1] = 217
        bytes[i + 2] = 230
        bytes[i + 3] = 255 * clamp((1 - d) * (1 - d + turbulence), 0, 1) * clamp((1 - d) * 4, 0, 1)
      } else {
        const flame = Math.abs(cos(2.5 * a + 0.17 * sin(5 * a + 6 * d)))
        const beams = Math.max(
          0.06,
          0.31 +
            0.54 * flame ** 9 +
            0.09 * sin(13 * a + 7 * d) +
            0.07 * cos(34 * a) +
            0.11 * sin(41 * a + 11 * d) +
            0.06 * sin(97 * a)
        )
        const core = clamp(1.7 - (d * 3.1) / beams, 0, 1)
        bytes[i] = 255
        bytes[i + 1] = 62 + 193 * core
        bytes[i + 2] = 11 + 171 * core
        bytes[i + 3] = 255 * Math.min(1, 0.77 * Math.max(0, 1 - d) ** 3 + 1.66 * Math.max(0, 1 - d / beams))
      }
    }
  const texture = new T.DataTexture(bytes, size, size)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

function rearNotch(p, z, height) {
  p.box(black, 0, height - 0.67, z, 3.3, 0.71, 1.15, 0.12)
  for (const d of [-1, 1]) {
    p.box(black, d * 1.06, height - 0.28, z, 1.17, 0.75, 1.16, 0.09)
    p.cyl(ivory, d * 0.86, height - 0.22, z + 0.59, 0.14, 0.07)
  }
}

function specialSidearm(group, mats, energy) {
  const p = new Part(mats.metal)
  p.box(black, 0, -8, 3, 4.2, 12, 5, 0.53, -0.18)
  p.box(steel, 0, -6.98, -1, 2, 0.65, 6, 0.23)
  p.box(steel, 0, -5.3, -4, 2, 3.72, 0.67, 0.19)
  p.box(black, 0, -5.2, -1.2, 0.62, 2.31, 0.65, 0.08, 0.34)
  if (energy) {
    const glow = new Part(mats.light)
    p.box(steel, 0, -0.21, -3, 5.5, 6.25, 18, 0.92)
    p.cyl(black, 0, 0, -17, 3.17, 13, 'z', 24)
    for (let i = 0; i < 5; i++) {
      const z = -12.5 - i * 2.36
      p.cyl(0x27657b, 0, 0, z, 3.58, 1, 'z', 24)
      glow.cyl(cyan, 0, 0, z - 0.77, 3.45, 0.35, 'z', 24)
    }
    for (const d of [-1, 1]) {
      p.box(ivory, d * 2.57, -0.3, -5, 1.27, 5.76, 16, 0.41)
      p.box(black, d * 3.21, 0.17, -6, 0.24, 1.15, 10, 0.07)
      glow.box(cyan, d * 3.38, 0.17, -6, 0.12, 0.49, 9.1)
      glow.box(cyan, d * 2.61, -0.2, 3.11, 0.65, 3.24, 0.22)
    }
    glow.build(group)
    stencil(group, 'AURA', -3.24, -1.8, -5, 5.55)
  } else {
    p.box(0x74432a, 0, -8.39, 3.25, 4.53, 10.66, 4.89, 0.7, -0.16)
    p.box(steel, 0, -0.3, 3.48, 4.94, 6.28, 5.14, 0.53)
    p.box(silver, 0, 2.5, -6.9, 3.78, 1.23, 22.53, 0.23)
    p.box(steel, 0, -0.31, -6.3, 4.63, 5.27, 1.87, 0.22)
    p.box(grey, 0, -0.06, -13.28, 4, 4.75, 13.6, 0.6)
    p.cyl(silver, 0, 1, -14.96, 2.27, 13.9, 'z', 12)
    p.cyl(black, 0, -1.51, -14.17, 1.16, 11)
    for (let i = 0; i < 5; i++) p.box(black, 0, 3.17, -10 - i * 1.63, 2.92, 0.35, 0.94, 0.11)
    p.box(black, 0, 3.4, -19, 0.48, 0.95, 2)
    p.box(amber, 0, 3.63, -17.95, 0.24, 0.32, 0.11)
    rearNotch(p, 4.43, 3.97)
    p.box(steel, 0, 1.05, 6.24, 1.16, 3.6, 1.11, 0.23, 0.57)
    const wheel = new Part(mats.metal)
    wheel.cyl(0x69696a, 0, 0, 0, 3.65, 7.91, 'z', 36)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3,
        x = sin(a),
        y = cos(a)
      wheel.cyl(brass, x * 2.33, y * 2.33, 3.95, 0.87, 0.19)
      wheel.cyl(black, x * 2.33, y * 2.33, 4.06, 0.34, 0.07)
      wheel.cyl(steel, x * 3.36, y * 3.36, -0.82, 0.45, 5.4)
    }
    group.wheel = wheel.build(group)
    stencil(group, 'SHERIFF', -2.04, -0.65, -13.48, 6.4, ivory)
  }
  p.build(group)
}

function drum(group, mats) {
  const p = new Part(mats.metal)
  p.box(black, 0, -2, 0, 5.11, 6.26, 7.33)
  p.cyl(0x50533b, 0, -11, 0, 8.9, 10, 'z', 36)
  for (const d of [-1, 1]) {
    p.cyl(rubber, 0, -11, d * 4.7, 9.15, 1.29, 'z', 36)
    p.cyl(steel, 0, -11, d * 5.3, 7.5, 0.49, 'z', 36)
    p.cyl(brass, 0, -11, d * 5.8, 1.8, 0.89, 'z', 12)
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * PI) / 10
    p.cyl(black, 8.94 * sin(a), -11 + 8.94 * cos(a), 0, 0.35, 8.42)
  }
  return p.build(group)
}

// Separate left-hand rig for knife slashes so the support hand never clips
// into a weapon while swinging the blade.
function blade(mats) {
  const group = new T.Group(),
    p = new Part(mats.metal),
    glove = new Part(mats.cloth)
  const panel = (points, color, depth) => {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    p.add(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), color, 0, 0, -depth / 2)
  }
  panel(
    [
      [-2, 0],
      [2, 0],
      [2, 14],
      [0.55, 19],
      [-2, 24],
    ],
    silver,
    0.4
  )
  panel(
    [
      [-2, 0],
      [1.15, 0],
      [1.15, 14],
      [-2, 24],
    ],
    grey,
    0.72
  )
  panel(
    [
      [-1.61, 2],
      [-0.39, 2],
      [-0.4, 14],
      [-1.61, 17],
    ],
    steel,
    0.76
  )
  for (let i = 0; i < 8; i++) p.box(black, -1.95, 1 + i * 0.64, 0, 0.43, 0.27, 0.82, 0.03, 0, 0, -0.35)
  p.box(steel, 0, 0, 0, 7.65, 0.88, 2.46, 0.17)
  p.cyl(rubber, 0, -6, 0, 1.73, 12, 'y')
  p.cyl(brass, 0, -0.91, 0, 1.9, 0.41, 'y')
  p.cyl(steel, 0, -12, 0, 1.96, 0.83, 'y')
  p.build(group)
  glove.pad(black, 2, -6, -1, 3.51, 4.64, 3.84)
  for (let i = 0; i < 4; i++) {
    const y = -2.85 - i * 2.14
    glove.pad(rubber, -1.25, y, -0.71, 1.9, 1.13, 2.32)
    glove.pad(0x373b43, 0.4, y, 1.84, 2.54, 1.1, 1.49)
    glove.box(black, 0.36, y, 3.19, 2.76, 0.77, 0.3, 0.13)
  }
  glove.join(steel, [3.13, -6, 1.83], [-0.38, -2.85, 3.48], 1.48, 1.25)
  glove.pad(rubber, -0.48, -2.75, 3.48, 1.37, 1.27, 1.27)
  glove.join(black, [3, -6, -0.61], [6, -11, 3], 3.5, 4.36)
  glove.join(0x38402f, [5.9, -10.8, 3], [8, -13, 4.44], 4.67, 5.18)
  glove.join(steel, [8, -13, 4.44], [16, -35, 21], 5.3, 7.45)
  glove.build(group)
  group.visible = false
  return group
}

function gunModel(name, mats) {
  const group = new T.Group(),
    pistol = ['pistol', 'plasma', 'revolver'].includes(name),
    shotgun = name === 'shotgun'
  let slide
  if (!pistol) slide = longGun(group, mats, name)
  else if (name === 'pistol') slide = sidearm(group, mats)
  else specialSidearm(group, mats, name === 'plasma')
  const iron = name === 'pistol' || name === 'revolver'
  const sight = iron
    ? { height: name === 'pistol' ? 2.48 : 3.97 }
    : name === 'sniper'
      ? null
      : optics(group, mats, pistol, shotgun)
  const scope = name === 'rifle' || name === 'sniper' ? hybridOptic(group, mats) : null
  const display = name === 'plasma' || shotgun ? ammoDisplay(group, mats, pistol) : null
  const mag =
    name === 'revolver' ? null : name === 'lmg' ? drum(group, mats) : magazine(group, mats, pistol, shotgun)
  if (name === 'smg') mag.scale.set(0.82, 1.3, 0.7)
  if (name === 'sniper') mag.scale.y = 0.58
  triggerHand(group, mats, pistol)
  const muzzle = {
    pistol: -15.8,
    shotgun: -58.6,
    rifle: -51.3,
    revolver: -22,
    plasma: -23.5,
    sniper: -74.5,
    lmg: -56.5,
    smg: -32.6,
  }[name]
  const capacity = guns[name].mag
  display?.(capacity, capacity)
  group.visible = false
  return { name, group, slide, pistol, shotgun, sight, scope, display, mag, muzzle, capacity }
}

function casing(parent, mats, shotgun) {
  const p = new Part(mats.metal)
  if (shotgun) {
    p.cyl(red, 0, 0, 0, 1.02, 6.34)
    p.cyl(0xcf9d54, 0, 0, 2.7, 1.11, 1.08)
    p.cyl(black, 0, 0, -3.18, 0.91, 0.06)
  } else {
    p.cyl(0xe4aa52, 0, 0, 0, 0.54, 3.8)
    p.cyl(0xaf6e28, 0, 0, -2.16, 0.54, 0.51, 'z', 16, 0.39)
    p.cyl(black, 0, 0, -2.44, 0.32, 0.06)
  }
  const mesh = p.build(parent)
  mesh.visible = false
  return { mesh, vel: vec(0, 0, 0), age: 1 }
}

export class Arms {
  constructor() {
    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(48, 16 / 9, 0.5, 200)
    const grain = grainTexture()
    this.harbor = { value: false }
    this.rose = { value: false, film: roseFilm() }
    this.lens = coatedGlass(grain, this.harbor)
    this.scopeLens = coatedGlass(grain, this.harbor, true)
    const mats = {
      metal: finish(grain, false, this.harbor),
      cloth: finish(grain, true, this.harbor),
      light: new T.MeshBasicMaterial({ vertexColors: true }),
      lens: this.lens,
      scopeLens: this.scopeLens,
    }
    this.scene.add(new T.HemisphereLight(0xc5deff, 0xa98b86, 1.71))
    const sun = (color, intensity, x, y, z) => {
      const light = new T.DirectionalLight(color, intensity)
      light.position.set(x, y, z)
      this.scene.add(light)
    }
    sun(0xfde5cb, 1.65, -4, 7, 2)
    sun(0x9ecfff, 2.21, 3, 4, -3)
    sun(0xff9370, 0.92, -2, 1, -6)
    this.rig = new T.Group()
    this.scene.add(this.rig)
    this.weapons = {}
    this.materials = mats
    this.knife = blade(mats)
    this.scene.add(this.knife)
    for (const name of ['pen', 'stapler', 'nailgun', 'laptop', 'ruler']) {
      const model = buildOfficeWeapon(name)
      model.group.visible = name === 'pen'
      this.rig.add(model.group)
      this.weapons[name] = model
    }
    this.hand = supportHand(mats)
    this.hand.visible = true
    this.rig.add(this.hand)
    this.flash = new T.Sprite(
      new T.SpriteMaterial({
        map: radial('flare'),
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      })
    )
    this.blast = new T.PointLight(0xff8e32, 0, 85, 1.5)
    this.rig.add(this.flash, this.blast)
    const smoke = radial('smoke')
    this.puffs = Array.from({ length: 3 }, () => {
      const puff = new T.Sprite(new T.SpriteMaterial({ map: smoke, depthWrite: false, transparent: true }))
      this.scene.add(puff)
      puff.visible = false
      return { puff, age: 1, drift: 0 }
    })
    this.dot = new T.Sprite(
      new T.SpriteMaterial({
        map: radial('dot'),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    )
    this.dot.position.set(0, 0, -12)
    this.dot.scale.setScalar(0.29)
    this.dot.renderOrder = 10
    this.scene.add(this.dot)
    this.shells = [casing(this.scene, mats, false)]
    while (this.shells.length < 7) {
      const mesh = this.shells[0].mesh.clone()
      this.scene.add(mesh)
      this.shells.push({ mesh, vel: vec(0, 0, 0), age: 1 })
    }
    this.hulls = [casing(this.scene, mats, true)]
    this.current = this.weapons.pen
    this.swayX = this.swayY = 0
    this.sinceShot = 10
    this.kickSide = 1
    this.aspect = 16 / 9
  }

  setFinish(name) {
    this.rose.value = name === 'rose'
  }

  inspect(t, portrait) {
    const show = ease(t, 0, 0.23) * (1 - ease(t, 0.81, 1))
    const turn = ease(t, 0.18, 0.54) * (1 - ease(t, 0.74, 0.94))
    const roll = sin(t * TAU)
    const pistol = this.current.pistol
    const { position: p, rotation: r } = this.rig
    // Raise the weapon, tilt it toward the light, then angle the engraved side to the camera.
    p.x = mix(p.x, (pistol ? 4 : 7) + 2.4 * turn, show)
    p.y = mix(p.y, -5.7 + 4.1 * turn + 0.46 * roll, show)
    p.z = mix(p.z, (pistol ? -33 : -45) + turn * 6 - portrait * 13, show)
    r.set(
      mix(r.x, 0.38 - 0.31 * turn + roll * 0.066, show),
      mix(r.y, 0.26 + 1.12 * turn + 0.073 * roll, show),
      mix(r.z, -0.83 + 0.75 * turn + 0.14 * roll, show)
    )
    // Tuck the support hand inward as the arm bends so it stays out of the frame,
    // keeping the thumb anchored on the handguard.
    if (!pistol) {
      this.hand.position.z += 8.6 * turn
      this.hand.position.x -= 1.1 * turn
      this.hand.position.y += 0.44 * turn
      this.hand.rotation.set(0.16 * turn, -1.14 * turn, 0.39 * show, 'YXZ')
    }
  }

  reset() {
    this.swayX = this.swayY = 0
    this.sinceShot = 10
    this.ejectAt = null
    for (const { mesh } of [...this.shells, ...this.hulls]) mesh.visible = false
    for (const { puff } of this.puffs) puff.visible = false
  }

  muzzleNdc() {
    return this.flash.getWorldPosition(new T.Vector3()).project(this.camera)
  }

  fire() {
    this.sinceShot = 0
    this.kickSide = Math.random() - 0.5
    this.flash.material.rotation = Math.random() * TAU
    this.flashSize = 28 + 17 * Math.random()
    this.ejectAt = this.current.name === 'pen' || this.current.name === 'laptop' || this.current.name === 'ruler' ? null : 0.024
    const cloud = this.puffs.shift()
    this.puffs.push(cloud)
    cloud.age = 0
    cloud.drift = -4 + Math.random() * 22
    cloud.puff.visible = true
    cloud.puff.material.rotation = TAU * Math.random()
    cloud.puff.position.copy(this.rig.localToWorld(vec(0, 0.14, this.current.muzzle - 3)))
  }

  eject() {
    this.ejectAt = null
    const { shotgun, pistol } = this.current
    const shells = shotgun ? this.hulls : this.shells
    const item = shells.shift()
    shells.push(item)
    item.age = 0
    item.mesh.visible = true
    item.mesh.scale.setScalar(pistol ? 0.68 : 1)
    item.mesh.position.copy(this.rig.localToWorld(vec(2, 0.5, -3)))
    item.mesh.rotation.set(Math.random() * PI, 0, 0)
    item.vel.set(114 + Math.random() * 83, 45 + Math.random() * 58, 6 + Math.random() * 43)
  }

  update(dt, state) {
    const {
      weapon = 'pen',
      ads = 0,
      walk = 0,
      phase = 0,
      sprint = 0,
      kick = 0,
      reload = 0,
      melee = 0,
      swap = 0,
      inspect = 0,
      ammo = 0,
      time = 0,
      dx = 0,
      dy = 0,
    } = state
    if (!this.weapons[weapon]) {
      const model = buildOfficeWeapon(weapon)
      this.weapons[weapon] = model
      this.rig.add(model.group)
    }
    const gun = this.weapons[weapon]
    if (gun !== this.current) {
      this.current.group.visible = false
      this.current = gun
      this.ejectAt = null
      this.sinceShot = 10
    }
    const { group, pistol, shotgun, slide, mag, muzzle, capacity } = gun
    const scoped = false
    const sight = scoped ? gun.scope.height : gun.sight.height
    if (gun.scope) {
      gun.scope.optic.visible = scoped
      if (gun.sight) gun.sight.optic.visible = !scoped
    }
    for (const [id, m] of Object.entries(this.weapons)) m.group.visible = id === weapon
    group.visible = true
    gun.display?.(ammo, capacity)
    const shot = this.sinceShot
    this.sinceShot += dt
    const pose = ease(reload, 0, 0.23) * (1 - ease(reload, 0.73, 1))
    const remove = ease(reload, 0.23, 0.47) * (1 - ease(reload, 0.5, 0.75))
    const grab = ease(reload, 0.04, 0.21) * (1 - ease(reload, 0.76, 0.98))
    const jab = ease(melee, 0, 0.39) * (1 - ease(melee, 0.39, 1))
    const aim = (scoped ? ease(ads, 0, 0.93) : ads) * (1 - pose) * (1 - jab)
    this.harbor.value = state.harbor
    this.lens.uniforms.aim.value = aim
    this.scopeLens.uniforms.aim.value = aim
    const free = 1 - aim
    const drift = free * (1 - pose) * (1 - swap)
    const narrow = clamp(this.aspect / 1.53, 0.32, 1)
    const portrait = 1 - ease(this.aspect, 0.5, 1.12)
    const blend = 1 - Math.exp(-11 * dt),
      speed = Math.max(0.24, 60 * dt)
    this.swayX = mix(this.swayX, clamp(dx / speed, -53, 53), blend)
    this.swayY = mix(this.swayY, clamp(dy / speed, -53, 53), blend)
    const sway = this.swayX * 0.021 * drift,
      lift = this.swayY * 0.017 * drift
    const step = sin(phase) * walk * drift
    const up = cos(phase * 2) * walk * drift
    const run = sprint * drift
    // Pistol slide snaps back quickly; long guns settle into the shoulder before
    // the shotgun pump cycles and ejects a shell.
    const heavy = shotgun || weapon === 'laptop' || weapon === 'nailgun' || weapon === 'ruler'
    const recoilTime = shot * (heavy ? 14 : pistol ? 22 : 28)
    const recoil =
      (weapon === 'ruler' ? 1.65 : weapon === 'laptop' ? 1.55 : weapon === 'stapler' ? 1.48 : weapon === 'nailgun' ? 1.15 : 1.18) *
      (0.32 * kick + 0.68 * Math.exp(-recoilTime) * (cos(2 * recoilTime) + 0.77 * sin(2 * recoilTime)))
    const pump = 0
    if (group.carrier) {
      const stroke = ease(shot, 0, 0.025) * (1 - ease(shot, 0.028, 0.085))
      group.carrier.position.z = weapon === 'laptop' ? -3.2 * stroke : 3.2 * stroke
    }
    const breathe = drift * sin(time * 2.26) * 0.12
    const swaySide = this.kickSide * recoil
    const seat = sin(PI * clamp((reload - 0.67) / 0.16, 0, 1))
    const x = ((pistol ? 9.3 : scoped ? 13.62 : 12.41) * narrow + 1.84 * portrait) * free
    const y = -((pistol ? 9.15 : scoped ? 14.33 : 12.84) + 4.67 * portrait) * free - sight * aim
    // Shift the weapon slightly forward on touchscreens so it clears the mobile controls.
    const z =
      mix(pistol ? -42 : scoped ? -40 : -37.72, pistol ? -28 : -30, aim) - portrait * (3.4 + 7.8 * free)
    this.rig.position.set(
      mix(x, 5 * narrow, pose) +
        sway +
        step * (0.68 + run * 0.72) +
        0.11 * drift * cos(time * 1.83) +
        swaySide * 0.51 -
        run * 2.36 +
        jab * 8,
      y +
        lift +
        up * (0.34 + run * 0.47) +
        breathe +
        pose * (pistol ? 2.16 : 5.72) +
        seat * 0.83 -
        swap * 27 -
        run * 2.33 -
        jab * 42 +
        recoil * 0.46,
      z + 1.38 * up + recoil * 2.39 - jab * 12 - run * 2.77 - pose * 1.67 + seat * 0.47
    )
    this.rig.rotation.set(
      (pistol ? 0.118 : 0.134) * free +
        0.014 * lift +
        recoil * (0.078 - aim * 0.059) +
        up * 0.008 +
        pose * (0.184 + 0.04 * sin(reload * TAU)) -
        run * 0.147 -
        swap * 0.69 -
        jab * 0.16,
      ((pistol ? 0.118 : 0.106) * narrow + 0.057 * portrait) * free +
        sway * 0.037 +
        swaySide * 0.031 +
        step * 0.019 +
        pose * (pistol ? 0.63 : 0.92) +
        run * 0.67 -
        jab * 0.84,
      -0.042 * free -
        sway * 0.037 +
        step * 0.039 +
        swaySide * 0.068 -
        pose * (pistol ? 0.49 : 0.83) +
        0.062 * seat +
        run * 0.59 +
        swap * 0.53 -
        jab * 0.75,
      'YXZ'
    )
    if (scoped) {
      // Align the scope objective with the secondary PiP camera on any screen aspect ratio;
      // recoil shakes the world camera instead of the eye box.
      const tan = Math.tan((this.camera.fov * PI) / 360)
      const distance = aperture / (0.47 * tan * Math.min(this.aspect, 1))
      const lock = ease(aim, 0.37, 1)
      this.rig.position.x *= 1 - lock
      this.rig.position.y = mix(this.rig.position.y, -sight, lock)
      this.rig.position.z = mix(this.rig.position.z, -distance - objectiveZ, lock)
      const r = this.rig.rotation
      r.set(r.x * (1 - lock), r.y * (1 - lock), r.z * (1 - lock))
    }
    this.knife.visible = melee > 0
    if (melee > 0) {
      // Sync the knife blade sweep with the exact frame the melee hit registers.
      const sweep = ease(melee, 0.19, 0.73)
      const lift = ease(melee, 0, 0.29) * (1 - ease(melee, 0.59, 0.98))
      this.knife.position.set(mix(22, -16, sweep) * narrow, -46 + 39 * lift, -29 - jab * 12)
      this.knife.rotation.set(-0.54 + 0.53 * sweep, -0.3, 0.09 + sweep * 1.55, 'YXZ')
    }
    this.dot.visible = aim > 0.59 && (weapon === 'nailgun' || weapon === 'ruler')
    this.dot.material.opacity = ease(aim, 0.59, 0.78)
    const drop = remove * (pistol ? 16 : 21)
    if (group.wheel) {
      const out = ease(reload, 0.15, 0.33) * (1 - ease(reload, 0.73, 0.89))
      group.wheel.position.set(-6.9 * out, -0.75 - out, -1.43 + out * 1.4)
      group.wheel.rotation.z = ((ammo - (1 - ease(shot, 0, 0.075))) * PI) / 3 + TAU * ease(reload, 0.34, 0.7)
    } else if (mag) {
      mag.position.set(
        -remove * 1.59,
        (pistol ? -5.45 : -3.71) - drop,
        (pistol ? 2.53 : -7.38) + remove * 2.33
      )
      mag.rotation.set((pistol ? -0.18 : 0.07) + remove * 0.18, remove * 0.44, remove * -0.29)
    }
    if (slide)
      slide.position.z = pistol ? 2.36 * ease(shot, 0, 0.029) * (1 - ease(shot, 0.03, 0.095)) : 6.94 * pump
    // Keep the support hand and live ticking wristwatch visible across every single weapon!
    this.hand.visible = true
    const hx = weapon === 'laptop' ? -6.5 : weapon === 'pen' ? -4.2 : weapon === 'stapler' ? -3.4 : weapon === 'ruler' ? -1.8 : -1.2
    const hy = weapon === 'laptop' ? -4.6 : weapon === 'pen' ? -5.0 : weapon === 'stapler' ? -5.2 : weapon === 'ruler' ? -2.8 : -3.4
    const hz = weapon === 'laptop' ? -8.5 : weapon === 'pen' ? -6.2 : weapon === 'stapler' ? -7.2 : weapon === 'ruler' ? -15.5 : -13.0
    this.hand.position.set(
      mix(hx, -remove * 1.6, grab),
      mix(hy, -10.5 - drop, grab) - sin(PI * grab) * 4.7,
      mix(hz, mag ? mag.position.z : -1.43, grab)
    )
    this.hand.rotation.set(
      0.08 + grab * remove * 0.15,
      -0.18 + grab * remove * 0.44,
      0.16 - 0.37 * grab - 0.24 * remove
    )
    if (group.wheel) {
      this.hand.position.x -= grab * 4
      this.hand.position.y += grab * (8 + drop)
    }
    if (inspect > 0) this.inspect(inspect, portrait)
    this.hand.secondHand.rotation.z = (-(20 + Math.floor(time)) * TAU) / 60
    if (this.ejectAt !== null && shot >= this.ejectAt) this.eject()
    const flash = 1 - ease(shot, 0.007, weapon === 'laptop' || weapon === 'stapler' ? 0.095 : weapon === 'ruler' ? 0.075 : weapon === 'pen' ? 0.045 : 0.062)
    this.flash.material.color.setHex(weapon === 'ruler' ? 0xff2c22 : weapon === 'laptop' ? 0xff8a22 : weapon === 'pen' ? 0xffe478 : 0xffcc44)
    this.blast.color.setHex(weapon === 'ruler' ? 0xff2818 : weapon === 'laptop' ? 0xff7014 : 0xffa832)
    this.flash.visible = flash > 0
    this.flash.position.set(0, 0.14, muzzle - 2.63)
    this.flash.scale.setScalar(
      (this.flashSize || 0) * (shotgun ? 1.54 : pistol ? 0.7 : 1) * (0.64 + 0.36 * flash)
    )
    this.flash.material.opacity = flash * (1 - 0.69 * aim) * (state.shake ? 1 : 0.42)
    this.blast.position.set(-4.11, 5, muzzle + 3.68)
    this.blast.intensity = flash * (pistol ? 465 : shotgun ? 1000 : 705) * (state.shake ? 1 : 0.6)
    for (const cloud of this.puffs) {
      const { puff, drift } = cloud
      if (!puff.visible) continue
      cloud.age += dt
      puff.position.x += drift * dt
      puff.position.y += dt * 28
      puff.position.z -= dt * 48
      puff.material.rotation += dt * 1.14
      puff.material.opacity = (1 - ease(cloud.age, 0.024, 0.44)) * (1 - aim * 0.68) * (shotgun ? 0.49 : 0.32)
      puff.scale.setScalar((pistol ? 12 : 17) + (shotgun ? 146 : 101) * cloud.age)
      if (cloud.age > 0.44) puff.visible = false
    }
    for (const batch of [this.shells, this.hulls])
      for (const item of batch) {
        if (!item.mesh.visible) continue
        item.age += dt
        item.vel.y -= 620 * dt
        item.mesh.position.addScaledVector(item.vel, dt)
        item.mesh.rotation.y += dt * 31
        item.mesh.rotation.x += dt * 16
        if (item.age > 0.67) item.mesh.visible = false
      }
  }

  render(renderer) {
    const canvas = renderer.domElement
    this.aspect = canvas.width / canvas.height
    const fov = 48 + clamp(1 - this.aspect, 0, 0.52) * 29
    if (this.camera.aspect !== this.aspect || this.camera.fov !== fov) {
      this.camera.aspect = this.aspect
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
  }
}
