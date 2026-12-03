"use client";

import { PAYMENT_METHOD_LABELS } from "@satin/shared";
import { useQuery } from "@tanstack/react-query";
import { endOfMonth, format, parseISO, startOfMonth, subMonths } from "date-fns";
import { Download } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Empty, money, PageHeader, Stat, StatusBadge } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { API_URL, api, qs } from "@/lib/api";
import type { ReportSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

// Validated pair (light surface): rose for money in, ochre for money out.
const IN = "#b04a66";
const OUT = "#a07a10";
const iso = (d: Date) => format(d, "yyyy-MM-dd");

function presets() {
  const now = new Date();
  const fyStart = new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1); // Indian FY: April–March
  return [
    { key: "month", label: "This month", from: iso(startOfMonth(now)), to: iso(endOfMonth(now)) },
    { key: "last", label: "Last month", from: iso(startOfMonth(subMonths(now, 1))), to: iso(endOfMonth(subMonths(now, 1))) },
    { key: "6m", label: "Last 6 months", from: iso(startOfMonth(subMonths(now, 5))), to: iso(endOfMonth(now)) },
    { key: "fy", label: `FY ${format(fyStart, "yy")}–${Number(format(fyStart, "yy")) + 1}`, from: iso(fyStart), to: iso(endOfMonth(now)) },
  ];
}

const compact = (minor: number) => {
  const r = minor / 100;
  if (Math.abs(r) >= 1e7) return `₹${(r / 1e7).toFixed(1)}Cr`;
  if (Math.abs(r) >= 1e5) return `₹${(r / 1e5).toFixed(1)}L`;
  if (Math.abs(r) >= 1e3) return `₹${(r / 1e3).toFixed(0)}k`;
  return `₹${r}`;
};

export default function ReportsPage() {
  const all = presets();
  const [range, setRange] = useState({ from: all[2].from, to: all[2].to });
  const { data: s, isLoading } = useQuery({ queryKey: ["reports", range], queryFn: () => api.get<ReportSummary>(`/reports/summary${qs(range)}`) });
  const [table, setTable] = useState(false);

  async function downloadCsv() {
    const res = await fetch(`${API_URL}/reports/orders.csv${qs(range)}`, { credentials: "include" });
    if (!res.ok) return toast.error("Couldn't download the CSV");
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `satin-orders-${range.from}-to-${range.to}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  const p = s?.profitInr;
  const months = s?.byMonth.map((m) => ({ ...m, label: format(parseISO(`${m.month}-01`), "MMM yy"), spent: m.costs + m.wages })) ?? [];
  const maxCat = Math.max(1, ...(s?.costs.byCategory.map((c) => c.amount) ?? [1]));

  return (
    <>
      <PageHeader
        title="Reports"
        description="Takings, costs, karigar wages and profit. Profit uses ₹ orders; other currencies are listed separately."
        actions={
          <Button variant="outline" onClick={downloadCsv}>
            <Download /> Orders CSV
          </Button>
        }
      />

      {/* Filters: one row above everything */}
      <div className="mb-6 flex flex-wrap items-end gap-2">
        {all.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange({ from: r.from, to: r.to })}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors",
              range.from === r.from && range.to === r.to ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {r.label}
          </button>
        ))}
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Input type="date" className="h-7 w-auto text-xs" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))} aria-label="From" />
          to
          <Input type="date" className="h-7 w-auto text-xs" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))} aria-label="To" />
        </div>
      </div>

      {isLoading || !s || !p ? (
        <Skeleton className="h-[60vh] rounded-xl" />
      ) : (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Stat label="Received (₹)" value={money(s.revenue.byCurrency.find((r) => r.currency === "INR")?.amount ?? 0)} hint={`${s.revenue.byCurrency.find((r) => r.currency === "INR")?.count ?? 0} payments`} />
            <Stat label="Orders booked (₹)" value={money(p.orderValue)} hint={`${s.orders.count} orders in range`} />
            <Stat label="Material & making" value={money(p.directCosts)} hint="Costs on these orders" />
            <Stat label="Karigar labour" value={money(p.labour)} hint="Work on these orders" />
            <Stat label="Overheads" value={money(p.overheads)} hint="Not tied to an order" />
            <Stat label="Net profit" value={money(p.net)} tone={p.net >= 0 ? "good" : "warn"} hint={`Gross margin ${money(p.grossMargin)}`} />
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="font-heading text-xl text-primary">Money in vs money out, by month</CardTitle>
              <Button variant="link" size="sm" onClick={() => setTable((t) => !t)}>
                {table ? "Show chart" : "Show as table"}
              </Button>
            </CardHeader>
            <CardContent>
              {months.length === 0 ? (
                <Empty title="Nothing recorded in this range" />
              ) : table ? (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-1 font-normal">Month</th>
                      <th className="py-1 text-right font-normal">Received</th>
                      <th className="py-1 text-right font-normal">Costs</th>
                      <th className="py-1 text-right font-normal">Karigar</th>
                      <th className="py-1 text-right font-normal">Left over</th>
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((m) => (
                      <tr key={m.month} className="border-t">
                        <td className="py-1.5">{m.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(m.revenue)}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(m.costs)}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(m.wages)}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(m.revenue - m.spent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                      <YAxis tickFormatter={compact} tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                      <Tooltip
                        cursor={{ fill: "var(--muted)" }}
                        formatter={(v, name) => [money(Number(v)), name]}
                        contentStyle={{ borderRadius: 8, borderColor: "var(--border)", fontSize: 12, color: "var(--foreground)" }}
                      />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--foreground)" }} formatter={(v) => <span style={{ color: "var(--foreground)" }}>{v}</span>} />
                      <Bar dataKey="revenue" name="Received" fill={IN} radius={[4, 4, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="spent" name="Costs + karigar" fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="font-heading text-xl text-primary">Where the money went</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2.5">
                {s.costs.byCategory.length === 0 && <p className="text-sm text-muted-foreground">No costs in this range.</p>}
                {s.costs.byCategory.map((c) => (
                  <div key={c.category} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-sm">
                    <span>{c.label}</span>
                    <span className="h-2 rounded-full bg-muted">
                      <span className="block h-2 rounded-full" style={{ width: `${Math.max(2, (c.amount / maxCat) * 100)}%`, background: IN }} />
                    </span>
                    <span className="w-24 text-right tabular-nums">{money(c.amount)}</span>
                  </div>
                ))}
                <div className="mt-2 grid grid-cols-2 gap-2 border-t pt-3 text-sm">
                  <span className="text-muted-foreground">Karigar wages earned</span>
                  <span className="text-right tabular-nums">{money(s.wages.earned)}</span>
                  <span className="text-muted-foreground">Karigar wages paid</span>
                  <span className="text-right tabular-nums">{money(s.wages.paid)}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="font-heading text-xl text-primary">Orders & collections</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  {s.orders.byStatus.map((b) => (
                    <span key={b.status} className="flex items-center gap-1.5">
                      <StatusBadge status={b.status} /> <span className="tabular-nums">{b.count}</span>
                    </span>
                  ))}
                  {s.orders.byStatus.length === 0 && <span className="text-muted-foreground">No orders in this range.</span>}
                </div>
                <div>
                  <p className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">Received by method</p>
                  {s.revenue.byMethod.length === 0 && <p className="text-muted-foreground">Nothing received.</p>}
                  {s.revenue.byMethod.map((m) => (
                    <p key={`${m.method}-${m.currency}`} className="flex justify-between py-0.5">
                      {PAYMENT_METHOD_LABELS[m.method]} <span className="tabular-nums">{money(m.amount, m.currency)}</span>
                    </p>
                  ))}
                </div>
                {s.revenue.byCurrency.filter((r) => r.currency !== "INR").length > 0 && (
                  <div>
                    <p className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">Other currencies received</p>
                    {s.revenue.byCurrency
                      .filter((r) => r.currency !== "INR")
                      .map((r) => (
                        <p key={r.currency} className="flex justify-between py-0.5">
                          {r.currency} <span className="tabular-nums">{money(r.amount, r.currency)}</span>
                        </p>
                      ))}
                  </div>
                )}
                <div>
                  <p className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">Still to collect (all open orders)</p>
                  {s.receivables.length === 0 && <p className="text-muted-foreground">Nothing outstanding.</p>}
                  {s.receivables.map((r) => (
                    <p key={r.currency} className="flex justify-between py-0.5">
                      {r.currency} <span className="font-medium tabular-nums text-amber-700">{money(r.due, r.currency)}</span>
                    </p>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="font-heading text-xl text-primary">Best-selling designs</CardTitle>
            </CardHeader>
            <CardContent>
              {s.topDesigns.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pieces sold in this range.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-1 font-normal">Design</th>
                      <th className="py-1 text-right font-normal">Pieces</th>
                      <th className="py-1 text-right font-normal">Booked (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.topDesigns.map((d) => (
                      <tr key={d.name} className="border-t">
                        <td className="py-1.5">{d.name}</td>
                        <td className="py-1.5 text-right tabular-nums">{d.qty}</td>
                        <td className="py-1.5 text-right tabular-nums">{money(d.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
