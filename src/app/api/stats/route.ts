import { NextResponse } from "next/server";
import { ethers } from "ethers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function must(v: string | undefined, name: string) {
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

const ALCHEMY_HTTP_URL = must(process.env.ALCHEMY_HTTP_URL, "ALCHEMY_HTTP_URL");
const TOKEN_ADDRESS = must(process.env.TOKEN_ADDRESS, "TOKEN_ADDRESS");
const DEV_WALLET = must(process.env.DEV_WALLET, "DEV_WALLET");
const BURN_ADDRESS = must(process.env.BURN_ADDRESS, "BURN_ADDRESS");
const WETH_ADDRESS = must(process.env.WETH_ADDRESS, "WETH_ADDRESS");

const START_BLOCK = process.env.START_BLOCK ?? "0x0";
const TX_BASE = process.env.NEXT_PUBLIC_TX_BASE ?? "https://basescan.org/tx/";
const DEXSCREENER_PAIR =
  process.env.DEXSCREENER_PAIR ??
  "base/0x6b21208ac2c037afe097d69f5c52863df2ead29d5580d631e2094256183e3f45";

const BUY_SPENDERS = (process.env.BUY_SPENDERS ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

// ERC20 meta
const erc20Abi = [
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
];

// Transfer topic
const TRANSFER_TOPIC0 = ethers.id("Transfer(address,address,uint256)");

function hourKey(iso: string) {
  const d = new Date(iso);
  d.setMinutes(0, 0, 0);
  return d.toISOString();
}

function padTopicAddress(addr: string) {
  // topic is 32 bytes, left-padded
  return ethers.zeroPadValue(addr, 32).toLowerCase();
}

async function fetchWethUsd(): Promise<number> {
  // Use ETH price as a proxy for WETH on Base.
  const url =
    "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd";
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Price fetch failed: ${res.status}`);
  const j = await res.json();
  const price = Number(j?.ethereum?.usd ?? 0);
  return Number.isFinite(price) ? price : 0;
}

async function fetchTokenUsd(): Promise<number> {
  const url = `https://api.dexscreener.com/latest/dex/pairs/${DEXSCREENER_PAIR}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Dexscreener price failed: ${res.status}`);
  const j = await res.json();
  const price = Number(j?.pairs?.[0]?.priceUsd ?? 0);
  return Number.isFinite(price) ? price : 0;
}

function amountFromAlchemyTransfer(t: any, defaultDecimals = 18): number | null {
  // when alchemy gives decimal string
  if (t?.value !== undefined && t?.value !== null && t?.value !== "") {
    const v = Number(t.value);
    return Number.isFinite(v) ? v : 0;
  }

  // when alchemy gives rawContract
  const rc = t?.rawContract;
  if (!rc?.value) return null;

  const dec = Number(rc.decimal ?? defaultDecimals);
  try {
    const raw = BigInt(rc.value); // accepts "0x..." or decimal string
    const v = Number(ethers.formatUnits(raw, dec));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return null;
  }
}

// receipt fallback: decode Transfer logs value via log.data
async function amountFromReceiptTo(
  provider: ethers.JsonRpcProvider,
  txHash: string,
  tokenAddr: string,
  toAddr: string,
  decimals: number
): Promise<number> {
  const receipt = await provider.send("eth_getTransactionReceipt", [txHash]);
  if (!receipt?.logs?.length) return 0;

  const tokenLower = tokenAddr.toLowerCase();
  const toTopic = padTopicAddress(toAddr);

  for (const log of receipt.logs) {
    if ((log.address ?? "").toLowerCase() !== tokenLower) continue;
    const topics: string[] = log.topics ?? [];
    if ((topics[0] ?? "").toLowerCase() !== TRANSFER_TOPIC0.toLowerCase())
      continue;
    // topics[2] = to
    if ((topics[2] ?? "").toLowerCase() !== toTopic) continue;

    try {
      // ERC20 Transfer value is in data (32 bytes)
      const raw = BigInt(log.data);
      const v = Number(ethers.formatUnits(raw, decimals));
      return Number.isFinite(v) ? v : 0;
    } catch {
      // continue searching
    }
  }

  return 0;
}

export async function GET() {
  const provider = new ethers.JsonRpcProvider(ALCHEMY_HTTP_URL);

  const token = new ethers.Contract(TOKEN_ADDRESS, erc20Abi, provider);
  const [decRaw, symbol, wethUsd, tokenUsd] = await Promise.all([
    token.decimals().catch(() => 18),
    token.symbol().catch(() => "TOKEN"),
    fetchWethUsd().catch(() => 0),
    fetchTokenUsd().catch(() => 0),
  ]);
  const decimals = typeof decRaw === "bigint" ? Number(decRaw) : Number(decRaw);

  async function getTransfers(params: any) {
    const res = await provider.send("alchemy_getAssetTransfers", [
      {
        fromBlock: START_BLOCK,
        toBlock: "latest",
        category: ["erc20"],
        withMetadata: true,
        excludeZeroValue: true,
        maxCount: "0x3e8",
        ...params,
      },
    ]);
    return (res?.transfers ?? []) as any[];
  }

  // ---------- BURNS ----------
  const burnTransfersRaw = await getTransfers({
    toAddress: BURN_ADDRESS,
    contractAddresses: [TOKEN_ADDRESS],
  });

  // compute burn amounts robustly
  const burnAmounts = await Promise.all(
    burnTransfersRaw.map(async (t) => {
      const viaAlchemy = amountFromAlchemyTransfer(t, decimals);
      if (viaAlchemy !== null) return viaAlchemy;

      // fallback: receipt decoding (the fix for your "value: null")
      return await amountFromReceiptTo(
        provider,
        t.hash,
        TOKEN_ADDRESS,
        BURN_ADDRESS,
        decimals
      );
    })
  );

  const totalBurnedToken = burnAmounts.reduce((a, b) => a + (b ?? 0), 0);
  const totalBurnedUSD = totalBurnedToken * tokenUsd;

  const burns = burnTransfersRaw
    .map((t, i) => ({
      hash: t.hash,
      time: t.metadata?.blockTimestamp,
      value: (burnAmounts[i] ?? 0).toLocaleString(undefined, {
        maximumFractionDigits: 6,
      }),
      from: t.from,
      to: t.to,
      url: `${TX_BASE}${t.hash}`,
    }))
    .filter((x) => x.hash && x.time)
    .sort((a, b) => (a.time < b.time ? 1 : -1))
    .slice(0, 50);

  const lastBurn = burns[0]?.time ?? null;

  // ---------- BUYS (WETH spent) ----------
  const wethOutRaw = await getTransfers({
    fromAddress: DEV_WALLET,
    contractAddresses: [WETH_ADDRESS],
  });

  const buysFiltered = wethOutRaw.filter((t) => {
    if (!BUY_SPENDERS.length) return true;
    return BUY_SPENDERS.includes((t.to ?? "").toLowerCase());
  });

  const buyAmounts = buysFiltered.map((t) => amountFromAlchemyTransfer(t, 18) ?? 0);
  const totalSpentWETH = buyAmounts.reduce((a, b) => a + b, 0);
  const totalSpentUSD = totalSpentWETH * wethUsd;

  const buys = buysFiltered
    .map((t, i) => ({
      hash: t.hash,
      time: t.metadata?.blockTimestamp,
      value: (buyAmounts[i] ?? 0).toLocaleString(undefined, {
        maximumFractionDigits: 6,
      }),
      from: t.from,
      to: t.to,
      url: `${TX_BASE}${t.hash}`,
    }))
    .filter((x) => x.hash && x.time)
    .sort((a, b) => (a.time < b.time ? 1 : -1))
    .slice(0, 50);

  // ---------- CHART ----------
  const chartMap = new Map<
    string,
    { hour: string; burned: number; spent: number; burnsTx: number; buysTx: number }
  >();

  for (let i = 0; i < burnTransfersRaw.length; i++) {
    const ts = burnTransfersRaw[i]?.metadata?.blockTimestamp;
    if (!ts) continue;
    const k = hourKey(ts);
    const cur =
      chartMap.get(k) ?? { hour: k, burned: 0, spent: 0, burnsTx: 0, buysTx: 0 };
    cur.burned += burnAmounts[i] ?? 0;
    cur.burnsTx += 1;
    chartMap.set(k, cur);
  }

  for (let i = 0; i < buysFiltered.length; i++) {
    const ts = buysFiltered[i]?.metadata?.blockTimestamp;
    if (!ts) continue;
    const k = hourKey(ts);
    const cur =
      chartMap.get(k) ?? { hour: k, burned: 0, spent: 0, burnsTx: 0, buysTx: 0 };
    cur.spent += buyAmounts[i] ?? 0;
    cur.buysTx += 1;
    chartMap.set(k, cur);
  }

  const chart = Array.from(chartMap.values())
    .sort((a, b) => (a.hour > b.hour ? 1 : -1))
    .slice(-200);

  return NextResponse.json({
    meta: { symbol, decimals, wethUsd, tokenUsd },
    totals: {
      totalSpentWETH,
      totalSpentUSD,
      totalBurnedToken,
      totalBurnedUSD,
      totalBuyTxs: buysFiltered.length,
      totalBurnTxs: burnTransfersRaw.length,
      lastBurn,
    },
    buys,
    burns,
    chart,
  });
}
