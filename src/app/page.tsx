import Link from "next/link";

export default function Home() {
  return (
    <div className="starfield flex flex-1 items-center justify-center">
      <main className="relative z-10 flex w-full max-w-4xl flex-col items-center gap-8 px-6 py-20 text-center">
        <div className="flex flex-col items-center gap-4">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/50">
            Deep Space Transmission // Sector 7-G
          </p>
          <h1
            className="text-4xl font-black uppercase tracking-[0.2em] text-transparent sm:text-5xl"
            style={{
              fontFamily: "var(--font-display)",
              backgroundImage:
                "linear-gradient(120deg, var(--purple), var(--cyan))",
              WebkitBackgroundClip: "text",
              animation: "title-pulse 4s ease-in-out infinite",
            }}
          >
            Stellar Drift
          </h1>
          <p className="max-w-lg text-sm text-white/60 sm:text-base">
            Navigate through the debris field of a collapsed star system. 
            Locate the distress beacon and chart a course to safety.
          </p>
        </div>

        <Link
          href="/game"
          className="group inline-flex items-center justify-center rounded-full border border-blue-400/60 px-8 py-3 text-sm font-semibold uppercase tracking-[0.25em] text-blue-200 shadow-[0_0_16px_rgba(79,195,247,0.3)] transition hover:border-blue-300 hover:text-white hover:shadow-[0_0_24px_rgba(79,195,247,0.5)]"
        >
          Engage Thrusters
        </Link>

        <footer className="text-xs uppercase tracking-[0.2em] text-white/40 sm:text-sm">
          WASD / Arrow Keys for navigation&nbsp;&nbsp;|&nbsp;&nbsp;Space to fire
        </footer>
      </main>
    </div>
  );
}
