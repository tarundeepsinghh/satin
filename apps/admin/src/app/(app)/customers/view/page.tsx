"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, MessageCircle, Pencil, Phone, Plus, Ruler, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CustomerDialog } from "@/components/customer-dialog";
import { MeasurementLinkDialog, waLink } from "@/components/dialogs";
import { ConfirmButton } from "@/components/form-dialog";
import { date, Empty, PageHeader, StatusBadge } from "@/components/kit";
import { MeasurementValues } from "@/components/measurement-values";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, qs } from "@/lib/api";
import type { CustomerDetail, MeasurementLink } from "@/lib/types";

function CustomerView() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [measure, setMeasure] = useState(false);
  const { data: c, error } = useQuery({ queryKey: ["customer", id], queryFn: () => api.get<CustomerDetail>(`/customers/${id}`), enabled: !!id });
  const measurements = useQuery({
    queryKey: ["measurements", "customer", id],
    queryFn: () => api.get<MeasurementLink[]>(`/measurements${qs({ customerId: id })}`),
    enabled: !!id,
    select: (rows) => rows.filter((m) => m.submittedAt),
  });
  const remove = useMutation({
    mutationFn: () => api.del(`/customers/${id}`),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["customers"] });
      router.replace("/customers/");
    },
  });

  if (!id || error) return <Empty title="Customer not found">{error?.message}</Empty>;
  if (!c) return <Skeleton className="h-96 rounded-xl" />;
  const latest = measurements.data?.[0];

  return (
    <>
      <PageHeader
        title={c.name}
        description={[c.city, c.country].filter(Boolean).join(", ") || undefined}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
            <Button render={<Link href="/orders/new/" />}>
              <Plus /> New order
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="font-heading text-xl text-primary">Orders</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              {c.orders.length === 0 && <p className="text-sm text-muted-foreground">No orders yet.</p>}
              {c.orders.map((o) => (
                <Link key={o.id} href={`/orders/view/?id=${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2 hover:bg-muted">
                  <span className="text-sm font-medium">{o.number}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{o.title}</span>
                  <span className="text-xs text-muted-foreground">{date(o.orderDate, "d MMM yyyy")}</span>
                  <StatusBadge status={o.status} />
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="font-heading text-xl text-primary">Latest measurements</CardTitle>
              {c.orders[0] && (
                <Button size="sm" variant="outline" onClick={() => setMeasure(true)}>
                  <Ruler /> Ask again
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {latest ? (
                <>
                  {latest.orderNumber && <p className="mb-2 text-xs text-muted-foreground">Taken for {latest.orderNumber}</p>}
                  <MeasurementValues m={latest} />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">None received yet. Send a measurement link from one of their orders.</p>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-heading text-xl text-primary">Contact</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {c.phone && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" render={<a href={`tel:${c.phone}`} />}>
                    <Phone /> {c.phone}
                  </Button>
                  <Button size="sm" variant="outline" render={<a href={waLink(c.phone, `Hello ${c.name.split(" ")[0]}, `)} target="_blank" rel="noopener noreferrer" />}>
                    <MessageCircle /> WhatsApp
                  </Button>
                </div>
              )}
              {c.email && (
                <a className="flex items-center gap-2 text-muted-foreground hover:text-foreground" href={`mailto:${c.email}`}>
                  <Mail className="size-4" /> {c.email}
                </a>
              )}
              {c.address && <p className="whitespace-pre-line text-muted-foreground">{c.address}</p>}
              {c.notes && <p className="rounded-lg bg-muted p-3">{c.notes}</p>}
              <p className="text-xs text-muted-foreground">Customer since {date(c.createdAt, "MMM yyyy")}</p>
            </CardContent>
          </Card>
          {c.orders.length === 0 && (
            <ConfirmButton variant="ghost" className="justify-self-start text-destructive" title={`Delete ${c.name}?`} onConfirm={() => remove.mutateAsync()}>
              <Trash2 /> Delete customer
            </ConfirmButton>
          )}
        </div>
      </div>
      <CustomerDialog open={editing} onOpenChange={setEditing} customer={c} />
      {c.orders[0] && <MeasurementLinkDialog open={measure} onOpenChange={setMeasure} orderId={c.orders[0].id} customerPhone={c.phone} />}
    </>
  );
}

export default function CustomerPage() {
  return (
    <Suspense>
      <CustomerView />
    </Suspense>
  );
}
