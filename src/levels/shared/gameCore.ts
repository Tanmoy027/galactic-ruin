import * as THREE from "three";
import { createPlayerShip, ENGINE_OFFSETS } from "@/lib/webgl/spaceShip";
import {
  createEnemyAssets,
  createPickupAssets,
  createRockAssets,
} from "./models";
import {
  createEnvironment,
  createPlanet,
  createSky,
  createStarStream,
  disposeScene,
  GlowSystem,
  type Palette,
} from "./visuals";

export type HudState = {
  shield: number;
  lives: number;
  score: number;
  weaponLevel: number;
  boosters: number;
  boostTime: number;
  /** Seconds of play, excluding pauses. */
  time: number;
  /** 0-1 progress towards the level's final encounter. */
  progress: number;
  bossActive: boolean;
  bossHealth: number;
  bossMaxHealth: number;
  heat: number;
  overheated: boolean;
  dashCooldown: number;
  blackHoleActive: boolean;
  blackHoleRemaining: number;
  /** 0-1, how close the ship is to being swallowed. */
  suckProgress: number;
  message: string;
  stageComplete: boolean;
  gameOver: boolean;
};

export const INITIAL_HUD: HudState = {
  shield: 100,
  lives: 3,
  score: 0,
  weaponLevel: 1,
  boosters: 0,
  boostTime: 0,
  time: 0,
  progress: 0,
  bossActive: false,
  bossHealth: 0,
  bossMaxHealth: 1,
  heat: 0,
  overheated: false,
  dashCooldown: 0,
  blackHoleActive: false,
  blackHoleRemaining: 0,
  suckProgress: 0,
  message: "",
  stageComplete: false,
  gameOver: false,
};

export type GameHandle = {
  resize: () => void;
  cleanup: () => void;
  setPaused: (paused: boolean) => void;
  /** Analog steering from a touch stick, each axis from -1 to 1. */
  steer: (x: number, y: number) => void;
  setFiring: (firing: boolean) => void;
  boost: () => void;
  dash: () => void;
};

export type ObstacleType = "asteroid" | "shard" | "heavy" | "ring";

type Obstacle = {
  mesh: THREE.Mesh;
  material: THREE.Material;
  scale: number;
  age: number;
  radius: number;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  hp: number;
  hitFlash: number;
  type: ObstacleType;
};

type Enemy = {
  mesh: THREE.Group;
  hull: THREE.Mesh;
  hp: number;
  hitFlash: number;
  fireCooldown: number;
  entry: THREE.Vector3;
  station: THREE.Vector3;
  arrival: number;
  arrivalRate: number;
  phase: number;
  strafe: number;
  strafeSpeed: number;
  bob: number;
  bobSpeed: number;
};

type PlayerBullet = { position: THREE.Vector3; damage: number };

type EnemyBullet = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  radius: number;
  damage: number;
  color: THREE.Color;
};

type PickupType = "power-core" | "booster";

type Pickup = {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  phase: number;
  type: PickupType;
};

export type LevelHooks = {
  /** Called once per simulation step, before collisions. */
  update: (dt: number) => void;
  /** Return true if the bullet struck something level-specific. */
  onBullet?: (position: THREE.Vector3, damage: number) => boolean;
  /** Called once per rendered frame, to add glows or animate shaders. */
  render?: (time: number) => void;
};

export type LevelDefinition = {
  palette: Palette;
  rockColors: [dark: number, light: number];
  startingBoosters: () => number;
  /** Persist the booster count for the next stage. */
  onBoostersChanged?: (boosters: number) => void;
  weaponHeat: boolean;
  dash: boolean;
  planetPath: { from: [number, number, number]; to: [number, number, number]; radius: number };
  setup: (game: GameContext) => LevelHooks;
};

export const PLAYFIELD_X = 12.5;
export const PLAYFIELD_Y = 6.8;
export const MAX_BOOSTERS = 8;
export const BOOST_SCROLL = 3;
const MAX_WEAPON_LEVEL = 3;
const SHIP_RADIUS = 1.1;
const ENEMY_RADIUS = 2.1;
const BOOST_DURATION = 3;
const MOVE_SPEED = 13;
const PLAYER_BULLET_SPEED = 70;
const MAX_PLAYER_BULLETS = 96;
const MAX_ENEMY_BULLETS = 160;
const DESPAWN_Z = 15;
const FOV = 66;
/** Portrait screens widen the vertical view until this much fits across. */
const MIN_HORIZONTAL_FOV = 50;
const MAX_STEP = 1 / 60;

const HEAT_PER_SHOT = 7;
const HEAT_COOL_RATE = 38;
const OVERHEAT_LOCK = 1.2;
const DASH_DURATION = 0.18;
const DASH_SPEED = 34;
const DASH_COOLDOWN = 1.4;

const rand = THREE.MathUtils.randFloat;
const spread = THREE.MathUtils.randFloatSpread;

export type GameContext = ReturnType<typeof createContext>;

function createContext(
  canvas: HTMLCanvasElement,
  level: LevelDefinition,
) {
  const deviceRatio = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: deviceRatio < 2,
    powerPreference: "high-performance",
    stencil: false,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const { palette } = level;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1600);

  const environment = createEnvironment(renderer, palette);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.9;

  // The light count must never change during play. Three.js bakes it into every
  // lit shader, so adding or removing one light recompiles all of them.
  const sun = new THREE.DirectionalLight(palette.sun, 2.6);
  sun.position.set(-6, 9, 8);
  const rim = new THREE.DirectionalLight(palette.rim, 1.6);
  rim.position.set(8, 3, -10);
  const hemisphere = new THREE.HemisphereLight(palette.fill, 0x100c18, 1.1);
  const blast = new THREE.PointLight(0xffa060, 0, 60, 1.6);
  scene.add(sun, rim, hemisphere, blast);

  const sky = createSky(renderer, palette);
  const stars = createStarStream(palette.starTint);
  const planet = createPlanet(renderer, palette);
  const planetFrom = new THREE.Vector3(...level.planetPath.from);
  const planetTo = new THREE.Vector3(...level.planetPath.to);
  planet.group.scale.setScalar(level.planetPath.radius);
  planet.group.position.copy(planetFrom);
  scene.add(sky.mesh, stars.lines, planet.group);

  const rig = createPlayerShip();
  const { ship } = rig;
  scene.add(ship);

  const glow = new GlowSystem();
  scene.add(glow.points);

  const enemyAssets = createEnemyAssets();
  const rockAssets = createRockAssets(...level.rockColors);
  const pickupAssets = createPickupAssets();

  const boltGeometry = new THREE.OctahedronGeometry(1, 0);
  const boltMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  const bolts = new THREE.InstancedMesh(boltGeometry, boltMaterial, MAX_PLAYER_BULLETS);
  const orbs = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    boltMaterial,
    MAX_ENEMY_BULLETS,
  );
  for (const mesh of [bolts, orbs]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
  }

  const shockwaves = Array.from({ length: 8 }, () => {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 48),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, life: 0, size: 1 };
  });

  const reticleMaterial = new THREE.MeshBasicMaterial({
    color: 0x8fe8ff,
    transparent: true,
    opacity: 0.55,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const reticle = new THREE.Group();
  for (const [z, size] of [
    [-16, 0.8],
    [-34, 1.1],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(size * 0.93, size, 4, 1),
      reticleMaterial,
    );
    ring.position.z = z;
    reticle.add(ring);
  }
  reticle.renderOrder = 9;
  scene.add(reticle);

  const hud: HudState = {
    ...INITIAL_HUD,
    boosters: Math.min(MAX_BOOSTERS, level.startingBoosters()),
  };

  const state = {
    time: 0,
    boostTime: 0,
    invulnerable: 2,
    hitFlash: 0,
    shake: 0,
    lastShot: 0,
    overheatLock: 0,
    dashTime: 0,
    dashX: 1,
    dashY: 0,
    /** Multiplies movement speed. The black hole lowers it. */
    drag: 1,
    travel: 0,
    messageTime: 0,
    blastIntensity: 0,
    /** Set once the final encounter is won, while the ending plays out. */
    victory: false,
  };

  const input = { x: 0, y: 0, fire: false, boost: false, dash: false };
  const velocity = new THREE.Vector2();
  const obstacles: Obstacle[] = [];
  const enemies: Enemy[] = [];
  const bullets: PlayerBullet[] = [];
  const enemyBullets: EnemyBullet[] = [];
  const pickups: Pickup[] = [];
  const scratch = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  let hooks: LevelHooks;

  const boosting = () => state.boostTime > 0;
  const scroll = () => (boosting() ? BOOST_SCROLL : 1);

  function announce(message: string, seconds = 2.6) {
    hud.message = message;
    state.messageTime = seconds;
  }

  function shockwave(position: THREE.Vector3, hex: number, size: number) {
    const wave = shockwaves.find((w) => w.life <= 0) ?? shockwaves[0];
    wave.mesh.position.copy(position);
    wave.mesh.material.color.set(hex);
    wave.mesh.visible = true;
    wave.life = 1;
    wave.size = size;
  }

  function explode(position: THREE.Vector3, hex: number, power = 1) {
    glow.explode(position, hex, power);
    if (power >= 0.9) {
      shockwave(position, hex, 4.5 * power);
      blast.position.copy(position);
      blast.color.set(hex);
      state.blastIntensity = 160 * power;
    }
  }

  // --- Spawning -------------------------------------------------------------

  function spawnObstacle(
    options: {
      type?: ObstacleType;
      x?: number;
      y?: number;
      z?: number;
      speed?: number;
      velocityX?: number;
      velocityY?: number;
      scale?: number;
    } = {},
  ) {
    const { z = -200, speed: speedFactor = 1, scale: scaleFactor = 1 } = options;
    const difficulty = Math.min(1, state.time / 90);
    const roll = Math.random();
    const type: ObstacleType =
      options.type ??
      (roll < 0.06 + difficulty * 0.1
        ? "shard"
        : roll < 0.08 + difficulty * 0.18
          ? "ring"
          : roll < 0.08 + difficulty * 0.26
            ? "heavy"
            : "asteroid");

    let geometry: THREE.BufferGeometry;
    let material: THREE.Material;
    let scale: number;
    let speed: number;
    let hp: number;
    let hitScale = 0.95;
    switch (type) {
      case "shard":
        geometry = rockAssets.crystal;
        material = rockAssets.crystalMaterial;
        scale = rand(0.8, 1.2);
        speed = rand(17, 24);
        hp = 1;
        hitScale = 0.8;
        break;
      case "ring":
        geometry = rockAssets.ring;
        material = rockAssets.ringMaterial;
        scale = rand(1.2, 1.7);
        speed = rand(13, 18);
        hp = 2;
        hitScale = 1.1;
        break;
      case "heavy":
        geometry = rockAssets.heavy;
        material = rockAssets.heavyMaterial;
        scale = rand(2, 2.6);
        speed = rand(8, 11);
        hp = 5;
        break;
      default:
        geometry =
          rockAssets.rocks[Math.floor(Math.random() * rockAssets.rocks.length)];
        material = rockAssets.rockMaterial;
        scale = rand(0.85, 1.7);
        speed = rand(11, 17);
        hp = scale > 1.35 ? 3 : 2;
    }
    scale *= scaleFactor;
    speed *= speedFactor * (1 + difficulty * 0.45);

    const x = options.x ?? spread(PLAYFIELD_X * 2.6);
    const y = options.y ?? spread(PLAYFIELD_Y * 2.6);
    // Without an explicit heading, drift towards a random point the player can
    // reach, so rocks starting off-screen still matter.
    const travelTime = Math.max(1, -z / speed);
    const velocityX =
      options.velocityX ?? (spread(PLAYFIELD_X * 1.9) - x) / travelTime;
    const velocityY =
      options.velocityY ?? (spread(PLAYFIELD_Y * 1.9) - y) / travelTime;

    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(spread(6), spread(6), spread(6));
    mesh.scale.setScalar(0.001);
    scene.add(mesh);
    obstacles.push({
      mesh,
      material,
      scale,
      age: 0,
      radius: scale * hitScale,
      velocity: new THREE.Vector3(velocityX, velocityY, speed),
      spin: new THREE.Vector3(spread(1.6), spread(1.6), spread(0.8)),
      hp,
      hitFlash: 0,
      type,
    });
  }

  /** A rock that sweeps in from one of the four screen edges. */
  function spawnCrossingObstacle() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const horizontal = Math.random() < 0.5;
    spawnObstacle({
      type: Math.random() < 0.14 ? "shard" : "asteroid",
      z: rand(-95, -55),
      x: horizontal ? side * (PLAYFIELD_X + 14) : spread(PLAYFIELD_X * 2),
      y: horizontal ? spread(PLAYFIELD_Y * 2) : side * (PLAYFIELD_Y + 12),
      speed: 0.85,
      scale: 0.8,
    });
  }

  function spawnEnemy() {
    const mesh = new THREE.Group();
    const hull = new THREE.Mesh(enemyAssets.hull, enemyAssets.hullMaterial);
    mesh.add(hull, new THREE.Mesh(enemyAssets.lights, enemyAssets.lightMaterial));
    const station = new THREE.Vector3(
      spread((PLAYFIELD_X - 3) * 2),
      spread((PLAYFIELD_Y - 1.6) * 2),
      rand(-40, -26),
    );
    const side = station.x < 0 ? -1 : 1;
    const entry =
      Math.random() < 0.5
        ? new THREE.Vector3(side * 34, spread(12), rand(-70, -50))
        : new THREE.Vector3(spread(30), (Math.random() < 0.5 ? -1 : 1) * 24, rand(-90, -60));
    mesh.position.copy(entry);
    mesh.scale.set(1.15, 1.5, 1.15);
    scene.add(mesh);
    enemies.push({
      mesh,
      hull,
      hp: 3,
      hitFlash: 0,
      fireCooldown: rand(0.4, 1.6),
      entry,
      station,
      arrival: 0,
      arrivalRate: rand(0.5, 0.75),
      phase: Math.random() * Math.PI * 2,
      strafe: rand(1.4, 3),
      strafeSpeed: rand(0.8, 1.3),
      bob: rand(0.3, 0.8),
      bobSpeed: rand(1.1, 1.9),
    });
  }

  function spawnPickup(
    type: PickupType,
    options: { position?: THREE.Vector3; z?: number; speed?: number } = {},
  ) {
    const mesh = new THREE.Mesh(
      type === "booster" ? pickupAssets.booster : pickupAssets.core,
      pickupAssets.material,
    );
    const { position, z = -120, speed = 13 } = options;
    if (position) mesh.position.copy(position);
    else {
      mesh.position.set(
        spread((PLAYFIELD_X - 2) * 2),
        spread((PLAYFIELD_Y - 1.2) * 2),
        z,
      );
    }
    // Drops can come from enemies near the edge. Keep them reachable.
    mesh.position.x = THREE.MathUtils.clamp(mesh.position.x, -PLAYFIELD_X, PLAYFIELD_X);
    mesh.position.y = THREE.MathUtils.clamp(mesh.position.y, -PLAYFIELD_Y, PLAYFIELD_Y);
    scene.add(mesh);
    pickups.push({
      mesh,
      velocity: new THREE.Vector3(0, 0, speed),
      phase: Math.random() * 6,
      type,
    });
  }

  function spawnEnemyBullet(options: {
    from: THREE.Vector3;
    /** Defaults to aiming at the player. */
    direction?: THREE.Vector3;
    speed?: number;
    radius?: number;
    damage?: number;
    color?: number;
  }) {
    if (enemyBullets.length >= MAX_ENEMY_BULLETS) return;
    const { from, direction, speed = 24, radius = 0.24, damage = 12 } = options;
    // Each bullet owns its velocity vector. Sharing one makes every bullet in
    // flight change direction whenever a new shot is fired.
    const heading = direction
      ? direction.clone()
      : new THREE.Vector3().subVectors(ship.position, from);
    enemyBullets.push({
      position: from.clone(),
      velocity: heading.normalize().multiplyScalar(speed),
      radius,
      damage,
      color: new THREE.Color().setHex(
        options.color ?? 0xff6a35,
        THREE.LinearSRGBColorSpace,
      ),
    });
  }

  function fire() {
    const shots =
      hud.weaponLevel === 1
        ? [[0, 1]]
        : hud.weaponLevel === 2
          ? [[-0.6, 1], [0.6, 1]]
          : [[-1, 1], [0, 1.4], [1, 1]];
    for (const [offset, damage] of shots) {
      if (bullets.length >= MAX_PLAYER_BULLETS) return;
      const position = new THREE.Vector3(offset, 0, -2.4).add(ship.position);
      bullets.push({ position, damage });
      glow.spark(position.x, position.y, position.z, 0, 0, -6, 0x66d9ff, 1.5, 0.07);
    }
  }

  // --- Removal --------------------------------------------------------------
  // Geometry and materials are shared, so removal never touches the GPU.

  function removeAt(list: { mesh: THREE.Object3D }[], index: number) {
    scene.remove(list[index].mesh);
    list.splice(index, 1);
  }

  function clearHostiles() {
    while (enemies.length) {
      explode(enemies[enemies.length - 1].mesh.position, 0xff7a3c, 0.7);
      removeAt(enemies, enemies.length - 1);
    }
    enemyBullets.length = 0;
  }

  // --- Damage ---------------------------------------------------------------

  function loseLife() {
    hud.lives = Math.max(0, hud.lives - 1);
    explode(ship.position, 0xff7a4a, hud.lives === 0 ? 2.2 : 1.4);
    state.shake = 1;
    if (hud.lives === 0) {
      hud.shield = 0;
      hud.gameOver = true;
      hud.message = "";
      ship.visible = false;
      reticle.visible = false;
      return;
    }
    hud.shield = 100;
    state.invulnerable = 2.2;
    announce("Hull breached - reserve ship deployed", 2);
  }

  const vulnerable = () =>
    state.invulnerable <= 0 &&
    !boosting() &&
    !state.victory &&
    !hud.gameOver &&
    !hud.stageComplete;

  function damagePlayer(amount: number) {
    if (!vulnerable()) return;
    hud.shield = Math.max(0, hud.shield - amount);
    state.invulnerable = 0.8;
    state.hitFlash = 0.5;
    state.shake = Math.max(state.shake, amount >= 30 ? 0.8 : 0.5);
    if (hud.shield <= 0) loseLife();
  }

  function hitObstacle(index: number, damage: number) {
    const obstacle = obstacles[index];
    obstacle.hp -= damage;
    obstacle.hitFlash = 0.09;
    if (obstacle.hp > 0) return;
    const { type, scale } = obstacle;
    const position = obstacle.mesh.position.clone();
    explode(
      position,
      type === "heavy" ? 0xb060ff : type === "ring" ? 0xffa040 : type === "shard" ? 0x55c8ff : 0xff9a5c,
      Math.min(1.5, 0.6 * scale),
    );
    hud.score +=
      type === "heavy" ? 160 : type === "ring" ? 110 : type === "shard" ? 80 : 60;
    removeAt(obstacles, index);
    if (
      type === "heavy" ||
      type === "ring" ||
      (hud.weaponLevel < MAX_WEAPON_LEVEL && Math.random() < 0.12)
    ) {
      spawnPickup("power-core", { position });
    }
  }

  function hitEnemy(index: number, damage: number) {
    const enemy = enemies[index];
    enemy.hp -= damage;
    enemy.hitFlash = 0.09;
    if (enemy.hp > 0) return;
    const position = enemy.mesh.position.clone();
    explode(position, 0xff7a3c, 1.1);
    hud.score += 140;
    removeAt(enemies, index);
    if (Math.random() < 0.1 && hud.boosters < MAX_BOOSTERS) {
      spawnPickup("booster", { position });
    } else if (Math.random() < (hud.weaponLevel < MAX_WEAPON_LEVEL ? 0.5 : 0.25)) {
      spawnPickup("power-core", { position });
    }
  }

  function collect(index: number) {
    const { type, mesh } = pickups[index];
    glow.explode(mesh.position, type === "booster" ? 0xffa04a : 0x6cf6ff, 0.45);
    removeAt(pickups, index);
    if (type === "booster") {
      hud.boosters = Math.min(MAX_BOOSTERS, hud.boosters + 1);
      level.onBoostersChanged?.(hud.boosters);
      hud.score += 50;
      announce("Booster acquired", 1.6);
    } else if (hud.weaponLevel < MAX_WEAPON_LEVEL) {
      hud.weaponLevel += 1;
      hud.score += 140;
      announce("Weapon upgraded", 1.6);
    } else {
      hud.shield = Math.min(100, hud.shield + 15);
      hud.score += 90;
      announce("Shield recharged", 1.4);
    }
  }

  // --- Simulation -----------------------------------------------------------

  function stepPlayer(dt: number) {
    state.boostTime = Math.max(0, state.boostTime - dt);
    if (input.boost && hud.boosters > 0) {
      hud.boosters -= 1;
      level.onBoostersChanged?.(hud.boosters);
      state.boostTime += BOOST_DURATION;
      state.shake = Math.max(state.shake, 0.3);
    }
    input.boost = false;

    // Keys can only push fully. A touch stick can also push part of the way.
    const push = Math.hypot(input.x, input.y);
    const length = Math.max(1, push);
    const speed = MOVE_SPEED * state.drag * (boosting() ? 1.4 : 1);
    const blend = 1 - Math.exp(-14 * dt);
    velocity.x += ((input.x / length) * speed - velocity.x) * blend;
    velocity.y += ((input.y / length) * speed - velocity.y) * blend;

    hud.dashCooldown = Math.max(0, hud.dashCooldown - dt);
    if (input.dash && level.dash && hud.dashCooldown <= 0) {
      // Dash where the player is steering, or the way the ship last moved.
      if (push > 0) {
        state.dashX = input.x / push;
        state.dashY = input.y / push;
      }
      state.dashTime = DASH_DURATION;
      hud.dashCooldown = DASH_COOLDOWN;
      state.invulnerable = Math.max(state.invulnerable, DASH_DURATION + 0.1);
    }
    input.dash = false;
    if (push > 0) {
      state.dashX = input.x / push;
      state.dashY = input.y / push;
    }
    if (state.dashTime > 0) {
      state.dashTime -= dt;
      ship.position.x += state.dashX * DASH_SPEED * dt;
      ship.position.y += state.dashY * DASH_SPEED * dt;
    } else {
      ship.position.x += velocity.x * dt;
      ship.position.y += velocity.y * dt;
    }

    state.overheatLock = Math.max(0, state.overheatLock - dt);
    if (hud.overheated && state.overheatLock <= 0) {
      hud.overheated = false;
      hud.heat = 0;
    }
    if (!hud.overheated) hud.heat = Math.max(0, hud.heat - HEAT_COOL_RATE * dt);

    const cooldown = [0.17, 0.14, 0.11][hud.weaponLevel - 1];
    if (input.fire && !hud.overheated && state.time - state.lastShot >= cooldown) {
      state.lastShot = state.time;
      fire();
      if (level.weaponHeat) {
        hud.heat += HEAT_PER_SHOT;
        if (hud.heat >= 100) {
          hud.heat = 100;
          hud.overheated = true;
          state.overheatLock = OVERHEAT_LOCK;
        }
      }
    }
  }

  function stepWorld(dt: number) {
    const flow = scroll();
    state.travel += dt * 46 * flow;

    for (let i = obstacles.length - 1; i >= 0; i -= 1) {
      const o = obstacles[i];
      o.age += dt;
      o.mesh.position.addScaledVector(o.velocity, dt * flow);
      o.mesh.rotation.x += o.spin.x * dt;
      o.mesh.rotation.y += o.spin.y * dt;
      o.mesh.rotation.z += o.spin.z * dt;
      o.mesh.scale.setScalar(o.scale * Math.min(1, 0.05 + o.age * 1.6));
      o.hitFlash = Math.max(0, o.hitFlash - dt);
      o.mesh.material = o.hitFlash > 0 ? rockAssets.hitMaterial : o.material;
      if (o.mesh.position.z > DESPAWN_Z) removeAt(obstacles, i);
    }

    for (const enemy of enemies) {
      enemy.arrival = Math.min(1, enemy.arrival + dt * enemy.arrivalRate);
      const t = THREE.MathUtils.smootherstep(enemy.arrival, 0, 1);
      const p = enemy.mesh.position;
      const sway = state.time * enemy.strafeSpeed + enemy.phase;
      p.lerpVectors(enemy.entry, enemy.station, t);
      p.x += Math.sin(sway) * enemy.strafe;
      p.y += Math.cos(state.time * enemy.bobSpeed + enemy.phase) * enemy.bob;
      enemy.mesh.rotation.z = -Math.cos(sway) * 0.3;
      enemy.mesh.rotation.y = Math.cos(sway) * 0.16;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.hull.material =
        enemy.hitFlash > 0 ? enemyAssets.hitMaterial : enemyAssets.hullMaterial;
      enemy.fireCooldown -= dt;
      if (enemy.arrival > 0.6 && enemy.fireCooldown <= 0 && !hud.gameOver) {
        scratch.copy(p);
        scratch.z += 2;
        spawnEnemyBullet({ from: scratch });
        enemy.fireCooldown = rand(1.3, 2.4);
      }
    }

    for (let i = pickups.length - 1; i >= 0; i -= 1) {
      const p = pickups[i];
      p.mesh.position.addScaledVector(p.velocity, dt * flow);
      p.mesh.rotation.y += dt * 2.4;
      p.mesh.rotation.x = Math.sin(state.time * 1.7 + p.phase) * 0.4;
      p.mesh.scale.setScalar(1 + Math.sin(state.time * 5 + p.phase) * 0.08);
      const distance = p.mesh.position.distanceTo(ship.position);
      if (distance < 5.5 && !hud.gameOver) {
        scratch.subVectors(ship.position, p.mesh.position).normalize();
        p.mesh.position.addScaledVector(scratch, dt * 9);
      }
      if (distance < SHIP_RADIUS + 1.2 && !hud.gameOver) collect(i);
      else if (p.mesh.position.z > DESPAWN_Z) removeAt(pickups, i);
    }

    for (let i = enemyBullets.length - 1; i >= 0; i -= 1) {
      const b = enemyBullets[i];
      b.position.addScaledVector(b.velocity, dt);
      const { x, y, z } = b.position;
      if (z > DESPAWN_Z || z < -120 || Math.abs(x) > 40 || Math.abs(y) > 30) {
        enemyBullets.splice(i, 1);
      }
    }
  }

  function stepCollisions(dt: number) {
    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];
      const { position, damage } = bullet;
      position.z -= PLAYER_BULLET_SPEED * dt;
      let consumed = position.z < -130;
      if (!consumed && hooks.onBullet?.(position, damage)) consumed = true;
      for (let j = enemies.length - 1; j >= 0 && !consumed; j -= 1) {
        if (position.distanceTo(enemies[j].mesh.position) < ENEMY_RADIUS) {
          hitEnemy(j, damage);
          consumed = true;
        }
      }
      for (let j = obstacles.length - 1; j >= 0 && !consumed; j -= 1) {
        // A little forgiving, so small rocks are not frustrating to hit.
        if (position.distanceTo(obstacles[j].mesh.position) < obstacles[j].radius + 0.35) {
          hitObstacle(j, damage);
          consumed = true;
        }
      }
      if (consumed) {
        if (position.z > -130) {
          glow.spark(position.x, position.y, position.z + 0.5, 0, 0, 0, 0x9fe8ff, 1.6, 0.12);
        }
        bullets.splice(i, 1);
      }
    }

    // Re-checked per hit: the first one makes the ship briefly invulnerable.
    for (let i = obstacles.length - 1; i >= 0 && vulnerable(); i -= 1) {
      const o = obstacles[i];
      if (ship.position.distanceTo(o.mesh.position) < SHIP_RADIUS + o.radius) {
        explode(o.mesh.position, 0xff6a4a, 0.9);
        removeAt(obstacles, i);
        damagePlayer(o.type === "heavy" ? 40 : 28);
      }
    }
    for (let i = enemies.length - 1; i >= 0 && vulnerable(); i -= 1) {
      if (
        ship.position.distanceTo(enemies[i].mesh.position) <
        SHIP_RADIUS + ENEMY_RADIUS
      ) {
        explode(enemies[i].mesh.position, 0xff7a3c, 1.1);
        removeAt(enemies, i);
        damagePlayer(40);
      }
    }
    for (let i = enemyBullets.length - 1; i >= 0 && vulnerable(); i -= 1) {
      const b = enemyBullets[i];
      if (ship.position.distanceTo(b.position) < SHIP_RADIUS * 0.85 + b.radius) {
        glow.explode(b.position, 0xff6a42, 0.4);
        enemyBullets.splice(i, 1);
        damagePlayer(b.damage);
      }
    }
  }

  function step(dt: number) {
    state.time += dt;
    glow.update(dt);
    state.shake = Math.max(0, state.shake - dt * 2.2);
    state.blastIntensity *= Math.exp(-7 * dt);
    for (const wave of shockwaves) wave.life = Math.max(0, wave.life - dt * 2.4);

    const ended = hud.gameOver || hud.stageComplete;
    if (!ended) {
      hud.time += dt;
      hud.score += dt * 10;
      state.invulnerable = Math.max(0, state.invulnerable - dt);
      state.hitFlash = Math.max(0, state.hitFlash - dt);
      state.messageTime -= dt;
      if (state.messageTime <= 0) hud.message = "";
      stepPlayer(dt);
      hooks.update(dt);
      ship.position.x = THREE.MathUtils.clamp(ship.position.x, -PLAYFIELD_X, PLAYFIELD_X);
      ship.position.y = THREE.MathUtils.clamp(ship.position.y, -PLAYFIELD_Y, PLAYFIELD_Y);
    }
    // The world keeps moving after a win or loss, so explosions play out.
    stepWorld(dt);
    if (!hud.gameOver) stepCollisions(dt);
    hud.boostTime = state.boostTime;
  }

  // --- Presentation ---------------------------------------------------------

  const cameraTarget = new THREE.Vector3();
  const lookTarget = new THREE.Vector3(0, 0, -30);
  camera.position.set(0, 3.4, 12);

  function setViewport(width: number, height: number) {
    camera.aspect = width / height;
    const fitted =
      2 *
      Math.atan(
        Math.tan(THREE.MathUtils.degToRad(MIN_HORIZONTAL_FOV) / 2) / camera.aspect,
      );
    camera.fov = Math.max(FOV, THREE.MathUtils.radToDeg(fitted));
    camera.updateProjectionMatrix();
    glow.setScale(renderer.domElement.height, camera.fov);
    // Keep the backdrop larger than the view, however tall or wide that is.
    const halfHeight = 740 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) + 90;
    sky.mesh.scale.setScalar(
      Math.max(1, halfHeight / 575, (halfHeight * camera.aspect) / 1150),
    );
  }

  function present(dt: number) {
    const { time } = state;
    const boost = boosting();

    const blend = 1 - Math.exp(-7 * dt);
    // Narrow screens follow the ship more tightly, so its wings stay in view.
    const follow = camera.aspect < 1 ? 0.93 : 0.78;
    cameraTarget.set(
      ship.position.x * follow,
      ship.position.y * 0.72 + 3.4,
      ship.position.z * 0.7 + (boost ? 13.4 : 12),
    );
    camera.position.lerp(cameraTarget, blend);
    scratch.set(ship.position.x * (follow - 0.08), ship.position.y * 0.62 + 1.1, ship.position.z - 30);
    lookTarget.lerp(scratch, blend);
    camera.lookAt(lookTarget);
    // Shake is applied as a rotation after the follow logic, so it can never
    // leave the camera displaced.
    if (state.shake > 0) {
      const amount = state.shake * state.shake * 0.03;
      camera.rotateX(Math.sin(time * 71) * amount);
      camera.rotateY(Math.sin(time * 83 + 1) * amount);
      camera.rotateZ(Math.sin(time * 59 + 2) * amount);
    }

    ship.rotation.z = THREE.MathUtils.clamp(-velocity.x * 0.045, -0.75, 0.75);
    if (state.dashTime > 0) {
      ship.rotation.z -= Math.sign(state.dashX || 1) * (1 - state.dashTime / DASH_DURATION) * Math.PI * 2;
    }
    ship.rotation.x = velocity.y * 0.022;
    ship.rotation.y = -velocity.x * 0.012;
    if (!hud.gameOver) {
      ship.visible =
        state.invulnerable <= 0 || boost || state.dashTime > 0 || state.victory
          ? true
          : Math.floor(time * 14) % 2 === 0;
    }

    const { hullMaterial, flame, flames, bubble, bubbleUniforms } = rig;
    if (state.hitFlash > 0) {
      hullMaterial.emissive.setRGB(state.hitFlash * 1.8, state.hitFlash * 0.2, state.hitFlash * 0.15);
    } else if (boost) hullMaterial.emissive.setRGB(0.02, 0.22, 0.5);
    else hullMaterial.emissive.setRGB(0, 0, 0);
    hullMaterial.opacity = boost ? 0.5 : 1;
    const strength = boost
      ? Math.min(1, state.boostTime * 1.5) * (0.85 + 0.15 * Math.sin(time * 14))
      : state.hitFlash * 1.6;
    bubble.visible = strength > 0.01;
    bubbleUniforms.uStrength.value = strength;
    bubbleUniforms.uColor.value.set(boost ? 0x4fc3ff : 0xff5a4a);

    const moving = Math.hypot(velocity.x, velocity.y) / MOVE_SPEED;
    const power = boost ? 2.2 : 0.75 + Math.min(1, moving) * 0.4;
    flame.uTime.value = time;
    flame.uPower.value += (power - flame.uPower.value) * blend;
    for (const mesh of flames) {
      mesh.scale.set(1, 1, flame.uPower.value * (1.9 + Math.sin(time * 47) * 0.14));
    }

    reticle.position.copy(ship.position);
    reticleMaterial.opacity = hud.overheated ? 0.15 : 0.5;

    for (const wave of shockwaves) {
      wave.mesh.visible = wave.life > 0;
      if (wave.life <= 0) continue;
      const t = 1 - wave.life;
      wave.mesh.scale.setScalar(wave.size * (0.2 + 1.2 * Math.sqrt(t)));
      wave.mesh.quaternion.copy(camera.quaternion);
      wave.mesh.material.opacity = wave.life * wave.life * 0.7;
    }
    blast.intensity = state.blastIntensity;

    planet.group.position.lerpVectors(planetFrom, planetTo, hud.progress);
    planet.uniforms.uTime.value = time;
    planet.body.rotation.y = time * 0.012;
    stars.uniforms.uTravel.value = state.travel % 400;
    const stretch = boost ? 26 : 2.2;
    stars.uniforms.uStretch.value += (stretch - stars.uniforms.uStretch.value) * blend * 0.6;

    const hot = hud.weaponLevel === MAX_WEAPON_LEVEL;
    color.set(hot ? 0xfff0b0 : 0xb8f2ff);
    glow.begin();
    bolts.count = bullets.length;
    bullets.forEach((b, i) => {
      matrix.makeScale(0.09 * b.damage, 0.09 * b.damage, 1.15);
      matrix.setPosition(b.position);
      bolts.setMatrixAt(i, matrix);
      bolts.setColorAt(i, color);
      if (hot) glow.add(b.position.x, b.position.y, b.position.z, 1, 0.6, 0.15, 1.3);
      else glow.add(b.position.x, b.position.y, b.position.z, 0.15, 0.65, 1, 1.2);
    });
    orbs.count = enemyBullets.length;
    enemyBullets.forEach((b, i) => {
      const size = b.radius * (1 + Math.sin(time * 22 + i) * 0.12);
      matrix.makeScale(size, size, size);
      matrix.setPosition(b.position);
      orbs.setMatrixAt(i, matrix);
      orbs.setColorAt(i, color.copy(b.color).lerp(WHITE, 0.55));
      glow.add(b.position.x, b.position.y, b.position.z, b.color.r, b.color.g, b.color.b, b.radius * 7);
    });
    for (const mesh of [bolts, orbs]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    for (const enemy of enemies) {
      const p = enemy.mesh.position;
      const flicker = 0.75 + 0.25 * Math.sin(time * 31 + enemy.phase);
      glow.add(p.x, p.y, p.z - 1.9, 1, 0.35, 0.1, 3 * flicker);
    }
    for (const pickup of pickups) {
      const p = pickup.mesh.position;
      if (pickup.type === "booster") glow.add(p.x, p.y, p.z, 0.9, 0.4, 0.08, 4.4);
      else glow.add(p.x, p.y, p.z, 0.1, 0.65, 0.8, 4.2);
    }
    if (ship.visible) {
      for (const offset of ENGINE_OFFSETS) {
        scratch.set(offset, -0.02, 2.1).applyEuler(ship.rotation).add(ship.position);
        const p = flame.uPower.value;
        glow.add(scratch.x, scratch.y, scratch.z, 0.1 * p, 0.4 * p, 0.85 * p, 1.5 + p * 0.5);
      }
    }
    hooks.render?.(time);
    glow.end();
    renderer.render(scene, camera);
  }

  function dispose() {
    disposeScene(scene);
    for (const assets of [enemyAssets, rockAssets, pickupAssets]) {
      for (const asset of Object.values(assets).flat()) asset.dispose();
    }
    environment.dispose();
    sky.target.dispose();
    for (const target of planet.targets) target.dispose();
    renderer.dispose();
  }

  /** Compile every shader up front, so nothing stalls the first time it appears. */
  function warmUp() {
    const samples = new THREE.Group();
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.scale.setScalar(0.001);
      samples.add(mesh);
    };
    const { rocks, crystal, ring, heavy } = rockAssets;
    for (const rock of rocks) add(rock, rockAssets.rockMaterial);
    add(crystal, rockAssets.crystalMaterial);
    add(ring, rockAssets.ringMaterial);
    add(heavy, rockAssets.heavyMaterial);
    add(heavy, rockAssets.hitMaterial);
    add(enemyAssets.hull, enemyAssets.hullMaterial);
    add(enemyAssets.hull, enemyAssets.hitMaterial);
    add(enemyAssets.lights, enemyAssets.lightMaterial);
    add(pickupAssets.core, pickupAssets.material);
    add(pickupAssets.booster, pickupAssets.material);
    samples.position.set(0, 0, -50);
    scene.add(samples);

    // Draw one real frame with everything visible, which also uploads geometry.
    const hidden: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (!object.visible) hidden.push(object);
      object.visible = true;
    });
    color.set(0xffffff);
    matrix.makeScale(0.001, 0.001, 0.001);
    for (const mesh of [bolts, orbs]) {
      mesh.count = 1;
      mesh.setMatrixAt(0, matrix);
      mesh.setColorAt(0, color);
    }
    renderer.render(scene, camera);
    for (const object of hidden) object.visible = false;
    scene.remove(samples);
  }

  const game = {
    renderer,
    scene,
    camera,
    ship,
    hud,
    state,
    input,
    glow,
    obstacles,
    enemies,
    enemyBullets,
    pickups,
    boosting,
    scroll,
    announce,
    explode,
    spawnObstacle,
    spawnCrossingObstacle,
    spawnEnemy,
    spawnPickup,
    spawnEnemyBullet,
    clearHostiles,
    loseLife,
    step,
    setViewport,
    present,
    dispose,
    warmUp,
  };
  return Object.assign(game, {
    attach(levelHooks: LevelHooks) {
      hooks = levelHooks;
    },
  });
}

const WHITE = new THREE.Color(1, 1, 1);

const KEY_BINDINGS: Record<string, "left" | "right" | "up" | "down" | "fire"> = {
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyF: "fire",
  KeyJ: "fire",
};

/** Render resolution multipliers, tried in order while the frame rate is low. */
const QUALITY_STEPS = [1, 0.82, 0.67, 0.55];

export function startGame(
  canvas: HTMLCanvasElement,
  level: LevelDefinition,
  onHudUpdate: (state: HudState) => void,
): GameHandle {
  const game = createContext(canvas, level);
  const { renderer, hud, input } = game;
  game.attach(level.setup(game));

  const baseRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  let quality = 0;
  let paused = false;
  let frameId = 0;
  let lastFrame = 0;
  let lastHudPush = 0;

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(baseRatio * QUALITY_STEPS[quality]);
    renderer.setSize(clientWidth, clientHeight, false);
    game.setViewport(clientWidth, clientHeight);
    // Resizing clears the canvas. While paused, nothing else would redraw it.
    if (paused) game.present(0);
  }

  // Adaptive resolution. Drops a level when frames are slow, and undoes the
  // drop for good if it did not help (the CPU or a 30 Hz display is the limit).
  let sampleTime = 0;
  let sampleFrames = 0;
  let previousAverage = 0;
  let tuning = true;
  function tuneQuality(frameTime: number) {
    if (!tuning || frameTime > 0.25) return;
    sampleTime += frameTime;
    sampleFrames += 1;
    if (sampleTime < 1.5) return;
    const average = sampleTime / sampleFrames;
    sampleTime = 0;
    sampleFrames = 0;
    if (previousAverage && average > previousAverage * 0.93) {
      quality -= 1;
      tuning = false;
      resize();
    } else if (average > 1 / 48 && quality < QUALITY_STEPS.length - 1) {
      previousAverage = average;
      quality += 1;
      resize();
    } else previousAverage = 0;
  }

  function pushHud(now: number, force = false) {
    if (!force && now - lastHudPush < 100) return;
    lastHudPush = now;
    onHudUpdate({ ...hud });
  }

  function frame(now: number) {
    frameId = window.requestAnimationFrame(frame);
    const elapsed = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;
    if (paused) return;
    tuneQuality(elapsed);

    // Slow frames run several small steps. The game keeps real-time speed at
    // any frame rate, and fast bullets cannot skip through targets.
    const delta = Math.min(elapsed, 0.1);
    const steps = Math.ceil(delta / MAX_STEP);
    for (let i = 0; i < steps; i += 1) game.step(delta / steps);
    game.present(delta);
    pushHud(now);
  }

  const held = new Set<string>();
  const touch = { x: 0, y: 0, fire: false };
  function readKeys() {
    const active = (action: string) =>
      [...held].some((code) => KEY_BINDINGS[code] === action) ? 1 : 0;
    input.x = active("right") - active("left") || touch.x;
    input.y = active("up") - active("down") || touch.y;
    input.fire = active("fire") === 1 || touch.fire;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (hud.gameOver || hud.stageComplete || paused) return;
    const { code } = event;
    if (code === "Space" || code in KEY_BINDINGS) {
      // Stop the page scrolling, and Space re-pressing the last clicked button.
      event.preventDefault();
    }
    if (event.repeat) return;
    if (code === "Space") input.boost = true;
    else if (code === "ShiftLeft" || code === "ShiftRight") input.dash = true;
    else if (code in KEY_BINDINGS) {
      held.add(code);
      readKeys();
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    held.delete(event.code);
    readKeys();
  }

  function releaseKeys() {
    held.clear();
    touch.x = 0;
    touch.y = 0;
    touch.fire = false;
    readKeys();
    input.boost = false;
    input.dash = false;
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", releaseKeys);

  resize();
  game.warmUp();
  frameId = window.requestAnimationFrame(frame);

  return {
    resize,
    cleanup() {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseKeys);
      game.dispose();
    },
    setPaused(value: boolean) {
      paused = value;
      releaseKeys();
    },
    steer(x: number, y: number) {
      touch.x = x;
      touch.y = y;
      readKeys();
    },
    setFiring(firing: boolean) {
      touch.fire = firing;
      readKeys();
    },
    boost() {
      if (!paused) input.boost = true;
    },
    dash() {
      if (!paused) input.dash = true;
    },
  };
}
