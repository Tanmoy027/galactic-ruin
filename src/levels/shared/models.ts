import * as THREE from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Vec3 = [number, number, number];

/** A coloured piece of a model. Pieces are merged so a whole ship is 1-2 draws. */
export function part(
  source: THREE.BufferGeometry,
  color: number,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
  scale: Vec3 = [1, 1, 1],
) {
  const geometry = source.index ? source.toNonIndexed() : source;
  for (const name of Object.keys(geometry.attributes)) {
    if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
  }
  geometry.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(...scale),
    ),
  );
  const c = new THREE.Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) colors.set([c.r, c.g, c.b], i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("Model parts could not be merged");
  for (const piece of parts) piece.dispose();
  return merged;
}

/** Flat plate with bevelled edges. Outline is given as x / z pairs. */
export function plate(outline: [number, number][], thickness: number) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.03,
    bevelSegments: 1,
  });
  geometry.translate(0, 0, -thickness / 2);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** Same outline reflected in x, wound the right way round. */
export const mirror = (outline: [number, number][]) =>
  outline.map(([x, z]) => [-x, z] as [number, number]).reverse();

const HALF_PI = Math.PI / 2;

export function createHullMaterial(emissive = 0x000000) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.62,
    roughness: 0.34,
    emissive,
  });
}

export function createLightMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
}

export type EnemyAssets = {
  hull: THREE.BufferGeometry;
  lights: THREE.BufferGeometry;
  hullMaterial: THREE.MeshStandardMaterial;
  hitMaterial: THREE.MeshStandardMaterial;
  lightMaterial: THREE.MeshBasicMaterial;
};

export function createEnemyAssets(): EnemyAssets {
  const wing: [number, number][] = [
    [0.3, -0.9],
    [2.3, -0.5],
    [2.75, 1.25],
    [2.35, 0.75],
    [0.35, 0.85],
  ];
  const hull = merge([
    part(new THREE.ConeGeometry(0.46, 2.3, 8), 0xe8503a, [0, 0, 0.95], [HALF_PI, 0, 0], [1.15, 1, 0.7]),
    part(new THREE.CylinderGeometry(0.46, 0.62, 1.3, 8), 0xb8362c, [0, 0, -0.75], [HALF_PI, 0, 0], [1.2, 1, 0.75]),
    part(plate(wing, 0.1), 0xd8452f, [0, 0, 0], [0, 0, 0.16]),
    part(plate(mirror(wing), 0.1), 0xd8452f, [0, 0, 0], [0, 0, -0.16]),
    part(new THREE.BoxGeometry(0.12, 0.8, 0.9), 0x3a2530, [0.62, 0.42, -0.75], [0.35, 0, -0.35]),
    part(new THREE.BoxGeometry(0.12, 0.8, 0.9), 0x3a2530, [-0.62, 0.42, -0.75], [0.35, 0, 0.35]),
    part(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 6), 0x2a2230, [1.55, 0.18, 0.9], [HALF_PI, 0, 0]),
    part(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 6), 0x2a2230, [-1.55, 0.18, 0.9], [HALF_PI, 0, 0]),
    part(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 10), 0x2a2230, [0.42, -0.05, -1.4], [HALF_PI, 0, 0]),
    part(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 10), 0x2a2230, [-0.42, -0.05, -1.4], [HALF_PI, 0, 0]),
  ]);
  const lights = merge([
    part(new THREE.SphereGeometry(0.3, 10, 8), 0xffb347, [0, 0.27, 0.45], [0, 0, 0], [0.8, 0.55, 1.6]),
    part(new THREE.BoxGeometry(1.5, 0.05, 0.08), 0xff5a2a, [1.35, 0.3, 0.72], [0, 0.03, 0.16]),
    part(new THREE.BoxGeometry(1.5, 0.05, 0.08), 0xff5a2a, [-1.35, 0.3, 0.72], [0, -0.03, -0.16]),
    part(new THREE.SphereGeometry(0.11, 6, 6), 0xffd9a0, [2.7, 0.45, 1.2]),
    part(new THREE.SphereGeometry(0.11, 6, 6), 0xffd9a0, [-2.7, 0.45, 1.2]),
  ]);
  return {
    hull,
    lights,
    hullMaterial: createHullMaterial(0x3a0c05),
    hitMaterial: createHullMaterial(0xff8866),
    lightMaterial: createLightMaterial(),
  };
}

export type RockAssets = {
  rocks: THREE.BufferGeometry[];
  crystal: THREE.BufferGeometry;
  ring: THREE.BufferGeometry;
  heavy: THREE.BufferGeometry;
  rockMaterial: THREE.MeshStandardMaterial;
  crystalMaterial: THREE.MeshStandardMaterial;
  ringMaterial: THREE.MeshStandardMaterial;
  heavyMaterial: THREE.MeshStandardMaterial;
  hitMaterial: THREE.MeshStandardMaterial;
};

/** Lumpy, cratered boulder with darker craters and lighter ridges. */
function createRock(seed: number, dark: number, light: number) {
  // Weld the vertices so the rock is shaded smoothly instead of as flat facets.
  const facets = new THREE.IcosahedronGeometry(1, 9);
  facets.deleteAttribute("uv");
  facets.deleteAttribute("normal");
  const geometry = mergeVertices(facets, 1e-4);
  facets.dispose();
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const random = (n: number) => {
    const s = Math.sin((seed + 1) * 91.7 + n * 47.3) * 43758.5453;
    return s - Math.floor(s);
  };
  const craters = Array.from({ length: 7 }, (_, i) => ({
    direction: new THREE.Vector3(
      random(i) - 0.5,
      random(i + 20) - 0.5,
      random(i + 40) - 0.5,
    ).normalize(),
    size: 0.25 + random(i + 60) * 0.35,
  }));
  const stretch = [0.8 + random(80) * 0.35, 0.75 + random(81) * 0.3, 0.9 + random(82) * 0.3];
  const v = new THREE.Vector3();
  const from = new THREE.Color(dark);
  const to = new THREE.Color(light);
  const mixed = new THREE.Color();
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i).normalize();
    let h =
      0.16 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) +
      0.09 * Math.sin(v.y * 6.3 + seed * 3) * Math.cos(v.z * 5.9) +
      0.045 * Math.sin(v.z * 13.1 + seed) * Math.cos(v.x * 12.3) +
      0.02 * Math.sin(v.x * 27.7 + seed) * Math.sin(v.y * 25.1) * Math.cos(v.z * 23.9);
    for (const crater of craters) {
      const d = v.distanceTo(crater.direction) / crater.size;
      if (d < 1) h -= 0.16 * crater.size * (1 - d * d) * 2;
      else if (d < 1.25) h += 0.05 * crater.size;
    }
    mixed.lerpColors(from, to, THREE.MathUtils.clamp(0.5 + h * 2.4, 0, 1));
    colors.set([mixed.r, mixed.g, mixed.b], i * 3);
    v.multiplyScalar(1 + h);
    position.setXYZ(i, v.x * stretch[0], v.y * stretch[1], v.z * stretch[2]);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createRockAssets(dark: number, light: number): RockAssets {
  const shards = [0, 1, 2, 3, 4].map((i) =>
    part(
      new THREE.OctahedronGeometry(1, 0),
      i % 2 ? 0x9fe9ff : 0x55c8ff,
      [Math.sin(i * 2.4) * 0.28, (i - 2) * 0.12, Math.cos(i * 2.4) * 0.28],
      [i * 1.3, i * 0.7, i * 2.1],
      [0.3, 1.05 - i * 0.1, 0.3],
    ),
  );
  const metal = (options: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      ...options,
    });
  return {
    rocks: [0, 1, 2, 3, 4].map((seed) => createRock(seed, dark, light)),
    crystal: merge(shards),
    ring: merge([
      part(new THREE.TorusGeometry(1, 0.16, 8, 28), 0x55504c),
      part(new THREE.TorusGeometry(1, 0.1, 6, 28), 0xffa040, [0, 0, 0.1]),
      ...[0, 1, 2, 3].map((i) =>
        part(
          new THREE.BoxGeometry(0.42, 0.42, 0.42),
          0x77706a,
          [Math.cos(i * HALF_PI), Math.sin(i * HALF_PI), 0],
          [0, 0, i * HALF_PI],
        ),
      ),
    ]),
    heavy: merge([
      part(new THREE.IcosahedronGeometry(0.86, 1), 0x3c2a55),
      ...[0, 1, 2].map((i) =>
        part(
          new THREE.TorusGeometry(0.93, 0.07, 6, 28),
          0xb060ff,
          [0, 0, 0],
          [i * 1.05, i * 1.05, 0],
        ),
      ),
    ]),
    rockMaterial: metal({ roughness: 0.95, metalness: 0.02, flatShading: false }),
    crystalMaterial: metal({ roughness: 0.12, metalness: 0.25, emissive: 0x1277b0, emissiveIntensity: 0.8 }),
    ringMaterial: metal({ roughness: 0.35, metalness: 0.7, emissive: 0x662200 }),
    heavyMaterial: metal({ roughness: 0.3, metalness: 0.6, emissive: 0x35105e }),
    hitMaterial: metal({ roughness: 0.6, metalness: 0.1, emissive: 0xff5533, emissiveIntensity: 1.2 }),
  };
}

export type PickupAssets = {
  core: THREE.BufferGeometry;
  booster: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
};

export function createPickupAssets(): PickupAssets {
  return {
    core: merge([
      part(new THREE.IcosahedronGeometry(0.42, 0), 0x8dfcff),
      part(new THREE.TorusGeometry(0.85, 0.06, 6, 32), 0xffc94d, [0, 0, 0], [HALF_PI, 0, 0]),
      part(new THREE.TorusGeometry(0.85, 0.06, 6, 32), 0xffc94d),
    ]),
    booster: merge([
      part(new THREE.ConeGeometry(0.55, 0.8, 4), 0xff9a3c, [0, 0.62, 0]),
      part(new THREE.ConeGeometry(0.55, 0.8, 4), 0xff6a2a, [0, -0.1, 0]),
      part(new THREE.TorusGeometry(1, 0.05, 6, 32), 0xffd9a0, [0, 0.2, 0], [HALF_PI, 0, 0]),
    ]),
    material: createLightMaterial(),
  };
}

export function createBoss() {
  const wing: [number, number][] = [
    [0.9, -2.4],
    [5.2, -1.6],
    [7.2, 1.9],
    [6.3, 1.4],
    [4.4, 0.4],
    [3.2, 1.6],
    [1.0, 1.8],
  ];
  const fin: [number, number][] = [
    [0.4, -2.6],
    [2.6, -3.4],
    [2.0, -0.4],
    [0.5, 0.4],
  ];
  const hull = merge([
    part(new THREE.CylinderGeometry(1.1, 1.75, 4.6, 10), 0x4a2a66, [0, 0, -0.4], [HALF_PI, 0, 0], [1.15, 1, 0.8]),
    part(new THREE.ConeGeometry(1.12, 2.9, 10), 0x6b3a86, [0, -0.05, 3.3], [HALF_PI, 0, 0], [1.15, 1, 0.7]),
    part(plate(wing, 0.28), 0x3d2358, [0, -0.1, 0], [0, 0, 0.1]),
    part(plate(mirror(wing), 0.28), 0x3d2358, [0, -0.1, 0], [0, 0, -0.1]),
    part(plate(fin, 0.2), 0x583078, [0, 0.4, 0], [0, 0, 0.85]),
    part(plate(mirror(fin), 0.2), 0x583078, [0, 0.4, 0], [0, 0, -0.85]),
    ...[-3.1, 3.1].flatMap((x) => [
      part(new THREE.CylinderGeometry(0.42, 0.55, 3.2, 10), 0x241733, [x, -0.1, 0.5], [HALF_PI, 0, 0]),
      part(new THREE.CylinderGeometry(0.2, 0.26, 2, 8), 0x8a7aa0, [x, -0.1, 2.6], [HALF_PI, 0, 0]),
    ]),
    ...[-1.5, 0, 1.5].map((x) =>
      part(new THREE.CylinderGeometry(0.5, 0.62, 1.1, 12), 0x241733, [x, 0, -2.9], [HALF_PI, 0, 0]),
    ),
  ]);
  const lights = merge([
    part(new THREE.SphereGeometry(0.75, 20, 14), 0xff4c9a, [0, 0.75, 1.3], [0, 0, 0], [0.9, 0.7, 1.5]),
    part(new THREE.BoxGeometry(3.6, 0.09, 0.14), 0x66f4ff, [3.4, 0.42, -1.1], [0, -0.18, 0.1]),
    part(new THREE.BoxGeometry(3.6, 0.09, 0.14), 0x66f4ff, [-3.4, 0.42, -1.1], [0, 0.18, -0.1]),
    ...[-3.1, 3.1].map((x) =>
      part(new THREE.TorusGeometry(0.26, 0.07, 6, 16), 0xff3f8a, [x, -0.1, 3.6]),
    ),
    ...[-1.5, 0, 1.5].map((x) =>
      part(new THREE.CircleGeometry(0.5, 16), 0xff7a50, [x, 0, -3.47], [0, Math.PI, 0]),
    ),
  ]);
  const hullMaterial = createHullMaterial(0x16041f);
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(hull, hullMaterial),
    new THREE.Mesh(lights, createLightMaterial()),
  );
  const shield = new THREE.Mesh(
    new THREE.TorusGeometry(6.6, 0.05, 6, 80),
    new THREE.MeshBasicMaterial({
      color: 0x67f7ff,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  shield.rotation.x = HALF_PI;
  group.add(shield);
  return { group, hullMaterial, shield };
}

/** Black hole drawn on one camera-facing quad: horizon, photon ring, lensed disk. */
export function createBlackHole() {
  const uniforms = { uTime: { value: 0 }, uFade: { value: 0 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() {
          vP = position.xy * 4.6;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uFade;
        varying vec2 vP;
        float hash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
            mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        // Streaks spiral with radius; cos/sin keeps the seam at +-pi invisible.
        float streaks(vec2 p, float r) {
          float a = atan(p.y, p.x) + uTime * 1.6 / (0.4 + r * 0.6) + r * 1.3;
          vec2 c = vec2(cos(a), sin(a));
          return 0.35 + 0.9 * noise(c * 3.0 + r * 5.0) * (0.5 + noise(c * 1.5 + r * 8.0));
        }
        vec3 heat(float t) {
          return mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.36, 0.06), smoothstep(0.0, 0.55, t))
            * mix(1.0, 0.25, smoothstep(0.5, 1.0, t));
        }
        void main() {
          float ca = cos(0.32);
          float sa = sin(0.32);
          vec2 p = vec2(ca * vP.x + sa * vP.y, -sa * vP.x + ca * vP.y);
          float r = length(p);
          float horizon = 1.0 - smoothstep(0.97, 1.03, r);
          float doppler = 1.0 - 0.55 * clamp(p.x / 3.0, -1.0, 1.0);
          vec3 color = vec3(0.0);

          // Light from the far side of the disk, bent up and over the horizon.
          float lt = clamp((r - 1.12) / 1.25, 0.0, 1.0);
          float lens = smoothstep(1.05, 1.2, r) * (1.0 - smoothstep(1.5, 2.4, r));
          color += heat(lt) * lens * streaks(p, r) * 1.1 * doppler;
          color += vec3(1.0, 0.88, 0.66) * exp(-pow((r - 1.07) / 0.035, 2.0)) * 1.3;

          // The near side of the disk crosses in front of the horizon.
          vec2 e = vec2(p.x, p.y / 0.20);
          float er = length(e);
          float et = clamp((er - 1.45) / 2.75, 0.0, 1.0);
          float disk = smoothstep(1.4, 1.65, er) * (1.0 - smoothstep(2.6, 4.3, er));
          float near = 1.0 - smoothstep(-0.02, 0.02, p.y);
          disk *= mix(1.0 - horizon, 1.0, near);
          color += heat(et) * disk * streaks(e, er) * 1.7 * doppler;

          color += vec3(0.9, 0.3, 0.1) * 0.22 * pow(max(0.0, 1.0 - r / 4.5), 2.0) * (1.0 - horizon);
          float shade = 0.75 * (1.0 - smoothstep(1.0, 3.0, r));
          float alpha = max(max(horizon, disk * 0.8), shade);
          gl_FragColor = vec4(color, alpha) * uFade;
        }
      `,
    }),
  );
  mesh.renderOrder = 3;
  return { mesh, uniforms };
}
