"use client";

import { GATEWAY_LABELS, PAYMENT_METHOD_LABELS } from "@satin/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Link2, MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CopyButton, ManualPaymentDialog, PaymentLinkDialog, paymentRequestText, useInvalidateMoney, waLink } from "@/components/dialogs";
import { ConfirmButton } from "@/components/form-dialog";
import { date, Empty, money, PageHeader } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import type { Payment, PaymentLink } from "@/lib/types";

const LINK_TONE: Record<string, "default" | "outline" | "secondary"> = { PAID: "default", OPEN: "outline", CANCELLED: "secondary", EXPIRED: "secondary" };

export default function PaymentsPage() {
  const refresh = useInvalidateMoney();
  const [creating, setCreating] = useState(false);
  const [settling, setSettling] = useState<PaymentLink | null>(null);
  const links = useQuery({ queryKey: ["payment-links"], queryFn: () => api.get<PaymentLink[]>("/payment-links") });
  const payments = useQuery({ queryKey: ["payments"], queryFn: () => api.get<Payment[]>("/payments") });
  const cancel = useMutation({ mutationFn: (id: string) => api.patch(`/payment-links/${id}/cancel`), onSuccess: () => refresh() });

  return (
    <>
      <PageHeader
        title="Payments"
        description="Checkout links for any amount, and everything received."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Link2 /> Request payment
          </Button>
        }
      />
      <Tabs defaultValue="links">
        <TabsList>
          <TabsTrigger value="links">Payment links</TabsTrigger>
          <TabsTrigger value="received">Received</TabsTrigger>
        </TabsList>

        <TabsContent value="links" className="mt-4">
          {links.isLoading && <Skeleton className="h-64 rounded-xl" />}
          {links.data?.length === 0 && (
            <Empty title="No payment links yet">Create one for an advance, a balance, or a custom piece.</Empty>
          )}
          <div className="grid gap-2">
            {links.data?.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {money(l.amountMinor, l.currency)} · {l.purpose}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {l.orderNumber && (
                      <>
                        <Link className="underline" href={`/orders/view/?id=${l.orderId}`}>
                          {l.orderNumber}
                        </Link>
                        {" · "}
                      </>
                    )}
                    {l.customerName ?? "No customer"} · {l.gateways.map((g) => GATEWAY_LABELS[g]).join(", ") || "Requested on WhatsApp"} · {date(l.createdAt, "d MMM")}
                    {l.paidAt && ` · paid ${date(l.paidAt, "d MMM")}`}
                  </p>
                </div>
                <Badge variant={LINK_TONE[l.status]}>{l.status.toLowerCase()}</Badge>
                {l.status === "OPEN" && (
                  <div className="flex flex-wrap gap-2">
                    {l.gateways.length > 0 && <CopyButton value={l.url} />}
                    <Button size="sm" variant="outline" render={<a href={waLink(null, l.gateways.length ? `${paymentRequestText(l)}\n${l.url}` : paymentRequestText(l))} target="_blank" rel="noopener noreferrer" />}>
                      <MessageCircle /> WhatsApp
                    </Button>
                    {l.orderId && (
                      <Button size="sm" onClick={() => setSettling(l)}>
                        <Check /> Mark paid
                      </Button>
                    )}
                    <ConfirmButton size="sm" variant="ghost" title="Cancel this link?" description="The customer won't be able to pay with it any more." confirmLabel="Cancel link" onConfirm={() => cancel.mutateAsync(l.id)}>
                      <X /> Cancel
                    </ConfirmButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="received" className="mt-4">
          {payments.isLoading && <Skeleton className="h-64 rounded-xl" />}
          {payments.data?.length === 0 && <Empty title="No payments yet" />}
          {payments.data && payments.data.length > 0 && (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.data.map((p) => (
                    <TableRow key={p.id} className={p.status === "CAPTURED" ? undefined : "text-muted-foreground"}>
                      <TableCell>{date(p.paidAt ?? p.createdAt, "d MMM yyyy")}</TableCell>
                      <TableCell>
                        {p.orderId ? (
                          <Link className="hover:underline" href={`/orders/view/?id=${p.orderId}`}>
                            {p.orderNumber} · {p.customerName}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{PAYMENT_METHOD_LABELS[p.method]}</TableCell>
                      <TableCell>{p.status.toLowerCase()}</TableCell>
                      <TableCell className="max-w-40 truncate text-xs">{p.reference ?? p.gatewayPaymentId ?? "—"}</TableCell>
                      <TableCell className="text-right font-medium">{money(p.amountMinor, p.currency)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>
      <PaymentLinkDialog open={creating} onOpenChange={setCreating} />
      {settling?.orderId && (
        <ManualPaymentDialog
          open
          onOpenChange={(o) => !o && setSettling(null)}
          orderId={settling.orderId}
          currency={settling.currency}
          request={settling}
        />
      )}
    </>
  );
}
