import * as THREE from "three";

/**
 * Everything in this file is built so that the cost per frame stays flat:
 * expensive noise is baked to textures once, and all glows, sparks and
 * explosions share a single draw call.
 */

export type Palette = {
  /** Nebula colours, display (sRGB) space. */
  skyBase: number;
  skyA: number;
  skyB: number;
  starTint: number;
  /** Reflection environment, used by every metallic surface. */
  envTop: number;
  envBottom: number;
  envSun: number;
  sun: number;
  fill: number;
  rim: number;
  atmosphere: number;
  planet: "terran" | "lava";
};

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 6; i++) {
      v += a * noise(p);
      p = p * 2.03 + 17.1;
      a *= 0.5;
    }
    return v;
  }
`;

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** sRGB components of a hex colour, with no conversion to linear. */
function displayColor(hex: number) {
  return new THREE.Vector3(
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  );
}

function bake(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return target;
}

export function createSky(renderer: THREE.WebGLRenderer, palette: Palette) {
  const target = bake(
    renderer,
    2048,
    1024,
    /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uBase;
      uniform vec3 uA;
      uniform vec3 uB;
      ${NOISE}
      float stars(vec2 uv, float cells, float density) {
        vec2 g = uv * vec2(2.0, 1.0) * cells;
        vec2 id = floor(g);
        float h = hash(vec3(id, cells));
        vec2 c = vec2(hash(vec3(id, 1.7)), hash(vec3(id, 9.2))) * 0.6 + 0.2;
        float d = length(fract(g) - c);
        return step(1.0 - density, h) * smoothstep(0.16, 0.0, d)
          * (0.35 + 0.65 * hash(vec3(id, 4.4)));
      }
      void main() {
        vec3 p = vec3(vUv * vec2(6.0, 3.0), 1.3);
        vec3 warp = vec3(fbm(p + 3.1), fbm(p + 11.7), 0.0);
        float cloud = fbm(p + warp * 2.2);
        float veil = fbm(p * 0.8 + warp.yxz * 1.6 + 21.0);
        float dust = fbm(p * 2.2 - warp * 1.4 + 7.0);
        float a = smoothstep(0.42, 0.82, cloud);
        float b = smoothstep(0.46, 0.80, veil);
        vec3 color = uBase * (0.55 + 0.7 * cloud);
        color += uA * a * 0.62;
        color += uB * b * 0.50;
        color += (uA + uB) * a * b * 0.55;
        color *= 0.74 * mix(1.0, 0.4, smoothstep(0.48, 0.72, dust));
        float s = stars(vUv, 95.0, 0.10) + stars(vUv, 170.0, 0.10) * 0.6;
        color += vec3(0.86, 0.92, 1.0) * s;
        color += (hash(vec3(gl_FragCoord.xy, 2.0)) - 0.5) / 160.0;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    {
      uBase: { value: displayColor(palette.skyBase) },
      uA: { value: displayColor(palette.skyA) },
      uB: { value: displayColor(palette.skyB) },
    },
  );

  // The bake already holds display-ready colour, so this only copies texels.
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: target.texture } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() { gl_FragColor = texture2D(uMap, vUv); }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2300, 1150), material);
  mesh.position.set(0, -40, -700);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, target };
}

/** Stars that stream past the ship. Motion runs entirely in the vertex shader. */
export function createStarStream(tint: number) {
  const count = 520;
  const positions = new Float32Array(count * 2 * 3);
  const ends = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 16 + Math.pow(Math.random(), 0.7) * 120;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius * 0.7;
    const z = Math.random() * 400;
    positions.set([x, y, z, x, y, z], i * 6);
    ends[i * 2 + 1] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));
  const uniforms = {
    uTravel: { value: 0 },
    uStretch: { value: 1.2 },
    uColor: { value: displayColor(tint) },
  };
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aEnd;
        uniform float uTravel;
        uniform float uStretch;
        varying float vAlpha;
        void main() {
          float z = mod(position.z + uTravel, 400.0) - 385.0;
          vAlpha = smoothstep(-385.0, -220.0, z) * (1.0 - aEnd * 0.85);
          gl_Position = projectionMatrix * modelViewMatrix
            * vec4(position.xy, z - aEnd * uStretch, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() { gl_FragColor = vec4(uColor, vAlpha * 0.7); }
      `,
    }),
  );
  lines.frustumCulled = false;
  return { lines, uniforms };
}

export function createPlanet(renderer: THREE.WebGLRenderer, palette: Palette) {
  const lava = palette.planet === "lava";
  // rgb = surface colour (gamma encoded), a = ocean gloss or lava glow.
  const surface = bake(
    renderer,
    1024,
    512,
    /* glsl */ `
      varying vec2 vUv;
      ${NOISE}
      void main() {
        float th = (1.0 - vUv.y) * 3.14159265;
        float ph = vUv.x * 6.2831853;
        vec3 n = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th));
        vec3 w = vec3(fbm(n * 2.0), fbm(n * 2.0 + 5.2), fbm(n * 2.0 + 9.7));
        float h = fbm(n * 2.3 + w * 1.5);
        float d = fbm(n * 9.0 + w);
        vec3 color;
        float mask;
        ${
          lava
            ? /* glsl */ `
          float ridge = abs(fbm(n * 3.4 + w * 2.0) - 0.5) * 2.0;
          float fine = abs(fbm(n * 8.0 + w * 3.0) - 0.5) * 2.0;
          mask = smoothstep(0.07, 0.0, ridge) + 0.5 * smoothstep(0.07, 0.0, fine)
            + smoothstep(0.33, 0.26, h);
          color = mix(vec3(0.17, 0.12, 0.13), vec3(0.42, 0.30, 0.28), d);
          color *= 0.6 + 0.8 * h;`
            : /* glsl */ `
          float land = smoothstep(0.49, 0.515, h);
          vec3 sea = mix(vec3(0.03, 0.14, 0.36), vec3(0.08, 0.42, 0.60),
            smoothstep(0.36, 0.50, h));
          vec3 ground = mix(vec3(0.22, 0.42, 0.20), vec3(0.62, 0.52, 0.34),
            smoothstep(0.42, 0.62, d));
          ground = mix(ground, vec3(0.50, 0.46, 0.44), smoothstep(0.60, 0.72, h));
          color = mix(sea, ground, land);
          float ice = smoothstep(0.80, 0.90, abs(n.y) + (d - 0.5) * 0.3);
          color = mix(color, vec3(0.93, 0.96, 1.0), ice);
          mask = (1.0 - land) * (1.0 - ice);`
        }
        gl_FragColor = vec4(color, clamp(mask, 0.0, 1.0));
      }
    `,
    {},
  );
  const clouds = bake(
    renderer,
    1024,
    512,
    /* glsl */ `
      varying vec2 vUv;
      ${NOISE}
      void main() {
        float th = (1.0 - vUv.y) * 3.14159265;
        float ph = vUv.x * 6.2831853;
        vec3 n = vec3(-cos(ph) * sin(th), cos(th) * 1.7, sin(ph) * sin(th));
        vec3 w = vec3(fbm(n * 1.7 + 2.0), fbm(n * 1.7 + 8.0), fbm(n * 1.7 + 14.0));
        float c = smoothstep(0.50, 0.74, fbm(n * 2.8 + w * 2.4));
        gl_FragColor = vec4(vec3(c), 1.0);
      }
    `,
    {},
  );

  const sunDirection = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();
  const uniforms = {
    uSurface: { value: surface.texture },
    uClouds: { value: clouds.texture },
    uTime: { value: 0 },
    uSun: { value: sunDirection },
    uAtmosphere: { value: new THREE.Color(palette.atmosphere) },
  };
  const vertexShader = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormalW;
    varying vec3 vView;
    void main() {
      vUv = uv;
      vec4 world = modelMatrix * vec4(position, 1.0);
      vNormalW = normalize(mat3(modelMatrix) * normal);
      vView = cameraPosition - world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `;
  const sphere = new THREE.SphereGeometry(1, 64, 40);
  const body = new THREE.Mesh(
    sphere,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: /* glsl */ `
        uniform sampler2D uSurface;
        uniform sampler2D uClouds;
        uniform float uTime;
        uniform vec3 uSun;
        uniform vec3 uAtmosphere;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vView;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 v = normalize(vView);
          vec4 tex = texture2D(uSurface, vUv);
          vec3 albedo = pow(tex.rgb, vec3(2.2));
          float cloud = texture2D(uClouds, vUv + vec2(uTime * 0.0012, 0.0)).r;
          float ndl = dot(n, uSun);
          float day = smoothstep(-0.12, 0.55, ndl);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          ${
            lava
              ? /* glsl */ `
          vec3 color = mix(albedo, vec3(0.16, 0.07, 0.05), cloud * 0.55) * (0.04 + day * 1.5);
          float pulse = 0.85 + 0.15 * sin(uTime * 0.8 + vUv.x * 40.0);
          color += vec3(1.9, 0.36, 0.05) * tex.a * (1.0 - cloud * 0.7) * pulse;`
              : /* glsl */ `
          vec3 h = normalize(uSun + v);
          float spec = pow(max(dot(n, h), 0.0), 60.0) * tex.a * (1.0 - cloud);
          vec3 color = mix(albedo, vec3(0.92), cloud * 0.9) * (0.015 + day * 1.55);
          color += vec3(1.0, 0.92, 0.78) * spec * 0.9;`
          }
          color += uAtmosphere * rim * (0.12 + day) * 1.4;
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const halo = new THREE.Mesh(
    sphere,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun;
        uniform vec3 uAtmosphere;
        varying vec3 vNormalW;
        varying vec3 vView;
        void main() {
          vec3 n = normalize(vNormalW);
          float edge = max(dot(-n, normalize(vView)), 0.0);
          float glow = pow(smoothstep(0.0, 0.62, edge), 3.0);
          float day = smoothstep(-0.5, 0.6, dot(n, uSun));
          gl_FragColor = vec4(uAtmosphere, glow * (0.08 + 0.75 * day));
        }
      `,
    }),
  );
  halo.scale.setScalar(1.13);
  const group = new THREE.Group();
  group.add(body, halo);
  return { group, body, uniforms, targets: [surface, clouds] };
}

/** Prefiltered reflections. Without these, metallic surfaces render almost black. */
export function createEnvironment(
  renderer: THREE.WebGLRenderer,
  palette: Palette,
) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(palette.envTop) },
      uBottom: { value: new THREE.Color(palette.envBottom) },
      uSunColor: { value: new THREE.Color(palette.envSun) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uSunColor;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(uBottom, uTop, smoothstep(-0.6, 0.7, d.y));
        c += uSunColor * 9.0 * smoothstep(0.90, 0.98, dot(d, normalize(vec3(-0.5, 0.75, 0.5))));
        c += uTop * 4.0 * smoothstep(0.82, 0.96, dot(d, normalize(vec3(0.8, 0.35, 0.4))));
        c += uTop * 1.6 * smoothstep(0.10, 0.0, abs(d.y - 0.12));
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material);
  scene.add(dome);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.03);
  generator.dispose();
  dome.geometry.dispose();
  material.dispose();
  return target;
}

const MAX_GLOWS = 1800;

type Spark = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
  size: number;
  life: number;
  maxLife: number;
};

/**
 * One draw call for every spark, muzzle flash, engine glow and bullet halo.
 * `add` draws a glow for the current frame only; `explode` spawns live sparks.
 */
export class GlowSystem {
  readonly points: THREE.Points;
  private readonly position = new Float32Array(MAX_GLOWS * 3);
  private readonly color = new Float32Array(MAX_GLOWS * 3);
  private readonly size = new Float32Array(MAX_GLOWS);
  private readonly uniforms = { uScale: { value: 600 } };
  private readonly attributes: THREE.BufferAttribute[];
  private readonly sparks: Spark[] = [];
  private readonly pool: Spark[] = [];
  private readonly scratch = new THREE.Color();
  private count = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(this.position, 3);
    const color = new THREE.BufferAttribute(this.color, 3);
    const size = new THREE.BufferAttribute(this.size, 1);
    this.attributes = [position, color, size];
    for (const attribute of this.attributes) {
      attribute.setUsage(THREE.DynamicDrawUsage);
    }
    geometry.setAttribute("position", position);
    geometry.setAttribute("aColor", color);
    geometry.setAttribute("aSize", size);
    this.points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          uniform float uScale;
          varying vec3 vColor;
          void main() {
            vColor = aColor;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = min(aSize * uScale / max(0.5, -mv.z), 320.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = max(0.0, 1.0 - d);
            a = a * a;
            gl_FragColor = vec4(vColor + a * a * 0.6 * max(vColor.r, max(vColor.g, vColor.b)), a);
          }
        `,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  setScale(pixelHeight: number, fovDegrees: number) {
    this.uniforms.uScale.value =
      pixelHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2));
  }

  begin() {
    this.count = 0;
  }

  add(
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    size: number,
  ) {
    if (this.count >= MAX_GLOWS) return;
    const i = this.count;
    const i3 = i * 3;
    this.position[i3] = x;
    this.position[i3 + 1] = y;
    this.position[i3 + 2] = z;
    this.color[i3] = r;
    this.color[i3 + 1] = g;
    this.color[i3 + 2] = b;
    this.size[i] = size;
    this.count += 1;
  }

  spark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    size: number,
    life: number,
  ) {
    // Leave headroom so bullet and engine glows are never starved.
    if (this.sparks.length >= MAX_GLOWS - 400) return;
    const s = this.pool.pop() ?? ({} as Spark);
    this.scratch.setHex(color, THREE.LinearSRGBColorSpace);
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.r = this.scratch.r;
    s.g = this.scratch.g;
    s.b = this.scratch.b;
    s.size = size;
    s.life = life;
    s.maxLife = life;
    this.sparks.push(s);
  }

  explode(p: THREE.Vector3, color: number, power = 1) {
    this.spark(p.x, p.y, p.z, 0, 0, 0, 0xffffff, 4.2 * power, 0.14);
    this.spark(p.x, p.y, p.z, 0, 0, 0, color, 7 * power, 0.4);
    const sparks = Math.round(20 + 18 * power);
    for (let i = 0; i < sparks; i += 1) {
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const speed = (3 + Math.random() * 13) * Math.sqrt(power);
      this.spark(
        p.x,
        p.y,
        p.z,
        Math.cos(t) * s * speed,
        Math.sin(t) * s * speed,
        u * speed,
        i % 3 === 0 ? 0xffe7b8 : color,
        0.25 + Math.random() * 0.55,
        0.35 + Math.random() * 0.6,
      );
    }
    for (let i = 0; i < 7; i += 1) {
      this.spark(
        p.x + (Math.random() - 0.5) * power,
        p.y + (Math.random() - 0.5) * power,
        p.z + (Math.random() - 0.5) * power,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        color,
        (1.4 + Math.random() * 1.6) * power,
        0.35 + Math.random() * 0.4,
      );
    }
  }

  update(dt: number) {
    const drag = Math.exp(-1.7 * dt);
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.pool.push(s);
        this.sparks[i] = this.sparks[this.sparks.length - 1];
        this.sparks.pop();
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= drag;
      s.vy *= drag;
      s.vz *= drag;
    }
  }

  end() {
    for (const s of this.sparks) {
      const t = s.life / s.maxLife;
      this.add(s.x, s.y, s.z, s.r * t, s.g * t, s.b * t, s.size * (0.5 + 0.5 * t));
    }
    this.points.geometry.setDrawRange(0, this.count);
    for (const attribute of this.attributes) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}

export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((object) => {
    if (
      object instanceof THREE.Mesh ||
      object instanceof THREE.Points ||
      object instanceof THREE.LineSegments
    ) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) material.dispose();
    }
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}
