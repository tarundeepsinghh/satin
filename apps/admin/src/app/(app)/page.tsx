"use client";

import { OPEN_ORDER_STATUSES } from "@satin/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { date, Empty, money, PageHeader, Stat, StatusBadge, todayIso } from "@/components/kit";
import { useMe } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import type { CalendarData, OrderListItem, Paged, ReportSummary } from "@/lib/types";

const iso = (d: Date) => format(d, "yyyy-MM-dd");

function dueLabel(day: string) {
  const n = differenceInCalendarDays(parseISO(day), new Date());
  if (n < 0) return { text: `${-n}d overdue`, tone: "text-destructive" };
  if (n === 0) return { text: "Today", tone: "text-destructive" };
  if (n === 1) return { text: "Tomorrow", tone: "text-amber-700" };
  return { text: `In ${n} days`, tone: n <= 3 ? "text-amber-700" : "text-muted-foreground" };
}

export default function Dashboard() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const now = new Date();
  const month = { from: iso(startOfMonth(now)), to: iso(endOfMonth(now)) };
  const span = { from: iso(addDays(now, -30)), to: iso(addDays(now, 14)) };

  const summary = useQuery({ queryKey: ["reports", month], queryFn: () => api.get<ReportSummary>(`/reports/summary${qs(month)}`) });
  const cal = useQuery({ queryKey: ["calendar", span], queryFn: () => api.get<CalendarData>(`/orders/calendar${qs(span)}`) });
  const recent = useQuery({ queryKey: ["orders", { pageSize: 6 }], queryFn: () => api.get<Paged<OrderListItem>>(`/orders${qs({ pageSize: 6 })}`) });

  const done = useMutation({
    mutationFn: (id: string) => api.patch(`/reminders/${id}/done`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar"] }),
  });

  const today = todayIso();
  const upcoming = (cal.data?.orders ?? [])
    .filter((o) => o.deliveryDate && OPEN_ORDER_STATUSES.includes(o.status))
    .sort((a, b) => a.deliveryDate!.localeCompare(b.deliveryDate!));
  const reminders = (cal.data?.reminders ?? []).filter((r) => !r.doneAt && r.remindOn <= iso(addDays(now, 7))).sort((a, b) => a.remindOn.localeCompare(b.remindOn));
  const s = summary.data;
  const inr = (rows?: { currency: string; amount?: number; due?: number }[]) => rows?.find((r) => r.currency === "INR");
  const openCount = s?.orders.byStatus.filter((b) => OPEN_ORDER_STATUSES.includes(b.status)).reduce((a, b) => a + b.count, 0);

  return (
    <>
      <PageHeader
        title={`Good ${now.getHours() < 12 ? "morning" : now.getHours() < 17 ? "afternoon" : "evening"}${me ? `, ${me.name.split(" ")[0]}` : ""}`}
        description={format(now, "EEEE, d MMMM")}
        actions={
          <Button render={<Link href="/orders/new/" />}>
            <Plus /> New order
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {s ? (
          <>
            <Stat label="Received this month" value={money(inr(s.revenue.byCurrency)?.amount ?? 0)} hint={s.revenue.byCurrency.length > 1 ? "+ other currencies in Reports" : undefined} />
            <Stat label="Orders this month" value={s.orders.count} hint={`${openCount ?? 0} still open`} />
            <Stat label="Due in 14 days" value={upcoming.filter((o) => o.deliveryDate! >= today).length} hint={`${upcoming.filter((o) => o.deliveryDate! < today).length} overdue`} tone={upcoming.some((o) => o.deliveryDate! < today) ? "warn" : undefined} />
            <Stat label="To collect" value={money(inr(s.receivables)?.due ?? 0)} hint="Balance on open orders" />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="font-heading text-xl text-primary">Deliveries coming up</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {cal.isLoading && <Skeleton className="h-40" />}
            {cal.data && upcoming.length === 0 && <Empty title="Nothing due in the next two weeks" />}
            {upcoming.map((o) => {
              const due = dueLabel(o.deliveryDate!);
              return (
                <Link key={o.id} href={`/orders/view/?id=${o.id}`} className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted">
                  <div className="w-16 shrink-0 text-center">
                    <p className="font-heading text-2xl leading-none text-primary">{format(parseISO(o.deliveryDate!), "d")}</p>
                    <p className="text-[11px] text-muted-foreground uppercase">{format(parseISO(o.deliveryDate!), "MMM")}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {o.number} · {o.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {o.customerName} · {money(o.paid, o.currency)} of {money(o.total, o.currency)} paid
                    </p>
                  </div>
                  <div className="hidden text-right sm:block">
                    <StatusBadge status={o.status} />
                    <p className={`mt-1 text-xs ${due.tone}`}>{due.text}</p>
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-heading text-xl text-primary">Reminders</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {cal.data && reminders.length === 0 && <p className="text-sm text-muted-foreground">No reminders this week.</p>}
            {reminders.map((r) => {
              const due = dueLabel(r.remindOn);
              return (
                <div key={r.id} className="flex items-start gap-3 rounded-lg border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{r.title}</p>
                    <p className={`text-xs ${due.tone}`}>
                      {due.text} · {date(r.remindOn, "d MMM")}
                      {r.orderId && (
                        <>
                          {" · "}
                          <Link className="underline" href={`/orders/view/?id=${r.orderId}`}>
                            {r.orderNumber ?? "Order"}
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <Button size="icon" variant="outline" aria-label="Mark done" onClick={() => done.mutate(r.id)}>
                    <Check />
                  </Button>
                </div>
              );
            })}
            <Button variant="link" className="justify-self-start px-0" render={<Link href="/calendar/" />}>
              Open calendar →
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="font-heading text-xl text-primary">Latest orders</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1">
          {recent.data?.items.length === 0 && (
            <Empty title="No orders yet">
              <Link className="underline" href="/orders/new/">
                Create the first one
              </Link>
            </Empty>
          )}
          {recent.data?.items.map((o) => (
            <Link key={o.id} href={`/orders/view/?id=${o.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg px-2 py-2 hover:bg-muted sm:grid-cols-[110px_1fr_140px_120px]">
              <span className="text-sm font-medium">{o.number}</span>
              <span className="truncate text-sm max-sm:order-3 max-sm:col-span-2 max-sm:text-xs max-sm:text-muted-foreground">
                {o.title} · {o.customerName}
              </span>
              <span className="text-sm sm:text-right">{money(o.total, o.currency)}</span>
              <span className="hidden sm:block sm:text-right">
                <StatusBadge status={o.status} />
              </span>
            </Link>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
