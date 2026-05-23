"use client";

import { useEffect, useRef, useState } from "react";
import { HudState, startLevel1 } from "./level1Engine";

const INITIAL_HUD: HudState = {
  shield: 100,
  lives: 3,
  score: 0,
  weaponLevel: 1,
  powerCores: 0,
  boosters: 0,
  boostersCollected: 0,
  bossActive: false,
  bossHealth: 0,
  bossMaxHealth: 165,
  stageComplete: false,
  gameOver: false,
  boostActive: false,
  boostTime: 0,
};

export default function Level1Game() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const controllerRef = useRef<ReturnType<typeof startLevel1> | null>(null);
  const weaponName =
    hud.weaponLevel === 3
      ? "Nova Cannon"
      : hud.weaponLevel === 2
        ? "Twin Pulse"
        : "Pulse Mk I";
  const bossHealthPercent =
    hud.bossMaxHealth > 0
      ? Math.max(0, (hud.bossHealth / hud.bossMaxHealth) * 100)
      : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = startLevel1(canvas, setHud);
    controllerRef.current = controller;
    controller.resize();

    const handleResize = () => controller.resize();
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      controller.cleanup();
      controllerRef.current = null;
    };
  }, []);

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-black">
      <canvas ref={canvasRef} className="h-full w-full" />

      {/* Enhanced HUD */}
      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 text-white font-mono">
        {/* Top HUD */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-cyan-500/20 shadow-lg">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse"></div>
              <p className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-cyan-300">
                Sector: Alpha Centauri
              </p>
            </div>
            <p className="text-lg sm:text-xl font-bold tracking-tighter bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
              {Math.floor(hud.score).toString().padStart(6, '0')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            {/* Weapon Status */}
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-yellow-400/25 shadow-lg min-w-[190px]">
              <div className="flex justify-between text-xs mb-1">
                <span className="uppercase tracking-widest text-yellow-200">Weapon</span>
                <span className="text-yellow-100">Lv {hud.weaponLevel}</span>
              </div>
              <p className="text-sm font-bold uppercase tracking-wider text-white">
                {weaponName}
              </p>
              <div className="mt-2 flex gap-1">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-2 flex-1 rounded-full ${i < hud.weaponLevel ? 'bg-yellow-300' : 'bg-gray-700'
                      }`}
                  />
                ))}
              </div>
              <p className="mt-1 text-[10px] uppercase tracking-widest text-yellow-100/70">
                Cores {hud.powerCores}
              </p>
            </div>

            {/* Shield Bar */}
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-cyan-500/20 shadow-lg min-w-[200px]">
              <div className="flex justify-between text-xs mb-1">
                <span className="uppercase tracking-widest text-cyan-300">Shield</span>
                <span className="text-cyan-200">{Math.max(0, hud.shield)}%</span>
              </div>
              <div className="h-3 bg-gray-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${hud.shield > 70 ? 'bg-cyan-500' :
                    hud.shield > 30 ? 'bg-yellow-500' : 'bg-red-500'
                    }`}
                  style={{ width: `${Math.max(0, hud.shield)}%` }}
                />
              </div>
            </div>

            {/* Lives Indicator */}
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-cyan-500/20 shadow-lg">
              <div className="flex justify-between text-xs mb-1">
                <span className="uppercase tracking-widest text-cyan-300">Lives</span>
              </div>
              <div className="flex gap-1">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className={`w-4 h-4 rounded-sm ${i < hud.lives ? 'bg-cyan-400' : 'bg-gray-700'
                      }`}
                  />
                ))}
              </div>
            </div>

            {/* Boosters Indicator */}
            <div className="bg-black/30 backdrop-blur-sm rounded-xl p-3 border border-orange-500/20 shadow-lg">
              <div className="flex justify-between text-xs mb-1">
                <span className="uppercase tracking-widest text-orange-300">Boosters</span>
              </div>
              <div className="flex gap-2 items-baseline">
                <span className="text-lg font-bold text-orange-300">{hud.boosters}</span>
                <span className="text-[10px] uppercase tracking-widest text-orange-200/80">
                  Collected {hud.boostersCollected}/6
                </span>
              </div>
              {hud.boostActive && (
                <div className="mt-2 text-[10px] uppercase tracking-widest text-orange-100/90">
                  Boost Active {hud.boostTime.toFixed(1)}s
                </div>
              )}
            </div>
          </div>

          {/* Pause Button */}
          <div className="self-start sm:self-center">
            <button
              type="button"
              className="pointer-events-auto rounded-xl bg-black/30 backdrop-blur-sm border border-cyan-500/30 px-4 py-2 text-xs font-bold uppercase tracking-widest text-cyan-200 transition-all hover:bg-cyan-500/20 hover:border-cyan-400 hover:text-cyan-100 shadow-lg"
              onClick={() => {
                const nextPaused = !paused;
                setPaused(nextPaused);
                controllerRef.current?.setPaused(nextPaused);
              }}
            >
              {paused ? "RESUME" : "PAUSE"}
            </button>
          </div>
        </div>

        {hud.bossActive && (
          <div className="absolute top-4 left-1/2 w-[92%] max-w-3xl -translate-x-1/2 bg-black/35 backdrop-blur-sm rounded-xl p-3 border border-pink-400/35 shadow-lg">
            <div className="flex items-center justify-between gap-4 text-xs uppercase tracking-widest">
              <span className="text-pink-200">Final Boss</span>
              <span className="text-white/80">
                {Math.max(0, Math.ceil(hud.bossHealth))}/{hud.bossMaxHealth}
              </span>
            </div>
            <div className="mt-2 h-4 overflow-hidden rounded-full bg-gray-900">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 via-red-400 to-yellow-300 transition-all duration-200"
                style={{ width: `${bossHealthPercent}%` }}
              />
            </div>
          </div>
        )}


      </div>

      {hud.stageComplete && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-br from-indigo-900/80 via-purple-900/80 to-black/90 backdrop-blur-sm text-center text-white">
          <div className="space-y-6 bg-black/40 backdrop-blur-lg rounded-2xl p-8 border border-cyan-500/30 shadow-2xl max-w-md">
            <div className="space-y-4">
              <h2 className="text-4xl font-bold uppercase tracking-wider bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
                Mission Success
              </h2>
              <div className="w-24 h-1 bg-gradient-to-r from-cyan-500 to-blue-500 mx-auto rounded-full"></div>
              <p className="text-lg uppercase tracking-widest text-cyan-200">
                New Earth Located
              </p>
            </div>

            <div className="space-y-3 py-4">
              <div className="flex justify-between items-center bg-black/30 p-3 rounded-lg">
                <span className="text-cyan-300 uppercase tracking-widest text-sm">Final Score</span>
                <span className="text-2xl font-mono font-bold text-white">
                  {Math.floor(hud.score).toString().padStart(6, '0')}
                </span>
              </div>

              <div className="flex justify-between items-center bg-black/30 p-3 rounded-lg">
                <span className="text-cyan-300 uppercase tracking-widest text-sm">Stage Time</span>
                <span className="text-xl font-mono text-white">
                  {(hud.score / 10).toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 justify-center mt-6">
              <button
                type="button"
                className="rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-6 py-3 text-sm font-bold uppercase tracking-widest text-white transition-all hover:from-cyan-500 hover:to-blue-500 hover:shadow-lg hover:scale-105 focus:outline-none focus:ring-2 focus:ring-cyan-400 active:scale-95 shadow-lg"
                onClick={() => {
                  window.location.href = "/stage2";
                }}
              >
                Proceed to Sector 2
              </button>
              <button
                type="button"
                className="rounded-xl border border-cyan-500/40 bg-black/40 px-6 py-3 text-sm font-bold uppercase tracking-widest text-cyan-200 transition-all hover:bg-cyan-500/25 hover:border-cyan-400 hover:text-white hover:scale-105 active:scale-95"
                onClick={() => window.location.reload()}
              >
                Replay Level
              </button>
              <button
                type="button"
                className="rounded-xl border border-cyan-500/40 bg-black/40 px-6 py-3 text-sm font-bold uppercase tracking-widest text-cyan-200 transition-all hover:bg-cyan-500/25 hover:border-cyan-400 hover:text-white hover:scale-105 active:scale-95"
                onClick={() => {
                  window.location.href = "/";
                }}
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {hud.gameOver && !hud.stageComplete && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-br from-red-900/80 via-purple-900/80 to-black/90 backdrop-blur-sm text-center text-white">
          <div className="space-y-6 bg-black/40 backdrop-blur-lg rounded-2xl p-8 border border-red-500/30 shadow-2xl max-w-md">
            <div className="space-y-4">
              <h2 className="text-4xl font-bold uppercase tracking-wider text-red-400">
                Mission Failed
              </h2>
              <div className="w-24 h-1 bg-gradient-to-r from-red-500 to-orange-500 mx-auto rounded-full"></div>
              <p className="text-lg uppercase tracking-widest text-red-200">
                Hull Integrity Compromised
              </p>
            </div>

            <div className="space-y-3 py-4">
              <div className="flex justify-between items-center bg-black/30 p-3 rounded-lg">
                <span className="text-red-300 uppercase tracking-widest text-sm">Final Score</span>
                <span className="text-2xl font-mono font-bold text-white">
                  {Math.floor(hud.score).toString().padStart(6, '0')}
                </span>
              </div>
            </div>

            <div className="flex gap-4 justify-center">
              <button
                type="button"
                className="rounded-xl bg-gradient-to-r from-red-600 to-orange-600 px-6 py-3 text-sm font-bold uppercase tracking-widest text-white transition-all hover:from-red-500 hover:to-orange-500 hover:shadow-lg hover:scale-105 focus:outline-none focus:ring-2 focus:ring-red-400 active:scale-95 shadow-lg"
                onClick={() => window.location.reload()}
              >
                Retry Mission
              </button>
              <button
                type="button"
                className="rounded-xl border border-red-500/40 bg-black/40 px-6 py-3 text-sm font-bold uppercase tracking-widest text-red-200 transition-all hover:bg-red-500/25 hover:border-red-400 hover:text-white hover:scale-105 active:scale-95"
                onClick={() => {
                  window.location.href = "/";
                }}
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {paused && !hud.stageComplete && !hud.gameOver && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-br from-indigo-900/70 via-blue-900/70 to-black/80 backdrop-blur-sm text-center text-white">
          <div className="space-y-6 bg-black/40 backdrop-blur-lg rounded-2xl p-8 border border-cyan-500/30 shadow-2xl">
            <div className="space-y-4">
              <h2 className="text-4xl font-bold uppercase tracking-wider text-cyan-300">
                Mission Paused
              </h2>
              <div className="w-16 h-1 bg-gradient-to-r from-cyan-500 to-blue-500 mx-auto rounded-full"></div>
              <p className="text-lg uppercase tracking-widest text-cyan-200">
                Tactical Analysis In Progress
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 justify-center mt-6">
              <button
                type="button"
                className="rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-6 py-3 text-sm font-bold uppercase tracking-widest text-white transition-all hover:from-cyan-500 hover:to-blue-500 hover:shadow-lg hover:scale-105 focus:outline-none focus:ring-2 focus:ring-cyan-400 active:scale-95 shadow-lg"
                onClick={() => {
                  const nextPaused = !paused;
                  setPaused(nextPaused);
                  controllerRef.current?.setPaused(nextPaused);
                }}
              >
                Resume Operations
              </button>
              <button
                type="button"
                className="rounded-xl border border-cyan-500/40 bg-black/40 px-6 py-3 text-sm font-bold uppercase tracking-widest text-cyan-200 transition-all hover:bg-cyan-500/25 hover:border-cyan-400 hover:text-white hover:scale-105 active:scale-95"
                onClick={() => window.location.reload()}
              >
                Restart Level
              </button>
              <button
                type="button"
                className="rounded-xl border border-cyan-500/40 bg-black/40 px-6 py-3 text-sm font-bold uppercase tracking-widest text-cyan-200 transition-all hover:bg-cyan-500/25 hover:border-cyan-400 hover:text-white hover:scale-105 active:scale-95"
                onClick={() => {
                  window.location.href = "/";
                }}
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
