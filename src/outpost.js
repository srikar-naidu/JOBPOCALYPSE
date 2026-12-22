import * as T from 'three'
import { Surfaces } from './colliders.js'
import { buildRange } from './shooting-gallery.js'
import { addWoodland } from './foliage.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import skyURL from '../assets/sky.webp'
import pavement from '../assets/terrain.webp'
import red from '../assets/red.webp'
import metal from '../assets/metal.webp'
import cement from '../assets/cement.webp'
import snow from '../assets/snow.webp'

const { PI, sin, cos, random } = Math,
  V = T.Vector3,
  half = PI / 2
function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function haze(color = '#ffffff', hard = false) {
  return canvas(128, 128, c => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, color)
    g.addColorStop(0.24, color + (hard ? 'ed' : '62'))
    g.addColorStop(0.58, color + (hard ? '82' : '1c'))
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export async function buildWorld(scene, training = false) {
  let seed = 814
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const loader = new T.TextureLoader()
  const [skyMap, road, rust, sheet, concrete, powder] = await Promise.all(
    [skyURL, pavement, red, metal, cement, snow].map(async url => {
      const t = await loader.loadAsync(url)
      t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      return t
    })
  )
  skyMap.wrapT = T.ClampToEdgeWrapping
  const skyGeo = new T.SphereGeometry(102, 80, 54)
  const uv = skyGeo.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    // Allocate higher texel density toward the primary forward view.
    const angle = (u - 0.75) * 2 * PI
    const azimuth = u + 0.53 + 0.094 * sin(angle) + 0.026 * sin(2 * angle)
    uv.setXY(i, azimuth, Math.min(0.997, 0.211 + (v - 0.5) * (1.55 + 0.24 * cos(angle))))
  }
  const sky = new T.Mesh(
    skyGeo,
    new T.MeshBasicMaterial({ map: skyMap, side: T.BackSide, depthWrite: false, fog: false })
  )
  // Smoothly blend the 360-degree panorama seam using explicit screen-space derivatives
  // so mipmaps don't pop where UV longitude wraps around zero.
  sky.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec2 uv0=vec2(fract(vMapUv.x),vMapUv.y);
      vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
      vec4 col=textureGrad(map,uv0,dx,dy);
      if (uv0.x<.065 || uv0.x>.935) {
        float u=uv0.x<.5 ? uv0.x : uv0.x-1.;
        float t=smoothstep(-.065,.065,u);
        float fade=1.-smoothstep(.0,.065,abs(u));
        float x0=1.+min(0.,u)-fade*.035;
        float x1=max(0.,u)+fade*.035;
        col=mix(textureGrad(map,vec2(x0,uv0.y),dx,dy),
                textureGrad(map,vec2(x1,uv0.y),dx,dy),t);
      }
      // Tint the mountain backdrop with cold winter sky light and a soft low sun glow.
      float height=uv0.y;
      float value=dot(col.rgb,vec3(.27,.58,.15));
      float sky=smoothstep(.285,.39,height);
      vec3 cloud=mix(vec3(.29,.335,.37),vec3(.56,.64,.70),sky);
      vec3 horizon=mix(vec3(.35,.395,.40),cloud, smoothstep(.16,.29,height));
      float sun=length((uv0-vec2(.24,.35))*vec2(4.,2.85));
      diffuseColor.rgb=horizon+vec3(1.,.98,.88)*(.38*sqrt(value)+.66*exp(-sun*4.8));
    `
    )
  }
  sky.renderOrder = -10
  scene.add(sky)
  const ambient = new T.HemisphereLight(0xe5f2ff, 0xb4bbb5, 1.85)
  const sun = new T.DirectionalLight(0xfff8e6, 2.78)
  sun.position.set(-7, 14, -26)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -29, right: 29, bottom: -26, top: 26, near: 0.1, far: 74 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.027
  sun.shadow.bias = -0.00032
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.fog = new T.FogExp2(0xb7c4c6, 0.031)
  scene.add(ambient, sun)
  const surfaces = new Surfaces('snow')
  const boxes = [],
    stations = [],
    lights = [],
    fires = [],
    batches = new Map()
  const dark = 0x293643,
    steel = 0x697b87,
    ice = 0xe6f4ff,
    carbon = 0x141d2a,
    redPaint = 0xbd2d23
  const surface = (map, shininess = 12, specular = 0x161b22) =>
    new T.MeshPhongMaterial({ map, bumpMap: map, bumpScale: 0.022, shininess, specular, vertexColors: true })
  const plain = surface(null),
    wall = surface(concrete),
    cargo = surface(rust),
    plate = surface(sheet, 26, 0x343b48),
    frost = surface(powder)
  const emissive = new T.MeshBasicMaterial({ vertexColors: true })
  const shine = haze(),
    shade = haze('#000000', true)
  const transform = new T.Matrix4(),
    normal = new T.Vector3(0, 1, 0)
  function local(x, z, a, fn) {
    const old = transform.clone()
    transform.multiply(new T.Matrix4().makeRotationY(a).setPosition(x, 0, z))
    fn()
    transform.copy(old)
  }
  function batch(g, color, mat = plain) {
    g.applyMatrix4(transform)
    if (mat !== emissive) surfaces.add(g, mat === wall ? 'stone' : mat === frost ? 'snow' : 'metal')
    const n = g.attributes.position.count,
      arr = new Float32Array(3 * n),
      tint = new T.Color(color)
    for (let i = 0; i < n; i++) tint.toArray(arr, i * 3)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push(g.index ? g : g.toNonIndexed())
  }
  function box(x, y, z, w, h, d, c, mat = plain, r = 0, repeat = 0) {
    const g = new T.BoxGeometry(w, h, d)
    if (repeat) {
      let a = g.attributes.uv
      for (let i = 0; i < a.count; i++) {
        const side = i < 8,
          top = i >= 8 && i < 16
        a.setXY(i, (a.getX(i) * (side ? d : w)) / repeat, (a.getY(i) * (top ? d : h)) / repeat)
      }
    }
    batch(g.rotateY(r).translate(x, y, z), c, mat)
  }
  function pipe(x, y, z, X, Y, Z, r, c, mat = plain, n = 8) {
    const p = new V(x, y, z),
      d = new V(X, Y, Z).sub(p)
    const g = new T.CylinderGeometry(r, r, d.length(), n)
    p.addScaledVector(d, 0.5)
    batch(
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(normal, d.normalize())).translate(...p),
      c,
      mat
    )
  }
  function block(x, z, w, d, h) {
    const p = new V(x, 0, z).applyMatrix4(transform)
    const side = Math.abs(transform.elements[0]) < 0.5
    boxes.push({ x: p.x, z: p.z, w: side ? d : w, d: side ? w : d, h })
  }
  function glow(x, y, z, c, size, pulse = false) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: shine,
        color: c,
        blending: T.AdditiveBlending,
        opacity: 0.67,
        transparent: true,
        depthWrite: false,
      })
    )
    s.position.set(x, y, z).applyMatrix4(transform)
    s.scale.setScalar(size)
    scene.add(s)
    if (pulse) lights.push(s)
    return s
  }
  function sign(x, y, z, w, h, str, color = '#f2f1e8', bg = '', rot = 0) {
    const tex = canvas(Math.round((180 * w) / h), 180, (ctx, W, H) => {
      if (bg) {
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, W, H)
      }
      ctx.fillStyle = color
      ctx.font = '900 158px Impact, Arial Black, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(str, W / 2, 152, W * 0.95)
      ctx.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < W * 1.25; i++) ctx.fillRect(rand() * W, rand() * H, rand() * 3, rand() * 6)
    })
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    )
    mesh.position.set(x, y, z)
    mesh.rotation.y = rot
    mesh.applyMatrix4(transform)
    scene.add(mesh)
  }
  function cable(x, y, z, X, Y, Z, bend, r = 0.033) {
    const points = []
    for (let i = 0; i < 13; i++) {
      const t = i / 12
      points.push(new V(x + (X - x) * t, y + (Y - y) * t - 4 * t * (1 - t) * bend, z + (Z - z) * t))
    }
    batch(new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, r, 5), carbon)
  }
  function bank(x, z, w, h, d) {
    const g = new T.SphereGeometry(1, 14, 9),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (0.85 + 0.25 * rand()))
    g.computeVertexNormals()
    batch(g.scale(w, h, d).translate(x, -0.06, z), 0xdeebf7, frost)
  }
  // Exterior fire escapes, catwalks, and pulsing warning beacons.
  function rails(x, y, z, w) {
    for (let i = 0; i <= Math.ceil(w / 1.6); i++)
      box(x - w / 2 + (w * i) / Math.ceil(w / 1.6), y + 0.51, z, 0.06, 1.02, 0.06, dark)
    for (let h of [0.46, 1]) box(x, y + h, z, w, 0.055, 0.055, steel)
  }
  function beacon(x, y, z) {
    pipe(x, y, z, x, y + 0.2, z, 0.135, carbon)
    pipe(x, y + 0.2, z, x, y + 0.48, z, 0.106, 0xff361b, emissive)
    glow(x, y + 0.42, z, 0xff270e, 2.85, true)
  }
  function tower(x, z, a) {
    local(x, z, a, () => {
      for (let side = 0; side < 4; side++)
        local(0, 0, side * half, () => {
          box(-1.6, 4.6, 1.6, 0.24, 9.2, 0.24, dark)
          for (let l of [0, 4]) {
            pipe(-1.6, l, 1.6, 1.6, l + 4, 1.6, 0.107, steel)
            pipe(1.6, l, 1.6, -1.6, l + 4, 1.6, 0.107, steel)
            box(0, l + 4, 1.6, 3.2, 0.19, 0.28, dark)
          }
          rails(0, 8.52, 2.57, 5.15)
          for (let i = -2; i <= 2; i++) box(0.83 * i, 10.05, 1.73, 0.085, 1.65, 0.085, carbon)
        })
      box(0, 8.34, 0, 5.3, 0.38, 5.3, dark)
      box(0, 9, 0, 3.58, 1.2, 3.58, 0xb7c4c6, plate)
      box(0, 10.1, 0, 3.46, 1.21, 3.46, 0xffcd89, emissive)
      box(0, 10.81, 0, 4.2, 0.24, 4.2, dark)
      box(0, 10.99, 0, 4.24, 0.15, 4.24, ice, frost)
      pipe(1.41, 11, 0, 1.41, 14.4, 0, 0.05, carbon)
      beacon(1.41, 14.4, 0)
      box(0, 10.98, 2.14, 2.84, 0.53, 0.26, carbon)
      for (let i = -2; i <= 2; i++) box(i * 0.54, 10.98, 2.29, 0.43, 0.35, 0.035, 0xf5ffff, emissive)
      glow(0, 11, 2.48, 0xb9edff, 6)
    })
  }
  function building(x, z, a, w, d, h, id, title, accent) {
    local(x, z, a, () => {
      const f = d / 2
      block(0, 0, w, d, h)
      box(0, h / 2, 0, w, h, d, 0xc0c7ca, wall, 0, 3)
      box(0, h * 0.53, 0, w + 0.12, 0.63, d + 0.1, accent)
      box(0, h - 1.42, 0, w + 0.17, 1.7, d + 0.16, 0xfcffff, plate, 0, 2.6)
      box(0, h - 0.19, 0, w + 0.41, 0.29, d + 0.42, dark)
      box(0, h, 0, w + 0.53, 0.15, d + 0.56, ice, frost, 0, 3)
      box(0, 0.37, 0, w + 0.16, 0.74, d + 0.16, 0x6a7283, wall, 0, 2)
      const n = Math.floor(w / 1.15)
      for (let i = 1; i < n; i++) {
        let u = -w / 2 + (i * w) / n
        box(u, h - 1.4, f + 0.1, 1.04, 1.02, 0.08, carbon)
        box(u, h - 1.4, f + 0.15, 0.93, 0.91, 0.04, rand() > 0.43 ? 0xffcd8d : 0x344354, emissive)
        box(u, h - 1.4, f + 0.19, 0.036, 0.99, 0.05, dark)
      }
      for (let j of [-1, 1]) {
        box(j * (w * 0.5 - 0.25), h * 0.5, f + 0.14, 0.45, h, 0.45, dark)
        box(j * (w * 0.5 - 0.25), h * 0.52, f + 0.38, 0.21, h * 0.68, 0.03, accent)
        for (let i = 0; i < 3; i++) {
          const px = j * (w * 0.5 + 0.15),
            py = h * 0.59 + i * 0.29
          pipe(px, py, -f, px, py, f, 0.119, steel)
          for (let k = -f + 0.5; k < f; k += 1.4) pipe(px, py, k - 0.06, px, py, k + 0.06, 0.14, carbon)
        }
      }
      const gx = -w * 0.11
      box(gx, 1.94, f + 0.12, 4.96, 3.88, 0.27, carbon)
      box(gx, 1.74, f + 0.281, 4.38, 3.5, 0.1, 0x99a9b5, plate, 0, 2)
      for (let i = 0; i < 13; i++) box(gx, 0.15 + i * 0.263, f + 0.348, 4.41, 0.039, 0.037, carbon)
      for (let j of [-1, 1]) {
        box(gx + 2.35 * j, 1.04, f + 0.27, 0.22, 2.08, 0.24, 0xf9a943)
        for (let i = 0; i < 6; i++) box(gx + 2.35 * j, 0.16 + i * 0.35, f + 0.41, 0.22, 0.15, 0.035, carbon)
      }
      box(gx, 4.04, f + 0.6, 5.5, 0.17, 1.35, dark)
      box(gx, 3.84, f + 0.57, 3.3, 0.12, 0.17, 0xccfaff, emissive)
      glow(gx, 3.82, f + 0.7, 0x8ddcff, 2.6).scale.x = 5
      sign(gx, 4.62, f + 0.22, 5.2, 0.75, title, '#f1f7fc', '#152433')
      const ux = w * 0.5 - 1.68
      box(ux, 2.51, f + 0.102, 2.46, 5.02, 0.12, accent)
      sign(ux, 3.12, f + 0.19, 2.02, 2.29, id)
      sign(ux, 1.72, f + 0.2, 1.99, 0.31, 'SECTOR')
      rails(0, h + 0.1, f - 0.23, w)
      box(-1.7, h + 0.94, -0.6, 4.5, 1.8, 3.6, 0xcfd4d9, plate, 0, 2)
      for (let i = 0; i < 7; i++) box(-1.7, h + 0.35 + 0.17 * i, 1.24, 3.5, 0.078, 0.09, carbon)
      pipe(1, h, 0, 1, h + 3.41, 0, 0.064, dark)
      beacon(1, h + 3.41, 0)
      bank(ux, f + 0.14, 1.72, 0.5, 0.75)
    })
  }
  let range
  if (training) {
    range = buildRange(scene, { box, block, pipe, sign, bank, batch, canvas, rand, wall, plate, frost })
  } else {
    building(16.7, -8, -half, 13, 5.7, 8.18, '07', 'QUARANTINE', 0xb5261d)
    building(-16, 1.5, half, 11, 6, 7.53, '02', 'RELAY STATION', 0x1f5474)
    building(8.7, 16.9, PI, 12, 4.6, 8.43, '04', 'RESEARCH', 0xb7271a)
    building(-13.5, -18.7, 0, 11, 4.8, 8.34, '03', 'POWER GRID', 0xa42919)
    tower(8.36, -21.5, -0.4)
    tower(-16, 22, 2.2)
    tower(24, 7, -half)
    // Perimeter concrete retaining walls, chain-link fences, and razor wire.
    const fence = canvas(128, 128, c => {
      c.lineWidth = 3.5
      c.strokeStyle = '#1c2936'
      for (let i = -128; i <= 256; i += 32) {
        c.moveTo(i, 0)
        c.lineTo(i + 128, 128)
        c.moveTo(i, 0)
        c.lineTo(i - 128, 128)
      }
      c.stroke()
    })
    fence.wrapS = fence.wrapT = T.RepeatWrapping
    fence.repeat.set(28, 1.25)
    const fenceMat = new T.MeshBasicMaterial({ map: fence, alphaTest: 0.32, side: T.DoubleSide })
    for (let i = 0; i < 4; i++)
      local(0, 0, i * half, () => {
        box(0, 0.88, -19.35, 39, 1.76, 0.7, 0xaab4c1, wall, 0, 2)
        box(0, 1.79, -19.35, 39, 0.1, 0.76, ice, frost, 0, 3)
        const mesh = new T.Mesh(new T.PlaneGeometry(39, 1.6), fenceMat)
        mesh.position.set(0, 2.61, -19.33)
        mesh.applyMatrix4(transform)
        scene.add(mesh)
        for (let j = -19; j <= 19; j += 3.8) {
          box(j, 1.79, -19.18, 0.096, 3.58, 0.11, dark)
          pipe(j, 3.44, -19.18, j, 3.89, -18.82, 0.047, dark)
          bank(j, -19, 1.4 + rand(), 0.1 + rand() * 0.45, rand() + 0.48)
        }
        for (let h of [3.36, 3.7, 3.87])
          pipe(-19.4, h, -19 + (h - 3.63), 19.4, h, -19 + (h - 3.63), 0.023, carbon)
        box(0, 1.82, -19, 5.7, 3.64, 0.18, 0xc4d2da, plate, 0, 2)
        for (let j of [-1, 1]) {
          box(j * 2.88, 2.06, -18.89, 0.32, 4.12, 0.33, dark)
          beacon(j * 2.88, 4.13, -18.89)
        }
        box(0, 3.87, -18.91, 6, 0.45, 0.37, carbon)
        sign(0, 3.86, -18.68, 4.5, 0.38, '//   LOCKDOWN   //', '#ffad69')
        sign(0, 1.98, -18.89, 2.42, 1.48, '0' + (i + 1), '#d0d6d3')
        for (let j = 0; j < 3; j++)
          cable(-18, 8 + j * 0.23, -12, 18, 9 + j * 0.31, -11, 2.3 + j * 0.33, 0.039)
        for (let x of [-18, 18]) {
          pipe(x, 0, -12, x, 9.8, -12, 0.132, dark)
          box(x, 8.96, -12, 1.6, 0.11, 0.21, dark)
        }
      })

    function container(x, z, a, id) {
      local(x, z, a, () => {
        block(0, 0, 6.45, 2.63, 2.74)
        box(0, 1.35, 0, 6.35, 2.7, 2.52, 0xcac1b2, cargo, 0, 2.64)
        for (let j of [-1, 1]) {
          for (let l of [0.1, 2.61]) box(0, l, 1.293 * j, 6.51, 0.18, 0.1, 0x762922)
          for (let k of [-1, 1]) box(k * 3.153, 1.35, 1.25 * j, 0.17, 2.68, 0.17, 0x6f2924)
          for (let k = -1; k <= 1; k += 0.64) pipe(j * 3.2, 0.17, k, j * 3.2, 2.56, k, 0.044, steel)
          for (let l of [0.15, 1.1, 2.55]) box(j * 3.219, l, 0, 0.088, 0.08, 2.54, dark)
          sign(0, 1.37, j * 1.286, 2.7, 0.98, id, '#f1dfca', '', j < 0 ? PI : 0)
          sign(2.33 * j, 2.15, j * 1.293, 0.87, 0.29, 'MAX  29 T', '#1f1b18', '#e5b646', j < 0 ? PI : 0)
          bank(-1.6 * j, 1.32 * j, 1.54, 0.26, 0.56)
        }
        box(0, 2.74, 0, 6.5, 0.12, 2.68, ice, frost, 0, 2.5)
        bank(0.88, 0, 2.28, 0.27, 1.28)
      })
    }
    container(-6.19, -1.8, -0.5 * PI, 'C – 19')
    container(8.13, -9.41, 0, 'RX – 5')
    container(-9.45, 11.38, 0, 'C – 16')
    container(12.81, 8.32, half, 'HX – 2')
    function crate(x, z, n = 1, w = 1.72, d = 1.4) {
      local(x, z, 0, () => {
        block(0, 0, w, d, 0.96 * n)
        for (let k = 0; k < n; k++) {
          const j = k * 0.96
          box(0, j + 0.48, 0, w, 0.9, d, 0x98a4a8, plate)
          for (let h of [0.11, 0.72, 0.88]) box(0, j + h, 0, w + 0.065, 0.1, d + 0.06, carbon)
          for (let l of [-1, 1]) {
            for (let u of [-0.38, 0.38]) {
              box(u * w, j + 0.47, l * d * 0.5, 0.13, 0.9, 0.085, dark)
              box(u * w, j + 0.74, l * (d * 0.5 + 0.054), 0.11, 0.22, 0.07, steel)
            }
            box(0, j + 0.46, l * (d * 0.5 + 0.004), 0.42, 0.12, 0.065, carbon)
            box(0, j + 0.46, l * (d * 0.5 + 0.047), 0.35, 0.043, 0.023, steel)
            for (let m = -0.35; m < 0.4; m += 0.233) box(l * w * 0.5, j + 0.38, d * m, 0.09, 0.38, 0.07, dark)
            box(l * w * 0.5, j + 0.81, 0, 0.096, 0.06, 0.55, 0xd58432)
          }
        }
        box(0, n * 0.96, 0, w + 0.04, 0.047, d, ice, frost)
      })
    }
    crate(-4.27, 1.03)
    crate(-2.87, -9.2, 2)
    crate(-4.62, -9.2)
    crate(4.97, 5.75, 2)
    crate(3.21, 5.75)
    crate(8, 12.41)
    crate(-15, -11.4, 2)
    crate(-16.77, -11.4)
    crate(12, 1, 1, 2, 1.5)
    crate(-2.96, 15, 2)
    // Wrecked evacuation bus with fire damage along its side.
    local(7.84, -0.53, 0, () => {
      block(0, 0, 2.6, 8.25, 2.95)
      box(0, 1.26, 0, 2.53, 1.73, 8.19, 0xff7660, plate, 0, 1.5)
      box(0, 2.22, 0, 2.54, 1.34, 8.04, 0x12202e)
      box(0, 2.88, 0, 2.67, 0.22, 8.23, 0xcb3223)
      box(0, 0.42, 0, 2.56, 0.12, 8.24, carbon)
      box(0, 3.06, 0, 2.67, 0.19, 8.24, ice, frost, 0, 2)
      box(0, 3.27, -1, 2, 0.32, 3.5, 0xa0b9ca, plate)
      box(0, 2.19, 4.115, 2.4, 1.38, 0.05, 0x324760, plate)
      for (let i of [-1, 1]) {
        box(i * 1.275, 1.35, 0, 0.035, 0.16, 8.12, 0xffe8c1)
        box(i * 1.275, 1.56, 0, 0.07, 0.07, 8.12, carbon)
        box(i * 1.275, 2.44, 0, 0.055, 0.05, 8.12, dark)
        for (let k = -4; k <= 4; k++) {
          box(i * 1.28, 2.15, k, 0.064, 1.32, 0.084, carbon)
          if (k === 4) continue
          box(i * 1.278, 1.99, k + 0.5, 0.012, 0.81, 0.94, k % 3 ? 0x47638a : 0x28394a, plate)
          box(i * 1.278, 2.63, k + 0.5, 0.012, 0.31, 0.94, 0x7592a9, plate)
          if (k !== -1) box(i * 1.277, 1, k, 0.03, 0.91, 0.018, carbon)
        }
        for (let k of [-0.22, 0.22]) {
          box(i * 1.31, 1.51, k, 0.043, 2.27, 0.45, carbon)
          box(i * 1.34, 1.58, k, 0.024, 2.06, 0.385, 0x9caaba, plate)
          box(i * 1.36, 1.87, k, 0.021, 1.24, 0.32, 0x151f29)
          box(i * 1.38, 1.01, k, 0.043, 0.039, 0.24, 0xf6a942)
        }
        box(i * 1.35, 0.46, 0, 0.18, 0.1, 1, steel)
        sign(i * 1.305, 0.97, 1.24, 1.16, 0.41, 'RESCUE', '#ede5cd', '', half * i)
        for (let j = 0; j < 7; j++) box(i * 1.294, 0.63 + j * 0.062, -1.34, 0.04, 0.031, 1.1, dark)
        box(i * 0.593, 2.16, 4.16, 1.127, 1.01, 0.04, 0x304960)
        pipe(i * 0.97, 1.69, 4.21, i * 0.23, 2.01, 4.21, 0.026, carbon)
        pipe(i * 1.2, 2.56, 4.08, i * 1.56, 2.56, 4.12, 0.035, dark)
        box(i * 1.52, 2.34, 4.12, 0.18, 0.45, 0.12, carbon)
        for (let k of [-2.7, 2.7]) {
          pipe(i * 1.1, 0.58, k, i * 1.36, 0.58, k, 0.59, 0x141820, plain, 26)
          pipe(i * 1.36, 0.58, k, i * 1.375, 0.58, k, 0.48, 0x282e37, plain, 24)
          pipe(i * 1.375, 0.58, k, i * 1.38, 0.58, k, 0.42, carbon, plain, 24)
          pipe(i * 1.38, 0.58, k, i * 1.39, 0.58, k, 0.34, steel, plain, 24)
          pipe(i * 1.39, 0.58, k, i * 1.4, 0.58, k, 0.277, dark, plain, 20)
          pipe(i * 1.4, 0.58, k, i * 1.43, 0.58, k, 0.145, steel, plain, 16)
          for (let q = 0; q < 8; q++) {
            const y = 0.58 + 0.22 * sin(q * 0.7854),
              z = k + 0.22 * cos(q * 0.7854)
            pipe(i * 1.4, y, z, i * 1.425, y, z, 0.035, 0x101725)
          }
        }
        box(0, 0.5, i * 4.11, 2.6, 0.24, 0.13, dark)
        box(i * 1, 0.83, 4.12, 0.33, 0.2, 0.08, 0xff9533, emissive)
        glow(i, 0.83, 4.24, 0xff5222, 1.3)
        sign(0, 1, i * 4.108, 1.65, 0.31, 'EVAC   //   09', '#efdcbd', '', i === 1 ? 0 : PI)
      }
      sign(0, 2.78, 4.173, 2.24, 0.26, '09  /  OUT OF SERVICE', '#ffc661', '#0d141a')
      bank(-1, 4, 1.16, 0.5, 1.21)
    })
    // Each buy station pairs a glowing 3D beacon with a color-coded radar square.
    function station(x, z, a, id, label, color) {
      local(x, z, a, () => {
        block(0, 0, 1.77, 1.04, 1.29)
        stations.push({ x, z, id, color })
        box(0, 0.64, 0, 1.69, 1.22, 1, 0x97ada9, plate)
        box(0, 1.18, 0, 1.81, 0.27, 1.1, carbon)
        for (let i of [-1, 1]) {
          box(0.66 * i, 0.61, 0, 0.17, 1.25, 1.07, dark)
          box(0.66 * i, 0.65, 0.56, 0.05, 0.79, 0.05, color, emissive)
          box(0, 1.23, 0.56 * i, 1.67, 0.056, 0.053, color, emissive)
          sign(0, 0.63, 0.521 * i, 1.04, 0.36, label, color, '#09121b', i < 0 ? PI : 0)
        }
        glow(0, 1.39, 0.34, color, 1.54)
      })
    }
    station(-3.9, 6.45, 0.0, 'ammo', 'AMMO', '#60f3fd')
    station(2.15, -7, 0, 'power', 'POWER', '#ff9441')
    station(10.98, -4.76, half, 'shotgun', 'H–8', '#e5b2ff')
    station(-10.35, -7.2, half, 'health', '+ MED +', '#5bffab')
    function burn(x, z) {
      block(x, z, 0.81, 0.81, 1.12)
      pipe(x, 0.01, z, x, 1.14, z, 0.392, 0x732f20, plain, 18)
      for (let y of [0.05, 0.4, 0.83, 1.13]) pipe(x, y - 0.04, z, x, y + 0.04, z, 0.405, dark, plain, 18)
      pipe(x, 1.172, z, x, 1.19, z, 0.37, 0xffb042, emissive, 18)
      const lamp = new T.PointLight(0xff4513, 21, 7, 1.55)
      lamp.position.set(x, 1.57, z)
      scene.add(lamp)
      const flame = glow(x, 1.44, z, 0xff5a0b, 3.71)
      const sparks = []
      for (let i = 0; i < 17; i++) {
        const s = glow(x, 1.35, z, i < 7 ? 0xff7822 : 0xffcb43, 0.6)
        sparks.push(s)
      }
      fires.push({ x, z, lamp, flame, sparks })
    }
    burn(-4.29, -3.18)
    burn(6.11, 2.31)
    const blue = new T.PointLight(0x24b6ff, 10, 6)
    blue.position.set(-3.95, 1.71, 6.7)
    scene.add(blue)
  }
  // Ground surface markings and pre-baked ambient contact shadows.
  road.repeat.set(6, 6)
  const floor = new T.Mesh(
    new T.PlaneGeometry(44, 44),
    new T.MeshPhongMaterial({
      map: road,
      bumpMap: road,
      bumpScale: 0.073,
      shininess: 29,
      specular: 0x373c40,
    })
  )
  // Blend fresh snow with packed tire tracks across three noise frequencies
  // so snow coverage varies organically without visible tiling.
  floor.material.onBeforeCompile = shader => {
    shader.uniforms.powder = { value: powder }
    shader.fragmentShader =
      'uniform sampler2D powder;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 uv0 = vMapUv;
      vec3 road = texture2D(map, uv0).rgb;
      float drift = texture2D(map, uv0.yx * .38 + .29).g;
      vec3 fresh = texture2D(powder, uv0 * 1.76).rgb;
      float lane = abs((uv0.x - 3.) * 7.333 + sin(uv0.y * 3.)*.25);
      float track = 1. - smoothstep(.12, .43, abs(lane - .84));
      float snow = smoothstep(.126, .37, .82*road.g + drift*.63 + fresh.g*.085 - .19*track);
      diffuseColor.rgb = mix(road * .64, fresh * vec3(1.,.966,.89), snow);
      `
      )
  }
  floor.rotation.x = -half
  floor.receiveShadow = true
  scene.add(floor)
  const paint = canvas(2048, 2048, c => {
    c.scale(2048 / 40, 2048 / 40)
    c.translate(20, 20)
    c.globalAlpha = training ? 0 : 0.26
    c.fillStyle = '#c9ae70'
    for (let j of [-1, 1]) {
      c.fillRect(j * 2.35, -19, 0.09, 38)
      for (let i = -19; i < 19; i += 2.6) c.fillRect(j * 2.62, i, 0.1, 1.3)
    }
    c.fillStyle = '#f7f5eb'
    c.font = 'bold 2.4px Impact, sans-serif'
    c.textAlign = 'center'
    for (let j of [-13, -3, 8]) {
      c.fillText('07', 0, j, 2.7)
      c.beginPath()
      c.moveTo(0, j - 3)
      c.lineTo(1.05, j - 2.28)
      c.lineTo(0, j - 2.54)
      c.lineTo(-1.05, j - 2.28)
      c.fill()
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 19000; i++) c.fillRect(rand() * 6 - 3, rand() * 40 - 20, rand() * 0.07, rand() * 0.19)
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#041120'
    for (let b of boxes) {
      c.shadowColor = '#030a17'
      c.shadowBlur = 41
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
      c.shadowBlur = 11
      c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
    }
  })
  const decal = new T.Mesh(
    new T.PlaneGeometry(40, 40),
    new T.MeshBasicMaterial({
      map: paint,
      transparent: true,
      opacity: 0.77,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  )
  decal.rotation.x = -half
  decal.position.y = 0.006
  scene.add(decal)
  for (const [mat, list] of batches) {
    const combined = mergeGeometries(list)
    const mesh = new T.Mesh(combined, mat)
    mesh.castShadow = mesh.receiveShadow = mat !== emissive
    scene.add(mesh)
    list.forEach(g => g.dispose())
  }
  batches.clear()
  addWoodland(scene, boxes, training)
  const flakeGeo = new T.BufferGeometry(),
    positions = new Float32Array(2250 * 3)
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = rand() * 45 - 22.5
    positions[i + 1] = rand() * 14
    positions[i + 2] = rand() * 45 - 22.5
  }
  flakeGeo.setAttribute('position', new T.BufferAttribute(positions, 3))
  const flakes = new T.Points(
    flakeGeo,
    new T.PointsMaterial({ map: shine, transparent: true, depthWrite: false, size: 0.105, opacity: 0.8 })
  )
  scene.add(flakes)
  let flash = 0,
    next = 13
  function update(dt, t, camera, audio) {
    sky.position.copy(camera.position)
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] += dt * (0.97 + 0.39 * sin(t + i))
      positions[i + 1] -= dt * (1.59 + 0.69 * sin(i))
      if (positions[i] > 22.5) positions[i] -= 45
      if (positions[i + 1] < 0) positions[i + 1] = 14
    }
    flakeGeo.attributes.position.needsUpdate = true
    for (const l of lights) l.material.opacity = 0.41 + 0.55 * Math.pow(0.5 + 0.5 * sin(t * 4.7), 3)
    for (const { lamp, x, z, sparks, flame } of fires) {
      const f = rand()
      lamp.intensity = 17 + f * 10
      flame.material.opacity = 0.65 + f * 0.23
      sparks.forEach((s, i) => {
        const k = (i * 0.382 + t * (i < 7 ? 1.31 : 0.56)) % 1
        const w = i < 7 ? 0.74 - 0.48 * k : 0.089 - 0.05 * k
        s.position.set(
          x + 0.29 * cos(i * 72 + k * 2) + k * 0.38,
          1.17 + k * (i < 7 ? 1.08 : 3.4),
          z + 0.23 * sin(i * 13 + k * 4)
        )
        s.scale.set(w, w * 2.4, 1)
        s.material.opacity = 1 - k * k
      })
    }
    next -= dt
    if (next < 0) {
      flash = 0.71
      next = 16 + random() * 15
    }
    if (flash > 0.38 && flash - dt <= 0.38) audio.play('thunder', -0.32, 0.45)
    flash = Math.max(0, flash - dt)
    const lightning = flash > 0.55 || (flash > 0.32 && flash < 0.4)
    ambient.intensity = lightning ? 2.54 : 1.85
    sky.material.color.setScalar(lightning ? 1.65 : 1)
  }
  return { range, boxes, stations, surfaces, shade, shine, update, sun, daylight: true }
}
