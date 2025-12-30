import Image from "next/image";
import Link from "next/link";
import Dashboard from "../../components/Dashboard";

const DEX_URL = process.env.NEXT_PUBLIC_DEX_URL ?? "#";
const X_URL = process.env.NEXT_PUBLIC_X_URL ?? "#";

export default function Page() {
  return (
    <main className="min-h-screen text-white">
      {/* Background */}
      <div className="fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[#0b0914]" />
        <div className="absolute inset-0 bg-[radial-gradient(900px_circle_at_15%_20%,rgba(84,38,170,0.35),transparent_55%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(700px_circle_at_90%_10%,rgba(111,66,230,0.28),transparent_50%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(84,38,170,0.15),rgba(12,10,20,0.4),rgba(17,14,24,0.9))]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(255,255,255,0.06),transparent_35%)]" />
      </div>

      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 overflow-hidden rounded-full shadow-[0_15px_45px_rgba(84,38,170,0.45)]">
              <Image
                src="/logo.png"
                alt="Clankerball logo"
                width={64}
                height={64}
                className="h-full w-full object-cover"
                priority
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-purple-200/80">
                Clankerball
              </p>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">
                Buyback & Burn Command
              </h1>
              <p className="mt-1 text-sm text-zinc-300">
                Live updates on burns, buys and WETH spend.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={DEX_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-purple-300/30 bg-purple-600/20 px-4 py-2 text-sm font-semibold text-purple-100 shadow-[0_10px_35px_rgba(84,38,170,0.3)] transition hover:border-purple-200/60 hover:bg-purple-600/30"
            >
              View on DEX
            </Link>
            <Link
              href={X_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition hover:border-white/30 hover:bg-white/10"
            >
              Follow on X
            </Link>
          </div>
        </div>

        <Dashboard />
      </div>
    </main>
  );
}
