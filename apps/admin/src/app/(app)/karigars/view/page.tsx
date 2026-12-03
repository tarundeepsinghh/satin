"use client";

import { WAGE_TYPE_LABELS } from "@satin/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MessageCircle, Pencil, Phone, Plus, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useInvalidateMoney, waLink, WorkLogDialog } from "@/components/dialogs";
import { ConfirmButton } from "@/components/form-dialog";
import { skillLabel, WagePaymentDialog, WorkerDialog } from "@/components/karigar-dialogs";
import { date, Empty, money, PageHeader, Stat } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import type { WorkerDetail } from "@/lib/types";

function KarigarView() {
  const id = useSearchParams().get("id") ?? "";
  const refresh = useInvalidateMoney();
  const [dialog, setDialog] = useState<null | "edit" | "work" | "pay">(null);
  const { data: w, error } = useQuery({ queryKey: ["worker", id], queryFn: () => api.get<WorkerDetail>(`/workers/${id}`), enabled: !!id });
  const delLog = useMutation({ mutationFn: (lid: string) => api.del(`/workers/work-logs/${lid}`), onSuccess: () => refresh() });
  const delPay = useMutation({ mutationFn: (pid: string) => api.del(`/workers/wage-payments/${pid}`), onSuccess: () => refresh() });

  if (!id || error) return <Empty title="Karigar not found">{error?.message}</Empty>;
  if (!w) return <Skeleton className="h-96 rounded-xl" />;

  return (
    <>
      <PageHeader
        title={w.name}
        description={`${skillLabel(w.skill)} · ${WAGE_TYPE_LABELS[w.wageType]} ${money(w.rateMinor)}${w.active ? "" : " · inactive"}`}
        actions={
          <>
            {w.phone && (
              <>
                <Button variant="outline" size="icon" aria-label="Call" render={<a href={`tel:${w.phone}`} />}>
                  <Phone />
                </Button>
                <Button variant="outline" size="icon" aria-label="WhatsApp" render={<a href={waLink(w.phone, "")} target="_blank" rel="noopener noreferrer" />}>
                  <MessageCircle />
                </Button>
              </>
            )}
            <Button variant="outline" onClick={() => setDialog("edit")}>
              <Pencil /> Edit
            </Button>
            <Button variant="outline" onClick={() => setDialog("work")}>
              <Plus /> Log work
            </Button>
            <Button onClick={() => setDialog("pay")}>
              <Wallet /> Pay
            </Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Earned" value={money(w.earned)} />
        <Stat label="Paid" value={money(w.paid)} />
        <Stat label={w.balance >= 0 ? "Owed" : "Advance given"} value={money(Math.abs(w.balance))} tone={w.balance > 0 ? "warn" : "good"} />
      </div>
      {w.notes && <p className="mb-6 rounded-lg bg-muted p-3 text-sm">{w.notes}</p>}

      <Tabs defaultValue="work">
        <TabsList>
          <TabsTrigger value="work">Work ({w.workLogs.length})</TabsTrigger>
          <TabsTrigger value="paid">Payments ({w.wagePayments.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="work" className="mt-4 grid gap-2">
          {w.workLogs.length === 0 && <p className="text-sm text-muted-foreground">No work logged yet.</p>}
          {w.workLogs.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card p-3 text-sm">
              <span className="w-16 text-muted-foreground">{date(l.workedOn, "d MMM")}</span>
              <span className="min-w-0 flex-1">{l.description}</span>
              {l.orderId && (
                <Link className="text-xs underline" href={`/orders/view/?id=${l.orderId}`}>
                  {l.orderNumber}
                </Link>
              )}
              <span className="text-muted-foreground">
                {l.quantity} × {money(l.rateMinor)}
              </span>
              <span className="w-24 text-right font-medium">{money(l.amountMinor)}</span>
              <ConfirmButton size="icon" variant="ghost" aria-label="Delete work entry" title="Delete this work entry?" onConfirm={() => delLog.mutateAsync(l.id)}>
                <Trash2 />
              </ConfirmButton>
            </div>
          ))}
        </TabsContent>
        <TabsContent value="paid" className="mt-4 grid gap-2">
          {w.wagePayments.length === 0 && <p className="text-sm text-muted-foreground">No payments yet.</p>}
          {w.wagePayments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card p-3 text-sm">
              <span className="w-16 text-muted-foreground">{date(p.paidOn, "d MMM")}</span>
              <span className="min-w-0 flex-1">
                {p.method.replace("_", " ").toLowerCase()}
                {p.notes && <span className="text-muted-foreground"> · {p.notes}</span>}
              </span>
              <span className="w-24 text-right font-medium">{money(p.amountMinor)}</span>
              <ConfirmButton size="icon" variant="ghost" aria-label="Delete payment" title="Delete this payment?" onConfirm={() => delPay.mutateAsync(p.id)}>
                <Trash2 />
              </ConfirmButton>
            </div>
          ))}
        </TabsContent>
      </Tabs>

      <WorkerDialog key={`edit-${dialog === "edit"}`} open={dialog === "edit"} onOpenChange={(o) => setDialog(o ? "edit" : null)} worker={w} />
      <WorkLogDialog key={`work-${dialog === "work"}`} open={dialog === "work"} onOpenChange={(o) => setDialog(o ? "work" : null)} worker={w} />
      <WagePaymentDialog key={`pay-${dialog === "pay"}`} open={dialog === "pay"} onOpenChange={(o) => setDialog(o ? "pay" : null)} worker={w} />
    </>
  );
}

export default function KarigarPage() {
  return (
    <Suspense>
      <KarigarView />
    </Suspense>
  );
}
