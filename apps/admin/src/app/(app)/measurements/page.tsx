"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye, Ruler, Video } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CopyButton, MeasurementLinkDialog } from "@/components/dialogs";
import { date, Empty, PageHeader } from "@/components/kit";
import { MeasurementValues } from "@/components/measurement-values";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { MeasurementLink, Settings } from "@/lib/types";

export default function MeasurementsPage() {
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<MeasurementLink | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["measurements"], queryFn: () => api.get<MeasurementLink[]>("/measurements") });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api.get<Settings>("/settings") });

  return (
    <>
      <PageHeader
        title="Measurements"
        description="Custom-size orders: the customer watches the how-to video and fills in a simple form."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Ruler /> Ask for measurements
          </Button>
        }
      />

      {settings.data && !settings.data.measurementVideoUrl && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <Video className="size-4" />
          <span className="flex-1">The how-to-measure video isn't set yet — customers will only see written instructions.</span>
          <Button size="sm" variant="outline" render={<Link href="/settings/" />}>
            Add video
          </Button>
        </div>
      )}

      {isLoading && <Skeleton className="h-64 rounded-xl" />}
      {data?.length === 0 && <Empty title="No measurement requests yet">Send one from a made-to-measure order.</Empty>}
      <div className="grid gap-2">
        {data?.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{m.customerName ?? "—"}</p>
              <p className="text-xs text-muted-foreground">
                {m.orderNumber && (
                  <>
                    <Link className="underline" href={`/orders/view/?id=${m.orderId}`}>
                      {m.orderNumber}
                    </Link>
                    {" · "}
                  </>
                )}
                requested {date(m.createdAt, "d MMM")}
                {m.submittedAt && ` · received ${date(m.submittedAt, "d MMM")}`}
              </p>
            </div>
            <Badge variant={m.submittedAt ? "default" : "outline"}>{m.submittedAt ? "received" : "waiting"}</Badge>
            {m.submittedAt ? (
              <Button size="sm" variant="outline" onClick={() => setViewing(m)}>
                <Eye /> View
              </Button>
            ) : (
              m.url && <CopyButton value={m.url} label="Copy link" />
            )}
          </div>
        ))}
      </div>

      <MeasurementLinkDialog open={creating} onOpenChange={setCreating} />
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-heading text-xl text-primary">
              {viewing?.customerName} {viewing?.orderNumber && `· ${viewing.orderNumber}`}
            </DialogTitle>
          </DialogHeader>
          {viewing && <MeasurementValues m={viewing} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
