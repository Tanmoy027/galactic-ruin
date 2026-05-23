import * as THREE from "three";
import { planetGlowFragment, planetGlowVertex } from "./shaders";
import { createPlayerShip } from "@/lib/webgl/spaceShip";

export type HudState = {
  shield: number;
  lives: number;
  score: number;
  weaponLevel: number;
  powerCores: number;
  boosters: number;
  boostersCollected: number;
  bossActive: boolean;
  bossHealth: number;
  bossMaxHealth: number;
  stageComplete: boolean;
  gameOver: boolean;
  boostActive: boolean;
  boostTime: number;
};

export type Level1Handle = {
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
const FINAL_BOSS_MAX_HP = 165;
const FINAL_BOSS_TRIGGER_Z = -12;
const LEVEL1_BOOSTER_TOTAL = 4;
const BOOSTERS_TOTAL_AVAILABLE = 8;
const BOOSTER_STORAGE_KEY = "galacticRuinBoosters";
const BOOSTER_COLLECTED_KEY = "galacticRuinBoostersCollected";

const BOOST_DURATION = 3;
const BOOST_SPEED_MULTIPLIER = 1.4;
const BOOST_THRUST = 6;

const HUD_DEFAULT: HudState = {
  shield: 100,
  lives: 3,
  score: 0,
  weaponLevel: 1,
  powerCores: 0,
  boosters: 0,
  boostersCollected: 0,
  bossActive: false,
  bossHealth: 0,
  bossMaxHealth: FINAL_BOSS_MAX_HP,
  stageComplete: false,
  gameOver: false,
  boostActive: false,
  boostTime: 0,
};

export function startLevel1(
  canvas: HTMLCanvasElement,
  onHudUpdate: (state: HudState) => void,
): Level1Handle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  renderer.setClearColor(0x030817, 1); // Deep blue-black space, not unreadable void
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x08142c, 0.001); // Lighter depth haze so ships stay readable

  const camera = new THREE.PerspectiveCamera(
    76,
    canvas.clientWidth / canvas.clientHeight,
    0.1,
    1000, // Increased far plane for better depth
  );
  camera.position.set(0, 3.8, 11.4);

  const ambient = new THREE.AmbientLight(0x6d8ed6, 1.05); // Brighter blue fill for readable ship silhouettes
  const point = new THREE.PointLight(0x9fd8ff, 2.6, 340);
  point.position.set(10, 15, 5);

  // Add a directional light for sun-like illumination
  const sunLight = new THREE.DirectionalLight(0xffe0b3, 1.35);
  sunLight.position.set(5, 10, 7);

  const frontFill = new THREE.DirectionalLight(0x91d7ff, 1.35);
  frontFill.position.set(0, 4, 12);

  const rimLight = new THREE.DirectionalLight(0xff8848, 0.9);
  rimLight.position.set(-9, 5, -8);

  const hemisphere = new THREE.HemisphereLight(0x7ecaff, 0x171329, 0.8);

  scene.add(ambient, point, sunLight, frontFill, rimLight, hemisphere);

  // Soft circular sprites keep the stars from reading as harsh square pixels.
  function createStarTexture() {
    const textureCanvas = document.createElement("canvas");
    textureCanvas.width = 64;
    textureCanvas.height = 64;

    const context = textureCanvas.getContext("2d");
    if (!context) return null;

    const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, "rgba(210, 228, 255, 0.85)");
    gradient.addColorStop(0.22, "rgba(125, 170, 235, 0.45)");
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
    color: 0x5875a8,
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
      midStarColors[i3] = 0.38;
      midStarColors[i3 + 1] = 0.5;
      midStarColors[i3 + 2] = 0.78;
    } else if (temp < 0.92) {
      midStarColors[i3] = 0.48;
      midStarColors[i3 + 1] = 0.61;
      midStarColors[i3 + 2] = 0.86;
    } else {
      midStarColors[i3] = 0.62;
      midStarColors[i3 + 1] = 0.67;
      midStarColors[i3 + 2] = 0.88;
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

  const nebulaTextures = [
    createNebulaTexture("rgba(44, 114, 255, 0.34)", "rgba(14, 38, 104, 0.18)"),
    createNebulaTexture("rgba(173, 76, 255, 0.22)", "rgba(55, 18, 98, 0.16)"),
    createNebulaTexture("rgba(18, 220, 205, 0.18)", "rgba(8, 57, 62, 0.12)"),
  ];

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
    color: new THREE.Color(0.03, 0.02, 0.08),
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

  const planetTexture = createPlanetTexture(false);
  const cloudTexture = createCloudTexture(false);

  const planetGeometry = new THREE.SphereGeometry(10, 128, 128);

  const planetMaterial = new THREE.MeshStandardMaterial({
    map: planetTexture ?? undefined,
    roughness: 0.82,
    metalness: 0.05,
    flatShading: false,
  });

  const planet = new THREE.Mesh(planetGeometry, planetMaterial);
  planet.position.set(0, -8, -220);
  scene.add(planet);

  const cloudGeometry = new THREE.SphereGeometry(10.2, 128, 128);
  const cloudMaterial = new THREE.MeshStandardMaterial({
    map: cloudTexture ?? undefined,
    transparent: true,
    opacity: 0.35,
    roughness: 0.92,
    metalness: 0.02,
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
  resetStoredBoosters();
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
  let bossExhaustCones: THREE.Mesh[] = [];
  let bossShieldRing: THREE.Mesh | null = null;
  let bossPatternIndex = 0;
  let bossVictoryTimer = 0;
  let spawnTimer = 0.46;
  let sideObstacleTimer = 1.65;
  let enemySpawnTimer = 0.82;
  let powerSpawnTimer = 6.8;
  let boosterSpawnTimer = 4.5;
  let boostersSpawned = 0;
  let boostersReset = false;
  let lastShot = 0;
  let invulnerable = 0;
  let paused = false;
  let flashEffect = 0; // For ship hit flash effect
  let boostTime = 0;
  let boostQueued = false;
  const boostDirection = new THREE.Vector2();
  const lastMoveDir = new THREE.Vector2(0, 1);

  const shipRadius = 1.1;
  const playfieldX = 12.5;
  const playfieldY = 6.8;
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
      const boosterMaterial = new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xff1a1a,
        emissiveIntensity: 2.4,
        roughness: 0.2,
        metalness: 0.5,
      });
      const booster = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.85, 0),
        boosterMaterial,
      );
      booster.scale.set(1.2, 1.2, 1.2);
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

    const radius = type === "booster" ? 1.35 : 1.05;
    powerUps.push({
      mesh: powerCore,
      radius,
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
    if (boostersSpawned >= LEVEL1_BOOSTER_TOTAL) return;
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

    const wingLightGeometry = new THREE.SphereGeometry(0.09, 10, 10);
    const leftWingLight = new THREE.Mesh(wingLightGeometry, markerMaterial);
    leftWingLight.position.set(-1.92, -0.02, 0.2);
    fighter.add(leftWingLight);
    const rightWingLight = leftWingLight.clone();
    rightWingLight.position.x = 1.92;
    fighter.add(rightWingLight);

    const engineGeometry = new THREE.CylinderGeometry(0.14, 0.18, 0.58, 12);
    const leftEngine = new THREE.Mesh(engineGeometry, accentMaterial);
    leftEngine.rotation.x = -Math.PI / 2;
    leftEngine.position.set(-0.38, -0.13, -1.02);
    fighter.add(leftEngine);
    const rightEngine = leftEngine.clone();
    rightEngine.position.x = 0.38;
    fighter.add(rightEngine);

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.58, 18, 18),
      new THREE.MeshBasicMaterial({
        color: 0xff8b42,
        transparent: true,
        opacity: 0.58,
      }),
    );
    glow.position.set(0, 0, -1.02);
    fighter.add(glow);

    const threatLight = new THREE.PointLight(0xffa25c, 3.4, 22);
    threatLight.position.set(0, 0.2, 0.5);
    fighter.add(threatLight);

    fighter.scale.setScalar(2.1);

    const targetZ = THREE.MathUtils.randFloat(-19, -11.5);
    const entryRoll = Math.random();
    let entryX = baseX;
    let entryY = baseY;
    let entryZ = THREE.MathUtils.randFloat(-72, -52);

    if (entryRoll < 0.3) {
      entryX = -playfieldX - 4.2;
      entryY = THREE.MathUtils.randFloat(-playfieldY, playfieldY);
      entryZ = THREE.MathUtils.randFloat(-48, -34);
    } else if (entryRoll < 0.6) {
      entryX = playfieldX + 4.2;
      entryY = THREE.MathUtils.randFloat(-playfieldY, playfieldY);
      entryZ = THREE.MathUtils.randFloat(-48, -34);
    } else if (entryRoll < 0.78) {
      entryX = THREE.MathUtils.randFloat(-playfieldX, playfieldX);
      entryY = playfieldY + 3.2;
      entryZ = THREE.MathUtils.randFloat(-52, -36);
    } else if (entryRoll < 0.96) {
      entryX = THREE.MathUtils.randFloat(-playfieldX, playfieldX);
      entryY = -playfieldY - 3.2;
      entryZ = THREE.MathUtils.randFloat(-52, -36);
    }

    fighter.position.set(
      immediate ? baseX : entryX,
      immediate ? baseY : entryY,
      immediate ? targetZ : entryZ,
    );
    scene.add(fighter);

    enemyShips.push({
      mesh: fighter,
      radius: 2.55,
      hp: 3,
      maxHp: 3,
      hitFlash: 0,
      fireCooldown: THREE.MathUtils.randFloat(0.16, 0.58),
      entryX,
      entryY,
      entryZ,
      baseX,
      baseY,
      targetZ,
      arrival: immediate ? 1 : 0,
      approachSpeed: THREE.MathUtils.randFloat(0.75, 1.08),
      phase: Math.random() * Math.PI * 2,
      strafeAmplitude: THREE.MathUtils.randFloat(1.1, 2.2),
      strafeSpeed: THREE.MathUtils.randFloat(0.82, 1.35),
      bobAmplitude: THREE.MathUtils.randFloat(0.26, 0.72),
      bobSpeed: THREE.MathUtils.randFloat(1.15, 1.9),
    });
  }

  function primeEnemySquadron() {
    spawnEnemyShip({ immediate: true, baseX: -4.8, baseY: 1.3 });
    spawnEnemyShip({ immediate: true, baseX: 4.4, baseY: -1.1 });
  }

  primeEnemySquadron();

  function clearEnemySquadron() {
    for (let i = enemyShips.length - 1; i >= 0; i -= 1) {
      scene.remove(enemyShips[i].mesh);
      disposeObject3D(enemyShips[i].mesh);
      enemyShips.splice(i, 1);
    }

    for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
      scene.remove(enemyBullets[i].mesh);
      disposeObject3D(enemyBullets[i].mesh);
      enemyBullets.splice(i, 1);
    }
  }

  function spawnFinalBoss() {
    if (finalBossSpawned) return;
    finalBossSpawned = true;
    clearEnemySquadron();

    const boss = new THREE.Group();

    const armorMaterial = new THREE.MeshStandardMaterial({
      color: 0x271238,
      emissive: 0x51115f,
      emissiveIntensity: 0.78,
      metalness: 0.82,
      roughness: 0.22,
    });
    const coreMaterial = new THREE.MeshStandardMaterial({
      color: 0xff4c9a,
      emissive: 0xff1f75,
      emissiveIntensity: 1.9,
      metalness: 0.35,
      roughness: 0.1,
    });
    const trimMaterial = new THREE.MeshStandardMaterial({
      color: 0x66f4ff,
      emissive: 0x20bdf4,
      emissiveIntensity: 1.3,
      metalness: 0.62,
      roughness: 0.16,
    });
    const darkMaterial = new THREE.MeshStandardMaterial({
      color: 0x130b1d,
      emissive: 0x210416,
      emissiveIntensity: 0.45,
      metalness: 0.9,
      roughness: 0.3,
    });

    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 2.25, 4.7, 22),
      armorMaterial,
    );
    hull.rotation.x = -Math.PI / 2;
    boss.add(hull);

    const commandCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 28, 28),
      coreMaterial,
    );
    commandCore.scale.set(1.1, 0.72, 1.25);
    commandCore.position.set(0, 0.3, 0.9);
    boss.add(commandCore);

    const crest = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 1.8, 22),
      trimMaterial,
    );
    crest.rotation.x = -Math.PI / 2;
    crest.position.z = 2.85;
    boss.add(crest);

    const wingGeometry = new THREE.BoxGeometry(6.8, 0.18, 1.3);
    const leftWing = new THREE.Mesh(wingGeometry, armorMaterial);
    leftWing.position.set(-3.4, -0.12, 0.05);
    leftWing.rotation.z = -0.18;
    leftWing.rotation.y = 0.16;
    boss.add(leftWing);
    const rightWing = leftWing.clone();
    rightWing.position.x = 3.4;
    rightWing.rotation.z = 0.18;
    rightWing.rotation.y = -0.16;
    boss.add(rightWing);

    const pylonGeometry = new THREE.BoxGeometry(0.32, 0.42, 2.5);
    [-2.45, 2.45].forEach((xPosition) => {
      const pylon = new THREE.Mesh(pylonGeometry, darkMaterial);
      pylon.position.set(xPosition, -0.15, 1.15);
      boss.add(pylon);
    });

    const cannonGeometry = new THREE.CylinderGeometry(0.13, 0.16, 2.2, 14);
    [-2.6, 0, 2.6].forEach((xPosition) => {
      const cannon = new THREE.Mesh(cannonGeometry, trimMaterial);
      cannon.rotation.x = -Math.PI / 2;
      cannon.position.set(xPosition, -0.35, 2.15);
      boss.add(cannon);
    });

    const shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.75, 0.055, 12, 72),
      new THREE.MeshBasicMaterial({
        color: 0x67f7ff,
        transparent: true,
        opacity: 0.34,
      }),
    );
    shieldRing.rotation.x = Math.PI / 2;
    boss.add(shieldRing);
    bossShieldRing = shieldRing;

    const threatLight = new THREE.PointLight(0xff3f8a, 6.5, 52);
    threatLight.position.set(0, 0.8, 1.8);
    boss.add(threatLight);

    // Add three glowing engine exhaust cones at the rear of the boss
    const engineGlowMaterial = new THREE.MeshBasicMaterial({
      color: 0xff3b30,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
    });

    const exhaustCones: THREE.Mesh[] = [];
    const engineOffsets = [-1.45, 0, 1.45];
    engineOffsets.forEach((xPos) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.8, 16),
        engineGlowMaterial,
      );
      cone.rotation.x = Math.PI / 2;
      cone.position.set(xPos, -0.22, -2.42);
      boss.add(cone);
      exhaustCones.push(cone);
    });
    bossExhaustCones = exhaustCones;

    boss.position.set(0, 2.7, -54);
    scene.add(boss);

    finalBoss = {
      mesh: boss,
      radius: 5.45,
      hp: FINAL_BOSS_MAX_HP,
      maxHp: FINAL_BOSS_MAX_HP,
      hitFlash: 0,
      fireCooldown: 1.1,
      entryZ: -54,
      targetZ: -9.5,
      arrival: 0,
      phase: Math.random() * Math.PI * 2,
    };

    hud.bossActive = true;
    hud.bossHealth = FINAL_BOSS_MAX_HP;
    hud.bossMaxHealth = FINAL_BOSS_MAX_HP;
    spawnBurst(new THREE.Vector3(0, 2.7, -9.5), 0xff3f8a);
  }

  function spawnBossBulletEx(options: {
    boss: FinalBoss;
    offsetX?: number;
    offsetY?: number;
    dirX?: number;
    dirY?: number;
    speed?: number;
    radius?: number;
    damage?: number;
    color?: number;
  }) {
    const {
      boss,
      offsetX = 0,
      offsetY = 0,
      dirX,
      dirY,
      speed = 16.5,
      radius = 0.22,
      damage = 20,
      color = 0xff3f8a,
    } = options;

    const bullet = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 14),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: radius > 0.4 ? 2.5 : 1.7,
        roughness: 0.12,
        metalness: 0.28,
      }),
    );

    bullet.position.copy(boss.mesh.position);
    bullet.position.x += offsetX;
    bullet.position.y += 0.15 + offsetY;
    bullet.position.z += 2.8;

    let velocity = new THREE.Vector3();
    if (dirX !== undefined && dirY !== undefined) {
      velocity.set(dirX, dirY, 1.0).normalize().multiplyScalar(speed);
    } else {
      // Aim at player
      velocity.copy(ship.position).sub(bullet.position).normalize();
      velocity.x += offsetX * 0.08;
      velocity.y += offsetY * 0.05;
      velocity.normalize().multiplyScalar(speed);
    }

    scene.add(bullet);
    enemyBullets.push({
      mesh: bullet,
      velocity,
      radius: radius * 1.15,
      damage,
    });
  }

  function fireBossVolley(boss: FinalBoss) {
    [-0.58, -0.28, 0, 0.28, 0.58].forEach((x) => {
      spawnBossBulletEx({ boss, offsetX: x * 3.2, offsetY: x * 0.4 });
    });
  }

  function fireBossSpiral(boss: FinalBoss) {
    const count = 6;
    const timeFactor = performance.now() / 1000;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + timeFactor * 0.5;
      spawnBossBulletEx({
        boss,
        dirX: Math.cos(angle) * 0.48,
        dirY: Math.sin(angle) * 0.48,
        speed: 12.8,
        radius: 0.19,
        damage: 15,
        color: 0xaa3fff,
      });
    }
  }

  function fireHeavyBlast(boss: FinalBoss) {
    spawnBossBulletEx({
      boss,
      radius: 0.68,
      damage: 42,
      speed: 9.8,
      color: 0xff3b30,
    });
  }

  function defeatFinalBoss(boss: FinalBoss) {
    const bossPosition = boss.mesh.position.clone();

    for (let i = 0; i < 6; i += 1) {
      spawnBurst(
        bossPosition
          .clone()
          .add(new THREE.Vector3(
            THREE.MathUtils.randFloatSpread(4.2),
            THREE.MathUtils.randFloatSpread(2.4),
            THREE.MathUtils.randFloatSpread(3),
          )),
        i % 2 === 0 ? 0xff3f8a : 0x6cf6ff,
      );
    }

    scene.remove(boss.mesh);
    disposeObject3D(boss.mesh);
    finalBoss = null;
    bossDefeated = true;
    bossVictoryTimer = 2.3;
    hud.bossActive = false;
    hud.bossHealth = 0;
    hud.score += 1500;

    for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
      scene.remove(enemyBullets[i].mesh);
      disposeObject3D(enemyBullets[i].mesh);
      enemyBullets.splice(i, 1);
    }
  }

  function handleBossHit(boss: FinalBoss, damage: number) {
    const weaponMultiplier =
      hud.weaponLevel === 1 ? 0.25 : hud.weaponLevel === 2 ? 0.72 : 1;

    boss.hp = Math.max(0, boss.hp - damage * weaponMultiplier);
    boss.hitFlash = 0.18;
    hud.bossHealth = Math.ceil(boss.hp);

    if (boss.hp <= 0) {
      defeatFinalBoss(boss);
    }
  }

  function spawnBullet() {
    muzzle.getWorldPosition(muzzleWorld);

    const loadout =
      hud.weaponLevel === 1
        ? [{ offsetX: 0, offsetY: 0, damage: 1, scale: 1 }]
        : hud.weaponLevel === 2
          ? [
            { offsetX: -0.34, offsetY: 0.02, damage: 1, scale: 1.1 },
            { offsetX: 0.34, offsetY: 0.02, damage: 1, scale: 1.1 },
          ]
          : [
            { offsetX: -0.46, offsetY: 0.03, damage: 0.9, scale: 1.15 },
            { offsetX: 0, offsetY: 0.12, damage: 1.35, scale: 1.35 },
            { offsetX: 0.46, offsetY: 0.03, damage: 0.9, scale: 1.15 },
          ];

    const shotColor = hud.weaponLevel === 3 ? 0xfff1a6 : 0x6cf6ff;
    const glowColor = hud.weaponLevel === 3 ? 0xffb441 : 0x6cf6ff;

    for (const shot of loadout) {
      const bulletGroup = new THREE.Group();

      const coreGeometry = new THREE.SphereGeometry(0.1 * shot.scale, 10, 10);
      const coreMaterial = new THREE.MeshBasicMaterial({
        color: shotColor,
      });
      const core = new THREE.Mesh(coreGeometry, coreMaterial);
      bulletGroup.add(core);

      const glowGeometry = new THREE.SphereGeometry(0.17 * shot.scale, 10, 10);
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: hud.weaponLevel === 3 ? 0.58 : 0.42,
      });
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      bulletGroup.add(glow);

      bulletGroup.position.copy(muzzleWorld);
      bulletGroup.position.x += shot.offsetX;
      bulletGroup.position.y += shot.offsetY;
      scene.add(bulletGroup);
      bullets.push({
        mesh: bulletGroup,
        speed: hud.weaponLevel === 3 ? 39 : hud.weaponLevel === 2 ? 35 : 32,
        radius: 0.15 * shot.scale,
        damage: shot.damage,
      });
    }
  }

  function spawnEnemyBullet(enemy: Enemy) {
    const bullet = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff6a42,
        emissive: 0xff4d1f,
        emissiveIntensity: 1.1,
        roughness: 0.18,
        metalness: 0.2,
      }),
    );
    bullet.position.copy(enemy.mesh.position);
    bullet.position.z += 0.75;

    enemyAimVector
      .copy(ship.position)
      .sub(enemy.mesh.position)
      .normalize()
      .multiplyScalar(14);

    scene.add(bullet);
    enemyBullets.push({
      mesh: bullet,
      velocity: enemyAimVector.clone(),
      radius: 0.18,
      damage: 15,
    });
  }

  function spawnBurst(position: THREE.Vector3, color: number) {
    const count = 35;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      positions[i3] = position.x + THREE.MathUtils.randFloatSpread(0.5);
      positions[i3 + 1] = position.y + THREE.MathUtils.randFloatSpread(0.5);
      positions[i3 + 2] = position.z + THREE.MathUtils.randFloatSpread(0.5);

      // Color variation
      const colorObj = new THREE.Color(color);
      colors[i3] = colorObj.r + THREE.MathUtils.randFloatSpread(0.2);
      colors[i3 + 1] = colorObj.g + THREE.MathUtils.randFloatSpread(0.2);
      colors[i3 + 2] = colorObj.b + THREE.MathUtils.randFloatSpread(0.2);

      // Size variation
      sizes[i] = THREE.MathUtils.randFloat(0.1, 0.4);

      // Velocity
      velocities[i3] = THREE.MathUtils.randFloatSpread(6);
      velocities[i3 + 1] = THREE.MathUtils.randFloatSpread(4);
      velocities[i3 + 2] = THREE.MathUtils.randFloatSpread(6);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.3,
      transparent: true,
      opacity: 0.9,
      vertexColors: true,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);
    bursts.push({ points, velocities, life: 1.2 });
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
    hud.boostActive = boostTime > 0;
    hud.boostTime = boostTime;
    onHudUpdate({ ...hud, stageComplete, gameOver });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.repeat) return;
    if (paused || stageComplete || gameOver) return;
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

  let frameId = 0;
  const clock = new THREE.Clock();
  let starTwinkleTime = 0;

  const cameraOffset = new THREE.Vector3(0, 3.7, 10.8);

  function animate() {
    const delta = clock.getDelta();
    const elapsed = clock.elapsedTime;
    starTwinkleTime += delta;

    frameId = window.requestAnimationFrame(animate);

    if (gameOver && !boostersReset) {
      resetStoredBoosters();
      boostersReset = true;
    }

    if (stageComplete || gameOver || paused) {
      updateHud(elapsed);
      renderer.render(scene, camera);
      return;
    }

    // Update star twinkle effect
    if (starTwinkleTime > 0.1) {
      const brightStarAttr = midStars.geometry.getAttribute("color") as THREE.BufferAttribute;
      for (let i = 0; i < midStarCount; i += 1) {
        if (Math.random() < 0.05) { // 5% chance to twinkle each frame
          const i3 = i * 3;
          const shimmer = 0.82 + Math.random() * 0.22;
          brightStarAttr.array[i3] = midStarBaseColors[i3] * shimmer;
          brightStarAttr.array[i3 + 1] = midStarBaseColors[i3 + 1] * shimmer;
          brightStarAttr.array[i3 + 2] = midStarBaseColors[i3 + 2] * shimmer;
        }
      }
      brightStarAttr.needsUpdate = true;
      starTwinkleTime = 0;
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
    const baseMoveSpeed = 8.6;
    const moveSpeed = boostActive ? baseMoveSpeed * BOOST_SPEED_MULTIPLIER : baseMoveSpeed;
    let isMoving = false;
    const move = new THREE.Vector2();

    if (keys.has("KeyA") || keys.has("ArrowLeft")) {
      move.x -= 1;
      isMoving = true;
    }
    if (keys.has("KeyD") || keys.has("ArrowRight")) {
      move.x += 1;
      isMoving = true;
    }
    if (keys.has("KeyW") || keys.has("ArrowUp")) {
      move.y += 1;
      isMoving = true;
    }
    if (keys.has("KeyS") || keys.has("ArrowDown")) {
      move.y -= 1;
      isMoving = true;
    }

    if (move.length() > 0.01) {
      move.normalize();
      lastMoveDir.copy(move);
    }

    ship.position.x += move.x * moveSpeed * delta;
    ship.position.y += move.y * moveSpeed * delta;

    if (boostActive) {
      const bDir = move.length() > 0.01 ? move : lastMoveDir;
      ship.position.x += bDir.x * BOOST_THRUST * delta;
      ship.position.y += bDir.y * BOOST_THRUST * delta;
    }

    ship.position.x = THREE.MathUtils.clamp(ship.position.x, -playfieldX, playfieldX);
    ship.position.y = THREE.MathUtils.clamp(ship.position.y, -playfieldY, playfieldY);

    // Enhance engine glow when moving
    if (isMoving) {
      const thrustIntensity = Math.sin(elapsed * 20) * 0.2 + 0.8;
      leftPod.material.emissiveIntensity = thrustIntensity;
      rightPod.material.emissiveIntensity = thrustIntensity;
    } else {
      leftPod.material.emissiveIntensity = 0.5;
      rightPod.material.emissiveIntensity = 0.5;
    }

    let enginePower = isMoving ? 1.0 : 0.5;
    if (boostActive) {
      enginePower = Math.max(enginePower, 1.35);
    }
    trailMaterial.uniforms.uPower.value = THREE.MathUtils.lerp(
      trailMaterial.uniforms.uPower.value,
      enginePower,
      delta * 10,
    );

    const shotCooldown =
      hud.weaponLevel === 3 ? 0.12 : hud.weaponLevel === 2 ? 0.16 : 0.2;
    if ((keys.has("KeyF") || keys.has("KeyJ")) && elapsed - lastShot > shotCooldown) {
      spawnBullet();
      lastShot = elapsed;
    }

    if (!finalBossSpawned) {
      planet.position.z += delta * 3.5 * (boostActive ? 3.0 : 1.0);
      if (planet.position.z >= FINAL_BOSS_TRIGGER_Z) {
        planet.position.z = FINAL_BOSS_TRIGGER_Z;
        spawnFinalBoss();
        spawnTimer = 1.1;
        powerSpawnTimer = Math.min(powerSpawnTimer, 2.3);
      }
    } else if (!bossDefeated) {
      planet.position.z = FINAL_BOSS_TRIGGER_Z;
    } else {
      planet.position.z += delta * 1.8 * (boostActive ? 3.0 : 1.0);
    }
    planetGlow.position.copy(planet.position);

    // Rotate planet and clouds
    planet.rotation.y += delta * 0.003;
    clouds.rotation.y += delta * 0.012;

    if (bossVictoryTimer > 0) {
      bossVictoryTimer -= delta;
      if (bossVictoryTimer <= 0) {
        stageComplete = true;
        hud.stageComplete = true;
      }
    }

    if (bossDefeated && planet.position.z > -12) {
      stageComplete = true;
      hud.stageComplete = true;
    }

    powerSpawnTimer -= delta;
    if (powerSpawnTimer <= 0 && !bossDefeated) {
      spawnPowerUp({
        z: finalBoss ? -48 : -116,
        speed: finalBoss ? 5.15 : 5.9,
      });
      powerSpawnTimer = finalBoss
        ? THREE.MathUtils.randFloat(5.8, 7.4)
        : THREE.MathUtils.randFloat(8.5, 12);
    }

    boosterSpawnTimer -= delta;
    if (boosterSpawnTimer <= 0 && boostersSpawned < LEVEL1_BOOSTER_TOTAL) {
      spawnBooster({
        z: finalBoss ? -52 : -122,
        speed: finalBoss ? 5.1 : 5.7,
      });
      boosterSpawnTimer = THREE.MathUtils.randFloat(6.5, 10.5);
    }

    spawnTimer -= delta;
    if (finalBoss) {
      if (spawnTimer <= 0) {
        spawnObstacle({
          forcedType: Math.random() < 0.34 ? "shard" : Math.random() < 0.18 ? "ring" : "asteroid",
          z: -64,
          speedMultiplier: 0.88,
          scaleMultiplier: 0.76,
        });
        spawnTimer = THREE.MathUtils.randFloat(1.35, 2.05);
      }
    } else {
      const spawnInterval = Math.max(0.52, 1.03 - hud.score / 1500);
      if (spawnTimer <= 0) {
        spawnObstacle();
        spawnTimer = spawnInterval;
      }

      sideObstacleTimer -= delta;
      if (sideObstacleTimer <= 0) {
        spawnCrossingObstacle();
        sideObstacleTimer = THREE.MathUtils.randFloat(1.55, 2.35);
      }

      enemySpawnTimer -= delta;
      const maxEnemyShips = hud.score > 620 ? 8 : hud.score > 250 ? 7 : 5;
      if (enemySpawnTimer <= 0) {
        if (enemyShips.length < maxEnemyShips) {
          spawnEnemyShip();
          enemySpawnTimer = THREE.MathUtils.randFloat(0.85, 1.45);
        } else {
          enemySpawnTimer = 0.45;
        }
      }
    }

    for (const obstacle of obstacles) {
      const scrollSpeedMultiplier = boostActive ? 3.0 : 1.0;
      obstacle.mesh.position.z += obstacle.speed * delta * scrollSpeedMultiplier;
      obstacle.mesh.position.x += obstacle.velocityX * delta * scrollSpeedMultiplier;
      obstacle.mesh.position.y += obstacle.velocityY * delta * scrollSpeedMultiplier;
      obstacle.mesh.position.x += Math.sin(elapsed * obstacle.wobbleSpeed + obstacle.wobblePhase) *
        obstacle.wobbleAmount *
        delta *
        scrollSpeedMultiplier;
      obstacle.mesh.position.y += Math.cos(elapsed * obstacle.wobbleSpeed + obstacle.wobblePhase) *
        obstacle.wobbleAmount *
        0.7 *
        delta *
        scrollSpeedMultiplier;
      obstacle.mesh.rotation.x += delta * 0.6;
      obstacle.mesh.rotation.y += delta * 0.8;

      if (obstacle.hitFlash > 0) {
        obstacle.hitFlash -= delta;
        if (obstacle.hitFlash <= 0) {
          if (obstacle.mesh.material instanceof THREE.MeshStandardMaterial) {
            obstacle.mesh.material.color.copy(obstacle.baseColor);
          }
        }
      }
    }

    for (let i = powerUps.length - 1; i >= 0; i -= 1) {
      const powerUp = powerUps[i];
      const scrollSpeedMultiplier = boostActive ? 3.0 : 1.0;
      powerUp.mesh.position.z += powerUp.speed * delta * scrollSpeedMultiplier;
      powerUp.mesh.position.x += powerUp.velocityX * delta * scrollSpeedMultiplier;
      powerUp.mesh.position.y += powerUp.velocityY * delta * scrollSpeedMultiplier;
      powerUp.mesh.rotation.x += powerUp.rotationSpeed * delta;
      powerUp.mesh.rotation.y -= powerUp.rotationSpeed * 0.72 * delta;
      const pulse = 1 + Math.sin(elapsed * 5.4 + powerUp.phase) * 0.1;
      powerUp.mesh.scale.setScalar(pulse);

      if (powerUp.mesh.position.z > 14) {
        removePowerUp(powerUp);
        continue;
      }

      if (
        ship.position.distanceTo(powerUp.mesh.position) <
        shipRadius + powerUp.radius
      ) {
        collectPowerUp(powerUp);
      }
    }

    if (finalBoss) {
      const boss = finalBoss;
      boss.arrival = Math.min(1, boss.arrival + delta * 0.34);
      const easedArrival = THREE.MathUtils.smootherstep(boss.arrival, 0, 1);
      boss.mesh.position.z = THREE.MathUtils.lerp(
        boss.entryZ,
        boss.targetZ,
        easedArrival,
      );
      boss.mesh.position.x = Math.sin(elapsed * 0.52 + boss.phase) * 3.25;
      boss.mesh.position.y = 2.7 + Math.cos(elapsed * 0.7 + boss.phase) * 1.05;
      boss.mesh.rotation.z = Math.sin(elapsed * 0.5 + boss.phase) * 0.08;
      boss.mesh.rotation.y = Math.sin(elapsed * 0.38 + boss.phase) * 0.04;

      // Animate engines
      const exhaustPulse = 1.0 + Math.sin(performance.now() * 0.03) * 0.12;
      bossExhaustCones.forEach((cone) => {
        cone.scale.set(exhaustPulse, exhaustPulse * 1.15, exhaustPulse);
      });

      // Animate shields
      if (bossShieldRing) {
        bossShieldRing.rotation.z += delta * 1.4;
        const shieldPulse = 1.0 + Math.sin(performance.now() * 0.005) * 0.06;
        bossShieldRing.scale.set(shieldPulse, shieldPulse, 1.0);
        (bossShieldRing.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(performance.now() * 0.005) * 0.08;
      }

      boss.fireCooldown -= delta;
      if (boss.arrival > 0.62 && boss.fireCooldown <= 0) {
        if (bossPatternIndex === 0) {
          fireBossVolley(boss);
          boss.fireCooldown = 1.15;
          bossPatternIndex = 1;
        } else if (bossPatternIndex === 1) {
          fireBossSpiral(boss);
          boss.fireCooldown = 1.35;
          bossPatternIndex = 2;
        } else {
          fireHeavyBlast(boss);
          boss.fireCooldown = 1.55;
          bossPatternIndex = 0;
        }
      }

      if (boss.hitFlash > 0) {
        boss.hitFlash -= delta;
        boss.mesh.scale.setScalar(boss.hitFlash > 0 ? 1.04 : 1);
      }
    }

    for (const enemy of enemyShips) {
      enemy.arrival = Math.min(1, enemy.arrival + delta * enemy.approachSpeed);
      const easedArrival = THREE.MathUtils.smootherstep(enemy.arrival, 0, 1);
      enemy.mesh.position.z = THREE.MathUtils.lerp(
        enemy.entryZ,
        enemy.targetZ,
        easedArrival,
      );
      enemy.mesh.position.x =
        THREE.MathUtils.lerp(enemy.entryX, enemy.baseX, easedArrival) +
        Math.sin(elapsed * enemy.strafeSpeed + enemy.phase) *
        enemy.strafeAmplitude;
      enemy.mesh.position.y =
        THREE.MathUtils.lerp(enemy.entryY, enemy.baseY, easedArrival) +
        Math.cos(elapsed * enemy.bobSpeed + enemy.phase) * enemy.bobAmplitude;
      enemy.mesh.rotation.z =
        -Math.sin(elapsed * enemy.strafeSpeed + enemy.phase) * 0.22;

      enemy.fireCooldown -= delta;
      if (
        enemy.arrival > 0.28 &&
        enemy.fireCooldown <= 0
      ) {
        spawnEnemyBullet(enemy);
        enemy.fireCooldown = THREE.MathUtils.randFloat(0.72, 1.14);
      }

      if (enemy.hitFlash > 0) {
        enemy.hitFlash -= delta;
        const scale = enemy.hitFlash > 0 ? 1.08 : 1;
        enemy.mesh.scale.setScalar(scale);
      }
    }

    for (const bullet of bullets) {
      bullet.mesh.position.z -= bullet.speed * delta;
    }

    for (const enemyBullet of enemyBullets) {
      enemyBullet.mesh.position.addScaledVector(enemyBullet.velocity, delta);
    }

    for (const burst of bursts) {
      burst.life -= delta;
      const positions = (burst.points.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] += burst.velocities[i] * delta;
        positions[i + 1] += burst.velocities[i + 1] * delta;
        positions[i + 2] += burst.velocities[i + 2] * delta;
      }
      // Fade out effect
      (burst.points.material as THREE.PointsMaterial).opacity = Math.max(
        0,
        burst.life,
      );
      burst.points.geometry.attributes.position.needsUpdate = true;
    }

    for (let i = bursts.length - 1; i >= 0; i -= 1) {
      if (bursts[i].life <= 0) {
        scene.remove(bursts[i].points);
        bursts[i].points.geometry.dispose();
        (bursts[i].points.material as THREE.PointsMaterial).dispose();
        bursts.splice(i, 1);
      }
    }

    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      // Get the position from the group
      const bulletPosition = bullet.mesh.position;

      if (bulletPosition.z < -200) {
        scene.remove(bullet.mesh);
        disposeObject3D(bullet.mesh);
        bullets.splice(i, 1);
        continue;
      }

      let bulletConsumed = false;

      if (
        finalBoss &&
        finalBoss.arrival > 0.42 &&
        bulletPosition.distanceTo(finalBoss.mesh.position) <
        bullet.radius + finalBoss.radius
      ) {
        scene.remove(bullet.mesh);
        disposeObject3D(bullet.mesh);
        bullets.splice(i, 1);
        handleBossHit(finalBoss, bullet.damage);
        bulletConsumed = true;
      }

      if (bulletConsumed) continue;

      for (let j = enemyShips.length - 1; j >= 0; j -= 1) {
        const enemy = enemyShips[j];
        if (
          bulletPosition.distanceTo(enemy.mesh.position) <
          bullet.radius + enemy.radius
        ) {
          scene.remove(bullet.mesh);
          disposeObject3D(bullet.mesh);
          bullets.splice(i, 1);
          handleEnemyHit(enemy);
          bulletConsumed = true;
          break;
        }
      }

      if (bulletConsumed) continue;

      for (let j = obstacles.length - 1; j >= 0; j -= 1) {
        const obstacle = obstacles[j];
        if (
          bulletPosition.distanceTo(obstacle.mesh.position) <
          bullet.radius + obstacle.radius
        ) {
          scene.remove(bullet.mesh);
          disposeObject3D(bullet.mesh);
          bullets.splice(i, 1);
          handleHit(obstacle);
          break;
        }
      }
    }

    for (let i = obstacles.length - 1; i >= 0; i -= 1) {
      const obstacle = obstacles[i];
      if (obstacle.mesh.position.z > 14) {
        scene.remove(obstacle.mesh);
        disposeObject3D(obstacle.mesh);
        obstacles.splice(i, 1);
        continue;
      }

      if (
        !boostActive &&
        ship.position.distanceTo(obstacle.mesh.position) <
        shipRadius + obstacle.radius
      ) {
        handleObstacleCollision(obstacle);
      }
    }

    for (let i = enemyShips.length - 1; i >= 0; i -= 1) {
      const enemy = enemyShips[i];
      if (enemy.mesh.position.z > 14) {
        scene.remove(enemy.mesh);
        disposeObject3D(enemy.mesh);
        enemyShips.splice(i, 1);
        continue;
      }

      if (
        !boostActive &&
        ship.position.distanceTo(enemy.mesh.position) <
        shipRadius + enemy.radius
      ) {
        const damaged = damagePlayer(42, enemy.mesh.position);
        if (!damaged) {
          spawnBurst(enemy.mesh.position, 0xff6a42);
        }
        scene.remove(enemy.mesh);
        disposeObject3D(enemy.mesh);
        enemyShips.splice(i, 1);
      }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
      const enemyBullet = enemyBullets[i];
      const bulletPosition = enemyBullet.mesh.position;

      if (
        bulletPosition.z > 18 ||
        bulletPosition.z < -220 ||
        Math.abs(bulletPosition.x) > 24 ||
        Math.abs(bulletPosition.y) > 16
      ) {
        scene.remove(enemyBullet.mesh);
        disposeObject3D(enemyBullet.mesh);
        enemyBullets.splice(i, 1);
        continue;
      }

      if (
        !boostActive &&
        ship.position.distanceTo(bulletPosition) <
        shipRadius + enemyBullet.radius
      ) {
        const damaged = damagePlayer(enemyBullet.damage, bulletPosition);
        if (!damaged) {
          spawnBurst(bulletPosition, 0xff6a42);
        }
        scene.remove(enemyBullet.mesh);
        disposeObject3D(enemyBullet.mesh);
        enemyBullets.splice(i, 1);
      }
    }

    // Update ship flashing effect when hit / boost visual indicator
    if (flashEffect > 0) {
      flashEffect -= delta;
      const intensity = Math.abs(Math.sin(flashEffect * 15)) * 0.8;

      // Apply red tint to ship materials when flashing
      ship.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.emissive = new THREE.Color(intensity, intensity * 0.2, intensity * 0.2);
          child.material.transparent = false;
          child.material.opacity = 1.0;
        }
      });
    } else if (boostActive) {
      ship.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.transparent = true;
          child.material.opacity = 0.55;
          child.material.emissive.setRGB(0.0, 0.4, 0.8);
        }
      });
    } else {
      if (flashEffect < 0) {
        flashEffect = 0;
      }
      for (const [material, emissive] of shipMaterialEmissives) {
        material.emissive.copy(emissive);
        material.transparent = false;
        material.opacity = 1.0;
      }
    }

    // Handle invulnerability flashing effect
    if (invulnerable > 0) {
      invulnerable -= delta;
      // Ship already flashing from hit effect
    } else {
      invulnerable = 0;
    }

    // Update score and HUD elements
    hud.score += delta * 10;

    // Pulsing cockpit effect
    const pulse = Math.sin(elapsed * 3) * 0.2 + 0.8;
    cockpitMaterial.emissiveIntensity = 0.7 * pulse;
    cockpitMaterial.opacity = 0.85 + 0.1 * pulse;
    cockpitMaterial.needsUpdate = true;
    (trailMaterial.uniforms.uTime.value as number) = elapsed;

    // Smoother camera following with better offset calculation
    const targetPosition = tempVector.copy(ship.position).add(cameraOffset);
    camera.position.lerp(targetPosition, 0.1); // Slower lerp for smoother motion
    camera.lookAt(ship.position.x, ship.position.y, ship.position.z - 1);

    updateHud(elapsed);
    renderer.render(scene, camera);
  }

  animate();

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }

  function cleanup() {
    window.cancelAnimationFrame(frameId);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    renderer.dispose();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((mat) => mat.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    // Dispose of all geometries and materials we've created
    distantStars.geometry.dispose();
    (distantStars.material as THREE.PointsMaterial).dispose();
    midStars.geometry.dispose();
    (midStars.material as THREE.PointsMaterial).dispose();
    starTexture?.dispose();
    for (const sprite of nebulaSprites) {
      (sprite.material as THREE.SpriteMaterial).dispose();
    }
    for (const texture of nebulaTextures) {
      texture?.dispose();
    }
    nebula.geometry.dispose();
    (nebula.material as THREE.MeshBasicMaterial).dispose();
    planet.geometry.dispose();
    planetGlow.geometry.dispose();
    (planetGlow.material as THREE.ShaderMaterial).dispose();
    planetTexture?.dispose();
    cloudTexture?.dispose();
  }

  return {
    resize,
    cleanup,
    setPaused: (value: boolean) => {
      paused = value;
    },
  };
}
