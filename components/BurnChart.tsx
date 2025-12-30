"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

export default function BurnChart({
  data,
}: {
  data: { hour: string; burned: number; spent: number }[];
}) {
  return (
    <div className="h-[320px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="burnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(84,38,170,0.6)" />
              <stop offset="100%" stopColor="rgba(84,38,170,0.05)" />
            </linearGradient>
            <linearGradient id="spentGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.04)" />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="4 4" stroke="rgba(255,255,255,0.08)" />

          <XAxis
            dataKey="hour"
            tickFormatter={(v) => new Date(v).toLocaleString()}
            stroke="rgba(255,255,255,0.45)"
            tick={{ fontSize: 10 }}
          />
          <YAxis stroke="rgba(255,255,255,0.45)" tick={{ fontSize: 10 }} />

          <Tooltip
            contentStyle={{
              background: "rgba(15,12,24,0.95)",
              border: "1px solid rgba(84,38,170,0.25)",
              borderRadius: 12,
              color: "white",
            }}
            labelFormatter={(v) => new Date(String(v)).toLocaleString()}
          />

          <Area
            type="monotone"
            dataKey="burned"
            stroke="rgba(84,38,170,0.95)"
            fill="url(#burnGrad)"
            strokeWidth={2}
            dot={false}
          />
          <Area
            type="monotone"
            dataKey="spent"
            stroke="rgba(255,255,255,0.6)"
            fill="url(#spentGrad)"
            strokeWidth={2}
            dot={false}
          />

          <Line type="monotone" dataKey="burned" stroke="rgba(84,38,170,0.95)" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="spent" stroke="rgba(255,255,255,0.6)" strokeWidth={2} dot={false} strokeDasharray="4 6" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
