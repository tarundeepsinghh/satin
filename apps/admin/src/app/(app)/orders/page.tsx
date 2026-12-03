"use client";

import { ORDER_STATUS_LABELS, ORDER_STATUSES, type OrderStatus } from "@satin/shared";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { date, Empty, money, PageHeader, StatusBadge } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, qs } from "@/lib/api";
import type { OrderListItem, Paged } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;

export default function OrdersPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = { q: term, status, page, pageSize: PAGE_SIZE };
  const { data, isLoading } = useQuery({
    queryKey: ["orders", params],
    queryFn: () => api.get<Paged<OrderListItem>>(`/orders${qs(params)}`),
    placeholderData: (prev) => prev,
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <>
      <PageHeader
        title="Orders"
        description={data ? `${data.total} order${data.total === 1 ? "" : "s"}` : undefined}
        actions={
          <Button render={<Link href="/orders/new/" />}>
            <Plus /> New order
          </Button>
        }
      />

      <div className="mb-4 grid gap-3">
        <div className="relative max-w-sm">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search order no., title or customer" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
          {(["", ...ORDER_STATUSES] as const).map((s) => (
            <button
              key={s || "all"}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
                status === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {s ? ORDER_STATUS_LABELS[s] : "All"}
            </button>
          ))}
        </div>
      </div>

      {isLoading && <Skeleton className="h-64 rounded-xl" />}
      {data && data.items.length === 0 && (
        <Empty title={term || status ? "No orders match" : "No orders yet"}>
          {!term && !status && (
            <Link className="underline" href="/orders/new/">
              Create the first order
            </Link>
          )}
        </Empty>
      )}

      {data && data.items.length > 0 && (
        <>
          {/* Phones: cards */}
          <div className="grid gap-2 md:hidden">
            {data.items.map((o) => (
              <Link key={o.id} href={`/orders/view/?id=${o.id}`} className="rounded-xl border bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{o.number}</span>
                  <StatusBadge status={o.status} />
                </div>
                <p className="mt-1 truncate text-sm">{o.title}</p>
                <p className="text-xs text-muted-foreground">
                  {o.customerName} · due {date(o.deliveryDate, "d MMM")}
                </p>
                <p className="mt-1 text-xs">
                  {money(o.paid, o.currency)} / {money(o.total, o.currency)} paid
                </p>
              </Link>
            ))}
          </div>
          {/* Larger screens: table */}
          <div className="hidden rounded-xl border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ordered</TableHead>
                  <TableHead>Delivery</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((o) => (
                  <TableRow key={o.id} className="cursor-pointer" onClick={() => router.push(`/orders/view/?id=${o.id}`)}>
                    <TableCell>
                      <Link href={`/orders/view/?id=${o.id}`} className="font-medium hover:underline">
                        {o.number}
                      </Link>
                      <p className="max-w-56 truncate text-xs text-muted-foreground">{o.title}</p>
                    </TableCell>
                    <TableCell>{o.customerName}</TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                    <TableCell>{date(o.orderDate, "d MMM")}</TableCell>
                    <TableCell>{date(o.deliveryDate, "d MMM")}</TableCell>
                    <TableCell className="text-right">{money(o.total, o.currency)}</TableCell>
                    <TableCell className={cn("text-right", o.total - o.paid > 0 ? "text-amber-700" : "text-emerald-700")}>
                      {o.total - o.paid > 0 ? money(o.total - o.paid, o.currency) : "Paid"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-end gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span className="text-muted-foreground">
                {page} / {pages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
