import * as THREE from "three";
import { saveBoosters } from "../shared/boosterStorage";
import type { GameContext, LevelDefinition } from "../shared/gameCore";
import { createBoss } from "../shared/models";

const APPROACH_DURATION = 60;
const BOSS_MAX_HP = 420;
const BOOSTER_TOTAL = 4;
const BOSS_SCALE = 1.5;
const BOSS_ENTRY_Z = -130;
const BOSS_STATION_Z = -30;

const rand = THREE.MathUtils.randFloat;

function setup(game: GameContext) {
  const { hud, ship, state, scene, glow } = game;

  let spawnTimer = 0.4;
  let crossingTimer = 2.5;
  let enemyTimer = 4;
  let coreTimer = 7;
  let boosterTimer = 5;
  let boostersSpawned = 0;

  const { group, hullMaterial, shield } = createBoss();
  group.visible = false;
  group.scale.setScalar(BOSS_SCALE);
  scene.add(group);
  const boss = {
    active: false,
    hp: BOSS_MAX_HP,
    arrival: 0,
    phase: 0,
    fireCooldown: 1,
    pattern: 0,
    spiral: 0,
    hitFlash: 0,
  };
  let victoryTimer = 0;
  let blastTimer = 0;
  const muzzle = new THREE.Vector3();
  const direction = new THREE.Vector3();

  for (let i = 0; i < 8; i += 1) {
    game.spawnObstacle({ type: i === 4 ? "shard" : "asteroid", z: -80 - i * 16 });
  }
  for (const z of [-90, -190, -290]) game.spawnPickup("power-core", { z });
  game.announce("Reach the new Earth", 3);

  function startBoss() {
    boss.active = true;
    game.clearHostiles();
    group.visible = true;
    group.position.set(0, 2, BOSS_ENTRY_Z);
    hud.bossActive = true;
    hud.bossHealth = boss.hp;
    hud.bossMaxHealth = BOSS_MAX_HP;
    game.announce("Warning - capital ship inbound", 3.2);
  }

  function firePattern() {
    const enraged = boss.hp < BOSS_MAX_HP * 0.45;
    muzzle.copy(group.position);
    muzzle.z += 5 * BOSS_SCALE;
    if (boss.pattern === 0) {
      // Fan volley, centred on the player.
      for (let i = -2; i <= 2; i += 1) {
        direction.subVectors(ship.position, muzzle).normalize();
        direction.x += i * 0.13;
        game.spawnEnemyBullet({ from: muzzle, direction, speed: 26, radius: 0.32, damage: 16, color: 0xff3f8a });
      }
      boss.fireCooldown = 1.2;
    } else if (boss.pattern === 1) {
      // Rotating spiral, thrown over several quick bursts.
      const arms = enraged ? 8 : 6;
      for (let i = 0; i < arms; i += 1) {
        const angle = (i / arms) * Math.PI * 2 + boss.spiral * 0.42;
        direction.set(Math.cos(angle) * 0.34, Math.sin(angle) * 0.2, 1);
        game.spawnEnemyBullet({ from: muzzle, direction, speed: 22, radius: 0.28, damage: 13, color: 0xaa4fff });
      }
      boss.spiral += 1;
      if (boss.spiral % 4 !== 0) {
        boss.fireCooldown = 0.26;
        return;
      }
      boss.fireCooldown = 1.4;
    } else {
      // One slow, heavy blast that has to be dodged.
      game.spawnEnemyBullet({ from: muzzle, speed: 17, radius: 1, damage: 40, color: 0xff3b30 });
      boss.fireCooldown = 1.5;
    }
    if (enraged) boss.fireCooldown *= 0.7;
    boss.pattern = (boss.pattern + 1) % 3;
  }

  function updateBoss(dt: number) {
    boss.arrival = Math.min(1, boss.arrival + dt * 0.3);
    boss.phase += dt;
    const t = THREE.MathUtils.smootherstep(boss.arrival, 0, 1);
    group.position.set(
      Math.sin(boss.phase * 0.55) * 6.5,
      1 + Math.cos(boss.phase * 0.8) * 2.6,
      THREE.MathUtils.lerp(BOSS_ENTRY_Z, BOSS_STATION_Z, t),
    );
    group.rotation.z = -Math.cos(boss.phase * 0.55) * 0.14;
    group.rotation.y = Math.cos(boss.phase * 0.55) * 0.08;
    shield.rotation.z += dt * 1.4;
    boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    hullMaterial.emissive.setHex(boss.hitFlash > 0 ? 0x3c1a34 : 0x16041f);
    boss.fireCooldown -= dt;
    if (boss.arrival > 0.8 && boss.fireCooldown <= 0) firePattern();
  }

  function defeatBoss() {
    boss.active = false;
    state.victory = true;
    victoryTimer = 2.8;
    game.clearHostiles();
    hud.bossActive = false;
    hud.bossHealth = 0;
    hud.score += 1500;
    game.announce("Capital ship destroyed", 2.8);
  }

  function updateVictory(dt: number) {
    victoryTimer -= dt;
    blastTimer -= dt;
    if (group.visible && blastTimer <= 0) {
      blastTimer = 0.16;
      muzzle.set(rand(-5, 5), rand(-1.2, 1.2), rand(-3, 3)).add(group.position);
      game.explode(muzzle, Math.random() < 0.5 ? 0xff3f8a : 0xffa050, 1);
    }
    group.position.y -= dt * 0.8;
    group.rotation.z += dt * 0.12;
    if (group.visible && victoryTimer < 1.1) {
      game.explode(group.position, 0xff70b0, 3.2);
      state.shake = 1;
      group.visible = false;
    }
    if (victoryTimer <= 0) hud.stageComplete = true;
  }

  return {
    update(dt: number) {
      if (state.victory) {
        updateVictory(dt);
        return;
      }

      if (!boss.active) {
        hud.progress = Math.min(1, hud.progress + (dt * game.scroll()) / APPROACH_DURATION);
        if (hud.progress >= 1) startBoss();
      } else updateBoss(dt);

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        game.spawnObstacle(boss.active ? { z: -150, scale: 0.8 } : {});
        spawnTimer = boss.active
          ? rand(1.7, 2.5)
          : Math.max(0.5, 0.95 - state.time / 160);
      }

      if (!boss.active) {
        crossingTimer -= dt;
        if (crossingTimer <= 0) {
          game.spawnCrossingObstacle();
          crossingTimer = rand(1.6, 2.6);
        }
        enemyTimer -= dt;
        const maxEnemies = 2 + Math.floor(hud.progress * 3.5);
        if (enemyTimer <= 0) {
          if (game.enemies.length < maxEnemies) game.spawnEnemy();
          enemyTimer = rand(1.4, 2.4);
        }
      }

      coreTimer -= dt;
      if (coreTimer <= 0) {
        game.spawnPickup("power-core");
        coreTimer = boss.active ? rand(7, 9) : rand(9, 13);
      }
      boosterTimer -= dt;
      if (boosterTimer <= 0 && boostersSpawned < BOOSTER_TOTAL) {
        game.spawnPickup("booster");
        boostersSpawned += 1;
        boosterTimer = rand(9, 14);
      }
    },

    onBullet(position: THREE.Vector3, damage: number) {
      if (!boss.active || boss.arrival < 0.5) return false;
      // The ship is wide and flat, so a sphere would swallow shots that miss it.
      if (
        Math.abs(position.x - group.position.x) > 6.4 * BOSS_SCALE ||
        Math.abs(position.y - group.position.y) > 1.7 * BOSS_SCALE ||
        Math.abs(position.z - group.position.z) > 3 * BOSS_SCALE
      ) {
        return false;
      }
      boss.hp -= damage;
      boss.hitFlash = 0.07;
      hud.bossHealth = Math.max(0, boss.hp);
      if (boss.hp <= 0) defeatBoss();
      return true;
    },

    render(time: number) {
      if (!group.visible) return;
      const { x, y, z } = group.position;
      const pulse = 0.8 + 0.2 * Math.sin(time * 26);
      for (const offset of [-1.5, 0, 1.5]) {
        glow.add(x + offset * BOSS_SCALE, y, z - 3.8 * BOSS_SCALE, 1, 0.35, 0.2, 6 * pulse);
      }
      for (const offset of [-3.1, 3.1]) {
        glow.add(x + offset * BOSS_SCALE, y - 0.1, z + 3.8 * BOSS_SCALE, 0.9, 0.15, 0.45, 3 * pulse);
      }
      glow.add(x, y + 0.75 * BOSS_SCALE, z + 1.6 * BOSS_SCALE, 0.6, 0.12, 0.35, 6);
    },
  };
}

export const level1: LevelDefinition = {
  palette: {
    skyBase: 0x0a1230,
    skyA: 0x2a6bd8,
    skyB: 0x9a3fc4,
    starTint: 0xa9ccff,
    envTop: 0x4d7ccc,
    envBottom: 0x120f2a,
    envSun: 0xfff0d8,
    sun: 0xfff1dc,
    fill: 0x86b4ff,
    rim: 0x9a6cff,
    atmosphere: 0x4aa8ff,
    planet: "terran",
  },
  rockColors: [0x2c2622, 0xa8968a],
  startingBoosters: () => {
    saveBoosters(0);
    return 0;
  },
  onBoostersChanged: saveBoosters,
  weaponHeat: false,
  dash: false,
  planetPath: { from: [150, 40, -680], to: [66, -20, -200], radius: 50 },
  setup,
};
