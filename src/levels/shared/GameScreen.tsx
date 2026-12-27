"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import TouchControls from "./TouchControls";
import {
  INITIAL_HUD,
  MAX_BOOSTERS,
  startGame,
  type GameHandle,
  type HudState,
  type LevelDefinition,
} from "./gameCore";

const WEAPON_NAMES = ["Pulse Mk I", "Twin Pulse", "Nova Cannon"];

type Props = {
  level: LevelDefinition;
  sector: string;
  objective: string;
  victoryTitle: string;
  victoryText: string;
  next?: { label: string; href: string };
};

const formatScore = (score: number) =>
  Math.floor(score).toString().padStart(6, "0");

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;

const PRIMARY =
  "rounded-lg bg-cyan-400 px-6 py-3 text-sm font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const SECONDARY =
  "rounded-lg border border-white/25 px-6 py-3 text-sm font-bold uppercase tracking-wider text-white transition-colors hover:border-white/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/15">
      <div
        className={`h-full origin-left rounded-full transition-transform duration-150 ${className}`}
        style={{ transform: `scaleX(${Math.min(1, Math.max(0, value))})` }}
      />
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs font-semibold uppercase tracking-wider text-white/65">
      {children}
    </span>
  );
}

function Dialog({
  title,
  text,
  tone = "text-white",
  children,
}: {
  title: string;
  text: string;
  tone?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-20 flex overflow-y-auto bg-slate-950/75 p-4 text-center text-white">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="m-auto w-full max-w-lg rounded-2xl border border-white/15 bg-slate-950/90 p-6 sm:p-8 short:p-5"
      >
        <h2
          className={`text-3xl font-black uppercase tracking-wide sm:text-4xl ${tone}`}
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h2>
        <p className="mt-3 text-white/75">{text}</p>
        {children}
      </div>
    </div>
  );
}

function Results({ hud }: { hud: HudState }) {
  return (
    <dl className="mt-6 grid grid-cols-2 short:mt-3 gap-3 tabular-nums">
      <div className="rounded-lg bg-white/5 p-4">
        <dt>
          <Label>Score</Label>
        </dt>
        <dd className="mt-1 text-2xl font-bold">{formatScore(hud.score)}</dd>
      </div>
      <div className="rounded-lg bg-white/5 p-4">
        <dt>
          <Label>Flight time</Label>
        </dt>
        <dd className="mt-1 text-2xl font-bold">{formatTime(hud.time)}</dd>
      </div>
    </dl>
  );
}

export default function GameScreen({
  level,
  sector,
  objective,
  victoryTitle,
  victoryText,
  next,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<GameHandle | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bumping this tears the engine down and starts a fresh run, with no reload.
  const [run, setRun] = useState(0);
  const ended = hud.gameOver || hud.stageComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let handle: GameHandle;
    try {
      handle = startGame(canvas, level, setHud);
    } catch (error) {
      console.error(error);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- WebGL support is only known once the canvas exists
      setFailed(true);
      return;
    }
    handleRef.current = handle;
    // Also fires when a phone rotates or its address bar slides away.
    const observer = new ResizeObserver(handle.resize);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      handle.cleanup();
      handleRef.current = null;
    };
  }, [level, run]);

  useEffect(() => {
    handleRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (ended) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape" && !event.repeat) setPaused((p) => !p);
    };
    const onLeave = () => {
      if (document.hidden) setPaused(true);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onLeave);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onLeave);
    };
  }, [ended]);

  const restart = useCallback(() => {
    setHud(INITIAL_HUD);
    setPaused(false);
    setRun((r) => r + 1);
  }, []);

  const shieldColor =
    hud.shield > 60 ? "bg-cyan-400" : hud.shield > 30 ? "bg-amber-400" : "bg-red-500";

  return (
    <div className="relative h-dvh w-full touch-none select-none overflow-hidden bg-black text-white [-webkit-touch-callout:none]">
      {/* A new canvas per run: a disposed WebGL context cannot be reused cleanly. */}
      <canvas key={run} ref={canvasRef} className="block h-full w-full" />

      {/* The panels sit in the corners and use no backdrop blur, which would
          make the browser re-filter the canvas on every frame. */}
      <div className="safe-inset pointer-events-none absolute z-10 tabular-nums [text-shadow:0_1px_4px_rgb(0_0_0/0.8)]">
        <div className="absolute left-4 top-4 sm:left-6 sm:top-6 short:left-4 short:top-3">
          <Label>{sector}</Label>
          <p className="text-2xl font-bold sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
            {formatScore(hud.score)}
          </p>
        </div>

        <button
          type="button"
          className="pointer-events-auto absolute right-4 top-4 rounded-lg border border-white/25 bg-black/40 px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors hover:border-white/60 pointer-coarse:min-h-11 sm:right-6 sm:top-6 short:right-4 short:top-3"
          onClick={(event) => {
            event.currentTarget.blur();
            setPaused(true);
          }}
          disabled={ended || paused}
        >
          Pause
        </button>

        <div className="absolute left-1/2 top-4 w-[38%] max-w-lg -translate-x-1/2 text-center max-sm:top-36 max-sm:w-[calc(100%-2rem)] sm:top-6 short:top-3">
          {hud.bossActive ? (
            <>
              <Label>Capital ship</Label>
              <div className="mt-1">
                <Bar value={hud.bossHealth / hud.bossMaxHealth} className="bg-pink-500" />
              </div>
            </>
          ) : hud.blackHoleActive ? (
            <>
              <Label>Hold out {hud.blackHoleRemaining.toFixed(1)}s</Label>
              <div className="mt-1">
                <Bar value={hud.suckProgress} className="bg-red-500" />
              </div>
              {hud.suckProgress > 0 && (
                <p className="mt-2 font-bold uppercase text-red-300">
                  {hud.boosters > 0 ? "Too close - boost now" : "Too close - steer away"}
                </p>
              )}
            </>
          ) : (
            <>
              <Label>Distance to {objective}</Label>
              <div className="mt-1">
                <Bar value={hud.progress} className="bg-white/80" />
              </div>
            </>
          )}
        </div>

        {hud.message && !paused && (
          <p
            role="status"
            className="absolute left-1/2 top-[20%] w-full -translate-x-1/2 px-4 text-center text-base max-sm:top-52 font-bold uppercase tracking-wide sm:text-xl short:top-16 short:w-1/2 short:text-sm"
          >
            {hud.message}
          </p>
        )}

        <div className="absolute bottom-4 left-4 w-40 sm:bottom-6 sm:left-6 sm:w-60 pointer-coarse:bottom-auto pointer-coarse:top-[4.75rem] pointer-coarse:w-36 short:left-4">
          <div className="mb-2 flex gap-1.5" aria-label={`${hud.lives} lives left`}>
            {[0, 1, 2].map((i) => (
              <svg key={i} viewBox="0 0 20 20" className={`h-5 w-5 ${i < hud.lives ? "fill-cyan-300" : "fill-white/15"}`}>
                <path d="M10 1l3 10 6 4v2l-6-1-3 3-3-3-6 1v-2l6-4z" />
              </svg>
            ))}
          </div>
          <div className="mb-1 flex justify-between text-sm font-bold">
            <Label>Shield</Label>
            <span>{Math.round(hud.shield)}</span>
          </div>
          <Bar value={hud.shield / 100} className={shieldColor} />
        </div>

        <div className="absolute bottom-4 right-4 w-40 space-y-2 sm:bottom-6 sm:right-6 sm:w-60 pointer-coarse:bottom-auto pointer-coarse:top-[4.75rem] pointer-coarse:w-36 short:right-4">
          <div className="flex items-center justify-between text-sm font-bold pointer-coarse:hidden">
            <Label>Boosters</Label>
            <span className={hud.boostTime > 0 ? "text-sky-300" : "text-amber-300"}>
              {hud.boostTime > 0
                ? `Active ${hud.boostTime.toFixed(1)}s`
                : `${hud.boosters} / ${MAX_BOOSTERS}`}
            </span>
          </div>
          {level.dash && (
            <div className="flex items-center justify-between text-sm font-bold pointer-coarse:hidden">
              <Label>Dash</Label>
              <span>{hud.dashCooldown > 0 ? `${hud.dashCooldown.toFixed(1)}s` : "Ready"}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm font-bold pointer-coarse:justify-end">
            <span className="pointer-coarse:hidden">
              <Label>Weapon</Label>
            </span>
            <span>{WEAPON_NAMES[hud.weaponLevel - 1]}</span>
          </div>
          {level.weaponHeat ? (
            <div>
              <Bar value={hud.heat / 100} className={hud.overheated ? "bg-red-500" : "bg-orange-400"} />
              {hud.overheated && (
                <p className="mt-1 text-right text-xs font-bold uppercase text-red-300">Overheated</p>
              )}
            </div>
          ) : (
            <Bar value={hud.weaponLevel / WEAPON_NAMES.length} className="bg-amber-300" />
          )}
        </div>
      </div>

      {!paused && !ended && !failed && (
        <TouchControls handleRef={handleRef} hud={hud} dash={level.dash} />
      )}

      {failed && (
        <Dialog title="WebGL unavailable" text="This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload the page.">
          <div className="mt-8">
            <Link href="/" className={SECONDARY}>Main menu</Link>
          </div>
        </Dialog>
      )}

      {hud.stageComplete && (
        <Dialog title={victoryTitle} text={victoryText} tone="text-cyan-300">
          <Results hud={hud} />
          <div className="mt-8 flex flex-wrap short:mt-4 justify-center gap-3">
            {next && (
              <Link href={next.href} className={PRIMARY}>{next.label}</Link>
            )}
            <button type="button" className={next ? SECONDARY : PRIMARY} onClick={restart}>
              Replay level
            </button>
            <Link href="/" className={SECONDARY}>Main menu</Link>
          </div>
        </Dialog>
      )}

      {hud.gameOver && !hud.stageComplete && (
        <Dialog title="Mission Failed" text="All ships lost." tone="text-red-400">
          <Results hud={hud} />
          <div className="mt-8 flex flex-wrap short:mt-4 justify-center gap-3">
            <button type="button" className={PRIMARY} onClick={restart}>Retry mission</button>
            <Link href="/" className={SECONDARY}>Main menu</Link>
          </div>
        </Dialog>
      )}

      {paused && !ended && (
        <Dialog title="Paused" text="Ready when you are, pilot.">
          <p className="mt-1 text-white/75 pointer-coarse:hidden">
            WASD or arrows to steer, F or J to fire, Space to boost
            {level.dash && ", Shift to dash"}.
          </p>
          <p className="mt-1 hidden text-white/75 pointer-coarse:block">
            Drag on the left to steer. Hold Fire on the right.
          </p>
          <div className="mt-8 flex flex-wrap short:mt-4 justify-center gap-3">
            <button type="button" className={PRIMARY} onClick={() => setPaused(false)}>Resume</button>
            <button type="button" className={SECONDARY} onClick={restart}>Restart level</button>
            <Link href="/" className={SECONDARY}>Main menu</Link>
          </div>
        </Dialog>
      )}
    </div>
  );
}
