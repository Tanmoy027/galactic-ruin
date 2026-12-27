import * as THREE from "three";
import {
  createHullMaterial,
  createLightMaterial,
  merge,
  mirror,
  part,
  plate,
} from "@/levels/shared/models";

const HALF_PI = Math.PI / 2;

const flameVertex = /* glsl */ `
  varying float vT;
  varying float vFacing;
  void main() {
    vT = uv.y;
    vec3 n = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFacing = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;

const flameFragment = /* glsl */ `
  uniform float uTime;
  uniform float uPower;
  varying float vT;
  varying float vFacing;
  void main() {
    float fade = pow(1.0 - vT, 1.4);
    float bands = 0.82 + 0.18 * sin(vT * 34.0 - uTime * 42.0);
    vec3 color = mix(vec3(0.15, 0.45, 1.0), vec3(0.85, 0.97, 1.0), fade * vFacing);
    gl_FragColor = vec4(color, fade * bands * (0.25 + 0.75 * vFacing) * min(1.0, 0.5 + uPower * 0.5));
  }
`;

const bubbleVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const bubbleFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
    gl_FragColor = vec4(uColor, (0.06 + rim) * uStrength);
  }
`;

export type PlayerShipRig = {
  ship: THREE.Group;
  /** Hull tint and opacity: red when hit, translucent blue while boosting. */
  hullMaterial: THREE.MeshStandardMaterial;
  flame: { uTime: THREE.IUniform<number>; uPower: THREE.IUniform<number> };
  flames: THREE.Mesh[];
  bubble: THREE.Mesh;
  bubbleUniforms: {
    uColor: THREE.IUniform<THREE.Color>;
    uStrength: THREE.IUniform<number>;
  };
};

/** Engine nozzle positions, in ship space. The nose points to -z. */
export const ENGINE_OFFSETS = [-0.62, 0.62];

export function createPlayerShip(): PlayerShipRig {
  const ship = new THREE.Group();

  const body = new THREE.LatheGeometry(
    [
      [0.02, -2.55],
      [0.1, -2.2],
      [0.24, -1.55],
      [0.36, -0.7],
      [0.44, 0.2],
      [0.42, 1.0],
      [0.3, 1.5],
      [0.01, 1.52],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    16,
  );
  const wing: [number, number][] = [
    [0.3, -0.75],
    [0.85, -0.35],
    [2.35, 0.75],
    [2.45, 1.35],
    [1.25, 1.2],
    [0.3, 1.3],
  ];
  const stripe: [number, number][] = [
    [1.3, 0.16],
    [1.62, 0.4],
    [1.72, 1.2],
    [1.35, 1.17],
  ];
  const canard: [number, number][] = [
    [0.15, -1.6],
    [0.8, -1.15],
    [0.78, -0.98],
    [0.2, -1.05],
  ];
  const hullMaterial = createHullMaterial();
  // Always flagged transparent: toggling it mid-game would force a new shader.
  hullMaterial.transparent = true;
  const hull = merge([
    part(body, 0xc9d6e4, [0, 0, 0], [HALF_PI, 0, 0], [1.05, 1, 0.8]),
    ...[wing, mirror(wing)].map((outline, i) =>
      part(plate(outline, 0.08), 0x9fb2c8, [0, -0.08, 0], [0, 0, i ? 0.07 : -0.07]),
    ),
    ...[stripe, mirror(stripe)].map((outline, i) =>
      part(plate(outline, 0.1), 0x1e86c8, [0, -0.07, 0], [0, 0, i ? 0.07 : -0.07]),
    ),
    ...[canard, mirror(canard)].map((outline) =>
      part(plate(outline, 0.05), 0x1e86c8),
    ),
    ...[-1, 1].flatMap((side) => [
      part(new THREE.CylinderGeometry(0.25, 0.3, 1.7, 14), 0x5d7088, [side * 0.62, -0.02, 0.85], [HALF_PI, 0, 0]),
      part(new THREE.CylinderGeometry(0.3, 0.24, 0.34, 14), 0x1c2836, [side * 0.62, -0.02, 1.78], [HALF_PI, 0, 0]),
      part(new THREE.BoxGeometry(0.07, 0.75, 0.75), 0x1e86c8, [side * 0.78, 0.5, 1.15], [-0.35, 0, side * -0.3]),
      part(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 8), 0x24313f, [side * 1.75, -0.17, 0.2], [HALF_PI, 0, 0]),
    ]),
  ]);
  ship.add(new THREE.Mesh(hull, hullMaterial));

  const lights = merge([
    part(new THREE.SphereGeometry(0.3, 16, 10), 0x2aa7e8, [0, 0.27, -0.55], [0, 0, 0], [0.72, 0.62, 1.9]),
    part(new THREE.SphereGeometry(0.07, 6, 6), 0xff5566, [-2.42, -0.24, 1.3]),
    part(new THREE.SphereGeometry(0.07, 6, 6), 0x66ffaa, [2.42, -0.24, 1.3]),
    ...ENGINE_OFFSETS.map((x) =>
      part(new THREE.CircleGeometry(0.24, 16), 0xbfeaff, [x, -0.02, 1.94]),
    ),
  ]);
  ship.add(new THREE.Mesh(lights, createLightMaterial()));

  const flame = { uTime: { value: 0 }, uPower: { value: 0.5 } };
  const flameMaterial = new THREE.ShaderMaterial({
    uniforms: flame,
    vertexShader: flameVertex,
    fragmentShader: flameFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const flameGeometry = new THREE.ConeGeometry(0.23, 1, 14, 1, true);
  flameGeometry.translate(0, 0.5, 0);
  flameGeometry.rotateX(HALF_PI);
  const flames = ENGINE_OFFSETS.map((x) => {
    const mesh = new THREE.Mesh(flameGeometry, flameMaterial);
    mesh.position.set(x, -0.02, 1.92);
    mesh.renderOrder = 6;
    ship.add(mesh);
    return mesh;
  });

  const bubbleUniforms = {
    uColor: { value: new THREE.Color(0x4fc3ff) },
    uStrength: { value: 0 },
  };
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: bubbleUniforms,
      vertexShader: bubbleVertex,
      fragmentShader: bubbleFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  bubble.scale.set(2.8, 1.3, 2.9);
  bubble.renderOrder = 7;
  bubble.visible = false;
  ship.add(bubble);

  return { ship, hullMaterial, flame, flames, bubble, bubbleUniforms };
}
