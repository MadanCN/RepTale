"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { fontSize: 11, fill: "#6b7280" };

export function BarSeries({ data, x, y, height = 180, label }: { data: Record<string, unknown>[]; x: string; y: string; height?: number; label: string }) {
  return (
    <div style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eee" />
          <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip cursor={{ fill: "#f7f6f2" }} contentStyle={{ borderRadius: 10, border: "1px solid #e7e5df", fontSize: 12 }} />
          <Bar dataKey={y} fill="#ff5a1f" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LineSeries({ data, x, y, unit, height = 160, label }: { data: Record<string, unknown>[]; x: string; y: string; unit?: string; height?: number; label: string }) {
  return (
    <div style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eee" />
          <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={false} />
          <YAxis tick={axis} tickLine={false} axisLine={false} domain={["auto", "auto"]} unit={unit} width={56} />
          <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e7e5df", fontSize: 12 }} formatter={(v) => [`${v}${unit ?? ""}`, ""]} />
          <Line type="monotone" dataKey={y} stroke="#0f1115" strokeWidth={2.5} dot={{ r: 3, fill: "#ff5a1f", stroke: "#ff5a1f" }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
