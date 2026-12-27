"use client";

import { useRef, useState, type PointerEvent, type RefObject } from "react";
import type { GameHandle, HudState } from "./gameCore";

/** How far the thumb travels for full speed, in CSS pixels. */
const STICK_RADIUS = 52;
const DEAD_ZONE = 0.12;

const BUTTON =
  "pointer-events-auto absolute flex touch-none flex-col items-center justify-center rounded-full border-2 text-xs font-bold uppercase text-white active:brightness-150";

type Props = {
  handleRef: RefObject<GameHandle | null>;
  hud: HudState;
  dash: boolean;
};

/** On-screen stick and buttons. Only shown when the main pointer is a finger. */
export default function TouchControls({ handleRef, hud, dash }: Props) {
  const pointer = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const knobRef = useRef<HTMLDivElement | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number } | null>(null);

  function startSteering(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== null) return;
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    // The stick appears wherever the thumb lands.
    origin.current = { x: event.clientX, y: event.clientY };
    setStick(origin.current);
  }

  function steer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId !== pointer.current) return;
    const dx = event.clientX - origin.current.x;
    const dy = event.clientY - origin.current.y;
    const distance = Math.hypot(dx, dy);
    const limit = distance > STICK_RADIUS ? STICK_RADIUS / distance : 1;
    const x = (dx * limit) / STICK_RADIUS;
    const y = (dy * limit) / STICK_RADIUS;
    const active = Math.hypot(x, y) > DEAD_ZONE;
    handleRef.current?.steer(active ? x : 0, active ? -y : 0);
    // Moved directly, so dragging does not re-render React on every event.
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx * limit}px, ${dy * limit}px)`;
    }
  }

  function stopSteering(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    setStick(null);
    handleRef.current?.steer(0, 0);
  }

  const stopFiring = () => handleRef.current?.setFiring(false);
  const boosting = hud.boostTime > 0;

  return (
    <div className="hidden pointer-coarse:block">
      <div
        data-testid="steer-zone"
        className="absolute bottom-0 left-0 top-36 z-10 w-1/2 touch-none"
        onPointerDown={startSteering}
        onPointerMove={steer}
        onPointerUp={stopSteering}
        onPointerCancel={stopSteering}
      />
      {stick ? (
        <div
          key="active"
          className="pointer-events-none fixed z-10 -ml-13 -mt-13 flex h-26 w-26 items-center justify-center rounded-full border-2 border-white/40 bg-white/10"
          style={{ left: stick.x, top: stick.y }}
        >
          <div ref={knobRef} className="h-12 w-12 rounded-full bg-white/60" />
        </div>
      ) : (
        <div key="idle" className="safe-inset pointer-events-none absolute z-10">
          <div className="absolute bottom-8 left-8 flex h-26 w-26 items-center justify-center rounded-full border-2 border-white/25 text-xs font-bold uppercase text-white/70 short:bottom-5">
            Steer
          </div>
        </div>
      )}

      <div className="safe-inset pointer-events-none absolute z-10">
        <button
          type="button"
          className={`${BUTTON} bottom-6 right-5 h-22 w-22 text-sm short:bottom-4 ${
            hud.overheated ? "border-red-400 bg-red-500/40" : "border-cyan-300 bg-cyan-500/30"
          }`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            handleRef.current?.setFiring(true);
          }}
          onPointerUp={stopFiring}
          onPointerCancel={stopFiring}
          onContextMenu={(event) => event.preventDefault()}
        >
          {hud.overheated ? "Hot" : "Fire"}
        </button>
        <button
          type="button"
          className={`${BUTTON} bottom-32 right-4 h-17 w-17 short:bottom-4 short:right-32 ${
            boosting
              ? "border-sky-300 bg-sky-500/50"
              : hud.boosters > 0
                ? "border-amber-300 bg-amber-500/35"
                : "border-white/25 bg-white/5 text-white/50"
          }`}
          onPointerDown={() => handleRef.current?.boost()}
        >
          Boost
          <span className="text-sm">
            {boosting ? `${hud.boostTime.toFixed(1)}s` : hud.boosters}
          </span>
        </button>
        {dash && (
          <button
            type="button"
            className={`${BUTTON} bottom-8 right-32 h-15 w-15 short:bottom-28 short:right-9 ${
              hud.dashCooldown > 0
                ? "border-white/25 bg-white/5 text-white/50"
                : "border-white/70 bg-white/15"
            }`}
            onPointerDown={() => handleRef.current?.dash()}
          >
            Dash
          </button>
        )}
      </div>
    </div>
  );
}
