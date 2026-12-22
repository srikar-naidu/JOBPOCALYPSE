import * as T from 'three'

// Mobile/low quality reuses the main render; High quality renders a dedicated zoomed view
// into the scope lens so faraway targets stay crisp.
export class Optics {
  constructor() {
    this.target = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
    this.lens = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
    this.sight = new T.PerspectiveCamera()
    this.screen = new T.Scene()
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.uniforms = {
      frame: { value: this.target.texture },
      magnified: { value: this.lens.texture },
      dual: { value: false },
      size: { value: new T.Vector2() },
      scope: { value: 0 },
      daylight: { value: 1 },
      sun: { value: new T.Vector3() },
      detailed: { value: true },
    }
    const finish = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: `
        varying vec2 coord;
        void main() {
          coord = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        uniform sampler2D frame, magnified;
        uniform vec2 size;
        uniform vec3 sun;
        uniform float scope, daylight;
        uniform bool detailed, dual;
        varying vec2 coord;

        vec3 sampleCross(vec2 uv, vec2 span) {
          return .25 * (texture2D(frame, uv + vec2(span.x, 0.)).rgb +
                        texture2D(frame, uv - vec2(span.x, 0.)).rgb +
                        texture2D(frame, uv + vec2(0., span.y)).rgb +
                        texture2D(frame, uv - vec2(0., span.y)).rgb);
        }

        void main() {
          float radius = .235 * min(size.x, size.y);
          vec2 offset = coord - .5;
          vec2 p = offset * size / radius;
          float r = length(p);
          float lens = scope * (1. - smoothstep(.96, 1., r));
          vec2 uv = dual ? coord : .5 + offset / (1. + lens * (.84 - .035 * r*r));
          vec3 color = texture2D(frame, uv).rgb;
          if (detailed) {
            vec3 soft = sampleCross(uv, 1.1 / size);
            // Soften sharp edges and add subtle bloom to bright lights through the lens.
            color = mix(color, soft, .18 + .55 * scope * smoothstep(.99, 1.24, r));
            vec3 glow = sampleCross(uv, 5. / size);
            color += max(glow - .51, vec3(0.)) * .145;
          }

          if (dual && lens > 0.) {
            color = mix(color, texture2D(magnified, .5 + .5 * p).rgb, lens);
          }
          float luma = dot(color, vec3(.2126, .7152, .0722));
          color = mix(vec3(luma), color, mix(.73, .63, daylight));
          color *= mix(vec3(.94, 1., 1.03), vec3(.986, 1.022, 1.), daylight);
          vec2 sunDelta = (coord - sun.xy) * size / size.y;
          float scatter = exp(-dot(sunDelta, sunDelta) * 7.) * sun.z;
          color += vec3(1., .983, .89) * scatter * (.037 + .13 * luma);
          color = color * 1.095 / (1. + color * .15) + vec3(.002, .003, .004);
          color *= 1. - .24 * dot(offset, offset);

          if (lens > 0.) {
            color *= vec3(.87, 1., .90) * (1.065 - .44 * pow(r, 5.));
            // Draw the etched duplex crosshair, distance tick marks, and glowing center dot.
            vec2 a = abs(p);
            float axis = min(a.x, a.y);
            float along = max(a.x, a.y);
            float tick = 1. - smoothstep(.002, .009, abs(mod(along + .06, .12) - .06));
            float width = .002 + .009 * smoothstep(.56, .61, along);
            float mark = max(1. - smoothstep(width, width + .85/radius, axis),
                             tick * (1. - smoothstep(.019,.032,axis)));
            color = mix(color, vec3(.003), lens * mark * smoothstep(.031,.041,r) * .92);
            color += vec3(.55,.006,.001) * exp(-r * 87.) * lens;
            color = mix(color, vec3(1.,.04,.008), lens * (1.-smoothstep(.007,.015,r)));
          }
          gl_FragColor = vec4(color, 1.);
          #include <colorspace_fragment>
        }`,
    })
    this.screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), finish))
  }

  resize(renderer, quality) {
    const size = renderer.getDrawingBufferSize(this.uniforms.size.value)
    const samples = quality === 2 ? 4 : 0
    if (this.target.samples !== samples) {
      this.target.dispose()
      this.target.samples = samples
    }
    this.target.setSize(size.x, size.y)
    const diameter = quality === 2 ? Math.ceil(.47 * Math.min(size.x, size.y)) : 1
    this.lens.setSize(diameter, diameter)
    this.uniforms.detailed.value = quality > 0
  }

  render(renderer, scene, camera, world, scope) {
    const u = this.uniforms
    u.scope.value = scope
    u.daylight.value = world.daylight ? 1 : 0
    const light = u.sun.value
    light.copy(world.sun.position).normalize().transformDirection(camera.matrixWorldInverse)
    const visible = world.daylight && light.z < -.1
    if (visible) light.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5)
    light.z = visible ? 1 : 0
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(scene, camera)
    u.dual.value = scope > 0 && this.lens.width > 1
    if (u.dual.value) {
      const { x, y } = u.size.value
      const window = .47 * Math.min(x, y) / 1.84
      this.sight.copy(camera)
      this.sight.setViewOffset(x, y, (x - window) / 2, (y - window) / 2, window, window)
      renderer.setRenderTarget(this.lens)
      renderer.clear()
      renderer.render(scene, this.sight)
    }
    renderer.setRenderTarget(null)
    renderer.render(this.screen, this.camera)
  }
}
