import * as THREE from "three";
import { loadBoosters } from "../shared/boosterStorage";
import { PLAYFIELD_X } from "../shared/gameCore";
import type { GameContext, LevelDefinition } from "../shared/gameCore";
import { createBlackHole } from "../shared/models";

const APPROACH_DURATION = 38;
const BLACK_HOLE_DURATION = 20;
const HOLE_RADIUS = 3.6;
const HOLE_POSITION = new THREE.Vector3(9, 1, -34);
/** Entering this distance starts the countdown to being swallowed. */
const DANGER_DISTANCE = 13;
const SUCK_DURATION = 2;
const PULL_START = 8;
const PULL_END = 27;
/** How fast the engines bring the ship back to the front of the playfield. */
const RECOVERY_IDLE = 2;
const RECOVERY_EVADING = 11.5;
const RECOVERY_BOOST = 22;

const rand = THREE.MathUtils.randFloat;

function setup(game: GameContext) {
  const { hud, ship, state, scene, input } = game;

  let spawnTimer = 0.4;
  let crossingTimer = 2;
  let enemyTimer = 4;
  let coreTimer = 8;
  let boosterTimer = 4;

  const { mesh: hole, uniforms } = createBlackHole();
  hole.position.copy(HOLE_POSITION);
  hole.scale.setScalar(HOLE_RADIUS * 4.6);
  hole.visible = false;
  scene.add(hole);
  let holeActive = false;
  let holeTime = 0;
  let suckTime = 0;
  let grace = 0;
  let victoryTimer = 0;
  const pull = new THREE.Vector3();

  for (let i = 0; i < 8; i += 1) {
    game.spawnObstacle({ type: i === 4 ? "shard" : "asteroid", z: -80 - i * 16 });
  }
  for (const z of [-90, -190, -290]) game.spawnPickup("power-core", { z });
  game.announce("Collect boosters - a singularity lies ahead", 3.4);

  function openHole() {
    holeActive = true;
    hole.visible = true;
    game.clearHostiles();
    hud.blackHoleActive = true;
    hud.blackHoleRemaining = BLACK_HOLE_DURATION;
    game.announce("Black hole! Steer left, boost to break free", 4);
    grace = 1.5;
  }

  function updateHole(dt: number) {
    holeTime += dt;
    hud.blackHoleRemaining = Math.max(0, BLACK_HOLE_DURATION - holeTime);
    if (holeTime >= BLACK_HOLE_DURATION) {
      state.victory = true;
      victoryTimer = 2.4;
      state.drag = 1;
      hud.blackHoleActive = false;
      hud.suckProgress = 0;
      hud.score += 1500;
      game.announce("Gravity well cleared", 2.4);
      return;
    }

    grace = Math.max(0, grace - dt);
    const strength =
      THREE.MathUtils.lerp(PULL_START, PULL_END, holeTime / BLACK_HOLE_DURATION) *
      (grace > 0 ? 0.25 : 1) *
      (game.boosting() ? 0.1 : 1);
    pull.subVectors(hole.position, ship.position);
    const distance = pull.length();
    pull.divideScalar(distance);
    // Sideways pull is weaker than the pull inwards, so steering always works.
    ship.position.x += pull.x * strength * 0.55 * dt;
    ship.position.y += pull.y * strength * 0.55 * dt;
    ship.position.z += pull.z * strength * dt;

    // Steering away from the hole angles the engines against the pull.
    const evading =
      input.x * -pull.x + input.y * -pull.y > 0.1 ||
      (input.x < 0 && ship.position.x <= -PLAYFIELD_X + 0.5);
    const recovery = game.boosting()
      ? RECOVERY_BOOST
      : evading
        ? RECOVERY_EVADING
        : RECOVERY_IDLE;
    ship.position.z = THREE.MathUtils.clamp(
      ship.position.z + recovery * dt,
      hole.position.z + 2,
      0,
    );
    state.drag = game.boosting()
      ? 1
      : THREE.MathUtils.clamp(distance / 40, 0.55, 1);

    if (distance < DANGER_DISTANCE && !game.boosting()) suckTime += dt;
    else suckTime = Math.max(0, suckTime - dt * 2);
    hud.suckProgress = Math.min(1, suckTime / SUCK_DURATION);
    state.shake = Math.max(
      state.shake,
      0.28 + 0.4 * hud.suckProgress,
    );
    if (suckTime >= SUCK_DURATION) {
      // Costs a life like any other death, instead of ending the run outright.
      game.loseLife();
      suckTime = 0;
      hud.suckProgress = 0;
      grace = 2.2;
      if (!hud.gameOver) ship.position.set(-8, 0, 0);
    }
  }

  return {
    update(dt: number) {
      if (state.victory) {
        victoryTimer -= dt;
        ship.position.z = Math.min(0, ship.position.z + 16 * dt);
        if (victoryTimer <= 0) hud.stageComplete = true;
        return;
      }

      if (!holeActive) {
        hud.progress = Math.min(1, hud.progress + (dt * game.scroll()) / APPROACH_DURATION);
        if (hud.progress >= 1) openHole();
      } else updateHole(dt);

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        game.spawnObstacle();
        spawnTimer = holeActive ? rand(1.1, 1.7) : rand(0.45, 0.8);
      }
      if (!holeActive) {
        crossingTimer -= dt;
        if (crossingTimer <= 0) {
          game.spawnCrossingObstacle();
          crossingTimer = rand(1.7, 2.8);
        }
        enemyTimer -= dt;
        if (enemyTimer <= 0) {
          if (game.enemies.length < 3 + Math.floor(hud.progress * 2.5)) game.spawnEnemy();
          enemyTimer = rand(1.6, 2.8);
        }
        coreTimer -= dt;
        if (coreTimer <= 0) {
          game.spawnPickup("power-core");
          coreTimer = rand(9, 13);
        }
      }
      boosterTimer -= dt;
      if (boosterTimer <= 0) {
        game.spawnPickup("booster", holeActive ? { z: -80, speed: 20 } : {});
        boosterTimer = holeActive ? rand(4, 5.5) : rand(8, 11);
      }
    },

    render(time: number) {
      if (!hole.visible) return;
      uniforms.uTime.value = time;
      uniforms.uFade.value = state.victory
        ? Math.max(0, victoryTimer / 2.4)
        : Math.min(1, holeTime / 1.6);
      hole.quaternion.copy(game.camera.quaternion);
    },
  };
}

export const level2: LevelDefinition = {
  palette: {
    skyBase: 0x1c0a14,
    skyA: 0xc4482a,
    skyB: 0x8a2a6e,
    starTint: 0xffcfa8,
    envTop: 0xc06a50,
    envBottom: 0x1a0a16,
    envSun: 0xffe2b8,
    sun: 0xffe0bc,
    fill: 0xffa684,
    rim: 0xff5a3c,
    atmosphere: 0xff6a30,
    planet: "lava",
  },
  rockColors: [0x2a1a16, 0xa87058],
  // Starting Sector 2 directly still leaves a fair chance against the pull.
  startingBoosters: () => Math.max(2, loadBoosters()),
  weaponHeat: true,
  dash: true,
  planetPath: { from: [-170, 50, -680], to: [-78, -10, -210], radius: 46 },
  setup,
};
