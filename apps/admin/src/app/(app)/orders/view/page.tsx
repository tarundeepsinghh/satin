"use client";

import {
  COST_CATEGORY_LABELS, GATEWAY_LABELS, ORDER_STATUS_LABELS, ORDER_STATUSES, type OrderStatus, PAYMENT_METHOD_LABELS, reminderSchema,
} from "@satin/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, FileText, Link2, Mail, MessageCircle, Pencil, Phone, Plus, Ruler, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useMe } from "@/components/app-shell";
import {
  CopyButton, CostDialog, ManualPaymentDialog, MeasurementLinkDialog, PaymentLinkDialog, paymentRequestText, useInvalidateMoney, waLink, WorkLogDialog,
} from "@/components/dialogs";
import { ConfirmButton, FormDialog, str } from "@/components/form-dialog";
import { date, Empty, Field, fieldErrors, money, NativeSelect, Stat, StatusBadge, todayIso } from "@/components/kit";
import { MeasurementValues } from "@/components/measurement-values";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { OrderDetail, PaymentLink } from "@/lib/types";
import { cn } from "@/lib/utils";

function Row({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-3 text-sm", className)}>{children}</div>;
}

function OrderView() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const refresh = useInvalidateMoney();
  const { data: me } = useMe();
  const [dialog, setDialog] = useState<null | "link" | "manual" | "measure" | "cost" | "work" | "reminder">(null);
  const [settling, setSettling] = useState<PaymentLink | null>(null);

  const { data: o, isLoading, error } = useQuery({ queryKey: ["order", id], queryFn: () => api.get<OrderDetail>(`/orders/${id}`), enabled: !!id });

  const setStatus = useMutation({
    mutationFn: (status: OrderStatus) => api.patch(`/orders/${id}/status`, { status }),
    onSuccess: (_d, status) => {
      toast.success(`Marked ${ORDER_STATUS_LABELS[status]}`);
      void refresh();
    },
  });
  const cancelLink = useMutation({ mutationFn: (linkId: string) => api.patch(`/payment-links/${linkId}/cancel`), onSuccess: () => refresh() });
  const delCost = useMutation({ mutationFn: (costId: string) => api.del(`/costs/${costId}`), onSuccess: () => refresh() });
  const delLog = useMutation({ mutationFn: (logId: string) => api.del(`/workers/work-logs/${logId}`), onSuccess: () => refresh() });
  const reminderDone = useMutation({ mutationFn: (rid: string) => api.patch(`/reminders/${rid}/done`), onSuccess: () => refresh() });
  const delReminder = useMutation({ mutationFn: (rid: string) => api.del(`/reminders/${rid}`), onSuccess: () => refresh() });
  const addReminder = useMutation({ mutationFn: (body: unknown) => api.post("/reminders", body), onSuccess: () => refresh() });

  if (!id || error) return <Empty title="Order not found">{error?.message}</Empty>;
  if (isLoading || !o) return <Skeleton className="h-[70vh] rounded-xl" />;

  const c = o.customer;
  const m = o.money;
  const marginPct = m.total > 0 ? Math.round((m.margin / m.total) * 100) : 0;

  return (
    <>
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-3xl tracking-wide text-primary">{o.number}</h1>
            <StatusBadge status={o.status} />
            {o.isCustomSize && <Badge variant="outline">Made to measure</Badge>}
          </div>
          <p className="mt-1 text-muted-foreground">
            {o.title} ·{" "}
            <Link className="underline-offset-2 hover:underline" href={`/customers/view/?id=${c.id}`}>
              {c.name}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NativeSelect className="h-8 w-auto" aria-label="Order status" value={o.status} onChange={(e) => setStatus.mutate(e.target.value as OrderStatus)}>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
          <Button variant="outline" render={<Link href={`/orders/edit/?id=${o.id}`} />}>
            <Pencil /> Edit
          </Button>
          <Button variant="outline" render={<a href={`/print/?id=${o.id}&kind=invoice`} target="_blank" rel="noreferrer" />}>
            <FileText /> Invoice
          </Button>
          <Button variant="outline" render={<a href={`/print/?id=${o.id}&kind=job`} target="_blank" rel="noreferrer" />}>
            <ClipboardList /> Job card
          </Button>
          <Button onClick={() => setDialog("link")}>
            <Link2 /> Request payment
          </Button>
        </div>
      </div>

      {/* Money */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Order total" value={money(m.total, o.currency)} />
        <Stat label="Received" value={money(m.paid, o.currency)} tone={m.paid > 0 ? "good" : undefined} />
        <Stat label="Balance due" value={money(Math.max(0, m.balance), o.currency)} tone={m.balance > 0 ? "warn" : "good"} hint={m.balance < 0 ? `Overpaid by ${money(-m.balance, o.currency)}` : undefined} />
        <Stat label="Costs + karigar" value={money(m.costTotal + m.labourTotal)} hint={`${money(m.costTotal)} material · ${money(m.labourTotal)} labour`} />
        <Stat
          label="Margin"
          value={o.currency === "INR" ? money(m.margin) : "—"}
          hint={o.currency === "INR" ? `${marginPct}% of the order` : "Costs are in ₹; see Reports"}
          tone={o.currency === "INR" ? (m.margin >= 0 ? "good" : "warn") : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Tabs defaultValue="pieces">
            <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
              <TabsList>
                <TabsTrigger value="pieces">Pieces</TabsTrigger>
                <TabsTrigger value="payments">Payments ({o.payments.filter((p) => p.status === "CAPTURED").length})</TabsTrigger>
                <TabsTrigger value="measurements">Measurements</TabsTrigger>
                <TabsTrigger value="costs">Costs</TabsTrigger>
                <TabsTrigger value="karigars">Karigars</TabsTrigger>
                <TabsTrigger value="reminders">Reminders</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="pieces" className="mt-4 grid gap-2">
              {o.items.map((i) => (
                <Row key={i.id}>
                  <span className="min-w-0 flex-1 font-medium">{i.name}</span>
                  <Badge variant="secondary">{i.size === "FREE" ? "Free size" : i.size === "CUSTOM" ? "Custom" : i.size}</Badge>
                  <span className="text-muted-foreground">
                    {i.quantity} × {money(i.unitPriceMinor, o.currency)}
                  </span>
                  <span className="w-24 text-right">{money(i.quantity * i.unitPriceMinor, o.currency)}</span>
                  {i.notes && <p className="w-full text-xs text-muted-foreground">{i.notes}</p>}
                </Row>
              ))}
              {(o.shippingMinor > 0 || o.discountMinor > 0) && (
                <div className="grid gap-1 px-3 pt-2 text-sm text-muted-foreground">
                  {o.shippingMinor > 0 && <p className="flex justify-between">Shipping <span>{money(o.shippingMinor, o.currency)}</span></p>}
                  {o.discountMinor > 0 && <p className="flex justify-between">Discount <span>− {money(o.discountMinor, o.currency)}</span></p>}
                </div>
              )}
            </TabsContent>

            <TabsContent value="payments" className="mt-4 grid gap-6">
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setDialog("link")}>
                  <Link2 /> Request payment
                </Button>
                <Button variant="outline" onClick={() => setDialog("manual")}>
                  <Plus /> Record cash / UPI / bank
                </Button>
              </div>
              <section className="grid gap-2">
                <h3 className="text-xs tracking-wide text-muted-foreground uppercase">Received</h3>
                {o.payments.length === 0 && <p className="text-sm text-muted-foreground">No payments yet.</p>}
                {o.payments.map((p) => (
                  <Row key={p.id} className={p.status !== "CAPTURED" ? "opacity-60" : undefined}>
                    <span className="font-medium">{money(p.amountMinor, p.currency)}</span>
                    <Badge variant="outline">{PAYMENT_METHOD_LABELS[p.method]}</Badge>
                    {p.status !== "CAPTURED" && <Badge variant="secondary">{p.status.toLowerCase()}</Badge>}
                    <span className="text-muted-foreground">{date(p.paidAt ?? p.createdAt)}</span>
                    {(p.reference || p.gatewayPaymentId) && <span className="truncate text-xs text-muted-foreground">Ref {p.reference ?? p.gatewayPaymentId}</span>}
                  </Row>
                ))}
              </section>
              <section className="grid gap-2">
                <h3 className="text-xs tracking-wide text-muted-foreground uppercase">Payment requests</h3>
                {o.paymentLinks.length === 0 && <p className="text-sm text-muted-foreground">No requests yet.</p>}
                {o.paymentLinks.map((l) => (
                  <Row key={l.id}>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {money(l.amountMinor, l.currency)} · {l.purpose}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {l.gateways.map((g) => GATEWAY_LABELS[g]).join(", ") || "Requested on WhatsApp"} · {date(l.createdAt, "d MMM")}
                        {l.expiresOn && ` · expires ${date(l.expiresOn, "d MMM")}`}
                      </p>
                    </div>
                    <Badge variant={l.status === "PAID" ? "default" : "outline"}>{l.status.toLowerCase()}</Badge>
                    {l.status === "OPEN" && (
                      <>
                        {l.gateways.length > 0 && <CopyButton value={l.url} />}
                        <Button size="sm" variant="outline" render={<a href={waLink(c.phone, l.gateways.length ? `${paymentRequestText(l)}\n${l.url}` : paymentRequestText(l))} target="_blank" rel="noopener noreferrer" />}>
                          <MessageCircle /> WhatsApp
                        </Button>
                        <Button size="sm" onClick={() => { setSettling(l); setDialog("manual"); }}>
                          <Check /> Mark paid
                        </Button>
                        <ConfirmButton size="sm" variant="ghost" title="Cancel this request?" description="Closes this request without recording a payment." confirmLabel="Cancel request" onConfirm={() => cancelLink.mutateAsync(l.id)}>
                          <X /> Cancel
                        </ConfirmButton>
                      </>
                    )}
                  </Row>
                ))}
              </section>
            </TabsContent>

            <TabsContent value="measurements" className="mt-4 grid gap-4">
              <Button className="justify-self-start" onClick={() => setDialog("measure")}>
                <Ruler /> Ask customer for measurements
              </Button>
              {o.measurements.length === 0 && <p className="text-sm text-muted-foreground">No measurements requested yet.</p>}
              {o.measurements.map((ml) => (
                <Card key={ml.id}>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm font-medium">
                      Requested {date(ml.createdAt, "d MMM")} {ml.submittedAt ? "· received" : "· waiting"}
                    </CardTitle>
                    {ml.url && !ml.submittedAt && (
                      <div className="flex gap-2">
                        <CopyButton value={ml.url} />
                        <Button size="sm" variant="outline" render={<a href={waLink(c.phone, `Please share your measurements for your Satin by Sukhmani order:\n${ml.url}`)} target="_blank" rel="noopener noreferrer" />}>
                          <MessageCircle /> WhatsApp
                        </Button>
                      </div>
                    )}
                  </CardHeader>
                  <CardContent>
                    {ml.note && <p className="mb-3 text-xs text-muted-foreground">Note sent: {ml.note}</p>}
                    <MeasurementValues m={ml} />
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="costs" className="mt-4 grid gap-2">
              <Button className="mb-2 justify-self-start" onClick={() => setDialog("cost")}>
                <Plus /> Add cost
              </Button>
              {o.costs.length === 0 && <p className="text-sm text-muted-foreground">No costs logged. Add fabric, embroidery, dyeing… to see the real margin.</p>}
              {o.costs.map((k) => (
                <Row key={k.id}>
                  <Badge variant="secondary">{COST_CATEGORY_LABELS[k.category]}</Badge>
                  <span className="min-w-0 flex-1">{k.description}</span>
                  <span className="text-muted-foreground">{date(k.spentOn, "d MMM")}</span>
                  <span className="w-24 text-right font-medium">{money(k.amountMinor, k.currency)}</span>
                  <ConfirmButton size="icon" variant="ghost" aria-label="Delete cost" title="Delete this cost?" onConfirm={() => delCost.mutateAsync(k.id)}>
                    <Trash2 />
                  </ConfirmButton>
                </Row>
              ))}
            </TabsContent>

            <TabsContent value="karigars" className="mt-4 grid gap-2">
              <Button className="mb-2 justify-self-start" onClick={() => setDialog("work")}>
                <Plus /> Log karigar work
              </Button>
              {o.workLogs.length === 0 && <p className="text-sm text-muted-foreground">No karigar work logged for this order.</p>}
              {o.workLogs.map((w) => (
                <Row key={w.id}>
                  <Link className="font-medium hover:underline" href={`/karigars/view/?id=${w.workerId}`}>
                    {w.workerName}
                  </Link>
                  <span className="min-w-0 flex-1">{w.description}</span>
                  <span className="text-muted-foreground">
                    {w.quantity} × {money(w.rateMinor)}
                  </span>
                  <span className="w-24 text-right font-medium">{money(w.amountMinor)}</span>
                  <ConfirmButton size="icon" variant="ghost" aria-label="Delete work log" title="Delete this work entry?" onConfirm={() => delLog.mutateAsync(w.id)}>
                    <Trash2 />
                  </ConfirmButton>
                </Row>
              ))}
            </TabsContent>

            <TabsContent value="reminders" className="mt-4 grid gap-2">
              <Button className="mb-2 justify-self-start" onClick={() => setDialog("reminder")}>
                <Plus /> Add reminder
              </Button>
              <p className="text-xs text-muted-foreground">Automatic reminders follow the delivery date; change the lead days in Settings.</p>
              {o.reminders.map((r) => (
                <Row key={r.id} className={r.doneAt ? "opacity-50" : undefined}>
                  <span className="w-20 text-muted-foreground">{date(r.remindOn, "d MMM")}</span>
                  <span className={cn("min-w-0 flex-1", r.doneAt && "line-through")}>{r.title}</span>
                  {r.kind === "AUTO" && <Badge variant="outline">auto</Badge>}
                  {!r.doneAt && (
                    <Button size="icon" variant="ghost" aria-label="Mark done" onClick={() => reminderDone.mutate(r.id)}>
                      <Check />
                    </Button>
                  )}
                  {r.kind === "MANUAL" && (
                    <Button size="icon" variant="ghost" aria-label="Delete reminder" onClick={() => delReminder.mutate(r.id)}>
                      <Trash2 />
                    </Button>
                  )}
                </Row>
              ))}
            </TabsContent>
          </Tabs>
        </div>

        {/* Side column */}
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-heading text-xl text-primary">{c.name}</CardTitle>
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
              {(c.city || c.country) && <p className="text-muted-foreground">{[c.city, c.country].filter(Boolean).join(", ")}</p>}
              {c.address && <p className="whitespace-pre-line text-muted-foreground">{c.address}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-heading text-xl text-primary">Dates</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Ordered</dt>
                <dd>{date(o.orderDate)}</dd>
                <dt className="text-muted-foreground">Delivery</dt>
                <dd className="font-medium">{date(o.deliveryDate)}</dd>
                <dt className="text-muted-foreground">Event</dt>
                <dd>{date(o.eventDate)}</dd>
                {o.deliveredAt && (
                  <>
                    <dt className="text-muted-foreground">Delivered</dt>
                    <dd>{date(o.deliveredAt)}</dd>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          {o.notes && (
            <Card>
              <CardHeader>
                <CardTitle className="font-heading text-xl text-primary">Notes</CardTitle>
              </CardHeader>
              <CardContent className="text-sm whitespace-pre-line">{o.notes}</CardContent>
            </Card>
          )}

          {me?.role === "OWNER" && (
            <ConfirmButton
              variant="ghost"
              className="justify-self-start text-destructive"
              title={`Delete ${o.number}?`}
              description="Removes the order, its pieces, costs and reminders. Payments and karigar work stay on record without the order. To keep the history, mark it Cancelled instead."
              confirmLabel="Delete order"
              onConfirm={() =>
                api.del(`/orders/${o.id}`).then(async () => {
                  await qc.invalidateQueries({ queryKey: ["orders"] });
                  router.replace("/orders/");
                }).catch((e: Error) => {
                  toast.error(e.message);
                  throw e;
                })
              }
            >
              <Trash2 /> Delete order
            </ConfirmButton>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <PaymentLinkDialog
        open={dialog === "link"}
        onOpenChange={(v) => setDialog(v ? "link" : null)}
        orderId={o.id}
        customerPhone={c.phone}
        currency={o.currency}
        amountMinor={m.balance > 0 ? m.balance : undefined}
        purpose={m.paid === 0 ? `Advance for ${o.title}` : `Balance for ${o.title}`}
      />
      <ManualPaymentDialog
        open={dialog === "manual"}
        onOpenChange={(v) => { setDialog(v ? "manual" : null); if (!v) setSettling(null); }}
        orderId={o.id}
        currency={o.currency}
        balance={m.balance}
        request={settling}
      />
      <MeasurementLinkDialog open={dialog === "measure"} onOpenChange={(v) => setDialog(v ? "measure" : null)} orderId={o.id} customerPhone={c.phone} />
      <CostDialog open={dialog === "cost"} onOpenChange={(v) => setDialog(v ? "cost" : null)} orderId={o.id} />
      <WorkLogDialog key={`work-${dialog === "work"}`} open={dialog === "work"} onOpenChange={(v) => setDialog(v ? "work" : null)} orderId={o.id} />
      <FormDialog
        open={dialog === "reminder"}
        onOpenChange={(v) => setDialog(v ? "reminder" : null)}
        title="Add reminder"
        onSubmit={(form) => {
          const parsed = reminderSchema.safeParse({ orderId: o.id, remindOn: str(form, "remindOn"), title: str(form, "title"), notes: str(form, "notes") });
          if (!parsed.success) return fieldErrors(parsed.error.issues);
          return addReminder.mutateAsync(parsed.data);
        }}
      >
        {(errors) => (
          <>
            <Field label="What to remember" error={errors.title}>
              <Input name="title" defaultValue={`${o.number}: `} autoFocus />
            </Field>
            <Field label="On" error={errors.remindOn}>
              <Input name="remindOn" type="date" defaultValue={todayIso()} />
            </Field>
            <Field label="Notes" error={errors.notes}>
              <Textarea name="notes" rows={2} />
            </Field>
          </>
        )}
      </FormDialog>
    </>
  );
}

export default function OrderPage() {
  return (
    <Suspense>
      <OrderView />
    </Suspense>
  );
}
