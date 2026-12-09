"use client";

// Dialogs used both on an order's page and on their own section pages.
import {
  COST_CATEGORIES, COST_CATEGORY_LABELS, costSchema, CURRENCIES, type Currency, GATEWAY_CURRENCIES, GATEWAY_LABELS, type Gateway,
  manualPaymentSchema, measurementLinkCreateSchema, PAYMENT_METHOD_LABELS, paymentLinkCreateSchema, WAGE_TYPE_LABELS, workLogSchema,
} from "@satin/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, fieldErrors, money, NativeSelect, todayIso } from "@/components/kit";
import { FormDialog, minorOf, str } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, qs } from "@/lib/api";
import type { Cost, MeasurementLink, OrderListItem, Paged, PaymentLink, Worker } from "@/lib/types";

/** All queries whose numbers move when money, costs or work change. */
export function useInvalidateMoney() {
  const qc = useQueryClient();
  return () => Promise.all(["order", "orders", "payments", "payment-links", "costs", "workers", "worker", "reports", "measurements", "calendar"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
}

export function useOrderOptions(enabled = true) {
  return useQuery({
    queryKey: ["orders", "options"],
    queryFn: () => api.get<Paged<OrderListItem>>(`/orders${qs({ pageSize: 100 })}`),
    enabled,
    select: (d) => d.items,
  });
}
export function useWorkers(enabled = true) {
  return useQuery({ queryKey: ["workers"], queryFn: () => api.get<Worker[]>("/workers"), enabled });
}

/** wa.me link; 10-digit numbers are treated as Indian mobiles. */
export function waLink(phone: string | null | undefined, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const num = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        toast.success("Link copied");
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check /> : <Copy />} {label}
    </Button>
  );
}

/** Shows a freshly created customer link with copy + WhatsApp share. */
function LinkReady({ open, onClose, title, url, message, phone }: { open: boolean; onClose: () => void; title: string; url?: string; message: string; phone?: string | null }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl text-primary">{title}</DialogTitle>
          <DialogDescription>{url ? "Send this link to the customer. It opens on the Satin website." : "Send the amount on WhatsApp and share your UPI in the chat. Mark it paid on the order when the money arrives."}</DialogDescription>
        </DialogHeader>
        {url && <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} />}
        <div className="flex flex-wrap gap-2">
          {url && <CopyButton value={url} label="Copy link" />}
          <Button size="sm" render={<a href={waLink(phone, url ? `${message}\n${url}` : message)} target="_blank" rel="noopener noreferrer" />}>
            <MessageCircle /> Send on WhatsApp
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Payment request ───────────────────────────────────────────────────────
/** Gateways with keys on the server. None = payments are requested on WhatsApp and recorded by hand. */
export const useGateways = () => useQuery({ queryKey: ["gateways"], queryFn: () => api.get<Gateway[]>("/payments/gateways"), staleTime: Infinity });

/** WhatsApp text for a payment request: with a checkout link when gateways are on, else just the amount (UPI is shared in the chat). */
export function paymentRequestText(l: Pick<PaymentLink, "amountMinor" | "currency" | "purpose" | "gateways">) {
  const amount = money(l.amountMinor, l.currency);
  return l.gateways.length
    ? `Hello from Satin by Sukhmani! Here is your secure payment link for ${l.purpose} (${amount}):`
    : `Hello from Satin by Sukhmani! The amount due for ${l.purpose} is ${amount}.`;
}

export function PaymentLinkDialog({
  open, onOpenChange, orderId, customerId, customerPhone, currency: initialCurrency = "INR", amountMinor, purpose,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; orderId?: string; customerId?: string; customerPhone?: string | null;
  currency?: Currency; amountMinor?: number; purpose?: string;
}) {
  const refresh = useInvalidateMoney();
  const [currency, setCurrency] = useState<Currency>(initialCurrency);
  const [created, setCreated] = useState<PaymentLink | null>(null);
  // Start each request in the order's currency (the "link ready" panel outlives the form, so no remount).
  useEffect(() => {
    if (open) setCurrency(initialCurrency);
  }, [open, initialCurrency]);
  const orders = useOrderOptions(open && !orderId);
  const create = useMutation({
    mutationFn: (body: unknown) => api.post<PaymentLink>("/payment-links", body),
    onSuccess: (link) => {
      setCreated(link);
      void refresh();
    },
  });
  const configured = useGateways().data ?? [];
  const usable = configured.filter((g) => GATEWAY_CURRENCIES[g].includes(currency));
  const online = configured.length > 0;

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Request a payment"
        description={online ? "Creates a checkout page for any amount — an advance, the balance, or a custom piece." : "Saves the request on the order and opens WhatsApp with the amount. Share your UPI in the chat, then mark it paid when the money arrives."}
        submitLabel={online ? "Create link" : "Save & continue"}
        onSubmit={(form) => {
          const parsed = paymentLinkCreateSchema.safeParse({
            orderId: orderId ?? (str(form, "orderId") || null),
            customerId: customerId ?? null,
            amountMinor: minorOf(form, "amount"),
            currency,
            purpose: str(form, "purpose"),
            gateways: online ? form.getAll("gateways") : [],
            expiresOn: str(form, "expiresOn"),
          });
          if (!parsed.success) return fieldErrors(parsed.error.issues);
          return create.mutateAsync(parsed.data);
        }}
      >
        {(errors) => (
          <>
            {!orderId && (
              <Field label="For order (optional)" hint="Leave empty for a payment not tied to an order.">
                <NativeSelect name="orderId" defaultValue="">
                  <option value="">No order</option>
                  {orders.data?.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.number} · {o.customerName} · {o.title}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <Field label="Currency">
                <NativeSelect value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Amount" error={errors.amountMinor}>
                <Input name="amount" inputMode="decimal" placeholder="15000" defaultValue={amountMinor ? String(amountMinor / 100) : undefined} autoFocus />
              </Field>
            </div>
            <Field label="What it's for" hint={online ? "The customer sees this on the checkout page." : "Goes into the WhatsApp message."} error={errors.purpose}>
              <Input name="purpose" placeholder="50% advance for the Gulnaar lehenga" defaultValue={purpose} />
            </Field>
            {online && <Field label="Payment options" error={errors.gateways}>
              <div className="grid gap-2">
                {configured.map((g) => {
                  const ok = usable.includes(g);
                  return (
                    <label key={`${g}-${currency}`} className={`flex items-center gap-2 text-sm ${ok ? "" : "text-muted-foreground"}`}>
                      <input type="checkbox" name="gateways" value={g} defaultChecked={ok} disabled={!ok} className="size-4 accent-primary" />
                      {GATEWAY_LABELS[g]}
                      {!ok && <span className="text-xs">— not available in {currency}</span>}
                    </label>
                  );
                })}
              </div>
            </Field>}
            {online && <Field label="Expires on (optional)" error={errors.expiresOn}>
              <Input name="expiresOn" type="date" min={todayIso()} />
            </Field>}
          </>
        )}
      </FormDialog>
      {created && (
        <LinkReady
          open
          onClose={() => setCreated(null)}
          title={created.gateways.length ? `Link for ${money(created.amountMinor, created.currency)} is ready` : `Request for ${money(created.amountMinor, created.currency)} saved`}
          url={created.gateways.length ? created.url : undefined}
          phone={customerPhone}
          message={paymentRequestText(created)}
        />
      )}
    </>
  );
}

// ── Manual payment (cash, UPI to phone, bank transfer) ────────────────────
export function ManualPaymentDialog({ open, onOpenChange, orderId, currency, balance, request }: {
  open: boolean; onOpenChange: (o: boolean) => void; orderId: string; currency: Currency; balance?: number;
  /** The payment request this settles; it is marked paid. */
  request?: PaymentLink | null;
}) {
  const refresh = useInvalidateMoney();
  const record = useMutation({ mutationFn: (body: unknown) => api.post("/payments/manual", body), onSuccess: () => refresh() });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={request ? `Mark paid: ${request.purpose}` : "Record a payment"}
      description="Money received by UPI, bank transfer or cash."
      submitLabel="Record payment"
      onSubmit={(form) => {
        const parsed = manualPaymentSchema.safeParse({
          orderId, paymentLinkId: request?.id ?? null, currency: request?.currency ?? currency, amountMinor: minorOf(form, "amount"), method: str(form, "method"), paidOn: str(form, "paidOn"),
          reference: str(form, "reference"), notes: str(form, "notes"),
        });
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        return record.mutateAsync(parsed.data).then(() => toast.success("Payment recorded"));
      }}
    >
      {(errors) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Amount (${request?.currency ?? currency})`} error={errors.amountMinor}>
              <Input key={request?.id ?? "balance"} name="amount" inputMode="decimal" defaultValue={request ? String(request.amountMinor / 100) : balance && balance > 0 ? String(balance / 100) : undefined} autoFocus />
            </Field>
            <Field label="Received on" error={errors.paidOn}>
              <Input name="paidOn" type="date" defaultValue={todayIso()} max={todayIso()} />
            </Field>
          </div>
          <Field label="Method" error={errors.method}>
            <NativeSelect name="method" defaultValue="UPI">
              {(["UPI", "BANK_TRANSFER", "CASH", "OTHER"] as const).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Reference" hint="UTR / transaction id, if any" error={errors.reference}>
            <Input name="reference" />
          </Field>
          <Field label="Notes" error={errors.notes}>
            <Textarea name="notes" rows={2} />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

// ── Measurement link ──────────────────────────────────────────────────────
export function MeasurementLinkDialog({ open, onOpenChange, orderId, customerPhone }: { open: boolean; onOpenChange: (o: boolean) => void; orderId?: string; customerPhone?: string | null }) {
  const refresh = useInvalidateMoney();
  const [created, setCreated] = useState<MeasurementLink | null>(null);
  const orders = useOrderOptions(open && !orderId);
  const create = useMutation({
    mutationFn: (body: unknown) => api.post<MeasurementLink>("/measurements", body),
    onSuccess: (m) => {
      setCreated(m);
      void refresh();
    },
  });
  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Ask for measurements"
        description="The customer gets a page with the how-to-measure video and a simple form."
        submitLabel="Create link"
        onSubmit={(form) => {
          const parsed = measurementLinkCreateSchema.safeParse({ orderId: orderId ?? (str(form, "orderId") || null), note: str(form, "note") });
          if (!parsed.success) return fieldErrors(parsed.error.issues);
          if (!parsed.data.orderId) return { orderId: "Choose the order these measurements are for." };
          return create.mutateAsync(parsed.data);
        }}
      >
        {(errors) => (
          <>
            {!orderId && (
              <Field label="Order" error={errors.orderId}>
                <NativeSelect name="orderId" defaultValue="">
                  <option value="">Choose an order…</option>
                  {orders.data?.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.number} · {o.customerName} · {o.title}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <Field label="Note for the customer (optional)" error={errors.note}>
              <Textarea name="note" rows={3} placeholder="Please measure over the blouse you plan to wear underneath." />
            </Field>
          </>
        )}
      </FormDialog>
      {created?.url && (
        <LinkReady
          open
          onClose={() => setCreated(null)}
          title="Measurement link is ready"
          url={created.url}
          phone={customerPhone}
          message="Hello from Satin by Sukhmani! Please share your measurements here — there's a short video showing exactly how to take them:"
        />
      )}
    </>
  );
}

// ── Cost ──────────────────────────────────────────────────────────────────
export function CostDialog({ open, onOpenChange, orderId, cost }: { open: boolean; onOpenChange: (o: boolean) => void; orderId?: string; cost?: Cost | null }) {
  const refresh = useInvalidateMoney();
  const orders = useOrderOptions(open && !orderId);
  const save = useMutation({
    mutationFn: (body: unknown) => (cost ? api.patch(`/costs/${cost.id}`, body) : api.post("/costs", body)),
    onSuccess: () => refresh(),
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={cost ? "Edit cost" : "Add a cost"}
      description="Fabric, embroidery, dyeing, trims… Leave the order empty for overheads like rent or electricity."
      onSubmit={(form) => {
        const parsed = costSchema.safeParse({
          orderId: orderId ?? (str(form, "orderId") || null), category: str(form, "category"), description: str(form, "description"),
          amountMinor: minorOf(form, "amount"), currency: "INR", spentOn: str(form, "spentOn"),
        });
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        return save.mutateAsync(parsed.data);
      }}
    >
      {(errors) => (
        <>
          {!orderId && (
            <Field label="Order" hint="Empty = overhead (not tied to one order)">
              <NativeSelect name="orderId" defaultValue={cost?.orderId ?? ""}>
                <option value="">Overhead — no order</option>
                {orders.data?.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.number} · {o.customerName} · {o.title}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" error={errors.category}>
              <NativeSelect name="category" defaultValue={cost?.category ?? (orderId ? "FABRIC" : "OVERHEAD")}>
                {COST_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {COST_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Amount (₹)" error={errors.amountMinor}>
              <Input name="amount" inputMode="decimal" defaultValue={cost ? String(cost.amountMinor / 100) : undefined} />
            </Field>
          </div>
          <Field label="Description" error={errors.description}>
            <Input name="description" placeholder="4 m raw silk, Chandni Chowk" defaultValue={cost?.description} />
          </Field>
          <Field label="Date" error={errors.spentOn}>
            <Input name="spentOn" type="date" defaultValue={cost?.spentOn ?? todayIso()} />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

// ── Karigar work log ──────────────────────────────────────────────────────
export function WorkLogDialog({ open, onOpenChange, orderId, worker }: { open: boolean; onOpenChange: (o: boolean) => void; orderId?: string; worker?: Worker }) {
  const refresh = useInvalidateMoney();
  const workers = useWorkers(open && !worker);
  const orders = useOrderOptions(open && !orderId);
  const [workerId, setWorkerId] = useState(worker?.id ?? "");
  const [qty, setQty] = useState("1");
  const [rate, setRate] = useState(worker ? String(worker.rateMinor / 100) : "");
  const chosen = worker ?? workers.data?.find((w) => w.id === workerId);
  const add = useMutation({ mutationFn: (body: unknown) => api.post("/workers/work-logs", body), onSuccess: () => refresh() });
  const amount = Math.round(Number(qty || 0) * Number(rate || 0) * 100);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Log karigar work"
      description="Adds to the karigar's earnings and to the order's labour cost."
      submitLabel="Add work"
      onSubmit={(form) => {
        const parsed = workLogSchema.safeParse({
          workerId: worker?.id ?? workerId, orderId: orderId ?? (str(form, "orderId") || null), workedOn: str(form, "workedOn"),
          description: str(form, "description"), quantity: Number(qty), rateMinor: Math.round(Number(rate) * 100),
        });
        if (!parsed.success) return fieldErrors(parsed.error.issues);
        return add.mutateAsync(parsed.data);
      }}
    >
      {(errors) => (
        <>
          {!worker && (
            <Field label="Karigar" error={errors.workerId}>
              <NativeSelect
                value={workerId}
                onChange={(e) => {
                  setWorkerId(e.target.value);
                  const w = workers.data?.find((x) => x.id === e.target.value);
                  if (w) setRate(String(w.rateMinor / 100));
                }}
              >
                <option value="">Choose…</option>
                {workers.data?.filter((w) => w.active).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} · {WAGE_TYPE_LABELS[w.wageType]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          {!orderId && (
            <Field label="Order (optional)">
              <NativeSelect name="orderId" defaultValue="">
                <option value="">General work — no order</option>
                {orders.data?.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.number} · {o.customerName} · {o.title}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          <Field label="Work done" error={errors.description}>
            <Input name="description" placeholder="Zardozi on dupatta border" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label={chosen?.wageType === "DAILY" ? "Days" : chosen?.wageType === "MONTHLY" ? "Months" : "Pieces"} error={errors.quantity}>
              <Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field label="Rate (₹)" error={errors.rateMinor}>
              <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Field label="Date" error={errors.workedOn}>
              <Input name="workedOn" type="date" defaultValue={todayIso()} />
            </Field>
          </div>
          <p className="text-sm text-muted-foreground">
            Earns <span className="font-medium text-foreground">{money(Number.isFinite(amount) ? amount : 0)}</span>
          </p>
        </>
      )}
    </FormDialog>
  );
}
