"use client";

import { COST_CATEGORIES, COST_CATEGORY_LABELS } from "@satin/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CostDialog, useInvalidateMoney } from "@/components/dialogs";
import { ConfirmButton } from "@/components/form-dialog";
import { date, Empty, money, PageHeader, Stat } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import type { Cost } from "@/lib/types";

export default function CostsPage() {
  const refresh = useInvalidateMoney();
  const [month, setMonth] = useState(format(new Date(), "yyyy-MM"));
  const [editing, setEditing] = useState<Cost | null | "new">(null);
  const start = parseISO(`${month}-01`);
  const range = { from: format(startOfMonth(start), "yyyy-MM-dd"), to: format(endOfMonth(start), "yyyy-MM-dd") };
  const { data, isLoading } = useQuery({ queryKey: ["costs", range], queryFn: () => api.get<Cost[]>(`/costs${qs(range)}`) });
  const del = useMutation({ mutationFn: (id: string) => api.del(`/costs/${id}`), onSuccess: () => refresh() });

  const total = data?.reduce((s, c) => s + c.amountMinor, 0) ?? 0;
  const overheads = data?.filter((c) => !c.orderId).reduce((s, c) => s + c.amountMinor, 0) ?? 0;
  const byCategory = COST_CATEGORIES.map((cat) => ({ cat, amount: data?.filter((c) => c.category === cat).reduce((s, c) => s + c.amountMinor, 0) ?? 0 })).filter((r) => r.amount > 0);

  return (
    <>
      <PageHeader
        title="Costing"
        description="What each piece really costs — fabric, embroidery, dyeing — plus monthly overheads. Karigar wages are tracked under Karigars."
        actions={
          <>
            <Input type="month" className="w-auto" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add cost
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`Spent in ${format(start, "MMMM")}`} value={money(total)} />
        <Stat label="On orders" value={money(total - overheads)} />
        <Stat label="Overheads" value={money(overheads)} hint="Rent, electricity, tools…" />
        <Stat label="Entries" value={data?.length ?? "—"} />
      </div>
      {byCategory.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {byCategory.map((r) => (
            <Badge key={r.cat} variant="secondary" className="px-2.5 py-1">
              {COST_CATEGORY_LABELS[r.cat]} · {money(r.amount)}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-6 grid gap-2">
        {isLoading && <Skeleton className="h-64 rounded-xl" />}
        {data?.length === 0 && <Empty title={`No costs in ${format(start, "MMMM yyyy")}`} />}
        {data?.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card p-3 text-sm">
            <span className="w-16 text-muted-foreground">{date(c.spentOn, "d MMM")}</span>
            <Badge variant="secondary">{COST_CATEGORY_LABELS[c.category]}</Badge>
            <span className="min-w-0 flex-1">{c.description}</span>
            {c.orderId ? (
              <Link className="text-xs underline" href={`/orders/view/?id=${c.orderId}`}>
                {c.orderNumber}
              </Link>
            ) : (
              <span className="text-xs text-muted-foreground">overhead</span>
            )}
            <span className="w-24 text-right font-medium">{money(c.amountMinor, c.currency)}</span>
            <Button size="icon" variant="ghost" aria-label="Edit cost" onClick={() => setEditing(c)}>
              <Pencil />
            </Button>
            <ConfirmButton size="icon" variant="ghost" aria-label="Delete cost" title="Delete this cost?" onConfirm={() => del.mutateAsync(c.id)}>
              <Trash2 />
            </ConfirmButton>
          </div>
        ))}
      </div>
      <CostDialog
        key={editing === "new" ? "new" : (editing?.id ?? "none")}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        cost={editing === "new" ? null : editing}
      />
    </>
  );
}
