import Link from "next/link";

const CONTROLS = [
  ["WASD / Arrows", "Steer"],
  ["F or J", "Fire"],
  ["Space", "Boost through anything"],
  ["Shift", "Dash (Sector 2)"],
  ["Esc", "Pause"],
];

const TOUCH_CONTROLS = [
  ["Left side", "Drag to steer"],
  ["Fire", "Hold to shoot"],
  ["Boost", "Fly through anything"],
  ["Dash", "Quick dodge (Sector 2)"],
];

function ControlList({
  controls,
  className,
}: {
  controls: string[][];
  className: string;
}) {
  return (
    <dl className={`mt-14 flex-wrap short:mt-6 gap-x-10 gap-y-4 text-sm ${className}`}>
      {controls.map(([key, action]) => (
        <div key={key}>
          <dt className="font-bold text-white">{key}</dt>
          <dd className="text-white/65">{action}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Home() {
  return (
    <div className="starfield flex flex-1 items-center">
      <main className="relative z-10 mx-auto w-full max-w-5xl px-6 py-16 short:py-6">
        <h1
          className="text-5xl font-black uppercase leading-none text-white sm:text-8xl short:text-5xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Galactic
          <br />
          Ruin
        </h1>
        <p className="mt-6 max-w-md text-lg short:mt-3 short:text-base text-white/80">
          Fight through the debris of a collapsed star system, bring down the
          capital ship, and outrun a black hole.
        </p>
        <Link
          href="/game"
          className="mt-8 inline-block short:mt-4 rounded-lg bg-cyan-400 px-10 py-4 text-base font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Launch
        </Link>
        <ControlList controls={CONTROLS} className="flex pointer-coarse:hidden" />
        <ControlList controls={TOUCH_CONTROLS} className="hidden pointer-coarse:flex" />
      </main>
    </div>
  );
}
