"use client";

import { WAGE_TYPE_LABELS } from "@satin/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useWorkers, WorkLogDialog } from "@/components/dialogs";
import { skillLabel, WorkerDialog } from "@/components/karigar-dialogs";
import { Empty, money, PageHeader, Stat } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export default function KarigarsPage() {
  const { data, isLoading } = useWorkers();
  const [adding, setAdding] = useState(false);
  const [logging, setLogging] = useState(false);
  const owed = data?.reduce((s, w) => s + Math.max(0, w.balance), 0) ?? 0;
  const earned = data?.reduce((s, w) => s + w.earned, 0) ?? 0;

  return (
    <>
      <PageHeader
        title="Karigars"
        description="Your artisans, the work they do and what they're owed."
        actions={
          <>
            <Button variant="outline" onClick={() => setLogging(true)}>
              <Plus /> Log work
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus /> Add karigar
            </Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Owed now" value={money(owed)} tone={owed > 0 ? "warn" : "good"} />
        <Stat label="Earned (all time)" value={money(earned)} />
        <Stat label="Active karigars" value={data?.filter((w) => w.active).length ?? "—"} />
      </div>
      {isLoading && <Skeleton className="h-64 rounded-xl" />}
      {data?.length === 0 && <Empty title="No karigars yet">Add the artisans you work with to track their work and wages.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((w) => (
          <Link key={w.id} href={`/karigars/view/?id=${w.id}`} className={cn("rounded-xl border bg-card p-4 hover:bg-muted", !w.active && "opacity-60")}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-heading text-lg text-primary">{w.name}</p>
                <p className="text-xs text-muted-foreground">
                  {skillLabel(w.skill)} · {WAGE_TYPE_LABELS[w.wageType]} {money(w.rateMinor)}
                </p>
              </div>
              {!w.active && <Badge variant="secondary">inactive</Badge>}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-muted-foreground">Earned</p>
                <p className="font-medium">{money(w.earned)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Paid</p>
                <p className="font-medium">{money(w.paid)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">{w.balance >= 0 ? "Owed" : "Advance"}</p>
                <p className={cn("font-medium", w.balance > 0 && "text-amber-700")}>{money(Math.abs(w.balance))}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
      <WorkerDialog open={adding} onOpenChange={setAdding} />
      <WorkLogDialog key={String(logging)} open={logging} onOpenChange={setLogging} />
    </>
  );
}
