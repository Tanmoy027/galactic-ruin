import * as THREE from "three";
import { planetGlowFragment, planetGlowVertex } from "./shaders";
import { createPlayerShip } from "@/lib/webgl/spaceShip";

export type HudState = {
  shield: number;
  lives: number;
  score: number;
  weaponLevel: number;
  powerCores: number;
  heat: number;
  heatMax: number;
  heatOverheated: boolean;
  dashCooldown: number;
  dashReady: boolean;
  gravityActive: boolean;
  bossActive: boolean;
  bossHealth: number;
  bossMaxHealth: number;
  stageComplete: boolean;
  gameOver: boolean;
  boosters: number;
  boostersCollected: number;
  boostWarning: boolean;
  boostActive: boolean;
  boostTime: number;
  suckWarning: boolean;
  suckTime: number;
  blackHoleActive: boolean;
  blackHoleTimer: number;
  blackHoleSurviveTimer: number;
};

export type Level2Handle = {
  resize: () => void;
  cleanup: () => void;
  setPaused: (paused: boolean) => void;
};

type Obstacle = {
  mesh: THREE.Mesh;
  radius: number;
  speed: number;
  velocityX: number;
  velocityY: number;
  wobblePhase: number;
  wobbleSpeed: number;
  wobbleAmount: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  baseColor: THREE.Color;
  type: "asteroid" | "shard" | "heavy" | "ring";
};

type Bullet = {
  mesh: THREE.Object3D;
  speed: number;
  radius: number;
  damage: number;
};

type Enemy = {
  mesh: THREE.Group;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  fireCooldown: number;
  entryX: number;
  entryY: number;
  entryZ: number;
  baseX: number;
  baseY: number;
  targetZ: number;
  arrival: number;
  approachSpeed: number;
  phase: number;
  strafeAmplitude: number;
  strafeSpeed: number;
  bobAmplitude: number;
  bobSpeed: number;
};

type EnemyBullet = {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  radius: number;
  damage: number;
};

type Burst = {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
};

type PowerUp = {
  mesh: THREE.Group;
  radius: number;
  speed: number;
  velocityX: number;
  velocityY: number;
  rotationSpeed: number;
  phase: number;
  type: "power-core" | "booster";
};

type FinalBoss = {
  mesh: THREE.Group;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  fireCooldown: number;
  entryZ: number;
  targetZ: number;
  arrival: number;
  phase: number;
};

const MAX_WEAPON_LEVEL = 3;
const FINAL_BOSS_MAX_HP = 240;
const BOOSTERS_REQUIRED_TO_WIN = 6;
const BOOSTERS_TOTAL_AVAILABLE = 10;
const LEVEL2_BOOSTER_TOTAL = 6;
const BOOSTER_STORAGE_KEY = "galacticRuinBoosters";
const BOOSTER_COLLECTED_KEY = "galacticRuinBoostersCollected";
const BLACK_HOLE_PULL_DURATION = 15;
const BLACK_HOLE_SURVIVE_DURATION = 16;
const BLACK_HOLE_SUCK_DURATION = 2;
const BOOST_DURATION = 3;
const BOOST_SPEED_MULTIPLIER = 1.4;
const BOOST_THRUST = 6;
const BLACK_HOLE_ESCAPE_DISTANCE = 6.5;
const BLACK_HOLE_PULL_RADIUS = 48;
const BLACK_HOLE_PULL_STRENGTH = 22;
const BLACK_HOLE_PULL_RAMP = 0.75;
const BLACK_HOLE_MAX_DRAG = 0.7;
const BLACK_HOLE_DEATH_DISTANCE = 3.2;

const HUD_DEFAULT: HudState = {
  shield: 100,
  lives: 3,
  score: 0,
  weaponLevel: 1,
  powerCores: 0,
  heat: 0,
  heatMax: 100,
  heatOverheated: false,
  dashCooldown: 0,
  dashReady: true,
  gravityActive: false,
  bossActive: false,
  bossHealth: 0,
  bossMaxHealth: FINAL_BOSS_MAX_HP,
  stageComplete: false,
  gameOver: false,
  boosters: 0,
  boostersCollected: 0,
  boostWarning: false,
  boostActive: false,
  boostTime: 0,
  suckWarning: false,
  suckTime: 0,
  blackHoleActive: false,
  blackHoleTimer: 0,
  blackHoleSurviveTimer: 0,
};

export function startLevel2(
  canvas: HTMLCanvasElement,
  onHudUpdate: (state: HudState) => void,
): Level2Handle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.setClearColor(0x12050a, 1); // Ashen red-black void
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1a0b10, 0.0012); // Warmer haze for heat-heavy sector

  const camera = new THREE.PerspectiveCamera(
    76,
    canvas.clientWidth / canvas.clientHeight,
    0.1,
    1000, // Increased far plane for better depth
  );
  camera.position.set(0, 3.8, 11.4);

  const ambient = new THREE.AmbientLight(0x6a3b3f, 1.1);
  const point = new THREE.PointLight(0xffa872, 2.9, 340);
  point.position.set(10, 15, 5);

  // Add a directional light for sun-like illumination
  const sunLight = new THREE.DirectionalLight(0xffb77a, 1.45);
  sunLight.position.set(5, 10, 7);

  const frontFill = new THREE.DirectionalLight(0xff6d5a, 1.2);
  frontFill.position.set(0, 4, 12);

  const rimLight = new THREE.DirectionalLight(0xff3f3f, 1.0);
  rimLight.position.set(-9, 5, -8);

  const hemisphere = new THREE.HemisphereLight(0xff8a5e, 0x1b0c15, 0.75);

  scene.add(ambient, point, sunLight, frontFill, rimLight, hemisphere);

  // Soft circular sprites keep the stars from reading as harsh square pixels.
  function createStarTexture() {
    const textureCanvas = document.createElement("canvas");
    textureCanvas.width = 64;
    textureCanvas.height = 64;

    const context = textureCanvas.getContext("2d");
    if (!context) return null;

    const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255, 210, 170, 0.85)");
    gradient.addColorStop(0.22, "rgba(235, 140, 110, 0.45)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

    context.fillStyle = gradient;
    context.fillRect(0, 0, textureCanvas.width, textureCanvas.height);

    const texture = new THREE.CanvasTexture(textureCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  const starTexture = createStarTexture();

  // A quieter starfield makes the play space feel larger and less arcade-like.
  const starGroup = new THREE.Group();

  // Distant background stars
  const distantStarsGeometry = new THREE.BufferGeometry();
  const distantStarCount = 1400;
  const distantStarPositions = new Float32Array(distantStarCount * 3);

  for (let i = 0; i < distantStarCount; i += 1) {
    const i3 = i * 3;
    distantStarPositions[i3] = THREE.MathUtils.randFloatSpread(300);
    distantStarPositions[i3 + 1] = THREE.MathUtils.randFloatSpread(150);
    distantStarPositions[i3 + 2] = THREE.MathUtils.randFloat(-500, -100);
  }

  distantStarsGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(distantStarPositions, 3),
  );

  const distantStarMaterial = new THREE.PointsMaterial({
    color: 0x7a4f3a,
    size: 0.75,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.34,
    alphaTest: 0.01,
    depthWrite: false,
    map: starTexture ?? undefined,
    blending: THREE.AdditiveBlending,
  });

  const distantStars = new THREE.Points(distantStarsGeometry, distantStarMaterial);
  starGroup.add(distantStars);

  // Mid-range stars with color variation
  const midStarsGeometry = new THREE.BufferGeometry();
  const midStarCount = 360;
  const midStarPositions = new Float32Array(midStarCount * 3);
  const midStarColors = new Float32Array(midStarCount * 3);

  for (let i = 0; i < midStarCount; i += 1) {
    const i3 = i * 3;
    midStarPositions[i3] = THREE.MathUtils.randFloatSpread(200);
    midStarPositions[i3 + 1] = THREE.MathUtils.randFloatSpread(100);
    midStarPositions[i3 + 2] = THREE.MathUtils.randFloat(-300, -50);

    // Cool star temperatures, intentionally kept away from pure white.
    const temp = Math.random();
    if (temp < 0.7) {
      midStarColors[i3] = 0.72;
      midStarColors[i3 + 1] = 0.42;
      midStarColors[i3 + 2] = 0.28;
    } else if (temp < 0.92) {
      midStarColors[i3] = 0.86;
      midStarColors[i3 + 1] = 0.55;
      midStarColors[i3 + 2] = 0.32;
    } else {
      midStarColors[i3] = 0.92;
      midStarColors[i3 + 1] = 0.66;
      midStarColors[i3 + 2] = 0.4;
    }
  }

  const midStarBaseColors = new Float32Array(midStarColors);

  midStarsGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(midStarPositions, 3),
  );
  midStarsGeometry.setAttribute(
    "color",
    new THREE.BufferAttribute(midStarColors, 3),
  );

  const midStarMaterial = new THREE.PointsMaterial({
    size: 1.2,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    alphaTest: 0.01,
    depthWrite: false,
    map: starTexture ?? undefined,
    blending: THREE.AdditiveBlending,
  });

  const midStars = new THREE.Points(midStarsGeometry, midStarMaterial);
  starGroup.add(midStars);

  scene.add(starGroup);

  function createNebulaTexture(
    innerColor: string,
    middleColor: string,
    outerColor = "rgba(0, 0, 0, 0)",
  ) {
    const textureCanvas = document.createElement("canvas");
    textureCanvas.width = 256;
    textureCanvas.height = 256;

    const context = textureCanvas.getContext("2d");
    if (!context) return null;

    const gradient = context.createRadialGradient(128, 128, 12, 128, 128, 128);
    gradient.addColorStop(0, innerColor);
    gradient.addColorStop(0.45, middleColor);
    gradient.addColorStop(1, outerColor);

    context.fillStyle = gradient;
    context.fillRect(0, 0, textureCanvas.width, textureCanvas.height);

    const texture = new THREE.CanvasTexture(textureCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function createAccretionDiskTexture() {
    const size = 512;
    const textureCanvas = document.createElement("canvas");
    textureCanvas.width = size;
    textureCanvas.height = size;

    const context = textureCanvas.getContext("2d");
    if (!context) return null;

    const imageData = context.createImageData(size, size);
    const data = imageData.data;
    const center = size / 2;
    const inner = size * 0.18;
    const outer = size * 0.48;

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x - center;
        const dy = y - center;
        const radius = Math.sqrt(dx * dx + dy * dy);
        if (radius < inner || radius > outer) continue;

        const t = (radius - inner) / (outer - inner);
        const ring = Math.sin(t * Math.PI);
        const doppler = Math.min(1, Math.max(0, 0.5 + 0.7 * (dx / outer)));
        const heat = 0.6 + 0.4 * doppler;

        // Let's interpolate colors based on t (0 is inner edge, 1 is outer edge)
        let red = 255;
        let green = 255;
        let blue = 255;
        if (t < 0.25) {
          // Inner edge: white-yellow to bright yellow
          const factor = t / 0.25;
          red = 255;
          green = Math.floor(235 + 20 * factor * heat);
          blue = Math.floor(180 + 45 * factor * heat);
        } else if (t < 0.6) {
          // Middle: bright yellow to rich orange
          const factor = (t - 0.25) / 0.35;
          red = 255;
          green = Math.floor(255 - 115 * factor * heat);
          blue = Math.floor(225 - 185 * factor * heat);
        } else {
          // Outer edge: rich orange to deep reddish-orange
          const factor = (t - 0.6) / 0.4;
          red = Math.floor(255 - 45 * factor * heat);
          green = Math.floor(140 - 90 * factor * heat);
          blue = Math.floor(40 - 30 * factor * heat);
        }

        const alpha = Math.floor(255 * ring * (0.65 + 0.35 * doppler));

        const index = (y * size + x) * 4;
        data[index] = red;
        data[index + 1] = green;
        data[index + 2] = blue;
        data[index + 3] = alpha;
      }
    }

    context.putImageData(imageData, 0, 0);
    const texture = new THREE.CanvasTexture(textureCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  const nebulaTextures = [
    createNebulaTexture("rgba(255, 112, 64, 0.35)", "rgba(88, 24, 18, 0.22)"),
    createNebulaTexture("rgba(255, 64, 115, 0.22)", "rgba(88, 12, 44, 0.16)"),
    createNebulaTexture("rgba(255, 180, 70, 0.18)", "rgba(70, 32, 8, 0.14)"),
  ];

  const accretionTexture = createAccretionDiskTexture();

  const nebulaSprites = [
    { position: [-110, 36, -320], scale: [240, 140], textureIndex: 0 },
    { position: [120, -34, -330], scale: [220, 130], textureIndex: 1 },
    { position: [8, 52, -360], scale: [260, 150], textureIndex: 2 },
  ].map(({ position, scale, textureIndex }) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: nebulaTextures[textureIndex] ?? undefined,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    sprite.position.set(position[0], position[1], position[2]);
    sprite.scale.set(scale[0], scale[1], 1);
    scene.add(sprite);
    return sprite;
  });

  // Add a realistic background nebula shell with subtle color variation
  const nebulaGeometry = new THREE.SphereGeometry(400, 64, 64);
  const nebulaMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.08, 0.02, 0.02),
    transparent: true,
    opacity: 0.12,
    side: THREE.BackSide,
  });
  const nebula = new THREE.Mesh(nebulaGeometry, nebulaMaterial);
  scene.add(nebula);

  const {
    ship,
    muzzle,
    trailMaterial,
    leftPod,
    rightPod,
    cockpitMaterial,
    shipMaterialEmissives,
  } = createPlayerShip();

  scene.add(ship);

  // Helper to generate planet canvas texture
  function createPlanetTexture(isLevel2 = false) {
    const width = 512;
    const height = 256;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const theta = (y / height) * Math.PI;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);

      for (let x = 0; x < width; x++) {
        const phi = (x / width) * Math.PI * 2;
        const nx = sinTheta * Math.cos(phi);
        const ny = cosTheta;
        const nz = sinTheta * Math.sin(phi);

        let val = 0;
        val += 0.5 * Math.sin(nx * 4.2 + 1.2) * Math.cos(ny * 3.1 + 0.5);
        val += 0.3 * Math.sin(ny * 9.5 + 2.1) * Math.cos(nz * 8.4 + 1.1);
        val += 0.15 * Math.sin(nz * 18.2 + 0.3) * Math.cos(nx * 17.5 + 2.7);
        val += 0.05 * Math.sin(nx * 36.1 + 1.9) * Math.cos(ny * 34.2 + 0.8);
        val = (val + 1) / 2; // [0, 1]

        let r = 0, g = 0, b = 0;
        if (!isLevel2) {
          const isPole = Math.abs(cosTheta) > 0.84;
          if (isPole && val > 0.34) {
            r = 245; g = 248; b = 255;
          } else if (val < 0.46) {
            const t = val / 0.46;
            r = Math.floor(12 + t * 18);
            g = Math.floor(32 + t * 48);
            b = Math.floor(100 + t * 75);
          } else if (val < 0.49) {
            const t = (val - 0.46) / 0.03;
            r = Math.floor(215 + t * 20);
            g = Math.floor(195 + t * 20);
            b = Math.floor(145 + t * 15);
          } else if (val < 0.70) {
            const t = (val - 0.49) / 0.21;
            r = Math.floor(35 + t * 35);
            g = Math.floor(120 - t * 50);
            b = Math.floor(45 - t * 15);
          } else {
            const t = (val - 0.70) / 0.30;
            r = Math.floor(85 + t * 115);
            g = Math.floor(60 + t * 120);
            b = Math.floor(45 + t * 135);
          }
        } else {
          if (val < 0.43) {
            const t = val / 0.43;
            r = 255;
            g = Math.floor(42 + t * 90);
            b = Math.floor(8 + t * 16);
          } else if (val < 0.46) {
            const t = (val - 0.43) / 0.03;
            r = Math.floor(190 - t * 110);
            g = Math.floor(58 - t * 44);
            b = Math.floor(18 - t * 12);
          } else if (val < 0.76) {
            const t = (val - 0.46) / 0.30;
            r = Math.floor(20 + t * 14);
            g = Math.floor(16 + t * 12);
            b = Math.floor(22 + t * 12);
          } else {
            const t = (val - 0.76) / 0.24;
            r = Math.floor(34 + t * 40);
            g = Math.floor(28 + t * 26);
            b = Math.floor(34 + t * 20);
          }
        }

        const idx = (y * width + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  function createCloudTexture(isLevel2 = false) {
    const width = 512;
    const height = 256;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const imgData = ctx.createImageData(width, height);
    const data = imgData.data;

    for (let y = 0; y < height; y++) {
      const theta = (y / height) * Math.PI;
      const sinTheta = Math.sin(theta);
      const cosTheta = Math.cos(theta);

      for (let x = 0; x < width; x++) {
        const phi = (x / width) * Math.PI * 2;
        const nx = sinTheta * Math.cos(phi);
        const ny = cosTheta;
        const nz = sinTheta * Math.sin(phi);

        let val = 0;
        val += 0.5 * Math.sin(nx * 2.5 + 2.0) * Math.cos(ny * 1.5);
        val += 0.3 * Math.sin(ny * 5.2 + 0.8) * Math.cos(nz * 4.4 + 1.2);
        val += 0.2 * Math.sin(nz * 10.5) * Math.cos(nx * 9.8);
        val = (val + 1) / 2; // [0, 1]

        const opacity = val > 0.46 ? Math.min(255, Math.floor((val - 0.46) * 1.85 * 255)) : 0;

        const idx = (y * width + x) * 4;
        if (!isLevel2) {
          data[idx] = 255;
          data[idx + 1] = 255;
          data[idx + 2] = 255;
        } else {
          data[idx] = 245;
          data[idx + 1] = 155;
          data[idx + 2] = 100;
        }
        data[idx + 3] = opacity;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  const planetTexture = createPlanetTexture(true);
  const cloudTexture = createCloudTexture(true);

  // Create a more realistic planet with cloud layers
  const planetGeometry = new THREE.SphereGeometry(10, 128, 128);

  // Create more natural surface features using Perlin-like noise
  const planetVertices = planetGeometry.attributes.position.array;

  for (let i = 0; i < planetVertices.length; i += 3) {
    // Simple noise function for terrain
    const x = planetVertices[i];
    const y = planetVertices[i + 1];
    const z = planetVertices[i + 2];

    // Normalize position
    const len = Math.sqrt(x * x + y * y + z * z);
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;

    // Create continents with smoother variations
    const noise = 0.5 * (Math.sin(nx * 5) * Math.cos(ny * 3) +
      Math.sin(ny * 7) * Math.cos(nz * 4) +
      Math.sin(nz * 6) * Math.cos(nx * 2)) / 3;

    // Apply displacement
    const displacement = 0.3 + noise * 0.2;
    planetVertices[i] = nx * (10 + displacement);
    planetVertices[i + 1] = ny * (10 + displacement);
    planetVertices[i + 2] = nz * (10 + displacement);
  }

  planetGeometry.computeVertexNormals();

  // Create a more earth-like planet material
  const planetMaterial = new THREE.MeshStandardMaterial({
    map: planetTexture ?? undefined,
    color: new THREE.Color(0.55, 0.12, 0.08),
    roughness: 0.85,
    metalness: 0.08,
    flatShading: false,
  });

  const planet = new THREE.Mesh(planetGeometry, planetMaterial);
  planet.position.set(0, -8, -220);
  scene.add(planet);

  // Add cloud layer
  const cloudGeometry = new THREE.SphereGeometry(10.2, 128, 128);
  const cloudMaterial = new THREE.MeshStandardMaterial({
    map: cloudTexture ?? undefined,
    color: new THREE.Color(0.95, 0.6, 0.4),
    transparent: true,
    opacity: 0.25,
    roughness: 0.95,
    metalness: 0.0,
  });

  const clouds = new THREE.Mesh(cloudGeometry, cloudMaterial);
  planet.add(clouds);

  const planetGlow = new THREE.Mesh(
    new THREE.SphereGeometry(11.2, 48, 48),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: planetGlowVertex,
      fragmentShader: planetGlowFragment,
    }),
  );
  planetGlow.position.copy(planet.position);
  scene.add(planetGlow);

  const bullets: Bullet[] = [];
  const enemyShips: Enemy[] = [];
  const enemyBullets: EnemyBullet[] = [];
  const obstacles: Obstacle[] = [];
  const powerUps: PowerUp[] = [];
  const bursts: Burst[] = [];

  const keys = new Set<string>();
  const hud: HudState = { ...HUD_DEFAULT };
  const readStoredNumber = (key: string, fallback = 0) => {
    try {
      const value = window.localStorage.getItem(key);
      if (value === null) return fallback;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  };
  const writeStoredBoosters = (boosters: number, collected: number) => {
    try {
      window.localStorage.setItem(BOOSTER_STORAGE_KEY, String(boosters));
      window.localStorage.setItem(
        BOOSTER_COLLECTED_KEY,
        String(collected),
      );
    } catch {
      // Ignore storage errors in private mode.
    }
  };
  const resetStoredBoosters = () => {
    writeStoredBoosters(0, 0);
  };
  hud.boosters = Math.min(
    BOOSTERS_TOTAL_AVAILABLE,
    readStoredNumber(BOOSTER_STORAGE_KEY, 0),
  );
  hud.boostersCollected = Math.min(
    BOOSTERS_TOTAL_AVAILABLE,
    readStoredNumber(BOOSTER_COLLECTED_KEY, 0),
  );
  let lastHudPush = 0;
  let stageComplete = false;
  let gameOver = false;
  let finalBoss: FinalBoss | null = null;
  let finalBossSpawned = false;
  let bossDefeated = false;
  let bossVictoryTimer = 0;
  let blackHole: THREE.Group | null = null;
  let blackHoleDisk: THREE.Mesh | null = null;
  let blackHoleHalo: THREE.Mesh | null = null;
  let blackHoleActive = false;
  let blackHoleTimer = 0;
  let spawnTimer = 0.38;
  let sideObstacleTimer = 1.2;
  let enemySpawnTimer = 0.6;
  let powerSpawnTimer = 8.2;
  let boosterSpawnTimer = 6.2;
  let boostersSpawned = 0;
  let boostersReset = false;
  let boostWarningTimer = 0;
  let boostRangeActive = false;
  let lastShot = 0;
  let invulnerable = 0;
  let paused = false;
  let flashEffect = 0; // For ship hit flash effect
  const levelStartTime = performance.now() / 1000;
  let levelElapsedTime = 0;
  let boostQueued = false;
  let boostTime = 0;
  let blackHolePullTimer = 0;
  let blackHoleSurviveTimer = 0;
  let blackHoleSuckTimer = 0;
  const HEAT_MAX = 100;
  const HEAT_PER_SHOT = 18;
  const HEAT_COOL_RATE = 36;
  const OVERHEAT_RESET_TIME = 1.2;
  const DASH_DURATION = 0.18;
  const DASH_SPEED = 26;
  const DASH_COOLDOWN = 1.4;
  const SHEAR_STRENGTH = 1.4;
  const GRAVITY_PULL_STRENGTH = 6.2;
  const GRAVITY_EVENT_DURATION = 3.4;
  const GRAVITY_EVENT_MIN_COOLDOWN = 10;
  const GRAVITY_EVENT_MAX_COOLDOWN = 16;
  let heat = 0;
  let heatOverheated = false;
  let overheatCooldown = 0;
  let dashCooldown = 0;
  let dashActive = 0;
  let dashQueued = false;
  const dashDirection = new THREE.Vector2(1, 0);
  const lastMoveDir = new THREE.Vector2(1, 0);
  let gravityActive = false;
  let gravityTimer = 0;
  let gravityCooldown = THREE.MathUtils.randFloat(
    GRAVITY_EVENT_MIN_COOLDOWN,
    GRAVITY_EVENT_MAX_COOLDOWN,
  );

  const shipRadius = 1.1;
  const playfieldX = 12.5;
  const playfieldY = 6.8;
  const boostDirection = new THREE.Vector2();
  const tempVector = new THREE.Vector3();
  const muzzleWorld = new THREE.Vector3();
  const enemyAimVector = new THREE.Vector3();

  // Enhanced asteroid material with texture-like appearance
  const asteroidMaterial = new THREE.MeshStandardMaterial({
    color: 0x6c6c6c,
    roughness: 0.9,
    metalness: 0.1,
    flatShading: true,
  });

  // Glowing shard material with pulsating effect
  const shardMaterial = new THREE.MeshStandardMaterial({
    color: 0x3fd0ff,
    emissive: 0x3fd0ff,
    emissiveIntensity: 0.8,
    roughness: 0.2,
    metalness: 0.7,
    transparent: true,
    opacity: 0.9,
  });

  // Heavy enemy material with metallic appearance
  const heavyMaterial = new THREE.MeshStandardMaterial({
    color: 0xb44bff,
    emissive: 0x5a1b9a,
    emissiveIntensity: 0.7,
    roughness: 0.3,
    metalness: 0.8,
    wireframe: false,
  });

  // Ring enemy with bright warning glow
  const ringMaterial = new THREE.MeshStandardMaterial({
    color: 0xf2a74b,
    emissive: 0xff6600,
    emissiveIntensity: 0.6,
    roughness: 0.4,
    metalness: 0.6,
    side: THREE.DoubleSide,
  });

  function disposeObject3D(object: THREE.Object3D) {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((mat) => mat.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }

  function roughenAsteroidGeometry(
    geometry: THREE.BufferGeometry,
    amount = 0.22,
  ) {
    const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
    const vertex = new THREE.Vector3();

    for (let i = 0; i < positions.count; i += 1) {
      vertex.fromBufferAttribute(positions, i);
      vertex.multiplyScalar(1 + THREE.MathUtils.randFloatSpread(amount));
      positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }

    positions.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  type SpawnPowerUpOptions = {
    position?: THREE.Vector3;
    x?: number;
    y?: number;
    z?: number;
    speed?: number;
    velocityX?: number;
    velocityY?: number;
    type?: PowerUp["type"];
  };

  function spawnPowerUp({
    position,
    x,
    y,
    z = -120,
    speed = 6,
    velocityX = THREE.MathUtils.randFloatSpread(0.28),
    velocityY = THREE.MathUtils.randFloatSpread(0.22),
    type = "power-core",
  }: SpawnPowerUpOptions = {}) {
    const powerCore = new THREE.Group();

    if (type === "power-core") {
      const coreMaterial = new THREE.MeshStandardMaterial({
        color: 0x71fff1,
        emissive: 0x22d6ff,
        emissiveIntensity: 1.8,
        roughness: 0.08,
        metalness: 0.35,
      });
      const ringMaterial = new THREE.MeshStandardMaterial({
        color: 0xfff1a6,
        emissive: 0xffb441,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.7,
      });

      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 1),
        coreMaterial,
      );
      powerCore.add(core);

      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.055, 8, 36),
        ringMaterial,
      );
      ringA.rotation.x = Math.PI / 2;
      powerCore.add(ringA);

      const ringB = ringA.clone();
      ringB.rotation.set(Math.PI / 2, Math.PI / 2, 0);
      powerCore.add(ringB);

      const glow = new THREE.PointLight(0x6cf6ff, 2.4, 16);
      powerCore.add(glow);
    } else {
      // Booster
      const boosterMaterial = new THREE.MeshStandardMaterial({
        color: 0xffa500,
        emissive: 0xffa500,
        emissiveIntensity: 2,
        roughness: 0.2,
        metalness: 0.5,
      });
      const booster = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.5, 0),
        boosterMaterial,
      );
      booster.rotation.x = Math.random() * Math.PI;
      booster.rotation.y = Math.random() * Math.PI;
      powerCore.add(booster);
    }

    powerCore.position.copy(
      position ??
      new THREE.Vector3(
        x ?? THREE.MathUtils.randFloat(-playfieldX + 2, playfieldX - 2),
        y ?? THREE.MathUtils.randFloat(-playfieldY + 1.2, playfieldY - 1.2),
        z,
      ),
    );

    powerUps.push({
      mesh: powerCore,
      radius: 1.05,
      speed,
      velocityX,
      velocityY,
      rotationSpeed: THREE.MathUtils.randFloat(1.8, 3.1),
      phase: Math.random() * Math.PI * 2,
      type,
    });
    scene.add(powerCore);
  }

  function removePowerUp(powerUp: PowerUp) {
    scene.remove(powerUp.mesh);
    disposeObject3D(powerUp.mesh);
    powerUps.splice(powerUps.indexOf(powerUp), 1);
  }

  function collectPowerUp(powerUp: PowerUp) {
    const pickupPosition = powerUp.mesh.position.clone();
    removePowerUp(powerUp);

    if (powerUp.type === "power-core") {
      hud.powerCores += 1;
      if (hud.weaponLevel < MAX_WEAPON_LEVEL) {
        hud.weaponLevel += 1;
        hud.score += 140;
      } else {
        hud.shield = Math.min(100, hud.shield + 12);
        hud.score += 90;
      }
    } else {
      const nextBoosters = Math.min(BOOSTERS_TOTAL_AVAILABLE, hud.boosters + 1);
      const nextCollected = Math.min(
        BOOSTERS_TOTAL_AVAILABLE,
        hud.boostersCollected + 1,
      );
      hud.boosters = nextBoosters;
      hud.boostersCollected = nextCollected;
      writeStoredBoosters(nextBoosters, nextCollected);
      hud.score += 50;
    }


    spawnBurst(pickupPosition, 0x6cf6ff);
  }

  function primePowerCores() {
    [
      { x: -3.4, y: 1.6, z: -58 },
      { x: 3.8, y: -1.4, z: -104 },
      { x: 0.2, y: 2.5, z: -152 },
    ].forEach((core) => {
      spawnPowerUp({
        ...core,
        speed: 5.45,
        velocityX: 0,
        velocityY: 0,
      });
    });
  }

  function spawnBooster(options: SpawnPowerUpOptions = {}) {
    if (boostersSpawned >= LEVEL2_BOOSTER_TOTAL) return;
    spawnPowerUp({
      ...options,
      type: "booster",
    });
    boostersSpawned += 1;
  }

  type SpawnObstacleOptions = {
    forcedType?: Obstacle["type"];
    z?: number;
    x?: number;
    y?: number;
    speedMultiplier?: number;
    scaleMultiplier?: number;
    velocityX?: number;
    velocityY?: number;
    wobbleAmount?: number;
  };

  function spawnObstacle({
    forcedType,
    z = -200,
    x,
    y,
    speedMultiplier = 1,
    scaleMultiplier = 1,
    velocityX: requestedVelocityX,
    velocityY: requestedVelocityY,
    wobbleAmount: requestedWobbleAmount,
  }: SpawnObstacleOptions = {}) {
    const roll = Math.random();
    const adjustedScore = hud.score / 100; // Scale score for progression

    // Stage one should feel like an asteroid belt first, with exotic threats arriving later.
    const shardChance = Math.min(0.18, 0.04 + adjustedScore * 0.0012);
    const ringChance = adjustedScore < 1
      ? 0
      : Math.min(0.08, (adjustedScore - 1) * 0.0008);
    const heavyChance = adjustedScore < 2
      ? 0
      : Math.min(0.08, (adjustedScore - 2) * 0.001);

    const type: Obstacle["type"] = forcedType ??
      (roll < shardChance
        ? "shard"
        : roll < shardChance + ringChance
          ? "ring"
          : roll < shardChance + ringChance + heavyChance
            ? "heavy"
            : "asteroid");

    let geometry: THREE.BufferGeometry;
    let material: THREE.Material;

    switch (type) {
      case "shard":
        // More spiky shards
        geometry = new THREE.OctahedronGeometry(THREE.MathUtils.randFloat(0.5, 0.9), 1);
        material = shardMaterial.clone();
        break;
      case "ring":
        // Vary ring sizes
        const ringRadius = THREE.MathUtils.randFloat(0.6, 1.2);
        const tubeRadius = THREE.MathUtils.randFloat(0.15, 0.35);
        geometry = new THREE.TorusGeometry(ringRadius, tubeRadius, 8, 24);
        material = ringMaterial.clone();
        break;
      case "heavy":
        // Multi-part heavy enemies
        geometry = new THREE.DodecahedronGeometry(THREE.MathUtils.randFloat(1.5, 2.5), 1);
        material = heavyMaterial.clone();
        break;
      default: // asteroid
        // Varied asteroid shapes
        const geoType = Math.floor(Math.random() * 3);
        if (geoType === 0) {
          geometry = new THREE.IcosahedronGeometry(THREE.MathUtils.randFloat(0.8, 1.4), 0);
        } else if (geoType === 1) {
          geometry = new THREE.DodecahedronGeometry(THREE.MathUtils.randFloat(0.8, 1.4), 0);
        } else {
          geometry = new THREE.OctahedronGeometry(THREE.MathUtils.randFloat(0.8, 1.4), 1);
        }
        material = asteroidMaterial.clone();
        roughenAsteroidGeometry(geometry);
    }

    const mesh = new THREE.Mesh(geometry, material);

    if (type === "asteroid") {
      mesh.scale.set(
        THREE.MathUtils.randFloat(0.7, 1.04) * scaleMultiplier,
        THREE.MathUtils.randFloat(0.68, 1.02) * scaleMultiplier,
        THREE.MathUtils.randFloat(0.7, 1.08) * scaleMultiplier,
      );

      if (material instanceof THREE.MeshStandardMaterial) {
        material.color.setHSL(
          THREE.MathUtils.randFloat(0.04, 0.1),
          THREE.MathUtils.randFloat(0.08, 0.2),
          THREE.MathUtils.randFloat(0.23, 0.34),
        );
      }
    }

    // Add rotation for more dynamic movement
    mesh.rotation.set(
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2
    );

    const baseSpeed =
      type === "shard"
        ? THREE.MathUtils.randFloat(12, 18)
        : type === "heavy"
          ? THREE.MathUtils.randFloat(4, 7)
          : type === "ring"
            ? THREE.MathUtils.randFloat(9, 14)
            : THREE.MathUtils.randFloat(7, 12);

    // Speed increases with player score
    const speed = baseSpeed * (1 + adjustedScore * 0.05) * speedMultiplier;

    const travelTime = Math.max(1, (14 - z) / speed);
    let startX = x;
    let startY = y;
    let velocityX = requestedVelocityX ?? THREE.MathUtils.randFloatSpread(0.45);
    let velocityY = requestedVelocityY ?? THREE.MathUtils.randFloatSpread(0.3);

    if (
      startX === undefined &&
      startY === undefined &&
      requestedVelocityX === undefined &&
      requestedVelocityY === undefined
    ) {
      const spawnRoll = Math.random();
      const targetX = THREE.MathUtils.randFloat(-playfieldX + 1.2, playfieldX - 1.2);
      const targetY = THREE.MathUtils.randFloat(-playfieldY + 1, playfieldY - 1);

      if (spawnRoll < 0.48) {
        startX = THREE.MathUtils.randFloatSpread(playfieldX * 2);
        startY = THREE.MathUtils.randFloatSpread(playfieldY * 2);
      } else if (spawnRoll < 0.68) {
        startX = -playfieldX - 3;
        startY = THREE.MathUtils.randFloatSpread(playfieldY * 2);
      } else if (spawnRoll < 0.88) {
        startX = playfieldX + 3;
        startY = THREE.MathUtils.randFloatSpread(playfieldY * 2);
      } else if (spawnRoll < 0.94) {
        startX = THREE.MathUtils.randFloatSpread(playfieldX * 2);
        startY = playfieldY + 2.2;
      } else {
        startX = THREE.MathUtils.randFloatSpread(playfieldX * 2);
        startY = -playfieldY - 2.2;
      }

      velocityX = (targetX - startX) / travelTime;
      velocityY = (targetY - startY) / travelTime;
    } else {
      startX ??= THREE.MathUtils.randFloatSpread(playfieldX * 2);
      startY ??= THREE.MathUtils.randFloatSpread(playfieldY * 2);
    }

    mesh.position.set(startX, startY, z);

    const hp = type === "shard" ? 1 : type === "heavy" ? Math.min(6, 3 + Math.floor(adjustedScore / 20)) : 2;
    const radius =
      type === "heavy" ? 2.5 : type === "ring" ? 1.2 : type === "shard" ? 0.7 : 1.1;
    const baseColor = material instanceof THREE.MeshStandardMaterial
      ? material.color.clone()
      : new THREE.Color(0xffffff);

    const obstacle: Obstacle = {
      mesh,
      radius,
      speed,
      velocityX,
      velocityY,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: THREE.MathUtils.randFloat(0.7, 1.6),
      wobbleAmount: requestedWobbleAmount ?? THREE.MathUtils.randFloat(0.08, 0.28),
      hp,
      maxHp: hp,
      hitFlash: 0,
      baseColor,
      type,
    };
    obstacles.push(obstacle);
    scene.add(mesh);
  }

  function primeOpeningField() {
    const openingDepths = [-66, -94, -124, -158, -184, -112, -176];

    for (let i = 0; i < openingDepths.length; i += 1) {
      const z = openingDepths[i] + THREE.MathUtils.randFloatSpread(8);
      let x = THREE.MathUtils.randFloatSpread(16);
      let y = THREE.MathUtils.randFloatSpread(9);

      // Keep the closest early rocks challenging, not unfair.
      if (z > -85 && Math.abs(x) < 2.2 && Math.abs(y) < 1.8) {
        x += x < 0 ? -3.2 : 3.2;
        y += y < 0 ? -1.4 : 1.4;
      }

      spawnObstacle({
        forcedType: i === 4 ? "shard" : "asteroid",
        z,
        x,
        y,
        speedMultiplier: THREE.MathUtils.randFloat(0.88, 1.08),
        scaleMultiplier: THREE.MathUtils.randFloat(0.78, 0.96),
      });
    }
  }

  primeOpeningField();
  primePowerCores();

  function spawnCrossingObstacle() {
    const entryRoll = Math.random();
    const z = THREE.MathUtils.randFloat(-92, -38);
    const speedMultiplier = THREE.MathUtils.randFloat(0.72, 0.95);

    if (entryRoll < 0.25) {
      spawnObstacle({
        forcedType: Math.random() < 0.14 ? "shard" : "asteroid",
        z,
        x: -playfieldX - 3.6,
        y: THREE.MathUtils.randFloat(-playfieldY, playfieldY),
        speedMultiplier,
        scaleMultiplier: THREE.MathUtils.randFloat(0.62, 0.86),
        velocityX: THREE.MathUtils.randFloat(1.3, 2.15),
        velocityY: THREE.MathUtils.randFloatSpread(0.3),
        wobbleAmount: THREE.MathUtils.randFloat(0.12, 0.3),
      });
    } else if (entryRoll < 0.5) {
      spawnObstacle({
        forcedType: Math.random() < 0.14 ? "shard" : "asteroid",
        z,
        x: playfieldX + 3.6,
        y: THREE.MathUtils.randFloat(-playfieldY, playfieldY),
        speedMultiplier,
        scaleMultiplier: THREE.MathUtils.randFloat(0.62, 0.86),
        velocityX: -THREE.MathUtils.randFloat(1.3, 2.15),
        velocityY: THREE.MathUtils.randFloatSpread(0.3),
        wobbleAmount: THREE.MathUtils.randFloat(0.12, 0.3),
      });
    } else if (entryRoll < 0.75) {
      spawnObstacle({
        forcedType: Math.random() < 0.14 ? "shard" : "asteroid",
        z,
        x: THREE.MathUtils.randFloat(-playfieldX, playfieldX),
        y: playfieldY + 3,
        speedMultiplier,
        scaleMultiplier: THREE.MathUtils.randFloat(0.62, 0.86),
        velocityX: THREE.MathUtils.randFloatSpread(0.35),
        velocityY: -THREE.MathUtils.randFloat(1.05, 1.8),
        wobbleAmount: THREE.MathUtils.randFloat(0.12, 0.3),
      });
    } else {
      spawnObstacle({
        forcedType: Math.random() < 0.14 ? "shard" : "asteroid",
        z,
        x: THREE.MathUtils.randFloat(-playfieldX, playfieldX),
        y: -playfieldY - 3,
        speedMultiplier,
        scaleMultiplier: THREE.MathUtils.randFloat(0.62, 0.86),
        velocityX: THREE.MathUtils.randFloatSpread(0.35),
        velocityY: THREE.MathUtils.randFloat(1.05, 1.8),
        wobbleAmount: THREE.MathUtils.randFloat(0.12, 0.3),
      });
    }
  }

  type SpawnEnemyOptions = {
    immediate?: boolean;
    baseX?: number;
    baseY?: number;
  };

  function spawnEnemyShip({
    immediate = false,
    baseX = THREE.MathUtils.randFloat(-playfieldX + 4.5, playfieldX - 4.5),
    baseY = THREE.MathUtils.randFloat(-playfieldY + 2.4, playfieldY - 2.4),
  }: SpawnEnemyOptions = {}) {
    const fighter = new THREE.Group();

    const hullMaterial = new THREE.MeshStandardMaterial({
      color: 0xe66d3b,
      emissive: 0x7a1d0c,
      emissiveIntensity: 1.15,
      metalness: 0.68,
      roughness: 0.2,
    });
    const accentMaterial = new THREE.MeshStandardMaterial({
      color: 0xffc15d,
      emissive: 0xff5c1f,
      emissiveIntensity: 1.65,
      metalness: 0.52,
      roughness: 0.14,
    });
    const trimMaterial = new THREE.MeshStandardMaterial({
      color: 0x3b1a20,
      emissive: 0x4d0810,
      emissiveIntensity: 0.85,
      metalness: 0.78,
      roughness: 0.3,
    });
    const markerMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd58a,
    });

    const fuselage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.46, 1.7, 14),
      hullMaterial,
    );
    fuselage.rotation.x = -Math.PI / 2;
    fighter.add(fuselage);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.95, 14),
      accentMaterial,
    );
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = 1.18;
    fighter.add(nose);

    const cockpitGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xffb37b,
        emissive: 0xff6a42,
        emissiveIntensity: 1.1,
        transparent: true,
        opacity: 0.88,
        metalness: 0.3,
        roughness: 0.12,
      }),
    );
    cockpitGlass.scale.set(0.92, 0.62, 1.08);
    cockpitGlass.position.set(0, 0.18, 0.24);
    fighter.add(cockpitGlass);

    const wingGeometry = new THREE.BoxGeometry(2.1, 0.08, 0.72);
    const leftWing = new THREE.Mesh(wingGeometry, hullMaterial);
    leftWing.position.set(-1.02, -0.08, -0.05);
    leftWing.rotation.z = -0.24;
    leftWing.rotation.y = 0.18;
    fighter.add(leftWing);
    const rightWing = leftWing.clone();
    rightWing.position.x = 1.02;
    rightWing.rotation.z = 0.24;
    rightWing.rotation.y = -0.18;
    fighter.add(rightWing);

    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.18, 1.08),
      trimMaterial,
    );
    spine.position.set(0, 0.16, -0.12);
    fighter.add(spine);

    const leftBlaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.92, 10),
      trimMaterial,
    );
    leftBlaster.rotation.x = -Math.PI / 2;
    leftBlaster.position.set(-1.4, -0.08, 0.24);
    fighter.add(leftBlaster);
    const rightBlaster = leftBlaster.clone();
    rightBlaster.position.x = 1.4;
    fighter.add(rightBlaster);

    const leftMarker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8),
      markerMaterial,
    );
    leftMarker.position.set(-1.08, -0.1, 0.98);
    fighter.add(leftMarker);

    const rightMarker = leftMarker.clone();
    rightMarker.position.x = 1.08;
    fighter.add(rightMarker);

    const entryRoll = Math.random();
    let entryX = 0;
    let entryY = 0;
    const entryZ = -140;

    if (immediate) {
      entryX = baseX;
      entryY = baseY;
    } else if (entryRoll < 0.5) {
      entryX = baseX < 0 ? -playfieldX - 8 : playfieldX + 8;
      entryY = THREE.MathUtils.randFloat(-playfieldY, playfieldY);
    } else {
      entryX = THREE.MathUtils.randFloat(-playfieldX, playfieldX);
      entryY = baseY < 0 ? -playfieldY - 4 : playfieldY + 4;
    }

    fighter.position.set(entryX, entryY, entryZ);
    fighter.scale.set(0.8, 0.8, 0.8);
    fighter.rotation.z = Math.random() * Math.PI * 2;

    enemyShips.push({
      mesh: fighter,
      radius: 1.2,
      hp: 3,
      maxHp: 3,
      hitFlash: 0,
      fireCooldown: THREE.MathUtils.randFloat(1.2, 2.4),
      entryX,
      entryY,
      entryZ,
      baseX,
      baseY,
      targetZ: -18,
      arrival: 0,
      approachSpeed: THREE.MathUtils.randFloat(42, 58),
      phase: Math.random() * Math.PI * 2,
      strafeAmplitude: THREE.MathUtils.randFloat(2.8, 4.6),
      strafeSpeed: THREE.MathUtils.randFloat(0.8, 1.4),
      bobAmplitude: THREE.MathUtils.randFloat(0.18, 0.34),
      bobSpeed: THREE.MathUtils.randFloat(1.8, 2.8),
    });
    scene.add(fighter);
  }

  function removeEnemy(enemy: Enemy) {
    spawnBurst(enemy.mesh.position, 0xff8844, 18);
    hud.score += 250;

    if (Math.random() < 0.6) {
      spawnBooster({ position: enemy.mesh.position });
    }

    scene.remove(enemy.mesh);
    disposeObject3D(enemy.mesh);
    enemyShips.splice(enemyShips.indexOf(enemy), 1);
  }

  function spawnFinalBoss() {
    // No boss in this version
  }

  function removeFinalBoss() {
    // No boss in this version
  }

  function spawnBlackHole() {
    if (blackHole) return;

    const blackHoleGroup = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 40, 40),
      new THREE.MeshStandardMaterial({
        color: 0x050505,
        roughness: 0.9,
        metalness: 0.1,
        emissive: 0x000000,
      }),
    );
    blackHoleGroup.add(core);

    const disk = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 6.2, 128, 1),
      new THREE.MeshBasicMaterial({
        map: accretionTexture ?? undefined,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    disk.rotation.set(Math.PI / 2.25, 0.45, -0.18);
    disk.scale.set(1.35, 0.58, 1.35);
    blackHoleGroup.add(disk);

    const lensGlow = new THREE.Mesh(
      new THREE.RingGeometry(3.0, 7.2, 96),
      new THREE.MeshBasicMaterial({
        color: 0xffa968,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    lensGlow.rotation.copy(disk.rotation);
    blackHoleGroup.add(lensGlow);

    // Relativistic Lensed Halo (loops over top and bottom)
    const lensedHalo = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 5.6, 128),
      new THREE.MeshBasicMaterial({
        map: accretionTexture ?? undefined,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    lensedHalo.rotation.set(0, 0.45, -0.18); // Align Y and Z with the disk, but face camera (0 pitch)
    lensedHalo.position.set(0, 0, -0.05); // Place it slightly behind the horizontal disk's center
    blackHoleGroup.add(lensedHalo);

    // Relativistic Photon Ring (thin bright loop around event horizon)
    const photonRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.35, 128),
      new THREE.MeshBasicMaterial({
        color: 0xffe6a3,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    photonRing.position.set(0, 0, 0.02); // Slightly in front of the black sphere
    blackHoleGroup.add(photonRing);

    blackHoleGroup.position.set(11.2, 0.6, -24);
    blackHoleGroup.renderOrder = 5;
    scene.add(blackHoleGroup);
    blackHole = blackHoleGroup;
    blackHoleDisk = disk;
    blackHoleHalo = lensedHalo;
    blackHoleActive = true;
    blackHoleTimer = 0;
    blackHolePullTimer = BLACK_HOLE_PULL_DURATION;
    blackHoleSurviveTimer = 0;
    blackHoleSuckTimer = 0;
    boostWarningTimer = 2;
    boostRangeActive = false;
  }


  function spawnBurst(
    position: THREE.Vector3,
    color: THREE.ColorRepresentation,
    count = 12,
  ) {
    const burstGeometry = new THREE.BufferGeometry();
    const burstPositions = new Float32Array(count * 3);
    const burstVelocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const velocity = new THREE.Vector3(
        THREE.MathUtils.randFloatSpread(12),
        THREE.MathUtils.randFloatSpread(12),
        THREE.MathUtils.randFloatSpread(12),
      );
      burstPositions[i3] = 0;
      burstPositions[i3 + 1] = 0;
      burstPositions[i3 + 2] = 0;
      burstVelocities[i3] = velocity.x;
      burstVelocities[i3 + 1] = velocity.y;
      burstVelocities[i3 + 2] = velocity.z;
    }

    burstGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(burstPositions, 3),
    );

    const burstMaterial = new THREE.PointsMaterial({
      color,
      size: 0.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const burstPoints = new THREE.Points(burstGeometry, burstMaterial);
    burstPoints.position.copy(position);
    scene.add(burstPoints);

    bursts.push({
      points: burstPoints,
      velocities: burstVelocities,
      life: 0.6,
    });
  }

  function update() {
    const now = performance.now() / 1000;
    const delta = Math.min(0.016, now - lastTime);
    lastTime = now;

    if (paused) return;

    if (gameOver || stageComplete) {
      if (!boostersReset) {
        resetStoredBoosters();
        boostersReset = true;
      }
      updateHud(now);
      renderer.render(scene, camera);
      return;
    }

    if (boostWarningTimer > 0) {
      boostWarningTimer = Math.max(0, boostWarningTimer - delta);
    }

    if (boostTime > 0) {
      boostTime = Math.max(0, boostTime - delta);
    }

    if (boostQueued) {
      boostQueued = false;
      if (hud.boosters > 0) {
        hud.boosters -= 1;
        writeStoredBoosters(hud.boosters, hud.boostersCollected);
        boostTime = Math.min(
          BOOST_DURATION * BOOSTERS_TOTAL_AVAILABLE,
          boostTime + BOOST_DURATION,
        );
      }
    }

    const boostActive = boostTime > 0;

    // Update HUD state
    hud.heat = heat;
    hud.heatOverheated = heatOverheated;
    hud.dashCooldown = dashCooldown;
    hud.dashReady = dashCooldown <= 0;
    hud.gravityActive = gravityActive;
    hud.boostActive = boostActive;
    hud.boostTime = boostTime;

    levelElapsedTime += delta * (boostActive ? 3.0 : 1.0);

    // Rotate planet and clouds
    planet.rotation.y += delta * 0.003;
    clouds.rotation.y += delta * 0.012;

    if (!finalBossSpawned) {
      const elapsedLevel = levelElapsedTime;
      if (hud.score >= 1200 || elapsedLevel >= 35) {
        finalBossSpawned = true;
        spawnBlackHole();
      }
    }

    let gravityDrag = 1;
    let distanceToBlackHole = 999;

    if (blackHoleActive && blackHole) {
      blackHoleTimer += delta;
      if (blackHoleDisk) {
        blackHoleDisk.rotation.z += delta * 0.35;
      }
      if (blackHoleHalo) {
        blackHoleHalo.rotation.z += delta * 0.25;
      }
      const dx = ship.position.x - blackHole.position.x;
      const dy = ship.position.y - blackHole.position.y;
      const dz = ship.position.z - blackHole.position.z;
      const distance = Math.hypot(dx, dy, dz);
      distanceToBlackHole = distance;

      const inBoostRange = distance <= BLACK_HOLE_PULL_RADIUS + 6;
      if (blackHolePullTimer > 0) {
        blackHolePullTimer = Math.max(0, blackHolePullTimer - delta);
      }
      const pullActive = blackHolePullTimer > 0;
      const pullFactor = pullActive
        ? Math.min(
          1,
          Math.max(
            0,
            (BLACK_HOLE_PULL_RADIUS - distance) / BLACK_HOLE_PULL_RADIUS,
          ),
        )
        : 0;

      if (pullFactor > 0) {
        gravityDrag = 1 - pullFactor * BLACK_HOLE_MAX_DRAG;
        let pullStrength =
          (BLACK_HOLE_PULL_STRENGTH + blackHoleTimer * BLACK_HOLE_PULL_RAMP) *
          pullFactor;

        if (boostActive) {
          pullStrength *= 0.1; // Reduce pull strength by 90% when boost is active!
          gravityDrag = 1.0;  // Restore normal drag/movement speed
        }

        tempVector.subVectors(blackHole.position, ship.position);
        if (tempVector.lengthSq() > 0.0001) {
          tempVector.normalize();
          ship.position.addScaledVector(tempVector, pullStrength * delta);
        }
      }

      if (pullActive && inBoostRange && !boostRangeActive && hud.boosters > 0) {
        boostWarningTimer = 1.3;
      }
      boostRangeActive = pullActive && inBoostRange;

      // Win condition: Survive the black hole pull for 16 seconds
      blackHoleSurviveTimer += delta;
      if (blackHoleSurviveTimer >= BLACK_HOLE_SURVIVE_DURATION) {
        stageComplete = true;
        hud.stageComplete = true;
        blackHoleActive = false;
      }

      // Suck timer logic: instead of instant death, the black hole must suck the player for 5 seconds total.
      if (distance < BLACK_HOLE_DEATH_DISTANCE) {
        blackHoleSuckTimer += delta;
        if (blackHoleSuckTimer >= BLACK_HOLE_SUCK_DURATION) {
          gameOver = true;
          hud.gameOver = true;
        }
      } else {
        // Recover suck timer if player boosts/escapes to safety
        blackHoleSuckTimer = Math.max(0, blackHoleSuckTimer - delta * 2);
      }
    } else {
      boostRangeActive = false;
    }

    if (boostTime > 0 && gravityDrag < 1) {
      gravityDrag = Math.min(1, gravityDrag + 0.35);
    }

    hud.boostWarning = boostWarningTimer > 0 || (blackHoleActive && distanceToBlackHole < BLACK_HOLE_DEATH_DISTANCE);

    if (now - lastHudPush > 0.05) {
      onHudUpdate({ ...hud });
      lastHudPush = now;
    }

    // Ship movement
    const baseMoveSpeed = 12 * gravityDrag;
    const moveSpeed = boostActive
      ? baseMoveSpeed * BOOST_SPEED_MULTIPLIER
      : baseMoveSpeed;
    const bankAmount = 0.4;
    const move = new THREE.Vector2();

    if (keys.has("KeyW") || keys.has("ArrowUp")) {
      move.y += 1;
    }
    if (keys.has("KeyS") || keys.has("ArrowDown")) {
      move.y -= 1;
    }
    if (keys.has("KeyA") || keys.has("ArrowLeft")) {
      move.x -= 1;
    }
    if (keys.has("KeyD") || keys.has("ArrowRight")) {
      move.x += 1;
    }

    if (move.length() > 0.01) {
      lastMoveDir.copy(move).normalize();
    }

    if (dashActive > 0) {
      dashActive -= delta;
      ship.position.x += dashDirection.x * DASH_SPEED * delta;
      ship.position.y += dashDirection.y * DASH_SPEED * delta;
    } else {
      ship.position.x += move.x * moveSpeed * delta;
      ship.position.y += move.y * moveSpeed * delta;
    }

    if (boostActive) {
      if (move.length() > 0.01) {
        boostDirection.copy(move).normalize();
      } else {
        boostDirection.copy(lastMoveDir);
      }
      ship.position.x += boostDirection.x * BOOST_THRUST * delta;
      ship.position.y += boostDirection.y * BOOST_THRUST * delta;

      if (blackHoleActive && blackHole) {
        tempVector.subVectors(ship.position, blackHole.position);
        if (tempVector.lengthSq() > 0.0001) {
          tempVector.normalize();
          ship.position.addScaledVector(tempVector, BOOST_THRUST * 0.6 * delta);
        }
      }
    }

    // Update ship position
    ship.position.x = THREE.MathUtils.clamp(
      ship.position.x,
      -playfieldX,
      playfieldX,
    );
    ship.position.y = THREE.MathUtils.clamp(
      ship.position.y,
      -playfieldY,
      playfieldY,
    );
    ship.position.z = THREE.MathUtils.clamp(
      ship.position.z,
      -24.0,
      0.0,
    );

    // Ship rotation for banking
    ship.rotation.z = -move.x * bankAmount;
    ship.rotation.x = -move.y * bankAmount * 0.5;

    // Update ship engine trails and pods
    trailMaterial.uniforms.uTime.value = now;
    let enginePower = move.length() > 0.1 ? 1 : 0.5;
    if (boostActive) {
      enginePower = Math.max(enginePower, 1.35);
    }
    trailMaterial.uniforms.uPower.value = THREE.MathUtils.lerp(
      trailMaterial.uniforms.uPower.value,
      enginePower,
      delta * 10,
    );

    const podOffset = 0.2 + move.x * 0.5;
    leftPod.position.x = -1 - podOffset;
    rightPod.position.x = 1 + podOffset;

    // Update cockpit emissive
    cockpitMaterial.emissiveIntensity = 1 + Math.sin(now * 5) * 0.1;

    // Update ship material emissives for hit flash / booster glow
    if (flashEffect > 0) {
      const intensity = 1 + flashEffect * 2;
      shipMaterialEmissives.forEach((emissive, mat) => {
        mat.emissiveIntensity = intensity;
        mat.emissive.copy(emissive);
        mat.transparent = false;
        mat.opacity = 1.0;
      });
      flashEffect -= delta * 4;
    } else if (boostActive) {
      shipMaterialEmissives.forEach((emissive, mat) => {
        mat.emissiveIntensity = 2.0;
        mat.emissive.setRGB(0.0, 0.4, 0.8);
        mat.transparent = true;
        mat.opacity = 0.55;
      });
    } else {
      shipMaterialEmissives.forEach((emissive, mat) => {
        mat.emissiveIntensity = 1;
        mat.emissive.copy(emissive);
        mat.transparent = false;
        mat.opacity = 1.0;
      });
    }

    // Firing logic
    if (
      (keys.has("KeyF") || keys.has("KeyJ")) &&
      now - lastShot > 0.1 &&
      !heatOverheated
    ) {
      lastShot = now;
      heat = Math.min(HEAT_MAX, heat + HEAT_PER_SHOT);
      if (heat >= HEAT_MAX) {
        heatOverheated = true;
        overheatCooldown = OVERHEAT_RESET_TIME;
      }

      muzzle.getWorldPosition(muzzleWorld);

      const fireBullet = (offsetX: number, offsetZ: number) => {
        const bullet = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8),
          new THREE.MeshBasicMaterial({ color: 0x88ddff }),
        );
        bullet.rotation.x = Math.PI / 2;
        bullet.position.set(
          muzzleWorld.x + offsetX,
          muzzleWorld.y,
          muzzleWorld.z + offsetZ,
        );
        scene.add(bullet);
        bullets.push({
          mesh: bullet,
          speed: 45,
          radius: 0.1,
          damage: 1,
        });
      };

      if (hud.weaponLevel === 1) {
        fireBullet(0, 0);
      } else if (hud.weaponLevel === 2) {
        fireBullet(-0.3, 0);
        fireBullet(0.3, 0);
      } else {
        // Nova Cannon
        fireBullet(0, 0);
        fireBullet(-0.6, -0.2);
        fireBullet(0.6, -0.2);
      }
    }

    // Heat management
    if (heatOverheated) {
      overheatCooldown -= delta;
      if (overheatCooldown <= 0) {
        heatOverheated = false;
        heat = 0;
      }
    } else if (heat > 0) {
      heat = Math.max(0, heat - HEAT_COOL_RATE * delta);
    }

    // Dash management
    if (dashCooldown > 0) {
      dashCooldown -= delta;
    }
    if (dashQueued && dashCooldown <= 0) {
      dashActive = DASH_DURATION;
      dashCooldown = DASH_COOLDOWN;
      dashQueued = false;
      invulnerable = DASH_DURATION;
    }



    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      bullet.mesh.position.z -= bullet.speed * delta;
      if (bullet.mesh.position.z < -150) {
        scene.remove(bullet.mesh);
        disposeObject3D(bullet.mesh);
        bullets.splice(i, 1);
      }
    }

    // Update obstacles
    for (let i = obstacles.length - 1; i >= 0; i -= 1) {
      const obstacle = obstacles[i];
      const scrollSpeedMultiplier = boostActive ? 3.0 : 1.0;
      obstacle.mesh.position.z += obstacle.speed * delta * scrollSpeedMultiplier;
      obstacle.mesh.position.x += obstacle.velocityX * delta * scrollSpeedMultiplier;
      obstacle.mesh.position.y += obstacle.velocityY * delta * scrollSpeedMultiplier;

      // Wobble effect
      obstacle.wobblePhase += obstacle.wobbleSpeed * delta * scrollSpeedMultiplier;
      obstacle.mesh.rotation.x +=
        Math.sin(obstacle.wobblePhase) * obstacle.wobbleAmount * delta * scrollSpeedMultiplier;
      obstacle.mesh.rotation.y +=
        Math.cos(obstacle.wobblePhase * 0.8) * obstacle.wobbleAmount * delta * scrollSpeedMultiplier;

      if (obstacle.hitFlash > 0) {
        obstacle.hitFlash -= delta * 3;
        if (obstacle.mesh.material instanceof THREE.MeshStandardMaterial) {
          obstacle.mesh.material.color.lerp(
            obstacle.baseColor,
            1 - obstacle.hitFlash,
          );
        }
      }

      if (obstacle.mesh.position.z > 15) {
        scene.remove(obstacle.mesh);
        disposeObject3D(obstacle.mesh);
        obstacles.splice(i, 1);
      }
    }

    // Update enemy ships
    for (let i = enemyShips.length - 1; i >= 0; i -= 1) {
      const enemy = enemyShips[i];
      if (enemy.arrival < 1) {
        enemy.arrival = Math.min(
          1,
          enemy.arrival + (enemy.approachSpeed / 100) * delta,
        );
        enemy.mesh.position.x = THREE.MathUtils.lerp(
          enemy.entryX,
          enemy.baseX,
          enemy.arrival,
        );
        enemy.mesh.position.y = THREE.MathUtils.lerp(
          enemy.entryY,
          enemy.baseY,
          enemy.arrival,
        );
        enemy.mesh.position.z = THREE.MathUtils.lerp(
          enemy.entryZ,
          enemy.targetZ,
          enemy.arrival,
        );
      } else {
        enemy.phase += delta;
        enemy.mesh.position.x =
          enemy.baseX + Math.sin(enemy.phase * enemy.strafeSpeed) * enemy.strafeAmplitude;
        enemy.mesh.position.y =
          enemy.baseY + Math.cos(enemy.phase * enemy.bobSpeed) * enemy.bobAmplitude;
      }

      enemy.fireCooldown -= delta;
      if (enemy.fireCooldown <= 0) {
        enemy.fireCooldown = THREE.MathUtils.randFloat(1.8, 3.2);
        const bullet = new THREE.Mesh(
          new THREE.SphereGeometry(0.2, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xff6622 }),
        );
        bullet.position.copy(enemy.mesh.position);
        enemyAimVector
          .subVectors(ship.position, enemy.mesh.position)
          .normalize();
        enemyBullets.push({
          mesh: bullet,
          velocity: enemyAimVector.multiplyScalar(28),
          radius: 0.2,
          damage: 10,
        });
        scene.add(bullet);
      }

      if (enemy.hitFlash > 0) {
        enemy.hitFlash -= delta * 3;
        // Flashing logic for enemy would go here
      }
    }

    // Update enemy bullets
    for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
      const bullet = enemyBullets[i];
      bullet.mesh.position.add(
        tempVector.copy(bullet.velocity).multiplyScalar(delta),
      );
      if (bullet.mesh.position.z > 15) {
        scene.remove(bullet.mesh);
        disposeObject3D(bullet.mesh);
        enemyBullets.splice(i, 1);
      }
    }

    // Update power-ups
    for (let i = powerUps.length - 1; i >= 0; i -= 1) {
      const powerUp = powerUps[i];
      const scrollSpeedMultiplier = boostActive ? 3.0 : 1.0;
      powerUp.mesh.position.z += powerUp.speed * delta * scrollSpeedMultiplier;
      powerUp.mesh.position.x += powerUp.velocityX * delta * scrollSpeedMultiplier;
      powerUp.mesh.position.y += powerUp.velocityY * delta * scrollSpeedMultiplier;
      powerUp.mesh.rotation.y += powerUp.rotationSpeed * delta * scrollSpeedMultiplier;
      powerUp.mesh.rotation.x += powerUp.rotationSpeed * 0.7 * delta * scrollSpeedMultiplier;

      if (powerUp.mesh.position.z > 15) {
        removePowerUp(powerUp);
      }
    }

    // Update bursts
    for (let i = bursts.length - 1; i >= 0; i -= 1) {
      const burst = bursts[i];
      burst.life -= delta;
      const positions = burst.points.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let j = 0; j < positions.count; j += 1) {
        const j3 = j * 3;
        positions.setX(j, positions.getX(j) + burst.velocities[j3] * delta);
        positions.setY(j, positions.getY(j) + burst.velocities[j3 + 1] * delta);
        positions.setZ(j, positions.getZ(j) + burst.velocities[j3 + 2] * delta);
      }
      positions.needsUpdate = true;

      if (burst.life <= 0) {
        scene.remove(burst.points);
        burst.points.geometry.dispose();
        (burst.points.material as THREE.Material).dispose();
        bursts.splice(i, 1);
      }
    }

    // Spawning logic
    spawnTimer -= delta;
    if (spawnTimer <= 0) {
      spawnTimer = THREE.MathUtils.randFloat(0.4, 0.8);
      spawnObstacle();
    }

    sideObstacleTimer -= delta;
    if (sideObstacleTimer <= 0) {
      sideObstacleTimer = THREE.MathUtils.randFloat(1.8, 3.2);
      spawnCrossingObstacle();
    }

    enemySpawnTimer -= delta;
    if (enemySpawnTimer <= 0) {
      enemySpawnTimer = THREE.MathUtils.randFloat(2.5, 4.5);
      spawnEnemyShip({});
    }

    powerSpawnTimer -= delta;
    if (powerSpawnTimer <= 0) {
      powerSpawnTimer = THREE.MathUtils.randFloat(10, 15);
      spawnPowerUp();
    }

    boosterSpawnTimer -= delta;
    if (boosterSpawnTimer <= 0 && boostersSpawned < LEVEL2_BOOSTER_TOTAL) {
      spawnBooster({
        z: -126,
        speed: 6.1,
      });
      boosterSpawnTimer = THREE.MathUtils.randFloat(7.5, 12);
    }

    // Collision detection
    const shipWorldPos = ship.position;

    // Player bullets vs obstacles
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      for (let j = obstacles.length - 1; j >= 0; j -= 1) {
        const obstacle = obstacles[j];
        if (
          bullet.mesh.position.distanceTo(obstacle.mesh.position) <
          bullet.radius + obstacle.radius
        ) {
          scene.remove(bullet.mesh);
          disposeObject3D(bullet.mesh);
          bullets.splice(i, 1);

          obstacle.hp -= bullet.damage;
          obstacle.hitFlash = 1;
          if (obstacle.hp <= 0) {
            spawnBurst(obstacle.mesh.position, 0xaaaaaa);
            hud.score += 50;
            scene.remove(obstacle.mesh);
            disposeObject3D(obstacle.mesh);
            obstacles.splice(j, 1);
          }
          break; // Bullet can only hit one thing
        }
      }
    }

    // Player bullets vs enemies
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      if (!bullet) continue;
      for (let j = enemyShips.length - 1; j >= 0; j -= 1) {
        const enemy = enemyShips[j];
        if (
          bullet.mesh.position.distanceTo(enemy.mesh.position) <
          bullet.radius + enemy.radius
        ) {
          scene.remove(bullet.mesh);
          disposeObject3D(bullet.mesh);
          bullets.splice(i, 1);

          enemy.hp -= bullet.damage;
          enemy.hitFlash = 1;
          if (enemy.hp <= 0) {
            removeEnemy(enemy);
          }
          break;
        }
      }
    }

    // Player vs obstacles
    if (invulnerable <= 0 && !boostActive) {
      for (let i = obstacles.length - 1; i >= 0; i -= 1) {
        const obstacle = obstacles[i];
        if (
          shipWorldPos.distanceTo(obstacle.mesh.position) <
          shipRadius + obstacle.radius
        ) {
          takeDamage(20, obstacle.mesh.position);
          spawnBurst(obstacle.mesh.position, 0xaaaaaa);
          scene.remove(obstacle.mesh);
          disposeObject3D(obstacle.mesh);
          obstacles.splice(i, 1);
        }
      }
    }

    // Player vs enemy ships
    if (invulnerable <= 0 && !boostActive) {
      for (let i = enemyShips.length - 1; i >= 0; i -= 1) {
        const enemy = enemyShips[i];
        if (
          shipWorldPos.distanceTo(enemy.mesh.position) <
          shipRadius + enemy.radius
        ) {
          takeDamage(30, enemy.mesh.position);
          removeEnemy(enemy);
        }
      }
    }

    // Player vs enemy bullets
    if (invulnerable <= 0 && !boostActive) {
      for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
        const bullet = enemyBullets[i];
        if (
          shipWorldPos.distanceTo(bullet.mesh.position) <
          shipRadius + bullet.radius
        ) {
          takeDamage(bullet.damage, bullet.mesh.position);
          scene.remove(bullet.mesh);
          disposeObject3D(bullet.mesh);
          enemyBullets.splice(i, 1);
        }
      }
    }

    // Player vs power-ups
    for (let i = powerUps.length - 1; i >= 0; i -= 1) {
      const powerUp = powerUps[i];
      if (
        shipWorldPos.distanceTo(powerUp.mesh.position) <
        shipRadius + powerUp.radius
      ) {
        collectPowerUp(powerUp);
      }
    }

    // Invulnerability timer
    if (invulnerable > 0) {
      invulnerable -= delta;
      const blinkOn = Math.floor(now * 20) % 2 === 0;
      ship.visible = blinkOn;
    } else {
      ship.visible = true;
    }

    renderer.render(scene, camera);
  }

  function takeDamage(amount: number, impactPosition: THREE.Vector3) {
    if (invulnerable > 0) return;
    hud.shield = Math.max(0, hud.shield - amount);

    // Screen shake effect
    const shakeIntensity = amount >= 30 ? 0.16 : 0.1;
    const originalPosition = camera.position.clone();
    camera.position.x += (Math.random() - 0.5) * shakeIntensity;
    camera.position.y += (Math.random() - 0.5) * shakeIntensity;

    // Reset position after a frame
    setTimeout(() => {
      camera.position.copy(originalPosition);
    }, 50);

    if (hud.shield <= 0) {
      hud.lives = Math.max(0, hud.lives - 1);
      if (hud.lives <= 0) {
        gameOver = true;
        hud.gameOver = true;
        hud.shield = 0;
        ship.visible = false;
        spawnBurst(ship.position, 0xff7a4a);
      } else {
        hud.shield = 100;
        invulnerable = 1.05;
      }
    }

    spawnBurst(impactPosition, 0xff4d4d);
    return true;
  }

  function handleHit(obstacle: Obstacle) {
    obstacle.hp -= 1;
    obstacle.hitFlash = 0.15;
    if (obstacle.mesh.material instanceof THREE.MeshStandardMaterial) {
      obstacle.mesh.material.color.set(0xff4d4d);
    }

    if (obstacle.hp <= 0) {
      const dropPosition = obstacle.mesh.position.clone();
      const burstColor =
        obstacle.type === "heavy"
          ? 0xb44bff
          : obstacle.type === "ring"
            ? 0xf2a74b
            : 0xff8c42;
      spawnBurst(obstacle.mesh.position, burstColor);
      scene.remove(obstacle.mesh);
      disposeObject3D(obstacle.mesh);
      obstacles.splice(obstacles.indexOf(obstacle), 1);
      const scoreGain =
        obstacle.type === "heavy"
          ? 160
          : obstacle.type === "ring"
            ? 110
            : obstacle.type === "asteroid"
              ? 60
              : 80;
      hud.score += scoreGain;

      if (
        obstacle.type === "heavy" ||
        obstacle.type === "ring" ||
        (hud.weaponLevel < MAX_WEAPON_LEVEL && Math.random() < 0.12)
      ) {
        spawnPowerUp({
          position: dropPosition,
          speed: 5.75,
        });
      }
    }
  }

  function handleEnemyHit(enemy: Enemy) {
    enemy.hp -= 1;
    enemy.hitFlash = 0.18;

    if (enemy.hp <= 0) {
      const dropPosition = enemy.mesh.position.clone();
      spawnBurst(enemy.mesh.position, 0xff6a42);
      scene.remove(enemy.mesh);
      disposeObject3D(enemy.mesh);
      enemyShips.splice(enemyShips.indexOf(enemy), 1);
      hud.score += 140;

      if (hud.weaponLevel < MAX_WEAPON_LEVEL || Math.random() < 0.42) {
        spawnPowerUp({
          position: dropPosition,
          speed: 5.35,
        });
      }
    }
  }

  function damagePlayer(amount: number, impactPosition: THREE.Vector3) {
    if (invulnerable > 0 || stageComplete || gameOver) return false;

    invulnerable = 0.7;
    flashEffect = 0.6; // Trigger flash effect
    hud.shield = Math.max(0, hud.shield - amount);

    // Screen shake effect
    const shakeIntensity = amount >= 30 ? 0.16 : 0.1;
    const originalPosition = camera.position.clone();
    camera.position.x += (Math.random() - 0.5) * shakeIntensity;
    camera.position.y += (Math.random() - 0.5) * shakeIntensity;

    // Reset position after a frame
    setTimeout(() => {
      camera.position.copy(originalPosition);
    }, 50);

    if (hud.shield <= 0) {
      hud.lives = Math.max(0, hud.lives - 1);
      if (hud.lives <= 0) {
        gameOver = true;
        hud.gameOver = true;
        hud.shield = 0;
        ship.visible = false;
        spawnBurst(ship.position, 0xff7a4a);
      } else {
        hud.shield = 100;
        invulnerable = 1.05;
      }
    }

    spawnBurst(impactPosition, 0xff4d4d);
    return true;
  }

  function handleObstacleCollision(obstacle: Obstacle) {
    const damaged = damagePlayer(34, obstacle.mesh.position);
    if (!damaged) {
      spawnBurst(obstacle.mesh.position, 0xff4d4d);
    }
    scene.remove(obstacle.mesh);
    disposeObject3D(obstacle.mesh);
    obstacles.splice(obstacles.indexOf(obstacle), 1);
  }

  function updateHud(time: number) {
    if (time - lastHudPush < 0.1) return;
    lastHudPush = time;
    hud.heat = heat;
    hud.heatMax = HEAT_MAX;
    hud.heatOverheated = heatOverheated;
    hud.dashCooldown = Math.max(0, dashCooldown);
    hud.dashReady = dashCooldown <= 0;
    hud.gravityActive = gravityActive;
    hud.suckWarning = blackHoleActive && blackHoleSuckTimer > 0;
    hud.suckTime = blackHoleSuckTimer;
    hud.blackHoleActive = blackHoleActive;
    hud.blackHoleTimer = blackHoleTimer;
    hud.blackHoleSurviveTimer = blackHoleSurviveTimer;
    onHudUpdate({ ...hud, stageComplete, gameOver });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.repeat) return;
    if (paused || stageComplete || gameOver) return;
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      dashQueued = true;
      return;
    }
    if (event.code === "Space") {
      boostQueued = true;
      return;
    }
    keys.add(event.code);
  }

  function onKeyUp(event: KeyboardEvent) {
    keys.delete(event.code);
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  let lastTime = performance.now() / 1000;
  let animationFrameId: number;

  function animate() {
    animationFrameId = requestAnimationFrame(animate);
    update();
  }

  animate();

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }

  return {
    resize,
    cleanup() {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      // Dispose all scene objects
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) {
            object.material.forEach((mat) => mat.dispose());
          } else {
            object.material.dispose();
          }
        }
      });
      planetTexture?.dispose();
      cloudTexture?.dispose();
      renderer.dispose();
    },
    setPaused(p: boolean) {
      paused = p;
    },
  };
}
