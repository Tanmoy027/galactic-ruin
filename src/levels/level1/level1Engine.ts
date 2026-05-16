import * as THREE from "three";
import {
  engineTrailFragment,
  engineTrailVertex,
  planetGlowFragment,
  planetGlowVertex,
} from "./shaders";

export type HudState = {
  shield: number;
  lives: number;
  score: number;
  stageComplete: boolean;
  gameOver: boolean;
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
  hp: number;
  maxHp: number;
  hitFlash: number;
  type: "asteroid" | "shard" | "heavy" | "ring";
};

type Bullet = {
  mesh: THREE.Mesh;
  speed: number;
  radius: number;
};

type Burst = {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
};

const HUD_DEFAULT: HudState = {
  shield: 100,
  lives: 3,
  score: 0,
  stageComplete: false,
  gameOver: false,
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
  renderer.setClearColor(0x000000, 1); // Pure black space

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050510, 0.0015); // Subtler fog for depth

  const camera = new THREE.PerspectiveCamera(
    65,
    canvas.clientWidth / canvas.clientHeight,
    0.1,
    1000, // Increased far plane for better depth
  );
  camera.position.set(0, 3, 9);

  const ambient = new THREE.AmbientLight(0x223355, 0.6); // Cooler ambient light
  const point = new THREE.PointLight(0x66aaff, 1.5, 300); // Brighter, bluer point light
  point.position.set(10, 15, 5);

  // Add a directional light for sun-like illumination
  const sunLight = new THREE.DirectionalLight(0xffddaa, 0.8);
  sunLight.position.set(5, 10, 7);

  scene.add(ambient, point, sunLight);

  // Realistic starfield with multiple layers
  const starGroup = new THREE.Group();

  // Distant background stars
  const distantStarsGeometry = new THREE.BufferGeometry();
  const distantStarCount = 2000;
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
    color: 0x88aaff,
    size: 0.5,
    sizeAttenuation: true,
    transparent: true,
  });

  const distantStars = new THREE.Points(distantStarsGeometry, distantStarMaterial);
  starGroup.add(distantStars);

  // Mid-range stars with color variation
  const midStarsGeometry = new THREE.BufferGeometry();
  const midStarCount = 800;
  const midStarPositions = new Float32Array(midStarCount * 3);
  const midStarColors = new Float32Array(midStarCount * 3);

  for (let i = 0; i < midStarCount; i += 1) {
    const i3 = i * 3;
    midStarPositions[i3] = THREE.MathUtils.randFloatSpread(200);
    midStarPositions[i3 + 1] = THREE.MathUtils.randFloatSpread(100);
    midStarPositions[i3 + 2] = THREE.MathUtils.randFloat(-300, -50);

    // Realistic star color temperatures
    const temp = Math.random();
    if (temp < 0.6) {
      // Cool white stars
      midStarColors[i3] = 0.9;
      midStarColors[i3 + 1] = 0.9;
      midStarColors[i3 + 2] = 1.0;
    } else if (temp < 0.8) {
      // Warm white stars
      midStarColors[i3] = 1.0;
      midStarColors[i3 + 1] = 0.95;
      midStarColors[i3 + 2] = 0.9;
    } else {
      // Slightly colored stars
      midStarColors[i3] = 1.0;
      midStarColors[i3 + 1] = 0.9;
      midStarColors[i3 + 2] = 0.8;
    }
  }

  midStarsGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(midStarPositions, 3),
  );
  midStarsGeometry.setAttribute(
    "color",
    new THREE.BufferAttribute(midStarColors, 3),
  );

  const midStarMaterial = new THREE.PointsMaterial({
    size: 0.8,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
  });

  const midStars = new THREE.Points(midStarsGeometry, midStarMaterial);
  starGroup.add(midStars);

  // Foreground stars for parallax effect
  const fgStarsGeometry = new THREE.BufferGeometry();
  const fgStarCount = 400;
  const fgStarPositions = new Float32Array(fgStarCount * 3);

  for (let i = 0; i < fgStarCount; i += 1) {
    const i3 = i * 3;
    fgStarPositions[i3] = THREE.MathUtils.randFloatSpread(100);
    fgStarPositions[i3 + 1] = THREE.MathUtils.randFloatSpread(50);
    fgStarPositions[i3 + 2] = THREE.MathUtils.randFloat(-150, 0);
  }

  fgStarsGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(fgStarPositions, 3),
  );

  const fgStarMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1.2,
    sizeAttenuation: true,
    transparent: true,
  });

  const fgStars = new THREE.Points(fgStarsGeometry, fgStarMaterial);
  starGroup.add(fgStars);

  scene.add(starGroup);

  // Add a realistic background nebula with subtle color variation
  const nebulaGeometry = new THREE.SphereGeometry(400, 64, 64);
  const nebulaMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.02, 0.01, 0.05),
    transparent: true,
    opacity: 0.08,
    side: THREE.BackSide,
  });
  const nebula = new THREE.Mesh(nebulaGeometry, nebulaMaterial);
  scene.add(nebula);

  const ship = new THREE.Group();
  ship.position.set(0, 0, 0);

  // Enhanced ship materials with better metallic finish
  const shipBodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xa0c8ff,
    metalness: 0.7,
    roughness: 0.2,
    envMapIntensity: 0.5,
  });

  const shipAccentMaterial = new THREE.MeshStandardMaterial({
    color: 0x4ac9ff,
    metalness: 0.8,
    roughness: 0.15,
    emissive: 0x1c4a6b,
    emissiveIntensity: 0.5,
  });

  // Detailed fuselage with multiple segments
  const fuselageMain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.5, 1.8, 16, 1, false),
    shipBodyMaterial,
  );
  fuselageMain.rotation.x = Math.PI / 2;
  ship.add(fuselageMain);

  // Cockpit section
  const fuselageFront = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 0.5, 16, 1, false),
    shipBodyMaterial,
  );
  fuselageFront.rotation.x = Math.PI / 2;
  fuselageFront.position.z = -1.15;
  ship.add(fuselageFront);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.35, 1.2, 16),
    shipAccentMaterial,
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.z = -1.6;
  ship.add(nose);

  // Enhanced cockpit with better transparency
  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0x7be7ff,
      emissive: 0x3ab5ff,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.85,
      roughness: 0.1,
      metalness: 0.9,
    }),
  );
  cockpit.position.set(0, 0.25, -0.2);
  ship.add(cockpit);

  // Improved wings with swept-back design
  const wingGeometry = new THREE.BoxGeometry(1.8, 0.05, 0.7);
  const leftWing = new THREE.Mesh(wingGeometry, shipBodyMaterial);
  leftWing.position.set(-1.0, -0.1, 0.0);
  leftWing.rotation.z = 0.15;
  leftWing.rotation.y = -0.1;
  ship.add(leftWing);
  const rightWing = leftWing.clone();
  rightWing.position.x = 1.0;
  rightWing.rotation.z = -0.15;
  rightWing.rotation.y = 0.1;
  ship.add(rightWing);

  // Enhanced engine pods with additional details
  const enginePodGeometry = new THREE.CylinderGeometry(0.18, 0.22, 0.8, 12);
  const leftPod = new THREE.Mesh(enginePodGeometry, shipAccentMaterial);
  leftPod.rotation.x = Math.PI / 2;
  leftPod.position.set(-0.55, -0.25, 0.9);
  ship.add(leftPod);
  const rightPod = leftPod.clone();
  rightPod.position.x = 0.55;
  ship.add(rightPod);

  // Engine exhaust grills
  const grillGeometry = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8);
  const leftGrill = new THREE.Mesh(grillGeometry, new THREE.MeshStandardMaterial({
    color: 0x112233,
    metalness: 0.9,
    roughness: 0.3,
  }));
  leftGrill.rotation.x = Math.PI / 2;
  leftGrill.position.set(-0.55, -0.25, 1.3);
  ship.add(leftGrill);
  const rightGrill = leftGrill.clone();
  rightGrill.position.x = 0.55;
  ship.add(rightGrill);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -1.7);
  ship.add(muzzle);

  scene.add(ship);

  const trailMaterial = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: engineTrailVertex,
    fragmentShader: engineTrailFragment,
  });
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.6), trailMaterial);
  trail.position.set(0, -0.1, 1.1);
  trail.rotation.x = Math.PI / 2;
  ship.add(trail);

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
    color: new THREE.Color(0.2, 0.3, 0.8),
    roughness: 0.8,
    metalness: 0.1,
    flatShading: false,
  });

  const planet = new THREE.Mesh(planetGeometry, planetMaterial);
  planet.position.set(0, -8, -220);
  scene.add(planet);

  // Add cloud layer
  const cloudGeometry = new THREE.SphereGeometry(10.2, 128, 128);
  const cloudMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.9, 0.9, 1.0),
    transparent: true,
    opacity: 0.3,
    roughness: 0.9,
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
  const obstacles: Obstacle[] = [];
  const bursts: Burst[] = [];

  const keys = new Set<string>();
  const hud: HudState = { ...HUD_DEFAULT };
  let lastHudPush = 0;
  let stageComplete = false;
  let gameOver = false;
  let spawnTimer = 0.5;
  let lastShot = 0;
  let invulnerable = 0;
  let paused = false;
  let flashEffect = 0; // For ship hit flash effect

  const shipRadius = 1.1;
  const tempVector = new THREE.Vector3();
  const muzzleWorld = new THREE.Vector3();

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

  function spawnObstacle() {
    const roll = Math.random();
    const adjustedScore = hud.score / 100; // Scale score for progression

    // Weighted spawning based on score for progressive difficulty
    const shardChance = Math.min(0.4, 0.25 + adjustedScore * 0.002);
    const ringChance = Math.min(0.2, 0.15 + adjustedScore * 0.001);
    const heavyChance = Math.min(0.2, adjustedScore * 0.003);

    const type: Obstacle["type"] = roll < shardChance
      ? "shard"
      : roll < shardChance + ringChance
        ? "ring"
        : roll < shardChance + ringChance + heavyChance
          ? "heavy"
          : "asteroid";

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
    }

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(
      THREE.MathUtils.randFloatSpread(18),
      THREE.MathUtils.randFloatSpread(10),
      -200, // Start further back
    );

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
    const speed = baseSpeed * (1 + adjustedScore * 0.05);

    const hp = type === "shard" ? 1 : type === "heavy" ? Math.min(6, 3 + Math.floor(adjustedScore / 20)) : 2;
    const radius =
      type === "heavy" ? 2.5 : type === "ring" ? 1.2 : type === "shard" ? 0.7 : 1.1;

    const obstacle: Obstacle = {
      mesh,
      radius,
      speed,
      hp,
      maxHp: hp,
      hitFlash: 0,
      type,
    };
    obstacles.push(obstacle);
    scene.add(mesh);
  }

  function spawnBullet() {
    // Create a more detailed bullet with glow effect
    const bulletGroup = new THREE.Group();

    // Core bullet
    const coreGeometry = new THREE.SphereGeometry(0.1, 8, 8);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0x6cf6ff,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    bulletGroup.add(core);

    // Glow effect
    const glowGeometry = new THREE.SphereGeometry(0.15, 8, 8);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0x6cf6ff,
      transparent: true,
      opacity: 0.4,
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    bulletGroup.add(glow);

    muzzle.getWorldPosition(muzzleWorld);
    bulletGroup.position.copy(muzzleWorld);
    scene.add(bulletGroup);
    bullets.push({ mesh: bulletGroup, speed: 32, radius: 0.15 });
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
      const burstColor =
        obstacle.type === "heavy"
          ? 0xb44bff
          : obstacle.type === "ring"
            ? 0xf2a74b
            : 0xff8c42;
      spawnBurst(obstacle.mesh.position, burstColor);
      scene.remove(obstacle.mesh);
      obstacle.mesh.geometry.dispose();
      if (Array.isArray(obstacle.mesh.material)) {
        obstacle.mesh.material.forEach((mat) => mat.dispose());
      } else {
        obstacle.mesh.material.dispose();
      }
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
    }
  }

  function handlePlayerHit(obstacle: Obstacle) {
    if (invulnerable > 0 || stageComplete || gameOver) return;
    invulnerable = 0.8;
    flashEffect = 0.6; // Trigger flash effect
    hud.shield -= 20;

    // Screen shake effect
    const shakeIntensity = 0.1;
    const originalPosition = camera.position.clone();
    camera.position.x += (Math.random() - 0.5) * shakeIntensity;
    camera.position.y += (Math.random() - 0.5) * shakeIntensity;

    // Reset position after a frame
    setTimeout(() => {
      camera.position.copy(originalPosition);
    }, 50);

    if (hud.shield <= 0) {
      hud.lives -= 1;
      hud.shield = 100;
      if (hud.lives < 0) {
        gameOver = true;
        hud.gameOver = true;
      }
    }
    spawnBurst(obstacle.mesh.position, 0xff4d4d);
    scene.remove(obstacle.mesh);
    obstacles.splice(obstacles.indexOf(obstacle), 1);
  }

  function updateHud(time: number) {
    if (time - lastHudPush < 0.1) return;
    lastHudPush = time;
    onHudUpdate({ ...hud, stageComplete, gameOver });
  }

  function onKeyDown(event: KeyboardEvent) {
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

  const cameraOffset = new THREE.Vector3(0, 2.8, 8.5);

  function animate() {
    const delta = clock.getDelta();
    const elapsed = clock.elapsedTime;
    starTwinkleTime += delta;

    frameId = window.requestAnimationFrame(animate);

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
          const baseBrightness = midStarColors[i3]; // Original R value
          brightStarAttr.array[i3] = baseBrightness + Math.random() * 0.3;
          brightStarAttr.array[i3 + 1] = baseBrightness + Math.random() * 0.3;
          brightStarAttr.array[i3 + 2] = baseBrightness + Math.random() * 0.3;
        }
      }
      brightStarAttr.needsUpdate = true;
      starTwinkleTime = 0;
    }

    const moveSpeed = 8;
    let isMoving = false;

    if (keys.has("KeyA") || keys.has("ArrowLeft")) {
      ship.position.x -= moveSpeed * delta;
      isMoving = true;
    }
    if (keys.has("KeyD") || keys.has("ArrowRight")) {
      ship.position.x += moveSpeed * delta;
      isMoving = true;
    }
    if (keys.has("KeyW") || keys.has("ArrowUp")) {
      ship.position.y += moveSpeed * delta;
      isMoving = true;
    }
    if (keys.has("KeyS") || keys.has("ArrowDown")) {
      ship.position.y -= moveSpeed * delta;
      isMoving = true;
    }

    ship.position.x = THREE.MathUtils.clamp(ship.position.x, -7.5, 7.5);
    ship.position.y = THREE.MathUtils.clamp(ship.position.y, -4, 4);

    // Enhance engine glow when moving
    if (isMoving) {
      const thrustIntensity = Math.sin(elapsed * 20) * 0.2 + 0.8;
      leftPod.material.emissiveIntensity = thrustIntensity;
      rightPod.material.emissiveIntensity = thrustIntensity;
    } else {
      leftPod.material.emissiveIntensity = 0.5;
      rightPod.material.emissiveIntensity = 0.5;
    }

    if ((keys.has("Space") || keys.has("KeyF")) && elapsed - lastShot > 0.2) {
      spawnBullet();
      lastShot = elapsed;
    }

    planet.position.z += delta * 3.5;
    planetGlow.position.copy(planet.position);
    if (planet.position.z > -12) {
      stageComplete = true;
      hud.stageComplete = true;
    }

    const starAttr = fgStars.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < fgStarCount; i += 1) {
      const i3 = i * 3;
      starAttr.array[i3 + 2] += delta * 12;
      if (starAttr.array[i3 + 2] > 10) {
        starAttr.array[i3 + 2] = -200;
        starAttr.array[i3] = THREE.MathUtils.randFloatSpread(90);
        starAttr.array[i3 + 1] = THREE.MathUtils.randFloatSpread(50);
      }
    }
    starAttr.needsUpdate = true;

    spawnTimer -= delta;
    const spawnInterval = Math.max(0.3, 1.1 - hud.score / 320);
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = spawnInterval;
    }

    for (const obstacle of obstacles) {
      obstacle.mesh.position.z += obstacle.speed * delta;
      obstacle.mesh.rotation.x += delta * 0.6;
      obstacle.mesh.rotation.y += delta * 0.8;

      if (obstacle.hitFlash > 0) {
        obstacle.hitFlash -= delta;
        if (obstacle.hitFlash <= 0) {
          if (obstacle.mesh.material instanceof THREE.MeshStandardMaterial) {
            const baseColor =
              obstacle.type === "shard"
                ? 0x3fd0ff
                : obstacle.type === "heavy"
                  ? 0xb44bff
                  : obstacle.type === "ring"
                    ? 0xf2a74b
                    : 0x6c6c6c;
            obstacle.mesh.material.color.set(baseColor);
          }
        }
      }
    }

    for (const bullet of bullets) {
      bullet.mesh.position.z -= bullet.speed * delta;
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
        // Dispose of all children in the group
        bullet.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            if (Array.isArray(child.material)) {
              child.material.forEach((mat) => mat.dispose());
            } else {
              child.material.dispose();
            }
          }
        });
        bullets.splice(i, 1);
        continue;
      }

      for (let j = obstacles.length - 1; j >= 0; j -= 1) {
        const obstacle = obstacles[j];
        if (
          bulletPosition.distanceTo(obstacle.mesh.position) <
          bullet.radius + obstacle.radius
        ) {
          scene.remove(bullet.mesh);
          // Dispose of all children in the group
          bullet.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.geometry.dispose();
              if (Array.isArray(child.material)) {
                child.material.forEach((mat) => mat.dispose());
              } else {
                child.material.dispose();
              }
            }
          });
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
        obstacles.splice(i, 1);
        continue;
      }

      if (
        ship.position.distanceTo(obstacle.mesh.position) <
        shipRadius + obstacle.radius
      ) {
        handlePlayerHit(obstacle);
      }
    }

    // Update ship flashing effect when hit
    if (flashEffect > 0) {
      flashEffect -= delta;
      const intensity = Math.abs(Math.sin(flashEffect * 15)) * 0.8;

      // Apply red tint to ship materials when flashing
      ship.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.emissive = new THREE.Color(intensity, intensity * 0.2, intensity * 0.2);
        }
      });
    } else if (flashEffect < 0) {
      // Reset ship materials to normal
      flashEffect = 0;
      ship.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (child === fuselageMain || child === fuselageFront) {
            (child.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x1c4a6b);
          } else if (child === nose || child === leftPod || child === rightPod || child === leftGrill || child === rightGrill) {
            (child.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x1c4a6b);
          } else if (child === cockpit) {
            (child.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x3ab5ff);
          } else if (child === leftWing || child === rightWing) {
            (child.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x1c4a6b);
          }
        }
      });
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
    const cockpitMaterial = cockpit.material as THREE.MeshStandardMaterial;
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
    brightStars.geometry.dispose();
    (brightStars.material as THREE.PointsMaterial).dispose();
    nebula.geometry.dispose();
    (nebula.material as THREE.MeshBasicMaterial).dispose();
    planet.geometry.dispose();
    planetGlow.geometry.dispose();
    (planetGlow.material as THREE.ShaderMaterial).dispose();
  }

  return {
    resize,
    cleanup,
    setPaused: (value: boolean) => {
      paused = value;
    },
  };
}
