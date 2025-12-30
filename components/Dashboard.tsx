"use client";

import { useEffect, useMemo, useState } from "react";
import BurnChart from "./BurnChart";

type Api = {
  meta: { symbol: string; decimals: number; wethUsd: number; tokenUsd: number };
  totals: {
    totalSpentWETH: number;
    totalSpentUSD: number;
    totalBurnedToken: number;
    totalBurnedUSD: number;
    totalBuyTxs: number;
    totalBurnTxs: number;
    lastBurn: string | null;
  };
  buys: { hash: string; time: string; value: string; from: string; to: string }[];
  burns: { hash: string; time: string; value: string; from: string; to: string }[];
  chart: { hour: string; burned: number; spent: number; burnsTx: number; buysTx: number }[];
};

const TX_BASE = process.env.NEXT_PUBLIC_TX_BASE ?? "https://basescan.org/tx/";

function fmt(n: number, digits = 6) {
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function timeAgo(iso: string | null) {
  if (!iso) return "-";
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `about ${hrs} hours ago`;
  const days = Math.floor(hrs / 24);
  return `about ${days} days ago`;
}

function cardClass() {
  return "rounded-2xl border border-white/5 bg-gradient-to-b from-[#151228] via-[#100d1f] to-[#0b0914] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.45),0_1px_0_rgba(255,255,255,0.03)] backdrop-blur";
}

export default function Dashboard() {
  const [data, setData] = useState<Api | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    try {
      setLoading(true);
      setErr(null);
      const r = await fetch("/api/stats", { cache: "no-store" });
      if (!r.ok) throw new Error(await r.text());
      const j = (await r.json()) as Api;
      setData(j);
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }

  // Auto-refresh every 10 seconds
  useEffect(() => {
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, []);

  const symbol = data?.meta?.symbol ?? "TOKEN";

  const cards = useMemo(() => {
    return [
      {
        title: "Total WETH Spent",
        value: data ? `${fmt(data.totals.totalSpentWETH, 6)} WETH` : "-",
        usd: data ? `≈ $${fmt(data.totals.totalSpentUSD, 2)}` : "",
        sub: data ? `${data.totals.totalBuyTxs} buy txs` : "",
      },
      {
        title: "Tokens Burned",
        value: data ? `${fmt(data.totals.totalBurnedToken, 2)} ${symbol}` : "-",
        usd:
          data && data.meta.tokenUsd
            ? `≈ $${fmt(data.totals.totalBurnedUSD, 2)}`
            : "",
        sub: data ? `${data.totals.totalBurnTxs} burns` : "",
      },
      {
        title: "Burn Transactions",
        value: data ? `${data.totals.totalBurnTxs}` : "-",
        sub: "Completed burns",
      },
      {
        title: "Last Burn",
        value: data ? timeAgo(data.totals.lastBurn) : "-",
        sub: "Most recent transaction",
      },
    ];
  }, [data, symbol]);

  return (
    <div className="space-y-8">
      {err && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          Error loading stats: {err}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-300">
        <div className="flex items-center gap-2 rounded-full border border-white/5 bg-white/5 px-3 py-1">
          <span className="relative flex h-2.5 w-2.5 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#6f42e6]/50" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-[#6f42e6]" />
          </span>
          Auto-refreshing every 10s
        </div>
        {loading && <span className="text-xs text-purple-200">Updating now...</span>}
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {cards.map((c) => (
          <div key={c.title} className={cardClass()}>
            <div className="text-sm text-zinc-300">{c.title}</div>

            <div className="mt-2 text-2xl font-semibold text-white">{c.value}</div>

            {c.usd && <div className="mt-1 text-sm text-zinc-200">{c.usd}</div>}

            <div className="mt-2 text-xs text-zinc-400">{c.sub}</div>

            <div className="mt-4 flex items-center justify-between">
              <div className="h-1 w-16 rounded-full bg-gradient-to-r from-[#5426aa] to-[#6f42e6]" />
              <div className="text-xs text-zinc-500">{loading ? "Updating..." : "Live"}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className={cardClass()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold">Burns Over Time (Hourly)</div>
            <div className="text-xs text-zinc-400">Purple = burned, White = WETH spent</div>
          </div>

          <button
            onClick={load}
            className="rounded-xl bg-gradient-to-r from-[#5426aa] to-[#6f42e6] px-4 py-2 text-sm font-medium text-white shadow-lg shadow-[#5426aa]/30 transition hover:opacity-95"
          >
            Refresh
          </button>
        </div>

        <BurnChart data={data?.chart ?? []} />
      </div>

      {/* Lists */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TxList title="Recent Buys (WETH spent)" rows={data?.buys ?? []} rightLabel="WETH" />
        <TxList title="Recent Burns" rows={data?.burns ?? []} rightLabel={symbol} />
      </div>
    </div>
  );
}

function TxList({
  title,
  rows,
  rightLabel,
}: {
  title: string;
  rows: { hash: string; time: string; value: string }[];
  rightLabel: string;
}) {
  return (
    <div className={cardClass()}>
      <div className="mb-4 flex items-center justify-between">
        <div className="text-lg font-semibold">{title}</div>
        <div className="text-xs text-purple-200/80">{rightLabel}</div>
      </div>

      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="text-sm text-zinc-400">No data yet.</div>
        ) : (
          rows.slice(0, 10).map((r) => (
            <a
              key={r.hash}
              href={`${TX_BASE}${r.hash}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3 transition hover:border-[#6f42e6]/50 hover:bg-white/[0.04]"
            >
              <div>
                <div className="text-sm font-medium text-white">
                  {r.hash.slice(0, 10)}...{r.hash.slice(-8)}
                </div>
                <div className="text-xs text-zinc-400">{new Date(r.time).toLocaleString()}</div>
              </div>
              <div className="text-sm font-semibold text-purple-200">
                {r.value} {rightLabel}
              </div>
            </a>
          ))
        )}
      </div>
    </div>
  );
}
