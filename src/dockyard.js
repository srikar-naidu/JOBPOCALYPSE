import * as T from 'three'
import { Surfaces } from './colliders.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { haze } from './outpost.js'
import panorama from '../assets/harbor-sky.webp'
import pavement from '../assets/terrain.webp'
import metal from '../assets/metal.webp'
import red from '../assets/red.webp'
import cement from '../assets/cement.webp'

const { sin, cos, PI } = Math,
  half = PI / 2,
  V = T.Vector3
const mirrorLayer = 3
const iron = 0x253040,
  black = 0x0d1523,
  zinc = 0x768ca1
const orange = 0xf09924,
  alarm = 0xff412a,
  cyan = 0x5ff6ff,
  light = 0xe8ffff
const signs = { blue: '#7afcff', red: '#ff694e', yellow: '#ffbc49', white: '#e6edf2' }

function canvas(size, paint) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  paint(c.getContext('2d'), size)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Wet-pavement puddles render a low-res planar reflection of static props and lights only.
// Moving zombies, rain streaks, and combat particles are skipped in the reflection pass.
function rainFilm(scene, paving) {
  const film = new Reflector(new T.PlaneGeometry(39.9, 39.9), {
    textureWidth: 480,
    textureHeight: 270,
    multisample: 0,
    clipBias: 0.001,
  })
  film.rotation.x = -half
  film.position.y = 0.004
  film.camera.layers.set(mirrorLayer)
  const target = film.getRenderTarget()
  target.texture.type = T.UnsignedByteType
  const mat = film.material
  mat.transparent = true
  mat.depthWrite = false
  mat.uniforms.asphalt = { value: paving }
  mat.uniforms.clock = { value: 0 }
  mat.vertexShader = `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec2 floorUV;
    void main() {
      projected=textureMatrix*vec4(position,1.);
      floorUV=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`
  mat.fragmentShader = `
    uniform sampler2D tDiffuse,asphalt;
    uniform float clock;
    varying vec2 floorUV;
    varying vec4 projected;
    void main() {
      vec2 uv=projected.xy/projected.w;
      vec2 stone=texture2D(asphalt,floorUV*.18).rg;
      float wet=texture2D(asphalt,floorUV*.067+.17).g;
      vec2 irregular=texture2D(asphalt,floorUV*.47+clock*vec2(.031,.017)).rg;
      vec2 ripple=vec2(0.);
      // Concentric raindrop ripples expanding across wet concrete.
      vec2 cell=floorUV*2.35;
      float phase=fract(sin(dot(floor(cell),vec2(1.43,17.92)))*587.13);
      float t=fract(phase+clock*1.39);
      vec2 local=fract(cell)-.5+(phase-.5)*.11;
      float radial=length(local)-.42*t;
      ripple=local*exp(-abs(radial)*38.)*(1.-t);
      float puddle=1.-smoothstep(.017,.125,wet);
      float spread=mix(.046,.012,puddle);
      vec2 warp=((stone-.12)*.82+(irregular-.08)*.52+ripple*4.)*vec2(.31,1.)*spread;
      vec2 center=uv+warp;
      vec2 smudge=vec2(.0009,spread*.23);
      vec3 reflection=texture2D(tDiffuse,center).rgb*.38;
      reflection+=texture2D(tDiffuse,center+smudge).rgb*.22;
      reflection+=texture2D(tDiffuse,center-smudge).rgb*.22;
      reflection+=texture2D(tDiffuse,center+smudge*2.).rgb*.09;
      reflection+=texture2D(tDiffuse,center-smudge*2.).rgb*.09;
      float grazing=smoothstep(.8,8.,projected.w);
      float coverage=.21+.28*puddle+.21*grazing;
      coverage*=1.-smoothstep(27.,48.,projected.w);
      gl_FragColor=vec4(reflection*1.32,coverage);
      #include <colorspace_fragment>
    }`
  const draw = film.onBeforeRender
  let last = -1,
    oldYaw = 0
  film.onBeforeRender = (renderer, scene, camera) => {
    const t = mat.uniforms.clock.value
    const frequency = film.userData.refreshRate
    if (t >= last && t - last < 1 / frequency && Math.abs(camera.rotation.y - oldYaw) < 0.11) return
    oldYaw = camera.rotation.y
    last = t
    draw.call(film, renderer, scene, camera)
  }
  scene.add(film)
  return (time, quality) => {
    mat.uniforms.clock.value = time
    film.userData.refreshRate = quality === 2 ? 60 : 25
    film.visible = quality !== 0
  }
}

export async function buildHarbor(scene) {
  let seed = 5013
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const loader = new T.TextureLoader()
  const [skyMap, deck, sheet, rust, concrete] = await Promise.all(
    [panorama, pavement, metal, red, cement].map(async url => {
      const t = await loader.loadAsync(url)
      t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      return t
    })
  )
  function reflect(obj) {
    obj.layers.enable(mirrorLayer)
    scene.add(obj)
    return obj
  }
  scene.fog = new T.FogExp2(0x274159, 0.027)
  const skyGeo = new T.SphereGeometry(114, 112, 54)
  skyMap.wrapT = T.ClampToEdgeWrapping
  const uv = skyGeo.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const a = 2 * PI * (u - 0.75)
    const delta = v - 0.5
    const vertical = 0.272 + Math.min(1, delta * 3.17)
    uv.setXY(i, u - 0.035 + 0.194 * sin(a) + 0.057 * sin(a * 2), vertical)
  }
  const sky = reflect(
    new T.Mesh(
      skyGeo,
      new T.MeshBasicMaterial({
        map: skyMap,
        side: T.BackSide,
        depthWrite: false,
        fog: false,
      })
    )
  )
  sky.renderOrder = -10
  sky.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec2 uv=vec2(fract(vMapUv.x),vMapUv.y);
      vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
      float s=uv.x<.5?uv.x:uv.x-1.;
      vec4 c=textureGrad(map,uv,dx,dy);
      if(abs(s)<.06){
        float delta=.03*(1.-smoothstep(.0,.06,abs(s)));
        c=mix(textureGrad(map,vec2(1.+min(0.,s)-delta,uv.y),dx,dy),
              textureGrad(map,vec2(max(0.,s)+delta,uv.y),dx,dy),smoothstep(-.06,.06,s));
      }
      c.rgb=mix(c.rgb,vec3(.002,.006,.014),smoothstep(.88,1.13,uv.y));
      diffuseColor*=c;
    `
    )
  }
  const ambient = reflect(new T.HemisphereLight(0xb9dbff, 0x69728d, 1.56))
  const sun = reflect(new T.DirectionalLight(0x85c9ff, 1.76))
  sun.position.set(-5, 17, -22)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -28, right: 28, bottom: -28, top: 28, near: 0.1, far: 78 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.029
  sun.shadow.bias = -0.00032
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true

  const boxes = [],
    stations = [],
    strobes = [],
    fogPatches = []
  const gates = [
    [0, -18],
    [9, -18],
    [-13, -18],
    [-18, -9],
    [-18, -2],
    [-16, 16],
    [-6, 18],
    [16, 17],
    [18, 10],
    [18, 4],
    [12, -17],
    [-10, 7],
  ]
  const surfaces = new Surfaces('wet')
  const batches = new Map(),
    transform = new T.Matrix4(),
    up = new V(0, 1, 0)
  const phong = (map, shininess = 26, specular = 0x30374c) =>
    new T.MeshPhongMaterial({ map, shininess, specular, vertexColors: true })
  const plain = phong(null),
    plate = phong(sheet)
  const cargo = phong(rust, 19),
    wall = phong(concrete, 13, 0x1d2534)
  const glowMat = new T.MeshBasicMaterial({ vertexColors: true })
  const shine = haze(),
    shade = haze('#000000', true)
  const atlas = canvas(2048, () => {})
  const labels = new T.MeshBasicMaterial({ map: atlas, alphaTest: 0.39, vertexColors: true })
  const ctx = atlas.image.getContext('2d')
  let u0 = 0,
    v0 = 0
  function local(x, z, a, fn) {
    const prev = transform.clone()
    transform.multiply(new T.Matrix4().makeRotationY(a).setPosition(x, 0, z))
    fn()
    transform.copy(prev)
  }
  function batch(g, color, mat = plain) {
    g.applyMatrix4(transform)
    if (mat !== glowMat) surfaces.add(g, mat === wall ? 'stone' : 'metal')
    const n = g.attributes.position.count,
      arr = new Float32Array(3 * n),
      tint = new T.Color(color)
    for (let i = 0; i < n; i++) tint.toArray(arr, i * 3)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(g.index ? g : g.toNonIndexed())
  }
  function box(x, y, z, w, h, d, c, mat = plain, repeat = 0) {
    const g = new T.BoxGeometry(w, h, d)
    if (repeat) {
      const a = g.attributes.uv
      for (let i = 0; i < a.count; i++) {
        const side = i < 8,
          top = i >= 8 && i < 16
        a.setXY(i, (a.getX(i) * (side ? d : w)) / repeat, (a.getY(i) * (top ? d : h)) / repeat)
      }
    }
    batch(g.translate(x, y, z), c, mat)
  }
  function pipe(x, y, z, X, Y, Z, r, c, mat = plain, n = 7) {
    const p = new V(x, y, z),
      d = new V(X, Y, Z).sub(p)
    const g = new T.CylinderGeometry(r, r, d.length(), n)
    p.addScaledVector(d, 0.5)
    batch(g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize())).translate(...p), c, mat)
  }
  function cable(x, y, z, X, Y, Z, bend, r = 0.031) {
    const path = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      path.push(new V(x + (X - x) * t, y + (Y - y) * t - 4 * t * (1 - t) * bend, z + (Z - z) * t))
    }
    batch(new T.TubeGeometry(new T.CatmullRomCurve3(path), 14, r, 4), black)
  }
  function block(x, z, w, d, h) {
    const p = new V(x, 0, z).applyMatrix4(transform)
    const side = Math.abs(transform.elements[0]) < 0.5
    boxes.push({ x: p.x, z: p.z, w: side ? d : w, d: side ? w : d, h })
  }
  function halo(x, y, z, color, w, h = w, pulse = false) {
    const s = reflect(
      new T.Sprite(
        new T.SpriteMaterial({
          map: shine,
          color,
          blending: T.AdditiveBlending,
          opacity: 0.65,
          fog: false,
          depthWrite: false,
        })
      )
    )
    s.position.set(x, y, z).applyMatrix4(transform)
    s.scale.set(w, h, 1)
    if (pulse) strobes.push(s)
    return s
  }
  function label(x, y, z, w, h, text, color = signs.white, bg = '', a = 0) {
    const H = 102,
      W = Math.min(570, Math.round((H * w) / h))
    if (u0 + W >= 2048) {
      u0 = 0
      v0 += 110
    }
    ctx.save()
    ctx.translate(u0, v0)
    if (bg) {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, W, H)
    }
    ctx.fillStyle = color
    ctx.font = '900 92px Impact, Arial Black, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text, W / 2, 85, W * 0.95)
    ctx.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < W * 0.41; i++) ctx.fillRect(rand() * W, rand() * H, rand() * 2, rand() * 4)
    ctx.restore()
    const g = new T.PlaneGeometry(w, h),
      uv = g.attributes.uv
    for (let i = 0; i < 4; i++)
      uv.setXY(i, (u0 + W * uv.getX(i)) / 2048, 1 - (v0 + H * (1 - uv.getY(i))) / 2048)
    batch(g.rotateY(a).translate(x, y, z), 0xffffff, labels)
    u0 += W + 8
  }
  function beacon(x, y, z) {
    pipe(x, y, z, x, y + 0.18, z, 0.14, black)
    pipe(x, y + 0.18, z, x, y + 0.52, z, 0.103, alarm, glowMat)
    halo(x, y + 0.38, z, 0xff230a, 3.8, 3.8, true)
  }
  function rails(x, y, z, w) {
    const n = Math.ceil(w / 1.94)
    for (let i = 0; i <= n; i++) box(x - w / 2 + (w * i) / n, y + 0.5, z, 0.063, 1, 0.063, zinc)
    for (const dy of [0.52, 1]) box(x, y + dy, z, w, 0.06, 0.062, zinc)
  }
  function lamps(x, y, z, n = 4, color = light) {
    box(x, y, z, n * 0.43 + 0.17, 0.52, 0.33, black)
    for (let i = 0; i < n; i++)
      box(x + 0.43 * (i - (n - 1) / 2), y, z + 0.19, 0.34, 0.31, 0.069, color, glowMat)
    halo(x, y, z + 0.32, color === light ? 0x83ceff : color, 5 + n * 0.68, 3.55)
  }

  // Twin cantilever dock cranes overhang the water with asymmetrical counterweights,
  // ladder cages, tension cables, and suspended spreaders for a clear pier silhouette.
  function crane(x, z, a, tint) {
    local(x, z, a, () => {
      box(0, -0.8, 0, 9, 1.8, 9, 0x596f81, wall, 3)
      for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
          const u = 3 * s,
            v = 2.8 * k
          box(u, 0.63, v, 2, 1.25, 1.56, iron)
          pipe(u, 1, v, u * 0.3, 10, v * 0.81, 0.49, tint, plate)
          pipe(u, 1, v, -u * 0.3, 9, v * 0.81, 0.13, iron)
          pipe(u, 1, v, u * 0.3, 9, -v * 0.81, 0.17, zinc)
        }
        const v = 2.15 * s
        box(0, 9.12, v, 7.44, 0.52, 0.62, tint)
        box(3.5, 10.43, v, 23, 1.23, 0.52, tint, plate, 2)
        box(3.5, 9.74, v, 23.2, 0.17, 0.74, iron)
        box(3.5, 11.12, v, 23.2, 0.17, 0.74, iron)
        for (let i = 0; i < 11; i++) {
          pipe(-7.93 + 2.07 * i, 11, v, -6.9 + 2.07 * i, 9.9, v, 0.078, black)
          pipe(-6.9 + 2.07 * i, 9.9, v, -5.86 + 2.07 * i, 11, v, 0.078, black)
        }
        pipe(-2, 10, v, -1, 16, v, 0.24, tint)
        pipe(2, 10, v, -1, 16, v, 0.24, tint)
        for (const px of [-8, 7.4, 14.9]) pipe(-1, 15.95, v, px, 11, v, 0.059, zinc)
        rails(3.5, 11.2, v, 23)
        pipe(5, 9.73, s * 1.6, 6.3, 6.95, s * 0.85, 0.066, black)
        pipe(8.5, 9.73, s * 1.6, 7.2, 6.95, s * 0.85, 0.066, black)
        box(6.7, 6.73, s * 0.85, 3.1, 0.42, 0.3, orange)
        for (let i = 0; i < 5; i++) box(5.4 + i * 0.62, 6.73, s * 0.85, 0.22, 0.46, 0.34, black)
      }
      for (let i = 0; i < 13; i++) box(-7.8 + i * 1.88, 10.1, 0, 0.32, 0.6, 4.24, tint)
      box(-1, 15.99, 0, 0.84, 0.34, 4.7, tint)
      beacon(-1, 16.17, 2.1)
      beacon(14.8, 11.21, 2.12)
      box(-5.96, 9.86, 0, 3.77, 3.26, 4.12, 0x586776, plate, 2)
      box(6.74, 9.71, 0, 4, 0.34, 3.63, iron)
      box(6.7, 6.7, 0, 2, 0.22, 1.9, zinc)
      box(1.33, 9.45, 2.96, 2.96, 2.85, 1.76, tint)
      box(1.33, 9.74, 3.05, 3, 1.54, 1.98, 0xffbb5c, glowMat)
      for (let i = 0; i < 5; i++) box(-0.15 + i * 0.74, 9.74, 4.06, 0.08, 1.58, 0.08, black)
      box(1.33, 10.64, 3.07, 3.33, 0.26, 2.19, iron)
      for (let i = 0; i < 21; i++) box(-1.73, 1.14 + i * 0.42, 2.86, 0.64, 0.04, 0.055, zinc)
      for (let i of [-1, 1]) box(-1.73 + i * 0.31, 5.25, 2.86, 0.056, 8.56, 0.055, zinc)
      lamps(0.92, 7.88, 3.4)
      lamps(11, 9.55, 2.21, 3)
      label(-4.4, 10.43, 2.44, 4.5, 0.87, 'PORT  12')
    })
  }
  crane(-12, -25.1, 0.06, 0xff4821)
  crane(26, 7, half + 0.39, 0xd53524)
  crane(-26, 12, -0.67, 0xd18226)

  function depot(x, z, a, w, d, h, hot, num, text) {
    local(x, z, a, () => {
      const f = d / 2,
        edge = hot ? alarm : cyan,
        tint = hot ? 0xff9989 : 0x658db8
      block(0, 0, w, d, h)
      box(0, h / 2, 0, w, h, d, tint, hot ? cargo : plate, 3.7)
      box(0, 0.61, 0, w + 0.09, 1.22, d + 0.09, 0x727d89, wall, 3)
      box(0, h - 0.19, 0, w + 0.48, 0.38, d + 0.56, black)
      box(0, h - 0.4, 0, w + 0.39, 0.078, d + 0.51, edge, glowMat)
      for (let sign of [-1, 1]) {
        let u = sign * (w / 2 - 0.23)
        box(u, h * 0.5, f + 0.14, 0.37, h, 0.37, iron)
        box(u, h * 0.47, f + 0.34, 0.09, h * 0.77, 0.05, edge, glowMat)
        box(sign * (w / 2 + 0.065), h * 0.51, 0, 0.12, 0.32, d, zinc)
        for (let i = 0; i < 3; i++) {
          const y = h * 0.53 + i * 0.36
          pipe(sign * (w / 2 + 0.16), y, -f, sign * (w / 2 + 0.16), y, f, 0.135, zinc)
        }
        label(sign * (w / 2 + 0.18), 2.24, 0, d * 0.64, 2.12, num, signs.white, '', sign * half)
      }
      for (let u = -w * 0.5 + 1.15; u < w * 0.5 - 0.8; u += 1.13) {
        box(u, h - 1.42, f + 0.09, 1.08, 1.28, 0.19, black)
        box(
          u,
          h - 1.42,
          f + 0.2,
          0.94,
          1.07,
          0.05,
          rand() > 0.51 ? (hot ? 0xff9867 : 0x9fe5ff) : 0x243450,
          glowMat
        )
        box(u, h - 1.44, f + 0.24, 0.97, 0.062, 0.1, iron)
        box(u, h - 1.44, f + 0.24, 0.055, 1.1, 0.1, iron)
      }
      const u = -w * 0.13
      box(u, 2.12, f + 0.17, 5.37, 4.24, 0.33, black)
      box(u, 2.05, f + 0.36, 4.92, 4.1, 0.09, 0x8199a9, plate, 2)
      for (let i = 0; i < 22; i++) box(u, 0.15 + 0.18 * i, f + 0.425, 4.96, 0.03, 0.044, black)
      for (const dir of [-1, 1]) {
        box(u + dir * 2.52, 1.14, f + 0.46, 0.21, 2.28, 0.15, orange)
        for (let i = 0; i < 6; i++) box(u + dir * 2.52, 0.34 * i + 0.28, f + 0.55, 0.22, 0.15, 0.035, black)
      }
      box(u, 4.49, f + 0.64, 6.39, 0.24, 1.59, iron)
      box(u, 4.29, f + 0.99, 4.4, 0.15, 0.16, edge, glowMat)
      halo(u, 4.2, f + 1.14, edge, 8, 2.51)
      box(u, 4.94, f + 1.29, 5.58, 0.74, 0.19, black)
      label(u, 4.94, f + 1.4, 5.46, 0.65, text, hot ? signs.red : signs.blue, '#0c1820')
      label(w * 0.3, 3.44, f + 0.07, 3.3, 2.81, num)
      label(w * 0.3, 1.71, f + 0.1, 2.55, 0.47, 'BERTH', signs.yellow)
      rails(0, h, f, w)
      box(-1.66, h + 0.78, 0, 4.76, 1.56, 3.35, 0x738399, plate, 2)
      for (let i = 0; i < 6; i++) box(-1.66, h + 0.26 + i * 0.21, 1.7, 4.1, 0.09, 0.07, black)
      pipe(2, h, 1, 2, h + 3.09, 1, 0.072, zinc)
      beacon(2, h + 3.09, 1)
      lamps(w * 0.31, h + 0.46, f + 0.11, 4)
    })
  }
  depot(16.7, -6.8, -half, 13.4, 6.3, 8.4, true, '12', 'CUSTOMS')
  depot(-16.4, 6.7, half, 11.5, 5.86, 7.36, false, '09', 'COLD STORE')
  depot(4.44, 18.1, PI, 14.08, 5.2, 8, true, '14', 'QUARANTINE')

  // Dockside concrete edge, bollards, chain-link fencing, and power cables.
  const meshMap = canvas(128, (c, n) => {
    c.strokeStyle = '#25364a'
    c.lineWidth = 2.83
    for (let i = -n; i <= 2 * n; i += 32) {
      c.moveTo(i, 0)
      c.lineTo(i - n, n)
      c.moveTo(i, 0)
      c.lineTo(i + n, n)
    }
    c.stroke()
  })
  meshMap.wrapS = meshMap.wrapT = T.RepeatWrapping
  meshMap.repeat.set(3.3, 1.8)
  const chainlink = new T.MeshBasicMaterial({
    map: meshMap,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.32,
  })
  for (let i = 0; i < 4; i++)
    local(0, 0, i * half, () => {
      box(0, 0.14, -19.45, 39, 0.32, 0.9, 0x91a3b7, wall, 3)
      for (let j = 0; j < 10; j++) {
        const u = -17.1 + j * 3.8
        box(u - 0.94, 0.31, -19.02, 1.88, 0.18, 0.06, orange)
        box(u + 0.94, 0.31, -19.02, 1.88, 0.18, 0.06, black)
        if (i !== 0 && j !== 3 && j !== 4 && j !== 5) {
          box(u - 1.9, 1.43, -19.17, 0.102, 2.86, 0.12, zinc)
          batch(new T.PlaneGeometry(3.8, 2.41).translate(u, 1.49, -19.19), 0xffffff, chainlink)
          box(u, 2.7, -19.19, 3.8, 0.062, 0.082, zinc)
          box(u, 2.92, -19.19, 3.8, 0.033, 0.047, iron)
        } else {
          pipe(u - 1.9, 0.26, -19.26, u - 1.9, 1.24, -19.26, 0.092, zinc)
          for (const y of [0.83, 1.18]) cable(u - 1.9, y, -19.26, u + 1.9, y, -19.26, 0.15, 0.029)
          if (j % 2 === 0) {
            pipe(u, 0.24, -19.48, u, 1.03, -19.48, 0.29, iron, plain, 12)
            pipe(u, 0.88, -19.48, u, 1.1, -19.48, 0.36, orange, plain, 12)
            box(u, 0.91, -19.16, 0.41, 0.068, 0.07, light, glowMat)
          }
        }
      }
      for (const dir of [-1, 1]) {
        const x = dir * 16.5
        box(x, 4.56, -19.05, 0.26, 9.12, 0.26, iron)
        box(x, 8.4, -19.05, 1.62, 0.11, 0.21, zinc)
        lamps(x, 9.12, -19.02, 5)
        box(x, 1.42, -18.95, 0.38, 2.84, 0.32, orange)
        for (let k = 0; k < 6; k++) box(x, 0.32 + k * 0.4, -18.95, 0.4, 0.18, 0.35, black)
      }
      for (let j = 0; j < 2; j++)
        cable(-16.5, 8.43 + j * 0.34, -19.01, 16.5, 8.47 + j * 0.33, -19.04, 1.58 + j * 0.7)
      cable(16.5, 8.43, -19.01, 18.99, 8.43, -16.5, 0.58)
    })
  // Shipping containers and refrigerated units create distinct cover shapes.
  function freight(x, z, a, id, hot = false, stack = false) {
    local(x, z, a, () => {
      block(0, 0, 6.5, 2.67, stack ? 5.42 : 2.71)
      for (let k = 0; k <= (stack ? 1 : 0); k++) {
        const dy = 2.71 * k,
          isRed = k ? !hot : hot
        const base = isRed ? 0xffb5aa : 0x467c98,
          trim = isRed ? 0x8c2c20 : 0x214158
        box(0, dy + 1.36, 0, 6.32, 2.63, 2.46, base, isRed ? cargo : plate, 2.7)
        for (const s of [-1, 1]) {
          for (let i = 0; i < 21; i++) box(-2.95 + i * 0.295, dy + 1.35, s * 1.24, 0.094, 2.54, 0.07, trim)
          for (const y of [0.1, 2.62]) box(0, dy + y, s * 1.24, 6.46, 0.16, 0.17, trim)
          for (const j of [-1, 1]) box(j * 3.15, dy + 1.35, s * 1.22, 0.16, 2.68, 0.22, trim)
          for (let j = -1; j < 1.1; j += 0.65)
            pipe(s * 3.22, dy + 0.09, j, s * 3.22, dy + 2.62, j, 0.044, zinc)
          for (let y of [0.09, 0.93, 2.56]) box(3.212 * s, dy + y, 0, 0.13, 0.11, 2.5, iron)
          for (let j = 0; j < 3; j++) box(3.24 * s, dy + 1.8 - 0.22 * j, 0.84, 0.12, 0.14, 0.53, black)
          label(0, dy + 1.44, s * 1.284, 3.45, 0.95, k ? 'R–08' : id, signs.white, '', s > 0 ? 0 : PI)
          label(2.42 * s, dy + 2.18, s * 1.287, 1.02, 0.34, '29  T', '#111a21', signs.yellow, s > 0 ? 0 : PI)
          box(2.93, dy + 2.59, s * 1.34, 0.32, 0.07, 0.07, orange, glowMat)
        }
      }
    })
  }
  freight(-7.75, -1.7, 0, 'N–47', false, true)
  freight(-14.18, -9.6, half, 'D–31', true)
  freight(-6.8, 12.85, 0, 'T–92', true)
  freight(7.84, -1.15, half, 'S–20')
  freight(9.2, -11.64, 0, 'K–05', true)
  freight(11.62, 9.64, 0, 'A–53', false, true)
  freight(-6.96, -11.15, half, 'N–64')

  // Parked forklift with protective roll cage, vertical mast, and hydraulic cylinders.
  local(-5.41, 3.54, 0, () => {
    block(0, 0, 2.14, 3.44, 2.67)
    block(0, -2.16, 1.82, 0.91, 0.35)
    box(0, 0.64, 0.04, 1.95, 0.64, 2.9, iron)
    box(0, 0.91, 0.81, 1.91, 0.89, 1.56, 0xffb335, plate)
    box(0, 1.4, 0.74, 2, 0.17, 1.77, orange)
    box(0, 0.52, 1.57, 2, 0.22, 0.21, black)
    box(0, 0.99, 1.61, 1.76, 0.39, 0.08, black)
    for (let i = 0; i < 4; i++) box(0, 0.86 + 0.083 * i, 1.67, 0.88, 0.033, 0.06, zinc)
    box(0, 1.58, 0.26, 1.02, 1.04, 0.23, black)
    box(0, 1.12, -0.15, 1.04, 0.16, 0.96, black)
    pipe(0.21, 1, -0.82, 0.21, 1.65, -0.67, 0.072, black)
    for (const dir of [-1, 1]) {
      const x = dir * 0.91
      for (const z of [-1, 0.98]) {
        pipe(x * 0.73, 0.43, z, x * 1.17, 0.43, z, 0.43, black, plain, 24)
        pipe(x, 0.43, z, x * 1.18, 0.43, z, 0.29, iron, plain, 16)
        pipe(x, 0.43, z, x * 1.2, 0.43, z, 0.17, orange, plain, 12)
      }
      for (const z of [-0.98, 0.83]) box(x, 1.84, z, 0.126, 1.6, 0.118, black)
      box(x * 0.77, 1.56, -1.47, 0.19, 3.12, 0.25, iron)
      box(x * 0.91, 1.52, -1.47, 0.086, 2.92, 0.1, zinc)
      pipe(x * 0.52, 0.31, -1.29, x * 0.52, 2.95, -1.29, 0.072, zinc)
      box(x * 0.66, 0.23, -2.02, 0.16, 0.099, 1.22, zinc)
      box(x * 0.77, 0.99, 1.68, 0.29, 0.26, 0.061, alarm, glowMat)
      halo(x * 0.77, 1, 1.81, 0xff1908, 2.34)
      box(x, 1.09, -0.42, 0.156, 0.37, 1.39, orange)
    }
    for (let j = 0; j < 4; j++) box(0, 0.83 + 0.64 * j, -1.46, 1.43, 0.118, 0.24, iron)
    box(0, 2.59, 0, 2, 0.18, 2.32, black)
    box(0, 2.67, 0, 2.07, 0.078, 2.38, orange)
    beacon(0.58, 2.74, 0.81)
    label(0, 0.61, 1.707, 0.8, 0.21, 'F–32', signs.white, '#131d23')
  })
  function crates(x, z, n = 1) {
    local(x, z, 0, () => {
      block(0, 0, 1.86, 1.51, n * 0.93)
      for (let j = 0; j < n; j++) {
        const y = 0.93 * j
        box(0, y + 0.47, 0, 1.77, 0.89, 1.44, 0x8294a0, plate)
        for (let l of [0.06, 0.78, 0.85]) box(0, y + l, 0, 1.85, 0.092, 1.5, black)
        for (const s of [-1, 1]) {
          for (let u of [-0.68, 0.68]) {
            box(u, y + 0.45, 0.726 * s, 0.137, 0.85, 0.063, iron)
            box(u, y + 0.75, 0.759 * s, 0.11, 0.21, 0.062, zinc)
          }
          box(0, y + 0.54, 0.756 * s, 0.51, 0.14, 0.044, black)
          box(0, y + 0.54, 0.784 * s, 0.4, 0.05, 0.021, zinc)
          box(0.91 * s, y + 0.5, 0, 0.063, 0.17, 0.81, iron)
          box(0.92 * s, y + 0.83, 0, 0.061, 0.092, 0.52, orange)
        }
      }
    })
  }
  crates(4.29, 5.92)
  crates(6.18, 5.92, 2)
  crates(-4.52, -8.77)
  crates(-15.45, -4.37, 2)
  crates(-9.78, 10.76)
  crates(10.46, -5.7, 2)
  crates(6.66, -13.75)
  crates(15.56, 12.07)
  crates(-3.78, 14.23, 2)
  function barrels(x, z) {
    block(x, z, 1.6, 0.83, 1.08)
    for (let d of [-0.4, 0.4]) {
      pipe(x + d, 0.02, z, x + d, 1.06, z, 0.38, 0xc95237, plate, 18)
      for (let y of [0.06, 0.39, 0.76, 1.05])
        pipe(x + d, y - 0.029, z, x + d, y + 0.03, z, 0.398, iron, plain, 18)
      pipe(x + d, 0.48, z, x + d, 0.66, z, 0.391, orange, plain, 18)
      pipe(x + d + 0.24, 1.06, z, x + d + 0.24, 1.12, z, 0.051, black)
    }
  }
  barrels(-8.04, 1.91)
  barrels(12.32, 3.16)
  barrels(-11.39, -14.77)
  function station(x, z, a, id, labelText, color) {
    local(x, z, a, () => {
      block(0, 0, 1.77, 1.04, 1.29)
      stations.push({ x, z, id, color })
      box(0, 0.64, 0, 1.69, 1.22, 1, 0x8a9eb0, plate)
      box(0, 1.18, 0, 1.81, 0.27, 1.1, black)
      for (let i of [-1, 1]) {
        box(0.66 * i, 0.61, 0, 0.17, 1.25, 1.07, iron)
        box(0.66 * i, 0.65, 0.56, 0.05, 0.79, 0.05, color, glowMat)
        box(0, 1.23, 0.56 * i, 1.67, 0.056, 0.053, color, glowMat)
        label(0, 0.63, 0.521 * i, 1.04, 0.36, labelText, color, '#09121b', i < 0 ? PI : 0)
      }
      halo(0, 1.39, 0.34, color, 2.35)
    })
  }
  station(-3.36, 6.22, 0, 'ammo', 'AMMO', '#60f3fd')
  station(4.42, -7.69, 0, 'power', 'POWER', '#ff9441')
  station(10.74, 2.8, -half, 'nailgun', 'H–8', '#e5b2ff')
  station(-10.22, -6.23, half, 'health', '+ MED +', '#5bffab')

  // Colored lane-marker beacons and hazard stripes along the cargo bays.
  for (const s of [-1, 1]) {
    const x = 5.1 * s,
      z = -5.14,
      c = s < 0 ? alarm : cyan
    block(x, z, 0.58, 0.58, 5.4)
    box(x, 2.68, z, 0.44, 5.36, 0.44, iron)
    for (let i = 0; i < 7; i++) box(x, 0.26 + i * 0.28, z, 0.49, 0.108, 0.49, orange)
    box(x, 3.51, z + 0.22, 0.15, 2.25, 0.05, c, glowMat)
    halo(x, 3.5, z + 0.33, c, 2.5, 5)
    box(x, 5.16, z, 2.12, 0.23, 0.4, iron)
    lamps(x, 5.32, z, 3, c)
    box(x, 5.19, z, 1.87, 0.096, 0.48, c, glowMat)
    cable(x, 5.39, z, s * 16.5, 8.48, -19, 1.55)
    cable(x, 5.39, z, s * 16.5, 8.81, -19, 1.27)
  }
  for (const z of [-5.14, -5.31]) cable(-5.1, 5.31, z, 5.1, 5.28, z, z === -5.14 ? 0.62 : 1.04)
  function lamp(x, y, z, c, strength, r) {
    const l = reflect(new T.PointLight(c, strength, r, 1.57))
    l.position.set(x, y, z)
    return l
  }
  const emergency = lamp(-4.43, 2.89, 3.56, 0xff2914, 31, 9)
  lamp(5.03, 3.41, -1.7, 0x01caff, 45, 11)
  lamp(0.45, 3.61, -12, 0xff8240, 21, 10)
  const paint = canvas(2048, (c, width) => {
    c.scale(width / 40, width / 40)
    c.translate(20, 20)
    c.fillStyle = '#fead32'
    for (const s of [-1, 1]) {
      c.fillRect(s * 2.52, -18, 0.092, 36)
      for (let i = -18; i < 18; i += 1.56) c.fillRect(s * 2.82, i, 0.094, 0.92)
      for (let z of [-15, 5, 13]) {
        c.fillRect(s * 2.48, z, s * 4.63, 0.085)
        c.fillRect(s * 2.48, z + 1.02, s * 4.63, 0.085)
        for (let i = 0; i < 10; i++) {
          c.beginPath()
          const x = s * (2.5 + i * 0.43)
          c.moveTo(x, z)
          c.lineTo(x + s * 0.36, z + 0.99)
          c.lineTo(x + s * 0.56, z + 0.99)
          c.lineTo(x + s * 0.2, z)
          c.fill()
        }
      }
    }
    c.fillStyle = '#d3e2e7'
    c.textAlign = 'center'
    c.font = '900 2.45px Impact, sans-serif'
    for (const z of [-9, 1, 9]) {
      c.fillText('12', 0, z, 2.61)
      for (let k = 0; k < 2; k++) {
        c.beginPath()
        c.moveTo(0, z - 3.54 + k * 0.51)
        c.lineTo(0.96, z - 2.86 + k * 0.51)
        c.lineTo(0, z - 3.14 + k * 0.51)
        c.lineTo(-0.96, z - 2.86 + k * 0.51)
        c.fill()
      }
    }
    c.globalCompositeOperation = 'destination-out'
    for (let j = 0; j < 24000; j++)
      c.fillRect(rand() * 15 - 7.5, rand() * 40 - 20, rand() * 0.1, rand() * 0.24)
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#020710'
    for (let b of boxes) {
      c.shadowColor = '#030716'
      c.shadowBlur = 42
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
      c.shadowBlur = 14
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
    }
  })
  deck.repeat.set(7.21, 7.21)
  const ground = new T.Mesh(
    new T.PlaneGeometry(40, 40),
    new T.MeshPhongMaterial({
      map: deck,
      bumpMap: deck,
      bumpScale: 0.061,
      shininess: 47,
      specular: 0x697b94,
      color: 0x7d8ca0,
    })
  )
  ground.rotation.x = -half
  ground.receiveShadow = true
  scene.add(ground)
  function floorLayer(map, opacity, mode) {
    const m = new T.Mesh(
      new T.PlaneGeometry(40, 40),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        blending: mode,
      })
    )
    m.position.y = 0.008
    m.rotation.x = -half
    m.renderOrder = 1
    scene.add(m)
    return m
  }
  floorLayer(paint, 0.65, T.NormalBlending)
  const pools = canvas(1024, (c, size) => {
    c.scale(size / 40, size / 40)
    c.translate(20, 20)
    function glow(x, z, color, w, h) {
      c.save()
      c.translate(x, z)
      c.scale(w, h)
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, color + 'c4')
      g.addColorStop(0.42, color + '40')
      g.addColorStop(1, color + '00')
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (const s of stations) glow(s.x, s.z, s.color, 1.95, 2.15)
    for (let [x, z, c] of [
      [-5, 4, '#ff3718'],
      [5, -3, '#17caff'],
      [-4.8, -5.1, '#ff1615'],
      [-12, 6, '#26c8fd'],
      [12, -8, '#ff3821'],
      [2.7, 14, '#ff4312'],
    ]) {
      glow(x, z, c, 3.4, 2.67)
      glow(x, z + 1.84, c, 0.57, 4.52)
    }
    c.globalCompositeOperation = 'destination-out'
    for (let j = 0; j < 20000; j++)
      c.fillRect(rand() * 38 - 19, rand() * 38 - 19, 0.45 + 1.71 * rand(), 0.04 * rand())
  })
  const staticGlow = floorLayer(pools, 0.44, T.AdditiveBlending)
  const film = rainFilm(scene, deck)
  // Storm-drain grates running along both sides of the main lane.
  for (let x of [-3.1, 3.1]) {
    box(x, 0.004, 0, 0.19, 0.014, 38, black)
    for (let z = -19; z < 19; z += 0.18) box(x, 0.016, z, 0.19, 0.014, 0.078, zinc)
  }
  for (const [mat, list] of batches) {
    const mesh = reflect(new T.Mesh(mergeGeometries(list), mat))
    mesh.castShadow = mesh.receiveShadow = mat !== glowMat && mat !== labels && mat !== chainlink
    list.forEach(g => g.dispose())
  }
  batches.clear()

  // Slanted rain streaks grouped into a single dynamic line-segment mesh.
  const geometry = new T.BufferGeometry(),
    rain = new Float32Array(3600 * 6)
  for (let i = 0; i < rain.length; i += 6) {
    rain[i] = rand() * 43 - 21.5
    rain[i + 1] = rand() * 12
    rain[i + 2] = rand() * 43 - 21.5
  }
  geometry.setAttribute('position', new T.BufferAttribute(rain, 3).setUsage(T.DynamicDrawUsage))
  const drops = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0xb6ddff,
      opacity: 0.19,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  )
  drops.frustumCulled = false
  scene.add(drops)
  for (let j = 0; j < 12; j++) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: shine,
        color: 0x5d829e,
        blending: T.AdditiveBlending,
        opacity: 0.135,
        transparent: true,
        depthWrite: false,
      })
    )
    const a = (2 * PI * j) / 12
    s.position.set(17.2 * sin(a), 0.83, 17.2 * cos(a))
    s.scale.set(15, 3.48, 1)
    scene.add(s)
    fogPatches.push({ s, x: s.position.x, a })
  }
  let flash = 0,
    next = 7
  function update(dt, t, camera, audio, quality = 1) {
    film(t, quality)
    staticGlow.material.opacity = quality === 0 ? 0.73 : 0.38
    sky.position.copy(camera.position)
    for (let i = 0; i < rain.length; i += 6) {
      const size = 0.22 + 0.013 * (i % 13)
      rain[i] += dt * 4.3
      rain[i + 1] -= dt * (11 + size * 10)
      rain[i + 2] += dt * 0.94
      if (rain[i] > 21.5) rain[i] -= 43
      if (rain[i + 1] < 0) rain[i + 1] += 12
      if (rain[i + 2] > 21.5) rain[i + 2] -= 43
      rain[i + 3] = rain[i] - 0.33 * size
      rain[i + 4] = rain[i + 1] + size
      rain[i + 5] = rain[i + 2] - 0.07 * size
    }
    geometry.attributes.position.needsUpdate = true
    for (const { s, x, a } of fogPatches) s.position.x = x + sin(t * 0.19 + a) * 3.54
    const pulse = 0.34 + 0.66 * Math.pow(0.5 + 0.5 * sin(t * 4.5), 4)
    for (const l of strobes) l.material.opacity = pulse
    emergency.intensity = 18 + 16 * pulse
    next -= dt
    if (next < 0) {
      flash = 0.71
      next = 11 + rand() * 11
    }
    if (flash > 0.38 && flash - dt <= 0.38) audio?.play('thunder', 0.28, 0.6)
    flash = Math.max(0, flash - dt)
    const lightning = flash > 0.55 || (flash > 0.32 && flash < 0.4)
    ambient.intensity = lightning ? 3.5 : 1.56
    sky.material.color.setScalar(lightning ? 2.45 : 1)
  }
  return { boxes, gates, stations, surfaces, shade, shine, update, sun }
}
